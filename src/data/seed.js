export const dateKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
export const monthKey = dateKey().slice(0,7)
export function daysInMonth(month) {
  const [year,m]=month.split('-').map(Number)
  return new Date(year,m,0).getDate()
}
export function seedData() {
  return blankData()
}
export function blankData() {
  return {
    version: 1,
    mode: 'blank',
    habits: [],
    edits: {},
    focus: [],
    books: [],
    sessions: [],
    logs: [],
    principles: [],
    goals: [],
    wins: [],
    wellness: {},
    schedule: {},
    settings: { theme: 'OBSIDIAN', telemetry: true, animations: true, sounds: false, compact: false, grid: 60, glow: 55, cadence: 30, focusMinutes: 25, readingGoalMinutes: 60 },
  }
}
export const storageKey = 'archive_chronos_v2'
export function loadData(storage=globalThis.localStorage) {
  try {
    const data=JSON.parse(storage.getItem(storageKey))
    if(data?.version===1 && Array.isArray(data.habits) && data.settings) {
      data.habits=data.habits.map((habit,index)=>({
        ...habit,
        category:habit.category||'custom',
        targetDaysPerWeek:Math.min(7,Math.max(1,Number(habit.targetDaysPerWeek)||7)),
        color:habit.color||['#4ecdc4','#e5a93c','#62d39b','#7a9cff','#ff5d73'][index%5],
        createdAt:habit.createdAt||dateKey()
      }))
      return data
    }
  } catch {}
  return blankData()
}
