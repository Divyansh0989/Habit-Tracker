import { useEffect, useState } from 'react'

export function useStoredPreference(key, initial, valid) {
  const [value, setValue] = useState(() => {
    const fallback = typeof initial === 'function' ? initial() : initial
    try {
      if (location.pathname === '/verify.html') return fallback
      const stored = JSON.parse(localStorage.getItem(key))
      return valid(stored) ? stored : fallback
    } catch { return fallback }
  })
  useEffect(() => {
    try {
      if (location.pathname !== '/verify.html') localStorage.setItem(key, JSON.stringify(value))
    } catch { /* Preferences are optional when storage is unavailable. */ }
  }, [key, value])
  return [value, setValue]
}
