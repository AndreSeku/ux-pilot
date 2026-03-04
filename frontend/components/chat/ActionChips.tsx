'use client'

interface ActionChipsProps {
  actions: string[]
  onAction: (prompt: string) => void
  disabled?: boolean
}

export function ActionChips({ actions, onAction, disabled }: ActionChipsProps) {
  if (!actions.length) return null

  return (
    <div className="action-chips">
      {actions.map((action, i) => (
        <button
          key={i}
          onClick={() => onAction(action)}
          disabled={disabled}
          className="action-chip"
        >
          {action}
        </button>
      ))}
    </div>
  )
}
