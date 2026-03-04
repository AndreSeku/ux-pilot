'use client'

import { cn } from '@/lib/utils'

interface AffinityDiagramProps {
  data: {
    clusters: Array<{
      id: string
      theme: string
      color: string
      subthemes: Array<{
        id: string
        name: string
        observations: string[]
        count: number
      }>
      total_observations: number
    }>
    summary: string
    total_items: number
  }
}

export function AffinityDiagram({ data }: AffinityDiagramProps) {
  const colors = [
    'rgba(203,166,247,0.15)', 'rgba(137,180,250,0.15)', 'rgba(148,226,213,0.15)',
    'rgba(166,227,161,0.15)', 'rgba(249,226,175,0.15)', 'rgba(243,139,168,0.15)',
    'rgba(250,179,135,0.15)'
  ]
  const borders = [
    'rgba(203,166,247,0.4)', 'rgba(137,180,250,0.4)', 'rgba(148,226,213,0.4)',
    'rgba(166,227,161,0.4)', 'rgba(249,226,175,0.4)', 'rgba(243,139,168,0.4)',
    'rgba(250,179,135,0.4)'
  ]
  const textColors = [
    '#cba6f7', '#89b4fa', '#94e2d5', '#a6e3a1', '#f9e2af', '#f38ba8', '#fab387'
  ]

  return (
    <div className="space-y-4">
      {data.summary && (
        <p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-overlay)] rounded-lg p-3 border-l-4 border-[var(--accent-purple)]">
          {data.summary}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3">
        {data.clusters?.map((cluster, i) => (
          <div
            key={cluster.id}
            className="rounded-xl p-4 border"
            style={{
              background: colors[i % colors.length],
              borderColor: borders[i % borders.length]
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-sm" style={{ color: textColors[i % textColors.length] }}>
                {cluster.theme}
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-full" style={{
                background: borders[i % borders.length],
                color: textColors[i % textColors.length]
              }}>
                {cluster.total_observations} observations
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {cluster.subthemes?.map((sub) => (
                <div
                  key={sub.id}
                  className="group relative bg-white/5 rounded-lg p-2.5 border border-white/10 hover:border-white/20 transition-colors cursor-default"
                >
                  <p className="text-xs font-medium text-[var(--text-primary)]">{sub.name}</p>
                  <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{sub.count} items</p>
                  {/* Tooltip with observations */}
                  {sub.observations?.length > 0 && (
                    <div className="absolute z-10 bottom-full left-0 mb-1 hidden group-hover:block w-56 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg p-2 shadow-xl">
                      {sub.observations.slice(0, 3).map((obs, j) => (
                        <p key={j} className="text-[10px] text-[var(--text-secondary)] py-0.5 border-b border-[var(--border)] last:border-0">
                          "{obs}"
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
