import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export function useCommandChoreography(root) {
  const progress = useRef(0)
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let context
    const clear = () => {
      context?.revert()
      progress.current = 0
      for (const property of ['--scene-opacity', '--scene-scale', '--wordmark-scale', '--wordmark-opacity', '--scene-events']) {
        element.style.removeProperty(property)
      }
    }
    const setup = () => {
      clear()
      if (media.matches) return
      context = gsap.context(() => {
        const hero = element.querySelector('.deck-hero')
        const deck = element.querySelector('.archive-lower-deck')
        const state = { value: 0 }
        const sync = () => {
          const p = state.value
          progress.current = p
          element.style.setProperty('--scene-opacity', String(1 - 0.92 * p))
          element.style.setProperty('--scene-scale', String(1 + 0.025 * p))
          element.style.setProperty('--wordmark-scale', String(1 + 0.08 * p))
          element.style.setProperty('--wordmark-opacity', String(1 - 0.85 * p))
          element.style.setProperty('--scene-events', p > 0.8 ? 'none' : 'auto')
        }
        const transition = gsap.timeline({
          scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.8, invalidateOnRefresh: true },
        })
        transition.to(state, { value: 1, duration: 1, ease: 'none', onUpdate: sync }, 0)
        // On small screens chips sit in the document flow and remain available.
        if (window.matchMedia('(min-width: 768px)').matches) {
          transition.to('.telemetry-chip.left', { x: -36, y: -24, autoAlpha: 0, duration: 0.45, ease: 'none' }, 0)
          transition.to('.telemetry-chip.right', { x: 36, y: -24, autoAlpha: 0, duration: 0.45, ease: 'none' }, 0)
        }
        gsap.fromTo('.deck-beam', { scaleX: 0 }, {
          scaleX: 1, transformOrigin: 'left center', ease: 'none',
          scrollTrigger: { trigger: deck, start: 'top 95%', end: 'top 65%', scrub: true },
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
        sync()
      }, element)
    }
    setup()
    media.addEventListener('change', setup)
    // Rebuild desktop-only chip tweens when crossing the responsive breakpoint.
    const desktop = window.matchMedia('(min-width: 768px)')
    desktop.addEventListener('change', setup)
    window.addEventListener('load', ScrollTrigger.refresh)
    return () => {
      media.removeEventListener('change', setup)
      desktop.removeEventListener('change', setup)
      window.removeEventListener('load', ScrollTrigger.refresh)
      clear()
    }
  }, [root])
  return progress
}
