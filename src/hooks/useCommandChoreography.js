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
    const smooth = n => n * n * (3 - 2 * n)
    const sync = () => {
      const p = getCommandScrollProgress()
      const overview = media.matches ? Number(p < 0.36) : 1 - smooth(clamp((p - 0.24) / 0.12))
      const audio = media.matches
        ? Number(p >= 0.38 && p < 0.92)
        : p < 0.38 ? 0 : p < 0.5 ? smooth(clamp((p - 0.38) / 0.12))
          : p < 0.8 ? 1 : 1 - smooth(clamp((p - 0.8) / 0.12))
      const pageRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const depth = clamp(window.scrollY / pageRange)
      const depthLabel = element.querySelector('.scroll-depth')
      if (depthLabel) depthLabel.textContent = String(Math.round(depth * 100)).padStart(2, '0') + '%'
      const cueFade = 1
      element.style.setProperty('--cue-fade', String(cueFade))
      const headingFade = media.matches ? 1 : smooth(clamp((p - 0.92) / 0.08))
      element.style.setProperty('--heading-fade', String(headingFade))
      const cue = element.querySelector('.stage-scroll-cue')
      if (cue) cue.inert = cueFade < 0.5
      const heading = element.querySelector('.lower-deck-heading')
      if (heading) heading.inert = headingFade < 0.5
      element.style.setProperty('--zone-progress', String(p))
      element.style.setProperty('--overview-fade', String(overview))
      element.style.setProperty('--audio-fade', String(audio))
      element.style.setProperty('--rail-progress', String(p))
      const overviewNode = element.querySelector('.beat-overview')
      const audioNode = element.querySelector('.music-orbit-overlay')
      if (overviewNode) {
        const visible = overview > 0.001
        const active = overview >= 0.5
        overviewNode.style.opacity = String(overview)
        overviewNode.style.visibility = visible ? 'visible' : 'hidden'
        overviewNode.style.pointerEvents = active ? 'auto' : 'none'
        overviewNode.inert = !active
        overviewNode.setAttribute('aria-hidden', String(!active))
      }
      if (audioNode) {
        const active = audio >= 0.5
        const visible = audio > 0.001
        audioNode.style.opacity = String(audio)
        audioNode.style.visibility = visible ? 'visible' : 'hidden'
        audioNode.style.pointerEvents = active ? 'auto' : 'none'
        audioNode.inert = !active
        audioNode.setAttribute('aria-hidden', String(!active))
      }
      const beatReadout = element.querySelector('.beat-readout')
      if (beatReadout) {
        let beat = p < 0.38 ? 'BEAT 01' : p < 0.92 ? 'BEAT 02' : 'BEAT 03'
        const tracker = element.querySelector('#habit-tracker')
        if (p >= 0.92 && tracker?.getBoundingClientRect().top < window.innerHeight * 0.7) beat = 'BEAT 04'
        beatReadout.textContent = beat
      }
    }
    const refresh = () => {
      if (!mounted) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => { if (mounted) { sync(); ScrollTrigger.refresh() } })
    }
    const setup = () => {
      context?.revert()
      if (!media.matches) context = gsap.context(() => {
        const progressZone = element.querySelector('.progress-deck')
        for (const zone of element.querySelectorAll('.corridor-zone')) {
          gsap.fromTo(zone.querySelectorAll('.corridor-wing'),
            { y: 24, opacity: 0, '--wing-reveal': 0 },
            { y: 0, opacity: 1, '--wing-reveal': 1, ease: 'none',
              scrollTrigger: { trigger: zone, start: () => zone === progressZone && window.matchMedia('(min-width: 1024px)').matches ? 'top 67%' : 'top 90%', end: () => zone === progressZone && window.matchMedia('(min-width: 1024px)').matches ? 'top 47%' : 'top 70%', scrub: 0.35, invalidateOnRefresh: true } })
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
      for (const p of ['--cue-fade','--heading-fade','--zone-progress','--overview-fade','--audio-fade','--stage-fade','--stage-interaction','--shards-motion','--rail-progress']) element.style.removeProperty(p)
    }
  }, [root])
}
