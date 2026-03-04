'use client'

import { useState, useCallback } from 'react'
import { FileNode } from '@/lib/api'
import { cn, getFileIcon, formatFileSize } from '@/lib/utils'
import { ChevronRight, ChevronDown, FolderOpen, Folder } from 'lucide-react'

interface FileTreeItemProps {
  node: FileNode
  depth: number
  selectedFiles: string[]
  onFileSelect: (path: string) => void
  onFileOpen: (path: string) => void
}

function FileTreeItem({ node, depth, selectedFiles, onFileSelect, onFileOpen }: FileTreeItemProps) {
  const [expanded, setExpanded] = useState(depth === 0)
  const isSelected = selectedFiles.includes(node.path)
  const isDir = node.is_dir

  const handleClick = () => {
    if (isDir) {
      setExpanded(!expanded)
    } else {
      onFileOpen(node.path)
    }
  }

  const handleCheckbox = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!isDir) {
      onFileSelect(node.path)
    }
  }

  return (
    <div>
      <div
        className={cn(
          'flex items-center gap-1 px-2 py-[3px] cursor-pointer rounded-sm text-sm group',
          'hover:bg-[var(--bg-overlay)] transition-colors',
          isSelected && !isDir && 'bg-[rgba(137,180,250,0.15)] text-[var(--accent-blue)]'
        )}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={handleClick}
      >
        {/* Expand arrow for dirs */}
        <span className="w-4 h-4 flex items-center justify-center flex-shrink-0 text-[var(--text-muted)]">
          {isDir ? (
            expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />
          ) : null}
        </span>

        {/* Checkbox for files */}
        {!isDir && (
          <span
            onClick={handleCheckbox}
            className={cn(
              'w-3 h-3 flex-shrink-0 rounded-sm border cursor-pointer mr-1',
              'transition-colors',
              isSelected
                ? 'bg-[var(--accent-blue)] border-[var(--accent-blue)]'
                : 'border-[var(--bg-subtle)] hover:border-[var(--accent-blue)]'
            )}
          />
        )}

        {/* Icon */}
        <span className="flex-shrink-0 text-xs mr-1">
          {isDir ? (
            expanded
              ? <FolderOpen size={14} className="text-[var(--accent-yellow)]" />
              : <Folder size={14} className="text-[var(--accent-yellow)]" />
          ) : (
            <span>{getFileIcon(node.extension || '')}</span>
          )}
        </span>

        {/* Name */}
        <span className={cn(
          'truncate flex-1',
          isDir ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
        )}>
          {node.name}
        </span>

        {/* File size */}
        {!isDir && node.size !== undefined && (
          <span className="text-[var(--text-muted)] text-xs ml-1 opacity-0 group-hover:opacity-100">
            {formatFileSize(node.size)}
          </span>
        )}
      </div>

      {/* Children */}
      {isDir && expanded && node.children && (
        <div>
          {node.children.map((child) => (
            <FileTreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedFiles={selectedFiles}
              onFileSelect={onFileSelect}
              onFileOpen={onFileOpen}
            />
          ))}
        </div>
      )}
    </div>
  )
}

interface FileExplorerProps {
  tree: FileNode | null
  selectedFiles: string[]
  onFileSelect: (path: string) => void
  onFileOpen: (path: string) => void
  onOpenFolder: () => void
}

export function FileExplorer({ tree, selectedFiles, onFileSelect, onFileOpen, onOpenFolder }: FileExplorerProps) {
  return (
    <div className="flex flex-col h-full bg-[var(--bg-surface)]">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)]">
        <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          Explorer
        </span>
        <button
          onClick={onOpenFolder}
          className="text-xs text-[var(--accent-blue)] hover:text-[var(--text-primary)] transition-colors px-2 py-1 rounded hover:bg-[var(--bg-overlay)]"
        >
          Open Folder
        </button>
      </div>

      {/* Selected files indicator */}
      {selectedFiles.length > 0 && (
        <div className="px-3 py-1.5 border-b border-[var(--border)] bg-[rgba(137,180,250,0.05)]">
          <span className="text-xs text-[var(--accent-blue)]">
            {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''} selected
          </span>
        </div>
      )}

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-1">
        {!tree ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-4 text-center">
            <div className="text-4xl">📂</div>
            <p className="text-sm text-[var(--text-muted)]">No folder open</p>
            <button
              onClick={onOpenFolder}
              className="text-xs text-[var(--accent-blue)] hover:underline"
            >
              Open a folder to start
            </button>
          </div>
        ) : (
          <FileTreeItem
            node={tree}
            depth={0}
            selectedFiles={selectedFiles}
            onFileSelect={onFileSelect}
            onFileOpen={onFileOpen}
          />
        )}
      </div>
    </div>
  )
}
