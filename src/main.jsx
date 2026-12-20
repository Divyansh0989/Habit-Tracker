import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {modules} from './components/Instrument'
import {ArchiveIndex} from './components/ArchiveIndex'
import {loadData,storageKey,blankData} from './data/seed'
import {Command} from './screens/Command'
import {Reading} from './screens/Reading'
import {Diary} from './screens/Diary'
import {Vault} from './screens/Vault'
import {Settings} from './screens/Settings'
import './styles/app.css'
function Clock(){
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(t)},[])
  return <span>SYS.TIME {now.toISOString().slice(11,19)} UTC</span>
}
const isolated=location.pathname==='/verify.html'
const memory=new Map()
const storage=isolated?{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))}:globalThis.localStorage
const currentRoute=()=>isolated?(new URLSearchParams(location.search).get('route')||'/'):location.pathname
function App(){
  const [data,setData]=useState(()=>isolated&&new URLSearchParams(location.search).get('blank')==='1'?blankData():loadData(storage)),[route,setRoute]=useState(currentRoute)
  const now=new Date()
  useEffect(()=>{try{storage.setItem(storageKey,JSON.stringify(data))}catch{}},[data])
  useEffect(()=>{const pop=()=>setRoute(currentRoute());window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop)},[])
  const update=fn=>setData(old=>{const copy=structuredClone(old);const result=fn(copy);return result&&typeof result==='object'&&!Array.isArray(result)?result:copy})
  const go=path=>{
    if(path===route)return
    const change=()=>{history.pushState({},'',isolated?'/verify.html?route='+encodeURIComponent(path):path);flushSync(()=>setRoute(path));window.scrollTo(0,0)}
    if(document.startViewTransition&&data.settings.animations&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(change)
    else change()
  }
  const navigateRef=React.useRef(go)
  navigateRef.current=go
  useEffect(()=>{
    const shortcut=e=>{
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
        e.target.closest?.('input,textarea,select,[contenteditable]'))return
      const i=Number(e.key)-1
      if(/^[1-5]$/.test(e.key)){e.preventDefault();navigateRef.current(modules[i][0])}
    }
    window.addEventListener('keydown',shortcut)
    return()=>window.removeEventListener('keydown',shortcut)
  },[])
  const index=Math.max(0,modules.findIndex(m=>m[0]===route))
  const Screen=[Command,Reading,Diary,Vault,Settings][index]
  return <div className={'app '+data.settings.theme.toLowerCase().replace(' ','-')+(data.settings.compact?' compact':'')+(data.settings.animations?'':' still')} style={{'--grid-opacity':data.settings.grid/100,'--gain':data.settings.glow/100}}>
    <a className="skip" href="#main">Skip to content</a>
    <header className="status"><b>THE ARCHIVE <span>// CHRONOS ATLAS v1.0</span></b><Clock/><span>ACTIVE_MODULE: {modules[index][1].toUpperCase()}</span><span className="operational">● {data.mode==='demo'?'DEMO DATA':'OPERATIONAL'}</span></header>
    <div className="navigation-strip"><nav className="module-nav" aria-label="Modules">{modules.map(([path,name],i)=><a key={path} href={path} aria-current={index===i?'page':undefined} onClick={e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();go(path)}}}><small>0{i+1}</small> {name}</a>)}</nav><ArchiveIndex go={go}/></div>
    <main id="main"><div className="page-heading"><div><div className="eyebrow">CHRONOS ATLAS / MODULE 0{index+1}</div><h1>{modules[index][1]}</h1></div><div className="heading-date">{now.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase()}<br/>LOCAL ARCHIVE / ONLINE</div></div>
      <Screen key={route} data={data} update={update} route={modules[index][0]} go={go}/>
    </main><footer>THE ARCHIVE <span>LOCAL STORAGE · CHRONOS ATLAS</span></footer>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>)
