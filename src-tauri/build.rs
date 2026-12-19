use std::{env, fs, path::Path};

fn main() {
    // Публичный ключ проверки лицензий вшивается при сборке:
    // переменная окружения LICENSE_PUBLIC_KEY_HEX (удобно для CI) или файл license_public_key.txt.
    println!("cargo:rerun-if-env-changed=LICENSE_PUBLIC_KEY_HEX");
    println!("cargo:rerun-if-changed=license_public_key.txt");
    let key = env::var("LICENSE_PUBLIC_KEY_HEX")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| fs::read_to_string("license_public_key.txt").ok())
        .unwrap_or_default();
    let key = key.trim().to_string();
    if key.len() != 64 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
        println!("cargo:warning=Публичный ключ лицензий не задан (нужно 64 hex-символа в src-tauri/license_public_key.txt). Активация лицензий в этой сборке работать не будет.");
    }
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("license_public_key.txt");
    fs::write(out, key).unwrap();

    // Юзернейм бота для кнопки «Купить ключ»: BOT_USERNAME или файл bot_username.txt.
    println!("cargo:rerun-if-env-changed=BOT_USERNAME");
    println!("cargo:rerun-if-changed=bot_username.txt");
    let bot = env::var("BOT_USERNAME")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| fs::read_to_string("bot_username.txt").ok())
        .unwrap_or_default();
    let bot = bot.trim().trim_start_matches('@').to_string();
    if bot.len() < 5 || bot.len() > 32 || !bot.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        println!("cargo:warning=Юзернейм бота не задан или некорректен (src-tauri/bot_username.txt). Кнопка «Купить ключ» работать не будет.");
        fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("bot_username.txt"), "").unwrap();
    } else {
        fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("bot_username.txt"), bot).unwrap();
    }
    tauri_build::build()
}
