#!/usr/bin/env python3
"""One-command initializer & uninstaller for integrating BriefBox into an existing Glance setup."""
from __future__ import annotations

import argparse
import os
import re
import shutil
from briefbox_service import STATIC_DIR

DEFAULT_IMAGE = os.environ.get(
    "BRIEFBOX_IMAGE",
    os.environ.get("GLANCE_READER_IMAGE", "ghcr.io/yanic-lab/briefbox:latest"),
)


def find_compose_file(workspace: str) -> str | None:
    for name in ("docker-compose.yml", "docker-compose.yaml", "compose.yaml", "compose.yml"):
        p = os.path.join(workspace, name)
        if os.path.isfile(p):
            return p
    return None


def find_config_dir(workspace: str) -> str:
    cand = os.path.join(workspace, "config")
    if os.path.isdir(cand) or os.path.isfile(os.path.join(cand, "glance.yml")):
        return cand
    if os.path.isfile(os.path.join(workspace, "glance.yml")):
        return workspace
    os.makedirs(cand, exist_ok=True)
    return cand


def backup_once(path: str) -> None:
    bak = path + ".briefbox.bak"
    legacy_bak = path + ".glance-reader.bak"
    if os.path.isfile(path) and not os.path.isfile(bak) and not os.path.isfile(legacy_bak):
        shutil.copy2(path, bak)


def copy_static_assets(assets_dir: str) -> None:
    os.makedirs(assets_dir, exist_ok=True)
    for fname in ("briefbox.css", "briefbox.js"):
        src = os.path.join(STATIC_DIR, fname)
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(assets_dir, fname))


def _append_reader_tab_to_pages(text: str) -> str:
    """Append `- $include: reader.yml` at the end of `pages:` without reordering or replacing existing dashboards."""
    if re.search(r"^\s*-\s+\$include:\s*['\"]?reader\.yml['\"]?\s*(?:#.*)?$", text, re.M):
        return text
    if 'id="briefbox-root"' in text or "id='briefbox-root'" in text:
        return text

    lines = text.splitlines()
    pages_idx = -1
    for idx, ln in enumerate(lines):
        if re.match(r"^pages:\s*(?:#.*)?$", ln):
            pages_idx = idx
            break

    if pages_idx == -1:
        suffix = ["", "pages:", "  - $include: reader.yml"] if lines else ["pages:", "  - $include: reader.yml"]
        return "\n".join(lines + suffix).rstrip() + "\n"

    end_idx = pages_idx + 1
    page_item_indent = "  "
    found_item_indent = False
    while end_idx < len(lines):
        ln = lines[end_idx]
        stripped = ln.strip()
        if stripped and not stripped.startswith("#") and not ln[0].isspace():
            break
        if not found_item_indent:
            m_item = re.match(r"^(\s*)-\s+(?:name:|\$include:)", ln)
            if m_item:
                page_item_indent = m_item.group(1)
                found_item_indent = True
        end_idx += 1

    insert_idx = end_idx
    while insert_idx > pages_idx + 1 and not lines[insert_idx - 1].strip():
        insert_idx -= 1

    lines.insert(insert_idx, f"{page_item_indent}- $include: reader.yml")
    return "\n".join(lines) + "\n"


def patch_glance_yml(config_dir: str, tab_name: str = "BriefBox") -> None:
    os.makedirs(config_dir, exist_ok=True)
    glance_yml = os.path.join(config_dir, "glance.yml")
    # Back up the user's untouched glance.yml BEFORE making any edits; never split or replace existing dashboards.
    backup_once(glance_yml)

    reader_yml = os.path.join(config_dir, "reader.yml")
    if not os.path.isfile(reader_yml):
        with open(reader_yml, "w", encoding="utf-8") as rf:
            rf.write(
                f"- name: {tab_name}\n"
                "  slug: reader\n"
                "  width: wide\n"
                "  columns:\n"
                "    - size: full\n"
                "      widgets:\n"
                "        - type: html\n"
                "          css-class: nnw-host-widget\n"
                "          source: |\n"
                '            <div id="briefbox-root"></div>\n'
            )

    if os.path.isfile(glance_yml):
        with open(glance_yml, encoding="utf-8") as f:
            text = f.read()
    else:
        text = ""

    if "assets-path:" not in text:
        if re.search(r"^server:\s*(?:#.*)?$", text, re.M):
            text = re.sub(
                r"^(server:\s*(?:#.*)?)$",
                r"\1\n  assets-path: /app/assets",
                text,
                count=1,
                flags=re.M,
            )
        else:
            text = "server:\n  assets-path: /app/assets\n\n" + text

    if "briefbox.js" not in text and "nnw-reader.js" not in text:
        css_tag = '<link rel="stylesheet" href="/assets/briefbox.css?v=1">'
        js_tag = '<script defer src="/assets/briefbox.js?v=1"></script>'
        m_head = re.search(r"^(\s*)head:\s*\|\s*(?:#.*)?$", text, re.M)
        if m_head:
            pad = m_head.group(1) + "  "
            insert_pos = m_head.end()
            text = text[:insert_pos] + f"\n{pad}{css_tag}\n{pad}{js_tag}" + text[insert_pos:]
        elif re.search(r"^document:\s*(?:#.*)?$", text, re.M):
            text = re.sub(
                r"^(document:\s*(?:#.*)?)$",
                f"\\1\n  head: |\n    {css_tag}\n    {js_tag}",
                text,
                count=1,
                flags=re.M,
            )
        else:
            head_snippet = (
                "document:\n"
                "  head: |\n"
                f"    {css_tag}\n"
                f"    {js_tag}\n\n"
            )
            text = head_snippet + text

    text = _append_reader_tab_to_pages(text)

    with open(glance_yml, "w", encoding="utf-8") as f:
        f.write(text)


