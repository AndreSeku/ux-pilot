'use client'

import { AgentStep } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'

// ── Tool → friendly label map ─────────────────────────────────────────────────
const TOOL_LABELS: Record<string, string> = {
  read_file: 'Reading file',
  write_file: 'Writing file',
  append_file: 'Appending to file',
  list_files: 'Listing files',
  affinity_diagram: 'Building affinity diagram',
  persona: 'Generating personas',
  sentiment: 'Analyzing sentiment',
  theme_clustering: 'Clustering themes',
  journey_map: 'Mapping customer journey',
}

export function toolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] ?? toolName.replace(/_/g, ' ')
}

// ── Spinner ───────────────────────────────────────────────────────────────────
function Spinner() {
  return (
    <span
      className="w-3 h-3 rounded-full border border-[var(--accent-purple)] border-t-transparent flex-shrink-0"
      style={{ animation: 'spin-slow 0.8s linear infinite' }}
    />
  )
}

// ── AgentStateIndicator ───────────────────────────────────────────────────────
// Shown while the agent is streaming and has an active tool.
// Displays the history of completed steps plus the current running step.
interface AgentStateIndicatorProps {
  steps: AgentStep[]
  currentTool: string | null
}

export function AgentStateIndicator({ steps, currentTool }: AgentStateIndicatorProps) {
  const completedSteps = steps.filter(s => s.status === 'done')
  const hasAny = completedSteps.length > 0 || currentTool

  if (!hasAny) return null

  return (
    <div className="agent-state-indicator">
      {completedSteps.map((step, i) => (
        <div key={i} className="agent-step agent-step--done">
          <Check size={9} className="text-[var(--accent-green)] flex-shrink-0" />
          <span>{step.label}</span>
        </div>
      ))}
      {currentTool && (
        <div className="agent-step agent-step--running">
          <Spinner />
          <span className={cn('animate-pulse-soft')}>{toolLabel(currentTool)}&hellip;</span>
        </div>
      )}
    </div>
  )
}
