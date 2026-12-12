#!/usr/bin/env python3
"""BriefBox (简匣) — Personal Intelligence Center & 3-Pane RSS Engine.

Runs in three modes from one unified codebase:
  1. Glance Companion (`EDITION=community`): Embedded 3-pane tab + bidirectional Glance YAML manager
  2. Standalone Docker (`EDITION=community`): Self-hosted browser intelligence desk (`GET /`)
  3. Native Desktop Sidecar (`EDITION=desktop`): Tauri v2 backend for Windows / macOS / Linux
     with 20-feed Free Tier + offline RSA-2048 Pro License Key unlocking unlimited feeds & full packs.
"""
from __future__ import annotations

import concurrent.futures
import datetime as dt
import gc
import glob
import gzip
import hashlib
import html
import html.parser
import ipaddress
import json
import mimetypes
import os
import re
import signal
import socket
import sqlite3
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import xml.etree.ElementTree as ET
import zlib
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE_BUNDLE_DIR = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.dirname(os.path.abspath(__file__))
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

for _stream_name in ("stdout", "stderr"):
    _stream = getattr(sys, _stream_name, None)
    if _stream is not None and hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

from license_core import verify_license_key  # noqa: E402
from packs_catalog import INTELLIGENCE_PACKS, STARTER_PREVIEW_COUNT  # noqa: E402

STATIC_DIR = os.path.join(BASE_BUNDLE_DIR, "static")

PORT = int(os.environ.get("PORT", "8092"))
EDITION = os.environ.get("EDITION", "community").strip().lower()  # "community" | "desktop"
FREE_FEED_LIMIT = int(os.environ.get("FREE_FEED_LIMIT", "20"))
PURCHASE_URL = os.environ.get("BRIEFBOX_PURCHASE_URL", "https://ko-fi.com/s/002c51449c")

CONFIG_DIR = os.environ.get("CONFIG_DIR", "/app/config")
DATA_DIR = os.environ.get("DATA_DIR", "/app/data")
DB_PATH = os.path.join(DATA_DIR, "briefbox.db")
LEGACY_DB_PATH = os.path.join(DATA_DIR, "reader.db")
DOCKER_SOCK = os.environ.get("DOCKER_SOCK", "/var/run/docker.sock")
GLANCE_CONTAINER_NAME = os.environ.get("GLANCE_CONTAINER_NAME", "glance")

ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "").strip()
ALLOW_PRIVATE_NETWORK = os.environ.get("ALLOW_PRIVATE_NETWORK", "false").lower() in ("1", "true", "yes")
ALLOWED_INTERNAL_HOSTS = {
    h.strip().lower()
    for h in os.environ.get("ALLOWED_INTERNAL_HOSTS", "").split(",")
    if h.strip()
}

SYNC_INTERVAL_SEC = int(os.environ.get("SYNC_INTERVAL_SEC", str(20 * 60)))
FETCH_TIMEOUT_SEC = int(os.environ.get("FETCH_TIMEOUT_SEC", "14"))
MAX_WORKERS = int(os.environ.get("MAX_WORKERS", "6"))
MAX_ITEMS_PER_FEED = int(os.environ.get("MAX_ITEMS_PER_FEED", "80"))
INITIAL_UNREAD_WINDOW_SEC = 48 * 3600

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
)

SYSTEM_PAGE_FILES = {"glance.yml", "home.yml", "reader.yml", "subscriptions.yml"}
RESERVED_SLUGS = {
    "home", "reader", "subscriptions", "api", "assets", "static", "manifest.json", "glance", "desktop",
}
INTERNAL_TRENDING_PREFIX = "http://github-trending:8090/"

_db_write_lock = threading.Lock()
_config_write_lock = threading.Lock()
_sync_state_lock = threading.Lock()
_sync_running = False
_last_sync_at = 0
_last_config_mtime = 0.0
_reload_timer: threading.Timer | None = None
_reload_lock = threading.Lock()

_SSL_CTX = ssl.create_default_context()
_SSL_UNVERIFIED_CTX = ssl._create_unverified_context()

_BLOCKED_NETWORKS = [
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
]
_FAKE_IP_NET = ipaddress.ip_network("198.18.0.0/15")


def msg_i18n(lang: str, en: str, zh: str) -> str:
    return zh if lang == "zh" else en


def is_blocked_ip(ip_str: str, is_ip_literal: bool) -> bool:
    ip_obj = ipaddress.ip_address(ip_str)
    if ip_obj.version == 6 and ip_obj.ipv4_mapped:
        ip_obj = ip_obj.ipv4_mapped
    if not is_ip_literal and ip_obj.version == 4 and ip_obj in _FAKE_IP_NET:
        return False
    if any(ip_obj in net for net in _BLOCKED_NETWORKS):
        return True
    if is_ip_literal and ip_obj.version == 4 and ip_obj in _FAKE_IP_NET:
        return True
    return ip_obj.is_multicast or ip_obj.is_unspecified


def check_url_ssrf_safe(url: str, lang: str = "en") -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError(
            msg_i18n(lang, "URL must start with http:// or https://", "请输入以 http:// 或 https:// 开头的地址")
        )
    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValueError(msg_i18n(lang, "Invalid URL hostname", "无效的 URL 主机名"))

    if ALLOW_PRIVATE_NETWORK or hostname in ALLOWED_INTERNAL_HOSTS:
        return

    is_literal = False
    try:
        ipaddress.ip_address(hostname)
        is_literal = True
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(
            msg_i18n(lang, f"DNS resolution failed for {hostname}", f"域名解析失败: {hostname}")
        ) from exc

    for info in infos:
        ip_str = info[4][0]
        if is_blocked_ip(ip_str, is_literal):
            raise ValueError(
                msg_i18n(
                    lang,
                    f"Blocked private/internal address ({hostname}). Set ALLOW_PRIVATE_NETWORK=true or ALLOWED_INTERNAL_HOSTS to allow internal feeds.",
                    f"出于安全限制已拦截内网地址 ({hostname})；如需订阅容器内网源请配置 ALLOW_PRIVATE_NETWORK=true。",
                )
            )


def _active_db_path() -> str:
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(DB_PATH) and os.path.exists(LEGACY_DB_PATH):
        return LEGACY_DB_PATH
    return DB_PATH