def patch_compose_file(compose_path: str, config_rel: str, port: int, image: str) -> None:
    backup_once(compose_path)
    with open(compose_path, encoding="utf-8") as f:
        text = f.read()

    if "/app/assets" not in text and "/app/config" in text:
        text = re.sub(
            r"^(\s*)-\s*([^\n]*:/app/config[^\n]*)$",
            r"\1- \2\n\1- ./assets:/app/assets",
            text,
            count=1,
            flags=re.M,
        )

    if "briefbox:" not in text and "glance-reader:" not in text and "rss-reader:" not in text:
        svc_indent = "  "
        lines = text.splitlines()
        for idx, ln in enumerate(lines):
            if re.match(r"^services:\s*(?:#.*)?$", ln):
                for sub in lines[idx + 1 :]:
                    s = sub.strip()
                    if not s or s.startswith("#"):
                        continue
                    lead = len(sub) - len(sub.lstrip(" "))
                    if lead > 0:
                        svc_indent = " " * lead
                    break
                break
        p1 = svc_indent
        p2 = svc_indent + "  "
        p3 = svc_indent + "    "
        service_block = (
            f"\n{p1}briefbox:\n"
            f"{p2}container_name: briefbox\n"
            f"{p2}image: {image}\n"
            f"{p2}restart: unless-stopped\n"
            f"{p2}volumes:\n"
            f"{p3}- {config_rel}:/app/config\n"
            f"{p3}- ./briefbox-data:/app/data\n"
            f"{p3}# Optional (macOS Docker Desktop / Colima): uncomment to auto-restart Glance on tab edits\n"
            f"{p3}# - /var/run/docker.sock:/var/run/docker.sock\n"
            f"{p2}ports:\n"
            f'{p3}- "127.0.0.1:{port}:8092"\n'
        )
        text = text.rstrip() + "\n" + service_block

    with open(compose_path, "w", encoding="utf-8") as f:
        f.write(text)


def do_init(workspace: str, port: int, image: str, tab_name: str) -> int:
    config_dir = find_config_dir(workspace)
    assets_dir = os.path.join(workspace, "assets")
    data_dir = os.path.join(workspace, "briefbox-data")
    os.makedirs(data_dir, exist_ok=True)

    copy_static_assets(assets_dir)
    patch_glance_yml(config_dir, tab_name=tab_name)

    compose_path = find_compose_file(workspace)
    if compose_path:
        rel_cfg = "./" + os.path.relpath(config_dir, workspace).replace("\\", "/")
        if rel_cfg == "./.":
            rel_cfg = "."
        patch_compose_file(compose_path, rel_cfg, port=port, image=image)

    print("[OK] BriefBox initialized successfully!")
    print(f"  - Config updated: {os.path.join(config_dir, 'glance.yml')}")
    print(f"  - Assets placed : {assets_dir}")
    if compose_path:
        print(f"  - Compose patched: {compose_path}")
        print("\nNext step -- start/reload your stack:")
        print("  docker compose up -d && docker compose restart glance")
    print(f"\nThen open your Glance dashboard and click the '{tab_name}' tab (/reader), or visit http://localhost:{port} standalone!")
    return 0


def do_uninstall(workspace: str) -> int:
    restored = []
    for root_dir, _, files in os.walk(workspace):
        for fn in files:
            for suffix in (".briefbox.bak", ".glance-reader.bak"):
                if fn.endswith(suffix):
                    bak_full = os.path.join(root_dir, fn)
                    orig_full = bak_full[: -len(suffix)]
                    shutil.move(bak_full, orig_full)
                    restored.append(orig_full)

    config_dir = find_config_dir(workspace)
    reader_yml = os.path.join(config_dir, "reader.yml")
    if os.path.isfile(reader_yml):
        os.remove(reader_yml)

    print("[OK] BriefBox uninstalled.")
    for p in restored:
        print(f"  - Restored backup: {p}")
    return 0


def run_cli(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="briefbox")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_init = sub.add_parser("init", help="Integrate BriefBox into an existing Glance directory")
    p_init.add_argument("--dir", default="/workspace", help="Target Glance project directory")
    p_init.add_argument("--port", type=int, default=8282, help="Host port for BriefBox API & standalone web desk")
    p_init.add_argument("--image", default=DEFAULT_IMAGE, help="Container image name")
    p_init.add_argument("--tab-name", default="BriefBox", help="Navigation tab title (e.g. BriefBox / 简匣 / 阅读)")

    p_un = sub.add_parser("uninstall", help="Restore original Glance config backups")
    p_un.add_argument("--dir", default="/workspace", help="Target Glance project directory")

    args = parser.parse_args(argv)
    target_dir = os.path.abspath(args.dir)
    if args.cmd == "init":
        return do_init(target_dir, port=args.port, image=args.image, tab_name=args.tab_name)
    return do_uninstall(target_dir)


if __name__ == "__main__":
    import sys
    raise SystemExit(run_cli(sys.argv[1:]))
