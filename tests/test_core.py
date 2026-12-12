from __future__ import annotations

import base64
import gc
import io
import json
import os
import secrets
import sys
import tempfile
import time
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.join(ROOT_DIR, "app")
if APP_DIR not in sys.path:
    sys.path.insert(0, APP_DIR)

import briefbox_service  # noqa: E402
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


if __name__ == "__main__":
    unittest.main()
