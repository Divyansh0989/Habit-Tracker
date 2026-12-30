import { supabase, isSupabaseConfigured } from '../lib/supabase'
import type { Database } from '../lib/supabase'

export type HabitRow = Database['public']['Tables']['habits']['Row']
export type HabitInsert = Database['public']['Tables']['habits']['Insert']
export type HabitUpdate = Database['public']['Tables']['habits']['Update']
export type HabitLogRow = Database['public']['Tables']['habit_logs']['Row']
export type HabitLogInsert = Database['public']['Tables']['habit_logs']['Insert']
export type FocusSessionRow = Database['public']['Tables']['focus_sessions']['Row']
export type FocusSessionInsert = Database['public']['Tables']['focus_sessions']['Insert']

// Type helpers for Supabase client when configured
type Tables = Database['public']['Tables']

// Local storage fallback keys
const HABITS_KEY = 'chronos_habits_v1'
const HABIT_LOGS_KEY = 'chronos_habit_logs_v1'
const FOCUS_SESSIONS_KEY = 'chronos_focus_sessions_v1'

// Current authenticated user id, set by the auth layer.
// Inserts must carry user_id: the schema requires it and RLS checks auth.uid() = user_id.
let currentUserId: string | null = null
export function setCurrentUserId(id: string | null) {
  currentUserId = id
}
function requireUserId(): string {
  if (!currentUserId) throw new Error('Not authenticated')
  return currentUserId
}

