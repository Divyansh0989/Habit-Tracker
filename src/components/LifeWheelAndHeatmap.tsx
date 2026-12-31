import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBurdenModules } from '../hooks/useBurdenModules'
import type { HeatDay, WheelAxis } from '../hooks/useBurdenModules'
import { BentoCard, ModuleHead, SyncReadout } from './BurdenPrimitives'

const CYAN = '#36CFC3'
const CRIMSON = '#E43B45'

const AXES: Array<{ key: WheelAxis; label: string }> = [
  { key: 'mind', label: 'Mind' },
  { key: 'body', label: 'Body' },
  { key: 'craft', label: 'Craft' },
  { key: 'money', label: 'Money' },
  { key: 'discipline', label: 'Discipline' },
  { key: 'peace', label: 'Peace' },
]

const CX = 210
const CY = 200
const RADAR_RADIUS = 128
const RINGS = [0.2, 0.4, 0.6, 0.8, 1]

function axisPoint(index: number, score: number, radius = RADAR_RADIUS): [number, number] {
  const angle = ((-90 + index * 60) * Math.PI) / 180
  const r = radius * (Math.max(0, Math.min(10, score)) / 10)
  return [CX + Math.cos(angle) * r, CY + Math.sin(angle) * r]
}

function hexPoints(fraction: number): string {
  return AXES.map((_, index) => {
    const angle = ((-90 + index * 60) * Math.PI) / 180
    const r = RADAR_RADIUS * fraction
    return `${(CX + Math.cos(angle) * r).toFixed(2)},${(CY + Math.sin(angle) * r).toFixed(2)}`
  }).join(' ')
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y || 1970, (m || 1) - 1, d || 1)
}

function formatTooltipDate(key: string): string {
  const date = parseDateKey(key)
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(/ /g, ' ')
    .toUpperCase()
}

interface TipState {
  x: number
  y: number
  day: HeatDay
}

