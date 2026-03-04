'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { ChatMessage, AgentStep, AnalysisResult, streamChat } from '@/lib/api'
import { ChatHistory } from './ChatHistory'
import { MessageRenderer } from './MessageRenderer'
import { AgentStateIndicator, toolLabel } from './AgentStateIndicator'
import { cn } from '@/lib/utils'
import { Send, BarChart2, ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react'

export interface Chat {
  id: string
  title: string
  conversationId: string | null
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
}

interface ChatPanelProps {
  projectPath: string | null
  selectedFiles: string[]
  onResultReceived: (result: AnalysisResult) => void
  onResultClick: (result: AnalysisResult) => void
  onFileOpen?: (path: string) => void
}

const STORAGE_KEY = 'uxpilot_chats'
const ACTIVE_KEY = 'uxpilot_active_chat'

function createChat(): Chat {
  return {
    id: crypto.randomUUID(),
    title: 'New chat',
    conversationId: null,
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function loadPersistedChats(): Chat[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Chat[]
    return parsed.map(c => ({
      ...c,
      messages: c.messages.map(m => ({ ...m, timestamp: new Date(m.timestamp) })),
    }))
  } catch {
    return []
  }
}

function persistChats(chats: Chat[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats))
  } catch {}
}

// ── Sub-components ──────────────────────────────────────────────────────────

function MessageBubble({
  message,
  onResultClick,
  onFileOpen,
}: {
  message: ChatMessage
  onResultClick?: (result: AnalysisResult) => void
  onFileOpen?: (path: string) => void
}) {
  const isUser = message.role === 'user'

  return (
    <div className={cn('group flex gap-2 mb-3', isUser && 'flex-row-reverse')}>
      <div className={cn('max-w-[88%] flex flex-col gap-1', isUser && 'items-end')}>
        <div className={cn(
          'rounded-2xl px-3 py-2 text-xs leading-relaxed',
          isUser
            ? 'bg-[var(--accent-purple)] text-[var(--bg-base)] rounded-tr-sm'
            : 'bg-[var(--bg-overlay)] text-[var(--text-primary)] rounded-tl-sm'
        )}>
          {isUser ? (
            <p>{message.content}</p>
          ) : (
            <MessageRenderer
              content={message.content}
              reasoning={message.reasoning}
              onFileOpen={onFileOpen}
            />
          )}
        </div>

        {/* Agent steps — shown on completed assistant messages */}
        {!isUser && message.agentSteps && message.agentSteps.length > 0 && (
          <AgentStateIndicator
            steps={message.agentSteps}
            currentTool={null}
          />
        )}

        {/* Tool result badge */}
        {message.toolResult && (
          <button
            onClick={() => onResultClick?.(message.toolResult!)}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[rgba(203,166,247,0.12)] hover:bg-[rgba(203,166,247,0.2)] rounded-full border border-[rgba(203,166,247,0.25)] transition-colors"
          >
            <BarChart2 size={10} className="text-[var(--accent-purple)]" />
            <span className="text-[10px] text-[var(--accent-purple)]">
              {message.toolResult.title}
            </span>
            <ChevronRight size={9} className="text-[var(--accent-purple)]" />
          </button>
        )}
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="flex gap-2 mb-3">
      <div className="bg-[var(--bg-overlay)] rounded-2xl rounded-tl-sm px-3 py-2.5 flex items-center gap-1">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="w-1 h-1 rounded-full bg-[var(--text-muted)]"
            style={{ animation: `pulse-soft 1.2s ease-in-out ${i * 0.2}s infinite` }}
          />
        ))}
      </div>
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────────────────

