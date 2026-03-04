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

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
