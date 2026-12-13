import { useSyncExternalStore } from 'react'
import type { Op } from './problems'
import { dayKey, dayNumberFromKey } from './dates'

/** Everything the app remembers lives in one localStorage record. No account, no server. */

export type Mode = 'sprint' | 'zen' | 'survival' | 'daily' | 'trick' | 'review' | 'compare' | 'target' | 'memory' | 'slide' | 'glow' | 'sumtrail' | 'pour' | 'nim'

export interface OpStat { n: number; correct: number; totalMs: number }

export interface Session {
  mode: Mode
  /** ISO timestamp */
  at: string
  day: string
  durationMs: number
  attempted: number
  correct: number
  score: number
  perOp?: Partial<Record<Op, OpStat>>
  /** Free-form detail, e.g. sprint settings, trick id, span reached */
  tag?: string
  bestCombo?: number
  /** Puzzles with an exact par: whether this solve matched it, unaided. */
  par?: boolean
  /** Stars earned on a board (Pour). */
  stars?: number
  /** The player correctly called the board impossible. */
  proved?: boolean
  /** The player had help (Nim's coach). Unknown on sessions saved before it was recorded. */
  helped?: boolean
}

export interface Card {
  text: string
  answer: number
  op: string
  /** Leitner box 1..5. Higher box = known better = shown less often. */
  box: number
  /** Day number when it is next due. */
  due: number
  lapses: number
}

export interface Data {
  version: 1
  sessions: Session[]
  levels: Partial<Record<Op, number>>
  cards: Record<string, Card>
  best: Record<string, number>
  /** Keys of `best` where a smaller number is the record (moves, time). Sync needs the direction to merge two records. */
  lowBest: Record<string, true>
  daily: Record<string, number>
  dailyGoal: number
  /** Game layer */
  xp: number
  gems: number
  /** badge id → day earned */
  badges: Record<string, string>
  /** Streak freezes owned; each one covers a missed day automatically. */
  freezes: number
  frozenDays: string[]
  /** Days on which the daily-goal chest was opened. */
  chests: string[]
  sound: boolean
}

const KEY = 'mathme:v1'
/** How many sessions this device keeps. The cloud backup keeps them all. */
export const MAX_SESSIONS = 1000

export const empty = (): Data => ({
  version: 1, sessions: [], levels: {}, cards: {}, best: {}, lowBest: {}, daily: {}, dailyGoal: 3,
  xp: 0, gems: 0, badges: {}, freezes: 0, frozenDays: [], chests: [], sound: true,
})

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    return { ...empty(), ...JSON.parse(raw) }
  } catch {
    return empty()
  }
}

let data: Data = typeof localStorage === 'undefined' ? empty() : load()
const listeners = new Set<() => void>()

export function getData(): Data { return data }

export function update(fn: (d: Data) => Data | void) {
  const copy: Data = structuredClone(data)
  data = fn(copy) ?? copy
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* storage full or disabled: keep in memory */ }
  listeners.forEach(l => l())
}

/** Runs `fn` after every change to the saved data. Returns an unsubscribe function. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function useData(): Data {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    () => data,
  )
}

export function recordSession(s: Omit<Session, 'at' | 'day'>) {
  update(d => {
    d.sessions.push({ ...s, at: new Date().toISOString(), day: dayKey() })
    if (d.sessions.length > MAX_SESSIONS) d.sessions = d.sessions.slice(-MAX_SESSIONS)
  })
}

const keyOfDayNumber = (dn: number) => new Date(dn * 86400000).toISOString().slice(0, 10)

/**
 * Spend streak freezes on days missed since the last day played, so a streak
 * survives a day off. Runs when the app opens. Returns how many were used.
 */
let usedOnOpen = 0
/** How many freezes were spent when the app opened (Home mentions it). */
export const freezesUsedOnOpen = () => usedOnOpen

export function applyFreezes(today = dayKey()): number {
  const d = data
  const covered = new Set([...d.sessions.map(s => s.day), ...d.frozenDays])
  if (!covered.size || d.freezes <= 0) return 0
  const last = Math.max(...[...covered].map(dayNumberFromKey))
  const yesterday = dayNumberFromKey(today) - 1
  const missing: string[] = []
  for (let n = last + 1; n <= yesterday; n++) missing.push(keyOfDayNumber(n))
  if (!missing.length || missing.length > d.freezes) return 0 // not enough to bridge the gap: keep them
  update(dd => { dd.freezes -= missing.length; dd.frozenDays.push(...missing) })
  usedOnOpen = missing.length
  return missing.length
}

/** Records a best score; returns true if it is a new record. */
export function setBest(key: string, value: number, lowerIsBetter = false): boolean {
  const prev = data.best[key]
  const better = prev === undefined || (lowerIsBetter ? value < prev : value > prev)
  if (better) update(d => { d.best[key] = value; if (lowerIsBetter) d.lowBest[key] = true })
  return better
}

export function resetAll() { update(() => empty()) }

export function exportData(): string { return JSON.stringify(data, null, 2) }

export function importData(json: string) {
  const parsed = JSON.parse(json)
  if (parsed?.version !== 1) throw new Error('Not a MathMe backup')
  update(() => ({ ...empty(), ...parsed }))
}

/** Consecutive days (ending today or yesterday) with at least one session. */
export function streak(sessions: Session[], today = dayKey(), frozenDays: string[] = data.frozenDays): number {
  const days = new Set([...sessions.map(s => s.day), ...frozenDays])
  let n = dayNumberFromKey(today)
  if (!sessions.some(s => s.day === today)) n -= 1 // today not played yet: streak still alive from yesterday
  let count = 0
  while (days.has(keyOfDayNumber(n))) { count++; n-- }
  return count
}
