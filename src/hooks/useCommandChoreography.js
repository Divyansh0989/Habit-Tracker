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
    let context, frame = 0, scrollFrame = 0, mounted = true, lastTime = 0
    const clamp = n => Math.max(0, Math.min(1, n))
    const smooth = n => n * n * (3 - 2 * n)
    let smoothProgress = getCommandScrollProgress(), smoothProgressIn = 0
    const sync = (immediate = false, delta = 1 / 60) => {
      const target = getCommandScrollProgress()
      const progress = element.querySelector('.progress-deck')
      const progressTop = progress?.getBoundingClientRect().top ?? window.innerHeight
      const progressIn = clamp((window.innerHeight - progressTop) / (window.innerHeight * 0.4))
      const weight = immediate || media.matches ? 1 : 1 - Math.exp(-10 * delta)
      smoothProgress += (target - smoothProgress) * weight
      smoothProgressIn += (progressIn - smoothProgressIn) * weight
      const p = smoothProgress
      // The two sets of cards occupy the same slots. Give each its own
      // visibility interval so neither remains readable over the other.
      const overview = media.matches ? Number(p < 0.15) : 1 - smooth(clamp((p - 0.04) / 0.11))
      const audioIn = media.matches ? Number(p >= 0.15) : smooth(clamp((p - 0.15) / 0.12))
      const audio = audioIn * (media.matches ? Number(progressIn < 0.5) : 1 - smooth(smoothProgressIn))
      const pageRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const depth = clamp(window.scrollY / pageRange)
      const depthLabel = element.querySelector('.scroll-depth')
      if (depthLabel) depthLabel.textContent = String(Math.round(depth * 100)).padStart(2, '0') + '%'
      const cueFade = 1
      element.style.setProperty('--cue-fade', String(cueFade))
      const headingFade = 1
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
        overviewNode.style.opacity = String(overview)
        overviewNode.style.transform = 'translateY('+(-16 * (1 - overview))+'px)'
        overviewNode.style.visibility = visible ? 'visible' : 'hidden'
        overviewNode.style.pointerEvents = 'none'
        overviewNode.inert = overview < 0.2
        overviewNode.setAttribute('aria-hidden', String(overview < 0.2))
      }
      if (audioNode) {
        const active = audio >= 0.2
        const visible = audio > 0.001
        audioNode.style.opacity = String(audio)
        audioNode.style.transform = 'translateY('+(16 * (1 - audioIn))+'px)'
        audioNode.style.visibility = visible ? 'visible' : 'hidden'
        audioNode.style.pointerEvents = active ? 'auto' : 'none'
        audioNode.inert = !active
        audioNode.setAttribute('aria-hidden', String(!active))
      }
      const beatReadout = element.querySelector('.beat-readout')
      if (beatReadout) {
        let beat = progressIn > 0.5 ? 'BEAT 03' : p < 0.17 ? 'BEAT 01' : 'BEAT 02'
        const tracker = element.querySelector('#habit-tracker')
        if (p >= 0.92 && tracker?.getBoundingClientRect().top < window.innerHeight * 0.7) beat = 'BEAT 04'
        beatReadout.textContent = beat
      }
      return Math.abs(target - smoothProgress) + Math.abs(progressIn - smoothProgressIn)
    }
    const tick = time => {
      scrollFrame = 0
      if (!mounted) return
      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.25) : 1 / 60
      lastTime = time
      if (sync(false, delta) > 0.0001) scrollFrame = requestAnimationFrame(tick)
      else lastTime = 0
    }
    const onScroll = () => {
      if (media.matches) { sync(true); return }
      if (!scrollFrame) scrollFrame = requestAnimationFrame(tick)
    }
    const refresh = () => {
      if (!mounted) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => { if (mounted) { sync(true); ScrollTrigger.refresh() } })
    }
    const setup = () => {
      context?.revert()
      if (!media.matches) context = gsap.context(() => {
        for (const zone of element.querySelectorAll('.corridor-zone')) {
          gsap.fromTo(zone.querySelectorAll('.corridor-wing'),
            { y: 12, opacity: 0.8, '--wing-reveal': 0.8 },
            { y: 0, opacity: 1, '--wing-reveal': 1, ease: 'none',
              scrollTrigger: { trigger: zone, start: 'top 100%', end: 'top 65%', scrub: true, invalidateOnRefresh: true } })
        }
      }, element)
      sync(true)
      refresh()
    }
    setup()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', refresh)
    window.addEventListener('load', refresh)
    window.addEventListener('chronos:stage-ready', refresh)
    media.addEventListener('change', setup)
    document.fonts?.ready.then(refresh)
    return () => {
      mounted = false
      cancelAnimationFrame(frame)
      cancelAnimationFrame(scrollFrame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', refresh)
      window.removeEventListener('load', refresh)
      window.removeEventListener('chronos:stage-ready', refresh)
      media.removeEventListener('change', setup)
      context?.revert()
      for (const p of ['--cue-fade','--heading-fade','--zone-progress','--overview-fade','--audio-fade','--stage-fade','--stage-interaction','--shards-motion','--rail-progress']) element.style.removeProperty(p)
    }
  }, [root])
}
