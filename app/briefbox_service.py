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
import socketserver
import sqlite3
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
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
    if _stream is None:
        try:
            setattr(sys, _stream_name, open(os.devnull, "w", encoding="utf-8"))
        except Exception:
            pass
    elif hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

from license_core import verify_license_key  # noqa: E402
from packs_catalog import INTELLIGENCE_PACKS, STARTER_PREVIEW_COUNT  # noqa: E402
from rankings_catalog import FEEDLY_TOPIC_QUERIES, RANKING_CATEGORIES  # noqa: E402
from ai_notes_core import (  # noqa: E402
    ai_filter_entries,
    ai_summarize_entry,
    ai_translate_batch,
    call_llm_chat,
    delete_highlights,
    detect_magpie_gateway,
    export_highlights_markdown,
    get_ai_config,
    get_ai_usage_stats,
    get_public_ai_status,
    init_ai_and_notes_tables,
    is_trusted_ai_url,
    list_highlights,
    save_ai_config,
    save_highlight,
)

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
CATEGORY_INDEX_FILENAME = ".briefbox-categories.json"
EMPTY_CATEGORY_MARKER = "No RSS feeds in this category yet"
GLANCE_SYNC_CATEGORY_TABS = os.environ.get("GLANCE_SYNC_CATEGORY_TABS", "false").lower() in ("1", "true", "yes")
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
_wechat_mp_fetch_lock = threading.Lock()
_last_wechat_mp_req_ts = 0.0
_trusted_bridge_hosts: set[str] = set()
_trusted_bridge_netlocs: set[str] = set()

WECHAT_MEDIA_ALLOWED_HOSTS = {
    "mmbiz.qpic.cn",
    "mmbiz.qlogo.cn",
    "wx.qlogo.cn",
    "res.wx.qq.com",
}
WECHAT_MP_FEED_PREFIX = "https://mp.weixin.qq.com/mp/profile_ext?action=home&fakeid="

_ssl_lock = threading.Lock()
_SSL_CTX: ssl.SSLContext | None = None
_SSL_UNVERIFIED_CTX: ssl.SSLContext | None = None


def _get_ssl_ctx(verified: bool = True) -> ssl.SSLContext:
    global _SSL_CTX, _SSL_UNVERIFIED_CTX
    if verified:
        if _SSL_CTX is None:
            with _ssl_lock:
                if _SSL_CTX is None:
                    _SSL_CTX = ssl.create_default_context()
        return _SSL_CTX
    if _SSL_UNVERIFIED_CTX is None:
        with _ssl_lock:
            if _SSL_UNVERIFIED_CTX is None:
                _SSL_UNVERIFIED_CTX = ssl._create_unverified_context()
    return _SSL_UNVERIFIED_CTX


VALID_THEMES = {
    "midnight-teal",
    "deep-slate",
    "github-dark",
    "obsidian",
    "warm-espresso",
    "paper-light",
    "warm-sepia",
    "host-default",
}
VALID_UI_FONTS = {"system-sans", "modern-sans", "editorial-serif", "wenkai", "geek-mono", "custom"}
VALID_ARTICLE_FONTS = {"follow-ui", "system-sans", "modern-sans", "editorial-serif", "wenkai", "geek-mono", "custom"}
VALID_LINE_HEIGHTS = {"compact", "normal", "relaxed"}
VALID_CONTENT_WIDTHS = {"normal", "wide", "full"}

DEFAULT_UI_SETTINGS: dict = {
    "theme": "midnight-teal",
    "accentColor": "",
    "customBgColor": "",
    "uiFont": "system-sans",
    "customUiFont": "",
    "articleFont": "follow-ui",
    "customArticleFont": "",
    "uiFontSize": 15,
    "fontSize": 16,
    "lineHeight": "normal",
    "contentWidth": "normal",
}


def _clean_hex_color(val: object) -> str:
    s = str(val or "").strip().lower()
    if not s:
        return ""
    if re.fullmatch(r"#[0-9a-f]{6}", s):
        return s
    if re.fullmatch(r"#[0-9a-f]{3}", s):
        return "#" + "".join(ch * 2 for ch in s[1:])
    return ""


