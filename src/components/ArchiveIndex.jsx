import React,{useEffect,useRef,useState} from 'react'
import {modules} from './Instrument'
export function ArchiveIndex({go}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState('')
  const dialog=useRef(null)
  useEffect(()=>{
    const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(v=>!v)}}
    window.addEventListener('keydown',key)
    return()=>window.removeEventListener('keydown',key)
  },[])
  useEffect(()=>{const d=dialog.current;if(open&&!d.open)d.showModal();else if(!open&&d.open)d.close()},[open])
  const matches=modules.filter(([,name])=>name.toLowerCase().includes(query.trim().toLowerCase()))
  const close=()=>{setOpen(false);setQuery('')}
  return <>
    <button className="index-trigger" onClick={()=>setOpen(true)} aria-haspopup="dialog">Find module <kbd>⌘ / Ctrl K</kbd></button>
    <dialog ref={dialog} className="archive-index" onClose={close} onCancel={close} aria-labelledby="index-title">
      <header><h2 id="index-title">Archive Index</h2><button onClick={close}>Close</button></header>
      <label>Search modules<input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Module name…"/></label>
      <nav aria-label="Search results">{matches.length?matches.map(([path,name])=><button key={path} onClick={()=>{close();go(path)}}>{String(modules.findIndex(m=>m[0]===path)+1).padStart(2,'0')} / {name} <span>→</span></button>):<p>No matching modules.</p>}</nav>
    </dialog>
  </>
}
