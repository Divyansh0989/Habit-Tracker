import React, { useState } from 'react'
import { dateKey } from '../data/seed'

const percentage = b => Math.round(Math.max(0, Math.min(1, b.pages / Math.max(1, b.total))) * 100)
const isComplete = b => ['Complete', 'Completed'].includes(b.status)

function ReadingGoalRing({ minutes, goal = 60 }) {
  const r = 64
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, minutes / Math.max(1, goal)))
  const color = frac >= 0.5 ? '#36CFC3' : '#D6A65D'
  return (
    <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label={`Daily reading goal ${minutes} of ${goal} minutes`}>
      <circle cx="80" cy="80" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
      <circle
        cx="80"
        cy="80"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - frac)}
        transform="rotate(-90 80 80)"
        style={{ transition: 'stroke-dashoffset 0.45s cubic-bezier(0.22, 1, 0.36, 1)', filter: `drop-shadow(0 0 10px ${color}55)` }}
      />
      <text
        x="80"
        y="76"
        textAnchor="middle"
        fill="#E8EDF3"
        style={{ font: "600 28px 'Space Grotesk', sans-serif", fontVariantNumeric: 'tabular-nums' }}
      >
        {minutes}
      </text>
      <text
        x="80"
        y="98"
        textAnchor="middle"
        fill="#91A0B2"
        style={{ font: "500 10px 'JetBrains Mono', monospace", letterSpacing: '0.08em' }}
      >
        / {goal} MIN
      </text>
    </svg>
  )
}

