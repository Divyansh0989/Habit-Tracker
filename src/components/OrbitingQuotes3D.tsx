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
]

type QuoteRefs = React.RefObject<(HTMLDivElement | null)[]>
type QuoteLabel = THREE.Mesh & { material: THREE.Material & { opacity: number } }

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
    points.push({ position: candidate, radius: 2.82 + random() * 0.26 })
  }
  return points
}

export function OrbitingQuotes3D({ reduced, scroll }: {
  nodes: QuoteRefs
  mobileNodes: QuoteRefs
  reduced: boolean
  scroll: React.RefObject<number>
}) {
  const { camera } = useThree()
  const orbit = useRef<THREE.Group>(null)
  const labels = useRef<(QuoteLabel | null)[]>([])
  const worldPosition = useMemo(() => new THREE.Vector3(), [])
  const center = useMemo(() => new THREE.Vector3(0, 1.15, 0), [])
  const centerNdc = useMemo(() => new THREE.Vector3(), [])
  const quoteNdc = useMemo(() => new THREE.Vector3(), [])
  const widthNdc = useMemo(() => new THREE.Vector3(), [])
  const screenRight = useMemo(() => new THREE.Vector3(), [])
  const opacityCurrent = useRef(HERO_QUOTES.map(() => 0.72))
  const shell = useMemo(makeShell, [])
  const materials = useMemo(() => HERO_QUOTES.map((_, i) => new THREE.MeshBasicMaterial({
    color: i === 8 ? '#F5F8FC' : '#D6E5EF', transparent: true, opacity: 0.72,
    depthTest: true, depthWrite: false, toneMapped: false,
  })), [])
  const parentWorld = useMemo(() => new THREE.Quaternion(), [])
  const cameraLocal = useMemo(() => new THREE.Quaternion(), [])
  useEffect(() => () => materials.forEach(material => material.dispose()), [materials])

  useFrame(({ clock }, delta) => {
    if (!orbit.current) return
    orbit.current.rotation.y = reduced ? 0 : clock.elapsedTime * 0.105
    orbit.current.rotation.z = 0.12

    const phaseFade = THREE.MathUtils.clamp((scroll.current - 0.24) / 0.12, 0, 1)
    const stageOpacity = 1 - phaseFade * phaseFade * (3 - 2 * phaseFade)
    orbit.current.updateWorldMatrix(true, false)
    orbit.current.getWorldQuaternion(parentWorld)
    cameraLocal.copy(parentWorld).invert().multiply(camera.quaternion)
    centerNdc.copy(center).project(camera)
    screenRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize()

    for (let i = 0; i < shell.length; i++) {
      const label = labels.current[i]
      if (!label) continue
      label.getWorldPosition(worldPosition)
      quoteNdc.copy(worldPosition).project(camera)
      widthNdc.copy(worldPosition).addScaledVector(screenRight, 0.94).project(camera)
      const textHalfWidthNdc = Math.abs(widthNdc.x - quoteNdc.x)
      const inFront = quoteNdc.z < centerNdc.z
      const inBodyBand = Math.abs(quoteNdc.y - centerNdc.y) < 0.62
      const horizontalDistanceNdc = Math.abs(quoteNdc.x - centerNdc.x)
      const clearRadiusNdc = 0.22 + textHalfWidthNdc
      const bodyFade = inFront && inBodyBand
        ? THREE.MathUtils.smoothstep(horizontalDistanceNdc, clearRadiusNdc, clearRadiusNdc + 0.09)
        : 1
      const targetOpacity = (inFront ? 1 : 0.62) * bodyFade * stageOpacity
      const blend = reduced ? 1 : 1 - Math.exp(-15 * delta)
      opacityCurrent.current[i] = THREE.MathUtils.lerp(opacityCurrent.current[i], targetOpacity, blend)
      label.quaternion.copy(cameraLocal)
      const material = label.material as THREE.Material & { opacity: number }
      material.opacity = opacityCurrent.current[i]
      label.scale.setScalar(inFront ? 1 : 0.9)
    }
  })

  return <group ref={orbit} position={[0, 1.15, 0]}>
    {shell.map(({ position, radius }, i) => <Text
      key={HERO_QUOTES[i]}
      ref={node => { labels.current[i] = node as QuoteLabel | null }}
      position={[position.x * radius, position.y * 2.05, position.z * radius * 0.88]}
      fontSize={0.17}
      maxWidth={1.85}
      lineHeight={1.18}
      textAlign="center"
      anchorX="center"
      anchorY="middle"
      outlineWidth={0.003}
      outlineColor="#4ECDC4"
      material={materials[i]}
    >
      {HERO_QUOTES[i]}
    </Text>)}
  </group>
}
