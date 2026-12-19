// Не показывать консоль в Windows-релизе.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    bot_builder_lib::run()
}
