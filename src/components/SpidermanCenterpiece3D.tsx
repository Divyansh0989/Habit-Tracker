import { Suspense, useEffect, useRef, useState, useCallback, useLayoutEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { useGLTF, useAnimations, OrbitControls } from '@react-three/drei'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { AudioMemoryDeck } from './AudioMemoryDeck'
import { MusicOrbitMotion } from './OrbitingMusicSphere3D'
import { NewYorkNightEnvironment } from './NewYorkNightEnvironment'
import { StageTargeting } from './StageTargeting'
import { LandingParticles } from './LandingParticles'
import { OrbitingQuotes3D, QuoteOverlay } from './OrbitingQuotes3D'
import '../styles/spatial-corridor.css'

interface SpidermanProps {
  isSongPlaying: boolean
  habitCompleteTrigger: number
  wristScreen: RefObject<WristScreen>
}

type WristScreen = {
  left: { x: number; y: number }
  right: { x: number; y: number }
  ready: boolean
}

function OrbitalMatrix() {
  const outerRing = useRef<THREE.Group>(null)
  const segmentMeshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const rings = useMemo(() => [
    { inner: 0.78, outer: 0.91, color: '#E5A93C' },
    { inner: 1.04, outer: 1.17, color: '#4ECDC4' },
    { inner: 1.30, outer: 1.43, color: '#E5A93C' },
    { inner: 1.58, outer: 1.72, color: '#4ECDC4' },
    { inner: 1.88, outer: 2.02, color: '#273542' },
  ], [])
  const segmentCount = 31
  const segmentGeometries = useMemo(() => rings.slice(0, -1).map(ring =>
    new THREE.RingGeometry(ring.inner, ring.outer, 8, 1,
      Math.PI / 2 - Math.PI * 2 / segmentCount + 0.012,
      Math.PI * 2 / segmentCount - 0.024)), [rings])
  useEffect(() => () => segmentGeometries.forEach(geometry => geometry.dispose()), [segmentGeometries])
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4()
    segmentMeshes.current.forEach(mesh => {
      if (!mesh) return
      for (let index = 0; index < segmentCount; index++) {
        matrix.makeRotationZ(-index * Math.PI * 2 / segmentCount)
        mesh.setMatrixAt(index, matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    })
  }, [segmentGeometries])
  useFrame((_, delta) => {
    if (outerRing.current) outerRing.current.rotation.z += delta * 0.08
  })

  return <group scale={0.5}>
    {/* Dark, shallow hub: its top sits just below the model's grounded feet. */}
    <mesh position={[0, -0.035, 0]}>
      <cylinderGeometry args={[0.78, 0.84, 0.07, 64]} />
      <meshBasicMaterial color="#0B1720" transparent opacity={0.72} depthWrite={false} />
    </mesh>
    <mesh position={[0, -0.007, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.76, 0.78, 64]} />
      <meshBasicMaterial color="#8CA3A8" transparent opacity={0.55} depthWrite={false} />
    </mesh>
    {rings.slice(0, -1).map((ring, ringIndex) => <instancedMesh
      key={ring.inner}
      ref={node => { segmentMeshes.current[ringIndex] = node }}
      args={[segmentGeometries[ringIndex], undefined, segmentCount]}
      position={[0, -0.012 + ringIndex * 0.0015, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <meshBasicMaterial color={ring.color} toneMapped={false} />
    </instancedMesh>)}
    <group ref={outerRing} position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[2.02, 2.055, 128]} />
      <meshBasicMaterial color="#4ECDC4" transparent opacity={0.56} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[2.18, 2.195, 128]} />
        <meshBasicMaterial color="#526474" transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
    <pointLight position={[0, 0.08, 0]} color="#4ECDC4" intensity={0.82} distance={3.8} />
  </group>
}

// Sample the two standing endpoints on a separate rig so the live mixer and
// its bindings never see a diagnostic pose.
function measureGroundOffsets(scene: THREE.Group, clips: THREE.AnimationClip[]) {
  const rig = cloneSkeleton(scene)
  const mixer = new THREE.AnimationMixer(rig)
  const hips = rig.getObjectByName('mixamorig:Hips') ?? rig.getObjectByName('mixamorigHips') ?? rig.getObjectByName('Hips')
  const sample = (name: string, atEnd: boolean) => {
    const clip = clips.find(item => item.name === name)
    if (!clip) return null
    mixer.stopAllAction()
    const action = mixer.clipAction(clip)
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    mixer.setTime(atEnd ? Math.max(0, clip.duration - 0.0001) : 0)
    rig.updateMatrixWorld(true)
    const bounds = new THREE.Box3()
    rig.traverse(object => {
      if ((object as THREE.SkinnedMesh).isSkinnedMesh) bounds.expandByObject(object, true)
    })
    return bounds.isEmpty() ? null : -bounds.min.y
  }
  const landing = sample('SwingToLand', true)
  const idle = sample('Idle', false)
  // Mixamo's hip axes are rotated by the imported armature. Sample in
  // world space so the forward travel is not mistaken for vertical motion.
  const travel: number[] = []
  const clip = clips.find(item => item.name === 'SwingToLand')
  if (clip && hips) {
    mixer.stopAllAction()
    const action = mixer.clipAction(clip)
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    const position = new THREE.Vector3()
    for (let i = 0; i <= 60; i++) {
      mixer.setTime(Math.min(clip.duration - 0.0001, clip.duration * i / 60))
      hips.updateWorldMatrix(true, false)
      travel.push(hips.getWorldPosition(position).z)
    }
    const endpoint = travel[travel.length - 1]
    for (let i = 0; i < travel.length; i++) travel[i] -= endpoint
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(rig)
  return { landing: landing ?? idle ?? 0, idle: idle ?? landing ?? 0, travel }
}

function CameraParallax({ reduced }: { reduced: boolean }) {
  const pointer = useRef({ x: 0, y: 0 })
  const offset = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const move = (event: PointerEvent) => {
      pointer.current.x = THREE.MathUtils.clamp(event.clientX / Math.max(1, window.innerWidth) * 2 - 1, -1, 1)
      pointer.current.y = THREE.MathUtils.clamp(1 - event.clientY / Math.max(1, window.innerHeight) * 2, -1, 1)
    }
    const reset = () => { pointer.current.x = 0; pointer.current.y = 0 }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('blur', reset)
    }
  }, [])
  useFrame(({ camera }, delta) => {
    const previous = offset.current
    const x = reduced ? 0 : THREE.MathUtils.damp(previous.x, pointer.current.x * 0.10, 3, delta)
    const y = reduced ? 0 : THREE.MathUtils.damp(previous.y, pointer.current.y * 0.06, 3, delta)
    camera.position.x += x - previous.x
    camera.position.y += y - previous.y
    previous.x = x
    previous.y = y
  })
  return null
}

