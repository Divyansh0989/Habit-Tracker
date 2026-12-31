import React, { useEffect, useMemo, useState } from 'react'
import { useBurdenModules } from '../hooks/useBurdenModules'
import type { QuitStreakRow } from '../hooks/useBurdenModules'
import { BentoCard, ModuleHead, SyncReadout } from './BurdenPrimitives'

const CYAN = '#36CFC3'
const CRIMSON = '#E43B45'
const AMBER = '#D6A65D'

function useLiveNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

function daysHeld(lastResetAt: string, now: number): number {
  const started = new Date(lastResetAt).getTime()
  if (!Number.isFinite(started)) return 0
  return Math.max(0, Math.floor((now - started) / 86_400_000))
}

function sleepTone(hours: number): { color: string; copy: string } {
  if (hours < 6) return { color: CRIMSON, copy: 'Running on fumes.' }
  if (hours < 7.5) return { color: AMBER, copy: 'Holding steady.' }
  return { color: CYAN, copy: 'Fully recovered.' }
}

function formatToday(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  if (!y || !m || !d) return dateKey
  return new Date(y, m - 1, d)
    .toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase()
}

function LiquidWaterGlass({
  water,
  onChange,
}: {
  water: number
  onChange: (next: number) => void
}) {
  const [prev, setPrev] = useState<number | null>(null)
  const setWithUndo = (next: number) => {
    const clamped = Math.max(0, Math.min(8, next))
    if (clamped === water) return
    setPrev(water)
    onChange(clamped)
  }
  const pct = water / 8
  const liquidTop = 104 - pct * 82
  return (
    <div className="liquid-glass-wrap">
      <svg
        className="liquid-glass-svg"
        viewBox="0 0 96 118"
        role="button"
        tabIndex={0}
        aria-label={`Water intake ${water} of 8 glasses. Click to add one glass.`}
        onClick={() => setWithUndo(water >= 8 ? 0 : water + 1)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setWithUndo(water >= 8 ? 0 : water + 1)
          }
        }}
      >
        <defs>
          <clipPath id="burden-glass-clip">
            <path d="M16 14 L80 14 L72 104 Q71 108 66 108 L30 108 Q25 108 24 104 Z" />
          </clipPath>
          <linearGradient id="burden-water-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5FF2E6" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#1B8F88" stopOpacity="0.78" />
          </linearGradient>
        </defs>
        <path
          d="M16 14 L80 14 L72 104 Q71 108 66 108 L30 108 Q25 108 24 104 Z"
          fill="rgba(255,255,255,0.035)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="2"
        />
        <g clipPath="url(#burden-glass-clip)">
          <rect
            x="10"
            y={liquidTop}
            width="76"
            height={118 - liquidTop}
            fill="url(#burden-water-grad)"
            style={{ transition: 'y 0.45s cubic-bezier(0.22, 1, 0.36, 1), height 0.45s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
          {water > 0 && (
            <ellipse
              cx="48"
              cy={liquidTop}
              rx="30"
              ry="3.5"
              fill="#7CF8EE"
              opacity="0.65"
              style={{ transition: 'cy 0.45s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </g>
        <path d="M24 22 L28 96" stroke="rgba(255,255,255,0.22)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="liquid-glass-meta">
        <div className="liquid-glass-count">
          {water}
          <small>/ 8 · {water * 250} ML</small>
        </div>
        <div className="liquid-glass-actions">
          <button type="button" className="burden-btn-primary" onClick={() => setWithUndo(water + 1)} disabled={water >= 8}>
            +1
          </button>
          <button type="button" className="burden-btn-ghost" onClick={() => setWithUndo(water - 1)} disabled={water <= 0}>
            -1
          </button>
          <button
            type="button"
            className="burden-btn-ghost"
            onClick={() => {
              if (prev !== null) {
                onChange(prev)
                setPrev(null)
              }
            }}
            disabled={prev === null}
          >
            Undo
          </button>
        </div>
        <span style={{ font: "400 10px/1.3 'JetBrains Mono', monospace", color: '#91A0B2', letterSpacing: '0.06em' }}>
          {water === 0 ? 'TAP GLASS TO FILL.' : water >= 8 ? 'LINE HELD. FULL.' : 'TAP GLASS OR USE PILLS.'}
        </span>
      </div>
    </div>
  )
}

function SleepDial({
  hours,
  color,
  copy,
  onChange,
}: {
  hours: number
  color: string
  copy: string
  onChange: (next: number) => void
}) {
  const dragging = React.useRef(false)
  const size = 180
  const cx = 90
  const cy = 90
  const r = 72
  const circumference = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, hours / 12))
  const dashOffset = circumference * (1 - frac)
  const angle = frac * Math.PI * 2 - Math.PI / 2
  const tx = cx + Math.cos(angle) * r
  const ty = cy + Math.sin(angle) * r

  const updateFromPointer = (clientX: number, clientY: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect()
    const x = clientX - (rect.left + rect.width / 2)
    const y = clientY - (rect.top + rect.height / 2)
    let a = Math.atan2(y, x) + Math.PI / 2
    if (a < 0) a += Math.PI * 2
    const rawHours = (a / (Math.PI * 2)) * 12
    const snapped = Math.max(0, Math.min(12, Math.round(rawHours * 2) / 2))
    onChange(snapped)
  }

  return (
    <div className="sleep-dial-wrap">
      <svg
        className="sleep-dial-svg"
        viewBox={`0 0 ${size} ${size}`}
        role="slider"
        tabIndex={0}
        aria-label="Hours of sleep"
        aria-valuemin={0}
        aria-valuemax={12}
        aria-valuenow={hours}
        onPointerDown={e => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          updateFromPointer(e.clientX, e.clientY, e.currentTarget)
        }}
        onPointerMove={e => {
          if (!dragging.current) return
          updateFromPointer(e.clientX, e.clientY, e.currentTarget)
        }}
        onPointerUp={() => {
          dragging.current = false
        }}
        onPointerCancel={() => {
          dragging.current = false
        }}
        onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault()
            onChange(Math.min(12, hours + 0.5))
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault()
            onChange(Math.max(0, hours - 0.5))
          }
        }}
      >
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ filter: `drop-shadow(0 0 10px ${color}66)` }}
        />
        <circle cx={tx} cy={ty} r="9" fill="#080B13" stroke={color} strokeWidth="3" />
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fill="#E8EDF3"
          style={{ font: "600 32px 'Space Grotesk', sans-serif", fontVariantNumeric: 'tabular-nums' }}
        >
          {hours.toFixed(1)}h
        </text>
        <text
          x={cx}
          y={cy + 20}
          textAnchor="middle"
          fill={color}
          style={{ font: "500 9.5px 'JetBrains Mono', monospace", letterSpacing: '0.08em' }}
        >
          {copy.toUpperCase()}
        </text>
      </svg>
    </div>
  )
}

