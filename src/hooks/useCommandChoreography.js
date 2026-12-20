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
    let context
    let mounted = true
    let refreshFrame = 0
    const sync = () => {
      const atTop = window.scrollY <= 4
      const progress = media.matches || atTop ? 0 : getCommandScrollProgress()
      element.style.setProperty('--zone-progress', String(progress))
      element.style.setProperty('--zone-fade', String(Math.max(0, 1 - progress * 1.15)))
      element.style.setProperty('--zone-events', progress > 0.65 ? 'none' : 'auto')
      element.style.setProperty('--rail-progress', String(progress))
    }
    const refresh = () => {
      if (!mounted) return
      cancelAnimationFrame(refreshFrame)
      refreshFrame = requestAnimationFrame(() => {
        if (!mounted) return
        sync()
        ScrollTrigger.refresh()
      })
    }
    const setupDeck = () => {
      context?.revert()
      if (media.matches) return
      context = gsap.context(() => {
        const deck = element.querySelector('.archive-lower-deck')
        gsap.fromTo('.deck-beam', { scaleX: 0 }, {
          scaleX: 1, transformOrigin: 'left center', ease: 'none',
          scrollTrigger: { trigger: deck, start: 'top 95%', end: 'top 65%', scrub: true, invalidateOnRefresh: true },
        })
        const reveal = (selector, trigger, y, stagger) => {
          if (!element.querySelector(selector)) return
          gsap.from(selector, {
            y, opacity: 0, duration: 0.45, stagger, ease: 'power3.out',
            scrollTrigger: { trigger, start: 'top 90%', once: true },
          })
        }
        reveal('.orbit-legend .habit-chip', '.orbit-legend', 18, 0.05)
        reveal('.next-actions button', '.next-actions', 22, 0.055)
        reveal('.archive-lower-deck tbody tr', '.archive-lower-deck .table-wrap', 12, 0.045)
        if (element.querySelector('.rank-progress i')) {
          gsap.from('.rank-progress i', {
            scaleX: 0, transformOrigin: 'left center', duration: 0.7, ease: 'power2.out', stagger: 0.045,
            scrollTrigger: { trigger: element.querySelector('.archive-lower-deck .table-wrap'), start: 'top 90%', once: true },
          })
        }
      }, element)
    }
    const changeMotion = () => { setupDeck(); sync(); refresh() }
    sync()
    setupDeck()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    window.addEventListener('load', refresh)
    window.addEventListener('chronos:stage-ready', refresh)
    media.addEventListener('change', changeMotion)
    document.fonts?.ready.then(refresh)
    refresh()
    return () => {
      mounted = false
      cancelAnimationFrame(refreshFrame)
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      window.removeEventListener('load', refresh)
      window.removeEventListener('chronos:stage-ready', refresh)
      media.removeEventListener('change', changeMotion)
      context?.revert()
      for (const property of ['--zone-progress', '--zone-fade', '--zone-events', '--rail-progress']) element.style.removeProperty(property)
    }
  }, [root])
}
