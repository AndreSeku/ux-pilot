'use client'

/**
 * useUxrProject — central state hook for the UX Pilot annotation system.
 *
 * Manages the UxrProject (documents + annotations + categories) with:
 *   - localStorage persistence keyed to the current project path
 *   - Helper actions: openDocument, addAnnotation, deleteAnnotation, updateAnnotation
 *   - Derived: getDocument(docId), getAnnotationsForDoc(docId)
 *
 * Usage in page.tsx:
 *   const { project, openDocument, addAnnotation, deleteAnnotation } = useUxrProject(projectPath)
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import type { UxrProject, UxrDocument, UxrAnnotation } from './uxr'
import { DEFAULT_CATEGORIES } from './uxr'

// ─── Storage helpers ─────────────────────────────────────────────────────────

function storageKey(projectPath: string) {
  // Stable key derived from the project path
  return `uxpilot_project:${projectPath}`
}

function loadProject(projectPath: string): UxrProject | null {
  try {
    const raw = localStorage.getItem(storageKey(projectPath))
    if (!raw) return null
    return JSON.parse(raw) as UxrProject
  } catch {
    return null
  }
}

function saveProject(project: UxrProject) {
  try {
    localStorage.setItem(storageKey(project.id), JSON.stringify(project))
  } catch {
    // localStorage can be full; silently ignore
  }
}

// ─── Initial project factory ─────────────────────────────────────────────────

function createProject(projectPath: string, name: string): UxrProject {
  const now = new Date().toISOString()
  return {
    version: '1',
    id: projectPath,   // path is the stable id (unique per machine)
    name,
    categories: DEFAULT_CATEGORIES,
    documents: {},
    createdAt: now,
    updatedAt: now,
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseUxrProjectReturn {
  project: UxrProject | null

  /**
   * Open a file as an annotatable document.
   * If the document already exists in the project, returns the existing record.
   * Otherwise creates a fresh UxrDocument from the raw file content.
   */
  openDocument: (filePath: string, title: string, rawText: string) => UxrDocument

  /** Add (or replace) an annotation in the appropriate document */
  addAnnotation: (annotation: UxrAnnotation) => void

  /** Delete an annotation by id from its document */
  deleteAnnotation: (docId: string, annotationId: string) => void

  /** Update comment / category on an existing annotation */
  updateAnnotation: (docId: string, annotationId: string, patch: Partial<UxrAnnotation>) => void

  /** Persist the current TipTap JSON content back into the document record */
  updateDocumentContent: (docId: string, content: Record<string, unknown>) => void

  /** Look up a document by id */
  getDocument: (docId: string) => UxrDocument | undefined

  /** Replace the full category palette (user customisation) */
  updateCategories: (categories: UxrProject['categories']) => void
}

