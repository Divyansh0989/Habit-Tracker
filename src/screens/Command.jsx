import React, {useState,useEffect,useMemo} from 'react'
import {Panel,Wave,Gauge,Nodes,Heatmap,Count} from '../components/Instrument'
import {WaterGlassWidget} from '../components/WaterGlassWidget'
import {dateKey,daysInMonth} from '../data/seed'
import {NextActions} from '../components/NextActions'
import availableMusic from 'virtual:music-inventory'
import {ProgressDeck} from '../components/ProgressDeck'
import '../styles/command-deck.css'
import {useCommandChoreography} from '../hooks/useCommandChoreography'
import {useHabitsDb} from '../hooks/useHabitsDb'
import {useStoredPreference} from '../hooks/useStoredPreference'
import {getHabitMetrics} from '../data/habitMetrics'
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
const labels={streak:'Active Streak',focus:'Focus Telemetry',timer:'Focus Timer',water:'Hydration // Water',reading:'Reading Progress',schedule:'Weekday Schedule',habits:'Habits & Rankings'}

function getActiveStreak(habits, edits, now = new Date()) {
  const dateAt = offset => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    return dateKey(d)
  }
  const doneOn = date => habits.some(habit => edits[date+'_'+habit.id]?.status === 'Completed')
  let offset = doneOn(dateAt(0)) ? 0 : -1
  let days = 0
  while (days < 3660 && doneOn(dateAt(offset))) { days++; offset-- }
  return { days, name:days?'Daily habit streak':'No active streak', id:null, recent:Array.from({length:7},(_,i)=>({date:dateAt(i-6),completed:doneOn(dateAt(i-6))})) }
}
function jumpToMusic() {
  const stage = document.getElementById('command-stage')
  if (!stage) return
  const maxScroll = Math.max(stage.offsetHeight - window.innerHeight, 1)
  window.scrollTo({top:stage.offsetTop + maxScroll * 0.62,
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

function Spark({values}) {
  const max=Math.max(1,...values)
  return <svg className="chip-spark" viewBox="0 0 100 20" aria-hidden="true"><polyline points={values.map((v,i)=>(i*100/Math.max(1,values.length-1))+','+(19-v/max*17)).join(' ')} fill="none" stroke="var(--cyan)" strokeWidth="1.4"/></svg>
}
function Chip({id,detail,open,children,side,active=false}) {
  return <div className={'telemetry-chip chip-'+id+' '+side+(active?' is-live':'')}>
    <button className="chip-main" onClick={()=>open(id)} aria-haspopup="dialog"><small>{labels[id]}</small><strong>{detail}</strong>{children}</button>
  </div>
}
const HeroStage=React.memo(function HeroStage({isSongPlaying,habitCompleteTrigger}){
  return <div className="deck-scene"><React.Suspense fallback={<div className="spiderman-stage stage-loading">Loading 3D stage...</div>}>
    <SpidermanCenterpiece3D isSongPlaying={isSongPlaying} habitCompleteTrigger={habitCompleteTrigger}/>
  </React.Suspense></div>
})
function scrollToDeck(id) {
  requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}))
}
export function Command({data,update,route,go}) {
  const [completion,setCompletion]=useState(0)
  const [isSadActive,setIsSadActive]=useState(false)
  const sadTimerRef=React.useRef(null)
  const [inspector,setInspector]=useState(null)
  const deck=React.useRef(null)
  useCommandChoreography(deck)
  useEffect(()=>{
    const SAD_TRACK_IDS=new Set([3,5])
    const clearSadTimer=()=>{if(sadTimerRef.current){clearTimeout(sadTimerRef.current);sadTimerRef.current=null}}
    const onPlayback=event=>{
      const playing=!!event.detail?.playing
      const rawTrack=event.detail?.trackNumber??event.detail?.track??(typeof event.detail?.index==='number'?event.detail.index+1:undefined)
      const isSadTrack=rawTrack==null?false:SAD_TRACK_IDS.has(Number(rawTrack))||/0?3|0?5|rain over queens|final stand/i.test(String(event.detail?.title??''))
      clearSadTimer()
      if(playing&&isSadTrack){
        setIsSadActive(true)
        sadTimerRef.current=setTimeout(()=>{
          setIsSadActive(false)
          sadTimerRef.current=null
        },10000)
      }else{
        setIsSadActive(false)
      }
    }
    window.addEventListener('chronos:memory-play-state',onPlayback)
    return()=>{
      clearSadTimer()
      window.removeEventListener('chronos:memory-play-state',onPlayback)
    }
  },[])
  const dialog=React.useRef(null),habitDialog=React.useRef(null)
  useEffect(()=>{
    const d=dialog.current
    if(inspector&&!d.open)d.showModal()
    else if(!inspector&&d.open)d.close()
  },[inspector])
  const [habitForm,setHabitForm]=useState(null),[habitError,setHabitError]=useState(''),[undoSnapshot,setUndoSnapshot]=useState(null),[wellDay,setWellDay]=useState(''),[scheduleText,setScheduleText]=useState(''),[scheduleEdit,setScheduleEdit]=useState(-1),[manual,setManual]=useState(false),[manualMinutes,setManualMinutes]=useState(25)
  const [month,setMonth]=useStoredPreference('chronos_tracker_month_v1',()=>dateKey().slice(0,7),
    value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value))
  const [edit,setEdit]=useState(null),[weekday,setWeekday]=useState((new Date().getDay()+6)%7)
  useEffect(()=>{
    const d=habitDialog.current
    if(habitForm&&!d.open)d.showModal()
    else if(!habitForm&&d.open)d.close()
  },[habitForm])
  const habitStore=useHabitsDb({month})
  const {habits,activeHabits,logs,loading,error,saveHabit,toggleDate,removeHabit,restoreHabit,recordFocus,fetchFocusTelemetry}=habitStore

  // Initial focus data from local storage for immediate render
  const initialFocus=Array.from({length:7},(_,i)=>{
    const date=dateKey(new Date(Date.now()-(6-i)*86400000))
    return {date,minutes:data.focus.filter(f=>f.date===date).reduce((n,f)=>n+f.minutes,0)}
  })
  const [focusTelemetry,setFocusTelemetry]=useState(initialFocus)
  useEffect(()=>{
    fetchFocusTelemetry().then(setFocusTelemetry)
  },[fetchFocusTelemetry])

  const logFocus=n=>{
    recordFocus(n).then(()=>{
      fetchFocusTelemetry().then(setFocusTelemetry)
      setCompletion(value=>value+1)
    })
  }
  const clock=useFocusClock(data.settings.focusMinutes,logFocus)
  const focusRunning=clock.running

  // Compute metrics from DB data
  const metrics=useMemo(()=>getHabitMetrics(activeHabits,logs,month),[activeHabits,logs,month])

  const rings=React.useMemo(()=>metrics.rows.map(h=>({...h,days:Object.fromEntries(Array.from({length:31},(_,i)=>[i+1,logs[month+'-'+String(i+1).padStart(2,'0')+'_'+h.id]?.status]))})),[metrics.rows,logs,month])
  const selected=edit&&habits.find(h=>h.id===edit.id)
  const key=edit&&month+'-'+String(edit.day).padStart(2,'0')+'_'+edit.id
  const entry=key&&logs[key]
  const saveEdit=(status,note)=>{
    const date=month+'-'+String(edit.day).padStart(2,'0')
    const wantCompleted=status==='Completed'
    const isCompleted=entry?.status==='Completed'
    if(wantCompleted&&!isCompleted){toggleDate(edit.id,date);setCompletion(n=>n+1)}
    else if(!wantCompleted&&isCompleted)toggleDate(edit.id,date)
  }
  const book=data.books.find(b=>b.status==='Reading')
  const pct=book?Math.round(book.pages/book.total*100):0

  const focus=focusTelemetry
  const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
  const today=dateKey(),todayIndex=(new Date().getDay()+6)%7
  const streak=React.useMemo(()=>getActiveStreak(activeHabits,logs),[activeHabits,logs,today])
  const wellnessCount=['Sleep','Nutrition','Energy','Activity'].filter(k=>data.wellness?.[today]?.[k]!=null).length
  const totalFocus=focus.reduce((n,f)=>n+f.minutes,0)
  const shiftMonth=n=>{const [y,m]=month.split('-').map(Number);setMonth(dateKey(new Date(y,m-1+n,1)).slice(0,7));setEdit(null);setInspector(null)}
  const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})
  const openNewHabit=()=>{setHabitError('');setHabitForm({name:'',target:30,unit:'min',category:'custom',targetDaysPerWeek:7,color:'#4ecdc4',createdAt:today})}
  const deleteSelectedHabit=async()=>{
    const snapshot=await removeHabit(habitForm.deleteId)
    setUndoSnapshot(snapshot)
    setHabitForm(null)
  }
  const saveSelectedHabit=async event=>{
    event.preventDefault()
    const result=await saveHabit(habitForm)
    if(result.error){setHabitError(result.error);return}
    setHabitForm(null);setHabitError('')
  }
  const toggleDay=React.useCallback((id,dateOrDay)=>{
    const date=typeof dateOrDay==='number'?month+'-'+String(dateOrDay).padStart(2,'0'):dateOrDay
    const wasCompleted=logs[date+'_'+id]?.status==='Completed'
    toggleDate(id,date)
    if(!wasCompleted)setCompletion(n=>n+1)
  },[logs,toggleDate,month])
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
    <HeroStage isSongPlaying={isSadActive} habitCompleteTrigger={completion}/>
    <section className="deck-hero" id="command-stage" aria-label="Command Centre hero">
    <div className="deck-sticky">
    <div className="beat-overview">
    <div className="stage-title chamfer-title">
      <span>CHAPTER 01 / BROKEN</span>
      <div className="chamfer-frame">
        <svg className="chamfer-svg" viewBox="0 0 280 86" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="chamfer-top" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#36CFC3" />
              <stop offset="100%" stopColor="#7C5CFF" />
            </linearGradient>
            <linearGradient id="chamfer-bot" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#36CFC3" />
              <stop offset="55%" stopColor="#D6A65D" />
              <stop offset="100%" stopColor="#FF5A5F" />
            </linearGradient>
          </defs>
          <path d="M 18 2 L 266 2 L 278 14 L 278 36" fill="none" stroke="url(#chamfer-top)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 2 50 L 2 72 L 14 84 L 210 84" fill="none" stroke="url(#chamfer-bot)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2>The<br/>Burden</h2>
        <p>Command Centre</p>
      </div>
    </div>
    <div className="stage-calibration" aria-hidden="true">
      {['left','right'].map(side=><div className={'calibration-rail '+side} key={side}>
        {[0,25,50,75,100].map(n=><span key={n}>{String(n).padStart(2,'0')}</span>)}
        <i className="calibration-indicator"/>
      </div>)}
      <div className="stage-frame" aria-hidden="true"><i/><i/><i/><i/></div>
    </div>
    <button className="system-quick-nav" onClick={jumpToMusic}><i aria-hidden="true"/> MODE: ORBITAL <span>·</span> AUDIO: {availableMusic.length?'READY':'EMPTY'} <b aria-hidden="true">↗</b></button>
    <svg className="deck-tethers" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      {['M155 125 H235 L400 200','M155 285 H245 L390 290','M155 440 H250 L405 385','M845 145 H765 L600 215','M845 420 H760 L610 380'].map((d,i)=><path key={d} className={'tether-'+i} d={d}/>)}
      {[[400,200],[390,290],[405,385],[600,215],[610,380]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5"/>)}
    </svg>
    <div className="deck-chips" onPointerOver={e=>focusChip(e.target)} onPointerLeave={()=>focusChip(null)}
      onFocus={e=>focusChip(e.target)} onBlur={e=>focusChip(e.relatedTarget)}>
      <Chip id="focus" detail={totalFocus+' MIN'} open={setInspector} side="left" active={totalFocus>0}>
        <div className="cmd-spark-wrap">
          <svg className="cmd-spark-bars" viewBox="0 0 112 28" aria-hidden="true">
            {focus.map((f,i)=>{const max=Math.max(1,...focus.map(x=>x.minutes));const h=f.minutes>0?Math.max(6,Math.round(f.minutes/max*24)):4;return <g key={f.date}><rect x={i*16+2} y="2" width="10" height="22" rx="3" fill="rgba(255,255,255,0.06)"/><rect x={i*16+2} y={24-h} width="10" height={h} rx="3" fill={f.minutes>0?'#36CFC3':'rgba(255,255,255,0.12)'}/></g>})}
          </svg>
          <div className="cmd-spark-labels" aria-hidden="true">{['M','T','W','T','F','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div>
        </div>
        <small>7 DAY TOTAL</small>
      </Chip>
      <div className={'telemetry-chip chip-timer left'+(clock.running?' is-live':'')}>
        <small>{labels.timer}</small>
        <div className="cmd-timer-row">
          <button className="chip-main cmd-timer-face" onClick={()=>setInspector('timer')} aria-haspopup="dialog">
            <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" style={{flex:'0 0 auto'}}>
              <circle cx="26" cy="26" r="21" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="4"/>
              <circle cx="26" cy="26" r="21" fill="none" stroke="#36CFC3" strokeWidth="4" strokeLinecap="round" strokeDasharray="131.95" strokeDashoffset={131.95*(1-clock.left/Math.max(1,clock.duration*60))} transform="rotate(-90 26 26)" style={{transition:'stroke-dashoffset 0.3s linear'}}/>
            </svg>
            <strong>{timeLabel(clock.left)}</strong>
          </button>
          <button className="chip-timer-toggle burden-btn-primary" onClick={clock.toggle}>{clock.running?'Pause':'Start'}</button>
        </div>
      </div>
      <div className="telemetry-chip chip-water left is-active" aria-label="Hydration water intake" style={{ background: 'rgba(10, 14, 23, 0.85)', backdropFilter: 'blur(12px)' }}><small>{labels.water}</small><WaterGlassWidget compact /></div>
      <Chip id="reading" detail={pct+'%'} open={setInspector} side="right" active={!!book}>
        <div className="cmd-book-bar" aria-hidden="true"><i style={{width:Math.max(0,pct)+'%'}}/>{pct>0&&<span className="cmd-book-dot" style={{left:Math.max(0,Math.min(100,pct))+'%'}}/>}</div>
        <span className="chip-sub">{book?`${book.title} · ${book.pages}/${book.total} pages`:'No active book · 0/0 pages'}</span>
      </Chip>
      <Chip id="streak" detail={streak.days+' DAYS'} open={()=>scrollToDeck('habit-tracker')} side="right" active={streak.days>0}>
        <div className="cmd-streak-wrap">
          <span className="cmd-streak-pills" aria-label={streak.name+' · last 7 days'}>{streak.recent.map(d=><i key={d.date} title={d.date+(d.completed?' · Completed':' · No completion')} className={d.completed?'lit':''}/>)}</span>
          <div className="cmd-spark-labels" aria-hidden="true">{['M','T','W','T','F','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div>
        </div>
      </Chip>
      <Chip id="schedule" detail={dayNames[todayIndex].toUpperCase()} open={setInspector} side="right" active={!!data.schedule?.[todayIndex]?.length}>
        <div className="cmd-day-timeline" aria-hidden="true"><span className="cmd-day-now" style={{left:Math.max(0,Math.min(100,((new Date().getHours()+new Date().getMinutes()/60-5)/18)*100))+'%'}}/></div>
        <div className="cmd-timeline-labels" aria-hidden="true"><span>05:00</span><span>23:00</span></div>
        <span className="chip-sub">{data.schedule?.[todayIndex]?.length||0} BLOCKS TODAY</span>
      </Chip>
    </div>
    <div className="deck-dock" aria-label="Habit controls">
      <button aria-label="Previous month" onClick={()=>shiftMonth(-1)}>←</button><span>{monthLabel}</span><button aria-label="Next month" onClick={()=>shiftMonth(1)}>→</button>
      <button className="dock-new" onClick={openNewHabit}>+ New Habit</button>
      <button onClick={()=>scrollToDeck('habits-rankings')}>Habits &amp; Rankings</button>
    </div>
    </div>
    </div>
    </section>
    <button className="stage-scroll-cue" onClick={()=>scrollToDeck('habits-rankings')} aria-label="Scroll to Habits and Rankings">
      <span>SCROLL ↓ <b className="beat-readout">BEAT 01</b></span><i className="scroll-chevron" aria-hidden="true"/><strong className="scroll-depth">00%</strong>
    </button>
    <dialog ref={dialog} className={'deck-inspector '+(['reading','schedule'].includes(inspector)?'from-right':'from-left')} onCancel={e=>{e.preventDefault();setInspector(null)}} onClose={()=>setInspector(null)}
      onClick={e=>{if(e.target===e.currentTarget)setInspector(null)}} aria-labelledby="inspector-title">
      <div className="inspector-content"><header className="inspector-head"><div><small>CHRONOS / INSPECTOR</small><h2 id="inspector-title">{labels[inspector]||'Inspector'}</h2></div><button onClick={()=>setInspector(null)} aria-label="Close inspector">Close ×</button></header>
        <section hidden={inspector!=='focus'}><Panel title="Focus & Study Telemetry" code="CH.01"><Wave values={focus.map(f=>f.minutes)}/><div className="readout"><span>7 DAY FOCUS</span><b>{totalFocus} MIN</b></div>
          <button onClick={()=>setManual(!manual)}>+ Log Manual Session</button>{manual&&<form onSubmit={e=>{e.preventDefault();recordFocus(+manualMinutes);setManual(false)}}><label>Minutes<input type="number" min="1" required value={manualMinutes} onChange={e=>setManualMinutes(e.target.value)}/></label><button>Save Session</button></form>}</Panel></section>
        <section hidden={inspector!=='timer'}><FocusTimer clock={clock}/></section>
        <section hidden={inspector!=='reading'}><Panel title="Reading Progress" code="ARC.03"><Gauge value={pct} label={<><Count value={pct}/>%</>} sub={book?.title||'NO ACTIVE BOOK'}/><div className="readout"><span>PAGES</span><b>{book?.pages||0} / {book?.total||0}</b></div><button onClick={()=>go('/reading')}>Open Reading Room →</button></Panel></section>
        <section hidden={inspector!=='schedule'}><Panel title="Weekday Schedule" code="NODES.04"><Nodes selected={weekday} onSelect={i=>{setWeekday(i);setScheduleEdit(-1);setScheduleText('')}}/><div className="readout"><span>{dayNames[weekday]}</span><b>{data.schedule?.[weekday]?.length||0} BLOCKS</b></div>
          {(data.schedule?.[weekday]||[]).map((s,i)=><div key={i}><p>{s}</p><button onClick={()=>{setScheduleEdit(i);setScheduleText(s)}}>Edit</button><button onClick={()=>update(d=>{d.schedule[weekday].splice(i,1)})}>Remove</button></div>)}
          <form onSubmit={e=>{e.preventDefault();update(d=>{d.schedule??={};d.schedule[weekday]??=[];if(scheduleEdit<0)d.schedule[weekday].push(scheduleText);else d.schedule[weekday][scheduleEdit]=scheduleText});setScheduleText('');setScheduleEdit(-1)}}><label>Schedule Block<input required value={scheduleText} onChange={e=>setScheduleText(e.target.value)}/></label><button>{scheduleEdit<0?'+ Add Block':'Save Block'}</button></form></Panel></section>
      </div>
    </dialog>
    <section className="archive-lower-deck habit-inspector-body" id="habits-rankings" aria-label="Habits and rankings">
      <header className="lower-deck-heading"><h2>Habits &amp; Rankings</h2><button onClick={()=>scrollToDeck('command-stage')}>↑ Back to Stage</button></header>

      <ProgressDeck habits={activeHabits} edits={logs} month={month} shiftMonth={shiftMonth} onToday={()=>setMonth(today.slice(0,7))}
        onToggle={toggleDay} onNew={openNewHabit}
        onEdit={row=>{setHabitError('');setHabitForm({...habits.find(h=>h.id===row.id)})}}
        onDelete={row=>{setHabitError('');setHabitForm({deleteId:row.id,name:row.name})}}
        analyticsLeft={<NextActions data={data} go={path=>{setInspector(null);go(path)}} onHabit={id=>{setMonth(today.slice(0,7));setEdit({id,day:new Date().getDate()});scrollToDeck('habit-day-editor')}} onTimer={()=>setInspector('timer')}/>}
        analyticsRight={<Panel title="Habit Rankings & Persistence" code="STAT.05" className="ranking-panel">{metrics.rows.length?<div className="table-wrap"><table><thead><tr><th>RANK</th><th>HABIT</th><th>COMPLETION</th><th>CURRENT / BEST</th><th>VOLUME</th></tr></thead><tbody>{metrics.rows.slice().sort((a,b)=>b.completionPercent-a.completionPercent||b.currentStreak-a.currentStreak).map((h,i)=><tr key={h.id}><td>#{i+1}</td><td><span className="ranking-habit-name"><i style={{background:h.color}}/>{h.name}</span></td><td><span className="rank-completion"><span className="rank-progress" aria-hidden="true"><i style={{width:h.completionPercent+'%'}}/></span>{h.completionPercent}%</span></td><td>{h.currentStreak} / {h.bestStreak} DAYS</td><td>{h.done} / {h.total}</td></tr>)}</tbody></table></div>:<p className="ranking-empty">Log your first habit to unlock rankings.</p>}</Panel>}/>
      <div className="corridor-zone archive-extras"><div className="corridor-wing">
          {edit&&<div className="inline-editor" id="habit-day-editor"><div className="readout"><b>{selected?.name} · {month}-{String(edit.day).padStart(2,'0')}</b><button onClick={()=>setEdit(null)}>Close</button></div><div className="actions">{['Completed','Partial','Skipped',''].map(s=><button className={(entry?.status||'')===s?'active':''} key={s} onClick={()=>saveEdit(s,entry?.note||'')}>{s||'Empty'}</button>)}</div><label>Notes<input value={entry?.note||''} onChange={e=>saveEdit(entry?.status||'Partial',e.target.value)}/></label></div>}
      </div></div>
      <dialog ref={habitDialog} className="habit-crud-dialog" aria-labelledby="habit-dialog-title" onCancel={e=>{e.preventDefault();setHabitForm(null)}} onClose={()=>setHabitForm(null)} onClick={e=>{if(e.target===e.currentTarget)setHabitForm(null)}}>
        {habitForm&&(habitForm.deleteId?<div className="habit-crud-content"><header><div><small>CHRONOS / RECORDS</small><h2 id="habit-dialog-title">Remove habit?</h2></div><button type="button" onClick={()=>setHabitForm(null)} aria-label="Close">×</button></header><p>Remove <strong>{habitForm.name}</strong> and its completion history?</p><div className="habit-form-actions"><button type="button" onClick={()=>setHabitForm(null)}>Cancel</button><button type="button" className="danger-button" onClick={deleteSelectedHabit}>Remove Habit</button></div></div>:<form className="habit-crud-content" onSubmit={saveSelectedHabit}>
          <header><div><small>CHRONOS / RECORDS</small><h2 id="habit-dialog-title">{habitForm.id?'Edit Habit':'New Habit'}</h2></div><button type="button" onClick={()=>setHabitForm(null)} aria-label="Close">×</button></header>
          <label>Habit name<input autoFocus required maxLength={80} value={habitForm.name||''} onChange={e=>{setHabitForm({...habitForm,name:e.target.value});setHabitError('')}} placeholder="e.g. Morning walk"/></label>
          <div className="habit-form-grid"><label>Category<select value={habitForm.category||'custom'} onChange={e=>setHabitForm({...habitForm,category:e.target.value})}>{[['focus','Focus'],['fitness','Fitness'],['learning','Learning'],['wellness','Wellness'],['custom','Custom']].map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><label>Target days / week<select value={habitForm.targetDaysPerWeek||7} onChange={e=>setHabitForm({...habitForm,targetDaysPerWeek:+e.target.value})}>{Array.from({length:7},(_,i)=><option value={i+1} key={i+1}>{i+1} {i===0?'day':'days'}</option>)}</select></label></div>
          <div className="habit-form-grid"><label>Daily target<input type="number" min="1" max="9999" value={habitForm.target??30} onChange={e=>setHabitForm({...habitForm,target:+e.target.value})}/></label><label>Unit<input maxLength={12} value={habitForm.unit||''} onChange={e=>setHabitForm({...habitForm,unit:e.target.value})} placeholder="min, pages, etc."/></label></div>
          <label>Accent color<div className="habit-color-row">{['#4ecdc4','#e5a93c','#ff5d73','#62d39b','#7a9cff'].map(color=><button type="button" key={color} className={habitForm.color===color?'selected':''} style={{'--swatch':color}} aria-label={'Select '+color} aria-pressed={habitForm.color===color} onClick={()=>setHabitForm({...habitForm,color})}/>)}</div></label>
          {habitError&&<p className="habit-form-error" role="alert">{habitError}</p>}<div className="habit-form-actions"><button type="button" onClick={()=>setHabitForm(null)}>Cancel</button><button type="submit" className="btn-amber">{habitForm.id?'Save Changes':'Create Habit'}</button></div>
        </form>)}
      </dialog>
    </section>
    {undoSnapshot&&<div className="habit-undo-toast" role="status">Habit removed <button onClick={()=>{restoreHabit(undoSnapshot);setUndoSnapshot(null)}}>Undo</button><button aria-label="Dismiss" onClick={()=>setUndoSnapshot(null)}>×</button></div>}
  </div>
}