def _clean_font_family(val: object) -> str:
    s = str(val or "").strip()
    s = re.sub(r"[;{}<>\\\r\n\t]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:120]


def sanitize_ui_settings(raw: dict | None, base: dict | None = None) -> dict:
    merged = dict(DEFAULT_UI_SETTINGS)
    if isinstance(base, dict):
        merged.update({k: base[k] for k in DEFAULT_UI_SETTINGS if k in base})
    if isinstance(raw, dict):
        if "theme" in raw and str(raw["theme"]) in VALID_THEMES:
            merged["theme"] = str(raw["theme"])
        if "accentColor" in raw:
            merged["accentColor"] = _clean_hex_color(raw["accentColor"])
        if "customBgColor" in raw:
            merged["customBgColor"] = _clean_hex_color(raw["customBgColor"])
        if "uiFont" in raw and str(raw["uiFont"]) in VALID_UI_FONTS:
            merged["uiFont"] = str(raw["uiFont"])
        if "customUiFont" in raw:
            merged["customUiFont"] = _clean_font_family(raw["customUiFont"])
        if "articleFont" in raw and str(raw["articleFont"]) in VALID_ARTICLE_FONTS:
            merged["articleFont"] = str(raw["articleFont"])
        if "customArticleFont" in raw:
            merged["customArticleFont"] = _clean_font_family(raw["customArticleFont"])
        if "uiFontSize" in raw:
            try:
                merged["uiFontSize"] = max(12, min(19, int(raw["uiFontSize"])))
            except (TypeError, ValueError):
                pass
        if "fontSize" in raw:
            try:
                merged["fontSize"] = max(13, min(24, int(raw["fontSize"])))
            except (TypeError, ValueError):
                pass
        if "lineHeight" in raw and str(raw["lineHeight"]) in VALID_LINE_HEIGHTS:
            merged["lineHeight"] = str(raw["lineHeight"])
        if "contentWidth" in raw and str(raw["contentWidth"]) in VALID_CONTENT_WIDTHS:
            merged["contentWidth"] = str(raw["contentWidth"])
    return merged


def get_ui_settings(conn: sqlite3.Connection) -> dict:
    row = conn.execute("SELECT value FROM settings WHERE key = 'ui_settings'").fetchone()
    if not row or not row["value"]:
        return dict(DEFAULT_UI_SETTINGS)
    try:
        parsed = json.loads(row["value"])
    except Exception:
        return dict(DEFAULT_UI_SETTINGS)
    return sanitize_ui_settings(parsed)


def save_ui_settings(conn: sqlite3.Connection, patch: dict) -> dict:
    current = get_ui_settings(conn)
    updated = sanitize_ui_settings(patch, base=current)
    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('ui_settings', ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (json.dumps(updated, ensure_ascii=False),),
    )
    return updated


DEFAULT_WECHAT_CONFIG: dict = {
    "mpToken": "",
    "mpCookie": "",
    "mpAccountName": "",
    "mpUpdatedAt": 0,
    "mpStatus": "unconfigured",
    "mpLastError": "",
    "bridgeUrl": "",
    "bridgeAuthCode": "",
    "minSyncIntervalMin": 60,
}


def _refresh_trusted_bridge_cache(bridge_url: str) -> None:
    _trusted_bridge_hosts.clear()
    _trusted_bridge_netlocs.clear()
    clean = (bridge_url or "").strip()
    if not clean:
        return
    p = urllib.parse.urlparse(clean)
    if p.scheme in ("http", "https") and p.hostname:
        _trusted_bridge_hosts.add(p.hostname.lower())
        if p.netloc:
            _trusted_bridge_netlocs.add(p.netloc.lower())


def get_wechat_config(conn: sqlite3.Connection) -> dict:
    row = conn.execute("SELECT value FROM settings WHERE key = 'wechat_config'").fetchone()
    cfg = dict(DEFAULT_WECHAT_CONFIG)
    if row and row["value"]:
        try:
            parsed = json.loads(row["value"])
            if isinstance(parsed, dict):
                for k in DEFAULT_WECHAT_CONFIG:
                    if k in parsed:
                        cfg[k] = parsed[k]
        except Exception:
            pass
    _refresh_trusted_bridge_cache(str(cfg.get("bridgeUrl") or ""))
    return cfg


def get_public_wechat_status(conn: sqlite3.Connection) -> dict:
    cfg = get_wechat_config(conn)
    has_mp = bool(str(cfg.get("mpToken") or "").strip() and str(cfg.get("mpCookie") or "").strip())
    bridge_url = str(cfg.get("bridgeUrl") or "").strip()
    tok = str(cfg.get("mpToken") or "").strip()
    tok_preview = (tok[:3] + "•••" + tok[-2:]) if len(tok) > 5 else ("•••" if tok else "")
    status = str(cfg.get("mpStatus") or "unconfigured")
    if not has_mp:
        status = "unconfigured"
    elif status == "unconfigured":
        status = "ok"
    return {
        "hasMpAuth": has_mp,
        "mpTokenPreview": tok_preview,
        "mpAccountName": str(cfg.get("mpAccountName") or ""),
        "mpUpdatedAt": int(cfg.get("mpUpdatedAt") or 0),
        "mpStatus": status,
        "mpLastError": str(cfg.get("mpLastError") or ""),
        "bridgeUrl": bridge_url,
        "hasBridge": bool(bridge_url),
        "hasBridgeAuth": bool(str(cfg.get("bridgeAuthCode") or "").strip()),
        "minSyncIntervalMin": max(15, min(720, int(cfg.get("minSyncIntervalMin") or 60))),
    }


def save_wechat_config(conn: sqlite3.Connection, patch: dict) -> dict:
    cfg = get_wechat_config(conn)
    now = int(time.time())
    if "clearMpAuth" in patch and patch["clearMpAuth"]:
        cfg["mpToken"] = ""
        cfg["mpCookie"] = ""
        cfg["mpAccountName"] = ""
        cfg["mpStatus"] = "unconfigured"
        cfg["mpLastError"] = ""
    else:
        if "mpToken" in patch:
            t_val = str(patch.get("mpToken") or "").strip()
            if t_val:
                cfg["mpToken"] = re.sub(r"[^\w-]", "", t_val)[:64]
        if "mpCookie" in patch:
            c_val = str(patch.get("mpCookie") or "").strip().replace("\r", " ").replace("\n", " ")
            if c_val:
                cfg["mpCookie"] = c_val[:12000]
        if "mpAccountName" in patch:
            cfg["mpAccountName"] = str(patch.get("mpAccountName") or "").strip()[:80]
        if ("mpToken" in patch or "mpCookie" in patch) and cfg["mpToken"] and cfg["mpCookie"]:
            cfg["mpUpdatedAt"] = now
            cfg["mpStatus"] = "ok"
            cfg["mpLastError"] = ""

    if "bridgeUrl" in patch:
        b_url = str(patch.get("bridgeUrl") or "").strip().rstrip("/")
        if b_url:
            p = urllib.parse.urlparse(b_url)
            if p.scheme in ("http", "https") and p.netloc:
                cfg["bridgeUrl"] = f"{p.scheme}://{p.netloc}{p.path.rstrip('/')}"
        else:
            cfg["bridgeUrl"] = ""

    if "bridgeAuthCode" in patch:
        if patch["bridgeAuthCode"] is None or patch["bridgeAuthCode"] == "":
            cfg["bridgeAuthCode"] = ""
        else:
            cfg["bridgeAuthCode"] = str(patch["bridgeAuthCode"]).strip()[:256]

    if "minSyncIntervalMin" in patch:
        try:
            cfg["minSyncIntervalMin"] = max(15, min(720, int(patch["minSyncIntervalMin"])))
        except (TypeError, ValueError):
            pass

    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('wechat_config', ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (json.dumps(cfg, ensure_ascii=False),),
    )
    _refresh_trusted_bridge_cache(str(cfg.get("bridgeUrl") or ""))
    return cfg


def normalize_wechat_mp_feed_url(url: str) -> tuple[bool, str, str]:
    """Return (is_wechat_mp, fakeid, canonical_url)."""
    s = (url or "").strip()
    if s.startswith("wechat-mp://"):
        rest = s[len("wechat-mp://") :]
        fakeid = urllib.parse.unquote(rest.split("?", 1)[0].strip("/"))
        if fakeid:
            return True, fakeid, WECHAT_MP_FEED_PREFIX + urllib.parse.quote(fakeid, safe="")
    if "mp.weixin.qq.com/mp/profile_ext" in s and "fakeid=" in s:
        p = urllib.parse.urlparse(s)
        qs = urllib.parse.parse_qs(p.query)
        fakeid = (qs.get("fakeid") or [""])[0].strip()
        if fakeid:
            return True, fakeid, WECHAT_MP_FEED_PREFIX + urllib.parse.quote(fakeid, safe="")
    return False, "", s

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

    if (
        ALLOW_PRIVATE_NETWORK
        or hostname in ALLOWED_INTERNAL_HOSTS
        or (parsed.netloc or "").lower() in _trusted_bridge_netlocs
        or hostname in _trusted_bridge_hosts
        or is_trusted_ai_url(url)
    ):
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
            init_ai_and_notes_tables(conn)
            get_wechat_config(conn)
            get_ai_config(conn, CONFIG_DIR)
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
    if feed_url.startswith("wechat-mp://") or "mp.weixin.qq.com" in feed_url:
        return "https://mp.weixin.qq.com"
    p = urllib.parse.urlparse(feed_url)
    if p.scheme and p.netloc:
        if "feeds.feedburner.com/ign" in feed_url:
            return "https://www.ign.com"
        if "hnrss.org" in p.netloc:
            return "https://news.ycombinator.com"
        return f"{p.scheme}://{p.netloc}"
    return ""


def domain_of(url: str) -> str:
    if url.startswith("wechat-mp://"):
        return "mp.weixin.qq.com"
    p = urllib.parse.urlparse(url)
    host = p.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    return host


# ---------------------------------------------------------------------------
# Glance YAML Config Discovery & Modularization
# ---------------------------------------------------------------------------


def ensure_modular_glance_config(config_dir: str) -> None:
    """Initialize a default config ONLY when `glance.yml` does not exist yet.

    Never split, reorder, or rewrite an existing user's `glance.yml` inline dashboards.
    """
    os.makedirs(config_dir, exist_ok=True)
    glance_yml = os.path.join(config_dir, "glance.yml")
    if os.path.isfile(glance_yml):
        return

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
    with open(glance_yml, "w", encoding="utf-8") as f:
        f.write("pages:\n  - $include: tech.yml\n  - $include: reader.yml\n")


def _split_yaml_target(path: str) -> tuple[str, str | None]:
    if "#" in path:
        real_path, inline_slug = path.split("#", 1)
        return real_path, (inline_slug.strip() or None)
    return path, None


def _parse_glance_pages_section(lines: list[str], config_dir: str) -> tuple[int, int, list[dict]]:
    pages_idx = -1
    for idx, ln in enumerate(lines):
        if re.match(r"^pages:\s*(?:#.*)?$", ln):
            pages_idx = idx
            break
    if pages_idx == -1:
        return -1, -1, []

    end_idx = pages_idx + 1
    while end_idx < len(lines):
        ln = lines[end_idx]
        s = ln.strip()
        if s and not s.startswith("#") and not ln[0].isspace():
            break
        end_idx += 1

    page_indent: int | None = None
    for idx in range(pages_idx + 1, end_idx):
        m = re.match(r"^(\s*)-\s+(?:name:|\$include:)", lines[idx])
        if m:
            page_indent = len(m.group(1))
            break
    if page_indent is None:
        return pages_idx, end_idx, []

    entries: list[dict] = []
    used_slugs: set[str] = set()
    idx = pages_idx + 1
    while idx < end_idx:
        ln = lines[idx]
        s = ln.strip()
        if not s or s.startswith("#"):
            idx += 1
            continue
        cur_indent = len(ln) - len(ln.lstrip(" "))
        if cur_indent != page_indent:
            idx += 1
            continue

        m_inc = re.match(r"^\s*-\s+\$include:\s*(.+?)\s*$", ln)
        if m_inc:
            raw_inc = m_inc.group(1).split("#", 1)[0].strip()
            inc_file = unquote_yaml(raw_inc)
            used_slugs.add(os.path.splitext(inc_file)[0])
            entries.append(
                {
                    "kind": "include",
                    "file": inc_file,
                    "start": idx,
                    "end": idx + 1,
                    "indent": page_indent,
                }
            )
            idx += 1
            continue

        m_inline = re.match(r"^\s*-\s+name:\s*(.+?)\s*$", ln)
        if m_inline:
            p_name = unquote_yaml(m_inline.group(1))
            blk_end = min(end_idx, _find_block_end(lines, idx, page_indent))
            raw_block = lines[idx:blk_end]
            p_slug = ""
            for bl in raw_block[1:8]:
                ms = re.match(r"^\s+slug:\s*(.+?)\s*$", bl)
                if ms and (len(bl) - len(bl.lstrip(" "))) == page_indent + 2:
                    p_slug = unquote_yaml(ms.group(1))
                    break
            if not p_slug:
                if len(entries) == 0 and p_name.lower() in ("home", "首页", "dashboard", "startpage"):
                    p_slug = "home"
                else:
                    base = re.sub(r"[^a-z0-9]+", "-", p_name.lower()).strip("-")
                    if not base:
                        base = f"page-{len(entries) + 1}"
                    cand = base
                    seq = 2
                    while cand in used_slugs:
                        cand = f"{base}-{seq}"
                        seq += 1
                    p_slug = cand
            used_slugs.add(p_slug)
            has_rss = any(re.match(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", bl) for bl in raw_block)
            entries.append(
                {
                    "kind": "inline",
                    "name": p_name,
                    "slug": p_slug,
                    "start": idx,
                    "end": blk_end,
                    "indent": page_indent,
                    "has_rss": has_rss,
                }
            )
            idx = blk_end
            continue

        idx += 1

    return pages_idx, end_idx, entries


def _dedent_inline_page(block_lines: list[str], indent: int) -> list[str]:
    out: list[str] = []
    for bl in block_lines:
        if len(bl) >= indent and bl[:indent].strip() == "":
            out.append(bl[indent:])
        else:
            out.append(bl)
    return out


def _reindent_inline_page(dedented_lines: list[str], indent: int) -> list[str]:
    pad = " " * indent
    return [(pad + dl if dl.strip() else dl) for dl in dedented_lines]


def _is_rss_category_yaml_file(path: str) -> bool:
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except OSError:
        return False
    if EMPTY_CATEGORY_MARKER in text:
        return True
    return bool(re.search(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", text, re.M))


def _load_category_order_index(config_dir: str) -> list[str]:
    idx_path = os.path.join(config_dir, CATEGORY_INDEX_FILENAME)
    if not os.path.isfile(idx_path):
        return []
    try:
        with open(idx_path, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, list):
            return [str(x).strip() for x in data if str(x).strip()]
    except Exception:
        pass
    return []


def _save_category_order_index(config_dir: str, category_files: list[str]) -> None:
    idx_path = os.path.join(config_dir, CATEGORY_INDEX_FILENAME)
    clean: list[str] = []
    seen: set[str] = set()
    for fn in category_files:
        s = str(fn or "").strip()
        if s and s not in seen:
            seen.add(s)
            clean.append(s)
    try:
        with open(idx_path, "w", encoding="utf-8") as f:
            json.dump(clean, f, ensure_ascii=False, indent=2)
    except OSError:
        pass


def read_page_header(path: str) -> tuple[str, str]:
    real_path, inline_slug = _split_yaml_target(path)
    if inline_slug:
        try:
            with open(real_path, encoding="utf-8") as f:
                lines = f.read().splitlines()
            _, _, entries = _parse_glance_pages_section(lines, os.path.dirname(real_path))
            for ent in entries:
                if ent.get("kind") == "inline" and ent.get("slug") == inline_slug:
                    return str(ent["name"]), str(ent["slug"])
        except OSError:
            pass
        return inline_slug, inline_slug

    name = ""
    slug = ""
    try:
        with open(real_path, encoding="utf-8") as f:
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
        slug = os.path.splitext(os.path.basename(real_path))[0]
    if not name:
        name = slug
    return name, slug


def list_category_pages(config_dir: str) -> list[dict]:
    ensure_modular_glance_config(config_dir)
    glance_yml = os.path.join(config_dir, "glance.yml")

    discovered: dict[str, tuple[str, str]] = {}
    natural_order: list[str] = []

    def _register(file_ref: str, name: str, slug: str) -> None:
        if file_ref not in discovered:
            discovered[file_ref] = (name, slug)
            natural_order.append(file_ref)

    if os.path.isfile(glance_yml):
        try:
            with open(glance_yml, encoding="utf-8") as f:
                g_lines = f.read().splitlines()
            _, _, page_entries = _parse_glance_pages_section(g_lines, config_dir)
            for idx, ent in enumerate(page_entries):
                if ent["kind"] == "include":
                    fname = ent["file"]
                    if fname in SYSTEM_PAGE_FILES:
                        continue
                    full = os.path.join(config_dir, fname)
                    if not os.path.isfile(full) or not _is_rss_category_yaml_file(full):
                        continue
                    name, slug = read_page_header(full)
                    _register(fname, name, slug)
                elif ent["kind"] == "inline":
                    # Never expose the primary dashboard page (index 0 when named Home/Startpage/Dashboard)
                    # unless it is a dedicated RSS page; skip all inline pages without `- type: rss`.
                    if not ent.get("has_rss"):
                        continue
                    if idx == 0 and ent["slug"] == "home":
                        continue
                    file_ref = f"glance.yml#{ent['slug']}"
                    _register(file_ref, ent["name"], ent["slug"])
        except OSError:
            pass

    # Also discover BriefBox-managed standalone category `.yml` files in config_dir
    # (which are purposefully NOT injected into `glance.yml` top-level tabs by default).
    try:
        for fname in sorted(os.listdir(config_dir)):
            if not fname.endswith(".yml") or fname in SYSTEM_PAGE_FILES:
                continue
            full = os.path.join(config_dir, fname)
            if not os.path.isfile(full) or not _is_rss_category_yaml_file(full):
                continue
            name, slug = read_page_header(full)
            _register(fname, name, slug)
    except OSError:
        pass

    saved_order = _load_category_order_index(config_dir)
    ordered_refs: list[str] = []
    seen_refs: set[str] = set()
    for ref in saved_order + natural_order:
        if ref in discovered and ref not in seen_refs:
            seen_refs.add(ref)
            ordered_refs.append(ref)

    categories: list[dict] = []
    used_slugs: set[str] = set()
    for ref in ordered_refs:
        name, slug = discovered[ref]
        eff_slug = slug
        if eff_slug in used_slugs:
            seq = 2
            while f"{slug}-{seq}" in used_slugs:
                seq += 1
            eff_slug = f"{slug}-{seq}"
        used_slugs.add(eff_slug)
        categories.append(
            {
                "slug": eff_slug,
                "name": name,
                "file": ref,
                "order": len(categories),
            }
        )
    return categories


def _extract_feeds_from_lines(lines: list[str]) -> list[dict]:
    """Extract feed items strictly from `- type: rss` widget blocks so monitor/bookmark URLs are ignored."""
    out: list[dict] = []
    n = len(lines)
    w_idx = 0
    while w_idx < n:
        m_rss = re.match(r"^(\s*)-\s+type:\s*rss\s*(?:#.*)?$", lines[w_idx])
        if not m_rss:
            w_idx += 1
            continue
        w_indent = len(m_rss.group(1))
        w_end = _find_block_end(lines, w_idx, w_indent)

        i = w_idx + 1
        while i < w_end:
            m = re.match(r"^(\s*)-\s+url:\s*(.+?)\s*$", lines[i])
            if not m:
                i += 1
                continue
            indent = len(m.group(1))
            url = unquote_yaml(m.group(2))
            title = ""
            headers: dict[str, str] = {}
            j = i + 1
            while j < w_end:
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
                    while k < w_end:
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

        w_idx = w_end
    return out


def extract_feeds_from_yaml_file(path: str) -> list[dict]:
    real_path, inline_slug = _split_yaml_target(path)
    try:
        with open(real_path, encoding="utf-8") as f:
            lines = f.read().splitlines()
    except OSError:
        return []

    if inline_slug:
        _, _, entries = _parse_glance_pages_section(lines, os.path.dirname(real_path))
        for ent in entries:
            if ent["kind"] == "inline" and ent["slug"] == inline_slug:
                return _extract_feeds_from_lines(lines[ent["start"] : ent["end"]])
        return []

    return _extract_feeds_from_lines(lines)


def parse_config_feeds(config_dir: str) -> list[dict]:
    categories = list_category_pages(config_dir)
    ordered_sources: list[tuple[str, str, str]] = [
        (os.path.join(config_dir, c["file"]), c["name"], c["slug"]) for c in categories
    ]
    fallback_cat = categories[0]["name"] if categories else "General"
    fallback_slug = categories[0]["slug"] if categories else "general"

    home_path = os.path.join(config_dir, "home.yml")
    if os.path.isfile(home_path):
        ordered_sources.append((home_path, fallback_cat, fallback_slug))

    # Also capture any `- type: rss` feeds sitting on a primary inline Glance dashboard (e.g. `Home` / `Startpage`)
    glance_yml = os.path.join(config_dir, "glance.yml")
    if os.path.isfile(glance_yml):
        try:
            with open(glance_yml, encoding="utf-8") as f:
                g_lines = f.read().splitlines()
            _, _, entries = _parse_glance_pages_section(g_lines, config_dir)
            cat_refs = {c["file"] for c in categories}
            for ent in entries:
                if ent["kind"] == "inline" and ent.get("has_rss"):
                    ref = f"glance.yml#{ent['slug']}"
                    if ref not in cat_refs:
                        ordered_sources.append(
                            (os.path.join(config_dir, ref), ent["name"] or fallback_cat, ent["slug"] or fallback_slug)
                        )
        except OSError:
            pass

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


def _load_yaml_target_lines(path: str) -> tuple[list[str] | None, tuple[list[str], int, int, int] | None]:
    real_path, inline_slug = _split_yaml_target(path)
    if not os.path.isfile(real_path):
        return None, None
    with open(real_path, encoding="utf-8") as f:
        full_lines = f.read().splitlines()
    if not inline_slug:
        return full_lines, None
    _, _, entries = _parse_glance_pages_section(full_lines, os.path.dirname(real_path))
    for ent in entries:
        if ent["kind"] == "inline" and ent["slug"] == inline_slug:
            s_idx, e_idx, ind = ent["start"], ent["end"], ent["indent"]
            return _dedent_inline_page(full_lines[s_idx:e_idx], ind), (full_lines, s_idx, e_idx, ind)
    return None, None


def _save_yaml_target_lines(
    path: str,
    target_lines: list[str],
    inline_ctx: tuple[list[str], int, int, int] | None,
) -> None:
    real_path, inline_slug = _split_yaml_target(path)
    if inline_slug and inline_ctx is not None:
        full_lines, s_idx, e_idx, ind = inline_ctx
        reindented = _reindent_inline_page(target_lines, ind)
        updated = full_lines[:s_idx] + reindented + full_lines[e_idx:]
        with open(real_path, "w", encoding="utf-8") as f:
            f.write("\n".join(updated).rstrip() + "\n")
        return
    with open(real_path, "w", encoding="utf-8") as f:
        f.write("\n".join(target_lines).rstrip() + "\n")


def _append_rss_widget_preserving_existing(lines: list[str], cat_name: str, feeds: list[dict]) -> list[str]:
    last_widgets_idx = -1
    widgets_indent = 6
    for idx, ln in enumerate(lines):
        m_w = re.match(r"^(\s*)widgets:\s*(?:#.*)?$", ln)
        if m_w:
            last_widgets_idx = idx
            widgets_indent = len(m_w.group(1))
    if last_widgets_idx == -1:
        return lines
    insert_at = _find_block_end(lines, last_widgets_idx, widgets_indent)
    w_pad = " " * (widgets_indent + 2)
    k_pad = " " * (widgets_indent + 4)
    f_pad = " " * (widgets_indent + 6)
    block = [
        f"{w_pad}- type: rss",
        f"{k_pad}title: {yaml_quote(cat_name)}",
        f"{k_pad}style: detailed-list",
        f"{k_pad}limit: 25",
        f"{k_pad}collapse-after: 10",
        f"{k_pad}cache: 3h",
        f"{k_pad}feeds:",
    ]
    for fd in feeds:
        block.extend(
            [
                f"{f_pad}- url: {yaml_quote(fd['url'])}",
                f"{f_pad}  title: {yaml_quote(fd['title'])}",
                f"{f_pad}  limit: 4",
            ]
        )
    out = list(lines)
    out[insert_at:insert_at] = block
    return out


def add_feed_to_category_yaml(
    path: str, cat_name: str, cat_slug: str, feed_url: str, feed_title: str
) -> None:
    lines, inline_ctx = _load_yaml_target_lines(path)
    if lines is None:
        real_path, inline_slug = _split_yaml_target(path)
        if not inline_slug:
            with open(real_path, "w", encoding="utf-8") as f:
                f.write(render_fresh_rss_category_page(cat_name, cat_slug, [{"url": feed_url, "title": feed_title}]))
        return

    has_rss_widget = any(re.match(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", ln) for ln in lines)
    if not has_rss_widget:
        joined = "\n".join(lines)
        if inline_ctx is None and (EMPTY_CATEGORY_MARKER in joined or not joined.strip()):
            fresh_lines = render_fresh_rss_category_page(
                cat_name, cat_slug, [{"url": feed_url, "title": feed_title}]
            ).splitlines()
            _save_yaml_target_lines(path, fresh_lines, None)
        else:
            merged = _append_rss_widget_preserving_existing(lines, cat_name, [{"url": feed_url, "title": feed_title}])
            _save_yaml_target_lines(path, merged, inline_ctx)
        return

    existing = _extract_feeds_from_lines(lines)
    if any(it["url"] == feed_url for it in existing):
        update_or_remove_feed_in_yaml(
            path, feed_url, new_url=feed_url, new_title=feed_title, is_category_page=(inline_ctx is None)
        )
        return

    target_rss_idx = -1
    in_full_col = False
    for idx, ln in enumerate(lines):
        m_col = re.match(r"^\s*-\s+size:\s*(small|full)\s*$", ln)
        if m_col:
            in_full_col = m_col.group(1) == "full"
        if re.match(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", ln):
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
    _save_yaml_target_lines(path, lines, inline_ctx)


def add_feeds_to_category_yaml_bulk(
    path: str, cat_name: str, cat_slug: str, feeds_to_add: list[dict]
) -> int:
    if not feeds_to_add:
        return 0
    lines, inline_ctx = _load_yaml_target_lines(path)
    if lines is None:
        real_path, inline_slug = _split_yaml_target(path)
        if not inline_slug:
            with open(real_path, "w", encoding="utf-8") as f:
                f.write(render_fresh_rss_category_page(cat_name, cat_slug, feeds_to_add))
            return len(feeds_to_add)
        return 0

    has_rss_widget = any(re.match(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", ln) for ln in lines)
    if not has_rss_widget:
        joined = "\n".join(lines)
        if inline_ctx is None and (EMPTY_CATEGORY_MARKER in joined or not joined.strip()):
            fresh_lines = render_fresh_rss_category_page(cat_name, cat_slug, feeds_to_add).splitlines()
            _save_yaml_target_lines(path, fresh_lines, None)
        else:
            merged = _append_rss_widget_preserving_existing(lines, cat_name, feeds_to_add)
            _save_yaml_target_lines(path, merged, inline_ctx)
        return len(feeds_to_add)

    existing_urls = {it["url"] for it in _extract_feeds_from_lines(lines)}
    fresh = [fd for fd in feeds_to_add if fd["url"] not in existing_urls]
    if not fresh:
        return 0

    target_rss_idx = -1
    in_full_col = False
    for idx, ln in enumerate(lines):
        m_col = re.match(r"^\s*-\s+size:\s*(small|full)\s*$", ln)
        if m_col:
            in_full_col = m_col.group(1) == "full"
        if re.match(r"^\s*-\s+type:\s*rss\s*(?:#.*)?$", ln):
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

    new_block: list[str] = []
    if feeds_key_idx == -1:
        insert_at = w_end
        item_pad = " " * (w_indent + 4)
        new_block.append(" " * (w_indent + 2) + "feeds:")
    else:
        insert_at = _find_block_end(lines, feeds_key_idx, feeds_indent)
        item_indent = feeds_indent + 2
        for k in range(feeds_key_idx + 1, insert_at):
            m_u = re.match(r"^(\s*)-\s+url:\s*", lines[k])
            if m_u:
                item_indent = len(m_u.group(1))
                break
        item_pad = " " * item_indent

    for fd in fresh:
        new_block.extend(
            [
                f"{item_pad}- url: {yaml_quote(fd['url'])}",
                f"{item_pad}  title: {yaml_quote(fd['title'])}",
                f"{item_pad}  limit: 4",
            ]
        )

    lines[insert_at:insert_at] = new_block
    _save_yaml_target_lines(path, lines, inline_ctx)
    return len(fresh)


def remove_feeds_from_yaml_bulk(
    path: str, target_urls: set[str], is_category_page: bool = True
) -> int:
    if not target_urls:
        return 0
    lines, inline_ctx = _load_yaml_target_lines(path)
    if lines is None:
        return 0
    page_name, page_slug = read_page_header(path)

    removed = 0
    w_idx = 0
    while w_idx < len(lines):
        m_rss = re.match(r"^(\s*)-\s+type:\s*rss\s*(?:#.*)?$", lines[w_idx])
        if not m_rss:
            w_idx += 1
            continue
        w_indent = len(m_rss.group(1))
        w_end = _find_block_end(lines, w_idx, w_indent)
        i = w_idx + 1
        while i < w_end:
            m = re.match(r"^(\s*)-\s+url:\s*(.+?)\s*$", lines[i])
            if not m:
                i += 1
                continue
            item_indent = len(m.group(1))
            u_val = unquote_yaml(m.group(2))
            if u_val not in target_urls:
                i += 1
                continue
            block_end = min(w_end, _find_block_end(lines, i, item_indent))
            del lines[i:block_end]
            w_end -= (block_end - i)
            removed += 1
        w_idx = w_end

    if not removed:
        return 0

    lines = _prune_empty_widgets_and_columns(
        lines, is_category_page and (inline_ctx is None), page_name, page_slug
    )
    _save_yaml_target_lines(path, lines, inline_ctx)
    return removed


def update_or_remove_feed_in_yaml(
    path: str,
    target_url: str,
    new_url: str | None = None,
    new_title: str | None = None,
    is_category_page: bool = True,
) -> bool:
    lines, inline_ctx = _load_yaml_target_lines(path)
    if lines is None:
        return False
    page_name, page_slug = read_page_header(path)

    modified = False
    w_idx = 0
    while w_idx < len(lines):
        m_rss = re.match(r"^(\s*)-\s+type:\s*rss\s*(?:#.*)?$", lines[w_idx])
        if not m_rss:
            w_idx += 1
            continue
        w_indent = len(m_rss.group(1))
        w_end = _find_block_end(lines, w_idx, w_indent)
        i = w_idx + 1
        while i < w_end:
            m = re.match(r"^(\s*)-\s+url:\s*(.+?)\s*$", lines[i])
            if not m:
                i += 1
                continue
            item_indent = len(m.group(1))
            u_val = unquote_yaml(m.group(2))
            if u_val != target_url:
                i += 1
                continue

            block_end = min(w_end, _find_block_end(lines, i, item_indent))
            modified = True

            if new_url is None and new_title is None:
                del lines[i:block_end]
                w_end -= (block_end - i)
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
                        w_end += 1
                i = block_end
        w_idx = w_end

    if not modified:
        return False

    if new_url is None and new_title is None:
        lines = _prune_empty_widgets_and_columns(
            lines, is_category_page and (inline_ctx is None), page_name, page_slug
        )

    _save_yaml_target_lines(path, lines, inline_ctx)
    return True


def update_category_page_header(path: str, new_name: str) -> None:
    lines, inline_ctx = _load_yaml_target_lines(path)
    if lines is None:
        return
    for idx, ln in enumerate(lines):
        if re.match(r"^-\s+name:\s*", ln):
            lines[idx] = f"- name: {yaml_quote(new_name)}"
            break
    _save_yaml_target_lines(path, lines, inline_ctx)


def write_glance_pages_order(
    config_dir: str,
    category_files: list[str],
    removed_file: str | None = None,
) -> None:
    """Persist BriefBox category order without replacing or clobbering existing Glance dashboards.

    - Always records BriefBox's category order in `.briefbox-categories.json`.
    - Leaves inline Glance pages and non-RSS Glance dashboard tabs untouched.
    - Removes a deleted standalone `$include:` line from `glance.yml` if `removed_file` was included.
    - Reorders already-included RSS category tabs in-place relative to each other without moving
      primary dashboards or `reader.yml`.
    - Only injects brand-new category tabs into `glance.yml` when `GLANCE_SYNC_CATEGORY_TABS=true`.
    """
    _save_category_order_index(config_dir, category_files)

    glance_yml = os.path.join(config_dir, "glance.yml")
    if not os.path.isfile(glance_yml):
        return
    with open(glance_yml, encoding="utf-8") as f:
        lines = f.read().splitlines()

    pages_idx, end_idx, entries = _parse_glance_pages_section(lines, config_dir)
    if pages_idx == -1:
        return

    standalone_cats = [
        fn
        for fn in category_files
        if "#" not in fn and fn not in SYSTEM_PAGE_FILES and os.path.isfile(os.path.join(config_dir, fn))
    ]
    cat_set = set(standalone_cats)
    existing_included_cats = [
        ent["file"]
        for ent in entries
        if ent["kind"] == "include" and ent["file"] in cat_set
    ]
    ordered_included_cats = [fn for fn in standalone_cats if fn in set(existing_included_cats)]

    changed = False
    new_lines = list(lines)

    # 1. Reorder any category `$include:` lines that already exist in `glance.yml` in-place
    cat_slot_lines = [
        ent["start"]
        for ent in entries
        if ent["kind"] == "include" and ent["file"] in cat_set
    ]
    if len(cat_slot_lines) == len(ordered_included_cats) and len(cat_slot_lines) > 1:
        for slot_idx, target_fn in zip(cat_slot_lines, ordered_included_cats):
            indent_pad = " " * (len(new_lines[slot_idx]) - len(new_lines[slot_idx].lstrip(" ")))
            desired_line = f"{indent_pad}- $include: {target_fn}"
            if new_lines[slot_idx].strip() != desired_line.strip():
                new_lines[slot_idx] = desired_line
                changed = True

    # 2. Remove an explicitly deleted standalone category include so Glance never fails to boot
    if removed_file and "#" not in removed_file and removed_file not in SYSTEM_PAGE_FILES:
        for idx in range(end_idx - 1, pages_idx, -1):
            m_inc = re.match(r"^\s*-\s+\$include:\s*(.+?)\s*$", new_lines[idx])
            if m_inc and unquote_yaml(m_inc.group(1).split("#", 1)[0].strip()) == removed_file:
                del new_lines[idx]
                end_idx -= 1
                changed = True

    # 3. Optional opt-in: append new category tabs to Glance top nav only when GLANCE_SYNC_CATEGORY_TABS=true
    if GLANCE_SYNC_CATEGORY_TABS:
        present_includes = set(existing_included_cats)
        missing_for_nav = [fn for fn in standalone_cats if fn not in present_includes]
        if missing_for_nav:
            page_indent = " " * (entries[0]["indent"] if entries else 2)
            insert_at = end_idx
            while insert_at > pages_idx + 1 and not new_lines[insert_at - 1].strip():
                insert_at -= 1
            to_add = [f"{page_indent}- $include: {fn}" for fn in missing_for_nav]
            new_lines[insert_at:insert_at] = to_add
            changed = True

    if changed:
        with open(glance_yml, "w", encoding="utf-8") as f:
            f.write("\n".join(new_lines).rstrip() + "\n")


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
    if EDITION != "desktop":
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


def parse_batch_feed_input(raw_text: str, default_category: str = "Imported") -> tuple[list[dict], list[dict]]:
    text = (raw_text or "").strip()
    if not text:
        return [], []

    head_lower = text[:4096].lower()
    if "<opml" in head_lower or ("<outline" in head_lower and "xmlurl" in head_lower):
        parsed = parse_opml_xml(text, default_category)
        return parsed, []

    valid: list[dict] = []
    invalid: list[dict] = []
    seen_urls: set[str] = set()

    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            continue

        md_match = re.search(r"\[([^\]]+)\]\((https?://[^\s)]+)\)", line, re.I)
        if md_match:
            title_cand = md_match.group(1).strip()
            url_cand = md_match.group(2).strip()
            if url_cand not in seen_urls:
                seen_urls.add(url_cand)
                valid.append(
                    {
                        "category": default_category,
                        "title": title_cand,
                        "url": url_cand,
                    }
                )
            continue

        url_matches = list(re.finditer(r"https?://[^\s<>\"',;|)\]]+", line, re.I))
        if not url_matches:
            invalid.append({"line": line_no, "raw": line[:140], "reason": "invalid_url"})
            continue

        if len(url_matches) > 1:
            for um in url_matches:
                u = um.group(0).rstrip(".,;)")
                if u and u not in seen_urls:
                    seen_urls.add(u)
                    valid.append({"category": default_category, "title": "", "url": u})
            continue

        um = url_matches[0]
        url_cand = um.group(0).rstrip(".,;)")
        rem = (line[: um.start()] + " " + line[um.end() :]).strip()
        rem = re.sub(r"^[-*•\d.)\s]+", "", rem).strip()
        rem = rem.strip(" \t,|—–-:")
        if url_cand not in seen_urls:
            seen_urls.add(url_cand)
            valid.append(
                {
                    "category": default_category,
                    "title": rem,
                    "url": url_cand,
                }
            )

    return valid, invalid


# ---------------------------------------------------------------------------
# DB <-> Config Sync & Feed Parsing
# ---------------------------------------------------------------------------


def sync_config_to_db(force: bool = False) -> int:
    global _last_config_mtime
    ensure_modular_glance_config(CONFIG_DIR)
    ymls = glob.glob(os.path.join(CONFIG_DIR, "*.yml"))
    cat_idx_file = os.path.join(CONFIG_DIR, CATEGORY_INDEX_FILENAME)
    if os.path.isfile(cat_idx_file):
        ymls.append(cat_idx_file)
    max_mtime = max((os.path.getmtime(p) for p in ymls), default=0.0)
    if not force and max_mtime <= _last_config_mtime and _last_config_mtime > 0:
        return 0

    if not force and max_mtime > 0:
        conn = connect_db()
        try:
            row = conn.execute("SELECT value FROM settings WHERE key = 'config_sync_mtime'").fetchone()
            cnt_row = conn.execute("SELECT COUNT(*) AS cnt FROM feeds WHERE active = 1").fetchone()
            saved_mtime = float(row["value"]) if (row and row["value"]) else 0.0
            active_cnt = int(cnt_row["cnt"] or 0) if cnt_row else 0
            if active_cnt > 0 and abs(max_mtime - saved_mtime) < 1e-4:
                _last_config_mtime = max_mtime
                return active_cnt
        except Exception:
            pass
        finally:
            conn.close()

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
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('config_sync_mtime', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (f"{max_mtime:.6f}",),
            )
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


def _parse_json_feed_bytes(raw: bytes, feed_url: str) -> tuple[str, str, list[dict]] | None:
    stripped = raw.lstrip(b"\xef\xbb\xbf \t\r\n")
    if not stripped.startswith(b"{"):
        return None
    try:
        doc = json.loads(stripped.decode("utf-8", "replace"))
    except Exception:
        return None
    if not isinstance(doc, dict) or not isinstance(doc.get("items"), list):
        return None

    now = int(time.time())
    feed_title = str(doc.get("title") or "").strip()
    site_url = str(doc.get("home_page_url") or "").strip()
    if site_url:
        site_url = urllib.parse.urljoin(feed_url, site_url)

    parsed_items: list[dict] = []
    for idx, it in enumerate(doc["items"][:MAX_ITEMS_PER_FEED]):
        if not isinstance(it, dict):
            continue
        guid = str(it.get("id") or "").strip()
        link = str(it.get("url") or it.get("external_url") or "").strip()
        if link:
            link = urllib.parse.urljoin(feed_url, link)
        title = html.unescape(str(it.get("title") or "").strip())
        content_html = str(it.get("content_html") or "").strip()
        content_text = str(it.get("content_text") or "").strip()
        summary_raw = str(it.get("summary") or "").strip()

        author = ""
        authors_list = it.get("authors")
        if isinstance(authors_list, list) and authors_list:
            first_a = authors_list[0]
            if isinstance(first_a, dict):
                author = str(first_a.get("name") or "").strip()
        if not author and isinstance(it.get("author"), dict):
            author = str(it["author"].get("name") or "").strip()

        body = content_html
        if not body and content_text:
            body = "".join(f"<p>{html.escape(p)}</p>" for p in content_text.splitlines() if p.strip())
        if not body and summary_raw:
            body = f"<p>{html.escape(summary_raw)}</p>"

        img_url = str(it.get("image") or it.get("banner_image") or "").strip()
        if img_url:
            img_url = urllib.parse.urljoin(feed_url, img_url)
            if img_url not in body:
                body = f'<p><img src="{html.escape(img_url, quote=True)}" alt=""></p>' + body

        pub_raw = str(it.get("date_published") or it.get("date_modified") or "").strip()
        pub_ts = parse_timestamp(pub_raw, now - idx)
        if not title:
            title = strip_html_to_summary(summary_raw or body, 80) or "(Untitled)"

        parsed_items.append(
            {
                "guid": guid or link or title,
                "title": title,
                "url": link or feed_url,
                "author": author,
                "summary": strip_html_to_summary(summary_raw or body, 160),
                "content_html": body,
                "published_at": pub_ts,
            }
        )

    return feed_title, site_url, parsed_items


def parse_feed_xml(raw: bytes, feed_url: str) -> tuple[str, str, list[dict]]:
    json_parsed = _parse_json_feed_bytes(raw, feed_url)
    if json_parsed is not None:
        return json_parsed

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
    url: str,
    custom_headers: dict | None = None,
    etag: str = "",
    last_modified: str = "",
    timeout_override: int | None = None,
) -> tuple[bytes, str, str]:
    headers = {
        "User-Agent": UA,
        "Accept": "application/rss+xml, application/atom+xml, application/feed+json, application/xml, text/xml, application/json;q=0.9, */*;q=0.8",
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
    timeout = timeout_override or (28 if url.startswith("http://github-trending:") else FETCH_TIMEOUT_SEC)
    ctx = _get_ssl_ctx(True) if url.startswith("https://") else None
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            raw = decode_http_body(resp.read(4 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
            return raw, (resp.headers.get("ETag") or ""), (resp.headers.get("Last-Modified") or "")
    except urllib.error.URLError as ssl_err:
        if url.startswith("https://") and isinstance(ssl_err.reason, ssl.SSLCertVerificationError):
            with urllib.request.urlopen(req, timeout=timeout, context=_get_ssl_ctx(False)) as resp:
                raw = decode_http_body(resp.read(4 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
                return raw, (resp.headers.get("ETag") or ""), (resp.headers.get("Last-Modified") or "")
        raise


class _FeedLinkParser(html.parser.HTMLParser):
    FEED_MIME_HINTS = (
        "application/rss+xml",
        "application/atom+xml",
        "application/feed+json",
        "application/rdf+xml",
        "application/xml",
        "text/xml",
    )

    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.in_title = False
        self.page_title_parts: list[str] = []
        self.feeds: list[dict] = []
        self._seen: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t == "title":
            self.in_title = True
            return
        if t != "link":
            return
        amap = {k.lower(): (v or "").strip() for k, v in attrs}
        rel_tokens = amap.get("rel", "").lower().split()
        ltype = amap.get("type", "").lower()
        href = amap.get("href", "")
        if not href:
            return
        is_alt_feed = ("alternate" in rel_tokens or "feed" in rel_tokens) and any(
            m in ltype for m in self.FEED_MIME_HINTS
        )
        if not is_alt_feed and ("alternate" in rel_tokens and re.search(r"\.(rss|atom|xml)(\?|$)", href, re.I)):
            is_alt_feed = True
        if is_alt_feed:
            full_url = urllib.parse.urljoin(self.base_url, href)
            if full_url.startswith(("http://", "https://")) and full_url not in self._seen:
                self._seen.add(full_url)
                self.feeds.append(
                    {
                        "url": full_url,
                        "title": amap.get("title", "").strip(),
                        "type": ltype or "application/rss+xml",
                    }
                )

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title and len(self.page_title_parts) < 8:
            self.page_title_parts.append(data)

    @property
    def page_title(self) -> str:
        return re.sub(r"\s+", " ", "".join(self.page_title_parts)).strip()


def discover_feeds_from_html_bytes(raw: bytes, page_url: str) -> tuple[str, list[dict]]:
    text = raw[:512 * 1024].decode("utf-8", "replace")
    parser = _FeedLinkParser(page_url)
    try:
        parser.feed(text)
    except Exception:
        pass

    candidates = list(parser.feeds)
    seen = {c["url"] for c in candidates}
    parsed_u = urllib.parse.urlparse(page_url)
    host = (parsed_u.hostname or "").lower()
    path_parts = [p for p in parsed_u.path.split("/") if p]

    def _push(u: str, label: str = "") -> None:
        if u not in seen:
            seen.add(u)
            candidates.append({"url": u, "title": label, "type": "rule"})

    if host in ("github.com", "www.github.com") and len(path_parts) >= 2:
        owner, repo = path_parts[0], path_parts[1]
        if owner not in ("orgs", "topics", "trending", "settings", "marketplace", "explore"):
            _push(f"https://github.com/{owner}/{repo}/releases.atom", f"{owner}/{repo} Releases")
            _push(f"https://github.com/{owner}/{repo}/commits.atom", f"{owner}/{repo} Commits")
    elif host.endswith("reddit.com") and len(path_parts) >= 2 and path_parts[0] == "r":
        _push(f"https://www.reddit.com/r/{path_parts[1]}/.rss", f"r/{path_parts[1]}")
    elif host in ("youtube.com", "www.youtube.com", "m.youtube.com"):
        m_ch = re.search(r'"(?:channelId|externalId)"\s*:\s*"(UC[A-Za-z0-9_-]{20,})"', text)
        if not m_ch and len(path_parts) >= 2 and path_parts[0] == "channel":
            if path_parts[1].startswith("UC"):
                _push(
                    f"https://www.youtube.com/feeds/videos.xml?channel_id={path_parts[1]}",
                    parser.page_title or "YouTube Channel",
                )
        elif m_ch:
            cid = m_ch.group(1)
            _push(
                f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}",
                parser.page_title or "YouTube Channel",
            )

    if not candidates and parsed_u.scheme in ("http", "https") and parsed_u.netloc:
        origin = f"{parsed_u.scheme}://{parsed_u.netloc}"
        base_clean = page_url.rstrip("/")
        for suffix in ("/feed", "/rss.xml", "/atom.xml", "/index.xml", "/feed.xml"):
            _push(base_clean + suffix)
            if base_clean != origin:
                _push(origin + suffix)

    return parser.page_title, candidates


def resolve_feed_or_webpage(
    url: str, lang: str = "en"
) -> tuple[str, str, str, list[dict], str, str, list[dict]]:
    """Fetch `url` directly as RSS/Atom/JSON; if HTML webpage, auto-discover `<link>` feed.

    Returns (final_feed_url, feed_title, site_url, items, etag, last_mod, all_candidates).
    """
    is_wx, wx_fakeid, wx_canon = normalize_wechat_mp_feed_url(url)
    if is_wx:
        res = fetch_wechat_mp_feed(
            {"id": short_hash(wx_canon), "url": wx_canon, "title": "", "last_checked_at": 0, "initial_synced": 0},
            force=True,
        )
        if res["status"] == "error":
            raise ValueError(res.get("error") or "WeChat MP fetch failed")
        return (
            wx_canon,
            res.get("feed_title") or f"公众号 {wx_fakeid[:8]}",
            "https://mp.weixin.qq.com",
            res.get("items") or [],
            "",
            "",
            [],
        )

    check_url_ssrf_safe(url, lang)
    raw, etag, last_mod = download_feed_raw(url)
    try:
        feed_title, site_url, items = parse_feed_xml(raw, url)
        return url, feed_title, site_url, items, etag, last_mod, [{"url": url, "title": feed_title}]
    except Exception as first_exc:
        head_snip = raw[:2048].lstrip().lower()
        looks_html = head_snip.startswith((b"<!doctype html", b"<html")) or b"<head" in head_snip or b"<link" in head_snip
        if not looks_html:
            raise first_exc

        page_title, candidates = discover_feeds_from_html_bytes(raw, url)
        for cand in candidates[:5]:
            c_url = cand["url"]
            try:
                check_url_ssrf_safe(c_url, lang)
                c_raw, c_etag, c_mod = download_feed_raw(c_url, timeout_override=6)
                f_title, s_url, f_items = parse_feed_xml(c_raw, c_url)
                resolved_title = f_title or cand.get("title") or page_title or domain_of(c_url)
                return c_url, resolved_title, (s_url or url), f_items, c_etag, c_mod, candidates
            except Exception:
                continue
        raise ValueError(
            msg_i18n(
                lang,
                "No RSS/Atom/JSON feed detected on this webpage",
                "未在该网页上探测到可用的 RSS / Atom / JSON 订阅源",
            )
        ) from first_exc


# ---------------------------------------------------------------------------
# Rankings Discovery (Curated Offline Leaderboards + Live Feedly Subscriber Search)
# ---------------------------------------------------------------------------


def _search_feedly_public_rankings(query_str: str, lang: str = "zh", count: int = 28) -> list[dict]:
    q_clean = query_str.strip()
    if not q_clean:
        return []
    cache_key = "feedly_rank::" + short_hash(f"{lang}::{q_clean.lower()}")
    now = int(time.time())

    conn = connect_db()
    try:
        row = conn.execute("SELECT value FROM settings WHERE key = ?", (cache_key,)).fetchone()
        if row and row["value"]:
            try:
                cached = json.loads(row["value"])
                if isinstance(cached, dict) and now - int(cached.get("ts") or 0) < 86400:
                    return cached.get("items") or []
            except Exception:
                pass
    finally:
        conn.close()

    locale = "zh_CN" if lang == "zh" else "en"
    api_url = (
        "https://cloud.feedly.com/v3/search/feeds?"
        + urllib.parse.urlencode({"query": q_clean, "count": str(count), "locale": locale})
    )
    req = urllib.request.Request(
        api_url,
        headers={"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip, deflate"},
    )
    with urllib.request.urlopen(req, timeout=5, context=_get_ssl_ctx(True)) as resp:
        raw = decode_http_body(resp.read(1024 * 1024), resp.headers.get("Content-Encoding", ""))
    doc = json.loads(raw.decode("utf-8", "replace"))
    results = doc.get("results") if isinstance(doc, dict) else []
    if not isinstance(results, list):
        return []

    out: list[dict] = []
    seen: set[str] = set()
    for item in results:
        if not isinstance(item, dict):
            continue
        fid = str(item.get("feedId") or "").strip()
        f_url = fid[5:] if fid.startswith("feed/") else fid
        if not f_url.startswith(("http://", "https://")) or f_url in seen:
            continue
        seen.add(f_url)
        site_u = str(item.get("website") or "").strip() or infer_site_url(f_url)
        desc = strip_html_to_summary(str(item.get("description") or ""), 140)
        subs = max(0, int(item.get("subscribers") or 0))
        vel = round(float(item.get("velocity") or 0.0), 1)
        out.append(
            {
                "title": str(item.get("title") or "").strip() or domain_of(site_u or f_url) or f_url,
                "url": f_url,
                "siteUrl": site_u,
                "domain": domain_of(site_u or f_url),
                "subscribers": subs,
                "velocity": vel,
                "desc": desc,
            }
        )

    out.sort(key=lambda x: x["subscribers"], reverse=True)
    if out:
        with _db_write_lock:
            conn = connect_db()
            try:
                conn.execute(
                    "INSERT INTO settings (key, value) VALUES (?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    (cache_key, json.dumps({"ts": now, "items": out}, ensure_ascii=False)),
                )
                conn.commit()
            finally:
                conn.close()
    return out


def query_feed_rankings(
    conn: sqlite3.Connection, category_id: str = "zh-top", query_str: str = "", live: bool = False, lang: str = "zh"
) -> dict:
    subscribed_urls = {
        r["url"] for r in conn.execute("SELECT url FROM feeds WHERE active = 1").fetchall()
    }
    cats_meta = [
        {
            "id": c["id"],
            "icon": c["icon"],
            "nameZh": c["nameZh"],
            "nameEn": c["nameEn"],
            "descZh": c["descZh"],
            "descEn": c["descEn"],
            "count": len(c["feeds"]),
        }
        for c in RANKING_CATEGORIES
    ]

    q_clean = query_str.strip()
    source_type = "curated"
    items_raw: list[dict] = []

    if q_clean or live:
        effective_q = q_clean or FEEDLY_TOPIC_QUERIES.get(category_id, "#tech")
        try:
            items_raw = _search_feedly_public_rankings(effective_q, lang=lang)
            if items_raw:
                source_type = "live"
        except Exception:
            items_raw = []

        if not items_raw and q_clean:
            ql = q_clean.lower()
            seen_u: set[str] = set()
            for cat in RANKING_CATEGORIES:
                for fd in cat["feeds"]:
                    if fd["url"] in seen_u:
                        continue
                    hay = f"{fd['title']} {fd['url']} {fd.get('descZh', '')} {fd.get('descEn', '')}".lower()
                    if ql in hay:
                        seen_u.add(fd["url"])
                        items_raw.append(fd)

    if not items_raw and not q_clean:
        cat_obj = next((c for c in RANKING_CATEGORIES if c["id"] == category_id), RANKING_CATEGORIES[0])
        items_raw = list(cat_obj["feeds"])

    items_raw.sort(key=lambda x: int(x.get("subscribers") or 0), reverse=True)
    ranked_out: list[dict] = []
    for idx, fd in enumerate(items_raw, start=1):
        u = fd["url"]
        s_url = fd.get("siteUrl") or infer_site_url(u)
        desc = fd.get("desc") or (fd.get("descZh") if lang == "zh" else fd.get("descEn")) or ""
        ranked_out.append(
            {
                "rank": idx,
                "title": fd["title"],
                "url": u,
                "siteUrl": s_url,
                "domain": fd.get("domain") or domain_of(s_url or u),
                "subscribers": int(fd.get("subscribers") or 0),
                "velocity": round(float(fd.get("velocity") or 0.0), 1),
                "desc": desc,
                "isSubscribed": u in subscribed_urls,
            }
        )

    return {
        "ok": True,
        "source": source_type,
        "category": category_id,
        "query": q_clean,
        "categories": cats_meta,
        "items": ranked_out,
    }


# ---------------------------------------------------------------------------
# Lightweight Dual-Channel WeChat Official Account Engine & Media Proxy
# ---------------------------------------------------------------------------


def parse_wechat_article_meta(article_url: str, lang: str = "zh") -> dict:
    check_url_ssrf_safe(article_url, lang)
    p = urllib.parse.urlparse(article_url)
    host = (p.hostname or "").lower()
    if host not in ("mp.weixin.qq.com", "weixin.qq.com"):
        raise ValueError(msg_i18n(lang, "Not a mp.weixin.qq.com article link", "请输入 mp.weixin.qq.com 微信公众号文章链接"))

    raw, _, _ = download_feed_raw(article_url, timeout_override=10)
    text = raw.decode("utf-8", "replace")

    nickname = ""
    for pat in (
        r'var\s+nickname\s*=\s*htmlDecode\(["\']([^"\']+)["\']\)',
        r'var\s+nickname\s*=\s*["\']([^"\']+)["\']',
        r'<meta\s+property=["\']og:article:author["\']\s+content=["\']([^"\']+)["\']',
        r'id=["\']js_name["\'][^>]*>\s*([^<]+?)\s*<',
        r'class=["\']profile_nickname["\'][^>]*>\s*([^<]+?)\s*<',
    ):
        m = re.search(pat, text, re.I | re.S)
        if m and m.group(1).strip():
            nickname = html.unescape(m.group(1).strip())
            break

    biz = ""
    qs = urllib.parse.parse_qs(p.query)
    if qs.get("__biz"):
        biz = qs["__biz"][0].strip()
    if not biz:
        m_biz = re.search(r'var\s+biz\s*=\s*["\']([A-Za-z0-9=+/]+)["\']', text)
        if m_biz:
            biz = m_biz.group(1).strip()

    art_title = ""
    m_title = re.search(r'<meta\s+property=["\']og:title["\']\s+content=["\']([^"\']+)["\']', text, re.I)
    if m_title:
        art_title = html.unescape(m_title.group(1).strip())

    return {
        "accountName": nickname,
        "biz": biz,
        "articleTitle": art_title,
        "articleUrl": article_url,
    }


def _wechat_mp_api_get(endpoint_path: str, params: dict, token: str, cookie: str) -> dict:
    global _last_wechat_mp_req_ts
    with _wechat_mp_fetch_lock:
        elapsed = time.time() - _last_wechat_mp_req_ts
        if elapsed < 1.15:
            time.sleep(1.15 - elapsed)
        q = dict(params, token=token, lang="zh_CN", f="json", ajax="1")
        url = f"https://mp.weixin.qq.com{endpoint_path}?" + urllib.parse.urlencode(q)
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": UA,
                "Accept": "application/json, text/javascript, */*; q=0.01",
                "Accept-Encoding": "gzip, deflate",
                "Referer": f"https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token={urllib.parse.quote(token)}",
                "X-Requested-With": "XMLHttpRequest",
                "Cookie": cookie,
            },
        )
        with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_SEC, context=_get_ssl_ctx(True)) as resp:
            raw = decode_http_body(resp.read(2 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
        _last_wechat_mp_req_ts = time.time()
    doc = json.loads(raw.decode("utf-8", "replace"))
    return doc if isinstance(doc, dict) else {}


def _mark_wechat_mp_status(status: str, err_msg: str = "") -> None:
    with _db_write_lock:
        conn = connect_db()
        try:
            cfg = get_wechat_config(conn)
            cfg["mpStatus"] = status
            cfg["mpLastError"] = err_msg[:180]
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('wechat_config', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (json.dumps(cfg, ensure_ascii=False),),
            )
            conn.commit()
        finally:
            conn.close()


def wechat_mp_search_accounts(query: str, token: str, cookie: str, lang: str = "zh") -> list[dict]:
    doc = _wechat_mp_api_get(
        "/cgi-bin/searchbiz",
        {"action": "search_biz", "begin": "0", "count": "6", "query": query},
        token=token,
        cookie=cookie,
    )
    base_resp = doc.get("base_resp") or {}
    ret = int(base_resp.get("ret", -1))
    if ret in (200003, 200040):
        _mark_wechat_mp_status("expired", "session expired")
        raise ValueError(
            msg_i18n(
                lang,
                "WeChat MP session expired. Please refresh credentials in Settings or via Chrome Extension.",
                "微信公众平台登录凭证已过期，请在设置页更新或通过 Chrome 插件一键同步凭证。",
            )
        )
    if ret == 200013:
        raise ValueError(
            msg_i18n(
                lang,
                "WeChat MP rate limit triggered. Please wait a while before searching again.",
                "触发微信公众平台频率保护，请稍后再试。",
            )
        )
    if ret != 0:
        err_m = str(base_resp.get("err_msg") or f"ret={ret}")
        raise ValueError(msg_i18n(lang, f"WeChat MP error: {err_m}", f"公众平台接口返回异常: {err_m}"))

    _mark_wechat_mp_status("ok", "")
    out: list[dict] = []
    for item in doc.get("list") or []:
        if not isinstance(item, dict):
            continue
        fakeid = str(item.get("fakeid") or "").strip()
        nickname = str(item.get("nickname") or "").strip()
        if not fakeid or not nickname:
            continue
        feed_url = WECHAT_MP_FEED_PREFIX + urllib.parse.quote(fakeid, safe="")
        out.append(
            {
                "channel": "mp-direct",
                "fakeid": fakeid,
                "title": nickname,
                "alias": str(item.get("alias") or "").strip(),
                "signature": str(item.get("signature") or "").strip(),
                "avatar": str(item.get("round_head_img") or "").strip(),
                "url": feed_url,
            }
        )
    return out


def fetch_wechat_mp_feed(feed_row: dict, force: bool = False) -> dict:
    fid = feed_row["id"]
    is_wx, fakeid, canon_url = normalize_wechat_mp_feed_url(feed_row["url"])
    if not is_wx or not fakeid:
        return {"feed_id": fid, "status": "error", "error": "Invalid WeChat MP fakeid"}

    conn = connect_db()
    try:
        cfg = get_wechat_config(conn)
    finally:
        conn.close()

    token = str(cfg.get("mpToken") or "").strip()
    cookie = str(cfg.get("mpCookie") or "").strip()
    if not token or not cookie:
        return {
            "feed_id": fid,
            "status": "error",
            "error": "未配置微信公众平台凭证（请在设置页或 Chrome 插件同步）",
        }

    min_interval_sec = max(15, int(cfg.get("minSyncIntervalMin") or 60)) * 60
    last_checked = int(feed_row.get("last_checked_at") or 0)
    now = int(time.time())
    if not force and last_checked > 0 and (now - last_checked) < min_interval_sec:
        return {"feed_id": fid, "status": "not_modified"}

    try:
        doc = _wechat_mp_api_get(
            "/cgi-bin/appmsg",
            {
                "action": "list_ex",
                "begin": "0",
                "count": "6",
                "fakeid": fakeid,
                "type": "9",
                "query": "",
            },
            token=token,
            cookie=cookie,
        )
        base_resp = doc.get("base_resp") or {}
        ret = int(base_resp.get("ret", -1))

        raw_articles = doc.get("app_msg_list")
        if ret != 0 or not isinstance(raw_articles, list):
            # Fallback to appmsgpublish endpoint used by newer MP accounts
            doc2 = _wechat_mp_api_get(
                "/cgi-bin/appmsgpublish",
                {
                    "sub": "list",
                    "sub_action": "list_ex",
                    "begin": "0",
                    "count": "5",
                    "fakeid": fakeid,
                    "type": "101_1",
                    "free_publish_type": "1",
                },
                token=token,
                cookie=cookie,
            )
            br2 = doc2.get("base_resp") or {}
            ret2 = int(br2.get("ret", -1))
            if ret2 in (200003, 200040) or ret in (200003, 200040):
                _mark_wechat_mp_status("expired", "session expired")
                return {"feed_id": fid, "status": "error", "error": "公众号登录态已过期，请刷新凭证"}
            if ret2 == 200013 or ret == 200013:
                return {"feed_id": fid, "status": "error", "error": "触发微信频率限制，已自动退避"}
            if ret2 != 0:
                return {"feed_id": fid, "status": "error", "error": f"MP ret={ret2}"}

            raw_articles = []
            pub_page_str = doc2.get("publish_page")
            if isinstance(pub_page_str, str) and pub_page_str:
                pub_page = json.loads(pub_page_str)
                for p_item in pub_page.get("publish_list") or []:
                    p_info_str = p_item.get("publish_info") if isinstance(p_item, dict) else ""
                    if isinstance(p_info_str, str) and p_info_str:
                        p_info = json.loads(p_info_str)
                        for ex in p_info.get("appmsgex") or []:
                            if isinstance(ex, dict):
                                raw_articles.append(ex)

        _mark_wechat_mp_status("ok", "")
        parsed_items: list[dict] = []
        for idx, art in enumerate(raw_articles or []):
            if not isinstance(art, dict):
                continue
            link = str(art.get("link") or "").strip()
            if link.startswith("http://mp.weixin.qq.com"):
                link = "https://" + link[len("http://") :]
            title = html.unescape(str(art.get("title") or "").strip())
            if not title or not link:
                continue
            aid = str(art.get("aid") or art.get("appmsgid") or link)
            digest = html.unescape(str(art.get("digest") or "").strip())
            cover = str(art.get("cover") or art.get("pic_cdn_url_235_1") or "").strip()
            pub_ts = int(art.get("update_time") or art.get("create_time") or (now - idx))
            author = str(art.get("author_name") or "").strip()

            body_parts: list[str] = []
            if cover.startswith(("http://", "https://")):
                body_parts.append(f'<p><img src="{html.escape(cover, quote=True)}" alt=""></p>')
            if digest:
                body_parts.append(f"<p>{html.escape(digest)}</p>")

            parsed_items.append(
                {
                    "guid": aid,
                    "title": title,
                    "url": link,
                    "author": author,
                    "summary": digest[:160],
                    "content_html": "".join(body_parts),
                    "published_at": min(pub_ts, now + 60),
                }
            )

        return {
            "feed_id": fid,
            "status": "ok",
            "feed_title": feed_row.get("title") or "",
            "site_url": "https://mp.weixin.qq.com",
            "etag": "",
            "last_modified": "",
            "items": parsed_items[:MAX_ITEMS_PER_FEED],
            "initial_synced": feed_row.get("initial_synced", 0),
        }
    except Exception as exc:
        return {"feed_id": fid, "status": "error", "error": str(exc)[:180]}


def fetch_wechat_bridge_feeds(bridge_url: str, auth_code: str = "", lang: str = "zh") -> list[dict]:
    base = bridge_url.strip().rstrip("/")
    if not base:
        raise ValueError(msg_i18n(lang, "Bridge service URL is not configured", "尚未配置桥接服务地址"))

    headers = {"User-Agent": UA, "Accept": "application/json, application/atom+xml, */*"}
    if auth_code:
        headers["Authorization"] = auth_code

    # Probe WeWe-RSS / we-mp-rss JSON feed directory `/feeds`
    list_url = f"{base}/feeds"
    check_url_ssrf_safe(list_url, lang)
    req = urllib.request.Request(list_url, headers=headers)
    ctx = _get_ssl_ctx(True) if list_url.startswith("https://") else None
    with urllib.request.urlopen(req, timeout=8, context=ctx) as resp:
        raw = decode_http_body(resp.read(2 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))

    doc = json.loads(raw.decode("utf-8", "replace"))
    entries_list = doc if isinstance(doc, list) else (doc.get("data") or doc.get("feeds") or [])
    if not isinstance(entries_list, list):
        return []

    out: list[dict] = []
    for item in entries_list:
        if not isinstance(item, dict):
            continue
        mp_id = str(item.get("id") or item.get("mp_id") or "").strip()
        name = str(item.get("name") or item.get("mp_name") or item.get("title") or "").strip()
        direct_rss = str(item.get("rss_url") or item.get("url") or "").strip()
        if not direct_rss and mp_id:
            direct_rss = f"{base}/feeds/{urllib.parse.quote(mp_id)}.atom"
        elif direct_rss and not direct_rss.startswith(("http://", "https://")):
            direct_rss = f"{base}/{direct_rss.lstrip('/')}"
        if not direct_rss or not name:
            continue
        out.append(
            {
                "channel": "bridge",
                "id": mp_id or short_hash(direct_rss),
                "title": name,
                "signature": str(item.get("intro") or item.get("description") or "").strip(),
                "avatar": str(item.get("cover") or item.get("avatar") or "").strip(),
                "url": direct_rss,
            }
        )
    return out


def fetch_wechat_media_proxy(media_url: str, lang: str = "zh") -> tuple[bytes, str]:
    parsed = urllib.parse.urlparse(media_url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Invalid media scheme")
    host = (parsed.hostname or "").strip().lower()
    if not (host in WECHAT_MEDIA_ALLOWED_HOSTS or host.endswith(".qpic.cn") or host.endswith(".qlogo.cn")):
        raise PermissionError("Host not in WeChat media proxy allowlist")
    check_url_ssrf_safe(media_url, lang)

    req = urllib.request.Request(
        media_url,
        headers={
            "User-Agent": UA,
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
    )
    ctx = _get_ssl_ctx(True) if media_url.startswith("https://") else None
    with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
        ctype = (resp.headers.get("Content-Type") or "image/jpeg").split(";", 1)[0].strip()
        if not ctype.startswith("image/"):
            ctype = "image/jpeg"
        data = resp.read(8 * 1024 * 1024)
    return data, ctype


def fetch_single_feed(feed_row: dict, force: bool = False) -> dict:
    url = feed_row["url"]
    if normalize_wechat_mp_feed_url(url)[0]:
        return fetch_wechat_mp_feed(feed_row, force=force)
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
            and bool(
                re.search(
                    r"\b(comment|comments|sidebar|footer|navbar|recommend|share|advert|related|js_pc_qr_code|qr_code_pc|mp_profile_iframe|rich_media_tool)\b",
                    cls_id,
                )
            )
        )
        if is_noise:
            if not is_void:
                self._stack.append((t, "skip"))
                self._skip_count += 1
            return

        is_main = t in ("article", "main") or bool(
            re.search(
                r"\b(post-content|article-content|entry-content|post_body|markdown-body|story-body|cnt_bd|js_content|rich_media_content)\b",
                cls_id,
            )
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
    ctx = _get_ssl_ctx(True) if url.startswith("https://") else None
    try:
        with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_SEC, context=ctx) as resp:
            raw = decode_http_body(resp.read(3 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
            ctype = resp.headers.get("Content-Type", "")
    except urllib.error.URLError as ssl_err:
        if url.startswith("https://") and isinstance(ssl_err.reason, ssl.SSLCertVerificationError):
            with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_SEC, context=_get_ssl_ctx(False)) as resp:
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
    ui_settings = get_ui_settings(conn)
    wechat_st = get_public_wechat_status(conn)
    ai_st = get_public_ai_status(conn, CONFIG_DIR)
    notes_row = conn.execute("SELECT COUNT(*) AS cnt FROM highlights").fetchone()

    return {
        "license": lic,
        "uiSettings": ui_settings,
        "wechat": wechat_st,
        "ai": ai_st,
        "packs": query_packs_overview(subscribed_urls),
        "categories": categories_out,
        "feeds": feeds_out,
        "counts": {
            "allTotal": (agg["all_total"] or 0) if agg else 0,
            "allUnread": (agg["all_unread"] or 0) if agg else 0,
            "todayTotal": (agg["today_total"] or 0) if agg else 0,
            "todayUnread": (agg["today_unread"] or 0) if agg else 0,
            "starred": (agg["starred_total"] or 0) if agg else 0,
            "notes": int(notes_row["cnt"] or 0) if notes_row else 0,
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
    elif scope == "notes":
        clauses.append("EXISTS (SELECT 1 FROM highlights h WHERE h.entry_id = e.id)")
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
      color-scheme: dark;
      --color-background: #14161b;
      --color-widget-background: #191c22;
      --color-primary: #5ed3c6;
      --color-text-base: #98a2b3;
    }
    :root[data-bb-theme="deep-slate"] {
      color-scheme: dark;
      --color-background: #1a1f27;
      --color-widget-background: #1f2630;
      --color-primary: #7ab8f5;
    }
    :root[data-bb-theme="github-dark"] {
      color-scheme: dark;
      --color-background: #0d1117;
      --color-widget-background: #12171f;
      --color-primary: #58a6ff;
    }
    :root[data-bb-theme="obsidian"] {
      color-scheme: dark;
      --color-background: #0a0c0f;
      --color-widget-background: #0f1116;
      --color-primary: #a78bfa;
    }
    :root[data-bb-theme="warm-espresso"] {
      color-scheme: dark;
      --color-background: #1c1814;
      --color-widget-background: #221d18;
      --color-primary: #f59e0b;
    }
    :root[data-bb-theme="paper-light"] {
      color-scheme: light;
      --color-background: #f2f4f7;
      --color-widget-background: #f8f9fb;
      --color-primary: #0969da;
      --color-text-base: #3b4450;
    }
    :root[data-bb-theme="warm-sepia"] {
      color-scheme: light;
      --color-background: #ebe3d5;
      --color-widget-background: #f4ede1;
      --color-primary: #b45309;
      --color-text-base: #4b3d2e;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      min-height: 100vh;
      overflow: hidden;
      background: var(--color-background);
      color: var(--color-text-base);
      font-family: var(--bb-ui-font, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "PingFang SC", sans-serif);
    }
    body {
      display: flex;
      flex-direction: column;
    }
    #briefbox-root {
      flex: 1 1 0%;
      width: 100%;
      height: 100vh !important;
      min-height: 0 !important;
    }
  </style>
  <link rel="icon" type="image/svg+xml" href="/assets/logo.svg">
  <link rel="stylesheet" href="/assets/briefbox.css?v=8">
  <script defer src="/assets/briefbox.js?v=8"></script>
</head>
<body>
  <div id="briefbox-root" data-fullbleed="1" data-api-base=""></div>
  <script>
    (function () {
      const legacyKey = "bb_standalone_theme";
      let initialTheme = localStorage.getItem(legacyKey) || "midnight-teal";
      try {
        const uiRaw = localStorage.getItem("nnw_ui_settings_v1");
        if (uiRaw) {
          const parsed = JSON.parse(uiRaw);
          if (parsed && parsed.theme && parsed.theme !== "host-default") initialTheme = parsed.theme;
        }
      } catch (_) {}
      document.documentElement.setAttribute("data-bb-theme", initialTheme);
      window.addEventListener("bb:theme-synced", (ev) => {
        if (ev.detail && ev.detail.theme) {
          document.documentElement.setAttribute("data-bb-theme", ev.detail.theme);
          localStorage.setItem(legacyKey, ev.detail.theme);
        }
      });
    })();
  </script>
</body>
</html>
"""


class BriefBoxHTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def handle_one_request(self) -> None:
        self._body_consumed = False
        self._cached_json_body: dict | None = None
        self._suppress_body = False
        super().handle_one_request()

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
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Token, X-Reader-Lang")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _drain_request_body(self) -> bytes:
        if getattr(self, "_body_consumed", False):
            return b""
        self._body_consumed = True
        headers = getattr(self, "headers", None)
        if headers is None:
            return b""

        te = (headers.get("Transfer-Encoding") or "").strip().lower()
        if "chunked" in te:
            chunks: list[bytes] = []
            total = 0
            max_bytes = 4 * 1024 * 1024
            try:
                while True:
                    size_line = self.rfile.readline(4096)
                    if not size_line:
                        self.close_connection = True
                        break
                    chunk_hex = size_line.split(b";", 1)[0].strip()
                    chunk_len = int(chunk_hex, 16)
                    if chunk_len == 0:
                        self.rfile.readline(4096)
                        break
                    if total + chunk_len > max_bytes:
                        self.close_connection = True
                        return b""
                    data = self.rfile.read(chunk_len)
                    self.rfile.read(2)  # trailing CRLF
                    chunks.append(data)
                    total += len(data)
                return b"".join(chunks)
            except Exception:
                self.close_connection = True
                return b""

        raw_len = (headers.get("Content-Length") or "").strip()
        if not raw_len:
            return b""
        try:
            length = int(raw_len)
        except ValueError:
            self.close_connection = True
            return b""
        if length <= 0:
            return b""
        if length > 4 * 1024 * 1024:
            self.close_connection = True
            return b""
        try:
            return self.rfile.read(length)
        except Exception:
            self.close_connection = True
            return b""

    def _send_bytes(
        self, body: bytes, content_type: str, status: int = 200, extra_headers: dict | None = None
    ) -> None:
        if not getattr(self, "_body_consumed", False):
            self._drain_request_body()
        try:
            self.send_response(status)
            self._send_cors()
            self.send_header("Content-Type", content_type)
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            if getattr(self, "close_connection", False):
                self.send_header("Connection", "close")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not getattr(self, "_suppress_body", False):
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(body, "application/json; charset=utf-8", status, {"Cache-Control": "no-store"})

    def _read_json_body(self) -> dict:
        cached = getattr(self, "_cached_json_body", None)
        if cached is not None:
            return cached
        raw = self._drain_request_body()
        if not raw:
            self._cached_json_body = {}
            return {}
        try:
            parsed = json.loads(raw.decode("utf-8", "replace"))
            self._cached_json_body = parsed if isinstance(parsed, dict) else {}
        except Exception:
            self._cached_json_body = {}
        return self._cached_json_body

    def send_error(self, code: int, message: str | None = None, explain: str | None = None) -> None:
        self.close_connection = True
        self._body_consumed = True
        err_text = message or f"HTTP {code}"
        body = json.dumps({"ok": False, "error": err_text, "status": code}, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(code, message)
            self._send_cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Connection", "close")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if getattr(self, "command", "") != "HEAD" and not getattr(self, "_suppress_body", False):
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_OPTIONS(self) -> None:
        self._drain_request_body()
        self.send_response(204)
        self._send_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self) -> None:
        self._suppress_body = True
        self.do_GET()

    def _handle_method_not_allowed(self) -> None:
        self.close_connection = True
        body = json.dumps({"ok": False, "error": "Method not allowed"}, ensure_ascii=False).encode("utf-8")
        self._send_bytes(
            body,
            "application/json; charset=utf-8",
            405,
            {"Allow": "GET, HEAD, POST, OPTIONS", "Cache-Control": "no-store"},
        )

    do_PUT = _handle_method_not_allowed
    do_DELETE = _handle_method_not_allowed
    do_PATCH = _handle_method_not_allowed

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

        if path == "/api/proxy/media":
            media_u = (qs.get("url") or [""])[0].strip()
            if not media_u:
                self._send_json({"ok": False, "error": "missing_url"}, 400)
                return
            try:
                img_bytes, ctype = fetch_wechat_media_proxy(media_u, self._lang())
                self._send_bytes(
                    img_bytes,
                    ctype,
                    200,
                    {"Cache-Control": "public, max-age=86400"},
                )
            except PermissionError as pe:
                self._send_json({"ok": False, "error": str(pe)}, 403)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:160]}, 502)
            return

        if path == "/api/discover/rankings":
            cat_id = (qs.get("category") or ["zh-top"])[0].strip() or "zh-top"
            q_str = (qs.get("q") or [""])[0].strip()
            live = (qs.get("live") or ["0"])[0] == "1"
            conn = connect_db()
            try:
                data = query_feed_rankings(conn, category_id=cat_id, query_str=q_str, live=live, lang=self._lang())
            finally:
                conn.close()
            self._send_json(data)
            return

        if path == "/api/wechat/config":
            conn = connect_db()
            try:
                st = get_public_wechat_status(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "wechat": st})
            return

        if path == "/api/wechat/bridge/feeds":
            lang = self._lang()
            conn = connect_db()
            try:
                wcfg = get_wechat_config(conn)
                sub_urls = {r["url"] for r in conn.execute("SELECT url FROM feeds WHERE active = 1").fetchall()}
            finally:
                conn.close()
            try:
                b_feeds = fetch_wechat_bridge_feeds(
                    str(wcfg.get("bridgeUrl") or ""), str(wcfg.get("bridgeAuthCode") or ""), lang
                )
                for bf in b_feeds:
                    bf["isSubscribed"] = bf["url"] in sub_urls
                self._send_json({"ok": True, "items": b_feeds})
            except Exception as exc:
                self._send_json(
                    {
                        "ok": False,
                        "error": msg_i18n(
                            lang,
                            f"Could not load feeds from WeChat bridge: {exc}",
                            f"无法从公众号桥接服务获取订阅列表: {exc}",
                        )[:180],
                    },
                    400,
                )
            return

        if path == "/api/settings":
            conn = connect_db()
            try:
                ui_settings = get_ui_settings(conn)
            finally:
                conn.close()
            self._send_json({"ok": True, "uiSettings": ui_settings})
            return

        if path == "/api/ai/config":
            conn = connect_db()
            try:
                ai_st = get_public_ai_status(conn, CONFIG_DIR)
            finally:
                conn.close()
            self._send_json({"ok": True, "ai": ai_st})
            return

        if path == "/api/ai/magpie-detect":
            probe_u = (qs.get("url") or [""])[0].strip()
            probe = detect_magpie_gateway(probe_u)
            self._send_json({"ok": True, "magpie": probe})
            return

        if path == "/api/highlights":
            eid_q = (qs.get("entry_id") or [""])[0].strip()
            q_str = (qs.get("q") or [""])[0].strip()
            color_q = (qs.get("color") or [""])[0].strip()
            tag_q = (qs.get("tag") or [""])[0].strip()
            lim = max(1, min(1000, int((qs.get("limit") or ["300"])[0])))
            conn = connect_db()
            try:
                hl_items = list_highlights(
                    conn, entry_id=eid_q, query_str=q_str, color=color_q, tag=tag_q, limit=lim
                )
            finally:
                conn.close()
            self._send_json({"ok": True, "highlights": hl_items})
            return

        if path == "/api/highlights/export":
            fmt = (qs.get("format") or ["md"])[0].strip().lower()
            eid_q = (qs.get("entry_id") or [""])[0].strip()
            conn = connect_db()
            try:
                hl_items = list_highlights(conn, entry_id=eid_q, limit=1000)
            finally:
                conn.close()
            if fmt == "json":
                payload = json.dumps({"highlights": hl_items}, ensure_ascii=False, indent=2).encode("utf-8")
                self._send_bytes(
                    payload,
                    "application/json; charset=utf-8",
                    200,
                    {"Content-Disposition": 'attachment; filename="briefbox-notes.json"'},
                )
            else:
                md_str = export_highlights_markdown(hl_items)
                self._send_bytes(
                    md_str.encode("utf-8"),
                    "text/markdown; charset=utf-8",
                    200,
                    {"Content-Disposition": 'attachment; filename="briefbox-notes.md"'},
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
                        f.category AS feed_category, f.category_slug AS feed_category_slug,
                        (SELECT COUNT(*) FROM highlights h WHERE h.entry_id = e.id) AS note_count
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
                    "noteCount": int(r["note_count"] or 0),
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
                entry_highlights = list_highlights(conn, entry_id=eid)
                cached_sum_row = conn.execute(
                    "SELECT result_json, model FROM entry_ai_cache WHERE entry_id = ? AND kind = 'summary' ORDER BY created_at DESC LIMIT 1",
                    (eid,),
                ).fetchone()
                cached_ai_summary = None
                if cached_sum_row and cached_sum_row["result_json"]:
                    try:
                        cached_ai_summary = {
                            "summary": json.loads(cached_sum_row["result_json"]),
                            "model": cached_sum_row["model"] or "",
                            "cached": True,
                        }
                    except Exception:
                        pass
                meta = query_counts_and_feeds(conn) if mark_read else None
            finally:
                conn.close()

            extracted_html = r["extracted_html"] or ""
            content_html = r["content_html"] or ""
            entry_url = r["url"] or ""
            if (
                "mp.weixin.qq.com" in entry_url
                and not extracted_html
                and len(strip_html_to_summary(content_html, 400)) < 220
            ):
                try:
                    auto_ext = extract_webpage_html(entry_url, self._lang())
                    if len(strip_html_to_summary(auto_ext, 400)) >= 120:
                        extracted_html = auto_ext
                        content_html = auto_ext
                        with _db_write_lock:
                            conn2 = connect_db()
                            try:
                                conn2.execute(
                                    "UPDATE entries SET extracted_html = ? WHERE id = ?",
                                    (auto_ext, eid),
                                )
                                conn2.commit()
                            finally:
                                conn2.close()
                except Exception:
                    pass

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
                    "contentHtml": content_html,
                    "extractedHtml": extracted_html,
                    "highlights": entry_highlights,
                    "aiSummary": cached_ai_summary,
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

        if path == "/api/settings":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json(
                    {
                        "ok": False,
                        "authRequired": True,
                        "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                    },
                    401,
                )
                return
            body = self._read_json_body()
            patch = body.get("uiSettings") if isinstance(body.get("uiSettings"), dict) else body
            with _db_write_lock:
                conn = connect_db()
                try:
                    updated = save_ui_settings(conn, patch if isinstance(patch, dict) else {})
                    conn.commit()
                finally:
                    conn.close()
            self._send_json({"ok": True, "uiSettings": updated})
            return

        if path == "/api/ai/config":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json(
                    {
                        "ok": False,
                        "authRequired": True,
                        "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                    },
                    401,
                )
                return
            body = self._read_json_body()
            with _db_write_lock:
                conn = connect_db()
                try:
                    save_ai_config(conn, CONFIG_DIR, body)
                    conn.commit()
                    pub_ai = get_public_ai_status(conn, CONFIG_DIR)
                finally:
                    conn.close()
            self._send_json({"ok": True, "ai": pub_ai})
            return

        if path == "/api/ai/test":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json(
                    {
                        "ok": False,
                        "authRequired": True,
                        "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                    },
                    401,
                )
                return
            body = self._read_json_body()
            conn = connect_db()
            try:
                cfg = get_ai_config(conn, CONFIG_DIR)
            finally:
                conn.close()
            for k in ("provider", "protocol", "baseUrl", "model", "fastModel", "magpieAutoTakeover"):
                if k in body and body[k] is not None:
                    cfg[k] = body[k]
            if body.get("apiKey") and "•••" not in str(body["apiKey"]):
                cfg["apiKey"] = str(body["apiKey"]).strip()
            t0 = time.time()
            try:
                reply_txt, model_used, tin, tout = call_llm_chat(
                    cfg,
                    "",
                    "Reply with OK",
                    prefer_fast=True,
                    max_tokens=16,
                    temperature=0.0,
                    ssl_ctx=_get_ssl_ctx(True),
                    ssrf_checker=check_url_ssrf_safe,
                    lang=lang,
                )
                latency_ms = int((time.time() - t0) * 1000)
                self._send_json(
                    {
                        "ok": True,
                        "model": model_used,
                        "latencyMs": latency_ms,
                        "reply": reply_txt[:60],
                        "tokensIn": tin,
                        "tokensOut": tout,
                    }
                )
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:220]}, 400)
            return

        if path == "/api/ai/summarize":
            body = self._read_json_body()
            eid = str(body.get("entryId") or "").strip()
            force = bool(body.get("force"))
            if not eid:
                self._send_json({"ok": False, "error": "missing_entry_id"}, 400)
                return
            conn = connect_db()
            try:
                row = conn.execute("SELECT * FROM entries WHERE id = ?", (eid,)).fetchone()
                if not row:
                    self._send_json({"ok": False, "error": "not_found"}, 404)
                    return
                entry_dict = dict(row)
            finally:
                conn.close()
            try:
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        res = ai_summarize_entry(
                            conn,
                            CONFIG_DIR,
                            entry_dict,
                            force=force,
                            ssl_ctx=_get_ssl_ctx(True),
                            ssrf_checker=check_url_ssrf_safe,
                            lang=lang,
                        )
                        res["usage"] = get_ai_usage_stats(conn)
                    finally:
                        conn.close()
                self._send_json(res)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:220]}, 400)
            return

        if path == "/api/ai/translate":
            body = self._read_json_body()
            mode = str(body.get("mode") or "paragraphs").strip()
            items = body.get("items") if isinstance(body.get("items"), list) else []
            eid = str(body.get("entryId") or "").strip()
            sel_text = str(body.get("text") or "")
            sel_act = str(body.get("action") or "translate")
            force = bool(body.get("force"))
            try:
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        res = ai_translate_batch(
                            conn,
                            CONFIG_DIR,
                            mode=mode,
                            items=items,
                            entry_id=eid,
                            selection_text=sel_text,
                            selection_action=sel_act,
                            force=force,
                            ssl_ctx=_get_ssl_ctx(True),
                            ssrf_checker=check_url_ssrf_safe,
                            lang=lang,
                        )
                        res["usage"] = get_ai_usage_stats(conn)
                    finally:
                        conn.close()
                self._send_json(res)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:220]}, 400)
            return

        if path == "/api/ai/filter":
            body = self._read_json_body()
            entries_in = body.get("entries") if isinstance(body.get("entries"), list) else []
            force = bool(body.get("force"))
            try:
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        res = ai_filter_entries(
                            conn,
                            CONFIG_DIR,
                            entries_batch=entries_in,
                            force=force,
                            ssl_ctx=_get_ssl_ctx(True),
                            ssrf_checker=check_url_ssrf_safe,
                            lang=lang,
                        )
                        res["usage"] = get_ai_usage_stats(conn)
                    finally:
                        conn.close()
                self._send_json(res)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:220]}, 400)
            return

        if path == "/api/highlights/save":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json({"ok": False, "authRequired": True, "error": "Admin token required"}, 401)
                return
            body = self._read_json_body()
            try:
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        saved = save_highlight(conn, body)
                        conn.commit()
                        cnt_row = conn.execute("SELECT COUNT(*) AS cnt FROM highlights").fetchone()
                        entry_cnt_row = conn.execute(
                            "SELECT COUNT(*) AS cnt FROM highlights WHERE entry_id = ?",
                            (saved["entryId"],),
                        ).fetchone()
                    finally:
                        conn.close()
                self._send_json(
                    {
                        "ok": True,
                        "highlight": saved,
                        "notesCount": int(cnt_row["cnt"] or 0) if cnt_row else 0,
                        "entryNoteCount": int(entry_cnt_row["cnt"] or 0) if entry_cnt_row else 0,
                    }
                )
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)[:200]}, 400)
            return

        if path == "/api/highlights/delete":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json({"ok": False, "authRequired": True, "error": "Admin token required"}, 401)
                return
            body = self._read_json_body()
            ids = body.get("ids") if isinstance(body.get("ids"), list) else []
            if body.get("id"):
                ids = [str(body["id"])] + list(ids)
            with _db_write_lock:
                conn = connect_db()
                try:
                    deleted_n, restorable = delete_highlights(conn, ids)
                    conn.commit()
                    cnt_row = conn.execute("SELECT COUNT(*) AS cnt FROM highlights").fetchone()
                finally:
                    conn.close()
            self._send_json(
                {
                    "ok": True,
                    "deleted": deleted_n,
                    "restorable": restorable,
                    "notesCount": int(cnt_row["cnt"] or 0) if cnt_row else 0,
                }
            )
            return

        if path == "/api/wechat/config":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json(
                    {
                        "ok": False,
                        "authRequired": True,
                        "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                    },
                    401,
                )
                return
            body = self._read_json_body()
            with _db_write_lock:
                conn = connect_db()
                try:
                    saved_cfg = save_wechat_config(conn, body)
                    conn.commit()
                    pub_st = get_public_wechat_status(conn)
                finally:
                    conn.close()

            if body.get("verify") and saved_cfg.get("mpToken") and saved_cfg.get("mpCookie"):
                try:
                    wechat_mp_search_accounts("微信", str(saved_cfg["mpToken"]), str(saved_cfg["mpCookie"]), lang)
                    conn = connect_db()
                    try:
                        pub_st = get_public_wechat_status(conn)
                    finally:
                        conn.close()
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)[:180], "wechat": pub_st}, 400)
                    return

            self._send_json({"ok": True, "wechat": pub_st})
            return

        if path == "/api/wechat/search":
            if ADMIN_TOKEN and not self._check_admin_auth():
                self._send_json(
                    {
                        "ok": False,
                        "authRequired": True,
                        "error": msg_i18n(lang, "Admin token required", "需要验证管理员口令 (ADMIN_TOKEN)"),
                    },
                    401,
                )
                return
            body = self._read_json_body()
            raw_q = str(body.get("query") or "").strip()
            if not raw_q:
                self._send_json(
                    {
                        "ok": False,
                        "error": msg_i18n(
                            lang,
                            "Enter a WeChat account name or mp.weixin.qq.com article URL",
                            "请输入微信公众号名称或粘贴 mp.weixin.qq.com 文章链接",
                        ),
                    },
                    400,
                )
                return

            conn = connect_db()
            try:
                wcfg = get_wechat_config(conn)
                pub_st = get_public_wechat_status(conn)
                sub_urls = {r["url"] for r in conn.execute("SELECT url FROM feeds WHERE active = 1").fetchall()}
            finally:
                conn.close()

            parsed_article: dict | None = None
            search_kw = raw_q
            if raw_q.startswith(("http://", "https://")) and "mp.weixin.qq.com" in raw_q:
                try:
                    parsed_article = parse_wechat_article_meta(raw_q, lang)
                    if parsed_article.get("accountName"):
                        search_kw = parsed_article["accountName"]
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)[:180]}, 400)
                    return

            results: list[dict] = []
            mp_err = ""
            if pub_st["hasMpAuth"]:
                try:
                    mp_matches = wechat_mp_search_accounts(
                        search_kw, str(wcfg["mpToken"]), str(wcfg["mpCookie"]), lang
                    )
                    results.extend(mp_matches)
                except Exception as exc:
                    mp_err = str(exc)[:180]

            if pub_st["hasBridge"]:
                try:
                    b_all = fetch_wechat_bridge_feeds(
                        str(wcfg["bridgeUrl"]), str(wcfg.get("bridgeAuthCode") or ""), lang
                    )
                    kw_low = search_kw.lower()
                    for bf in b_all:
                        if kw_low in bf["title"].lower() or kw_low in bf.get("signature", "").lower():
                            results.append(bf)
                except Exception:
                    pass

            for r_item in results:
                r_item["isSubscribed"] = r_item["url"] in sub_urls

            if not results and not pub_st["hasMpAuth"] and not pub_st["hasBridge"]:
                hint_name = (parsed_article or {}).get("accountName") or search_kw
                self._send_json(
                    {
                        "ok": True,
                        "needsConfig": True,
                        "parsedArticle": parsed_article,
                        "items": [],
                        "wechat": pub_st,
                        "notice": msg_i18n(
                            lang,
                            f'Detected WeChat account "{hint_name}". Configure WeChat MP credentials (1-click via Chrome Extension) or a WeWe-RSS bridge in Settings first.',
                            f"已识别目标公众号「{hint_name}」。请先在「设置 → 微信公众号」中同步公众平台凭证（支持 Chrome 插件一键同步）或配置 WeWe-RSS 桥接地址。",
                        ),
                    }
                )
                return

            if not results and mp_err:
                self._send_json({"ok": False, "error": mp_err, "parsedArticle": parsed_article, "wechat": pub_st}, 400)
                return

            self._send_json(
                {
                    "ok": True,
                    "needsConfig": False,
                    "parsedArticle": parsed_article,
                    "items": results,
                    "wechat": pub_st,
                }
            )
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
            import webbrowser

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
            if "mp.weixin.qq.com/s" in url:
                try:
                    art_meta = parse_wechat_article_meta(url, lang)
                    self._send_json(
                        {
                            "ok": True,
                            "isWechatArticle": True,
                            "accountName": art_meta.get("accountName") or "",
                            "title": art_meta.get("accountName") or art_meta.get("articleTitle") or "微信公众号",
                            "articleTitle": art_meta.get("articleTitle") or "",
                            "siteUrl": "https://mp.weixin.qq.com",
                            "itemCount": 1,
                        }
                    )
                    return
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)[:180]}, 400)
                    return
            try:
                resolved_url, feed_title, site_url, items, _, _, candidates = resolve_feed_or_webpage(url, lang)
                self._send_json(
                    {
                        "ok": True,
                        "url": resolved_url,
                        "title": feed_title or domain_of(site_url or resolved_url) or resolved_url,
                        "siteUrl": site_url,
                        "itemCount": len(items),
                        "candidates": candidates,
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
            raw_input_url = str(body.get("url") or "").strip()
            _, _, url = normalize_wechat_mp_feed_url(raw_input_url)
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
                auto_created_default_cat = False
                if not target_cat:
                    if not categories:
                        default_name = "Subscriptions" if lang == "en" else "默认订阅"
                        default_slug = make_unique_slug("general", default_name, set(), CONFIG_DIR)
                        target_cat = {
                            "slug": default_slug,
                            "name": default_name,
                            "file": f"{default_slug}.yml",
                            "order": 0,
                        }
                        auto_created_default_cat = True
                    else:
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
                    resolved_url, detected_title, site_url, items, etag, last_mod, _ = resolve_feed_or_webpage(
                        url, lang
                    )
                    if resolved_url != url:
                        if any(f["url"] == resolved_url for f in existing_feeds):
                            self._send_json(
                                {
                                    "ok": False,
                                    "error": msg_i18n(
                                        lang, "This feed URL is already subscribed", "该站点对应的 RSS 地址已在订阅列表中"
                                    ),
                                },
                                400,
                            )
                            return
                        url = resolved_url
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
                                    f"无法抓取该订阅地址（如确定无误可手动填写名称后添加）：{str(exc)[:110]}",
                                ),
                            },
                            400,
                        )
                        return
                    fetched_res = {"feed_id": short_hash(url), "status": "error", "error": str(exc)[:180]}

                cat_path = os.path.join(CONFIG_DIR, target_cat["file"])
                add_feed_to_category_yaml(cat_path, target_cat["name"], target_cat["slug"], url, title)
                if auto_created_default_cat:
                    write_glance_pages_order(CONFIG_DIR, [target_cat["file"]])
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

        if path == "/api/manage/feeds/batch-import":
            body = self._read_json_body()
            raw_text = str(body.get("text") or "").strip()
            raw_items = body.get("items")
            target_cat_slug = str(body.get("categorySlug") or "").strip()
            new_cat_name = str(body.get("newCategoryName") or "").strip()
            fetch_titles = bool(body.get("fetchTitles", True))

            default_cat = "Imported" if lang == "en" else "导入订阅"
            candidates: list[dict] = []
            failed_items: list[dict] = []

            if raw_text:
                try:
                    parsed_cands, invalid_lines = parse_batch_feed_input(raw_text, default_cat)
                    candidates.extend(parsed_cands)
                    for inv in invalid_lines:
                        failed_items.append(
                            {
                                "url": inv["raw"],
                                "error": msg_i18n(
                                    lang,
                                    f"Line {inv['line']}: no valid http/https URL",
                                    f"第 {inv['line']} 行未识别到有效的 http/https 地址",
                                ),
                            }
                        )
                except Exception as exc:
                    self._send_json(
                        {
                            "ok": False,
                            "error": msg_i18n(lang, f"Failed to parse input: {exc}", f"批量内容解析失败: {exc}")[:180],
                        },
                        400,
                    )
                    return

            if isinstance(raw_items, list):
                for it in raw_items:
                    if not isinstance(it, dict):
                        continue
                    u = str(it.get("url") or "").strip()
                    if not u:
                        continue
                    candidates.append(
                        {
                            "url": u,
                            "title": str(it.get("title") or "").strip(),
                            "category": str(it.get("category") or "").strip() or default_cat,
                            "categorySlug": str(it.get("categorySlug") or "").strip(),
                        }
                    )

            if not candidates and not failed_items:
                self._send_json(
                    {
                        "ok": False,
                        "error": msg_i18n(
                            lang,
                            "Please enter at least one RSS/Atom/JSON feed URL or OPML content",
                            "请输入至少一个 RSS/Atom/JSON 订阅地址或粘贴 OPML 内容",
                        ),
                    },
                    400,
                )
                return

            conn = connect_db()
            try:
                lic = get_license_status(conn)
            finally:
                conn.close()

            existing_urls_snapshot = {f["url"] for f in parse_config_feeds(CONFIG_DIR)}
            if lic["feedLimit"] is not None and len(existing_urls_snapshot) >= lic["feedLimit"]:
                self._send_json(
                    {
                        "ok": False,
                        "upgradeRequired": True,
                        "error": msg_i18n(
                            lang,
                            f"Desktop Free tier limit ({FREE_FEED_LIMIT} feeds) reached. Unlock BriefBox Pro for unlimited batch imports.",
                            f"已达桌面免费版 {FREE_FEED_LIMIT} 个订阅上限，激活 BriefBox Pro 即可无限批量导入订阅源。",
                        ),
                    },
                    402,
                )
                return

            # Pre-filter duplicates, SSRF, and quota before optional concurrent title discovery
            seen_batch_urls: set[str] = set()
            eligible: list[dict] = []
            skipped_count = 0
            quota_hit = False
            max_slots = (
                999999
                if lic["feedLimit"] is None
                else max(0, lic["feedLimit"] - len(existing_urls_snapshot))
            )

            for item in candidates:
                u = item["url"].strip()
                if not u:
                    continue
                if u in existing_urls_snapshot or u in seen_batch_urls:
                    skipped_count += 1
                    continue
                if len(eligible) >= max_slots:
                    quota_hit = True
                    skipped_count += 1
                    continue
                try:
                    check_url_ssrf_safe(u, lang)
                except ValueError as ve:
                    failed_items.append({"url": u, "error": str(ve)})
                    continue
                seen_batch_urls.add(u)
                eligible.append(dict(item, url=u))

            prefetched_results: dict[str, dict] = {}
            if fetch_titles and eligible:
                to_probe = [it for it in eligible if not it.get("title")][:24]

                def _probe_one(cand: dict) -> tuple[str, str, dict | None]:
                    u = cand["url"]
                    try:
                        raw_bytes, etag, last_mod = download_feed_raw(u, timeout_override=6)
                        det_title, s_url, items = parse_feed_xml(raw_bytes, u)
                        clean_t = det_title or domain_of(s_url or u) or u
                        return (
                            u,
                            clean_t,
                            {
                                "feed_id": short_hash(u),
                                "status": "ok",
                                "site_url": s_url,
                                "etag": etag,
                                "last_modified": last_mod,
                                "items": items,
                                "initial_synced": 0,
                            },
                        )
                    except Exception:
                        return u, (domain_of(u) or u), None

                if to_probe:
                    with concurrent.futures.ThreadPoolExecutor(max_workers=min(MAX_WORKERS, len(to_probe))) as pool:
                        for u, resolved_title, fetch_res in pool.map(_probe_one, to_probe):
                            for it in eligible:
                                if it["url"] == u and not it.get("title"):
                                    it["title"] = resolved_title
                            if fetch_res:
                                prefetched_results[u] = fetch_res

            added_count = 0
            target_Result_slug = ""
            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                cat_by_slug = {c["slug"]: c for c in categories}
                cat_by_name = {c["name"].lower(): c for c in categories}
                existing_slugs = {c["slug"] for c in categories}
                live_existing_urls = {f["url"] for f in parse_config_feeds(CONFIG_DIR)}
                new_cat_created = False

                fixed_cat: dict | None = None
                if new_cat_name:
                    fixed_cat = cat_by_name.get(new_cat_name.lower())
                    if not fixed_cat:
                        cslug = make_unique_slug("", new_cat_name, existing_slugs)
                        existing_slugs.add(cslug)
                        cfname = f"{cslug}.yml"
                        fixed_cat = {"slug": cslug, "name": new_cat_name, "file": cfname, "order": len(categories)}
                        categories.append(fixed_cat)
                        cat_by_slug[cslug] = fixed_cat
                        cat_by_name[new_cat_name.lower()] = fixed_cat
                        new_cat_created = True
                elif target_cat_slug and target_cat_slug != "__auto__":
                    fixed_cat = cat_by_slug.get(target_cat_slug)
                    if not fixed_cat and categories:
                        fixed_cat = categories[0]

                grouped_adds: dict[str, tuple[dict, list[dict]]] = {}
                for it in eligible:
                    u = it["url"]
                    if u in live_existing_urls:
                        skipped_count += 1
                        continue
                    if lic["feedLimit"] is not None and len(live_existing_urls) >= lic["feedLimit"]:
                        quota_hit = True
                        skipped_count += 1
                        continue

                    cat_obj = fixed_cat
                    if not cat_obj:
                        item_slug = it.get("categorySlug") or ""
                        if item_slug and item_slug in cat_by_slug:
                            cat_obj = cat_by_slug[item_slug]
                        else:
                            cname = (it.get("category") or "").strip() or default_cat
                            cat_obj = cat_by_name.get(cname.lower())
                            if not cat_obj:
                                cslug = make_unique_slug("", cname, existing_slugs)
                                existing_slugs.add(cslug)
                                cfname = f"{cslug}.yml"
                                cat_obj = {"slug": cslug, "name": cname, "file": cfname, "order": len(categories)}
                                categories.append(cat_obj)
                                cat_by_slug[cslug] = cat_obj
                                cat_by_name[cname.lower()] = cat_obj
                                new_cat_created = True

                    final_title = (it.get("title") or "").strip() or domain_of(u) or u
                    bucket = grouped_adds.get(cat_obj["slug"])
                    if not bucket:
                        grouped_adds[cat_obj["slug"]] = (cat_obj, [{"url": u, "title": final_title}])
                    else:
                        bucket[1].append({"url": u, "title": final_title})
                    live_existing_urls.add(u)
                    target_Result_slug = target_Result_slug or cat_obj["slug"]
                    added_count += 1

                for _, (cat_obj, feed_items) in grouped_adds.items():
                    cpath = os.path.join(CONFIG_DIR, cat_obj["file"])
                    add_feeds_to_category_yaml_bulk(cpath, cat_obj["name"], cat_obj["slug"], feed_items)

                if new_cat_created:
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])
                if added_count > 0 or new_cat_created:
                    sync_all_glance_aux_files(CONFIG_DIR)
                    sync_config_to_db(force=True)

            if prefetched_results and added_count > 0:
                now_ts = int(time.time())
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        for f_res in prefetched_results.values():
                            persist_feed_fetch_result(conn, f_res, now_ts)
                        conn.commit()
                    finally:
                        conn.close()

            if added_count > 0 and not _sync_running:
                threading.Thread(target=sync_all_feeds, kwargs={"force": False}, daemon=True).start()

            restarted = schedule_glance_reload() if added_count > 0 else False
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
                    "failedCount": len(failed_items),
                    "failed": failed_items[:30],
                    "quotaHit": quota_hit,
                    "categorySlug": target_Result_slug,
                    "restarted": restarted,
                    **meta,
                }
            )
            return

        if path == "/api/manage/feeds/batch-update":
            body = self._read_json_body()
            raw_ids = body.get("ids") if isinstance(body.get("ids"), list) else []
            raw_updates = body.get("updates") if isinstance(body.get("updates"), list) else []
            move_cat_slug = str(body.get("categorySlug") or "").strip()
            new_cat_name = str(body.get("newCategoryName") or "").strip()
            find_text = str(body.get("findText") or "")
            replace_text = str(body.get("replaceText") or "")
            replace_target = str(body.get("replaceTarget") or "url").strip().lower()
            title_prefix = str(body.get("titlePrefix") or "")

            conn = connect_db()
            try:
                active_rows = {
                    r["id"]: dict(r)
                    for r in conn.execute("SELECT * FROM feeds WHERE active = 1").fetchall()
                }
            finally:
                conn.close()

            explicit_by_id: dict[str, dict] = {}
            for up in raw_updates:
                if isinstance(up, dict) and up.get("id"):
                    explicit_by_id[str(up["id"]).strip()] = up

            target_ids: list[str] = []
            seen_ids: set[str] = set()
            for fid in [*[str(x).strip() for x in raw_ids], *explicit_by_id.keys()]:
                if fid and fid in active_rows and fid not in seen_ids:
                    seen_ids.add(fid)
                    target_ids.append(fid)

            if not target_ids:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, "No feeds selected", "请先选择要批量修改的订阅源")},
                    400,
                )
                return

            with _config_write_lock:
                categories = list_category_pages(CONFIG_DIR)
                cat_by_slug = {c["slug"]: c for c in categories}
                cat_by_name = {c["name"].lower(): c for c in categories}
                existing_slugs = {c["slug"] for c in categories}
                new_cat_created = False

                resolved_move_cat: dict | None = None
                if new_cat_name:
                    resolved_move_cat = cat_by_name.get(new_cat_name.lower())
                    if not resolved_move_cat:
                        cslug = make_unique_slug("", new_cat_name, existing_slugs)
                        existing_slugs.add(cslug)
                        cfname = f"{cslug}.yml"
                        resolved_move_cat = {
                            "slug": cslug,
                            "name": new_cat_name,
                            "file": cfname,
                            "order": len(categories),
                        }
                        categories.append(resolved_move_cat)
                        cat_by_slug[cslug] = resolved_move_cat
                        cat_by_name[new_cat_name.lower()] = resolved_move_cat
                        with open(os.path.join(CONFIG_DIR, cfname), "w", encoding="utf-8") as cf:
                            cf.write(render_empty_category_page(new_cat_name, cslug))
                        new_cat_created = True
                elif move_cat_slug:
                    resolved_move_cat = cat_by_slug.get(move_cat_slug)
                    if not resolved_move_cat:
                        self._send_json(
                            {"ok": False, "error": msg_i18n(lang, "Target category not found", "目标分类不存在")},
                            400,
                        )
                        return

                occupied_urls = {
                    r["url"] for fid, r in active_rows.items() if fid not in seen_ids
                }
                planned_changes: list[dict] = []

                for fid in target_ids:
                    old_r = active_rows[fid]
                    old_url = old_r["url"]
                    old_title = old_r["title"]
                    old_cat_slug = old_r["category_slug"]

                    exp = explicit_by_id.get(fid)
                    next_url = str(exp.get("url") if (exp and "url" in exp) else old_url).strip()
                    next_title = str(exp.get("title") if (exp and "title" in exp) else old_title).strip()
                    next_cat_slug = str(
                        exp.get("categorySlug") if (exp and "categorySlug" in exp) else old_cat_slug
                    ).strip()

                    if resolved_move_cat:
                        next_cat_slug = resolved_move_cat["slug"]

                    if find_text:
                        if replace_target in ("url", "both"):
                            next_url = next_url.replace(find_text, replace_text).strip()
                        if replace_target in ("title", "both"):
                            next_title = next_title.replace(find_text, replace_text).strip()

                    if title_prefix and not next_title.startswith(title_prefix):
                        next_title = f"{title_prefix}{next_title}".strip()

                    if not next_title or not next_url:
                        self._send_json(
                            {
                                "ok": False,
                                "error": msg_i18n(lang, "Feed title and URL cannot be empty", "订阅源名称和地址不能为空"),
                            },
                            400,
                        )
                        return

                    if next_cat_slug not in cat_by_slug:
                        next_cat_slug = categories[0]["slug"] if categories else old_cat_slug

                    if next_url != old_url:
                        try:
                            check_url_ssrf_safe(next_url, lang)
                        except ValueError as ve:
                            self._send_json({"ok": False, "error": f"{next_title}: {ve}"}, 400)
                            return

                    if next_url in occupied_urls:
                        self._send_json(
                            {
                                "ok": False,
                                "error": msg_i18n(
                                    lang,
                                    f"Duplicate URL after batch edit: {next_url}",
                                    f"批量修改后存在重复订阅地址：{next_url}",
                                ),
                            },
                            400,
                        )
                        return
                    occupied_urls.add(next_url)

                    if next_url != old_url or next_title != old_title or next_cat_slug != old_cat_slug:
                        planned_changes.append(
                            {
                                "old_id": fid,
                                "old_url": old_url,
                                "old_cat_slug": old_cat_slug,
                                "new_id": short_hash(next_url),
                                "new_url": next_url,
                                "new_title": next_title,
                                "new_cat": cat_by_slug[next_cat_slug],
                            }
                        )

                home_path = os.path.join(CONFIG_DIR, "home.yml")
                moved_old_urls: set[str] = {
                    ch["old_url"]
                    for ch in planned_changes
                    if ch["new_cat"]["slug"] != ch["old_cat_slug"]
                }
                if moved_old_urls:
                    for c in categories:
                        c_path = os.path.join(CONFIG_DIR, c["file"])
                        remove_feeds_from_yaml_bulk(c_path, moved_old_urls, is_category_page=True)

                moved_adds_by_slug: dict[str, tuple[dict, list[dict]]] = {}
                for ch in planned_changes:
                    if ch["new_cat"]["slug"] != ch["old_cat_slug"]:
                        dest_cat = ch["new_cat"]
                        b = moved_adds_by_slug.get(dest_cat["slug"])
                        item_dict = {"url": ch["new_url"], "title": ch["new_title"]}
                        if not b:
                            moved_adds_by_slug[dest_cat["slug"]] = (dest_cat, [item_dict])
                        else:
                            b[1].append(item_dict)
                    else:
                        for c in categories:
                            c_path = os.path.join(CONFIG_DIR, c["file"])
                            update_or_remove_feed_in_yaml(
                                c_path,
                                ch["old_url"],
                                new_url=ch["new_url"],
                                new_title=ch["new_title"],
                                is_category_page=True,
                            )
                    update_or_remove_feed_in_yaml(
                        home_path,
                        ch["old_url"],
                        new_url=ch["new_url"],
                        new_title=ch["new_title"],
                        is_category_page=False,
                    )

                for _, (dest_cat, items_to_add) in moved_adds_by_slug.items():
                    dest_path = os.path.join(CONFIG_DIR, dest_cat["file"])
                    add_feeds_to_category_yaml_bulk(dest_path, dest_cat["name"], dest_cat["slug"], items_to_add)

                if new_cat_created:
                    write_glance_pages_order(CONFIG_DIR, [c["file"] for c in categories])

                if planned_changes:
                    with _db_write_lock:
                        conn = connect_db()
                        try:
                            for ch in planned_changes:
                                if ch["new_id"] != ch["old_id"]:
                                    conn.execute("DELETE FROM feeds WHERE id = ?", (ch["new_id"],))
                                    conn.execute(
                                        "UPDATE feeds SET id = ?, url = ?, title = ?, category = ?, category_slug = ? WHERE id = ?",
                                        (
                                            ch["new_id"],
                                            ch["new_url"],
                                            ch["new_title"],
                                            ch["new_cat"]["name"],
                                            ch["new_cat"]["slug"],
                                            ch["old_id"],
                                        ),
                                    )
                                    conn.execute(
                                        "UPDATE entries SET feed_id = ? WHERE feed_id = ?",
                                        (ch["new_id"], ch["old_id"]),
                                    )
                                else:
                                    conn.execute(
                                        "UPDATE feeds SET title = ?, category = ?, category_slug = ? WHERE id = ?",
                                        (
                                            ch["new_title"],
                                            ch["new_cat"]["name"],
                                            ch["new_cat"]["slug"],
                                            ch["old_id"],
                                        ),
                                    )
                            conn.commit()
                        finally:
                            conn.close()

                if planned_changes or new_cat_created:
                    sync_all_glance_aux_files(CONFIG_DIR)
                    sync_config_to_db(force=True)

            restarted = schedule_glance_reload() if (planned_changes or new_cat_created) else False
            conn = connect_db()
            try:
                meta = query_counts_and_feeds(conn)
            finally:
                conn.close()
            self._send_json(
                {
                    "ok": True,
                    "updated": len(planned_changes),
                    "unchanged": len(target_ids) - len(planned_changes),
                    "restarted": restarted,
                    **meta,
                }
            )
            return

        if path == "/api/manage/feeds/batch-delete":
            body = self._read_json_body()
            raw_ids = body.get("ids") if isinstance(body.get("ids"), list) else []
            clean_ids = list({str(x).strip() for x in raw_ids if str(x).strip()})
            if not clean_ids:
                self._send_json(
                    {"ok": False, "error": msg_i18n(lang, "No feeds selected", "请先选择要删除的订阅源")},
                    400,
                )
                return

            conn = connect_db()
            try:
                ph = ",".join("?" for _ in clean_ids)
                rows = conn.execute(f"SELECT id, url FROM feeds WHERE id IN ({ph})", clean_ids).fetchall()
            finally:
                conn.close()

            if not rows:
                self._send_json({"ok": False, "error": msg_i18n(lang, "Feeds not found", "未找到选中的订阅源")}, 404)
                return

            found_ids = [r["id"] for r in rows]
            target_urls = {r["url"] for r in rows}

            with _config_write_lock:
                for c in list_category_pages(CONFIG_DIR):
                    c_path = os.path.join(CONFIG_DIR, c["file"])
                    remove_feeds_from_yaml_bulk(c_path, target_urls, is_category_page=True)
                home_path = os.path.join(CONFIG_DIR, "home.yml")
                remove_feeds_from_yaml_bulk(home_path, target_urls, is_category_page=False)

                sync_all_glance_aux_files(CONFIG_DIR)
                with _db_write_lock:
                    conn = connect_db()
                    try:
                        ph_del = ",".join("?" for _ in found_ids)
                        conn.execute(f"DELETE FROM entries WHERE feed_id IN ({ph_del})", found_ids)
                        conn.execute(f"DELETE FROM feeds WHERE id IN ({ph_del})", found_ids)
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
            self._send_json({"ok": True, "deleted": len(found_ids), "restarted": restarted, **meta})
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

                real_del_path, inline_del_slug = _split_yaml_target(del_path)
                if inline_del_slug:
                    # Inline Glance page: remove only its RSS feeds so other Glance widgets on that page stay intact
                    remove_feeds_from_yaml_bulk(
                        del_path,
                        {fd["url"] for fd in feeds_in_deleted},
                        is_category_page=False,
                    )
                elif os.path.exists(real_del_path):
                    os.remove(real_del_path)

                remaining_files = [c["file"] for c in categories if c["slug"] != slug]
                write_glance_pages_order(CONFIG_DIR, remaining_files, removed_file=target["file"])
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


class FastThreadingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def server_bind(self) -> None:
        socketserver.TCPServer.server_bind(self)
        host, port = self.server_address[:2]
        self.server_name = str(host or "localhost")
        self.server_port = int(port)


def background_scheduler() -> None:
    if EDITION == "desktop":
        # Yield briefly on desktop cold start so initial UI bootstrap & entry list queries
        # complete without GIL or SQLite write-lock contention from 6 sync threads.
        time.sleep(0.5)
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


def _start_desktop_parent_watchdog() -> None:
    if EDITION != "desktop":
        return
    parent_pid_raw = os.environ.get("BRIEFBOX_PARENT_PID", "").strip()
    if not parent_pid_raw:
        return

    def _pipe_eof_watcher() -> None:
        try:
            stdin_buf = getattr(sys.stdin, "buffer", sys.stdin)
            if stdin_buf is not None and not sys.stdin.isatty():
                stdin_buf.read(1)
                os._exit(0)
        except Exception:
            os._exit(0)

    threading.Thread(target=_pipe_eof_watcher, daemon=True).start()

    try:
        parent_pid = int(parent_pid_raw)
    except ValueError:
        return

    if os.name != "nt":
        def _ppid_watcher() -> None:
            while True:
                time.sleep(2.5)
                if os.getppid() == 1:
                    os._exit(0)
                try:
                    os.kill(parent_pid, 0)
                except ProcessLookupError:
                    os._exit(0)
                except PermissionError:
                    pass

        threading.Thread(target=_ppid_watcher, daemon=True).start()


def main() -> None:
    if len(sys.argv) > 1 and sys.argv[1] in ("init", "uninstall"):
        from installer import run_cli
        sys.exit(run_cli(sys.argv[1:]))

    for _sig_name in ("SIGTERM", "SIGINT"):
        _sig = getattr(signal, _sig_name, None)
        if _sig is not None:
            try:
                signal.signal(_sig, lambda *_: os._exit(0))
            except Exception:
                pass
    _start_desktop_parent_watchdog()
    init_db()
    bind_host = "127.0.0.1" if EDITION == "desktop" else "0.0.0.0"
    server = FastThreadingHTTPServer((bind_host, PORT), BriefBoxHTTPHandler)
    with _config_write_lock:
        sync_all_glance_aux_files(CONFIG_DIR)
        n = sync_config_to_db(force=(EDITION != "desktop"))
    print(f"[briefbox] edition={EDITION} initialized {n} feeds from {CONFIG_DIR}", flush=True)
    threading.Thread(target=background_scheduler, daemon=True).start()
    print(f"[briefbox] listening on {bind_host}:{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
