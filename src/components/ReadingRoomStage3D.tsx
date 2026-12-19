import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SpatialStage, useStageFrame, type StageMotion } from './SpatialStage'

type Book = { id: string; title: string; pages: number; total: number }
type Props = { books: Book[]; selected: string; onSelect: (id: string) => void }

function Library({ books, selected, onSelect, motion }: Props & { motion: StageMotion }) {
  const group = useRef<THREE.Group>(null)
  useStageFrame(motion, group)
  const ticks = useMemo(() => {
    const vertices: number[] = []
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24
      const x = Math.cos(a) * 0.74, y = Math.sin(a) * 0.74
      vertices.push(x-0.025,y-0.008,0,x+0.025,y-0.008,0,x+0.025,y+0.008,0,
        x-0.025,y-0.008,0,x+0.025,y+0.008,0,x-0.025,y+0.008,0)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    return geometry
  }, [])
  useEffect(() => () => ticks.dispose(), [ticks])
  const maxPages = Math.max(1, ...books.map(b => b.total))
  return <group ref={group}>
    <group position={[0, -1.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {[0.62, 0.82, 2.2].map(r => <mesh key={r}>
        <ringGeometry args={[r, r + 0.012, 96]}/><meshBasicMaterial color="#4ECDC4" transparent opacity={0.65}/>
      </mesh>)}
      <mesh geometry={ticks}><meshBasicMaterial color="#4ECDC4" side={THREE.DoubleSide}/></mesh>
      <mesh><circleGeometry args={[0.59, 48]}/><meshStandardMaterial color="#14262c" metalness={0.45} roughness={0.35}/></mesh>
      <mesh position={[0, 0, 0.015]} rotation={[0, 0, Math.PI / 4]}><planeGeometry args={[0.24, 0.24]}/><meshBasicMaterial color="#4ECDC4"/></mesh>
    </group>
    {books.map((book, i) => {
      const angle = books.length === 1 ? 0 : -1.18 + i / (books.length - 1) * 2.36
      const height = 0.65 + 1.75 * Math.max(0, book.total) / maxPages
      const thickness = Math.max(0.08, Math.min(0.4, book.total / maxPages * 0.4))
      const progress = Math.max(0, Math.min(1, book.pages / Math.max(1, book.total)))
      const color = selected === book.id ? '#E5A93C' : '#4ECDC4'
      return <group key={book.id} position={[Math.sin(angle) * 2.05, -1.08 + height / 2, -Math.cos(angle) * 1.55 + 0.4]}
        rotation={[0, -angle * 0.4, 0]} onClick={e => { e.stopPropagation(); onSelect(book.id) }}>
        <mesh><boxGeometry args={[Math.min(0.7, 2.8 / Math.max(3, books.length)), height, thickness]}/>
          <meshStandardMaterial color="#17232d" metalness={0.55} roughness={0.3} emissive={color} emissiveIntensity={selected === book.id ? 0.14 : 0.025}/>
        </mesh>
        <mesh position={[0, -height / 2 + height * progress / 2, thickness / 2 + 0.006]}>
          <planeGeometry args={[0.035, Math.max(0.001, height * progress)]}/><meshBasicMaterial color={color}/>
        </mesh>
      </group>
    })}
  </group>
}

export default function ReadingRoomStage3D(props: Props) {
  return <SpatialStage>{motion => <Library {...props} motion={motion}/>}</SpatialStage>
}
