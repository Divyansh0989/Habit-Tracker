import React, { useMemo, useState } from 'react'
import { SpatialModule, scrollToModuleEditor } from '../components/SpatialModule'
import { dateKey } from '../data/seed'
const VaultStage = React.lazy(() => import('../components/VaultConstellationStage3D'))

export function Vault({data,update}) {
  const [selected,setSelected]=useState('')
  const [form,setForm]=useState(null)
  const [text,setText]=useState('')
  const [confirm,setConfirm]=useState(null)
  const nodes=useMemo(()=>[
    ...data.principles.filter(p=>p.pinned).map(p=>({id:'d:'+p.id,text:p.text,kind:'directive'})),
    ...data.goals.map(g=>({id:'g:'+g.id,text:g.name+' · '+g.progress+'%',kind:'goal'})),
  ],[data.principles,data.goals])
  const beacon=nodes.find(n=>n.id===selected)||nodes[0]
  const open=kind=>{setForm(kind);setText('');scrollToModuleEditor()}
  const add=e=>{
    e.preventDefault()
    if(!text.trim())return
    update(d=>{
      if(form==='directive')d.principles.push({id:Date.now(),text:text.trim(),pinned:true})
      if(form==='win')d.wins.unshift({date:dateKey(),text:text.trim()})
      if(form==='goal')d.goals.push({id:Date.now(),name:text.trim(),habit:d.habits[0]?.id,progress:0})
      if(form?.startsWith('edit:')){const p=d.principles.find(p=>String(p.id)===form.slice(5));if(p)p.text=text.trim()}
    })
    setForm(null);setText('')
  }
  const milestones=data.goals.filter(g=>g.progress>=100).length
  return <SpatialModule wordmark="BEACON VAULT" subtitle="Directives & Chronicle"
    stage={<React.Suspense fallback={null}><VaultStage nodes={nodes} selected={beacon?.id||''} onSelect={setSelected}/></React.Suspense>}
    chips={[
      {label:'PINNED AXIOMS',value:data.principles.filter(p=>p.pinned).length+' DIRECTIVES'},
      {label:'ACTIVE BEACON',value:beacon?.text||'No pinned signals',detail:beacon?.kind||'Pin a directive'},
      {label:'MILESTONES',value:milestones+' ACHIEVED',detail:data.goals.length+' goals'},
      {label:'+ PIN DIRECTIVE',value:'Add directive',detail:'Open editor',action:()=>open('directive')},
    ]}>
    <div className="module-toolbar"><h3>Directives</h3><button className="btn-amber" onClick={()=>open('directive')}>+ Pin Directive</button></div>
    <div className="directive-grid">{data.principles.map(p=><article className="module-panel directive-card" key={p.id}>
      <small>DIRECTIVE {String(p.id).slice(-4)} · {p.pinned?'PINNED':'UNPINNED'}</small><p>{p.text}</p>
      <div className="actions">{p.pinned&&<button aria-pressed={beacon?.id==='d:'+p.id} onClick={()=>setSelected('d:'+p.id)}>Focus beacon</button>}<button onClick={()=>update(d=>{const x=d.principles.find(x=>x.id===p.id);x.pinned=!x.pinned})}>{p.pinned?'Unpin':'Pin'}</button>
        <button onClick={()=>{setForm('edit:'+p.id);setText(p.text);scrollToModuleEditor()}}>Edit</button>
        <button onClick={()=>setConfirm(p.id)}>Delete</button></div>
      {confirm===p.id&&<div className="actions"><button onClick={()=>{update(d=>{d.principles=d.principles.filter(x=>x.id!==p.id)});setConfirm(null)}}>Confirm Delete</button>
        <button onClick={()=>setConfirm(null)}>Cancel</button></div>}
    </article>)}</div>
    {!data.principles.length&&<p className="module-empty">No directives pinned yet.</p>}
    <section className="module-panel"><div className="module-toolbar"><h3>Active Goals</h3><button onClick={()=>open('goal')}>+ Add Goal</button></div>
      {data.goals.map(g=><div key={g.id}><label>{g.name} · {g.progress}%<input type="range" min="0" max="100" value={g.progress}
        onChange={e=>update(d=>{d.goals.find(x=>x.id===g.id).progress=+e.target.value})}/></label>
        <button aria-pressed={beacon?.id==='g:'+g.id} onClick={()=>setSelected('g:'+g.id)}>Focus beacon</button></div>)}
      {!data.goals.length&&<p>No goals recorded.</p>}
    </section>
    <section className="module-panel"><div className="module-toolbar"><h3>Breakthrough Chronicle</h3><button onClick={()=>open('win')}>+ Record Win</button></div>
      {data.wins.map((w,i)=><div className="chronicle" key={i}><small>{w.date}</small><p>{w.text}</p></div>)}
      {!data.wins.length&&<p>No breakthroughs recorded.</p>}
    </section>
    {form&&<form className="module-editor" onSubmit={add}><h3>{form==='win'?'Record a Win':form==='goal'?'Add Goal':form==='directive'?'Pin Directive':'Edit Directive'}</h3>
      <label>Text<textarea required value={text} onChange={e=>setText(e.target.value)}/></label>
      <div className="actions"><button className="btn-amber">Save</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
    </form>}
  </SpatialModule>
}
