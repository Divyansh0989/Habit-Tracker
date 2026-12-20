import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { AudioMemoryDeck } from './AudioMemoryDeck'
import { MusicOrbitMotion } from './OrbitingMusicSphere3D'
import '../styles/spatial-corridor.css'
import { RainSystem3D, DaisRainRipples, NightSkyline } from './RainSystem3D'
import { HabitBand } from './HabitBand'
import { StageSurroundings } from './StageSurroundings'
import { getCommandScrollProgress } from '../animation/commandScroll'
import { OrbitingQuotes3D, QuoteOverlay } from './OrbitingQuotes3D'

// Use Math.PI if facing backward, or ±Math.PI / 2 if facing sideways.
const MODEL_Y_ROTATION = -0.18
const MODEL_URL = '/models/spiderman.glb'
const HERO_HEIGHT = 4.65
const DAIS_TOP_Y = -1.62
const MATRIX_SCALE = 0.52
const FOREARM_FORWARD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.07)
const LEFT_FOREARM_TWIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.28)
const RIGHT_FOREARM_TWIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.28)
const LEFT_HAND_NEUTRAL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.16)
const RIGHT_HAND_NEUTRAL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.16)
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

type CharacterRig = {
  skin: THREE.SkinnedMesh
  leftArm?: THREE.Bone
  rightArm?: THREE.Bone
  leftForearm?: THREE.Bone
  rightForearm?: THREE.Bone
  leftHand?: THREE.Bone
  rightHand?: THREE.Bone
  fingerBones: THREE.Bone[]
  head?: THREE.Bone
  neck?: THREE.Bone
  chest?: THREE.Bone
}

function resolveRig(scene: THREE.Object3D): CharacterRig | null {
  let skin: THREE.SkinnedMesh | undefined
  scene.traverse(node => { if (!skin && node instanceof THREE.SkinnedMesh) skin = node })
  if (!skin) return null
  const bones = skin.skeleton.bones
  const find = (name: RegExp) => bones.find(bone => name.test(bone.name))
  return {
    skin,
    leftArm: find(/^mixamorig:?leftarm_09$/i),
    rightArm: find(/^mixamorig:?rightarm_033$/i),
    leftForearm: find(/^mixamorig:?leftforearm_010$/i),
    rightForearm: find(/^mixamorig:?rightforearm_034$/i),
    leftHand: find(/^mixamorig:?lefthand_011$/i),
    rightHand: find(/^mixamorig:?righthand_035$/i),
    fingerBones: bones.filter(bone => /^mixamorig:?(?:left|right)(?:index|middle|ring|pinky)[123]_/i.test(bone.name)),
    head: find(/^mixamorig:?head_06$/i) ?? find(/head/i),
    neck: find(/^mixamorig:?neck_05$/i) ?? find(/neck/i),
    chest: find(/^mixamorig:?spine2_04$/i) ?? find(/spine2|chest/i),
  }
}

type ArmPose = {
  skin: THREE.SkinnedMesh
  left: THREE.Bone
  right: THREE.Bone
  leftForearm?: THREE.Bone
  rightForearm?: THREE.Bone
  leftHand: THREE.Bone
  rightHand: THREE.Bone
  leftRest: THREE.Quaternion
  rightRest: THREE.Quaternion
  leftForearmRest?: THREE.Quaternion
  rightForearmRest?: THREE.Quaternion
  leftHandRest: THREE.Quaternion
  rightHandRest: THREE.Quaternion
  fingers: Array<{ bone: THREE.Bone; rest: THREE.Quaternion; curl: THREE.Quaternion }>
  origin: THREE.Vector3
  endpoint: THREE.Vector3
  direction: THREE.Vector3
  targetDirection: THREE.Vector3
  worldQ: THREE.Quaternion
  parentQ: THREE.Quaternion
  deltaQ: THREE.Quaternion
  targetQ: THREE.Quaternion
}