export function DailyBento() {
  const {
    today,
    loading,
    syncError,
    remoteEnabled,
    todayLog,
    updateTodayLog,
    quitStreaks,
    addQuitStreak,
    deleteQuitStreak,
    slipQuitStreak,
  } = useBurdenModules()

  const now = useLiveNow()
  const [streakName, setStreakName] = useState('')
  const [armedId, setArmedId] = useState<string | null>(null)

  useEffect(() => {
    if (!armedId) return
    const timeout = window.setTimeout(() => setArmedId(null), 4000)
    return () => window.clearTimeout(timeout)
  }, [armedId])

  const water = todayLog.water_count
  const sleep = todayLog.sleep_hours
  const priorities = todayLog.non_negotiables
  const prioritiesFilled = priorities.filter(value => value.trim().length > 0).length
  const tone = sleepTone(sleep)
  const sleepFill = `${Math.max(0, Math.min(100, (sleep / 12) * 100))}%`

  const sortedStreaks = useMemo(
    () => quitStreaks.slice().sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [quitStreaks],
  )

  const setWater = (index: number) => {
    const next = water === index + 1 ? index : index + 1
    updateTodayLog({ water_count: next })
  }

  const setPriority = (index: number, value: string) => {
    const next: [string, string, string] = [priorities[0], priorities[1], priorities[2]]
    next[index] = value
    updateTodayLog({ non_negotiables: next })
  }

  const submitStreak = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!streakName.trim()) return
    addQuitStreak(streakName)
    setStreakName('')
  }

  const handleSlip = (streak: QuitStreakRow) => {
    if (armedId !== streak.id) {
      setArmedId(streak.id)
      return
    }
    slipQuitStreak(streak.id)
    setArmedId(null)
  }

  return (
    <section className="burden-screen daily-bento" aria-label="Daily Log">
      <ModuleHead kicker={`DAILY LOG // ${formatToday(today)}`} title="Today's load, in plain sight.">
        <SyncReadout loading={loading} error={syncError} remoteEnabled={remoteEnabled} />
      </ModuleHead>

      <div className="daily-grid">
        <BentoCard
          code="01"
          title="FUEL // WATER"
          className="card-water"
          meta={
            <span className="bento-count" style={{ color: water > 0 ? CYAN : undefined }}>
              {water}/8
            </span>
          }
        >
          <LiquidWaterGlass
            water={water}
            onChange={next => updateTodayLog({ water_count: next })}
          />
        </BentoCard>

        <BentoCard
          code="02"
          title="RECOVERY // SLEEP"
          className="card-sleep"
          meta={<span className="bento-count" style={{ color: tone.color }}>{sleep.toFixed(1)}H</span>}
        >
          <SleepDial
            hours={sleep}
            color={tone.color}
            copy={tone.copy}
            onChange={next => updateTodayLog({ sleep_hours: next })}
          />
        </BentoCard>

        <BentoCard
          code="03"
          title="THE ONE THING"
          className="card-thing"
          meta={
            <span className="bento-count" style={{ color: prioritiesFilled > 0 ? CYAN : undefined }}>
              {prioritiesFilled}/3 SET
            </span>
          }
        >
          <div className="one-thing-list">
            {priorities.map((value, index) => (
              <label key={index} className="one-thing-row">
                <span className="one-thing-mark" aria-hidden="true" style={{ color: value.trim() ? CYAN : undefined }}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <input
                  className="one-thing-input"
                  type="text"
                  value={value}
                  maxLength={110}
                  placeholder={
                    index === 0
                      ? '01 // The one thing that must happen'
                      : index === 1
                        ? '02 // Then this'
                        : '03 // And this'
                  }
                  aria-label={`Non-negotiable ${index + 1}`}
                  onChange={event => setPriority(index, event.target.value)}
                />
              </label>
            ))}
          </div>
          <p className="card-footnote">NO MORE THAN THREE. IF EVERYTHING MATTERS, NOTHING DOES.</p>
        </BentoCard>

        <BentoCard
          code="04"
          title="HELD THE LINE"
          className="card-streaks"
          meta={<span className="bento-count">{sortedStreaks.length} HELD</span>}
        >
          <form className="streak-form" onSubmit={submitStreak}>
            <input
              className="streak-input"
              type="text"
              value={streakName}
              maxLength={80}
              placeholder="Name the habit you're breaking…"
              aria-label="New quit streak name"
              onChange={event => setStreakName(event.target.value)}
            />
            <button type="submit" className="streak-add" disabled={!streakName.trim()}>
              ADD STREAK
            </button>
          </form>

          {sortedStreaks.length === 0 ? (
            <p className="bento-empty">Nothing held yet. Name the thing you're quitting above.</p>
          ) : (
            <ul className="streak-list">
              {sortedStreaks.map(streak => {
                const armed = armedId === streak.id
                const days = daysHeld(streak.last_reset_at, now)
                return (
                  <li key={streak.id} className={`streak-row ${armed ? 'is-armed' : ''}`}>
                    <div className="streak-info">
                      <span className="streak-name">{streak.name}</span>
                      <span className="streak-slips">
                        SLIPS: <b>{streak.slip_count}</b>
                      </span>
                    </div>
                    <div className="streak-days" aria-label={`${days} ${days === 1 ? 'day' : 'days'} held`}>
                      <strong>{days}</strong>
                      <span>{days === 1 ? 'DAY' : 'DAYS'}</span>
                    </div>
                    <div className="streak-actions">
                      <button
                        type="button"
                        className={`slip-btn ${armed ? 'is-armed' : ''}`}
                        onClick={() => handleSlip(streak)}
                        aria-label={
                          armed ? `Confirm slip for ${streak.name}. This resets the streak to zero.` : `Log a slip for ${streak.name}`
                        }
                      >
                        {armed ? 'CONFIRM SLIP' : 'SLIPPED'}
                      </button>
                      <button
                        type="button"
                        className="streak-delete"
                        aria-label={`Delete ${streak.name}`}
                        title="Delete streak"
                        onClick={() => {
                          if (armedId === streak.id) setArmedId(null)
                          deleteQuitStreak(streak.id)
                        }}
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                          <path d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8h6l.6-8M6.6 6.8v3.4M9.4 6.8v3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                    {armed ? (
                      <p className="streak-confirm" role="status">
                        Reset to zero. No lies.
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="card-footnote streak-footnote">
            <span className="streak-footnote-dot" aria-hidden="true" />
            Reset to zero. No lies.
          </p>
        </BentoCard>

        <BentoCard
          code="05"
          title="DAMAGE REPORT"
          className="card-damage"
          meta={<span className="bento-count">{todayLog.damage_report.length} CHARS // AUTO-SAVE</span>}
        >
          <label className="damage-label" htmlFor="damage-report">
            ONE LINE A DAY
          </label>
          <input
            id="damage-report"
            className="damage-input"
            type="text"
            value={todayLog.damage_report}
            maxLength={180}
            placeholder="What hurt today, and did you still show up?"
            enterKeyHint="done"
            autoComplete="off"
            onChange={event => updateTodayLog({ damage_report: event.target.value })}
            onBlur={event => updateTodayLog({ damage_report: event.target.value })}
          />
        </BentoCard>
      </div>
    </section>
  )
}

export default DailyBento
