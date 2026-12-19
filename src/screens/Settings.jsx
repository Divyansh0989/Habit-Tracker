import React,{useRef,useState} from 'react'
import {Panel,Orbit,point,arc,Wave} from '../components/Instrument'
import {seedData,blankData} from '../data/seed'
import {exportArchive,importArchive} from '../data/archive'
function Dial({label,value,onChange}) {
  const change=e=>{const box=e.currentTarget.getBoundingClientRect();const x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;let a=Math.atan2(x,-y)*180/Math.PI; a=Math.max(-135,Math.min(135,a));onChange(Math.round((a+135)/270*100))}
  const p=point(34,-135+value*2.7,50)
  return <div className="dial"><svg viewBox="0 0 100 100" role="slider" aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={value} tabIndex="0" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);change(e)}} onPointerMove={e=>{if(e.buttons)change(e)}} onKeyDown={e=>{if(['ArrowRight','ArrowUp','ArrowLeft','ArrowDown'].includes(e.key)){e.preventDefault();onChange(Math.max(0,Math.min(100,value+(['ArrowRight','ArrowUp'].includes(e.key)?5:-5))))}}}>
    <path d={arc(42,-135,135,50)} className="gauge-track"/><path d={arc(42,-135,-135+Math.max(1,value)*2.7,50)} className="amber-line"/>
    <circle cx="50" cy="50" r="31" className="center-ring"/><line x1="50" y1="50" x2={p[0]} y2={p[1]} className="cross"/>
  </svg><small>{label} · {value}%</small></div>
}
export function Settings({data,update,route,go}) {
  const s=data.settings, file=useRef(null)
  const [notice,setNotice]=useState(''),[reset,setReset]=useState(false),[clear,setClear]=useState(false)
  const set=(key,value)=>update(d=>{d.settings[key]=value})
  const exportData=()=>{const blob=new Blob([exportArchive(data)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='chronos-atlas.json';a.click();URL.revokeObjectURL(url);setNotice('Export prepared.')}
  const importData=async e=>{const f=e.target.files?.[0];if(!f)return;try{const d=importArchive(await f.text());update(()=>d);setNotice('Archive imported.')}catch{setNotice('Import failed. Choose a valid Chronos Atlas JSON export.')}e.target.value=''}
  return <div className="instrument-grid">
    <div className="side-stack"><Panel title="Data Mode" code="DATA.00"><p>Current archive · {data.mode||'demo'}</p>{clear?<div><p>Replace all archive data?</p><button onClick={()=>{update(()=>blankData());setClear(false)}}>Confirm Clear</button><button onClick={()=>setClear(false)}>Cancel</button></div>:<><button onClick={()=>setClear(true)}>Clear to Blank Archive</button><button onClick={()=>{if(window.confirm('Replace archive with demo telemetry?'))update(()=>seedData())}}>Load Demo Telemetry</button></>}</Panel><Panel title="Precision Toggles" code="SW.01">{[['telemetry','Telemetry streams'],['animations','Animations'],['sounds','Sounds'],['compact','Compact mode']].map(([k,n])=><label className="toggle-row" key={k}><span>{n}</span><button role="switch" aria-checked={s[k]} className={s[k]?'active':''} onClick={()=>set(k,!s[k])}>[ {s[k]?'ON':'OFF'} ]</button></label>)}</Panel>
      <Panel title="Frequency Calibration" code="CAL.02">{[['cadence','Reminder cadence',5,120],['focusMinutes','Focus default',5,90]].map(([k,n,min,max])=><label key={k}>{n} · {s[k]} MIN<input type="range" min={min} max={max} value={s[k]} onChange={e=>set(k,+e.target.value)}/></label>)}</Panel></div>
    <section className="orbital-panel"><div className="orbit-heading">CALIBRATION TERMINAL <span>SYS.03</span></div><Orbit route={route} onNavigate={go} mode="settings"/>
      <Panel title="Theme Luminance" code="LUX.04"><div className="actions">{['OBSIDIAN','SLATE','AMBER MONO'].map(t=><button key={t} className={s.theme===t?'active':''} onClick={()=>set('theme',t)}>{t}</button>)}</div></Panel></section>
    <div className="side-stack"><Panel title="Rotary Gain & Luminance" code="DIAL.05"><div className="dials"><Dial label="Grid opacity" value={s.grid} onChange={v=>set('grid',v)}/><Dial label="Accent gain" value={s.glow} onChange={v=>set('glow',v)}/></div></Panel>
      <Panel title="Data Export & Diagnostics" code="DATA.06"><div className="readout"><span>LOCAL ARCHIVE</span><b>{(new Blob([JSON.stringify(data)]).size/1024).toFixed(1)} KB</b></div>
        <div className="actions"><button onClick={exportData}>Export JSON</button><button onClick={()=>file.current.click()}>Import JSON</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={importData}/><button onClick={()=>setReset(true)}>Reset Seed Data</button></div>
        {reset&&<div className="inline-editor"><p>Replace all local data with the seed archive?</p><div className="actions"><button onClick={()=>{update(()=>seedData());setReset(false);setNotice('Seed data restored.')}}>Confirm Reset</button><button onClick={()=>setReset(false)}>Cancel</button></div></div>}
        <p aria-live="polite">{notice}</p></Panel>
      <Panel title="Calibration Trace" code="TRACE.07"><Wave/></Panel>
    </div>
  </div>
}