// --- Local Storage Helpers ---
function getLocalHabits(): HabitRow[] {
  try {
    const raw = localStorage.getItem(HABITS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    // Ensure each habit matches the HabitRow type
    return parsed.map((h: any) => ({
      id: h.id ?? crypto.randomUUID(),
      user_id: h.user_id ?? 'demo-user-id',
      name: h.name ?? '',
      icon: h.icon ?? null,
      color: h.color ?? '#4ecdc4',
      frequency: h.frequency ?? 'daily',
      archived: h.archived ?? false,
      created_at: h.created_at ?? new Date().toISOString(),
    })) as HabitRow[]
  } catch {
    return []
  }
}

function setLocalHabits(habits: HabitRow[]) {
  localStorage.setItem(HABITS_KEY, JSON.stringify(habits))
}

function getLocalHabitLogs(): HabitLogRow[] {
  try {
    const raw = localStorage.getItem(HABIT_LOGS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return parsed.map((l: any) => ({
      id: l.id ?? crypto.randomUUID(),
      habit_id: l.habit_id ?? '',
      user_id: l.user_id ?? 'demo-user-id',
      completed_on: l.completed_on ?? '',
      note: l.note ?? null,
      created_at: l.created_at ?? new Date().toISOString(),
    })) as HabitLogRow[]
  } catch {
    return []
  }
}

function setLocalHabitLogs(logs: HabitLogRow[]) {
  localStorage.setItem(HABIT_LOGS_KEY, JSON.stringify(logs))
}

function getLocalFocusSessions(): FocusSessionRow[] {
  try {
    const raw = localStorage.getItem(FOCUS_SESSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return parsed.map((s: any) => ({
      id: s.id ?? crypto.randomUUID(),
      user_id: s.user_id ?? 'demo-user-id',
      habit_id: s.habit_id ?? null,
      duration_minutes: s.duration_minutes ?? 0,
      started_at: s.started_at ?? new Date().toISOString(),
      completed: s.completed ?? true,
    })) as FocusSessionRow[]
  } catch {
    return []
  }
}

function setLocalFocusSessions(sessions: FocusSessionRow[]) {
  localStorage.setItem(FOCUS_SESSIONS_KEY, JSON.stringify(sessions))
}

// --- Habits ---

export async function fetchHabits(): Promise<HabitRow[]> {
  if (!isSupabaseConfigured) {
    return getLocalHabits()
  }

  const { data, error } = await (supabase.from('habits') as any)
    .select('*')
    .eq('archived', false)
    .order('created_at', { ascending: true })

  if (error) throw new Error(error.message)
  return data || []
}

export async function createHabit(name: string, color?: string): Promise<HabitRow> {
  if (!isSupabaseConfigured) {
    const habits = getLocalHabits()
    const newHabit: HabitRow = {
      id: crypto.randomUUID(),
      user_id: 'demo-user-id',
      name,
      icon: null,
      color: color || '#4ecdc4',
      frequency: 'daily',
      archived: false,
      created_at: new Date().toISOString(),
    }
    setLocalHabits([...habits, newHabit])
    return newHabit
  }

  const insertData: HabitInsert = { user_id: requireUserId(), name, color: color || '#4ecdc4' }
  const { data, error } = await (supabase.from('habits') as any)
    .insert(insertData)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as HabitRow
}

export async function updateHabit(id: string, updates: HabitUpdate): Promise<HabitRow> {
  if (!isSupabaseConfigured) {
    const habits = getLocalHabits()
    const index = habits.findIndex(h => h.id === id)
    if (index === -1) throw new Error('Habit not found')
    const updated = { ...habits[index], ...updates }
    habits[index] = updated
    setLocalHabits(habits)
    return updated
  }

  const updateData: HabitUpdate = updates
  const { data, error } = await (supabase.from('habits') as any)
    .update(updateData)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as HabitRow
}

export async function deleteHabit(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const habits = getLocalHabits()
    setLocalHabits(habits.filter(h => h.id !== id))
    // Also clean up related logs
    const logs = getLocalHabitLogs()
    setLocalHabitLogs(logs.filter(l => l.habit_id !== id))
    return
  }

  const { error } = await supabase.from('habits').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// --- Habit Logs ---

export async function fetchHabitLogs(year: number, month: number): Promise<HabitLogRow[]> {
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const end = `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}`

  if (!isSupabaseConfigured) {
    const logs = getLocalHabitLogs()
    return logs.filter(l => l.completed_on >= start && l.completed_on <= end)
  }

  const { data, error } = await supabase
    .from('habit_logs')
    .select('*')
    .gte('completed_on', start)
    .lte('completed_on', end)
    .order('completed_on', { ascending: true })

  if (error) throw new Error(error.message)
  return data || []
}

export async function toggleHabitLog(habitId: string, logDate: string, completed: boolean): Promise<void> {
  if (!isSupabaseConfigured) {
    const logs = getLocalHabitLogs()
    const index = logs.findIndex(l => l.habit_id === habitId && l.completed_on === logDate)
    if (completed) {
      if (index === -1) {
        logs.push({
          id: crypto.randomUUID(),
          habit_id: habitId,
          user_id: 'demo-user-id',
          completed_on: logDate,
          note: null,
          created_at: new Date().toISOString(),
        } as HabitLogRow)
      } else {
        logs[index] = { ...logs[index], completed_on: logDate }
      }
    } else if (index !== -1) {
      logs.splice(index, 1)
    }
    setLocalHabitLogs(logs)
    return
  }

  if (completed) {
    const upsertData: HabitLogInsert = { habit_id: habitId, user_id: requireUserId(), completed_on: logDate }
    const { error } = await (supabase.from('habit_logs') as any)
      .upsert(upsertData, { onConflict: 'habit_id,completed_on' })
    if (error) throw new Error(error.message)
  } else {
    const { error } = await (supabase.from('habit_logs') as any).delete().eq('habit_id', habitId).eq('completed_on', logDate)
    if (error) throw new Error(error.message)
  }
}

// --- Focus Sessions ---

export async function fetchFocusMinutesLast7Days(): Promise<number> {
  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
  const startDate = sevenDaysAgo.toISOString().split('T')[0]

  if (!isSupabaseConfigured) {
    const sessions = getLocalFocusSessions()
    return sessions
      .filter(s => s.started_at >= startDate && s.completed)
      .reduce((sum, s) => sum + s.duration_minutes, 0)
  }

  const { data, error } = await supabase
    .from('focus_sessions')
    .select('duration_minutes')
    .gte('started_at', startDate)
    .eq('completed', true)

  if (error) throw new Error(error.message)
  return (data || []).reduce((sum, s) => sum + (s as FocusSessionRow).duration_minutes, 0)
}

export async function logFocusSession(durationMinutes: number): Promise<FocusSessionRow> {
  const startedAt = new Date().toISOString()

  if (!isSupabaseConfigured) {
    const sessions = getLocalFocusSessions()
    const newSession: FocusSessionRow = {
      id: crypto.randomUUID(),
      user_id: 'demo-user-id',
      habit_id: null,
      duration_minutes: durationMinutes,
      started_at: startedAt,
      completed: true,
    }
    setLocalFocusSessions([...sessions, newSession])
    return newSession
  }

  const insertData: FocusSessionInsert = { user_id: requireUserId(), duration_minutes: durationMinutes, started_at: startedAt, completed: true }
  const { data, error } = await (supabase.from('focus_sessions') as any)
    .insert(insertData)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data as FocusSessionRow
}

// --- Utility: Get current user ID ---
export function getCurrentUserId(): string {
  if (!isSupabaseConfigured) return 'demo-user-id'
  return currentUserId ?? 'demo-user-id'
}