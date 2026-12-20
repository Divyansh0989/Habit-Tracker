import React, { useMemo } from 'react'
import { getHabitMetrics } from '../data/habitMetrics'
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

export function ProgressDeck({ habits, edits, month, shiftMonth, onToggle, onNew, onEdit, onDelete }) {
  const m = useMemo(()=>getHabitMetrics(habits,edits,month),[habits,edits,month])
  const monthLabel = new Date(month+'-01T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})
  return <>
    <section className="progress-deck" aria-label="Chronos Atlas Progress Deck">
      <div className="progress-heading"><div><small>CHRONOS ATLAS / ANALYTICS</small><h2>Progress Deck</h2></div><span>{monthLabel}</span></div>
      <div className="progress-top">
        <Panel title="Weekly Progress"><Bars values={m.weekly}/></Panel>
        <div className="kpi-stack">{[['GOAL',m.goal],['COMPLETED',m.done],['LEFT',m.left]].map(([label,value])=><div className="progress-kpi" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <Panel title="Overall Stats" className="donut-panel">
          <div className="progress-donut" role="img" aria-label={m.percent+' percent complete'}>
            <svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="progress-gradient"><stop stopColor="#4ECDC4"/><stop offset="1" stopColor="#E5A93C"/></linearGradient></defs>
              <circle cx="60" cy="60" r="49" className="donut-track"/>
              <circle cx="60" cy="60" r="49" className="donut-fill" strokeDasharray="307.876" strokeDashoffset={307.876*(1-m.percent/100)}/>
            </svg><strong>{m.percent}%</strong>
          </div>
        </Panel>
      </div>
      <Panel title="Daily Progress"><Bars values={m.daily} daily/></Panel>
      <Panel title="Performance Summary"><div className="progress-table-wrap"><table className="performance-table"><thead><tr>{['HABIT','GOAL','DONE','LEFT','PROGRESS BAR','%'].map(x=><th key={x}>{x}</th>)}</tr></thead>
        <tbody>{m.rows.map(row=><tr key={row.id}><td>{row.name}</td><td>{m.days}</td><td>{row.done}</td><td>{m.days-row.done}</td>
          <td><span className="performance-bar"><i style={{width:(row.done/m.days*100)+'%'}}/></span></td><td>{Math.round(row.done/m.days*100)}%</td></tr>)}</tbody></table></div>
        {!m.rows.length&&<p>No habits yet. Add one in the tracker below.</p>}
      </Panel>
    </section>
    <section className="habit-grid-section" id="habit-tracker" aria-label="Habit Tracker">
      <div className="progress-heading"><div><small>CHRONOS ATLAS / RECORDS</small><h2>Habit Tracker</h2></div>
        <div className="tracker-controls"><button onClick={()=>shiftMonth(-1)} aria-label="Previous month">←</button><span>{monthLabel}</span>
          <button onClick={()=>shiftMonth(1)} aria-label="Next month">→</button><button className="btn-amber" onClick={onNew}>+ New Habit</button></div>
      </div>
      <div className="tracker-scroll"><table className="tracker-table">
        <thead><tr><th rowSpan="3" className="sticky-habit">Habit</th>{m.weekly.filter((_,i)=>i*7<m.days).map((w,i)=><th key={w.week} colSpan={Math.min(7,m.days-i*7)}>Week {w.week}</th>)}</tr>
          <tr>{m.daily.map(d=><th key={d.day}>{new Date(d.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short'}).slice(0,2)}</th>)}</tr>
          <tr>{m.daily.map(d=><th key={d.day}>{d.day}</th>)}</tr></thead>
        <tbody>{m.rows.map(row=><tr key={row.id}><th className="sticky-habit"><span>{row.name}</span>
          <span className="tracker-row-actions"><button aria-label={'Edit '+row.name} onClick={()=>onEdit(row)}>✎</button><button aria-label={'Delete '+row.name} onClick={()=>onDelete(row)}>×</button></span></th>
          {m.daily.map(d=><td key={d.day}><input type="checkbox" checked={row.completed[d.day-1]}
            aria-label={row.name+' · '+d.date} onChange={()=>onToggle(row.id,d.day)}/></td>)}</tr>)}</tbody>
      </table></div>
    </section>
  </>
}
