//! cargo run --example brand_dump -- <вход.py> <выход.py>
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let code = std::fs::read_to_string(&a[1]).unwrap();
    std::fs::write(&a[2], license_core::brand_bot(&code, false).unwrap()).unwrap();
}
