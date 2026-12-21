import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { AudioMemoryDeck } from './AudioMemoryDeck'
import { MusicOrbitMotion } from './OrbitingMusicSphere3D'
import '../styles/spatial-corridor.css'
import { RainSystem3D, DaisRainRipples, NightSkyline } from './RainSystem3D'
import { HabitBand } from './HabitBand'
import { StageSurroundings } from './StageSurroundings'
import { getCommandScrollProgress } from '../animation/commandScroll'
import { OrbitingQuotes3D, QuoteOverlay } from './OrbitingQuotes3D'
import { StageTargeting } from './StageTargeting'

// The clean static mesh tracks the cursor from its foot-centered wrapper pivot.
const MODEL_Y_ROTATION = 0
const MODEL_URL = '/models/spiderman.glb'
const MODEL_ROTATION_X = 0
const HERO_HEIGHT = 2.2
const HEAD_YAW_LIMIT = 0.32
const HEAD_PITCH_LIMIT = 0.14
type HabitRing = { id: string; name: string; days: Record<number, string | undefined> }
type WristProjection = { x: number; y: number }
type WristScreen = { left: WristProjection; right: WristProjection; ready: boolean }
type Props = {
  rings: HabitRing[]
  dayCount: number
  month: string
  onWedge: (id: string, day: number) => void
  focusRunning: boolean
  completion?: number
  fallback: React.ReactNode
}

class StageBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Model({ reduced, pointer, onSelect, hovered, wristScreen, scroll }: {
  reduced: boolean
  pointer: React.RefObject<{ x: number; y: number }>
  onSelect: () => void
  hovered: React.RefObject<boolean>
  wristScreen: React.RefObject<WristScreen>
  scroll: React.RefObject<number>
}) {
  const gltf = useGLTF(MODEL_URL)
  const gl = useThree(s => s.gl)
  const group = useRef<THREE.Group>(null)
  const modelGroup = useRef<THREE.Group>(null)
  const anchor = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Object3D | null>(null)
  const headOffset = useRef(new THREE.Quaternion())
  const headTarget = useRef(new THREE.Quaternion())
  const headEuler = useRef(new THREE.Euler())
  const normalized = useMemo(() => {
    const obj = clone(gltf.scene)
    const lifted = new Map<THREE.Material, THREE.Material>()
    const liftMaterial = (original: THREE.Material) => {
      const existing = lifted.get(original)
      if (existing) return existing
      const material = original.clone()
      if (material instanceof THREE.MeshStandardMaterial) {
        // Treat the imported suit as satin fabric so it keeps its albedo under
        // the studio lights instead of going dark like polished metal.
        material.envMapIntensity = 1.45
        material.roughness = THREE.MathUtils.clamp(material.roughness, 0.56, 0.76)
        material.metalness = 0.08
        material.color.multiplyScalar(1.12)
      }
      lifted.set(original, material)
      return material
    }
    obj.traverse(node => {
      if (node instanceof THREE.Mesh) {
        node.material = Array.isArray(node.material) ? node.material.map(liftMaterial) : liftMaterial(node.material)
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        if (materials.every(material => material.name === 'Transparent')) node.visible = false
        node.frustumCulled = false
        node.castShadow = false
        node.receiveShadow = false
        node.raycast = () => {}
        for (const material of materials) {
          const surface = material as THREE.MeshStandardMaterial
          for (const texture of [surface.map, surface.normalMap, surface.roughnessMap]) {
            if (!texture) continue
            texture.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 8)
            texture.magFilter = THREE.LinearFilter
            if (texture.generateMipmaps || texture.mipmaps?.length) texture.minFilter = THREE.LinearMipmapLinearFilter
            texture.needsUpdate = true
          }
          if (!material.transparent) material.depthWrite = true
        }
      }
    })
    obj.position.set(0, 0, 0)
    obj.rotation.set(MODEL_ROTATION_X, 0, 0)
    obj.updateMatrixWorld(true)
    const sourceBox = new THREE.Box3().setFromObject(obj)
    const sourceSize = sourceBox.getSize(new THREE.Vector3())
    const scale = HERO_HEIGHT / Math.max(sourceSize.y, 0.001)
    obj.scale.setScalar(scale)
    obj.updateMatrixWorld(true)
    const scaledBox = new THREE.Box3().setFromObject(obj)
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3())
    return { obj, scale: 1, offset: [-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z] as [number, number, number],
      leftWristLocal: new THREE.Vector3(), rightWristLocal: new THREE.Vector3(),
      leftWristWorld: new THREE.Vector3(), rightWristWorld: new THREE.Vector3() }
  }, [gltf.scene, gl])
  const { actions, mixer } = useAnimations(gltf.animations, normalized.obj)
  useEffect(() => {
    window.dispatchEvent(new Event('chronos:stage-ready'))
  }, [normalized])
  useEffect(() => {
    const wrapper = group.current
    const modelWrapper = modelGroup.current
    const headBone = normalized.obj.getObjectByName('mixamorig:Head')
      ?? normalized.obj.getObjectByName('mixamorigHead')
      ?? normalized.obj.getObjectByName('Head')
    headRef.current = headBone ?? normalized.obj.getObjectByName('SpideyHead') ?? null
    headOffset.current.identity()
    if (!wrapper || !modelWrapper) return
    wrapper.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(modelWrapper)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const leftWorld = new THREE.Vector3(center.x - size.x * 0.44, box.min.y + size.y * 0.50, center.z + size.z * 0.08)
    const rightWorld = new THREE.Vector3(center.x + size.x * 0.44, box.min.y + size.y * 0.50, center.z + size.z * 0.08)
    normalized.leftWristLocal.copy(wrapper.worldToLocal(leftWorld))
    normalized.rightWristLocal.copy(wrapper.worldToLocal(rightWorld))
  }, [normalized])
  useLayoutEffect(() => {
    const resolveAction = (name: string) => {
      const normalizedName = name.toLowerCase().replace(/[^a-z0-9]/g, '')
      const key = Object.keys(actions).find(candidate => candidate.toLowerCase().replace(/[^a-z0-9]/g, '') === normalizedName
        || candidate.toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(normalizedName))
      return key ? actions[key] : undefined
    }
    const idle = resolveAction('BreathingIdle')
    const looking = resolveAction('LookingAround')
    const fighting = resolveAction('FightingIdle')
    if (!idle) {
      console.warn('[Spider-Man] BreathingIdle animation is missing; keeping the imported rest pose.')
      return
    }
    let active: THREE.AnimationAction | null = null
    let oneShot: THREE.AnimationAction | null = null
    let musicPlaying = false
    let reactionIndex = 0
    const reactions = ['Salute', 'Shrugging', 'FightingIdle']
    const setActive = (action: THREE.AnimationAction, loop: boolean) => {
      if (active === action) {
        if (!action.isRunning()) action.reset().play()
        action.paused = reduced
        return
      }
      action.reset()
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      action.clampWhenFinished = !loop
      action.paused = reduced
      if (active) action.crossFadeFrom(active, 0.35, true)
      else action.setEffectiveWeight(1)
      action.play()
      active = action
    }
    const returnToIdle = () => {
      oneShot = null
      const flavor = musicPlaying ? (looking ?? fighting ?? idle) : idle
      setActive(flavor, true)
    }
    const playOnce = (name: string) => {
      if (reduced) return false
      const action = resolveAction(name)
      if (!action) return false
      oneShot = action
      setActive(action, false)
      return true
    }
    const onFinished = (event: { action: THREE.AnimationAction }) => {
      if (event.action === oneShot) returnToIdle()
    }
    const onPlayback = (event: Event) => {
      const detail = (event as CustomEvent<{ playing: boolean; trackIndex: number }>).detail
      musicPlaying = !!detail?.playing
      if (!oneShot) setActive(musicPlaying ? (looking ?? fighting ?? idle) : idle, true)
    }
    const onReaction = () => {
      const name = reactions[reactionIndex % reactions.length]
      reactionIndex++
      if (!playOnce(name)) returnToIdle()
    }
    const onVictory = () => {
      if (!playOnce('Victory')) returnToIdle()
    }
    mixer.addEventListener('finished', onFinished)
    window.addEventListener('chronos:memory-play-state', onPlayback)
    window.addEventListener('chronos:hero-pulse', onReaction)
    window.addEventListener('chronos:habit-completed', onVictory)
    // Start the breathing loop before the first painted frame. The landing
    // clip is intentionally not used here so the model never opens in a stunt pose.
    returnToIdle()
    return () => {
      mixer.removeEventListener('finished', onFinished)
      window.removeEventListener('chronos:memory-play-state', onPlayback)
      window.removeEventListener('chronos:hero-pulse', onReaction)
      window.removeEventListener('chronos:habit-completed', onVictory)
      mixer.stopAllAction()
    }
  }, [actions, mixer, reduced])
  useEffect(() => () => {
    normalized.obj.traverse(node => {
      if (node instanceof THREE.Mesh) {
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        materials.forEach(material => material.dispose())
      }
    })
  }, [normalized])
  useFrame(({ clock, camera }, delta) => {
    if (!group.current) return
    group.current.rotation.set(0, MODEL_Y_ROTATION - 0.18 + scroll.current * 0.4, 0)
    const breath = reduced ? 0 : Math.sin(clock.elapsedTime * 1.4) * 0.0018
    group.current.scale.setScalar(1 + breath)
    if (headRef.current) {
      const lookX = reduced ? 0 : THREE.MathUtils.clamp(pointer.current.x, -1, 1) * HEAD_YAW_LIMIT
      const lookY = reduced ? 0 : -THREE.MathUtils.clamp(pointer.current.y, -1, 1) * HEAD_PITCH_LIMIT
      const speed = reduced ? 1 : 1 - Math.exp(-14 * delta)
      headEuler.current.set(lookY, lookX, 0, 'XYZ')
      headTarget.current.setFromEuler(headEuler.current)
      headOffset.current.slerp(headTarget.current, speed)
      headRef.current.quaternion.multiply(headOffset.current)
    }
    normalized.leftWristWorld.copy(normalized.leftWristLocal)
    normalized.rightWristWorld.copy(normalized.rightWristLocal)
    group.current.localToWorld(normalized.leftWristWorld).project(camera)
    group.current.localToWorld(normalized.rightWristWorld).project(camera)
    wristScreen.current.left.x = normalized.leftWristWorld.x
    wristScreen.current.left.y = normalized.leftWristWorld.y
    wristScreen.current.right.x = normalized.rightWristWorld.x
    wristScreen.current.right.y = normalized.rightWristWorld.y
    wristScreen.current.ready = true
  })
  return <group ref={anchor} position={[0, -1.5, 0]}><group ref={group}>
    <group ref={modelGroup} scale={normalized.scale} position={normalized.offset}><primitive object={normalized.obj} /></group>
    <mesh position={[0, HERO_HEIGHT / 2, 0]}
      onPointerOver={e => { e.stopPropagation(); hovered.current = true; gl.domElement.style.cursor = 'pointer' }}
      onPointerOut={() => { hovered.current = false; gl.domElement.style.cursor = '' }}
      onClick={e => { e.stopPropagation(); onSelect() }}>
      <capsuleGeometry args={[0.48, HERO_HEIGHT - 0.96, 4, 8]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  </group></group>
}