export function LifeWheelAndHeatmap() {
  const { year, loading, syncError, remoteEnabled, wheel, setWheelScore, heatDays } = useBurdenModules()
  const [tip, setTip] = useState<TipState | null>(null)

  useEffect(() => {
    if (!tip) return
    const hide = () => setTip(null)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [tip])

  const wheelPoints = useMemo(
    () =>
      AXES.map((axis, index) => {
        const [x, y] = axisPoint(index, wheel[axis.key])
        return `${x.toFixed(2)},${y.toFixed(2)}`
      }).join(' '),
    [wheel],
  )

  const heatLayout = useMemo(() => {
    if (heatDays.length === 0) {
      return { cells: [] as Array<{ day: HeatDay; week: number; row: number }>, weeks: 52, monthLabels: [] as Array<{ key: number; label: string; week: number }> }
    }
    const first = parseDateKey(heatDays[0].date)
    const offset = (first.getDay() + 6) % 7
    const cells = heatDays.map(day => {
      const position = offset + day.dayOfYear
      return { day, week: Math.floor(position / 7), row: position % 7 }
    })
    const weeks = (cells[cells.length - 1]?.week ?? 51) + 1
    const yearStart = new Date(year, 0, 1).getTime()
    const monthLabels = Array.from({ length: 12 }, (_, month) => {
      const firstDay = new Date(year, month, 1)
      const dayOfYear = Math.round((firstDay.getTime() - yearStart) / 86_400_000)
      return {
        key: month,
        label: firstDay.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
        week: Math.floor((offset + dayOfYear) / 7),
      }
    })
    return { cells, weeks, monthLabels }
  }, [heatDays, year])

  const daysOnRecord = useMemo(() => heatDays.filter(day => day.hasData).length, [heatDays])
  const sumScore = AXES.reduce((total, axis) => total + wheel[axis.key], 0)
  const radarLabel = `Life wheel radar. ${AXES.map(axis => `${axis.label} ${wheel[axis.key]} out of 10`).join(', ')}.`

  const showTip = (event: React.MouseEvent<HTMLElement> | React.PointerEvent<HTMLElement>, day: HeatDay) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = typeof window === 'undefined' ? rect.left + rect.width / 2 : Math.min(Math.max(rect.left + rect.width / 2, 96), window.innerWidth - 96)
    setTip({ x, y: rect.top, day })
  }

  const tooltipDetail = tip
    ? tip.day.hasData
      ? `WATER ${tip.day.water}/8 · SLEEP ${tip.day.sleep.toFixed(1)}H · ${tip.day.filled}/3 SET${tip.day.habits ? ` · ${tip.day.habits} HABIT${tip.day.habits === 1 ? '' : 'S'}` : ''}${tip.day.journal ? ' · LOGGED' : ''}`
      : 'NO RECORD // NOTHING CARRIED'
    : ''

  return (
    <section className="burden-screen balance-screen" aria-label="Balance and Year">
      <ModuleHead kicker="BALANCE & YEAR // SIX AXES, ONE YEAR" title="Take the measure. Keep the receipts.">
        <SyncReadout loading={loading} error={syncError} remoteEnabled={remoteEnabled} />
      </ModuleHead>

      <div className="balance-grid">
        <BentoCard
          code="01"
          title="LIFE WHEEL"
          className="card-wheel"
          meta={
            <span className="bento-count">
              {sumScore}/60 // {AXES.filter(axis => wheel[axis.key] <= 3).length} LOW
            </span>
          }
        >
          <div className="wheel-layout">
            <div className="wheel-radar">
              <svg viewBox="0 0 420 400" role="img" aria-label={radarLabel}>
                {RINGS.map(fraction => (
                  <polygon
                    key={fraction}
                    points={hexPoints(fraction)}
                    fill="none"
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                {AXES.map((axis, index) => {
                  const [x, y] = axisPoint(index, 10)
                  const [cx, cy] = axisPoint(index, 0)
                  const low = wheel[axis.key] <= 3
                  const [lx, ly] = axisPoint(index, 10, RADAR_RADIUS + 24)
                  const anchor = index === 0 || index === 3 ? 'middle' : lx > CX ? 'start' : 'end'
                  return (
                    <g key={axis.key}>
                      <line
                        x1={cx}
                        y1={cy}
                        x2={x}
                        y2={y}
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={lx}
                        y={index === 0 ? ly - 6 : ly - 5}
                        textAnchor={anchor}
                        className="wheel-axis-name"
                        fill={low ? CRIMSON : '#E8EDF3'}
                      >
                        {axis.label}
                        <tspan
                          x={lx}
                          dy="14"
                          className="wheel-axis-score"
                          fill={low ? CRIMSON : '#91A0B2'}
                        >
                          {wheel[axis.key]}/10
                        </tspan>
                      </text>
                    </g>
                  )
                })}
                <polygon
                  points={wheelPoints}
                  fill="rgba(54,207,195,0.18)"
                  stroke={CYAN}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                {AXES.map((axis, index) => {
                  const [x, y] = axisPoint(index, wheel[axis.key])
                  return (
                    <circle
                      key={axis.key}
                      cx={x}
                      cy={y}
                      r="3.2"
                      fill={wheel[axis.key] <= 3 ? CRIMSON : CYAN}
                      stroke="#080B13"
                      strokeWidth="1.5"
                    />
                  )
                })}
                <circle cx={CX} cy={CY} r="2" fill="rgba(232,237,243,0.55)" />
              </svg>
            </div>

            <div className="wheel-controls">
              {AXES.map((axis, index) => {
                const score = wheel[axis.key]
                const low = score <= 3
                const tone = low ? CRIMSON : CYAN
                const fill = `${(score / 10) * 100}%`
                return (
                  <div key={axis.key} className={`wheel-control ${low ? 'is-low' : ''}`}>
                    <div className="wheel-control-head">
                      <span className="wheel-control-label">
                        <i style={{ background: tone }} aria-hidden="true" />
                        {axis.label}
                      </span>
                      <strong className="wheel-control-value" style={{ color: tone }}>
                        {score}
                        <small>/10</small>
                      </strong>
                    </div>
                    <input
                      className="wheel-slider"
                      type="range"
                      min={0}
                      max={10}
                      step={1}
                      value={score}
                      aria-label={`${axis.label} score`}
                      aria-valuetext={`${score} out of 10`}
                      onChange={event => setWheelScore(axis.key, Number(event.target.value))}
                      style={{
                        background: `linear-gradient(90deg, ${tone} 0 ${fill}, rgba(255,255,255,0.08) ${fill} 100%)`,
                        ['--wheel-tone' as string]: tone,
                      }}
                    />
                    <span className="wheel-control-index" aria-hidden="true">
                      AX.0{index + 1}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
          <p className="card-footnote">DRAG A SCORE. THE SHAPE FOLLOWS. ANYTHING AT 3 OR BELOW BLEEDS RED.</p>
        </BentoCard>

        <BentoCard
          code="02"
          title="YEAR IN PIXELS"
          className="card-heat"
          meta={
            <span className="bento-count">
              {year} // {daysOnRecord} {daysOnRecord === 1 ? 'DAY' : 'DAYS'} ON RECORD
            </span>
          }
        >
          <div className="heatmap-scroll" onScroll={() => setTip(null)}>
            <div className="heatmap-inner">
              <div className="heat-weekdays" aria-hidden="true">
                {['MON', '', 'WED', '', 'FRI', '', 'SUN'].map((label, index) => (
                  <span key={index} style={{ gridRow: index + 1 }}>
                    {label}
                  </span>
                ))}
              </div>
              <div className="heat-main">
                <div
                  className="heat-months"
                  style={{ ['--heat-weeks' as string]: heatLayout.weeks }}
                  aria-hidden="true"
                >
                  {heatLayout.monthLabels.map(month => (
                    <span key={month.key} style={{ gridColumn: month.week + 1 }}>
                      {month.label}
                    </span>
                  ))}
                </div>
                <div
                  className="heat-grid"
                  role="img"
                  aria-label={`${year} year in pixels. ${daysOnRecord} days with recorded weight out of ${heatDays.length}.`}
                  style={{ ['--heat-weeks' as string]: heatLayout.weeks }}
                >
                  {heatLayout.cells.map(cell => (
                    <span
                      key={cell.day.date}
                      className="heat-cell"
                      data-level={cell.day.level}
                      aria-hidden="true"
                      style={{ gridColumn: cell.week + 1, gridRow: cell.row + 1 }}
                      onMouseEnter={event => showTip(event, cell.day)}
                      onMouseLeave={() => setTip(null)}
                      onPointerDown={event => showTip(event, cell.day)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="heat-legend">
            <div className="heat-legend-scale" aria-label="Intensity scale from empty to carried the weight">
              <span>EMPTY</span>
              <i data-level="0" />
              <i data-level="1" />
              <i data-level="2" />
              <i data-level="3" />
              <span>CARRIED</span>
            </div>
            <span className="heat-legend-hint">HOVER A PIXEL // HABIT LOGS + DAILY LOG</span>
          </div>
          <p className="card-footnote">
            EVERY DAY OF {year}. BRIGHT CYAN MEANS YOU CARRIED THE WEIGHT; DARK MEANS THE DAY WENT UNCLAIMED.
          </p>
        </BentoCard>
      </div>

      {tip && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="heat-tooltip"
              role="tooltip"
              style={{ left: tip.x, top: tip.y }}
            >
              <strong className="heat-tooltip-date">{formatTooltipDate(tip.day.date)}</strong>
              <span className="heat-tooltip-status" data-level={tip.day.level}>
                {tip.day.status}
              </span>
              <span className="heat-tooltip-detail">{tooltipDetail}</span>
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}

export default LifeWheelAndHeatmap
