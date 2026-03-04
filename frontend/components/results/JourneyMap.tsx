'use client'

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'

interface JourneyStage {
  id: string
  name: string
  actions: string[]
  thoughts: string[]
  emotions: string[]
  sentiment_score: number
  touchpoints: string[]
  pain_points: string[]
  opportunities: string[]
}

interface JourneyData {
  persona_name: string
  scenario: string
  stages: JourneyStage[]
  summary: string
  key_opportunities: string[]
}

interface JourneyMapProps {
  data: JourneyData
}

export function JourneyMap({ data }: JourneyMapProps) {
  const lineData = data.stages?.map((s, i) => ({
    name: s.name.length > 10 ? s.name.slice(0, 10) + '…' : s.name,
    sentiment: s.sentiment_score,
    index: i,
  })) || []

  const sentimentColor = (score: number) => {
    if (score > 0.2) return 'var(--accent-green)'
    if (score < -0.2) return 'var(--accent-red)'
    return 'var(--accent-yellow)'
  }

  return (
    <div className="space-y-4">
      {data.summary && (
        <p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-overlay)] rounded-lg p-3 border-l-4 border-[var(--accent-orange)]">
          {data.summary}
        </p>
      )}

      {/* Header info */}
      <div className="flex gap-3 text-xs">
        {data.persona_name && (
          <span className="px-2 py-1 bg-[rgba(137,180,250,0.15)] rounded-full text-[var(--accent-blue)]">
            Persona: {data.persona_name}
          </span>
        )}
        {data.scenario && (
          <span className="px-2 py-1 bg-[rgba(250,179,135,0.15)] rounded-full text-[var(--accent-orange)]">
            {data.scenario}
          </span>
        )}
      </div>

      {/* Sentiment timeline */}
      {lineData.length > 0 && (
        <div className="bg-[var(--bg-overlay)] rounded-xl p-4 border border-[var(--border)]">
          <h3 className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">Emotional Journey</h3>
          <ResponsiveContainer width="100%" height={140}>
            <LineChart data={lineData} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
              <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#6c7086' }} />
              <YAxis domain={[-1, 1]} tick={{ fontSize: 9, fill: '#6c7086' }} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
              <Tooltip
                contentStyle={{ background: '#1e1e2e', border: '1px solid #313244', borderRadius: '8px', fontSize: '11px' }}
                formatter={(value: number | undefined) => [(value ?? 0).toFixed(2), 'Sentiment']}
              />
              <Line
                type="monotone"
                dataKey="sentiment"
                stroke="#fab387"
                strokeWidth={2}
                dot={{ fill: '#fab387', r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Stages */}
      <div className="relative">
        {/* Connecting line */}
        <div className="absolute top-5 left-5 right-5 h-0.5 bg-[var(--border)] z-0" />
        <div className="flex gap-3 overflow-x-auto pb-2">
          {data.stages?.map((stage) => (
            <div key={stage.id} className="relative flex-shrink-0 w-48 bg-[var(--bg-overlay)] rounded-xl border border-[var(--border)] p-3 z-10">
              {/* Stage indicator */}
              <div
                className="w-3 h-3 rounded-full mx-auto mb-2"
                style={{ background: sentimentColor(stage.sentiment_score) }}
              />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] text-center mb-2">{stage.name}</h3>

              {stage.actions?.length > 0 && (
                <div className="mb-2">
                  <p className="text-[9px] text-[var(--text-muted)] uppercase mb-1">Actions</p>
                  {stage.actions.slice(0, 2).map((a, i) => (
                    <p key={i} className="text-[10px] text-[var(--text-secondary)]">• {a}</p>
                  ))}
                </div>
              )}

              {stage.pain_points?.length > 0 && (
                <div className="mb-1">
                  <p className="text-[9px] text-[var(--accent-red)] uppercase mb-1">Pain</p>
                  {stage.pain_points.slice(0, 1).map((p, i) => (
                    <p key={i} className="text-[10px] text-[var(--text-muted)]">⚡ {p}</p>
                  ))}
                </div>
              )}

              {stage.opportunities?.length > 0 && (
                <div>
                  <p className="text-[9px] text-[var(--accent-green)] uppercase mb-1">Opportunity</p>
                  {stage.opportunities.slice(0, 1).map((o, i) => (
                    <p key={i} className="text-[10px] text-[var(--text-muted)]">💡 {o}</p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Key Opportunities */}
      {data.key_opportunities?.length > 0 && (
        <div className="bg-[rgba(250,179,135,0.1)] rounded-xl p-3 border border-[rgba(250,179,135,0.3)]">
          <h3 className="text-xs text-[var(--accent-orange)] uppercase tracking-wider mb-2 font-semibold">Key Opportunities</h3>
          <ul className="space-y-1">
            {data.key_opportunities.map((o, i) => (
              <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-2">
                <span className="text-[var(--accent-orange)]">→</span> {o}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