function Lights({ focusRunning, reduced, hovered, reaction, scroll, beat }: {
  focusRunning: boolean
  reduced: boolean
  hovered: React.RefObject<boolean>
  reaction: React.RefObject<number>
  scroll: React.RefObject<number>
  beat: React.RefObject<number>
}) {
  const rim = useRef<THREE.PointLight>(null)
  const crimsonRim = useRef<THREE.DirectionalLight>(null)
  const cyanRim = useRef<THREE.DirectionalLight>(null)
  const bounce = useRef<THREE.PointLight>(null)
  const ambient = useRef<THREE.HemisphereLight>(null)
  const colors = useMemo(() => ({ cyan: new THREE.Color('#4ECDC4'), amber: new THREE.Color('#E5A93C') }), [])
  useFrame((_, delta) => {
    const blend = reduced ? 1 : 1 - Math.exp(-3 * delta)
    if (rim.current) {
      rim.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
      rim.current.intensity = THREE.MathUtils.lerp(rim.current.intensity, (hovered.current ? 6.8 : 6) + Math.max(0, 1 - (performance.now() - reaction.current) / 850) * 2, blend)
    }
    const scrollX = (scroll.current - 0.5) * 1.05
    if (crimsonRim.current) {
      crimsonRim.current.position.x = THREE.MathUtils.lerp(crimsonRim.current.position.x, -3.2 + scrollX, blend)
      crimsonRim.current.position.z = THREE.MathUtils.lerp(crimsonRim.current.position.z, -2.8 + scroll.current * 0.45, blend)
      const pulse = Math.max(0, 1 - (performance.now() - reaction.current) / 850) * 1.2
      crimsonRim.current.intensity = 4.5 + pulse + Math.max(0, 1 - Math.abs(beat.current - 0.46) / 0.18) * 0.4
    }
    if (cyanRim.current) {
      cyanRim.current.position.x = THREE.MathUtils.lerp(cyanRim.current.position.x, 3.2 - scrollX, blend)
      cyanRim.current.position.z = THREE.MathUtils.lerp(cyanRim.current.position.z, -2.8 + scroll.current * 0.45, blend)
      const pulse = Math.max(0, 1 - (performance.now() - reaction.current) / 850) * 1.2
      cyanRim.current.intensity = 4.5 + pulse + Math.max(0, 1 - Math.abs(beat.current - 0.46) / 0.18) * 0.4
    }
    if (bounce.current) {
      bounce.current.intensity = THREE.MathUtils.lerp(bounce.current.intensity, focusRunning ? 3.4 : 3.0, blend)
      bounce.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
    }
    if (ambient.current) ambient.current.intensity = THREE.MathUtils.lerp(ambient.current.intensity, focusRunning ? 1.15 : 1.25, blend)
  })
  return <>
    <ambientLight color="#EAF2FF" intensity={0.55} />
    <hemisphereLight ref={ambient} color="#E6F3FF" groundColor="#2B394B" intensity={1.25} />
    <directionalLight color="#EDF6FF" intensity={3.0} position={[-1.8, 4.4, 5.8]} />
    <directionalLight ref={crimsonRim} color="#FF2244" intensity={4.5} position={[-3.2, 2.8, -2.8]} />
    <directionalLight ref={cyanRim} color="#00E5FF" intensity={4.5} position={[3.2, 2.8, -2.8]} />
    <pointLight color="#C9F5F2" intensity={3.8} distance={9} position={[-3.8, 1.2, 2.8]} />
    <pointLight color="#FFE4B5" intensity={3.8} distance={9} position={[3.8, 1.2, 2.8]} />
    <pointLight ref={rim} color="#4ECDC4" intensity={5.2} position={[-3.2, 3, -3]} />
    <pointLight color="#E5A93C" intensity={4.2} position={[3.2, 2.4, -2.6]} />
    <pointLight ref={bounce} color="#4ECDC4" intensity={3.0} distance={5} position={[0, -1.15, 0.4]} />
  </>
}