function aimBone(bone: THREE.Bone, child: THREE.Bone, x: number, y: number, pose: ArmPose) {
  const parent = bone.parent
  if (!parent) return
  bone.getWorldPosition(pose.origin)
  child.getWorldPosition(pose.endpoint)
  pose.direction.copy(pose.endpoint).sub(pose.origin).normalize()
  pose.targetDirection.set(x, y, 0.04).normalize()
  pose.deltaQ.setFromUnitVectors(pose.direction, pose.targetDirection)
  bone.getWorldQuaternion(pose.worldQ)
  parent.getWorldQuaternion(pose.parentQ)
  pose.targetQ.copy(pose.deltaQ).multiply(pose.worldQ)
  bone.quaternion.copy(pose.parentQ.invert().multiply(pose.targetQ))
  bone.updateMatrixWorld(true)
}

function Model({ reduced, focusRunning, pointer, onSelect, scrollCurrent, hovered }: {
  reduced: boolean
  focusRunning: boolean
  pointer: React.RefObject<{ x: number; y: number }>
  onSelect: () => void
  scrollCurrent: React.RefObject<number>
  hovered: React.RefObject<boolean>
}) {
  const gltf = useGLTF(MODEL_URL)
  const gl = useThree(s => s.gl)
  const invalidate = useThree(s => s.invalidate)
  const group = useRef<THREE.Group>(null)
  const smoothPointer = useRef({ x: 0, y: 0 })
  const armPoseRef = useRef<ArmPose | null>(null)
  const normalized = useMemo(() => {
    const obj = SkeletonUtils.clone(gltf.scene)
    const rig = resolveRig(obj)
    const lifted = new Map<THREE.Material, THREE.Material>()
    const liftMaterial = (original: THREE.Material) => {
      const existing = lifted.get(original)
      if (existing) return existing
      const material = original.clone()
      if (material instanceof THREE.MeshStandardMaterial) {
        material.metalness = 0.08
        material.roughness = THREE.MathUtils.clamp(material.roughness ?? 0.6, 0.56, 0.76)
        material.envMapIntensity = 1.45
        material.transparent = false
        material.depthWrite = true
        material.needsUpdate = true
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
          if (!(material instanceof THREE.MeshStandardMaterial)) continue
          const surface = material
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
    obj.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(obj)
    const size = box.getSize(new THREE.Vector3())
    const scale = HERO_HEIGHT / Math.max(size.y, 0.001)
    obj.scale.setScalar(scale)
    obj.updateMatrixWorld(true)
    const scaledBox = new THREE.Box3().setFromObject(obj)
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3())
    obj.position.x -= scaledCenter.x
    obj.position.z -= scaledCenter.z
    obj.position.y -= scaledBox.min.y
    obj.updateMatrixWorld(true)
    return {
      obj,
      rig,
      rest: rig ? [rig.head, rig.neck, rig.chest].map(bone => bone?.quaternion.clone() ?? null) : [],
      turnEuler: new THREE.Euler(),
      turn: new THREE.Quaternion(),
    }
  }, [gltf.scene, gl])
  useEffect(() => {
    const rig = normalized.rig
    if (!rig?.skin || !rig.leftArm || !rig.rightArm) return
    const { skin, leftArm, rightArm, leftForearm, rightForearm, leftHand, rightHand, fingerBones } = rig
    if (!leftHand || !rightHand) return
    for (const bone of [leftArm, rightArm, leftForearm, rightForearm, leftHand, rightHand, ...fingerBones]) if (bone) bone.matrixAutoUpdate = true
    armPoseRef.current = {
      skin, left: leftArm, right: rightArm, leftForearm, rightForearm, leftHand, rightHand,
      leftRest: leftArm.quaternion.clone(), rightRest: rightArm.quaternion.clone(),
      leftForearmRest: leftForearm?.quaternion.clone(), rightForearmRest: rightForearm?.quaternion.clone(),
      leftHandRest: leftHand.quaternion.clone(), rightHandRest: rightHand.quaternion.clone(),
      fingers: fingerBones.map(bone => {
        const segment = Number(bone.name.match(/([123])_\d+$/)?.[1] ?? 1)
        const isLeft = /left/i.test(bone.name)
        const angle = (segment === 1 ? 0.22 : segment === 2 ? 0.15 : 0.1) * (isLeft ? 1 : -1)
        return { bone, rest: bone.quaternion.clone(), curl: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle) }
      }),
      origin: new THREE.Vector3(), endpoint: new THREE.Vector3(), direction: new THREE.Vector3(), targetDirection: new THREE.Vector3(),
      worldQ: new THREE.Quaternion(), parentQ: new THREE.Quaternion(), deltaQ: new THREE.Quaternion(), targetQ: new THREE.Quaternion(),
    }
    invalidate()
  }, [normalized, invalidate])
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
  useFrame(({ clock }, delta) => {
    if (!group.current) return
    const smooth = smoothPointer.current
    const pointerDamp = reduced ? 1 : 1 - Math.exp(-12 * delta)
    smooth.x += (pointer.current.x - smooth.x) * pointerDamp
    smooth.y += (pointer.current.y - smooth.y) * pointerDamp
    const scroll = scrollCurrent.current
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, MODEL_Y_ROTATION + (normalized.rig?.head ? 0 : smooth.x * 0.32) + 0.18 * scroll, 14, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, focusRunning ? 0.045 : 0, 4, delta)
    const rig = normalized.rig
    if (rig) {
      const bones = [rig.head, rig.neck]
      bones.forEach((bone, index) => {
        const rest = normalized.rest[index]
        if (!bone || !rest) return
        const share = index === 0 ? 0.7 : 0.3
        normalized.turnEuler.set(-smooth.y * 0.24 * share, smooth.x * 0.48 * share, 0)
        normalized.turn.setFromEuler(normalized.turnEuler)
        bone.quaternion.copy(rest).multiply(normalized.turn)
      })
      if (rig.chest && normalized.rest[2]) {
        normalized.turnEuler.set(0, 0, reduced ? 0 : Math.sin(clock.elapsedTime * 1.4) * 0.008)
        normalized.turn.setFromEuler(normalized.turnEuler)
        rig.chest.quaternion.copy(normalized.rest[2]).multiply(normalized.turn)
      }
    }
    const armPose = armPoseRef.current
    if (armPose) {
      armPose.left.quaternion.copy(armPose.leftRest)
      armPose.right.quaternion.copy(armPose.rightRest)
      if (armPose.leftForearm && armPose.leftForearmRest) {
        armPose.leftForearm.quaternion.copy(armPose.leftForearmRest)
      }
      if (armPose.rightForearm && armPose.rightForearmRest) {
        armPose.rightForearm.quaternion.copy(armPose.rightForearmRest)
      }
      armPose.leftHand.quaternion.copy(armPose.leftHandRest)
      armPose.rightHand.quaternion.copy(armPose.rightHandRest)
      for (const finger of armPose.fingers) finger.bone.quaternion.copy(finger.rest)
      normalized.obj.updateMatrixWorld(true)
      const leftSide = armPose.leftForearm
        ? (armPose.leftForearm.getWorldPosition(armPose.endpoint).sub(armPose.left.getWorldPosition(armPose.origin)).x < 0 ? -1 : 1)
        : -1
      const rightSide = armPose.rightForearm
        ? (armPose.rightForearm.getWorldPosition(armPose.endpoint).sub(armPose.right.getWorldPosition(armPose.origin)).x < 0 ? -1 : 1)
        : 1
      const outward = Math.sin(THREE.MathUtils.degToRad(14))
      const down = -Math.cos(THREE.MathUtils.degToRad(14))
      if (armPose.leftForearm) aimBone(armPose.left, armPose.leftForearm, leftSide * outward, down, armPose)
      if (armPose.rightForearm) aimBone(armPose.right, armPose.rightForearm, rightSide * outward, down, armPose)
      if (armPose.leftForearm && armPose.leftForearmRest) {
        armPose.leftForearm.quaternion.copy(armPose.leftForearmRest).multiply(FOREARM_FORWARD).multiply(LEFT_FOREARM_TWIST)
        armPose.leftForearm.updateMatrixWorld(true)
      }
      if (armPose.rightForearm && armPose.rightForearmRest) {
        armPose.rightForearm.quaternion.copy(armPose.rightForearmRest).multiply(FOREARM_FORWARD).multiply(RIGHT_FOREARM_TWIST)
        armPose.rightForearm.updateMatrixWorld(true)
      }
      armPose.leftHand.quaternion.copy(armPose.leftHandRest).multiply(LEFT_HAND_NEUTRAL)
      armPose.rightHand.quaternion.copy(armPose.rightHandRest).multiply(RIGHT_HAND_NEUTRAL)
      for (const finger of armPose.fingers) finger.bone.quaternion.copy(finger.rest).multiply(finger.curl)
      armPose.leftHand.updateMatrixWorld(true)
      armPose.rightHand.updateMatrixWorld(true)
      armPose.skin.skeleton.update()
    }
  })
  return <group ref={group} position={[0, DAIS_TOP_Y, 0]}>
    <primitive object={normalized.obj} />
    <mesh position={[0, HERO_HEIGHT / 2, 0]}
      onPointerOver={e => { e.stopPropagation(); hovered.current = true; gl.domElement.style.cursor = 'pointer' }}
      onPointerOut={() => { hovered.current = false; gl.domElement.style.cursor = '' }}
      onClick={e => { e.stopPropagation(); onSelect() }}>
      <capsuleGeometry args={[0.48, HERO_HEIGHT - 0.96, 4, 8]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  </group>
}

