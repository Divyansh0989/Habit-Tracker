import React, { useEffect, useMemo, useRef } from 'react'
import { Text } from '@react-three/drei'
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
  'Anyone can wear the mask.',
]

type QuoteRefs = React.RefObject<(HTMLDivElement | null)[]>
type HoverRef = React.RefObject<number | null>
type QuoteLabel = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]> & {
  outlineBlur: number
  outlineOpacity: number
}

export function QuoteOverlay({ nodes, hovered }: { nodes: QuoteRefs; mobileNodes: QuoteRefs; hovered: HoverRef }) {
  return <>
    <div className="quote-overlay" aria-hidden="true">
      {HERO_QUOTES.map((quote, i) => <div key={quote} className="quote-hit"
        ref={node => { nodes.current[i] = node }}
        onPointerEnter={event => { if (event.pointerType === 'mouse') hovered.current = i }}
        onPointerLeave={() => { if (hovered.current === i) hovered.current = null }}
        onClick={event => event.stopPropagation()}>
        <span>{quote}</span>
      </div>)}
    </div>
    <ul className="quote-accessibility" aria-label="Spider-Man quotes">
      {HERO_QUOTES.map(quote => <li key={quote}>{quote}</li>)}
    </ul>
  </>
}

function makeShell() {
  let seed = 7139
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  const points: { position: THREE.Vector3; radius: number }[] = []
  let attempts = 0
  while (points.length < HERO_QUOTES.length && attempts++ < 3000) {
    const theta = random() * Math.PI * 2
    const phi = Math.PI * (0.1 + random() * 0.75)
    const candidate = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))
    if (points.some(point => point.position.distanceTo(candidate) < 0.82)) continue
    points.push({ position: candidate, radius: 1.62 + random() * 0.2 })
  }
  return points
}

