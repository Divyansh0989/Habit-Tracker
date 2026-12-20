import React, {useState,useEffect} from 'react'
import {Panel,Orbit,Wave,Gauge,Nodes,Heatmap,Count} from '../components/Instrument'
import {dateKey,daysInMonth} from '../data/seed'
import {NextActions} from '../components/NextActions'
import {useCommandChoreography} from '../hooks/useCommandChoreography'
const SpidermanCenterpiece3D=React.lazy(()=>import('../components/SpidermanCenterpiece3D').then(m=>({default:m.SpidermanCenterpiece3D})))
function useFocusClock(minutes,onRecord) {
  const [duration,setDuration]=useState(minutes),[left,setLeft]=useState(minutes*60),[running,setRunning]=useState(false)
  const deadline=React.useRef(0),record=React.useRef(onRecord)
  record.current=onRecord
  useEffect(()=>{
    if(!running)return
    const id=setInterval(()=>{
      const remaining=Math.max(0,Math.ceil((deadline.current-Date.now())/1000))
      setLeft(remaining)
      if(!remaining){clearInterval(id);setRunning(false);record.current(duration)}
    },200)
    return ()=>clearInterval(id)
  },[running,duration])
  const toggle=()=>{if(!running){const n=left||duration*60;setLeft(n);deadline.current=Date.now()+n*1000}setRunning(!running)}
  const reset=()=>{setRunning(false);setLeft(duration*60)}
  const change=n=>{const v=Math.max(1,Math.min(180,+n||1));setDuration(v);setLeft(v*60);setRunning(false)}
  return {duration,left,running,toggle,reset,change}
}
const timeLabel=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
function FocusTimer({clock}) {
  const {duration,left,running,toggle,reset,change}=clock
  return <div className={'timer '+(running?'running':'')}><div className="timer-face"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" className="timer-track"/><circle cx="50" cy="50" r="46" className="timer-progress" strokeDasharray="289" strokeDashoffset={289*(1-left/(duration*60))}/></svg><strong>{timeLabel(left)}</strong></div>
    <div className="actions"><button onClick={toggle}>{running?'Pause':'Start'}</button><button onClick={reset}>Reset</button></div>
    <label className="small-field">Minutes <input type="number" min="1" max="180" value={duration} onChange={e=>change(e.target.value)}/></label></div>
}
const labels={focus:'Focus Telemetry',timer:'Focus Timer',wellness:'Wellness Spectrogram',reading:'Reading Progress',schedule:'Weekday Schedule',habits:'Habits & Rankings'}
function Spark({values}) {
  const max=Math.max(1,...values)
  return <svg className="chip-spark" viewBox="0 0 100 20" aria-hidden="true"><polyline points={values.map((v,i)=>(i*100/Math.max(1,values.length-1))+','+(19-v/max*17)).join(' ')} fill="none" stroke="var(--cyan)" strokeWidth="1.4"/></svg>
}
function Chip({id,detail,open,children,side,active=false}) {
  return <div className={'telemetry-chip chip-'+id+' '+side+(active?' is-live':'')}>
    <button className="chip-main" onClick={()=>open(id)} aria-haspopup="dialog"><small>{labels[id]}</small><strong>{detail}</strong>{children}</button>
  </div>
}
const HeroStage=React.memo(function HeroStage({rings,dayCount,month,focusRunning,quotes,completion,onWedge,route,go}){
  return <div className="deck-scene"><React.Suspense fallback={<div className="spiderman-stage stage-loading">Loading 3D stage…</div>}>
    <SpidermanCenterpiece3D rings={rings} dayCount={dayCount} month={month} focusRunning={focusRunning} quotes={quotes} completion={completion} onWedge={onWedge}
      fallback={<Orbit route={route} onNavigate={go} rings={rings} dayCount={dayCount} onWedge={onWedge}/>}/>
  </React.Suspense></div>
})
function scrollToDeck(id) {
  requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}))
}
export function Command({data,update,route,go}) {
  const [completion,setCompletion]=useState(0)
  const [inspector,setInspector]=useState(null)
  const deck=React.useRef(null)
  useCommandChoreography(deck)
  const dialog=React.useRef(null)
  useEffect(()=>{
    const d=dialog.current
    if(inspector&&!d.open)d.showModal()
    else if(!inspector&&d.open)d.close()
  },[inspector])
  const [habitForm,setHabitForm]=useState(null),[wellDay,setWellDay]=useState(''),[scheduleText,setScheduleText]=useState(''),[scheduleEdit,setScheduleEdit]=useState(-1),[manual,setManual]=useState(false),[manualMinutes,setManualMinutes]=useState(25)
  const recordFocus=n=>update(d=>{d.focus.push({date:dateKey(),minutes:n});const h=d.habits.find(h=>h.id==='focus');if(h)d.edits[dateKey()+'_focus']={status:'Completed',note:n+' focus minutes'}})
  const clock=useFocusClock(data.settings.focusMinutes,recordFocus)
  const focusRunning=clock.running
  const [month,setMonth]=useState(dateKey().slice(0,7)),[edit,setEdit]=useState(null),[weekday,setWeekday]=useState((new Date().getDay()+6)%7)
  const rings=React.useMemo(()=>data.habits.map(h=>({...h,days:Object.fromEntries(Array.from({length:31},(_,i)=>[i+1,data.edits[month+'-'+String(i+1).padStart(2,'0')+'_'+h.id]?.status]))})),[data.habits,data.edits,month])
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
  const quotes=React.useMemo(()=>data.principles.filter(p=>p.pinned).map(p=>p.text),[data.principles])
  const openHabit=React.useCallback((id,day)=>{setEdit({id,day});scrollToDeck('habit-day-editor')},[])
  const today=dateKey(),todayIndex=(new Date().getDay()+6)%7
  const wellnessCount=['Sleep','Nutrition','Energy','Activity'].filter(k=>data.wellness?.[today]?.[k]!=null).length
  const totalFocus=focus.reduce((n,f)=>n+f.minutes,0)
  const shiftMonth=n=>{const [y,m]=month.split('-').map(Number);setMonth(dateKey(new Date(y,m-1+n,1)).slice(0,7));setEdit(null);setInspector(null)}
  const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})
  const toggleWedge=React.useCallback((id,day)=>{
    const key=month+'-'+String(day).padStart(2,'0')+'_'+id
    update(d=>{
      const previous=d.edits[key]
      d.edits[key]={...previous,status:previous?.status==='Completed'?'':'Completed'}
    })
  },[month,update])
  const toggleTimer=React.useRef(clock.toggle)
  toggleTimer.current=clock.toggle
  useEffect(()=>{
    const handle=e=>{
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
        e.target.closest?.('input,textarea,select,button,a,[contenteditable],dialog[open]')||document.querySelector('dialog[open]'))return
      if(e.code==='Space'){e.preventDefault();toggleTimer.current()}
      if(e.key.toLowerCase()==='h'){
        e.preventDefault()
        if(window.scrollY>window.innerHeight*0.5)window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
        else scrollToDeck('habits-rankings')
      }
    }
    window.addEventListener('keydown',handle)
    return()=>window.removeEventListener('keydown',handle)
  },[])
  const focusChip=(target)=>{
    const chip=target?.closest?.('.telemetry-chip')
    const side=chip?.classList.contains('left')?-0.18:chip?.classList.contains('right')?0.18:0
    window.dispatchEvent(new CustomEvent('chronos:chip-focus',{detail:side}))
  }
  return <div className="spatial-deck" ref={deck}>
    <section className="deck-hero" id="command-stage" aria-label="Command Centre hero">
    <HeroStage rings={rings} dayCount={daysInMonth(month)} month={month} focusRunning={focusRunning} quotes={quotes} completion={completion} onWedge={toggleWedge} route={route} go={go}/>
    <div className="stage-title">
      <span>PERSONAL OPERATING SYSTEM</span>
      <h2>Chronos Atlas</h2>
      <p>Command Centre</p>
    </div>
    <div className="stage-calibration" aria-hidden="true">
      {['left','right'].map(side=><div className={'calibration-rail '+side} key={side}>
        {[0,25,50,75,100].map(n=><span key={n}>{String(n).padStart(2,'0')}</span>)}
        <i className="calibration-indicator"/>
      </div>)}
      <div className="stage-status stage-status-sector">SECTOR 01 // COMMAND</div>
      <div className="stage-status stage-status-sync"><i/> LIVE SYNC · LOCAL</div>
    </div>
    <svg className="deck-tethers" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      {['M155 125 H235 L400 200','M155 285 H245 L390 290','M155 440 H250 L405 385','M845 145 H765 L600 215','M845 420 H760 L610 380'].map((d,i)=><path key={d} className={'tether-'+i} d={d}/>)}
      {[[400,200],[390,290],[405,385],[600,215],[610,380]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5"/>)}
    </svg>
    <div className="deck-chips" onPointerOver={e=>focusChip(e.target)} onPointerLeave={()=>focusChip(null)}
      onFocus={e=>focusChip(e.target)} onBlur={e=>focusChip(e.relatedTarget)}>
      <Chip id="focus" detail={totalFocus+' MIN'} open={setInspector} side="left" active={totalFocus>0}><Spark values={focus.map(f=>f.minutes)}/><small>7 DAY TOTAL</small></Chip>
      <div className={'telemetry-chip chip-timer left'+(clock.running?' is-live':'')}><button className="chip-main" onClick={()=>setInspector('timer')} aria-haspopup="dialog"><small>{labels.timer}</small><strong>{timeLabel(clock.left)}</strong></button><button className="chip-timer-toggle" onClick={clock.toggle}>{clock.running?'Pause':'Start'}</button></div>
      <Chip id="wellness" detail={wellnessCount+'/4 logged'} open={setInspector} side="left" active={wellnessCount>0}><span className="well-dots">{['Sleep','Nutrition','Energy','Activity'].map(k=><i key={k} className={data.wellness?.[today]?.[k]!=null?'lit':''}/>)}</span></Chip>
      <Chip id="reading" detail={pct+'%'} open={setInspector} side="right" active={!!book}><span className="chip-sub">{book?.title||'No active book'}</span></Chip>
      <Chip id="schedule" detail={dayNames[todayIndex].toUpperCase()} open={setInspector} side="right" active={!!data.schedule?.[todayIndex]?.length}><span className="chip-sub">{data.schedule?.[todayIndex]?.length||0} BLOCKS</span></Chip>
    </div>
    <div className="deck-dock" aria-label="Habit controls">
      <button aria-label="Previous month" onClick={()=>shiftMonth(-1)}>←</button><span>{monthLabel}</span><button aria-label="Next month" onClick={()=>shiftMonth(1)}>→</button>
      <button className="dock-new" onClick={()=>{setHabitForm({name:'',target:30,unit:'min'});scrollToDeck('habits-rankings')}}>+ New Habit</button>
      <button onClick={()=>scrollToDeck('habits-rankings')}>Habits &amp; Rankings</button>
    </div>
    </section>
    <dialog ref={dialog} className={'deck-inspector '+(['reading','schedule'].includes(inspector)?'from-right':'from-left')} onCancel={e=>{e.preventDefault();setInspector(null)}} onClose={()=>setInspector(null)}
      onClick={e=>{if(e.target===e.currentTarget)setInspector(null)}} aria-labelledby="inspector-title">
      <div className="inspector-content"><header className="inspector-head"><div><small>CHRONOS / INSPECTOR</small><h2 id="inspector-title">{labels[inspector]||'Inspector'}</h2></div><button onClick={()=>setInspector(null)} aria-label="Close inspector">Close ×</button></header>
        <section hidden={inspector!=='focus'}><Panel title="Focus & Study Telemetry" code="CH.01"><Wave values={focus.map(f=>f.minutes)}/><div className="readout"><span>7 DAY FOCUS</span><b>{totalFocus} MIN</b></div>
          <button onClick={()=>setManual(!manual)}>+ Log Manual Session</button>{manual&&<form onSubmit={e=>{e.preventDefault();recordFocus(+manualMinutes);setManual(false)}}><label>Minutes<input type="number" min="1" required value={manualMinutes} onChange={e=>setManualMinutes(e.target.value)}/></label><button>Save Session</button></form>}</Panel></section>
        <section hidden={inspector!=='timer'}><FocusTimer clock={clock}/></section>
        <section hidden={inspector!=='wellness'}><Panel title="Wellness Spectrogram" code="MAP.02"><label>Month<input type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setWellDay('')}}}/></label>
          <Heatmap records={data.wellness} month={month} onSelect={setWellDay}/>{wellDay&&<div><small>{wellDay}</small>{['Sleep','Nutrition','Energy','Activity'].map(k=><label key={k}>{k}<select value={data.wellness?.[wellDay]?.[k]??0} onChange={e=>update(d=>{d.wellness??={};d.wellness[wellDay]??={};d.wellness[wellDay][k]=+e.target.value})}>{[0,1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>)}</div>}</Panel></section>
        <section hidden={inspector!=='reading'}><Panel title="Reading Progress" code="ARC.03"><Gauge value={pct} label={<><Count value={pct}/>%</>} sub={book?.title||'NO ACTIVE BOOK'}/><div className="readout"><span>PAGES</span><b>{book?.pages||0} / {book?.total||0}</b></div><button onClick={()=>go('/reading')}>Open Reading Room →</button></Panel></section>
        <section hidden={inspector!=='schedule'}><Panel title="Weekday Schedule" code="NODES.04"><Nodes selected={weekday} onSelect={i=>{setWeekday(i);setScheduleEdit(-1);setScheduleText('')}}/><div className="readout"><span>{dayNames[weekday]}</span><b>{data.schedule?.[weekday]?.length||0} BLOCKS</b></div>
          {(data.schedule?.[weekday]||[]).map((s,i)=><div key={i}><p>{s}</p><button onClick={()=>{setScheduleEdit(i);setScheduleText(s)}}>Edit</button><button onClick={()=>update(d=>{d.schedule[weekday].splice(i,1)})}>Remove</button></div>)}
          <form onSubmit={e=>{e.preventDefault();update(d=>{d.schedule??={};d.schedule[weekday]??=[];if(scheduleEdit<0)d.schedule[weekday].push(scheduleText);else d.schedule[weekday][scheduleEdit]=scheduleText});setScheduleText('');setScheduleEdit(-1)}}><label>Schedule Block<input required value={scheduleText} onChange={e=>setScheduleText(e.target.value)}/></label><button>{scheduleEdit<0?'+ Add Block':'Save Block'}</button></form></Panel></section>
      </div>
    </dialog>
    <section className="archive-lower-deck habit-inspector-body" id="habits-rankings" aria-label="Habits and rankings">
          <span className="deck-beam" aria-hidden="true"/>
          <div className="lower-deck-heading"><h2>Habits &amp; Rankings</h2><button onClick={()=>scrollToDeck('command-stage')}>↑ Back to Stage</button></div>
          <div className="matrix-toolbar"><div className="orbit-heading"><span>ORBITAL HABIT MATRIX</span><label><input aria-label="Selected month" type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setEdit(null)}}}/></label></div>
            <label>Habit &amp; day<select aria-label="Select habit and day" value={edit?edit.id+'|'+edit.day:''} onChange={e=>{if(e.target.value){const [id,day]=e.target.value.split('|');setEdit({id,day:Number(day)})}else setEdit(null)}}><option value="">Select a day…</option>{rings.flatMap(h=>Array.from({length:daysInMonth(month)},(_,i)=><option key={h.id+'|'+i} value={h.id+'|'+(i+1)}>{h.name} · {i+1}</option>))}</select></label>
            <button className="btn-amber" onClick={()=>setHabitForm({name:'',target:30,unit:'min'})}>+ New Habit</button></div>
          <div className="orbit-legend">{rings.map((h,i)=><span className="habit-chip" key={h.id}><i className={i%2?'cyan-dot':'amber-dot'}/><b>{h.name}</b><span className="chip-actions"><button onClick={()=>setHabitForm({...h})}>Edit</button><button onClick={()=>setHabitForm({deleteId:h.id,name:h.name})}>Delete</button></span></span>)}</div>
          {habitForm&&(habitForm.deleteId?<div className="inline-editor">Delete {habitForm.name}? <button onClick={()=>{update(d=>{d.habits=d.habits.filter(h=>h.id!==habitForm.deleteId)});setHabitForm(null)}}>Confirm Delete</button><button onClick={()=>setHabitForm(null)}>Cancel</button></div>:<form onSubmit={e=>{e.preventDefault();update(d=>{if(habitForm.id)Object.assign(d.habits.find(h=>h.id===habitForm.id),habitForm);else d.habits.push({...habitForm,id:String(Date.now())})});setHabitForm(null)}}><label>Habit Name<input required value={habitForm.name} onChange={e=>setHabitForm({...habitForm,name:e.target.value})}/></label><label>Daily Target<input type="number" min="1" value={habitForm.target} onChange={e=>setHabitForm({...habitForm,target:+e.target.value})}/></label><button>Save Habit</button><button type="button" onClick={()=>setHabitForm(null)}>Cancel</button></form>)}
          {edit&&<div className="inline-editor" id="habit-day-editor"><div className="readout"><b>{selected?.name} · {month}-{String(edit.day).padStart(2,'0')}</b><button onClick={()=>setEdit(null)}>Close</button></div><div className="actions">{['Completed','Partial','Skipped',''].map(s=><button className={(entry?.status||'')===s?'active':''} key={s} onClick={()=>saveEdit(s,entry?.note||'')}>{s||'Empty'}</button>)}</div><label>Notes<input value={entry?.note||''} onChange={e=>saveEdit(entry?.status||'Partial',e.target.value)}/></label></div>}
          <NextActions data={data} go={path=>{setInspector(null);go(path)}} onHabit={id=>{setMonth(today.slice(0,7));setEdit({id,day:new Date().getDate()});scrollToDeck('habit-day-editor')}} onTimer={()=>setInspector('timer')}/>
          <Panel title="Habit Rankings & Persistence" code="STAT.05"><div className="table-wrap"><table><thead><tr><th>RANK</th><th>HABIT</th><th>COMPLETION</th><th>CURRENT STREAK</th><th>VOLUME</th></tr></thead><tbody>{rings.slice().sort((a,b)=>count(b)-count(a)).map((h,i)=>{let streak=0;for(let d=new Date().getDate();d>0&&h.days[d]==='Completed';d--)streak++;const total=Object.values(h.days).filter(Boolean).length;const percent=total?Math.round(count(h)/total*100):0;return <tr key={h.id}><td>{i+1}</td><td>{h.name}</td><td><span className="rank-completion"><span className="rank-progress" aria-hidden="true"><i style={{width:percent+'%'}}/></span>{percent}%</span></td><td>{streak} DAYS</td><td>{count(h)} / {total}</td></tr>})}</tbody></table></div></Panel>
    </section>
  </div>
}

