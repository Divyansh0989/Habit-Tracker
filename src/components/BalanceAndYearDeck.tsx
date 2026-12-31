import React from 'react'
import { AutoTelemetryCard } from './AutoTelemetryCard'
import { DailyBento } from './DailyBento'

/**
 * Tab 2: Balance & Year — dedicated full-screen smoked-glass view combining
 * the zero-manual-input AutoTelemetryCard with the Daily Bento
 * (water glass, sleep dial, top 3, quit streaks, and damage report).
 */
export function BalanceAndYearDeck() {
  return (
    <div className="burden-deck balance-year-deck">
      <AutoTelemetryCard />
      <DailyBento />
    </div>
  )
}

export default BalanceAndYearDeck
