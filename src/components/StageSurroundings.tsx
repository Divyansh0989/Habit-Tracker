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
  useFrame(({ clock }, delta) => {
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
    {[
      { color: '#4ECDC4', position: [0, -1.72, 0] as [number, number, number], size: [8, 6] as [number, number], opacity: 0.42 },
      { color: '#E5A93C', position: [0, -1.70, -0.25] as [number, number, number], size: [4.8, 4.8] as [number, number], opacity: 0.32 },
    ].map(({ color, position, size, opacity }) => <mesh key={color} position={position} rotation={[-Math.PI * 0.42, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>)}
  </>
}
