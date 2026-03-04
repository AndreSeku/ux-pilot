'use client'

interface PersonaData {
  personas: Array<{
    id: string
    name: string
    age: number
    occupation: string
    avatar_emoji: string
    tagline: string
    bio: string
    goals: string[]
    frustrations: string[]
    motivations: string[]
    behaviors: string[]
    tech_savviness: number
    quotes: string[]
    demographics: {
      location: string
      education: string
      household: string
    }
  }>
  summary: string
}

interface PersonaCardsProps {
  data: PersonaData
}

export function PersonaCards({ data }: PersonaCardsProps) {
  return (
    <div className="space-y-4">
      {data.summary && (
        <p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-overlay)] rounded-lg p-3 border-l-4 border-[var(--accent-blue)]">
          {data.summary}
        </p>
      )}
      {data.personas?.map((persona) => (
        <div key={persona.id} className="bg-[var(--bg-overlay)] rounded-xl border border-[var(--border)] overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-[rgba(137,180,250,0.2)] to-[rgba(203,166,247,0.2)] p-4 flex items-start gap-4">
            <div className="text-5xl">{persona.avatar_emoji}</div>
            <div className="flex-1">
              <h3 className="font-semibold text-[var(--accent-blue)] text-base">{persona.name}</h3>
              <p className="text-sm text-[var(--text-secondary)]">{persona.occupation} · Age {persona.age}</p>
              {persona.tagline && (
                <p className="text-xs italic text-[var(--accent-yellow)] mt-1">"{persona.tagline}"</p>
              )}
            </div>
            {/* Tech savviness */}
            <div className="text-center">
              <p className="text-[10px] text-[var(--text-muted)] mb-1">Tech</p>
              <div className="flex gap-0.5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="w-1.5 h-4 rounded-sm"
                    style={{
                      background: i < persona.tech_savviness
                        ? 'var(--accent-green)'
                        : 'var(--bg-subtle)'
                    }}
                  />
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{persona.tech_savviness}/10</p>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 grid grid-cols-2 gap-4 text-sm">
            {persona.bio && (
              <div className="col-span-2">
                <p className="text-xs text-[var(--text-muted)] mb-1 uppercase tracking-wider">About</p>
                <p className="text-[var(--text-secondary)] text-xs leading-relaxed">{persona.bio}</p>
              </div>
            )}

            <div>
              <p className="text-xs text-[var(--accent-green)] mb-1.5 uppercase tracking-wider font-semibold">Goals</p>
              <ul className="space-y-1">
                {persona.goals?.map((g, i) => (
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-1.5">
                    <span className="text-[var(--accent-green)]">+</span> {g}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs text-[var(--accent-red)] mb-1.5 uppercase tracking-wider font-semibold">Frustrations</p>
              <ul className="space-y-1">
                {persona.frustrations?.map((f, i) => (
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-1.5">
                    <span className="text-[var(--accent-red)]">!</span> {f}
                  </li>
                ))}
              </ul>
            </div>

            {persona.motivations?.length > 0 && (
              <div>
                <p className="text-xs text-[var(--accent-yellow)] mb-1.5 uppercase tracking-wider font-semibold">Motivations</p>
                <ul className="space-y-1">
                  {persona.motivations?.map((m, i) => (
                    <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-1.5">
                      <span className="text-[var(--accent-yellow)]">★</span> {m}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {persona.demographics && (
              <div>
                <p className="text-xs text-[var(--text-muted)] mb-1.5 uppercase tracking-wider font-semibold">Demographics</p>
                <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {persona.demographics.location && <p>📍 {persona.demographics.location}</p>}
                  {persona.demographics.education && <p>🎓 {persona.demographics.education}</p>}
                  {persona.demographics.household && <p>🏠 {persona.demographics.household}</p>}
                </div>
              </div>
            )}

            {persona.quotes?.length > 0 && (
              <div className="col-span-2">
                <p className="text-xs text-[var(--accent-purple)] mb-1.5 uppercase tracking-wider font-semibold">Quotes</p>
                <div className="space-y-1">
                  {persona.quotes?.map((q, i) => (
                    <blockquote key={i} className="text-xs italic text-[var(--text-secondary)] border-l-2 border-[var(--accent-purple)] pl-2">
                      "{q}"
                    </blockquote>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
