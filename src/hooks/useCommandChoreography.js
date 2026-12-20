import { useLayoutEffect } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { getCommandScrollProgress } from '../animation/commandScroll'

gsap.registerPlugin(ScrollTrigger)

export function useCommandChoreography(root) {
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let context, frame = 0, mounted = true
    const clamp = n => Math.max(0, Math.min(1, n))
    const sync = () => {
      const p = getCommandScrollProgress()
      const overview = media.matches ? Number(p < 0.42) : 1 - clamp((p - 0.28) / 0.17)
      const audio = media.matches ? Number(p >= 0.42 && p < 0.95) : clamp((p - 0.42) / 0.1) * (1 - clamp((p - 0.85) / 0.15))
      const pageRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const depth = clamp(window.scrollY / pageRange)
      const depthLabel = element.querySelector('.scroll-depth')
      if (depthLabel) depthLabel.textContent = String(Math.round(depth * 100)).padStart(2, '0') + '%'
      const cueFade = media.matches ? Number(p < 0.95) : 1 - clamp((p - 0.8) / 0.2)
      element.style.setProperty('--cue-fade', String(cueFade))
      const cue = element.querySelector('.stage-scroll-cue')
      if (cue) cue.inert = cueFade < 0.5
      element.style.setProperty('--zone-progress', String(p))
      element.style.setProperty('--overview-fade', String(overview))
      element.style.setProperty('--audio-fade', String(audio))
      element.style.setProperty('--music-visibility', audio > 0 ? 'visible' : 'hidden')
      element.style.setProperty('--rail-progress', String(p))
      const overviewNode = element.querySelector('.beat-overview')
      const audioNode = element.querySelector('.music-orbit-overlay')
      if (overviewNode) overviewNode.inert = overview < 0.5
      if (audioNode) audioNode.inert = audio < 0.5
    }
    const refresh = () => {
      if (!mounted) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => { if (mounted) { sync(); ScrollTrigger.refresh() } })
    }
    const setup = () => {
      context?.revert()
      if (!media.matches) context = gsap.context(() => {
        for (const zone of element.querySelectorAll('.corridor-zone')) {
          gsap.fromTo(zone.querySelectorAll('.corridor-wing'),
            { y: 24, opacity: 0, '--wing-reveal': 0 },
            { y: 0, opacity: 1, '--wing-reveal': 1, ease: 'none',
              scrollTrigger: { trigger: zone, start: 'top 85%', end: 'top 65%', scrub: true, invalidateOnRefresh: true } })
        }
      }, element)
      sync()
      refresh()
    }
    setup()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', refresh)
    window.addEventListener('load', refresh)
    window.addEventListener('chronos:stage-ready', refresh)
    media.addEventListener('change', setup)
    document.fonts?.ready.then(refresh)
    return () => {
      mounted = false
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', refresh)
      window.removeEventListener('load', refresh)
      window.removeEventListener('chronos:stage-ready', refresh)
      media.removeEventListener('change', setup)
      context?.revert()
      for (const p of ['--cue-fade','--zone-progress','--overview-fade','--audio-fade','--music-visibility','--stage-fade','--stage-interaction','--shards-motion','--rail-progress']) element.style.removeProperty(p)
    }
  }, [root])
}
