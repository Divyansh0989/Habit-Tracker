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
type QuoteLabel = THREE.Mesh & {
  material: THREE.Material & { opacity: number }
  outlineBlur: number
  outlineOpacity: number
  outlineWidth: number
  outlineColor: string
}

// Keep an accessible text alternative; the visible text is rendered in WebGL
// so the scene depth buffer can correctly occlude the rear half of the sphere.
export function QuoteOverlay(_props: { nodes: QuoteRefs; mobileNodes: QuoteRefs }) {
  return <ul className="quote-accessibility" aria-label="Spider-Man quotes">
    {HERO_QUOTES.map(quote => <li key={quote}>{quote}</li>)}
  </ul>
}

function makeShell() {
  let seed = 7139
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  const points: { position: THREE.Vector3; radius: number }[] = []
  const minDistance = 0.82
  let attempts = 0
  while (points.length < HERO_QUOTES.length && attempts < 3000) {
    attempts++
    const theta = random() * Math.PI * 2
    const phi = Math.PI * (0.1 + random() * 0.75)
    const candidate = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    )
    if (points.some(point => point.position.distanceTo(candidate) < minDistance)) continue
    points.push({ position: candidate, radius: 1.62 + random() * 0.2 })
  }
  return points
}

export function OrbitingQuotes3D({ reduced, scroll }: {
  nodes: QuoteRefs
  mobileNodes: QuoteRefs
  reduced: boolean
  scroll: React.RefObject<number>
}) {
  const { camera, gl, scene } = useThree()
  const orbit = useRef<THREE.Group>(null)
  const labels = useRef<(QuoteLabel | null)[]>([])
  const worldPosition = useMemo(() => new THREE.Vector3(), [])
  const cameraWorld = useMemo(() => new THREE.Vector3(), [])
  const center = useMemo(() => new THREE.Vector3(0, 1.15, 0), [])
  const opacityCurrent = useRef(HERO_QUOTES.map(() => 0.72))
  const shell = useMemo(makeShell, [])
  const materials = useMemo(() => HERO_QUOTES.map((_, i) => new THREE.MeshBasicMaterial({
    color: i === 8 ? '#F5F8FC' : '#D6E5EF', transparent: true, opacity: 0.72,
    depthTest: true, depthWrite: false, toneMapped: false,
  })), [])
  const parentWorld = useMemo(() => new THREE.Quaternion(), [])
  const cameraLocal = useMemo(() => new THREE.Quaternion(), [])
  const pointer = useRef({ x: 0, y: 0, inside: false })
  const orbitMotion = useRef({ angle: 0, speed: 0.105 })
  const hoveredQuote = useRef<number | null>(null)
  const originalCursor = useRef('')
  const focusAmounts = useRef(HERO_QUOTES.map(() => 0))
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const mouseNdc = useMemo(() => new THREE.Vector2(), [])
  const occluders = useRef<THREE.SkinnedMesh[]>([])
  const projectedCenter = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    originalCursor.current = document.documentElement.style.cursor
    const isStageTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false
      if (target.closest('button, a, input, select, textarea, [role="button"], .telemetry-chip, .deck-dock, .audio-pill')) return false
      return target === gl.domElement || !!target.closest('.beat-overview, .deck-sticky, .spiderman-stage, .stage-canvas-wrap')
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') { pointer.current.inside = false; return }
      const rect = gl.domElement.getBoundingClientRect()
      pointer.current.x = (event.clientX - rect.left) / Math.max(1, rect.width) * 2 - 1
      pointer.current.y = 1 - (event.clientY - rect.top) / Math.max(1, rect.height) * 2
      pointer.current.inside = isStageTarget(event.target) &&
        pointer.current.x >= -1 && pointer.current.x <= 1 && pointer.current.y >= -1 && pointer.current.y <= 1
    }
    const reset = () => {
      pointer.current.inside = false
      hoveredQuote.current = null
      document.documentElement.style.cursor = originalCursor.current
    }
    // A quote is a hover target, so clicking it should not fire the stage web.
    const click = (event: MouseEvent) => {
      if (hoveredQuote.current !== null && isStageTarget(event.target)) event.stopPropagation()
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('blur', reset)
    window.addEventListener('scroll', reset, { passive: true, capture: true })
    document.addEventListener('pointerleave', reset)
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('blur', reset)
      window.removeEventListener('scroll', reset, true)
      document.removeEventListener('pointerleave', reset)
      window.removeEventListener('click', click, true)
      reset()
    }
  }, [gl, reduced])
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials])

  useFrame((_, delta) => {
    if (!orbit.current) return
    projectedCenter.copy(center).project(camera)
    const nearStage = pointer.current.inside &&
      ((pointer.current.x - projectedCenter.x) / 0.42) ** 2 +
      ((pointer.current.y - projectedCenter.y) / 0.78) ** 2 < 1
    const speed = hoveredQuote.current !== null ? 0 : nearStage ? 0.035 : 0.105
    orbitMotion.current.speed = THREE.MathUtils.damp(orbitMotion.current.speed, speed, 4, delta)
    if (!reduced) orbitMotion.current.angle += orbitMotion.current.speed * Math.min(delta, 0.1)
    orbit.current.rotation.y = orbitMotion.current.angle
    orbit.current.rotation.z = 0.12

    const phaseFade = THREE.MathUtils.clamp((scroll.current - 0.24) / 0.12, 0, 1)
    const stageOpacity = 1 - phaseFade * phaseFade * (3 - 2 * phaseFade)
    orbit.current.updateWorldMatrix(true, false)
    orbit.current.getWorldQuaternion(parentWorld)
    cameraLocal.copy(parentWorld).invert().multiply(camera.quaternion)
    const cameraIsPositiveZ = camera.getWorldPosition(cameraWorld).z >= center.z

    // Raycast the actual text blocks. The canvas remains available to the
    // surrounding UI and OrbitControls, and hidden text cannot receive hover.
    let hitIndex: number | null = null
    if (pointer.current.inside && stageOpacity > 0.9) {
      mouseNdc.set(pointer.current.x, pointer.current.y)
      raycaster.setFromCamera(mouseNdc, camera)
      const candidates = labels.current.filter((label): label is QuoteLabel =>
        !!label && label.visible && label.material.opacity > 0.06)
      candidates.forEach(label => label.updateWorldMatrix(true, false))
      const hit = raycaster.intersectObjects(candidates, false)[0]
      if (hit) {
        // Rear quotes are still occluded by the character's skinned meshes.
        if (!occluders.current.length) {
          scene.traverse(object => {
            if ((object as THREE.SkinnedMesh).isSkinnedMesh) occluders.current.push(object as THREE.SkinnedMesh)
          })
        }
        const nearCharacter = raycaster.ray.distanceToPoint(center) < 1.15
        const obstruction = nearCharacter && occluders.current.length
          ? raycaster.intersectObjects(occluders.current, false)[0] : null
        if (!obstruction || hit.distance < obstruction.distance) {
          const index = labels.current.indexOf(hit.object as QuoteLabel)
          if (index >= 0) hitIndex = index
        }
      }
    }
    if (hoveredQuote.current !== hitIndex) {
      hoveredQuote.current = hitIndex
      document.documentElement.style.cursor = hitIndex === null ? originalCursor.current : 'pointer'
    }

    for (let i = 0; i < shell.length; i++) {
      const label = labels.current[i]
      if (!label) continue
      label.getWorldPosition(worldPosition)
      const inFront = cameraIsPositiveZ
        ? worldPosition.z > center.z + 0.03
        : worldPosition.z < center.z - 0.03
      const inBodyBand = worldPosition.y > -0.55 && worldPosition.y < 3.25
      const horizontalDistance = Math.abs(worldPosition.x - center.x)
      const bodyFade = inFront && inBodyBand
        ? THREE.MathUtils.smoothstep(horizontalDistance, 0.82, 1.95)
        : 1
      const focused = hitIndex === i
      focusAmounts.current[i] = reduced ? Number(focused)
        : THREE.MathUtils.damp(focusAmounts.current[i], Number(focused), 9, delta)
      const focus = focusAmounts.current[i]
      const targetOpacity = focused ? 1 : (inFront ? 0.85 : 0.2) * bodyFade * stageOpacity * (hitIndex === null ? 1 : 0.45)
      const blend = reduced ? 1 : 1 - Math.exp(-15 * delta)
      opacityCurrent.current[i] = THREE.MathUtils.lerp(opacityCurrent.current[i], targetOpacity, blend)
      label.quaternion.copy(cameraLocal)
      const material = label.material as THREE.Material & { opacity: number }
      material.opacity = opacityCurrent.current[i]
      label.visible = opacityCurrent.current[i] > 0.01
      const depth = THREE.MathUtils.smoothstep(
        (worldPosition.z - center.z) * (cameraIsPositiveZ ? 1 : -1), -1.5, 1.5)
      const scale = THREE.MathUtils.lerp(0.76, 0.92, depth) * THREE.MathUtils.lerp(1, 1.4, focus)
      label.scale.setScalar(reduced ? scale : THREE.MathUtils.damp(label.scale.x, scale, 8, delta))
      label.outlineBlur = THREE.MathUtils.lerp(0.0005 + (1 - depth) * 0.0035, 0.008, focus)
      label.outlineWidth = THREE.MathUtils.lerp(0.001, 0.002, focus)
      label.outlineColor = focus > 0.01 ? '#FFFFFF' : '#4ECDC4'
      label.outlineOpacity = THREE.MathUtils.lerp(0.25, 0.48, focus)
      material.depthTest = !focused
      label.renderOrder = focused ? 100 : 0
    }
  })

  return <group ref={orbit} position={[0, 1.15, 0]}>
    {shell.map(({ position, radius }, i) => <Text
      key={HERO_QUOTES[i]}
      ref={node => { labels.current[i] = node as QuoteLabel | null }}
      position={[position.x * radius, THREE.MathUtils.clamp(position.y * 1.12, -0.9, 1.02), position.z * radius * 0.88]}
      fontSize={0.062}
      maxWidth={0.92}
      lineHeight={1.1}
      textAlign="center"
      anchorX="center"
      anchorY="middle"
      outlineWidth={0.001}
      outlineColor="#4ECDC4"
      material={materials[i]}
    >
      {HERO_QUOTES[i]}
    </Text>)}
  </group>
}
