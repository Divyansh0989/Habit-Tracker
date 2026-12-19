import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { SpatialStage, useStageFrame, type StageMotion } from './SpatialStage'

export type Beacon = { id: string; text: string; kind: 'directive' | 'goal' }
type Props = { nodes: Beacon[]; selected: string; onSelect: (id: string) => void }
function Constellation({ nodes, selected, onSelect, motion, anchor }: Props & { motion: StageMotion; anchor: React.RefObject<HTMLDivElement | null> }) {
  const group = useRef<THREE.Group>(null)
  const projected = useMemo(() => new THREE.Vector3(), [])
  const selectedIndex = useMemo(() => nodes.findIndex(n => n.id === selected), [nodes, selected])
  const left = useRef(false)
  const { camera, size } = useThree()
  useStageFrame(motion, group)
  useFrame(({ clock }) => {
    if (group.current && !motion.reduced) {
      group.current.rotation.z = Math.sin(clock.elapsedTime * 0.35) * 0.035
      group.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 0.8) * 0.008)
    }
    if (!group.current || !anchor.current || selectedIndex < 0) return
    group.current.updateWorldMatrix(true, false)
    projected.copy(map.points[selectedIndex]).applyMatrix4(group.current.matrixWorld).project(camera)
    const x = (projected.x + 1) * size.width / 2
    const y = (1 - projected.y) * size.height / 2
    anchor.current.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    const nextLeft = x > size.width - 180
    if (nextLeft !== left.current) {
      left.current = nextLeft
      anchor.current.classList.toggle('is-left', nextLeft)
    }
  })
  const map = useMemo(() => {
    const points = nodes.map((_, i) => {
      const y = 1 - (i + 0.5) / Math.max(1, nodes.length) * 2
      const r = Math.sqrt(1 - y * y)
      const a = i * Math.PI * (3 - Math.sqrt(5))
      return new THREE.Vector3(Math.cos(a) * r * 1.65, y * 1.65, Math.sin(a) * r * 1.65)
    })
    const edges: [number, number][] = []
    points.forEach((p, i) => {
      const nearest = points.map((q, j) => ({ j, d: p.distanceToSquared(q) }))
        .filter(q => q.j !== i).sort((a, b) => a.d - b.d).slice(0, 2)
      nearest.forEach(({ j }) => { if (!edges.some(([a, b]) => a === j && b === i || a === i && b === j)) edges.push([i, j]) })
    })
    return { points, edges }
  }, [nodes])
  return <group ref={group}>
    <mesh><sphereGeometry args={[1.85, 16, 12]}/><meshBasicMaterial color="#4ECDC4" wireframe transparent opacity={0.035}/></mesh>
    {map.edges.map(([a, b]) => <Edge key={a + ':' + b} a={map.points[a]} b={map.points[b]}
      lit={nodes[a].id === selected || nodes[b].id === selected}/>)}
    {map.points.map((p, i) => <group key={nodes[i].id} position={p} onClick={e => { e.stopPropagation(); onSelect(nodes[i].id) }}>
      <mesh><sphereGeometry args={[nodes[i].id === selected ? 0.13 : 0.085, 16, 12]}/>
        <meshBasicMaterial color={nodes[i].kind === 'directive' ? '#E5A93C' : '#4ECDC4'}/></mesh>
      <mesh><sphereGeometry args={[0.19, 12, 8]}/><meshBasicMaterial color="#4ECDC4" transparent opacity={0.12} depthWrite={false}/></mesh>
    </group>)}
  </group>
}
function Edge({ a, b, lit }: { a: THREE.Vector3; b: THREE.Vector3; lit: boolean }) {
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints([a, b]), [a, b])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <lineSegments geometry={geometry}><lineBasicMaterial color={lit ? '#E5A93C' : '#4ECDC4'} transparent opacity={lit ? 0.85 : 0.25}/></lineSegments>
}
export default function VaultConstellationStage3D(props: Props) {
  const anchor = useRef<HTMLDivElement>(null)
  const selected = props.nodes.find(n=>n.id===props.selected)
  return <div className="beacon-stage-shell">
    <SpatialStage>{motion => <Constellation {...props} motion={motion} anchor={anchor}/>}</SpatialStage>
    {selected&&<div className="beacon-anchor" ref={anchor}><div className="beacon-callout"><small>ACTIVE BEACON</small><span>{selected.text}</span></div></div>}
  </div>
}
