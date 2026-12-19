import React,{useEffect,useState} from 'react'
import {Panel,Orbit,Wave} from '../components/Instrument'
import {dateKey} from '../data/seed'
function Scatter({logs,select}) {
  return <svg viewBox="0 0 220 150" className="scatter" aria-label="Mood and energy scatter plot">
    {[0,1,2,3,4].map(i=><g key={i}><path d={'M 25 '+(15+i*27)+' H 210 M '+(25+i*46)+' 15 V 123'} className="radial-guide"/></g>)}
    {logs.map(l=><circle key={l.id} cx={25+l.mood*18} cy={123-l.energy*10} r="5" className="scatter-dot" tabIndex="0" role="button" aria-label={l.title} onClick={()=>select(l.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')select(l.id)}}><title>{l.title}</title></circle>)}
    <text x="110" y="145" className="svg-muted" textAnchor="middle">MOOD →</text><text x="4" y="12" className="svg-muted">ENERGY</text>
  </svg>
}
export function Diary({data,update,route,go}) {
  const [selected,setSelected]=useState(data.logs[0]?.id),[draft,setDraft]=useState(null),[play,setPlay]=useState(false),[position,setPosition]=useState(0)
  const log=data.logs.find(l=>l.id===selected)||data.logs[0]
  useEffect(()=>{if(!play)return;const t=setInterval(()=>setPosition(p=>Math.min(100,p+1)),200);return()=>clearInterval(t)},[play])
  useEffect(()=>{if(position===100)setPlay(false)},[position])
  const tags=[...new Set((log?.body||'').toLowerCase().match(/\b[a-z]{5,}\b/g)||[])].slice(0,8)
  const save=e=>{e.preventDefault();update(d=>{const i=d.logs.findIndex(l=>l.id===draft.id);if(i<0)d.logs.unshift(draft);else d.logs[i]=draft});setSelected(draft.id);setDraft(null)}
  const choose=id=>{setSelected(id);setDraft(null);setPosition(0);setPlay(false)}
  return <div className="instrument-grid diary-grid">
    <div className="side-stack"><Panel title="Chronological Signal Log" code="LOG.01"><button className="primary" onClick={()=>setDraft({id:Math.max(142,...data.logs.map(l=>l.id))+1,date:dateKey(),title:'',body:'',mood:5,energy:5})}>+ New Entry</button>
      <div className="log-list">{data.logs.map(l=><button key={l.id} className={log?.id===l.id?'selected-row':''} onClick={()=>choose(l.id)}><small>LOG_{l.id} · {l.date}</small><strong>{l.title}</strong><span className="signal-bars">{Array.from({length:8},(_,i)=><i key={i} className={i<l.energy?'lit':''}/>)}</span></button>)}</div></Panel></div>
    <section className="orbital-panel"><div className="orbit-heading">FLIGHT RECORDER <span>LOG_{log?.id||'—'}</span></div><Orbit route={route} onNavigate={go} mode="logs" rings={data.logs.slice(0,5).map(l=>({id:l.id,progress:l.energy*10}))}/>
      <Panel title={draft?'Compose Signal Log':'Active Signal Log'} code="READER.02">{draft?<form onSubmit={save}>
        <label>Title<input required value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>Date<input type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
        <label>Entry · Markdown / Text<textarea required rows="6" value={draft.body} onChange={e=>setDraft({...draft,body:e.target.value})}/></label>
        {['mood','energy'].map(k=><label key={k}>{k} · {draft[k]} / 10<input type="range" min="1" max="10" value={draft[k]} onChange={e=>setDraft({...draft,[k]:+e.target.value})}/></label>)}
        <div className="actions"><button className="primary">Save Entry</button><button type="button" onClick={()=>setDraft(null)}>Cancel</button></div>
      </form>:log?<><h3>{log.title}</h3><small>{log.date} · MOOD {log.mood} · ENERGY {log.energy}</small><p className="entry-body">{log.body}</p><button onClick={()=>setDraft({...log})}>Edit Entry</button></>:<p>No entries yet.</p>}</Panel>
    </section>
    <div className="side-stack"><Panel title="Mood & Energy Scatter" code="PLOT.03"><Scatter logs={data.logs} select={choose}/></Panel>
      <Panel title="Entry Signal Profile" code="LOG.04"><Wave values={log?[log.mood,log.energy]:[]} secondary={false}/><p className="small-copy">{log?'MOOD '+log.mood+' / 10 · ENERGY '+log.energy+' / 10':'NO ENTRY SELECTED'}</p></Panel>
      <Panel title="Keyword Frequency" code="TAG.05"><div className="tags">{tags.map(t=><span key={t}>{t}</span>)}</div></Panel>
      <Panel title="Calendar Signal Density" code="CAL.06"><div className="density">{Array.from({length:31},(_,i)=><i key={i} style={{height:(data.logs.filter(l=>+l.date.slice(-2)===i+1).length*13+3)+'px'}}/>)}</div></Panel>
    </div>
  </div>
}
