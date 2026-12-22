use std::fs;
use std::path::PathBuf;

fn sync_frontend_assets() {
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let src_static = manifest_dir.join("..").join("..").join("app").join("static");
    let dst_assets = manifest_dir.join("..").join("ui").join("assets");

    println!(
        "cargo:rerun-if-changed={}",
        src_static.join("briefbox.css").display()
    );
    println!(
        "cargo:rerun-if-changed={}",
        src_static.join("briefbox.js").display()
    );

    if fs::create_dir_all(&dst_assets).is_ok() {
        for name in ["briefbox.css", "briefbox.js", "logo.svg"] {
            let from = src_static.join(name);
            let to = dst_assets.join(name);
            if from.is_file() {
                let _ = fs::copy(&from, &to);
            }
        }
    }
}

fn main() {
    sync_frontend_assets();
    tauri_build::build()
}
