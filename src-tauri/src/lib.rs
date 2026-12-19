//! Оболочка Tauri. Вся лицензионная логика — в Rust: интерфейс (JS) не получает ни
//! публичного ключа, ни права решать, «Pro» это или нет. Единственный путь сохранить
//! bot.py — команда `save_bot`, которая сама проверяет лицензию и сама добавляет подпись.

use std::{
    io::Write,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};

use license_core::{apply_free_branding, device_id_from_raw, verify_license, LicenseError};
use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};
use tauri_plugin_opener::OpenerExt;

const BUILT_IN_PUBLIC_KEY: &str = include_str!(concat!(env!("OUT_DIR"), "/license_public_key.txt"));

#[cfg(not(test))]
fn public_key() -> String {
    BUILT_IN_PUBLIC_KEY.to_string()
}

#[cfg(test)]
fn public_key() -> String {
    std::env::var("TEST_PUBKEY").unwrap_or_else(|_| BUILT_IN_PUBLIC_KEY.to_string())
}
const BOT_USERNAME: &str = include_str!(concat!(env!("OUT_DIR"), "/bot_username.txt"));
const MAX_BYTES: usize = 5 * 1024 * 1024;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct Status {
    is_pro: bool,
    device_id: String,
    /// Unix-секунды; 0 — бессрочно.
    expires_at: i64,
    /// Почему сохранённый ключ не подошёл (истёк срок и т. п.).
    problem: Option<String>,
    /// Юзернейм бота-продавца (без @); пустая строка — не задан.
    bot: String,
}

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn data_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn raw_device_id<R: Runtime>(_app: &AppHandle<R>) -> Result<String, String> {
    // MachineGuid (Windows) / IOPlatformUUID (macOS) / machine-id (Linux).
    machine_uid::get().map(|id| format!("desktop:{id}")).map_err(|e| e.to_string())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn raw_device_id<R: Runtime>(app: &AppHandle<R>) -> Result<String, String> {
    // В песочнице приложения: переживает перезапуски, теряется при удалении приложения / очистке данных.
    let path = data_dir(app)?.join("device.id");
    if let Ok(existing) = std::fs::read_to_string(&path) {
        let existing = existing.trim().to_string();
        if existing.len() >= 16 {
            return Ok(format!("mobile:{existing}"));
        }
    }
    let fresh = license_core::new_install_id();
    std::fs::write(&path, &fresh).map_err(|e| e.to_string())?;
    Ok(format!("mobile:{fresh}"))
}

fn device_id<R: Runtime>(app: &AppHandle<R>) -> Result<String, String> {
    Ok(device_id_from_raw(&raw_device_id(app)?))
}

fn key_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("license.key"))
}

/// Единственное место, где принимается решение Free/Pro: ключ проверяется заново при каждом вызове.
fn current_status<R: Runtime>(app: &AppHandle<R>) -> Result<Status, String> {
    let device_id = device_id(app)?;
    let stored = std::fs::read_to_string(key_path(app)?).unwrap_or_default();
    let free = |problem: Option<String>| Status { is_pro: false, device_id: device_id.clone(), expires_at: 0, problem, bot: BOT_USERNAME.to_string() };
    if stored.trim().is_empty() {
        return Ok(free(None));
    }
    Ok(match verify_license(&stored, &device_id, &public_key(), now()) {
        Ok(info) => Status { is_pro: true, device_id: device_id.clone(), expires_at: info.expires_at, problem: None, bot: BOT_USERNAME.to_string() },
        Err(LicenseError::Empty) => free(None),
        Err(e) => free(Some(e.message().to_string())),
    })
}

#[tauri::command]
fn license_status(app: AppHandle) -> Result<Status, String> {
    current_status(&app)
}

fn activate<R: Runtime>(app: &AppHandle<R>, key: String) -> Result<Status, String> {
    let id = device_id(app)?;
    if key.len() > 4096 {
        return Err(LicenseError::Malformed.message().into());
    }
    verify_license(&key, &id, &public_key(), now()).map_err(|e| e.message().to_string())?;
    let compact: String = key.chars().filter(|c| !c.is_whitespace()).collect();
    std::fs::write(key_path(app)?, compact)
        .map_err(|_| "Ключ верный, но сохранить его не удалось. Проверьте свободное место и права.".to_string())?;
    current_status(app)
}

fn deactivate<R: Runtime>(app: &AppHandle<R>) -> Result<Status, String> {
    let _ = std::fs::remove_file(key_path(app)?);
    current_status(app)
}

/// Err(текст) — понятное пользователю сообщение.
#[tauri::command]
fn activate_license(app: AppHandle, key: String) -> Result<Status, String> {
    activate(&app, key)
}

