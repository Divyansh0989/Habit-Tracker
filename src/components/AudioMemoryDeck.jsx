import React, { useEffect, useRef, useState } from 'react'
import available from 'virtual:music-inventory'
import { musicTracks } from '../data/musicTracks'


const time = seconds => {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const moods = ['CINEMATIC', 'SYNTH', 'RAIN', 'AMBIENT', 'HEROIC']
const connectorPaths = [
  'M1220 155 C1090 230 1015 440 892 654',
  'M1220 380 C1090 430 1000 550 905 674',
  'M220 342 C350 395 440 520 535 670',
  'M220 525 C350 565 430 635 525 690',
  'M1220 586 C1100 605 1010 660 915 694',
]

export function AudioMemoryDeck({ nodes, hovered }) {
  const root = useRef(null)
  const audio = useRef(null)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(0.7)
  const [failed, setFailed] = useState(false)
  const track = musicTracks[index]
  const ready = available.includes(track.filePath) && !failed
  const pendingPlay = useRef(false)
  const publishPlayback = (isPlaying, trackIndex = index) => {
    window.dispatchEvent(new CustomEvent('chronos:memory-play-state', { detail: { playing: isPlaying, trackIndex } }))
  }
  useEffect(() => {
    const el = audio.current
    if (!el) return
    el.volume = volume
  }, [volume])
  useEffect(() => {
    const el = audio.current
    if (!el || !ready || !pendingPlay.current) return
    pendingPlay.current = false
    el.play().catch(() => setPlaying(false))
  }, [index, ready])
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const move = e => {
      if (media.matches || !root.current) return
      root.current.style.setProperty('--parallax-x', String(e.clientX / innerWidth * 2 - 1))
      root.current.style.setProperty('--parallax-y', String(e.clientY / innerHeight * 2 - 1))
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])
  const select = (next, autoplay = false) => {
    const n = (next + musicTracks.length) % musicTracks.length
    window.dispatchEvent(new CustomEvent('chronos:memory-select', { detail: n }))
    if (n === index) {
      if (autoplay && ready) audio.current?.play().catch(() => setPlaying(false))
      return
    }
    audio.current?.pause()
    pendingPlay.current = autoplay
    setPlaying(false); setPosition(0); setDuration(0); setFailed(false); setIndex(n)
  }
  const toggle = () => {
    const el = audio.current
    if (!el || !ready) return
    if (el.paused) el.play().catch(() => setPlaying(false))
    else el.pause()
  }
  return <div ref={root} className="music-orbit-overlay" aria-label="Music and memories" aria-hidden="true" inert style={{ opacity:0, visibility:'hidden', pointerEvents:'none' }}>
    <svg className="music-web-links" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
      {connectorPaths.map((path, i) => <path key={path} d={path} className={index===i?(playing?'music-link-active':'music-link-selected'):''} />)}
      {playing && <circle r="3" className="music-link-pulse"><animateMotion dur="1.45s" repeatCount="indefinite" path={connectorPaths[index]} /></circle>}
    </svg>
    <div className="music-orbit-cards">
      {musicTracks.map((t,i)=><button key={t.id} ref={el=>{nodes.current[i]=el}} className={'music-orbit-card'+(i===index?' music-orbit-card--active':'')+(i===index&&playing?' music-orbit-card--playing':'')}
        aria-pressed={i===index} onPointerEnter={()=>{hovered.current=true}} onPointerLeave={()=>{hovered.current=false}}
        onFocus={()=>{hovered.current=true}} onBlur={()=>{hovered.current=false}} onClick={()=>select(i,true)}>
        <span className="shard-index">{String(i+1).padStart(2,'0')} <span className={'shard-wave'+(i===index?' active':'')+(i===index&&playing?' playing':'')} aria-hidden="true"><i/><i/><i/><i/></span></span>
        <strong>{t.title}</strong><small>{t.subtitle}</small>
        <span className="shard-meta"><b>{moods[i]}</b><em>{i===index&&duration>0?time(duration):t.duration>0?time(t.duration):'--:--'}</em></span>
        <span className="shard-play-badge">{i===index&&playing?'◉ LIVE':'▶ PLAY'}</span>
        <span className="shard-progress"><i style={{width:`${i===index&&duration?Math.min(100,position/duration*100):0}%`}} /></span>
      </button>)}
    </div>
    <section className="audio-pill" aria-label="Audio controls">
      {ready && <audio key={track.id} ref={audio} src={track.filePath} preload="metadata"
        onLoadedMetadata={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)}
        onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)}
        onPlay={()=>{setPlaying(true);publishPlayback(true)}} onPause={()=>{setPlaying(false);publishPlayback(false)}}
        onEnded={()=>{setPlaying(false);publishPlayback(false);setPosition(0)}} onError={()=>{setFailed(true);setPlaying(false);publishPlayback(false)}} />}
      <div className="pill-track"><span className={'equalizer'+(playing?' playing':'')} aria-hidden="true"><i/><i/><i/><i/></span><strong>{track.title}</strong></div>
      <div className="pill-controls"><button aria-label="Previous track" onClick={()=>select(index-1,playing)}>‹</button>
        <button className="pill-play" aria-label={playing?'Pause':'Play'} disabled={!ready} onClick={toggle}>{playing?'Ⅱ':'▶'}</button>
        <button aria-label="Next track" onClick={()=>select(index+1,playing)}>›</button>
        <button aria-label={volume?'Mute':'Unmute'} onClick={()=>setVolume(v=>v?0:0.7)}>{volume?'◖))':'Muted'}</button>
      </div>
      <div className="pill-timeline"><input aria-label="Playback position" type="range" min="0" max={duration||1} step=".1" value={Math.min(position,duration||1)} disabled={!ready||!duration}
        onChange={e=>{if(audio.current){audio.current.currentTime=+e.target.value;setPosition(+e.target.value)}}}/>
        <span>{time(position)} / {time(duration)}</span></div>
      <label className="pill-volume">Volume <input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(+e.target.value)}/></label>
      {!ready && <small className="pill-missing">● awaiting {track.filePath}</small>}
    </section>
  </div>
}
