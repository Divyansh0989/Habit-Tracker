import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Physics, RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'

function Droplet({ index }: { index: number }) {
  const material = useRef<THREE.MeshBasicMaterial>(null)
  const angle = index * Math.PI * 2 / 12
  const x = Math.cos(angle), z = Math.sin(angle)
  const velocity = useMemo(() => ({ x: x * 0.75, y: 0.65 + (index % 3) * 0.14, z: z * 0.75 }), [x, z, index])
  const launch = (body: RapierRigidBody | null) => {
    if (body) body.setLinvel(velocity, true)
  }
  useFrame(({ clock }, delta) => {
    // Fade independently of the character animation.
    if (material.current) material.current.opacity = Math.max(0, material.current.opacity - delta * 0.65)
  })
  return <RigidBody ref={launch} colliders="ball" restitution={0.15} friction={0.8}
    position={[x * 0.19, 0.025, z * 0.19]} linearDamping={0.7}>
    <mesh>
      <sphereGeometry args={[0.012, 6, 4]} />
      <meshBasicMaterial ref={material} color={index % 2 ? '#36CFC3' : '#D6A65D'} transparent opacity={0.48} depthWrite={false} />
    </mesh>
  </RigidBody>
}

export default function LandingPhysics({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onComplete, 1800)
    return () => window.clearTimeout(timer)
  }, [onComplete])
  return <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60}>
    <RigidBody type="fixed" colliders={false} position={[0, -0.035, 0]}>
      <CuboidCollider args={[0.8, 0.035, 0.8]} />
    </RigidBody>
    {Array.from({ length: 12 }, (_, index) => <Droplet key={index} index={index} />)}
  </Physics>
}
