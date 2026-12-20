import { daysInMonth } from './seed.js'

export function getHabitMetrics(habits, edits, month) {
  const days = daysInMonth(month)
  const date = day => month + '-' + String(day).padStart(2, '0')
  const rows = habits.map(habit => {
    const completed = Array.from({length:days}, (_,i) => edits[date(i+1)+'_'+habit.id]?.status === 'Completed')
    return { ...habit, completed, done: completed.filter(Boolean).length }
  })
  const goal = habits.length * days
  const done = rows.reduce((sum, row) => sum + row.done, 0)
  const daily = Array.from({length:days}, (_,i) => {
    const count = rows.filter(row => row.completed[i]).length
    return { day:i+1, date:date(i+1), percent:habits.length ? Math.round(count / habits.length * 100) : 0 }
  })
  const weekly = Array.from({length:5}, (_,i) => {
    const slice = daily.slice(i*7, i*7+7)
    const count = rows.reduce((sum,row) => sum + row.completed.slice(i*7,i*7+7).filter(Boolean).length,0)
    const target = slice.length * habits.length
    return { week:i+1, percent:target ? Math.round(count / target * 100) : 0 }
  })
  return { days, rows, goal, done, left:goal-done, percent:goal ? Math.round(done/goal*100) : 0, daily, weekly }
}
