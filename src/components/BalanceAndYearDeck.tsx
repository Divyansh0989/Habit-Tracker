import React from 'react'
import { LifeWheelAndHeatmap } from './LifeWheelAndHeatmap'
import { DailyBento } from './DailyBento'

/**
 * Tab 2: Balance & Year — dedicated full-screen smoked-glass view combining
 * the 6-axis Life Wheel + Year in Pixels heatmap with the Daily Bento
 * (hydration, sleep, top 3, quit streaks, and damage report).
 */
export function BalanceAndYearDeck() {
  return (
    <div className="burden-deck balance-year-deck">
      <LifeWheelAndHeatmap />
      <DailyBento />
    </div>
  )
}

export default BalanceAndYearDeck
