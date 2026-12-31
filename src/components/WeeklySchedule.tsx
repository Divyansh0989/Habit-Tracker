import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBurdenModules, clampScheduleStart } from '../hooks/useBurdenModules'
import type { BlockCategory, BurdenModulesApi, TimeBlockRow } from '../hooks/useBurdenModules'
import { BentoCard, ModuleHead, SyncReadout } from './BurdenPrimitives'

const DAYS = [
  { index: 0, short: 'MON', label: 'Monday' },
  { index: 1, short: 'TUE', label: 'Tuesday' },
  { index: 2, short: 'WED', label: 'Wednesday' },
  { index: 3, short: 'THU', label: 'Thursday' },
  { index: 4, short: 'FRI', label: 'Friday' },
  { index: 5, short: 'SAT', label: 'Saturday' },
  { index: 6, short: 'SUN', label: 'Sunday' },
]

const FIRST_HOUR = 5
const HOUR_COUNT = 19 // 05:00 through 23:00 starts; the grid ends at 24:00
const DURATIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]

interface CategoryMeta {
  label: string
  color: string
  bg: string
  hint: string
}

const CATEGORIES: Record<BlockCategory, CategoryMeta> = {
  work: { label: 'Deep Work', color: '#36CFC3', bg: 'rgba(54,207,195,0.10)', hint: 'Focus / craft' },
  body: { label: 'Training', color: '#E43B45', bg: 'rgba(228,59,69,0.10)', hint: 'Body / output' },
  recovery: { label: 'Rest', color: '#D6A65D', bg: 'rgba(214,166,93,0.10)', hint: 'Recovery' },
  burden: { label: 'Hard Thing', color: '#E8EDF3', bg: 'rgba(232,237,243,0.08)', hint: 'The one thing' },
}

const CATEGORY_ORDER: BlockCategory[] = ['work', 'body', 'recovery', 'burden']

function asCategory(value: string): BlockCategory {
  return value === 'body' || value === 'recovery' || value === 'burden' ? value : 'work'
}

