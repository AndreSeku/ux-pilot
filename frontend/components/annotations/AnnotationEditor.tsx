'use client'

/**
 * AnnotationEditor — TipTap-based document editor with inline annotation support.
 *
 * Responsibilities:
 *   - Renders a TipTap editor loaded with UxrDocument content
 *   - Intercepts text selection → shows category picker popover
 *   - Emits annotation CRUD events upward (onAnnotationCreate / onAnnotationDelete)
 *   - Provides an imperative handle (ref) so parent can call:
 *       editor.jumpTo(annotationId)    — scroll+highlight a mark
 *       editor.applyAnnotations(list) — bulk-inject AI annotations
 *
 * Annotation tooltip interaction model:
 *   - Click a mark  → opens a pinned tooltip listing ALL annotations on that span
 *   - Click same mark again, press Escape, click X, or click outside → closes it
 *   - No hover-based show/hide
 */

import {
  useEditor,
  EditorContent,
} from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useRef, useImperativeHandle, forwardRef, useState, useCallback } from 'react'
import { AnnotationMark, AnnotationMarkAttrs } from './AnnotationMark'
import { applyBackendAnnotations } from './applyBackendAnnotations'
import type { UxrAnnotation, UxrCategory, AiAnnotation } from '@/lib/uxr'
import { Tag, X, Cpu } from 'lucide-react'

// ─── Imperative handle exposed to parent via ref ─────────────────────────────

export interface AnnotationEditorHandle {
  jumpTo: (annotationId: string) => void
  applyAiAnnotations: (aiAnnotations: AiAnnotation[], categories: UxrCategory[]) => UxrAnnotation[]
  getPlainText: () => string
}

// ─── Props ───────────────────────────────────────────────────────────────────

interface AnnotationEditorProps {
  docId: string
  initialContent: Record<string, unknown> | string  // TipTap JSON or plain text
  annotations: Record<string, UxrAnnotation>
  categories: UxrCategory[]
  onAnnotationCreate: (annotation: UxrAnnotation) => void
  onAnnotationDelete: (annotationId: string) => void
  onContentChange?: (content: Record<string, unknown>) => void
  readOnly?: boolean
}

// ─── Category Picker (shown in BubbleMenu on selection) ──────────────────────

