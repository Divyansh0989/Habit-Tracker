import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { readRhythmPulse } from '../data/audioRhythm'

// Seeded decoration keeps the skyline and initial rain stable across mounts.
function makeNoise(seed: number) {
  return () => {
    seed = seed * 16807 % 2147483647
    return (seed - 1) / 2147483646
  }
}

function RainLayer({ reduced, foreground }: { reduced: boolean; foreground: boolean }) {
  const material = useRef<THREE.LineBasicMaterial>(null)
  const rainSelected = useRef(false)
  const intensity = useRef(0)
  const invalidate = useThree(s => s.invalidate)
  const rain = useMemo(() => {
    const random = makeNoise(foreground ? 9157 : 7123)
    const count = foreground ? 140 : 580
    const positions = new Float32Array(count * 6)
    const speeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2, r = Math.sqrt(random())
      const radius = foreground ? 8 : 17
      const x = Math.cos(a) * r * radius
      const z = Math.sin(a) * r * radius
      const y = -2.5 + random() * 9.5
      const k = i * 6
      const length = foreground ? 0.32 : 0.42
      positions.set([x, y, z, x - length * 0.095, y - length, z], k)
      speeds[i] = foreground ? 4.1 + random() * 2 : 1.8 + random() * 1.5
    }
    const geometry = new THREE.BufferGeometry()
    const position = new THREE.BufferAttribute(positions, 3)
    position.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', position)
    return { geometry, position, positions, speeds }
  }, [foreground])
  useEffect(() => () => rain.geometry.dispose(), [rain])
  useEffect(() => {
    const select = (event: Event) => {
      rainSelected.current = (event as CustomEvent<number>).detail === 2
      if (reduced) intensity.current = Number(rainSelected.current)
      invalidate()
    }
    window.addEventListener('chronos:memory-select', select)
    return () => window.removeEventListener('chronos:memory-select', select)
  }, [reduced, invalidate])
  useFrame((_, delta) => {
    intensity.current = reduced ? Number(rainSelected.current)
      : THREE.MathUtils.damp(intensity.current, Number(rainSelected.current), 4, delta)
    const pulse = reduced ? 0 : (readRhythmPulse() ?? 0)
    if (material.current) material.current.opacity = foreground
      ? 0.055 + intensity.current * 0.015 + pulse * 0.01
      : 0.15 + intensity.current * 0.04 + pulse * 0.02
    if (reduced) return
    const dt = Math.min(delta, 0.05)
    for (let i = 0; i < rain.speeds.length; i++) {
      const k = i * 6
      const fall = rain.speeds[i] * dt
      let y = rain.positions[k + 1] - fall
      let x = rain.positions[k] - fall * (0.04 / 0.42)
      let z = rain.positions[k + 2]
      if (y < -2.5) {
        y = 7 - ((-2.5 - y) % 9.5)
        // Recycle each streak around the full rooftop instead of piling up at an edge.
        const angle = 2.3999632297
        const nextX = x * Math.cos(angle) - z * Math.sin(angle)
        z = x * Math.sin(angle) + z * Math.cos(angle)
        x = nextX
      }
      rain.positions[k] = x
      rain.positions[k + 1] = y
      rain.positions[k + 2] = z
      const length = foreground ? 0.32 : 0.42
      rain.positions[k + 3] = x - length * 0.095 - intensity.current * 0.01
      rain.positions[k + 4] = y - length
      rain.positions[k + 5] = z
    }
    rain.position.needsUpdate = true
  })
  return <lineSegments geometry={rain.geometry} frustumCulled={false}>
    <lineBasicMaterial ref={material} color="#E2E8F0" transparent opacity={foreground ? 0.055 : 0.15} depthWrite={false} />
  </lineSegments>
}

export function RainSystem3D({ reduced }: { reduced: boolean }) {
  return <>
    <RainLayer reduced={reduced} foreground={false} />
    <RainLayer reduced={reduced} foreground />
  </>
}

