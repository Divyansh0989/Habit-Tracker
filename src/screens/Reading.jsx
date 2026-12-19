import React,{useState} from 'react'
import {Panel,Orbit,Wave,Gauge} from '../components/Instrument'
import {dateKey} from '../data/seed'
export function Reading({data,update,route,go}) {
  const [sort,setSort]=useState('title'),[form,setForm]=useState(''),[bookId,setBookId]=useState(''),[title,setTitle]=useState(''),[total,setTotal]=useState(200),[pages,setPages]=useState(20),[minutes,setMinutes]=useState(25)
  const active=data.books.filter(b=>b.status==='Reading')
  const today=data.sessions.filter(s=>s.date===dateKey()).reduce((n,s)=>n+s.minutes,0)
  const books=data.books.slice().sort((a,b)=>sort==='progress'?b.pages/b.total-a.pages/a.total:String(a[sort]).localeCompare(String(b[sort])))
  const submit=e=>{
    e.preventDefault()
    if(form==='book')update(d=>d.books.push({id:'B'+Date.now(),title:title.trim(),pages:0,total:+total,status:'Reading'}))
    if(form==='pages')update(d=>{const b=d.books.find(x=>x.id===bookId);if(b){b.pages=Math.min(b.total,Math.max(0,+pages));b.status=b.pages===b.total?'Complete':'Reading'}})
    if(form==='session')update(d=>{d.sessions.push({date:dateKey(),minutes:+minutes,pages:+pages,bookId});const b=d.books.find(x=>x.id===bookId);if(b){b.pages=Math.min(b.total,b.pages+(+pages));if(b.pages===b.total)b.status='Complete'}})
    setForm('');setTitle('')
  }
  const open=(type,id='')=>{setBookId(id||active[0]?.id||'');setPages(type==='pages'?(data.books.find(b=>b.id===id)?.pages||0):20);setForm(type)}
  return <>
    <div className="instrument-grid">
      <div className="side-stack"><Panel title="Reading Speed Telemetry" code="VEL.01"><Wave values={data.sessions.slice(-7).map(s=>s.minutes?s.pages/s.minutes:0)} secondary={false}/><div className="readout"><span>LAST SESSION</span><b>{data.sessions.at(-1)?.pages||0} PAGES</b></div><p className="small-copy">PAGES / MINUTE · LAST 7 SESSIONS</p></Panel>
        <Panel title="Annotation Frequency" code="MAP.02"><div className="heatmap">{['Notes','Highlights','Citations'].map((n,j)=><div className="heat-row" key={n}><span>{n}</span><div className="heat-cells">{Array.from({length:7},(_,i)=>{
          const date=dateKey(new Date(Date.now()-(6-i)*86400000))
          const count=(data.annotations||[]).filter(a=>a.date===date&&(a.type||'Notes')===n).length
          return <i key={i} title={date+' · '+n+' · '+count} style={{background:j===1?'var(--amber)':'var(--cyan)',opacity:count?Math.min(1,.35+count*.2):.12}}/>
        })}</div></div>)}</div><p className="small-copy">LAST 7 DAYS</p><button onClick={()=>open('annotation')}>Add Annotation</button>{form==='annotation'&&<AnnotationForm onSave={(text,type)=>{update(d=>{d.annotations??=[];d.annotations.push({text,type,date:dateKey()})});setForm('')}} onClose={()=>setForm('')}/>}<p className="small-copy">{data.annotations?.length||0} saved annotations</p></Panel></div>
      <section className="orbital-panel"><div className="orbit-heading">RADIAL COMPLETION ARRAY <span>{active.length} ACTIVE</span></div><Orbit route={route} onNavigate={go} mode="books" rings={active.slice(0,5).map(b=>({...b,progress:b.pages/b.total*100}))}/><div className="orbit-legend">{active.map((b,i)=><span key={b.id}><i className={i%2?'cyan-dot':'amber-dot'}/>{b.title} {Math.round(b.pages/b.total*100)}%</span>)}</div></section>
      <div className="side-stack"><Panel title="Daily Reading Goal" code="ARC.03"><Gauge value={today/60*100} label={today+' / 60'} sub="MINUTES"/><button className="primary" onClick={()=>open('session')} disabled={!active.length}>+ Log Session</button></Panel></div>
    </div>
    <Panel title="Monospace Literature Catalogue" code="CAT.04" className="wide-panel" action={<div className="panel-actions"><button className="primary" onClick={()=>open('book')}>+ Add Book</button></div>}>
      <div className="table-wrap"><table><thead><tr><th>CODE</th><th><button onClick={()=>setSort('title')}>TITLE ↕</button></th><th><button onClick={()=>setSort('progress')}>PROGRESS ↕</button></th><th>PAGES</th><th>STATUS</th><th>EDIT</th></tr></thead><tbody>{books.map(b=><tr key={b.id}><td>{b.id}</td><td>{b.title}</td><td>{Math.round(b.pages/b.total*100)}%</td><td>{b.pages} / {b.total}</td><td>{b.status}</td><td><button onClick={()=>open('pages',b.id)}>Update</button></td></tr>)}</tbody></table></div>
    </Panel>
    {form&&form!=='annotation'&&<div className="inline-editor"><form onSubmit={submit}><h2>{form==='book'?'Add Book':form==='pages'?'Update Pages':'Log Reading Session'}</h2>
      {form==='book'?<><label>Title<input required value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Total Pages<input type="number" min="1" required value={total} onChange={e=>setTotal(e.target.value)}/></label></>:<>
        <label>Book<select value={bookId} onChange={e=>setBookId(e.target.value)}>{data.books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>
        <label>{form==='pages'?'Current Page':'Pages Read'}<input type="number" min="0" required value={pages} onChange={e=>setPages(e.target.value)}/></label>
        {form==='session'&&<label>Minutes<input type="number" min="1" required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}</>}
      <div className="actions"><button className="primary">Save</button><button type="button" onClick={()=>setForm('')}>Cancel</button></div></form></div>}
  </>
}
function AnnotationForm({onSave,onClose}) {
  const [text,setText]=useState(''),[type,setType]=useState('Notes')
  return <form onSubmit={e=>{e.preventDefault();onSave(text,type)}}><label>Type<select value={type} onChange={e=>setType(e.target.value)}>{['Notes','Highlights','Citations'].map(t=><option key={t}>{t}</option>)}</select></label><label>Annotation<input required value={text} onChange={e=>setText(e.target.value)}/></label><div className="actions"><button>Save</button><button type="button" onClick={onClose}>Cancel</button></div></form>
}
