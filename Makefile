# UX Pilot — top-level build pipeline
# ─────────────────────────────────────────────────────────────────────────────
# Targets:
#   make dev           — run frontend + backend in development mode (parallel)
#   make build         — full production build (frontend static export + PyInstaller)
#   make dist          — package into a macOS .dmg via electron-builder
#   make install       — install all JS and Python dependencies
#   make clean         — remove all build artefacts

.PHONY: dev build dist install install-js install-py \
        build-frontend build-backend package clean clean-all icon

# ── Paths ─────────────────────────────────────────────────────────────────────
REPO_ROOT  := $(dir $(realpath $(lastword $(MAKEFILE_LIST))))
FRONTEND   := $(REPO_ROOT)frontend
BACKEND    := $(REPO_ROOT)backend
ELECTRON   := $(REPO_ROOT)electron
SCRIPTS    := $(REPO_ROOT)scripts
DIST       := $(REPO_ROOT)dist
VENV       := $(BACKEND)/venv

# ── Dev ───────────────────────────────────────────────────────────────────────
dev:
	@echo "Starting backend and frontend in development mode..."
	@PYTHON=$$([ -f $(VENV)/bin/python ] && echo "$(VENV)/bin/python" || echo "python3"); \
	trap 'kill %1 %2 2>/dev/null; exit' INT; \
	  (cd $(BACKEND) && $$PYTHON main.py --port 8000) & \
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
	@echo "==> Creating Python virtual environment (if not exists)..."
	[ -d $(VENV) ] || python3 -m venv $(VENV)
	@echo "==> Installing backend dependencies..."
	$(VENV)/bin/pip install --upgrade pip -q
	$(VENV)/bin/pip install -r $(BACKEND)/requirements.txt
	@echo "==> Installing PyInstaller (build tool)..."
	$(VENV)/bin/pip install pyinstaller -q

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

# ── Icon ──────────────────────────────────────────────────────────────────────
icon:
	@echo "==> Generating placeholder icon.icns (replace electron/resources/icon.png for production)..."
	bash $(SCRIPTS)/make-icon.sh

# ── Package ───────────────────────────────────────────────────────────────────
dist: build package

package:
	@echo "==> Packaging Electron app with electron-builder..."
	cd $(ELECTRON) && CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist
	@echo "    Output: $(ELECTRON)/dist/"

# ── Clean ─────────────────────────────────────────────────────────────────────
clean:
	@echo "==> Cleaning build artefacts..."
	rm -rf $(FRONTEND)/out $(FRONTEND)/.next
	rm -rf $(DIST) $(REPO_ROOT)build
	rm -rf $(ELECTRON)/dist $(ELECTRON)/node_modules
	@echo "    Done."

clean-all: clean
	@echo "==> Removing virtual environment..."
	rm -rf $(VENV)
	@echo "    Done."
