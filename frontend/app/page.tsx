'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { FileExplorer } from '@/components/explorer/FileExplorer'
import { FileViewer, FileTab } from '@/components/explorer/FileViewer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { ResultViewer } from '@/components/results/ResultViewer'
import { SettingsPanel } from '@/components/settings/SettingsPanel'
import { fetchFiles, fetchResults, AnalysisResult, FileNode } from '@/lib/api'
import { Settings, BarChart2, MessageSquare, FolderOpen, Clock, X, ChevronRight, Maximize2, Minimize2, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

type RightPanel = 'chat' | 'results'

function loadRecentPaths(): string[] {
  try {
    return JSON.parse(localStorage.getItem('uxpilot_recent_paths') || '[]')
  } catch {
    return []
  }
}

function saveRecentPaths(paths: string[]) {
  try {
    localStorage.setItem('uxpilot_recent_paths', JSON.stringify(paths.slice(0, 8)))
  } catch {}
}

// ---- Folder open modal ----
interface FolderModalProps {
  onOpen: (path: string) => void
  onClose: () => void
}

function FolderModal({ onOpen, onClose }: FolderModalProps) {
  const [pathInput, setPathInput] = useState('')
  const [recentPaths, setRecentPaths] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setRecentPaths(loadRecentPaths())
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [])

  const submit = (path: string) => {
    const p = path.trim()
    if (!p) return
    onOpen(p)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submit(pathInput)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  }

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-start justify-center z-50 pt-[15vh]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={handleKeyDown}
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in">
        <form onSubmit={handleSubmit} className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)]">
          <FolderOpen size={16} className="text-[var(--text-muted)] flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="/path/to/your/research/folder"
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {pathInput && (
            <button type="button" onClick={() => setPathInput('')} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <X size={14} />
            </button>
          )}
          <button
            type="submit"
            disabled={!pathInput.trim()}
            className="px-3 py-1.5 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded-lg text-xs font-medium disabled:opacity-40 hover:opacity-90 flex-shrink-0"
          >
            Open
          </button>
        </form>

        {recentPaths.length > 0 && (
          <div className="py-1">
            <p className="px-4 py-1.5 text-[10px] text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={10} /> Recent
            </p>
            {recentPaths.map((p) => (
              <button
                key={p}
                onClick={() => submit(p)}
                className="w-full flex items-center gap-3 px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)] hover:text-[var(--text-primary)] transition-colors text-left"
              >
                <FolderOpen size={12} className="text-[var(--accent-yellow)] flex-shrink-0" />
                <span className="flex-1 truncate font-mono">{p}</span>
                <ChevronRight size={12} className="text-[var(--text-muted)] flex-shrink-0" />
              </button>
            ))}
          </div>
        )}

        {recentPaths.length === 0 && (
          <p className="px-4 py-4 text-[10px] text-[var(--text-muted)] text-center">
            Enter the absolute path to your research folder
          </p>
        )}
      </div>
    </div>
  )
}