export function DaisRainRipples({ reduced, planeOffset = 0.008 }: { reduced: boolean; planeOffset?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const playingFirstLeap = useRef(false)
  const ripples = useMemo(() => {
    const random = makeNoise(917)
    const drops = Array.from({ length: 8 }, (_, i) => ({
      x: 0, y: 0, phase: i / 8, life: 0.6 + random() * 0.45,
    }))
    const relocate = (drop: typeof drops[number]) => {
      const angle = random() * Math.PI * 2
      const radius = Math.sqrt(0.7 ** 2 + random() * (2.02 ** 2 - 0.7 ** 2))
      drop.x = Math.cos(angle) * radius
      drop.y = Math.sin(angle) * radius
    }
    drops.forEach(relocate)
    return { drops, relocate, matrix: new THREE.Object3D(), color: new THREE.Color(),
      cyan: new THREE.Color('#4ECDC4'), amber: new THREE.Color('#E5A93C') }
  }, [])
  useEffect(() => {
    const onPlayback = (event: Event) => {
      const detail = (event as CustomEvent<{ playing: boolean; trackIndex: number }>).detail
      playingFirstLeap.current = !!detail?.playing && detail.trackIndex === 0
    }
    window.addEventListener('chronos:memory-play-state', onPlayback)
    return () => window.removeEventListener('chronos:memory-play-state', onPlayback)
  }, [])
  useFrame((_, delta) => {
    if (!mesh.current) return
    if (material.current) material.current.opacity = playingFirstLeap.current ? 0.48 : 0.35
    for (let i = 0; i < ripples.drops.length; i++) {
      const drop = ripples.drops[i]
      if (!reduced) drop.phase += Math.min(delta, 0.05) / drop.life * (playingFirstLeap.current ? 1.35 : 1)
      if (drop.phase >= 1) {
        drop.phase %= 1
        ripples.relocate(drop)
      }
      const radius = 0.025 + drop.phase * (playingFirstLeap.current ? 0.21 : 0.16)
      ripples.matrix.position.set(drop.x, drop.y, planeOffset)
      ripples.matrix.scale.setScalar(radius)
      ripples.matrix.updateMatrix()
      mesh.current.setMatrixAt(i, ripples.matrix.matrix)
      ripples.color.copy(i % 2 ? ripples.cyan : ripples.amber).multiplyScalar(1 - drop.phase)
      mesh.current.setColorAt(i, ripples.color)
    }
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[undefined, undefined, 8]} frustumCulled={false}>
    <ringGeometry args={[0.94, 1, 32]} />
    <meshBasicMaterial ref={material} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
  </instancedMesh>
}

export function NightSkyline() {
  const buildings = useRef<THREE.InstancedMesh>(null)
  const windows = useRef<THREE.InstancedMesh>(null)
  const beacons = useRef<THREE.InstancedMesh>(null)
  const beaconColor = useMemo(() => new THREE.Color(), [])
  const buildingGeometry = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1)
    const bottom = new THREE.Color('#030508'), top = new THREE.Color('#111b26')
    const colors = new Float32Array(12)
    for (let i = 0; i < 4; i++) (i < 2 ? top : bottom).toArray(colors, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geometry
  }, [])
  useEffect(() => () => buildingGeometry.dispose(), [buildingGeometry])
  const city = useMemo(() => {
    const random = makeNoise(3389)
    const blocks: { x: number; y: number; w: number; h: number }[] = []
    let x = -17
    while (x < 17) {
      const w = 0.45 + random() * 0.95
      const h = 1.3 + random() * 3.5
      blocks.push({ x: x + w / 2, y: -3.3 + h / 2, w, h })
      x += w + 0.07 + random() * 0.16
    }
    const lights = Array.from({ length: 32 }, (_, i) => {
      const block = blocks[Math.floor(random() * blocks.length)]
      return { x: block.x + (random() - 0.5) * block.w * 0.7,
        y: block.y + (random() - 0.5) * block.h * 0.8, cyan: i % 3 === 0 }
    })
    const beacons = [...blocks].sort((a, b) => b.h - a.h).slice(0, 9)
    return { blocks, lights, beacons }
  }, [])
  useEffect(() => {
    const object = new THREE.Object3D()
    const color = new THREE.Color()
    if (buildings.current) {
      city.blocks.forEach((b, i) => {
        object.position.set(b.x, b.y, -7.5)
        object.scale.set(b.w, b.h, 1)
        object.updateMatrix()
        buildings.current!.setMatrixAt(i, object.matrix)
      })
      buildings.current.instanceMatrix.needsUpdate = true
    }
    if (windows.current) {
      city.lights.forEach((w, i) => {
        object.position.set(w.x, w.y, -7.48)
        object.scale.set(0.035, 0.065, 1)
        object.updateMatrix()
        windows.current!.setMatrixAt(i, object.matrix)
        windows.current!.setColorAt(i, color.set(w.cyan ? '#4ECDC4' : '#E5A93C'))
      })
      windows.current.instanceMatrix.needsUpdate = true
      if (windows.current.instanceColor) windows.current.instanceColor.needsUpdate = true
    }
    if (beacons.current) {
      city.beacons.forEach((b, i) => {
        object.position.set(b.x, b.y + b.h / 2 + 0.045, -7.44)
        object.scale.setScalar(1)
        object.updateMatrix()
        beacons.current!.setMatrixAt(i, object.matrix)
      })
      beacons.current.instanceMatrix.needsUpdate = true
    }
  }, [city])
  useFrame(({ clock }) => {
    if (!beacons.current) return
    city.beacons.forEach((_, i) => {
      const blink = Math.max(0.12, (Math.sin(clock.elapsedTime * 2.8 + i * 1.9) + 1) * 0.5)
      beaconColor.setRGB(0.85 * blink, 0.12 * blink, 0.18 * blink)
      beacons.current!.setColorAt(i, beaconColor)
    })
    if (beacons.current.instanceColor) beacons.current.instanceColor.needsUpdate = true
  })
  return <>
    <instancedMesh ref={buildings} geometry={buildingGeometry} args={[undefined, undefined, city.blocks.length]} frustumCulled={false}>
      <meshBasicMaterial vertexColors transparent opacity={0.58} depthWrite={false} fog={false} />
    </instancedMesh>
    <instancedMesh ref={windows} args={[undefined, undefined, city.lights.length]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color="white" transparent opacity={0.25} depthWrite={false} fog={false} />
    </instancedMesh>
    <instancedMesh ref={beacons} args={[undefined, undefined, city.beacons.length]} frustumCulled={false}>
      <sphereGeometry args={[0.045, 6, 4]} />
      <meshBasicMaterial vertexColors transparent opacity={0.52} depthWrite={false} fog={false} />
    </instancedMesh>
  </>
}
