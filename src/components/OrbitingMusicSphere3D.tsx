import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export function MusicOrbitMotion({ nodes, hovered, reduced, frozen = false }: {
  nodes: React.RefObject<(HTMLButtonElement | null)[]>
  hovered: React.RefObject<boolean>
  reduced: boolean
  frozen?: boolean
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
    if (frozen) return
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
    const rightSide = new Set([0, 1, 4])
    for (let i = 0; i < nodes.current.length; i++) {
      const node = nodes.current[i], size = l.sizes[i]
      if (!node || !size) continue
      const theta = i * Math.PI * 2 / 5 + angle.current + 0.42
      const radius = 3.1 + (i % 3) * 0.55
      const x = Math.sin(theta) * radius
      const z = Math.cos(theta) * radius * 0.65 - 0.45
      point.set(x, -1.35 + (i * 3 % 5) * 0.83 + Math.sin(angle.current * 2 + i) * 0.06, z).project(camera)
      const projectedY = l.canvasTop + (1 - point.y) * l.canvasHeight / 2
      const onRight = rightSide.has(i)
      const left = onRight ? l.width - size.w - 28 : 28
      // Fixed outer rails keep the text away from the quote sphere. Projected
      // depth still changes scale while the vertical orbit keeps the cards alive.
      const lane = onRight ? ([0.15, 0.39, 0.63][[0, 1, 4].indexOf(i)] ?? 0.63) : ([0.29, 0.55][i - 2] ?? 0.55)
      const top = Math.max(48, Math.min(l.height - size.h - 95,
        l.height * lane + THREE.MathUtils.clamp((projectedY - l.height / 2) * 0.02, -6, 6) + Math.sin(theta * 2) * 3))
      // Transforms use overlay-local coordinates, so clear CSS rail offsets
      // before applying the animated position (prevents double offsets/offscreen cards).
      node.style.left = '0px'
      node.style.right = 'auto'
      node.style.top = '0px'
      node.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0) scale(' + (z < -0.5 ? 0.9 : 1) + ')'
      node.style.opacity = String(z < -0.5 ? 0.7 : 1)
      node.style.pointerEvents = 'auto'
    }
  })
  return null
}
