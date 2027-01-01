import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface BurdenTab {
  path: string
  label: string
}

export const BURDEN_TABS: BurdenTab[] = [
  { path: '/', label: 'Command' },
  { path: '/balance', label: 'Balance & Year' },
  { path: '/focus', label: 'Focus & Schedule' },
]

export function BurdenTabs({
  route,
  onNavigate,
}: {
  route: string
  onNavigate: (path: string) => void
}) {
  const navRef = useRef<HTMLElement>(null)
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([])
  const [slider, setSlider] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  })

  const activeIndex = BURDEN_TABS.findIndex(
    tab =>
      route === tab.path ||
      (tab.path === '/focus' && route === '/schedule') ||
      (tab.path === '/balance' && route === '/daily'),
  )

  useLayoutEffect(() => {
    const updateSlider = () => {
      const el = activeIndex >= 0 ? tabRefs.current[activeIndex] : null
      if (!el) {
        setSlider(prev => (prev.visible ? { ...prev, visible: false } : prev))
        return
      }
      setSlider({ left: el.offsetLeft, width: el.offsetWidth, visible: true })
    }
    updateSlider()
    window.addEventListener('resize', updateSlider, { passive: true })
    return () => window.removeEventListener('resize', updateSlider)
  }, [activeIndex, route])

  // Lightweight cursor-tracking specular sheen for liquid smoked-glass cards (zero React re-renders).
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const card = (e.target as HTMLElement | null)?.closest?.('.bento-card, .burden-card, .telemetry-chip') as HTMLElement | null
      if (card) {
        const rect = card.getBoundingClientRect()
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`)
        card.style.setProperty('--my', `${e.clientY - rect.top}px`)
      }
      const btn = (e.target as HTMLElement | null)?.closest?.('.burden-btn-primary, .burden-voice-pill, .chip-timer-toggle') as HTMLElement | null
      if (btn) {
        const r = btn.getBoundingClientRect()
        const dx = Math.max(-5, Math.min(5, ((e.clientX - (r.left + r.width / 2)) / Math.max(1, r.width)) * 10))
        const dy = Math.max(-4, Math.min(4, ((e.clientY - (r.top + r.height / 2)) / Math.max(1, r.height)) * 8))
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`
      }
    }
    const handlePointerOut = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.('.burden-btn-primary, .burden-voice-pill, .chip-timer-toggle') as HTMLElement | null
      if (btn) btn.style.transform = ''
    }
    const handleScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const p = Math.max(0, Math.min(1, window.scrollY / max))
      document.documentElement.style.setProperty('--scroll-progress', p.toFixed(4))
    }
    handleScroll()
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerout', handlePointerOut, { passive: true })
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerout', handlePointerOut)
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  return (
    <nav ref={navRef} className="burden-tabs burden-tabs-three has-slider" aria-label="Primary modules">
      <span
        className="burden-tab-slider"
        aria-hidden="true"
        style={{
          transform: `translate3d(${slider.left}px, 0, 0)`,
          width: `${slider.width}px`,
          opacity: slider.visible ? 1 : 0,
        }}
      />
      {BURDEN_TABS.map((tab, idx) => {
        const active = idx === activeIndex
        return (
          <a
            key={tab.path}
            ref={el => {
              tabRefs.current[idx] = el
            }}
            href={tab.path}
            className={`burden-tab ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
              event.preventDefault()
              onNavigate(tab.path)
            }}
          >
            <span className="burden-tab-label">{tab.label}</span>
          </a>
        )
      })}
    </nav>
  )
}

export default BurdenTabs