const cameraPositionKeys = [
  [0, 0, 0, 0], [0.3, 0, 0, 0], [0.6, 0.42, 0.16, -0.55], [0.85, -0.3, -0.2, -0.12], [1, 0, 0.16, 0.9],
] as const
const cameraTargetKeys = [
  [0, 0, 0, 0], [0.3, 0, 0, 0], [0.6, 0.12, 0.14, 0], [0.85, -0.1, -0.1, 0], [1, 0, 0.06, 0],
] as const

function sampleCameraKeys(progress: number, keys: readonly (readonly [number, number, number, number])[], out: THREE.Vector3) {
  let index = 0
  while (index < keys.length - 2 && progress > keys[index + 1][0]) index++
  const a = keys[index], b = keys[index + 1]
  const raw = THREE.MathUtils.clamp((progress - a[0]) / Math.max(b[0] - a[0], 0.0001), 0, 1)
  const t = raw * raw * (3 - 2 * raw)
  out.set(THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2], b[2], t), THREE.MathUtils.lerp(a[3], b[3], t))
}

function CameraFit({ focusRunning, reduced, scroll, velocity }: {
  focusRunning: boolean
  reduced: boolean
  scroll: React.RefObject<number>
  velocity: React.RefObject<number>
}) {
  const { camera, size, invalidate } = useThree()
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  const chipFocus = useRef(0)
  const appliedFocus = useRef(0)
  const basePosition = useRef(new THREE.Vector3())
  // The stage pedestal is centered at y=-1.5, so this is 1.1 units above
  // the grounded model origin (the requested chest-height camera target).
  const baseTarget = useRef(new THREE.Vector3(0, -0.4, 0))
  const positionOffset = useMemo(() => new THREE.Vector3(), [])
  const targetOffset = useMemo(() => new THREE.Vector3(), [])
  const desiredPosition = useMemo(() => new THREE.Vector3(), [])
  const desiredTarget = useMemo(() => new THREE.Vector3(), [])
  const orbiting = useRef(false)
  const rigActive = useRef(false)
  const baseFov = useRef(37)
  useEffect(() => {
    const focus = (event: Event) => {
      chipFocus.current = reduced ? 0 : (event as CustomEvent<number>).detail
      invalidate()
    }
    window.addEventListener('chronos:chip-focus', focus)
    return () => window.removeEventListener('chronos:chip-focus', focus)
  }, [invalidate, reduced])
  useEffect(() => {
    let distance = 5.2
    const sample = new THREE.Vector3()
    for (; distance < 20; distance += 0.1) {
      appliedFocus.current = 0
      camera.position.set(0, -0.2, distance)
      camera.lookAt(0, -0.4, 0)
      camera.updateMatrixWorld()
      let fits = true
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2
        const y = 2.28 * Math.sin(a)
        sample.set(2.28 * Math.cos(a), -1.55 - y * Math.cos(Math.PI * 0.42), y * Math.sin(Math.PI * 0.42)).project(camera)
        if (Math.abs(sample.x) > 0.93 || Math.abs(sample.y) > 0.93) { fits = false; break }
      }
      sample.set(0, -1.5 + HERO_HEIGHT, 0).project(camera)
      if (fits && sample.y < 0.78) break
    }
    controls.current?.target.set(0, -0.4, 0)
    controls.current?.update()
    basePosition.current.copy(camera.position)
    baseTarget.current.copy(controls.current?.target ?? new THREE.Vector3(0, -0.4, 0))
    invalidate()
  }, [camera, size.width, size.height, invalidate])
  useFrame((_, delta) => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const target = (focusRunning ? 36 : baseFov.current) + (reduced ? 0 : THREE.MathUtils.clamp(velocity.current * 1.5, -1.5, 1.5))
      const fov = reduced ? target : THREE.MathUtils.damp(camera.fov, target, 5, delta)
      if (Math.abs(camera.fov - fov) > 0.0001) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
    const orbit = controls.current
    if (!orbit) return
    const previousFocus = appliedFocus.current
    const focus = reduced ? 0 : THREE.MathUtils.damp(appliedFocus.current, chipFocus.current, 5, delta)
    if (reduced) { appliedFocus.current = focus; return }
    if (orbiting.current) { appliedFocus.current = focus; return }
    const progress = scroll.current
    if (progress > 0.0005) rigActive.current = true
    if (!rigActive.current) {
      if (Math.abs(focus - previousFocus) > 0.0001) {
        camera.position.x += focus - previousFocus
        orbit.update()
      }
      appliedFocus.current = focus
      return
    }
    sampleCameraKeys(progress, cameraPositionKeys, positionOffset)
    sampleCameraKeys(progress, cameraTargetKeys, targetOffset)
    desiredPosition.copy(basePosition.current).add(positionOffset)
    desiredPosition.x += focus
    desiredTarget.copy(baseTarget.current).add(targetOffset)
    appliedFocus.current = focus
    const blend = 1 - Math.exp(-5 * delta)
    camera.position.lerp(desiredPosition, blend)
    orbit.target.lerp(desiredTarget, blend)
    orbit.update()
    if (progress <= 0.0005 && camera.position.distanceToSquared(desiredPosition) < 0.0004 && orbit.target.distanceToSquared(desiredTarget) < 0.0004) {
      rigActive.current = false
    }
  })
  return <OrbitControls ref={controls} enableZoom={false} enablePan={false} target={[0, -0.4, 0]}
    maxPolarAngle={Math.PI * 0.56} minPolarAngle={Math.PI * 0.24}
    maxAzimuthAngle={0.6} minAzimuthAngle={-0.6} enableDamping dampingFactor={0.06}
    onStart={() => { orbiting.current = true }} onEnd={() => { orbiting.current = false }} />
}

