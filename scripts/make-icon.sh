#!/usr/bin/env bash
# make-icon.sh — Generate electron/resources/icon.icns from a source PNG.
#
# For production: place a 1024×1024 PNG at electron/resources/icon.png
# and re-run `make icon`. The placeholder is a solid blue square.
#
# Requirements: macOS (uses `sips` + `iconutil`, both built-in)
#
# Run via:  make icon  OR  bash scripts/make-icon.sh

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RESOURCES="$REPO_ROOT/electron/resources"
ICONSET="$RESOURCES/icon.iconset"
SOURCE_PNG="$RESOURCES/icon.png"
OUTPUT_ICNS="$RESOURCES/icon.icns"

mkdir -p "$RESOURCES" "$ICONSET"

# ── Step 1: Generate a 1024×1024 source PNG (pure Python stdlib, no PIL) ──────
if [ ! -f "$SOURCE_PNG" ]; then
  echo "    No icon.png found — generating placeholder (blue square)..."
  python3 - "$SOURCE_PNG" <<'PYEOF'
import struct, zlib, sys

def write_png(path, width, height, r, g, b, a=255):
    def chunk(tag, data):
        payload = tag + data
        return (
            struct.pack('>I', len(data))
            + payload
            + struct.pack('>I', zlib.crc32(payload) & 0xFFFFFFFF)
        )

    ihdr = chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    # Filter byte 0 (None) + RGBA pixels per row
    row  = b'\x00' + bytes([r, g, b, a] * width)
    idat = chunk(b'IDAT', zlib.compress(row * height, 9))
    iend = chunk(b'IEND', b'')

    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + ihdr + idat + iend)

# Cornflower-blue placeholder (#1E6EF0)
write_png(sys.argv[1], 1024, 1024, 30, 110, 240)
PYEOF
  echo "    Generated placeholder: $SOURCE_PNG"
else
  echo "    Using existing $SOURCE_PNG"
fi

# ── Step 2: Generate all required iconset sizes via sips ──────────────────────
echo "    Generating icon sizes..."

resize() {
  local SIZE=$1
  local DEST="$ICONSET/$2"
  sips -z "$SIZE" "$SIZE" "$SOURCE_PNG" --out "$DEST" >/dev/null
}

# 1× files
resize 16   "icon_16x16.png"
resize 32   "icon_32x32.png"
resize 128  "icon_128x128.png"
resize 256  "icon_256x256.png"
resize 512  "icon_512x512.png"

# 2× (Retina) files — same pixel dimensions, different logical size
resize 32   "icon_16x16@2x.png"
resize 64   "icon_32x32@2x.png"
resize 256  "icon_128x128@2x.png"
resize 512  "icon_256x256@2x.png"
resize 1024 "icon_512x512@2x.png"

# ── Step 3: Build the .icns ───────────────────────────────────────────────────
iconutil -c icns "$ICONSET" -o "$OUTPUT_ICNS"
echo "==> Icon generated: $OUTPUT_ICNS"
echo "    Replace $SOURCE_PNG with real 1024×1024 artwork and run 'make icon' again for production."

# Clean up intermediate iconset directory
rm -rf "$ICONSET"
