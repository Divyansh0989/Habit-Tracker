import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RainSystem3D } from './RainSystem3D'
import '../styles/new-york-night.css'

const DECK_Y = -0.055
const ROOF_EDGE = 6
const LANDMARK_ANGLES = [2.87, 0.75, 4.85]

function noise(seed: number) {
  return () => {
    seed = seed * 16807 % 2147483647
    return (seed - 1) / 2147483646
  }
}

function canvasTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx)
  return new THREE.CanvasTexture(canvas)
}

function makeWindows() {
  const random = noise(2409)
  const texture = canvasTexture(320, 512, ctx => {
    ctx.fillStyle = '#080d15'
    ctx.fillRect(0, 0, 320, 512)
    for (let row = 0; row < 32; row++) for (let col = 0; col < 20; col++) {
      const lit = random() > 0.58
      ctx.fillStyle = lit
        ? (random() > 0.29 ? '#D6A65D' : '#91A0B2')
        : '#172230'
      ctx.globalAlpha = lit ? 0.38 + random() * 0.52 : 0.7
      ctx.fillRect(col * 16 + 5, row * 16 + 5, 5 + random() * 2, 5)
    }
    ctx.globalAlpha = 1
  })
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  return texture
}

function makeRoofTextures() {
  const random = noise(6571)
  const color = canvasTexture(256, 256, ctx => {
    const image = ctx.createImageData(256, 256)
    for (let i = 0; i < image.data.length; i += 4) {
      const value = 24 + random() * 15
      image.data.set([value * 0.78, value * 0.92, value * 1.12, 255], i)
    }
    ctx.putImageData(image, 0, 0)
    ctx.strokeStyle = 'rgba(4,8,13,.65)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, 254, 254)
  })
  color.colorSpace = THREE.SRGBColorSpace
  const roughness = canvasTexture(256, 256, ctx => {
    ctx.fillStyle = '#aaa'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 36; i++) {
      const x = random() * 256, y = random() * 256, r = 8 + random() * 35
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
      gradient.addColorStop(0, 'rgba(65,65,65,.9)')
      gradient.addColorStop(1, 'rgba(90,90,90,0)')
      ctx.fillStyle = gradient
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  for (const texture of [color, roughness]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(12, 9)
  }
  return { color, roughness }
}

function Skyline({ reduced }: { reduced: boolean }) {
  const beacons = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  const windows = useMemo(makeWindows, [])
  const facadeMaterials = useMemo(() => {
    const facade = new THREE.MeshStandardMaterial({
      color: '#26364B', emissive: '#ffffff', emissiveMap: windows, emissiveIntensity: 0.7, roughness: 0.86,
    })
    const roof = new THREE.MeshStandardMaterial({ color: '#182333', roughness: 0.88 })
    return [facade, facade, roof, roof, facade, facade]
  }, [windows])
  const city = useMemo(() => {
    const random = noise(3882)
    const blocks: { x: number; y: number; z: number; w: number; h: number; d: number; angle: number }[] = []
    for (let layer = 0; layer < 3; layer++) {
      const radius = [13, 20, 32][layer]
      const count = Math.round(2 * Math.PI * radius / (2.1 + layer * 0.35))
      for (let i = 0; i < count; i++) {
        const angle = (i + random() * 0.12) * Math.PI * 2 / count
        const w = 0.9 + random() * 2.1
        const h = 3.1 + random() * (layer === 2 ? 7.5 : 4)
        const r = radius + random() * 0.8
        const x = Math.sin(angle) * r, z = Math.cos(angle) * r
        // Leave room for the stepped landmarks in the middle ring.
        if (layer === 1 && LANDMARK_ANGLES.some(a => Math.hypot(x - Math.sin(a) * 21, z - Math.cos(a) * 21) < 3.2)) continue
        blocks.push({ x, y: -4.2 + h / 2, z, w, h, d: 1.1 + random() * 1.1, angle })
      }
    }
    return blocks
  }, [])
  const matrices = useMemo(() => {
    const matrix = new THREE.Object3D()
    return city.flatMap(b => {
      const parts = [
        [b.x, b.y, b.z, b.w, b.h, b.d],
        [b.x, b.y + b.h / 2 + 0.2, b.z, b.w * 0.72, 0.4, b.d * 0.75],
        [b.x, b.y + b.h / 2 + 0.52, b.z, b.w * 0.42, 0.24, b.d * 0.5],
      ]
      return parts.map(([x, y, z, w, h, d]) => {
        matrix.position.set(x, y, z)
        matrix.rotation.y = b.angle
        matrix.scale.set(w, h, d)
        matrix.updateMatrix()
        return matrix.matrix.clone()
      })
    })
  }, [city])
  const buildings = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    if (!buildings.current) return
    matrices.forEach((matrix, i) => buildings.current!.setMatrixAt(i, matrix))
    buildings.current.instanceMatrix.needsUpdate = true
  }, [matrices])
  useEffect(() => () => {
    windows.dispose()
    new Set(facadeMaterials).forEach(material => material.dispose())
  }, [windows, facadeMaterials])
  useFrame(({ clock }) => {
    beacons.current.forEach((beacon, i) => beacon?.color.set('#E43B45').multiplyScalar(
      reduced ? 0.5 : 0.45 + 0.35 * Math.sin(clock.elapsedTime * 2 + i)))
  })
  return <>
    <instancedMesh ref={buildings} args={[undefined, facadeMaterials, matrices.length]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
    {/* Stepped Midtown landmarks around the horizon. */}
    {LANDMARK_ANGLES.map((angle, index) => <group key={angle}
      position={[Math.sin(angle) * 21, -4.2, Math.cos(angle) * 21]} rotation={[0, angle, 0]}>
      {[[2.6, 8.7, 2.2, 4.35], [1.8, 1.3, 1.6, 9.35], [1.1, 1.1, 1.1, 10.55], [0.55, 0.8, 0.55, 11.5]].map(([w, h, d, y], i) =>
        <mesh key={i} position={[0, y, 0]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#26364B" emissive="#ffffff" emissiveMap={windows} emissiveIntensity={0.8} />
        </mesh>)}
      <mesh position={[0, 12.35, 0]}>
        <cylinderGeometry args={[0.025, 0.1, 1.1, 8]} />
        <meshStandardMaterial color="#91A0B2" emissive="#D6A65D" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 12.92, 0]}>
        <sphereGeometry args={[0.09, 8, 6]} />
        <meshBasicMaterial ref={node => { beacons.current[index] = node }} color="#E43B45" />
      </mesh>
    </group>)}
  </>
}

