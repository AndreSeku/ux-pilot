'use client'

import { useState, useEffect } from 'react'
import { fetchFileContent, AnalysisResult } from '@/lib/api'
import { getFileIcon } from '@/lib/utils'
import { X, BarChart2 } from 'lucide-react'
import { AffinityDiagram } from '@/components/results/AffinityDiagram'
import { PersonaCards } from '@/components/results/PersonaCards'
import { SentimentChart } from '@/components/results/SentimentChart'
import { ThemeBubbles } from '@/components/results/ThemeBubbles'
import { JourneyMap } from '@/components/results/JourneyMap'

export interface FileTab {
  path: string
  name: string
  type: 'file' | 'result'
  result?: AnalysisResult
}

const TYPE_LABELS: Record<string, { emoji: string; color: string }> = {
  affinity_diagram: { emoji: '🗂️', color: 'var(--accent-purple)' },
  persona: { emoji: '👤', color: 'var(--accent-blue)' },
  sentiment: { emoji: '📊', color: 'var(--accent-green)' },
  theme_clustering: { emoji: '🔗', color: 'var(--accent-teal)' },
  journey_map: { emoji: '🗺️', color: 'var(--accent-orange)' },
}

interface FileViewerProps {
  openTabs: FileTab[]
  activeTab: string | null
  onTabClose: (path: string) => void
  onTabSelect: (path: string) => void
}

function ResultPreview({ result }: { result: AnalysisResult }) {
  const meta = TYPE_LABELS[result.analysis_type] || { emoji: '📋', color: 'var(--text-primary)' }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = result.data as any

  const renderViz = () => {
    switch (result.visualization_type) {
      case 'affinity_diagram': return <AffinityDiagram data={data} />
      case 'persona_card': return <PersonaCards data={data} />
      case 'sentiment_chart': return <SentimentChart data={data} />
      case 'theme_bubbles': return <ThemeBubbles data={data} />
      case 'journey_map': return <JourneyMap data={data} />
      default:
        return (
          <pre className="text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] p-4 rounded-lg overflow-auto">
            {JSON.stringify(result.data, null, 2)}
          </pre>
        )
    }
  }

  return (
    <div className="flex-1 overflow-auto p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <span className="text-2xl">{meta.emoji}</span>
          <div>
            <h1 className="text-base font-semibold text-[var(--text-primary)]">{result.title}</h1>
            <p className="text-xs text-[var(--text-muted)]">
              {new Date(result.created_at).toLocaleString()}
              {result.source_files?.length > 0 && (
                <span className="ml-2">
                  · {result.source_files.length} source{result.source_files.length !== 1 ? 's' : ''}
                </span>
              )}
            </p>
          </div>
        </div>
        {result.summary && (
          <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] rounded-lg p-3 border-l-2" style={{ borderColor: meta.color }}>
            {result.summary}
          </p>
        )}
      </div>

      {/* Visualization */}
      {renderViz()}

      {/* Source files */}
      {result.source_files?.length > 0 && (
        <div className="mt-6 pt-4 border-t border-[var(--border)]">
          <p className="text-[10px] text-[var(--text-muted)] mb-2 uppercase tracking-wider">Source files</p>
          <div className="flex flex-wrap gap-1.5">
            {result.source_files.map((f, i) => (
              <span key={i} className="text-[10px] text-[var(--text-muted)] bg-[var(--bg-overlay)] px-2 py-0.5 rounded font-mono">
                {f.split('/').pop()}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function FileViewer({ openTabs, activeTab, onTabClose, onTabSelect }: FileViewerProps) {
  const [contents, setContents] = useState<Record<string, string>>({})

  useEffect(() => {
    const tab = openTabs.find(t => t.path === activeTab)
    if (activeTab && tab?.type === 'file' && !contents[activeTab]) {
      fetchFileContent(activeTab).then(({ content }) => {
        setContents(prev => ({ ...prev, [activeTab]: content }))
      }).catch(() => {
        setContents(prev => ({ ...prev, [activeTab]: 'Error loading file.' }))
      })
    }
  }, [activeTab, contents, openTabs])

  const activeTabData = openTabs.find(t => t.path === activeTab)

  if (openTabs.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[var(--bg-base)]">
        <div className="text-center">
          <div className="text-5xl mb-3">🔬</div>
          <h2 className="text-base font-semibold text-[var(--accent-purple)] mb-1">UX Pilot</h2>
          <p className="text-xs text-[var(--text-muted)] max-w-xs">
            Open files to preview them, or click an analysis result to view it here.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-base)] overflow-hidden">
      {/* Tab bar */}
      <div className="flex overflow-x-auto border-b border-[var(--border)] bg-[var(--bg-surface)] flex-shrink-0">
        {openTabs.map((tab) => {
          const isActive = tab.path === activeTab
          const isResult = tab.type === 'result'
          const meta = isResult ? TYPE_LABELS[tab.result?.analysis_type || ''] : null
          const icon = isResult
            ? (meta?.emoji ?? '📋')
            : getFileIcon(`.${tab.name.split('.').pop() || ''}`)

          return (
            <div
              key={tab.path}
              onClick={() => onTabSelect(tab.path)}
              className={`flex items-center gap-2 px-3 py-2 border-r border-[var(--border)] cursor-pointer min-w-[120px] max-w-[200px] group flex-shrink-0 transition-colors ${
                isActive
                  ? 'bg-[var(--bg-base)] text-[var(--text-primary)] border-t-2 border-t-[var(--accent-purple)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-overlay)]'
              }`}
            >
              <span className="text-xs flex-shrink-0">{icon}</span>
              <span className="text-xs truncate flex-1">{tab.name}</span>
              <button
                onClick={(e) => { e.stopPropagation(); onTabClose(tab.path) }}
                className="opacity-0 group-hover:opacity-100 hover:text-[var(--accent-red)] flex-shrink-0 transition-opacity"
              >
                <X size={11} />
              </button>
            </div>
          )
        })}
      </div>

      {/* Content */}
      {activeTabData?.type === 'result' && activeTabData.result ? (
        <ResultPreview result={activeTabData.result} />
      ) : activeTab && !contents[activeTab] ? (
        <div className="flex items-center justify-center flex-1">
          <div className="text-[var(--text-muted)] text-xs animate-pulse-soft">Loading…</div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4">
          <pre className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap break-all font-mono">
            {activeTab ? contents[activeTab] : ''}
          </pre>
        </div>
      )}
    </div>
  )
}
