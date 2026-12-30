import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'

const quotes = [
  { side: 'left', top: '18%', pos: '10%', text: "If you don't carry it, nobody will." },
  { side: 'left', top: '28%', pos: '6%', text: 'Everyone wants to be a hero. Nobody asks the cost.', hot: true },
  { side: 'left', top: '42%', pos: '8%', text: 'With great pain comes no way out.' },
  { side: 'left', top: '53%', pos: '5%', text: "You don't get to stay down." },
  { side: 'left', top: '53%', pos: '20%', text: 'Get up. Again.' },
  { side: 'left', top: '65%', pos: '7%', text: 'You owe yourself a better tomorrow.', hot: true },
  { side: 'right', top: '20%', pos: '12%', text: 'Still bleeding. Still moving.' },
  { side: 'right', top: '32%', pos: '6%', text: 'Fall seven times. Drag yourself up eight.', hot: true },
  { side: 'right', top: '45%', pos: '13%', text: "Broken isn't an excuse." },
  { side: 'right', top: '55%', pos: '5%', text: 'You chose the burden. Hold it.', hot: true },
  { side: 'right', top: '67%', pos: '10%', text: "You're tired. Do it anyway." },
]

export function AuthPage() {
  const { signIn, signUp, resetPassword } = useAuth()
  const [create, setCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForgot, setShowForgot] = useState(false)

  const switchMode = (next: boolean) => { setCreate(next); setError(''); setNotice(''); setShowForgot(false) }
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (create) {
        // Validate display name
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

  const handleForgotPassword = async (event: React.MouseEvent) => {
    event.preventDefault()
    if (busy || !email.trim()) {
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

  return <main className="burden-auth">
    <img src="/images/burden-bg.jpg" alt="" className="auth-background" />
    <div className="auth-vignette" aria-hidden="true" />
    <div className="auth-rain" aria-hidden="true" />
    <div className="auth-quotes" aria-hidden="true">
      {quotes.map((q, i) => (
        <p
          key={q.text}
          className={`auth-quote ${q.hot ? 'is-hot' : ''}`}
          style={{
            [q.side]: q.pos,
            top: q.top,
            animationDelay: `${i * -1.7}s`,
            ...(q.hot
              ? {
                  color: '#F1F5F9',
                  opacity: 0.9,
                  textShadow: '0 0 14px rgba(228,59,69,0.65), 0 2px 12px rgba(8,11,19,0.95)',
                  animationName: 'auth-drift-hot',
                }
              : {
                  color: '#C2CDD9',
                  opacity: 0.55,
                  textShadow: '0 2px 10px rgba(8,11,19,0.95), 0 0 20px rgba(8,11,19,0.8)',
                  animationName: 'auth-drift-dim',
                }),
          } as React.CSSProperties}
        >
          {q.text}
        </p>
      ))}
    </div>
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-hairline" />
      <div className="auth-badge">
        <i />
        [ THE BURDEN // ACCESS ]
      </div>
      <h1 id="auth-title">The Burden.</h1>
      <p className="auth-subtitle">It hurts. Nobody is coming to save you.<br />Get up anyway.</p>
      <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
        <button type="button" role="tab" aria-selected={!create} onClick={() => switchMode(false)}>Sign In</button>
        <button type="button" role="tab" aria-selected={create} onClick={() => switchMode(true)}>Create Account</button>
        <span className={create ? 'to-create' : ''} />
      </div>
      <form onSubmit={submit}>
        {create && (
          <label className="auth-field">
            Display Name
            <input
              autoComplete="name"
              value={name}
              onChange={e => setName(e.target.value)}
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
            onChange={e => setEmail(e.target.value)}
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
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••••••••"
              disabled={busy}
            />
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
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
        {error && <p className="auth-message auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-message auth-success" role="status">{notice}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>
          {busy ? (
            <span className="auth-spinner" aria-label="Submitting" />
          ) : (
            <>
              {create ? 'ACCEPT THE BURDEN' : 'CARRY THE WEIGHT'}
              <span className="auth-arrow" aria-hidden="true">→</span>
            </>
          )}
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
}