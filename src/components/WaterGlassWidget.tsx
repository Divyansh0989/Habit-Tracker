import React, { useState } from 'react'
import { useBurdenModules } from '../hooks/useBurdenModules'

/**
 * Shared interactive SVG liquid water glass widget.
 * Uses the same Supabase/localStorage-backed useBurdenModules() state across
 * both Command (compact) and Balance & Year (full).
 */
export function WaterGlassWidget({
  compact = false,
  water: externalWater,
  onChange: externalOnChange,
}: {
  compact?: boolean
  water?: number
  onChange?: (next: number) => void
}) {
  const internal = useBurdenModules()
  const water = externalWater ?? internal.todayLog.water_count
  const onChange = externalOnChange ?? ((next: number) => internal.updateTodayLog({ water_count: next }))

  const [prev, setPrev] = useState<number | null>(null)
  const setWithUndo = (next: number) => {
    const clamped = Math.max(0, Math.min(8, next))
    if (clamped === water) return
    setPrev(water)
    onChange(clamped)
  }

  const pct = Math.max(0, Math.min(1, water / 8))
  const liquidTop = 104 - pct * 82
  const w = compact ? 44 : 96
  const h = compact ? 64 : 118

  return (
    <div
      className={`liquid-glass-wrap ${compact ? 'is-compact' : ''}`}
      style={compact ? { gap: 10, padding: '2px 0', alignItems: 'center' } : undefined}
    >
      <svg
        className="liquid-glass-svg"
        style={compact ? { width: w, height: h, flex: '0 0 auto' } : undefined}
        viewBox="0 0 96 118"
        role="button"
        tabIndex={0}
        aria-label={`Water intake ${water} of 8 glasses. Click to add one glass.`}
        onClick={e => {
          e.stopPropagation()
          setWithUndo(water >= 8 ? 0 : water + 1)
        }}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setWithUndo(water >= 8 ? 0 : water + 1)
          }
        }}
      >
        <defs>
          <clipPath id={compact ? 'burden-glass-clip-sm' : 'burden-glass-clip'}>
            <path d="M16 14 L80 14 L72 104 Q71 108 66 108 L30 108 Q25 108 24 104 Z" />
          </clipPath>
          <linearGradient id={compact ? 'burden-water-grad-sm' : 'burden-water-grad'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5FF2E6" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#1B8F88" stopOpacity="0.78" />
          </linearGradient>
        </defs>
        <path
          d="M16 14 L80 14 L72 104 Q71 108 66 108 L30 108 Q25 108 24 104 Z"
          fill="rgba(255,255,255,0.04)"
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="2.4"
        />
        <g clipPath={`url(#${compact ? 'burden-glass-clip-sm' : 'burden-glass-clip'})`}>
          <rect
            x="10"
            y={liquidTop}
            width="76"
            height={118 - liquidTop}
            fill={`url(#${compact ? 'burden-water-grad-sm' : 'burden-water-grad'})`}
            style={{ transition: 'y 0.4s cubic-bezier(0.22, 1, 0.36, 1), height 0.4s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
          {water > 0 && (
            <ellipse
              cx="48"
              cy={liquidTop}
              rx="30"
              ry="3.5"
              fill="#7CF8EE"
              opacity="0.65"
              style={{ transition: 'cy 0.4s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </g>
        <path d="M24 22 L28 96" stroke="rgba(255,255,255,0.24)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="liquid-glass-meta" style={compact ? { gap: 5 } : undefined}>
        <div
          className="liquid-glass-count"
          style={compact ? { fontSize: 16, lineHeight: 1.1 } : undefined}
        >
          {water}
          <small style={compact ? { fontSize: 10 } : undefined}>/ 8 · {water * 250} ML</small>
        </div>
        <div className="liquid-glass-actions" style={compact ? { gap: 5 } : undefined}>
          <button
            type="button"
            className="burden-btn-primary"
            style={compact ? { padding: '4px 10px', fontSize: 11, minHeight: 'auto' } : undefined}
            onClick={e => {
              e.stopPropagation()
              setWithUndo(water + 1)
            }}
            disabled={water >= 8}
          >
            +1
          </button>
          <button
            type="button"
            className="burden-btn-ghost"
            style={compact ? { padding: '4px 9px', fontSize: 11, minHeight: 'auto' } : undefined}
            onClick={e => {
              e.stopPropagation()
              setWithUndo(water - 1)
            }}
            disabled={water <= 0}
          >
            -1
          </button>
          <button
            type="button"
            className="burden-btn-ghost"
            style={compact ? { padding: '4px 9px', fontSize: 11, minHeight: 'auto' } : undefined}
            onClick={e => {
              e.stopPropagation()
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
      </div>
    </div>
  )
}

export default WaterGlassWidget
