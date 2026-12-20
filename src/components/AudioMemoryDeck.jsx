import React, { useEffect, useRef, useState } from 'react'
import available from 'virtual:music-inventory'
import { musicTracks } from '../data/musicTracks'

const time = seconds => {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export function AudioMemoryDeck() {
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
  const select = (next, autoplay = false) => {
    const n = (next + musicTracks.length) % musicTracks.length
    if (n === index) return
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
  return <div className="beat-audio" aria-label="Music and memories">
    <section className="audio-panel audio-player" aria-label="Audio deck">
      <div className="audio-eyebrow">AUDIO DECK <span className={'equalizer' + (playing ? ' playing' : '')} aria-hidden="true"><i/><i/><i/><i/></span></div>
      <small>NOW PLAYING</small><h2>{track.title}</h2>
      <p>{track.subtitle}</p>
      {ready ? <audio key={track.id} ref={audio} src={track.filePath} preload="metadata"
        onLoadedMetadata={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:track.duration)}
        onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)}
        onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}
        onEnded={()=>{setPlaying(false);setPosition(0)}} onError={()=>{setFailed(true);setPlaying(false)}} /> : null}
      {!ready && <span className="audio-badge">Drop MP3 in public/music/</span>}
      <input aria-label="Playback position" type="range" min="0" max={duration || 1} step=".1" value={Math.min(position,duration || 1)} disabled={!ready || !duration}
        onChange={e=>{if(audio.current){audio.current.currentTime=+e.target.value;setPosition(+e.target.value)}}}/>
      <div className="audio-time"><span>{time(position)}</span><span>{time(duration)}</span></div>
      <div className="audio-controls"><button aria-label="Previous track" onClick={()=>select(index-1,playing)}>◀</button>
        <button disabled={!ready} onClick={toggle}>{playing?'Pause':'Play'}</button>
        <button aria-label="Next track" onClick={()=>select(index+1,playing)}>▶</button>
        <button onClick={()=>setVolume(v=>v?0:0.7)} aria-label={volume?'Mute':'Unmute'}>{volume?'Mute':'Unmute'}</button></div>
      <label className="audio-volume">Volume <input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(+e.target.value)}/></label>
    </section>
    <section className="audio-panel memory-list" aria-label="Spider-Man memories">
      <div className="audio-eyebrow">SPIDER-MAN MEMORIES</div>
      {musicTracks.map((t,i)=><button key={t.id} aria-pressed={i===index} onClick={()=>select(i,true)}>
        <span>{String(i+1).padStart(2,'0')}</span><div><strong>{t.title}</strong><small>{t.subtitle}</small></div>
      </button>)}
    </section>
  </div>
}
