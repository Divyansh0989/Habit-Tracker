import { lazy, Suspense, useCallback, useEffect, useState } from 'react'

// Keep Rapier and its WASM out of the initial scene download.
const LandingPhysics = lazy(() => import('./LandingPhysics'))

export function LandingParticles({ reduced }: { reduced: boolean }) {
  const [burst, setBurst] = useState(0)
  useEffect(() => {
    if (reduced) return
    const landed = () => setBurst(value => value + 1)
    window.addEventListener('chronos:landing-complete', landed)
    return () => window.removeEventListener('chronos:landing-complete', landed)
  }, [reduced])
  const finish = useCallback(() => setBurst(0), [])
  return !reduced && burst > 0
    ? <Suspense fallback={null}><LandingPhysics key={burst} onComplete={finish} /></Suspense>
    : null
}
