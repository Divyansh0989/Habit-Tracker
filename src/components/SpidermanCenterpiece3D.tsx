import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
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

// Use Math.PI if facing backward, or ±Math.PI / 2 if facing sideways.
// Keep the hero square to the camera; pointer tracking adds the subtle turn.
const MODEL_Y_ROTATION = 0
const MODEL_URL = '/models/spiderman.glb'
const HERO_HEIGHT = 4.75
type HabitRing = { id: string; name: string; days: Record<number, string | undefined> }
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

type PoseBone = {
  bone: THREE.Bone
  restQuaternion: THREE.Quaternion
  offset: THREE.Quaternion
  axis: THREE.Vector3
  angle: number
  breath: number
  secondaryAxis?: THREE.Vector3
  secondaryAngle: number
}

function relaxPose(obj: THREE.Object3D) {
  const bones: THREE.Bone[] = []
  obj.traverse(node => { if (node instanceof THREE.Bone) bones.push(node) })
  const boneKey = (bone: THREE.Bone) => bone.name.toLowerCase().replace(/[^a-z0-9]/g, '')
  const find = (pattern: RegExp) => bones.find(b => pattern.test(boneKey(b)) && !/twist|deform|base/i.test(b.name))
  const restQuaternions = new Map(bones.map(bone => [bone, bone.quaternion.clone()]))
  const moveToward = (bone: THREE.Bone | undefined, child: THREE.Bone | undefined, direction: THREE.Vector3) => {
    if (!bone || !child) return
    obj.updateMatrixWorld(true)
    const parent = bone.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion()
    const localChildDirection = child.position.clone().applyQuaternion(bone.quaternion).normalize()
    const targetParentDirection = direction.clone().normalize().applyQuaternion(parent.clone().invert()).normalize()
    if (localChildDirection.lengthSq() < 0.5 || targetParentDirection.lengthSq() < 0.5) return
    const delta = new THREE.Quaternion().setFromUnitVectors(localChildDirection, targetParentDirection)
    bone.quaternion.premultiply(delta)
    bone.updateMatrixWorld(true)
    obj.updateMatrixWorld(true)
  }
  let posed = false
  const shoulders: Array<{ bone: THREE.Bone; sign: number }> = []
  const upperArms: Array<{ bone: THREE.Bone; sign: number }> = []
  const forearms: Array<{ bone: THREE.Bone; sign: number }> = []
  const hands: Array<{ bone: THREE.Bone; sign: number }> = []
  const fingers: THREE.Bone[] = []
  const thumbs: Array<{ bone: THREE.Bone; sign: number }> = []
  const upperLegs: Array<{ bone: THREE.Bone; sign: number }> = []
  for (const side of ['l', 'r'] as const) {
    const sideName = side === 'l' ? 'left' : 'right'
    const sign = side === 'l' ? 1 : -1
    // Covers the asset's mixamorig:LeftArm_09 / RightArm_033 names as well as common Blender rigs.
    const upper = find(new RegExp('(?:' + sideName + 'arm|arm' + side + ')'))
    const lower = find(new RegExp('(?:' + sideName + 'forearm|forearm' + side + '|lowerarm' + side + ')'))
    const hand = find(new RegExp('(?:' + sideName + 'hand|hand' + side + ')'))
    const shoulder = find(new RegExp('(?:' + sideName + 'shoulder|shoulder' + side + ')'))
    if (shoulder) shoulders.push({ bone: shoulder, sign })
    if (!upper || !lower) continue
    obj.updateMatrixWorld(true)
    const a = upper.getWorldPosition(new THREE.Vector3())
    const b = lower.getWorldPosition(new THREE.Vector3())
    const outward = Math.sign(b.x - a.x) || sign
    moveToward(upper, lower, new THREE.Vector3(outward * 0.22, -1, 0.04))
    moveToward(lower, hand, new THREE.Vector3(sign * 0.12, -1, side === 'l' ? 0.32 : 0.23))
    upperArms.push({ bone: upper, sign: outward })
    forearms.push({ bone: lower, sign })
    if (hand) hands.push({ bone: hand, sign })
    const thumb = find(new RegExp(sideName + 'handthumb1'))
    if (thumb) thumbs.push({ bone: thumb, sign })
    for (const fingerName of ['index', 'middle', 'ring', 'pinky']) {
      const finger = find(new RegExp(sideName + 'hand' + fingerName + '1'))
      if (finger) fingers.push(finger)
    }
    posed = true
    const upperLeg = find(new RegExp('(?:' + sideName + 'upleg|upleg' + side + '|thigh' + side + ')'))
    if (upperLeg) upperLegs.push({ bone: upperLeg, sign })
  }
  const spineBones = bones.filter(bone => /spine/.test(boneKey(bone)) && !/spine3|spine03/.test(boneKey(bone)))
  const head = find(/head|mixamorighead|bip01.*head|cranium/i)
  const neck = find(/neck|mixamorigneck/i)
  const framePoses: PoseBone[] = []
  const addPose = (bone: THREE.Bone | undefined, axis: THREE.Vector3, angle = 0, breath = 0, secondaryAxis?: THREE.Vector3, secondaryAngle = 0) => {
    if (!bone) return
    const restQuaternion = restQuaternions.get(bone)
    if (!restQuaternion) return
    framePoses.push({
      bone,
      restQuaternion,
      offset: restQuaternion.clone().invert().multiply(bone.quaternion),
      axis,
      angle,
      breath,
      secondaryAxis,
      secondaryAngle,
    })
  }
  shoulders.forEach(({ bone, sign }) => addPose(bone, new THREE.Vector3(0, 0, 1), sign * 0.05, sign * 0.012, new THREE.Vector3(1, 0, 0), -0.035))
  upperArms.forEach(({ bone, sign }) => addPose(bone, new THREE.Vector3(0, 0, 1), sign * 0.04))
  forearms.forEach(({ bone }) => addPose(bone, new THREE.Vector3(1, 0, 0), 0.17))
  hands.forEach(({ bone, sign }) => addPose(bone, new THREE.Vector3(0, 1, 0), -sign * 0.12))
  thumbs.forEach(({ bone, sign }) => addPose(bone, new THREE.Vector3(1, 0, 0), sign * 0.14))
  fingers.forEach(bone => addPose(bone, new THREE.Vector3(1, 0, 0), 0.3))
  upperLegs.forEach(({ bone, sign }) => addPose(bone, new THREE.Vector3(0, 0, 1), sign * 0.08))
  spineBones.forEach(bone => addPose(bone, new THREE.Vector3(1, 0, 0), -0.02, 0.027 / Math.max(spineBones.length, 1)))
  return { posed, poseBones: framePoses, head, neck }
}

