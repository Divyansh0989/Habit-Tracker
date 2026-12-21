import { Suspense, useEffect, useRef, useState, useCallback, useLayoutEffect } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { useGLTF, useAnimations, OrbitControls } from '@react-three/drei'
import { AudioMemoryDeck } from './AudioMemoryDeck'
import { MusicOrbitMotion } from './OrbitingMusicSphere3D'
import '../styles/spatial-corridor.css'

interface SpidermanProps {
  isSongPlaying: boolean
  habitCompleteTrigger: number
}

function SpidermanModel({ isSongPlaying, habitCompleteTrigger }: SpidermanProps) {
  const groupRef = useRef<THREE.Group>(null)
  const { scene, animations } = useGLTF('/models/spiderman.glb')
  const { actions } = useAnimations(animations, groupRef)

  const [phase, setPhase] = useState<'landing' | 'idle' | 'sad' | 'salute'>('landing')
  const phaseRef = useRef(phase)
  const activeActionRef = useRef<THREE.AnimationAction | null>(null)
  const isSongPlayingRef = useRef(isSongPlaying)
  const hipsRef = useRef<THREE.Object3D | null>(null)
  const hipsRestPosition = useRef<THREE.Vector3 | null>(null)
  phaseRef.current = phase

  // Keep latest prop value inside async animation callbacks
  useEffect(() => {
    isSongPlayingRef.current = isSongPlaying
  }, [isSongPlaying])

  // Auto-normalize height to ~2.2 units and sit feet flush on y = 0
  useLayoutEffect(() => {
    const box = new THREE.Box3().setFromObject(scene)
    const size = new THREE.Vector3()
    box.getSize(size)

    if (size.y > 0) {
      const targetHeight = 2.2
      const scale = targetHeight / size.y
      scene.scale.setScalar(scale)

      const scaledBox = new THREE.Box3().setFromObject(scene)
      const center = new THREE.Vector3()
      scaledBox.getCenter(center)
      scene.position.set(-center.x, -scaledBox.min.y, -center.z)
    }
    const hips = scene.getObjectByName('mixamorig:Hips')
      ?? scene.getObjectByName('mixamorigHips')
      ?? scene.getObjectByName('Hips')
    hipsRef.current = hips ?? null
    hipsRestPosition.current = hips ? hips.position.clone() : null
  }, [scene])

  // Keep Mixamo root motion at the character's imported center. Rest values
  // matter here: this rig's hips use a non-zero bind-space translation.
  useFrame(() => {
    const hips = hipsRef.current
    const rest = hipsRestPosition.current
    if (!hips || !rest) return
    hips.position.x = rest.x
    hips.position.z = rest.z
    if (phaseRef.current === 'landing') hips.position.y = rest.y
  })

  const playClip = useCallback(
    (name: string, loop: boolean, onDone?: () => void) => {
      const next = actions[name]
      if (!next) return

      if (activeActionRef.current && activeActionRef.current !== next) {
        activeActionRef.current.fadeOut(0.3)
      }

      next.reset()
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      next.clampWhenFinished = !loop
      next.fadeIn(0.3).play()
      activeActionRef.current = next

      if (!loop && onDone) {
        const mixer = next.getMixer()
        const handleFinished = (e: THREE.Event & { action?: THREE.AnimationAction }) => {
          if (e.action === next) {
            mixer.removeEventListener('finished', handleFinished)
            onDone()
          }
        }
        mixer.addEventListener('finished', handleFinished)
      }
    },
    [actions]
  )

  // 1. On initial load: SwingToLand -> Idle (or SadIdle if a song is already playing)
  useEffect(() => {
    if (!actions['SwingToLand']) {
      setPhase(isSongPlayingRef.current ? 'sad' : 'idle')
      return
    }
    playClip('SwingToLand', false, () => {
      setPhase(isSongPlayingRef.current ? 'sad' : 'idle')
    })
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
    <group ref={groupRef}>
      <primitive object={scene} />
    </group>
  )
}

export function SpidermanCenterpiece3D(props: SpidermanProps) {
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
  return (
    <div className="spiderman-stage">
      <div className="stage-canvas-wrap">
      <Canvas
        shadows
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        camera={{ position: [0, 1.2, 5.2], fov: 45 }}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 4]} intensity={1.8} color="#ffffff" castShadow />
        <directionalLight position={[-4, 3, -3]} intensity={1.1} color="#3b82f6" />
        <directionalLight position={[3, 2, -4]} intensity={0.9} color="#ef4444" />
        <MusicOrbitMotion nodes={musicNodes} hovered={musicHovered} reduced={reduced} />
        <Suspense fallback={null}>
          <SpidermanModel {...props} />
        </Suspense>
        <OrbitControls
          enableZoom={false}
          enablePan={false}
          target={[0, 1.1, 0]}
          minPolarAngle={Math.PI / 3}
          maxPolarAngle={Math.PI / 2}
        />
      </Canvas>
      </div>
      <AudioMemoryDeck nodes={musicNodes} hovered={musicHovered} />
    </div>
  )
}

useGLTF.preload('/models/spiderman.glb')
