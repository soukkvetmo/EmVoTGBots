//! Ядро лицензирования: проверка подписи Ed25519, ID устройства и брендинг bot.py.
//! Приватный ключ здесь не нужен и не используется — только публичный.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::Deserialize;
use sha2::{Digest, Sha256};

const MASK: u32 = 0x5A;
// Подпись и тег хранятся в замаскированном виде: поиск по строкам в бинарнике их не найдёт.
const BRAND_ENC: &[u32] = &[0x47b, 0x46e, 0x46f, 0x461, 0x46a, 0x467, 0x464, 0x7a, 0x46b, 0x46f, 0x41b, 0x465, 0x461, 0x46a, 0x418, 0x467, 0x464, 0x7a, 0x465, 0x41a, 0x462, 0x7a, 0x465, 0x464, 0x46e, 0x46e, 0x46f, 0x41a, 0x46c, 0x460, 0x46f, 0x7a, 0x1a, 0x3b, 0x33, 0x35, 0x2a, 0x3f, 0x34, 0x2e, 0x3b, 0x29, 0x31];
const TAG_ENC: &[u32] = &[0x1a, 0x3b, 0x33, 0x35, 0x2a, 0x3f, 0x34, 0x2e, 0x3b, 0x29, 0x31];

fn unmask(data: &[u32], key: u32) -> String {
    data.iter().filter_map(|c| char::from_u32(c ^ key)).collect()
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LicenseError {
    Empty,
    Malformed,
    BadSignature,
    WrongDevice,
    Expired,
    NotConfigured,
}

impl LicenseError {
    /// Текст для пользователя.
    pub fn message(&self) -> &'static str {
        match self {
            Self::Empty => "Введите лицензионный ключ.",
            Self::Malformed => "Ключ повреждён или скопирован не полностью. Скопируйте его целиком, без пробелов и переносов.",
            Self::BadSignature => "Ключ недействителен: подпись не прошла проверку. Возможно, это ключ от другой программы.",
            Self::WrongDevice => "Этот ключ выпущен для другого устройства. Запросите ключ под ID, показанный в окне активации.",
            Self::Expired => "Срок действия ключа истёк.",
            Self::NotConfigured => "В эту сборку не вставлен публичный ключ проверки лицензий — активация недоступна.",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LicenseInfo {
    /// Unix-секунды окончания; 0 — бессрочно.
    pub expires_at: i64,
}

#[derive(Deserialize)]
struct Payload {
    v: u8,
    hwid: String,
    plan: String,
    #[allow(dead_code)]
    iat: i64,
    exp: i64,
}

/// Приводит ID к виду для сравнения: верхний регистр, только hex-символы.
pub fn normalize_device_id(id: &str) -> String {
    id.chars().filter(|c| c.is_ascii_hexdigit()).map(|c| c.to_ascii_uppercase()).collect()
}

/// Из сырого идентификатора машины делает ID вида XXXX-XXXX-XXXX-XXXX-XXXX.
pub fn device_id_from_raw(raw: &str) -> String {
    let digest = Sha256::digest(format!("bot-builder|hwid|v1|{raw}").as_bytes());
    let hex: String = digest[..10].iter().map(|b| format!("{b:02X}")).collect();
    hex.as_bytes().chunks(4).map(|c| std::str::from_utf8(c).unwrap()).collect::<Vec<_>>().join("-")
}

fn parse_public_key(hex_key: &str) -> Option<VerifyingKey> {
    let hex_key = hex_key.trim();
    if hex_key.len() != 64 || !hex_key.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let mut bytes = [0u8; 32];
    for (i, byte) in bytes.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&hex_key[i * 2..i * 2 + 2], 16).ok()?;
    }
    VerifyingKey::from_bytes(&bytes).ok()
}

/// Полная проверка ключа. Никогда не паникует на произвольном вводе.
pub fn verify_license(raw_key: &str, device_id: &str, public_key_hex: &str, now_secs: i64) -> Result<LicenseInfo, LicenseError> {
    let key: String = raw_key.chars().filter(|c| !c.is_whitespace()).collect();
    if key.is_empty() {
        return Err(LicenseError::Empty);
    }
    let public_key = parse_public_key(public_key_hex).ok_or(LicenseError::NotConfigured)?;

    let (payload_b64, signature_b64) = key.split_once('.').ok_or(LicenseError::Malformed)?;
    if payload_b64.is_empty() || signature_b64.is_empty() || signature_b64.contains('.') {
        return Err(LicenseError::Malformed);
    }
    let payload = URL_SAFE_NO_PAD.decode(payload_b64).map_err(|_| LicenseError::Malformed)?;
    let signature_bytes = URL_SAFE_NO_PAD.decode(signature_b64).map_err(|_| LicenseError::Malformed)?;
    if payload.is_empty() || payload.len() > 1024 {
        return Err(LicenseError::Malformed);
    }
    let signature = Signature::from_slice(&signature_bytes).map_err(|_| LicenseError::Malformed)?;

    // Сначала подпись: до её проверки содержимому payload доверять нельзя.
    public_key.verify_strict(&payload, &signature).map_err(|_| LicenseError::BadSignature)?;

    let data: Payload = serde_json::from_slice(&payload).map_err(|_| LicenseError::Malformed)?;
    if data.v != 1 || data.plan != "pro" {
        return Err(LicenseError::Malformed);
    }
    if normalize_device_id(&data.hwid) != normalize_device_id(device_id) {
        return Err(LicenseError::WrongDevice);
    }
    if data.exp > 0 && data.exp < now_secs {
        return Err(LicenseError::Expired);
    }
    Ok(LicenseInfo { expires_at: data.exp })
}

// ----------------------------------------------------------------------------
// Брендинг bot.py
// ----------------------------------------------------------------------------

const ENTRY_ANCHOR: &str = "\nif __name__ == \"__main__\":";
const TITLE_ANCHOR: &str = "Telegram-бот, созданный в конструкторе.";
const BOT_ANCHOR: &str = "    bot = Bot(token=BOT_TOKEN.strip())\n";

const PATCH: &str = r#"
# ------------------------------------------------------------------
#  Бесплатная версия конструктора: к сообщениям бота добавляется подпись.
#  Подпись снимается лицензией Pro (активация в конструкторе, затем новая выгрузка bot.py).
# ------------------------------------------------------------------
from aiogram.methods import SendMessage, SendPhoto

_@@_d = [@@DATA@@]
_@@_t = [@@TAGS@@]


def _@@_s(codes):
    return "".join(chr(x ^ @@KEY@@) for x in codes)


_@@_f = "\n\n— " + _@@_s(_@@_d)
_@@_o = Bot.__call__


async def _@@_c(self, method, request_timeout=None):
    if isinstance(method, SendMessage):
        body = method.text or ""
        if _@@_s(_@@_t) not in body:
            method = method.model_copy(update={"text": body[: 4096 - len(_@@_f)] + _@@_f})
    elif isinstance(method, SendPhoto):
        body = method.caption or ""
        if _@@_s(_@@_t) not in body:
            method = method.model_copy(update={"caption": body[: 1024 - len(_@@_f)] + _@@_f})
    return await _@@_o(self, method, request_timeout)


Bot.__call__ = _@@_c

"#;

const GUARD: &str = r#"    if Bot.__call__ is not _@@_c:
        sys.exit("Бесплатная версия: файл изменён. Активируйте лицензию в конструкторе и выгрузите bot.py заново.")
    logging.getLogger("bot").info(_@@_s(_@@_d))
"#;

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut buf = [0u8; N];
    if getrandom::fill(&mut buf).is_err() {
        // Запасной вариант: время. Для имён переменных криптостойкость не нужна.
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(1);
        for (i, b) in buf.iter_mut().enumerate() {
            *b = (nanos >> ((i % 16) * 8)) as u8 ^ (i as u8).wrapping_mul(31);
        }
    }
    buf
}

