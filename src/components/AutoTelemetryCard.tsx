import React, { useMemo } from 'react'
import { useBurdenModules } from '../hooks/useBurdenModules'
import { dateKey, storageKey } from '../data/seed'

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

function formatFocusDuration(minutes: number): string {
  if (minutes <= 0) return '0m'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function AutoTelemetryCard() {
  const { heatDays } = useBurdenModules()

  const stats = useMemo(() => {
    let appData: Record<string, unknown> | null = null
    try {
      const raw = globalThis.localStorage?.getItem(storageKey)
      appData = raw ? JSON.parse(raw) : null
    } catch {
      appData = null
    }
    const today = new Date()
    const last30Keys: string[] = []
    for (let i = 0; i < 30; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
      last30Keys.push(dateKey(d))
    }
    const last7Keys = new Set(last30Keys.slice(0, 7))

    const habits = (appData?.habits ?? []) as Array<{ id: string; name: string }>
    const edits = (appData?.edits ?? {}) as Record<string, { status?: string }>
    const focusRows = (appData?.focus ?? []) as Array<{ date: string; minutes?: number }>

    // Focus time over last 7 days
    const focus7d = focusRows
      .filter((f: { date: string }) => last7Keys.has(f.date))
      .reduce((sum: number, f: { minutes?: number }) => sum + (Number(f.minutes) || 0), 0)

    // Habit breakdown over last 30 days
    const breakdown = habits.map((h: { id: string; name: string }) => {
      let completed = 0
      let streak = 0
      let streakBroken = false
      for (const k of last30Keys) {
        const done = edits[`${k}_${h.id}`]?.status === 'Completed'
        if (done) {
          completed++
          if (!streakBroken) streak++
        } else {
          streakBroken = true
        }
      }
      const pct = Math.round((completed / 30) * 100)
      return { id: h.id, name: h.name, completed, pct, streak }
    })
    breakdown.sort((a, b) => a.pct - b.pct)

    const totalPossible = Math.max(1, habits.length * 30)
    const totalCompleted = breakdown.reduce((s, b) => s + b.completed, 0)
    const consistency30d = habits.length > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0

    // Best weekday across last 30 days
    const dayTotals = Array(7).fill(0)
    const dayDone = Array(7).fill(0)
    for (const k of last30Keys) {
      const [y, m, d] = k.split('-').map(Number)
      const wd = new Date(y, m - 1, d).getDay()
      for (const h of habits) {
        dayTotals[wd]++
        if (edits[`${k}_${h.id}`]?.status === 'Completed') dayDone[wd]++
      }
    }
    let bestWd = -1
    let bestPct = 0
    for (let i = 0; i < 7; i++) {
      if (dayTotals[i] > 0) {
        const p = Math.round((dayDone[i] / dayTotals[i]) * 100)
        if (p > bestPct) {
          bestPct = p
          bestWd = i
        }
      }
    }

    // Active days for streak shields (1 shield per 7 active days)
    const activeDays = heatDays.filter(d => d.level > 0).length
    const shields = Math.floor(activeDays / 7)

    return {
      consistency30d,
      focus7d,
      bestDayLabel: bestWd >= 0 && bestPct > 0 ? `${WEEKDAYS[bestWd]} · ${bestPct}%` : '—',
      shields,
      activeDays,
      breakdown,
    }
  }, [heatDays])

  const ringColor = stats.consistency30d < 35 ? '#FF5A5F' : stats.consistency30d < 60 ? '#D6A65D' : '#36CFC3'
  const r = 42
  const c = 2 * Math.PI * r
  const offset = c * (1 - stats.consistency30d / 100)

  return (
    <section className="bento-card" aria-label="Auto Telemetry and Habit Breakdown">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
        <span style={{ font: "500 10.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.12em', color: '#91A0B2' }}>
          01 // AUTO-TELEMETRY &amp; CONSISTENCY
        </span>
        <span style={{ font: "500 10px/1 'JetBrains Mono', monospace", letterSpacing: '0.08em', color: '#36CFC3' }}>
          LIVE FROM HABIT LOGS
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24, alignItems: 'start' }}>
        {/* Left: 4 Auto-Calculated Metrics */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div style={{ padding: 14, borderRadius: 16, background: 'rgba(8,11,19,0.58)', border: '1px solid rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center', gap: 12, gridColumn: '1 / -1' }}>
            <svg width="96" height="96" viewBox="0 0 100 100" aria-label={`30-day consistency ${stats.consistency30d}%`}>
              <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={ringColor}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={offset}
                transform="rotate(-90 50 50)"
                style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.22, 1, 0.36, 1)', filter: `drop-shadow(0 0 8px ${ringColor}55)` }}
              />
              <text x="50" y="55" textAnchor="middle" fill="#E8EDF3" style={{ font: "600 20px 'Space Grotesk', sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                {stats.consistency30d}%
              </text>
            </svg>
            <div>
              <div style={{ font: "500 9.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.1em', color: '#91A0B2', marginBottom: 6 }}>
                30-DAY CONSISTENCY
              </div>
              <div style={{ font: "600 16px/1.2 'Space Grotesk', sans-serif", color: '#E8EDF3' }}>
                {stats.consistency30d === 0 ? 'Just getting started.' : stats.consistency30d >= 70 ? 'Holding strong.' : stats.consistency30d >= 40 ? 'Building momentum.' : 'Needs focus.'}
              </div>
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 16, background: 'rgba(8,11,19,0.58)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ font: "500 9.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.1em', color: '#91A0B2', marginBottom: 8 }}>BEST DAY</div>
            <div style={{ font: "600 18px/1 'Space Grotesk', sans-serif", color: '#36CFC3', fontVariantNumeric: 'tabular-nums' }}>
              {stats.bestDayLabel}
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 16, background: 'rgba(8,11,19,0.58)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ font: "500 9.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.1em', color: '#91A0B2', marginBottom: 8 }}>FOCUS (7D)</div>
            <div style={{ font: "600 18px/1 'Space Grotesk', sans-serif", color: '#E8EDF3', fontVariantNumeric: 'tabular-nums' }}>
              {formatFocusDuration(stats.focus7d)}
            </div>
          </div>

          <div
            title="Protects your streak on a missed day"
            style={{ padding: 14, borderRadius: 16, background: 'rgba(8,11,19,0.58)', border: '1px solid rgba(255,255,255,0.07)', gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <div>
              <div style={{ font: "500 9.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.1em', color: '#91A0B2', marginBottom: 6 }}>
                STREAK SHIELDS
              </div>
              <div style={{ font: "600 18px/1 'Space Grotesk', sans-serif", color: '#D6A65D', fontVariantNumeric: 'tabular-nums' }}>
                {stats.shields} <small style={{ font: "400 11px 'JetBrains Mono', monospace", color: '#91A0B2' }}>({stats.activeDays} active days)</small>
              </div>
            </div>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#D6A65D" strokeWidth="1.8" style={{ filter: 'drop-shadow(0 0 8px rgba(214,166,93,0.45))' }} aria-hidden="true">
              <path d="M12 2L4 5v6c0 5.5 3.4 10.6 8 12 4.6-1.4 8-6.5 8-12V5l-8-3z" />
              <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        {/* Right: Habit Completion Breakdown (lowest first) */}
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ font: "500 9.5px/1 'JetBrains Mono', monospace", letterSpacing: '0.1em', color: '#91A0B2' }}>
            30-DAY HABIT BREAKDOWN
          </div>
          {stats.breakdown.length > 0 ? (
            stats.breakdown.map((h, i) => {
              const barColor = h.pct < 40 ? '#FF5A5F' : h.pct < 70 ? '#D6A65D' : '#36CFC3'
              const isWeakest = i === 0 && h.pct < 70
              return (
                <div key={h.id} style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <strong style={{ font: "500 13px/1.2 'Space Grotesk', sans-serif", color: '#E8EDF3', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.name}
                      </strong>
                      {isWeakest && (
                        <span style={{ font: "600 9px/1 'JetBrains Mono', monospace", letterSpacing: '0.08em', padding: '3px 6px', borderRadius: 999, background: 'rgba(255,90,95,0.16)', color: '#FF5A5F', border: '1px solid rgba(255,90,95,0.35)' }}>
                          NEEDS FOCUS
                        </span>
                      )}
                      <span style={{ font: "500 10px/1 'JetBrains Mono', monospace", color: '#91A0B2' }}>
                        {h.streak}d
                      </span>
                    </span>
                    <span style={{ font: "600 12px/1 'JetBrains Mono', monospace", color: barColor, fontVariantNumeric: 'tabular-nums' }}>
                      {h.pct}%
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${h.pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: barColor,
                        boxShadow: `0 0 10px ${barColor}55`,
                        transition: 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </div>
                </div>
              )
            })
          ) : (
            <p style={{ font: "400 12.5px/1.5 'Inter', sans-serif", color: '#91A0B2', margin: 0 }}>
              No habits logged yet — add habits on Command to populate your 30-day breakdown.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

export default AutoTelemetryCard
