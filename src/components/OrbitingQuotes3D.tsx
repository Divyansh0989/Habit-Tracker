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
      <span>{quote}</span>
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
    return {
      baseAngle: i * Math.PI * 2 / HERO_QUOTES.length,
      radius: 2.7 + (i % 3) * 0.24,
      tilt: -0.2 + (i % 5) * 0.1,
      yOffset: Math.sin(i * 2.399) * 0.55,
      phase: i * 2.399,
      verticalAmplitude: 0.24 + (i % 3) * 0.04,
    }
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
    let nearStage = window.scrollY < window.innerHeight * 0.4
    const onScroll = () => {
      const near = window.scrollY < window.innerHeight * 0.4
      if (near && !nearStage) measure()
      nearStage = near
    }
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', onScroll, { passive:true })
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', onScroll)
    }
  }, [gl, invalidate, nodes])

  useFrame(({ clock }) => {
    const l = layout.current
    const elapsed = reduced ? 0 : clock.elapsedTime
    const orbitSpeed = 0.12
    const phaseFade = THREE.MathUtils.clamp((scroll.current - 0.24) / 0.12, 0, 1)
    const fade = 1 - phaseFade * phaseFade * (3 - 2 * phaseFade)
    for (let i = 0; i < shell.length; i++) {
      const orbit = shell[i], q = projected[i], size = l.sizes[i]
      if (!size) continue
      const theta = orbit.baseAngle + elapsed * orbitSpeed
      const x = orbit.radius * Math.cos(theta) * Math.cos(orbit.tilt)
      const z = orbit.radius * Math.sin(theta)
      const y = 1.12 + orbit.yOffset + Math.sin(theta * 0.5 + orbit.phase) * orbit.verticalAmplitude
      const behind = z < 0
      const headMinY = 2.42, headMaxY = 3.18
      const inHeadHeight = y > headMinY && y < headMaxY
      const inFrontOfFace = z > 0 && Math.abs(x) < 0.45 && inHeadHeight
      const acrossFace = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.2, 0.45)
      const enteringHead = THREE.MathUtils.smoothstep(y, headMinY, headMinY + 0.14)
        * (1 - THREE.MathUtils.smoothstep(y, headMaxY - 0.14, headMaxY))
      const faceOpacity = inFrontOfFace ? 1 - acrossFace * enteringHead : 1
      q.scale = behind ? 0.88 : 1
      q.opacity = (behind ? 0.64 : 1) * faceOpacity * fade
      q.z = z
      point.set(x, y, z).project(camera)
      const halfW = size.w * q.scale / 2, halfH = size.h * q.scale / 2
      q.x = softBound(l.left + (point.x + 1) * l.width / 2, halfW + 8, l.viewWidth - halfW - 8)
      q.y = softBound(l.top + (1 - point.y) * l.height / 2, halfH + 46, l.viewHeight - halfH - 12)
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
