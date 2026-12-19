import React, { useState } from 'react'
import { SpatialModule, scrollToModuleEditor } from '../components/SpatialModule'
import { dateKey } from '../data/seed'
const ReadingStage = React.lazy(() => import('../components/ReadingRoomStage3D'))
const percentage = b => Math.round(Math.max(0, Math.min(1, b.pages / Math.max(1, b.total))) * 100)
const complete = b => ['Complete', 'Completed'].includes(b.status)

export function Reading({ data, update }) {
  const [selected, select] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('title')
  const [form, setForm] = useState(null)
  const [draft, setDraft] = useState({})
  const active = data.books.filter(b => b.status === 'Reading')
  const book = active.find(b => b.id === selected) || active[0]
  const today = data.sessions.filter(s => s.date === dateKey()).reduce((n, s) => n + s.minutes, 0)
  const minutes = data.sessions.reduce((n, s) => n + s.minutes, 0)
  const pages = data.sessions.reduce((n, s) => n + s.pages, 0)
  const pace = minutes ? (pages / minutes).toFixed(1) : '—'
  const perSession = data.sessions.length ? (pages / data.sessions.length).toFixed(1) : '—'
  const books = data.books.filter(b => filter === 'All' || (filter === 'Completed' ? complete(b) : b.status === filter))
    .slice().sort((a, b) => sort === 'progress' ? percentage(b) - percentage(a) : a.title.localeCompare(b.title))
  const open = (type, b = book) => {
    setForm(type)
    setDraft(type === 'book' ? { title: '', total: 200, pages: 0, status: 'Queued' }
      : type === 'edit' ? { ...b }
      : { bookId: b?.id || '', pages: type === 'session' ? 20 : 0, minutes: 25, text: '', annotationType: 'Notes' })
    scrollToModuleEditor()
  }
  const save = e => {
    e.preventDefault()
    update(d => {
      if (form === 'book') d.books.push({ ...draft, id: 'B' + Date.now(), title: draft.title.trim(), total: +draft.total })
      if (form === 'edit') {
        const b = d.books.find(x => x.id === draft.id)
        if (b) Object.assign(b, draft, { total: +draft.total, pages: Math.min(+draft.total, +draft.pages) })
      }
      if (form === 'session') {
        const b = d.books.find(x => x.id === draft.bookId)
        if (!b) return
        const count = Math.max(0, Math.min(+draft.pages, b.total - b.pages))
        d.sessions.push({ date: dateKey(), minutes: +draft.minutes, pages: count, bookId: b.id })
        b.pages += count
        if (b.pages >= b.total) b.status = 'Complete'
      }
      if (form === 'annotation') {
        d.annotations ??= []
        d.annotations.push({ bookId: draft.bookId, text: draft.text, type: draft.annotationType, date: dateKey() })
      }
    })
    setForm(null)
  }
  const field = (key, value) => setDraft(d => ({ ...d, [key]: value }))
  return <SpatialModule wordmark="READING ROOM" subtitle="Literature Catalogue"
    stage={<React.Suspense fallback={null}><ReadingStage books={active} selected={book?.id || ''} onSelect={select}/></React.Suspense>}
    chips={[
      { label: 'ACTIVE BOOK', value: book?.title || 'No active book', detail: book ? percentage(book) + '% complete' : 'Select a book' },
      { label: 'DAILY GOAL', value: today + ' / 60 MIN', detail: '+ Log Session', action: () => open('session') },
      { label: 'PACE', value: pace + ' PAGES / MIN', detail: perSession + ' pages per session' },
      { label: 'SHELF COUNT', value: data.books.filter(complete).length + ' / ' + active.length, detail: 'Completed / reading' },
    ]}>
    <div className="module-toolbar">
      <div className="filter-tabs" aria-label="Filter books">{['All', 'Reading', 'Completed', 'Queued'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
      <button className="btn-amber" onClick={()=>open('book')}>+ Add Book</button>
    </div>
    <div className="table-wrap"><table className="module-table"><thead><tr><th><button onClick={()=>setSort('title')}>TITLE ↕</button></th><th><button onClick={()=>setSort('progress')}>COMPLETION ↕</button></th><th>PAGES</th><th>STATUS</th><th>ANNOTATIONS</th><th>CONTROLS</th></tr></thead>
      <tbody>{books.map(b=><tr key={b.id} className={book?.id===b.id?'selected-book':''}><td>{b.status==='Reading'?<button aria-pressed={book?.id===b.id} onClick={()=>select(b.id)}>{b.title}</button>:b.title}</td>
        <td><span className="rank-completion"><span className="rank-progress"><i style={{width:percentage(b)+'%'}}/></span>{percentage(b)}%</span></td>
        <td>{b.pages} / {b.total}</td><td>{complete(b)?'Completed':b.status}</td>
        <td>{(data.annotations||[]).filter(a=>a.bookId===b.id).length}</td>
        <td><div className="actions"><button disabled={complete(b)} onClick={()=>update(d=>{const x=d.books.find(v=>v.id===b.id);if(x){x.pages=Math.min(x.total,x.pages+10);x.status=x.pages===x.total?'Complete':'Reading'}})}>+10 pages</button>
          <button onClick={()=>open('edit',b)}>Edit</button><button onClick={()=>open('annotation',b)}>Annotate</button></div></td>
      </tr>)}</tbody></table>{!books.length&&<p className="module-empty">No books match this filter.</p>}</div>
    {!!data.annotations?.length&&<section className="module-panel"><h3>Reading Annotations</h3>
      {data.annotations.map((a,i)=><p className="chronicle" key={i}><small>{a.date} · {data.books.find(b=>b.id===a.bookId)?.title||'Unassigned'} · {a.type||'Notes'}</small><br/>{a.text}</p>)}
    </section>}
    {form&&<form className="module-editor" onSubmit={save}><h3>{{book:'Add Book',edit:'Edit Book',session:'Log Reading Session',annotation:'Add Annotation'}[form]}</h3>
      {(form==='book'||form==='edit')?<><label>Title<input required value={draft.title} onChange={e=>field('title',e.target.value)}/></label>
        <label>Total pages<input type="number" min="1" required value={draft.total} onChange={e=>field('total',+e.target.value)}/></label>
        {form==='edit'&&<label>Current pages<input type="number" min="0" max={draft.total} required value={draft.pages} onChange={e=>field('pages',+e.target.value)}/></label>}
        <label>Status<select value={complete(draft)?'Complete':draft.status} onChange={e=>field('status',e.target.value)}><option>Queued</option><option>Reading</option><option value="Complete">Completed</option></select></label></>
        :<><label>Book<select required value={draft.bookId} onChange={e=>field('bookId',e.target.value)}><option value="">Select book</option>{data.books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>
          {form==='session'?<><label>Pages read<input type="number" min="0" required value={draft.pages} onChange={e=>field('pages',+e.target.value)}/></label>
            <label>Minutes<input type="number" min="1" required value={draft.minutes} onChange={e=>field('minutes',+e.target.value)}/></label></>
            :<><label>Type<select value={draft.annotationType} onChange={e=>field('annotationType',e.target.value)}>{['Notes','Highlights','Citations'].map(t=><option key={t}>{t}</option>)}</select></label>
              <label>Annotation<textarea required value={draft.text} onChange={e=>field('text',e.target.value)}/></label></>}</>}
      <div className="actions"><button className="btn-amber" disabled={(form==='session'||form==='annotation')&&!draft.bookId}>Save</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
    </form>}
  </SpatialModule>
}
