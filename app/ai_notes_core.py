#!/usr/bin/env python3
"""Zero-SDK LLM Gateway (with yetone/magpie takeover), Token-Frugal AI Actions,
and W3C Dual-Anchor Article Highlights & Notes Store for BriefBox.

Pure Python 3.12 stdlib + SQLite WAL — zero third-party packages.
"""
from __future__ import annotations

import datetime as dt
import gzip
import hashlib
import html
import html.parser
import json
import os
import re
import secrets
import sqlite3
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib

VALID_HIGHLIGHT_COLORS = {"amber", "emerald", "sky", "violet", "rose"}

LLM_PROVIDER_PRESETS: list[dict] = [
    {
        "id": "magpie",
        "nameZh": "Magpie 本地网关 (推荐接管)",
        "nameEn": "Magpie Local Gateway",
        "descZh": "自动接管多平台订阅额度，支持多账号轮询与无感故障转移 (127.0.0.1:3425)",
        "descEn": "Local unified LLM gateway with multi-account pooling & automatic failover",
        "baseUrl": "http://127.0.0.1:3425/v1",
        "protocol": "openai",
        "defaultModel": "deepseek-chat",
        "defaultFastModel": "",
        "placeholderKey": "magpie",
    },
    {
        "id": "deepseek",
        "nameZh": "DeepSeek (深度求索)",
        "nameEn": "DeepSeek",
        "descZh": "中文阅读总结与双语翻译极高性价比",
        "descEn": "High cost-efficiency reasoning and bilingual translation",
        "baseUrl": "https://api.deepseek.com/v1",
        "protocol": "openai",
        "defaultModel": "deepseek-chat",
        "defaultFastModel": "deepseek-chat",
        "placeholderKey": "sk-...",
    },
    {
        "id": "openai",
        "nameZh": "OpenAI",
        "nameEn": "OpenAI",
        "descZh": "官方 Chat Completions 接口",
        "descEn": "Official OpenAI API",
        "baseUrl": "https://api.openai.com/v1",
        "protocol": "openai",
        "defaultModel": "gpt-4.1-mini",
        "defaultFastModel": "gpt-4.1-nano",
        "placeholderKey": "sk-proj-...",
    },
    {
        "id": "gemini",
        "nameZh": "Google Gemini",
        "nameEn": "Google Gemini",
        "descZh": "Gemini 官方 OpenAI 兼容极速接口",
        "descEn": "Google Gemini OpenAI-compatible endpoint",
        "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
        "protocol": "openai",
        "defaultModel": "gemini-2.5-flash",
        "defaultFastModel": "gemini-2.5-flash-lite",
        "placeholderKey": "AIzaSy...",
    },
    {
        "id": "claude",
        "nameZh": "Anthropic Claude",
        "nameEn": "Anthropic Claude",
        "descZh": "原生 Anthropic Messages (/v1/messages) 协议直连",
        "descEn": "Native Anthropic Messages API",
        "baseUrl": "https://api.anthropic.com/v1",
        "protocol": "anthropic",
        "defaultModel": "claude-haiku-4-5",
        "defaultFastModel": "claude-haiku-4-5",
        "placeholderKey": "sk-ant-...",
    },
    {
        "id": "qwen",
        "nameZh": "通义千问 (阿里云百炼)",
        "nameEn": "Alibaba Qwen (DashScope)",
        "descZh": "阿里云百炼 OpenAI 兼容接口",
        "descEn": "Alibaba Cloud DashScope compatible endpoint",
        "baseUrl": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "protocol": "openai",
        "defaultModel": "qwen-plus",
        "defaultFastModel": "qwen-turbo",
        "placeholderKey": "sk-...",
    },
    {
        "id": "siliconflow",
        "nameZh": "硅基流动 (SiliconFlow)",
        "nameEn": "SiliconFlow",
        "descZh": "聚合开源模型，支持轻量免费小模型跑列表过滤",
        "descEn": "Fast open-weights inference with free small models for filtering",
        "baseUrl": "https://api.siliconflow.cn/v1",
        "protocol": "openai",
        "defaultModel": "deepseek-ai/DeepSeek-V3",
        "defaultFastModel": "Qwen/Qwen2.5-7B-Instruct",
        "placeholderKey": "sk-...",
    },
    {
        "id": "moonshot",
        "nameZh": "Kimi (月之暗面)",
        "nameEn": "Moonshot Kimi",
        "descZh": "长文本中文摘要友好",
        "descEn": "Long-context Chinese reading assistant",
        "baseUrl": "https://api.moonshot.cn/v1",
        "protocol": "openai",
        "defaultModel": "moonshot-v1-8k",
        "defaultFastModel": "moonshot-v1-8k",
        "placeholderKey": "sk-...",
    },
    {
        "id": "ollama",
        "nameZh": "Ollama / LM Studio 本地模型",
        "nameEn": "Ollama / Local LLM",
        "descZh": "本地离线推理，零 Token 账单成本",
        "descEn": "100% local & private inference with zero API cost",
        "baseUrl": "http://127.0.0.1:11434/v1",
        "protocol": "openai",
        "defaultModel": "qwen2.5:7b",
        "defaultFastModel": "qwen2.5:3b",
        "placeholderKey": "ollama",
    },
    {
        "id": "custom",
        "nameZh": "自定义兼容接口 (OpenRouter 等)",
        "nameEn": "Custom Endpoint",
        "descZh": "任意兼容 OpenAI 或 Anthropic 协议的网关地址",
        "descEn": "Any OpenAI or Anthropic compatible endpoint",
        "baseUrl": "",
        "protocol": "openai",
        "defaultModel": "",
        "defaultFastModel": "",
        "placeholderKey": "sk-...",
    },
]

PRESET_MAP = {p["id"]: p for p in LLM_PROVIDER_PRESETS}

DEFAULT_AI_CONFIG: dict = {
    "provider": "magpie",
    "protocol": "openai",
    "baseUrl": "",
    "apiKey": "",
    "model": "",
    "fastModel": "",
    "targetLang": "zh-CN",
    "maxInputChars": 3600,
    "magpieAutoTakeover": True,
    "filterEnabled": False,
    "filterPrompt": "保留深度技术架构、AI 工程实践、独立思考与一手资讯；折叠限时促销软文、抽奖广告、纯版本水文与标题党。",
    "blockKeywords": "",
    "boostKeywords": "",
}

_last_llm_file_mtime: float = 0.0
_trusted_ai_hosts: set[str] = {"127.0.0.1", "localhost", "host.docker.internal"}
_trusted_ai_netlocs: set[str] = {
    "127.0.0.1:3425",
    "localhost:3425",
    "host.docker.internal:3425",
    "127.0.0.1:11434",
    "localhost:11434",
    "host.docker.internal:11434",
    "127.0.0.1:1234",
}


