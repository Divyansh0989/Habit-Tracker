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

// Compress only the edges of the projection to keep labels inside the viewport.
function softBound(value: number, min: number, max: number) {
  const margin = Math.min(48, Math.max(0, (max - min) * 0.12))
  if (max <= min) return min
  if (value < min + margin) return min + margin + margin * Math.tanh((value - min - margin) / margin)
  if (value > max - margin) return max - margin + margin * Math.tanh((value - max + margin) / margin)
  return value
}

export function OrbitingQuotes3D({ nodes, mobileNodes, reduced, scroll }: {
  nodes: QuoteRefs
  mobileNodes: QuoteRefs
  reduced: boolean
  scroll: React.RefObject<number>
}) {
  const { camera, gl, invalidate } = useThree()
  const point = useMemo(() => new THREE.Vector3(), [])
  const shell = useMemo(() => HERO_QUOTES.map((_, i) => {
    const y = 1 - 2 * (i + 0.5) / HERO_QUOTES.length
    const r = Math.sqrt(1 - y * y)
    const angle = i * Math.PI * (3 - Math.sqrt(5))
    return { x: Math.cos(angle) * r * 3.8, y: y * 2.3, z: Math.sin(angle) * r * 3 }
  }), [])
  const projected = useMemo(() => HERO_QUOTES.map(() => ({ x: 0, y: 0, z: 0, scale: 1, opacity: 1 })), [])
  const layout = useRef({ left: 0, top: 0, width: 1, height: 1, viewWidth: 1, viewHeight: 1,
    sizes: [] as { w: number; h: number }[] })
  useLayoutEffect(() => {
    const overlay = nodes.current[0]?.parentElement
    if (!overlay) return
    const measure = () => {
      const bounds = overlay.getBoundingClientRect()
      const canvas = gl.domElement.getBoundingClientRect()
      layout.current = {
        left: canvas.left - bounds.left, top: canvas.top - bounds.top,
        width: canvas.width, height: canvas.height, viewWidth: bounds.width, viewHeight: bounds.height,
        sizes: nodes.current.map(node => ({ w: node?.offsetWidth ?? 0, h: node?.offsetHeight ?? 0 })),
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
    const l = layout.current
    const angle = reduced ? 0 : clock.elapsedTime * 0.055
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const tiltCos = Math.cos(0.14), tiltSin = Math.sin(0.14)
    const fade = THREE.MathUtils.clamp((1 - scroll.current) / 0.15, 0, 1)
    for (let i = 0; i < shell.length; i++) {
      const p = shell[i], q = projected[i], size = l.sizes[i]
      if (!size) continue
      const x = p.x * cos + p.z * sin
      const z = -p.x * sin + p.z * cos
      const y = p.y * tiltCos - z * tiltSin + 0.72
      const worldZ = p.y * tiltSin + z * tiltCos
      const t = worldZ > 0.25 ? THREE.MathUtils.clamp((Math.abs(x) - 0.95) / 0.7, 0, 1) : 1
      const occlusion = t * t * (3 - 2 * t)
      const depth = THREE.MathUtils.clamp((worldZ + 3.2) / 6.4, 0, 1)
      q.scale = 0.78 + depth * 0.28
      q.opacity = (0.42 + depth * 0.54) * occlusion * fade
      q.z = worldZ
      point.set(x, y, worldZ).project(camera)
      const halfW = size.w * q.scale / 2, halfH = size.h * q.scale / 2
      q.x = softBound(l.left + (point.x + 1) * l.width / 2, halfW + 8, l.viewWidth - halfW - 8)
      q.y = softBound(l.top + (1 - point.y) * l.height / 2, halfH + 46, l.viewHeight - halfH - 12)
    }
    // Separate projected labels vertically when their screen rectangles intersect.
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < projected.length; i++) for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i], b = projected[j], sa = l.sizes[i], sb = l.sizes[j]
        if (!sa || !sb) continue
        const dx = (sa.w * a.scale + sb.w * b.scale) / 2 + 5
        const dy = (sa.h * a.scale + sb.h * b.scale) / 2 + 5
        if (Math.abs(a.x - b.x) >= dx || Math.abs(a.y - b.y) >= dy) continue
        const push = (dy - Math.abs(a.y - b.y)) / 2 * (a.y <= b.y ? 1 : -1)
        a.y = Math.max(sa.h * a.scale / 2 + 46, a.y - push)
        b.y = Math.min(l.viewHeight - sb.h * b.scale / 2 - 12, b.y + push)
      }
    }
    for (let i = 0; i < projected.length; i++) {
      const node = nodes.current[i], q = projected[i], size = l.sizes[i]
      if (!node || !size) continue
      node.style.transform = 'translate3d(' + (q.x - size.w / 2) + 'px,' + (q.y - size.h / 2) + 'px,0) scale(' + q.scale + ')'
      node.style.opacity = String(q.opacity)
    }
  })
  return null
}
