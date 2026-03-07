#!/usr/bin/env bash
# build-backend.sh — Bundle the Python FastAPI backend with PyInstaller.
#
# Output:  dist/uxpilot-backend/  (--onedir mode)
#          The Electron builder then copies this into the .app bundle via
#          extraResources in electron/package.json.
#
# Requirements:
#   pip install pyinstaller litellm uvicorn fastapi httpx python-dotenv
#
# Run from repo root:
#   bash scripts/build-backend.sh

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
DIST_DIR="$REPO_ROOT/dist"

echo "==> Building Python backend (PyInstaller)..."
echo "    backend dir : $BACKEND_DIR"
echo "    output dir  : $DIST_DIR/uxpilot-backend"

cd "$BACKEND_DIR"

# Activate venv if present
if [ -f "$BACKEND_DIR/venv/bin/activate" ]; then
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/venv/bin/activate"
elif [ -f "$REPO_ROOT/venv/bin/activate" ]; then
  # shellcheck disable=SC1091
  source "$REPO_ROOT/venv/bin/activate"
fi

# ── Pre-download tiktoken BPE encoding files ─────────────────────────────────
# litellm's default_encoding.py overwrites TIKTOKEN_CACHE_DIR with its own
# litellm_core_utils/tokenizers/ directory (via CUSTOM_TIKTOKEN_CACHE_DIR).
# In a frozen binary, importlib.resources cannot resolve the litellm package
# path, so main.py sets CUSTOM_TIKTOKEN_CACHE_DIR to the correct sys._MEIPASS
# subdirectory.  We pre-download all tiktoken BPE files here and copy them
# into litellm's tokenizers/ source dir so they get picked up by
# --collect-data litellm automatically.
echo "==> Pre-downloading tiktoken encoding files..."
export BACKEND_DIR
LITELLM_TOKENIZERS_DIR="$BACKEND_DIR/venv/lib/python3.13/site-packages/litellm/litellm_core_utils/tokenizers"
python - <<'PYEOF'
import hashlib, os, shutil, urllib.request

backend_dir = os.environ["BACKEND_DIR"]
tokenizers_dir = os.path.join(
    backend_dir,
    "venv/lib/python3.13/site-packages/litellm/litellm_core_utils/tokenizers",
)
os.makedirs(tokenizers_dir, exist_ok=True)

urls = [
    "https://openaipublic.blob.core.windows.net/encodings/cl100k_base.tiktoken",
    "https://openaipublic.blob.core.windows.net/encodings/o200k_base.tiktoken",
    "https://openaipublic.blob.core.windows.net/encodings/r50k_base.tiktoken",
    "https://openaipublic.blob.core.windows.net/encodings/p50k_base.tiktoken",
    "https://openaipublic.blob.core.windows.net/gpt-2/encodings/main/vocab.bpe",
    "https://openaipublic.blob.core.windows.net/gpt-2/encodings/main/encoder.json",
]

for url in urls:
    key = hashlib.sha1(url.encode()).hexdigest()
    dest = os.path.join(tokenizers_dir, key)
    if os.path.exists(dest):
        print(f"    already present: {url.split('/')[-1]}")
        continue
    print(f"    downloading: {url.split('/')[-1]} ...", flush=True)
    urllib.request.urlretrieve(url, dest)
    print(f"    done ({os.path.getsize(dest):,} bytes)", flush=True)

print("    tiktoken files ready.")
PYEOF

# Path separator: colon on Unix/macOS, semicolon on Windows
SEP=":"

