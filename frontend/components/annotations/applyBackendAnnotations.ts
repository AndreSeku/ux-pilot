/**
 * applyBackendAnnotations
 *
 * Takes the AI response (array of AiAnnotation with quote strings) and
 * injects them as annotation marks into a live TipTap editor instance.
 *
 * Strategy — quote-based anchoring (NOT character offsets):
 *   1. Extract plain text from the current document.
 *   2. For each AI annotation, search for the quote string in the plain text.
 *   3. If found, map the plain-text offset → ProseMirror doc position.
 *   4. Set the annotation mark at that range.
 *   5. If the exact quote is not found, try fuzzy disambiguation using
 *      contextBefore / contextAfter to handle minor whitespace differences.
 *
 * This is robust against:
 *   - LLM hallucinated character offsets (we ignore them)
 *   - Minor whitespace normalisation differences
 *   - Multiple occurrences of the same quote (disambiguated via context)
 */

import type { Editor } from '@tiptap/react'
import type { AiAnnotation, UxrAnnotation, UxrCategory } from '@/lib/uxr'

// ─── Plain-text → ProseMirror position mapping ───────────────────────────────

interface TextMapping {
  text: string
  /** mapping[i] = ProseMirror doc position for the i-th character in text */
  posMap: number[]
}

function buildTextMapping(editor: Editor): TextMapping {
  const posMap: number[] = []
  const parts: string[] = []

  editor.state.doc.descendants((node, pos) => {
    if (node.isText) {
      const text = node.text ?? ''
      for (let i = 0; i < text.length; i++) {
        parts.push(text[i])
        posMap.push(pos + i)
      }
    } else if (node.isBlock && parts.length > 0) {
      // Insert a newline between blocks so quotes spanning paragraph joins work
      parts.push('\n')
      posMap.push(pos)
    }
  })

  return { text: parts.join(''), posMap }
}

// ─── Quote search with context disambiguation ─────────────────────────────────

interface MatchResult {
  from: number  // ProseMirror from position
  to: number    // ProseMirror to position (exclusive)
  textFrom: number  // plain-text index
}

function findQuote(
  mapping: TextMapping,
  quote: string,
  contextBefore?: string,
  contextAfter?: string,
  usedRanges: Array<[number, number]> = []
): MatchResult | null {
  const { text, posMap } = mapping
  const normalised = quote.trim()
  if (!normalised) return null

  // Collect all occurrence start indices
  const occurrences: number[] = []
  let searchFrom = 0
  while (true) {
    const idx = text.indexOf(normalised, searchFrom)
    if (idx === -1) break
    occurrences.push(idx)
    searchFrom = idx + 1
  }

  if (occurrences.length === 0) {
    // Fuzzy fallback: try trimming each word from ends until a match
    const words = normalised.split(/\s+/)
    for (let trim = 1; trim < Math.min(4, Math.floor(words.length / 2)); trim++) {
      const shorter = words.slice(trim, words.length - trim).join(' ')
      if (shorter.length < 6) break
      const idx = text.indexOf(shorter)
      if (idx !== -1) occurrences.push(idx)
      if (occurrences.length) break
    }
    if (!occurrences.length) return null
  }

  // Filter out already-annotated ranges (to avoid stacking identical annotations)
  const free = occurrences.filter(idx =>
    !usedRanges.some(([a, b]) => idx < b && idx + normalised.length > a)
  )
  const candidates = free.length > 0 ? free : occurrences

  // Disambiguate by context if multiple candidates
  let best = candidates[0]
  if (candidates.length > 1 && (contextBefore || contextAfter)) {
    let bestScore = -1
    for (const idx of candidates) {
      let score = 0
      if (contextBefore) {
        const pre = text.slice(Math.max(0, idx - contextBefore.length - 5), idx)
        if (pre.includes(contextBefore.trim().slice(-20))) score += 2
      }
      if (contextAfter) {
        const post = text.slice(idx + normalised.length, idx + normalised.length + contextAfter.length + 5)
        if (post.includes(contextAfter.trim().slice(0, 20))) score += 2
      }
      if (score > bestScore) { bestScore = score; best = idx }
    }
  }

  const textFrom = best
  const textTo = best + normalised.length

  // Map plain-text indices to ProseMirror positions
  const from = posMap[textFrom]
  // to is exclusive — posMap[textTo - 1] + 1 gives the position after the last char
  const to = textTo <= posMap.length ? (posMap[textTo - 1] ?? posMap[posMap.length - 1]) + 1 : posMap[posMap.length - 1] + 1

  return { from, to, textFrom }
}

// ─── Main function ────────────────────────────────────────────────────────────

/**
 * Applies AI-generated annotations to a live TipTap editor.
 *
 * @param editor      - Live TipTap editor instance
 * @param aiAnnotations - Array from the backend AnnotateResponse
 * @param categories  - Full category palette (to look up colors)
 * @param docId       - Document id for the created UxrAnnotation records
 * @returns Array of UxrAnnotation objects that were successfully applied
 */
export function applyBackendAnnotations(
  editor: Editor,
  aiAnnotations: AiAnnotation[],
  categories: UxrCategory[],
  docId: string
): UxrAnnotation[] {
  const mapping = buildTextMapping(editor)
  const applied: UxrAnnotation[] = []
  const usedRanges: Array<[number, number]> = []

  // Sort by confidence descending so high-confidence annotations get priority
  // in case of overlapping quotes
  const sorted = [...aiAnnotations].sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))

  for (const ai of sorted) {
    const category = categories.find(c => c.id === ai.categoryId)
    if (!category) {
      console.warn(`[applyBackendAnnotations] unknown categoryId: ${ai.categoryId}`)
      continue
    }

    const match = findQuote(
      mapping,
      ai.quote,
      ai.positionHint?.contextBefore,
      ai.positionHint?.contextAfter,
      usedRanges
    )

    if (!match) {
      console.warn(`[applyBackendAnnotations] quote not found in document: "${ai.quote.slice(0, 60)}…"`)
      continue
    }

    const annotationId = crypto.randomUUID()

    // Apply the mark to the editor
    editor
      .chain()
      .setTextSelection({ from: match.from, to: match.to })
      .setAnnotation({
        annotationId,
        color: category.color,
        source: 'ai',
      })
      .run()

    usedRanges.push([match.textFrom, match.textFrom + ai.quote.trim().length])

    const annotation: UxrAnnotation = {
      id: annotationId,
      categoryId: ai.categoryId,
      quote: ai.quote,
      comment: ai.comment,
      source: 'ai',
      confidence: ai.confidence,
      docId,
      createdAt: new Date().toISOString(),
      positionHint: ai.positionHint,
    }

    applied.push(annotation)
  }

  // Restore cursor to start after bulk injection
  editor.commands.setTextSelection(0)

  return applied
}
