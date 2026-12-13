#!/usr/bin/env python3
"""Bundle BriefBox Python sidecar (`briefbox-engine`) via PyInstaller for Tauri v2."""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT, "app")
STATIC_DIR = os.path.join(APP_DIR, "static")
ENTRY_SCRIPT = os.path.join(APP_DIR, "briefbox_service.py")
BINARIES_DIR = os.path.join(ROOT, "desktop", "src-tauri", "binaries")


def detect_rust_target() -> str:
    out = subprocess.check_output(["rustc", "-vV"], text=True)
    for line in out.splitlines():
        if line.startswith("host:"):
            return line.split(":", 1)[1].strip()
    raise RuntimeError("Could not detect Rust host target triple from `rustc -vV`")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build BriefBox PyInstaller sidecar for Tauri v2")
    parser.add_argument("--target", default="", help="Rust target triple (auto-detected if omitted)")
    args = parser.parse_args()

    target = args.target.strip() or detect_rust_target()
    is_win = "windows" in target
    ext = ".exe" if is_win else ""

    dist_dir = os.path.join(ROOT, "build", "pyinstaller-dist")
    work_dir = os.path.join(ROOT, "build", "pyinstaller-work")
    spec_dir = os.path.join(ROOT, "build")
    os.makedirs(BINARIES_DIR, exist_ok=True)

    add_data_arg = f"{STATIC_DIR}{os.pathsep}static"
    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--noconsole",
        "--name",
        "briefbox-engine",
        "--paths",
        APP_DIR,
        "--hidden-import",
        "license_core",
        "--hidden-import",
        "packs_catalog",
        "--add-data",
        add_data_arg,
        "--distpath",
        dist_dir,
        "--workpath",
        work_dir,
        "--specpath",
        spec_dir,
        ENTRY_SCRIPT,
    ]
    print("==> Running PyInstaller:", " ".join(cmd))
    subprocess.check_call(cmd)

    built_bin = os.path.join(dist_dir, f"briefbox-engine{ext}")
    if not os.path.isfile(built_bin):
        raise FileNotFoundError(f"Expected PyInstaller binary at {built_bin}")

    dest_bin = os.path.join(BINARIES_DIR, f"briefbox-engine-{target}{ext}")
    shutil.copy2(built_bin, dest_bin)
    if not is_win:
        os.chmod(dest_bin, 0o755)
    if "apple-darwin" in target and shutil.which("codesign"):
        print("==> Ad-hoc signing macOS sidecar:", dest_bin)
        subprocess.check_call(["codesign", "--force", "--sign", "-", dest_bin])
        subprocess.check_call(["codesign", "--verify", "--strict", "--verbose=2", dest_bin])

    size_mb = os.path.getsize(dest_bin) / (1024 * 1024)
    print(f"[OK] Sidecar ready: {dest_bin} ({size_mb:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
