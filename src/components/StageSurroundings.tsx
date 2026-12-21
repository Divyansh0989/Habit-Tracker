import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

type Props = {
  halo: THREE.Texture
  reduced: boolean
  frozen?: boolean
  pointer: React.RefObject<{ x: number; y: number }>
}

export function StageSurroundings({ halo, reduced, frozen = false, pointer }: Props) {
  const reticles = useRef<THREE.Group>(null)
  const leftArc = useRef<THREE.Mesh>(null)
  const rightArc = useRef<THREE.Mesh>(null)
  const haloRing = useRef<THREE.Group>(null)
  const senseMaterial = useRef<THREE.LineBasicMaterial>(null)
  const moteMaterial = useRef<THREE.PointsMaterial>(null)
  const polaroids = useRef<(THREE.Group | null)[]>([])
  const polaroidMaterials = useRef<(THREE.LineBasicMaterial | null)[]>([])
  const beams = useRef<(THREE.Group | null)[]>([])
  const activeTrack = useRef(-1)
  const glitchUntil = useRef(0)
  const glitchCyan = useRef<THREE.LineBasicMaterial>(null)
  const glitchRed = useRef<THREE.LineBasicMaterial>(null)
  const equalizer = useRef<THREE.InstancedMesh>(null)
  const playingFirstLeap = useRef(false)
  const senseLevel = useRef(0)
  const pointerNearHero = useRef(false)
  const sensePulseUntil = useRef(0)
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
  const halftone = useMemo(() => {
    const size = 128
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * 2 - 1, v = y / size * 2 - 1
      const dx = ((x % 9) - 4) / 4, dy = ((y % 9) - 4) / 4
      const dot = Math.max(0, 1 - Math.hypot(dx, dy) / 0.42)
      const fade = Math.max(0, 1 - Math.hypot(u * 0.7, v * 0.72)) ** 1.6
      const i = (y * size + x) * 4
      const mix = (u + 1) * 0.5
      pixels[i] = Math.round(226 * (1 - mix) + 54 * mix)
      pixels[i + 1] = Math.round(58 * (1 - mix) + 151 * mix)
      pixels[i + 2] = Math.round(77 * (1 - mix) + 220 * mix)
      pixels[i + 3] = Math.round(255 * dot * fade * 0.38)
    }
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
    texture.needsUpdate = true
    return texture
  }, [])
  const beamTexture = useMemo(() => {
    const width = 32, height = 128, pixels = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const u = (x / (width - 1) - 0.5) * 2, v = y / (height - 1)
      const alpha = Math.exp(-(u * u) * 7) * Math.sin(Math.PI * v) ** 0.65
      const i = (y * width + x) * 4
      pixels[i] = 255; pixels[i + 1] = 255; pixels[i + 2] = 255; pixels[i + 3] = Math.round(alpha * 255)
    }
    const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat)
    texture.needsUpdate = true
    return texture
  }, [])
  const palette = useMemo(() => [new THREE.Color('#4ECDC4'), new THREE.Color('#E5A93C'),
    new THREE.Color('#D64B5A'), new THREE.Color('#91A8D5'), new THREE.Color('#E8CDA2')], [])
  useEffect(() => () => { backdrop.dispose(); halftone.dispose(); beamTexture.dispose() }, [backdrop, halftone, beamTexture])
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
  const atmosphere = useMemo(() => {
    const web: number[] = []
    const radius = 4.8
    for (let spoke = 0; spoke < 24; spoke++) {
      const a = spoke * Math.PI * 2 / 24
      web.push(Math.cos(a) * 0.48, -1.73, Math.sin(a) * 0.48,
        Math.cos(a) * radius, -1.73, Math.sin(a) * radius)
    }
    for (const r of [0.9, 1.35, 1.85, 2.45, 3.1, 3.85, 4.55]) {
      for (let i = 0; i < 96; i++) {
        const a = i * Math.PI * 2 / 96, b = (i + 1) * Math.PI * 2 / 96
        web.push(Math.cos(a) * r, -1.731, Math.sin(a) * r,
          Math.cos(b) * r, -1.731, Math.sin(b) * r)
      }
    }
    const webGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(web, 3))
    const verticalWeb: number[] = []
    const webRadius = 2.35, spokes = 24
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = spoke * Math.PI * 2 / spokes
      verticalWeb.push(Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0,
        Math.cos(angle) * webRadius, Math.sin(angle) * webRadius, 0)
      for (const radius of [0.62, 1.12, 1.7, 2.25]) {
        for (let step = 0; step < 6; step++) {
          const a = angle + step * (Math.PI * 2 / spokes) / 6
          const b = angle + (step + 1) * (Math.PI * 2 / spokes) / 6
          const sag = 0.045 * (radius / webRadius)
          verticalWeb.push(Math.cos(a) * radius, Math.sin(a) * radius, 0,
            Math.cos((a + b) / 2) * radius * (1 - sag), Math.sin((a + b) / 2) * radius * (1 - sag), 0)
        }
      }
    }
    const verticalWebGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(verticalWeb, 3))
    const haloAccents: number[] = []
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = i % 2 ? 1.95 : 2.12
      haloAccents.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a + 0.1) * (r + 0.12), Math.sin(a + 0.1) * (r + 0.12), 0)
    }
    const accentGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(haloAccents, 3))
    const framePositions: number[] = []
    const fw = 0.72, fh = 0.84
    const corners = [[-fw / 2, -fh / 2], [fw / 2, -fh / 2], [fw / 2, fh / 2], [-fw / 2, fh / 2]]
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4]
      framePositions.push(a[0], a[1], 0, b[0], b[1], 0)
    }
    // Sparse skyline sketch and a few stylized web hatches inside each memory frame.
    const skyline = [[-0.29,-0.23],[-0.29,-0.08],[-0.21,-0.08],[-0.21,-0.17],[-0.11,-0.17],[-0.11,0.06],[-0.03,0.06],[-0.03,-0.11],[0.05,-0.11],[0.05,0.18],[0.14,0.18],[0.14,-0.05],[0.23,-0.05],[0.23,-0.22],[0.29,-0.22]]
    for (let i = 0; i < skyline.length - 1; i++) framePositions.push(skyline[i][0], skyline[i][1], 0.002, skyline[i + 1][0], skyline[i + 1][1], 0.002)
    for (let i = 0; i < 5; i++) {
      const x = -0.22 + i * 0.11
      framePositions.push(x, 0.28, 0.002, x + 0.08, 0.20, 0.002)
      framePositions.push(x, 0.28, 0.002, x + 0.08, 0.31, 0.002)
    }
    const frameGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(framePositions, 3))
    const sensePoints: number[] = []
    // Two quiet, angular spider-sense traces frame the mask without crossing it.
    for (const side of [-1, 1]) {
      const path = [[0.48, 2.42], [0.62, 2.57], [0.54, 2.72], [0.73, 2.88], [0.67, 3.04], [0.87, 3.18]]
      for (let i = 0; i < path.length - 1; i++) {
        sensePoints.push(side * path[i][0], path[i][1], -0.9, side * path[i + 1][0], path[i + 1][1], -0.9)
      }
    }
    const senseGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sensePoints, 3))
    let seed = 8129
    const rand = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646
    const motePositions = new Float32Array(42 * 3)
    for (let i = 0; i < 42; i++) {
      motePositions[i * 3] = (rand() - 0.5) * 8
      motePositions[i * 3 + 1] = -1.2 + rand() * 3.4
      motePositions[i * 3 + 2] = -2.2 + rand() * 2.4
    }
    const moteGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(motePositions, 3))
    return { webGeometry, verticalWebGeometry, accentGeometry, frameGeometry, senseGeometry, moteGeometry,
      instanceObject: new THREE.Object3D(), instanceColor: new THREE.Color() }
  }, [])
  useEffect(() => () => {
    atmosphere.webGeometry.dispose(); atmosphere.verticalWebGeometry.dispose(); atmosphere.accentGeometry.dispose(); atmosphere.frameGeometry.dispose()
    atmosphere.senseGeometry.dispose(); atmosphere.moteGeometry.dispose()
  }, [atmosphere])
  useEffect(() => {
    const onPlayback = (event: Event) => {
      const detail = (event as CustomEvent<{ playing: boolean; trackIndex: number }>).detail
      playingFirstLeap.current = !!detail?.playing && detail.trackIndex === 0
      if (typeof detail?.trackIndex === 'number') activeTrack.current = detail.trackIndex
      if (detail?.playing) glitchUntil.current = performance.now() + 520
    }
    const onSelect = (event: Event) => { activeTrack.current = (event as CustomEvent<number>).detail }
    window.addEventListener('chronos:memory-play-state', onPlayback)
    window.addEventListener('chronos:memory-select', onSelect)
    const onHeroPulse = () => { sensePulseUntil.current = performance.now() + 900 }
    window.addEventListener('chronos:hero-pulse', onHeroPulse)
    return () => {
      window.removeEventListener('chronos:memory-play-state', onPlayback)
      window.removeEventListener('chronos:memory-select', onSelect)
      window.removeEventListener('chronos:hero-pulse', onHeroPulse)
    }
  }, [])
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const x = event.clientX / Math.max(window.innerWidth, 1) * 2 - 1
      const y = 1 - event.clientY / Math.max(window.innerHeight, 1) * 2
      pointerNearHero.current = Math.abs(x) < 0.34 && Math.abs(y - 0.22) < 0.48
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => window.removeEventListener('pointermove', onPointerMove)
  }, [])
  useFrame(({ clock }, delta) => {
    if (frozen) return
    const nearHero = pointerNearHero.current
    const pulse = reduced ? 0.18 : 0.15 + (Math.sin(clock.elapsedTime * 1.35) + 1) * 0.075
    const glitch = THREE.MathUtils.clamp((glitchUntil.current - performance.now()) / 520, 0, 1)
    const activated = nearHero || playingFirstLeap.current || performance.now() < sensePulseUntil.current
    senseLevel.current = THREE.MathUtils.damp(senseLevel.current, activated ? 1 : 0, 2.8, delta)
    if (senseMaterial.current) senseMaterial.current.opacity = reduced ? 0.38 : 0.34 + pulse * 0.12 + senseLevel.current * 0.18
    if (moteMaterial.current) moteMaterial.current.opacity = 0.10 + (playingFirstLeap.current ? 0.12 : 0)
    if (glitchCyan.current) glitchCyan.current.opacity = 0.08 + glitch * 0.32
    if (glitchRed.current) glitchRed.current.opacity = 0.08 + glitch * 0.26
    if (haloRing.current && !reduced) haloRing.current.rotation.z += delta * 0.045
    if (!reduced) {
      polaroids.current.forEach((node, i) => {
        if (!node) return
        node.position.y += Math.sin(clock.elapsedTime * 0.7 + i * 2) * delta * 0.025
        node.rotation.z = Math.sin(clock.elapsedTime * 0.32 + i) * 0.035
      })
      polaroidMaterials.current.forEach((material, i) => {
        if (!material) return
        const selected = activeTrack.current >= 0 && i === activeTrack.current % polaroidMaterials.current.length
        material.color.copy(selected ? palette[Math.max(0, activeTrack.current) % palette.length] : palette[i % palette.length])
        material.opacity = selected && playingFirstLeap.current ? 0.68 : 0.42
      })
      beams.current.forEach((beam, i) => { if (beam) beam.rotation.z = Math.sin(clock.elapsedTime * 0.16 + i * Math.PI) * 0.12 + (i ? -0.16 : 0.16) })
    }
    if (equalizer.current) {
      for (let i = 0; i < 64; i++) {
        const angle = i / 64 * Math.PI * 2
        const music = playingFirstLeap.current ? 0.18 + (Math.sin(clock.elapsedTime * 8 + i * 1.7) + 1) * 0.12 : 0
        const idle = 0.07 + (Math.sin(clock.elapsedTime * 1.3 + i * 0.6) + 1) * 0.025
        const height = idle + music
        atmosphere.instanceObject.position.set(Math.cos(angle) * 2.92, -1.72 + height / 2, Math.sin(angle) * 2.92)
        atmosphere.instanceObject.scale.set(0.025, height, 0.025)
        atmosphere.instanceObject.updateMatrix()
        equalizer.current.setMatrixAt(i, atmosphere.instanceObject.matrix)
        atmosphere.instanceColor.set(i % 4 === 0 ? '#E5A93C' : '#4ECDC4')
        equalizer.current.setColorAt(i, atmosphere.instanceColor)
      }
      equalizer.current.instanceMatrix.needsUpdate = true
      if (equalizer.current.instanceColor) equalizer.current.instanceColor.needsUpdate = true
    }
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
    <mesh position={[0, 0.25, -1.86]}>
      <planeGeometry args={[6.2, 6.8]} />
      <meshBasicMaterial map={halftone} transparent opacity={0.64} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </mesh>
    <group ref={el => { beams.current[0] = el }} position={[-4.25, 4.1, -5.7]}>
      <mesh position={[0, -3.2, 0]}>
        <planeGeometry args={[1.45, 7.6]} />
        <meshBasicMaterial map={beamTexture} color="#86C9D8" transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
    <group ref={el => { beams.current[1] = el }} position={[4.0, 4.15, -5.9]}>
      <mesh position={[0, -3.15, 0]}>
        <planeGeometry args={[1.25, 7.4]} />
        <meshBasicMaterial map={beamTexture} color="#D58B79" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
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
    <lineSegments geometry={atmosphere.webGeometry} frustumCulled={false}>
      <lineBasicMaterial color="#B8C7D3" transparent opacity={0.15} depthWrite={false} />
    </lineSegments>
    <group position={[0, 1.9, -1.55]}>
      <lineSegments geometry={atmosphere.verticalWebGeometry} frustumCulled={false}>
        <lineBasicMaterial color="#B9D4E0" transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <lineSegments geometry={atmosphere.accentGeometry}>
        <lineBasicMaterial color="#D85A68" transparent opacity={0.31} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <lineSegments geometry={atmosphere.verticalWebGeometry} position={[0.025, 0, -0.012]}>
        <lineBasicMaterial ref={glitchCyan} color="#52D9E7" transparent opacity={0.08} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <lineSegments geometry={atmosphere.verticalWebGeometry} position={[-0.025, 0, -0.012]}>
        <lineBasicMaterial ref={glitchRed} color="#EF5364" transparent opacity={0.08} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
    </group>
    {[
      { x: -2.65, y: 1.65, z: -0.85, tilt: -0.12 }, { x: 2.65, y: 1.45, z: -1.1, tilt: 0.1 },
      { x: -2.7, y: 0.55, z: -1.0, tilt: 0.08 }, { x: 2.72, y: 0.35, z: -1.2, tilt: -0.1 },
    ].map((frame, i) => <group key={i} ref={el => { polaroids.current[i] = el }} position={[frame.x, frame.y, frame.z]} rotation={[0, 0, frame.tilt]}>
      <mesh>
        <planeGeometry args={[0.72, 0.84]} />
        <meshBasicMaterial color={i % 2 ? '#0B1824' : '#1B1119'} transparent opacity={0.42} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={atmosphere.frameGeometry}>
        <lineBasicMaterial ref={el => { polaroidMaterials.current[i] = el }} color="#75BCC8" transparent opacity={0.42} depthWrite={false} />
      </lineSegments>
    </group>)}
    <lineSegments geometry={atmosphere.senseGeometry}>
      <lineBasicMaterial ref={senseMaterial} color="#E45B69" transparent opacity={0.38} depthWrite={false} blending={THREE.AdditiveBlending} />
    </lineSegments>
    <group ref={haloRing} position={[0, 2.05, -1.05]} scale={[1.42, 0.84, 1]}>
      <mesh>
        <torusGeometry args={[0.82, 0.008, 4, 96]} />
        <meshBasicMaterial color="#6FA7D8" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 3]}>
        <torusGeometry args={[0.82, 0.006, 4, 96, Math.PI * 0.62]} />
        <meshBasicMaterial color="#D94B5C" transparent opacity={0.2} depthWrite={false} />
      </mesh>
    </group>
    <instancedMesh ref={equalizer} args={[undefined, undefined, 64]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial vertexColors transparent opacity={0.72} depthWrite={false} />
    </instancedMesh>
    <points geometry={atmosphere.moteGeometry}>
      <pointsMaterial ref={moteMaterial} color="#9CBBCB" size={0.025} transparent opacity={0.1} depthWrite={false} sizeAttenuation />
    </points>
    {[
      { color: '#4ECDC4', position: [0, -1.72, 0] as [number, number, number], size: [8, 6] as [number, number], opacity: 0.42 },
      { color: '#E5A93C', position: [0, -1.70, -0.25] as [number, number, number], size: [4.8, 4.8] as [number, number], opacity: 0.32 },
    ].map(({ color, position, size, opacity }) => <mesh key={color} position={position} rotation={[-Math.PI * 0.42, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={halo} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>)}
  </>
}