function SpidermanModel({ isSongPlaying, habitCompleteTrigger, wristScreen, reduced }: SpidermanProps & { reduced: boolean }) {
  const reducedAtMount = useRef(reduced)
  const groupRef = useRef<THREE.Group>(null)
  const groundRef = useRef<THREE.Group>(null)
  const { scene, animations } = useGLTF('/models/spiderman.glb')
  const { actions } = useAnimations(animations, groupRef)

  const [phase, setPhase] = useState<'landing' | 'idle' | 'sad' | 'salute'>('landing')
  const phaseRef = useRef(phase)
  const activeActionRef = useRef<THREE.AnimationAction | null>(null)
  const isSongPlayingRef = useRef(isSongPlaying)
  const hipsRef = useRef<THREE.Object3D | null>(null)
  const hipAnchor = useRef(new THREE.Vector3())
  const hipWorld = useMemo(() => new THREE.Vector3(), [])
  const hipTarget = useMemo(() => new THREE.Vector3(), [])
  const entranceActive = useRef(true)
  const headRef = useRef<THREE.Object3D | null>(null)
  const neckRef = useRef<THREE.Object3D | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const headLook = useRef({ yaw: 0, pitch: 0 })
  const offsets = useRef({ landing: 0, idle: 0, travel: [] as number[] })
  const groundBlend = useRef({ value: 0, from: 0, elapsed: 0, landing: true })
  const appliedLook = useRef(false)
  const headOffset = useMemo(() => new THREE.Quaternion(), [])
  const neckOffset = useMemo(() => new THREE.Quaternion(), [])
  const lookWeight = useRef(0)
  const finishedListener = useRef<(() => void) | null>(null)
  const finishLanding = useRef<(() => void) | null>(null)
  const wristLocal = useRef({ left: new THREE.Vector3(), right: new THREE.Vector3() })
  const projectedWrist = useRef({ left: new THREE.Vector3(), right: new THREE.Vector3() })
  const headEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'XYZ'), [])
  const lookQuaternion = useMemo(() => new THREE.Quaternion(), [])
  phaseRef.current = phase

  // Keep latest prop value inside async animation callbacks
  useEffect(() => {
    isSongPlayingRef.current = isSongPlaying
  }, [isSongPlaying])
  useEffect(() => {
    const move = (event: PointerEvent) => {
      pointer.current.x = THREE.MathUtils.clamp(event.clientX / Math.max(window.innerWidth, 1) * 2 - 1, -1, 1)
      pointer.current.y = THREE.MathUtils.clamp(1 - event.clientY / Math.max(window.innerHeight, 1) * 2, -1, 1)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  // Normalize from the actual skinned geometry. The GLB armature's root
  // transform is not a reliable measure of the visible character bounds. Reset
  // first so Strict Mode's repeated layout effect never measures a prior fit.
  useLayoutEffect(() => {
    scene.scale.set(1, 1, 1)
    scene.position.set(0, 0, 0)
    scene.updateMatrixWorld(true)
    const skinnedMeshes: THREE.SkinnedMesh[] = []
    scene.traverse((object) => {
      if ((object as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = object as THREE.SkinnedMesh
        // The imported rig's cached bind-pose sphere is unreliable after animation
        // and normalization. Keep this single character visible during orbits.
        mesh.frustumCulled = false
        skinnedMeshes.push(mesh)
      }
    })

    const visibleBounds = new THREE.Box3().makeEmpty()
    for (const mesh of skinnedMeshes) visibleBounds.expandByObject(mesh, true)
    // Some exporters omit a usable skinned bound; retain a safe scene fallback.
    if (visibleBounds.isEmpty()) visibleBounds.setFromObject(scene)

    const sourceSize = visibleBounds.getSize(new THREE.Vector3())
    const targetHeight = 1.8
    const scale = targetHeight / Math.max(sourceSize.y, 0.001)
    scene.scale.setScalar(scale)
    scene.updateMatrixWorld(true)

    const scaledBounds = new THREE.Box3().makeEmpty()
    for (const mesh of skinnedMeshes) scaledBounds.expandByObject(mesh, true)
    if (scaledBounds.isEmpty()) scaledBounds.setFromObject(scene)
    const center = scaledBounds.getCenter(new THREE.Vector3())
    scene.position.x -= center.x
    scene.position.y -= scaledBounds.min.y
    scene.position.z -= center.z
    scene.updateMatrixWorld(true)
    offsets.current = measureGroundOffsets(scene, animations)
    groundBlend.current = { value: 0, from: 0, elapsed: 0, landing: true }

    const hips = scene.getObjectByName('mixamorig:Hips')
      ?? scene.getObjectByName('mixamorigHips')
      ?? scene.getObjectByName('Hips')
    hipsRef.current = hips ?? null
    if (hips) hips.getWorldPosition(hipAnchor.current)
    entranceActive.current = !reducedAtMount.current

    headRef.current = scene.getObjectByName('mixamorig:Head')
      ?? scene.getObjectByName('mixamorigHead')
      ?? scene.getObjectByName('Head')
      ?? null
    neckRef.current = scene.getObjectByName('mixamorig:Neck')
      ?? scene.getObjectByName('mixamorigNeck')
      ?? scene.getObjectByName('Neck')
      ?? null

    const wrapper = groupRef.current
    if (wrapper) {
      wrapper.updateWorldMatrix(true, true)
      const bounds = new THREE.Box3().setFromObject(scene)
      const size = bounds.getSize(new THREE.Vector3())
      const center = bounds.getCenter(new THREE.Vector3())
      const worldLeft = new THREE.Vector3(center.x - size.x * 0.43, bounds.min.y + size.y * 0.5, center.z + size.z * 0.08)
      const worldRight = new THREE.Vector3(center.x + size.x * 0.43, bounds.min.y + size.y * 0.5, center.z + size.z * 0.08)
      wristLocal.current.left.copy(wrapper.worldToLocal(worldLeft))
      wristLocal.current.right.copy(wrapper.worldToLocal(worldRight))
    }
  }, [scene, animations])

  // Remove only our previous offsets before Drei advances the mixer. Bones
  // without animation tracks would otherwise accumulate the offset forever.
  useFrame(() => {
    if (!appliedLook.current) return
    headRef.current?.quaternion.multiply(lookQuaternion.copy(headOffset).invert())
    neckRef.current?.quaternion.multiply(lookQuaternion.copy(neckOffset).invert())
    appliedLook.current = false
  }, -1)

  // Keep lateral motion centered and replay the landing's world-space
  // forward travel relative to its endpoint on the pedestal.
  useFrame(({ camera }, delta) => {
    const hips = hipsRef.current
    const landingAction = actions['SwingToLand']
    const travel = offsets.current.travel
    let z = 0
    if (entranceActive.current && landingAction && travel.length > 1) {
      const duration = landingAction.getClip().duration
      const progress = !landingAction.enabled && phaseRef.current !== 'landing'
        ? 1 : THREE.MathUtils.clamp(landingAction.time / duration, 0, 1)
      const index = progress * (travel.length - 1)
      const lo = Math.floor(index)
      z = THREE.MathUtils.lerp(travel[lo], travel[Math.min(lo + 1, travel.length - 1)], index - lo)
      if (progress >= 1) entranceActive.current = false
    }
    if (groundRef.current) groundRef.current.position.z = z
    if (hips?.parent) {
      hips.getWorldPosition(hipWorld)
      hipTarget.copy(hipWorld)
      hipTarget.x = hipAnchor.current.x
      hipTarget.z = hipAnchor.current.z + z
      hips.parent.worldToLocal(hipTarget)
      hips.position.copy(hipTarget)
    }

    const tracking = !reduced && (phaseRef.current === 'idle' || phaseRef.current === 'sad')
    headLook.current.yaw = THREE.MathUtils.damp(headLook.current.yaw, pointer.current.x * 0.35, 12, delta)
    headLook.current.pitch = THREE.MathUtils.damp(headLook.current.pitch, -pointer.current.y * 0.20, 12, delta)
    lookWeight.current = reduced ? 0 : THREE.MathUtils.damp(lookWeight.current, Number(tracking), 8, delta)
    // This frame runs after Drei's mixer at priority 0.
    headEuler.set(headLook.current.pitch * 0.7 * lookWeight.current, headLook.current.yaw * 0.7 * lookWeight.current, 0)
    headOffset.setFromEuler(headEuler)
    headRef.current?.quaternion.multiply(headOffset)
    headEuler.set(headLook.current.pitch * 0.3 * lookWeight.current, headLook.current.yaw * 0.3 * lookWeight.current, 0)
    neckOffset.setFromEuler(headEuler)
    neckRef.current?.quaternion.multiply(neckOffset)
    appliedLook.current = true

    const ground = groundBlend.current
    if (phaseRef.current === 'landing' && landingAction) {
      const remaining = landingAction.getClip().duration - landingAction.time
      const t = THREE.MathUtils.clamp(1 - remaining / 0.4, 0, 1)
      ground.value = offsets.current.landing * t * t * (3 - 2 * t)
      // Begin the blend before the last frame, while the landing pose still
      // contributes. The clamped action remains available throughout the fade.
      if (remaining <= 0.4 && activeActionRef.current === landingAction) finishLanding.current?.()
    } else {
      if (ground.landing) {
        ground.landing = false
        ground.from = ground.value
        ground.elapsed = 0
      }
      ground.elapsed = Math.min(0.4, ground.elapsed + delta)
      const t = ground.elapsed / 0.4
      ground.value = THREE.MathUtils.lerp(ground.from, offsets.current.idle, t * t * (3 - 2 * t))
    }
    if (groundRef.current) groundRef.current.position.y = ground.value

    if (groupRef.current) {
      groupRef.current.rotation.y = 0
      const left = projectedWrist.current.left.copy(wristLocal.current.left)
      const right = projectedWrist.current.right.copy(wristLocal.current.right)
      groupRef.current.localToWorld(left).project(camera)
      groupRef.current.localToWorld(right).project(camera)
      wristScreen.current.left.x = left.x
      wristScreen.current.left.y = left.y
      wristScreen.current.right.x = right.x
      wristScreen.current.right.y = right.y
      wristScreen.current.ready = true
    }
  })

  const playClip = useCallback(
    (name: string, loop: boolean, onDone?: () => void) => {
      const next = actions[name]
      if (!next) return
      finishedListener.current?.()
      finishedListener.current = null

      if (activeActionRef.current && activeActionRef.current !== next) {
        activeActionRef.current.fadeOut(0.4)
      }

      next.reset()
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      next.clampWhenFinished = !loop
      if (activeActionRef.current) next.fadeIn(0.4).play()
      else next.setEffectiveWeight(1).play()
      activeActionRef.current = next

      if (!loop && onDone) {
        const mixer = next.getMixer()
        const handleFinished = (e: THREE.Event & { action?: THREE.AnimationAction }) => {
          if (e.action === next) {
            finishedListener.current?.()
            finishedListener.current = null
            onDone()
          }
        }
        mixer.addEventListener('finished', handleFinished)
        finishedListener.current = () => mixer.removeEventListener('finished', handleFinished)
      }
    },
    [actions]
  )

  // 1. On initial load: SwingToLand -> Idle (or SadIdle if a song is already playing)
  useLayoutEffect(() => {
    const stage = document.getElementById('command-stage')
    if (!reducedAtMount.current && actions['SwingToLand']) stage?.classList.add('is-landing')
    return () => stage?.classList.remove('is-landing')
  }, [actions])
  useEffect(() => () => { finishedListener.current?.() }, [])
  useEffect(() => {
    const complete = () => {
      if (phaseRef.current !== 'landing') return
      const nextPhase = isSongPlayingRef.current ? 'sad' : 'idle'
      phaseRef.current = nextPhase
      document.getElementById('command-stage')?.classList.remove('is-landing')
      window.dispatchEvent(new Event('chronos:landing-complete'))
      setPhase(nextPhase)
    }
    finishLanding.current = complete
    if (!actions['SwingToLand'] || reducedAtMount.current) {
      complete()
      return
    }
    playClip('SwingToLand', false, complete)
    return () => { finishLanding.current = null }
  }, [actions, playClip])

  // 2. Toggle Idle <-> SadIdle when music starts/stops (without interrupting landing/salute)
  useEffect(() => {
    if (phase === 'landing' || phase === 'salute') return
    setPhase(isSongPlaying ? 'sad' : 'idle')
  }, [isSongPlaying, phase])

  // 3. Play Salute once whenever a habit/task is ticked off
  useEffect(() => {
    if (!habitCompleteTrigger || habitCompleteTrigger === 0) return
    setPhase('salute')
    playClip('Salute', false, () => {
      setPhase(isSongPlayingRef.current ? 'sad' : 'idle')
    })
  }, [habitCompleteTrigger, playClip])

  // 4. Sync looping state clips
  useEffect(() => {
    if (phase === 'idle') playClip('Idle', true)
    if (phase === 'sad') playClip('SadIdle', true)
  }, [phase, playClip])

  return (
    <group ref={groundRef}>
      <group ref={groupRef}>
        <primitive object={scene} />
      </group>
    </group>
  )
}

export function SpidermanCenterpiece3D(props: SpidermanProps) {
  const wristScreen = useRef<WristScreen>({ left: { x: -0.1, y: 0 }, right: { x: 0.1, y: 0 }, ready: false })
  const quoteNodes = useRef<(HTMLDivElement | null)[]>([])
  const mobileQuoteNodes = useRef<(HTMLDivElement | null)[]>([])
  const hoveredQuote = useRef<number | null>(null)
  const quoteScroll = useRef(0)
  const musicNodes = useRef<(HTMLButtonElement | null)[]>([])
  const musicHovered = useRef(false)
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    window.dispatchEvent(new Event('chronos:stage-ready'))
  }, [])
  useEffect(() => {
    const stage = document.getElementById('command-stage')
    if (!stage) return
    const sync = () => {
      const rect = stage.getBoundingClientRect()
      quoteScroll.current = THREE.MathUtils.clamp(-rect.top / Math.max(rect.height - window.innerHeight, 1), 0, 1)
    }
    sync()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [])
  return (
    <div className="spiderman-stage">
      <div className="stage-canvas-wrap">
      <Canvas
        shadows
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        camera={{ position: [0, 1.15, 5.6], fov: 38 }}
      >
        <fogExp2 attach="fog" args={['#080B13', 0.032]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 4]} intensity={1.8} color="#ffffff" castShadow />
        <directionalLight position={[-4, 3, -3]} intensity={1.1} color="#3b82f6" />
        <directionalLight position={[3, 2, -4]} intensity={0.9} color="#ef4444" />
        <NewYorkNightEnvironment reduced={reduced} />
        <LandingParticles reduced={reduced} />
        <CameraParallax reduced={reduced} />
        <OrbitalMatrix />
        <MusicOrbitMotion nodes={musicNodes} hovered={musicHovered} reduced={reduced} />
        <OrbitingQuotes3D nodes={quoteNodes} mobileNodes={mobileQuoteNodes} hovered={hoveredQuote} reduced={reduced} scroll={quoteScroll} />
        <Suspense fallback={null}>
          <SpidermanModel {...props} wristScreen={wristScreen} reduced={reduced} />
        </Suspense>
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          target={[0, 1.05, 0]}
          minPolarAngle={Math.PI / 3}
          maxPolarAngle={Math.PI / 2}
        />
      </Canvas>
      </div>
      <StageTargeting wristScreen={wristScreen} />
      <QuoteOverlay nodes={quoteNodes} mobileNodes={mobileQuoteNodes} hovered={hoveredQuote} />
      <AudioMemoryDeck nodes={musicNodes} hovered={musicHovered} />
    </div>
  )
}

useGLTF.preload('/models/spiderman.glb')
