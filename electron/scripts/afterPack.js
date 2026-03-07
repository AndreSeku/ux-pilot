'use strict'

/**
 * electron-builder afterPack hook.
 *
 * On macOS / Apple Silicon, all Mach-O binaries inside the app bundle must
 * carry at least an ad-hoc code signature or the system will SIGKILL them
 * on launch.  This hook signs every .dylib / .so / executable inside the
 * bundled PyInstaller backend (extraResources/uxpilot-backend/).
 */

const { execSync } = require('child_process')
const path = require('path')
const fs = require('fs')

exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin') return

  const resourcesDir = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
  const backendDir = path.join(resourcesDir, 'uxpilot-backend')

  if (!fs.existsSync(backendDir)) {
    console.log('[afterPack] No uxpilot-backend in resources — skipping ad-hoc signing')
    return
  }

  console.log('[afterPack] Ad-hoc signing Mach-O binaries in uxpilot-backend...')

  // Collect all candidate files
  const candidates = []
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        if (entry.name.endsWith('.dylib') || entry.name.endsWith('.so') || isExecutable(full)) {
          candidates.push(full)
        }
      }
    }
  }

  function isExecutable(filePath) {
    try {
      fs.accessSync(filePath, fs.constants.X_OK)
      return true
    } catch {
      return false
    }
  }

  walk(backendDir)

  let signed = 0
  for (const filePath of candidates) {
    try {
      // Quick check: is it actually Mach-O?
      const header = Buffer.alloc(4)
      const fd = fs.openSync(filePath, 'r')
      fs.readSync(fd, header, 0, 4, 0)
      fs.closeSync(fd)
      const magic = header.readUInt32LE(0)
      // Mach-O magic numbers: MH_MAGIC_64=0xfeedfacf, MH_MAGIC=0xfeedface, FAT=0xcafebabe/0xbebafeca
      if (magic !== 0xfeedfacf && magic !== 0xfeedface && magic !== 0xcafebabe && magic !== 0xbebafeca) {
        continue
      }
      execSync(`codesign --force --sign - ${JSON.stringify(filePath)}`, { stdio: 'pipe' })
      signed++
    } catch {
      // Not a Mach-O or signing failed — skip
    }
  }

  console.log(`[afterPack] Ad-hoc signed ${signed} Mach-O files`)
}