export function Reading({ data, update }) {
  const [selectedId, setSelectedId] = useState('')
  const [filter, setFilter] = useState('All')
  const [modal, setModal] = useState(null) // 'book' | 'session' | null
  const [draft, setDraft] = useState({ title: '', author: '', total: 220, status: 'Reading', pages: 20, minutes: 25 })

  const activeBooks = data.books.filter(b => b.status === 'Reading')
  const activeBook = activeBooks.find(b => b.id === selectedId) || activeBooks[0] || data.books[0]
  const goalMinutes = Math.max(15, Number(data.settings?.readingGoalMinutes) || 60)
  const todayMin = data.sessions.filter(s => s.date === dateKey()).reduce((n, s) => n + s.minutes, 0)
  const adjustGoal = delta => update(d => {
    d.settings ??= {}
    d.settings.readingGoalMinutes = Math.max(15, Math.min(300, (Number(d.settings.readingGoalMinutes) || 60) + delta))
  })
  const totalMin = data.sessions.reduce((n, s) => n + s.minutes, 0)
  const totalPages = data.sessions.reduce((n, s) => n + s.pages, 0)
  const pace = totalMin ? (totalPages / totalMin).toFixed(1) : '0.0'
  const perSession = data.sessions.length ? (totalPages / data.sessions.length).toFixed(1) : '0.0'
  const completedCount = data.books.filter(isComplete).length

  const filteredBooks = data.books.filter(b => {
    if (filter === 'All') return true
    if (filter === 'Completed') return isComplete(b)
    if (filter === 'Queue') return b.status === 'Queued' || b.status === 'Queue'
    return b.status === filter
  })

  const bumpPages = (book, delta) => {
    if (!book) return
    update(d => {
      const target = d.books.find(x => x.id === book.id)
      if (!target) return
      target.pages = Math.max(0, Math.min(target.total, target.pages + delta))
      target.status = target.pages >= target.total ? 'Complete' : 'Reading'
    })
  }

  const handleSaveBook = e => {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    const id = 'B' + Date.now()
    update(d => {
      d.books.push({
        id,
        title,
        author: draft.author.trim() || 'Unknown Author',
        total: Math.max(1, Number(draft.total) || 200),
        pages: 0,
        status: draft.status,
      })
    })
    if (draft.status === 'Reading') setSelectedId(id)
    setModal(null)
  }

  const handleSaveSession = e => {
    e.preventDefault()
    if (!activeBook) return
    const pagesRead = Math.max(0, Number(draft.pages) || 0)
    const mins = Math.max(1, Number(draft.minutes) || 25)
    update(d => {
      const target = d.books.find(x => x.id === activeBook.id)
      if (!target) return
      const applied = Math.min(pagesRead, Math.max(0, target.total - target.pages))
      target.pages += applied
      if (target.pages >= target.total) target.status = 'Complete'
      d.sessions.push({ date: dateKey(), minutes: mins, pages: applied, bookId: target.id })
    })
    setModal(null)
  }

  const activePct = activeBook ? percentage(activeBook) : 0
  const recentSessions = data.sessions.slice().reverse().slice(0, 6)

  return (
    <div className="burden-main-deck reading-room-deck">
      <div className="burden-deck reading-deck-inner">
        <div className="reading-hero-grid">
          <section className="bento-card reading-active-card" aria-label="Active book">
            <div className="reading-kicker">ACTIVE BOOK // READING ROOM</div>
            {activeBook ? (
              <div className="reading-active-layout">
                <div className="reading-cover-badge" aria-hidden="true">
                  <span>{activeBook.title.slice(0, 1).toUpperCase()}</span>
                </div>
                <div className="reading-active-info">
                  <h2>{activeBook.title}</h2>
                  <p className="reading-author">{activeBook.author || 'Personal Library'}</p>
                  <div className="reading-progress-row">
                    <strong>{activePct}%</strong>
                    <span>{activeBook.pages} / {activeBook.total} pages</span>
                  </div>
                  <div className="reading-bar-track">
                    <div className="reading-bar-fill" style={{ width: `${activePct}%` }} />
                  </div>
                  <div className="reading-quick-actions">
                    <button type="button" className="burden-btn-ghost" onClick={() => bumpPages(activeBook, -1)}>-1</button>
                    <button type="button" className="burden-btn-ghost" onClick={() => bumpPages(activeBook, 1)}>+1</button>
                    <button type="button" className="burden-btn-ghost" onClick={() => bumpPages(activeBook, 10)}>+10</button>
                    <button
                      type="button"
                      className="burden-btn-primary"
                      onClick={() => {
                        setDraft(d => ({ ...d, pages: 20, minutes: 25 }))
                        setModal('session')
                      }}
                    >
                      + Log Session
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="reading-empty">No books on your shelf yet. Add one below.</p>
            )}
          </section>

          <section className="bento-card reading-goal-card" aria-label="Daily reading goal">
            <div className="reading-kicker">DAILY READING GOAL</div>
            <div className="reading-goal-layout">
              <ReadingGoalRing minutes={todayMin} goal={goalMinutes} />
              <div className="reading-stats">
                <div><span>DAILY TARGET</span><b>{goalMinutes} min</b>
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button type="button" className="burden-btn-ghost" onClick={() => adjustGoal(-15)}>-15m</button>
                    <button type="button" className="burden-btn-ghost" onClick={() => adjustGoal(15)}>+15m</button>
                  </div>
                </div>
                <div><span>PACE</span><b>{pace} pages/min</b></div>
                <div><span>AVG SESSION</span><b>{perSession} pages</b></div>
                <div><span>COMPLETED</span><b>{completedCount} / {data.books.length}</b></div>
              </div>
            </div>
          </section>
        </div>

        <section className="bento-card" aria-label="Bookshelf">
          <div className="reading-shelf-head">
            <div className="reading-filters" role="tablist" aria-label="Filter books">
              {['All', 'Reading', 'Completed', 'Queue'].map(f => (
                <button
                  key={f}
                  type="button"
                  className={filter === f ? 'burden-btn-primary' : 'burden-btn-ghost'}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="burden-btn-primary"
              onClick={() => {
                setDraft({ title: '', author: '', total: 220, status: 'Reading', pages: 20, minutes: 25 })
                setModal('book')
              }}
            >
              + Add Book
            </button>
          </div>
          <div className="reading-shelf-grid">
            {filteredBooks.map(b => {
              const pct = percentage(b)
              const done = isComplete(b)
              return (
                <article key={b.id} className={`reading-book-card ${activeBook?.id === b.id ? 'is-selected' : ''}`}>
                  <div className="reading-book-top">
                    <span className={`reading-status-pill ${done ? 'is-done' : ''}`}>
                      {done ? 'Completed' : b.status}
                    </span>
                    <span className="reading-book-pct">{pct}%</span>
                  </div>
                  <h3>{b.title}</h3>
                  <p className="reading-author">{b.author || 'Personal Library'}</p>
                  <div className="reading-bar-track">
                    <div className="reading-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="reading-book-meta">{b.pages} / {b.total} pages</div>
                  <div className="reading-book-actions">
                    <button
                      type="button"
                      className="burden-btn-ghost"
                      onClick={() => {
                        update(d => {
                          const t = d.books.find(x => x.id === b.id)
                          if (t) t.status = 'Reading'
                        })
                        setSelectedId(b.id)
                      }}
                    >
                      Set Active
                    </button>
                    {!done && (
                      <button
                        type="button"
                        className="burden-btn-ghost"
                        onClick={() =>
                          update(d => {
                            const t = d.books.find(x => x.id === b.id)
                            if (t) {
                              t.pages = t.total
                              t.status = 'Complete'
                            }
                          })
                        }
                      >
                        Mark Done
                      </button>
                    )}
                    <button
                      type="button"
                      className="burden-btn-danger"
                      onClick={() => update(d => { d.books = d.books.filter(x => x.id !== b.id) })}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )
            })}
            {!filteredBooks.length && <p className="reading-empty">No books match this filter.</p>}
          </div>
        </section>

        <section className="bento-card" aria-label="Recent reading sessions">
          <div className="reading-kicker">RECENT SESSIONS</div>
          {recentSessions.length ? (
            <div className="reading-sessions-list">
              {recentSessions.map((s, i) => {
                const origIdx = data.sessions.length - 1 - i
                return (
                  <div key={i} className="reading-session-row">
                    <span className="reading-session-date">{s.date}</span>
                    <strong>{data.books.find(b => b.id === s.bookId)?.title || 'Reading'}</strong>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span>{s.pages}p · {s.minutes}m</span>
                      <button
                        type="button"
                        className="burden-btn-danger"
                        aria-label={`Delete session ${s.date}`}
                        style={{ padding: '3px 9px', minHeight: 'auto' }}
                        onClick={() => update(d => { d.sessions.splice(origIdx, 1) })}
                      >
                        ×
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="reading-empty">No reading sessions logged yet.</p>
          )}
        </section>
      </div>

      {modal && (
        <div className="voice-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setModal(null)}>
          <form
            className="voice-modal-card reading-modal"
            onClick={e => e.stopPropagation()}
            onSubmit={modal === 'book' ? handleSaveBook : handleSaveSession}
          >
            <h3>{modal === 'book' ? 'Add Book' : 'Log Reading Session'}</h3>
            {modal === 'book' ? (
              <>
                <label>Title<input required value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} /></label>
                <label>Author<input value={draft.author} onChange={e => setDraft(d => ({ ...d, author: e.target.value }))} /></label>
                <label>Total Pages<input type="number" min="1" required value={draft.total} onChange={e => setDraft(d => ({ ...d, total: e.target.value }))} /></label>
                <label>Status
                  <select value={draft.status} onChange={e => setDraft(d => ({ ...d, status: e.target.value }))}>
                    <option value="Reading">Reading</option>
                    <option value="Queued">Queue</option>
                    <option value="Complete">Completed</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>Pages Read<input type="number" min="0" required value={draft.pages} onChange={e => setDraft(d => ({ ...d, pages: e.target.value }))} /></label>
                <label>Minutes<input type="number" min="1" required value={draft.minutes} onChange={e => setDraft(d => ({ ...d, minutes: e.target.value }))} /></label>
              </>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="burden-btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="burden-btn-primary">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
