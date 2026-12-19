import React, {useState,useEffect} from 'react'
import {Panel,Orbit,Wave,Gauge,Nodes,Heatmap,Count} from '../components/Instrument'
import {dateKey,daysInMonth} from '../data/seed'
import {NextActions} from '../components/NextActions'
const SpidermanCenterpiece3D=React.lazy(()=>import('../components/SpidermanCenterpiece3D').then(m=>({default:m.SpidermanCenterpiece3D})))
export function FocusTimer({minutes,onRecord,onRunningChange}) {
  const [duration,setDuration]=useState(minutes),[left,setLeft]=useState(minutes*60),[running,setRunning]=useState(false)
  const deadline=React.useRef(0)
  useEffect(()=>{onRunningChange?.(running);return()=>onRunningChange?.(false)},[running,onRunningChange])
  useEffect(()=>{
    if(!running)return
    const id=setInterval(()=>setLeft(Math.max(0,Math.ceil((deadline.current-Date.now())/1000))),200)
    return ()=>clearInterval(id)
  },[running])
  useEffect(()=>{if(running&&left===0){setRunning(false);onRecord(duration)}},[left,running,duration,onRecord])
  return <div className={'timer '+(running?'running':'')}><div className="timer-face"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" className="timer-track"/><circle cx="50" cy="50" r="46" className="timer-progress" strokeDasharray="289" strokeDashoffset={289*(1-left/(duration*60))}/></svg><strong>{String(Math.floor(left/60)).padStart(2,'0')}:{String(left%60).padStart(2,'0')}</strong></div>
    <div className="actions"><button onClick={()=>{if(!running)deadline.current=Date.now()+(left||duration*60)*1000;if(!left)setLeft(duration*60);setRunning(!running)}}>{running?'Pause':'Start'}</button><button onClick={()=>{setRunning(false);setLeft(duration*60)}}>Reset</button></div>
    <label className="small-field">Minutes <input type="number" min="1" max="180" value={duration} onChange={e=>{const n=Math.max(1,Math.min(180,+e.target.value||1));setDuration(n);setLeft(n*60);setRunning(false)}}/></label>
  </div>
}
export function Command({data,update,route,go}) {
  const [focusRunning,setFocusRunning]=useState(false)
  const [completion,setCompletion]=useState(0)
  const grid=React.useRef(null)
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const desktop=window.matchMedia('(min-width: 1024px)')
    let x=0,y=0,tx=0,ty=0,frame=0
    const tick=()=>{
      x+=(tx-x)*0.08;y+=(ty-y)*0.08
      if(grid.current){grid.current.style.setProperty('--parallax-x',x.toFixed(2));grid.current.style.setProperty('--parallax-y',y.toFixed(2))}
      if(Math.abs(tx-x)+Math.abs(ty-y)>0.02)frame=requestAnimationFrame(tick)
      else frame=0
    }
    const move=e=>{
      if(media.matches||!desktop.matches||e.pointerType!=='mouse')return
      tx=e.clientX/window.innerWidth*2-1;ty=e.clientY/window.innerHeight*2-1
      if(!frame)frame=requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove',move,{passive:true})
    return()=>{window.removeEventListener('pointermove',move);cancelAnimationFrame(frame)}
  },[])
  const [habitForm,setHabitForm]=useState(null),[wellDay,setWellDay]=useState(''),[scheduleText,setScheduleText]=useState(''),[scheduleEdit,setScheduleEdit]=useState(-1),[manual,setManual]=useState(false),[manualMinutes,setManualMinutes]=useState(25)
  const recordFocus=n=>update(d=>{d.focus.push({date:dateKey(),minutes:n});const h=d.habits.find(h=>h.id==='focus');if(h)d.edits[dateKey()+'_focus']={status:'Completed',note:n+' focus minutes'}})
  const [month,setMonth]=useState(dateKey().slice(0,7)),[edit,setEdit]=useState(null),[weekday,setWeekday]=useState((new Date().getDay()+6)%7)
  const rings=data.habits.map(h=>({...h,days:Object.fromEntries(Array.from({length:31},(_,i)=>[i+1,data.edits[month+'-'+String(i+1).padStart(2,'0')+'_'+h.id]?.status]))}))
  const count=h=>Object.values(h.days).filter(s=>s==='Completed').length
  const selected=edit&&data.habits.find(h=>h.id===edit.id)
  const key=edit&&month+'-'+String(edit.day).padStart(2,'0')+'_'+edit.id
  const entry=key&&data.edits[key]
  const saveEdit=(status,note)=>{
    if(status==='Completed'&&entry?.status!=='Completed')setCompletion(n=>n+1)
    update(d=>{d.edits[key]={status,note}})
  }
  const book=data.books.find(b=>b.status==='Reading')
  const pct=book?Math.round(book.pages/book.total*100):0
  const focus=Array.from({length:7},(_,i)=>{
    const date=dateKey(new Date(Date.now()-(6-i)*86400000))
    return {date,minutes:data.focus.filter(f=>f.date===date).reduce((n,f)=>n+f.minutes,0)}
  })
  const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
  return <>
    <div className="instrument-grid command-grid" ref={grid}>
      <div className="side-stack">
        <Panel title="Focus & Study Telemetry" code="CH.01"><Wave values={focus.map(f=>f.minutes/8)}/><div className="readout"><span>7 DAY FOCUS</span><b>{data.focus.filter(f=>f.date>=dateKey(new Date(Date.now()-6*86400000))).reduce((n,f)=>n+f.minutes,0)} MIN</b></div>
          <button onClick={()=>setManual(!manual)}>+ Log Manual Session</button>{manual&&<form onSubmit={e=>{e.preventDefault();recordFocus(+manualMinutes);setManual(false)}}><label>Minutes<input type="number" min="1" required value={manualMinutes} onChange={e=>setManualMinutes(e.target.value)}/></label><button>Save Session</button></form>}</Panel>
        <Panel title="Focus Timer" code="T−01"><div id="focus-timer"><FocusTimer minutes={data.settings.focusMinutes} onRecord={recordFocus} onRunningChange={setFocusRunning}/></div></Panel>
        <Panel title="Wellness Spectrogram" code="MAP.02"><Heatmap records={data.wellness} month={month} onSelect={setWellDay}/>{wellDay&&<div><small>{wellDay}</small>{['Sleep','Nutrition','Energy','Activity'].map(k=><label key={k}>{k}<select value={data.wellness?.[wellDay]?.[k]??0} onChange={e=>update(d=>{d.wellness??={};d.wellness[wellDay]??={};d.wellness[wellDay][k]=+e.target.value})}>{[0,1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>)}<button onClick={()=>setWellDay('')}>Done</button></div>}</Panel>
      </div>
      <section className="orbital-panel">
        <React.Suspense fallback={<div className="spiderman-stage stage-loading">Loading 3D stage…</div>}><SpidermanCenterpiece3D rings={rings} dayCount={daysInMonth(month)} month={month} focusRunning={focusRunning}
          quotes={data.principles.filter(p=>p.pinned).map(p=>p.text)} completion={completion}
          onWedge={(id,day)=>setEdit({id,day})}
          fallback={<Orbit route={route} onNavigate={go} rings={rings} dayCount={daysInMonth(month)} onWedge={(id,day)=>setEdit({id,day})}/>}/></React.Suspense>
        <div className="matrix-controls"><div className="orbit-heading"><span>ORBITAL HABIT MATRIX</span><label><input aria-label="Selected month" type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setEdit(null)}}}/></label></div>
        <div className="matrix-access"><label>Habit & day
          <select aria-label="Select habit and day" value={edit?edit.id+'|'+edit.day:''} onChange={e=>{if(e.target.value){const [id,day]=e.target.value.split('|');setEdit({id,day:Number(day)})}else setEdit(null)}}>
            <option value="">Select a day…</option>{rings.flatMap(h=>Array.from({length:daysInMonth(month)},(_,i)=><option key={h.id+'|'+(i+1)} value={h.id+'|'+(i+1)}>{h.name} · {i+1}</option>))}
          </select></label></div>
        <div className="orbit-legend">{rings.map((h,i)=><span key={h.id}><i className={i%2?'cyan-dot':'amber-dot'}/>{h.name}<button onClick={()=>setHabitForm({...h})}>Edit</button><button onClick={()=>setHabitForm({deleteId:h.id,name:h.name})}>Delete</button></span>)}</div>
        <button onClick={()=>setHabitForm({name:'',target:30,unit:'min'})}>+ New Habit</button>
        {habitForm&&(habitForm.deleteId?<div className="inline-editor">Delete {habitForm.name}? <button onClick={()=>{update(d=>{d.habits=d.habits.filter(h=>h.id!==habitForm.deleteId)});setHabitForm(null)}}>Confirm Delete</button><button onClick={()=>setHabitForm(null)}>Cancel</button></div>:<form onSubmit={e=>{e.preventDefault();update(d=>{if(habitForm.id)Object.assign(d.habits.find(h=>h.id===habitForm.id),habitForm);else d.habits.push({...habitForm,id:String(Date.now())})});setHabitForm(null)}}><label>Habit Name<input required value={habitForm.name} onChange={e=>setHabitForm({...habitForm,name:e.target.value})}/></label><label>Daily Target<input type="number" min="1" value={habitForm.target} onChange={e=>setHabitForm({...habitForm,target:+e.target.value})}/></label><button>Save Habit</button><button type="button" onClick={()=>setHabitForm(null)}>Cancel</button></form>)}
        {edit&&<div className="inline-editor"><div className="readout"><b>{selected?.name} · {month}-{String(edit.day).padStart(2,'0')}</b><button onClick={()=>setEdit(null)}>Close</button></div>
          <div className="actions">{['Completed','Partial','Skipped',''].map(s=><button className={(entry?.status||'')===s?'active':''} key={s} onClick={()=>saveEdit(s,entry?.note||'')}>{s||'Empty'}</button>)}</div>
          <label>Notes<input value={entry?.note||''} onChange={e=>saveEdit(entry?.status||'Partial',e.target.value)}/></label></div>}
        </div></section>
      <div className="side-stack">
        <Panel title="Reading Progress" code="ARC.03"><Gauge value={pct} label={<><Count value={pct}/>%</>} sub={book?.title||'NO ACTIVE BOOK'}/><div className="readout"><span>PAGES</span><b>{book?.pages||0} / {book?.total||0}</b></div><button className="text-button" onClick={()=>go('/reading')}>Open reading room →</button></Panel>
        <Panel title="Weekday Schedule" code="NODES.04"><Nodes selected={weekday} onSelect={i=>{setWeekday(i);setScheduleEdit(-1);setScheduleText('')}}/><div className="readout"><span>{dayNames[weekday]}</span><b>{data.schedule?.[weekday]?.length||0} BLOCKS</b></div>
          {(data.schedule?.[weekday]||[]).map((s,i)=><div key={i}><p>{s}</p><button onClick={()=>{setScheduleEdit(i);setScheduleText(s)}}>Edit</button><button onClick={()=>update(d=>{d.schedule[weekday].splice(i,1)})}>Remove</button></div>)}
          <form onSubmit={e=>{e.preventDefault();update(d=>{d.schedule??={};d.schedule[weekday]??=[];if(scheduleEdit<0)d.schedule[weekday].push(scheduleText);else d.schedule[weekday][scheduleEdit]=scheduleText});setScheduleText('');setScheduleEdit(-1)}}><label>Schedule Block<input required value={scheduleText} onChange={e=>setScheduleText(e.target.value)}/></label><button>{scheduleEdit<0?'+ Add Block':'Save Block'}</button></form></Panel>
      </div>
    </div>
    <NextActions data={data} go={go} onHabit={id=>{setMonth(dateKey().slice(0,7));setEdit({id,day:new Date().getDate()});document.querySelector('.orbital-panel')?.scrollIntoView({block:'start',behavior:'smooth'})}} onTimer={()=>{document.getElementById('focus-timer')?.scrollIntoView({block:'center',behavior:'smooth'});document.querySelector('#focus-timer button')?.focus({preventScroll:true})}}/>
    <Panel title="Habit Rankings & Persistence" code="STAT.05" className="wide-panel"><div className="table-wrap"><table><thead><tr><th>RANK</th><th>HABIT</th><th>COMPLETION</th><th>CURRENT STREAK</th><th>VOLUME</th></tr></thead><tbody>
      {rings.slice().sort((a,b)=>count(b)-count(a)).map((h,i)=>{
        let streak=0;for(let d=new Date().getDate();d>0&&h.days[d]==='Completed';d--)streak++
        const total=Object.values(h.days).filter(Boolean).length,percent=total?Math.round(count(h)/total*100):0
        return <tr key={h.id}><td>0{i+1}</td><td>{h.name}</td><td><span className="mini-bar"><i style={{width:percent+'%'}}/></span> {percent}%</td><td>{streak} DAYS</td><td>{count(h)} / {total} LOGS</td></tr>
      })}</tbody></table></div></Panel>
  </>
}