export function OrbitingQuotes3D({ reduced, scroll, nodes, hovered }: {
  nodes: QuoteRefs
  mobileNodes: QuoteRefs
  hovered: HoverRef
  reduced: boolean
  scroll: React.RefObject<number>
}) {
  const { camera, gl } = useThree()
  const orbit = useRef<THREE.Group>(null)
  const labels = useRef<(QuoteLabel | null)[]>([])
  const world = useMemo(() => new THREE.Vector3(), [])
  const corner = useMemo(() => new THREE.Vector3(), [])
  const center = useMemo(() => new THREE.Vector3(0, 1.15, 0), [])
  const parentWorld = useMemo(() => new THREE.Quaternion(), [])
  const cameraLocal = useMemo(() => new THREE.Quaternion(), [])
  const shell = useMemo(makeShell, [])
  const opacity = useRef(HERO_QUOTES.map(() => 0.72))
  const motion = useRef({ angle: 0, speed: 0.105 })
  const scrollProgress = useRef(scroll.current)
  const materials = useMemo(() => HERO_QUOTES.map(() => new THREE.MeshBasicMaterial({
    color: '#E8EDF3', transparent: true, opacity: 0.92,
    depthTest: true, depthWrite: false, toneMapped: false,
  })), [])
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials])
  useEffect(() => {
    const reset = () => { hovered.current = null }
    window.addEventListener('blur', reset)
    window.addEventListener('scroll', reset, { passive: true })
    return () => { window.removeEventListener('blur', reset); window.removeEventListener('scroll', reset); reset() }
  }, [hovered])

  useFrame((_, delta) => {
    if (!orbit.current) return
    const speed = hovered.current === null ? 0.105 : 0
    motion.current.speed = THREE.MathUtils.damp(motion.current.speed, speed, 12, delta)
    if (!reduced) motion.current.angle += motion.current.speed * Math.min(delta, 0.1)
    orbit.current.rotation.y = motion.current.angle
    orbit.current.rotation.z = 0.12
    scrollProgress.current = reduced ? scroll.current : THREE.MathUtils.damp(scrollProgress.current, scroll.current, 10, delta)
    const phase = THREE.MathUtils.clamp((scrollProgress.current - 0.04) / 0.11, 0, 1)
    const stageOpacity = 1 - phase * phase * (3 - 2 * phase)
    if (stageOpacity <= 0.9) hovered.current = null
    orbit.current.updateWorldMatrix(true, false)
    orbit.current.getWorldQuaternion(parentWorld)
    cameraLocal.copy(parentWorld).invert().multiply(camera.quaternion)
    const canvasRect = gl.domElement.getBoundingClientRect()
    const overlayRect = nodes.current.find(Boolean)?.parentElement?.getBoundingClientRect()
    const hit = hovered.current

    for (let i = 0; i < shell.length; i++) {
      const label = labels.current[i], target = nodes.current[i]
      if (!label) continue
      label.getWorldPosition(world)
      const inFront = world.z > center.z
      const bodyFade = inFront && world.y > -0.55 && world.y < 3.25
        ? THREE.MathUtils.smoothstep(Math.abs(world.x - center.x), 0.82, 1.95) : 1
      const focused = hit === i
      const targetOpacity = (inFront ? 0.98 : 0.42) * bodyFade * stageOpacity * (hit === null ? 1 : 0.35)
      opacity.current[i] = reduced ? targetOpacity : THREE.MathUtils.damp(opacity.current[i], targetOpacity, 15, delta)
      label.quaternion.copy(cameraLocal)
      label.visible = !focused && opacity.current[i] > 0.01
      const mats = Array.isArray(label.material) ? label.material : [label.material]
      for (const mat of mats) mat.opacity = opacity.current[i]
      const depth = THREE.MathUtils.smoothstep(world.z - center.z, -1.5, 1.5)
      label.scale.setScalar(THREE.MathUtils.lerp(0.76, 0.92, depth))
      label.outlineBlur = 0.001 + (1 - depth) * 0.0015
      label.outlineOpacity = 0.85
      label.updateWorldMatrix(true, false)

      if (!target || !overlayRect) continue
      const box = label.geometry.boundingBox
      // Keep rear targets away from the character's silhouette.
      const occluded = !inFront && Math.abs(world.x - center.x) < 0.7
      const usable = box && stageOpacity > 0.9 && bodyFade > 0.15 && !occluded
      target.style.visibility = usable ? 'visible' : 'hidden'
      target.classList.toggle('is-focused', focused && !!usable)
      if (!usable || !box) continue
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) {
        corner.set(x, y, 0).applyMatrix4(label.matrixWorld).project(camera)
        const px = canvasRect.left - overlayRect.left + (corner.x + 1) * canvasRect.width / 2
        const py = canvasRect.top - overlayRect.top + (1 - corner.y) * canvasRect.height / 2
        left = Math.min(left, px); right = Math.max(right, px)
        top = Math.min(top, py); bottom = Math.max(bottom, py)
      }
      if (![left, right, top, bottom].every(Number.isFinite)) continue
      corner.set(0, 0.062, 0).applyMatrix4(label.matrixWorld).project(camera)
      world.set(0, 0, 0).applyMatrix4(label.matrixWorld).project(camera)
      const fontSize = Math.max(8, Math.abs(corner.y - world.y) * canvasRect.height / 2)
      target.style.left = (left + right) / 2 + 'px'
      target.style.top = (top + bottom) / 2 + 'px'
      target.style.width = right - left + 16 + 'px'
      target.style.height = bottom - top + 8 + 'px'
      target.style.setProperty('--quote-font-size', fontSize + 'px')
      target.style.setProperty('--quote-width', right - left + 'px')
    }
  })

  return <group ref={orbit} position={[0, 1.15, 0]}>
    {shell.map(({ position, radius }, i) => <Text
      key={HERO_QUOTES[i]}
      ref={node => { labels.current[i] = node as QuoteLabel | null }}
      position={[position.x * radius, THREE.MathUtils.clamp(position.y * 1.12, -0.9, 1.02), position.z * radius * 0.88]}
      fontSize={0.062} maxWidth={0.92} lineHeight={1.1} textAlign="center"
      anchorX="center" anchorY="middle" outlineWidth={0.003} outlineColor="#000000"
      material={materials[i]}>
      {HERO_QUOTES[i]}
    </Text>)}
  </group>
}
