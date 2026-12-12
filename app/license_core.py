"""BriefBox Offline Pro License Verification (RSA-2048 SHA-256 PKCS#1 v1.5)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

RSA_E = 65537
RSA_KEY_BYTES = 256  # 2048-bit modulus
SHA256_DIGESTINFO_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")

# RSA-2048 public verification modulus
PUBLIC_N_HEX = (
    "c8e48b2cb870aad6f7b4bbe6b2dcc1bcba25c6068d741370ddde0583ba1fed14837d8a438baafdc25b80d11bf4ea260432ea408e00ae89ad0223a3816102f24a361ee2bb4e87d046e56b768bc9abe3c1a2d702f4d173e0654e9d1d2f44729ab8ba334c9e397c7ffb5d87abf7f6e885680c2d55f1fc5fbc54ee36b3c2c675cc1c7f0f5a0886e543c2bdc78bb26fe952f647e67b2b72cbfc0015d87810e9ea20ce16968fc5d98295ebb500f700d3ab9140c3220754771f7ed019fb652db90a3c2a64ca65da359a5c0c1bb8e92d8b7b0a7585e3363b396aa831568c7548624547a89deccb86b74ca616816f1adb8af59a5a74c53986878db511b5271dc27fc4f89b"
)


def _b64u_decode(s: str) -> bytes:
    pad = "=" * ((4 - len(s) % 4) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def build_pkcs1_v15_em(msg_bytes: bytes) -> bytes:
    digest = hashlib.sha256(msg_bytes).digest()
    t = SHA256_DIGESTINFO_PREFIX + digest
    ps_len = RSA_KEY_BYTES - 3 - len(t)
    return b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t


def verify_license_key(key_str: str) -> tuple[bool, dict | None, str]:
    """Verify a `BBPRO-<payload>.<sig>` license key offline.

    Returns (is_valid, payload_dict_or_None, reason).
    """
    clean = (key_str or "").strip()
    if not clean.startswith("BBPRO-"):
        return False, None, "Invalid license format (must start with BBPRO-)"

    body = clean[len("BBPRO-") :]
    if "." not in body:
        return False, None, "Malformed license key"

    payload_b64, sig_b64 = body.split(".", 1)
    n_hex = PUBLIC_N_HEX.strip()
    if len(n_hex) < 512:
        return False, None, "Public verification key not initialized"

    try:
        pub_n = int(n_hex, 16)
        payload_bytes = _b64u_decode(payload_b64)
        sig_bytes = _b64u_decode(sig_b64)
    except Exception:
        return False, None, "Corrupted base64 encoding in license key"

    if len(sig_bytes) != RSA_KEY_BYTES:
        return False, None, "Invalid signature length"

    sig_int = int.from_bytes(sig_bytes, "big")
    if sig_int <= 1 or sig_int >= pub_n:
        return False, None, "Signature out of range"

    recovered_em = pow(sig_int, RSA_E, pub_n).to_bytes(RSA_KEY_BYTES, "big")
    expected_em = build_pkcs1_v15_em(payload_bytes)
    if not hmac.compare_digest(recovered_em, expected_em):
        return False, None, "License signature verification failed"

    try:
        payload = json.loads(payload_bytes.decode("utf-8"))
    except Exception:
        return False, None, "Invalid license payload"

    if not isinstance(payload, dict) or payload.get("product") != "briefbox":
        return False, None, "License product mismatch"

    exp = int(payload.get("exp") or 0)
    if exp > 0 and exp < int(time.time()):
        return False, payload, "License has expired"

    return True, payload, "ok"
