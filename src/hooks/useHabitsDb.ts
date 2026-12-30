import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  fetchHabits,
  createHabit,
  updateHabit,
  deleteHabit,
  fetchHabitLogs,
  toggleHabitLog,
  fetchFocusMinutesLast7Days,
  logFocusSession,
} from '../services/db'
import type { HabitRow, HabitLogRow } from '../services/db'
import { dateKey, daysInMonth, monthKey } from '../data/seed'

const colorFallbacks = ['#4ecdc4', '#e5a93c', '#ff5d73', '#62d39b']

// UI-specific habit fields that extend the database row
export interface DbHabit {
  id: string
  user_id: string
  name: string
  icon: string | null
  color: string | null
  frequency: string
  archived: boolean
  created_at: string
  // UI extensions
  category: string
  targetDaysPerWeek: number
  target?: number
  unit?: string
  createdAt: string
}

export interface DbHabitLog extends HabitLogRow {
  status: 'Completed' | 'Partial' | 'Skipped' | ''
  note: string
}

export function useHabitsDb({ month }: { month: string }) {
  const { user, isDemoMode } = useAuth()
  const [habits, setHabits] = useState<DbHabit[]>([])
  const [logs, setLogs] = useState<Record<string, DbHabitLog>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Load habits and logs for the given month
  const loadData = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const [habitsData, logsData] = await Promise.all([
        fetchHabits(),
        fetchHabitLogs(parseInt(month.split('-')[0]), parseInt(month.split('-')[1])),
      ])

      // Normalize habits to match existing UI expectations
      const normalizedHabits = habitsData.map((h, i) => ({
        ...h,
        category: 'custom',
        targetDaysPerWeek: Math.min(7, Math.max(1, h.frequency === 'daily' ? 7 : 1)),
        target: 30,
        unit: 'min',
        color: h.color || colorFallbacks[i % colorFallbacks.length],
        createdAt: h.created_at || dateKey(),
      }))

      // Normalize logs to match existing UI expectations (status, note)
      const normalizedLogs: Record<string, DbHabitLog> = {}
      logsData.forEach(log => {
        normalizedLogs[`${log.completed_on}_${log.habit_id}`] = {
          ...log,
          status: 'Completed',
          note: log.note || '',
        }
      })

      setHabits(normalizedHabits)
      setLogs(normalizedLogs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load habits')
    } finally {
      setLoading(false)
    }
  }, [user, month])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Save habit (create or update)
  const saveHabit = useCallback(async (draft: Partial<DbHabit> & { id?: string }) => {
    const name = String(draft.name || '').trim()
    if (!name) return { error: 'Enter a habit name.' }

    // Check for duplicates
    if (habits.some(h => h.id !== draft.id && !h.archived && h.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return { error: 'A habit with this name already exists.' }
    }

    setError(null)
    try {
      if (draft.id) {
        // Update existing
        const updates: Partial<HabitRow> = {
          name,
          color: draft.color,
          // frequency could be mapped from targetDaysPerWeek
        }
        const updated = await updateHabit(draft.id, updates)
        setHabits(prev => prev.map(h => h.id === draft.id ? { ...h, ...updated } : h))
      } else {
        // Create new
        const created = await createHabit(name, draft.color as string | undefined) as HabitRow
        const createdAt = (created.created_at as string) ?? dateKey()
        setHabits(prev => [...prev, {
          ...created,
          category: draft.category || 'custom',
          targetDaysPerWeek: draft.targetDaysPerWeek || 7,
          target: draft.target || 30,
          unit: draft.unit || 'min',
          createdAt,
        }])
      }
      return { ok: true }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save habit'
      setError(msg)
      return { error: msg }
    }
  }, [habits])

  // Toggle habit log for a date
  const toggleDate = useCallback(async (id: string, date: string) => {
    if (date > dateKey()) return { error: 'Cannot log future dates' }

    const logKey = `${date}_${id}`
    const currentStatus = logs[logKey]?.status
    const newStatus = currentStatus === 'Completed' ? '' : 'Completed'

    // Optimistic update
    setLogs(prev => {
      const next = { ...prev }
      if (newStatus) {
        next[logKey] = {
          habit_id: id,
          completed_on: date,
          status: 'Completed' as const,
          note: '',
          id: '',
          user_id: '',
          created_at: '',
        }
      } else {
        delete next[logKey]
      }
      return next
    })

    try {
      await toggleHabitLog(id, date, newStatus === 'Completed')
      return { ok: true }
    } catch (err) {
      // Rollback on error
      setLogs(prev => {
        const next = { ...prev }
        if (currentStatus) {
          next[logKey] = { ...prev[logKey], status: currentStatus }
        } else {
          delete next[logKey]
        }
        return next
      })
      const msg = err instanceof Error ? err.message : 'Failed to update habit log'
      setError(msg)
      return { error: msg }
    }
  }, [logs])

  // Remove habit
  const removeHabit = useCallback(async (id: string) => {
    const habit = habits.find(h => h.id === id)
    if (!habit) return null

    const relatedLogs = Object.fromEntries(
      Object.entries(logs).filter(([key]) => key.endsWith(`_${id}`))
    )

    // Optimistic update
    setHabits(prev => prev.filter(h => h.id !== id))
    setLogs(prev => {
      const next = { ...prev }
      Object.keys(next).forEach(key => {
        if (key.endsWith(`_${id}`)) delete next[key]
      })
      return next
    })

    try {
      await deleteHabit(id)
      return { habit, edits: relatedLogs }
    } catch (err) {
      // Rollback
      setHabits(prev => [...prev, habit])
      setLogs(prev => ({ ...prev, ...relatedLogs }))
      const msg = err instanceof Error ? err.message : 'Failed to delete habit'
      setError(msg)
      return null
    }
  }, [habits, logs])

  // Restore habit (for undo)
  const restoreHabit = useCallback((snapshot: { habit: DbHabit; edits: Record<string, DbHabitLog> }) => {
    setHabits(prev => prev.some(h => h.id === snapshot.habit.id) ? prev : [...prev, snapshot.habit])
    setLogs(prev => ({ ...prev, ...snapshot.edits }))
  }, [])

  // Focus sessions
  const recordFocus = useCallback(async (minutes: number) => {
    setError(null)
    try {
      await logFocusSession(minutes)
      return { ok: true }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to log focus session'
      setError(msg)
      return { error: msg }
    }
  }, [])

  const fetchFocusTelemetry = useCallback(async () => {
    try {
      const total = await fetchFocusMinutesLast7Days()
      // Return a 7-day breakdown array expected by the UI
      const today = new Date()
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(today)
        d.setDate(d.getDate() - (6 - i))
        const date = d.toISOString().split('T')[0]
        return { date, minutes: i === 6 ? total : 0 }
      })
      return days
    } catch {
      return []
    }
  }, [])

  return {
    habits,
    activeHabits: habits.filter(h => !h.archived),
    logs,
    loading,
    error,
    saveHabit,
    toggleDate,
    removeHabit,
    restoreHabit,
    recordFocus,
    fetchFocusTelemetry,
  }
}