function Lights({ focusRunning, reduced, hovered, reaction }: { focusRunning: boolean; reduced: boolean; hovered: React.RefObject<boolean>; reaction: React.RefObject<number> }) {
  const rim = useRef<THREE.PointLight>(null)
  const bounce = useRef<THREE.PointLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const hemisphere = useRef<THREE.HemisphereLight>(null)
  const colors = useMemo(() => ({ cyan: new THREE.Color('#4ECDC4'), amber: new THREE.Color('#E5A93C') }), [])
  useFrame((_, delta) => {
    const blend = reduced ? 1 : 1 - Math.exp(-3 * delta)
    if (rim.current) {
      rim.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
      rim.current.intensity = THREE.MathUtils.lerp(rim.current.intensity, (hovered.current ? 6.2 : 5.8) + Math.max(0, 1 - (performance.now() - reaction.current) / 850) * 0.6, blend)
    }
    if (bounce.current) {
      bounce.current.intensity = THREE.MathUtils.lerp(bounce.current.intensity, focusRunning ? 1.35 : 1.0, blend)
      bounce.current.color.lerp(focusRunning ? colors.amber : colors.cyan, blend)
    }
    if (ambient.current) ambient.current.intensity = THREE.MathUtils.lerp(ambient.current.intensity, 0.62, blend)
    if (hemisphere.current) hemisphere.current.intensity = THREE.MathUtils.lerp(hemisphere.current.intensity, 1.35, blend)
  })
  return <>
    <ambientLight ref={ambient} color="#EAF2FF" intensity={0.62} />
    <hemisphereLight ref={hemisphere} args={['#E6F3FF', '#2B394B', 1.35]} />
    <directionalLight color="#FFFFFF" intensity={2.55} position={[1.4, 4.2, 6.2]} />
    <pointLight color="#C9F5F2" intensity={3.8} distance={9} position={[-3.8, 1.2, 2.8]} />
    <pointLight color="#FFE4B5" intensity={3.8} distance={9} position={[3.8, 1.2, 2.8]} />
    <pointLight ref={rim} color="#4ECDC4" intensity={5.8} position={[-3.2, 3, -3]} />
    <pointLight color="#E5A93C" intensity={4.6} position={[3.2, 2.4, -2.6]} />
    <pointLight ref={bounce} color="#4ECDC4" intensity={1} position={[0, -1.2, 0.4]} />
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
        sample.set(2.28 * MATRIX_SCALE * Math.cos(a), DAIS_TOP_Y - y * MATRIX_SCALE * Math.cos(Math.PI * 0.45), y * MATRIX_SCALE * Math.sin(Math.PI * 0.45)).project(camera)
        if (Math.abs(sample.x) > 0.93 || Math.abs(sample.y) > 0.93) { fits = false; break }
      }
      sample.set(0, DAIS_TOP_Y + HERO_HEIGHT, 0).project(camera)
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

