import React,{useRef,useState,useEffect} from 'react'
export const point = (r,a,c=200) => [c+r*Math.sin(a*Math.PI/180),c-r*Math.cos(a*Math.PI/180)]
export function Count({value}) {
  const [shown,setShown]=useState(value),previous=useRef(value)
  useEffect(()=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){previous.current=value;setShown(value);return}
    const start=previous.current, time=performance.now();let frame
    const step=now=>{const t=Math.min(1,(now-time)/400),n=start+(value-start)*(1-(1-t)**3);previous.current=n;setShown(n);if(t<1)frame=requestAnimationFrame(step)}
    frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame)
  },[value])
  return Math.round(shown)
}
export function arc(r,start,end,c=200) {
  const a=point(r,start,c), b=point(r,end,c)
  return 'M '+a.join(' ')+' A '+r+' '+r+' 0 '+(end-start>180?1:0)+' 1 '+b.join(' ')
}
export function Panel({title,code,action,children,className=''}) {
  return <section className={'panel '+className}><header className="panel-head"><h2>{title}</h2><span>{code}</span></header><div className="panel-body">{children}</div>{action}</section>
}
export function Wave({values=[],secondary=true}) {
  const max=Math.max(1,...values)
  const line=base=>values.length?values.map((v,i)=>(i?'L':'M')+(values.length===1?150:i*300/(values.length-1)).toFixed(1)+' '+(base-v/max*16).toFixed(1)).join(' '):''
  return <svg className="wave" viewBox="0 0 300 96" role="img" aria-label={values.length?'Recorded values: '+values.join(', '):'No recorded values'}><defs><pattern id="wavegrid" width="25" height="16" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 16" fill="none" stroke="currentColor" opacity=".22"/></pattern></defs><rect width="300" height="96" fill="url(#wavegrid)"/>{values.length>0?<><path d={line(42)} className="cyan-line"/>{values.length===1&&<circle cx="150" cy={26} r="3" fill="var(--cyan)"/>}</>:<text x="150" y="50" textAnchor="middle" className="svg-muted">NO RECORDS</text>}</svg>
}
export function Gauge({value=0,label,sub}) {
  return <svg viewBox="0 0 220 125" className="gauge" role="img" aria-label={label}>
    {[0,1,2,3].map((v)=><g key={v}><path d={arc(98-v*11,270,449,110)} transform="translate(0 0)" className="gauge-track"/><path d={arc(98-v*11,270,270+Math.max(.01,Math.min(100,value))*1.79,110)} className={v<2?'cyan-line':'amber-line'} strokeWidth="5"/></g>)}
    <text x="110" y="92" textAnchor="middle" className="gauge-value">{label}</text><text x="110" y="109" textAnchor="middle" className="svg-muted">{sub}</text>
  </svg>
}
export const modules=[['/','Command Centre'],['/reading','Reading Room'],['/daily','Daily Log'],['/balance','Balance & Year'],['/focus','2027 Focus'],['/schedule','Schedule']]
export function Switcher({route,onNavigate}) {
  const active=Math.max(0,modules.findIndex(m=>m[0]===route))
  return <g className="switcher">
    {modules.map(([path,name],i)=>{
      const sector=360/modules.length
      const start=i*sector+2,end=(i+1)*sector-2, mid=(start+end)/2
      const p=point(49,mid)
      return <a key={path} href={path} onClick={e=>{e.preventDefault();onNavigate(path)}} aria-label={name} className={active===i?'selected':''}>
        <path d={arc(61,start,end)} className="switch-track"/>
        <circle cx={p[0]} cy={p[1]} r="4" className="switch-dot"/>
        <text x={point(72,mid)[0]} y={point(72,mid)[1]} textAnchor="middle" className="switch-label">{['CMD','READ','LOG','YEAR','FOCUS','SCHED'][i]}</text>
        <title>{name}</title>
      </a>
    })}
    <circle cx="200" cy="200" r="40" className="center-ring"/>
    <path d="M190 200h20 M200 190v20" className="cross"/>
    <text x="200" y="184" textAnchor="middle" className="svg-muted">ATLAS</text>
  </g>
}
export function Orbit({route,onNavigate,rings=[],onWedge,mode='habits',children,dayCount=31}) {
  const ref=useRef(null), frame=useRef(0), target=useRef([0,0]), current=useRef([0,0])
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
  const tilt=(x,y)=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||innerWidth<1024)return
    target.current=[x,y]
    if(frame.current)return
    const step=()=>{const c=current.current,t=target.current;c[0]+=(t[0]-c[0])*.12;c[1]+=(t[1]-c[1])*.12
      if(ref.current)ref.current.style.transform='rotateX('+c[0]+'deg) rotateY('+c[1]+'deg)'
      if(Math.abs(t[0]-c[0])+Math.abs(t[1]-c[1])>.02)frame.current=requestAnimationFrame(step);else frame.current=0
    };frame.current=requestAnimationFrame(step)
  }
  const ticks=Array.from({length:120},(_,i)=>{
    const a=point(i%5===0?190:194,i*3),b=point(198,i*3)
    return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="tick"/>
  })
  return <svg ref={ref} className="orbit" viewBox="0 0 400 400" onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();tilt((.5-(e.clientY-b.top)/b.height)*12,((e.clientX-b.left)/b.width-.5)*12)}} onPointerLeave={()=>tilt(0,0)} aria-label={mode==='habits'?'Monthly habit matrix':'Orbital visualization'}>
    {[74,91,108,125,142,159,176,188].map(r=><circle key={r} cx="200" cy="200" r={r} className="orbit-guide"/>)}
    {ticks}
    {mode==='habits'&&<g className="radar-sweep" aria-hidden="true"><path d="M200 120 V5" className="sweep-line"/></g>}
    {[0,45,90,135,180,225,270,315].map(a=>{
      const p=point(181,a),q=point(77,a),b=point(177,a)
      return <g key={a}><line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className="radial-guide"/><text x={b[0]} y={b[1]} textAnchor="middle" dominantBaseline="middle" className="svg-muted">{a}°</text></g>
    })}
    {rings.map((ring,j)=>{
      const r=83+j*Math.min(18,76/Math.max(1,rings.length-1))
      return <g key={ring.id} className="orbit-layer" style={{'--layer':j,'--delay':j*40+'ms'}}><circle cx="200" cy="200" r={r} className="ring-track"/>
        {mode==='habits'?Array.from({length:dayCount},(_,i)=>{
          const status=ring.days?.[i+1]||''
          return <path key={i} d={arc(r,i*360/dayCount+1,(i+1)*360/dayCount-1)} className={'wedge '+(status==='Completed'?(j%2?'cyan':'amber'):status==='Partial'?'partial':'')} onClick={()=>onWedge?.(ring.id,i+1)} tabIndex={0} role="button" aria-label={ring.name+' day '+(i+1)+' '+(status||'Unrecorded')} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onWedge?.(ring.id,i+1)}}}><title>{ring.name} · {i+1} · {status||'Unrecorded'}</title></path>
        }):<path d={arc(r,0,Math.max(.01,ring.progress*3.59))} className={'wedge '+(j%2?'cyan':'amber')}/>}
      </g>
    })}
    {children}
    <Switcher route={route} onNavigate={onNavigate}/>
  </svg>
}
export function Nodes({selected,onSelect}) {
  const days=['MON','TUE','WED','THU','FRI','SAT','SUN']
  const coords=days.map((_,i)=>point(51,i*360/7,65))
  return <svg viewBox="0 0 130 130" className="nodes" aria-label="Weekly schedule">
    <polygon points={coords.map(p=>p.join(',')).join(' ')} className="node-poly"/>
    {coords.map(([x,y],i)=><g key={i} role="button" tabIndex="0" aria-label={days[i]} onClick={()=>onSelect(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')onSelect(i)}}>
      <circle cx={x} cy={y} r="10" fill="transparent"/><circle cx={x} cy={y} r="4" className={selected===i?'node-active':'node-dot'}/><text x={x} y={y+(y<65?-8:12)} textAnchor="middle" className="svg-muted">{days[i]}</text>
    </g>)}
    <text x="65" y="68" textAnchor="middle" className="svg-muted">WEEK</text>
  </svg>
}
export function Heatmap({records={},month,onSelect}) {
  return <div className="heatmap">{['Sleep','Nutrition','Energy','Activity'].map((name,j)=><div className="heat-row" key={name}><span>{name}</span><div className="heat-cells">{Array.from({length:31},(_,i)=>{
    const date=month+'-'+String(i+1).padStart(2,'0'),level=records[date]?.[name]??0
    return <button key={i} title={date+' '+name+' '+level} aria-label={date+' '+name+' '+level} onClick={()=>onSelect?.(date)} style={{opacity:.2+level*.26,background:j%2?'var(--amber)':'var(--cyan)'}}/>
  })}</div></div>)}</div>
}
