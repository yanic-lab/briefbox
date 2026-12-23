#!/usr/bin/env python3
"""Generate anti-aliased RGBA BriefBox icons (.png, .ico, .icns) using pure Python stdlib.

Uses exact analytical Signed Distance Fields (SDF) for concentric rounded rectangles
combined with adaptive 6x6 sub-pixel supersampling and premultiplied-alpha compositing,
eliminating jagged stair-stepping on both outer and inner border curves.
"""
from __future__ import annotations

import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS_DIR = os.path.join(ROOT, "desktop", "src-tauri", "icons")
EXT_ICONS_DIR = os.path.join(ROOT, "browser-extension", "icons")

# Shape tuple: (cx, cy, hx, hy, radius, r_f, g_f, b_f, x0, y0, x1, y1)
Shape = tuple[float, float, float, float, float, float, float, float, float, float, float, float]


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def _make_rrect(x0: float, y0: float, x1: float, y1: float, r: float, rgb: tuple[int, int, int]) -> Shape:
    w = max(0.0, x1 - x0)
    h = max(0.0, y1 - y0)
    rc = max(0.0, min(r, w * 0.5, h * 0.5))
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    hx = w * 0.5 - rc
    hy = h * 0.5 - rc
    return (cx, cy, hx, hy, rc, rgb[0] / 255.0, rgb[1] / 255.0, rgb[2] / 255.0, x0, y0, x1, y1)


def _rrect_sdf(px: float, py: float, s: Shape) -> float:
    qx = abs(px - s[0]) - s[2]
    qy = abs(py - s[1]) - s[3]
    if qx > 0.0 and qy > 0.0:
        outside = math.hypot(qx, qy)
    elif qx > 0.0:
        outside = qx
    elif qy > 0.0:
        outside = qy
    else:
        outside = 0.0
    inside = min(qx if qx > qy else qy, 0.0)
    return outside + inside - s[4]


def _build_scene_layers(size: int, pad_ratio: float = 0.0625) -> list[Shape]:
    """Construct concentric 3-pane BriefBox emblem layers aligned to pixel boundaries."""
    pad = float(max(1, round(size * pad_ratio))) if size >= 24 else size * 0.05
    x0, y0 = pad, pad
    x1, y1 = size - pad, size - pad
    box_w = x1 - x0

    if size >= 32:
        bw = float(max(2, round(box_w * 0.05)))
    elif size >= 24:
        bw = 1.5
    else:
        bw = 1.15

    r_outer = float(round(box_w * 0.25)) if size >= 32 else box_w * 0.25
    r_inner = max(0.8, r_outer - bw)

    c_border = (46, 196, 182)   # #2EC4B6
    c_bg = (15, 22, 30)         # #0F161E
    c_pane1 = (24, 38, 50)      # #182632
    c_pane2 = (30, 46, 60)      # #1E2E3C
    c_pane3 = (20, 31, 41)      # #141F29
    c_accent = (56, 217, 192)   # #38D9C0
    c_hi = (232, 241, 248)      # #E8F1F8
    c_dim = (118, 145, 168)     # #7691A8

    layers: list[Shape] = [
        _make_rrect(x0, y0, x1, y1, r_outer, c_border),
        _make_rrect(x0 + bw, y0 + bw, x1 - bw, y1 - bw, r_inner, c_bg),
    ]

    # Map inner 3-pane coordinates inside the 60x60 emblem frame (from [2..62] of 64x64 logo.svg)
    def mx(u: float) -> float:
        return x0 + ((u - 2.0) / 60.0) * box_w

    def ms(u: float) -> float:
        return (u / 60.0) * box_w

    r_pane = ms(2.2)
    r_bar = ms(1.0)
    r_bar_sm = ms(0.85)

    # Pane 1 + 3 bars
    layers.append(_make_rrect(mx(11.0), mx(14.0), mx(21.0), mx(50.0), r_pane, c_pane1))
    layers.append(_make_rrect(mx(13.0), mx(19.0), mx(19.0), mx(22.5), r_bar, c_accent))
    layers.append(_make_rrect(mx(13.0), mx(26.5), mx(19.0), mx(29.5), r_bar, c_dim))
    layers.append(_make_rrect(mx(13.0), mx(33.5), mx(19.0), mx(36.5), r_bar, c_dim))

    # Pane 2 + 3 bars
    layers.append(_make_rrect(mx(23.0), mx(14.0), mx(36.0), mx(50.0), r_pane, c_pane2))
    layers.append(_make_rrect(mx(25.2), mx(19.0), mx(33.8), mx(23.5), r_bar, c_accent))
    layers.append(_make_rrect(mx(25.2), mx(27.0), mx(33.8), mx(30.5), r_bar, c_hi))
    layers.append(_make_rrect(mx(25.2), mx(34.0), mx(33.8), mx(37.5), r_bar, c_hi))

    # Pane 3 + 4 bars
    layers.append(_make_rrect(mx(38.0), mx(14.0), mx(53.0), mx(50.0), r_pane, c_pane3))
    layers.append(_make_rrect(mx(40.5), mx(19.0), mx(50.5), mx(23.0), r_bar, c_hi))
    if size >= 20:
        layers.append(_make_rrect(mx(40.5), mx(26.5), mx(50.5), mx(29.1), r_bar_sm, c_dim))
        layers.append(_make_rrect(mx(40.5), mx(31.5), mx(50.5), mx(34.1), r_bar_sm, c_dim))
        layers.append(_make_rrect(mx(40.5), mx(36.5), mx(50.5), mx(39.1), r_bar_sm, c_dim))
    else:
        # At 16x16, use two slightly thicker bars in pane 3 so lines remain legible
        layers.append(_make_rrect(mx(40.5), mx(27.0), mx(50.5), mx(30.2), r_bar_sm, c_dim))
        layers.append(_make_rrect(mx(40.5), mx(33.5), mx(50.5), mx(36.7), r_bar_sm, c_dim))

    return layers