function formatHour(hour: number): string {
  const whole = Math.floor(hour)
  const minutes = Math.round((hour - whole) * 60)
  return `${String(whole).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function formatTimeRange(start: number, duration: number): string {
  return `${formatHour(start)}–${formatHour(Math.min(24, start + duration))}`
}

function formatDurationOption(duration: number): string {
  return `${Number.isInteger(duration) ? duration.toFixed(0) : duration.toFixed(1)}H`
}

const START_OPTIONS = Array.from({ length: HOUR_COUNT * 2 }, (_, index) => FIRST_HOUR + index * 0.5)

interface EditorState {
  mode: 'create' | 'edit'
  id: string | null
  title: string
  day_of_week: number
  start_hour: number
  duration_hours: number
  category: BlockCategory
}

interface DropHint {
  day: number
  start: number
}

export function WeeklySchedule({ modules: externalModules }: { modules?: BurdenModulesApi } = {}) {
  const internalModules = useBurdenModules()
  const {
    loading,
    syncError,
    remoteEnabled,
    timeBlocks,
    createTimeBlock,
    updateTimeBlock,
    moveTimeBlock,
    deleteTimeBlock,
  } = externalModules ?? internalModules

  const todayIndex = useMemo(() => (new Date().getDay() + 6) % 7, [])
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropHint, setDropHint] = useState<DropHint | null>(null)

  const blocksByDay = useMemo(() => {
    const map: TimeBlockRow[][] = Array.from({ length: 7 }, () => [])
    for (const block of timeBlocks) {
      const day = Math.max(0, Math.min(6, Math.round(block.day_of_week)))
      map[day].push(block)
    }
    for (const list of map) list.sort((a, b) => a.start_hour - b.start_hour || a.created_at.localeCompare(b.created_at))
    return map
  }, [timeBlocks])

  const draggingBlock = useMemo(
    () => (draggingId ? timeBlocks.find(block => block.id === draggingId) ?? null : null),
    [draggingId, timeBlocks],
  )

  useEffect(() => {
    if (!editor) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditor(null)
    }
    window.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [editor])

  const openCreate = (day: number, startHour: number) => {
    setEditor({
      mode: 'create',
      id: null,
      title: '',
      day_of_week: Math.max(0, Math.min(6, day)),
      start_hour: clampScheduleStart(startHour, 1),
      duration_hours: 1,
      category: 'work',
    })
  }

  const openEdit = (block: TimeBlockRow) => {
    setEditor({
      mode: 'edit',
      id: block.id,
      title: block.title,
      day_of_week: Math.max(0, Math.min(6, Math.round(block.day_of_week))),
      start_hour: block.start_hour,
      duration_hours: block.duration_hours,
      category: asCategory(block.category),
    })
  }

  const submitEditor = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editor) return
    const title = editor.title.trim()
    if (!title) return
    const start = clampScheduleStart(editor.start_hour, editor.duration_hours)
    const payload = {
      title,
      day_of_week: editor.day_of_week,
      start_hour: start,
      duration_hours: editor.duration_hours,
      category: editor.category,
    }
    if (editor.mode === 'create') {
      createTimeBlock(payload)
    } else if (editor.id) {
      updateTimeBlock(editor.id, payload)
    }
    setEditor(null)
  }

  const deleteFromEditor = () => {
    if (editor?.mode === 'edit' && editor.id) deleteTimeBlock(editor.id)
    setEditor(null)
  }

  // ------------------------------------------------------------ drag and drop
  const startDrag = (event: React.DragEvent<HTMLElement>, block: TimeBlockRow) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', block.id)
    setDraggingId(block.id)
    setDropHint(null)
  }

  const endDrag = () => {
    setDraggingId(null)
    setDropHint(null)
  }

  const dropStartFromEvent = (event: React.DragEvent<HTMLElement>, duration: number): number => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.height <= 0) return FIRST_HOUR
    const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    const rawStart = FIRST_HOUR + ratio * HOUR_COUNT
    const snapped = Math.round(rawStart * 2) / 2
    return clampScheduleStart(snapped, duration)
  }

  const handleDragOver = (event: React.DragEvent<HTMLElement>, dayIndex: number) => {
    const block = draggingBlock
    if (!block) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const start = dropStartFromEvent(event, block.duration_hours)
    setDropHint(prev => (prev && prev.day === dayIndex && prev.start === start ? prev : { day: dayIndex, start }))
  }

  const handleDrop = (event: React.DragEvent<HTMLElement>, dayIndex: number) => {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/plain') || draggingId
    const block = timeBlocks.find(item => item.id === id)
    setDraggingId(null)
    setDropHint(null)
    if (!block) return
    const start = dropStartFromEvent(event, block.duration_hours)
    moveTimeBlock(block.id, dayIndex, start)
  }

  const editorMaxStart = editor ? 24 - editor.duration_hours : 23.5
  const editorStartOptions = START_OPTIONS.filter(value => value <= editorMaxStart)

  return (
    <section className="burden-screen schedule-screen" aria-label="Weekly Schedule">
      <ModuleHead kicker="SCHEDULE // SEVEN DAYS, NINETEEN HOURS" title="Give every hour a job.">
        <SyncReadout loading={loading} error={syncError} remoteEnabled={remoteEnabled} />
      </ModuleHead>

      <BentoCard
        code="01"
        title="WEEK GRID"
        className="card-schedule"
        meta={
          <span className="bento-count">
            {timeBlocks.length} {timeBlocks.length === 1 ? 'BLOCK' : 'BLOCKS'} // DRAG TO MOVE
          </span>
        }
      >
        <div className="sched-toolbar">
          <div className="sched-legend" aria-label="Block categories">
            {CATEGORY_ORDER.map(key => {
              const meta = CATEGORIES[key]
              return (
                <span key={key} className="sched-legend-item">
                  <i style={{ background: meta.color }} aria-hidden="true" />
                  {meta.label}
                </span>
              )
            })}
          </div>
          <div className="sched-toolbar-right">
            <span className="sched-toolbar-hint">CLICK AN EMPTY SLOT TO BLOCK IT</span>
            <button type="button" className="sched-new" onClick={() => openCreate(todayIndex, 9)}>
              <span aria-hidden="true">+</span> ADD BLOCK
            </button>
          </div>
        </div>

        <div className="sched-scroll">
          <div className="sched">
            <div className="sched-head">
              <div className="sched-corner">TIME</div>
              {DAYS.map(day => (
                <div
                  key={day.index}
                  className={`sched-day-head ${day.index === todayIndex ? 'is-today' : ''} ${day.index >= 5 ? 'is-weekend' : ''}`}
                >
                  <span className="sched-day-short">{day.short}</span>
                  {day.index === todayIndex ? <span className="sched-day-today">TODAY</span> : null}
                </div>
              ))}
            </div>

            <div className="sched-body">
              <div className="sched-times" aria-hidden="true">
                {Array.from({ length: HOUR_COUNT }, (_, index) => {
                  const hour = FIRST_HOUR + index
                  return (
                    <span key={hour} style={{ top: `calc(${index} * var(--sched-hour))` }}>
                      {formatHour(hour)}
                    </span>
                  )
                })}
              </div>

              <div className="sched-grid">
                {DAYS.map(day => {
                  const dayBlocks = blocksByDay[day.index]
                  const showGhost = dropHint?.day === day.index && draggingBlock
                  return (
                    <div
                      key={day.index}
                      className={`sched-col ${day.index >= 5 ? 'is-weekend' : ''} ${dropHint?.day === day.index ? 'is-drop-target' : ''}`}
                      data-day={day.index}
                      onDragOver={event => handleDragOver(event, day.index)}
                      onDrop={event => handleDrop(event, day.index)}
                    >
                      {Array.from({ length: HOUR_COUNT }, (_, hourIndex) => {
                        const hour = FIRST_HOUR + hourIndex
                        return [0, 0.5].map(offset => (
                          <div
                            key={`${hour}-${offset}`}
                            className={`sched-slot ${offset === 0 ? 'is-hour' : ''}`}
                            aria-hidden="true"
                            onClick={() => openCreate(day.index, hour + offset)}
                          />
                        ))
                      })}

                      {showGhost && dropHint && draggingBlock ? (
                        <div
                          className="sched-drop-ghost"
                          aria-hidden="true"
                          style={{
                            top: `calc(${dropHint.start - FIRST_HOUR} * var(--sched-hour))`,
                            height: `calc(${draggingBlock.duration_hours} * var(--sched-hour))`,
                          }}
                        >
                          <span>DROP // {formatHour(dropHint.start)}</span>
                        </div>
                      ) : null}

                      {dayBlocks.map(block => {
                        const meta = CATEGORIES[asCategory(block.category)]
                        const compact = block.duration_hours < 1
                        const tight = block.duration_hours < 1.5
                        return (
                          <div
                            key={block.id}
                            role="button"
                            tabIndex={0}
                            draggable
                            className={`sched-block ${compact ? 'is-compact' : ''} ${tight ? 'is-tight' : ''} ${draggingId === block.id ? 'is-dragging' : ''}`}
                            style={
                              {
                                top: `calc(${block.start_hour - FIRST_HOUR} * var(--sched-hour))`,
                                height: `calc(${block.duration_hours} * var(--sched-hour))`,
                                ['--cat' as string]: meta.color,
                                ['--cat-bg' as string]: meta.bg,
                              } as React.CSSProperties
                            }
                            aria-label={`${block.title}, ${meta.label}, ${formatTimeRange(block.start_hour, block.duration_hours)}, ${DAYS[Math.max(0, Math.min(6, block.day_of_week))].label}. Press Enter to edit, or drag to move.`}
                            onClick={event => {
                              event.stopPropagation()
                              openEdit(block)
                            }}
                            onKeyDown={event => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                openEdit(block)
                              }
                            }}
                            onDragStart={event => startDrag(event, block)}
                            onDragEnd={endDrag}
                          >
                            <span className="sched-block-time">
                              {formatTimeRange(block.start_hour, block.duration_hours)}
                            </span>
                            <span className="sched-block-title">{block.title}</span>
                            <span className="sched-block-cat">{meta.label}</span>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="card-footnote">
          05:00–24:00. CLICK AN EMPTY SLOT TO PLACE A BLOCK, CLICK A BLOCK TO EDIT, DRAG IT TO MOVE IT. EVERY MOVE SAVES
          IMMEDIATELY.
        </p>
      </BentoCard>

      {editor && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="sched-modal-backdrop"
              role="presentation"
              onMouseDown={event => {
                if (event.target === event.currentTarget) setEditor(null)
              }}
            >
              <div className="sched-modal" role="dialog" aria-modal="true" aria-labelledby="sched-modal-title">
                <header className="sched-modal-head">
                  <div>
                    <p className="sched-modal-kicker">{editor.mode === 'create' ? 'NEW BLOCK' : 'EDIT BLOCK'}</p>
                    <h3 id="sched-modal-title">{editor.mode === 'create' ? 'Block the time.' : 'Adjust the block.'}</h3>
                  </div>
                  <button
                    type="button"
                    className="sched-modal-close"
                    onClick={() => setEditor(null)}
                    aria-label="Close block editor"
                    title="Close"
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </button>
                </header>

                <form className="sched-form" onSubmit={submitEditor}>
                  <label className="sched-field">
                    <span>WHAT ARE YOU DOING?</span>
                    <input
                      autoFocus
                      type="text"
                      value={editor.title}
                      maxLength={90}
                      required
                      placeholder="e.g. Deep work — system design"
                      autoComplete="off"
                      onChange={event => setEditor({ ...editor, title: event.target.value })}
                    />
                  </label>

                  <div className="sched-form-row">
                    <label className="sched-field">
                      <span>DAY</span>
                      <select
                        value={editor.day_of_week}
                        onChange={event => setEditor({ ...editor, day_of_week: Number(event.target.value) })}
                      >
                        {DAYS.map(day => (
                          <option key={day.index} value={day.index}>
                            {day.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sched-field">
                      <span>START</span>
                      <select
                        value={editor.start_hour}
                        onChange={event =>
                          setEditor({
                            ...editor,
                            start_hour: clampScheduleStart(Number(event.target.value), editor.duration_hours),
                          })
                        }
                      >
                        {editorStartOptions.map(value => (
                          <option key={value} value={value}>
                            {formatHour(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sched-field">
                      <span>DURATION</span>
                      <select
                        value={editor.duration_hours}
                        onChange={event => {
                          const duration = Number(event.target.value)
                          setEditor({
                            ...editor,
                            duration_hours: duration,
                            start_hour: clampScheduleStart(editor.start_hour, duration),
                          })
                        }}
                      >
                        {DURATIONS.map(duration => (
                          <option key={duration} value={duration}>
                            {formatDurationOption(duration)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <fieldset className="sched-categories">
                    <legend>CATEGORY</legend>
                    <div className="sched-cat-grid">
                      {CATEGORY_ORDER.map(key => {
                        const meta = CATEGORIES[key]
                        const active = editor.category === key
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`sched-cat ${active ? 'is-active' : ''}`}
                            style={{ ['--cat' as string]: meta.color } as React.CSSProperties}
                            aria-pressed={active}
                            onClick={() => setEditor({ ...editor, category: key })}
                          >
                            <i aria-hidden="true" />
                            <span>{meta.label}</span>
                            <small>{meta.hint}</small>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  <div className="sched-modal-actions">
                    {editor.mode === 'edit' ? (
                      <button type="button" className="sched-delete" onClick={deleteFromEditor}>
                        DELETE BLOCK
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="sched-modal-actions-right">
                      <button type="button" className="sched-cancel" onClick={() => setEditor(null)}>
                        CANCEL
                      </button>
                      <button type="submit" className="sched-save" disabled={!editor.title.trim()}>
                        {editor.mode === 'create' ? 'PLACE BLOCK' : 'SAVE BLOCK'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}

export default WeeklySchedule
