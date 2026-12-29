from __future__ import annotations

import base64
import gc
import http.client
import io
import json
import os
import secrets
import sys
import tempfile
import threading
import time
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT_DIR, "app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

import briefbox_service  # noqa: E402
import ai_notes_core  # noqa: E402
import installer  # noqa: E402
import license_core  # noqa: E402
import packs_catalog  # noqa: E402


SAMPLE_RSS = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>Sample Tech Blog</title>
    <link>https://example.com</link>
    <item>
      <title>Hello World &amp; Beyond</title>
      <link>https://example.com/post-1</link>
      <guid>post-1</guid>
      <pubDate>Sun, 29 Nov 2026 12:00:00 GMT</pubDate>
      <description>Short summary</description>
      <content:encoded><![CDATA[<p>Full article <strong>content</strong> here.</p>]]></content:encoded>
    </item>
  </channel>
</rss>
"""

SAMPLE_ATOM = b"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Feed</title>
  <link href="https://atom.example.org/" rel="alternate"/>
  <entry>
    <title>Atom Entry 1</title>
    <id>tag:atom.example.org,2026:1</id>
    <link href="/entries/1" rel="alternate"/>
    <updated>2026-11-29T10:00:00Z</updated>
    <summary>Atom summary</summary>
  </entry>
</feed>
"""


def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _is_prime(n: int) -> bool:
    if n < 2 or (n & 1) == 0:
        return n == 2
    for p in (3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53):
        if n % p == 0:
            return n == p
    d, r = n - 1, 0
    while (d & 1) == 0:
        d >>= 1
        r += 1
    for _ in range(16):
        a = secrets.randbelow(n - 3) + 2
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _ephemeral_rsa2048_fixture() -> tuple[int, int]:
    def gen_prime() -> int:
        while True:
            c = secrets.randbits(1024) | (1 << 1023) | (1 << 1022) | 1
            if _is_prime(c):
                return c

    while True:
        p, q = gen_prime(), gen_prime()
        if p != q and (p * q).bit_length() == 2048:
            phi = (p - 1) * (q - 1)
            try:
                return p * q, pow(license_core.RSA_E, -1, phi)
            except ValueError:
                continue


def _make_test_license(n: int, d: int, label: str = "Test", exp: int = 0) -> str:
    payload = {
        "product": "briefbox",
        "id": "BB-TEST0001",
        "plan": "lifetime" if exp == 0 else "annual",
        "label": label,
        "iat": int(time.time()),
        "exp": exp,
    }
    p_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    em = license_core.build_pkcs1_v15_em(p_bytes)
    sig = pow(int.from_bytes(em, "big"), d, n).to_bytes(license_core.RSA_KEY_BYTES, "big")
    return f"BBPRO-{_b64u(p_bytes)}.{_b64u(sig)}"


class _InMemorySocket:
    def __init__(self, raw_request: bytes) -> None:
        self._rfile = io.BytesIO(raw_request)
        self._wfile = io.BytesIO()

    def makefile(self, mode: str, *args, **kwargs):
        if "r" in mode:
            return self._rfile
        return self._wfile

    def sendall(self, data: bytes) -> None:
        self._wfile.write(data)

    def close(self) -> None:
        pass


def invoke_handler_inprocess(path: str, method: str = "GET", body: dict | None = None) -> tuple[int, dict]:
    payload = b"" if body is None else json.dumps(body).encode("utf-8")
    req_lines = [
        f"{method} {path} HTTP/1.1",
        "Host: 127.0.0.1",
        f"Content-Length: {len(payload)}",
    ]
    if body is not None:
        req_lines.append("Content-Type: application/json")
    raw_req = ("\r\n".join(req_lines) + "\r\n\r\n").encode("utf-8") + payload

    sock = _InMemorySocket(raw_req)
    briefbox_service.BriefBoxHTTPHandler(sock, ("127.0.0.1", 55000), None)
    resp_bytes = sock._wfile.getvalue()
    head, _, resp_body = resp_bytes.partition(b"\r\n\r\n")
    status_line = head.splitlines()[0].decode("ascii")
    status_code = int(status_line.split()[1])
    return status_code, json.loads(resp_body.decode("utf-8"))