function CategoryPicker({
  categories,
  onPick,
  onClose,
}: {
  categories: UxrCategory[]
  onPick: (category: UxrCategory) => void
  onClose: () => void
}) {
  return (
    <div className="annotation-bubble">
      <div className="flex items-center gap-1.5 px-2 py-1 border-b border-[var(--border)]">
        <Tag size={10} className="text-[var(--text-muted)]" />
        <span className="text-[10px] text-[var(--text-muted)]">Code as</span>
        <button onClick={onClose} className="ml-auto text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          <X size={10} />
        </button>
      </div>
      <div className="flex flex-col py-1">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => onPick(cat)}
            className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)] hover:text-[var(--text-primary)] transition-colors text-left"
          >
            <span
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: cat.color }}
            />
            {cat.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Annotation Tooltip (pinned on click, lists all overlapping annotations) ──

function AnnotationTooltip({
  annotations,
  categories,
  onDelete,
  onClose,
  style,
}: {
  annotations: UxrAnnotation[]
  categories: UxrCategory[]
  onDelete: (annotationId: string) => void
  onClose: () => void
  style: React.CSSProperties
}) {
  return (
    <div
      className="annotation-tooltip"
      style={style}
      // Prevent clicks inside from bubbling to the document dismiss handler
      onMouseDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[9px] text-[var(--text-muted)] uppercase tracking-wider">
          {annotations.length === 1 ? 'Annotation' : `${annotations.length} annotations`}
        </span>
        <button
          onClick={onClose}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X size={10} />
        </button>
      </div>

      {/* One row per annotation */}
      <div className="flex flex-col gap-2">
        {annotations.map((annotation, i) => {
          const category = categories.find(c => c.id === annotation.categoryId)
          return (
            <div
              key={annotation.id}
              className={
                i < annotations.length - 1
                  ? 'pb-2 border-b border-[var(--border)]'
                  : ''
              }
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                {category && (
                  <span
                    className="text-[9px] px-1.5 py-0.5 rounded-full font-medium"
                    style={{ backgroundColor: `${category.color}30`, color: category.color }}
                  >
                    {category.label}
                  </span>
                )}
                {annotation.source === 'ai' && (
                  <span className="text-[9px] text-[var(--text-muted)] flex items-center gap-0.5">
                    <Cpu size={8} /> AI
                  </span>
                )}
                {annotation.confidence !== undefined && (
                  <span className="text-[9px] text-[var(--text-muted)]">
                    {Math.round(annotation.confidence * 100)}%
                  </span>
                )}
              </div>
              {annotation.comment && (
                <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed mb-0.5">
                  {annotation.comment}
                </p>
              )}
              <button
                onClick={() => onDelete(annotation.id)}
                className="text-[9px] text-[var(--accent-red)] hover:underline block"
              >
                Remove
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Helper: collect all annotation ids from nested mark elements at a click ──

/**
 * Given the clicked DOM element, walk up through all ancestor `mark` elements
 * that carry `data-annotation-id` and return the full set of ids.
 * This is necessary because overlapping TipTap marks nest as nested <mark> tags.
 */
function getAnnotationIdsAtTarget(target: HTMLElement): string[] {
  const ids: string[] = []
  let el: HTMLElement | null = target
  while (el) {
    if (el.tagName === 'MARK' && el.hasAttribute('data-annotation-id')) {
      const id = el.getAttribute('data-annotation-id')!
      if (!ids.includes(id)) ids.push(id)
    }
    el = el.parentElement
  }
  return ids
}

// ─── Main Component ───────────────────────────────────────────────────────────

export const AnnotationEditor = forwardRef<AnnotationEditorHandle, AnnotationEditorProps>(
  function AnnotationEditor(
    {
      docId,
      initialContent,
      annotations,
      categories,
      onAnnotationCreate,
      onAnnotationDelete,
      onContentChange,
      readOnly = false,
    },
    ref
  ) {
    const [showPicker, setShowPicker] = useState(false)

    // Pinned tooltip: stores the list of annotation ids visible at the clicked span
    const [pinnedState, setPinnedState] = useState<{
      annotationIds: string[]
      rect: DOMRect
    } | null>(null)

    // Stable key for toggle detection — sorted ids joined
    const pinnedKeyRef = useRef<string | null>(null)

    const annotationsRef = useRef(annotations)
    useEffect(() => { annotationsRef.current = annotations }, [annotations])

    const categoriesRef = useRef(categories)
    useEffect(() => { categoriesRef.current = categories }, [categories])

    const closeTooltip = useCallback(() => {
      setPinnedState(null)
      pinnedKeyRef.current = null
    }, [])

    // ── TipTap editor ──────────────────────────────────────────────────────
    const editor = useEditor({
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({}),
        AnnotationMark,
      ],
      content: typeof initialContent === 'string'
        ? `<p>${initialContent.split('\n').join('</p><p>')}</p>`
        : initialContent,
      editable: !readOnly,
      editorProps: {
        attributes: {
          class: 'annotation-editor-content',
          spellcheck: 'false',
        },
        handleDOMEvents: {
          click: (_view, event) => {
            const target = event.target as HTMLElement
            const ids = getAnnotationIdsAtTarget(target)

            if (ids.length === 0) {
              closeTooltip()
              return false
            }

            // Toggle if clicking the exact same set of marks
            const key = [...ids].sort().join(',')
            if (pinnedKeyRef.current === key) {
              closeTooltip()
              return false
            }

            // Find the outermost mark element for positioning
            let markEl: HTMLElement | null = target
            while (markEl && !(markEl.tagName === 'MARK' && markEl.hasAttribute('data-annotation-id'))) {
              markEl = markEl.parentElement
            }
            // Walk up to the outermost mark
            while (
              markEl?.parentElement?.tagName === 'MARK' &&
              markEl.parentElement.hasAttribute('data-annotation-id')
            ) {
              markEl = markEl.parentElement
            }

            pinnedKeyRef.current = key
            setPinnedState({ annotationIds: ids, rect: markEl!.getBoundingClientRect() })
            return false
          },
        },
      },
      onUpdate: ({ editor }) => {
        onContentChange?.(editor.getJSON() as Record<string, unknown>)
      },
    })

    // Close on Escape
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') closeTooltip()
      }
      document.addEventListener('keydown', onKeyDown)
      return () => document.removeEventListener('keydown', onKeyDown)
    }, [closeTooltip])

    // Close if all pinned annotations were deleted externally
    useEffect(() => {
      if (!pinnedState) return
      const stillExists = pinnedState.annotationIds.some(id => annotations[id])
      if (!stillExists) closeTooltip()
    }, [annotations, pinnedState, closeTooltip])

    // ── Create annotation from selection ──────────────────────────────────
    const handleCategoryPick = useCallback((category: UxrCategory) => {
      if (!editor) return
      const { from, to } = editor.state.selection
      if (from === to) return

      const quote = editor.state.doc.textBetween(from, to, ' ')
      if (!quote.trim()) return

      const contextBefore = editor.state.doc.textBetween(Math.max(0, from - 40), from, ' ')
      const contextAfter = editor.state.doc.textBetween(to, Math.min(editor.state.doc.content.size, to + 40), ' ')

      const annotation: UxrAnnotation = {
        id: crypto.randomUUID(),
        categoryId: category.id,
        quote,
        comment: '',
        source: 'user',
        docId,
        createdAt: new Date().toISOString(),
        positionHint: { contextBefore, contextAfter },
      }

      const attrs: AnnotationMarkAttrs = {
        annotationId: annotation.id,
        color: category.color,
        source: 'user',
      }

      editor.chain().focus().setAnnotation(attrs).run()
      onAnnotationCreate(annotation)
      setShowPicker(false)
    }, [editor, docId, onAnnotationCreate])

    // ── Imperative handle ──────────────────────────────────────────────────
    useImperativeHandle(ref, () => ({
      jumpTo(annotationId: string) {
        if (!editor) return
        let targetPos: number | null = null
        editor.state.doc.descendants((node, pos) => {
          if (targetPos !== null) return false
          for (const mark of node.marks) {
            if (mark.type.name === 'annotation' && mark.attrs.annotationId === annotationId) {
              targetPos = pos
              return false
            }
          }
        })
        if (targetPos !== null) {
          editor.commands.focus()
          editor.commands.setTextSelection(targetPos)
          const domAtPos = editor.view.domAtPos(targetPos)
          domAtPos.node.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      },

      applyAiAnnotations(aiAnnotations: AiAnnotation[], cats: UxrCategory[]): UxrAnnotation[] {
        if (!editor) return []
        return applyBackendAnnotations(editor, aiAnnotations, cats, docId)
          .map(ann => {
            onAnnotationCreate(ann)
            return ann
          })
      },

      getPlainText(): string {
        return editor?.getText() ?? ''
      },
    }), [editor, onAnnotationCreate, docId])

    if (!editor) return null

    // Resolve annotation objects for the pinned tooltip
    const pinnedAnnotations: UxrAnnotation[] = pinnedState
      ? pinnedState.annotationIds
          .map(id => annotations[id])
          .filter((a): a is UxrAnnotation => a !== undefined)
      : []

    return (
      <div className="annotation-editor-root">
        {/* ── BubbleMenu — appears on text selection ── */}
        <BubbleMenu
          editor={editor}
          shouldShow={({ from, to }: { from: number; to: number }) => {
            return from !== to && !readOnly
          }}
        >
          {showPicker ? (
            <CategoryPicker
              categories={categories}
              onPick={handleCategoryPick}
              onClose={() => setShowPicker(false)}
            />
          ) : (
            <button
              onClick={() => setShowPicker(true)}
              className="annotation-bubble annotation-bubble--trigger"
            >
              <Tag size={11} className="text-[var(--accent-purple)]" />
              <span className="text-[11px] text-[var(--text-primary)]">Annotate</span>
            </button>
          )}
        </BubbleMenu>

        {/* ── Editor ── */}
        <EditorContent editor={editor} className="flex-1 overflow-y-auto" />

        {/* ── Pinned annotation tooltip ── */}
        {pinnedState && pinnedAnnotations.length > 0 && (
          <AnnotationTooltip
            annotations={pinnedAnnotations}
            categories={categories}
            onDelete={(annotationId) => {
              editor.commands.removeAnnotation(annotationId)
              onAnnotationDelete(annotationId)
              // Remove just that id from the pinned list; close if none left
              const remaining = pinnedState.annotationIds.filter(id => id !== annotationId)
              if (remaining.length === 0) {
                closeTooltip()
              } else {
                pinnedKeyRef.current = [...remaining].sort().join(',')
                setPinnedState({ ...pinnedState, annotationIds: remaining })
              }
            }}
            onClose={closeTooltip}
            style={{
              position: 'fixed',
              top: pinnedState.rect.bottom + 6,
              left: pinnedState.rect.left,
              zIndex: 9999,
            }}
          />
        )}
      </div>
    )
  }
)
