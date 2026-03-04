'use client'

import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { File, ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Tool-call preamble pattern ────────────────────────────────────────────────
// Strips everything from the start of a tool-call preamble line up to and
// including the closing </tool_call> tag.
const TOOL_CALL_RE = /(?:^|\n)[^\n]*?<tool_call>[\s\S]*?<\/tool_call>/g

// Strips any trailing "Here's the JSON …" preamble that the LLM sometimes
// emits before a <tool_call> block when the block itself is already gone.
const PREAMBLE_RE = /\n?[^\n]{0,120}?(?:here(?:'s| is) the|calling the|using the|invoking)[^\n]*\n?/gi

// Strips role prefixes the LLM sometimes echoes ("Assistant:", "assistant:")
const ROLE_PREFIX_RE = /^(assistant|uxiiimon)\s*:\s*/i

// ── File path detection ───────────────────────────────────────────────────────
// Matches paths like /foo/bar.txt, ./foo/bar.txt, or plain filename.ext
// that appear after whitespace or at start of string.
const FILE_PATH_RE = /(?:^|(?<=\s))((?:\.?\/|\/)[^\s,;)'"<>]+\.[a-zA-Z0-9]{1,8})/g

// ── Reasoning split ───────────────────────────────────────────────────────────
// Content that appears before the first heading or paragraph of the final
// answer is treated as "reasoning". We detect it by looking for content
// that precedes the substantive response — heuristic: if total text has
// more than ~200 chars, the first 30% (up to 500 chars) that ends with a
// blank line is considered reasoning.
function splitReasoning(text: string): { reasoning: string; answer: string } {
  if (text.length < 220) return { reasoning: '', answer: text }

  // Look for a natural break: a blank line after at least 80 chars of preamble
  const blankLine = text.indexOf('\n\n')
  if (blankLine > 80 && blankLine < Math.min(500, text.length * 0.4)) {
    return {
      reasoning: text.slice(0, blankLine).trim(),
      answer: text.slice(blankLine).trim(),
    }
  }

  return { reasoning: '', answer: text }
}

// ── FilePathBadge ─────────────────────────────────────────────────────────────
function FilePathBadge({ path, onOpen }: { path: string; onOpen: (p: string) => void }) {
  const short = path.split('/').pop() || path
  return (
    <button
      onClick={() => onOpen(path)}
      title={`Open ${path}`}
      className="file-path-badge"
    >
      <File size={9} className="flex-shrink-0" />
      <span className="truncate max-w-[140px]">{short}</span>
    </button>
  )
}

// ── renderWithFilePaths ───────────────────────────────────────────────────────
// Splits plain text into segments, wrapping matched file paths with badges.
function renderWithFilePaths(
  text: string,
  onFileOpen?: (path: string) => void
): React.ReactNode[] {
  if (!onFileOpen) return [text]

  const parts: React.ReactNode[] = []
  let last = 0
  let match: RegExpExecArray | null

  FILE_PATH_RE.lastIndex = 0
  while ((match = FILE_PATH_RE.exec(text)) !== null) {
    const path = match[1]
    const start = match.index + (match[0].length - path.length)
    if (start > last) parts.push(text.slice(last, start))
    parts.push(
      <FilePathBadge key={`${path}-${start}`} path={path} onOpen={onFileOpen} />
    )
    last = start + path.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

// ── CollapseBlock ─────────────────────────────────────────────────────────────
function CollapseBlock({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="reasoning-block">
      <button
        className="reasoning-toggle"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
      >
        {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <span>{label}</span>
      </button>
      {open && (
        <div className="reasoning-body prose-ux prose-ux-compact">
          <ReactMarkdown>{typeof children === 'string' ? children : ''}</ReactMarkdown>
        </div>
      )}
    </div>
  )
}

// ── MessageRenderer ───────────────────────────────────────────────────────────
// Cleans and renders an assistant message.
//   • Strips tool_call blocks and preamble text
//   • Splits reasoning from final answer (collapsible)
//   • Wraps file paths in clickable badges
interface MessageRendererProps {
  content: string
  reasoning?: string
  onFileOpen?: (path: string) => void
}

export function MessageRenderer({ content, reasoning, onFileOpen }: MessageRendererProps) {
  // 1. Strip tool call blocks + preamble + role prefix
  let clean = content
    .replace(TOOL_CALL_RE, '')
    .replace(PREAMBLE_RE, '')
    .replace(ROLE_PREFIX_RE, '')
    .trim()

  // 2. Split auto-detected reasoning if not already provided by caller
  const explicitReasoning = reasoning && reasoning.trim()
  let answerText = clean
  let autoReasoning = ''

  if (!explicitReasoning) {
    const split = splitReasoning(clean)
    autoReasoning = split.reasoning
    answerText = split.answer
  }

  const reasoningText = explicitReasoning || autoReasoning

  return (
    <div className="message-renderer">
      {reasoningText && (
        <CollapseBlock label="Agent reasoning">{reasoningText}</CollapseBlock>
      )}
      <div className={cn('prose-ux prose-ux-compact')}>
        <ReactMarkdown
          components={{
            // Override text nodes to inject file-path badges
            p: ({ children }) => (
              <p>
                {React.Children.map(children, child => {
                  if (typeof child === 'string') {
                    return renderWithFilePaths(child, onFileOpen)
                  }
                  return child
                })}
              </p>
            ),
            li: ({ children }) => (
              <li>
                {React.Children.map(children, child => {
                  if (typeof child === 'string') {
                    return renderWithFilePaths(child, onFileOpen)
                  }
                  return child
                })}
              </li>
            ),
          }}
        >
          {answerText}
        </ReactMarkdown>
      </div>
    </div>
  )
}
