'use client'

import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip } from 'recharts'

interface ThemeData {
  themes: Array<{
    id: string
    name: string
    frequency: number
    importance: string
    description: string
    sub_themes: string[]
    evidence: string[]
  }>
  summary: string
  top_insights: string[]
}

interface ThemeBubblesProps {
  data: ThemeData
}

const importanceColors: Record<string, string> = {
  high: '#f38ba8',
  medium: '#f9e2af',
  low: '#a6e3a1',
}

export function ThemeBubbles({ data }: ThemeBubblesProps) {
  const radarData = data.themes?.slice(0, 8).map(t => ({
    theme: t.name.length > 12 ? t.name.slice(0, 12) + '…' : t.name,
    frequency: t.frequency,
    importance: t.importance === 'high' ? 3 : t.importance === 'medium' ? 2 : 1,
  })) || []

  return (
    <div className="space-y-4">
      {data.summary && (
        <p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-overlay)] rounded-lg p-3 border-l-4 border-[var(--accent-teal)]">
          {data.summary}
        </p>
      )}

      {data.top_insights?.length > 0 && (
        <div className="bg-[rgba(148,226,213,0.1)] rounded-xl p-3 border border-[rgba(148,226,213,0.3)]">
          <h3 className="text-xs text-[var(--accent-teal)] uppercase tracking-wider mb-2 font-semibold">Top Insights</h3>
          <ul className="space-y-1.5">
            {data.top_insights.map((insight, i) => (
              <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-2">
                <span className="text-[var(--accent-teal)] font-bold">{i + 1}.</span>
                {insight}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Radar Chart */}
      {radarData.length > 0 && (
        <div className="bg-[var(--bg-overlay)] rounded-xl p-4 border border-[var(--border)]">
          <h3 className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">Theme Frequency</h3>
          <ResponsiveContainer width="100%" height={220}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(255,255,255,0.1)" />
              <PolarAngleAxis dataKey="theme" tick={{ fontSize: 10, fill: '#6c7086' }} />
              <Radar
                name="Frequency"
                dataKey="frequency"
                stroke="#94e2d5"
                fill="#94e2d5"
                fillOpacity={0.25}
              />
              <Tooltip
                contentStyle={{ background: '#1e1e2e', border: '1px solid #313244', borderRadius: '8px', fontSize: '11px' }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Theme Cards */}
      <div className="space-y-2">
        {data.themes?.map((theme) => (
          <div key={theme.id} className="bg-[var(--bg-overlay)] rounded-xl p-3 border border-[var(--border)]">
            <div className="flex items-start justify-between mb-1">
              <h3 className="text-sm font-medium text-[var(--text-primary)]">{theme.name}</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">{theme.frequency}x</span>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full"
                  style={{
                    color: importanceColors[theme.importance] || '#cdd6f4',
                    background: (importanceColors[theme.importance] || '#cdd6f4') + '22',
                  }}
                >
                  {theme.importance}
                </span>
              </div>
            </div>
            {theme.description && (
              <p className="text-xs text-[var(--text-muted)]">{theme.description}</p>
            )}
            {theme.sub_themes?.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {theme.sub_themes.map((sub, i) => (
                  <span key={i} className="text-[10px] px-2 py-0.5 bg-[var(--bg-surface)] rounded-full text-[var(--text-muted)] border border-[var(--border)]">
                    {sub}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