def short_hash_str(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", "replace")).hexdigest()[:16]


def init_ai_and_notes_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS highlights (
            id TEXT PRIMARY KEY,
            entry_id TEXT NOT NULL,
            feed_id TEXT DEFAULT '',
            article_title TEXT DEFAULT '',
            article_url TEXT DEFAULT '',
            exact_text TEXT NOT NULL,
            prefix_text TEXT DEFAULT '',
            suffix_text TEXT DEFAULT '',
            start_offset INTEGER DEFAULT -1,
            end_offset INTEGER DEFAULT -1,
            color TEXT DEFAULT 'amber',
            note_text TEXT DEFAULT '',
            tags_json TEXT DEFAULT '[]',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_highlights_entry
            ON highlights(entry_id, start_offset ASC, created_at ASC);
        CREATE INDEX IF NOT EXISTS idx_highlights_created
            ON highlights(created_at DESC);

        CREATE TABLE IF NOT EXISTS entry_ai_cache (
            cache_key TEXT PRIMARY KEY,
            entry_id TEXT DEFAULT '',
            kind TEXT NOT NULL,
            result_json TEXT NOT NULL,
            model TEXT DEFAULT '',
            tokens_in INTEGER DEFAULT 0,
            tokens_out INTEGER DEFAULT 0,
            created_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_ai_cache_entry
            ON entry_ai_cache(entry_id, kind);
        """
    )


def _refresh_trusted_ai_endpoint(base_url: str) -> None:
    clean = (base_url or "").strip()
    if not clean:
        return
    p = urllib.parse.urlparse(clean)
    if p.scheme in ("http", "https") and p.hostname:
        _trusted_ai_hosts.add(p.hostname.lower())
        if p.netloc:
            _trusted_ai_netlocs.add(p.netloc.lower())


def is_trusted_ai_url(url: str) -> bool:
    p = urllib.parse.urlparse(url)
    host = (p.hostname or "").strip().lower()
    netloc = (p.netloc or "").strip().lower()
    return bool(netloc in _trusted_ai_netlocs or (host and host in _trusted_ai_hosts and p.port in (3425, 11434, 1234)))


def _llm_json_path(config_dir: str) -> str:
    return os.path.join(config_dir, "llm.json")


def _mask_secret(secret: str) -> str:
    s = (secret or "").strip()
    if not s:
        return ""
    if s == "magpie" or s == "ollama":
        return s
    if len(s) <= 8:
        return s[:2] + "••••"
    return s[:4] + "••••" + s[-4:]


def get_ai_config(conn: sqlite3.Connection, config_dir: str = "") -> dict:
    global _last_llm_file_mtime
    cfg = dict(DEFAULT_AI_CONFIG)

    # 1. Environment variable defaults (allows Magpie / container env takeover)
    if os.environ.get("OPENAI_BASE_URL"):
        cfg["baseUrl"] = os.environ["OPENAI_BASE_URL"].strip()
    elif os.environ.get("ANTHROPIC_BASE_URL"):
        cfg["baseUrl"] = os.environ["ANTHROPIC_BASE_URL"].strip()
        cfg["protocol"] = "anthropic"

    if os.environ.get("OPENAI_API_KEY"):
        cfg["apiKey"] = os.environ["OPENAI_API_KEY"].strip()
    elif os.environ.get("ANTHROPIC_API_KEY"):
        cfg["apiKey"] = os.environ["ANTHROPIC_API_KEY"].strip()

    if os.environ.get("OPENAI_MODEL"):
        cfg["model"] = os.environ["OPENAI_MODEL"].strip()

    # 2. SQLite persisted config
    row = conn.execute("SELECT value FROM settings WHERE key = 'ai_config'").fetchone()
    if row and row["value"]:
        try:
            parsed = json.loads(row["value"])
            if isinstance(parsed, dict):
                for k in DEFAULT_AI_CONFIG:
                    if k in parsed and parsed[k] is not None:
                        cfg[k] = parsed[k]
        except Exception:
            pass

    # 3. External config/llm.json hot-sync (allows atomic takeover by Magpie or dotfiles)
    if config_dir:
        fpath = _llm_json_path(config_dir)
        if os.path.isfile(fpath):
            try:
                mtime = os.path.getmtime(fpath)
                with open(fpath, encoding="utf-8") as f:
                    ext_doc = json.load(f)
                if isinstance(ext_doc, dict):
                    if mtime > _last_llm_file_mtime or not row:
                        for k in DEFAULT_AI_CONFIG:
                            if k in ext_doc and ext_doc[k] not in (None, ""):
                                cfg[k] = ext_doc[k]
                        _last_llm_file_mtime = mtime
            except Exception:
                pass

    _refresh_trusted_ai_endpoint(str(cfg.get("baseUrl") or ""))
    return cfg


def save_ai_config(conn: sqlite3.Connection, config_dir: str, patch: dict) -> dict:
    global _last_llm_file_mtime
    cfg = get_ai_config(conn, config_dir)

    if "provider" in patch:
        pid = str(patch["provider"] or "custom").strip()
        cfg["provider"] = pid if pid in PRESET_MAP else "custom"
        preset = PRESET_MAP.get(cfg["provider"])
        if preset and not patch.get("protocol"):
            cfg["protocol"] = preset["protocol"]

    if "protocol" in patch and str(patch["protocol"]) in ("openai", "anthropic"):
        cfg["protocol"] = str(patch["protocol"])

    if "baseUrl" in patch:
        b_url = str(patch.get("baseUrl") or "").strip().rstrip("/")
        cfg["baseUrl"] = b_url[:300]

    if patch.get("clearApiKey"):
        cfg["apiKey"] = ""
    elif "apiKey" in patch:
        raw_k = str(patch.get("apiKey") or "").strip()
        if raw_k and "•••" not in raw_k:
            cfg["apiKey"] = raw_k[:512]

    if "model" in patch:
        cfg["model"] = str(patch.get("model") or "").strip()[:120]
    if "fastModel" in patch:
        cfg["fastModel"] = str(patch.get("fastModel") or "").strip()[:120]
    if "targetLang" in patch:
        tl = str(patch.get("targetLang") or "zh-CN").strip()
        if tl in ("zh-CN", "zh-TW", "en", "ja"):
            cfg["targetLang"] = tl
    if "maxInputChars" in patch:
        try:
            cfg["maxInputChars"] = max(1200, min(16000, int(patch["maxInputChars"])))
        except (TypeError, ValueError):
            pass

    for bool_key in ("magpieAutoTakeover", "filterEnabled"):
        if bool_key in patch:
            cfg[bool_key] = bool(patch[bool_key])

    for text_key, max_len in (("filterPrompt", 800), ("blockKeywords", 600), ("boostKeywords", 600)):
        if text_key in patch:
            cfg[text_key] = str(patch.get(text_key) or "").strip()[:max_len]

    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('ai_config', ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (json.dumps(cfg, ensure_ascii=False),),
    )

    if config_dir and os.path.isdir(config_dir):
        fpath = _llm_json_path(config_dir)
        try:
            tmp_path = fpath + ".tmp"
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(cfg, f, ensure_ascii=False, indent=2)
                f.write("\n")
            os.replace(tmp_path, fpath)
            _last_llm_file_mtime = os.path.getmtime(fpath)
        except OSError:
            pass

    _refresh_trusted_ai_endpoint(str(cfg.get("baseUrl") or ""))
    return cfg


def get_ai_usage_stats(conn: sqlite3.Connection) -> dict:
    today_str = dt.datetime.now().strftime("%Y-%m-%d")
    default_st = {
        "day": today_str,
        "todayTokensIn": 0,
        "todayTokensOut": 0,
        "totalTokensIn": 0,
        "totalTokensOut": 0,
        "cacheHits": 0,
        "apiCalls": 0,
    }
    row = conn.execute("SELECT value FROM settings WHERE key = 'ai_usage_stats'").fetchone()
    if not row or not row["value"]:
        return default_st
    try:
        st = json.loads(row["value"])
        if not isinstance(st, dict):
            return default_st
        if st.get("day") != today_str:
            st["day"] = today_str
            st["todayTokensIn"] = 0
            st["todayTokensOut"] = 0
        for k, v in default_st.items():
            st.setdefault(k, v)
        return st
    except Exception:
        return default_st


def record_ai_usage(
    conn: sqlite3.Connection, tokens_in: int = 0, tokens_out: int = 0, cache_hit: bool = False
) -> None:
    st = get_ai_usage_stats(conn)
    if cache_hit:
        st["cacheHits"] = int(st.get("cacheHits") or 0) + 1
    else:
        tin = max(0, int(tokens_in))
        tout = max(0, int(tokens_out))
        st["todayTokensIn"] = int(st.get("todayTokensIn") or 0) + tin
        st["todayTokensOut"] = int(st.get("todayTokensOut") or 0) + tout
        st["totalTokensIn"] = int(st.get("totalTokensIn") or 0) + tin
        st["totalTokensOut"] = int(st.get("totalTokensOut") or 0) + tout
        st["apiCalls"] = int(st.get("apiCalls") or 0) + 1
    conn.execute(
        "INSERT INTO settings (key, value) VALUES ('ai_usage_stats', ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (json.dumps(st, ensure_ascii=False),),
    )


def get_public_ai_status(conn: sqlite3.Connection, config_dir: str = "") -> dict:
    cfg = get_ai_config(conn, config_dir)
    preset = PRESET_MAP.get(cfg["provider"], PRESET_MAP["custom"])
    eff_base = (cfg.get("baseUrl") or preset.get("baseUrl") or "").strip()
    raw_key = str(cfg.get("apiKey") or "").strip()
    has_key = bool(raw_key) or cfg.get("provider") in ("magpie", "ollama")
    eff_model = (cfg.get("model") or preset.get("defaultModel") or "").strip()
    return {
        "provider": cfg["provider"],
        "protocol": cfg["protocol"],
        "baseUrl": eff_base,
        "hasApiKey": has_key,
        "apiKeyPreview": _mask_secret(raw_key),
        "model": eff_model,
        "fastModel": str(cfg.get("fastModel") or ""),
        "targetLang": cfg.get("targetLang") or "zh-CN",
        "maxInputChars": int(cfg.get("maxInputChars") or 3600),
        "magpieAutoTakeover": bool(cfg.get("magpieAutoTakeover", True)),
        "filterEnabled": bool(cfg.get("filterEnabled", False)),
        "filterPrompt": str(cfg.get("filterPrompt") or ""),
        "blockKeywords": str(cfg.get("blockKeywords") or ""),
        "boostKeywords": str(cfg.get("boostKeywords") or ""),
        "configured": bool(eff_base and (has_key or cfg.get("magpieAutoTakeover"))),
        "llmJsonPath": _llm_json_path(config_dir) if config_dir else "config/llm.json",
        "usage": get_ai_usage_stats(conn),
        "presets": LLM_PROVIDER_PRESETS,
    }


def _decode_body(raw: bytes, encoding: str) -> bytes:
    enc = (encoding or "").lower()
    if "gzip" in enc:
        return gzip.decompress(raw)
    if "deflate" in enc:
        try:
            return zlib.decompress(raw)
        except zlib.error:
            return zlib.decompress(raw, -zlib.MAX_WBITS)
    return raw


def detect_magpie_gateway(custom_url: str = "", timeout_sec: float = 1.3) -> dict:
    """Probe local yetone/magpie gateway (/api/hello and /v1/models)."""
    candidates: list[str] = []
    if custom_url:
        c = custom_url.strip().rstrip("/")
        if c.endswith("/v1"):
            c = c[:-3]
        if c.startswith(("http://", "https://")):
            candidates.append(c)
    for default_origin in (
        "http://127.0.0.1:3425",
        "http://host.docker.internal:3425",
        "http://localhost:3425",
    ):
        if default_origin not in candidates:
            candidates.append(default_origin)

    for origin in candidates:
        version = ""
        is_magpie = False
        try:
            req = urllib.request.Request(
                origin + "/api/hello",
                headers={"Accept": "application/json", "User-Agent": "BriefBox/4.0"},
            )
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
                raw = _decode_body(resp.read(65536), resp.headers.get("Content-Encoding", ""))
                doc = json.loads(raw.decode("utf-8", "replace"))
                if isinstance(doc, dict) and (
                    "magpie" in str(doc.get("name") or "").lower() or "version" in doc
                ):
                    is_magpie = True
                    version = str(doc.get("version") or "")
        except Exception:
            pass

        models: list[str] = []
        try:
            m_req = urllib.request.Request(
                origin + "/v1/models",
                headers={
                    "Accept": "application/json",
                    "Authorization": "Bearer magpie",
                    "User-Agent": "BriefBox/4.0",
                },
            )
            with urllib.request.urlopen(m_req, timeout=timeout_sec) as m_resp:
                raw_m = _decode_body(m_resp.read(262144), m_resp.headers.get("Content-Encoding", ""))
                m_doc = json.loads(raw_m.decode("utf-8", "replace"))
                if isinstance(m_doc, dict) and isinstance(m_doc.get("data"), list):
                    for item in m_doc["data"]:
                        if isinstance(item, dict) and item.get("id"):
                            models.append(str(item["id"]))
                    if models and (":3425" in origin or is_magpie):
                        is_magpie = True
        except Exception:
            pass

        if is_magpie:
            _refresh_trusted_ai_endpoint(origin + "/v1")
            return {
                "detected": True,
                "gatewayOrigin": origin,
                "baseUrl": origin + "/v1",
                "version": version,
                "models": models[:80],
            }

    return {"detected": False, "gatewayOrigin": "", "baseUrl": "", "version": "", "models": []}


def resolve_runtime_llm(cfg: dict, prefer_fast: bool = False) -> tuple[str, str, str, str]:
    """Return (protocol, base_url, api_key, model_id)."""
    provider = str(cfg.get("provider") or "magpie")
    preset = PRESET_MAP.get(provider, PRESET_MAP["custom"])
    protocol = str(cfg.get("protocol") or preset.get("protocol") or "openai")
    base_url = str(cfg.get("baseUrl") or preset.get("baseUrl") or "").strip().rstrip("/")
    api_key = str(cfg.get("apiKey") or "").strip()

    # Automatic Magpie takeover if provider is magpie or magpieAutoTakeover enabled without explicit key
    if provider == "magpie" or (cfg.get("magpieAutoTakeover") and not api_key):
        probe = detect_magpie_gateway(base_url if provider == "magpie" else "", timeout_sec=1.0)
        if probe["detected"]:
            base_url = probe["baseUrl"]
            protocol = "openai"
            if not api_key:
                api_key = "magpie"
            model_cand = (
                (cfg.get("fastModel") if prefer_fast and cfg.get("fastModel") else cfg.get("model"))
                or (probe["models"][0] if probe["models"] else "deepseek-chat")
            )
            return protocol, base_url, api_key, str(model_cand).strip()

    if provider == "magpie" and not api_key:
        api_key = "magpie"
    elif provider == "ollama" and not api_key:
        api_key = "ollama"

    primary_model = str(cfg.get("model") or preset.get("defaultModel") or "").strip()
    fast_model = str(cfg.get("fastModel") or preset.get("defaultFastModel") or "").strip()
    chosen_model = (fast_model if (prefer_fast and fast_model) else primary_model) or fast_model
    return protocol, base_url, api_key, chosen_model


def call_llm_chat(
    cfg: dict,
    system_prompt: str,
    user_prompt: str,
    prefer_fast: bool = False,
    max_tokens: int = 700,
    temperature: float = 0.2,
    ssl_ctx: ssl.SSLContext | None = None,
    ssrf_checker=None,
    lang: str = "zh",
) -> tuple[str, str, int, int]:
    """Execute one compact chat completion via stdlib urllib. Returns (text, model_used, tokens_in, tokens_out)."""
    protocol, base_url, api_key, model_id = resolve_runtime_llm(cfg, prefer_fast=prefer_fast)
    if not base_url:
        raise ValueError(
            "请先在「设置 → 大模型与 AI」中配置 API 地址或启动本地 Magpie 网关"
            if lang == "zh"
            else "Please configure an LLM API endpoint or start local Magpie gateway in Settings"
        )
    if not api_key and cfg.get("provider") not in ("magpie", "ollama"):
        raise ValueError(
            "请先在「设置 → 大模型与 AI」中填写 API Key（或启动本地 Magpie 网关自动接管）"
            if lang == "zh"
            else "Please enter your LLM API Key in Settings (or run Magpie locally)"
        )
    if not model_id:
        model_id = "gpt-4.1-mini"

    if ssrf_checker is not None and not is_trusted_ai_url(base_url):
        ssrf_checker(base_url, lang)

    if protocol == "anthropic" or ("api.anthropic.com" in base_url and "/openai" not in base_url):
        endpoint = base_url if base_url.endswith("/messages") else (
            base_url + "/messages" if base_url.endswith("/v1") else base_url + "/v1/messages"
        )
        req_body = {
            "model": model_id,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        if system_prompt:
            req_body["system"] = system_prompt
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Accept-Encoding": "gzip, deflate",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "User-Agent": "BriefBox/4.0",
        }
    else:
        if base_url.endswith("/chat/completions"):
            endpoint = base_url
        elif re.search(r"/v\d+(?:beta)?(?:/openai)?$", base_url):
            endpoint = base_url + "/chat/completions"
        else:
            endpoint = base_url + "/v1/chat/completions"
        msgs = []
        if system_prompt:
            msgs.append({"role": "system", "content": system_prompt})
        msgs.append({"role": "user", "content": user_prompt})
        req_body = {
            "model": model_id,
            "messages": msgs,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Accept-Encoding": "gzip, deflate",
            "User-Agent": "BriefBox/4.0",
        }
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

    payload_bytes = json.dumps(req_body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(endpoint, data=payload_bytes, headers=headers, method="POST")
    ctx = ssl_ctx if endpoint.startswith("https://") else None

    try:
        with urllib.request.urlopen(req, timeout=35, context=ctx) as resp:
            raw = _decode_body(resp.read(2 * 1024 * 1024), resp.headers.get("Content-Encoding", ""))
    except urllib.error.HTTPError as he:
        err_raw = b""
        try:
            err_raw = he.read(16384)
        except Exception:
            pass
        detail = err_raw.decode("utf-8", "replace").strip()
        try:
            err_json = json.loads(detail)
            if isinstance(err_json, dict):
                e_obj = err_json.get("error")
                if isinstance(e_obj, dict) and e_obj.get("message"):
                    detail = str(e_obj["message"])
                elif isinstance(e_obj, str):
                    detail = e_obj
        except Exception:
            pass
        raise ValueError(f"LLM HTTP {he.code}: {detail[:200]}") from he
    except urllib.error.URLError as ue:
        raise ValueError(f"无法连接模型网关 ({endpoint}): {ue.reason}") from ue

    doc = json.loads(raw.decode("utf-8", "replace"))
    content_text = ""
    tokens_in = 0
    tokens_out = 0

    if isinstance(doc, dict):
        usage = doc.get("usage")
        if isinstance(usage, dict):
            tokens_in = int(usage.get("prompt_tokens") or usage.get("input_tokens") or 0)
            tokens_out = int(usage.get("completion_tokens") or usage.get("output_tokens") or 0)

        if isinstance(doc.get("choices"), list) and doc["choices"]:
            msg_obj = doc["choices"][0].get("message") or {}
            content_text = str(msg_obj.get("content") or "").strip()
        elif isinstance(doc.get("content"), list) and doc["content"]:
            parts = [str(blk.get("text") or "") for blk in doc["content"] if isinstance(blk, dict)]
            content_text = "\n".join(parts).strip()

    if not tokens_in:
        tokens_in = max(1, (len(system_prompt) + len(user_prompt)) // 3)
    if not tokens_out:
        tokens_out = max(1, len(content_text) // 3)

    return content_text, model_id, tokens_in, tokens_out


# ---------------------------------------------------------------------------
# Token-Frugal HTML Dehydration & Smart 60/20/20 Budget Truncation
# ---------------------------------------------------------------------------


class _PlainParagraphDehydrator(html.parser.HTMLParser):
    BLOCK_TAGS = {"p", "h1", "h2", "h3", "h4", "li", "blockquote", "br", "div", "section", "article"}
    SKIP_TAGS = {"script", "style", "svg", "noscript", "nav", "footer", "form", "iframe"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip = 0
        self._buf: list[str] = []

    def handle_starttag(self, tag: str, attrs) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self._skip += 1
        elif self._skip == 0 and t in self.BLOCK_TAGS:
            self._buf.append("\n")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS and self._skip > 0:
            self._skip -= 1
        elif self._skip == 0 and t in self.BLOCK_TAGS:
            self._buf.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip == 0 and data:
            self._buf.append(data)

    def get_text(self) -> str:
        raw = "".join(self._buf)
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in raw.splitlines()]
        clean_lines = [ln for ln in lines if ln]
        return "\n".join(clean_lines)


def dehydrate_html_for_llm(raw_html: str, max_chars: int = 3600) -> str:
    if not raw_html:
        return ""
    parser = _PlainParagraphDehydrator()
    try:
        parser.feed(raw_html)
    except Exception:
        pass
    text = parser.get_text()
    if not text:
        text = re.sub(r"<[^>]+>", " ", raw_html)
        text = re.sub(r"\s+", " ", html.unescape(text)).strip()

    if len(text) <= max_chars:
        return text

    # 60% head (intro & core thesis) + 20% mid sample + 20% tail (conclusion)
    head_n = int(max_chars * 0.60)
    mid_n = int(max_chars * 0.20)
    tail_n = max(200, max_chars - head_n - mid_n)
    mid_start = len(text) // 2 - mid_n // 2
    return (
        text[:head_n].rstrip()
        + "\n…\n"
        + text[mid_start : mid_start + mid_n].strip()
        + "\n…\n"
        + text[-tail_n:].lstrip()
    )


def _extract_json_from_llm(raw_text: str):
    s = (raw_text or "").strip()
    if s.startswith("```"):
        s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.I)
        s = re.sub(r"\s*```$", "", s)
    try:
        return json.loads(s)
    except Exception:
        pass
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        i = s.find(open_ch)
        j = s.rfind(close_ch)
        if i != -1 and j > i:
            try:
                return json.loads(s[i : j + 1])
            except Exception:
                continue
    return None


def ai_summarize_entry(
    conn: sqlite3.Connection,
    config_dir: str,
    entry_row: dict,
    force: bool = False,
    ssl_ctx: ssl.SSLContext | None = None,
    ssrf_checker=None,
    lang: str = "zh",
) -> dict:
    cfg = get_ai_config(conn, config_dir)
    max_chars = int(cfg.get("maxInputChars") or 3600)
    target_lang = str(cfg.get("targetLang") or ("zh-CN" if lang == "zh" else "en"))

    raw_html = str(entry_row.get("extracted_html") or entry_row.get("content_html") or entry_row.get("summary") or "")
    title = str(entry_row.get("title") or "").strip()
    dehydrated = dehydrate_html_for_llm(raw_html, max_chars=max_chars)
    content_hash = short_hash_str(f"{title}::{dehydrated[:1200]}::{len(dehydrated)}")
    eid = str(entry_row.get("id") or "")
    cache_key = f"sum::{eid}::{content_hash}::{target_lang}"

    if not force:
        row = conn.execute("SELECT result_json, model FROM entry_ai_cache WHERE cache_key = ?", (cache_key,)).fetchone()
        if row and row["result_json"]:
            try:
                cached_doc = json.loads(row["result_json"])
                record_ai_usage(conn, cache_hit=True)
                conn.commit()
                return {
                    "ok": True,
                    "summary": cached_doc,
                    "cached": True,
                    "model": row["model"] or "",
                    "tokensIn": 0,
                    "tokensOut": 0,
                }
            except Exception:
                pass

    lang_name = {"zh-CN": "简体中文", "zh-TW": "繁體中文", "en": "English", "ja": "日本語"}.get(
        target_lang, "简体中文"
    )
    sys_prompt = (
        f"你是极简高信噪比情报分析师。用{lang_name}直接输出紧凑JSON，无任何客套话："
        '{"tldr":"1句核心结论(<=50字)","bullets":["关键要点1","关键要点2","关键要点3"],"tags":["标签1","标签2"]}'
    )
    user_prompt = f"标题: {title}\n正文:\n{dehydrated}"

    reply_text, model_used, tin, tout = call_llm_chat(
        cfg,
        sys_prompt,
        user_prompt,
        prefer_fast=False,
        max_tokens=480,
        temperature=0.2,
        ssl_ctx=ssl_ctx,
        ssrf_checker=ssrf_checker,
        lang=lang,
    )

    parsed = _extract_json_from_llm(reply_text)
    if isinstance(parsed, dict) and (parsed.get("tldr") or parsed.get("bullets")):
        summary_obj = {
            "tldr": str(parsed.get("tldr") or "").strip(),
            "bullets": [str(b).strip() for b in (parsed.get("bullets") or []) if str(b).strip()][:5],
            "tags": [str(t).strip().lstrip("#") for t in (parsed.get("tags") or []) if str(t).strip()][:4],
        }
    else:
        lines = [ln.lstrip("-•*0123456789. ").strip() for ln in reply_text.splitlines() if ln.strip()]
        summary_obj = {
            "tldr": lines[0][:120] if lines else reply_text[:120],
            "bullets": lines[1:4] if len(lines) > 1 else [],
            "tags": [],
        }

    now = int(time.time())
    conn.execute(
        "INSERT OR REPLACE INTO entry_ai_cache (cache_key, entry_id, kind, result_json, model, tokens_in, tokens_out, created_at) "
        "VALUES (?, ?, 'summary', ?, ?, ?, ?, ?)",
        (cache_key, eid, json.dumps(summary_obj, ensure_ascii=False), model_used, tin, tout, now),
    )
    record_ai_usage(conn, tin, tout, cache_hit=False)
    conn.commit()
    return {
        "ok": True,
        "summary": summary_obj,
        "cached": False,
        "model": model_used,
        "tokensIn": tin,
        "tokensOut": tout,
    }


def ai_translate_batch(
    conn: sqlite3.Connection,
    config_dir: str,
    mode: str,
    items: list[dict],
    entry_id: str = "",
    selection_text: str = "",
    selection_action: str = "translate",
    force: bool = False,
    ssl_ctx: ssl.SSLContext | None = None,
    ssrf_checker=None,
    lang: str = "zh",
) -> dict:
    cfg = get_ai_config(conn, config_dir)
    target_lang = str(cfg.get("targetLang") or ("zh-CN" if lang == "zh" else "en"))
    lang_name = {"zh-CN": "简体中文", "zh-TW": "繁體中文", "en": "English", "ja": "日本語"}.get(
        target_lang, "简体中文"
    )

    if mode == "selection":
        snippet = (selection_text or "").strip()[:800]
        if not snippet:
            raise ValueError("Empty selection")
        ck = f"sel::{short_hash_str(snippet)}::{selection_action}::{target_lang}"
        if not force:
            row = conn.execute("SELECT result_json, model FROM entry_ai_cache WHERE cache_key = ?", (ck,)).fetchone()
            if row and row["result_json"]:
                record_ai_usage(conn, cache_hit=True)
                conn.commit()
                return {"ok": True, "text": json.loads(row["result_json"]), "cached": True, "tokensIn": 0, "tokensOut": 0}

        sys_p = (
            f"用{lang_name}精准翻译用户划选内容，并用1句极简话解释其中的关键术语或背景（<=90字），直接输出结果。"
            if selection_action == "explain"
            else f"将以下文本精准自然地翻译为{lang_name}，只输出译文："
        )
        out_txt, model_used, tin, tout = call_llm_chat(
            cfg, sys_p, snippet, prefer_fast=True, max_tokens=320, temperature=0.2,
            ssl_ctx=ssl_ctx, ssrf_checker=ssrf_checker, lang=lang
        )
        conn.execute(
            "INSERT OR REPLACE INTO entry_ai_cache (cache_key, entry_id, kind, result_json, model, tokens_in, tokens_out, created_at) "
            "VALUES (?, ?, 'selection', ?, ?, ?, ?, ?)",
            (ck, entry_id, json.dumps(out_txt, ensure_ascii=False), model_used, tin, tout, int(time.time())),
        )
        record_ai_usage(conn, tin, tout, cache_hit=False)
        conn.commit()
        return {"ok": True, "text": out_txt, "cached": False, "model": model_used, "tokensIn": tin, "tokensOut": tout}

    # mode in ("titles", "paragraphs")
    clean_items = []
    for it in (items or [])[:28]:
        if not isinstance(it, dict):
            continue
        k = str(it.get("key") if "key" in it else it.get("id", "")).strip()
        txt = str(it.get("text") or "").strip()[:1200]
        if k and txt:
            clean_items.append((k, txt))

    if not clean_items:
        return {"ok": True, "translations": {}, "cachedCount": 0, "tokensIn": 0, "tokensOut": 0}

    translations: dict[str, str] = {}
    missing: list[tuple[str, str, str]] = []
    cached_hits = 0

    for k, txt in clean_items:
        ck = f"tr::{mode}::{short_hash_str(txt)}::{target_lang}"
        if not force:
            row = conn.execute("SELECT result_json FROM entry_ai_cache WHERE cache_key = ?", (ck,)).fetchone()
            if row and row["result_json"]:
                try:
                    translations[k] = str(json.loads(row["result_json"]))
                    cached_hits += 1
                    continue
                except Exception:
                    pass
        missing.append((k, txt, ck))

    if not missing:
        record_ai_usage(conn, cache_hit=True)
        conn.commit()
        return {"ok": True, "translations": translations, "cachedCount": cached_hits, "tokensIn": 0, "tokensOut": 0}

    src_array = [m[1] for m in missing]
    sys_p = (
        f"将输入的JSON字符串数组逐条精准流畅地翻译为{lang_name}（保留专有名词、代码标识符），"
        f"严格返回等长({len(src_array)}项)的JSON字符串数组，不加任何解释。"
    )
    user_p = json.dumps(src_array, ensure_ascii=False)
    use_fast = mode == "titles"
    reply_text, model_used, tin, tout = call_llm_chat(
        cfg, sys_p, user_p, prefer_fast=use_fast, max_tokens=min(2400, 140 * len(src_array) + 160),
        temperature=0.15, ssl_ctx=ssl_ctx, ssrf_checker=ssrf_checker, lang=lang
    )

    arr = _extract_json_from_llm(reply_text)
    if not isinstance(arr, list):
        arr = [ln.strip() for ln in reply_text.splitlines() if ln.strip()]

    now = int(time.time())
    for idx, (k, _orig, ck) in enumerate(missing):
        tr_val = str(arr[idx]).strip() if idx < len(arr) and arr[idx] else ""
        if tr_val:
            translations[k] = tr_val
            conn.execute(
                "INSERT OR REPLACE INTO entry_ai_cache (cache_key, entry_id, kind, result_json, model, tokens_in, tokens_out, created_at) "
                "VALUES (?, ?, ?, ?, ?, 0, 0, ?)",
                (ck, entry_id, f"tr_{mode}", json.dumps(tr_val, ensure_ascii=False), model_used, now),
            )

    record_ai_usage(conn, tin, tout, cache_hit=False)
    conn.commit()
    return {
        "ok": True,
        "translations": translations,
        "cachedCount": cached_hits,
        "model": model_used,
        "tokensIn": tin,
        "tokensOut": tout,
    }


def _split_keywords(raw: str) -> list[str]:
    return [w.strip().lower() for w in re.split(r"[,，\n;|]+", raw or "") if w.strip()]


def ai_filter_entries(
    conn: sqlite3.Connection,
    config_dir: str,
    entries_batch: list[dict],
    force: bool = False,
    ssl_ctx: ssl.SSLContext | None = None,
    ssrf_checker=None,
    lang: str = "zh",
) -> dict:
    """Two-stage token-frugal triage:
    Stage 1: 0-token local block/boost keywords.
    Stage 2: 25-item micro-batch (id | feed | title | 80-char summary) via fastModel, cached in SQLite.
    """
    cfg = get_ai_config(conn, config_dir)
    block_kws = _split_keywords(str(cfg.get("blockKeywords") or ""))
    boost_kws = _split_keywords(str(cfg.get("boostKeywords") or ""))
    rule_prompt = str(cfg.get("filterPrompt") or DEFAULT_AI_CONFIG["filterPrompt"]).strip()
    rule_hash = short_hash_str(rule_prompt)

    verdicts: dict[str, dict] = {}
    to_eval: list[dict] = []
    local_hits = 0
    cache_hits = 0

    for it in (entries_batch or [])[:50]:
        if not isinstance(it, dict) or not it.get("id"):
            continue
        eid = str(it["id"])
        title = str(it.get("title") or "").strip()
        summary = str(it.get("summary") or "").strip()[:90]
        hay = f"{title} {summary}".lower()

        # Stage 1: 0-token local keyword sieve
        matched_block = next((kw for kw in block_kws if kw in hay), "")
        if matched_block:
            verdicts[eid] = {"action": "fold", "reason": f"屏蔽词:{matched_block[:10]}", "source": "local"}
            local_hits += 1
            continue

        matched_boost = next((kw for kw in boost_kws if kw in hay), "")
        if matched_boost:
            verdicts[eid] = {"action": "top", "reason": f"关注:{matched_boost[:10]}", "source": "local"}
            local_hits += 1
            continue

        # Stage 2: SQLite cache check
        ck = f"flt::{eid}::{rule_hash}"
        if not force:
            row = conn.execute("SELECT result_json FROM entry_ai_cache WHERE cache_key = ?", (ck,)).fetchone()
            if row and row["result_json"]:
                try:
                    verdicts[eid] = json.loads(row["result_json"])
                    cache_hits += 1
                    continue
                except Exception:
                    pass

        to_eval.append(
            {
                "id": eid,
                "ck": ck,
                "feed": str(it.get("feedTitle") or "")[:20],
                "title": title[:110],
                "summary": summary,
            }
        )

    total_tin = 0
    total_tout = 0
    model_used = ""

    # Process in 25-item micro-batches
    for start in range(0, len(to_eval), 25):
        chunk = to_eval[start : start + 25]
        lines = [f"{idx}|{c['feed']}|{c['title']}|{c['summary']}" for idx, c in enumerate(chunk)]
        sys_p = (
            "你是RSS信息降噪过滤器。按用户偏好对编号条目分类，仅输出极简JSON（普通保留项省略不写以省token）："
            '{"top":[高价值必读编号],"fold":[[低质/营销折叠编号,"4字原因"]]}'
        )
        user_p = f"过滤偏好: {rule_prompt}\n条目:\n" + "\n".join(lines)
        reply_text, m_used, tin, tout = call_llm_chat(
            cfg, sys_p, user_p, prefer_fast=True, max_tokens=360, temperature=0.1,
            ssl_ctx=ssl_ctx, ssrf_checker=ssrf_checker, lang=lang
        )
        model_used = m_used
        total_tin += tin
        total_tout += tout

        parsed = _extract_json_from_llm(reply_text)
        top_set: set[int] = set()
        fold_map: dict[int, str] = {}
        if isinstance(parsed, dict):
            for t_idx in parsed.get("top") or []:
                try:
                    top_set.add(int(t_idx))
                except (TypeError, ValueError):
                    pass
            for f_entry in parsed.get("fold") or []:
                if isinstance(f_entry, list) and len(f_entry) >= 1:
                    try:
                        fold_map[int(f_entry[0])] = str(f_entry[1] if len(f_entry) > 1 else "低信噪比")[:16]
                    except (TypeError, ValueError):
                        pass
                elif isinstance(f_entry, int):
                    fold_map[f_entry] = "低信噪比"

        now = int(time.time())
        for idx, c in enumerate(chunk):
            if idx in fold_map:
                v_obj = {"action": "fold", "reason": fold_map[idx], "source": "ai"}
            elif idx in top_set:
                v_obj = {"action": "top", "reason": "高价值精选", "source": "ai"}
            else:
                v_obj = {"action": "keep", "reason": "", "source": "ai"}
            verdicts[c["id"]] = v_obj
            conn.execute(
                "INSERT OR REPLACE INTO entry_ai_cache (cache_key, entry_id, kind, result_json, model, tokens_in, tokens_out, created_at) "
                "VALUES (?, ?, 'filter', ?, ?, 0, 0, ?)",
                (c["ck"], c["id"], json.dumps(v_obj, ensure_ascii=False), model_used, now),
            )

    if total_tin or total_tout:
        record_ai_usage(conn, total_tin, total_tout, cache_hit=False)
    elif cache_hits:
        record_ai_usage(conn, cache_hit=True)
    conn.commit()

    return {
        "ok": True,
        "verdicts": verdicts,
        "stats": {
            "localHits": local_hits,
            "cacheHits": cache_hits,
            "aiEvaluated": len(to_eval),
            "tokensIn": total_tin,
            "tokensOut": total_tout,
            "model": model_used,
        },
    }


# ---------------------------------------------------------------------------
# W3C Dual-Anchor Article Highlights & Notes Store (Create / Read / Update / Delete / Export)
# ---------------------------------------------------------------------------


def extract_note_tags(note_text: str) -> list[str]:
    if not note_text:
        return []
    found = re.findall(r"(?:^|[\s,，;；])#([\w\u4e00-\u9fff-]{1,24})", note_text)
    seen: list[str] = []
    for t in found:
        if t not in seen:
            seen.append(t)
    return seen[:12]


def _format_highlight_row(r: sqlite3.Row | dict) -> dict:
    tags: list[str] = []
    try:
        raw_t = json.loads(r["tags_json"] or "[]")
        if isinstance(raw_t, list):
            tags = [str(x) for x in raw_t if x]
    except Exception:
        pass
    feed_title = ""
    if "feed_title" in r.keys() and r["feed_title"]:
        feed_title = r["feed_title"]
    article_title = r["article_title"] or (r["entry_title"] if "entry_title" in r.keys() else "") or ""
    article_url = r["article_url"] or (r["entry_url"] if "entry_url" in r.keys() else "") or ""
    return {
        "id": r["id"],
        "entryId": r["entry_id"],
        "feedId": r["feed_id"] or "",
        "feedTitle": feed_title,
        "articleTitle": article_title,
        "articleUrl": article_url,
        "exactText": r["exact_text"],
        "prefixText": r["prefix_text"] or "",
        "suffixText": r["suffix_text"] or "",
        "startOffset": int(r["start_offset"] if r["start_offset"] is not None else -1),
        "endOffset": int(r["end_offset"] if r["end_offset"] is not None else -1),
        "color": r["color"] if r["color"] in VALID_HIGHLIGHT_COLORS else "amber",
        "noteText": r["note_text"] or "",
        "tags": tags,
        "createdAt": int(r["created_at"] or 0),
        "updatedAt": int(r["updated_at"] or 0),
    }


def save_highlight(conn: sqlite3.Connection, payload: dict) -> dict:
    now = int(time.time())
    hl_id = str(payload.get("id") or "").strip()
    existing = None
    if hl_id:
        existing = conn.execute("SELECT * FROM highlights WHERE id = ?", (hl_id,)).fetchone()

    entry_id = str(payload.get("entryId") or (existing["entry_id"] if existing else "")).strip()
    if not entry_id:
        raise ValueError("Missing entryId")

    exact_text = str(
        payload.get("exactText") if "exactText" in payload else (existing["exact_text"] if existing else "")
    ).strip()[:6000]
    note_text = str(
        payload.get("noteText") if "noteText" in payload else (existing["note_text"] if existing else "")
    ).strip()[:8000]
    if not exact_text and not note_text:
        raise ValueError("Highlight text or note cannot both be empty")

    color = str(payload.get("color") or (existing["color"] if existing else "amber")).strip().lower()
    if color not in VALID_HIGHLIGHT_COLORS:
        color = "amber"

    prefix_text = str(
        payload.get("prefixText") if "prefixText" in payload else (existing["prefix_text"] if existing else "")
    )[:64]
    suffix_text = str(
        payload.get("suffixText") if "suffixText" in payload else (existing["suffix_text"] if existing else "")
    )[:64]

    try:
        start_offset = int(
            payload.get("startOffset")
            if "startOffset" in payload
            else (existing["start_offset"] if existing else -1)
        )
        end_offset = int(
            payload.get("endOffset") if "endOffset" in payload else (existing["end_offset"] if existing else -1)
        )
    except (TypeError, ValueError):
        start_offset, end_offset = -1, -1

    # Enrich feed_id / article_title / article_url from entries table if available
    ent_row = conn.execute(
        "SELECT feed_id, title, url FROM entries WHERE id = ?",
        (entry_id,),
    ).fetchone()
    feed_id = str(payload.get("feedId") or (ent_row["feed_id"] if ent_row else "") or (existing["feed_id"] if existing else ""))
    art_title = str(
        payload.get("articleTitle")
        or (ent_row["title"] if ent_row else "")
        or (existing["article_title"] if existing else "")
    )[:300]
    art_url = str(
        payload.get("articleUrl")
        or (ent_row["url"] if ent_row else "")
        or (existing["article_url"] if existing else "")
    )[:600]

    tags = extract_note_tags(note_text)
    if not hl_id:
        hl_id = "hl_" + secrets.token_hex(8)

    created_at = int(existing["created_at"]) if existing else int(payload.get("createdAt") or now)
    updated_at = now

    conn.execute(
        """
        INSERT INTO highlights (
            id, entry_id, feed_id, article_title, article_url,
            exact_text, prefix_text, suffix_text, start_offset, end_offset,
            color, note_text, tags_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            exact_text = excluded.exact_text,
            prefix_text = excluded.prefix_text,
            suffix_text = excluded.suffix_text,
            start_offset = excluded.start_offset,
            end_offset = excluded.end_offset,
            color = excluded.color,
            note_text = excluded.note_text,
            tags_json = excluded.tags_json,
            updated_at = excluded.updated_at
        """,
        (
            hl_id,
            entry_id,
            feed_id,
            art_title,
            art_url,
            exact_text,
            prefix_text,
            suffix_text,
            start_offset,
            end_offset,
            color,
            note_text,
            json.dumps(tags, ensure_ascii=False),
            created_at,
            updated_at,
        ),
    )
    row = conn.execute(
        """
        SELECT h.*, e.title AS entry_title, e.url AS entry_url, f.title AS feed_title
        FROM highlights h
        LEFT JOIN entries e ON e.id = h.entry_id
        LEFT JOIN feeds f ON f.id = COALESCE(NULLIF(h.feed_id, ''), e.feed_id)
        WHERE h.id = ?
        """,
        (hl_id,),
    ).fetchone()
    return _format_highlight_row(row)


def list_highlights(
    conn: sqlite3.Connection,
    entry_id: str = "",
    query_str: str = "",
    color: str = "",
    tag: str = "",
    limit: int = 300,
) -> list[dict]:
    clauses = ["1=1"]
    params: list = []

    if entry_id:
        clauses.append("h.entry_id = ?")
        params.append(entry_id)
    if color and color in VALID_HIGHLIGHT_COLORS:
        clauses.append("h.color = ?")
        params.append(color)
    if tag:
        clauses.append("h.tags_json LIKE ?")
        params.append(f'%"{tag.strip().lstrip("#")}"%')
    if query_str:
        q = f"%{query_str.strip()}%"
        clauses.append("(h.exact_text LIKE ? OR h.note_text LIKE ? OR h.article_title LIKE ?)")
        params.extend([q, q, q])

    order_sql = (
        "CASE WHEN h.start_offset >= 0 THEN 0 ELSE 1 END ASC, h.start_offset ASC, h.created_at ASC"
        if entry_id
        else "h.updated_at DESC, h.created_at DESC"
    )
    rows = conn.execute(
        f"""
        SELECT h.*, e.title AS entry_title, e.url AS entry_url, f.title AS feed_title
        FROM highlights h
        LEFT JOIN entries e ON e.id = h.entry_id
        LEFT JOIN feeds f ON f.id = COALESCE(NULLIF(h.feed_id, ''), e.feed_id)
        WHERE {' AND '.join(clauses)}
        ORDER BY {order_sql}
        LIMIT ?
        """,
        (*params, max(1, min(1000, int(limit)))),
    ).fetchall()
    return [_format_highlight_row(r) for r in rows]


def delete_highlights(conn: sqlite3.Connection, ids: list[str]) -> tuple[int, list[dict]]:
    clean_ids = [str(i).strip() for i in (ids or []) if str(i).strip()][:200]
    if not clean_ids:
        return 0, []
    placeholders = ",".join("?" for _ in clean_ids)
    rows = conn.execute(
        f"""
        SELECT h.*, e.title AS entry_title, e.url AS entry_url, f.title AS feed_title
        FROM highlights h
        LEFT JOIN entries e ON e.id = h.entry_id
        LEFT JOIN feeds f ON f.id = COALESCE(NULLIF(h.feed_id, ''), e.feed_id)
        WHERE h.id IN ({placeholders})
        """,
        clean_ids,
    ).fetchall()
    restorable = [_format_highlight_row(r) for r in rows]
    cur = conn.execute(f"DELETE FROM highlights WHERE id IN ({placeholders})", clean_ids)
    return cur.rowcount or 0, restorable


def export_highlights_markdown(items: list[dict]) -> str:
    lines = ["# BriefBox 划线与阅读笔记导出", ""]
    grouped: dict[str, list[dict]] = {}
    order_keys: list[str] = []
    for it in items:
        ek = it.get("entryId") or it.get("articleUrl") or "misc"
        if ek not in grouped:
            grouped[ek] = []
            order_keys.append(ek)
        grouped[ek].append(it)

    for ek in order_keys:
        grp = grouped[ek]
        first = grp[0]
        title = first.get("articleTitle") or "未命名文章"
        url = first.get("articleUrl") or ""
        feed = first.get("feedTitle") or ""
        heading = f"## [{title}]({url})" if url else f"## {title}"
        lines.append(heading)
        if feed:
            lines.append(f"- 来源：{feed}")
        lines.append("")
        for h in grp:
            if h.get("exactText"):
                for q_line in str(h["exactText"]).splitlines():
                    lines.append(f"> {q_line}")
                lines.append("")
            if h.get("noteText"):
                lines.append(f"**批注**：{h['noteText']}")
                lines.append("")
            lines.append("---")
            lines.append("")
    return "\n".join(lines).strip() + "\n"
