'use client'

import { AnalysisResult, deleteResult } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Trash2, Clock, ChevronRight } from 'lucide-react'

interface ResultViewerProps {
  results: AnalysisResult[]
  projectPath: string | null
  onResultDeleted: (id: string) => void
  onResultClick: (result: AnalysisResult) => void
  highlighted?: string | null
}

const TYPE_LABELS: Record<string, { label: string; emoji: string; color: string }> = {
  affinity_diagram: { label: 'Affinity Diagram', emoji: '🗂️', color: 'var(--accent-purple)' },
  persona: { label: 'Personas', emoji: '👤', color: 'var(--accent-blue)' },
  sentiment: { label: 'Sentiment', emoji: '📊', color: 'var(--accent-green)' },
  theme_clustering: { label: 'Themes', emoji: '🔗', color: 'var(--accent-teal)' },
  journey_map: { label: 'Journey Map', emoji: '🗺️', color: 'var(--accent-orange)' },
}

function ResultRow({
  result,
  projectPath,
  onDelete,
  onClick,
  isHighlighted,
}: {
  result: AnalysisResult
  projectPath: string | null
  onDelete: (id: string) => void
  onClick: (result: AnalysisResult) => void
  isHighlighted: boolean
}) {
  const meta = TYPE_LABELS[result.analysis_type] || { label: result.analysis_type, emoji: '📋', color: 'var(--text-primary)' }

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!projectPath) return
    await deleteResult(result.id, projectPath)
    onDelete(result.id)
  }

  return (
    <div
      onClick={() => onClick(result)}
      className={cn(
        'group flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors',
        isHighlighted
          ? 'bg-[rgba(203,166,247,0.12)] border border-[rgba(203,166,247,0.25)]'
          : 'hover:bg-[var(--bg-overlay)] border border-transparent'
      )}
    >
      <span className="text-base flex-shrink-0">{meta.emoji}</span>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-[var(--text-primary)] truncate">{result.title}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-[10px]" style={{ color: meta.color }}>{meta.label}</span>
          <span className="text-[var(--text-muted)] text-[10px]">·</span>
          <span className="text-[10px] text-[var(--text-muted)] flex items-center gap-0.5">
            <Clock size={8} />
            {new Date(result.created_at).toLocaleDateString()}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          onClick={handleDelete}
          className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-all"
        >
          <Trash2 size={12} />
        </button>
        <ChevronRight size={12} className="text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>
  )
}

export function ResultViewer({ results, projectPath, onResultDeleted, onResultClick, highlighted }: ResultViewerProps) {
  const sorted = [...results].reverse()

  return (
    <div className="flex flex-col h-full w-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] flex-shrink-0">
        <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          Analyses
        </span>
        <span className="text-[10px] text-[var(--text-muted)]">{results.length}</span>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-6">
            <div className="text-3xl">🔍</div>
            <p className="text-xs text-[var(--text-muted)]">No analyses yet</p>
            <p className="text-[10px] text-[var(--text-muted)]">
              Ask uxiiimon to analyze your files.
            </p>
          </div>
        ) : (
          sorted.map((result) => (
            <ResultRow
              key={result.id}
              result={result}
              projectPath={projectPath}
              onDelete={onResultDeleted}
              onClick={onResultClick}
              isHighlighted={result.id === highlighted}
            />
          ))
        )}
      </div>

      {/* Hint */}
      {sorted.length > 0 && (
        <div className="px-4 py-2 border-t border-[var(--border)] flex-shrink-0">
          <p className="text-[10px] text-[var(--text-muted)] text-center">
            Click a result to open it in the viewer
          </p>
        </div>
      )}
    </div>
  )
}
