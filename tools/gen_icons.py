#!/usr/bin/env python3
"""Generate crisp RGBA BriefBox desktop icons (.png, .ico, .icns) using pure Python stdlib."""
from __future__ import annotations

import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS_DIR = os.path.join(ROOT, "desktop", "src-tauri", "icons")


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def render_briefbox_pixels(size: int) -> list[list[tuple[int, int, int, int]]]:
    """Render BriefBox rounded-squircle 3-pane emblem as an RGBA pixel matrix."""
    grid: list[list[tuple[int, int, int, int]]] = []
    radius = size * 0.22
    pad = size * 0.06
    inner_min = pad
    inner_max = size - pad

    bg = (15, 22, 30, 255)
    border = (46, 196, 182, 255)
    pane1 = (24, 38, 50, 255)
    pane2 = (30, 46, 60, 255)
    pane3 = (20, 31, 41, 255)
    accent = (56, 217, 192, 255)
    text_hi = (232, 241, 248, 255)
    text_dim = (118, 145, 168, 255)

    p_top = size * 0.22
    p_bot = size * 0.80
    p_left = size * 0.17
    p_right = size * 0.83
    w_total = p_right - p_left
    c1_end = p_left + w_total * 0.24
    c2_end = p_left + w_total * 0.56
    gap = max(1.0, size * 0.022)

    for y in range(size):
        row_pixels: list[tuple[int, int, int, int]] = []
        fy = y + 0.5
        for x in range(size):
            fx = x + 0.5
            if fx < inner_min or fx > inner_max or fy < inner_min or fy > inner_max:
                row_pixels.append((0, 0, 0, 0))
                continue

            dx = 0.0
            if fx < inner_min + radius:
                dx = (inner_min + radius) - fx
            elif fx > inner_max - radius:
                dx = fx - (inner_max - radius)
            dy = 0.0
            if fy < inner_min + radius:
                dy = (inner_min + radius) - fy
            elif fy > inner_max - radius:
                dy = fy - (inner_max - radius)

            dist = (dx * dx + dy * dy) ** 0.5
            if dist > radius:
                row_pixels.append((0, 0, 0, 0))
                continue

            px = bg
            edge_dist = min(
                fx - inner_min,
                inner_max - fx,
                fy - inner_min,
                inner_max - fy,
                (radius - dist) if (dx > 0 and dy > 0) else 999.0,
            )
            if edge_dist < max(1.2, size * 0.028):
                px = border
            elif p_top <= fy <= p_bot and p_left <= fx <= p_right:
                if fx <= c1_end - gap * 0.5:
                    px = pane1
                    rel_y = (fy - p_top) / (p_bot - p_top)
                    if c1_end - p_left > 4 and (p_left + gap * 1.1 <= fx <= c1_end - gap * 1.4):
                        if 0.16 <= rel_y <= 0.24:
                            px = accent
                        elif 0.36 <= rel_y <= 0.43 or 0.55 <= rel_y <= 0.62:
                            px = text_dim
                elif c1_end + gap * 0.5 <= fx <= c2_end - gap * 0.5:
                    px = pane2
                    rel_y = (fy - p_top) / (p_bot - p_top)
                    if c1_end + gap * 1.5 <= fx <= c2_end - gap * 1.5:
                        if 0.15 <= rel_y <= 0.27:
                            px = accent
                        elif 0.38 <= rel_y <= 0.46 or 0.58 <= rel_y <= 0.66:
                            px = text_hi
                elif fx >= c2_end + gap * 0.5:
                    px = pane3
                    rel_y = (fy - p_top) / (p_bot - p_top)
                    if c2_end + gap * 1.6 <= fx <= p_right - gap * 1.6:
                        if 0.15 <= rel_y <= 0.25:
                            px = text_hi
                        elif 0.35 <= rel_y <= 0.41 or 0.48 <= rel_y <= 0.54 or 0.61 <= rel_y <= 0.67:
                            px = text_dim

            row_pixels.append(px)
        grid.append(row_pixels)
    return grid


def encode_rgba_png(grid: list[list[tuple[int, int, int, int]]]) -> bytes:
    size = len(grid)
    rows = []
    for row_pixels in grid:
        raw_row = bytearray([0])
        for r, g, b, a in row_pixels:
            raw_row.extend((r, g, b, a))
        rows.append(bytes(raw_row))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(b"".join(rows), level=9)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )


def encode_win32_dib_frame(grid: list[list[tuple[int, int, int, int]]]) -> bytes:
    """Encode 32-bit uncompressed BGRA DIB + 1-bit AND mask for Windows rc.exe / WiX / NSIS."""
    size = len(grid)
    xor_buf = bytearray()
    and_row_bytes = ((size + 31) // 32) * 4
    and_buf = bytearray()

    for y in range(size - 1, -1, -1):
        row = grid[y]
        mask_row = bytearray(and_row_bytes)
        for x, (r, g, b, a) in enumerate(row):
            xor_buf.extend((b, g, r, a))
            if a == 0:
                mask_row[x // 8] |= 0x80 >> (x % 8)
        and_buf.extend(mask_row)

    bmi = struct.pack(
        "<IIIHHIIIIII",
        40,  # biSize
        size,  # biWidth
        size * 2,  # biHeight (XOR + AND)
        1,  # biPlanes
        32,  # biBitCount
        0,  # BI_RGB
        len(xor_buf) + len(and_buf),
        0,
        0,
        0,
        0,
    )
    return bmi + bytes(xor_buf) + bytes(and_buf)


def build_ico(frames: list[tuple[int, bytes]]) -> bytes:
    header = struct.pack("<HHH", 0, 1, len(frames))
    offset = 6 + 16 * len(frames)
    entries = []
    blobs = []
    for size, payload in frames:
        dim = 0 if size >= 256 else size
        entries.append(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(payload), offset))
        blobs.append(payload)
        offset += len(payload)
    return header + b"".join(entries) + b"".join(blobs)


def build_icns(chunks_spec: list[tuple[bytes, bytes]]) -> bytes:
    chunks = []
    for ostype, png in chunks_spec:
        chunks.append(ostype + struct.pack(">I", 8 + len(png)) + png)
    body = b"".join(chunks)
    return b"icns" + struct.pack(">I", 8 + len(body)) + body


def main() -> None:
    os.makedirs(ICONS_DIR, exist_ok=True)
    g16 = render_briefbox_pixels(16)
    g32 = render_briefbox_pixels(32)
    g48 = render_briefbox_pixels(48)
    g128 = render_briefbox_pixels(128)
    g256 = render_briefbox_pixels(256)
    g512 = render_briefbox_pixels(512)

    png32 = encode_rgba_png(g32)
    png128 = encode_rgba_png(g128)
    png256 = encode_rgba_png(g256)
    png512 = encode_rgba_png(g512)

    files = {
        "32x32.png": png32,
        "128x128.png": png128,
        "128x128@2x.png": png256,
        "icon.png": png512,
        "icon.ico": build_ico(
            [
                (16, encode_win32_dib_frame(g16)),
                (32, encode_win32_dib_frame(g32)),
                (48, encode_win32_dib_frame(g48)),
                (256, png256),
            ]
        ),
        "icon.icns": build_icns(
            [
                (b"icp5", png32),
                (b"ic07", png128),
                (b"ic08", png256),
                (b"ic09", png512),
            ]
        ),
    }
    for name, payload in files.items():
        out = os.path.join(ICONS_DIR, name)
        with open(out, "wb") as f:
            f.write(payload)
        print(f"[OK] Generated {out} ({len(payload)} bytes)")


if __name__ == "__main__":
    main()
