import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import type { Database } from '../lib/supabase'
import { dateKey } from '../data/seed'

export type DailyLogRow = Database['public']['Tables']['daily_logs']['Row']
export type QuitStreakRow = Database['public']['Tables']['quit_streaks']['Row']
export type LifeWheelRow = Database['public']['Tables']['life_wheel']['Row']
export type FocusNodeRow = Database['public']['Tables']['focus_nodes']['Row']
export type TimeBlockRow = Database['public']['Tables']['time_blocks']['Row']

export type WheelAxis = 'mind' | 'body' | 'craft' | 'money' | 'discipline' | 'peace'
export type BlockCategory = 'work' | 'body' | 'recovery' | 'burden'
export type NonNegotiables = [string, string, string]

export type DailyLogEntry = Omit<DailyLogRow, 'non_negotiables'> & {
  non_negotiables: NonNegotiables
}

export type DailyLogPatch = Partial<
  Pick<DailyLogEntry, 'water_count' | 'sleep_hours' | 'non_negotiables' | 'damage_report'>
>

export type HeatLevel = 0 | 1 | 2 | 3

export interface HeatDay {
  date: string
  dayOfYear: number
  level: HeatLevel
  status: string
  water: number
  sleep: number
  filled: number
  habits: number
  journal: boolean
  hasData: boolean
}

export interface NewTimeBlock {
  title: string
  day_of_week: number
  start_hour: number
  duration_hours: number
  category: BlockCategory
}

export const FOCUS_PILLARS = ['Physique', 'Craft / Code', 'Discipline', 'Reading', 'Stillness'] as const
export const MIN_SCHEDULE_HOUR = 5
export const MAX_SCHEDULE_HOUR = 24

const CACHE_PREFIX = 'burden_modules_v1'
const HABIT_LOGS_FALLBACK_KEY = 'chronos_habit_logs_v1'
const DAILY_DEBOUNCE_MS = 550
const WHEEL_DEBOUNCE_MS = 350

type RemoteResult = { error: { message?: string } | null }

interface CacheShape {
  dailyLogs: Record<string, DailyLogEntry>
  quitStreaks: QuitStreakRow[]
  wheel: LifeWheelRow
  focusNodes: FocusNodeRow[]
  timeBlocks: TimeBlockRow[]
  habitCounts: Record<string, number>
}

function makeLocalId(prefix: string): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `local-${prefix}-${random}`
}

function errorMessage(err: unknown): string {
  if (!err) return 'UNKNOWN ERROR'
  if (typeof err === 'string') return err
  if (typeof err === 'object' && 'message' in err) {
    return String((err as { message?: unknown }).message ?? 'UNKNOWN ERROR')
  }
  return 'UNKNOWN ERROR'
}

export function clampScheduleStart(startHour: number, durationHours: number): number {
  const maxStart = Math.max(MIN_SCHEDULE_HOUR, MAX_SCHEDULE_HOUR - durationHours)
  const rounded = Math.round(startHour * 2) / 2
  return Math.min(maxStart, Math.max(MIN_SCHEDULE_HOUR, rounded))
}

export function normalizePriorities(value: unknown): NonNegotiables {
  const list = Array.isArray(value) ? value : []
  return [0, 1, 2].map(i => (typeof list[i] === 'string' ? (list[i] as string) : '')) as NonNegotiables
}

function normalizeDailyEntry(raw: Partial<DailyLogEntry>, userId: string): DailyLogEntry {
  const now = new Date().toISOString()
  const logDate = typeof raw.log_date === 'string' ? raw.log_date : dateKey()
  return {
    id: typeof raw.id === 'string' ? raw.id : `local-daily-${logDate}`,
    user_id: typeof raw.user_id === 'string' ? raw.user_id : userId,
    log_date: logDate,
    water_count: Math.max(0, Math.min(8, Math.round(Number(raw.water_count) || 0))),
    sleep_hours: Math.max(0, Math.min(12, Number(raw.sleep_hours ?? 7))),
    non_negotiables: normalizePriorities(raw.non_negotiables),
    damage_report: typeof raw.damage_report === 'string' ? raw.damage_report : '',
    created_at: typeof raw.created_at === 'string' ? raw.created_at : now,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : now,
  }
}

