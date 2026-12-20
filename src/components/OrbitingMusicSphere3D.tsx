import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export function MusicOrbitMotion({ nodes, hovered, reduced }: {
  nodes: React.RefObject<(HTMLButtonElement | null)[]>
  hovered: React.RefObject<boolean>
  reduced: boolean
}) {
  const { gl } = useThree()
  const point = useMemo(() => new THREE.Vector3(), [])
  const angle = useRef(0)
  const speed = useRef(1)
  const overlay = useRef<HTMLElement | null>(null)
  const layout = useRef({ mobile: false, width: 1, height: 1, canvasLeft: 0, canvasTop: 0,
    canvasWidth: 1, canvasHeight: 1, sizes: [] as { w: number; h: number }[] })
  useLayoutEffect(() => {
    const cards = nodes.current[0]?.parentElement
    if (!cards) return
    overlay.current = cards.parentElement
    const parent = cards
    const measure = () => {
      const bounds = parent.getBoundingClientRect()
      const canvas = gl.domElement.getBoundingClientRect()
      layout.current = {
        mobile: window.matchMedia('(max-width: 1023px)').matches,
        width: bounds.width, height: bounds.height,
        canvasLeft: canvas.left - bounds.left, canvasTop: canvas.top - bounds.top,
        canvasWidth: canvas.width, canvasHeight: canvas.height,
        sizes: nodes.current.map(node => ({ w: node?.offsetWidth ?? 0, h: node?.offsetHeight ?? 0 })),
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    observer.observe(gl.domElement)
    nodes.current.forEach(node => { if (node) observer.observe(node) })
    window.addEventListener('resize', measure)
    measure()
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [gl, nodes])
  useFrame(({ camera }, delta) => {
    if (overlay.current?.inert) return
    const l = layout.current
    if (l.mobile) {
      nodes.current.forEach(node => {
        if (node && node.style.transform) {
          node.style.transform = ''; node.style.opacity = ''; node.style.pointerEvents = ''
        }
      })
      return
    }
    speed.current = THREE.MathUtils.damp(speed.current, hovered.current || reduced ? 0 : 1, 9, delta)
    angle.current += Math.min(delta, 0.05) * 0.13 * speed.current
    const center = l.width / 2
    const clearance = l.canvasWidth * 0.13
    for (let i = 0; i < nodes.current.length; i++) {
      const node = nodes.current[i], size = l.sizes[i]
      if (!node || !size) continue
      const theta = i * Math.PI * 2 / 5 + angle.current + 0.42
      const radius = 3.1 + (i % 3) * 0.55
      const x = Math.sin(theta) * radius
      const z = Math.cos(theta) * radius * 0.65 - 0.45
      point.set(x, -1.35 + (i * 3 % 5) * 0.83 + Math.sin(angle.current * 2 + i) * 0.06, z).project(camera)
      const projectedX = l.canvasLeft + (point.x + 1) * l.canvasWidth / 2
      const projectedY = l.canvasTop + (1 - point.y) * l.canvasHeight / 2
      const side = x < 0 ? -1 : 1
      const edge = center + side * (clearance + size.w / 2 + 12)
      const cx = side < 0 ? Math.min(projectedX, edge) : Math.max(projectedX, edge)
      const left = Math.max(12, Math.min(l.width - size.w - 12, cx - size.w / 2))
      // Separate vertical lanes keep the five controls readable throughout the orbit.
      const lane = 0.13 + i * 0.15
      const top = Math.max(48, Math.min(l.height - size.h - 95,
        l.height * lane + THREE.MathUtils.clamp((projectedY - l.height / 2) * 0.025, -8, 8) + Math.sin(theta * 2) * 4))
      const crossing = Math.min(1, Math.abs(x) / 0.28)
      node.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0) scale(' + (z < -0.5 ? 0.9 : 1) + ')'
      node.style.opacity = String(crossing * (z < -0.5 ? 0.7 : 1))
      node.style.pointerEvents = crossing > 0.2 ? 'auto' : 'none'
    }
  })
  return null
}