def render_briefbox_pixels(size: int, pad_ratio: float = 0.0625) -> list[list[tuple[int, int, int, int]]]:
    """Render BriefBox emblem with analytical SDF + adaptive 6x6 supersampling."""
    layers = _build_scene_layers(size, pad_ratio=pad_ratio)
    outer = layers[0]
    inner_bg = layers[1]
    detail_layers = layers[2:]

    sub_n = 6
    sub_offsets = [(i + 0.5) / sub_n for i in range(sub_n)]
    inv_samples = 1.0 / (sub_n * sub_n)
    # Smooth sub-sample SDF ramp matching sub-pixel spacing (1 / sub_n)
    ramp_inv = float(sub_n)

    grid: list[list[tuple[int, int, int, int]]] = []
    margin = 1.35

    for y in range(size):
        fy = y + 0.5
        if fy < outer[9] - margin or fy > outer[11] + margin:
            grid.append([(0, 0, 0, 0)] * size)
            continue

        # Pre-filter detail layers overlapping this scanline
        active_details = [
            s for s in detail_layers if (s[9] - margin <= fy <= s[11] + margin)
        ]

        row_pixels: list[tuple[int, int, int, int]] = []
        for x in range(size):
            fx = x + 0.5
            if fx < outer[8] - margin or fx > outer[10] + margin:
                row_pixels.append((0, 0, 0, 0))
                continue

            d_out = _rrect_sdf(fx, fy, outer)
            if d_out >= 1.15:
                row_pixels.append((0, 0, 0, 0))
                continue

            d_in = _rrect_sdf(fx, fy, inner_bg)

            # Fast path for solid border interior far from outer & inner edges
            if d_out <= -1.15 and d_in >= 1.15:
                row_pixels.append((46, 196, 182, 255))
                continue

            # Gather detail shapes near (fx, fy)
            near_details = [
                s for s in active_details if (s[8] - margin <= fx <= s[10] + margin)
            ]

            # Fast path for solid dark background or solid detail interior
            if d_in <= -1.15:
                needs_ss = False
                top_solid: Shape | None = None
                for s in near_details:
                    ds = _rrect_sdf(fx, fy, s)
                    if abs(ds) < 1.15:
                        needs_ss = True
                        break
                    if ds <= -1.15:
                        top_solid = s
                if not needs_ss:
                    if top_solid is not None:
                        row_pixels.append(
                            (
                                int(round(top_solid[5] * 255.0)),
                                int(round(top_solid[6] * 255.0)),
                                int(round(top_solid[7] * 255.0)),
                                255,
                            )
                        )
                    else:
                        row_pixels.append((15, 22, 30, 255))
                    continue

            # Adaptive 6x6 supersampling with premultiplied-alpha compositing
            acc_r = 0.0
            acc_g = 0.0
            acc_b = 0.0
            acc_a = 0.0
            eval_layers = [outer, inner_bg, *near_details]

            for oy in sub_offsets:
                sy = y + oy
                for ox in sub_offsets:
                    sx = x + ox
                    pr = 0.0
                    pg = 0.0
                    pb = 0.0
                    pa = 0.0
                    for s in eval_layers:
                        d = _rrect_sdf(sx, sy, s)
                        cov = 0.5 - d * ramp_inv
                        if cov <= 0.0:
                            continue
                        if cov >= 1.0:
                            pr = s[5]
                            pg = s[6]
                            pb = s[7]
                            pa = 1.0
                        else:
                            inv = 1.0 - cov
                            pr = s[5] * cov + pr * inv
                            pg = s[6] * cov + pg * inv
                            pb = s[7] * cov + pb * inv
                            pa = cov + pa * inv
                    acc_r += pr
                    acc_g += pg
                    acc_b += pb
                    acc_a += pa

            pa_avg = acc_a * inv_samples
            if pa_avg <= 1.0 / 512.0:
                row_pixels.append((0, 0, 0, 0))
            else:
                pr_avg = acc_r * inv_samples
                pg_avg = acc_g * inv_samples
                pb_avg = acc_b * inv_samples
                a_u8 = max(0, min(255, int(round(pa_avg * 255.0))))
                if a_u8 == 0:
                    row_pixels.append((0, 0, 0, 0))
                else:
                    r_u8 = max(0, min(255, int(round((pr_avg / pa_avg) * 255.0))))
                    g_u8 = max(0, min(255, int(round((pg_avg / pa_avg) * 255.0))))
                    b_u8 = max(0, min(255, int(round((pb_avg / pa_avg) * 255.0))))
                    row_pixels.append((r_u8, g_u8, b_u8, a_u8))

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
    os.makedirs(EXT_ICONS_DIR, exist_ok=True)

    # Desktop icons (use ~9.4% safe inset on >=128px for native macOS Big Sur+ Dock proportions)
    g16 = render_briefbox_pixels(16, pad_ratio=0.05)
    g32 = render_briefbox_pixels(32, pad_ratio=0.0625)
    g48 = render_briefbox_pixels(48, pad_ratio=0.0625)
    g64 = render_briefbox_pixels(64, pad_ratio=0.0625)
    g128 = render_briefbox_pixels(128, pad_ratio=0.086)
    g256 = render_briefbox_pixels(256, pad_ratio=0.086)
    g512 = render_briefbox_pixels(512, pad_ratio=0.086)
    g1024 = render_briefbox_pixels(1024, pad_ratio=0.086)

    png16 = encode_rgba_png(g16)
    png32 = encode_rgba_png(g32)
    png48 = encode_rgba_png(g48)
    png64 = encode_rgba_png(g64)
    png128 = encode_rgba_png(g128)
    png256 = encode_rgba_png(g256)
    png512 = encode_rgba_png(g512)
    png1024 = encode_rgba_png(g1024)

    desktop_files = {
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
                (b"icp4", png16),
                (b"icp5", png32),
                (b"ic11", png32),
                (b"ic12", png64),
                (b"ic07", png128),
                (b"ic13", png256),
                (b"ic08", png256),
                (b"ic14", png512),
                (b"ic09", png512),
                (b"ic10", png1024),
            ]
        ),
    }
    for name, payload in desktop_files.items():
        out = os.path.join(ICONS_DIR, name)
        with open(out, "wb") as f:
            f.write(payload)
        print(f"[OK] Generated {out} ({len(payload)} bytes)")

    # Browser extension icons (tight 4.7% padding so toolbar icon fills 16px/48px/128px slot crisply)
    ext_16 = encode_rgba_png(render_briefbox_pixels(16, pad_ratio=0.03125))
    ext_48 = encode_rgba_png(render_briefbox_pixels(48, pad_ratio=0.04167))
    ext_128 = encode_rgba_png(render_briefbox_pixels(128, pad_ratio=0.046875))
    for name, payload in (("icon16.png", ext_16), ("icon48.png", ext_48), ("icon128.png", ext_128)):
        out = os.path.join(EXT_ICONS_DIR, name)
        with open(out, "wb") as f:
            f.write(payload)
        print(f"[OK] Generated {out} ({len(payload)} bytes)")


if __name__ == "__main__":
    main()