fn encode_codes(text: &str, key: u32) -> String {
    text.chars().map(|c| (c as u32 ^ key).to_string()).collect::<Vec<_>>().join(", ")
}

/// Вшивает подпись в бесплатный экспорт. Имена и ключ маскировки случайны при каждой выгрузке.
pub fn apply_free_branding(code: &str) -> Result<String, String> {
    if !code.contains(ENTRY_ANCHOR) {
        // Лучше явная ошибка, чем тихий экспорт без подписи, если генератор изменится.
        return Err("Не удалось применить бесплатный режим экспорта: изменилась структура bot.py.".into());
    }
    let rnd = random_bytes::<5>();
    let name: String = rnd[..4].iter().map(|b| format!("{b:02x}")).collect();
    let key = 17 + (rnd[4] as u32 % 200);
    let brand = unmask(BRAND_ENC, MASK);
    let tag = unmask(TAG_ENC, MASK);
    let fill = |template: &str| {
        template
            .replace("@@DATA@@", &encode_codes(&brand, key))
            .replace("@@TAGS@@", &encode_codes(&tag, key))
            .replace("@@KEY@@", &key.to_string())
            .replace("@@", &name)
    };
    let mut out = code.replacen(ENTRY_ANCHOR, &format!("{}{}", fill(PATCH), ENTRY_ANCHOR), 1);
    out = out.replacen(
        TITLE_ANCHOR,
        &format!("{TITLE_ANCHOR}\nБесплатная версия: ко всем сообщениям бота добавляется подпись. Снимается лицензией Pro."),
        1,
    );
    if out.contains(BOT_ANCHOR) {
        out = out.replacen(BOT_ANCHOR, &format!("{BOT_ANCHOR}{}", fill(GUARD)), 1);
    }
    Ok(out)
}

/// Pro — код без изменений; Free — с подписью.
pub fn brand_bot(code: &str, is_pro: bool) -> Result<String, String> {
    if is_pro {
        Ok(code.to_string())
    } else {
        apply_free_branding(code)
    }
}

/// Нужен тестам и примерам: расшифрованный видимый текст подписи.
pub fn brand_text() -> String {
    unmask(BRAND_ENC, MASK)
}

/// Случайный постоянный ID установки (для мобильных платформ, где нет machine-id).
pub fn new_install_id() -> String {
    random_bytes::<16>().iter().map(|b| format!("{b:02x}")).collect()
}
