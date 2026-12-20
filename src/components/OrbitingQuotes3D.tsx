import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import '../styles/quotes.css'

export const HERO_QUOTES = [
  'The Pain makes us who we are.',
  'This life is not an easy one.',
  "If anyone's destined for greatness, it's you.",
  'We have to be greater than what we suffer.',
  'Hold on to hope. Keep it Alive.',
  'Even if we fail, what better way is there to live?',
  'Come on, Peter. Come on, Spider-Man.',
  'And I wanted you to be better.',
  'With great power, there must also come great responsibility',
]

type QuoteRefs = React.RefObject<(HTMLDivElement | null)[]>

export function QuoteOverlay({ nodes, mobileNodes }: { nodes: QuoteRefs; mobileNodes: QuoteRefs }) {
  return <div className="quote-overlay" aria-label="Spider-Man quotes">
    {HERO_QUOTES.map((quote, i) => <div key={quote}
      ref={el => { nodes.current[i] = el }} className={'orbit-quote' + (i === 8 ? ' quote-emphasis' : '')}>
      <i aria-hidden="true"/><span>{quote}</span>
    </div>)}
    <div className="mobile-quotes" aria-hidden="true">
      {HERO_QUOTES.map((quote, i) => <div key={quote} ref={el => { mobileNodes.current[i] = el }}>{quote}</div>)}
    </div>
  </div>
}

type Rect = { left: number; top: number; right: number; bottom: number }
const clearance = (a: Rect, b: Rect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)

export function OrbitingQuotes3D({ nodes, mobileNodes, reduced, scroll }: {
  nodes: QuoteRefs
  mobileNodes: QuoteRefs
  reduced: boolean
  scroll: React.RefObject<number>
}) {
  const { camera, gl, invalidate } = useThree()
  const point = useMemo(() => new THREE.Vector3(), [])
  const layout = useRef({ left: 0, top: 0, width: 1, height: 1, blocked: [] as Rect[], sizes: [] as { w: number; h: number }[], mobile: false })
  const rect = useRef<Rect>({ left: 0, right: 0, top: 0, bottom: 0 })
  const heroRect = useRef<Rect>({ left: 0, right: 0, top: 0, bottom: 0 })
  useLayoutEffect(() => {
    const overlay = nodes.current[0]?.parentElement
    const hero = overlay?.closest('.spatial-deck')
    if (!overlay || !hero) return
    const measure = () => {
      const bounds = overlay.getBoundingClientRect()
      const canvas = gl.domElement.getBoundingClientRect()
      const relative = (r: DOMRect): Rect => ({
        left: r.left - bounds.left, right: r.right - bounds.left,
        top: r.top - bounds.top, bottom: r.bottom - bounds.top,
      })
      const blocked = Array.from(hero.querySelectorAll('.telemetry-chip,.stage-title,.deck-dock,.memory-shard,.audio-pill'))
        .map(el => relative(el.getBoundingClientRect()))
      layout.current = {
        left: canvas.left - bounds.left, top: canvas.top - bounds.top,
        width: canvas.width, height: canvas.height, blocked,
        sizes: nodes.current.map(node => ({ w: node?.offsetWidth ?? 0, h: node?.offsetHeight ?? 0 })),
        mobile: window.matchMedia('(max-width: 767px)').matches,
      }
      invalidate()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(overlay)
    observer.observe(gl.domElement)
    nodes.current.forEach(node => { if (node) observer.observe(node) })
    window.addEventListener('resize', measure)
    measure()
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [gl, invalidate, nodes])

  useFrame(({ clock }) => {
    const { left, top, width, height, blocked, sizes, mobile } = layout.current
    const time = reduced ? 0 : clock.elapsedTime
    const fade = Math.max(0, Math.min(1, (1 - scroll.current) / 0.15))
    if (mobile) {
      const phase = time % 6
      const active = Math.floor(time / 6) % HERO_QUOTES.length
      const alpha = reduced ? 1 : Math.min(1, phase / 1.2, (6 - phase) / 1.2)
      mobileNodes.current.forEach((node, i) => {
        if (node) node.style.opacity = String(i === active ? alpha * fade : 0)
      })
      return
    }
    // Project a depth-varying shell into the stage overlay. Compress the horizontal
    // projection to leave room for the perimeter instruments.
    for (let i = 0; i < HERO_QUOTES.length; i++) {
      const node = nodes.current[i]
      if (!node) continue
      const theta = i * Math.PI * 2 / 9 + time * 0.055
      const radius = 3.2 + (i % 3) * 0.7
      const z = Math.cos(theta) * radius * 0.6 - 0.45
      point.set(Math.sin(theta) * radius, -1.6 + ((i * 4) % 9) / 8 * 3.9 + Math.sin(time * 0.7 + i) * (reduced ? 0 : 0.07), z).project(camera)
      const x = left + width / 2 + point.x * width / 2 * 0.72
      const y = top + (1 - point.y) * height / 2
      const halfW = (sizes[i]?.w ?? 0) / 2
      const halfH = (sizes[i]?.h ?? 0) / 2
      const bounds = rect.current
      bounds.left = x - halfW; bounds.right = x + halfW
      bounds.top = y - halfH; bounds.bottom = y + halfH
      const center = left + width / 2
      const heroHalf = width * 0.16
      const hero = heroRect.current
      hero.left = center - heroHalf; hero.right = center + heroHalf
      hero.top = top + height * 0.04; hero.bottom = top + height * 0.94
      let room = Math.min(bounds.left - 12, left * 2 + width - 12 - bounds.right,
        bounds.top - 48, top + height - 36 - bounds.bottom, clearance(bounds, hero) - 8)
      for (const box of blocked) room = Math.min(room, clearance(bounds, box) - 8)
      const clear = Math.max(0, Math.min(1, room / 24))
      const life = (time + i * 1.7) % 15
      const envelope = reduced ? 0.8 : Math.max(0, Math.min(1, life / 2.4, (15 - life) / 3))
      const depth = z < -0.5 ? Math.max(0.45, 1 + (z + 0.5) * 0.13) : 1
      node.style.transform = 'translate3d(' + (x - halfW) + 'px,' + (y - halfH) + 'px,0) scale(' + (z < -0.5 ? 0.9 : 1) + ')'
      node.style.opacity = String(0.92 * envelope * depth * fade * clear)
    }
  })
  return null
}
