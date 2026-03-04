'use client'

import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts'

interface SentimentData {
  overall_sentiment: { positive: number; neutral: number; negative: number }
  topics: Array<{
    topic: string
    positive: number
    neutral: number
    negative: number
    representative_quotes?: { positive: string; negative: string }
  }>
  key_pain_points: string[]
  key_delights: string[]
  summary: string
}

interface SentimentChartProps {
  data: SentimentData
}

const COLORS = {
  positive: '#a6e3a1',
  neutral: '#89b4fa',
  negative: '#f38ba8',
}

export function SentimentChart({ data }: SentimentChartProps) {
  const overallData = [
    { name: 'Positive', value: data.overall_sentiment?.positive || 0, color: COLORS.positive },
    { name: 'Neutral', value: data.overall_sentiment?.neutral || 0, color: COLORS.neutral },
    { name: 'Negative', value: data.overall_sentiment?.negative || 0, color: COLORS.negative },
  ]

  const topicData = data.topics?.map(t => ({
    topic: t.topic.length > 15 ? t.topic.slice(0, 15) + '…' : t.topic,
    fullTopic: t.topic,
    positive: t.positive,
    neutral: t.neutral,
    negative: t.negative,
  })) || []

  return (
    <div className="space-y-5">
      {data.summary && (
        <p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-overlay)] rounded-lg p-3 border-l-4 border-[var(--accent-green)]">
          {data.summary}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4">
        {/* Pie Chart */}
        <div className="bg-[var(--bg-overlay)] rounded-xl p-4 border border-[var(--border)]">
          <h3 className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">Overall Sentiment</h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={overallData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={75}
                paddingAngle={3}
                dataKey="value"
              >
                {overallData.map((entry, index) => (
                  <Cell key={index} fill={entry.color} opacity={0.85} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: '#1e1e2e', border: '1px solid #313244', borderRadius: '8px', fontSize: '12px' }}
                labelStyle={{ color: '#cdd6f4' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px', color: '#bac2de' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Pain Points & Delights */}
        <div className="space-y-3">
          {data.key_pain_points?.length > 0 && (
            <div className="bg-[rgba(243,139,168,0.1)] rounded-xl p-3 border border-[rgba(243,139,168,0.3)]">
              <h3 className="text-xs text-[var(--accent-red)] uppercase tracking-wider mb-2 font-semibold">Pain Points</h3>
              <ul className="space-y-1">
                {data.key_pain_points.map((p, i) => (
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-1.5">
                    <span className="text-[var(--accent-red)]">✕</span> {p}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data.key_delights?.length > 0 && (
            <div className="bg-[rgba(166,227,161,0.1)] rounded-xl p-3 border border-[rgba(166,227,161,0.3)]">
              <h3 className="text-xs text-[var(--accent-green)] uppercase tracking-wider mb-2 font-semibold">Delights</h3>
              <ul className="space-y-1">
                {data.key_delights.map((d, i) => (
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-1.5">
                    <span className="text-[var(--accent-green)]">✓</span> {d}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Topics Bar Chart */}
      {topicData.length > 0 && (
        <div className="bg-[var(--bg-overlay)] rounded-xl p-4 border border-[var(--border)]">
          <h3 className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">Sentiment by Topic</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topicData} margin={{ top: 4, right: 4, left: -20, bottom: 4 }}>
              <XAxis dataKey="topic" tick={{ fontSize: 10, fill: '#6c7086' }} />
              <YAxis tick={{ fontSize: 10, fill: '#6c7086' }} />
              <Tooltip
                contentStyle={{ background: '#1e1e2e', border: '1px solid #313244', borderRadius: '8px', fontSize: '11px' }}
                labelStyle={{ color: '#cdd6f4' }}
              />
              <Bar dataKey="positive" stackId="a" fill={COLORS.positive} opacity={0.85} />
              <Bar dataKey="neutral" stackId="a" fill={COLORS.neutral} opacity={0.85} />
              <Bar dataKey="negative" stackId="a" fill={COLORS.negative} opacity={0.85} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
