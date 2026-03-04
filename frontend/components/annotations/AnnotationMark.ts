/**
 * AnnotationMark — TipTap custom mark extension
 *
 * Stores annotation metadata directly in the ProseMirror node tree as a mark.
 * Only `annotationId` and `color` live in the mark — all other metadata
 * (category, comment, source, quote) lives in UxrDocument.annotations[id].
 *
 * This separation means:
 *   - The document JSON stays lean
 *   - Annotation metadata can be updated without touching the doc content
 *   - Multiple overlapping annotations are handled by ProseMirror's mark stack
 */

import { Mark, mergeAttributes } from '@tiptap/core'

export interface AnnotationMarkAttrs {
  annotationId: string
  color: string        // hex — stored in mark so rendering is self-contained
  source: 'user' | 'ai'
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    annotation: {
      /** Set an annotation mark on the current selection */
      setAnnotation: (attrs: AnnotationMarkAttrs) => ReturnType
      /** Remove a specific annotation mark by id from the entire document */
      removeAnnotation: (annotationId: string) => ReturnType
    }
  }
}

export const AnnotationMark = Mark.create<Record<string, never>, Record<string, never>>({
  name: 'annotation',

  // Annotations can overlap — ProseMirror normally de-dupes marks of the same
  // type. `spanning: false` + keepOnSplit ensures marks survive Enter presses.
  inclusive: false,
  excludes: '',  // allow overlapping annotation marks

  addAttributes() {
    return {
      annotationId: {
        default: null,
        parseHTML: el => el.getAttribute('data-annotation-id'),
        renderHTML: attrs => ({ 'data-annotation-id': attrs.annotationId }),
      },
      color: {
        default: '#cba6f7',
        parseHTML: el => el.getAttribute('data-annotation-color'),
        renderHTML: attrs => ({ 'data-annotation-color': attrs.color }),
      },
      source: {
        default: 'user',
        parseHTML: el => el.getAttribute('data-annotation-source'),
        renderHTML: attrs => ({ 'data-annotation-source': attrs.source }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'mark[data-annotation-id]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const { color, source } = HTMLAttributes as AnnotationMarkAttrs & Record<string, string>
    return [
      'mark',
      mergeAttributes(HTMLAttributes, {
        class: 'uxr-annotation',
        style: [
          `background-color: ${color}26`,   // 15% opacity fill
          `border-bottom: 2px solid ${color}`,
          `border-radius: 2px`,
          source === 'ai' ? 'border-bottom-style: dashed' : '',
        ].filter(Boolean).join(';'),
      }),
      0,
    ]
  },

  addCommands() {
    return {
      setAnnotation: (attrs: AnnotationMarkAttrs) => ({ commands }) => {
        return commands.setMark(this.name, attrs)
      },

      removeAnnotation: (annotationId: string) => ({ tr, dispatch, state }) => {
        // Walk the entire document and remove any mark whose annotationId matches
        let found = false
        state.doc.descendants((node, pos) => {
          node.marks.forEach(mark => {
            if (
              mark.type.name === 'annotation' &&
              mark.attrs.annotationId === annotationId
            ) {
              found = true
              if (dispatch) {
                const from = pos
                const to = pos + node.nodeSize
                tr.removeMark(from, to, mark)
              }
            }
          })
        })
        if (dispatch && found) dispatch(tr)
        return found
      },
    }
  },
})
