import { getApiBase } from './utils'
import type { AnnotateRequest, AnnotateResponse, UxrCategory } from './uxr'

export interface FileNode {
  name: string
  path: string
  is_dir: boolean
  children?: FileNode[]
  size?: number
  extension?: string
}

export interface AgentStep {
  toolName: string
  label: string
  status: 'running' | 'done'
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolResult?: AnalysisResult
  toolName?: string
  agentSteps?: AgentStep[]
  suggestedActions?: string[]
  reasoning?: string
  timestamp: Date
}

export interface AnalysisResult {
  id: string
  analysis_type: string
  title: string
  summary: string
  data: Record<string, unknown>
  visualization_type: string
  created_at: string
  source_files: string[]
}

export async function fetchFiles(path: string): Promise<FileNode> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/files?path=${encodeURIComponent(path)}`)
  if (!res.ok) throw new Error('Failed to load files')
  return res.json()
}

export async function fetchFileContent(path: string): Promise<{ content: string }> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/files/content?path=${encodeURIComponent(path)}`)
  if (!res.ok) throw new Error('Failed to load file')
  return res.json()
}

export async function fetchResults(projectPath: string): Promise<AnalysisResult[]> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/results?project_path=${encodeURIComponent(projectPath)}`)
  if (!res.ok) throw new Error('Failed to load results')
  const data = await res.json()
  return data.results
}

export async function deleteResult(resultId: string, projectPath: string): Promise<void> {
  const base = await getApiBase()
  await fetch(`${base}/api/results/${resultId}?project_path=${encodeURIComponent(projectPath)}`, {
    method: 'DELETE'
  })
}

export async function fetchConfig(): Promise<Record<string, unknown>> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/config`)
  if (!res.ok) throw new Error('Failed to load config')
  return res.json()
}

export async function updateConfig(config: Record<string, unknown>): Promise<void> {
  const base = await getApiBase()
  await fetch(`${base}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  })
}

export async function fetchOllamaModels(apiBase?: string): Promise<{ models: string[]; error?: string }> {
  const base = await getApiBase()
  const url = apiBase
    ? `${base}/api/ollama/models?api_base=${encodeURIComponent(apiBase)}`
    : `${base}/api/ollama/models`
  try {
    const res = await fetch(url)
    if (!res.ok) return { models: [] }
    return res.json()
  } catch {
    return { models: [] }
  }
}


export async function getWorkspaceCategories(workspacePath: string): Promise<UxrCategory[]> {
  try {
    const base = await getApiBase()
    const res = await fetch(`${base}/api/workspace/categories?workspace_path=${encodeURIComponent(workspacePath)}`)
    if (!res.ok) return []
    const data = await res.json()
    return data.categories as UxrCategory[]
  } catch {
    return []
  }
}

export async function saveWorkspaceCategories(workspacePath: string, categories: UxrCategory[]): Promise<void> {
  const base = await getApiBase()
  await fetch(
    `${base}/api/workspace/categories?workspace_path=${encodeURIComponent(workspacePath)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categories }),
    }
  )
}


export async function annotateDocument(request: AnnotateRequest): Promise<AnnotateResponse> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/annotate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText)
    throw new Error(`Annotation request failed: ${detail}`)
  }
  return res.json()
}


export async function* streamChat(
  message: string,
  projectPath: string | null,
  selectedFiles: string[],
  conversationId: string | null
): AsyncGenerator<{ type: string; content?: string; result?: AnalysisResult; tool?: string; conversation_id?: string; error?: string }> {
  const base = await getApiBase()
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      project_path: projectPath,
      selected_files: selectedFiles,
      conversation_id: conversationId,
    }),
  })

  if (!res.ok) throw new Error('Chat request failed')
  if (!res.body) return

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6))
          yield data
        } catch {
          // skip malformed
        }
      }
    }
  }
}