pyinstaller \
  --name uxpilot-backend \
  --onedir \
  --noconfirm \
  --distpath "$DIST_DIR" \
  --workpath "$REPO_ROOT/build/pyinstaller-work" \
  --specpath "$REPO_ROOT/build" \
  \
  `# ── Local packages ────────────────────────────────────────────────────────` \
  `# PyInstaller does not auto-discover local (non-installed) packages.       ` \
  `# --add-data copies them into _internal/ and --hidden-import ensures they  ` \
  `# are importable at runtime.                                                ` \
  --add-data "$BACKEND_DIR/agent${SEP}agent" \
  --add-data "$BACKEND_DIR/models${SEP}models" \
  --add-data "$BACKEND_DIR/tools${SEP}tools" \
  --add-data "$BACKEND_DIR/vectordb${SEP}vectordb" \
  --add-data "$BACKEND_DIR/config.py${SEP}." \
  \
  --hidden-import agent \
  --hidden-import agent.uxiiimon \
  --hidden-import models \
  --hidden-import models.schemas \
  --hidden-import tools \
  --hidden-import tools.ux_tools \
  --hidden-import vectordb \
  --hidden-import vectordb.store \
  --hidden-import config \
  \
  `# ── typing_extensions (single-file module, not a package — needs --add-data)` \
  --add-data "$BACKEND_DIR/venv/lib/python3.13/site-packages/typing_extensions.py${SEP}." \
  \
  `# ── pydantic family — collect ALL as filesystem dirs to avoid .pyz conflicts` \
  --collect-all annotated_types \
  --collect-all typing_inspection \
  --collect-all pydantic \
  --collect-all pydantic_core \
  --collect-all pydantic_settings \
  --collect-all dotenv \
  \
  `# ── httpx (used by ollama model fetching) ───────────────────────────────────` \
  --collect-all httpx \
  \
  `# ── pyarrow + lancedb (heavy C-extensions, must be fully on filesystem) ─────` \
  --collect-all pyarrow \
  --collect-all lancedb \
  \
  `# ── tiktoken — plugin-based encoding registry (importlib.metadata) ──────` \
  `# tiktoken 0.12+ discovers encodings via entry_points(group="tiktoken_ext").` \
  `# --copy-metadata bundles the dist-info so entry_points() works in frozen builds.` \
  `# --hidden-import ensures the plugin modules are actually importable.            ` \
  --copy-metadata tiktoken \
  --hidden-import tiktoken_ext \
  --hidden-import tiktoken_ext.openai_public \
  \
  `# ── litellm ───────────────────────────────────────────────────────────────` \
  --collect-data litellm \
  --hidden-import litellm \
  --hidden-import litellm.main \
  --hidden-import litellm.utils \
  \
  `# ── Size-optimisation: exclude unnecessary torch submodules ────────────` \
  --exclude-module torch.testing \
  --exclude-module torch._inductor \
  --exclude-module torch.distributed \
  --exclude-module torch.utils.tensorboard \
  --exclude-module torch.ao \
  --exclude-module torch.onnx \
  --exclude-module torch.backends.cudnn \
  --exclude-module torch.backends.cuda \
  --exclude-module torch.cuda \
  \
  `# ── Size-optimisation: exclude unused scipy / sklearn sub-packages ─────` \
  --exclude-module scipy.io \
  --exclude-module scipy.integrate \
  --exclude-module scipy.interpolate \
  --exclude-module scipy.signal \
  --exclude-module scipy.ndimage \
  --exclude-module scipy.odr \
  --exclude-module sklearn.datasets \
  --exclude-module sklearn.ensemble \
  --exclude-module sklearn.linear_model \
  --exclude-module sklearn.tree \
  --exclude-module sklearn.svm \
  --exclude-module sklearn.neural_network \
  \
  `# ── uvicorn (uses string-based plugin loading) ────────────────────────────` \
  --hidden-import uvicorn.lifespan.on \
  --hidden-import uvicorn.lifespan.off \
  --hidden-import uvicorn.protocols.http.auto \
  --hidden-import uvicorn.protocols.http.h11_impl \
  --hidden-import uvicorn.protocols.http.httptools_impl \
  --hidden-import uvicorn.protocols.websockets.auto \
  --hidden-import uvicorn.protocols.websockets.websockets_impl \
  --hidden-import uvicorn.protocols.websockets.wsproto_impl \
  --hidden-import uvicorn.logging \
  --hidden-import uvicorn.loops.auto \
  --hidden-import uvicorn.loops.asyncio \
  --hidden-import uvicorn.loops.uvloop \
  \
  `# ── FastAPI / starlette internals ────────────────────────────────────────` \
  --hidden-import starlette.routing \
  --hidden-import starlette.middleware \
  --hidden-import starlette.middleware.cors \
  \
  main.py

# ── Post-build: strip native libraries & remove bloat ────────────────────────
echo ""
echo "==> Stripping debug symbols from native libraries..."
BUNDLE_DIR="$DIST_DIR/uxpilot-backend/_internal"
find "$BUNDLE_DIR" \( -name '*.dylib' -o -name '*.so' \) -exec strip -x {} + 2>/dev/null || true

