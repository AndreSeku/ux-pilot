'use client'

/**
 * SynthesisView — cross-document Kanban board of all annotations.
 *
 * Layout: one column per category, cards sorted by document then confidence.
 * Each card shows the quote, AI confidence (if applicable), source doc title,
 * and a "Jump to source" button that calls onJumpToSource(docId, annotationId).
 *
 * Includes a CategoryManager panel for creating, editing, and deleting
 * categories. Changes are persisted to localStorage (via updateCategories) and
 * synced to .uxpilot/settings.json on the backend.
 */

import { useMemo, useState, useRef, useCallback } from 'react'
import type { UxrProject, UxrAnnotation, UxrCategory } from '@/lib/uxr'
import { DEFAULT_CATEGORIES } from '@/lib/uxr'
import { Cpu, User, ExternalLink, MessageSquare, Settings2, Plus, Trash2, Check, X, GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'

// ─── Props ────────────────────────────────────────────────────────────────────

interface SynthesisViewProps {
  project: UxrProject
  onJumpToSource: (docId: string, annotationId: string) => void
  /** Called whenever categories change so the parent can persist to backend */
  onCategoriesChange: (categories: UxrCategory[]) => void
}

// ─── Palette of colors to pick from when creating a new category ──────────────

const COLOR_PALETTE = [
  '#f38ba8', '#eba0ac', '#fab387', '#f9e2af',
  '#a6e3a1', '#94e2d5', '#89dceb', '#89b4fa',
  '#b4befe', '#cba6f7', '#f5c2e7', '#6c7086',
]

// ─── Card ─────────────────────────────────────────────────────────────────────

interface CardProps {
  annotation: UxrAnnotation
  docTitle: string
  category: UxrCategory
  onJump: () => void
}

function AnnotationCard({ annotation, docTitle, category, onJump }: CardProps) {
  return (
    <div
      className="synthesis-card group"
      style={{ borderLeftColor: category.color, borderLeftWidth: 2 }}
    >
      <p
        className="text-[var(--text-primary)] leading-snug mb-2 line-clamp-4"
        style={{ fontSize: '0.7rem' }}
      >
        &ldquo;{annotation.quote}&rdquo;
      </p>

      {annotation.comment && (
        <p className="text-[var(--text-muted)] text-[0.65rem] leading-snug mb-2 flex gap-1 items-start">
          <MessageSquare size={9} className="mt-0.5 flex-shrink-0" />
          {annotation.comment}
        </p>
      )}

      <div className="flex items-center gap-1.5 flex-wrap">
        {annotation.source === 'ai' ? (
          <span className="flex items-center gap-0.5 text-[0.6rem] text-[var(--text-muted)]">
            <Cpu size={8} />
            AI
            {annotation.confidence !== undefined && (
              <span className="ml-0.5 opacity-70">{Math.round(annotation.confidence * 100)}%</span>
            )}
          </span>
        ) : (
          <span className="flex items-center gap-0.5 text-[0.6rem] text-[var(--text-muted)]">
            <User size={8} />
            You
          </span>
        )}

        <span
          className="text-[0.6rem] px-1 py-0.5 rounded truncate max-w-[100px]"
          style={{ backgroundColor: `${category.color}18`, color: category.color }}
          title={docTitle}
        >
          {docTitle}
        </span>

        <button
          onClick={onJump}
          className="ml-auto flex items-center gap-0.5 text-[0.6rem] text-[var(--accent-blue)] opacity-0 group-hover:opacity-100 transition-opacity hover:underline"
        >
          <ExternalLink size={8} />
          Open
        </button>
      </div>
    </div>
  )
}

// ─── Column ───────────────────────────────────────────────────────────────────

interface ColumnProps {
  category: UxrCategory
  annotations: Array<{ annotation: UxrAnnotation; docTitle: string }>
  onJump: (docId: string, annotationId: string) => void
}

function CategoryColumn({ category, annotations, onJump }: ColumnProps) {
  return (
    <div className="synthesis-column">
      <div className="synthesis-column-header" style={{ color: category.color }}>
        <span
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: category.color }}
        />
        {category.label}
        <span className="ml-auto text-[var(--text-muted)] font-normal normal-case tracking-normal" style={{ fontSize: '0.65rem' }}>
          {annotations.length}
        </span>
      </div>

      <div className="synthesis-cards">
        {annotations.length === 0 ? (
          <p className="text-[0.65rem] text-[var(--text-muted)] text-center py-4 opacity-60">
            No annotations yet
          </p>
        ) : (
          annotations.map(({ annotation, docTitle }) => (
            <AnnotationCard
              key={annotation.id}
              annotation={annotation}
              docTitle={docTitle}
              category={category}
              onJump={() => onJump(annotation.docId, annotation.id)}
            />
          ))
        )}
      </div>
    </div>
  )
}

// ─── Category Manager ─────────────────────────────────────────────────────────