// ---- Info / capabilities modal ----
function InfoModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-start justify-center z-50 pt-[10vh]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-gradient-to-br from-[var(--accent-purple)] to-[var(--accent-blue)] flex items-center justify-center flex-shrink-0">
              <span className="text-[7px] font-black text-white">ux</span>
            </div>
            <span className="text-sm font-semibold text-[var(--text-primary)]">uxiiimon capabilities</span>
          </div>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="px-4 py-4 space-y-4 text-xs text-[var(--text-secondary)] overflow-y-auto max-h-[70vh]">

          <section>
            <h3 className="text-[var(--accent-purple)] font-semibold mb-2 uppercase tracking-wider text-[10px]">UX Analysis</h3>
            <ul className="space-y-2">
              {[
                { name: 'Affinity diagram', desc: 'Group raw observations into labelled clusters and themes.', eg: 'Create an affinity diagram from the selected files.' },
                { name: 'User personas', desc: 'Generate data-driven personas with goals, pain points and behaviour patterns.', eg: 'Create 2 user personas based on the interview notes.' },
                { name: 'Sentiment analysis', desc: 'Score positive / negative / neutral sentiment across your research data.', eg: 'Analyze the sentiment in the selected files.' },
                { name: 'Theme clustering', desc: 'Identify and group recurring themes with frequency counts.', eg: 'What are the main themes across all interviews?' },
                { name: 'Journey map', desc: 'Build a customer journey map with stages, touchpoints, emotions and opportunities.', eg: 'Create a customer journey map from the user interviews.' },
              ].map(({ name, desc, eg }) => (
                <li key={name} className="border border-[var(--border)] rounded-lg px-3 py-2 space-y-1">
                  <p className="font-medium text-[var(--text-primary)]">{name}</p>
                  <p>{desc}</p>
                  <p className="text-[var(--text-muted)] font-mono text-[10px]">e.g. &ldquo;{eg}&rdquo;</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="text-[var(--accent-blue)] font-semibold mb-2 uppercase tracking-wider text-[10px]">File operations</h3>
            <ul className="space-y-2">
              {[
                { name: 'Read files', desc: 'Read and summarize any file in your project folder.' },
                { name: 'Write files', desc: 'Create or overwrite files — save reports, notes or structured outputs.' },
                { name: 'Append to files', desc: 'Add content to existing files without overwriting them.' },
                { name: 'List files', desc: 'Browse the folder structure of your project.' },
              ].map(({ name, desc }) => (
                <li key={name} className="flex gap-2 items-start">
                  <ChevronRight size={11} className="text-[var(--accent-blue)] mt-0.5 flex-shrink-0" />
                  <span><span className="text-[var(--text-primary)] font-medium">{name}</span> — {desc}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="text-[var(--accent-teal)] font-semibold mb-2 uppercase tracking-wider text-[10px]">Free-form chat</h3>
            <p>Ask anything — uxiiimon can answer UX questions, explain frameworks, help plan research, or discuss your findings without running any tools.</p>
          </section>

          <p className="text-[var(--text-muted)] text-[10px] pt-1">
            Tip: select files in the explorer before asking for an analysis to scope it to specific documents.
          </p>
        </div>
      </div>
    </div>
  )
}

// ---- Main app ----
export default function Home() {
  const [projectPath, setProjectPath] = useState<string | null>(null)
  const [fileTree, setFileTree] = useState<FileNode | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<string[]>([])
  const [openTabs, setOpenTabs] = useState<FileTab[]>([])
  const [activeTab, setActiveTab] = useState<string | null>(null)
  const [results, setResults] = useState<AnalysisResult[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [rightPanel, setRightPanel] = useState<RightPanel>('chat')
  const [showFolderModal, setShowFolderModal] = useState(false)
  // When expanded the right panel takes over the center area
  const [rightExpanded, setRightExpanded] = useState(false)

  useEffect(() => {
    if (projectPath) {
      fetchResults(projectPath).then(setResults).catch(console.error)
    }
  }, [projectPath])

  const loadFolder = useCallback(async (path: string) => {
    try {
      const tree = await fetchFiles(path)
      setFileTree(tree)
      setProjectPath(path)
      setSelectedFiles([])
      setOpenTabs([])
      setActiveTab(null)
      const recent = loadRecentPaths()
      saveRecentPaths([path, ...recent.filter(p => p !== path)])
      setShowFolderModal(false)
    } catch {
      alert('Could not open folder. Is the path correct and the backend running?')
    }
  }, [])

  const handleFileSelect = (path: string) => {
    setSelectedFiles(prev =>
      prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    )
  }

  const handleFileOpen = (path: string) => {
    const name = path.split('/').pop() || path
    if (!openTabs.find(t => t.path === path)) {
      setOpenTabs(prev => [...prev, { path, name, type: 'file' }])
    }
    setActiveTab(path)
  }

  const handleTabClose = (path: string) => {
    const newTabs = openTabs.filter(t => t.path !== path)
    setOpenTabs(newTabs)
    if (activeTab === path) setActiveTab(newTabs[newTabs.length - 1]?.path || null)
  }

  const openResultTab = (result: AnalysisResult) => {
    const tabId = `result:${result.id}`
    if (!openTabs.find(t => t.path === tabId)) {
      setOpenTabs(prev => [...prev, { path: tabId, name: result.title, type: 'result', result }])
    }
    setActiveTab(tabId)
    // If expanded, collapse so the viewer is visible
    setRightExpanded(false)
  }

  const handleResultReceived = (result: AnalysisResult) => {
    setResults(prev => prev.find(r => r.id === result.id) ? prev : [...prev, result])
    openResultTab(result)
  }

  const handleResultDeleted = (id: string) => {
    setResults(prev => prev.filter(r => r.id !== id))
    const tabId = `result:${id}`
    setOpenTabs(prev => prev.filter(t => t.path !== tabId))
    if (activeTab === tabId) setActiveTab(null)
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Left sidebar ── */}
      <div className="w-52 flex-shrink-0 border-r border-[var(--border)] flex flex-col bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-gradient-to-br from-[var(--accent-purple)] to-[var(--accent-blue)] flex items-center justify-center">
              <span className="text-[7px] font-black text-white">UX</span>
            </div>
            <span className="text-xs font-semibold text-[var(--text-primary)]">UX Pilot</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowInfo(true)}
              title="What can uxiiimon do?"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Info size={13} />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Settings size={13} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          <FileExplorer
            tree={fileTree}
            selectedFiles={selectedFiles}
            onFileSelect={handleFileSelect}
            onFileOpen={handleFileOpen}
            onOpenFolder={() => setShowFolderModal(true)}
          />
        </div>
      </div>

      {/* ── Center: file/result viewer — hidden when right panel is expanded ── */}
      <div className={cn('flex-1 flex flex-col overflow-hidden transition-all', rightExpanded && 'hidden')}>
        <FileViewer
          openTabs={openTabs}
          activeTab={activeTab}
          onTabClose={handleTabClose}
          onTabSelect={setActiveTab}
        />
      </div>

      {/* ── Right panel ── */}
      <div className={cn(
        'flex-shrink-0 border-l border-[var(--border)] flex flex-col bg-[var(--bg-surface)] transition-all duration-200',
        rightExpanded ? 'flex-1' : 'w-[480px]'
      )}>

        {/* Header: tabs + expand toggle */}
        <div className="flex items-center border-b border-[var(--border)] flex-shrink-0">
          <button
            onClick={() => setRightPanel('chat')}
            className={cn(
              'flex items-center gap-1.5 flex-1 justify-center py-2 text-[11px] font-medium transition-colors',
              rightPanel === 'chat'
                ? 'text-[var(--accent-purple)] border-b-2 border-[var(--accent-purple)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <MessageSquare size={12} />
            Chat
          </button>
          <button
            onClick={() => setRightPanel('results')}
            className={cn(
              'flex items-center gap-1.5 flex-1 justify-center py-2 text-[11px] font-medium transition-colors',
              rightPanel === 'results'
                ? 'text-[var(--accent-purple)] border-b-2 border-[var(--accent-purple)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <BarChart2 size={12} />
            Results
            {results.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded-full text-[9px] leading-none">
                {results.length}
              </span>
            )}
          </button>
          {/* Expand / collapse toggle */}
          <button
            onClick={() => setRightExpanded(v => !v)}
            title={rightExpanded ? 'Collapse panel' : 'Expand panel'}
            className="px-2.5 py-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors border-l border-[var(--border)]"
          >
            {rightExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>

        {/* Panel content — both always mounted, toggled with CSS */}
        <div className={cn('flex flex-1 overflow-hidden', rightPanel !== 'chat' && 'hidden')}>
          <ChatPanel
            projectPath={projectPath}
            selectedFiles={selectedFiles}
            onResultReceived={handleResultReceived}
            onResultClick={openResultTab}
            onFileOpen={handleFileOpen}
          />
        </div>
        <div className={cn('flex flex-1 overflow-hidden', rightPanel !== 'results' && 'hidden')}>
          <ResultViewer
            results={results}
            projectPath={projectPath}
            onResultDeleted={handleResultDeleted}
            onResultClick={openResultTab}
          />
        </div>
      </div>

      {showFolderModal && (
        <FolderModal onOpen={loadFolder} onClose={() => setShowFolderModal(false)} />
      )}
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
      {showInfo && <InfoModal onClose={() => setShowInfo(false)} />}
    </div>
  )
}
