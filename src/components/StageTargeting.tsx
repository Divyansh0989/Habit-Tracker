import { useEffect, useRef } from 'react'

export function StageTargeting() {
  const root = useRef<HTMLDivElement>(null)
  const reticle = useRef<HTMLDivElement>(null)
  const strand = useRef<SVGPathElement>(null)
  useEffect(() => {
    const host = root.current
    const marker = reticle.current
    const line = strand.current
    if (!host || !marker || !line) return
    let hideTimer = 0
    const locate = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect()
      const x = event.clientX - rect.left, y = event.clientY - rect.top
      marker.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
      marker.style.opacity = '1'
    }
    const shoot = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('button,a,input,select,textarea,[role="button"],.telemetry-chip,.deck-dock')) return
      const rect = host.getBoundingClientRect()
      const x = event.clientX - rect.left, y = event.clientY - rect.top
      const nx = x / Math.max(rect.width, 1), ny = y / Math.max(rect.height, 1)
      // Leave direct hero and matrix interactions to their own canvas controls.
      if (nx > 0.41 && nx < 0.59 && ny > 0.18 && ny < 0.84) return
      const sx = rect.width * (x < rect.width / 2 ? 0.465 : 0.535)
      const sy = rect.height * 0.48
      const midX = (sx + x) * 0.5 + (x < sx ? -24 : 24)
      line.setAttribute('d', `M ${sx} ${sy} Q ${midX} ${(sy + y) * 0.5} ${x} ${y}`)
      host.classList.remove('web-shot-active')
      void host.offsetWidth
      host.classList.add('web-shot-active')
      window.clearTimeout(hideTimer)
      hideTimer = window.setTimeout(() => host.classList.remove('web-shot-active'), 1050)
    }
    const leave = () => { marker.style.opacity = '0' }
    window.addEventListener('pointermove', locate, { passive: true })
    window.addEventListener('pointerleave', leave)
    window.addEventListener('click', shoot)
    return () => {
      window.removeEventListener('pointermove', locate)
      window.removeEventListener('pointerleave', leave)
      window.removeEventListener('click', shoot)
      window.clearTimeout(hideTimer)
    }
  }, [])
  return <div className="stage-targeting" ref={root} aria-hidden="true">
    <svg className="web-shot-svg" aria-hidden="true"><path ref={strand} /></svg>
    <div className="stage-target-reticle" ref={reticle}>
      <i className="target-ring"/><i className="target-cross target-cross-x"/><i className="target-cross target-cross-y"/>
      <b/><small>WEB / LOCK</small>
    </div>
  </div>
}
