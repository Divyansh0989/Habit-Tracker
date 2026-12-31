import React from 'react'

export function SyncReadout({
  loading,
  error,
  remoteEnabled,
}: {
  loading: boolean
  error: string | null
  remoteEnabled?: boolean
}) {
  const [dismissed, setDismissed] = React.useState(false)
  if (error && dismissed) return null
  const label = loading ? 'SYNC // LOADING' : error ? 'LOCAL CACHE' : remoteEnabled ? 'SUPABASE // LIVE' : 'LOCAL // DEMO'
  return (
    <div
      className={`burden-sync ${error ? 'is-error' : ''} ${loading ? 'is-loading' : ''}`}
      role="status"
      aria-live="polite"
      title={error ?? undefined}
    >
      <span className="burden-sync-dot" aria-hidden="true" />
      <span className="burden-sync-label">{label}</span>
      {error ? (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss sync notice"
          style={{
            marginLeft: 6,
            background: 'none',
            border: 0,
            color: 'inherit',
            cursor: 'pointer',
            fontSize: 12,
            lineHeight: 1,
            padding: '0 2px',
          }}
        >
          ×
        </button>
      ) : null}
    </div>
  )
}

export function BentoCard({
  code,
  title,
  meta,
  className = '',
  children,
}: {
  code: string
  title: string
  meta?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <article className={`burden-card ${className}`}>
      <header className="burden-card-head">
        <div className="burden-card-heading">
          <span className="burden-card-code">{code}</span>
          <h3 className="burden-card-title">{title}</h3>
        </div>
        {meta !== undefined && meta !== null ? <div className="burden-card-meta">{meta}</div> : null}
      </header>
      <div className="burden-card-body">{children}</div>
    </article>
  )
}

export function ModuleHead({
  kicker,
  title,
  children,
}: {
  kicker: string
  title: string
  children?: React.ReactNode
}) {
  return (
    <header className="burden-module-head">
      <div className="burden-module-heading">
        <p className="burden-kicker">{kicker}</p>
        <h2 className="burden-heading">{title}</h2>
      </div>
      <div className="burden-module-side">{children}</div>
    </header>
  )
}
