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
  const arcs = useRef<THREE.Group>(null)
  const geometry = useMemo(() => {
    const arc = (start: number, end: number) => {
      const points: number[] = []
      for (let i = 0; i < 96; i++) {
        for (const t of [i / 96, (i + 1) / 96]) {
          const angle = start + (end - start) * t
          points.push(1.95 * Math.cos(angle), 0.5 + 2.35 * Math.sin(angle), 0)
        }
      }
      return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    }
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
      left: arc(Math.PI * 0.63, Math.PI * 1.34),
      right: arc(-Math.PI * 0.34, Math.PI * 0.34),
      ticks: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3)),
    }
  }, [])
  useEffect(() => () => { geometry.left.dispose(); geometry.right.dispose(); geometry.ticks.dispose() }, [geometry])
  useFrame(({ clock }, delta) => {
    if (reduced) return
    if (reticles.current) {
      reticles.current.position.x = THREE.MathUtils.damp(reticles.current.position.x, pointer.current.x * 0.13, 3, delta)
      reticles.current.position.y = THREE.MathUtils.damp(reticles.current.position.y, pointer.current.y * 0.09, 3, delta)
    }
    if (arcs.current) arcs.current.rotation.y = Math.sin(clock.elapsedTime * 0.15) * 0.09
  })
  return <>
    <group ref={arcs} position={[0, 0, -0.8]}>
      <lineSegments geometry={geometry.left}><lineBasicMaterial color="#4ECDC4" transparent opacity={0.25} depthWrite={false} /></lineSegments>
      <lineSegments geometry={geometry.right}><lineBasicMaterial color="#E5A93C" transparent opacity={0.22} depthWrite={false} /></lineSegments>
    </group>
    <group ref={reticles} position={[0, 0, -1.2]}>
      <lineSegments geometry={geometry.ticks}><lineBasicMaterial color="#4ECDC4" transparent opacity={0.32} depthWrite={false} /></lineSegments>
    </group>
    {[
      { color: '#4ECDC4', position: [0, -1.72, 0] as [number, number, number], size: [8, 6] as [number, number], opacity: 0.42 },
      { color: '#E5A93C', position: [0, -1.70, -0.25] as [number, number, number], size: [4.8, 4.8] as [number, number], opacity: 0.32 },
    ].map(({ color, position, size, opacity }) => <mesh key={color} position={position} rotation={[-Math.PI * 0.42, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>)}
    {[-1, 1].map(side => <mesh key={side} position={[side * 1.65, 0.35, -2.4]} rotation={[0, 0, side * 0.32]}>
      <planeGeometry args={[0.85, 7]} />
      <meshBasicMaterial map={halo} color={side < 0 ? '#4ECDC4' : '#E5A93C'} transparent opacity={0.10} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>)}
  </>
}
