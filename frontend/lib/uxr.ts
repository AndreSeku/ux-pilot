/**
 * uxr.ts — Core data model for UX Pilot annotation system
 *
 * The .uxr format is the single source of truth for a research document.
 * It stores:
 *   - The document content as a TipTap/ProseMirror JSON document
 *   - All annotations (user + AI) as a flat array keyed by id
 *   - Category definitions (palette of semantic codes)
 *
 * Design decisions:
 *   - Annotations are stored OUTSIDE the document node tree as a separate
 *     index. The TipTap document only stores `annotationId` references inside
 *     custom marks. This means edits never corrupt annotations — the quote
 *     text is preserved in the annotation record itself and the mark is the
 *     only thing that can drift (recoverable via re-anchoring on quote search).
 *   - AI annotations carry the `quote` field (exact extracted text). The
 *     frontend uses quote-search to anchor marks, never raw character offsets,
 *     because LLMs hallucinate offsets but rarely hallucinate the quote itself.
 */

// ─── Category ───────────────────────────────────────────────────────────────

export interface UxrCategory {
  id: string           // uuid
  label: string        // e.g. "Pain Point", "Motivation", "Behaviour"
  color: string        // hex, e.g. "#f38ba8"
  description?: string
}

// ─── Annotation ─────────────────────────────────────────────────────────────

export type AnnotationSource = 'user' | 'ai'

export interface UxrAnnotation {
  id: string               // uuid — also stored as the TipTap mark attribute
  categoryId: string       // → UxrCategory.id
  quote: string            // exact text that was annotated (immutable snapshot)
  comment: string          // researcher note or AI rationale
  source: AnnotationSource
  confidence?: number      // 0-1, AI only
  docId: string            // which document this belongs to
  createdAt: string        // ISO 8601
  // Position hint — used for initial placement only; NOT used as truth after
  // edits. The TipTap mark is the authoritative position.
  positionHint?: {
    contextBefore: string  // ≤40 chars before quote, for disambiguation
    contextAfter: string   // ≤40 chars after quote
  }
}

// ─── Document ───────────────────────────────────────────────────────────────

export interface UxrDocument {
  id: string
  title: string
  filePath: string          // original source file path
  content: Record<string, unknown>  // TipTap JSON doc (ProseMirror schema)
  annotations: Record<string, UxrAnnotation>  // keyed by annotation.id
  createdAt: string
  updatedAt: string
}

// ─── Project ────────────────────────────────────────────────────────────────

export interface UxrProject {
  version: '1'
  id: string
  name: string
  categories: UxrCategory[]
  documents: Record<string, UxrDocument>  // keyed by doc.id
  createdAt: string
  updatedAt: string
}

// ─── Default category palette ───────────────────────────────────────────────

export const DEFAULT_CATEGORIES: UxrCategory[] = [
  { id: 'pain-point',   label: 'Pain Point',   color: '#f38ba8', description: 'Frustrations, blockers, negative experiences' },
  { id: 'motivation',   label: 'Motivation',   color: '#a6e3a1', description: 'Goals, desires, what drives the user' },
  { id: 'behaviour',    label: 'Behaviour',    color: '#89b4fa', description: 'What the user actually does' },
  { id: 'need',         label: 'Need',         color: '#f9e2af', description: 'Explicit or latent user needs' },
  { id: 'insight',      label: 'Insight',      color: '#cba6f7', description: 'Synthesised observations, "aha" moments' },
  { id: 'quote',        label: 'Notable Quote', color: '#94e2d5', description: 'Verbatim quotes worth highlighting' },
]

// ─── API Contract ────────────────────────────────────────────────────────────
//
// POST /api/annotate
// Request → AnnotateRequest
// Response → AnnotateResponse
//
// The Python backend receives raw text + a focus prompt.
// It returns annotations with quotes (not offsets) for robustness.

export interface AnnotateRequest {
  docId: string
  text: string              // plain text extracted from the document
  focus: string             // e.g. "Find all pain points and frustrations"
  categories: UxrCategory[] // send the palette so the AI can pick category ids
  existingAnnotationIds?: string[]  // so AI doesn't duplicate
}

export interface AiAnnotation {
  // No `id` — the frontend generates stable ids on receipt
  categoryId: string        // must match one of the sent categories
  quote: string             // EXACT substring of `text` — used for anchoring
  comment: string           // AI rationale / summary
  confidence: number        // 0.0 – 1.0
  positionHint: {
    contextBefore: string
    contextAfter: string
  }
}

export interface AnnotateResponse {
  docId: string
  annotations: AiAnnotation[]
  modelUsed: string
  focusUsed: string
}
