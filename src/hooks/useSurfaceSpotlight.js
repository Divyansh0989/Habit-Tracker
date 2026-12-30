import { useEffect } from 'react'

const surfaces = '.telemetry-chip, .music-orbit-card, .progress-panel, .progress-kpi, .tracker-dock, .module-panel, .panel, button'

export function useSurfaceSpotlight() {
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let active = null, rect = null, frame = 0, point = null
    const clear = () => {
      active?.classList.remove('spotlight-surface')
      active?.style.removeProperty('--spotlight-x')
      active?.style.removeProperty('--spotlight-y')
      active = rect = point = null
      cancelAnimationFrame(frame)
      frame = 0
    }
    const draw = () => {
      frame = 0
      if (!active || !point) return
      rect ||= active.getBoundingClientRect()
      active.style.setProperty('--spotlight-x', point.x - rect.left + 'px')
      active.style.setProperty('--spotlight-y', point.y - rect.top + 'px')
      active.classList.add('spotlight-surface')
    }
    const move = event => {
      if (motion.matches || event.pointerType !== 'mouse') { clear(); return }
      const target = event.target instanceof Element ? event.target.closest(surfaces) : null
      if (!target?.closest('.app:not(.still)')) { clear(); return }
      if (target !== active) { clear(); active = target }
      point = { x: event.clientX, y: event.clientY }
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const out = event => {
      if (active && !(event.relatedTarget instanceof Node && active.contains(event.relatedTarget))) clear()
    }
    const resize = () => { rect = null }
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerout', out, { passive: true })
    window.addEventListener('scroll', resize, { passive: true, capture: true })
    window.addEventListener('resize', resize)
    window.addEventListener('blur', clear)
    motion.addEventListener('change', clear)
    return () => {
      clear()
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerout', out)
      window.removeEventListener('scroll', resize, true)
      window.removeEventListener('resize', resize)
      window.removeEventListener('blur', clear)
      motion.removeEventListener('change', clear)
    }
  }, [])
}
