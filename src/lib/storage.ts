import { useSyncExternalStore } from 'react'
import type { Op } from './problems'
import { dayKey, dayNumberFromKey } from './dates'

/** Everything the app remembers lives in one localStorage record. No account, no server. */

export type Mode = 'sprint' | 'zen' | 'daily' | 'trick' | 'review' | 'compare' | 'target' | 'memory'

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
  daily: Record<string, number>
  dailyGoal: number
}

const KEY = 'mathme:v1'
const MAX_SESSIONS = 1000

const empty = (): Data => ({ version: 1, sessions: [], levels: {}, cards: {}, best: {}, daily: {}, dailyGoal: 3 })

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

/** Records a best score; returns true if it is a new record. */
export function setBest(key: string, value: number, lowerIsBetter = false): boolean {
  const prev = data.best[key]
  const better = prev === undefined || (lowerIsBetter ? value < prev : value > prev)
  if (better) update(d => { d.best[key] = value })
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
export function streak(sessions: Session[], today = dayKey()): number {
  const days = new Set(sessions.map(s => s.day))
  let n = dayNumberFromKey(today)
  if (!days.has(today)) n -= 1 // today not played yet: streak still alive from yesterday
  let count = 0
  const keyOf = (dn: number) => new Date(dn * 86400000).toISOString().slice(0, 10)
  while (days.has(keyOf(n))) { count++; n-- }
  return count
}
