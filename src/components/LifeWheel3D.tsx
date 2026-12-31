import React, { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { WheelAxis } from '../hooks/useBurdenModules'

export interface LifeWheel3DProps {
  scores: Record<WheelAxis, number>
  hoveredAxis?: WheelAxis | null
}

const AXES: Array<{ key: WheelAxis; label: string }> = [
  { key: 'mind', label: 'MIND' },
  { key: 'body', label: 'BODY' },
  { key: 'craft', label: 'CRAFT' },
  { key: 'money', label: 'MONEY' },
  { key: 'discipline', label: 'DISCIPLINE' },
  { key: 'peace', label: 'PEACE' },
]

const MAX_R = 1.65
const CYAN = new THREE.Color('#36CFC3')
const CRIMSON = new THREE.Color('#FF5A5F')

function OrbitalWheelScene({ scores, hoveredAxis }: LifeWheel3DProps) {
  const groupRef = useRef<THREE.Group>(null)
  const polyGeoRef = useRef<THREE.BufferGeometry>(null)
  const ringGeoRef = useRef<THREE.BufferGeometry>(null)
  const nodeRefs = useRef<Array<THREE.Mesh | null>>([])
  const smoothed = useRef<number[]>(AXES.map(a => Math.max(0.5, Math.min(10, scores[a.key] ?? 5))))

  const baseDirs = useMemo(
    () =>
      AXES.map((_, i) => {
        const angle = (i / AXES.length) * Math.PI * 2 - Math.PI / 2
        return new THREE.Vector3(Math.cos(angle), Math.sin(angle) * 0.16, Math.sin(angle)).normalize()
      }),
    [],
  )

  const initialPositions = useMemo(() => {
    const arr = new Float32Array((AXES.length * 3) * 3) // fan triangles from center
    return arr
  }, [])

  const outlinePositions = useMemo(() => new Float32Array((AXES.length + 1) * 3), [])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const k = 1 - Math.exp(-8 * Math.min(delta, 0.05))

    const pts: THREE.Vector3[] = []
    for (let i = 0; i < AXES.length; i++) {
      const target = Math.max(0.5, Math.min(10, scores[AXES[i].key] ?? 5))
      smoothed.current[i] = THREE.MathUtils.lerp(smoothed.current[i], target, k)
      const r = 0.35 + (smoothed.current[i] / 10) * (MAX_R - 0.35)
      const p = baseDirs[i].clone().multiplyScalar(r)
      pts.push(p)

      const mesh = nodeRefs.current[i]
      if (mesh) {
        mesh.position.copy(p)
        const isLow = target <= 3
        const isHover = hoveredAxis === AXES[i].key
        const pulse = isLow ? 1 + Math.sin(t * 4.2) * 0.16 : 1
        const scale = (isHover ? 1.45 : hoveredAxis ? 0.8 : 1) * pulse
        mesh.scale.setScalar(scale)
      }
    }

    if (polyGeoRef.current) {
      const attr = polyGeoRef.current.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < AXES.length; i++) {
        const a = pts[i]
        const b = pts[(i + 1) % AXES.length]
        attr.setXYZ(i * 3, 0, 0, 0)
        attr.setXYZ(i * 3 + 1, a.x, a.y, a.z)
        attr.setXYZ(i * 3 + 2, b.x, b.y, b.z)
      }
      attr.needsUpdate = true
    }

    if (ringGeoRef.current) {
      const attr = ringGeoRef.current.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < AXES.length; i++) {
        attr.setXYZ(i, pts[i].x, pts[i].y, pts[i].z)
      }
      attr.setXYZ(AXES.length, pts[0].x, pts[0].y, pts[0].z)
      attr.needsUpdate = true
    }
  })

  return (
    <group ref={groupRef}>
      {/* Smoked-obsidian core sphere + subtle cyan wireframe */}
      <mesh>
        <icosahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color="#0B101B" roughness={0.35} metalness={0.75} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshBasicMaterial color="#36CFC3" wireframe transparent opacity={0.22} />
      </mesh>

      {/* Outer subtle reference ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[MAX_R - 0.015, MAX_R, 64]} />
        <meshBasicMaterial color="#36CFC3" transparent opacity={0.14} side={THREE.DoubleSide} />
      </mesh>

      {/* Inner translucent score polygon */}
      <mesh>
        <bufferGeometry ref={polyGeoRef}>
          <bufferAttribute attach="attributes-position" args={[initialPositions, 3]} />
        </bufferGeometry>
        <meshBasicMaterial color={CYAN} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Outer glowing score loop */}
      <line>
        <bufferGeometry ref={ringGeoRef}>
          <bufferAttribute attach="attributes-position" args={[outlinePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#36CFC3" transparent opacity={0.78} />
      </line>

      {/* 6 Radial spokes + glowing axis nodes */}
      {AXES.map((axis, i) => {
        const val = scores[axis.key] ?? 5
        const isLow = val <= 3
        const isHover = hoveredAxis === axis.key
        const color = isLow ? CRIMSON : CYAN
        const tip = baseDirs[i].clone().multiplyScalar(MAX_R + 0.34)
        return (
          <group key={axis.key}>
            <mesh
              ref={el => {
                nodeRefs.current[i] = el
              }}
            >
              <sphereGeometry args={[isHover ? 0.095 : 0.075, 16, 16]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <Html position={[tip.x, tip.y, tip.z]} center style={{ pointerEvents: 'none' }}>
              <span
                style={{
                  font: "600 9px/1 'JetBrains Mono', monospace",
                  letterSpacing: '0.1em',
                  color: isLow ? '#FF5A5F' : isHover ? '#FFFFFF' : '#91A0B2',
                  textShadow: isLow ? '0 0 8px rgba(255,90,95,0.6)' : isHover ? '0 0 8px rgba(54,207,195,0.75)' : 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                {axis.label}
              </span>
            </Html>
          </group>
        )
      })}
    </group>
  )
}

export function LifeWheel3D({ scores, hoveredAxis = null }: LifeWheel3DProps) {
  return (
    <div style={{ width: '100%', height: 290, position: 'relative', touchAction: 'pan-y' }}>
      <Canvas
        camera={{ position: [0, 2.25, 3.35], fov: 36 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true }}
        style={{ background: 'transparent' }}
      >
        <ambientLight intensity={0.7} />
        <pointLight position={[3, 4, 3]} intensity={1.8} color="#36CFC3" />
        <pointLight position={[-3, -2, -2]} intensity={0.9} color="#FF5A5F" />
        <OrbitalWheelScene scores={scores} hoveredAxis={hoveredAxis} />
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate
          autoRotateSpeed={0.9}
          enableDamping
          dampingFactor={0.06}
        />
      </Canvas>
    </div>
  )
}

export default LifeWheel3D