function Rooftop({ reduced }: { reduced: boolean }) {
  const textures = useMemo(makeRoofTextures, [])
  const brick = useMemo(() => {
    const random = noise(714)
    const texture = canvasTexture(256, 64, ctx => {
      ctx.fillStyle = '#252b34'
      ctx.fillRect(0, 0, 256, 64)
      for (let row = 0; row < 4; row++) for (let col = -1; col < 8; col++) {
        const v = Math.round(43 + random() * 14)
        ctx.fillStyle = `rgb(${v + 5},${v},${v})`
        ctx.fillRect(col * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14)
      }
    })
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(12, 1)
    return texture
  }, [])
  useEffect(() => () => { textures.color.dispose(); textures.roughness.dispose(); brick.dispose() }, [textures, brick])
  const puddles = useMemo(() => {
    const random = noise(1982)
    return Array.from({ length: 34 }, () => ({
      x: (random() - 0.5) * (ROOF_EDGE * 2 - 0.6), z: (random() - 0.5) * (ROOF_EDGE * 2 - 0.6),
      sx: 0.12 + random() * 0.6, sz: 0.05 + random() * 0.25,
    })).filter(p => Math.hypot(p.x, p.z) > 1.25)
  }, [])
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, DECK_Y, 0]}>
      <planeGeometry args={[ROOF_EDGE * 2 + 0.3, ROOF_EDGE * 2 + 0.3]} />
      <meshStandardMaterial map={textures.color} roughnessMap={textures.roughness} roughness={0.72} metalness={0.25} />
    </mesh>
    <mesh position={[0, DECK_Y + 0.014, 0]}>
      <cylinderGeometry args={[1.09, 1.1, 0.028, 64]} />
      <meshStandardMaterial color="#172331" metalness={0.4} roughness={0.45} />
    </mesh>
    {puddles.map((p, i) => <mesh key={i} position={[p.x, DECK_Y + 0.002, p.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[p.sx, p.sz, 1]}>
      <circleGeometry args={[1, 16]} />
      <meshStandardMaterial color="#26364B" metalness={0.65} roughness={0.14} transparent opacity={0.55} depthWrite={false} />
    </mesh>)}
    {/* Four low walls close the deck without obscuring the stage. */}
    {[[0, -ROOF_EDGE, ROOF_EDGE * 2 + 0.22, 0.22], [0, ROOF_EDGE, ROOF_EDGE * 2 + 0.22, 0.22],
      [-ROOF_EDGE, 0, 0.22, ROOF_EDGE * 2], [ROOF_EDGE, 0, 0.22, ROOF_EDGE * 2]].map(([x, z, w, d], i) =>
      <group key={i} position={[x, DECK_Y, z]}>
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[w, 0.28, d]} />
          <meshStandardMaterial map={brick} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.29, 0]}>
          <boxGeometry args={[w + 0.05, 0.05, d + 0.05]} />
          <meshStandardMaterial color="#414957" roughness={0.65} />
        </mesh>
      </group>)}
    {/* Wooden water tank on a steel trestle. */}
    <group position={[-4.6, DECK_Y, -4.4]}>
      {[-1, 1].flatMap(x => [-1, 1].map(z => <mesh key={x + ',' + z} position={[x * 0.32, 0.48, z * 0.32]}>
        <cylinderGeometry args={[0.025, 0.035, 0.96, 6]} />
        <meshStandardMaterial color="#252e3b" metalness={0.65} />
      </mesh>))}
      {[-1, 1].flatMap(side => [-1, 1].map(diagonal =>
        <mesh key={side + ',' + diagonal} position={[0, 0.48, side * 0.32]} rotation={[0, 0, diagonal * 0.59]}>
          <cylinderGeometry args={[0.014, 0.014, 1.04, 5]} />
          <meshStandardMaterial color="#252e3b" metalness={0.65} />
        </mesh>))}
      <mesh position={[0, 1.27, 0]}>
        <cylinderGeometry args={[0.44, 0.44, 0.68, 16]} />
        <meshStandardMaterial color="#51443d" roughness={0.95} />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => {
        const angle = i / 16 * Math.PI * 2
        return <mesh key={i} position={[Math.cos(angle) * 0.441, 1.27, Math.sin(angle) * 0.441]}>
          <cylinderGeometry args={[0.006, 0.006, 0.67, 4]} />
          <meshStandardMaterial color="#302923" />
        </mesh>
      })}
      {[0.99, 1.27, 1.55].map(y => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.444, 0.018, 4, 24]} />
        <meshStandardMaterial color="#222b36" metalness={0.65} />
      </mesh>)}
      <mesh position={[0, 1.71, 0]}>
        <coneGeometry args={[0.49, 0.26, 16]} />
        <meshStandardMaterial color="#293340" metalness={0.5} />
      </mesh>
    </group>
    <group position={[4, DECK_Y, -4.7]}>
      {[0, 0.85].map(x => <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.7, 0.5, 0.55]} />
          <meshStandardMaterial color="#354355" metalness={0.55} roughness={0.55} />
        </mesh>
        {Array.from({ length: 5 }, (_, i) => <mesh key={i} position={[0, 0.12 + i * 0.065, 0.279]}>
          <boxGeometry args={[0.55, 0.017, 0.012]} />
          <meshStandardMaterial color="#111a26" />
        </mesh>)}
      </group>)}
      <mesh position={[0.4, 0.07, -0.43]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.055, 2.1, 8]} />
        <meshStandardMaterial color="#414d5b" metalness={0.7} roughness={0.4} />
      </mesh>
    </group>
    <group position={[-4.6, DECK_Y, 4.5]}>
      <mesh position={[0, 0.045, 0]}>
        <boxGeometry args={[1.05, 0.09, 0.85]} />
        <meshStandardMaterial color="#26364B" metalness={0.55} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.11, 0]} rotation={[0.04, 0, 0]}>
        <boxGeometry args={[0.94, 0.055, 0.75]} />
        <meshStandardMaterial color="#3a4655" metalness={0.6} roughness={0.45} />
      </mesh>
    </group>
    <group position={[4.8, DECK_Y, 4.5]}>
      <mesh position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.018, 0.035, 1.3, 8]} />
        <meshStandardMaterial color="#526174" metalness={0.7} />
      </mesh>
      {[0.75, 1, 1.22].map(y => <mesh key={y} position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.5, 6]} />
        <meshStandardMaterial color="#526174" metalness={0.7} />
      </mesh>)}
    </group>
    {/* Conduit runs follow the inside edges of the parapet. */}
    {[-1, 1].map(side => <mesh key={side} position={[side * 5.75, DECK_Y + 0.055, 0]}
      rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.035, 0.035, ROOF_EDGE * 2 - 0.5, 8]} />
      <meshStandardMaterial color="#414d5b" metalness={0.7} roughness={0.4} />
    </mesh>)}
    <RoofSplashes reduced={reduced} />
  </>
}

