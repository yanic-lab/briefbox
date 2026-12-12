#!/usr/bin/env python3
"""Export built-in BriefBox feed packs to standalone OPML 2.0 and Glance YAML files (`packs/<pack-id>/`).

Each generated bundle contains:
  - `<pack-id>.opml`              : Standard OPML 2.0 subscription file (importable into BriefBox / NetNewsWire)
  - `glance-terminal-<id>.yml`    : Ready-to-use Glance Bloomberg-style terminal config (Markets + BriefBox + Feeds)

Run:
  python3 tools/export_packs.py
"""
from __future__ import annotations

import datetime as dt
import html
import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT_DIR, "app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

from packs_catalog import INTELLIGENCE_PACKS  # noqa: E402


def render_pack_opml(pack: dict) -> str:
    now_str = dt.datetime.now(dt.timezone.utc).strftime("%a, %d %b %Y %H:%M:%S GMT")
    title = html.escape(f"BriefBox · {pack['nameZh']} ({pack['nameEn']})", quote=True)
    cat = html.escape(pack["categoryZh"], quote=True)
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<opml version="2.0">',
        "  <head>",
        f"    <title>{title}</title>",
        f"    <dateCreated>{now_str}</dateCreated>",
        "  </head>",
        "  <body>",
        f'    <outline text="{cat}" title="{cat}">',
    ]
    for fd in pack["feeds"]:
        ft = html.escape(fd["title"], quote=True)
        fu = html.escape(fd["url"], quote=True)
        lines.append(f'      <outline type="rss" text="{ft}" title="{ft}" xmlUrl="{fu}" />')
    lines += [
        "    </outline>",
        "  </body>",
        "</opml>",
        "",
    ]
    return "\n".join(lines)


def render_turnkey_glance_yml(pack: dict) -> str:
    lines = [
        f"# BriefBox Turnkey Terminal — {pack['nameZh']} ({pack['nameEn']})",
        "server:",
        "  assets-path: /app/assets",
        "",
        "document:",
        "  head: |",
        '    <link rel="stylesheet" href="/assets/briefbox.css?v=1">',
        '    <script defer src="/assets/briefbox.js?v=1"></script>',
        "",
        "theme:",
        "  background-color: 222 20 12",
        "  primary-color: 172 55 65",
        "  positive-color: 150 48 62",
        "  negative-color: 350 78 70",
        "  contrast-multiplier: 1.2",
        "  text-saturation-multiplier: 0.9",
        "  presets:",
        "    default-dark:",
        "      background-color: 216 18 14",
        "      primary-color: 210 75 70",
        "      positive-color: 145 45 60",
        "      negative-color: 355 70 68",
        "      contrast-multiplier: 1.15",
        "    github-dark:",
        "      background-color: 215 24 8",
        "      primary-color: 212 95 66",
        "      positive-color: 132 55 56",
        "      negative-color: 3 90 64",
        "      contrast-multiplier: 1.15",
        "      text-saturation-multiplier: 0.45",
        "",
        "pages:",
        "  - name: BriefBox",
        "    slug: reader",
        "    width: wide",
        "    columns:",
        "      - size: full",
        "        widgets:",
        "          - type: html",
        "            css-class: nnw-host-widget",
        "            source: |",
        '              <div id="briefbox-root"></div>',
        "",
        f'  - name: "{pack["categoryZh"]}"',
        f"    slug: {pack['slug']}",
        "    columns:",
        "      - size: small",
        "        widgets:",
        "          - type: clock",
        "            hour-format: 24h",
        "          - type: markets",
        '            title: "Market Watch"',
        "            cache: 30m",
        "            markets:",
    ]
    for m in pack.get("markets", []):
        lines.append(f'              - symbol: "{m["symbol"]}"')
        lines.append(f'                name: "{m["name"]}"')

    lines += [
        "      - size: full",
        "        widgets:",
        "          - type: rss",
        f'            title: "{pack["nameZh"]}"',
        "            style: detailed-list",
        "            limit: 25",
        "            collapse-after: 10",
        "            cache: 2h",
        "            feeds:",
    ]
    for fd in pack["feeds"]:
        lines.append(f'              - url: "{fd["url"]}"')
        lines.append(f'                title: "{fd["title"]}"')
        lines.append("                limit: 3")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    packs_root = os.path.join(ROOT_DIR, "packs")
    os.makedirs(packs_root, exist_ok=True)
    for p in INTELLIGENCE_PACKS:
        pdir = os.path.join(packs_root, p["id"])
        os.makedirs(pdir, exist_ok=True)
        opml_path = os.path.join(pdir, f"{p['id']}.opml")
        yml_path = os.path.join(pdir, f"glance-terminal-{p['id']}.yml")
        with open(opml_path, "w", encoding="utf-8") as f:
            f.write(render_pack_opml(p))
        with open(yml_path, "w", encoding="utf-8") as f:
            f.write(render_turnkey_glance_yml(p))
        print(f"[OK] Exported pack: {p['id']} ({len(p['feeds'])} feeds) -> {pdir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
