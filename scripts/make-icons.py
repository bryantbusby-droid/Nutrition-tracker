#!/usr/bin/env python3
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
ROOT.mkdir(parents=True, exist_ok=True)


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    def pixel(x: int, y: int) -> bytes:
        nx = (x + 0.5) / size
        ny = (y + 0.5) / size
        # rounded square background
        r = 0.22
        dx = min(nx, 1 - nx)
        dy = min(ny, 1 - ny)
        inside = dx >= r or dy >= r or (dx - r) ** 2 + (dy - r) ** 2 <= r ** 2
        if not inside:
            return b"\x00\x00\x00\x00"
        # navy background
        pr, pg, pb = 27, 54, 93
        # emerald circle
        cx, cy, rad = 0.50, 0.54, 0.26
        if (nx - cx) ** 2 + (ny - cy) ** 2 <= rad ** 2:
            pr, pg, pb = 15, 159, 110
        # leaf
        lx, ly = nx - 0.50, ny - 0.46
        leaf = (lx * lx) / 0.018 + ((ly + 0.02) ** 2) / 0.055 <= 1 and ny < 0.62
        if leaf:
            pr, pg, pb = 236, 253, 245
        return bytes((pr, pg, pb, 255))

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixel(x, y))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


write_png(ROOT / "icon-192.png", 192)
write_png(ROOT / "icon-512.png", 512)
write_png(ROOT / "apple-touch-icon.png", 180)
print("wrote icons")