export function makeDefaultDaily(userId: string, logDate: string): DailyLogEntry {
  const now = new Date().toISOString()
  return {
    id: `local-daily-${logDate}`,
    user_id: userId,
    log_date: logDate,
    water_count: 0,
    sleep_hours: 7,
    non_negotiables: ['', '', ''],
    damage_report: '',
    created_at: now,
    updated_at: now,
  }
}

function makeDefaultWheel(userId: string | null): LifeWheelRow {
  const now = new Date().toISOString()
  return {
    id: 'local-wheel',
    user_id: userId ?? 'demo-user-id',
    mind: 5,
    body: 5,
    craft: 5,
    money: 5,
    discipline: 5,
    peace: 5,
    created_at: now,
    updated_at: now,
  }
}

function makeDefaultPillars(userId: string): FocusNodeRow[] {
  const now = new Date().toISOString()
  return FOCUS_PILLARS.map((label, index) => ({
    id: `local-pillar-${index}`,
    user_id: userId,
    parent_id: null,
    label,
    completed: false,
    position: index,
    created_at: now,
  }))
}

function cacheKey(userId: string): string {
  return `${CACHE_PREFIX}:${userId}`
}

function readCache(userId: string): Partial<CacheShape> | null {
  try {
    const raw = globalThis.localStorage?.getItem(cacheKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CacheShape>
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function hydrateCache(cached: Partial<CacheShape> | null, userId: string): CacheShape {
  const daily: Record<string, DailyLogEntry> = {}
  if (cached?.dailyLogs && typeof cached.dailyLogs === 'object') {
    for (const [key, value] of Object.entries(cached.dailyLogs)) {
      if (value && typeof value === 'object') daily[key] = normalizeDailyEntry(value, userId)
    }
  }

  const quitStreaks = Array.isArray(cached?.quitStreaks)
    ? cached.quitStreaks.filter(Boolean).map(row => ({
        ...(row as QuitStreakRow),
        slip_count: Math.max(0, Math.round(Number((row as QuitStreakRow).slip_count) || 0)),
      }))
    : []

  const wheel = cached?.wheel ? { ...makeDefaultWheel(userId), ...cached.wheel, user_id: userId } : makeDefaultWheel(userId)

  const cachedFocus = Array.isArray(cached?.focusNodes) ? cached.focusNodes.filter(Boolean) : []
  const focusNodes = cachedFocus.some(node => (node as FocusNodeRow).parent_id === null)
    ? cachedFocus
    : makeDefaultPillars(userId)

  const timeBlocks = Array.isArray(cached?.timeBlocks)
    ? cached.timeBlocks
        .filter(Boolean)
        .map(block => ({ ...(block as TimeBlockRow), user_id: userId }))
    : []

  const habitCounts = cached?.habitCounts && typeof cached.habitCounts === 'object' ? cached.habitCounts : {}

  return {
    dailyLogs: daily,
    quitStreaks,
    wheel,
    focusNodes,
    timeBlocks,
    habitCounts,
  }
}

function readLocalHabitCounts(): Record<string, number> {
  const counts: Record<string, number> = {}
  try {
    const raw = globalThis.localStorage?.getItem(HABIT_LOGS_FALLBACK_KEY)
    if (!raw) return counts
    const rows = JSON.parse(raw)
    if (!Array.isArray(rows)) return counts
    for (const row of rows) {
      const day = row?.completed_on
      if (typeof day === 'string' && day) counts[day] = (counts[day] ?? 0) + 1
    }
  } catch {
    // Ignore a corrupt/missing local habit log cache.
  }
  return counts
}

function countHabitRows(rows: Array<{ completed_on?: string | null }>): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    if (row.completed_on) counts[row.completed_on] = (counts[row.completed_on] ?? 0) + 1
  }
  return counts
}

export function useBurdenModules() {
  const { user, isDemoMode } = useAuth()
  const userId = user?.id ?? null
  const today = useMemo(() => dateKey(), [])
  const year = Number(today.slice(0, 4))
  const yearStart = `${year}-01-01`
  const yearEnd = `${year}-12-31`
  const remoteEnabled = isSupabaseConfigured && !isDemoMode && Boolean(userId)

  const [loading, setLoading] = useState(true)
  const [syncError, setSyncError] = useState<string | null>(null)

  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLogEntry>>({})
  const [quitStreaks, setQuitStreaks] = useState<QuitStreakRow[]>([])
  const [wheel, setWheel] = useState<LifeWheelRow>(() => makeDefaultWheel(userId))
  const [focusNodes, setFocusNodes] = useState<FocusNodeRow[]>([])
  const [timeBlocks, setTimeBlocks] = useState<TimeBlockRow[]>([])
  const [habitCounts, setHabitCounts] = useState<Record<string, number>>({})

  const dailyRef = useRef<Record<string, DailyLogEntry>>({})
  const streaksRef = useRef<QuitStreakRow[]>([])
  const wheelRef = useRef<LifeWheelRow>(wheel)
  const focusRef = useRef<FocusNodeRow[]>([])
  const blocksRef = useRef<TimeBlockRow[]>([])

  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const pendingWrites = useRef<Record<string, () => void>>({})

  const runRemote = useCallback(
    (prefix: string, thunk: () => PromiseLike<RemoteResult>) => {
      if (!remoteEnabled || !userId) return
      Promise.resolve()
        .then(thunk)
        .then(result => {
          if (result?.error) {
            setSyncError(`${prefix} — ${result.error.message ?? 'SUPABASE REJECTED THE WRITE'}`)
          } else {
            setSyncError(prev => (prev && prev.startsWith(prefix) ? null : prev))
          }
        })
        .catch((err: unknown) => {
          setSyncError(`${prefix} — ${errorMessage(err)}`)
        })
    },
    [remoteEnabled, userId],
  )

  const schedule = useCallback((key: string, run: () => void, delay: number) => {
    if (timers.current[key]) clearTimeout(timers.current[key])
    pendingWrites.current[key] = run
    timers.current[key] = setTimeout(() => {
      delete timers.current[key]
      const pending = pendingWrites.current[key]
      delete pendingWrites.current[key]
      pending?.()
    }, delay)
  }, [])

  // Flush pending debounced writes when the screen unmounts so nothing is lost
  // when switching tabs right after typing.
  useEffect(
    () => () => {
      Object.values(timers.current).forEach(clearTimeout)
      timers.current = {}
      const pending = Object.values(pendingWrites.current)
      pendingWrites.current = {}
      pending.forEach(run => {
        try {
          run()
        } catch {
          // The next mount will fall back to the local cache.
        }
      })
    },
    [],
  )

  const applySnapshot = useCallback(
    (snapshot: CacheShape) => {
      dailyRef.current = snapshot.dailyLogs
      streaksRef.current = snapshot.quitStreaks
      wheelRef.current = snapshot.wheel
      focusRef.current = snapshot.focusNodes
      blocksRef.current = snapshot.timeBlocks

      setDailyLogs(snapshot.dailyLogs)
      setQuitStreaks(snapshot.quitStreaks)
      setWheel(snapshot.wheel)
      setFocusNodes(snapshot.focusNodes)
      setTimeBlocks(snapshot.timeBlocks)
      setHabitCounts(snapshot.habitCounts)
    },
    [],
  )

  useEffect(() => {
    if (!userId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setSyncError(null)

    const cached = readCache(userId)

    if (!remoteEnabled) {
      const snapshot = hydrateCache(cached, userId)
      const localHabitCounts = readLocalHabitCounts()
      snapshot.habitCounts = { ...snapshot.habitCounts, ...localHabitCounts }
      if (!cancelled) {
        applySnapshot(snapshot)
        setLoading(false)
      }
      return () => {
        cancelled = true
      }
    }

    const loadRemote = async () => {
      try {
        const [dailyRes, streaksRes, wheelRes, focusRes, blocksRes, habitRes] = await Promise.all([
          supabase.from('daily_logs').select('*').eq('user_id', userId).gte('log_date', yearStart).lte('log_date', yearEnd),
          supabase.from('quit_streaks').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
          supabase.from('life_wheel').select('*').eq('user_id', userId).maybeSingle(),
          supabase
            .from('focus_nodes')
            .select('*')
            .eq('user_id', userId)
            .order('position', { ascending: true })
            .order('created_at', { ascending: true }),
          supabase
            .from('time_blocks')
            .select('*')
            .eq('user_id', userId)
            .order('day_of_week', { ascending: true })
            .order('start_hour', { ascending: true }),
          supabase.from('habit_logs').select('completed_on').eq('user_id', userId).gte('completed_on', yearStart).lte('completed_on', yearEnd),
        ])

        const firstError = [dailyRes.error, streaksRes.error, wheelRes.error, focusRes.error, blocksRes.error, habitRes.error].find(Boolean)
        if (firstError) throw firstError

        const daily: Record<string, DailyLogEntry> = {}
        for (const row of (dailyRes.data ?? []) as DailyLogRow[]) {
          const entry = normalizeDailyEntry(row as Partial<DailyLogEntry>, userId)
          daily[entry.log_date] = entry
        }

        let focusRows = ((focusRes.data ?? []) as FocusNodeRow[]).slice()
        if (!focusRows.some(node => node.parent_id === null)) {
          const seeds = FOCUS_PILLARS.map((label, index) => ({
            user_id: userId,
            parent_id: null,
            label,
            completed: false,
            position: index,
          }))
          const seededRes = await supabase.from('focus_nodes').insert(seeds).select('*')
          if (seededRes.error) throw seededRes.error
          focusRows = [...focusRows, ...((seededRes.data ?? []) as FocusNodeRow[])]
        }

        const snapshot: CacheShape = {
          dailyLogs: daily,
          quitStreaks: ((streaksRes.data ?? []) as QuitStreakRow[]).slice(),
          wheel: wheelRes.data
            ? { ...makeDefaultWheel(userId), ...(wheelRes.data as LifeWheelRow), user_id: userId }
            : makeDefaultWheel(userId),
          focusNodes: focusRows,
          timeBlocks: ((blocksRes.data ?? []) as TimeBlockRow[]).slice(),
          habitCounts: countHabitRows((habitRes.data ?? []) as Array<{ completed_on?: string | null }>),
        }

        if (cancelled) return
        applySnapshot(snapshot)
        setLoading(false)
      } catch (err) {
        if (cancelled) return
        setSyncError(`SUPABASE SYNC UNAVAILABLE — ${errorMessage(err)}. USING LOCAL CACHE.`)
        const snapshot = hydrateCache(cached, userId)
        snapshot.habitCounts = { ...snapshot.habitCounts, ...readLocalHabitCounts() }
        applySnapshot(snapshot)
        setLoading(false)
      }
    }

    void loadRemote()
    return () => {
      cancelled = true
    }
  }, [userId, remoteEnabled, year, yearStart, yearEnd, applySnapshot])

  // Mirror every change into localStorage so the modules stay usable when the
  // Supabase tables are missing or the network drops.
  useEffect(() => {
    if (!userId || loading) return
    const snapshot: CacheShape = {
      dailyLogs,
      quitStreaks,
      wheel,
      focusNodes,
      timeBlocks,
      habitCounts,
    }
    try {
      globalThis.localStorage?.setItem(cacheKey(userId), JSON.stringify(snapshot))
    } catch {
      // Storage can be unavailable in private mode; Supabase remains the source of truth.
    }
  }, [userId, loading, dailyLogs, quitStreaks, wheel, focusNodes, timeBlocks, habitCounts])

  const todayLog = useMemo<DailyLogEntry>(
    () => dailyLogs[today] ?? makeDefaultDaily(userId ?? 'demo-user-id', today),
    [dailyLogs, today, userId],
  )

  // ---------------------------------------------------------------- Daily Log
  const updateTodayLog = useCallback(
    (patch: DailyLogPatch) => {
      if (!userId) return
      const base = dailyRef.current[today] ?? makeDefaultDaily(userId, today)
      const merged: DailyLogEntry = {
        ...base,
        ...patch,
        water_count: Math.max(0, Math.min(8, Math.round(patch.water_count ?? base.water_count))),
        sleep_hours: Math.max(0, Math.min(12, Math.round((patch.sleep_hours ?? base.sleep_hours) * 2) / 2)),
        non_negotiables: normalizePriorities(patch.non_negotiables ?? base.non_negotiables),
        updated_at: new Date().toISOString(),
      }
      const next = { ...dailyRef.current, [today]: merged }
      dailyRef.current = next
      setDailyLogs(next)

      if (remoteEnabled) {
        schedule(
          'daily_log',
          () =>
            runRemote('DAILY LOG NOT SAVED', () =>
              supabase.from('daily_logs').upsert(
                {
                  user_id: userId,
                  log_date: merged.log_date,
                  water_count: merged.water_count,
                  sleep_hours: merged.sleep_hours,
                  non_negotiables: merged.non_negotiables,
                  damage_report: merged.damage_report,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id,log_date' },
              ),
            ),
          DAILY_DEBOUNCE_MS,
        )
      }
    },
    [today, userId, remoteEnabled, schedule, runRemote],
  )

  // -------------------------------------------------------------- Quit Streaks
  const addQuitStreak = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 80)
      if (!clean || !userId) return
      const now = new Date().toISOString()
      const tempId = makeLocalId('streak')
      const row: QuitStreakRow = {
        id: tempId,
        user_id: userId,
        name: clean,
        slip_count: 0,
        last_reset_at: now,
        created_at: now,
      }
      const next = [...streaksRef.current, row]
      streaksRef.current = next
      setQuitStreaks(next)

      if (remoteEnabled) {
        runRemote('STREAK NOT SAVED', async () => {
          const { data, error } = await supabase
            .from('quit_streaks')
            .insert({ user_id: userId, name: clean, last_reset_at: now })
            .select('*')
            .single()
          if (error) return { error }
          if (data) {
            const saved = data as QuitStreakRow
            const replaced = streaksRef.current.map(item => (item.id === tempId ? saved : item))
            streaksRef.current = replaced
            setQuitStreaks(replaced)
          }
          return { error: null }
        })
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const deleteQuitStreak = useCallback(
    (id: string) => {
      if (!userId) return
      const next = streaksRef.current.filter(row => row.id !== id)
      streaksRef.current = next
      setQuitStreaks(next)
      if (remoteEnabled) {
        runRemote('STREAK NOT DELETED', () => supabase.from('quit_streaks').delete().eq('id', id).eq('user_id', userId))
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const slipQuitStreak = useCallback(
    (id: string) => {
      if (!userId) return
      const current = streaksRef.current.find(row => row.id === id)
      if (!current) return
      const nextRow: QuitStreakRow = {
        ...current,
        slip_count: current.slip_count + 1,
        last_reset_at: new Date().toISOString(),
      }
      const next = streaksRef.current.map(row => (row.id === id ? nextRow : row))
      streaksRef.current = next
      setQuitStreaks(next)

      if (remoteEnabled) {
        runRemote('SLIP NOT RECORDED', () =>
          supabase
            .from('quit_streaks')
            .update({ slip_count: nextRow.slip_count, last_reset_at: nextRow.last_reset_at })
            .eq('id', id)
            .eq('user_id', userId),
        )
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  // ---------------------------------------------------------------- Life Wheel
  const setWheelScore = useCallback(
    (axis: WheelAxis, value: number) => {
      if (!userId) return
      const clamped = Math.max(0, Math.min(10, Math.round(value)))
      if (wheelRef.current[axis] === clamped) return
      const next: LifeWheelRow = {
        ...wheelRef.current,
        [axis]: clamped,
        user_id: userId,
        updated_at: new Date().toISOString(),
      }
      wheelRef.current = next
      setWheel(next)

      if (remoteEnabled) {
        schedule(
          'life_wheel',
          () =>
            runRemote('LIFE WHEEL NOT SAVED', () =>
              supabase.from('life_wheel').upsert(
                {
                  user_id: userId,
                  mind: next.mind,
                  body: next.body,
                  craft: next.craft,
                  money: next.money,
                  discipline: next.discipline,
                  peace: next.peace,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id' },
              ),
            ),
          WHEEL_DEBOUNCE_MS,
        )
      }
    },
    [userId, remoteEnabled, schedule, runRemote],
  )

  // ---------------------------------------------------------------- Focus Map
  const addFocusGoal = useCallback(
    (parentId: string, label: string) => {
      const clean = label.trim().slice(0, 120)
      if (!clean || !userId) return
      const siblings = focusRef.current.filter(node => node.parent_id === parentId)
      const position = siblings.length ? Math.max(...siblings.map(node => node.position)) + 1 : 0
      const tempId = makeLocalId('goal')
      const row: FocusNodeRow = {
        id: tempId,
        user_id: userId,
        parent_id: parentId,
        label: clean,
        completed: false,
        position,
        created_at: new Date().toISOString(),
      }
      const next = [...focusRef.current, row]
      focusRef.current = next
      setFocusNodes(next)

      if (remoteEnabled) {
        runRemote('FOCUS GOAL NOT SAVED', async () => {
          const { data, error } = await supabase
            .from('focus_nodes')
            .insert({ user_id: userId, parent_id: parentId, label: clean, completed: false, position })
            .select('*')
            .single()
          if (error) return { error }
          if (data) {
            const saved = data as FocusNodeRow
            const replaced = focusRef.current.map(node => (node.id === tempId ? saved : node))
            focusRef.current = replaced
            setFocusNodes(replaced)
          }
          return { error: null }
        })
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const toggleFocusGoal = useCallback(
    (id: string) => {
      if (!userId) return
      const current = focusRef.current.find(node => node.id === id)
      if (!current) return
      const nextCompleted = !current.completed
      const next = focusRef.current.map(node => (node.id === id ? { ...node, completed: nextCompleted } : node))
      focusRef.current = next
      setFocusNodes(next)
      if (remoteEnabled) {
        runRemote('FOCUS GOAL NOT UPDATED', () =>
          supabase.from('focus_nodes').update({ completed: nextCompleted }).eq('id', id).eq('user_id', userId),
        )
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const deleteFocusGoal = useCallback(
    (id: string) => {
      if (!userId) return
      const next = focusRef.current.filter(node => node.id !== id && node.parent_id !== id)
      focusRef.current = next
      setFocusNodes(next)
      if (remoteEnabled) {
        runRemote('FOCUS GOAL NOT DELETED', () => supabase.from('focus_nodes').delete().eq('id', id).eq('user_id', userId))
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  // -------------------------------------------------------------- Time Blocks
  const createTimeBlock = useCallback(
    (input: NewTimeBlock) => {
      const clean = input.title.trim().slice(0, 90)
      if (!clean || !userId) return
      const duration = Math.max(0.5, Math.min(4, Math.round(input.duration_hours * 2) / 2))
      const start = clampScheduleStart(input.start_hour, duration)
      const day = Math.max(0, Math.min(6, Math.round(input.day_of_week)))
      const tempId = makeLocalId('block')
      const row: TimeBlockRow = {
        id: tempId,
        user_id: userId,
        title: clean,
        day_of_week: day,
        start_hour: start,
        duration_hours: duration,
        category: input.category,
        created_at: new Date().toISOString(),
      }
      const next = [...blocksRef.current, row]
      blocksRef.current = next
      setTimeBlocks(next)

      if (remoteEnabled) {
        runRemote('TIME BLOCK NOT SAVED', async () => {
          const { data, error } = await supabase
            .from('time_blocks')
            .insert({
              user_id: userId,
              title: clean,
              day_of_week: day,
              start_hour: start,
              duration_hours: duration,
              category: input.category,
            })
            .select('*')
            .single()
          if (error) return { error }
          if (data) {
            const saved = data as TimeBlockRow
            const replaced = blocksRef.current.map(block => (block.id === tempId ? saved : block))
            blocksRef.current = replaced
            setTimeBlocks(replaced)
          }
          return { error: null }
        })
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const updateTimeBlock = useCallback(
    (id: string, patch: Partial<Omit<NewTimeBlock, 'title'>> & { title?: string }) => {
      if (!userId) return
      const current = blocksRef.current.find(block => block.id === id)
      if (!current) return
      const duration = Math.max(0.5, Math.min(4, Math.round((patch.duration_hours ?? current.duration_hours) * 2) / 2))
      const day = Math.max(0, Math.min(6, Math.round(patch.day_of_week ?? current.day_of_week)))
      const start = clampScheduleStart(patch.start_hour ?? current.start_hour, duration)
      const title = (patch.title ?? current.title).trim().slice(0, 90) || current.title
      const category = patch.category ?? current.category
      const nextRow: TimeBlockRow = { ...current, title, day_of_week: day, start_hour: start, duration_hours: duration, category }
      const next = blocksRef.current.map(block => (block.id === id ? nextRow : block))
      blocksRef.current = next
      setTimeBlocks(next)

      if (remoteEnabled) {
        runRemote('TIME BLOCK NOT UPDATED', () =>
          supabase
            .from('time_blocks')
            .update({ title, day_of_week: day, start_hour: start, duration_hours: duration, category })
            .eq('id', id)
            .eq('user_id', userId),
        )
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const moveTimeBlock = useCallback(
    (id: string, dayOfWeek: number, startHour: number) => {
      if (!userId) return
      const current = blocksRef.current.find(block => block.id === id)
      if (!current) return
      const day = Math.max(0, Math.min(6, Math.round(dayOfWeek)))
      const start = clampScheduleStart(startHour, current.duration_hours)
      if (day === current.day_of_week && start === current.start_hour) return
      const nextRow: TimeBlockRow = { ...current, day_of_week: day, start_hour: start }
      const next = blocksRef.current.map(block => (block.id === id ? nextRow : block))
      blocksRef.current = next
      setTimeBlocks(next)

      if (remoteEnabled) {
        runRemote('TIME BLOCK NOT MOVED', () =>
          supabase.from('time_blocks').update({ day_of_week: day, start_hour: start }).eq('id', id).eq('user_id', userId),
        )
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  const deleteTimeBlock = useCallback(
    (id: string) => {
      if (!userId) return
      const next = blocksRef.current.filter(block => block.id !== id)
      blocksRef.current = next
      setTimeBlocks(next)
      if (remoteEnabled) {
        runRemote('TIME BLOCK NOT DELETED', () => supabase.from('time_blocks').delete().eq('id', id).eq('user_id', userId))
      }
    },
    [userId, remoteEnabled, runRemote],
  )

  // --------------------------------------------------------------- Year pixels
  const heatDays = useMemo<HeatDay[]>(() => {
    const days: HeatDay[] = []
    const start = new Date(year, 0, 1)
    const end = new Date(year, 11, 31)
    const total = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1

    for (let i = 0; i < total; i += 1) {
      const day = new Date(year, 0, 1 + i)
      const date = dateKey(day)
      const entry = dailyLogs[date]
      const habits = habitCounts[date] ?? 0
      const water = entry?.water_count ?? 0
      const sleep = entry?.sleep_hours ?? 0
      const filled = entry ? entry.non_negotiables.filter(value => value.trim().length > 0).length : 0
      const journal = Boolean(entry?.damage_report.trim())
      const hasData = Boolean(entry) || habits > 0

      let level: HeatLevel = 0
      if (hasData) {
        const waterScore = water / 8
        const sleepScore = sleep >= 7.5 ? 1 : sleep >= 6.5 ? 0.75 : sleep >= 6 ? 0.5 : sleep > 0 ? 0.2 : 0
        const priorityScore = filled / 3
        const habitScore = habits > 0 ? Math.min(1, 0.55 + habits * 0.15) : 0
        const journalScore = journal ? 1 : 0
        const score = waterScore * 0.2 + sleepScore * 0.25 + priorityScore * 0.25 + habitScore * 0.2 + journalScore * 0.1
        level = score < 0.34 ? 1 : score < 0.68 ? 2 : 3
      }

      const status = !hasData
        ? 'EMPTY / DEAD'
        : level === 1
          ? 'SHOWED UP / PARTIAL'
          : level === 2
            ? 'HELD THE LINE'
            : 'CARRIED THE WEIGHT'

      days.push({
        date,
        dayOfYear: i,
        level,
        status,
        water,
        sleep,
        filled,
        habits,
        journal,
        hasData,
      })
    }
    return days
  }, [year, dailyLogs, habitCounts])

  const focusPillars = useMemo(
    () =>
      focusNodes
        .filter(node => node.parent_id === null)
        .slice()
        .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)),
    [focusNodes],
  )

  return {
    userId,
    today,
    year,
    loading,
    syncError,
    remoteEnabled,
    // Daily Log
    todayLog,
    dailyLogs,
    updateTodayLog,
    // Quit Streaks
    quitStreaks,
    addQuitStreak,
    deleteQuitStreak,
    slipQuitStreak,
    // Life Wheel
    wheel,
    setWheelScore,
    heatDays,
    // Focus Map
    focusNodes,
    focusPillars,
    addFocusGoal,
    toggleFocusGoal,
    deleteFocusGoal,
    // Schedule
    timeBlocks,
    createTimeBlock,
    updateTimeBlock,
    moveTimeBlock,
    deleteTimeBlock,
  }
}

export type BurdenModulesApi = ReturnType<typeof useBurdenModules>
