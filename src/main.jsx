import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { modules } from './components/Instrument'
import { ArchiveIndex } from './components/ArchiveIndex'
import { loadData, storageKey, blankData } from './data/seed'
import { Command } from './screens/Command'
import { Reading } from './screens/Reading'
import { useSurfaceSpotlight } from './hooks/useSurfaceSpotlight'
import { AuthPage } from './components/AuthPage'
import { BurdenTabs } from './components/BurdenTabs'
import { WebLineScrollSpine } from './components/WebLineScrollSpine'
const BalanceAndYearDeck = React.lazy(() => import('./components/BalanceAndYearDeck').then(m => ({ default: m.BalanceAndYearDeck })))
const FocusAndScheduleDeck = React.lazy(() => import('./components/FocusAndScheduleDeck').then(m => ({ default: m.FocusAndScheduleDeck })))
import { isSupabaseConfigured } from './lib/supabase'
import './styles/app.css'
import './styles/cinematic-redesign.css'
import './styles/auth.css'
import './styles/burden-modules.css'

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  return <span>SYS.TIME {now.toISOString().slice(11, 19)} UTC</span>
}

// Isolated mode for verify.html
const isolated = location.pathname === '/verify.html'
const memory = new Map()
const storage = isolated ? { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)) } : globalThis.localStorage

const currentRoute = () => {
  const path = isolated ? (new URLSearchParams(location.search).get('route') || '/') : location.pathname
  return modules.some(([route]) => route === path) ? path : '/'
}

function AppContent() {
  const { user, session, loading, signOut, isDemoMode } = useAuth()
  const [data, setData] = useState(() => isolated && new URLSearchParams(location.search).get('blank') === '1' ? blankData() : loadData(storage))
  const [route, setRoute] = useState(currentRoute)
  const now = new Date()

  useEffect(() => { try { storage.setItem(storageKey, JSON.stringify(data)) } catch {} }, [data])
  useEffect(() => { const pop = () => setRoute(currentRoute()); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop) }, [])

  const update = fn => setData(old => { const copy = structuredClone(old); const result = fn(copy); return result && typeof result === 'object' && !Array.isArray(result) ? result : copy })
  const go = path => {
    if (path === route || !modules.some(([route]) => route === path)) return
    const change = () => { history.pushState({}, '', isolated ? '/verify.html?route=' + encodeURIComponent(path) : path); flushSync(() => setRoute(path)); window.scrollTo(0, 0) }
    if (document.startViewTransition && data.settings.animations && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(change)
    else change()
  }
  const navigateRef = React.useRef(go)
  navigateRef.current = go
  useEffect(() => {
    const shortcut = e => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return
      const i = Number(e.key) - 1
      if (/^[1-9]$/.test(e.key) && i < modules.length) { e.preventDefault(); navigateRef.current(modules[i][0]) }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => { if (!isolated && location.pathname !== route) history.replaceState({}, '', route + location.search + location.hash) }, [route])

  const index = Math.max(0, modules.findIndex(m => m[0] === route))
  const Screen = route === '/balance' || route === '/daily' ? BalanceAndYearDeck
    : route === '/focus' || route === '/schedule' ? FocusAndScheduleDeck
    : route === '/reading' ? Reading
    : Command
  const isBurdenModule = route === '/daily' || route === '/balance' || route === '/focus' || route === '/schedule'

  const displayName = user?.user_metadata?.full_name || user?.email || 'User'

  return (
    <div className="app" style={{ '--grid-opacity': data.settings.grid / 100, '--gain': data.settings.glow / 100 }}>
      <a className="skip" href="#main">Skip to content</a>
      <WebLineScrollSpine />
      <header className="burden-topbar">
        <a
          href="/"
          className="burden-brand"
          onClick={e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go('/') } }}
        >
          The Burden<span>.</span>
        </a>
        <div className="burden-topbar-center">
          <BurdenTabs route={route} onNavigate={go} />
        </div>
        <div className="burden-topbar-right">
          <button
            type="button"
            className="burden-voice-pill"
            title="Voice Dump"
            onClick={() => go('/focus')}
          >
            <span className="voice-pulse-dot" aria-hidden="true" />
            <span>Voice Dump</span>
          </button>
          <span className="burden-user-label">{displayName}</span>
          <a
            className={`burden-reading-btn ${route === '/reading' ? 'is-active' : ''}`}
            href="/reading"
            aria-current={route === '/reading' ? 'page' : undefined}
            onClick={e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go('/reading') } }}
            title="Reading Room"
          >
            Reading
          </a>
          <button
            onClick={signOut}
            className="burden-signout-btn"
            title="Sign out"
          >
            Sign Out
          </button>
        </div>
      </header>
      <main id="main" className={isBurdenModule ? 'burden-main-deck' : ''}>
        {!isBurdenModule && (
          <div className="page-heading">
            <div>
              <div className="eyebrow">THE BURDEN / MODULE 0{index + 1}</div>
              <h1>{modules[index][1]}</h1>
            </div>
            <div className="heading-date">{now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}<br />LOCAL ARCHIVE / ONLINE</div>
          </div>
        )}
        <React.Suspense fallback={<div style={{ padding: 48, textAlign: 'center', font: "500 12px 'JetBrains Mono', monospace", color: '#91A0B2' }}>LOADING MODULE…</div>}>
          {isBurdenModule
            ? <Screen key={route} />
            : <Screen key={route} data={data} update={update} route={modules[index][0]} go={go} />}
        </React.Suspense>
      </main>
      <footer>THE BURDEN <span>LOCAL STORAGE · v1.0</span></footer>
    </div>
  )
}

function App() {
  const { user, session, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080B13] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-[#36CFC3]/30 border-t-[#36CFC3] rounded-full animate-spin mx-auto mb-4" />
          <p className="font-mono text-[#91A0B2] text-sm tracking-wider">INITIALIZING THE BURDEN</p>
        </div>
      </div>
    )
  }

  // If user is authenticated, show the main app
  if (user && session) {
    return <AppContent />
  }

  // If not authenticated and Supabase is configured, show Auth Page
  if (isSupabaseConfigured) {
    return <AuthPage />
  }

  // Demo mode - no Supabase configured, show auth page anyway
  return <AuthPage />
}

createRoot(document.getElementById('root')).render(
  <AuthProvider>
    <App />
  </AuthProvider>
)