function Model({ reduced, focusRunning, pointer, reaction, onSelect, scrollCurrent, hovered }: {
  reduced: boolean
  focusRunning: boolean
  pointer: React.RefObject<{ x: number; y: number }>
  reaction: React.RefObject<number>
  onSelect: () => void
  scrollCurrent: React.RefObject<number>
  hovered: React.RefObject<boolean>
}) {
  const gltf = useGLTF(MODEL_URL)
  const gl = useThree(s => s.gl)
  const group = useRef<THREE.Group>(null)
  const anchor = useRef<THREE.Group>(null)
  const smoothPointer = useRef({ x: 0, y: 0 })
  const { actions, names } = useAnimations(gltf.animations, group)
  const normalized = useMemo(() => {
    const obj = clone(gltf.scene)
    const lifted = new Map<THREE.Material, THREE.Material>()
    const liftMaterial = (original: THREE.Material) => {
      const existing = lifted.get(original)
      if (existing) return existing
      const material = original.clone()
      if (material instanceof THREE.MeshStandardMaterial) {
        material.envMapIntensity = 1.2
        material.roughness = THREE.MathUtils.clamp(material.roughness, 0.3, 0.82)
        material.metalness = Math.min(material.metalness, 0.35)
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
    const rig = relaxPose(obj)
    if (!rig.posed) console.info('No matching arm rig. Model nodes:', (() => { const names: string[] = []; obj.traverse(n => names.push(n.name)); return names })())
    obj.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(obj)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const tracking = [rig.head, rig.neck].filter((bone): bone is THREE.Bone => !!bone).map(bone => {
      const parent = bone.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion()
      return { bone, rest: bone.quaternion.clone(), parent, inverse: parent.clone().invert(), target: new THREE.Quaternion() }
    })
    return { obj, rig, poseRotation: new THREE.Quaternion(), turn: new THREE.Quaternion(),
      tracking,
      turnEuler: new THREE.Euler(),
      scale: size.y > 0 ? HERO_HEIGHT / size.y : 1, offset: [-center.x, -box.min.y, -center.z] as [number, number, number] }
  }, [gltf.scene, gl])
  useEffect(() => {
    window.dispatchEvent(new Event('chronos:stage-ready'))
  }, [normalized])
  useEffect(() => () => {
    normalized.obj.traverse(node => {
      if (node instanceof THREE.Mesh) {
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        materials.forEach(material => material.dispose())
      }
    })
  }, [normalized])
  useEffect(() => {
    if (reduced || !names.length) return
    const action = actions[names[0]]
    action?.reset().play()
    return () => { action?.stop() }
  }, [actions, names, reduced])
  useFrame(({ clock }, delta) => {
    if (!group.current) return
    const smooth = smoothPointer.current
    smooth.x = pointer.current.x
    smooth.y = pointer.current.y
    const hasTracking = normalized.tracking.length > 0
    const target = reduced || hasTracking ? 0 : smooth.x * 0.38
    const scroll = scrollCurrent.current
    if (anchor.current) anchor.current.position.y = -1.5
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, MODEL_Y_ROTATION + target + 0.18 * scroll, 14, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, focusRunning ? 0.045 : 0, 4, delta)
    const { head } = normalized.rig
    const breath = reduced ? 0 : Math.sin(clock.elapsedTime * 1.4)
    for (const pose of normalized.rig.poseBones) {
      pose.bone.quaternion.copy(pose.restQuaternion).multiply(pose.offset)
      const angle = pose.angle + pose.breath * breath
      if (angle !== 0) {
        normalized.poseRotation.setFromAxisAngle(pose.axis, angle)
        pose.bone.quaternion.multiply(normalized.poseRotation)
      }
      if (pose.secondaryAxis && pose.secondaryAngle !== 0) {
        normalized.poseRotation.setFromAxisAngle(pose.secondaryAxis, pose.secondaryAngle)
        pose.bone.quaternion.multiply(normalized.poseRotation)
      }
      pose.bone.updateMatrixWorld(true)
    }
    if (hasTracking) {
      const elapsed = performance.now() - reaction.current
      const nod = !reduced && elapsed < 650 ? Math.sin(elapsed / 650 * Math.PI) * 0.12 : 0
      for (const track of normalized.tracking) {
        const isHead = track.bone === head
        const pitch = isHead ? 0.32 : 0.16
        const yaw = isHead ? 0.68 : 0.32
        normalized.turnEuler.set(nod + (reduced ? 0 : -smooth.y * pitch), reduced ? 0 : smooth.x * yaw, 0)
        normalized.turn.setFromEuler(normalized.turnEuler)
        track.bone.parent?.getWorldQuaternion(track.parent)
        track.inverse.copy(track.parent).invert()
        track.target.copy(track.inverse).multiply(normalized.turn).multiply(track.parent).multiply(track.rest)
        track.bone.quaternion.slerp(track.target, reduced ? 1 : 1 - Math.exp(-14 * delta))
      }
    } else if (!reduced) {
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, (focusRunning ? 0.045 : 0) - smooth.y * 0.18, 14, delta)
    }
  })
  return <group ref={anchor} position={[0, -1.5, 0]}><group ref={group}>
    <group scale={normalized.scale}><primitive object={normalized.obj} position={normalized.offset} /></group>
    <mesh position={[0, HERO_HEIGHT / 2, 0]}
      onPointerOver={e => { e.stopPropagation(); hovered.current = true; gl.domElement.style.cursor = 'pointer' }}
      onPointerOut={() => { hovered.current = false; gl.domElement.style.cursor = '' }}
      onClick={e => { e.stopPropagation(); onSelect() }}>
      <capsuleGeometry args={[0.48, HERO_HEIGHT - 0.96, 4, 8]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  </group></group>
}

function Lights({ focusRunning, reduced, hovered, reaction }: { focusRunning: boolean; reduced: boolean; hovered: React.RefObject<boolean>; reaction: React.RefObject<number> }) {
  const rim = useRef<THREE.PointLight>(null)
  const bounce = useRef<THREE.PointLight>(null)
  const ambient = useRef<THREE.HemisphereLight>(null)
  const colors = useMemo(() => ({ cyan: new THREE.Color('#4ECDC4'), amber: new THREE.Color('#E5A93C') }), [])
  useFrame((_, delta) => {
    const blend = reduced ? 1 : 1 - Math.exp(-3 * delta)
    if (rim.current) {
      rim.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
      rim.current.intensity = THREE.MathUtils.lerp(rim.current.intensity, (hovered.current ? 6.8 : 6) + Math.max(0, 1 - (performance.now() - reaction.current) / 850) * 2, blend)
    }
    if (bounce.current) {
      bounce.current.intensity = THREE.MathUtils.lerp(bounce.current.intensity, focusRunning ? 1.8 : 1.2, blend)
      bounce.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
    }
    if (ambient.current) ambient.current.intensity = THREE.MathUtils.lerp(ambient.current.intensity, focusRunning ? 1.3 : 1.45, blend)
  })
  return <>
    <hemisphereLight ref={ambient} color="#DCEEFF" groundColor="#2A1F14" intensity={1.45} />
    <directionalLight color="#FFFFFF" intensity={3.4} position={[1.8, 3.8, 5.2]} />
    <pointLight ref={rim} color="#4ECDC4" intensity={6} position={[-3.2, 2.8, -2.5]} />
    <pointLight color="#E5A93C" intensity={4.5} position={[3.2, 2.2, -2.2]} />
    <pointLight ref={bounce} color="#4ECDC4" intensity={1.2} position={[0, -1.2, 0.4]} />
  </>
}

function CameraFit({ focusRunning, reduced }: { focusRunning: boolean; reduced: boolean }) {
  const { camera, size, invalidate } = useThree()
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  const chipFocus = useRef(0)
  const appliedFocus = useRef(0)
  useEffect(() => {
    const focus = (event: Event) => {
      chipFocus.current = reduced ? 0 : (event as CustomEvent<number>).detail
      invalidate()
    }
    window.addEventListener('chronos:chip-focus', focus)
    return () => window.removeEventListener('chronos:chip-focus', focus)
  }, [invalidate, reduced])
  useEffect(() => {
    let distance = 5.8
    const sample = new THREE.Vector3()
    for (; distance < 20; distance += 0.1) {
      appliedFocus.current = 0
      camera.position.set(0, 1.45, distance)
      camera.lookAt(0, 0.72, 0)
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
    controls.current?.target.set(0, 0.72, 0)
    controls.current?.update()
    invalidate()
  }, [camera, size.width, size.height, invalidate])
  useFrame((_, delta) => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const target = focusRunning ? 36 : 37
      const fov = reduced ? target : THREE.MathUtils.damp(camera.fov, target, 3, delta)
      if (Math.abs(camera.fov - fov) > 0.0001) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
    const orbit = controls.current
    if (!orbit) return
    const focus = reduced ? 0 : THREE.MathUtils.damp(appliedFocus.current, chipFocus.current, 5, delta)
    if (Math.abs(focus - appliedFocus.current) > 0.0001) {
      camera.position.x += focus - appliedFocus.current
      appliedFocus.current = focus
      orbit.update()
      invalidate()
    }

  })
  return <OrbitControls ref={controls} enableZoom={false} enablePan={false} target={[0, 0.72, 0]}
    maxPolarAngle={Math.PI * 0.56} minPolarAngle={Math.PI * 0.24}
    maxAzimuthAngle={0.6} minAzimuthAngle={-0.6} enableDamping dampingFactor={0.06} />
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

function Pedestal({ rings, dayCount, onWedge, onHover, reduced, reaction, scrollCurrent, hovered, month }: Pick<Props, 'rings' | 'dayCount' | 'onWedge' | 'month'> & {
  onHover: (value: string) => void
  reduced: boolean
  reaction: React.RefObject<number>
  scrollCurrent: React.RefObject<number>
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
      if (!reduced) spin.current = (spin.current + Math.min(delta, 0.1) * 0.12) % (Math.PI * 2)
      dais.current.rotation.z = spin.current + 0.8 * scrollCurrent.current
      dais.current.position.y = -1.55
    }
    if (core.current) {
      core.current.opacity = 0.45 + (!reduced ? Math.sin(clock.elapsedTime * 1.4) * 0.08 : 0) + (hovered.current ? 0.15 : 0)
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

function ScrollMotion({ current, reduced }: {
  current: React.RefObject<number>
  reduced: boolean
}) {
  const target = useRef(0)
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => {
    if (reduced) {
      target.current = current.current = 0
      invalidate()
      return
    }
    const update = () => {
      target.current = getCommandScrollProgress()
      invalidate()
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [current, reduced, invalidate])
  useFrame((_, delta) => {
    if (reduced) return
    const difference = target.current - current.current
    current.current = Math.abs(difference) < 0.0001 ? target.current
      : current.current + difference * (1 - Math.pow(0.92, Math.min(delta, 0.1) * 60))
    if (Math.abs(target.current - current.current) > 0.0001) invalidate()
  }, -2)
  return null
}

export function SpidermanCenterpiece3D({ rings, dayCount, month, onWedge, focusRunning, completion = 0, fallback }: Props) {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const stage = useRef<HTMLDivElement>(null)
  const hovered = useRef(false)
  const scrollCurrent = useRef(0)
  const caption = useRef<HTMLDivElement>(null)
  const onHover = React.useCallback((label: string) => {
    if (caption.current) {
      caption.current.textContent = label || month + ' · Drag to orbit · Select a day ring'
      caption.current.classList.toggle('is-inspecting', !!label)
    }
  }, [month])
  const pointer = useRef({ x: 0, y: 0 })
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
  }, [completion])
  const pulse = () => { reaction.current = performance.now() }
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduced(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  return <div className="spiderman-stage" ref={stage}>
    <div className="stage-canvas-wrap">
    <StageBoundary fallback={fallback}>
      <Canvas camera={{ position: [0, 1.45, 5.1], fov: 37 }} dpr={[1.25, 2]} shadows={false}
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.32 }}
        frameloop={reduced ? 'demand' : 'always'} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false }}
        fallback={fallback}>
        <ScrollMotion current={scrollCurrent} reduced={reduced} />
        <MusicOrbitMotion nodes={musicNodes} hovered={musicHovered} reduced={reduced} />
        <OrbitingQuotes3D nodes={quoteNodes} mobileNodes={mobileQuoteNodes} reduced={reduced} scroll={scrollCurrent} />
        <CameraFit focusRunning={focusRunning} reduced={reduced} />
        <Lights focusRunning={focusRunning} reduced={reduced} hovered={hovered} reaction={reaction} />
        <Atmosphere reduced={reduced} pointer={pointer} particlesEnabled={true} />
        <Pedestal rings={rings} dayCount={dayCount} month={month} onWedge={onWedge} onHover={onHover} reduced={reduced} reaction={reaction} scrollCurrent={scrollCurrent} hovered={hovered} />
        <Suspense fallback={null}><Model reduced={reduced} focusRunning={focusRunning} pointer={pointer} reaction={reaction} onSelect={pulse} scrollCurrent={scrollCurrent} hovered={hovered} /></Suspense>
      </Canvas>
    </StageBoundary>
    </div>
    <AudioMemoryDeck nodes={musicNodes} hovered={musicHovered} />
    <QuoteOverlay nodes={quoteNodes} mobileNodes={mobileQuoteNodes} />
    <div className="stage-caption" ref={caption} aria-live="polite">{month + " · Drag to orbit · Select a day ring"}</div>
  </div>
}

if (typeof window !== 'undefined') useGLTF.preload(MODEL_URL)