echo "==> Removing unnecessary files from bundle..."
# Remove test directories
find "$BUNDLE_DIR" -type d -name 'tests' -exec rm -rf {} + 2>/dev/null || true
find "$BUNDLE_DIR" -type d -name 'test' -exec rm -rf {} + 2>/dev/null || true
# Remove __pycache__ (bytecode is in the .pyz archive already)
find "$BUNDLE_DIR" -type d -name '__pycache__' -exec rm -rf {} + 2>/dev/null || true
# Remove pyarrow Flight libraries (not used by lancedb).
# NOTE: Do NOT remove libarrow_substrait — pyarrow's lib.cpython-*.so links
# against it at load time and will fail with ImportError if it is missing.
rm -f "$BUNDLE_DIR"/pyarrow/libarrow_flight*.dylib 2>/dev/null || true
# Remove torch inductor/distributed leftovers (dirs may have been excluded from
# analysis but PyInstaller still copies some files via collect hooks)
rm -rf "$BUNDLE_DIR/torch/testing" "$BUNDLE_DIR/torch/_inductor" \
       "$BUNDLE_DIR/torch/distributed" "$BUNDLE_DIR/torch/ao" \
       "$BUNDLE_DIR/torch/onnx" "$BUNDLE_DIR/torch/utils/tensorboard" \
       2>/dev/null || true
# Remove .dist-info dirs (metadata no longer needed at runtime, except tiktoken)
find "$BUNDLE_DIR" -maxdepth 1 -type d -name '*.dist-info' ! -name 'tiktoken*' -exec rm -rf {} + 2>/dev/null || true

BEFORE_STRIP=$(du -sm "$DIST_DIR/uxpilot-backend" | cut -f1)
echo "    Bundle size after cleanup: ${BEFORE_STRIP} MB"

echo ""
echo "==> Verifying bundle contents..."
if [ -x "$DIST_DIR/uxpilot-backend/uxpilot-backend" ]; then
  echo "    ✓ Binary found: $DIST_DIR/uxpilot-backend/uxpilot-backend"
else
  echo "    ✗ Binary NOT found — build may have failed"
  exit 1
fi

for pkg in agent models tools vectordb; do
  if [ -d "$DIST_DIR/uxpilot-backend/_internal/$pkg" ]; then
    echo "    ✓ Local package bundled: $pkg/"
  else
    echo "    ✗ Missing local package: $pkg/  <── build will fail at runtime"
  fi
done

TOKENIZERS_DIR="$DIST_DIR/uxpilot-backend/_internal/litellm/litellm_core_utils/tokenizers"
EXPECTED_KEYS=(
  "9b5ad71b2ce5302211f9c61530b329a4922fc6a4"
  "fb374d419588a4632f3f557e76b4b70aebbca790"
  "0ea1e91bbb3a60f729a8dc8f777fd2fc07cd8df4"
  "ec7223a39ce59f226a68acc30dc1af2788490e15"
  "6d1cbeee0f20b3d9449abfede4726ed8212e3aee"
  "6c7ea1a7e38e3a7f062df639a5b80947f075ffe6"
)
all_ok=true
for key in "${EXPECTED_KEYS[@]}"; do
  if [ -f "$TOKENIZERS_DIR/$key" ]; then
    echo "    ✓ tiktoken file bundled: $key"
  else
    echo "    ✗ Missing tiktoken file: $key  <── encoding will fail at runtime"
    all_ok=false
  fi
done
if [ "$all_ok" = false ]; then
  echo "    ERROR: tiktoken files missing from bundle — aborting"
  exit 1
fi

echo ""
echo "==> Ad-hoc signing all Mach-O binaries (required for macOS/Apple Silicon)..."
SIGN_COUNT=0
while IFS= read -r -d '' macho_file; do
  codesign --force --sign - "$macho_file" 2>/dev/null && SIGN_COUNT=$((SIGN_COUNT + 1))
done < <(find "$DIST_DIR/uxpilot-backend" -type f \( -name '*.dylib' -o -name '*.so' -o -perm +111 \) -print0 2>/dev/null | while IFS= read -r -d '' f; do file "$f" | grep -q 'Mach-O' && printf '%s\0' "$f"; done)
echo "    Signed $SIGN_COUNT Mach-O files"

echo ""
echo "==> Backend build complete: $DIST_DIR/uxpilot-backend/"
