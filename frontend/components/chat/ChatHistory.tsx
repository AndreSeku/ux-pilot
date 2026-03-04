'use client'

import { useState } from 'react'
import { Chat } from './ChatPanel'
import { Plus, Trash2, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChatHistoryProps {
  chats: Chat[]
  activeChatId: string
  onSelectChat: (id: string) => void
  onNewChat: () => void
  onDeleteChat: (id: string) => void
}

export function ChatHistory({
  chats,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}: ChatHistoryProps) {
  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt)

  return (
    <div className="flex flex-col h-full">
      {/* New chat button */}
      <button
        onClick={onNewChat}
        className="flex items-center gap-2 mx-2 mt-2 mb-1 px-3 py-2 rounded-lg border border-[var(--border)] text-[10px] text-[var(--text-muted)] hover:border-[var(--accent-purple)] hover:text-[var(--accent-purple)] transition-colors"
      >
        <Plus size={11} />
        New chat
      </button>

      {/* Chat list */}
      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {sorted.map(chat => (
          <div
            key={chat.id}
            onClick={() => onSelectChat(chat.id)}
            className={cn(
              'group flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors',
              chat.id === activeChatId
                ? 'bg-[rgba(203,166,247,0.12)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-overlay)] hover:text-[var(--text-secondary)]'
            )}
          >
            <MessageSquare size={11} className="flex-shrink-0" />
            <span className="flex-1 text-[10px] truncate leading-tight">
              {chat.title || 'New chat'}
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); onDeleteChat(chat.id) }}
              className="opacity-0 group-hover:opacity-100 hover:text-[var(--accent-red)] transition-all flex-shrink-0"
            >
              <Trash2 size={10} />
            </button>
          </div>
        ))}
        {sorted.length === 0 && (
          <p className="text-[10px] text-[var(--text-muted)] text-center py-4">No chats yet</p>
        )}
      </div>
    </div>
  )
}
