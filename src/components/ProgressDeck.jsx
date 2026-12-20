import React, { useMemo, useState } from 'react'
import { getHabitMetrics } from '../data/habitMetrics'
import { dateKey } from '../data/seed'
import '../styles/progress-deck.css'


function Panel({ title, children, className='' }) {
  return <section className={'progress-panel '+className}><h3>{title}</h3>{children}</section>
}

function Bars({ values, daily=false }) {
  return <div className={'progress-chart '+(daily?'daily-chart':'weekly-chart')}>
    <div className="chart-axis" aria-hidden="true">{[100,75,50,25,0].map(n=><span key={n}>{n}%</span>)}</div>
    <div className="chart-bars">{values.map((v,i)=><div className="chart-column" key={i}>
      <div className="bar-track" title={(daily?'Day '+v.day:'Week '+v.week)+': '+v.percent+'%'}>
        <i style={{height:v.percent+'%'}}/>
      </div>
      <span>{daily?v.day:'Week '+v.week}</span>
      {daily&&<small>{new Date(v.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short'}).slice(0,2)}</small>}
      <span className="sr-only">{v.percent}%</span>
    </div>)}</div>
  </div>
}

function TrackerWing({ m, start, end, onToggle, onEdit, onDelete }) {
  const days=m.daily.filter(d=>d.day>=start&&d.day<=end)
  return <div className="tracker-scroll"><table className="tracker-table">
    <thead><tr><th className="sticky-habit">Habit</th>{days.map(d=><th key={d.day} className={d.date===dateKey()?'today-column':(!d.available?'future-column':'')}>{d.day}</th>)}</tr>
      <tr><th className="sticky-habit">Day</th>{days.map(d=><th key={d.day} className={d.date===dateKey()?'today-column':(!d.available?'future-column':'')}>{new Date(d.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short'}).slice(0,2)}</th>)}</tr></thead>
    <tbody>{m.rows.map(row=><tr key={row.id}><th className="sticky-habit"><span className="tracker-habit-name">{row.name}</span><span className="tracker-habit-meta">{row.completionPercent}% · {row.done}/{row.total}</span><span className="habit-progress-track"><i style={{width:row.completionPercent+'%',background:row.color}}/></span>
      <span className="tracker-row-actions"><button aria-label={'Edit '+row.name} onClick={()=>onEdit(row)}>✎</button><button aria-label={'Delete '+row.name} onClick={()=>onDelete(row)}>×</button></span></th>
      {days.map(d=><td key={d.day} className={(d.date===dateKey()?'today-column ':'')+(!d.available?'future-column':'')}>
        <input type="checkbox" checked={row.completed[d.day-1]} disabled={!d.available}
          title={row.name+' · '+d.date+' · '+(row.completed[d.day-1]?'Completed':d.available?'Pending':'Future date')}
          aria-label={row.name+' · '+d.date+' · '+(row.completed[d.day-1]?'completed':d.available?'pending':'future date')}
          onChange={()=>onToggle(row.id,d.date)}/></td>)}</tr>)}</tbody>
  </table></div>
}

export function ProgressDeck({ habits, edits, month, shiftMonth, onToggle, onNew, onEdit, onDelete, onToday, trackerExtra, analyticsLeft, analyticsRight }) {
  const [trackerRange, setTrackerRange] = useState(0)
  const m=useMemo(()=>getHabitMetrics(habits,edits,month),[habits,edits,month])
  const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})
  const currentMonth=dateKey().slice(0,7)
  return <>
    <section className="corridor-zone progress-deck" aria-label="Chronos Atlas Progress Deck">
      <div className="corridor-wing">
        <div className="progress-heading"><div><small>CHRONOS ATLAS / ANALYTICS</small><h2>Progress Deck</h2></div><span>{monthLabel}</span></div>
        <Panel title="Weekly Progress"><Bars values={m.weekly}/></Panel>
        <Panel title="Daily Progress"><Bars values={m.daily} daily/></Panel>
        {analyticsLeft}
      </div>
      <div className="corridor-space" aria-hidden="true"/>
      <div className="corridor-wing">
        <div className="kpi-stack">{[['GOAL',m.goal],['COMPLETED',m.done],['LEFT',m.left]].map(([label,value])=><div className="progress-kpi" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <Panel title="Overall Stats" className="donut-panel">
          <div className="progress-donut" role="img" aria-label={m.percent+' percent complete'}>
            <svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="progress-gradient"><stop stopColor="#4ECDC4"/><stop offset="1" stopColor="#E5A93C"/></linearGradient></defs>
              <circle cx="60" cy="60" r="49" className="donut-track"/>
              <circle cx="60" cy="60" r="49" className="donut-fill" strokeDasharray="307.876" strokeDashoffset={307.876*(1-m.percent/100)}/>
            </svg><strong>{m.percent}%</strong>
          </div>
        </Panel>
        <Panel title="Performance Summary"><div className="progress-table-wrap"><table className="performance-table"><thead><tr>{['HABIT','DONE','LEFT','%'].map(x=><th key={x}>{x}</th>)}</tr></thead>
          <tbody>{m.rows.map(row=><tr key={row.id}><td>{row.name}</td><td>{row.done}</td><td>{row.total-row.done}</td><td>{row.completionPercent}%</td></tr>)}</tbody></table></div>
          {!m.rows.length&&<p>No habits yet. Add one in the tracker below.</p>}
        </Panel>
        {analyticsRight}
      </div>
    </section>
    <section className="habit-grid-section tracker-dock" id="habit-tracker" aria-label="Habit Tracker">
      <header className="tracker-dock-head">
        <div className="tracker-dock-title"><small>CHRONOS ATLAS / RECORDS</small><h2>Habit Tracker</h2>
          <div className="tracker-month"><button onClick={()=>shiftMonth(-1)} aria-label="Previous month">‹</button><span>{monthLabel}</span><button onClick={()=>shiftMonth(1)} aria-label="Next month">›</button>{month!==currentMonth&&<button className="tracker-today" onClick={onToday}>Today</button>}</div>
        </div>
        <div className="tracker-range" role="group" aria-label="Choose habit tracker weeks">
          <button type="button" aria-pressed={trackerRange===0} onClick={()=>setTrackerRange(0)}>Weeks 1–2</button>
          <button type="button" aria-pressed={trackerRange===1} onClick={()=>setTrackerRange(1)}>Weeks 3–5</button>
        </div>
        <button className="btn-amber tracker-new" onClick={onNew}>+ New Habit</button>
      </header>
      <div className="tracker-dock-table">
        {m.rows.length>0&&<div className="tracker-today-summary"><div><span>TODAY</span><strong>{m.todayDone} / {m.todayTotal} habits</strong></div><div className="habit-progress-track"><i style={{width:m.todayPercent+'%'}}/></div><b>{m.todayPercent}%</b></div>}
        {m.rows.length?<TrackerWing m={m} start={trackerRange===0?1:15} end={trackerRange===0?14:m.days} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete}/>:<div className="tracker-empty"><p>No habits yet. Start with one small daily action.</p><button className="btn-amber" onClick={onNew}>+ New Habit</button></div>}
      </div>
      {trackerExtra}
    </section>
  </>
}
