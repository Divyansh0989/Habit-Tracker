import { dateKey, daysInMonth } from './seed.js'

const dateFor = (month, day) => `${month}-${String(day).padStart(2, '0')}`
const isComplete = (edits, date, id) => edits[`${date}_${id}`]?.status === 'Completed'
const toDate = key => new Date(`${key}T12:00:00`)

function streakMetrics(habit, edits, now) {
  const suffix = `_${habit.id}`
  const dates = Object.entries(edits)
    .filter(([key, value]) => key.endsWith(suffix) && value?.status === 'Completed')
    .map(([key]) => key.slice(0, -suffix.length))
    .sort()
  const set = new Set(dates)
  const today = dateKey(now)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  let cursor = set.has(today) ? toDate(today) : toDate(dateKey(yesterday))
  let current = 0
  while (set.has(dateKey(cursor))) {
    current++
    cursor.setDate(cursor.getDate() - 1)
  }
  let best = 0
  let run = 0
  let previous = null
  for (const key of dates) {
    const next = toDate(key)
    if (previous) {
      const gap = Math.round((next - previous) / 86400000)
      run = gap === 1 ? run + 1 : 1
    } else run = 1
    best = Math.max(best, run)
    previous = next
  }
  return { currentStreak: current, bestStreak: best }
}

export function getHabitMetrics(habits, edits, month, now = new Date()) {
  const days = daysInMonth(month)
  const today = dateKey(now)
  const currentMonth = today.slice(0, 7)
  const trackedDays = month < currentMonth ? days : month > currentMonth ? 0 : now.getDate()
  const rows = habits.map(habit => {
    const completed = Array.from({ length: days }, (_, i) => i < trackedDays && isComplete(edits, dateFor(month, i + 1), habit.id))
    const done = completed.slice(0, trackedDays).filter(Boolean).length
    const { currentStreak, bestStreak } = streakMetrics(habit, edits, now)
    return { ...habit, completed, done, total: trackedDays, completionPercent: trackedDays ? Math.round(done / trackedDays * 100) : 0,
      currentStreak, bestStreak, todayCompleted: isComplete(edits, today, habit.id) }
  })
  const goal = habits.length * trackedDays
  const done = rows.reduce((sum, row) => sum + row.done, 0)
  const todayDone = rows.filter(row => row.todayCompleted).length
  const daily = Array.from({ length: days }, (_, i) => {
    const day = i + 1
    const date = dateFor(month, day)
    const count = rows.filter(row => row.completed[i]).length
    const available = day <= trackedDays
    return { day, date, percent: available && habits.length ? Math.round(count / habits.length * 100) : 0, available }
  })
  const weekly = Array.from({ length: 5 }, (_, i) => {
    const start = i * 7
    const slice = daily.slice(start, start + 7).filter(day => day.available)
    const count = rows.reduce((sum, row) => sum + row.completed.slice(start, start + 7).filter(Boolean).length, 0)
    const target = slice.length * habits.length
    return { week: i + 1, percent: target ? Math.round(count / target * 100) : 0 }
  })
  return { days, trackedDays, rows, goal, done, left: Math.max(0, goal - done), percent: goal ? Math.round(done / goal * 100) : 0,
    todayDone, todayTotal: habits.length, todayPercent: habits.length ? Math.round(todayDone / habits.length * 100) : 0, daily, weekly }
}