function Pedestal({ rings, dayCount, onWedge, onHover, reduced, reaction, hovered, month }: Pick<Props, 'rings' | 'dayCount' | 'onWedge' | 'month'> & {
  onHover: (value: string) => void
  reduced: boolean
  reaction: React.RefObject<number>
  hovered: React.RefObject<boolean>
}) {
  const dais = useRef<THREE.Group>(null)
  const outerRings = useRef<THREE.Group>(null)
  const outerRotation = useRef(0)
  const shadow = useRadialTexture()
  const core = useRef<THREE.MeshBasicMaterial>(null)
  const coreRing = useRef<THREE.Mesh>(null)
  const pulse = useRef<THREE.Mesh>(null)
  const pulseMaterial = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }, delta) => {
    if (dais.current) {
      dais.current.position.y = DAIS_TOP_Y
    }
    if (outerRings.current && !reduced) {
      outerRotation.current = (outerRotation.current + Math.min(delta, 0.1) * 0.08) % (Math.PI * 2)
      outerRings.current.rotation.z = outerRotation.current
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
  return <group ref={dais} position={[0, DAIS_TOP_Y, 0]} rotation={[-Math.PI * 0.45, 0, 0]} scale={MATRIX_SCALE}>
    <mesh><circleGeometry args={[0.66, 64]} /><meshBasicMaterial color="#101b22" side={THREE.DoubleSide} /></mesh>
    <mesh position={[0, 0, 0.006]} scale={[1.1, 0.72, 1]}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial map={shadow} color="#000000" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    <mesh ref={coreRing} position={[0, 0, 0.04]}><ringGeometry args={[0.53, 0.54, 96]} />
      <meshBasicMaterial ref={core} color="#E5A93C" transparent opacity={0.45} side={THREE.DoubleSide} />
    </mesh>
    <mesh ref={pulse} position={[0, 0, 0.06]} visible={false}>
      <ringGeometry args={[0.97, 1, 96]} /><meshBasicMaterial ref={pulseMaterial} color="#4ECDC4" transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    <mesh><ringGeometry args={[0.68, 0.692, 128]} /><meshBasicMaterial color="#4ECDC4" transparent opacity={0.42} side={THREE.DoubleSide} /></mesh>
    <group ref={outerRings}>
      {[2.15, 2.26].map(r => <mesh key={r}>
        <ringGeometry args={[r, r + 0.012, 128]} /><meshBasicMaterial color="#4ECDC4" transparent opacity={0.42} side={THREE.DoubleSide} />
      </mesh>)}
    </group>
    <DaisRainRipples reduced={reduced} planeOffset={0.012} />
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
        onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.24 }}
        frameloop={reduced ? 'demand' : 'always'} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false }}
        fallback={fallback}>
        <ScrollMotion current={scrollCurrent} reduced={reduced} />
        <MusicOrbitMotion nodes={musicNodes} hovered={musicHovered} reduced={reduced} />
        <OrbitingQuotes3D nodes={quoteNodes} mobileNodes={mobileQuoteNodes} reduced={reduced} scroll={scrollCurrent} />
        <CameraFit focusRunning={focusRunning} reduced={reduced} />
        <Lights focusRunning={focusRunning} reduced={reduced} hovered={hovered} reaction={reaction} />
        <Atmosphere reduced={reduced} pointer={pointer} particlesEnabled={true} />
        <Pedestal rings={rings} dayCount={dayCount} month={month} onWedge={onWedge} onHover={onHover} reduced={reduced} reaction={reaction} hovered={hovered} />
        <Suspense fallback={null}><Model reduced={reduced} focusRunning={focusRunning} pointer={pointer} onSelect={pulse} scrollCurrent={scrollCurrent} hovered={hovered} /></Suspense>
      </Canvas>
    </StageBoundary>
    </div>
    <AudioMemoryDeck nodes={musicNodes} hovered={musicHovered} />
    <QuoteOverlay nodes={quoteNodes} mobileNodes={mobileQuoteNodes} />
    <div className="stage-caption" ref={caption} aria-live="polite">{month + " · Drag to orbit · Select a day ring"}</div>
  </div>
}

if (typeof window !== 'undefined') useGLTF.preload(MODEL_URL)
