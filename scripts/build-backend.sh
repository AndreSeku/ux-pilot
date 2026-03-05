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

pyinstaller \
  --name uxpilot-backend \
  --onedir \
  --noconfirm \
  --distpath "$DIST_DIR" \
  --workpath "$REPO_ROOT/build/pyinstaller-work" \
  --specpath "$REPO_ROOT/build" \
  \
  `# litellm ships lots of data files that must be collected` \
  --collect-data litellm \
  \
  `# uvicorn uses string-based import for its loop / http implementations` \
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
  `# FastAPI / starlette internals` \
  --hidden-import starlette.routing \
  --hidden-import starlette.middleware \
  --hidden-import starlette.middleware.cors \
  \
  main.py

echo "==> Backend build complete: $DIST_DIR/uxpilot-backend/"
