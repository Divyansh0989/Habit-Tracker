import React from 'react'
import {dateKey} from '../data/seed'
import {Panel} from './Instrument'
export function NextActions({data,onHabit,go,onTimer}) {
  const today=dateKey()
  const pending=data.habits.filter(h=>data.edits[today+'_'+h.id]?.status!=='Completed'&&data.edits[today+'_'+h.id]?.status!=='Skipped')
  const book=data.books.find(b=>b.status==='Reading'&&b.pages<b.total)
  const focus=data.focus.filter(f=>f.date===today).reduce((sum,f)=>sum+f.minutes,0)
  const actions=pending.slice(0,3).map(h=>({label:h.name,detail:data.edits[today+'_'+h.id]?.status==='Partial'?'Partial today':'Unrecorded today',run:()=>onHabit(h.id)}))
  if(book)actions.push({label:book.title,detail:(book.total-book.pages)+' pages remaining',run:()=>go('/reading')})
  actions.push({label:'Focus Timer',detail:focus+' min logged today',run:onTimer})
  // Completed and skipped habits remain available for review when fewer actions are pending.
  const reviewed=data.habits.filter(h=>['Completed','Skipped'].includes(data.edits[today+'_'+h.id]?.status))
  for(const h of reviewed){
    if(actions.length>=5)break
    actions.push({label:h.name,detail:'Review · '+data.edits[today+'_'+h.id].status,run:()=>onHabit(h.id)})
  }
  return <Panel title="Next Actions" code="INDEX / TODAY" className="wide-panel">
    <div className="next-actions">{actions.map((a,i)=><button key={a.label} onClick={a.run}><small>{String(i+1).padStart(2,'0')} / NEXT</small><strong>{a.label}</strong><span>{a.detail} <b>→</b></span></button>)}</div>
    {!pending.length&&<p className="small-copy">{data.habits.length?'All habits have a final status today.':'Add a habit to start tracking today.'}</p>}
  </Panel>
}
