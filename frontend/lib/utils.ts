export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function getFileIcon(extension: string): string {
  const icons: Record<string, string> = {
    '.txt': '📄',
    '.md': '📝',
    '.csv': '📊',
    '.json': '📋',
    '.pdf': '📕',
    '.docx': '📘',
    '.doc': '📘',
    '.xlsx': '📗',
    '.xls': '📗',
    '.png': '🖼️',
    '.jpg': '🖼️',
    '.jpeg': '🖼️',
    '.mp3': '🎵',
    '.mp4': '🎬',
    '.wav': '🎵',
  }
  return icons[extension?.toLowerCase()] || '📄'
}

// In the Electron desktop app, the backend URL is provided at runtime via IPC.
// In dev / web mode, fall back to the env var or the default dev port.
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

/**
 * Async resolver for the backend base URL.
 * - In Electron: asks the main process for the dynamic port via the preload bridge.
 * - In web/dev: returns the static API_BASE immediately.
 */
let _cachedApiBase: string | null = null

export async function getApiBase(): Promise<string> {
  if (_cachedApiBase) return _cachedApiBase

  if (typeof window !== 'undefined' && (window as unknown as { electron?: { getBackendUrl?: () => Promise<string> } }).electron?.getBackendUrl) {
    _cachedApiBase = await (window as unknown as { electron: { getBackendUrl: () => Promise<string> } }).electron.getBackendUrl()
    return _cachedApiBase
  }

  _cachedApiBase = API_BASE
  return _cachedApiBase
}
