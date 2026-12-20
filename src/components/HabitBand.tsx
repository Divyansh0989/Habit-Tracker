import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'

type Props = {
  name: string
  days: Record<number, string | undefined>
  index: number
  radius: number
  width: number
  dayCount: number
  month: string
  onHover: (label: string) => void
  onWedge: (day: number) => void
}

// Each band uses one draw call and retains per-day raycast instance IDs.
export const HabitBand = memo(function HabitBand({ name, days, index, radius, width, dayCount, month, onHover, onWedge }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const hovered = useRef(-1)
  const invalidate = useThree(s => s.invalidate)
  const canvas = useThree(s => s.gl.domElement)
  const resources = useMemo(() => ({
    geometry: new THREE.RingGeometry(radius, radius + width, 6, 1, Math.PI / 2 - Math.PI * 2 / dayCount + 0.012, Math.PI * 2 / dayCount - 0.024),
    matrix: new THREE.Matrix4(),
    color: new THREE.Color(),
    colors: {
      completed: new THREE.Color(index % 2 ? '#4ECDC4' : '#E5A93C'),
      partial: new THREE.Color('#967b45'),
      empty: new THREE.Color('#26333d'),
      hover: new THREE.Color('#ffffff'),
    },
  }), [radius, width, dayCount, index])
  useEffect(() => () => resources.geometry.dispose(), [resources])
  const colorFor = (day: number) => days[day] === 'Completed' ? resources.colors.completed
    : days[day] === 'Partial' ? resources.colors.partial : resources.colors.empty
  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    for (let i = 0; i < dayCount; i++) {
      target.setMatrixAt(i, resources.matrix.makeRotationZ(-i * Math.PI * 2 / dayCount))
      target.setColorAt(i, i === hovered.current ? resources.colors.hover : colorFor(i + 1))
    }
    target.instanceMatrix.needsUpdate = true
    if (target.instanceColor) target.instanceColor.needsUpdate = true
    target.computeBoundingSphere()
    invalidate()
  }, [days, dayCount, resources, invalidate])
  const highlight = (next: number) => {
    const target = mesh.current
    if (!target || next === hovered.current) return
    const setHeight = (i: number, height: number) => {
      resources.matrix.makeRotationZ(-i * Math.PI * 2 / dayCount)
      resources.matrix.setPosition(0, 0, height)
      target.setMatrixAt(i, resources.matrix)
    }
    if (hovered.current >= 0) {
      target.setColorAt(hovered.current, colorFor(hovered.current + 1))
      setHeight(hovered.current, 0)
    }
    hovered.current = next
    if (next >= 0) {
      target.setColorAt(next, resources.colors.hover)
      setHeight(next, 0.035)
    }
    target.instanceMatrix.needsUpdate = true
    canvas.style.cursor = next >= 0 ? 'pointer' : ''
    if (target.instanceColor) target.instanceColor.needsUpdate = true
    onHover(next < 0 ? '' : name + ' · ' + month + '-' + String(next + 1).padStart(2, '0') + ' · ' + (days[next + 1] || 'Pending'))
    invalidate()
  }
  const pick = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return
    e.stopPropagation()
    highlight(e.instanceId)
  }
  return <instancedMesh ref={mesh} args={[resources.geometry, undefined, dayCount]} position={[0, 0, 0.015 + index * 0.003]}
    onPointerMove={pick} onPointerOut={() => highlight(-1)}
    onClick={e => { if (e.instanceId !== undefined) { e.stopPropagation(); onWedge(e.instanceId + 1) } }}>
    <meshBasicMaterial color="white" side={THREE.DoubleSide} toneMapped={false} />
  </instancedMesh>
})
