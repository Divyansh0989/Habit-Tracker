import React from 'react'

export interface BurdenTab {
  path: string
  label: string
}

export const BURDEN_TABS: BurdenTab[] = [
  { path: '/', label: 'Command' },
  { path: '/balance', label: 'Balance & Year' },
  { path: '/focus', label: 'Focus & Schedule' },
]

export function BurdenTabs({
  route,
  onNavigate,
}: {
  route: string
  onNavigate: (path: string) => void
}) {
  return (
    <nav className="burden-tabs burden-tabs-three" aria-label="Primary modules">
      {BURDEN_TABS.map(tab => {
        const active =
          route === tab.path ||
          (tab.path === '/focus' && route === '/schedule') ||
          (tab.path === '/balance' && route === '/daily')
        return (
          <a
            key={tab.path}
            href={tab.path}
            className={`burden-tab ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
              event.preventDefault()
              onNavigate(tab.path)
            }}
          >
            <span className="burden-tab-label">{tab.label}</span>
          </a>
        )
      })}
    </nav>
  )
}

export default BurdenTabs
