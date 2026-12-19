import React, { useEffect, useState } from 'react'
import { SpatialModule, scrollToModuleEditor } from '../components/SpatialModule'
import { dateKey, daysInMonth } from '../data/seed'
const DiaryStage = React.lazy(() => import('../components/DiarySignalStage3D'))

export function Diary({ data, update }) {
  const logs = data.logs.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  const [selected, select] = useState(null)
  const [draft, setDraft] = useState(null)
  const [tagText, setTagText] = useState('')
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const log = logs.find(l=>l.id===selected)||logs[0]
  const latest = logs[0]
  const month = dateKey().slice(0,7)
  const days = new Map(logs.filter(l=>l.date.startsWith(month)).map(l=>[l.date,0]))
  for (const l of logs) if(days.has(l.date)) days.set(l.date,days.get(l.date)+1)
  let streak=0
  const day=new Date()
  while(days.has(dateKey(day))) { streak++; day.setDate(day.getDate()-1) }
  useEffect(()=>{
    if(!playing)return
    const timer=setInterval(()=>setPosition(p=>Math.min(100,p+2)),100)
    return ()=>clearInterval(timer)
  },[playing])
  useEffect(()=>{if(position===100)setPlaying(false)},[position])
  const edit = entry => {
    setDraft(entry?{...entry}:{id:Math.max(141,...logs.map(l=>l.id))+1,date:dateKey(),title:'',body:'',mood:5,energy:5})
    setTagText((entry?.tags||[]).join(', '))
    scrollToModuleEditor()
  }
  const choose = id => { select(id);setDraft(null);setPosition(0);setPlaying(false) }
  const save = e => {
    e.preventDefault()
    const entry={...draft,tags:tagText.split(',').map(t=>t.trim()).filter(Boolean)}
    update(d=>{const i=d.logs.findIndex(l=>l.id===entry.id);if(i<0)d.logs.unshift(entry);else d.logs[i]=entry})
    choose(entry.id)
  }
  const field = (key,value)=>setDraft(d=>({...d,[key]:value}))
  return <SpatialModule wordmark="SIGNAL LOG" subtitle="Signal Log Workspace"
    stage={<React.Suspense fallback={null}><DiaryStage entry={log}/></React.Suspense>}
    chips={[
      {label:'LATEST ENTRY',value:latest?'LOG_'+latest.id:'No entries',detail:latest?.date||'Record a signal'},
      {label:'MOOD / ENERGY',value:log?log.mood+' / '+log.energy:'—',detail:log?'Selected entry · /10':'No signal selected'},
      {label:'TOTAL SIGNALS',value:logs.length+' ENTRIES',detail:streak+' day streak'},
      {label:'QUICK RECORD',value:'+ New Entry',detail:'Open recorder',action:()=>edit(null)},
    ]}>
    <div className="diary-workspace">
      <section className="module-panel"><h3>Chronological Signal Log</h3>
        <div className="module-list">{logs.map(l=><button key={l.id} aria-pressed={log?.id===l.id} onClick={()=>choose(l.id)}>
          <small>LOG_{l.id} · {l.date}</small><strong>{l.title}</strong><span className="signal-bars">{Array.from({length:10},(_,i)=><i key={i} className={i<l.energy?'lit':''}/>)}</span>
        </button>)}</div>{!logs.length&&<p>No entries recorded.</p>}
        <button className="btn-amber" onClick={()=>edit(null)}>+ New Entry</button>
      </section>
      <section className="module-panel"><h3>{draft?'Compose Signal Log':'Entry Reader'}</h3>
        {draft?<form className="module-editor" onSubmit={save}>
          <label>Title<input required value={draft.title} onChange={e=>field('title',e.target.value)}/></label>
          <label>Date<input type="date" required value={draft.date} onChange={e=>field('date',e.target.value)}/></label>
          <label>Entry<textarea required rows="7" value={draft.body} onChange={e=>field('body',e.target.value)}/></label>
          <label>Tags, separated by commas<input value={tagText} onChange={e=>setTagText(e.target.value)}/></label>
          {['mood','energy'].map(k=><label key={k}>{k} · {draft[k]} / 10<input type="range" min="1" max="10" value={draft[k]} onChange={e=>field(k,+e.target.value)}/></label>)}
          <div className="actions"><button className="btn-amber">Save Entry</button><button type="button" onClick={()=>setDraft(null)}>Cancel</button></div>
        </form>:log?<><small>LOG_{log.id} · {log.date} · MOOD {log.mood} · ENERGY {log.energy}</small><h4>{log.title}</h4><p className="entry-body">{log.body}</p>
          <div className="tags">{(log.tags||[]).map(t=><span key={t}>{t}</span>)}</div>
          <div className="memo-wave" aria-label="Simulated text memo waveform">{Array.from({length:48},(_,i)=><i key={i} className={i/48*100<=position?'lit':''} style={{height:(5+Math.abs(Math.sin(i*1.7+log.energy))*19*Math.min(1,log.body.length/100))+'px'}}/>)}</div>
          <small>SIMULATED MEMO · TEXT PREVIEW</small><div className="actions">
            <button onClick={()=>{if(position===100)setPosition(0);setPlaying(!playing)}}>{playing?'Pause preview':'Play preview'}</button>
            <button onClick={()=>edit(log)}>Edit Entry</button>
          </div></>:<p>Select or create an entry.</p>}
      </section>
    </div>
    <section className="module-panel"><h3>31-Day Signal Density · {month}</h3><div className="module-density">
      {Array.from({length:daysInMonth(month)},(_,i)=>{const date=month+'-'+String(i+1).padStart(2,'0');const count=days.get(date)||0
        return <div key={date} title={date+' · '+count+' entries'}><i style={{height:(4+Math.min(4,count)*7)+'px'}}/><small>{i+1}</small></div>})}
    </div></section>
  </SpatialModule>
}
