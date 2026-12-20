import { useMemo } from 'react'
import { getHabitMetrics } from '../data/habitMetrics'
import { dateKey } from '../data/seed'

const colorFallbacks = ['#4ecdc4', '#e5a93c', '#ff5d73', '#62d39b']
const completionKey = (date, id) => `${date}_${id}`

export function normalizeHabit(habit, index = 0) {
  return {
    ...habit,
    category: habit.category || 'custom',
    targetDaysPerWeek: Math.min(7, Math.max(1, Number(habit.targetDaysPerWeek) || 7)),
    color: habit.color || colorFallbacks[index % colorFallbacks.length],
    createdAt: habit.createdAt || dateKey(),
    archived: Boolean(habit.archived),
  }
}

export function useHabits({ data, update, month }) {
  const habits = useMemo(() => (data.habits || []).map(normalizeHabit), [data.habits])
  const activeHabits = useMemo(() => habits.filter(habit => !habit.archived), [habits])
  const metrics = useMemo(() => getHabitMetrics(activeHabits, data.edits || {}, month), [activeHabits, data.edits, month])

  const saveHabit = (draft) => {
    const name = String(draft.name || '').trim()
    if (!name) return { error: 'Enter a habit name.' }
    if (habits.some(h => h.id !== draft.id && !h.archived && h.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return { error: 'A habit with this name already exists.' }
    }
    const value = normalizeHabit({ ...draft, name, targetDaysPerWeek: Math.min(7, Math.max(1, Number(draft.targetDaysPerWeek) || 1)), createdAt: draft.createdAt || dateKey() })
    update(d => {
      const index = d.habits.findIndex(h => h.id === draft.id)
      if (index >= 0) d.habits[index] = { ...d.habits[index], ...value }
      else d.habits.push({ ...value, id: globalThis.crypto?.randomUUID?.() || `habit-${Date.now()}` })
    })
    return { ok: true }
  }

  const toggleDate = (id, date) => {
    if (date > dateKey()) return
    update(d => {
      const key = completionKey(date, id)
      const previous = d.edits[key]
      d.edits[key] = { ...previous, status: previous?.status === 'Completed' ? '' : 'Completed' }
    })
  }

  const removeHabit = id => {
    const habit = habits.find(h => h.id === id)
    if (!habit) return null
    const edits = Object.fromEntries(Object.entries(data.edits || {}).filter(([key]) => key.endsWith(`_${id}`)))
    update(d => {
      d.habits = d.habits.filter(h => h.id !== id)
      for (const key of Object.keys(d.edits)) if (key.endsWith(`_${id}`)) delete d.edits[key]
    })
    return { habit, edits }
  }

  const restoreHabit = snapshot => {
    if (!snapshot) return
    update(d => {
      if (!d.habits.some(h => h.id === snapshot.habit.id)) d.habits.push(snapshot.habit)
      Object.assign(d.edits, snapshot.edits)
    })
  }

  return { habits, activeHabits, metrics, saveHabit, toggleDate, removeHabit, restoreHabit }
}
