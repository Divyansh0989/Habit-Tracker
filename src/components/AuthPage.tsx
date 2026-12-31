import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { AuthRainCanvas } from './AuthRainCanvas'

const quotes = [
  { side: 'left', top: '18%', pos: '10%', text: "If you don't carry it, nobody will." },
  { side: 'left', top: '28%', pos: '6%', text: 'Everyone wants to be a hero. Nobody asks the cost.' },
  { side: 'left', top: '42%', pos: '8%', text: 'With great pain comes no way out.' },
  { side: 'left', top: '53%', pos: '5%', text: "You don't get to stay down." },
  { side: 'left', top: '58%', pos: '20%', text: 'Get up. Again.' },
  { side: 'left', top: '67%', pos: '7%', text: 'You owe yourself a better tomorrow.' },
  { side: 'right', top: '20%', pos: '12%', text: 'Still bleeding. Still moving.' },
  { side: 'right', top: '32%', pos: '6%', text: 'Fall seven times. Drag yourself up.' },
  { side: 'right', top: '45%', pos: '4%', text: 'The only way out is through.' },
  { side: 'right', top: '58%', pos: '8%', text: 'You are stronger than you know.' },
] as const

// The four highlighted quotes that carry the muted-red glow.
const HIGHLIGHT_IDS = new Set([1, 3, 7, 9])

const BACKGROUND_QUOTES = quotes.map((q, i) => ({
  ...q,
  id: i,
  highlighted: HIGHLIGHT_IDS.has(i),
  // Staggered, desynchronised breathing + float timings (seconds / pixels).
  breathDuration: 7.2 + (i % 5) * 1.15,
  breathDelay: -(i * 1.37),
  floatDuration: 4.4 + (i % 4) * 0.55,
  floatDelay: -(i * 0.83),
  floatDistance: 4 + (i % 3),
}))

const BG_PARALLAX_PX = 8
const QUOTE_PARALLAX_PX = 14
const DAMPING = 4.2
const STORM_MIN_DELAY = 10_000
const STORM_MAX_DELAY = 18_000
const STORM_FLASH_MS = 450
const STORM_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.16, 0.12],
  [0.36, 0.04],
  [0.62, 0.15],
  [1, 0],
]

function stormOpacityAt(progress: number): number {
  const t = Math.min(Math.max(progress, 0), 1)
  let i = 1
  while (i < STORM_KEYS.length - 1 && t > STORM_KEYS[i][0]) i++
  const [t0, v0] = STORM_KEYS[i - 1]
  const [t1, v1] = STORM_KEYS[i]
  const local = t1 === t0 ? 1 : (t - t0) / (t1 - t0)
  return v0 + (v1 - v0) * local
}

