import React, { useEffect, useMemo, useState } from 'react'
import { useBurdenModules } from '../hooks/useBurdenModules'
import type { FocusNodeRow } from '../hooks/useBurdenModules'
import { BentoCard, ModuleHead, SyncReadout } from './BurdenPrimitives'

interface NodePosition {
  x: number
  y: number
}

const CENTER: NodePosition = { x: 500, y: 280 }
const VIEW_W = 1000
const VIEW_H = 560
const FALLBACK_POSITIONS: NodePosition[] = [
  { x: 500, y: 86 },
  { x: 838, y: 190 },
  { x: 738, y: 470 },
  { x: 262, y: 470 },
  { x: 162, y: 190 },
]
const POSITION_BY_LABEL: Record<string, NodePosition> = {
  Physique: FALLBACK_POSITIONS[0],
  'Craft / Code': FALLBACK_POSITIONS[1],
  Discipline: FALLBACK_POSITIONS[2],
  Reading: FALLBACK_POSITIONS[3],
  Stillness: FALLBACK_POSITIONS[4],
}

function pillarPosition(pillar: FocusNodeRow, index: number): NodePosition {
  return POSITION_BY_LABEL[pillar.label] ?? FALLBACK_POSITIONS[index % FALLBACK_POSITIONS.length]
}

function connectorCurve(target: NodePosition) {
  const c1x = CENTER.x + (target.x - CENTER.x) * 0.35
  const c1y = CENTER.y
  const c2x = target.x
  const c2y = CENTER.y + (target.y - CENTER.y) * 0.55
  return {
    d: `M ${CENTER.x} ${CENTER.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${target.x} ${target.y}`,
    // Point on the cubic at t = 0.5, used for the travelling dot.
    midX: 0.125 * CENTER.x + 0.375 * c1x + 0.5 * target.x,
    midY: 0.125 * CENTER.y + 0.375 * c1y + 0.375 * c2y + 0.125 * target.y,
  }
}

function goalsForPillar(nodes: FocusNodeRow[], pillarId: string): FocusNodeRow[] {
  return nodes
    .filter(node => node.parent_id === pillarId)
    .slice()
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
}