class BriefBoxCoreTest(unittest.TestCase):
    def test_parse_rss_and_atom(self) -> None:
        ftitle, site, items = briefbox_service.parse_feed_xml(SAMPLE_RSS, "https://example.com/feed.xml")
        self.assertEqual(ftitle, "Sample Tech Blog")
        self.assertEqual(site, "https://example.com")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Hello World & Beyond")
        self.assertIn("<strong>content</strong>", items[0]["content_html"])

        atitle, asite, aitems = briefbox_service.parse_feed_xml(SAMPLE_ATOM, "https://atom.example.org/atom.xml")
        self.assertEqual(atitle, "Atom Feed")
        self.assertEqual(asite, "https://atom.example.org/")
        self.assertEqual(aitems[0]["url"], "https://atom.example.org/entries/1")

    def test_ssrf_guard_and_fake_ip(self) -> None:
        orig_allow = briefbox_service.ALLOW_PRIVATE_NETWORK
        try:
            briefbox_service.ALLOW_PRIVATE_NETWORK = False
            with self.assertRaises(ValueError):
                briefbox_service.check_url_ssrf_safe("http://127.0.0.1:8080/secret", "en")
            with self.assertRaises(ValueError):
                briefbox_service.check_url_ssrf_safe("http://169.254.169.254/latest/meta-data/", "en")
            with self.assertRaises(ValueError):
                briefbox_service.check_url_ssrf_safe("file:///etc/passwd", "zh")
            self.assertFalse(briefbox_service.is_blocked_ip("198.18.0.25", is_ip_literal=False))
            self.assertTrue(briefbox_service.is_blocked_ip("198.18.0.25", is_ip_literal=True))
        finally:
            briefbox_service.ALLOW_PRIVATE_NETWORK = orig_allow

    def test_offline_rsa2048_license_sign_verify_and_tamper(self) -> None:
        n, d = _ephemeral_rsa2048_fixture()
        orig_n = license_core.PUBLIC_N_HEX
        try:
            license_core.PUBLIC_N_HEX = f"{n:0512x}"

            valid_key = _make_test_license(n, d, label="Unit Test Buyer", exp=0)
            ok, payload, reason = license_core.verify_license_key(valid_key)
            self.assertTrue(ok, reason)
            self.assertEqual(payload["label"], "Unit Test Buyer")

            flipped = valid_key[:-2] + ("AA" if valid_key[-2:] != "AA" else "BB")
            ok_bad, _, _ = license_core.verify_license_key(flipped)
            self.assertFalse(ok_bad)

            expired_key = _make_test_license(n, d, label="Expired", exp=1700086400)
            ok_exp, _, reason_exp = license_core.verify_license_key(expired_key)
            self.assertFalse(ok_exp)
            self.assertIn("expired", reason_exp.lower())
        finally:
            license_core.PUBLIC_N_HEX = orig_n

    def test_desktop_free_quota_pro_unlock_and_packs_api(self) -> None:
        self.assertEqual(len(packs_catalog.INTELLIGENCE_PACKS), 4)

        n, d = _ephemeral_rsa2048_fixture()
        orig_n = license_core.PUBLIC_N_HEX
        orig_edition = briefbox_service.EDITION
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync_running = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)

            try:
                license_core.PUBLIC_N_HEX = f"{n:0512x}"
                briefbox_service.EDITION = "desktop"
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True

                briefbox_service.init_db()
                briefbox_service.ensure_modular_glance_config(cfg_dir)
                briefbox_service.sync_config_to_db(force=True)

                st, boot = invoke_handler_inprocess("/api/bootstrap")
                self.assertEqual(st, 200)
                self.assertEqual(boot["license"]["edition"], "desktop")
                self.assertFalse(boot["license"]["isPro"])
                self.assertEqual(boot["license"]["feedLimit"], 20)
                self.assertEqual(len(boot["packs"]), 4)

                st_full, res_full = invoke_handler_inprocess(
                    "/api/manage/packs/install", "POST", {"packId": "ai-frontier", "mode": "full"}
                )
                self.assertEqual(st_full, 402)
                self.assertTrue(res_full.get("upgradeRequired"))

                st_start, res_start = invoke_handler_inprocess(
                    "/api/manage/packs/install", "POST", {"packId": "ai-frontier", "mode": "starter"}
                )
                self.assertEqual(st_start, 200)
                self.assertGreaterEqual(res_start["added"], 2)

                pro_key = _make_test_license(n, d, label="Pro Tester", exp=0)
                st_act, res_act = invoke_handler_inprocess("/api/license/activate", "POST", {"key": pro_key})
                self.assertEqual(st_act, 200)
                self.assertTrue(res_act["license"]["isPro"])
                self.assertIsNone(res_act["license"]["feedLimit"])

                st_pro_pack, res_pro_pack = invoke_handler_inprocess(
                    "/api/manage/packs/install", "POST", {"packId": "macro-markets", "mode": "full"}
                )
                self.assertEqual(st_pro_pack, 200)
                self.assertEqual(res_pro_pack["added"], 15)
            finally:
                license_core.PUBLIC_N_HEX = orig_n
                briefbox_service.EDITION = orig_edition
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync_running
                gc.collect()

    def test_single_file_glance_modularization_and_installer(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            os.makedirs(cfg_dir)
            with open(os.path.join(cfg_dir, "glance.yml"), "w", encoding="utf-8") as f:
                f.write(
                    "pages:\n"
                    "  - name: Home\n"
                    "    columns:\n"
                    "      - size: full\n"
                    "        widgets:\n"
                    "          - type: clock\n"
                    "  - name: Tech\n"
                    "    columns:\n"
                    "      - size: full\n"
                    "        widgets:\n"
                    "          - type: rss\n"
                    "            feeds:\n"
                    "              - url: https://selfh.st/rss/\n"
                    "                title: selfh.st\n"
                )
            with open(os.path.join(tmp, "docker-compose.yml"), "w", encoding="utf-8") as f:
                f.write(
                    "services:\n"
                    "  glance:\n"
                    "    image: glanceapp/glance:latest\n"
                    "    volumes:\n"
                    "      - ./config:/app/config\n"
                )

            rc = installer.run_cli(["init", "--dir", tmp])
            self.assertEqual(rc, 0)
            self.assertTrue(os.path.isfile(os.path.join(cfg_dir, "reader.yml")))
            self.assertTrue(os.path.isfile(os.path.join(tmp, "assets", "briefbox.js")))
            self.assertTrue(os.path.isfile(os.path.join(tmp, "assets", "briefbox.css")))

            cats = briefbox_service.list_category_pages(cfg_dir)
            self.assertEqual(len(cats), 1)
            self.assertEqual(cats[0]["name"], "Tech")

            feeds = briefbox_service.parse_config_feeds(cfg_dir)
            self.assertEqual(len(feeds), 1)
            self.assertEqual(feeds[0]["url"], "https://selfh.st/rss/")

            opml = briefbox_service.build_opml_xml(cfg_dir)
            parsed_opml = briefbox_service.parse_opml_xml(opml)
            self.assertEqual(len(parsed_opml), 1)
            self.assertEqual(parsed_opml[0]["category"], "Tech")

            rc_un = installer.run_cli(["uninstall", "--dir", tmp])
            self.assertEqual(rc_un, 0)
            self.assertFalse(os.path.isfile(os.path.join(cfg_dir, "reader.yml")))

    def test_http11_keepalive_unread_body_and_head_no_501(self) -> None:
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()
                briefbox_service.ensure_modular_glance_config(cfg_dir)
                briefbox_service.sync_config_to_db(force=True)

                # Send 5 sequential HTTP/1.1 keep-alive requests over ONE persistent socket stream.
                # Previously, POST /api/license/deactivate and POST /api/entries/<id>/extract
                # left "{}" unread in rfile, corrupting the next request into "{}GET ..." -> HTTP 501!
                stream_requests = (
                    b"POST /api/license/deactivate HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}"
                    b"GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"
                    b"POST /api/entries/0123456789abcdef/extract HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}"
                    b"GET /api/bootstrap HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"
                    b"HEAD /desktop HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"
                )
                sock = _InMemorySocket(stream_requests)
                briefbox_service.BriefBoxHTTPHandler(sock, ("127.0.0.1", 55001), None)
                raw_out = sock._wfile.getvalue()

                # Parse all 5 HTTP responses sequentially from the single keep-alive output stream
                statuses: list[int] = []
                bodies: list[bytes] = []
                cursor = 0
                methods = ["POST", "GET", "POST", "GET", "HEAD"]
                for m in methods:
                    header_end = raw_out.index(b"\r\n\r\n", cursor)
                    head_block = raw_out[cursor:header_end].decode("iso-8859-1")
                    lines = head_block.split("\r\n")
                    code = int(lines[0].split()[1])
                    clen = 0
                    for hl in lines[1:]:
                        if hl.lower().startswith("content-length:"):
                            clen = int(hl.split(":", 1)[1].strip())
                    body_start = header_end + 4
                    if m == "HEAD":
                        bodies.append(b"")
                        cursor = body_start
                    else:
                        bodies.append(raw_out[body_start : body_start + clen])
                        cursor = body_start + clen
                    statuses.append(code)

                self.assertEqual(statuses, [200, 200, 404, 200, 200])
                self.assertEqual(cursor, len(raw_out))
                self.assertEqual(json.loads(bodies[1].decode("utf-8"))["status"], "ok")
                self.assertIn("feeds", json.loads(bodies[3].decode("utf-8")))

                # Unsupported method returns 405 JSON instead of 501 HTML
                st_put, res_put = invoke_handler_inprocess("/api/bootstrap", "PUT", {})
                self.assertEqual(st_put, 405)
                self.assertFalse(res_put["ok"])
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_ui_settings_persistence_and_sanitization(self) -> None:
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()
                briefbox_service.ensure_modular_glance_config(cfg_dir)
                briefbox_service.sync_config_to_db(force=True)

                st_save, res_save = invoke_handler_inprocess(
                    "/api/settings",
                    "POST",
                    {
                        "uiSettings": {
                            "theme": "paper-light",
                            "accentColor": "#38D9C0",
                            "customBgColor": "#fdf6e3",
                            "uiFont": "custom",
                            "customUiFont": "LXGW WenKai; {evil}",
                            "articleFont": "wenkai",
                            "uiFontSize": 17,
                            "fontSize": 20,
                            "lineHeight": "relaxed",
                            "contentWidth": "wide",
                        }
                    },
                )
                self.assertEqual(st_save, 200)
                ui = res_save["uiSettings"]
                self.assertEqual(ui["theme"], "paper-light")
                self.assertEqual(ui["accentColor"], "#38d9c0")
                self.assertEqual(ui["customBgColor"], "#fdf6e3")
                self.assertNotIn(";", ui["customUiFont"])
                self.assertNotIn("{", ui["customUiFont"])
                self.assertEqual(ui["uiFontSize"], 17)
                self.assertEqual(ui["fontSize"], 20)
                self.assertEqual(ui["lineHeight"], "relaxed")
                self.assertEqual(ui["contentWidth"], "wide")

                st_boot, boot = invoke_handler_inprocess("/api/bootstrap")
                self.assertEqual(st_boot, 200)
                self.assertEqual(boot["uiSettings"]["theme"], "paper-light")
                self.assertEqual(boot["uiSettings"]["accentColor"], "#38d9c0")
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_batch_import_update_and_delete_feeds(self) -> None:
        orig_edition = briefbox_service.EDITION
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_allow = briefbox_service.ALLOW_PRIVATE_NETWORK
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.EDITION = "community"
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service.ALLOW_PRIVATE_NETWORK = True
                briefbox_service._sync_running = True

                briefbox_service.init_db()
                briefbox_service.ensure_modular_glance_config(cfg_dir)
                briefbox_service.sync_config_to_db(force=True)

                batch_text = "\n".join(
                    [
                        "# Comment line",
                        "Alpha Feed, https://old-mirror.local/alpha.xml",
                        "[Beta Blog](https://old-mirror.local/beta.atom)",
                        "https://old-mirror.local/gamma.json | Gamma JSON",
                        "not-a-valid-url-line",
                    ]
                )
                st_imp, res_imp = invoke_handler_inprocess(
                    "/api/manage/feeds/batch-import",
                    "POST",
                    {
                        "text": batch_text,
                        "newCategoryName": "Batch Lab",
                        "fetchTitles": False,
                    },
                )
                self.assertEqual(st_imp, 200)
                self.assertEqual(res_imp["added"], 3)
                self.assertEqual(res_imp["failedCount"], 1)
                lab_cat = next((c for c in res_imp["categories"] if c["name"] == "Batch Lab"), None)
                self.assertIsNotNone(lab_cat)

                alpha_fd = next(f for f in res_imp["feeds"] if "alpha.xml" in f["url"])
                beta_fd = next(f for f in res_imp["feeds"] if "beta.atom" in f["url"])
                gamma_fd = next(f for f in res_imp["feeds"] if "gamma.json" in f["url"])
                self.assertEqual(alpha_fd["title"], "Alpha Feed")
                self.assertEqual(beta_fd["title"], "Beta Blog")
                self.assertEqual(gamma_fd["title"], "Gamma JSON")

                # Insert an entry attached to alpha_fd to verify feed_id migration on URL batch replace
                conn = briefbox_service.connect_db()
                try:
                    conn.execute(
                        "INSERT INTO entries (id, feed_id, title, url, published_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                        ("a" * 16, alpha_fd["id"], "Entry 1", "https://old-mirror.local/p1", 1700000000, 1700000000),
                    )
                    conn.commit()
                finally:
                    conn.close()

                # Batch find & replace mirror domain + prepend title prefix + move to 'tech'
                st_upd, res_upd = invoke_handler_inprocess(
                    "/api/manage/feeds/batch-update",
                    "POST",
                    {
                        "ids": [alpha_fd["id"], beta_fd["id"]],
                        "categorySlug": "tech",
                        "replaceTarget": "url",
                        "findText": "old-mirror.local",
                        "replaceText": "new-mirror.local",
                        "titlePrefix": "[VIP] ",
                    },
                )
                self.assertEqual(st_upd, 200)
                self.assertEqual(res_upd["updated"], 2)

                new_alpha = next(f for f in res_upd["feeds"] if "alpha.xml" in f["url"])
                self.assertEqual(new_alpha["url"], "https://new-mirror.local/alpha.xml")
                self.assertEqual(new_alpha["title"], "[VIP] Alpha Feed")
                self.assertEqual(new_alpha["categorySlug"], "tech")

                conn = briefbox_service.connect_db()
                try:
                    migrated_entry = conn.execute("SELECT feed_id FROM entries WHERE id = ?", ("a" * 16,)).fetchone()
                    self.assertEqual(migrated_entry["feed_id"], new_alpha["id"])
                finally:
                    conn.close()

                # Batch delete all 3 feeds
                new_beta = next(f for f in res_upd["feeds"] if "beta.atom" in f["url"])
                st_del, res_del = invoke_handler_inprocess(
                    "/api/manage/feeds/batch-delete",
                    "POST",
                    {"ids": [new_alpha["id"], new_beta["id"], gamma_fd["id"]]},
                )
                self.assertEqual(st_del, 200)
                self.assertEqual(res_del["deleted"], 3)
                remaining_urls = {f["url"] for f in res_del["feeds"]}
                self.assertNotIn("https://new-mirror.local/alpha.xml", remaining_urls)
                self.assertNotIn("https://old-mirror.local/gamma.json", remaining_urls)
            finally:
                briefbox_service.EDITION = orig_edition
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service.ALLOW_PRIVATE_NETWORK = orig_allow
                briefbox_service._sync_running = orig_sync

    def test_json_feed_and_fast_startup_mtime_cache(self) -> None:
        sample_jf = json.dumps(
            {
                "version": "https://jsonfeed.org/version/1.1",
                "title": "JSON Intelligence Feed",
                "home_page_url": "https://jf.example.com",
                "items": [
                    {
                        "id": "jf-1",
                        "url": "https://jf.example.com/1",
                        "title": "JSON Item One",
                        "content_html": "<p>Rich JSON body</p>",
                        "date_published": "2026-11-30T09:00:00Z",
                    }
                ],
            }
        ).encode("utf-8")
        ft, site, items = briefbox_service.parse_feed_xml(sample_jf, "https://jf.example.com/feed.json")
        self.assertEqual(ft, "JSON Intelligence Feed")
        self.assertEqual(site, "https://jf.example.com")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "JSON Item One")

        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_mtime = briefbox_service._last_config_mtime
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service.init_db()
                n1 = briefbox_service.sync_config_to_db(force=True)
                self.assertGreater(n1, 0)

                # Simulate cold restart (_last_config_mtime reset to 0.0) without YAML edits
                briefbox_service._last_config_mtime = 0.0
                n_cached = briefbox_service.sync_config_to_db(force=False)
                self.assertEqual(n_cached, n1)
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._last_config_mtime = orig_mtime

    def test_rankings_curated_categories_and_offline_search(self) -> None:
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()
                briefbox_service.ensure_modular_glance_config(cfg_dir)
                briefbox_service.sync_config_to_db(force=True)

                st, res = invoke_handler_inprocess("/api/discover/rankings?category=zh-top")
                self.assertEqual(st, 200)
                self.assertTrue(res["ok"])
                self.assertGreaterEqual(len(res["categories"]), 6)
                items = res["items"]
                self.assertGreater(len(items), 5)
                self.assertEqual(items[0]["rank"], 1)
                self.assertGreaterEqual(items[0]["subscribers"], items[-1]["subscribers"])

                # Mark first ranked feed as subscribed in DB and confirm isSubscribed flips to True
                top_url = items[0]["url"]
                conn = briefbox_service.connect_db()
                try:
                    conn.execute(
                        "INSERT OR REPLACE INTO feeds (id, url, title, category, category_slug, active) VALUES (?, ?, ?, ?, ?, 1)",
                        (briefbox_service.short_hash(top_url), top_url, items[0]["title"], "Tech", "tech"),
                    )
                    conn.commit()
                finally:
                    conn.close()

                st2, res2 = invoke_handler_inprocess("/api/discover/rankings?category=zh-top")
                self.assertEqual(st2, 200)
                self.assertTrue(res2["items"][0]["isSubscribed"])

                # Offline fallback search across curated rankings when external network is unavailable
                st_q, res_q = invoke_handler_inprocess("/api/discover/rankings?q=openai")
                self.assertEqual(st_q, 200)
                self.assertGreaterEqual(len(res_q["items"]), 1)
                self.assertTrue(any("openai" in it["url"].lower() or "openai" in it["title"].lower() for it in res_q["items"]))
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_html_feed_autodiscovery_and_platform_rules(self) -> None:
        html_doc = (
            b"<!DOCTYPE html><html><head><title>Indie Blog</title>"
            b'<link rel="alternate" type="application/rss+xml" title="Indie RSS" href="/rss.xml">'
            b'<link rel="alternate" type="application/feed+json" title="Indie JSON" href="https://indie.example.com/feed.json">'
            b"</head><body><p>Hello</p></body></html>"
        )
        title, cands = briefbox_service.discover_feeds_from_html_bytes(html_doc, "https://indie.example.com/posts/1")
        self.assertEqual(title, "Indie Blog")
        urls = [c["url"] for c in cands]
        self.assertIn("https://indie.example.com/rss.xml", urls)
        self.assertIn("https://indie.example.com/feed.json", urls)

        _, gh_cands = briefbox_service.discover_feeds_from_html_bytes(
            b"<html><head><title>tauri-apps/tauri</title></head></html>",
            "https://github.com/tauri-apps/tauri",
        )
        gh_urls = [c["url"] for c in gh_cands]
        self.assertIn("https://github.com/tauri-apps/tauri/releases.atom", gh_urls)
        self.assertIn("https://github.com/tauri-apps/tauri/commits.atom", gh_urls)

    def test_wechat_dual_channel_config_ssrf_extractor_and_media_proxy(self) -> None:
        is_wx, fakeid, canon = briefbox_service.normalize_wechat_mp_feed_url("wechat-mp://MzA4MjEyNTA5Mw==")
        self.assertTrue(is_wx)
        self.assertEqual(fakeid, "MzA4MjEyNTA5Mw==")
        self.assertEqual(canon, "https://mp.weixin.qq.com/mp/profile_ext?action=home&fakeid=MzA4MjEyNTA5Mw%3D%3D")
        is_wx2, fakeid2, _ = briefbox_service.normalize_wechat_mp_feed_url(canon)
        self.assertTrue(is_wx2)
        self.assertEqual(fakeid2, "MzA4MjEyNTA5Mw==")

        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_allow = briefbox_service.ALLOW_PRIVATE_NETWORK
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service.ALLOW_PRIVATE_NETWORK = False
                briefbox_service._sync_running = True
                briefbox_service.init_db()

                st_save, res_save = invoke_handler_inprocess(
                    "/api/wechat/config",
                    "POST",
                    {
                        "mpToken": "987654321",
                        "mpCookie": "slave_sid=secret_cookie_val; slave_user=gh_test",
                        "bridgeUrl": "http://192.168.50.10:4000",
                        "bridgeAuthCode": "secret123",
                        "minSyncIntervalMin": 60,
                        "verify": False,
                    },
                )
                self.assertEqual(st_save, 200)
                wx_pub = res_save["wechat"]
                self.assertTrue(wx_pub["hasMpAuth"])
                self.assertEqual(wx_pub["bridgeUrl"], "http://192.168.50.10:4000")
                # Must never leak raw cookie or auth code in public status
                self.assertNotIn("secret_cookie_val", json.dumps(wx_pub))
                self.assertNotIn("secret123", json.dumps(wx_pub))

                # User-configured bridge host:port is dynamically allowed through SSRF check,
                # whereas any other private IP remains strictly blocked!
                briefbox_service.check_url_ssrf_safe("http://192.168.50.10:4000/feeds/MP_WXS_123.atom", "zh")
                with self.assertRaises(ValueError):
                    briefbox_service.check_url_ssrf_safe("http://192.168.50.99:4000/feeds/MP_WXS_123.atom", "zh")
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service.ALLOW_PRIVATE_NETWORK = orig_allow
                briefbox_service._sync_running = orig_sync
                briefbox_service._refresh_trusted_bridge_cache("")

        # WeChat #js_content extraction with data-src lazy image and QR noise removal
        wx_article_html = (
            '<html><body><div id="js_pc_qr_code"><p>Scan QR</p></div>'
            '<div id="js_content" class="rich_media_content">'
            "<p>" + ("深度技术长文内容段落。" * 25) + "</p>"
            '<img data-src="https://mmbiz.qpic.cn/mmbiz_png/abc123/640?wx_fmt=png" alt="cover">'
            "</div></body></html>"
        )
        extractor = briefbox_service._ReadableExtractor("https://mp.weixin.qq.com/s/test")
        extractor.feed(wx_article_html)
        extracted = extractor.result()
        self.assertIn("https://mmbiz.qpic.cn/mmbiz_png/abc123/640?wx_fmt=png", extracted)
        self.assertNotIn("Scan QR", extracted)

        # Strict domain whitelist on media proxy
        with self.assertRaises(PermissionError):
            briefbox_service.fetch_wechat_media_proxy("https://evil.example.com/probe.png")
        with self.assertRaises(ValueError):
            briefbox_service.fetch_wechat_media_proxy("file:///etc/passwd")

    def test_ai_config_llm_json_external_magpie_takeover_and_masking(self) -> None:
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()

                st_save, res_save = invoke_handler_inprocess(
                    "/api/ai/config",
                    "POST",
                    {
                        "provider": "deepseek",
                        "baseUrl": "https://api.deepseek.com/v1",
                        "apiKey": "sk-super-secret-deepseek-9988",
                        "model": "deepseek-chat",
                        "fastModel": "deepseek-chat",
                        "maxInputChars": 3200,
                        "filterEnabled": True,
                        "blockKeywords": "抽奖, 广告",
                        "boostKeywords": "Rust, SQLite",
                    },
                )
                self.assertEqual(st_save, 200)
                ai_pub = res_save["ai"]
                self.assertEqual(ai_pub["provider"], "deepseek")
                self.assertTrue(ai_pub["hasApiKey"])
                self.assertNotIn("sk-super-secret-deepseek-9988", json.dumps(ai_pub))
                self.assertTrue(os.path.isfile(os.path.join(cfg_dir, "llm.json")))

                # Simulate external atomic config takeover by yetone/magpie editing config/llm.json
                llm_json_path = os.path.join(cfg_dir, "llm.json")
                time.sleep(0.02)
                with open(llm_json_path, "w", encoding="utf-8") as f:
                    json.dump(
                        {
                            "provider": "magpie",
                            "protocol": "openai",
                            "baseUrl": "http://127.0.0.1:3425/v1",
                            "apiKey": "magpie",
                            "model": "claude-haiku-4-5",
                        },
                        f,
                    )
                os.utime(llm_json_path, (time.time() + 5, time.time() + 5))

                st_get, res_get = invoke_handler_inprocess("/api/ai/config")
                self.assertEqual(st_get, 200)
                self.assertEqual(res_get["ai"]["provider"], "magpie")
                self.assertEqual(res_get["ai"]["baseUrl"], "http://127.0.0.1:3425/v1")
                self.assertEqual(res_get["ai"]["model"], "claude-haiku-4-5")
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_token_frugal_dehydration_ai_summary_translate_filter_and_cache(self) -> None:
        noisy_html = (
            "<html><head><style>.x{color:red}</style><script>alert(1)</script></head>"
            '<body><div class="wrapper" data-track="123456"><p>Paragraph One about Rust memory safety.</p>'
            "<p>" + ("Long body paragraph with engineering substance. " * 120) + "</p></div></body></html>"
        )
        dehydrated = ai_notes_core.dehydrate_html_for_llm(noisy_html, max_chars=1200)
        self.assertNotIn("<div", dehydrated)
        self.assertNotIn("alert(1)", dehydrated)
        self.assertLessEqual(len(dehydrated), 1250)
        self.assertIn("Paragraph One about Rust", dehydrated)

        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running
        orig_caller = ai_notes_core.call_llm_chat

        calls: list[tuple[str, str]] = []

        def fake_llm_chat(cfg, sys_p, user_p, **kwargs):
            calls.append((sys_p, user_p))
            if "tldr" in sys_p:
                return (
                    json.dumps(
                        {
                            "tldr": "SQLite 缓存与 HTML 脱水可节省 85% Token。",
                            "bullets": ["剥离 HTML 噪音标签", "按内容哈希永久缓存", "双模型分流过滤"],
                            "tags": ["AI", "省流"],
                        },
                        ensure_ascii=False,
                    ),
                    "mock-model",
                    420,
                    95,
                )
            if "JSON字符串数组" in sys_p:
                src_arr = json.loads(user_p)
                return (
                    json.dumps([f"[译]{s}" for s in src_arr], ensure_ascii=False),
                    "mock-fast",
                    120,
                    60,
                )
            if "RSS信息降噪过滤器" in sys_p:
                return ('{"top":[0],"fold":[[1,"版本水文"]]}', "mock-fast", 150, 35)
            return ("精准译文与术语解释", "mock-fast", 40, 25)

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                ai_notes_core.call_llm_chat = fake_llm_chat
                briefbox_service.init_db()

                invoke_handler_inprocess(
                    "/api/ai/config",
                    "POST",
                    {
                        "provider": "deepseek",
                        "baseUrl": "https://api.deepseek.com/v1",
                        "apiKey": "sk-test-key",
                        "model": "deepseek-chat",
                        "blockKeywords": "限时特惠",
                        "boostKeywords": "SQLite",
                    },
                )

                eid = "1234567890abcdef"
                conn = briefbox_service.connect_db()
                try:
                    conn.execute(
                        "INSERT INTO feeds (id, url, title, category, category_slug, active) VALUES ('f1', 'https://ex.com/rss', 'Ex', 'Tech', 'tech', 1)"
                    )
                    conn.execute(
                        "INSERT INTO entries (id, feed_id, title, url, content_html, published_at, created_at) VALUES (?, 'f1', 'Rust & SQLite', 'https://ex.com/1', ?, 1700000000, 1700000000)",
                        (eid, "<p>Deep technical article on SQLite WAL mode.</p>"),
                    )
                    conn.commit()
                finally:
                    conn.close()

                # 1. Summarize: first call invokes LLM, second call hits 0-token SQLite cache
                st1, s1 = invoke_handler_inprocess("/api/ai/summarize", "POST", {"entryId": eid})
                self.assertEqual(st1, 200)
                self.assertFalse(s1["cached"])
                self.assertEqual(len(calls), 1)

                st2, s2 = invoke_handler_inprocess("/api/ai/summarize", "POST", {"entryId": eid})
                self.assertEqual(st2, 200)
                self.assertTrue(s2["cached"])
                self.assertEqual(s2["tokensIn"], 0)
                self.assertEqual(len(calls), 1)

                # 2. Batch title translate with incremental cache hit
                st_tr1, tr1 = invoke_handler_inprocess(
                    "/api/ai/translate",
                    "POST",
                    {"mode": "titles", "items": [{"key": "a", "text": "Hello World"}, {"key": "b", "text": "Rust Guide"}]},
                )
                self.assertEqual(st_tr1, 200)
                self.assertEqual(tr1["translations"]["a"], "[译]Hello World")
                self.assertEqual(len(calls), 2)

                # Calling again with "a" (cached) + "c" (new) only sends ["New Post"] to LLM!
                st_tr2, tr2 = invoke_handler_inprocess(
                    "/api/ai/translate",
                    "POST",
                    {"mode": "titles", "items": [{"key": "a", "text": "Hello World"}, {"key": "c", "text": "New Post"}]},
                )
                self.assertEqual(st_tr2, 200)
                self.assertEqual(tr2["cachedCount"], 1)
                self.assertEqual(json.loads(calls[-1][1]), ["New Post"])

                # 3. 2-Stage AI Filter: local 0-token keywords + micro-batch LLM
                st_flt, flt = invoke_handler_inprocess(
                    "/api/ai/filter",
                    "POST",
                    {
                        "entries": [
                            {"id": "e_promo", "feedTitle": "Ads", "title": "双十二限时特惠大促", "summary": ""},
                            {"id": "e_boost", "feedTitle": "DB", "title": "SQLite Internals", "summary": ""},
                            {"id": "e_ai_top", "feedTitle": "Sys", "title": "Distributed Consensus", "summary": "Raft"},
                            {"id": "e_ai_fold", "feedTitle": "Pkg", "title": "Bump v0.0.2-rc1", "summary": "chore"},
                        ]
                    },
                )
                self.assertEqual(st_flt, 200)
                self.assertEqual(flt["stats"]["localHits"], 2)
                self.assertEqual(flt["stats"]["aiEvaluated"], 2)
                self.assertEqual(flt["verdicts"]["e_promo"]["action"], "fold")
                self.assertEqual(flt["verdicts"]["e_boost"]["action"], "top")
                self.assertEqual(flt["verdicts"]["e_ai_top"]["action"], "top")
                self.assertEqual(flt["verdicts"]["e_ai_fold"]["action"], "fold")
            finally:
                ai_notes_core.call_llm_chat = orig_caller
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_dual_anchor_highlights_notes_crud_undo_and_markdown_export(self) -> None:
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            try:
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()

                eid = "abcdef1234567890"
                conn = briefbox_service.connect_db()
                try:
                    conn.execute(
                        "INSERT INTO feeds (id, url, title, category, category_slug, active) VALUES ('f1', 'https://blog.ex/rss', 'Eng Blog', 'Tech', 'tech', 1)"
                    )
                    conn.execute(
                        "INSERT INTO entries (id, feed_id, title, url, content_html, published_at, created_at) VALUES (?, 'f1', 'W3C Annotations', 'https://blog.ex/w3c', '<p>Prefix context. Durable dual-anchor quote text. Suffix context.</p>', 1700000000, 1700000000)",
                        (eid,),
                    )
                    conn.commit()
                finally:
                    conn.close()

                # Create highlight with note and #tags
                st_c, res_c = invoke_handler_inprocess(
                    "/api/highlights/save",
                    "POST",
                    {
                        "entryId": eid,
                        "exactText": "Durable dual-anchor quote text.",
                        "prefixText": "Prefix context. ",
                        "suffixText": " Suffix context.",
                        "startOffset": 16,
                        "endOffset": 47,
                        "color": "amber",
                        "noteText": "双锚点不怕全文提取与双语切换 #架构 #阅读器",
                    },
                )
                self.assertEqual(st_c, 200)
                hl = res_c["highlight"]
                self.assertEqual(hl["tags"], ["架构", "阅读器"])
                self.assertEqual(res_c["notesCount"], 1)

                # Update color & note text
                st_u, res_u = invoke_handler_inprocess(
                    "/api/highlights/save",
                    "POST",
                    {
                        "id": hl["id"],
                        "entryId": eid,
                        "color": "emerald",
                        "noteText": "更新后的批注 #核心设计",
                    },
                )
                self.assertEqual(st_u, 200)
                self.assertEqual(res_u["highlight"]["color"], "emerald")
                self.assertEqual(res_u["highlight"]["tags"], ["核心设计"])

                # Verify entry detail embeds highlights & scope=notes filters annotated entries
                st_ent, res_ent = invoke_handler_inprocess(f"/api/entries/{eid}")
                self.assertEqual(st_ent, 200)
                self.assertEqual(len(res_ent["entry"]["highlights"]), 1)

                st_list, res_list = invoke_handler_inprocess("/api/entries?scope=notes")
                self.assertEqual(st_list, 200)
                self.assertEqual(len(res_list["entries"]), 1)
                self.assertEqual(res_list["entries"][0]["noteCount"], 1)

                # Markdown export formatting
                md_out = ai_notes_core.export_highlights_markdown(res_ent["entry"]["highlights"])
                self.assertIn("> Durable dual-anchor quote text.", md_out)
                self.assertIn("更新后的批注 #核心设计", md_out)

                # Delete & lossless 5-second Undo restoration
                st_del, res_del = invoke_handler_inprocess("/api/highlights/delete", "POST", {"id": hl["id"]})
                self.assertEqual(st_del, 200)
                self.assertEqual(res_del["deleted"], 1)
                self.assertEqual(res_del["notesCount"], 0)
                restorable_item = res_del["restorable"][0]

                st_undo, res_undo = invoke_handler_inprocess("/api/highlights/save", "POST", restorable_item)
                self.assertEqual(st_undo, 200)
                self.assertEqual(res_undo["notesCount"], 1)
                self.assertEqual(res_undo["highlight"]["id"], hl["id"])
            finally:
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync

    def test_nondestructive_glance_startpage_preservation_and_tab_append(self) -> None:
        orig_edition = briefbox_service.EDITION
        orig_cfg = briefbox_service.CONFIG_DIR
        orig_data = briefbox_service.DATA_DIR
        orig_db = briefbox_service.DB_PATH
        orig_sync = briefbox_service._sync_running

        original_glance_yml = (
            "document:\n"
            "  custom-css-file: /assets/user.css\n"
            "\n"
            "pages:\n"
            "  - name: Startpage\n"
            "    columns:\n"
            "      - size: small\n"
            "        widgets:\n"
            "          - type: clock\n"
            "          - type: weather\n"
            "            location: Shanghai, China\n"
            "      - size: full\n"
            "        widgets:\n"
            "          - type: monitor\n"
            "            sites:\n"
            "              - url: https://nas.example.com\n"
            "                title: Home NAS\n"
            "  - name: Homelab\n"
            "    columns:\n"
            "      - size: full\n"
            "        widgets:\n"
            "          - type: docker-containers\n"
            "\n"
            "theme:\n"
            "  background-color: 240 21 15\n"
        )

        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = os.path.join(tmp, "config")
            data_dir = os.path.join(tmp, "briefbox-data")
            os.makedirs(cfg_dir)
            os.makedirs(data_dir)
            glance_path = os.path.join(cfg_dir, "glance.yml")
            with open(glance_path, "w", encoding="utf-8") as f:
                f.write(original_glance_yml)
            with open(os.path.join(tmp, "docker-compose.yml"), "w", encoding="utf-8") as f:
                f.write(
                    "services:\n"
                    "    glance:\n"
                    "        image: glanceapp/glance:latest\n"
                    "        volumes:\n"
                    "            - ./config:/app/config\n"
                )

            try:
                rc = installer.run_cli(["init", "--dir", tmp])
                self.assertEqual(rc, 0)

                with open(glance_path, encoding="utf-8") as f:
                    patched = f.read()

                # 1. Existing inline Startpage & Homelab dashboards must remain inline in glance.yml
                self.assertIn("- name: Startpage", patched)
                self.assertIn("- name: Homelab", patched)
                self.assertFalse(os.path.exists(os.path.join(cfg_dir, "startpage.yml")))
                self.assertFalse(os.path.exists(os.path.join(cfg_dir, "homelab.yml")))

                # 2. Startpage must stay FIRST under pages:, with reader.yml appended AFTER Homelab and BEFORE theme:
                start_pos = patched.index("- name: Startpage")
                homelab_pos = patched.index("- name: Homelab")
                reader_pos = patched.index("- $include: reader.yml")
                theme_pos = patched.index("theme:")
                self.assertLess(start_pos, homelab_pos)
                self.assertLess(homelab_pos, reader_pos)
                self.assertLess(reader_pos, theme_pos)
                self.assertIn("custom-css-file: /assets/user.css", patched)
                self.assertIn("briefbox.js", patched)

                # 3. Monitor site URLs must NOT be falsely treated as RSS feeds, and non-RSS dashboards must NOT be categories
                briefbox_service.EDITION = "community"
                briefbox_service.CONFIG_DIR = cfg_dir
                briefbox_service.DATA_DIR = data_dir
                briefbox_service.DB_PATH = os.path.join(data_dir, "briefbox.db")
                briefbox_service._sync_running = True
                briefbox_service.init_db()
                briefbox_service.sync_config_to_db(force=True)

                self.assertEqual(briefbox_service.list_category_pages(cfg_dir), [])
                self.assertEqual(briefbox_service.parse_config_feeds(cfg_dir), [])

                # 4. Installing a feed pack or adding a feed inside BriefBox must NOT rewrite glance.yml or add extra Glance tabs
                st_pack, res_pack = invoke_handler_inprocess(
                    "/api/manage/packs/install", "POST", {"packId": "ai-frontier", "mode": "starter"}
                )
                self.assertEqual(st_pack, 200)
                self.assertGreaterEqual(res_pack["added"], 2)

                with open(glance_path, encoding="utf-8") as f:
                    after_pack_glance = f.read()
                self.assertEqual(after_pack_glance, patched)
                self.assertNotIn("ai-frontier.yml", after_pack_glance)

                # 5. Uninstall restores original glance.yml byte-for-byte
                rc_un = installer.run_cli(["uninstall", "--dir", tmp])
                self.assertEqual(rc_un, 0)
                with open(glance_path, encoding="utf-8") as f:
                    restored = f.read()
                self.assertEqual(restored, original_glance_yml)
            finally:
                briefbox_service.EDITION = orig_edition
                briefbox_service.CONFIG_DIR = orig_cfg
                briefbox_service.DATA_DIR = orig_data
                briefbox_service.DB_PATH = orig_db
                briefbox_service._sync_running = orig_sync


if __name__ == "__main__":
    unittest.main()