function RoofSplashes({ reduced }: { reduced: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const innerMesh = useRef<THREE.InstancedMesh>(null)
  const pool = useMemo(() => {
    const random = noise(201)
    const location = () => {
      let x: number, z: number
      do {
        x = (random() - 0.5) * (ROOF_EDGE * 2 - 0.5)
        z = (random() - 0.5) * (ROOF_EDGE * 2 - 0.5)
      } while (Math.hypot(x, z) < 1.3)
      return { x, z }
    }
    const drops = Array.from({ length: 60 }, () => ({
      ...location(), phase: random(), speed: 0.65 + random() * 0.55, size: 0.1 + random() * 0.09,
    }))
    return { drops, location, random }
  }, [])
  const geometry = useMemo(() => {
    const ring = new THREE.RingGeometry(0.89, 1, 32)
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(pool.drops.length), 1)
    alpha.setUsage(THREE.DynamicDrawUsage)
    ring.setAttribute('rippleAlpha', alpha)
    return ring
  }, [pool])
  const material = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1', transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide,
    })
    mat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float rippleAlpha;\nvarying float vRippleAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRippleAlpha = rippleAlpha;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRippleAlpha;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a *= vRippleAlpha;\n#include <opaque_fragment>')
    }
    return mat
  }, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, delta) => {
    if (!mesh.current || !innerMesh.current) return
    const alpha = geometry.getAttribute('rippleAlpha') as THREE.InstancedBufferAttribute
    pool.drops.forEach((drop, i) => {
      if (!reduced) drop.phase += Math.min(delta, 0.05) * drop.speed
      if (drop.phase >= 1) {
        drop.phase %= 1
        Object.assign(drop, pool.location())
        drop.size = 0.1 + pool.random() * 0.09
      }
      const t = drop.phase
      // Clear the puddle surface as well as the deck to avoid depth fighting.
      dummy.position.set(drop.x, DECK_Y + 0.008, drop.z)
      dummy.rotation.set(-Math.PI / 2, 0, 0)
      const radius = 0.008 + t * drop.size
      dummy.scale.setScalar(radius)
      dummy.updateMatrix()
      mesh.current!.setMatrixAt(i, dummy.matrix)
      dummy.scale.setScalar(radius * 0.58)
      dummy.updateMatrix()
      innerMesh.current!.setMatrixAt(i, dummy.matrix)
      alpha.setX(i, Math.pow(Math.sin(Math.PI * t), 0.7) * 0.32)
    })
    mesh.current.instanceMatrix.needsUpdate = true
    innerMesh.current.instanceMatrix.needsUpdate = true
    alpha.needsUpdate = true
  })
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <>
    <instancedMesh ref={mesh} args={[geometry, material, pool.drops.length]} frustumCulled={false} />
    <instancedMesh ref={innerMesh} args={[geometry, material, pool.drops.length]} frustumCulled={false} />
  </>
}

function Horizon() {
  const texture = useMemo(() => canvasTexture(16, 256, ctx => {
    const glow = ctx.createLinearGradient(0, 0, 0, 256)
    glow.addColorStop(0, '#080B13')
    glow.addColorStop(0.38, '#101A2A')
    glow.addColorStop(0.5, '#26364B')
    glow.addColorStop(0.64, '#101A2A')
    glow.addColorStop(1, '#080B13')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 16, 256)
  }), [])
  texture.colorSpace = THREE.SRGBColorSpace
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh renderOrder={-10}>
    <sphereGeometry args={[60, 32, 24]} />
    <meshBasicMaterial map={texture} side={THREE.BackSide} transparent opacity={0.7} depthWrite={false} fog={false} />
  </mesh>
}

export function NewYorkNightEnvironment({ reduced }: { reduced: boolean }) {
  return <>
    <Horizon />
    <Skyline reduced={reduced} />
    <Rooftop reduced={reduced} />
    <RainSystem3D reduced={reduced} />
  </>
}