export function FocusMindMap() {
  const {
    loading,
    syncError,
    remoteEnabled,
    focusNodes,
    focusPillars,
    addFocusGoal,
    toggleFocusGoal,
    deleteFocusGoal,
  } = useBurdenModules()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [goalText, setGoalText] = useState('')

  useEffect(() => {
    if (selectedId && !focusPillars.some(pillar => pillar.id === selectedId)) setSelectedId(null)
  }, [focusPillars, selectedId])

  const selectedPillar = useMemo(
    () => focusPillars.find(pillar => pillar.id === selectedId) ?? null,
    [focusPillars, selectedId],
  )
  const selectedGoals = useMemo(
    () => (selectedPillar ? goalsForPillar(focusNodes, selectedPillar.id) : []),
    [focusNodes, selectedPillar],
  )

  const goalStats = useMemo(() => {
    const goals = focusNodes.filter(node => node.parent_id !== null)
    return { total: goals.length, done: goals.filter(goal => goal.completed).length }
  }, [focusNodes])

  const togglePillar = (pillarId: string) => {
    setGoalText('')
    setSelectedId(prev => (prev === pillarId ? null : pillarId))
  }

  const submitGoal = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedPillar || !goalText.trim()) return
    addFocusGoal(selectedPillar.id, goalText)
    setGoalText('')
  }

  return (
    <section className="burden-screen focus-screen" aria-label="2027 Focus">
      <ModuleHead kicker="2027 FOCUS // FIVE PILLARS, ONE YEAR" title="Decide what the year is for.">
        <SyncReadout loading={loading} error={syncError} remoteEnabled={remoteEnabled} />
      </ModuleHead>

      <BentoCard
        code="01"
        title="FOCUS MAP"
        className="card-focus"
        meta={
          <span className="bento-count">
            {goalStats.done}/{goalStats.total} GOALS DONE
          </span>
        }
      >
        <div className="focus-stage" aria-label="2027 focus mind map">
          <svg
            className="focus-links-desktop"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
          >
            {focusPillars.map((pillar, index) => {
              const target = pillarPosition(pillar, index)
              const curve = connectorCurve(target)
              const active = selectedId === pillar.id
              return (
                <g key={pillar.id}>
                  <path d={curve.d} className={`focus-link ${active ? 'is-active' : ''}`} />
                  <circle cx={curve.midX} cy={curve.midY} r="2.2" className={`focus-link-dot ${active ? 'is-active' : ''}`} />
                </g>
              )
            })}
          </svg>

          <svg
            className="focus-links-mobile"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M 50 10 L 50 98" className="focus-link" />
          </svg>

          <div className="focus-center">
            <span className="focus-center-kicker">NORTH STAR // 2027</span>
            <span className="focus-center-title">MY 2027 FOCUS</span>
          </div>

          {focusPillars.map((pillar, index) => {
            const position = pillarPosition(pillar, index)
            const goals = goalsForPillar(focusNodes, pillar.id)
            const done = goals.filter(goal => goal.completed).length
            const active = selectedId === pillar.id
            return (
              <button
                key={pillar.id}
                type="button"
                className={`focus-node ${active ? 'is-active' : ''} ${goals.length > 0 && done === goals.length ? 'is-complete' : ''}`}
                style={{
                  ['--x' as string]: `${(position.x / VIEW_W) * 100}%`,
                  ['--y' as string]: `${(position.y / VIEW_H) * 100}%`,
                }}
                aria-expanded={active}
                aria-controls="focus-pillar-panel"
                onClick={() => togglePillar(pillar.id)}
              >
                <span className="focus-node-dot" aria-hidden="true" />
                <span className="focus-node-name">{pillar.label}</span>
                <span className="focus-node-meta">
                  {goals.length === 0 ? 'SET GOALS' : `${done}/${goals.length} DONE`}
                </span>
              </button>
            )
          })}
        </div>

        <p className="focus-stage-hint">
          <span className="focus-stage-hint-dot" aria-hidden="true" />
          CLICK A PILLAR TO OPEN ITS SUB-GOALS.
        </p>

        <div id="focus-pillar-panel" className="focus-panel" aria-live="polite">
          {selectedPillar ? (
            <>
              <div className="focus-panel-head">
                <div className="focus-panel-heading">
                  <p className="focus-panel-kicker">
                    PILLAR // {String(focusPillars.findIndex(pillar => pillar.id === selectedPillar.id) + 1).padStart(2, '0')}
                  </p>
                  <h4 className="focus-panel-title">{selectedPillar.label}</h4>
                </div>
                <div className="focus-panel-side">
                  <span className="focus-panel-stats">
                    {selectedGoals.filter(goal => goal.completed).length}/{selectedGoals.length} DONE
                  </span>
                  <button
                    type="button"
                    className="focus-panel-close"
                    onClick={() => {
                      setSelectedId(null)
                      setGoalText('')
                    }}
                    aria-label="Close pillar panel"
                    title="Close pillar"
                  >
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              </div>

              <form className="focus-goal-form" onSubmit={submitGoal}>
                <input
                  className="focus-goal-input"
                  type="text"
                  value={goalText}
                  maxLength={120}
                  placeholder={`Add a sub-goal under ${selectedPillar.label}…`}
                  aria-label={`New sub-goal under ${selectedPillar.label}`}
                  autoComplete="off"
                  onChange={event => setGoalText(event.target.value)}
                />
                <button type="submit" className="focus-goal-add" disabled={!goalText.trim()}>
                  ADD GOAL
                </button>
              </form>

              {selectedGoals.length === 0 ? (
                <p className="bento-empty">
                  No sub-goals yet. Break {selectedPillar.label} into something you can do on a Tuesday.
                </p>
              ) : (
                <ul className="focus-goal-list">
                  {selectedGoals.map(goal => (
                    <li key={goal.id} className={`focus-goal ${goal.completed ? 'is-done' : ''}`}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={goal.completed}
                        className="focus-goal-main"
                        onClick={() => toggleFocusGoal(goal.id)}
                      >
                        <span className="focus-goal-box" aria-hidden="true">
                          {goal.completed ? (
                            <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
                              <path d="M3.2 8.4l3 3 6.6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          ) : null}
                        </span>
                        <span className="focus-goal-text">{goal.label}</span>
                      </button>
                      <button
                        type="button"
                        className="focus-goal-delete"
                        aria-label={`Delete goal ${goal.label}`}
                        title="Delete goal"
                        onClick={() => deleteFocusGoal(goal.id)}
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                          <path d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8h6l.6-8M6.6 6.8v3.4M9.4 6.8v3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div className="focus-panel-empty">
              <span className="focus-panel-empty-mark" aria-hidden="true">
                +
              </span>
              <p>
                Select a pillar above to open its sub-goals. Five pillars only — everything else is noise.
              </p>
            </div>
          )}
        </div>
      </BentoCard>
    </section>
  )
}

export default FocusMindMap
