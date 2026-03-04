'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { FileExplorer } from '@/components/explorer/FileExplorer'
import { FileViewer, FileTab } from '@/components/explorer/FileViewer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { ResultViewer } from '@/components/results/ResultViewer'
import { SettingsPanel } from '@/components/settings/SettingsPanel'
import { AnnotationEditor, AnnotationEditorHandle } from '@/components/annotations/AnnotationEditor'
import { SynthesisView } from '@/components/annotations/SynthesisView'
import { fetchFiles, fetchFileContent, fetchResults, annotateDocument, getWorkspaceCategories, saveWorkspaceCategories, AnalysisResult, FileNode } from '@/lib/api'
import { useUxrProject } from '@/lib/useUxrProject'
import type { UxrAnnotation, UxrCategory } from '@/lib/uxr'
import {
  Settings, BarChart2, MessageSquare, FolderOpen, Clock, X,
  ChevronRight, Maximize2, Minimize2, Info, Tag, Cpu, Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { DEFAULT_CATEGORIES } from '@/lib/uxr'

type RightPanel = 'chat' | 'results' | 'synthesis'

// ─── Text file extensions that get the annotation editor ─────────────────────
const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.mdx', '.csv', '.json', '.yaml', '.yml',
  '.html', '.xml', '.rst', '.log', '',
])

function isAnnotatable(path: string): boolean {
  const ext = path.includes('.') ? '.' + path.split('.').pop()!.toLowerCase() : ''
  return TEXT_EXTENSIONS.has(ext)
}

// ─── localStorage helpers ─────────────────────────────────────────────────────

function loadRecentPaths(): string[] {
  try { return JSON.parse(localStorage.getItem('uxpilot_recent_paths') || '[]') } catch { return [] }
}
function saveRecentPaths(paths: string[]) {
  try { localStorage.setItem('uxpilot_recent_paths', JSON.stringify(paths.slice(0, 8))) } catch {}
}

// ─── Folder modal ─────────────────────────────────────────────────────────────

interface FolderModalProps { onOpen: (path: string) => void; onClose: () => void }

function FolderModal({ onOpen, onClose }: FolderModalProps) {
  const [pathInput, setPathInput] = useState('')
  const [recentPaths, setRecentPaths] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setRecentPaths(loadRecentPaths())
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [])

  const submit = (path: string) => { const p = path.trim(); if (p) onOpen(p) }

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-start justify-center z-50 pt-[15vh]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in">
        <form
          onSubmit={(e) => { e.preventDefault(); submit(pathInput) }}
          className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)]"
        >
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
        {recentPaths.length > 0 ? (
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
        ) : (
          <p className="px-4 py-4 text-[10px] text-[var(--text-muted)] text-center">
            Enter the absolute path to your research folder
          </p>
        )}
      </div>
    </div>
  )
}

// ─── Info modal ───────────────────────────────────────────────────────────────

function InfoModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-start justify-center z-50 pt-[10vh]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in">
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
            <h3 className="text-[var(--accent-teal)] font-semibold mb-2 uppercase tracking-wider text-[10px]">Text Annotation</h3>
            <p>Open any text file to enter annotation mode. Select any passage to code it with a category. Use the AI button to auto-annotate the whole document. View all annotations across documents in the Synthesis tab.</p>
          </section>
          <p className="text-[var(--text-muted)] text-[10px] pt-1">
            Tip: select files in the explorer before asking for an analysis to scope it to specific documents.
          </p>
        </div>
      </div>
    </div>
  )
}

// ─── AI Annotation Panel (bottom bar in annotation mode) ──────────────────────

interface AiAnnotatePanelProps {
  onRun: (focus: string) => void
  isRunning: boolean
}

function AiAnnotatePanel({ onRun, isRunning }: AiAnnotatePanelProps) {
  const [focus, setFocus] = useState('Find all pain points, motivations, and notable quotes')

  return (
    <div className="ai-annotate-panel">
      <div className="flex items-center gap-2">
        <Cpu size={11} className="text-[var(--accent-purple)] flex-shrink-0" />
        <span className="text-[10px] text-[var(--text-muted)] flex-shrink-0">AI focus</span>
        <input
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          disabled={isRunning}
          className="flex-1 bg-[var(--bg-overlay)] text-[11px] text-[var(--text-primary)] px-2 py-1 rounded border border-[var(--border)] outline-none focus:border-[var(--accent-purple)] transition-colors placeholder:text-[var(--text-muted)]"
          placeholder="Describe what to look for…"
        />
        <button
          onClick={() => focus.trim() && onRun(focus)}
          disabled={isRunning || !focus.trim()}
          className="flex items-center gap-1.5 px-3 py-1 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded text-[11px] font-medium disabled:opacity-50 hover:opacity-90 flex-shrink-0 transition-opacity"
        >
          {isRunning ? <Loader2 size={10} className="animate-spin" /> : <Tag size={10} />}
          {isRunning ? 'Annotating…' : 'Auto-annotate'}
        </button>
      </div>
    </div>
  )
}