/// Открывает бота-продавца в Telegram/браузере. Ссылку собирает Rust: интерфейс не может подставить свою.
/// Параметр start несёт ID устройства — бот сразу знает, под какой ID выпускать ключ.
#[tauri::command]
fn open_buy_page(app: AppHandle) -> Result<(), String> {
    if BOT_USERNAME.is_empty() {
        return Err("В эту сборку не вставлен юзернейм бота-продавца.".into());
    }
    let url = format!("https://t.me/{}?start={}", BOT_USERNAME, device_id(&app)?);
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn deactivate_license(app: AppHandle) -> Result<Status, String> {
    deactivate(&app)
}

/// Диалог «Сохранить как» и запись. Работает и на ПК (путь), и на Android (content://).
async fn save_with_dialog(app: AppHandle, filename: String, content: String) -> Result<bool, String> {
    let dialog_app = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        dialog_app.dialog().file().set_file_name(filename).blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(path) = picked else { return Ok(false) };
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let mut file = app.fs().open(path, options).map_err(|e| e.to_string())?;
    file.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
    Ok(true)
}

/// Сохраняет bot.py. Подпись добавляется здесь, на стороне Rust, по результату проверки лицензии.
#[tauri::command]
async fn save_bot(app: AppHandle, code: String) -> Result<bool, String> {
    if code.len() > MAX_BYTES {
        return Err("Файл слишком большой.".into());
    }
    let status = current_status(&app)?;
    let branded = if status.is_pro { code } else { apply_free_branding(&code)? };
    save_with_dialog(app, "bot.py".into(), branded).await
}

/// Сохраняет проект (JSON). Принимает только валидный JSON, чтобы команда не стала лазейкой
/// для сохранения bot.py без подписи.
#[tauri::command]
async fn save_project_json(app: AppHandle, name: String, content: String) -> Result<bool, String> {
    if content.len() > MAX_BYTES {
        return Err("Файл слишком большой.".into());
    }
    serde_json::from_str::<serde_json::Value>(&content).map_err(|_| "Проект повреждён: это не JSON.".to_string())?;
    let safe: String = name.chars().filter(|c| c.is_alphanumeric() || " _-".contains(*c)).collect();
    let safe = if safe.trim().is_empty() { "bot".to_string() } else { safe.trim().to_string() };
    save_with_dialog(app, format!("{safe}.json"), content).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            license_status,
            activate_license,
            deactivate_license,
            open_buy_page,
            save_bot,
            save_project_json
        ])
        .run(tauri::generate_context!())
        .expect("ошибка запуска приложения");
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
    use ed25519_dalek::{Signer, SigningKey};

    fn issue(signing: &SigningKey, hwid: &str, exp: i64) -> String {
        let payload = format!(r#"{{"v":1,"hwid":"{hwid}","plan":"pro","iat":1,"exp":{exp}}}"#);
        format!("{}.{}", B64.encode(payload.as_bytes()), B64.encode(signing.sign(payload.as_bytes()).to_bytes()))
    }

    #[test]
    fn activation_flow_through_commands() {
        let signing = SigningKey::from_bytes(&[7u8; 32]);
        let hex: String = signing.verifying_key().to_bytes().iter().map(|b| format!("{b:02x}")).collect();
        std::env::set_var("TEST_PUBKEY", hex);
        // Изолируем хранилище от настоящего профиля.
        let tmp = std::env::temp_dir().join(format!("bb-test-{}", std::process::id()));
        std::env::set_var("XDG_DATA_HOME", &tmp);

        let app = tauri::test::mock_app();
        let handle = app.handle().clone();

        let st = current_status(&handle).unwrap();
        assert!(!st.is_pro);
        assert_eq!(st.device_id.len(), 24);
        let id = st.device_id.clone();

        // Пустой, мусорный и чужой ключи: понятная ошибка, статус остаётся Free.
        for bad in ["", "мусор", "a.b", &"x".repeat(9000)] {
            let err = activate(&handle, bad.to_string()).unwrap_err();
            assert!(err.len() > 5);
        }
        let other = SigningKey::from_bytes(&[9u8; 32]);
        assert!(activate(&handle, issue(&other, &id, 0)).unwrap_err().contains("недействителен"));
        assert!(activate(&handle, issue(&signing, "1111-2222-3333-4444-5555", 0)).unwrap_err().contains("другого устройства"));
        assert!(!current_status(&handle).unwrap().is_pro);

        // Валидный ключ: Pro, сохраняется и переживает «перезапуск» (новое чтение статуса).
        let ok = activate(&handle, format!(" {} ", issue(&signing, &id, 0))).unwrap();
        assert!(ok.is_pro && ok.expires_at == 0);
        assert!(current_status(&handle).unwrap().is_pro);

        // Подмена файла ключа мусором возвращает Free и не роняет программу.
        std::fs::write(key_path(&handle).unwrap(), "x.y").unwrap();
        let st = current_status(&handle).unwrap();
        assert!(!st.is_pro && st.problem.is_some());

        // Истёкший ключ.
        let expired = issue(&signing, &id, 1000);
        assert!(activate(&handle, expired).unwrap_err().contains("истёк"));

        // Деактивация.
        activate(&handle, issue(&signing, &id, 0)).unwrap();
        assert!(!deactivate(&handle).unwrap().is_pro);
        let _ = std::fs::remove_dir_all(tmp);
    }
}
