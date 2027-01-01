import React from 'react'

/**
 * Razor-thin vertical SVG web-line along the left viewport edge.
 * Driven purely by the existing CSS variable `--scroll-progress` (0 -> 1)
 * with zero React re-renders and zero scroll listeners of its own.
 */
export function WebLineScrollSpine() {
  return (
    <div className="web-line-spine" aria-hidden="true">
      <svg viewBox="0 0 16 240" preserveAspectRatio="none">
        <line x1="8" y1="0" x2="8" y2="240" className="web-line-track" />
        <line x1="8" y1="0" x2="8" y2="240" className="web-line-fill" />
        <circle cx="8" cy="24" r="2.6" className="web-line-node" />
        <circle cx="8" cy="92" r="2.6" className="web-line-node" />
        <circle cx="8" cy="160" r="2.6" className="web-line-node" />
        <circle cx="8" cy="216" r="2.6" className="web-line-node" />
      </svg>
    </div>
  )
}

export default WebLineScrollSpine
