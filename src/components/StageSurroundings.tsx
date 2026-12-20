import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

type Props = {
  halo: THREE.Texture
  reduced: boolean
  pointer: React.RefObject<{ x: number; y: number }>
}

export function StageSurroundings({ halo, reduced, pointer }: Props) {
  const reticles = useRef<THREE.Group>(null)
  const leftArc = useRef<THREE.Mesh>(null)
  const rightArc = useRef<THREE.Mesh>(null)
  const haloRing = useRef<THREE.Group>(null)
  const senseMaterial = useRef<THREE.LineBasicMaterial>(null)
  const moteMaterial = useRef<THREE.PointsMaterial>(null)
  const playingFirstLeap = useRef(false)
  const senseLevel = useRef(0)
  const pointerNearHero = useRef(false)
  const backdrop = useMemo(() => {
    const size = 128
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1
      const v = (y + 0.5) / size * 2 - 1
      const radial = Math.max(0, 1 - Math.hypot(u * 1.5, v)) ** 2
      const shaft = Math.exp(-((u + v * 0.38) ** 2) * 85) * Math.max(0, 1 - v * v) ** 3
      const i = (y * size + x) * 4
      pixels[i] = 78; pixels[i + 1] = 205; pixels[i + 2] = 196
      pixels[i + 3] = Math.round(255 * Math.min(1, radial * 0.38 + shaft * 0.045))
    }
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
    texture.needsUpdate = true
    return texture
  }, [])
  useEffect(() => () => backdrop.dispose(), [backdrop])
  const geometry = useMemo(() => {
    const ticks: number[] = []
    for (const [x, y] of [[-1.7, 1.5], [1.7, 0.1], [-1.5, -0.6]]) {
      ticks.push(x - 0.13, y, 0, x + 0.13, y, 0, x, y - 0.13, 0, x, y + 0.13, 0)
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6
        ticks.push(x + Math.cos(a) * 0.17, y + Math.sin(a) * 0.17, 0,
          x + Math.cos(a) * 0.20, y + Math.sin(a) * 0.20, 0)
      }
    }
    return {
      arc: new THREE.TorusGeometry(1.95, 0.003, 4, 80, Math.PI * 0.68),
      ticks: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3)),
    }
  }, [])
  useEffect(() => () => { geometry.arc.dispose(); geometry.ticks.dispose() }, [geometry])
  const atmosphere = useMemo(() => {
    const web: number[] = []
    const radius = 4.8
    for (let spoke = 0; spoke < 24; spoke++) {
      const a = spoke * Math.PI * 2 / 24
      web.push(Math.cos(a) * 0.48, -1.73, Math.sin(a) * 0.48,
        Math.cos(a) * radius, -1.73, Math.sin(a) * radius)
    }
    for (const r of [0.9, 1.35, 1.85, 2.45, 3.1, 3.85, 4.55]) {
      for (let i = 0; i < 96; i++) {
        const a = i * Math.PI * 2 / 96, b = (i + 1) * Math.PI * 2 / 96
        web.push(Math.cos(a) * r, -1.731, Math.sin(a) * r,
          Math.cos(b) * r, -1.731, Math.sin(b) * r)
      }
    }
    const webGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(web, 3))
    const sensePoints: number[] = []
    // Two quiet, angular spider-sense traces frame the mask without crossing it.
    for (const side of [-1, 1]) {
      const path = [[0.48, 2.42], [0.62, 2.57], [0.54, 2.72], [0.73, 2.88], [0.67, 3.04], [0.87, 3.18]]
      for (let i = 0; i < path.length - 1; i++) {
        sensePoints.push(side * path[i][0], path[i][1], -0.9, side * path[i + 1][0], path[i + 1][1], -0.9)
      }
    }
    const senseGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sensePoints, 3))
    let seed = 8129
    const rand = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646
    const motePositions = new Float32Array(42 * 3)
    for (let i = 0; i < 42; i++) {
      motePositions[i * 3] = (rand() - 0.5) * 8
      motePositions[i * 3 + 1] = -1.2 + rand() * 3.4
      motePositions[i * 3 + 2] = -2.2 + rand() * 2.4
    }
    const moteGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(motePositions, 3))
    return { webGeometry, senseGeometry, moteGeometry }
  }, [])
  useEffect(() => () => {
    atmosphere.webGeometry.dispose(); atmosphere.senseGeometry.dispose(); atmosphere.moteGeometry.dispose()
  }, [atmosphere])
  useEffect(() => {
    const onPlayback = (event: Event) => {
      const detail = (event as CustomEvent<{ playing: boolean; trackIndex: number }>).detail
      playingFirstLeap.current = !!detail?.playing && detail.trackIndex === 0
    }
    window.addEventListener('chronos:memory-play-state', onPlayback)
    return () => window.removeEventListener('chronos:memory-play-state', onPlayback)
  }, [])
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const x = event.clientX / Math.max(window.innerWidth, 1) * 2 - 1
      const y = 1 - event.clientY / Math.max(window.innerHeight, 1) * 2
      pointerNearHero.current = Math.abs(x) < 0.34 && Math.abs(y - 0.22) < 0.48
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => window.removeEventListener('pointermove', onPointerMove)
  }, [])
  useFrame(({ clock }, delta) => {
    const nearHero = pointerNearHero.current
    const pulse = reduced ? 0.18 : 0.15 + (Math.sin(clock.elapsedTime * 1.35) + 1) * 0.075
    senseLevel.current = THREE.MathUtils.damp(senseLevel.current, nearHero || playingFirstLeap.current ? 1 : 0, 2.8, delta)
    if (senseMaterial.current) senseMaterial.current.opacity = reduced ? 0.1 : 0.07 + senseLevel.current * (0.12 + pulse * 0.42)
    if (moteMaterial.current) moteMaterial.current.opacity = 0.10 + (playingFirstLeap.current ? 0.12 : 0)
    if (haloRing.current && !reduced) haloRing.current.rotation.z += delta * 0.045
    if (reduced) return
    if (reticles.current) {
      reticles.current.position.x = THREE.MathUtils.damp(reticles.current.position.x, pointer.current.x * 0.13, 3, delta)
      reticles.current.position.y = THREE.MathUtils.damp(reticles.current.position.y, pointer.current.y * 0.09, 3, delta)
    }
    if (leftArc.current) leftArc.current.rotation.y = Math.sin(clock.elapsedTime * 0.15) * 0.12
    if (rightArc.current) rightArc.current.rotation.y = -Math.sin(clock.elapsedTime * 0.15) * 0.12
  })
  return <>
    <mesh position={[-2.5, -1.8, -4.4]} scale={[15, 2.1, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={halo} color="#8DAFC3" transparent opacity={0.055}
        blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </mesh>
    <mesh position={[3.2, -1.4, -5.2]} scale={[11, 1.8, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={halo} color="#4ECDC4" transparent opacity={0.035}
        blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </mesh>
    <mesh position={[0, 0.25, -1.8]}>
      <planeGeometry args={[5.8, 6.5]} />
      <meshBasicMaterial map={backdrop} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </mesh>
    <group position={[0, 0.5, -0.8]} scale={[1, 1.2, 1]}>
      <mesh ref={leftArc} geometry={geometry.arc} rotation={[0, 0, Math.PI * 0.64]}>
        <meshBasicMaterial color="#4ECDC4" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <mesh ref={rightArc} geometry={geometry.arc} rotation={[0, 0, -Math.PI * 0.34]}>
        <meshBasicMaterial color="#E5A93C" transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>
    <group ref={reticles} position={[0, 0, -1.2]}>
      <lineSegments geometry={geometry.ticks}><lineBasicMaterial color="#4ECDC4" transparent opacity={0.32} depthWrite={false} /></lineSegments>
    </group>
    <lineSegments geometry={atmosphere.webGeometry} frustumCulled={false}>
      <lineBasicMaterial color="#B8C7D3" transparent opacity={0.095} depthWrite={false} />
    </lineSegments>
    <lineSegments geometry={atmosphere.senseGeometry}>
      <lineBasicMaterial ref={senseMaterial} color="#E45B69" transparent opacity={0.13} depthWrite={false} />
    </lineSegments>
    <group ref={haloRing} position={[0, 2.05, -1.05]} scale={[1.42, 0.84, 1]}>
      <mesh>
        <torusGeometry args={[0.82, 0.008, 4, 96]} />
        <meshBasicMaterial color="#6FA7D8" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 3]}>
        <torusGeometry args={[0.82, 0.004, 4, 96, Math.PI * 0.62]} />
        <meshBasicMaterial color="#D94B5C" transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
    <points geometry={atmosphere.moteGeometry}>
      <pointsMaterial ref={moteMaterial} color="#9CBBCB" size={0.025} transparent opacity={0.1} depthWrite={false} sizeAttenuation />
    </points>
    {[
      { color: '#4ECDC4', position: [0, -1.72, 0] as [number, number, number], size: [8, 6] as [number, number], opacity: 0.42 },
      { color: '#E5A93C', position: [0, -1.70, -0.25] as [number, number, number], size: [4.8, 4.8] as [number, number], opacity: 0.32 },
    ].map(({ color, position, size, opacity }) => <mesh key={color} position={position} rotation={[-Math.PI * 0.42, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>)}
  </>
}