interface CategoryManagerProps {
  categories: UxrCategory[]
  onChange: (categories: UxrCategory[]) => void
  onClose: () => void
}

function CategoryManager({ categories, onChange, onClose }: CategoryManagerProps) {
  const [local, setLocal] = useState<UxrCategory[]>(categories)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newLabel, setNewLabel] = useState('')
  const [newColor, setNewColor] = useState(COLOR_PALETTE[0])
  const [addingNew, setAddingNew] = useState(false)
  const labelInputRef = useRef<HTMLInputElement>(null)

  const commit = useCallback(() => {
    onChange(local)
    onClose()
  }, [local, onChange, onClose])

  const addCategory = useCallback(() => {
    if (!newLabel.trim()) return
    const cat: UxrCategory = {
      id: crypto.randomUUID(),
      label: newLabel.trim(),
      color: newColor,
    }
    setLocal(prev => [...prev, cat])
    setNewLabel('')
    setNewColor(COLOR_PALETTE[0])
    setAddingNew(false)
  }, [newLabel, newColor])

  const deleteCategory = useCallback((id: string) => {
    setLocal(prev => prev.filter(c => c.id !== id))
  }, [])

  const updateLabel = useCallback((id: string, label: string) => {
    setLocal(prev => prev.map(c => c.id === id ? { ...c, label } : c))
  }, [])

  const updateColor = useCallback((id: string, color: string) => {
    setLocal(prev => prev.map(c => c.id === id ? { ...c, color } : c))
  }, [])

  // Check which categories are built-in (cannot be deleted, only renamed/recolored)
  const defaultIds = new Set(DEFAULT_CATEGORIES.map(c => c.id))

  return (
    <div className="absolute inset-0 bg-[var(--bg-surface)] z-10 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] flex-shrink-0">
        <span className="text-xs font-semibold text-[var(--text-primary)]">Manage Categories</span>
        <button
          onClick={onClose}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X size={13} />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {local.map(cat => (
          <div
            key={cat.id}
            className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[var(--bg-overlay)] group"
          >
            {/* Drag handle placeholder (visual only) */}
            <GripVertical size={12} className="text-[var(--text-muted)] opacity-40 flex-shrink-0" />

            {/* Color swatch / picker */}
            <div className="relative flex-shrink-0">
              <div
                className="w-3.5 h-3.5 rounded-full border border-white/20 cursor-pointer"
                style={{ backgroundColor: cat.color }}
                title="Change color"
              />
              {/* Color picker on edit */}
              {editingId === cat.id && (
                <div className="absolute left-0 top-5 z-20 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg p-2 shadow-xl grid grid-cols-6 gap-1">
                  {COLOR_PALETTE.map(col => (
                    <button
                      key={col}
                      className={cn(
                        'w-4 h-4 rounded-full border-2 transition-transform hover:scale-110',
                        cat.color === col ? 'border-white' : 'border-transparent'
                      )}
                      style={{ backgroundColor: col }}
                      onClick={() => updateColor(cat.id, col)}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Label (editable inline) */}
            {editingId === cat.id ? (
              <input
                autoFocus
                className="flex-1 bg-[var(--bg-overlay)] text-[11px] text-[var(--text-primary)] px-1.5 py-0.5 rounded outline-none border border-[var(--accent-purple)]"
                value={cat.label}
                onChange={e => updateLabel(cat.id, e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditingId(null)
                }}
              />
            ) : (
              <span
                className="flex-1 text-[11px] text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
                onClick={() => setEditingId(cat.id)}
              >
                {cat.label}
              </span>
            )}

            {/* Edit / confirm button */}
            <button
              className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--accent-purple)] transition-opacity"
              onClick={() => setEditingId(editingId === cat.id ? null : cat.id)}
              title={editingId === cat.id ? 'Done' : 'Edit'}
            >
              {editingId === cat.id ? <Check size={11} /> : <Settings2 size={11} />}
            </button>

            {/* Delete (disabled for built-in categories) */}
            {defaultIds.has(cat.id) ? (
              <span className="text-[9px] text-[var(--text-muted)] opacity-40 flex-shrink-0">built-in</span>
            ) : (
              <button
                className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-opacity"
                onClick={() => deleteCategory(cat.id)}
                title="Delete category"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        ))}

        {/* Add new category row */}
        {addingNew ? (
          <div className="flex flex-col gap-1.5 px-2 py-2 border border-[var(--border)] rounded-lg mt-2">
            <input
              ref={labelInputRef}
              autoFocus
              placeholder="Category name…"
              value={newLabel}
              onChange={e => setNewLabel(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') addCategory(); if (e.key === 'Escape') setAddingNew(false) }}
              className="bg-[var(--bg-overlay)] text-[11px] text-[var(--text-primary)] px-2 py-1 rounded outline-none border border-[var(--border)] focus:border-[var(--accent-purple)]"
            />
            <div className="flex gap-1 flex-wrap">
              {COLOR_PALETTE.map(col => (
                <button
                  key={col}
                  className={cn(
                    'w-4 h-4 rounded-full border-2 transition-transform hover:scale-110',
                    newColor === col ? 'border-white' : 'border-transparent'
                  )}
                  style={{ backgroundColor: col }}
                  onClick={() => setNewColor(col)}
                />
              ))}
            </div>
            <div className="flex gap-1.5 mt-0.5">
              <button
                onClick={addCategory}
                disabled={!newLabel.trim()}
                className="flex-1 py-1 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded text-[10px] font-medium disabled:opacity-40"
              >
                Add
              </button>
              <button
                onClick={() => setAddingNew(false)}
                className="px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-[10px]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAddingNew(true)}
            className="flex items-center gap-1.5 w-full px-2 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--accent-purple)] hover:bg-[var(--bg-overlay)] rounded transition-colors mt-1"
          >
            <Plus size={11} />
            Add category
          </button>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex gap-2 px-3 py-2.5 border-t border-[var(--border)] flex-shrink-0">
        <button
          onClick={commit}
          className="flex-1 py-1.5 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded text-[11px] font-medium hover:opacity-90"
        >
          Save
        </button>
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-[11px]"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function SynthesisView({ project, onJumpToSource, onCategoriesChange }: SynthesisViewProps) {
  const [showCategoryManager, setShowCategoryManager] = useState(false)

  // Always show ALL categories: merge DEFAULT_CATEGORIES with any user-added ones.
  // This guarantees all columns appear even if the saved project predates the full
  // default palette, or if the repair useEffect in page.tsx hasn't fired yet.
  const effectiveCategories = useMemo(() => {
    // Start with project categories (which may include user customisations to defaults)
    const result = [...project.categories]
    // Append any defaults that are completely absent
    for (const def of DEFAULT_CATEGORIES) {
      if (!result.some(c => c.id === def.id)) result.push(def)
    }
    return result
  }, [project.categories])

  // Build a flat list of all annotations across all documents
  const allAnnotations = useMemo(() => {
    const result: Array<{ annotation: UxrAnnotation; docTitle: string }> = []
    for (const doc of Object.values(project.documents)) {
      for (const ann of Object.values(doc.annotations)) {
        result.push({ annotation: ann, docTitle: doc.title })
      }
    }
    return result
  }, [project.documents])

  // Group by categoryId
  const byCategory = useMemo(() => {
    const map = new Map<string, Array<{ annotation: UxrAnnotation; docTitle: string }>>()
    for (const cat of effectiveCategories) {
      map.set(cat.id, [])
    }
    for (const item of allAnnotations) {
      const bucket = map.get(item.annotation.categoryId)
      if (bucket) {
        bucket.push(item)
      } else {
        const fallback = map.get('__unknown') ?? []
        fallback.push(item)
        map.set('__unknown', fallback)
      }
    }
    return map
  }, [allAnnotations, effectiveCategories])

  const totalAnnotations = allAnnotations.length
  const totalDocs = Object.keys(project.documents).length

  return (
    <div className="flex flex-col w-full h-full overflow-hidden relative">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border)] flex-shrink-0">
        <div>
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">{project.name}</h2>
          <p className="text-[0.65rem] text-[var(--text-muted)] mt-0.5">
            {totalAnnotations} annotation{totalAnnotations !== 1 ? 's' : ''} across{' '}
            {totalDocs} document{totalDocs !== 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={() => setShowCategoryManager(true)}
          title="Manage categories"
          className="text-[var(--text-muted)] hover:text-[var(--accent-purple)] transition-colors"
        >
          <Settings2 size={13} />
        </button>
      </div>

      {/* Kanban board */}
      {totalDocs === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-[var(--text-muted)] text-xs text-center max-w-xs">
            Open a file in annotation mode to start coding research data.
            Annotations will appear here grouped by category.
          </p>
        </div>
      ) : (
        <div className="synthesis-board flex-1 min-h-0">
          {effectiveCategories.map(cat => (
            <CategoryColumn
              key={cat.id}
              category={cat}
              annotations={byCategory.get(cat.id) ?? []}
              onJump={onJumpToSource}
            />
          ))}
          {(byCategory.get('__unknown')?.length ?? 0) > 0 && (
            <CategoryColumn
              category={{ id: '__unknown', label: 'Uncategorised', color: '#6c7086' }}
              annotations={byCategory.get('__unknown') ?? []}
              onJump={onJumpToSource}
            />
          )}
        </div>
      )}

      {/* Category manager overlay */}
      {showCategoryManager && (
        <CategoryManager
          categories={project.categories}
          onChange={cats => {
            onCategoriesChange(cats)
            setShowCategoryManager(false)
          }}
          onClose={() => setShowCategoryManager(false)}
        />
      )}
    </div>
  )
}