function useRadialTexture() {
  const texture = useMemo(() => {
    const size = 64
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
      const i = (y * size + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255
      pixels[i + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2)
    }
    const map = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
    map.needsUpdate = true
    return map
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

function Atmosphere({ reduced, pointer, particlesEnabled }: { reduced: boolean; pointer: React.RefObject<{ x: number; y: number }>; particlesEnabled: boolean }) {
  const halo = useRadialTexture()
  const particles = useRef<THREE.Points>(null)
  const geometry = useMemo(() => {
    const positions = new Float32Array(100 * 3)
    const colors = new Float32Array(100 * 3)
    const palette = [new THREE.Color('#4ECDC4'), new THREE.Color('#E5A93C'), new THREE.Color('#617489')]
    let seed = 137
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
    for (let i = 0; i < 100; i++) {
      positions.set([(random() - 0.5) * 7, (random() - 0.5) * 5.5, -3.5 + random() * 5], i * 3)
      palette[i % 3].toArray(colors, i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    if (reduced) return
    const t = clock.elapsedTime
    if (particles.current) particles.current.position.x = Math.sin(t * 0.16) * 0.06
  })
  return <>
    <fog attach="fog" args={['#05070A', 7, 18]} />
    <NightSkyline />
    <RainSystem3D reduced={reduced} />
    <StageSurroundings halo={halo} reduced={reduced} pointer={pointer} />
    {particlesEnabled && <points ref={particles} geometry={geometry}>
      <pointsMaterial size={0.018} vertexColors transparent opacity={0.45} depthWrite={false} />
    </points>}
  </>
}

function Pedestal({ rings, dayCount, onWedge, onHover, reduced, reaction, scrollCurrent, scrollVelocity, hovered, month }: Pick<Props, 'rings' | 'dayCount' | 'onWedge' | 'month'> & {
  onHover: (value: string) => void
  reduced: boolean
  reaction: React.RefObject<number>
  scrollCurrent: React.RefObject<number>
  scrollVelocity: React.RefObject<number>
  hovered: React.RefObject<boolean>
}) {
  const dais = useRef<THREE.Group>(null)
  const spin = useRef(0)
  const shadow = useRadialTexture()
  const core = useRef<THREE.MeshBasicMaterial>(null)
  const coreRing = useRef<THREE.Mesh>(null)
  const pulse = useRef<THREE.Mesh>(null)
  const pulseMaterial = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }, delta) => {
    if (dais.current) {
      if (!reduced) spin.current = (spin.current + Math.min(delta, 0.1) * (0.12 + Math.min(0.45, Math.abs(scrollVelocity.current) * 0.18))) % (Math.PI * 2)
      dais.current.rotation.z = spin.current + 0.8 * scrollCurrent.current
      dais.current.position.y = -1.55
    }
    if (core.current) {
      const musicFlare = !reduced ? Math.max(0, 1 - Math.abs(scrollCurrent.current - 0.46) / 0.2) * 0.16 : 0
      core.current.opacity = 0.45 + (!reduced ? Math.sin(clock.elapsedTime * 1.4) * 0.08 : 0) + musicFlare + (hovered.current ? 0.15 : 0)
    }
    if (coreRing.current) coreRing.current.scale.setScalar(hovered.current ? 1.045 : 1)
    const elapsed = (performance.now() - reaction.current) / 850
    if (pulse.current && pulseMaterial.current) {
      pulse.current.visible = !reduced && elapsed >= 0 && elapsed < 1
      if (pulse.current.visible) {
        pulse.current.scale.setScalar(0.6 + elapsed * 1.7)
        pulseMaterial.current.opacity = (1 - elapsed) * 0.75
      }
    }
  })
  const width = Math.min(0.13, 1.35 / Math.max(1, rings.length) * 0.72)
  return <group ref={dais} position={[0, -1.55, 0]} rotation={[-Math.PI * 0.42, 0, 0]}>
    <mesh><circleGeometry args={[0.66, 64]} /><meshBasicMaterial color="#101b22" side={THREE.DoubleSide} /></mesh>
    <mesh position={[0, 0, 0.035]} scale={[1.1, 0.72, 1]}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial map={shadow} color="#000000" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    <mesh ref={coreRing} position={[0, 0, 0.04]}><ringGeometry args={[0.53, 0.54, 96]} />
      <meshBasicMaterial ref={core} color="#E5A93C" transparent opacity={0.45} side={THREE.DoubleSide} />
    </mesh>
    <mesh ref={pulse} position={[0, 0, 0.06]} visible={false}>
      <ringGeometry args={[0.97, 1, 96]} /><meshBasicMaterial ref={pulseMaterial} color="#4ECDC4" transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    {[0.68, 2.15, 2.26].map(r => <mesh key={r}>
      <ringGeometry args={[r, r + 0.012, 128]} /><meshBasicMaterial color="#4ECDC4" transparent opacity={0.42} side={THREE.DoubleSide} />
    </mesh>)}
    <DaisRainRipples reduced={reduced} />
    {rings.map((ring, j) => {
      const radius = 0.8 + j * (1.25 / Math.max(1, rings.length - 1))
      return <HabitBand key={ring.id} name={ring.name} days={ring.days} index={j} radius={radius} width={width}
        dayCount={dayCount} month={month} onHover={onHover} onWedge={day => { reaction.current = performance.now(); onWedge(ring.id, day) }} />
    })}
  </group>
}

function ScrollMotion({ current, globalCurrent, velocity, reduced }: {
  current: React.RefObject<number>
  globalCurrent: React.RefObject<number>
  velocity: React.RefObject<number>
  reduced: boolean
}) {
  const target = useRef(0)
  const pageTarget = useRef(0)
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => {
    if (reduced) {
      target.current = current.current = pageTarget.current = globalCurrent.current = velocity.current = 0
      invalidate()
      return
    }
    const update = () => {
      target.current = getCommandScrollProgress()
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      pageTarget.current = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1)
      invalidate()
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [current, globalCurrent, velocity, reduced, invalidate])
  useFrame((_, delta) => {
    if (reduced) return
    const factor = 1 - Math.exp(-6 * delta)
    const beatDifference = target.current - current.current
    const pageDifference = pageTarget.current - globalCurrent.current
    current.current = Math.abs(beatDifference) < 0.0001 ? target.current : THREE.MathUtils.lerp(current.current, target.current, factor)
    globalCurrent.current = Math.abs(pageDifference) < 0.0001 ? pageTarget.current : THREE.MathUtils.lerp(globalCurrent.current, pageTarget.current, factor)
    const velocityTarget = THREE.MathUtils.clamp(pageDifference * 32, -1, 1)
    velocity.current = THREE.MathUtils.lerp(velocity.current, velocityTarget, 1 - Math.exp(-10 * delta))
    if (Math.abs(beatDifference) > 0.0001 || Math.abs(pageDifference) > 0.0001 || Math.abs(velocity.current) > 0.005) invalidate()
  }, -2)
  return null
}

export function SpidermanCenterpiece3D({ rings, dayCount, month, onWedge, focusRunning, completion = 0, fallback }: Props) {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const stage = useRef<HTMLDivElement>(null)
  const hovered = useRef(false)
  const scrollCurrent = useRef(0)
  const globalScrollCurrent = useRef(0)
  const scrollVelocity = useRef(0)
  const caption = useRef<HTMLDivElement>(null)
  const onHover = React.useCallback((label: string) => {
    if (caption.current) {
      caption.current.textContent = label || month + ' · Drag to orbit · Select a day ring'
      caption.current.classList.toggle('is-inspecting', !!label)
    }
  }, [month])
  const pointer = useRef({ x: 0, y: 0 })
  const wristScreen = useRef<WristScreen>({ left: { x: -0.1, y: 0 }, right: { x: 0.1, y: 0 }, ready: false })
  const reaction = useRef(-Infinity)
  const musicNodes = useRef<(HTMLButtonElement | null)[]>([])
  const musicHovered = useRef(false)
  const quoteNodes = useRef<(HTMLDivElement | null)[]>([])
  const mobileQuoteNodes = useRef<(HTMLDivElement | null)[]>([])
  const previousCompletion = useRef(completion)
  useEffect(() => {
    const react = () => { reaction.current = performance.now() }
    window.addEventListener('chronos:memory-select', react)
    return () => window.removeEventListener('chronos:memory-select', react)
  }, [])
  useEffect(() => {
    if (reduced) return
    const move = (e: PointerEvent) => {
      pointer.current.x = Math.max(-1, Math.min(1, e.clientX / window.innerWidth * 2 - 1))
      pointer.current.y = Math.max(-1, Math.min(1, 1 - e.clientY / window.innerHeight * 2))
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { window.removeEventListener('pointermove', move); pointer.current.x = pointer.current.y = 0 }
  }, [reduced])
  useEffect(() => {
    if (completion === previousCompletion.current) return
    previousCompletion.current = completion
    reaction.current = performance.now()
    window.dispatchEvent(new Event('chronos:habit-completed'))
  }, [completion])
  const pulse = () => {
    reaction.current = performance.now()
    window.dispatchEvent(new Event('chronos:hero-pulse'))
  }
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduced(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return <div className="spiderman-stage" ref={stage}>
    <div className="stage-canvas-wrap">
    <StageBoundary fallback={fallback}>
      <Canvas camera={{ position: [0, -0.2, 5.2], fov: 37 }} dpr={[1.25, 2]} shadows={false}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.24 }}
        frameloop={reduced ? 'demand' : 'always'} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false }}
        fallback={fallback}>
        <ScrollMotion current={scrollCurrent} globalCurrent={globalScrollCurrent} velocity={scrollVelocity} reduced={reduced} />
        <MusicOrbitMotion nodes={musicNodes} hovered={musicHovered} reduced={reduced} />
        <OrbitingQuotes3D nodes={quoteNodes} mobileNodes={mobileQuoteNodes} reduced={reduced} scroll={scrollCurrent} />
        <CameraFit focusRunning={focusRunning} reduced={reduced} scroll={globalScrollCurrent} velocity={scrollVelocity} />
        <Lights focusRunning={focusRunning} reduced={reduced} hovered={hovered} reaction={reaction} scroll={globalScrollCurrent} beat={scrollCurrent} />
        <Atmosphere reduced={reduced} pointer={pointer} particlesEnabled={true} />
        <Pedestal rings={rings} dayCount={dayCount} month={month} onWedge={onWedge} onHover={onHover} reduced={reduced} reaction={reaction} scrollCurrent={scrollCurrent} scrollVelocity={scrollVelocity} hovered={hovered} />
        <Suspense fallback={null}><Model reduced={reduced} pointer={pointer} onSelect={pulse} hovered={hovered} wristScreen={wristScreen} scroll={globalScrollCurrent} /></Suspense>
      </Canvas>
    </StageBoundary>
    </div>
    <svg className="stage-corner-filaments" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="rgba(190,205,218,.75)" strokeWidth="1">
        <path d="M0 0H190 M0 0V142 M0 0L190 142 M0 38L145 142 M38 0L190 114 M0 82L108 142" />
        <path d="M1440 0H1250 M1440 0V142 M1440 0L1250 142 M1440 38L1295 142 M1402 0L1250 114 M1440 82L1332 142" />
      </g>
    </svg>
    <StageTargeting wristScreen={wristScreen} />
    <AudioMemoryDeck nodes={musicNodes} hovered={musicHovered} />
    <QuoteOverlay nodes={quoteNodes} mobileNodes={mobileQuoteNodes} />
    <div className="stage-caption" ref={caption} aria-live="polite">{month + " · Drag to orbit · Select a day ring"}</div>
  </div>
}

if (typeof window !== 'undefined') useGLTF.preload(MODEL_URL)