def connect_db() -> sqlite3.Connection:
    conn = sqlite3.connect(_active_db_path(), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA temp_store=MEMORY;")
    conn.execute("PRAGMA cache_size=-4000;")
    return conn


def init_db() -> None:
    with _db_write_lock:
        conn = connect_db()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS feeds (
                    id TEXT PRIMARY KEY,
                    url TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    category_slug TEXT DEFAULT '',
                    site_url TEXT DEFAULT '',
                    custom_headers TEXT DEFAULT '{}',
                    etag TEXT DEFAULT '',
                    last_modified TEXT DEFAULT '',
                    last_checked_at INTEGER DEFAULT 0,
                    last_error TEXT DEFAULT '',
                    initial_synced INTEGER DEFAULT 0,
                    active INTEGER DEFAULT 1
                );

                CREATE TABLE IF NOT EXISTS entries (
                    id TEXT PRIMARY KEY,
                    feed_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    url TEXT NOT NULL,
                    author TEXT DEFAULT '',
                    summary TEXT DEFAULT '',
                    content_html TEXT DEFAULT '',
                    extracted_html TEXT DEFAULT '',
                    published_at INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    is_read INTEGER DEFAULT 0,
                    is_starred INTEGER DEFAULT 0
                );

                CREATE INDEX IF NOT EXISTS idx_entries_feed_pub
                    ON entries(feed_id, published_at DESC);
                CREATE INDEX IF NOT EXISTS idx_entries_unread
                    ON entries(is_read, published_at DESC);
                CREATE INDEX IF NOT EXISTS idx_entries_starred
                    ON entries(is_starred, published_at DESC);
                CREATE INDEX IF NOT EXISTS idx_entries_pub
                    ON entries(published_at DESC);
                """
            )
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(feeds)").fetchall()}
            if "category_slug" not in cols:
                conn.execute("ALTER TABLE feeds ADD COLUMN category_slug TEXT DEFAULT ''")
            conn.commit()
        finally:
            conn.close()


def get_license_status(conn: sqlite3.Connection) -> dict:
    row = conn.execute("SELECT value FROM settings WHERE key = 'license_key'").fetchone()
    saved_key = (row["value"] if row else "").strip()
    if saved_key:
        ok, payload, _ = verify_license_key(saved_key)
        if ok and payload:
            return {
                "edition": EDITION,
                "isPro": True,
                "plan": payload.get("plan", "lifetime"),
                "serial": payload.get("id", ""),
                "label": payload.get("label", ""),
                "exp": payload.get("exp", 0),
                "feedLimit": None,
                "purchaseUrl": PURCHASE_URL,
            }

    if EDITION != "desktop":
        # Open-source Docker / Glance community edition has no feed limit
        return {
            "edition": "community",
            "isPro": True,
            "plan": "community",
            "serial": "",
            "label": "Community Open-Source",
            "exp": 0,
            "feedLimit": None,
            "purchaseUrl": PURCHASE_URL,
        }

    return {
        "edition": "desktop",
        "isPro": False,
        "plan": "free",
        "serial": "",
        "label": "",
        "exp": 0,
        "feedLimit": FREE_FEED_LIMIT,
        "purchaseUrl": PURCHASE_URL,
    }


def short_hash(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8", "replace")).hexdigest()[:16]


def yaml_quote(value: str) -> str:
    return '"' + str(value).replace("\\", "\\\\").replace('"', '\\"') + '"'


def unquote_yaml(value: str) -> str:
    v = value.strip()
    if len(v) >= 2 and ((v[0] == '"' and v[-1] == '"') or (v[0] == "'" and v[-1] == "'")):
        inner = v[1:-1]
        if v[0] == '"':
            inner = inner.replace('\\"', '"').replace("\\\\", "\\")
        return inner
    return v


def infer_site_url(feed_url: str) -> str:
    if feed_url.startswith("http://github-trending:"):
        return "https://github.com/trending"
    p = urllib.parse.urlparse(feed_url)
    if p.scheme and p.netloc:
        if "feeds.feedburner.com/ign" in feed_url:
            return "https://www.ign.com"
        if "hnrss.org" in p.netloc:
            return "https://news.ycombinator.com"
        return f"{p.scheme}://{p.netloc}"
    return ""


def domain_of(url: str) -> str:
    p = urllib.parse.urlparse(url)
    host = p.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    return host


# ---------------------------------------------------------------------------
# Glance YAML Config Discovery & Modularization
# ---------------------------------------------------------------------------


def ensure_modular_glance_config(config_dir: str) -> None:
    os.makedirs(config_dir, exist_ok=True)
    glance_yml = os.path.join(config_dir, "glance.yml")
    if not os.path.isfile(glance_yml):
        default_feeds_yml = os.path.join(config_dir, "tech.yml")
        if not os.path.isfile(default_feeds_yml):
            with open(default_feeds_yml, "w", encoding="utf-8") as f:
                f.write(
                    render_fresh_rss_category_page(
                        "Tech & AI",
                        "tech",
                        [
                            {"url": "https://openai.com/news/rss.xml", "title": "OpenAI News"},
                            {"url": "https://selfh.st/rss/", "title": "selfh.st"},
                            {"url": "https://github.blog/feed/", "title": "GitHub Blog"},
                            {"url": "https://arstechnica.com/feed/", "title": "Ars Technica"},
                        ],
                    )
                )
        with open(glance_yml, "w", encoding="utf-8") as f:
            f.write("pages:\n  - $include: reader.yml\n  - $include: tech.yml\n")
        reader_yml = os.path.join(config_dir, "reader.yml")
        if not os.path.isfile(reader_yml):
            with open(reader_yml, "w", encoding="utf-8") as f:
                f.write(
                    "- name: BriefBox\n"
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
        return

    with open(glance_yml, encoding="utf-8") as f:
        lines = f.read().splitlines()

    pages_idx = -1
    for idx, ln in enumerate(lines):
        if re.match(r"^pages:\s*$", ln):
            pages_idx = idx
            break
    if pages_idx == -1:
        return

    end_idx = pages_idx + 1
    while end_idx < len(lines):
        ln = lines[end_idx]
        if ln and not ln[0].isspace() and not ln.lstrip().startswith("#"):
            break
        end_idx += 1

    page_lines = lines[pages_idx + 1 : end_idx]
    has_inline_page = any(re.match(r"^\s*-\s+name:\s*", ln) for ln in page_lines)
    if not has_inline_page:
        return

    new_includes: list[str] = []
    used_slugs: set[str] = set()
    i = 0
    n = len(page_lines)
    while i < n:
        ln = page_lines[i]
        m_inc = re.match(r"^\s*-\s+\$include:\s*(\S+)\s*$", ln)
        if m_inc:
            inc_file = unquote_yaml(m_inc.group(1))
            new_includes.append(inc_file)
            used_slugs.add(os.path.splitext(inc_file)[0])
            i += 1
            continue

        m_inline = re.match(r"^(\s*)-\s+name:\s*(.+?)\s*$", ln)
        if m_inline:
            p_indent = len(m_inline.group(1))
            p_name = unquote_yaml(m_inline.group(2))
            j = i + 1
            while j < n:
                s = page_lines[j].strip()
                if s and not s.startswith("#"):
                    ci = len(page_lines[j]) - len(page_lines[j].lstrip(" "))
                    if ci <= p_indent:
                        break
                j += 1

            raw_block = page_lines[i:j]
            dedented = [raw_block[0][p_indent:]]
            for bl in raw_block[1:]:
                dedented.append(bl[p_indent:] if len(bl) >= p_indent else bl)

            p_slug = ""
            for dl in dedented[:6]:
                ms = re.match(r"^\s+slug:\s*(.+?)\s*$", dl)
                if ms:
                    p_slug = unquote_yaml(ms.group(1))
                    break
            if not p_slug:
                if len(new_includes) == 0 and p_name.lower() in ("home", "首页", "dashboard"):
                    p_slug = "home"
                else:
                    p_slug = make_unique_slug("", p_name, used_slugs, config_dir)
                dedented.insert(1, f"  slug: {p_slug}")

            used_slugs.add(p_slug)
            fname = f"{p_slug}.yml"
            target_file = os.path.join(config_dir, fname)
            if not os.path.exists(target_file):
                with open(target_file, "w", encoding="utf-8") as pf:
                    pf.write("\n".join(dedented).rstrip() + "\n")
            new_includes.append(fname)
            i = j
            continue

        i += 1

    if new_includes:
        bak_path = glance_yml + ".pre-modular.bak"
        if not os.path.exists(bak_path):
            with open(bak_path, "w", encoding="utf-8") as bf:
                bf.write("\n".join(lines) + "\n")
        inc_section = ["pages:"] + [f"  - $include: {fn}" for fn in new_includes]
        updated = lines[:pages_idx] + inc_section + lines[end_idx:]
        with open(glance_yml, "w", encoding="utf-8") as gf:
            gf.write("\n".join(updated).rstrip() + "\n")


def read_page_header(path: str) -> tuple[str, str]:
    name = ""
    slug = ""
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                if not name:
                    m = re.match(r"^-\s+name:\s*(.+?)\s*$", line)
                    if m:
                        name = unquote_yaml(m.group(1))
                        continue
                if not slug:
                    m2 = re.match(r"^\s+slug:\s*(.+?)\s*$", line)
                    if m2:
                        slug = unquote_yaml(m2.group(1))
                        break
    except OSError:
        pass
    if not slug:
        slug = os.path.splitext(os.path.basename(path))[0]
    if not name:
        name = slug
    return name, slug


def list_category_pages(config_dir: str) -> list[dict]:
    ensure_modular_glance_config(config_dir)
    glance_yml = os.path.join(config_dir, "glance.yml")
    included_files: list[str] = []
    if os.path.isfile(glance_yml):
        try:
            with open(glance_yml, encoding="utf-8") as f:
                in_pages = False
                for line in f:
                    if re.match(r"^pages:\s*$", line):
                        in_pages = True
                        continue
                    if in_pages:
                        if line and not line[0].isspace() and not line.lstrip().startswith("#"):
                            break
                        m = re.match(r"^\s*-\s+\$include:\s*(\S+)\s*$", line)
                        if m:
                            included_files.append(unquote_yaml(m.group(1)))
        except OSError:
            pass

    categories: list[dict] = []
    seen_files: set[str] = set()
    for fname in included_files:
        if fname in SYSTEM_PAGE_FILES or fname in seen_files:
            continue
        full = os.path.join(config_dir, fname)
        if not os.path.isfile(full):
            continue
        seen_files.add(fname)
        name, slug = read_page_header(full)
        categories.append(
            {
                "slug": slug,
                "name": name,
                "file": fname,
                "order": len(categories),
            }
        )
    return categories


def extract_feeds_from_yaml_file(path: str) -> list[dict]:
    try:
        with open(path, encoding="utf-8") as f:
            lines = f.read().splitlines()
    except OSError:
        return []

    out: list[dict] = []
    i = 0
    n = len(lines)
    while i < n:
        m = re.match(r"^(\s*)-\s+url:\s*(.+?)\s*$", lines[i])
        if not m:
            i += 1
            continue
        indent = len(m.group(1))
        url = unquote_yaml(m.group(2))
        title = ""
        headers: dict[str, str] = {}
        j = i + 1
        while j < n:
            line = lines[j]
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                j += 1
                continue
            cur_indent = len(line) - len(line.lstrip(" "))
            if cur_indent <= indent:
                break
            tm = re.match(r"^\s*title:\s*(.+?)\s*$", line)
            if tm and not title:
                title = unquote_yaml(tm.group(1))
            hm = re.match(r"^(\s*)headers:\s*$", line)
            if hm:
                h_indent = len(hm.group(1))
                k = j + 1
                while k < n:
                    hline = lines[k]
                    hstrip = hline.strip()
                    if not hstrip or hstrip.startswith("#"):
                        k += 1
                        continue
                    hc_indent = len(hline) - len(hline.lstrip(" "))
                    if hc_indent <= h_indent:
                        break
                    kv = re.match(r"^\s*([A-Za-z0-9_-]+):\s*(.+?)\s*$", hline)
                    if kv:
                        headers[kv.group(1)] = unquote_yaml(kv.group(2))
                    k += 1
                j = k
                continue
            j += 1

        if not title:
            title = domain_of(url) or url
        if url.endswith(":8090/daily") and title in ("今日趋势", "GitHub Trending"):
            title = "GitHub Trending · 今日"
        elif url.endswith(":8090/weekly") and title == "本周":
            title = "GitHub Trending · 本周"
        elif url.endswith(":8090/monthly") and title == "本月":
            title = "GitHub Trending · 本月"

        out.append({"url": url, "title": title, "headers": headers})
        i = j
    return out


def parse_config_feeds(config_dir: str) -> list[dict]:
    categories = list_category_pages(config_dir)
    ordered_sources: list[tuple[str, str, str]] = [
        (os.path.join(config_dir, c["file"]), c["name"], c["slug"]) for c in categories
    ]
    home_path = os.path.join(config_dir, "home.yml")
    if os.path.isfile(home_path):
        fallback_cat = categories[0]["name"] if categories else "General"
        fallback_slug = categories[0]["slug"] if categories else "general"
        ordered_sources.append((home_path, fallback_cat, fallback_slug))

    seen_urls: dict[str, dict] = {}
    for path, cat_name, cat_slug in ordered_sources:
        for item in extract_feeds_from_yaml_file(path):
            url = item["url"]
            if url not in seen_urls:
                seen_urls[url] = {
                    "id": short_hash(url),
                    "url": url,
                    "title": item["title"],
                    "category": cat_name,
                    "category_slug": cat_slug,
                    "site_url": infer_site_url(url),
                    "headers": item["headers"],
                }
    return list(seen_urls.values())


def render_empty_category_page(name: str, slug: str) -> str:
    return "\n".join(
        [
            f"- name: {yaml_quote(name)}",
            f"  slug: {slug}",
            "  columns:",
            "    - size: full",
            "      widgets:",
            "        - type: html",
            "          source: |",
            '            <div class="widget" style="padding:2.4rem;text-align:center;color:var(--color-text-subdue);">',
            "              No RSS feeds in this category yet. Add feeds from BriefBox.",
            "            </div>",
            "",
        ]
    )


def render_fresh_rss_category_page(name: str, slug: str, feeds: list[dict]) -> str:
    lines = [
        f"- name: {yaml_quote(name)}",
        f"  slug: {slug}",
        "  columns:",
        "    - size: full",
        "      widgets:",
        "        - type: rss",
        f"          title: {yaml_quote(name)}",
        "          style: detailed-list",
        "          limit: 25",
        "          collapse-after: 10",
        "          cache: 3h",
        "          feeds:",
    ]
    for fd in feeds:
        lines.append(f"            - url: {yaml_quote(fd['url'])}")
        lines.append(f"              title: {yaml_quote(fd['title'])}")
        lines.append("              limit: 4")
    lines.append("")
    return "\n".join(lines)


def _find_block_end(lines: list[str], start_idx: int, item_indent: int) -> int:
    j = start_idx + 1
    n = len(lines)
    while j < n:
        stripped = lines[j].strip()
        if not stripped or stripped.startswith("#"):
            j += 1
            continue
        cur_indent = len(lines[j]) - len(lines[j].lstrip(" "))
        if cur_indent <= item_indent:
            break
        j += 1
    return j


def _prune_empty_widgets_and_columns(
    lines: list[str], is_category_page: bool, page_name: str, page_slug: str
) -> list[str]:
    changed = True
    while changed:
        changed = False
        i = 0
        while i < len(lines):
            m_rss = re.match(r"^(\s*)-\s+type:\s*rss\s*$", lines[i])
            if m_rss:
                w_indent = len(m_rss.group(1))
                end_i = _find_block_end(lines, i, w_indent)
                has_url = any(re.match(r"^\s*-\s+url:\s*\S+", lines[k]) for k in range(i + 1, end_i))
                if not has_url:
                    del lines[i:end_i]
                    changed = True
                    continue
            i += 1

        i = 0
        while i < len(lines):
            m_grp = re.match(r"^(\s*)-\s+type:\s*group\s*$", lines[i])
            if m_grp:
                g_indent = len(m_grp.group(1))
                end_i = _find_block_end(lines, i, g_indent)
                has_child = any(re.match(r"^\s*-\s+type:\s*\S+", lines[k]) for k in range(i + 1, end_i))
                if not has_child:
                    del lines[i:end_i]
                    changed = True
                    continue
            i += 1

        i = 0
        while i < len(lines):
            m_col = re.match(r"^(\s*)-\s+size:\s*(small|full)\s*$", lines[i])
            if m_col:
                c_indent = len(m_col.group(1))
                end_i = _find_block_end(lines, i, c_indent)
                has_widget = any(re.match(r"^\s*-\s+type:\s*\S+", lines[k]) for k in range(i + 1, end_i))
                if not has_widget:
                    del lines[i:end_i]
                    changed = True
                    continue
            i += 1

    col_indices = [
        idx for idx, ln in enumerate(lines) if re.match(r"^\s*-\s+size:\s*(small|full)\s*$", ln)
    ]
    if not col_indices and is_category_page:
        return render_empty_category_page(page_name, page_slug).splitlines()

    has_full = any(re.match(r"^\s*-\s+size:\s*full\s*$", lines[idx]) for idx in col_indices)
    if col_indices and not has_full:
        first_col = col_indices[0]
        lines[first_col] = re.sub(r"size:\s*small", "size: full", lines[first_col])

    return lines


def add_feed_to_category_yaml(
    path: str, cat_name: str, cat_slug: str, feed_url: str, feed_title: str
) -> None:
    if not os.path.isfile(path):
        with open(path, "w", encoding="utf-8") as f:
            f.write(render_fresh_rss_category_page(cat_name, cat_slug, [{"url": feed_url, "title": feed_title}]))
        return

    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()

    has_rss_widget = any(re.match(r"^\s*-\s+type:\s*rss\s*$", ln) for ln in lines)
    if not has_rss_widget:
        with open(path, "w", encoding="utf-8") as f:
            f.write(render_fresh_rss_category_page(cat_name, cat_slug, [{"url": feed_url, "title": feed_title}]))
        return

    existing = extract_feeds_from_yaml_file(path)
    if any(it["url"] == feed_url for it in existing):
        update_or_remove_feed_in_yaml(
            path, feed_url, new_url=feed_url, new_title=feed_title, is_category_page=True
        )
        return

    target_rss_idx = -1
    in_full_col = False
    for idx, ln in enumerate(lines):
        m_col = re.match(r"^\s*-\s+size:\s*(small|full)\s*$", ln)
        if m_col:
            in_full_col = m_col.group(1) == "full"
        if re.match(r"^\s*-\s+type:\s*rss\s*$", ln):
            if target_rss_idx == -1:
                target_rss_idx = idx
            if in_full_col:
                target_rss_idx = idx
                break

    w_indent = len(lines[target_rss_idx]) - len(lines[target_rss_idx].lstrip(" "))
    w_end = _find_block_end(lines, target_rss_idx, w_indent)

    feeds_key_idx = -1
    feeds_indent = w_indent + 2
    for k in range(target_rss_idx + 1, w_end):
        m_f = re.match(r"^(\s*)feeds:\s*$", lines[k])
        if m_f:
            feeds_key_idx = k
            feeds_indent = len(m_f.group(1))
            break

    if feeds_key_idx == -1:
        insert_at = w_end
        item_pad = " " * (w_indent + 4)
        new_block = [
            " " * (w_indent + 2) + "feeds:",
            f"{item_pad}- url: {yaml_quote(feed_url)}",
            f"{item_pad}  title: {yaml_quote(feed_title)}",
            f"{item_pad}  limit: 4",
        ]
    else:
        insert_at = _find_block_end(lines, feeds_key_idx, feeds_indent)
        item_indent = feeds_indent + 2
        for k in range(feeds_key_idx + 1, insert_at):
            m_u = re.match(r"^(\s*)-\s+url:\s*", lines[k])
            if m_u:
                item_indent = len(m_u.group(1))
                break
        item_pad = " " * item_indent
        new_block = [
            f"{item_pad}- url: {yaml_quote(feed_url)}",
            f"{item_pad}  title: {yaml_quote(feed_title)}",
            f"{item_pad}  limit: 4",
        ]

    lines[insert_at:insert_at] = new_block
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def update_or_remove_feed_in_yaml(
    path: str,
    target_url: str,
    new_url: str | None = None,
    new_title: str | None = None,
    is_category_page: bool = True,
) -> bool:
    if not os.path.isfile(path):
        return False

    page_name, page_slug = read_page_header(path)
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()

    modified = False
    i = 0
    while i < len(lines):
        m = re.match(r"^(\s*)-\s+url:\s*(.+?)\s*$", lines[i])
        if not m:
            i += 1
            continue
        item_indent = len(m.group(1))
        u_val = unquote_yaml(m.group(2))
        if u_val != target_url:
            i += 1
            continue

        block_end = _find_block_end(lines, i, item_indent)
        modified = True

        if new_url is None and new_title is None:
            del lines[i:block_end]
            continue
        else:
            pad = " " * item_indent
            if new_url:
                lines[i] = f"{pad}- url: {yaml_quote(new_url)}"
            if new_title is not None:
                title_updated = False
                for k in range(i + 1, block_end):
                    if re.match(r"^\s*title:\s*", lines[k]):
                        t_indent = len(lines[k]) - len(lines[k].lstrip(" "))
                        lines[k] = " " * t_indent + f"title: {yaml_quote(new_title)}"
                        title_updated = True
                        break
                if not title_updated:
                    lines.insert(i + 1, f"{pad}  title: {yaml_quote(new_title)}")
                    block_end += 1
            i = block_end

    if not modified:
        return False

    if new_url is None and new_title is None:
        lines = _prune_empty_widgets_and_columns(lines, is_category_page, page_name, page_slug)

    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")
    return True


def update_category_page_header(path: str, new_name: str) -> None:
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()
    for idx, ln in enumerate(lines):
        if re.match(r"^-\s+name:\s*", ln):
            lines[idx] = f"- name: {yaml_quote(new_name)}"
            break
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")


def write_glance_pages_order(config_dir: str, category_files: list[str]) -> None:
    glance_yml = os.path.join(config_dir, "glance.yml")
    if not os.path.isfile(glance_yml):
        return
    with open(glance_yml, encoding="utf-8") as f:
        lines = f.read().splitlines()

    has_home = os.path.isfile(os.path.join(config_dir, "home.yml"))
    has_reader = os.path.isfile(os.path.join(config_dir, "reader.yml"))
    has_subs = os.path.isfile(os.path.join(config_dir, "subscriptions.yml"))

    final_includes: list[str] = []
    if has_home:
        final_includes.append("home.yml")
    if has_reader:
        final_includes.append("reader.yml")
    for fname in category_files:
        if os.path.isfile(os.path.join(config_dir, fname)):
            final_includes.append(fname)
    if has_subs:
        final_includes.append("subscriptions.yml")

    include_lines = ["pages:"] + [f"  - $include: {fn}" for fn in final_includes]

    pages_idx = -1
    for idx, ln in enumerate(lines):
        if re.match(r"^pages:\s*$", ln):
            pages_idx = idx
            break

    if pages_idx == -1:
        out_lines = lines + [""] + include_lines
    else:
        end_idx = pages_idx + 1
        while end_idx < len(lines):
            ln = lines[end_idx]
            if ln and not ln[0].isspace() and not ln.lstrip().startswith("#"):
                break
            end_idx += 1
        out_lines = lines[:pages_idx] + include_lines + lines[end_idx:]

    with open(glance_yml, "w", encoding="utf-8") as f:
        f.write("\n".join(out_lines).rstrip() + "\n")


def sync_home_nav_bookmarks(config_dir: str, categories: list[dict]) -> None:
    home_yml = os.path.join(config_dir, "home.yml")
    if not os.path.isfile(home_yml):
        return
    with open(home_yml, encoding="utf-8") as f:
        lines = f.read().splitlines()

    sub_group_idx = -1
    group_indent = 12
    for idx, ln in enumerate(lines):
        m = re.match(r"^(\s*)-\s+title:\s*订阅\s*$", ln)
        if m:
            sub_group_idx = idx
            group_indent = len(m.group(1))
            break

    if sub_group_idx == -1:
        return

    end_idx = _find_block_end(lines, sub_group_idx, group_indent)
    gpad = " " * group_indent
    lpad = " " * (group_indent + 4)

    replacement = [
        f"{gpad}- title: 订阅",
        f"{gpad}  same-tab: true",
        f"{gpad}  links:",
        f"{lpad}- title: 三栏阅读器",
        f"{lpad}  url: /reader",
        f"{lpad}- title: 全部订阅源",
        f"{lpad}  url: /subscriptions",
    ]
    for c in categories:
        replacement.append(f"{lpad}- title: {yaml_quote(c['name'])}")
        replacement.append(f"{lpad}  url: /{c['slug']}")

    lines[sub_group_idx:end_idx] = replacement
    with open(home_yml, "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")


def regenerate_subscriptions_yml(config_dir: str) -> None:
    target = os.path.join(config_dir, "subscriptions.yml")
    if not os.path.isfile(target):
        return

    feeds = parse_config_feeds(config_dir)
    entries: list[tuple[str, str]] = []
    for fd in feeds:
        url = fd["url"]
        if url.startswith(INTERNAL_TRENDING_PREFIX):
            display = "http://localhost:8281/" + url.rsplit("/", 1)[-1]
        else:
            display = url
        entries.append((fd["title"], display))
    entries.sort(key=lambda e: e[0].lower())

    n = len(entries)
    out = [
        "# AUTO-GENERATED — synced automatically by BriefBox.",
        f"# Total: {n} feeds.",
        "- name: 全部订阅",
        "  slug: subscriptions",
        "  columns:",
    ]

    if n == 0:
        out += [
            "    - size: full",
            "      widgets:",
            "        - type: html",
            "          source: |",
            '            <div class="widget" style="padding:2rem;text-align:center;">No feeds yet</div>',
        ]
    else:
        size = (n + 2) // 3
        chunks = [entries[i * size : (i + 1) * size] for i in range(3)]
        non_empty = [(idx, ch) for idx, ch in enumerate(chunks) if ch]
        sizes = ["small", "full", "small"]
        if len(non_empty) == 1:
            col_defs = [("full", non_empty[0][0], non_empty[0][1])]
        elif len(non_empty) == 2:
            col_defs = [
                ("full", non_empty[0][0], non_empty[0][1]),
                ("small", non_empty[1][0], non_empty[1][1]),
            ]
        else:
            col_defs = [(sizes[idx], idx, ch) for idx, ch in non_empty]

        for size_name, orig_idx, chunk in col_defs:
            start = orig_idx * size + 1
            end = start + len(chunk) - 1
            label = f"订阅源 {start}–{end} / 共 {n}"
            out += [
                f"    - size: {size_name}",
                "      widgets:",
                "        - type: bookmarks",
                f"          title: {yaml_quote(label)}",
                "          groups:",
                "            - links:",
            ]
            for title, url in chunk:
                out.append(f"                - title: {yaml_quote(title)}")
                out.append(f"                  url: {yaml_quote(url)}")

    with open(target, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


def touch_glance_yml_for_watcher(config_dir: str) -> None:
    glance_yml = os.path.join(config_dir, "glance.yml")
    if not os.path.isfile(glance_yml):
        return
    try:
        with open(glance_yml, encoding="utf-8") as f:
            content = f.read()
        with open(glance_yml, "w", encoding="utf-8") as f:
            f.write(content)
    except OSError:
        pass


def sync_all_glance_aux_files(config_dir: str) -> list[dict]:
    categories = list_category_pages(config_dir)
    sync_home_nav_bookmarks(config_dir, categories)
    regenerate_subscriptions_yml(config_dir)
    touch_glance_yml_for_watcher(config_dir)
    return categories


def _do_restart_glance_container() -> None:
    if not DOCKER_SOCK or not os.path.exists(DOCKER_SOCK):
        return
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
            s.settimeout(8)
            s.connect(DOCKER_SOCK)
            req = (
                f"POST /containers/{GLANCE_CONTAINER_NAME}/restart?t=1 HTTP/1.1\r\n"
                "Host: localhost\r\n"
                "Content-Length: 0\r\n"
                "Connection: close\r\n\r\n"
            ).encode("utf-8")
            s.sendall(req)
            resp = s.recv(512).decode("utf-8", "replace")
            status_line = resp.splitlines()[0] if resp else ""
            print(f"[glance-sync] restarted {GLANCE_CONTAINER_NAME}: {status_line}", flush=True)
    except Exception as exc:
        print(f"[glance-sync] socket reload skipped: {exc}", flush=True)


def schedule_glance_reload() -> bool:
    global _reload_timer
    if EDITION == "desktop" or not DOCKER_SOCK or not os.path.exists(DOCKER_SOCK):
        return False
    with _reload_lock:
        if _reload_timer is not None:
            _reload_timer.cancel()
        _reload_timer = threading.Timer(0.35, _do_restart_glance_container)
        _reload_timer.daemon = True
        _reload_timer.start()
    return True


def make_unique_slug(
    raw_slug: str, raw_name: str, existing_slugs: set[str], config_dir: str | None = None
) -> str:
    cdir = config_dir or CONFIG_DIR
    candidate = re.sub(r"[^a-z0-9-]+", "-", raw_slug.strip().lower()).strip("-")
    if not candidate:
        ascii_from_name = re.sub(r"[^a-z0-9-]+", "-", raw_name.strip().lower()).strip("-")
        candidate = ascii_from_name if ascii_from_name else "tab-" + short_hash(raw_name)[:6]
    candidate = candidate[:28].strip("-") or ("tab-" + short_hash(raw_name)[:6])
    base = candidate
    seq = 2
    while (
        candidate in RESERVED_SLUGS
        or candidate in existing_slugs
        or os.path.exists(os.path.join(cdir, f"{candidate}.yml"))
    ):
        candidate = f"{base}-{seq}"
        seq += 1
    return candidate


# ---------------------------------------------------------------------------
# OPML 2.0 Import & Export
# ---------------------------------------------------------------------------


def build_opml_xml(config_dir: str) -> str:
    categories = list_category_pages(config_dir)
    feeds = parse_config_feeds(config_dir)
    by_slug: dict[str, list[dict]] = {c["slug"]: [] for c in categories}
    for fd in feeds:
        by_slug.setdefault(fd["category_slug"], []).append(fd)

    now_str = dt.datetime.now(dt.timezone.utc).strftime("%a, %d %b %Y %H:%M:%S GMT")
    out = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<opml version="2.0">',
        "  <head>",
        "    <title>BriefBox Intelligence Subscriptions</title>",
        f"    <dateCreated>{now_str}</dateCreated>",
        "  </head>",
        "  <body>",
    ]
    for cat in categories:
        cname = html.escape(cat["name"], quote=True)
        out.append(f'    <outline text="{cname}" title="{cname}">')
        for fd in by_slug.get(cat["slug"], []):
            ftitle = html.escape(fd["title"], quote=True)
            furl = html.escape(fd["url"], quote=True)
            surl = html.escape(fd.get("site_url") or "", quote=True)
            out.append(
                f'      <outline type="rss" text="{ftitle}" title="{ftitle}" xmlUrl="{furl}" htmlUrl="{surl}" />'
            )
        out.append("    </outline>")
    out += ["  </body>", "</opml>", ""]
    return "\n".join(out)


def parse_opml_xml(opml_text: str, default_category: str = "Imported") -> list[dict]:
    root = sanitize_xml_bytes(opml_text.encode("utf-8", "replace"))
    body = None
    for ch in root:
        if local_tag(ch.tag) == "body":
            body = ch
            break
    if body is None:
        raise ValueError("Invalid OPML file: missing <body>")

    extracted: list[dict] = []

    def walk(node: ET.Element, current_folder: str) -> None:
        for child in node:
            if local_tag(child.tag) != "outline":
                continue
            xml_url = ""
            title = ""
            for k, v in child.attrib.items():
                kl = k.lower()
                if kl == "xmlurl":
                    xml_url = v.strip()
                elif kl in ("title", "text") and not title:
                    title = v.strip()
            if xml_url:
                extracted.append(
                    {
                        "category": current_folder or default_category,
                        "title": title or domain_of(xml_url) or xml_url,
                        "url": xml_url,
                    }
                )
            else:
                folder_name = title or current_folder
                walk(child, folder_name)

    walk(body, default_category)
    return extracted


# ---------------------------------------------------------------------------
# DB <-> Config Sync & Feed Parsing
# ---------------------------------------------------------------------------


def sync_config_to_db(force: bool = False) -> int:
    global _last_config_mtime
    ensure_modular_glance_config(CONFIG_DIR)
    ymls = glob.glob(os.path.join(CONFIG_DIR, "*.yml"))
    max_mtime = max((os.path.getmtime(p) for p in ymls), default=0.0)
    if not force and max_mtime <= _last_config_mtime and _last_config_mtime > 0:
        return 0

    feeds = parse_config_feeds(CONFIG_DIR)
    with _db_write_lock:
        conn = connect_db()
        try:
            active_ids = []
            for fd in feeds:
                active_ids.append(fd["id"])
                conn.execute(
                    """
                    INSERT INTO feeds (id, url, title, category, category_slug, site_url, custom_headers, active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                    ON CONFLICT(url) DO UPDATE SET
                        title = excluded.title,
                        category = excluded.category,
                        category_slug = excluded.category_slug,
                        site_url = CASE WHEN feeds.site_url = '' THEN excluded.site_url ELSE feeds.site_url END,
                        custom_headers = excluded.custom_headers,
                        active = 1
                    """,
                    (
                        fd["id"],
                        fd["url"],
                        fd["title"],
                        fd["category"],
                        fd["category_slug"],
                        fd["site_url"],
                        json.dumps(fd["headers"], ensure_ascii=False),
                    ),
                )
            if active_ids:
                placeholders = ",".join("?" for _ in active_ids)
                conn.execute(
                    f"UPDATE feeds SET active = 0 WHERE id NOT IN ({placeholders})",
                    active_ids,
                )
            else:
                conn.execute("UPDATE feeds SET active = 0")
            conn.commit()
        finally:
            conn.close()

    _last_config_mtime = max_mtime
    return len(feeds)


def strip_html_to_summary(raw_html: str, max_len: int = 160) -> str:
    if not raw_html:
        return ""
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        return text[: max_len - 1].rstrip() + "…"
    return text


def parse_timestamp(raw: str, fallback: int) -> int:
    if not raw:
        return fallback
    s = raw.strip()
    now = int(time.time())
    try:
        dt_obj = parsedate_to_datetime(s)
        if dt_obj.tzinfo is None:
            dt_obj = dt_obj.replace(tzinfo=dt.timezone.utc)
        return min(int(dt_obj.timestamp()), now + 60)
    except Exception:
        pass
    try:
        iso = s.replace("Z", "+00:00")
        dt_obj = dt.datetime.fromisoformat(iso)
        if dt_obj.tzinfo is None:
            dt_obj = dt_obj.replace(tzinfo=dt.timezone.utc)
        return min(int(dt_obj.timestamp()), now + 60)
    except Exception:
        pass
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            dt_obj = dt.datetime.strptime(s[:19], fmt).replace(tzinfo=dt.timezone.utc)
            return min(int(dt_obj.timestamp()), now + 60)
        except Exception:
            continue
    return fallback


def local_tag(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[1].lower()
    return tag.lower()


def text_of(elem: ET.Element | None) -> str:
    if elem is None:
        return ""
    return ("".join(elem.itertext()) or "").strip()


def sanitize_xml_bytes(raw: bytes) -> ET.Element:
    data = raw.lstrip(b"\xef\xbb\xbf \t\r\n")
    try:
        return ET.fromstring(data)
    except ET.ParseError:
        enc = "utf-8"
        m = re.search(br'encoding=["\']([A-Za-z0-9._-]+)["\']', data[:250])
        if m:
            enc = m.group(1).decode("ascii", "ignore") or "utf-8"
        try:
            txt = data.decode(enc, "replace")
        except LookupError:
            txt = data.decode("utf-8", "replace")
        txt = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", txt)
        txt = re.sub(r"&(?!(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]{1,31});)", "&amp;", txt)
        txt = re.sub(r'(<\?xml[^>]*?)\s+encoding=["\'][^"\']+["\']', r"\1", txt, count=1)
        return ET.fromstring(txt)


def parse_feed_xml(raw: bytes, feed_url: str) -> tuple[str, str, list[dict]]:
    root = sanitize_xml_bytes(raw)
    rtag = local_tag(root.tag)
    now = int(time.time())
    feed_title = ""
    site_url = ""
    parsed_items: list[dict] = []

    if rtag == "feed":
        for child in root:
            ctag = local_tag(child.tag)
            if ctag == "title" and not feed_title:
                feed_title = html.unescape(text_of(child)).strip()
            elif ctag == "link":
                rel = (child.attrib.get("rel") or "alternate").lower()
                href = (child.attrib.get("href") or "").strip()
                if rel == "alternate" and href and not site_url:
                    site_url = urllib.parse.urljoin(feed_url, href)
            elif ctag == "entry":
                title = ""
                link = ""
                guid = ""
                author = ""
                summary_html = ""
                content_html = ""
                pub_raw = ""
                upd_raw = ""
                thumb_url = ""

                for sub in child:
                    stag = local_tag(sub.tag)
                    if stag == "title":
                        title = html.unescape(text_of(sub))
                    elif stag == "id":
                        guid = text_of(sub)
                    elif stag == "link":
                        rel = (sub.attrib.get("rel") or "alternate").lower()
                        href = (sub.attrib.get("href") or "").strip()
                        ltype = (sub.attrib.get("type") or "").lower()
                        if href:
                            resolved = urllib.parse.urljoin(feed_url, href)
                            if rel == "alternate" and not link:
                                link = resolved
                            elif not link and rel not in ("self", "enclosure", "hub"):
                                link = resolved
                            elif rel == "enclosure" and ltype.startswith("image/") and not thumb_url:
                                thumb_url = resolved
                    elif stag == "summary":
                        summary_html = text_of(sub)
                    elif stag == "content":
                        content_html = text_of(sub)
                    elif stag in ("published", "issued"):
                        pub_raw = text_of(sub)
                    elif stag == "updated":
                        upd_raw = text_of(sub)
                    elif stag == "author":
                        for a in sub:
                            if local_tag(a.tag) == "name":
                                author = text_of(a)
                                break
                        if not author:
                            author = text_of(sub)
                    elif stag in ("thumbnail", "content") and "medium" in sub.attrib:
                        u = sub.attrib.get("url") or ""
                        if u and not thumb_url:
                            thumb_url = urllib.parse.urljoin(feed_url, u)

                body = content_html if len(content_html) >= len(summary_html) else summary_html
                if thumb_url and thumb_url not in body:
                    body = f'<p><img src="{html.escape(thumb_url, quote=True)}" alt=""></p>' + body
                pub_ts = parse_timestamp(pub_raw or upd_raw, now - len(parsed_items))
                if not link and guid.startswith("http"):
                    link = guid
                if not title:
                    title = strip_html_to_summary(body, 80) or "(Untitled)"

                parsed_items.append(
                    {
                        "guid": guid or link or title,
                        "title": title.strip(),
                        "url": link or feed_url,
                        "author": author.strip(),
                        "summary": strip_html_to_summary(summary_html or body, 160),
                        "content_html": body or summary_html,
                        "published_at": pub_ts,
                    }
                )
    elif rtag in ("rss", "rdf"):
        channel = None
        for child in root:
            if local_tag(child.tag) == "channel":
                channel = child
                break

        item_nodes: list[ET.Element] = []
        if channel is not None:
            for child in channel:
                ctag = local_tag(child.tag)
                if ctag == "title" and not feed_title:
                    feed_title = html.unescape(text_of(child)).strip()
                elif ctag == "link" and not site_url:
                    val = text_of(child)
                    if val.startswith("http"):
                        site_url = val
                elif ctag == "item":
                    item_nodes.append(child)
        if not item_nodes:
            for child in root:
                if local_tag(child.tag) == "item":
                    item_nodes.append(child)

        for idx, item in enumerate(item_nodes):
            title = ""
            link = ""
            guid = ""
            author = ""
            desc_html = ""
            encoded_html = ""
            pub_raw = ""
            thumb_url = ""

            for sub in item:
                stag = local_tag(sub.tag)
                if stag == "title":
                    title = html.unescape(text_of(sub))
                elif stag == "link" and not link:
                    val = text_of(sub) or (sub.attrib.get("href") or "")
                    if val:
                        link = urllib.parse.urljoin(feed_url, val.strip())
                elif stag == "guid":
                    guid = text_of(sub)
                elif stag == "description":
                    desc_html = text_of(sub)
                elif stag == "encoded":
                    encoded_html = text_of(sub)
                elif stag in ("pubdate", "date", "published", "updated"):
                    if not pub_raw:
                        pub_raw = text_of(sub)
                elif stag in ("creator", "author"):
                    if not author:
                        author = text_of(sub)
                elif stag == "enclosure":
                    etype = (sub.attrib.get("type") or "").lower()
                    eurl = (sub.attrib.get("url") or "").strip()
                    if eurl and (
                        etype.startswith("image/") or re.search(r"\.(jpe?g|png|webp|gif)(\?|$)", eurl, re.I)
                    ):
                        thumb_url = urllib.parse.urljoin(feed_url, eurl)
                elif stag in ("thumbnail", "content"):
                    eurl = (sub.attrib.get("url") or "").strip()
                    etype = (sub.attrib.get("type") or sub.attrib.get("medium") or "").lower()
                    if eurl and not thumb_url and (
                        "image" in etype or stag == "thumbnail" or re.search(r"\.(jpe?g|png|webp)(\?|$)", eurl, re.I)
                    ):
                        thumb_url = urllib.parse.urljoin(feed_url, eurl)

            body = encoded_html if len(encoded_html) >= len(desc_html) else desc_html
            if thumb_url and thumb_url not in body:
                body = f'<p><img src="{html.escape(thumb_url, quote=True)}" alt=""></p>' + body
            pub_ts = parse_timestamp(pub_raw, now - idx)
            if not link and guid.startswith("http"):
                link = guid
            if not title:
                title = strip_html_to_summary(body, 80) or "(Untitled)"

            parsed_items.append(
                {
                    "guid": guid or link or title,
                    "title": title.strip(),
                    "url": link or feed_url,
                    "author": author.strip(),
                    "summary": strip_html_to_summary(desc_html or body, 160),
                    "content_html": body or desc_html,
                    "published_at": pub_ts,
                }
            )
    else:
        raise ValueError(f"Unsupported XML root <{rtag}>; expected RSS or Atom feed")

    return feed_title, site_url, parsed_items[:MAX_ITEMS_PER_FEED]


def decode_http_body(raw: bytes, content_encoding: str) -> bytes:
    enc = (content_encoding or "").lower()
    if "gzip" in enc:
        try:
            return gzip.decompress(raw)
        except Exception:
            return raw
    if "deflate" in enc:
        try:
            return zlib.decompress(raw)
        except Exception:
            try:
                return zlib.decompress(raw, -zlib.MAX_WBITS)
            except Exception:
                return raw
    return raw


def download_feed_raw(
    url: str, custom_headers: dict | None = None, etag: str = "", last_modified: str = ""
) -> tuple[bytes, str, str]:
    headers = {
        "User-Agent": UA,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "Accept-Encoding": "gzip, deflate",
        "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7",
    }
    if custom_headers:
        headers.update({str(k): str(v) for k, v in custom_headers.items()})
    if etag:
        headers["If-None-Match"] = etag
    if last_modified:
        headers["If-Modified-Since"] = last_modified

    req = urllib.request.Request(url, headers=headers)
    timeout = 28 if url.startswith("http://github-trending:") else FETCH_TIMEOUT_SEC
    ctx = _SSL_CTX if url.startswith("https://") else None
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            raw = decode_http_body(resp.read(4 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
            return raw, (resp.headers.get("ETag") or ""), (resp.headers.get("Last-Modified") or "")
    except urllib.error.URLError as ssl_err:
        if url.startswith("https://") and isinstance(ssl_err.reason, ssl.SSLCertVerificationError):
            with urllib.request.urlopen(req, timeout=timeout, context=_SSL_UNVERIFIED_CTX) as resp:
                raw = decode_http_body(resp.read(4 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
                return raw, (resp.headers.get("ETag") or ""), (resp.headers.get("Last-Modified") or "")
        raise


def fetch_single_feed(feed_row: dict, force: bool = False) -> dict:
    url = feed_row["url"]
    extra = {}
    try:
        parsed_h = json.loads(feed_row.get("custom_headers") or "{}")
        if isinstance(parsed_h, dict):
            extra = parsed_h
    except Exception:
        pass

    try:
        check_url_ssrf_safe(url)
        raw, etag, last_mod = download_feed_raw(
            url,
            custom_headers=extra,
            etag="" if force else (feed_row.get("etag") or ""),
            last_modified="" if force else (feed_row.get("last_modified") or ""),
        )
        feed_title, site_url, items = parse_feed_xml(raw, url)
        return {
            "feed_id": feed_row["id"],
            "status": "ok",
            "feed_title": feed_title,
            "site_url": site_url,
            "etag": etag,
            "last_modified": last_mod,
            "items": items,
            "initial_synced": feed_row["initial_synced"],
        }
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return {"feed_id": feed_row["id"], "status": "not_modified"}
        return {"feed_id": feed_row["id"], "status": "error", "error": f"HTTP {e.code}"}
    except Exception as e:
        return {"feed_id": feed_row["id"], "status": "error", "error": str(e)[:180]}


def persist_feed_fetch_result(conn: sqlite3.Connection, res: dict, now: int) -> int:
    fid = res["feed_id"]
    st = res["status"]
    unread_cutoff = now - INITIAL_UNREAD_WINDOW_SEC

    if st == "not_modified":
        conn.execute("UPDATE feeds SET last_checked_at = ?, last_error = '' WHERE id = ?", (now, fid))
        return 0
    if st == "error":
        conn.execute(
            "UPDATE feeds SET last_checked_at = ?, last_error = ? WHERE id = ?",
            (now, res.get("error", "fetch error"), fid),
        )
        return 0

    is_first_sync = not bool(res.get("initial_synced"))
    items = res.get("items") or []
    inserted = 0

    for idx, it in enumerate(items):
        eid = short_hash(f"{fid}::{it['guid']}")
        exists = conn.execute("SELECT 1 FROM entries WHERE id = ?", (eid,)).fetchone()
        if exists:
            conn.execute(
                "UPDATE entries SET title = ?, summary = ?, content_html = ? WHERE id = ?",
                (it["title"], it["summary"], it["content_html"], eid),
            )
        else:
            if is_first_sync:
                is_read = 0 if (it["published_at"] >= unread_cutoff or idx < 3) else 1
            else:
                is_read = 0
            conn.execute(
                """
                INSERT INTO entries (
                    id, feed_id, title, url, author, summary, content_html,
                    published_at, created_at, is_read, is_starred
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                """,
                (
                    eid,
                    fid,
                    it["title"],
                    it["url"],
                    it["author"],
                    it["summary"],
                    it["content_html"],
                    it["published_at"],
                    now,
                    is_read,
                ),
            )
            inserted += 1

    conn.execute(
        """
        UPDATE feeds
        SET site_url = CASE WHEN ? != '' THEN ? ELSE site_url END,
            etag = ?,
            last_modified = ?,
            last_checked_at = ?,
            last_error = '',
            initial_synced = 1
        WHERE id = ?
        """,
        (
            res.get("site_url", ""),
            res.get("site_url", ""),
            res.get("etag", ""),
            res.get("last_modified", ""),
            now,
            fid,
        ),
    )

    conn.execute(
        """
        DELETE FROM entries
        WHERE feed_id = ?
          AND is_starred = 0
          AND id NOT IN (
              SELECT id FROM entries
              WHERE feed_id = ?
              ORDER BY published_at DESC
              LIMIT ?
          )
        """,
        (fid, fid, MAX_ITEMS_PER_FEED),
    )
    return inserted


def sync_all_feeds(force: bool = False) -> dict:
    global _sync_running, _last_sync_at
    with _sync_state_lock:
        if _sync_running:
            return {"started": False, "reason": "already_running"}
        _sync_running = True

    t0 = time.time()
    try:
        with _config_write_lock:
            sync_config_to_db(force=force)
        conn = connect_db()
        try:
            feeds = [dict(r) for r in conn.execute("SELECT * FROM feeds WHERE active = 1").fetchall()]
        finally:
            conn.close()

        results: list[dict] = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
            futs = [pool.submit(fetch_single_feed, fd, force) for fd in feeds]
            for fut in concurrent.futures.as_completed(futs):
                results.append(fut.result())

        now = int(time.time())
        ok_count = sum(1 for r in results if r["status"] == "ok")
        not_mod_count = sum(1 for r in results if r["status"] == "not_modified")
        err_count = sum(1 for r in results if r["status"] == "error")
        inserted_total = 0

        with _db_write_lock:
            conn = connect_db()
            try:
                for res in results:
                    inserted_total += persist_feed_fetch_result(conn, res, now)
                conn.commit()
            finally:
                conn.close()

        _last_sync_at = now
        elapsed = round(time.time() - t0, 2)
        print(
            f"[sync] done in {elapsed}s: total={len(feeds)} ok={ok_count} "
            f"304={not_mod_count} err={err_count} new={inserted_total}",
            flush=True,
        )
        return {
            "started": True,
            "elapsed": elapsed,
            "ok": ok_count,
            "notModified": not_mod_count,
            "errors": err_count,
            "inserted": inserted_total,
        }
    finally:
        with _sync_state_lock:
            _sync_running = False
        gc.collect()


class _ReadableExtractor(html.parser.HTMLParser):
    VOID_TAGS = {
        "area", "base", "br", "col", "embed", "hr", "img", "input",
        "link", "meta", "param", "source", "track", "wbr",
    }
    SKIP_TAGS = {
        "script", "style", "noscript", "svg", "nav", "header", "footer",
        "aside", "form", "button", "iframe", "canvas",
    }
    ALLOWED_TAGS = {
        "p", "h1", "h2", "h3", "h4", "ul", "ol", "li", "blockquote",
        "pre", "code", "img", "a", "strong", "em", "b", "i", "br", "figure", "figcaption",
    }

    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self._stack: list[tuple[str, str]] = []
        self._skip_count = 0
        self._main_count = 0
        self._main_chunks: list[str] = []
        self._all_chunks: list[str] = []

    def _emit(self, s: str) -> None:
        if self._main_count > 0:
            self._main_chunks.append(s)
        self._all_chunks.append(s)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        cls_id = (attr_map.get("class", "") + " " + attr_map.get("id", "")).lower()
        is_void = t in self.VOID_TAGS

        if self._skip_count > 0:
            if not is_void:
                self._stack.append((t, "skip"))
                self._skip_count += 1
            return

        is_noise = t in self.SKIP_TAGS or (
            t not in ("article", "main", "body")
            and bool(re.search(r"\b(comment|comments|sidebar|footer|navbar|recommend|share|advert|related)\b", cls_id))
        )
        if is_noise:
            if not is_void:
                self._stack.append((t, "skip"))
                self._skip_count += 1
            return

        is_main = t in ("article", "main") or bool(
            re.search(r"\b(post-content|article-content|entry-content|post_body|markdown-body|story-body|cnt_bd)\b", cls_id)
        )
        if not is_void:
            role = "main" if is_main else "normal"
            self._stack.append((t, role))
            if is_main:
                self._main_count += 1

        if t == "img":
            src = (
                attr_map.get("data-src")
                or attr_map.get("data-original")
                or attr_map.get("src")
                or ""
            ).strip()
            if src and not src.startswith("data:image/svg"):
                full = urllib.parse.urljoin(self.base_url, src)
                alt = html.escape(attr_map.get("alt", ""), quote=True)
                self._emit(f'<img src="{html.escape(full, quote=True)}" alt="{alt}">')
        elif t == "a":
            href = attr_map.get("href", "").strip()
            if href:
                full = urllib.parse.urljoin(self.base_url, href)
                self._emit(f'<a href="{html.escape(full, quote=True)}" target="_blank" rel="noopener noreferrer">')
            else:
                self._emit("<a>")
        elif t == "br":
            self._emit("<br>")
        elif t in self.ALLOWED_TAGS:
            self._emit(f"<{t}>")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.VOID_TAGS:
            return
        was_skipping = self._skip_count > 0
        for idx in range(len(self._stack) - 1, -1, -1):
            if self._stack[idx][0] == t:
                while len(self._stack) > idx:
                    _, role = self._stack.pop()
                    if role == "skip":
                        self._skip_count = max(0, self._skip_count - 1)
                    elif role == "main":
                        self._main_count = max(0, self._main_count - 1)
                break
        if not was_skipping and self._skip_count == 0 and t in self.ALLOWED_TAGS:
            self._emit(f"</{t}>")

    def handle_data(self, data: str) -> None:
        if self._skip_count == 0 and data:
            self._emit(html.escape(data))

    def result(self) -> str:
        main_html = "".join(self._main_chunks).strip()
        if len(strip_html_to_summary(main_html, 1000)) >= 180:
            return main_html
        return "".join(self._all_chunks).strip()


def extract_webpage_html(url: str, lang: str = "en") -> str:
    check_url_ssrf_safe(url, lang)
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Encoding": "gzip, deflate",
            "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8",
        },
    )
    ctx = _SSL_CTX if url.startswith("https://") else None
    try:
        with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_SEC, context=ctx) as resp:
            raw = decode_http_body(resp.read(3 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
            ctype = resp.headers.get("Content-Type", "")
    except urllib.error.URLError as ssl_err:
        if url.startswith("https://") and isinstance(ssl_err.reason, ssl.SSLCertVerificationError):
            with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_SEC, context=_SSL_UNVERIFIED_CTX) as resp:
                raw = decode_http_body(resp.read(3 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
                ctype = resp.headers.get("Content-Type", "")
        else:
            raise
    enc = "utf-8"
    m = re.search(r"charset=([A-Za-z0-9._-]+)", ctype, re.I)
    if m:
        enc = m.group(1)
    else:
        m2 = re.search(br'charset=["\']?([A-Za-z0-9._-]+)', raw[:2048], re.I)
        if m2:
            enc = m2.group(1).decode("ascii", "ignore") or "utf-8"
    try:
        doc = raw.decode(enc, "replace")
    except LookupError:
        doc = raw.decode("utf-8", "replace")
    parser = _ReadableExtractor(url)
    parser.feed(doc)
    return parser.result()


def query_packs_overview(subscribed_urls: set[str]) -> list[dict]:
    out = []
    for p in INTELLIGENCE_PACKS:
        installed = sum(1 for fd in p["feeds"] if fd["url"] in subscribed_urls)
        out.append(
            {
                "id": p["id"],
                "icon": p["icon"],
                "slug": p["slug"],
                "nameEn": p["nameEn"],
                "nameZh": p["nameZh"],
                "categoryEn": p["categoryEn"],
                "categoryZh": p["categoryZh"],
                "descEn": p["descEn"],
                "descZh": p["descZh"],
                "totalCount": len(p["feeds"]),
                "starterCount": min(STARTER_PREVIEW_COUNT, len(p["feeds"])),
                "installedCount": installed,
                "sampleTitles": [fd["title"] for fd in p["feeds"][:6]],
            }
        )
    return out


def query_counts_and_feeds(conn: sqlite3.Connection) -> dict:
    categories = list_category_pages(CONFIG_DIR)
    cat_order_by_slug = {c["slug"]: idx for idx, c in enumerate(categories)}
    cat_name_by_slug = {c["slug"]: c["name"] for c in categories}

    today_cutoff = int(time.time()) - 86400
    feed_rows = conn.execute(
        """
        SELECT
            f.id, f.url, f.title, f.category, f.category_slug, f.site_url,
            f.last_checked_at, f.last_error,
            COUNT(e.id) AS total_count,
            SUM(CASE WHEN e.is_read = 0 THEN 1 ELSE 0 END) AS unread_count
        FROM feeds f
        LEFT JOIN entries e ON e.feed_id = f.id
        WHERE f.active = 1
        GROUP BY f.id
        """
    ).fetchall()

    feeds_out = []
    subscribed_urls: set[str] = set()
    for r in feed_rows:
        subscribed_urls.add(r["url"])
        site_url = r["site_url"] or infer_site_url(r["url"])
        c_slug = r["category_slug"] or ""
        c_name = cat_name_by_slug.get(c_slug) or r["category"]
        feeds_out.append(
            {
                "id": r["id"],
                "title": r["title"],
                "url": r["url"],
                "siteUrl": site_url,
                "domain": domain_of(site_url or r["url"]),
                "category": c_name,
                "categorySlug": c_slug,
                "totalCount": r["total_count"] or 0,
                "unreadCount": r["unread_count"] or 0,
                "lastCheckedAt": r["last_checked_at"] or 0,
                "lastError": r["last_error"] or "",
            }
        )

    feeds_out.sort(
        key=lambda x: (
            cat_order_by_slug.get(x["categorySlug"], 999),
            x["title"].lower(),
        )
    )

    feed_count_by_slug: dict[str, int] = {}
    unread_by_slug: dict[str, int] = {}
    for fd in feeds_out:
        s = fd["categorySlug"]
        feed_count_by_slug[s] = feed_count_by_slug.get(s, 0) + 1
        unread_by_slug[s] = unread_by_slug.get(s, 0) + (fd["unreadCount"] or 0)

    categories_out = [
        {
            "slug": c["slug"],
            "name": c["name"],
            "file": c["file"],
            "order": c["order"],
            "feedCount": feed_count_by_slug.get(c["slug"], 0),
            "unreadCount": unread_by_slug.get(c["slug"], 0),
        }
        for c in categories
    ]

    agg = conn.execute(
        """
        SELECT
            COUNT(e.id) AS all_total,
            SUM(CASE WHEN e.is_read = 0 THEN 1 ELSE 0 END) AS all_unread,
            SUM(CASE WHEN e.published_at >= ? THEN 1 ELSE 0 END) AS today_total,
            SUM(CASE WHEN e.published_at >= ? AND e.is_read = 0 THEN 1 ELSE 0 END) AS today_unread,
            SUM(CASE WHEN e.is_starred = 1 THEN 1 ELSE 0 END) AS starred_total
        FROM entries e
        JOIN feeds f ON f.id = e.feed_id
        WHERE f.active = 1
        """,
        (today_cutoff, today_cutoff),
    ).fetchone()

    lic = get_license_status(conn)

    return {
        "license": lic,
        "packs": query_packs_overview(subscribed_urls),
        "categories": categories_out,
        "feeds": feeds_out,
        "counts": {
            "allTotal": (agg["all_total"] or 0) if agg else 0,
            "allUnread": (agg["all_unread"] or 0) if agg else 0,
            "todayTotal": (agg["today_total"] or 0) if agg else 0,
            "todayUnread": (agg["today_unread"] or 0) if agg else 0,
            "starred": (agg["starred_total"] or 0) if agg else 0,
        },
        "syncStatus": {
            "syncing": _sync_running,
            "lastSyncAt": _last_sync_at,
            "feedCount": len(feeds_out),
            "authRequired": bool(ADMIN_TOKEN),
            "autoReload": bool(DOCKER_SOCK and os.path.exists(DOCKER_SOCK)),
        },
    }


def build_scope_clause(scope: str, unread_only: bool, query_str: str) -> tuple[str, list]:
    clauses = ["f.active = 1"]
    params: list = []
    today_cutoff = int(time.time()) - 86400

    if scope == "all_unread":
        clauses.append("e.is_read = 0")
    elif scope == "today":
        clauses.append("e.published_at >= ?")
        params.append(today_cutoff)
    elif scope == "starred":
        clauses.append("e.is_starred = 1")
    elif scope.startswith("feed:"):
        clauses.append("e.feed_id = ?")
        params.append(scope.split(":", 1)[1])
    elif scope.startswith("category_slug:"):
        clauses.append("f.category_slug = ?")
        params.append(scope.split(":", 1)[1])
    elif scope.startswith("category:"):
        clauses.append("f.category = ?")
        params.append(scope.split(":", 1)[1])

    if unread_only and scope != "all_unread":
        clauses.append("e.is_read = 0")

    if query_str:
        q = f"%{query_str.strip()}%"
        clauses.append("(e.title LIKE ? OR e.summary LIKE ? OR f.title LIKE ?)")
        params.extend([q, q, q])

    return " AND ".join(clauses), params


STANDALONE_HTML = """<!DOCTYPE html>
<html lang="en" data-scheme="dark" data-bb-theme="midnight-teal">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>BriefBox — Personal Intelligence Center</title>
  <style>
    :root, :root[data-bb-theme="midnight-teal"] {
      --bgh: 222; --bgs: 20%; --bgl: 12%; --cm: 1.2; --tsm: 0.9;
      --color-primary: hsl(172, 55%, 65%);
      --color-positive: hsl(150, 48%, 62%);
      --color-negative: hsl(350, 78%, 70%);
    }
    :root[data-bb-theme="deep-slate"] {
      --bgh: 216; --bgs: 18%; --bgl: 14%; --cm: 1.15; --tsm: 0.95;
      --color-primary: hsl(210, 75%, 70%);
      --color-positive: hsl(145, 45%, 60%);
      --color-negative: hsl(355, 70%, 68%);
    }
    :root[data-bb-theme="github-dark"] {
      --bgh: 215; --bgs: 24%; --bgl: 8%; --cm: 1.15; --tsm: 0.45;
      --color-primary: hsl(212, 95%, 66%);
      --color-positive: hsl(132, 55%, 56%);
      --color-negative: hsl(3, 90%, 64%);
    }
    :root {
      --color-background: hsl(var(--bgh), var(--bgs), var(--bgl));
      --color-widget-background: hsl(var(--bgh), var(--bgs), calc(var(--bgl) + 1.6%));
      --color-widget-background-highlight: hsl(var(--bgh), var(--bgs), calc(var(--bgl) + 4.8%));
      --color-widget-content-border: hsl(var(--bgh), var(--bgs), calc(var(--bgl) + 5.2%));
      --color-popover-background: hsl(var(--bgh), calc(var(--bgs) + 3%), calc(var(--bgl) + 3.2%));
      --color-popover-border: hsl(var(--bgh), var(--bgs), calc(var(--bgl) + 12%));
      --color-separator: hsl(var(--bgh), var(--bgs), calc(var(--bgl) + 4.8%));
      --ths: var(--bgh), calc(var(--bgs) * var(--tsm));
      --color-text-highlight: hsl(var(--ths), 93%);
      --color-text-paragraph: hsl(var(--ths), 82%);
      --color-text-base: hsl(var(--ths), 68%);
      --color-text-base-muted: hsl(var(--ths), 58%);
      --color-text-subdue: hsl(var(--ths), 42%);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--color-background);
      color: var(--color-text-base);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "PingFang SC", sans-serif;
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 10px 14px 14px;
      gap: 10px;
    }
    .bb-app-bar {
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 6px;
      flex-shrink: 0;
    }
    .bb-brand {
      display: flex;
      align-items: center;
      gap: 9px;
      font-size: 15px;
      font-weight: 700;
      color: var(--color-text-highlight);
      letter-spacing: -0.01em;
    }
    .bb-logo-mark {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: var(--color-primary);
      color: var(--color-background);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 13px;
    }
    .bb-theme-dots {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .bb-swatch {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid var(--color-widget-content-border);
      cursor: pointer;
      transition: transform 0.12s, border-color 0.12s;
    }
    .bb-swatch:hover, .bb-swatch.is-active {
      transform: scale(1.12);
      border-color: var(--color-primary);
    }
    #briefbox-root {
      flex: 1;
      height: auto !important;
      min-height: 0 !important;
    }
  </style>
  <link rel="stylesheet" href="/assets/briefbox.css">
  <script defer src="/assets/briefbox.js"></script>
</head>
<body>
  <header class="bb-app-bar">
    <div class="bb-brand">
      <span class="bb-logo-mark">B</span>
      <span>BriefBox</span>
    </div>
    <div class="bb-theme-dots" title="Switch Theme">
      <button class="bb-swatch" data-bb-set-theme="midnight-teal" title="Midnight Teal" style="background:#5ed3c6;"></button>
      <button class="bb-swatch" data-bb-set-theme="deep-slate" title="Deep Slate" style="background:#7ab8f5;"></button>
      <button class="bb-swatch" data-bb-set-theme="github-dark" title="GitHub Dark" style="background:#58a6ff;"></button>
    </div>
  </header>
  <div id="briefbox-root" data-api-base=""></div>
  <script>
    (function () {
      const key = "bb_standalone_theme";
      const saved = localStorage.getItem(key) || "midnight-teal";
      function apply(t) {
        document.documentElement.setAttribute("data-bb-theme", t);
        localStorage.setItem(key, t);
        document.querySelectorAll("[data-bb-set-theme]").forEach((b) => {
          b.classList.toggle("is-active", b.getAttribute("data-bb-set-theme") === t);
        });
      }
      apply(saved);
      document.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-bb-set-theme]");
        if (btn) apply(btn.getAttribute("data-bb-set-theme"));
      });
    })();
  </script>
