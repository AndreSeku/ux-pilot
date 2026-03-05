# UX Pilot — top-level build pipeline
# ─────────────────────────────────────────────────────────────────────────────
# Targets:
#   make dev           — run frontend + backend in development mode (parallel)
#   make build         — full production build (frontend static export + PyInstaller)
#   make dist          — package into a macOS .dmg via electron-builder
#   make install       — install all JS and Python dependencies
#   make clean         — remove all build artefacts

.PHONY: dev build dist install install-js install-py \
        build-frontend build-backend package clean

# ── Paths ─────────────────────────────────────────────────────────────────────
REPO_ROOT  := $(dir $(realpath $(lastword $(MAKEFILE_LIST))))
FRONTEND   := $(REPO_ROOT)frontend
BACKEND    := $(REPO_ROOT)backend
ELECTRON   := $(REPO_ROOT)electron
SCRIPTS    := $(REPO_ROOT)scripts
DIST       := $(REPO_ROOT)dist

# ── Dev ───────────────────────────────────────────────────────────────────────
dev:
	@echo "Starting backend and frontend in development mode..."
	@trap 'kill %1 %2 2>/dev/null; exit' INT; \
	  (cd $(BACKEND) && python3 main.py --port 8000) & \
	  (cd $(FRONTEND) && npm run dev) & \
	  wait

# ── Install ───────────────────────────────────────────────────────────────────
install: install-js install-py

install-js:
	@echo "==> Installing frontend dependencies..."
	cd $(FRONTEND) && npm install
	@echo "==> Installing electron dependencies..."
	cd $(ELECTRON) && npm install

install-py:
	@echo "==> Installing backend dependencies..."
	cd $(BACKEND) && pip3 install -r requirements.txt

# ── Build ─────────────────────────────────────────────────────────────────────
build: build-frontend build-backend

build-frontend:
	@echo "==> Building Next.js static export..."
	cd $(FRONTEND) && npm run build
	@echo "    Output: $(FRONTEND)/out/"

build-backend:
	@echo "==> Bundling Python backend with PyInstaller..."
	bash $(SCRIPTS)/build-backend.sh
	@echo "    Output: $(DIST)/uxpilot-backend/"

# ── Package ───────────────────────────────────────────────────────────────────
dist: build package

package:
	@echo "==> Packaging Electron app with electron-builder..."
	cd $(ELECTRON) && npm run dist
	@echo "    Output: $(ELECTRON)/dist/"

# ── Clean ─────────────────────────────────────────────────────────────────────
clean:
	@echo "==> Cleaning build artefacts..."
	rm -rf $(FRONTEND)/out $(FRONTEND)/.next
	rm -rf $(DIST) $(REPO_ROOT)build
	rm -rf $(ELECTRON)/dist $(ELECTRON)/node_modules
	@echo "    Done."
