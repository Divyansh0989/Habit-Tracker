import React, { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { SpatialStage, useStageFrame, type StageMotion } from './SpatialStage'

type Entry = { mood: number; energy: number }
function Signal({ entry, motion }: { entry?: Entry; motion: StageMotion }) {
  const group = useRef<THREE.Group>(null)
  const bars = useRef<THREE.Group>(null)
  const instances = useRef<THREE.InstancedMesh>(null)
  useStageFrame(motion, group)
  const levels = useMemo(() => Array.from({ length: 48 }, (_, i) => {
    if (!entry) return 0
    const mood = Math.max(0, Math.min(10, entry.mood)) / 10
    const energy = Math.max(0, Math.min(10, entry.energy)) / 10
    return 0.08 + energy * (0.25 + 0.75 * Math.abs(Math.sin(i * (0.35 + energy * 0.5) + mood * Math.PI)))
  }), [entry])
  const matrix = useMemo(() => new THREE.Matrix4(), [])
  useLayoutEffect(() => {
    if (!instances.current) return
    for (let i = 0; i < levels.length; i++) {
      const a = i * Math.PI * 2 / levels.length
      matrix.makeScale(0.035, Math.max(0.025, levels[i] * 1.35), 0.035)
      matrix.setPosition(Math.cos(a) * 1.34, 0, Math.sin(a) * 1.34)
      instances.current.setMatrixAt(i, matrix)
    }
    instances.current.instanceMatrix.needsUpdate = true
    instances.current.computeBoundingSphere()
  }, [levels, matrix])
  useFrame(({ clock }) => {
    if (motion.reduced || !bars.current || !entry) return
    bars.current.scale.y = 1 + Math.sin(clock.elapsedTime * (0.6 + entry.energy * 0.15)) * 0.055
    if (group.current) group.current.scale.setScalar(1 + motion.scroll.current * 0.22)
  })
  const color = (entry?.energy ?? 0) > (entry?.mood ?? 0) ? '#E5A93C' : '#4ECDC4'
  return <group ref={group}>
    {[0.7, 1.05, 1.4, 1.72].map((r, i) => <mesh key={r} rotation={[Math.PI / 2 + i * 0.27, i * 0.2, 0]}>
      <torusGeometry args={[r, 0.006, 4, 96]}/><meshBasicMaterial color={i % 2 ? '#E5A93C' : '#4ECDC4'} transparent opacity={0.55}/>
    </mesh>)}
    <group ref={bars}>
      <instancedMesh ref={instances} args={[undefined, undefined, levels.length]}>
        <boxGeometry args={[1,1,1]}/><meshBasicMaterial color={entry ? color : '#34434c'} transparent opacity={0.85}/>
      </instancedMesh>
    </group>
  </group>
}
export default function DiarySignalStage3D({ entry }: { entry?: Entry }) {
  return <SpatialStage>{motion => <Signal entry={entry} motion={motion}/>}</SpatialStage>
}
