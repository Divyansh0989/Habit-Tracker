import React,{useState} from 'react'
import {Panel,Orbit,point} from '../components/Instrument'
import {dateKey} from '../data/seed'
export function Vault({data,update,route,go}) {
  const [selected,setSelected]=useState(data.goals[0]?.id),[text,setText]=useState(''),[kind,setKind]=useState('principle'),[confirm,setConfirm]=useState(null)
  const goal=data.goals.find(g=>g.id===selected)
  const coords=data.goals.map((_,i)=>point(130,i*360/data.goals.length))
  const add=e=>{e.preventDefault();update(d=>{if(kind==='principle')d.principles.push({id:Date.now(),text:text.trim(),pinned:true});else d.wins.unshift({date:dateKey(),text:text.trim()})});setText('')}
  return <div className="instrument-grid">
    <div className="side-stack"><Panel title="Pinned Principles" code="DIR.01">{data.principles.map(p=><div className={'principle '+(p.pinned?'pinned':'')} key={p.id}><small>DIRECTIVE {String(p.id).slice(-4)}</small><p>{p.text}</p><div className="actions"><button onClick={()=>update(d=>{d.principles.find(x=>x.id===p.id).pinned=!p.pinned})}>{p.pinned?'Unpin':'Pin'}</button><button onClick={()=>setConfirm(p.id)}>Delete</button></div>{confirm===p.id&&<div className="actions"><button onClick={()=>{update(d=>{d.principles=d.principles.filter(x=>x.id!==p.id)});setConfirm(null)}}>Confirm Delete</button><button onClick={()=>setConfirm(null)}>Cancel</button></div>}</div>)}
      <form onSubmit={e=>{setKind('principle');add(e)}}><label>New Principle<input required value={kind==='principle'?text:''} onChange={e=>{setKind('principle');setText(e.target.value)}}/></label><button className="primary">+ Add Principle</button></form></Panel></div>
    <section className="orbital-panel"><div className="orbit-heading">MILESTONE CONSTELLATION <span>MAP.02</span></div>
      <Orbit route={route} onNavigate={go} mode="goals">
        <polygon points={coords.map(p=>p.join(',')).join(' ')} className="constellation-line"/>
        {coords.map(([x,y],i)=><g key={data.goals[i].id} tabIndex="0" role="button" aria-label={data.goals[i].name} onClick={()=>setSelected(data.goals[i].id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')setSelected(data.goals[i].id)}}><circle cx={x} cy={y} r="13" className="beacon-halo"/><circle cx={x} cy={y} r="6" className={selected===data.goals[i].id?'node-active':'node-dot'}/><title>{data.goals[i].name}</title></g>)}
      </Orbit>
      <Panel title="Selected Milestone" code="LINK.03">{goal?<><h3>{goal.name}</h3><p>{data.habits.find(h=>h.id===goal.habit)?.name||'Unlinked'} · {goal.progress}%</p><label>Progress<input type="range" min="0" max="100" value={goal.progress} onChange={e=>update(d=>{d.goals.find(g=>g.id===goal.id).progress=+e.target.value})}/></label></>:<p>No milestones.</p>}</Panel>
    </section>
    <div className="side-stack"><Panel title="Pinned Signal Markers" code="BEACON.04">{data.principles.filter(p=>p.pinned).map((p,i)=><div key={p.id} className="signal-marker"><small>SEL_BEACON_0{i+1} · {(403+i*71).toFixed(1)} MHz</small><p>{p.text}</p></div>)}</Panel>
      <Panel title="Breakthrough Chronicle" code="WIN.05">{data.wins.map((w,i)=><div className="chronicle" key={i}><small>{w.date}</small><p>{w.text}</p></div>)}<form onSubmit={e=>{setKind('win');add(e)}}><label>Record a Win<input required value={kind==='win'?text:''} onChange={e=>{setKind('win');setText(e.target.value)}}/></label><button>+ Add Win</button></form></Panel>
      <Panel title="Add Milestone" code="GOAL.06"><form onSubmit={e=>{e.preventDefault();if(text.trim()){update(d=>d.goals.push({id:Date.now(),name:text.trim(),habit:d.habits[0]?.id,progress:0}));setText('')}}}><label>Milestone Name<input required value={kind==='goal'?text:''} onChange={e=>{setKind('goal');setText(e.target.value)}}/></label><button>+ Add Milestone</button></form></Panel>
    </div>
  </div>
}
