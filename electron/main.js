'use strict'

const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const net = require('net')
const { spawn } = require('child_process')

// ── Globals ──────────────────────────────────────────────────────────────────
let mainWindow = null
let backendProcess = null
let backendPort = null

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Find a free TCP port by briefly opening a server on port 0 and reading the
 * OS-assigned port, then closing the server before returning.
 */
function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

/**
 * Resolve the path to the bundled Python backend binary.
 * In production (packaged app) it lives in resources/uxpilot-backend/.
 * In development it falls back to running via `python main.py` in the
 * backend source directory.
 */
function getBackendPath() {
  if (app.isPackaged) {
    // electron-builder copies extraResources into <app>.app/Contents/Resources.
    // PyInstaller --onedir names the executable after --name, i.e. "uxpilot-backend",
    // so the layout is: Resources/uxpilot-backend/uxpilot-backend  +  _internal/
    const binaryName = process.platform === 'win32' ? 'uxpilot-backend.exe' : 'uxpilot-backend'
    return path.join(process.resourcesPath, 'uxpilot-backend', binaryName)
  }
  // Development: just return the python entrypoint path (we'll run it differently)
  return null
}

/**
 * Start the Python backend as a child process.
 * Returns a Promise that resolves once the backend is accepting connections.
 */
async function startBackend(port) {
  const binaryPath = getBackendPath()

  let proc
  if (binaryPath) {
    console.log(`[main] Spawning backend binary: ${binaryPath}`)
    // Production: run the PyInstaller binary directly
    proc = spawn(binaryPath, ['--port', String(port)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
    })
  } else {
    // Development: run via python in the backend directory
    const backendDir = path.join(__dirname, '..', 'backend')
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3'
    proc = spawn(pythonCmd, ['main.py', '--port', String(port)], {
      cwd: backendDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
    })
  }

  backendProcess = proc

  // Track whether the process has already exited so waitForBackend can bail early
  let processExited = false
  let exitCode = null
  let spawnError = null

  proc.stdout.on('data', (data) => {
    console.log('[backend]', data.toString().trim())
  })
  proc.stderr.on('data', (data) => {
    console.error('[backend:err]', data.toString().trim())
  })
  proc.on('error', (err) => {
    console.error('[backend] spawn error:', err.message)
    spawnError = err
    processExited = true
    backendProcess = null
  })
  proc.on('exit', (code, signal) => {
    console.log(`[backend] exited code=${code} signal=${signal}`)
    processExited = true
    exitCode = code
    backendProcess = null
  })

  // Wait for the backend to accept TCP connections (up to 60 s — PyInstaller
  // bundles with torch/scipy/transformers can take a while on first launch)
  await waitForBackend(port, 60000, () => {
    if (spawnError) throw spawnError
    if (processExited) throw new Error(`Backend process exited prematurely (code=${exitCode})`)
  })
}

/**
 * Poll the backend port until it accepts a TCP connection or the timeout expires.
 * @param {Function} [checkProcessAlive] - Optional callback; if it throws, the wait aborts immediately.
 */
function waitForBackend(port, timeoutMs = 15000, checkProcessAlive) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs
    function attempt() {
      // Bail early if the process has already died
      if (checkProcessAlive) {
        try { checkProcessAlive() } catch (err) { return reject(err) }
      }
      const sock = net.createConnection({ port, host: '127.0.0.1' })
      sock.on('connect', () => {
        sock.destroy()
        resolve()
      })
      sock.on('error', () => {
        sock.destroy()
        if (Date.now() > deadline) {
          reject(new Error(`Backend did not start within ${timeoutMs} ms`))
        } else {
          setTimeout(attempt, 200)
        }
      })
    }
    attempt()
  })
}

/**
 * Kill the backend child process gracefully.
 */
function stopBackend() {
  if (!backendProcess) return
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(backendProcess.pid), '/f', '/t'])
    } else {
      backendProcess.kill('SIGTERM')
    }
  } catch (e) {
    console.error('Failed to stop backend:', e)
  }
  backendProcess = null
}

// ── Window ────────────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#1e1e2e', // Catppuccin Mocha base
    show: false, // shown after ready-to-show or backend ready
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Disable web security so that file:// can load local assets without
      // CORS errors (crossorigin font preloads, etc. all originate from file://).
      webSecurity: false,
    },
  })

  // Log webContents errors so we can diagnose frontend loading failures
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[main] did-fail-load: code=${code} desc="${desc}" url=${url}`)
  })
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[main] render-process-gone:', details.reason)
  })

  if (app.isPackaged) {
    const frontendPath = path.join(process.resourcesPath, 'frontend', 'index.html')
    console.log(`[main] Loading frontend from: ${frontendPath}`)
    // Load the Next.js static export copied into resources/frontend/
    mainWindow.loadFile(frontendPath).catch((err) => {
      console.error('[main] loadFile failed:', err.message)
    })
  } else {
    // Development: Next.js dev server
    mainWindow.loadURL('http://localhost:3000')
    mainWindow.webContents.openDevTools()
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ── IPC handlers ──────────────────────────────────────────────────────────────

// Called by the renderer (via preload) to learn the backend URL
ipcMain.handle('get-backend-url', () => {
  return `http://127.0.0.1:${backendPort}`
})

// ── App lifecycle ─────────────────────────────────────────────────────────────

app.whenReady().then(async () => {
  try {
    backendPort = await findFreePort()
    console.log(`[main] Starting backend on port ${backendPort}`)

    // Create the window immediately so macOS has something to show
    createWindow()

    // Show the window as soon as the renderer has painted its first frame,
    // even if the backend is not ready yet. This prevents the "invisible
    // process" problem where the app appears to be running but has no window.
    if (mainWindow) {
      mainWindow.once('ready-to-show', () => {
        if (mainWindow && !mainWindow.isVisible()) {
          console.log('[main] ready-to-show — revealing window')
          mainWindow.show()
        }
      })
    }

    // Start the backend; the window's splash is shown meanwhile
    await startBackend(backendPort)
    console.log('[main] Backend is ready')

    // Backend is ready — reveal the window (may already be visible via ready-to-show)
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show()
    }
  } catch (err) {
    console.error('[main] Startup failed:', err)
    // Make sure the window is visible so the user sees the error dialog
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show()
    }
    dialog.showErrorBox(
      'UX Pilot — startup error',
      `Failed to start the backend server.\n\n${err.message}`
    )
    app.quit()
  }
})

app.on('before-quit', () => {
  stopBackend()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    stopBackend()
    app.quit()
  }
})

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow()
    if (mainWindow) mainWindow.show()
  }
})