export function AuthPage() {
  const { signIn, signInWithGoogle, signUp, resetPassword } = useAuth()
  const [create, setCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const backgroundRef = useRef<HTMLImageElement | null>(null)
  const quotesRef = useRef<HTMLDivElement | null>(null)
  const stormRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLElement | null>(null)

  const switchMode = (next: boolean) => {
    setCreate(next)
    setError('')
    setNotice('')
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (create) {
        if (!name.trim()) {
          setError('Enter a display name.')
          setBusy(false)
          return
        }
        const result = await signUp(email, password, name)
        if (result.error) setError(result.error.message)
        else if (result.confirmation) setNotice(result.confirmation)
      } else {
        const result = await signIn(email, password)
        if (result.error) setError(result.error.message)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to complete your request.')
    } finally {
      setBusy(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await signInWithGoogle()
      if (result.error) {
        setError(result.error.message)
        setBusy(false)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to continue with Google.')
      setBusy(false)
    }
  }

  const handleForgotPassword = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    if (busy) return
    if (!email.trim()) {
      setError('Enter your email address first.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await resetPassword(email)
      if (result.error) setError(result.error.message)
      else if (result.message) setNotice(result.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send reset email.')
    } finally {
      setBusy(false)
    }
  }

  // Damped mouse parallax for the rooftop background and floating quotes.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = mq.matches
    const target = { x: 0, y: 0 }
    const current = { x: 0, y: 0 }
    let rafId = 0
    let lastTime = 0

    const clearInlineTransforms = () => {
      if (backgroundRef.current) backgroundRef.current.style.transform = ''
      if (quotesRef.current) quotesRef.current.style.transform = ''
    }

    const applyTransforms = () => {
      const bg = backgroundRef.current
      const quotesLayer = quotesRef.current
      if (bg) {
        const x = (-current.x * BG_PARALLAX_PX).toFixed(2)
        const y = (-current.y * BG_PARALLAX_PX).toFixed(2)
        bg.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.04)`
      }
      if (quotesLayer) {
        const x = (-current.x * QUOTE_PARALLAX_PX).toFixed(2)
        const y = (-current.y * QUOTE_PARALLAX_PX).toFixed(2)
        quotesLayer.style.transform = `translate3d(${x}px, ${y}px, 0)`
      }
    }

    const tick = (time: number) => {
      if (reduced) {
        rafId = 0
        return
      }
      const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 1 / 60
      lastTime = time
      const dx = target.x - current.x
      const dy = target.y - current.y
      const k = 1 - Math.exp(-dt * DAMPING)
      current.x += dx * k
      current.y += dy * k
      applyTransforms()

      // Stop the loop once the damped motion has settled; mousemove restarts it.
      if (Math.abs(dx) < 0.0005 && Math.abs(dy) < 0.0005) {
        current.x = target.x
        current.y = target.y
        applyTransforms()
        rafId = 0
        return
      }
      rafId = requestAnimationFrame(tick)
    }

    const ensureLoop = () => {
      if (reduced || rafId) return
      lastTime = 0
      rafId = requestAnimationFrame(tick)
    }

    const handleMove = (event: MouseEvent) => {
      if (reduced) return
      const nx = (event.clientX / window.innerWidth) * 2 - 1
      const ny = (event.clientY / window.innerHeight) * 2 - 1
      target.x = Math.max(-1, Math.min(1, nx))
      target.y = Math.max(-1, Math.min(1, ny))
      ensureLoop()
    }

    const handleLeave = () => {
      target.x = 0
      target.y = 0
      ensureLoop()
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      if (reduced) {
        cancelAnimationFrame(rafId)
        rafId = 0
        target.x = 0
        target.y = 0
        current.x = 0
        current.y = 0
        clearInlineTransforms()
      } else {
        ensureLoop()
      }
    }

    if (reduced) clearInlineTransforms()
    window.addEventListener('mousemove', handleMove, { passive: true })
    document.addEventListener('mouseleave', handleLeave)
    window.addEventListener('blur', handleLeave)
    mq.addEventListener('change', handleMotionChange)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseleave', handleLeave)
      window.removeEventListener('blur', handleLeave)
      mq.removeEventListener('change', handleMotionChange)
      if (backgroundRef.current) backgroundRef.current.style.transform = ''
      if (quotesRef.current) quotesRef.current.style.transform = ''
    }
  }, [])

  // Occasional distant storm flash: 0 -> 0.12 -> 0.04 -> 0.15 -> 0 over ~450ms.
  useEffect(() => {
    const el = stormRef.current
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = mq.matches
    let timeoutId: number | undefined
    let rafId = 0

    const setOpacity = (value: number) => {
      if (el) el.style.opacity = String(value)
    }

    const runFlash = () => {
      if (reduced || !el) return
      cancelAnimationFrame(rafId)
      const start = performance.now()
      const step = (now: number) => {
        if (reduced) {
          setOpacity(0)
          rafId = 0
          return
        }
        const progress = (now - start) / STORM_FLASH_MS
        setOpacity(stormOpacityAt(progress))
        if (progress < 1) {
          rafId = requestAnimationFrame(step)
        } else {
          rafId = 0
          setOpacity(0)
        }
      }
      rafId = requestAnimationFrame(step)
    }

    const clearTimers = () => {
      cancelAnimationFrame(rafId)
      rafId = 0
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId)
        timeoutId = undefined
      }
    }

    const scheduleNext = () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId)
        timeoutId = undefined
      }
      if (reduced) {
        setOpacity(0)
        return
      }
      const delay = STORM_MIN_DELAY + Math.random() * (STORM_MAX_DELAY - STORM_MIN_DELAY)
      timeoutId = window.setTimeout(() => {
        timeoutId = undefined
        runFlash()
        scheduleNext()
      }, delay)
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      clearTimers()
      if (reduced) setOpacity(0)
      else scheduleNext()
    }

    if (reduced) setOpacity(0)
    else scheduleNext()
    mq.addEventListener('change', handleMotionChange)

    return () => {
      clearTimers()
      mq.removeEventListener('change', handleMotionChange)
      setOpacity(0)
    }
  }, [])

  // Cursor-tracking glass highlight for the auth card.
  const handleCardPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return
    const card = cardRef.current
    if (!card) return
    const rect = card.getBoundingClientRect()
    card.style.setProperty('--sheen-x', `${event.clientX - rect.left}px`)
    card.style.setProperty('--sheen-y', `${event.clientY - rect.top}px`)
  }

  return (
    <main className="burden-auth" role="main">
      {/* --- Background rooftop photo (parallax layer) --- */}
      <img
        ref={backgroundRef}
        src="/images/burden-bg.jpg"
        alt=""
        className="auth-background"
        draggable={false}
        aria-hidden="true"
      />
      <div className="auth-vignette" aria-hidden="true" />

      {/* --- Distant storm flash behind the skyline --- */}
      <div ref={stormRef} className="auth-storm-flash" aria-hidden="true" />

      {/* --- Live rain overlay --- */}
      <AuthRainCanvas />

      {/* --- Floating quotes (parallax layer + CSS breathe/float) --- */}
      <div ref={quotesRef} className="auth-quotes" aria-hidden="true">
        {BACKGROUND_QUOTES.map((q) => (
          <p
            key={q.id}
            className={`auth-quote${q.highlighted ? ' is-hot' : ''}`}
            data-side={q.side}
            style={
              {
                [q.side]: q.pos,
                top: q.top,
                '--opacity-min': q.highlighted ? 0.85 : 0.45,
                '--opacity-max': q.highlighted ? 1 : 0.65,
                '--breath-duration': `${q.breathDuration.toFixed(2)}s`,
                '--breath-delay': `${q.breathDelay.toFixed(2)}s`,
                '--float-duration': `${q.floatDuration.toFixed(2)}s`,
                '--float-delay': `${q.floatDelay.toFixed(2)}s`,
                '--float-distance': `${q.floatDistance}px`,
              } as React.CSSProperties
            }
          >
            {q.text}
          </p>
        ))}
      </div>

      {/* --- Frosted glass auth card --- */}
      <section
        ref={cardRef}
        className="auth-card"
        aria-labelledby="auth-title"
        onPointerMove={handleCardPointerMove}
      >
        <span className="auth-card-sheen" aria-hidden="true" />
        <span className="auth-card-edge" aria-hidden="true" />
        <div className="auth-hairline" aria-hidden="true" />
        <div className="auth-badge">
          <i />
          [ THE BURDEN // ACCESS ]
        </div>
        <h1 id="auth-title">The Burden.</h1>
        <p className="auth-subtitle">
          It hurts. Nobody is coming to save you.
          <br />
          Get up anyway.
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button type="button" role="tab" aria-selected={!create} onClick={() => switchMode(false)}>
            Sign In
          </button>
          <button type="button" role="tab" aria-selected={create} onClick={() => switchMode(true)}>
            Create Account
          </button>
          <span className={create ? 'to-create' : ''} aria-hidden="true" />
        </div>
        <form onSubmit={submit}>
          {create && (
            <label className="auth-field">
              Display Name
              <input
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
                placeholder="Peter Parker"
                disabled={busy}
              />
            </label>
          )}
          <label className="auth-field">
            Email Address
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@domain.com"
              disabled={busy}
            />
          </label>
          <label className="auth-field">
            Password
            <span className="auth-password">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={create ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="••••••••••••"
                disabled={busy}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                disabled={busy}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </span>
          </label>
          {!create && (
            <p style={{ textAlign: 'right', margin: '4px 0 0' }}>
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={busy || !email.trim()}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#36CFC3',
                  font: '500 11px Inter, sans-serif',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  opacity: email.trim() ? 1 : 0.5,
                }}
              >
                Forgot password?
              </button>
            </p>
          )}
          {error && (
            <p className="auth-message auth-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="auth-message auth-success" role="status">
              {notice}
            </p>
          )}
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? (
              <span className="auth-spinner" aria-label="Submitting" />
            ) : (
              <>
                {create ? 'ACCEPT THE BURDEN' : 'CARRY THE WEIGHT'}
                <span className="auth-arrow" aria-hidden="true">
                  →
                </span>
              </>
            )}
          </button>
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              margin: '14px 0',
              color: '#6E7C8E',
              font: "500 10px/1 'JetBrains Mono', monospace",
              letterSpacing: '0.12em',
            }}
          >
            <span style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
            <span>OR</span>
            <span style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
          </div>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: '11px 16px',
              borderRadius: 12,
              background: 'rgba(11, 16, 27, 0.72)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#E8EDF3',
              font: "500 13px/1 'Space Grotesk', sans-serif",
              cursor: busy ? 'wait' : 'pointer',
              transition: 'border-color 0.16s ease, background 0.16s ease',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
              <path fill="#34A853" d="M3.5 7.4l3.2 2.3C7.6 7.5 9.6 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4c-3.7 0-6.9 2.1-8.5 5z" />
              <path fill="#FBBC05" d="M12 21.6c2.6 0 4.8-.9 6.4-2.3l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.2 4.9 5.4 8.8 5.4z" />
              <path fill="#4285F4" d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.3-1 2.4-2.1 3.1l3 2.5c1.8-1.6 2.8-4.1 2.8-7.9z" />
            </svg>
            <span>Continue with Google</span>
          </button>
        </form>
        <p className="auth-footer">
          {create ? 'Already carrying it?' : 'New here?'}
          <button type="button" onClick={() => switchMode(!create)} disabled={busy}>
            {create ? 'Sign in' : 'Accept the burden'}
          </button>
        </p>
        <div className="auth-powered">
          <span />Secure auth powered by Supabase
        </div>
      </section>
    </main>
  )
}

export default AuthPage
