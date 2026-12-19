use license_core::*;
use serde_json::Value;

fn fx() -> Value {
    serde_json::from_str(include_str!("fixtures.json")).unwrap()
}
fn s(v: &Value, k: &str) -> String {
    v[k].as_str().unwrap().to_string()
}
const NOW: i64 = 1_800_000_000; // ~2027-01

#[test]
fn accepts_valid_keys_from_node_and_python() {
    let f = fx();
    for k in ["key_lifetime", "key_30_days", "key_python_30_days"] {
        let r = verify_license(&s(&f, k), &s(&f, "hwid"), &s(&f, "public_key"), 1_700_000_000);
        assert!(r.is_ok(), "{k}: {r:?}");
    }
}

#[test]
fn ignores_whitespace_and_hwid_case() {
    let f = fx();
    let key = s(&f, "key_lifetime");
    let spaced = format!(" {}\n{} ", &key[..20], &key[20..]);
    assert!(verify_license(&spaced, &s(&f, "hwid").to_lowercase(), &s(&f, "public_key"), NOW).is_ok());
}

#[test]
fn rejects_garbage_without_panicking() {
    let f = fx();
    let pk = s(&f, "public_key");
    let valid = s(&f, "key_lifetime");
    let long = "x".repeat(5000);
    let cases: Vec<&str> = vec!["", "   ", "abc", "a.b", "...", "!!!.???", "💥.💥", &long, &valid[..valid.len() - 5], "e30.e30"];
    for c in cases {
        let r = verify_license(c, &s(&f, "hwid"), &pk, NOW);
        assert!(r.is_err(), "должно быть отклонено: {c:?}");
        assert!(!r.unwrap_err().message().is_empty());
    }
}

#[test]
fn rejects_foreign_signature() {
    let f = fx();
    let r = verify_license(&s(&f, "key_other_pair"), &s(&f, "hwid"), &s(&f, "public_key"), NOW);
    assert_eq!(r, Err(LicenseError::BadSignature));
}

#[test]
fn rejects_tampered_payload() {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B, Engine};
    let f = fx();
    let key = s(&f, "key_lifetime");
    let (_, sig) = key.split_once('.').unwrap();
    let forged = B.encode(br#"{"v":1,"hwid":"1111-2222-3333-4444-5555","plan":"pro","iat":1,"exp":0}"#);
    let r = verify_license(&format!("{forged}.{sig}"), "1111-2222-3333-4444-5555", &s(&f, "public_key"), NOW);
    assert_eq!(r, Err(LicenseError::BadSignature));
}

#[test]
fn rejects_other_device() {
    let f = fx();
    let r = verify_license(&s(&f, "key_lifetime"), "1111-2222-3333-4444-5555", &s(&f, "public_key"), NOW);
    assert_eq!(r, Err(LicenseError::WrongDevice));
}

#[test]
fn honours_expiry() {
    let f = fx();
    let key = s(&f, "key_30_days");
    // 30 дней от момента выпуска (время выпуска — в payload; берём заведомо далёкое будущее)
    let r = verify_license(&key, &s(&f, "hwid"), &s(&f, "public_key"), 4_000_000_000);
    assert_eq!(r, Err(LicenseError::Expired));
}

#[test]
fn reports_unconfigured_public_key() {
    let f = fx();
    for pk in ["", "REPLACE_WITH_YOUR_64_CHAR_HEX_ED25519_PUBLIC_KEY_HERE_00000000", "zz"] {
        assert_eq!(verify_license(&s(&f, "key_lifetime"), &s(&f, "hwid"), pk, NOW), Err(LicenseError::NotConfigured));
    }
}

#[test]
fn device_id_format_and_stability() {
    let a = device_id_from_raw("machine-1");
    assert_eq!(a, device_id_from_raw("machine-1"));
    assert_ne!(a, device_id_from_raw("machine-2"));
    assert_eq!(a.len(), 24);
    assert!(a.split('-').count() == 5 && a.split('-').all(|g| g.len() == 4));
}

const SAMPLE: &str = "\"\"\"\nTelegram-бот, созданный в конструкторе. Нужен Python 3.11+.\n\"\"\"\nasync def main():\n    bot = Bot(token=BOT_TOKEN.strip())\n    await bot.delete_webhook()\n\n\nif __name__ == \"__main__\":\n    pass\n";

#[test]
fn pro_export_is_unchanged_and_clean() {
    let out = brand_bot(SAMPLE, true).unwrap();
    assert_eq!(out, SAMPLE);
    assert!(!out.contains("aiopentask"));
}

#[test]
fn free_export_is_branded_with_random_names() {
    let a = brand_bot(SAMPLE, false).unwrap();
    let b = brand_bot(SAMPLE, false).unwrap();
    assert!(a.contains("Bot.__call__ = _") && a.contains("is not _"));
    assert!(!a.contains("aiopentask"), "в тексте bot.py нет открытой строки — она кодируется");
    assert_ne!(a, b, "имена и ключ маскировки меняются при каждой выгрузке");
    assert!(a.find("Bot.__call__ = _").unwrap() < a.find("if __name__").unwrap());
    assert!(brand_text().contains("@aiopentask"));
}

#[test]
fn free_export_fails_loudly_if_generator_changes() {
    assert!(brand_bot("print('нет точки входа')", false).is_err());
}