// ─── Main app ─────────────────────────────────────────────────────────────────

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
  const [rightExpanded, setRightExpanded] = useState(false)
  const [isAiAnnotating, setIsAiAnnotating] = useState(false)

  // UXR project state (annotations, documents)
  const {
    project,
    openDocument,
    addAnnotation,
    deleteAnnotation,
    updateDocumentContent,
    updateCategories,
  } = useUxrProject(projectPath)

  // Ref map: filePath → AnnotationEditorHandle (for imperative jumpTo / applyAi)
  const editorRefs = useRef<Map<string, AnnotationEditorHandle>>(new Map())

  // Load workspace categories from backend on project open; merge into project state
  useEffect(() => {
    if (!projectPath) return
    getWorkspaceCategories(projectPath).then(cats => {
      if (cats.length > 0) updateCategories(cats)
    }).catch(() => {/* backend may not be running; fall back to localStorage */})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectPath])

  // Repair stale projects: if any DEFAULT_CATEGORIES are missing, add them now.
  // This handles projects that were saved before the full default palette was defined.
  useEffect(() => {
    if (!project) return
    const existingIds = new Set(project.categories.map(c => c.id))
    const missing = DEFAULT_CATEGORIES.filter(c => !existingIds.has(c.id))
    if (missing.length > 0) {
      updateCategories([...project.categories, ...missing])
    }
  // Only run when the project identity changes (path switch or first load)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id])

  // Handle category changes: update local state + persist to backend file
  const handleCategoriesChange = useCallback((cats: UxrCategory[]) => {
    updateCategories(cats)
    if (projectPath) {
      saveWorkspaceCategories(projectPath, cats).catch(console.error)
    }
  }, [projectPath, updateCategories])

  useEffect(() => {
    if (projectPath) fetchResults(projectPath).then(setResults).catch(console.error)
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
    setSelectedFiles(prev => prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path])
  }

  const handleFileOpen = useCallback(async (path: string) => {
    const name = path.split('/').pop() || path

    if (!openTabs.find(t => t.path === path)) {
      setOpenTabs(prev => [...prev, { path, name, type: 'file' }])
    }
    setActiveTab(path)

    // If it's an annotatable file, ensure it's in the UXR project
    if (isAnnotatable(path) && project) {
      // Only fetch content if we don't already have the document
      if (!project.documents[path]) {
        try {
          const { content } = await fetchFileContent(path)
          openDocument(path, name, content)
        } catch {
          // File content unavailable — editor will be empty
        }
      }
    }
  }, [openTabs, project, openDocument])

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

  // ── AI auto-annotation ────────────────────────────────────────────────────
  const handleAiAnnotate = useCallback(async (focus: string) => {
    if (!activeTab || !project) return
    const editorHandle = editorRefs.current.get(activeTab)
    if (!editorHandle) return

    setIsAiAnnotating(true)
    try {
      const plainText = editorHandle.getPlainText()
      const response = await annotateDocument({
        docId: activeTab,
        text: plainText,
        focus,
        categories: project.categories,
        existingAnnotationIds: Object.keys(project.documents[activeTab]?.annotations ?? {}),
      })
      editorHandle.applyAiAnnotations(response.annotations, project.categories)
      // addAnnotation is called inside AnnotationEditor → applyAiAnnotations → onAnnotationCreate
    } catch (err) {
      console.error('[AI annotate]', err)
      alert('AI annotation failed. Check the backend is running and configured.')
    } finally {
      setIsAiAnnotating(false)
    }
  }, [activeTab, project])

  // ── Jump to source from SynthesisView ─────────────────────────────────────
  const handleJumpToSource = useCallback((docId: string, annotationId: string) => {
    // docId === filePath in our scheme
    if (!openTabs.find(t => t.path === docId)) {
      handleFileOpen(docId)
    }
    setActiveTab(docId)
    // Wait one tick for the editor to mount
    setTimeout(() => {
      editorRefs.current.get(docId)?.jumpTo(annotationId)
    }, 150)
  }, [openTabs, handleFileOpen])

  // ── Render center panel ────────────────────────────────────────────────────
  // Determine which tab type is active
  const activeTabData = openTabs.find(t => t.path === activeTab)
  const showAnnotationEditor =
    !!activeTab &&
    !!activeTabData &&
    activeTabData.type === 'file' &&
    isAnnotatable(activeTab) &&
    !!project

  // Non-annotatable file tabs and result tabs are still handled by FileViewer.
  // We filter out annotatable file tabs so FileViewer doesn't try to load them.
  const fileViewerTabs = openTabs.filter(
    t => t.type === 'result' || (t.type === 'file' && !isAnnotatable(t.path))
  )
  const fileViewerActiveTab = showAnnotationEditor ? null : activeTab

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

      {/* ── Center panel ── */}
      <div className={cn('flex-1 flex flex-col overflow-hidden transition-all', rightExpanded && 'hidden')}>

        {/* Custom tab bar — only shown in annotation mode (FileViewer has its own) */}
        {showAnnotationEditor && openTabs.length > 0 && (
          <div className="flex items-center border-b border-[var(--border)] bg-[var(--bg-surface)] overflow-x-auto flex-shrink-0" style={{ minHeight: 33 }}>
            {openTabs.map(tab => (
              <button
                key={tab.path}
                onClick={() => setActiveTab(tab.path)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 text-[11px] border-r border-[var(--border)] whitespace-nowrap transition-colors flex-shrink-0 group',
                  activeTab === tab.path
                    ? 'bg-[var(--bg-base)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)]'
                )}
              >
                {isAnnotatable(tab.path) && tab.type === 'file' && (
                  <Tag size={9} className="text-[var(--accent-purple)] flex-shrink-0" />
                )}
                <span className="max-w-[120px] truncate">{tab.name}</span>
                <span
                  onClick={(e) => { e.stopPropagation(); handleTabClose(tab.path) }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity ml-0.5 text-[var(--text-muted)] hover:text-[var(--accent-red)] cursor-pointer"
                >
                  <X size={10} />
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Content area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {showAnnotationEditor && project && (() => {
            const doc = project.documents[activeTab]
            if (!doc) return (
              <div className="flex-1 flex items-center justify-center">
                <p className="text-[var(--text-muted)] text-xs">Loading document…</p>
              </div>
            )
            return (
              <div className="flex flex-col flex-1 overflow-hidden">
                <div className="flex-1 overflow-y-auto">
                  <AnnotationEditor
                    ref={(handle) => {
                      if (handle) editorRefs.current.set(activeTab, handle)
                      else editorRefs.current.delete(activeTab)
                    }}
                    docId={doc.id}
                    initialContent={doc.content}
                    annotations={doc.annotations}
                    categories={project.categories}
                    onAnnotationCreate={(ann: UxrAnnotation) => addAnnotation(ann)}
                    onAnnotationDelete={(id: string) => deleteAnnotation(activeTab, id)}
                    onContentChange={(content) => updateDocumentContent(activeTab, content)}
                  />
                </div>
                <AiAnnotatePanel onRun={handleAiAnnotate} isRunning={isAiAnnotating} />
              </div>
            )
          })()}

          {/* FileViewer handles non-annotatable files + result tabs with its own tab bar */}
          {!showAnnotationEditor && (
            <FileViewer
              openTabs={fileViewerTabs}
              activeTab={fileViewerActiveTab}
              onTabClose={handleTabClose}
              onTabSelect={setActiveTab}
            />
          )}
        </div>
      </div>

      {/* ── Right panel ── */}
      <div className={cn(
        'flex-shrink-0 border-l border-[var(--border)] flex flex-col bg-[var(--bg-surface)] transition-all duration-200',
        rightExpanded ? 'flex-1' : 'w-[480px]'
      )}>

        {/* Header tabs */}
        <div className="flex items-center border-b border-[var(--border)] flex-shrink-0">
          {([ ['chat', <MessageSquare key="chat" size={12} />, 'Chat'] ,
              ['results', <BarChart2 key="results" size={12} />, 'Results'] ,
              ['synthesis', <Tag key="synthesis" size={12} />, 'Synthesis'] ,
          ] as [RightPanel, React.ReactNode, string][]).map(([id, icon, label]) => (
            <button
              key={id}
              onClick={() => setRightPanel(id)}
              className={cn(
                'flex items-center gap-1.5 flex-1 justify-center py-2 text-[11px] font-medium transition-colors',
                rightPanel === id
                  ? 'text-[var(--accent-purple)] border-b-2 border-[var(--accent-purple)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              {icon}
              {label}
              {id === 'results' && results.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded-full text-[9px] leading-none">
                  {results.length}
                </span>
              )}
            </button>
          ))}
          <button
            onClick={() => setRightExpanded(v => !v)}
            title={rightExpanded ? 'Collapse panel' : 'Expand panel'}
            className="px-2.5 py-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors border-l border-[var(--border)]"
          >
            {rightExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>

        {/* Panel content */}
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
        <div className={cn('flex flex-1 overflow-hidden', rightPanel !== 'synthesis' && 'hidden')}>
          {project ? (
            <SynthesisView
              project={project}
              onJumpToSource={handleJumpToSource}
              onCategoriesChange={handleCategoriesChange}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-[var(--text-muted)] text-xs text-center max-w-[200px]">
                Open a project folder to see your annotation synthesis here.
              </p>
            </div>
          )}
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
