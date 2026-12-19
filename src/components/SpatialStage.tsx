import React, { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'

export type StageMotion = {
  scroll: React.RefObject<number>
  pointer: React.RefObject<{ x: number; y: number; drag: number }>
  reduced: boolean
}

function Motion({ scroll, reduced, canvas }: StageMotion & { canvas: React.RefObject<HTMLDivElement | null> }) {
  const target = useRef(0)
  const { camera, invalidate, size } = useThree()
  const distance = Math.max(6.5, 7.5 / Math.max(0.5, size.width / Math.max(1, size.height)))
  useEffect(() => {
    camera.position.set(0, 2.1, distance)
    camera.lookAt(0, 0, 0)
    if (reduced) {
      scroll.current = 0
      if (canvas.current) canvas.current.style.opacity = '1'
    }
    invalidate()
  }, [camera, distance, reduced, scroll, canvas, invalidate])
  useEffect(() => {
    const update = () => {
      const next = Math.max(0, Math.min(1, window.scrollY / Math.max(window.innerHeight, 1)))
      if (next !== target.current) { target.current = next; invalidate() }
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [invalidate])
  useFrame((_, delta) => {
    if (reduced) return
    const p = scroll.current + (target.current - scroll.current) * (1 - Math.pow(0.92, Math.min(delta, 0.1) * 60))
    scroll.current = Math.abs(p - target.current) < 0.0001 ? target.current : p
    camera.position.set(0, 2.1 + scroll.current * 0.45, distance + scroll.current * 2)
    camera.lookAt(0, 0, 0)
    if (canvas.current) canvas.current.style.opacity = String(1 - 0.9 * scroll.current)
    if (scroll.current !== target.current) invalidate()
  }, -2)
  return null
}

export function SpatialStage({ children }: { children: (motion: StageMotion) => React.ReactNode }) {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [paused, setPaused] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const pointer = useRef({ x: 0, y: 0, drag: 0 })
  const dragging = useRef<{ x: number } | null>(null)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => { setReduced(media.matches); if (media.matches) scroll.current = 0 }
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!root.current) return
    const observer = new IntersectionObserver(([entry]) => setPaused(!entry.isIntersecting))
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  const move = (e: React.PointerEvent) => {
    if (reduced || !root.current) return
    const rect = root.current.getBoundingClientRect()
    pointer.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointer.current.y = 1 - ((e.clientY - rect.top) / rect.height) * 2
    if (dragging.current) {
      pointer.current.drag = Math.max(-0.6, Math.min(0.6, pointer.current.drag + (e.clientX - dragging.current.x) * 0.004))
      dragging.current.x = e.clientX
    }
  }
  return <div className="module-canvas" ref={root} onPointerMove={move}
    onPointerDown={e => { dragging.current = { x: e.clientX } }}
    onPointerUp={() => { dragging.current = null }} onPointerLeave={() => { dragging.current = null; pointer.current.x = pointer.current.y = 0 }}>
    <div className="module-canvas-inner" ref={canvas}>
      <Canvas camera={{ position: [0, 2.1, 6.5], fov: 38 }} dpr={[1, 1.5]}
        frameloop={reduced || paused ? 'demand' : 'always'}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false }}
        fallback={<p className="stage-fallback">3D view unavailable. Use the controls below.</p>}>
        <Motion scroll={scroll} pointer={pointer} reduced={reduced} canvas={canvas}/>
        <ambientLight color="#7890a5" intensity={0.8}/>
        <directionalLight color="#FFF2DA" intensity={2} position={[3, 5, 4]}/>
        <directionalLight color="#4ECDC4" intensity={3} position={[-3, 3, -3]}/>
        <directionalLight color="#E5A93C" intensity={2} position={[3, 1, -2]}/>
        {children({ scroll, pointer, reduced })}
      </Canvas>
    </div>
  </div>
}

export function useStageFrame(motion: StageMotion, group: React.RefObject<import('three').Group | null>) {
  useFrame((_, delta) => {
    if (!group.current || motion.reduced) return
    const g = group.current
    const blend = 1 - Math.exp(-4 * delta)
    g.rotation.y += (motion.pointer.current.x * 0.12 + motion.pointer.current.drag + motion.scroll.current * 0.35 - g.rotation.y) * blend
    g.rotation.x += (-motion.pointer.current.y * 0.07 - g.rotation.x) * blend
  })
}
