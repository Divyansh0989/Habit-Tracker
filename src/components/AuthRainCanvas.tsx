import { useEffect, useRef } from 'react'

interface RainDrop {
  x: number
  y: number
  len: number
  vx: number
  vy: number
  opacity: number
  width: number
  layer: 0 | 1
}

interface Ripple {
  x: number
  y: number
  age: number
  life: number
  maxRadius: number
}

interface LayerConfig {
  count: number
  dyMin: number
  dyMax: number
  lenMin: number
  lenMax: number
  width: number
  opacityMin: number
  opacityMax: number
  rgb: string
}

const FAR_LAYER: LayerConfig = {
  count: 78,
  dyMin: 14,
  dyMax: 17.5,
  lenMin: 10,
  lenMax: 16,
  width: 0.85,
  opacityMin: 0.12,
  opacityMax: 0.22,
  rgb: '168, 192, 212',
}

const NEAR_LAYER: LayerConfig = {
  count: 76,
  dyMin: 18,
  dyMax: 22,
  lenMin: 17,
  lenMax: 27,
  width: 1.35,
  opacityMin: 0.25,
  opacityMax: 0.42,
  rgb: '194, 205, 217',
}

// Per-frame (60fps reference) horizontal wind drift, matched by the streak angle.
const DX_PER_FRAME = -1.5
const FRAME_RATE = 60
const RIPPLE_ZONE_START = 0.85
const RIPPLE_MIN_DELAY = 70
const RIPPLE_MAX_DELAY = 220
const MAX_DPR = 1.5

function isLowSpecDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4
}

function createDrop(layer: 0 | 1, width: number, height: number, initial: boolean): RainDrop {
  const cfg = layer === 0 ? FAR_LAYER : NEAR_LAYER
  const dyPerFrame = cfg.dyMin + Math.random() * (cfg.dyMax - cfg.dyMin)
  const len = cfg.lenMin + Math.random() * (cfg.lenMax - cfg.lenMin)
  return {
    x: Math.random() * (width + 120),
    y: initial ? Math.random() * height : -len - Math.random() * 80,
    len,
    vx: DX_PER_FRAME * FRAME_RATE,
    vy: dyPerFrame * FRAME_RATE,
    opacity: cfg.opacityMin + Math.random() * (cfg.opacityMax - cfg.opacityMin),
    width: cfg.width,
    layer,
  }
}

/**
 * Full-viewport canvas rain overlay with two depth layers and rooftop splash
 * ripples. Pauses to a frozen frame when the user prefers reduced motion.
 */
export function AuthRainCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = motionQuery.matches

    let width = 0
    let height = 0
    let drops: RainDrop[] = []
    let ripples: Ripple[] = []
    let rafId = 0
    let lastTime = 0
    let nextRippleAt = 0

    const makeDrops = (w: number, h: number): RainDrop[] => {
      const next: RainDrop[] = []
      const scale = isLowSpecDevice() ? 0.4 : 1
      const farCount = Math.round(FAR_LAYER.count * scale)
      const nearCount = Math.round(NEAR_LAYER.count * scale)
      for (let i = 0; i < farCount; i++) next.push(createDrop(0, w, h, true))
      for (let i = 0; i < nearCount; i++) next.push(createDrop(1, w, h, true))
      return next
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      drops = makeDrops(width, height)
      ripples = []
    }

    const spawnRipple = () => {
      const zoneHeight = height * (1 - RIPPLE_ZONE_START)
      const y = height * RIPPLE_ZONE_START + Math.random() * zoneHeight
      const depth = zoneHeight > 0 ? (y - height * RIPPLE_ZONE_START) / zoneHeight : 0
      ripples.push({
        x: Math.random() * width,
        y,
        age: 0,
        life: 0.5 + Math.random() * 0.45,
        maxRadius: 9 + Math.random() * 15 + depth * 9,
      })
      if (ripples.length > 64) ripples.splice(0, ripples.length - 64)
    }

    const update = (dt: number) => {
      for (const drop of drops) {
        drop.x += drop.vx * dt
        drop.y += drop.vy * dt
        if (drop.y - drop.len > height || drop.x < -40) {
          const fresh = createDrop(drop.layer, width, height, false)
          drop.x = fresh.x
          drop.y = fresh.y
        }
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i]
        ripple.age += dt
        if (ripple.age >= ripple.life) ripples.splice(i, 1)
      }
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)

      // Ripples sit along the wet rooftop ledge in the lower 15% of the view.
      for (const ripple of ripples) {
        const t = ripple.age / ripple.life
        const eased = 1 - Math.pow(1 - t, 2.2)
        const radius = Math.max(0.01, ripple.maxRadius * eased)
        const alpha = (1 - t) * 0.3
        ctx.beginPath()
        ctx.ellipse(ripple.x, ripple.y, radius, radius * 0.34, 0, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(194, 205, 217, ${alpha})`
        ctx.lineWidth = 1
        ctx.stroke()

        if (t < 0.7) {
          ctx.beginPath()
          ctx.ellipse(ripple.x, ripple.y, radius * 0.5, radius * 0.17, 0, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(194, 205, 217, ${alpha * 0.55})`
          ctx.lineWidth = 0.75
          ctx.stroke()
        }
      }

      for (const drop of drops) {
        const cfg = drop.layer === 0 ? FAR_LAYER : NEAR_LAYER
        const slopeX = drop.vx / drop.vy
        ctx.beginPath()
        ctx.moveTo(drop.x, drop.y)
        ctx.lineTo(drop.x - slopeX * drop.len, drop.y - drop.len)
        ctx.strokeStyle = `rgba(${cfg.rgb}, ${drop.opacity})`
        ctx.lineWidth = drop.width
        ctx.stroke()
      }
    }

    const loop = (time: number) => {
      if (reduced) {
        rafId = 0
        return
      }
      if (!lastTime) lastTime = time
      const dt = Math.min(Math.max((time - lastTime) / 1000, 0), 0.05)
      lastTime = time

      if (time >= nextRippleAt) {
        spawnRipple()
        nextRippleAt = time + RIPPLE_MIN_DELAY + Math.random() * (RIPPLE_MAX_DELAY - RIPPLE_MIN_DELAY)
      }

      update(dt)
      draw()
      rafId = requestAnimationFrame(loop)
    }

    const start = () => {
      cancelAnimationFrame(rafId)
      rafId = 0
      lastTime = 0
      if (reduced) {
        // Freeze on a single calm, static frame when reduced motion is enabled.
        ripples = []
        draw()
        return
      }
      nextRippleAt = performance.now() + 160
      rafId = requestAnimationFrame(loop)
    }

    const handleResize = () => {
      resize()
      if (reduced) draw()
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      if (reduced) {
        cancelAnimationFrame(rafId)
        rafId = 0
        // Freeze the current frame exactly where the rain/ripples are.
        draw()
      } else {
        start()
      }
    }

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId)
        rafId = 0
      } else if (!reduced) {
        start()
      }
    }

    resize()
    start()
    window.addEventListener('resize', handleResize)
    document.addEventListener('visibilitychange', handleVisibility)
    motionQuery.addEventListener('change', handleMotionChange)

    return () => {
      cancelAnimationFrame(rafId)
      rafId = 0
      window.removeEventListener('resize', handleResize)
      document.removeEventListener('visibilitychange', handleVisibility)
      motionQuery.removeEventListener('change', handleMotionChange)
      drops = []
      ripples = []
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="auth-rain-canvas fixed inset-0 z-[5] pointer-events-none"
      aria-hidden="true"
    />
  )
}