export function useUxrProject(projectPath: string | null): UseUxrProjectReturn {
  const [project, setProject] = useState<UxrProject | null>(null)

  // Load or create project when projectPath changes
  useEffect(() => {
    if (!projectPath) {
      setProject(null)
      return
    }
    const existing = loadProject(projectPath)
    if (existing) {
      // Merge any DEFAULT_CATEGORIES that are missing from older saved projects.
      // This ensures all built-in categories always appear in the Synthesis view.
      const existingIds = new Set(existing.categories.map(c => c.id))
      const missing = DEFAULT_CATEGORIES.filter(c => !existingIds.has(c.id))
      const merged = missing.length > 0
        ? { ...existing, categories: [...existing.categories, ...missing] }
        : existing
      setProject(merged)
      if (missing.length > 0) saveProject(merged)
    } else {
      const name = projectPath.split('/').pop() || projectPath
      const fresh = createProject(projectPath, name)
      setProject(fresh)
      saveProject(fresh)
    }
  }, [projectPath])

  // Debounced save to localStorage — avoid hammering storage on every keystroke
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const persistProject = useCallback((updated: UxrProject) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => saveProject(updated), 600)
  }, [])

  // ── openDocument ───────────────────────────────────────────────────────────
  const openDocument = useCallback((
    filePath: string,
    title: string,
    rawText: string,
  ): UxrDocument => {
    // Use filePath as stable docId (unique within a project)
    const docId = filePath

    let existing: UxrDocument | undefined
    setProject(prev => {
      if (!prev) return prev
      if (prev.documents[docId]) {
        existing = prev.documents[docId]
        return prev
      }
      // Convert plain text to minimal TipTap doc JSON
      const paragraphs = rawText.split(/\r?\n/).map(line => ({
        type: 'paragraph',
        content: line ? [{ type: 'text', text: line }] : [],
      }))
      const content: Record<string, unknown> = {
        type: 'doc',
        content: paragraphs,
      }
      const now = new Date().toISOString()
      const doc: UxrDocument = {
        id: docId,
        title,
        filePath,
        content,
        annotations: {},
        createdAt: now,
        updatedAt: now,
      }
      const updated = {
        ...prev,
        documents: { ...prev.documents, [docId]: doc },
        updatedAt: now,
      }
      existing = doc
      persistProject(updated)
      return updated
    })

    // Return synchronously — if it was already in state, `existing` is set above.
    // If not, we need to compute it here for the caller:
    if (!existing && project) {
      if (project.documents[docId]) return project.documents[docId]
      const paragraphs = rawText.split(/\r?\n/).map(line => ({
        type: 'paragraph',
        content: line ? [{ type: 'text', text: line }] : [],
      }))
      const content: Record<string, unknown> = { type: 'doc', content: paragraphs }
      const now = new Date().toISOString()
      return {
        id: docId, title, filePath, content, annotations: {}, createdAt: now, updatedAt: now,
      }
    }

    return existing ?? {
      id: docId,
      title,
      filePath,
      content: { type: 'doc', content: [] },
      annotations: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  }, [project, persistProject])

  // ── addAnnotation ──────────────────────────────────────────────────────────
  const addAnnotation = useCallback((annotation: UxrAnnotation) => {
    setProject(prev => {
      if (!prev) return prev
      const doc = prev.documents[annotation.docId]
      if (!doc) return prev
      const now = new Date().toISOString()
      const updated: UxrProject = {
        ...prev,
        updatedAt: now,
        documents: {
          ...prev.documents,
          [annotation.docId]: {
            ...doc,
            updatedAt: now,
            annotations: {
              ...doc.annotations,
              [annotation.id]: annotation,
            },
          },
        },
      }
      persistProject(updated)
      return updated
    })
  }, [persistProject])

  // ── deleteAnnotation ───────────────────────────────────────────────────────
  const deleteAnnotation = useCallback((docId: string, annotationId: string) => {
    setProject(prev => {
      if (!prev) return prev
      const doc = prev.documents[docId]
      if (!doc) return prev
      const { [annotationId]: _removed, ...rest } = doc.annotations
      const now = new Date().toISOString()
      const updated: UxrProject = {
        ...prev,
        updatedAt: now,
        documents: {
          ...prev.documents,
          [docId]: { ...doc, updatedAt: now, annotations: rest },
        },
      }
      persistProject(updated)
      return updated
    })
  }, [persistProject])

  // ── updateAnnotation ───────────────────────────────────────────────────────
  const updateAnnotation = useCallback((
    docId: string,
    annotationId: string,
    patch: Partial<UxrAnnotation>,
  ) => {
    setProject(prev => {
      if (!prev) return prev
      const doc = prev.documents[docId]
      if (!doc) return prev
      const ann = doc.annotations[annotationId]
      if (!ann) return prev
      const now = new Date().toISOString()
      const updated: UxrProject = {
        ...prev,
        updatedAt: now,
        documents: {
          ...prev.documents,
          [docId]: {
            ...doc,
            updatedAt: now,
            annotations: {
              ...doc.annotations,
              [annotationId]: { ...ann, ...patch },
            },
          },
        },
      }
      persistProject(updated)
      return updated
    })
  }, [persistProject])

  // ── updateDocumentContent ──────────────────────────────────────────────────
  const updateDocumentContent = useCallback((
    docId: string,
    content: Record<string, unknown>,
  ) => {
    setProject(prev => {
      if (!prev) return prev
      const doc = prev.documents[docId]
      if (!doc) return prev
      const now = new Date().toISOString()
      const updated: UxrProject = {
        ...prev,
        updatedAt: now,
        documents: {
          ...prev.documents,
          [docId]: { ...doc, updatedAt: now, content },
        },
      }
      persistProject(updated)
      return updated
    })
  }, [persistProject])

  // ── getDocument ────────────────────────────────────────────────────────────
  const getDocument = useCallback((docId: string): UxrDocument | undefined => {
    return project?.documents[docId]
  }, [project])

  // ── updateCategories ───────────────────────────────────────────────────────
  const updateCategories = useCallback((categories: UxrProject['categories']) => {
    setProject(prev => {
      if (!prev) return prev
      const now = new Date().toISOString()
      const updated: UxrProject = { ...prev, categories, updatedAt: now }
      persistProject(updated)
      return updated
    })
  }, [persistProject])

  return {
    project,
    openDocument,
    addAnnotation,
    deleteAnnotation,
    updateAnnotation,
    updateDocumentContent,
    getDocument,
    updateCategories,
  }
}
