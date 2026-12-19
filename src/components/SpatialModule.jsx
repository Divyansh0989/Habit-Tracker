import React, { useRef } from 'react'

export function scrollToModuleDeck() {
  requestAnimationFrame(() => document.getElementById('module-deck')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  }))
}
export function scrollToModuleEditor() {
  requestAnimationFrame(() => document.querySelector('.module-editor')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'center',
  }))
}
export function SpatialModule({ wordmark, subtitle, stage, chips, children }) {
  const deck = useRef(null)
  return <div className="spatial-module">
    <section className="module-hero" aria-label={wordmark + ' spatial stage'}>
      <div className="module-wordmark" aria-hidden="true">{wordmark}</div>
      <div className="module-stage">{stage}</div>
      <svg className="module-tethers" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
        <path d="M155 145 H230 L370 225 M155 405 H235 L375 355 M845 145 H770 L630 225 M845 405 H765 L625 355"/>
        {[[370,225],[375,355],[630,225],[625,355]].map(([x,y])=><circle key={x+':'+y} cx={x} cy={y} r="2.5"/>)}
      </svg>
      <div className="module-chips">{chips.map((chip,i)=><div className={'module-chip module-chip-'+i} key={chip.label}>
        <button onClick={chip.action||scrollToModuleDeck}><small>{chip.label}</small><strong className={/^(?:[0-9—]|LOG_)/.test(chip.value)?'module-value-mono':''}>{chip.value}</strong>{chip.detail&&<span>{chip.detail}</span>}</button>
      </div>)}</div>
      <button className="module-deck-link" onClick={scrollToModuleDeck}>↓ {subtitle}</button>
    </section>
    <section className="module-workspace" id="module-deck" ref={deck}>
      <div className="lower-deck-heading"><h2>{subtitle}</h2><button onClick={()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}>↑ Back to Stage</button></div>
      {children}
    </section>
  </div>
}
