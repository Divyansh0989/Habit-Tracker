import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

// Use Math.PI if facing backward, or ±Math.PI / 2 if facing sideways.
const MODEL_Y_ROTATION = 0
const MODEL_URL = '/models/spiderman.glb'
type HabitRing = { id: string; name: string; days: Record<number, string | undefined> }
type Props = {
  rings: HabitRing[]
  dayCount: number
  month: string
  focusRunning: boolean
  onWedge: (id: string, day: number) => void
  fallback: React.ReactNode
}

class StageBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Model({ reduced, focusRunning }: { reduced: boolean; focusRunning: boolean }) {
  const gltf = useGLTF(MODEL_URL)
  const group = useRef<THREE.Group>(null)
  const { actions, names } = useAnimations(gltf.animations, group)
  const normalized = useMemo(() => {
    const obj = clone(gltf.scene)
    obj.traverse(node => {
      if (node instanceof THREE.Mesh) {
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        if (materials.every(material => material.name === 'Transparent')) node.visible = false
        node.frustumCulled = false
      }
    })
    obj.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(obj)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const extent = Math.max(size.x, size.y, size.z)
    return { obj, scale: extent > 0 ? 2.6 / extent : 1, offset: [-center.x, -box.min.y, -center.z] as [number, number, number] }
  }, [gltf.scene])
  useEffect(() => {
    if (reduced || !names.length) return
    const action = actions[names[0]]
    action?.reset().play()
    return () => { action?.stop() }
  }, [actions, names, reduced])
  useFrame(({ clock, pointer }, delta) => {
    if (!group.current) return
    const target = reduced ? 0 : pointer.x * 0.14
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, MODEL_Y_ROTATION + target, 4, delta)
    // Scale around the grounded origin so the feet stay on the plate.
    group.current.scale.y = !reduced && !names.length ? 1 + Math.sin(clock.elapsedTime * 1.6) * 0.004 : 1
  })
  return <group position={[0, -1.2, 0]}><group ref={group}>
    <group scale={normalized.scale}><primitive object={normalized.obj} position={normalized.offset} /></group>
  </group></group>
}

function Lights({ focusRunning }: { focusRunning: boolean }) {
  const rim = useRef<THREE.DirectionalLight>(null)
  const bounce = useRef<THREE.PointLight>(null)
  const colors = useMemo(() => ({ cyan: new THREE.Color('#4ECDC4'), amber: new THREE.Color('#E5A93C') }), [])
  useFrame((_, delta) => {
    if (rim.current) rim.current.color.lerp(focusRunning ? colors.amber : colors.cyan, 1 - Math.exp(-3 * delta))
    if (bounce.current) bounce.current.intensity = THREE.MathUtils.damp(bounce.current.intensity, focusRunning ? 1.5 : 0.9, 3, delta)
  })
  return <>
    <ambientLight color="#5B7387" intensity={0.45} />
    <directionalLight color="#FFE2B5" intensity={1.4} position={[3, 5, 5]} />
    <directionalLight ref={rim} color="#4ECDC4" intensity={1.8} position={[-3, 2, -3]} />
    <pointLight ref={bounce} color="#E5A93C" intensity={0.9} position={[0, -1, 0.4]} />
  </>
}

function CameraFit() {
  const { camera, size, invalidate } = useThree()
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const distance = Math.max(8.8, 2.45 * 1.12 / (Math.tan(THREE.MathUtils.degToRad(18)) * aspect))
    camera.position.set(0, 1.85, Math.max(aspect < 0.85 ? 9.5 : 8.8, distance))
    camera.lookAt(0, -0.1, 0)
    controls.current?.target.set(0, -0.1, 0)
    controls.current?.update()
    invalidate()
  }, [camera, size.width, size.height, invalidate])
  return <OrbitControls ref={controls} enableZoom={false} enablePan={false} target={[0, -0.1, 0]}
    maxPolarAngle={Math.PI * 0.56} minPolarAngle={Math.PI * 0.24}
    maxAzimuthAngle={0.6} minAzimuthAngle={-0.6} enableDamping dampingFactor={0.06} />
}

function Pedestal({ rings, dayCount, onWedge, onHover }: Pick<Props, 'rings' | 'dayCount' | 'onWedge'> & {
  onHover: (value: string) => void
}) {
  const [hover, setHover] = useState('')
  const width = Math.min(0.13, 1.35 / Math.max(1, rings.length) * 0.72)
  return <group position={[0, -1.25, 0]} rotation={[-Math.PI * 0.42, 0, 0]}>
    <mesh><circleGeometry args={[0.66, 64]} /><meshBasicMaterial color="#101b22" side={THREE.DoubleSide} /></mesh>
    {[0.68, 2.15, 2.26].map(r => <mesh key={r}>
      <ringGeometry args={[r, r + 0.012, 128]} /><meshBasicMaterial color="#4ECDC4" transparent opacity={0.42} side={THREE.DoubleSide} />
    </mesh>)}
    {rings.map((ring, j) => Array.from({ length: dayCount }, (_, i) => {
      const radius = 0.8 + j * (1.25 / Math.max(1, rings.length - 1))
      const angle = 2 * Math.PI / dayCount
      const id = ring.id + '_' + i
      const status = ring.days[i + 1]
      const color = status === 'Completed' ? (j % 2 ? '#4ECDC4' : '#E5A93C') : status === 'Partial' ? '#967b45' : '#26333d'
      return <mesh key={id} position={[0, 0, 0.015 + j * 0.003]}
        onPointerOver={e => { e.stopPropagation(); setHover(id); onHover(ring.name + ' · Day ' + (i + 1) + ' · ' + (status || 'Empty')) }}
        onPointerOut={() => { setHover(''); onHover('') }}
        onClick={e => { e.stopPropagation(); onWedge(ring.id, i + 1) }}>
        <ringGeometry args={[radius, radius + width, 6, 1, Math.PI / 2 - (i + 1) * angle + 0.012, angle - 0.024]} />
        <meshBasicMaterial color={hover === id ? '#ffffff' : color} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    }))}
  </group>
}

export function SpidermanCenterpiece3D({ rings, dayCount, month, focusRunning, onWedge, fallback }: Props) {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hover, setHover] = useState('')
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduced(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return <div className="spiderman-stage">
    <StageBoundary fallback={fallback}>
      <Canvas camera={{ position: [0, 1.85, 7.2], fov: 36 }} dpr={[1, 1.5]}
        frameloop={reduced ? 'demand' : 'always'} gl={{ antialias: true, alpha: true }}
        fallback={fallback}>
        <CameraFit />
        <Lights focusRunning={focusRunning} />
        <Pedestal rings={rings} dayCount={dayCount} onWedge={onWedge} onHover={setHover} />
        <Suspense fallback={null}><Model reduced={reduced} focusRunning={focusRunning} /></Suspense>
      </Canvas>
    </StageBoundary>
    <div className="stage-caption" aria-live="polite">{hover || month + ' · Drag to orbit · Select a day ring'}</div>
  </div>
}

if (typeof window !== 'undefined') useGLTF.preload(MODEL_URL)
