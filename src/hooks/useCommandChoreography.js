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
      const enter = id => clamp((window.innerHeight - (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity)) / Math.max(1, window.innerHeight * 0.65))
      const analytics = enter('habits-rankings'), tracker = enter('habit-tracker')
      const stage = 1 - analytics * 0.68 - tracker * 0.09
      element.style.setProperty('--stage-interaction', p < 0.42 && analytics === 0 ? 'auto' : 'none')
      element.style.setProperty('--zone-progress', String(p))
      element.style.setProperty('--overview-fade', String(overview))
      element.style.setProperty('--audio-fade', String(audio))
      element.style.setProperty('--shards-motion', audio > 0 && !media.matches ? 'running' : 'paused')
      element.style.setProperty('--stage-fade', String(stage))
      element.style.setProperty('--rail-progress', String(p))
      const overviewNode = element.querySelector('.beat-overview')
      const audioNode = element.querySelector('.beat-audio')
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
        const deck = element.querySelector('.archive-lower-deck')
        gsap.fromTo('.deck-beam', { scaleX: 0 }, {
          scaleX: 1, transformOrigin: 'left center', ease: 'none',
          scrollTrigger: { trigger: deck, start: 'top 95%', end: 'top 65%', scrub: true, invalidateOnRefresh: true },
        })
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
      for (const p of ['--zone-progress','--overview-fade','--audio-fade','--stage-fade','--stage-interaction','--shards-motion','--rail-progress']) element.style.removeProperty(p)
    }
  }, [root])
}