</body>
</html>
"""


class BriefBoxHTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _lang(self) -> str:
        h = (self.headers.get("X-Reader-Lang") or "").lower()
        return "zh" if h.startswith("zh") else "en"

    def _check_admin_auth(self) -> bool:
        if not ADMIN_TOKEN:
            return True
        auth = self.headers.get("Authorization") or ""
        token = ""
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
        if not token:
            token = (self.headers.get("X-Admin-Token") or "").strip()
        return token == ADMIN_TOKEN

    def _send_cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Token, X-Reader-Lang")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send_bytes(
        self, body: bytes, content_type: str, status: int = 200, extra_headers: dict | None = None
    ) -> None:
        try:
            self.send_response(status)
            self._send_cors()
            self.send_header("Content-Type", content_type)
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(body, "application/json; charset=utf-8", status, {"Cache-Control": "no-store"})

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0 or length > 4 * 1024 * 1024:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8", "replace"))
        except Exception:
            return {}

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = urllib.parse.parse_qs(parsed.query)

        if path in ("/", "/standalone", "/desktop"):
            self._send_bytes(STANDALONE_HTML.encode("utf-8"), "text/html; charset=utf-8")
            return

        if path == "/extension":
            api_base = (qs.get("api_base") or [""])[0]
            attr = f' data-api-base="{html.escape(api_base, quote=True)}"' if api_base else ""
            ext_html = f'<div id="briefbox-root"{attr}></div>\n'
            self._send_bytes(
                ext_html.encode("utf-8"),
                "text/html; charset=utf-8",
                200,
                {"Widget-Title": "BriefBox", "Widget-Content-Type": "html"},
            )
            return

        if path.startswith("/assets/"):
            rel_name = os.path.basename(path)
            # Support legacy nnw-reader.{css,js} aliases seamlessly
            if rel_name == "nnw-reader.css":
                rel_name = "briefbox.css"
            elif rel_name == "nnw-reader.js":
                rel_name = "briefbox.js"
            fpath = os.path.join(STATIC_DIR, rel_name)
            if os.path.isfile(fpath):
                ctype = mimetypes.guess_type(fpath)[0] or "application/octet-stream"
                if ctype.startswith("text/") or "javascript" in ctype:
                    ctype += "; charset=utf-8"
                with open(fpath, "rb") as sf:
                    data = sf.read()
                self._send_bytes(data, ctype, 200, {"Cache-Control": "public, max-age=60"})
                return

        if path == "/health":
            self._send_json(
                {"status": "ok", "edition": EDITION, "syncing": _sync_running, "lastSyncAt": _last_sync_at}
            )
            return

        if path == "/api/manage/opml/export":
            xml_str = build_opml_xml(CONFIG_DIR)
            self._send_bytes(
                xml_str.encode("utf-8"),
                "text/x-opml; charset=utf-8",
                200,
                {"Content-Disposition": 'attachment; filename="briefbox-subscriptions.opml"'},
            )
            return

        if path == "/api/bootstrap":
            conn = connect_db()
            try:
                data = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json(data)
            return

        if path == "/api/entries":
            scope = (qs.get("scope") or ["all_unread"])[0]
            unread_only = (qs.get("unread_only") or ["0"])[0] == "1"
            q = (qs.get("q") or [""])[0]
            limit = max(1, min(300, int((qs.get("limit") or ["120"])[0])))
            offset = max(0, int((qs.get("offset") or ["0"])[0]))

            where_sql, params = build_scope_clause(scope, unread_only, q)
            conn = connect_db()
            try:
                rows = conn.execute(
                    f"""
                    SELECT
                        e.id, e.feed_id, e.title, e.url, e.author, e.summary,
                        e.published_at, e.is_read, e.is_starred,
                        f.title AS feed_title, f.site_url AS feed_site_url,
                        f.category AS feed_category, f.category_slug AS feed_category_slug
                    FROM entries e
                    JOIN feeds f ON f.id = e.feed_id
                    WHERE {where_sql}
                    ORDER BY e.published_at DESC
                    LIMIT ? OFFSET ?
                    """,
                    (*params, limit, offset),
                ).fetchall()
            finally:
                conn.close()

            items = [
                {
                    "id": r["id"],
                    "feedId": r["feed_id"],
                    "feedTitle": r["feed_title"],
                    "feedDomain": domain_of(r["feed_site_url"] or r["url"]),
                    "category": r["feed_category"],
                    "categorySlug": r["feed_category_slug"],
                    "title": r["title"],
                    "summary": r["summary"],
                    "author": r["author"],
                    "url": r["url"],
                    "publishedAt": r["published_at"],
                    "isRead": bool(r["is_read"]),
                    "isStarred": bool(r["is_starred"]),
                }
                for r in rows
            ]
            self._send_json({"entries": items})
            return

        m_entry = re.match(r"^/api/entries/([a-f0-9]{16})$", path)
        if m_entry:
            eid = m_entry.group(1)
            mark_read = (qs.get("mark_read") or ["0"])[0] == "1"
            if mark_read:
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        conn.execute("UPDATE entries SET is_read = 1 WHERE id = ? AND is_read = 0", (eid,))
                        conn.commit()
                    finally:
                        conn.close()

            conn = connect_db()
            try:
                r = conn.execute(
                    """
                    SELECT
                        e.*, f.title AS feed_title, f.site_url AS feed_site_url,
                        f.category AS feed_category, f.category_slug AS feed_category_slug
                    FROM entries e
                    JOIN feeds f ON f.id = e.feed_id
                    WHERE e.id = ?
                    """,
                    (eid,),
                ).fetchone()
                if not r:
                    self._send_json({"error": "not_found"}, 404)
                    return
                meta = query_counts_and_feeds(conn) if mark_read else None
            finally:
                conn.close()

            payload = {
                "entry": {
                    "id": r["id"],
                    "feedId": r["feed_id"],
                    "feedTitle": r["feed_title"],
                    "feedSiteUrl": r["feed_site_url"],
                    "feedDomain": domain_of(r["feed_site_url"] or r["url"]),
                    "category": r["feed_category"],
                    "categorySlug": r["feed_category_slug"],
                    "title": r["title"],
                    "author": r["author"],
                    "url": r["url"],
                    "publishedAt": r["published_at"],
                    "isRead": bool(r["is_read"]),
                    "isStarred": bool(r["is_starred"]),
                    "contentHtml": r["content_html"],
                    "extractedHtml": r["extracted_html"],
                }
            }
            if meta:
                payload["counts"] = meta["counts"]
                payload["feeds"] = meta["feeds"]
                payload["categories"] = meta["categories"]
                payload["packs"] = meta["packs"]
            self._send_json(payload)
            return

        self._send_json({"error": "not_found"}, 404)

    def _check_feed_quota(self, conn: sqlite3.Connection, additional_needed: int, lang: str) -> tuple[bool, int]:
        """Return (allowed, remaining_slots). If unlimited, remaining_slots = 999999."""
        lic = get_license_status(conn)
        limit = lic.get("feedLimit")
        if limit is None:
            return True, 999999
        row = conn.execute("SELECT COUNT(*) AS cnt FROM feeds WHERE active = 1").fetchone()
        cur = (row["cnt"] or 0) if row else 0
        rem = max(0, limit - cur)
        if rem < additional_needed:
            return False, rem
        return True, rem

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        lang = self._lang()

        if path.startswith("/api/manage/") and not self._check_admin_auth():
            self._send_json(
                {
                    "ok": False,
                    "authRequired": True,
                    "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                },
                401,
            )
            return

        # ---- License Activation / Deactivation ----
        if path == "/api/license/activate":
            body = self._read_json_body()
            key_str = str(body.get("key") or "").strip()
            ok, payload, reason = verify_license_key(key_str)
            if not ok:
                self._send_json(
                    {
                        "ok": False,
                        "error": msg_i18n(
                            lang,
                            f"License activation failed: {reason}",
                            f"激活码校验未通过：{reason}",
                        ),
                    },
                    400,
                )
                return
            with _db_write_lock:
                conn = connect_db()
                try:
                    conn.execute(
                        "INSERT INTO settings (key, value) VALUES ('license_key', ?) "
                        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                        (key_str,),
                    )
                    conn.commit()
                    meta = query_counts_and_feeds(conn)
                finally:
                    conn.close()
            self._send_json({"ok": True, **meta})
            return

        if path == "/api/license/deactivate":
            with _db_write_lock:
                conn = connect_db()
                try:
                    conn.execute("DELETE FROM settings WHERE key = 'license_key'")
                    conn.commit()
                    meta = query_counts_and_feeds(conn)
                finally:
                    conn.close()
            self._send_json({"ok": True, **meta})
            return

        if path == "/api/system/open-url":
            if EDITION != "desktop":
                self._send_json({"ok": False, "error": "desktop_only"}, 403)
                return
            body = self._read_json_body()
            target_url = str(body.get("url") or "").strip()
            parsed_u = urllib.parse.urlparse(target_url)
            if parsed_u.scheme not in ("http", "https") or not parsed_u.netloc:
                self._send_json({"ok": False, "error": "invalid_url"}, 400)
                return
            webbrowser.open(target_url)
            self._send_json({"ok": True})
            return

        # ---- Reading State Endpoints ----
        if path == "/api/entries/mark":
            body = self._read_json_body()
            is_read = 1 if body.get("isRead", True) else 0
            ids = body.get("ids")
            scope = body.get("scope") or ""

            with _db_write_lock:
                conn = connect_db()
                try:
                    if isinstance(ids, list) and ids:
                        clean_ids = [str(x) for x in ids[:500]]
                        ph = ",".join("?" for _ in clean_ids)
                        conn.execute(f"UPDATE entries SET is_read = ? WHERE id IN ({ph})", (is_read, *clean_ids))
                    elif scope:
                        where_sql, params = build_scope_clause(scope, False, "")
                        conn.execute(
                            f"""
                            UPDATE entries
                            SET is_read = ?
                            WHERE id IN (
                                SELECT e.id FROM entries e
                                JOIN feeds f ON f.id = e.feed_id
                                WHERE {where_sql}
                            )
                            """,
                            (is_read, *params),
                        )
                    conn.commit()
                    meta = query_counts_and_feeds(conn)
                finally:
                    conn.close()

            self._send_json({"ok": True, **meta})
            return

        m_star = re.match(r"^/api/entries/([a-f0-9]{16})/star$", path)
        if m_star:
            eid = m_star.group(1)
            body = self._read_json_body()
            starred = 1 if body.get("isStarred", True) else 0
            with _db_write_lock:
                conn = connect_db()
                try:
                    conn.execute("UPDATE entries SET is_starred = ? WHERE id = ?", (starred, eid))
                    conn.commit()
                    meta = query_counts_and_feeds(conn)
                finally:
                    conn.close()
            self._send_json({"ok": True, "isStarred": bool(starred), "counts": meta["counts"]})
            return

        m_extract = re.match(r"^/api/entries/([a-f0-9]{16})/extract$", path)
        if m_extract:
            eid = m_extract.group(1)
            conn = connect_db()
            try:
                row = conn.execute("SELECT url, extracted_html FROM entries WHERE id = ?", (eid,)).fetchone()
            finally:
                conn.close()

            if not row:
                self._send_json({"error": "not_found"}, 404)
                return
            if row["extracted_html"]:
                self._send_json({"ok": True, "extractedHtml": row["extracted_html"]})
                return

            try:
                extracted = extract_webpage_html(row["url"], lang)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:180]}, 502)
                return

            with _db_write_lock:
                conn = connect_db()
                try:
                    conn.execute("UPDATE entries SET extracted_html = ? WHERE id = ?", (extracted, eid))
                    conn.commit()
                finally:
                    conn.close()
            self._send_json({"ok": True, "extractedHtml": extracted})
            return

        if path == "/api/sync":
            body = self._read_json_body()
            force = bool(body.get("force", False))
            if not _sync_running:
                threading.Thread(target=sync_all_feeds, kwargs={"force": force}, daemon=True).start()
            self._send_json({"ok": True, "syncing": True})
            return

        # ---- Feed & Pack Management Endpoints ----
        if path == "/api/manage/discover":
            body = self._read_json_body()
            url = str(body.get("url") or "").strip()
            try:
                check_url_ssrf_safe(url, lang)
                raw, _, _ = download_feed_raw(url)
                feed_title, site_url, items = parse_feed_xml(raw, url)
                self._send_json(
                    {
                        "ok": True,
                        "title": feed_title or domain_of(site_url or url) or url,
                        "siteUrl": site_url,
                        "itemCount": len(items),
                    }
                )
            except Exception as exc:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, f"Failed to parse feed: {exc}", f"解析 RSS 失败: {exc}")[:180]},
                    400,
                )
            return

        if path == "/api/manage/packs/install":
            body = self._read_json_body()
            pack_id = str(body.get("packId") or "").strip()
            mode = str(body.get("mode") or "full").strip().lower()  # "full" | "starter"
            pack = next((p for p in INTELLIGENCE_PACKS if p["id"] == pack_id), None)
            if not pack:
                self._send_json({"ok": False, "error": msg_i18n(lang, "Pack not found", "未找到该情报包")}, 404)
                return

            conn = connect_db()
            try:
                lic = get_license_status(conn)
                allowed, rem = self._check_feed_quota(conn, 1, lang)
            finally:
                conn.close()

            if mode == "full" and not lic["isPro"]:
                self._send_json(
                    {
                        "ok": False,
                        "upgradeRequired": True,
                        "error": msg_i18n(
                            lang,
                            "Full curated intelligence packs require BriefBox Pro. You can try the 3-feed Starter Preview for free!",
                            "一键导入完整垂直情报包需激活 BriefBox Pro（免费版可点击「免费试用精选 3 源」）。",
                        ),
                    },
                    402,
                )
                return

            candidate_feeds = (
                pack["feeds"][:STARTER_PREVIEW_COUNT] if mode == "starter" else pack["feeds"]
            )

            added = 0
            skipped = 0
            quota_hit = False
            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                existing_urls = {f["url"] for f in parse_config_feeds(CONFIG_DIR)}
                new_items = [fd for fd in candidate_feeds if fd["url"] not in existing_urls]

                if lic["feedLimit"] is not None:
                    max_can_add = max(0, lic["feedLimit"] - len(existing_urls))
                    if len(new_items) > max_can_add:
                        new_items = new_items[:max_can_add]
                        quota_hit = True
                    if max_can_add == 0 and len(candidate_feeds) > 0 and not allowed:
                        self._send_json(
                            {
                                "ok": False,
                                "upgradeRequired": True,
                                "error": msg_i18n(
                                    lang,
                                    f"Desktop Free tier limit ({FREE_FEED_LIMIT} feeds) reached. Unlock BriefBox Pro for unlimited feeds.",
                                    f"已达桌面免费版 {FREE_FEED_LIMIT} 个订阅上限，激活 BriefBox Pro 即可解锁无限订阅源。",
                                ),
                            },
                            402,
                        )
                        return

                cat_name = pack["categoryZh"] if lang == "zh" else pack["categoryEn"]
                target_cat = next(
                    (
                        c
                        for c in categories
                        if c["slug"] == pack["slug"]
                        or c["name"].lower() in (pack["categoryEn"].lower(), pack["categoryZh"].lower())
                    ),
                    None,
                )
                created_new_cat = False
                if not target_cat and new_items:
                    existing_slugs = {c["slug"] for c in categories}
                    cslug = make_unique_slug(pack["slug"], cat_name, existing_slugs)
                    cfname = f"{cslug}.yml"
                    target_cat = {"slug": cslug, "name": cat_name, "file": cfname, "order": len(categories)}
                    categories.append(target_cat)
                    created_new_cat = True

                for fd in candidate_feeds:
                    if fd["url"] in existing_urls:
                        skipped += 1
                        continue
                    if fd not in new_items:
                        skipped += 1
                        continue
                    cpath = os.path.join(CONFIG_DIR, target_cat["file"])
                    add_feed_to_category_yaml(cpath, target_cat["name"], target_cat["slug"], fd["url"], fd["title"])
                    existing_urls.add(fd["url"])
                    added += 1

                if created_new_cat:
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])
                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            if added > 0 and not _sync_running:
                threading.Thread(target=sync_all_feeds, kwargs={"force": False}, daemon=True).start()

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json(
                {
                    "ok": True,
                    "added": added,
                    "skipped": skipped,
                    "quotaHit": quota_hit,
                    "categorySlug": target_cat["slug"] if target_cat else "",
                    "restarted": restarted,
                    **meta,
                }
            )
            return

        if path == "/api/manage/feeds/add":
            body = self._read_json_body()
            url = str(body.get("url") or "").strip()
            title = str(body.get("title") or "").strip()
            cat_slug = str(body.get("categorySlug") or "").strip()

            conn = connect_db()
            try:
                allowed, _ = self._check_feed_quota(conn, 1, lang)
            finally:
                conn.close()
            if not allowed:
                self._send_json(
                    {
                        "ok": False,
                        "upgradeRequired": True,
                        "error": msg_i18n(
                            lang,
                            f"Desktop Free tier supports up to {FREE_FEED_LIMIT} feeds. Activate BriefBox Pro for unlimited feeds!",
                            f"桌面免费版最多支持 {FREE_FEED_LIMIT} 个订阅源，激活 BriefBox Pro 即可解锁无限订阅！",
                        ),
                    },
                    402,
                )
                return

            try:
                check_url_ssrf_safe(url, lang)
            except ValueError as ve:
                self._send_json({"ok": False, "error": str(ve)}, 400)
                return

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                target_cat = next((c for c in categories if c["slug"] == cat_slug), None)
                if not target_cat:
                    if not categories:
                        self._send_json(
                            {"ok": False, "error": msg_i18n(lang, "Create a category tab first", "请先创建一个分类标签页")},
                            400,
                        )
                        return
                    target_cat = categories[0]

                existing_feeds = parse_config_feeds(CONFIG_DIR)
                if any(f["url"] == url for f in existing_feeds):
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "This feed URL is already subscribed", "该 RSS 地址已在订阅列表中")},
                        400,
                    )
                    return

                fetched_res = None
                try:
                    raw, etag, last_mod = download_feed_raw(url)
                    detected_title, site_url, items = parse_feed_xml(raw, url)
                    if not title:
                        title = detected_title or domain_of(site_url or url) or url
                    fetched_res = {
                        "feed_id": short_hash(url),
                        "status": "ok",
                        "site_url": site_url,
                        "etag": etag,
                        "last_modified": last_mod,
                        "items": items,
                        "initial_synced": 0,
                    }
                except Exception as exc:
                    if not title:
                        self._send_json(
                            {
                                "ok": False,
                                "error": msg_i18n(
                                    lang,
                                    f"Could not fetch feed (enter a title manually to add anyway): {str(exc)[:110]}",
                                    f"无法抓取该 RSS 地址（如确定无误可手动填写名称后添加）：{str(exc)[:110]}",
                                ),
                            },
                            400,
                        )
                        return
                    fetched_res = {"feed_id": short_hash(url), "status": "error", "error": str(exc)[:180]}

                cat_path = os.path.join(CONFIG_DIR, target_cat["file"])
                add_feed_to_category_yaml(cat_path, target_cat["name"], target_cat["slug"], url, title)
                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            if fetched_res:
                now = int(time.time())
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        persist_feed_fetch_result(conn, fetched_res, now)
                        conn.commit()
                    finally:
                        conn.close()

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "feedId": short_hash(url), "restarted": restarted, **meta})
            return

        if path == "/api/manage/feeds/update":
            body = self._read_json_body()
            fid = str(body.get("id") or "").strip()
            new_title = str(body.get("title") or "").strip()
            new_url = str(body.get("url") or "").strip()
            new_cat_slug = str(body.get("categorySlug") or "").strip()

            if not fid or not new_title:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, "Feed title and URL are required", "订阅名称和地址不能为空")},
                    400,
                )
                return
            try:
                check_url_ssrf_safe(new_url, lang)
            except ValueError as ve:
                self._send_json({"ok": False, "error": str(ve)}, 400)
                return

            conn = connect_db()
            try:
                old_row = conn.execute("SELECT * FROM feeds WHERE id = ? AND active = 1", (fid,)).fetchone()
            finally:
                conn.close()
            if not old_row:
                self._send_json({"ok": False, "error": msg_i18n(lang, "Feed not found", "未找到该订阅源")}, 404)
                return

            old_url = old_row["url"]
            old_cat_slug = old_row["category_slug"]

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                target_cat = next((c for c in categories if c["slug"] == new_cat_slug), None)
                if not target_cat:
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "Target category not found", "目标分类不存在")}, 400
                    )
                    return

                if new_url != old_url:
                    existing = parse_config_feeds(CONFIG_DIR)
                    if any(f["url"] == new_url for f in existing):
                        self._send_json(
                            {"ok": False, "error": msg_i18n(lang, "Updated URL already exists", "修改后的地址与其他订阅源重复")},
                            400,
                        )
                        return

                if new_cat_slug != old_cat_slug:
                    for c in categories:
                        c_path = os.path.join(CONFIG_DIR, c["file"])
                        update_or_remove_feed_in_yaml(c_path, old_url, None, None, is_category_page=True)
                    target_path = os.path.join(CONFIG_DIR, target_cat["file"])
                    add_feed_to_category_yaml(target_path, target_cat["name"], target_cat["slug"], new_url, new_title)
                else:
                    for c in categories:
                        c_path = os.path.join(CONFIG_DIR, c["file"])
                        update_or_remove_feed_in_yaml(
                            c_path, old_url, new_url=new_url, new_title=new_title, is_category_page=True
                        )

                home_path = os.path.join(CONFIG_DIR, "home.yml")
                update_or_remove_feed_in_yaml(
                    home_path, old_url, new_url=new_url, new_title=new_title, is_category_page=False
                )
                sync_all_glance_aux_files(CONFIG_DIR)

                new_fid = short_hash(new_url)
                if new_fid != fid:
                    with _db_write_lock:
                        conn = connect_db()
                        try:
                            conn.execute("DELETE FROM feeds WHERE id = ?", (new_fid,))
                            conn.execute(
                                "UPDATE feeds SET id = ?, url = ?, title = ?, category = ?, category_slug = ? WHERE id = ?",
                                (new_fid, new_url, new_title, target_cat["name"], target_cat["slug"], fid),
                            )
                            conn.execute("UPDATE entries SET feed_id = ? WHERE feed_id = ?", (new_fid, fid))
                            conn.commit()
                        finally:
                            conn.close()

                sync_config_to_db(force=True)

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "feedId": short_hash(new_url), "restarted": restarted, **meta})
            return

        if path == "/api/manage/feeds/delete":
            body = self._read_json_body()
            fid = str(body.get("id") or "").strip()
            conn = connect_db()
            try:
                row = conn.execute("SELECT url FROM feeds WHERE id = ?", (fid,)).fetchone()
            finally:
                conn.close()
            if not row:
                self._send_json({"ok": False, "error": msg_i18n(lang, "Feed not found", "未找到该订阅源")}, 404)
                return

            target_url = row["url"]
            with _config_write_lock:
                for c in list_category_pages(CONFIG_DIR):
                    c_path = os.path.join(CONFIG_DIR, c["file"])
                    update_or_remove_feed_in_yaml(c_path, target_url, None, None, is_category_page=True)
                home_path = os.path.join(CONFIG_DIR, "home.yml")
                update_or_remove_feed_in_yaml(home_path, target_url, None, None, is_category_page=False)

                sync_all_glance_aux_files(CONFIG_DIR)
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        conn.execute("DELETE FROM entries WHERE feed_id = ?", (fid,))
                        conn.execute("DELETE FROM feeds WHERE id = ?", (fid,))
                        conn.commit()
                    finally:
                        conn.close()
                sync_config_to_db(force=True)

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "restarted": restarted, **meta})
            return

        if path == "/api/manage/categories/add":
            body = self._read_json_body()
            name = str(body.get("name") or "").strip()
            raw_slug = str(body.get("slug") or "").strip()
            if not name:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, "Category name is required", "请输入分类标签页名称")}, 400
                )
                return

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                if any(c["name"] == name for c in categories):
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "Category name already exists", "已存在同名分类标签页")}, 400
                    )
                    return
                existing_slugs = {c["slug"] for c in categories}
                slug = make_unique_slug(raw_slug, name, existing_slugs)
                fname = f"{slug}.yml"
                full_path = os.path.join(CONFIG_DIR, fname)

                with open(full_path, "w", encoding="utf-8") as f:
                    f.write(render_empty_category_page(name, slug))

                cat_files = [c["file"] for c in categories] + [fname]
                write_glance_pages_order(CONFIG_DIR, cat_files)
                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "slug": slug, "restarted": restarted, **meta})
            return

        if path == "/api/manage/categories/update":
            body = self._read_json_body()
            slug = str(body.get("slug") or "").strip()
            new_name = str(body.get("name") or "").strip()
            direction = str(body.get("direction") or "").strip()

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                idx = next((i for i, c in enumerate(categories) if c["slug"] == slug), -1)
                if idx == -1:
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "Category tab not found", "未找到该分类标签页")}, 404
                    )
                    return

                if new_name and new_name != categories[idx]["name"]:
                    if any(c["name"] == new_name and c["slug"] != slug for c in categories):
                        self._send_json(
                            {"ok": False, "error": msg_i18n(lang, "Category name already exists", "分类名称与其他标签页重复")},
                            400,
                        )
                        return
                    c_path = os.path.join(CONFIG_DIR, categories[idx]["file"])
                    update_category_page_header(c_path, new_name)
                    categories[idx]["name"] = new_name

                if direction == "up" and idx > 0:
                    categories[idx - 1], categories[idx] = categories[idx], categories[idx - 1]
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])
                elif direction == "down" and idx < len(categories) - 1:
                    categories[idx + 1], categories[idx] = categories[idx], categories[idx + 1]
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])

                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "restarted": restarted, **meta})
            return

        if path == "/api/manage/categories/delete":
            body = self._read_json_body()
            slug = str(body.get("slug") or "").strip()
            move_to_slug = str(body.get("moveToSlug") or "").strip()

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                target = next((c for c in categories if c["slug"] == slug), None)
                if not target:
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "Category tab not found", "未找到该分类标签页")}, 404
                    )
                    return
                if len(categories) <= 1:
                    self._send_json(
                        {"ok": False, "error": msg_i18n(lang, "At least one category tab must remain", "至少需要保留一个分类标签页")},
                        400,
                    )
                    return

                del_path = os.path.join(CONFIG_DIR, target["file"])
                feeds_in_deleted = extract_feeds_from_yaml_file(del_path)

                if move_to_slug:
                    dest = next((c for c in categories if c["slug"] == move_to_slug and c["slug"] != slug), None)
                    if not dest:
                        self._send_json(
                            {"ok": False, "error": msg_i18n(lang, "Destination category not found", "迁移目标分类不存在")},
                            400,
                        )
                        return
                    dest_path = os.path.join(CONFIG_DIR, dest["file"])
                    for fd in feeds_in_deleted:
                        add_feed_to_category_yaml(dest_path, dest["name"], dest["slug"], fd["url"], fd["title"])
                else:
                    remaining_urls: set[str] = set()
                    for c in categories:
                        if c["slug"] == slug:
                            continue
                        for fd in extract_feeds_from_yaml_file(os.path.join(CONFIG_DIR, c["file"])):
                            remaining_urls.add(fd["url"])
                    home_path = os.path.join(CONFIG_DIR, "home.yml")
                    deleted_fids: list[str] = []
                    for fd in feeds_in_deleted:
                        if fd["url"] not in remaining_urls:
                            update_or_remove_feed_in_yaml(home_path, fd["url"], None, None, is_category_page=False)
                            deleted_fids.append(short_hash(fd["url"]))
                    if deleted_fids:
                        with _db_write_lock:
                            conn = connect_db()
                            try:
                                ph = ",".join("?" for _ in deleted_fids)
                                conn.execute(f"DELETE FROM entries WHERE feed_id IN ({ph})", deleted_fids)
                                conn.execute(f"DELETE FROM feeds WHERE id IN ({ph})", deleted_fids)
                                conn.commit()
                            finally:
                                conn.close()

                if os.path.exists(del_path):
                    os.remove(del_path)

                remaining_files = [c["file"] for c in categories if c["slug"] != slug]
                write_glance_pages_order(CONFIG_DIR, remaining_files)
                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "restarted": restarted, **meta})
            return

        if path == "/api/manage/opml/import":
            body = self._read_json_body()
            opml_text = str(body.get("opml") or "").strip()
            if not opml_text:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, "Empty OPML content", "OPML 内容为空")}, 400
                )
                return

            try:
                default_cat = "Imported" if lang == "en" else "导入订阅"
                parsed_feeds = parse_opml_xml(opml_text, default_cat)
            except Exception as exc:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, f"Invalid OPML: {exc}", f"OPML 解析失败: {exc}")[:180]}, 400
                )
                return

            conn = connect_db()
            try:
                lic = get_license_status(conn)
            finally:
                conn.close()

            added_count = 0
            skipped_count = 0
            quota_hit = False
            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                cat_by_name = {c["name"].lower(): c for c in categories}
                existing_slugs = {c["slug"] for c in categories}
                existing_urls = {f["url"] for f in parse_config_feeds(CONFIG_DIR)}
                new_cat_files: list[str] = []

                if lic["feedLimit"] is not None and len(existing_urls) >= lic["feedLimit"]:
                    self._send_json(
                        {
                            "ok": False,
                            "upgradeRequired": True,
                            "error": msg_i18n(
                                lang,
                                f"Desktop Free tier limit ({FREE_FEED_LIMIT} feeds) reached. Unlock BriefBox Pro to import unlimited OPML feeds.",
                                f"已达桌面免费版 {FREE_FEED_LIMIT} 个订阅上限，激活 BriefBox Pro 即可无限导入 OPML 订阅源。",
                            ),
                        },
                        402,
                    )
                    return

                for item in parsed_feeds:
                    f_url = item["url"]
                    if f_url in existing_urls:
                        skipped_count += 1
                        continue
                    if lic["feedLimit"] is not None and len(existing_urls) >= lic["feedLimit"]:
                        quota_hit = True
                        skipped_count += 1
                        continue
                    try:
                        check_url_ssrf_safe(f_url, lang)
                    except ValueError:
                        skipped_count += 1
                        continue

                    cname = item["category"].strip() or default_cat
                    cat_obj = cat_by_name.get(cname.lower())
                    if not cat_obj:
                        cslug = make_unique_slug("", cname, existing_slugs)
                        existing_slugs.add(cslug)
                        cfname = f"{cslug}.yml"
                        cat_obj = {"slug": cslug, "name": cname, "file": cfname, "order": len(categories)}
                        categories.append(cat_obj)
                        cat_by_name[cname.lower()] = cat_obj
                        new_cat_files.append(cfname)

                    cpath = os.path.join(CONFIG_DIR, cat_obj["file"])
                    add_feed_to_category_yaml(cpath, cat_obj["name"], cat_obj["slug"], f_url, item["title"])
                    existing_urls.add(f_url)
                    added_count += 1

                if new_cat_files:
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])
                sync_all_glance_aux_files(CONFIG_DIR)
                sync_config_to_db(force=True)

            if added_count > 0 and not _sync_running:
                threading.Thread(target=sync_all_feeds, kwargs={"force": False}, daemon=True).start()

            restarted = schedule_glance_reload()
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json(
                {
                    "ok": True,
                    "added": added_count,
                    "skipped": skipped_count,
                    "quotaHit": quota_hit,
                    "restarted": restarted,
                    **meta,
                }
            )
            return

        self._send_json({"error": "not_found"}, 404)

    def log_message(self, fmt: str, *args) -> None:
        if len(args) >= 2 and str(args[1]).startswith(("4", "5")):
            print("[http] " + (fmt % args), flush=True)


def background_scheduler() -> None:
    try:
        sync_all_feeds(force=False)
    except Exception as exc:
        print(f"[scheduler] initial sync error: {exc}", flush=True)

    while True:
        time.sleep(SYNC_INTERVAL_SEC)
        try:
            sync_all_feeds(force=False)
        except Exception as exc:
            print(f"[scheduler] periodic sync error: {exc}", flush=True)


def main() -> None:
    if len(sys.argv) > 1 and sys.argv[1] in ("init", "uninstall"):
        from installer import run_cli
        sys.exit(run_cli(sys.argv[1:]))

    try:
        signal.signal(signal.SIGTERM, lambda *_: os._exit(0))
    except Exception:
        pass
    init_db()
    with _config_write_lock:
        sync_all_glance_aux_files(CONFIG_DIR)
        n = sync_config_to_db(force=True)
    print(f"[briefbox] edition={EDITION} initialized {n} feeds from {CONFIG_DIR}", flush=True)
    threading.Thread(target=background_scheduler, daemon=True).start()
    bind_host = "127.0.0.1" if EDITION == "desktop" else "0.0.0.0"
    print(f"[briefbox] listening on {bind_host}:{PORT}", flush=True)
    ThreadingHTTPServer((bind_host, PORT), BriefBoxHTTPHandler).serve_forever()


if __name__ == "__main__":
    main()
