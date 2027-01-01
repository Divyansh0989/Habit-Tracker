import type { BlockCategory, NewTimeBlock } from '../hooks/useBurdenModules'

export interface ParsedCommands {
  blocks: NewTimeBlock[]
  sleepHours?: number
  waterDelta?: number
  readingPages?: number
  notes: string[]
}

const DAY_MAP: Record<string, number> = {
  mon: 0, monday: 0,
  tue: 1, tues: 1, tuesday: 1,
  wed: 2, weds: 2, wednesday: 2,
  thu: 3, thur: 3, thurs: 3, thursday: 3,
  fri: 4, friday: 4,
  sat: 5, saturday: 5,
  sun: 6, sunday: 6,
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function todayMonIndex(): number {
  const jsDay = new Date().getDay() // 0=Sun..6=Sat
  return (jsDay + 6) % 7
}

function classifyCategory(text: string): BlockCategory {
  const lower = text.toLowerCase()
  if (/\b(gym|workout|run|running|train|training|leg|legs|push|pull|cardio|lift|squat|sprint)\b/.test(lower)) {
    return 'body'
  }
  if (/\b(sleep|nap|rest|walk|meditate|meditation|read|reading|recovery|stretch|yoga|stillness)\b/.test(lower)) {
    return 'recovery'
  }
  if (/\b(code|coding|study|deep work|build|write|writing|project|design|dev|ship|debug|work|review)\b/.test(lower)) {
    return 'work'
  }
  return 'burden'
}

function to24Hour(hour: number, minutes: number, meridiem?: string): number {
  let h = hour
  if (meridiem) {
    const m = meridiem.toLowerCase()
    if (m === 'pm' && h < 12) h += 12
    if (m === 'am' && h === 12) h = 0
  }
  return h + minutes / 60
}

const LEADING_FILLERS =
  /^(?:maybe|perhaps|probably|uh+|um+|like|well|so|then|also|next|after\s+that|after|later|please|just|actually|basically|i\s+think|i\s+guess|i\s+would\s+like\s+to|i['’]d\s+like\s+to|i\s+want\s+to|i\s+wanna|i\s+need\s+to|i\s+gotta|gotta|i\s+have\s+to|have\s+to|going\s+to|gonna|plan\s+to|need\s+to|at|around|about|by|for|on|in)\b[\s,.;:-]*/i

const TRAILING_FILLERS =
  /[\s,.;:-]*\b(?:ig|tbh|idk|maybe|perhaps|probably|pls|please|lol|fr|uh+|um+|at\s+the|at|the|around|about|by|for|on|in)$/i

export function cleanTaskTitle(raw: string): string {
  let s = raw
    .replace(/[,.;:!?]+/g, ' ')
    .replace(/[-–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  for (let i = 0; i < 10; i++) {
    const prev = s
    s = s.replace(LEADING_FILLERS, '').replace(TRAILING_FILLERS, '').trim()
    if (s === prev) break
  }

  return capitalize(s)
}

function capitalize(str: string): string {
  const trimmed = str.replace(/\s+/g, ' ').trim()
  if (!trimmed) return 'Focus Block'
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function formatParsedBlockSummary(block: NewTimeBlock): string {
  const h = Math.floor(block.start_hour)
  const m = Math.round((block.start_hour - h) * 60)
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  const day = DAY_SHORT[block.day_of_week] ?? 'Today'
  return `${block.title} · ${day} ${hhmm} · ${block.duration_hours}h`
}

/**
 * Parses a natural-language sentence like:
 * "gym 2 am, deep work 9am-11am tomorrow, slept 7.5 hours, drank 2 glasses"
 * into concrete time blocks and daily log updates.
 */
export function normalizeSpokenText(input: string): string {
  const wordNums: Record<string, string> = {
    one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
    seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  }
  let s = input
    .replace(/\ba\.?\s*m\.?\b/gi, 'am')
    .replace(/\bp\.?\s*m\.?\b/gi, 'pm')
    .replace(/\bo['’]?\s*clock\b/gi, ':00')
    .replace(/\bnoon\b/gi, '12pm')
    .replace(/\bmidnight\b/gi, '12am')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(am|pm|:00|in the morning|in the afternoon|in the evening|at night|tonight)\b/gi, (_m, w: string, suf: string) => `${wordNums[w.toLowerCase()] ?? w} ${suf}`)
    .replace(/\b(\d{1,2}(?::\d{2})?)\s+in the morning\b/gi, '$1am')
    .replace(/\b(\d{1,2}(?::\d{2})?)\s+in the afternoon\b/gi, '$1pm')
    .replace(/\b(\d{1,2}(?::\d{2})?)\s+(?:in the evening|at night|tonight)\b/gi, '$1pm')
  return s
}

export function parseNaturalCommand(input: string): ParsedCommands {
  const result: ParsedCommands = { blocks: [], notes: [] }
  const normalized = normalizeSpokenText(input)
  const clauses = normalized
    .split(/[,;\n.]+|\s+and\s+/i)
    .map(c => c.trim())
    .filter(Boolean)

  for (const rawClause of clauses) {
    const lower = rawClause.toLowerCase()

    // 1. Sleep log: "slept 7.5 hours" / "sleep 6h"
    const sleepMatch = lower.match(/\b(?:slept|sleep)\s+(\d{1,2}(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/)
    if (sleepMatch) {
      const hours = Math.max(0, Math.min(12, Math.round(Number(sleepMatch[1]) * 2) / 2))
      result.sleepHours = hours
      result.notes.push(`Sleep logged: ${hours}h`)
      continue
    }

    // 2. Water log: "drank 2 glasses" / "water 3"
    const waterMatch = lower.match(/\b(?:drank|water|drink)\s+(\d{1,2})\s*(?:glass|glasses|cup|cups|x)?\b/)
    if (waterMatch) {
      const count = Math.max(1, Math.min(8, Number(waterMatch[1])))
      result.waterDelta = (result.waterDelta ?? 0) + count
      result.notes.push(`Water +${count}`)
      continue
    }

    // 3. Reading pages: "read 20 pages"
    const readMatch = lower.match(/\bread\s+(\d{1,3})\s*(?:page|pages|p)\b/)
    if (readMatch) {
      result.readingPages = (result.readingPages ?? 0) + Number(readMatch[1])
      result.notes.push(`Reading +${readMatch[1]} pages`)
      continue
    }

    // 4. Time block: detect range "9am-11am" or single time "2 am" / "14:00" / "4:30pm"
    const rangeMatch = rawClause.match(
      /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|to|–)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i,
    )
    const singleMatch = !rangeMatch
      ? rawClause.match(/\b(?:at\s+(?:the\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(?:at\s+(?:the\s+)?)?([01]?\d|2[0-3]):(\d{2})\b|\b(?:at\s+(?:the\s+)?)?([01]\d|2[0-3])([0-5]\d)\b/i)
      : null

    if (!rangeMatch && !singleMatch) continue

    let startHour = 9
    let duration = 1
    let stripped = rawClause

    if (rangeMatch) {
      const h1 = Number(rangeMatch[1])
      const m1 = Number(rangeMatch[2] || 0)
      const mer1 = rangeMatch[3] || rangeMatch[6]
      const h2 = Number(rangeMatch[4])
      const m2 = Number(rangeMatch[5] || 0)
      const mer2 = rangeMatch[6] || rangeMatch[3]
      startHour = to24Hour(h1, m1, mer1)
      const endHour = to24Hour(h2, m2, mer2)
      duration = endHour > startHour ? Math.max(0.5, Math.min(4, Math.round((endHour - startHour) * 2) / 2)) : 1
      stripped = stripped.replace(rangeMatch[0], ' ')
    } else if (singleMatch) {
      if (singleMatch[1] !== undefined) {
        startHour = to24Hour(Number(singleMatch[1]), Number(singleMatch[2] || 0), singleMatch[3])
      } else if (singleMatch[4] !== undefined) {
        startHour = to24Hour(Number(singleMatch[4]), Number(singleMatch[5] || 0))
      } else {
        startHour = to24Hour(Number(singleMatch[6]), Number(singleMatch[7] || 0))
      }
      stripped = stripped.replace(singleMatch[0], ' ')
    }

    // Optional explicit duration: "for 2 hours" / "for 90m"
    const durMatch = stripped.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins)\b/i)
    if (durMatch) {
      const val = Number(durMatch[1])
      duration = /^m/i.test(durMatch[2]) ? val / 60 : val
      duration = Math.max(0.5, Math.min(4, Math.round(duration * 2) / 2))
      stripped = stripped.replace(durMatch[0], ' ')
    }

    // Detect day
    let dayOfWeek = todayMonIndex()
    if (/\btomorrow\b/i.test(stripped)) {
      dayOfWeek = (todayMonIndex() + 1) % 7
      stripped = stripped.replace(/\btomorrow\b/gi, ' ')
    } else if (/\btoday\b/i.test(stripped)) {
      stripped = stripped.replace(/\btoday\b/gi, ' ')
    } else {
      for (const [token, idx] of Object.entries(DAY_MAP)) {
        const rx = new RegExp(`\\b${token}\\b`, 'i')
        if (rx.test(stripped)) {
          dayOfWeek = idx
          stripped = stripped.replace(rx, ' ')
          break
        }
      }
    }

    // Clamp grid range 05:00..23:00
    if (startHour < 5) {
      result.notes.push(`Note: ${Math.floor(startHour)}:00 is before 05:00 — clamped to 05:00.`)
      startHour = 5
    } else if (startHour > 23) {
      startHour = 23
    }
    startHour = Math.round(startHour * 2) / 2

    const cleanedTitle = cleanTaskTitle(stripped)
    const category = classifyCategory(cleanedTitle)

    result.blocks.push({
      title: cleanedTitle,
      day_of_week: dayOfWeek,
      start_hour: startHour,
      duration_hours: duration,
      category,
    })
  }

  return result
}

export interface FallbackParseResult extends ParsedCommands {
  provider: string
  summary?: string
  damageReport?: string
}

/**
 * Calls POST /api/parse-dump (Groq -> Gemini -> OpenRouter) and seamlessly
 * falls back to the local regex parser if offline, unconfigured, or all busy.
 */
export async function parseWithFallback(text: string): Promise<FallbackParseResult> {
  try {
    const res = await fetch('/api/parse-dump', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, todayIso: new Date().toISOString() }),
    })
    if (res.ok) {
      const data = await res.json()
      if (data && data.fallback) {
        console.warn('[parse-dump] Using local parser fallback:', data.reason || data.summary)
      }
      if (data && !data.fallback && Array.isArray(data.time_blocks)) {
        const blocks: NewTimeBlock[] = data.time_blocks
          .filter((b: unknown): b is Record<string, unknown> => !!b && typeof b === 'object')
          .map((b: Record<string, unknown>) => ({
            title: String(b.title || 'Focus Block').slice(0, 90),
            day_of_week: Math.max(0, Math.min(6, Math.round(Number(b.day_of_week) || todayMonIndex()))),
            start_hour: Math.max(5, Math.min(23, Number(b.start_hour) || 9)),
            duration_hours: Math.max(0.5, Math.min(4, Number(b.duration_hours) || 1)),
            category:
              b.category === 'work' || b.category === 'body' || b.category === 'recovery' || b.category === 'burden'
                ? b.category
                : 'work',
          }))
        const log = (data.daily_log && typeof data.daily_log === 'object' ? data.daily_log : {}) as Record<string, unknown>
        return {
          provider: String(data.provider || 'AI'),
          summary: typeof data.summary === 'string' ? data.summary : undefined,
          blocks,
          sleepHours: typeof log.sleep_hours === 'number' ? Math.max(0, Math.min(12, log.sleep_hours)) : undefined,
          waterDelta: typeof log.water_delta === 'number' && log.water_delta > 0 ? Math.round(log.water_delta) : undefined,
          readingPages: typeof log.reading_delta === 'number' && log.reading_delta > 0 ? Math.round(log.reading_delta) : undefined,
          damageReport: typeof log.damage_report === 'string' && log.damage_report.trim() ? log.damage_report.trim() : undefined,
          notes: [],
        }
      }
    } else {
      console.warn(`[parse-dump] Endpoint returned HTTP ${res.status}; using local parser fallback.`)
    }
  } catch (err) {
    console.warn('[parse-dump] Request failed; using local parser fallback:', err)
  }
  const local = parseNaturalCommand(text)
  return { ...local, provider: 'Local parser' }
}