export function ChatPanel({
  projectPath,
  selectedFiles,
  onResultReceived,
  onResultClick,
  onFileOpen,
}: ChatPanelProps) {
  // ── State ────────────────────────────────────────────────────────────────
  const [chats, setChatsState] = useState<Chat[]>([])
  const [activeChatId, setActiveChatIdState] = useState<string>('')
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(true)
  // Live agent state while streaming
  const [currentTool, setCurrentTool] = useState<string | null>(null)
  const [liveSteps, setLiveSteps] = useState<AgentStep[]>([])
  const mounted = useRef(false)

  // ── Live refs ─────────────────────────────────────────────────────────────
  const chatsRef = useRef<Chat[]>(chats)
  const activeChatIdRef = useRef<string>(activeChatId)

  const setChats = useCallback((updater: Chat[] | ((prev: Chat[]) => Chat[])) => {
    setChatsState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      chatsRef.current = next
      if (mounted.current) persistChats(next)
      return next
    })
  }, [])

  const setActiveChatId = useCallback((id: string) => {
    activeChatIdRef.current = id
    setActiveChatIdState(id)
  }, [])

  // ── Hydrate ───────────────────────────────────────────────────────────────
  useEffect(() => {
    mounted.current = true
    const saved = loadPersistedChats()
    const initial = saved.length > 0 ? saved : [createChat()]
    const lastActive = localStorage.getItem(ACTIVE_KEY)
    const activeId = (lastActive && initial.find(c => c.id === lastActive))
      ? lastActive
      : initial[0].id
    chatsRef.current = initial
    activeChatIdRef.current = activeId
    setChatsState(initial)
    setActiveChatIdState(activeId)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (mounted.current && activeChatId) {
      localStorage.setItem(ACTIVE_KEY, activeChatId)
    }
  }, [activeChatId])

  // ── Helpers ───────────────────────────────────────────────────────────────
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const activeChat = chats.find(c => c.id === activeChatId)
  const messages = activeChat?.messages ?? []

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isStreaming])

  const updateChat = useCallback((id: string, updater: (c: Chat) => Chat) => {
    setChats(prev => prev.map(c => c.id === id ? updater(c) : c))
  }, [setChats])

  // ── Chat management ───────────────────────────────────────────────────────
  const handleNewChat = useCallback(() => {
    const chat = createChat()
    setChats(prev => [chat, ...prev])
    setActiveChatId(chat.id)
  }, [setChats, setActiveChatId])

  const handleDeleteChat = useCallback((id: string) => {
    setChats(prev => {
      const next = prev.filter(c => c.id !== id)
      if (next.length === 0) {
        const fresh = createChat()
        setActiveChatId(fresh.id)
        return [fresh]
      }
      if (activeChatIdRef.current === id) setActiveChatId(next[0].id)
      return next
    })
  }, [setChats, setActiveChatId])

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming) return

    const chatId = activeChatIdRef.current
    const currentChat = chatsRef.current.find(c => c.id === chatId)
    if (!chatId || !currentChat) return

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    }
    const assistantMsgId = (Date.now() + 1).toString()
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    }

    const isFirstUserMsg = currentChat.messages.filter(m => m.role === 'user').length === 0
    const newTitle = isFirstUserMsg ? text.slice(0, 40) : currentChat.title

    updateChat(chatId, c => ({
      ...c,
      title: newTitle,
      messages: [...c.messages, userMsg, assistantMsg],
      updatedAt: Date.now(),
    }))
    setInput('')
    setIsStreaming(true)
    setCurrentTool(null)
    setLiveSteps([])

    try {
      let fullText = ''
      let toolResult: AnalysisResult | undefined
      let toolName: string | undefined
      let newConvId = currentChat.conversationId
      // Track steps accumulated during this stream
      const accumulatedSteps: AgentStep[] = []

      for await (const event of streamChat(text, projectPath, selectedFiles, currentChat.conversationId)) {
        if (event.type === 'text') {
          fullText += event.content || ''
          // Strip tool_call blocks from displayed content
          const displayText = fullText.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '').trim()
          updateChat(chatId, c => ({
            ...c,
            messages: c.messages.map(m =>
              m.id === assistantMsgId ? { ...m, content: displayText } : m
            ),
          }))
        } else if (event.type === 'tool_start') {
          const name = event.tool ?? ''
          toolName = name
          setCurrentTool(name)
          // Mark previous tool as done if any
          setLiveSteps(prev => {
            const updated = prev.map(s => s.status === 'running' ? { ...s, status: 'done' as const } : s)
            const next = [...updated, { toolName: name, label: toolLabel(name), status: 'running' as const }]
            accumulatedSteps.length = 0
            next.forEach(s => accumulatedSteps.push(s))
            return next
          })
        } else if (event.type === 'tool_result') {
          toolResult = event.result
          if (toolResult) onResultReceived(toolResult)
          // Mark running tool as done
          setLiveSteps(prev => {
            const updated = prev.map(s => s.status === 'running' ? { ...s, status: 'done' as const } : s)
            accumulatedSteps.length = 0
            updated.forEach(s => accumulatedSteps.push(s))
            return updated
          })
          setCurrentTool(null)
        } else if (event.type === 'done') {
          if (event.conversation_id) newConvId = event.conversation_id
        } else if (event.type === 'error') {
          updateChat(chatId, c => ({
            ...c,
            messages: c.messages.map(m =>
              m.id === assistantMsgId
                ? { ...m, content: `**Error**: ${event.error || 'Unknown error'}` }
                : m
            ),
          }))
        }
      }

      // Finalize: attach tool result and steps
      updateChat(chatId, c => ({
        ...c,
        conversationId: newConvId,
        messages: c.messages.map(m =>
          m.id === assistantMsgId
            ? {
                ...m,
                toolResult,
                toolName,
                agentSteps: accumulatedSteps.map(s => ({ ...s, status: 'done' as const })),
              }
            : m
        ),
        updatedAt: Date.now(),
      }))
    } catch {
      updateChat(chatId, c => ({
        ...c,
        messages: c.messages.map(m =>
          m.id === assistantMsgId
            ? { ...m, content: 'Something went wrong. Is the backend running?' }
            : m
        ),
      }))
    } finally {
      setIsStreaming(false)
      setCurrentTool(null)
      setLiveSteps([])
    }
  }, [isStreaming, projectPath, selectedFiles, updateChat, onResultReceived])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-1 overflow-hidden h-full">
      {/* Chat history sidebar */}
      <div className={cn(
        'flex-shrink-0 border-r border-[var(--border)] overflow-hidden flex flex-col transition-all duration-200',
        historyOpen ? 'w-40' : 'w-9'
      )}>
        <button
          onClick={() => setHistoryOpen(v => !v)}
          title={historyOpen ? 'Hide chat history' : 'Show chat history'}
          className="flex items-center justify-center h-9 w-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-overlay)] transition-colors flex-shrink-0 border-b border-[var(--border)]"
        >
          {historyOpen ? <PanelLeftClose size={13} /> : <PanelLeftOpen size={13} />}
        </button>
        {historyOpen && (
          <div className="flex-1 overflow-hidden">
            <ChatHistory
              chats={chats}
              activeChatId={activeChatId}
              onSelectChat={setActiveChatId}
              onNewChat={handleNewChat}
              onDeleteChat={handleDeleteChat}
            />
          </div>
        )}
      </div>

      {/* Active chat */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3 py-3">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--accent-purple)] to-[var(--accent-blue)] flex items-center justify-center">
                <span className="text-sm font-bold text-white">ux</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {projectPath ? 'Select files and ask for an analysis.' : 'Open a folder to get started.'}
              </p>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isLast = idx === messages.length - 1
            const isEmptyAssistant = msg.role === 'assistant' && msg.content === '' && isLast
            if (isEmptyAssistant) return null
            return (
              <MessageBubble
                key={msg.id}
                message={msg}
                onResultClick={onResultClick}
                onFileOpen={onFileOpen}
              />
            )
          })}

          {/* Live agent state indicator during streaming */}
          {isStreaming && (liveSteps.length > 0 || currentTool) && (
            <div className="mb-2 pl-1">
              <AgentStateIndicator steps={liveSteps} currentTool={currentTool} />
            </div>
          )}

          {/* Typing indicator when no content yet */}
          {isStreaming && messages[messages.length - 1]?.content === '' && liveSteps.length === 0 && !currentTool && (
            <TypingIndicator />
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div className="px-3 pb-3 border-t border-[var(--border)] pt-2">
          {selectedFiles.length > 0 && (
            <div className="mb-1.5 px-2 py-1 bg-[rgba(203,166,247,0.06)] rounded-lg border border-[rgba(203,166,247,0.15)] text-[10px] text-[var(--accent-purple)]">
              {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''} selected
            </div>
          )}
          <div className="flex gap-2 items-end bg-[var(--bg-overlay)] rounded-xl border border-[var(--border)] focus-within:border-[var(--accent-purple)] transition-colors px-3 py-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message uxiiimon…"
              disabled={isStreaming}
              rows={1}
              className="flex-1 bg-transparent resize-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none min-h-[20px] max-h-[100px] overflow-y-auto leading-5"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={isStreaming || !input.trim()}
              className="w-6 h-6 rounded-lg bg-[var(--accent-purple)] flex items-center justify-center disabled:opacity-30 hover:opacity-90 transition-opacity flex-shrink-0 mb-0.5"
            >
              <Send size={11} className="text-[var(--bg-base)]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
