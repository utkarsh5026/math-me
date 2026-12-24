import { useSyncExternalStore } from 'react'
import type { Op } from './problems'
import { dayKey, dayNumberFromKey } from './dates'
import type { SyncMeta } from './sync'

/** Everything the app remembers lives in one localStorage record. Players who sign in also sync it (see src/lib/sync.ts). */

export type Mode = 'sprint' | 'zen' | 'survival' | 'daily' | 'trick' | 'review' | 'compare' | 'target' | 'memory' | 'slide' | 'glow' | 'sumtrail' | 'pour' | 'nim' | 'hex' | 'cut' | 'balance' | 'dots' | 'roll' | 'pancakes' | 'robots' | 'dollar' | 'code' | 'wrap' | 'mines' | 'ladder' | 'hive' | 'fillin' | 'trace' | 'curtain' | 'pattern' | 'chime' | 'untangle' | 'pop' | 'gates' | 'checkout' | 'shop' | 'boss' | 'liars' | 'loop' | 'keys' | 'fold' | 'traffic' | 'wordsquare' | 'picheats' | 'onelie' | 'dominoes' | 'groups' | 'beat' | 'cipher' | 'gears' | 'compass' | 'deckrun' | 'chaser' | 'rule' | 'cryptic' | 'pastme' | 'achoo' | 'bridges'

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
  /** The player had help (Nim's or Balance's coach). Unknown on sessions saved before it was recorded. */
  helped?: boolean
  /** Another go at a board already finished. Left out of the daily goal, the par rate and the par badges. */
  retry?: boolean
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
  /** Puzzles the player has had a go at (a restart, a loss, a hint, time spent) without finishing one: opens their strategy card. */
  tried: Mode[]
  /** Puzzles whose How to play sheet the player has closed, so it no longer opens by itself. */
  howto: Mode[]
  /** What's new entries the player has seen (ids from src/lib/news.ts). */
  news: string[]
  /** Boss Battle's collection: the boss looks beaten so far (ids from lookId in src/lib/bossBattle.ts). */
  bossLooks: string[]
  /** Untangle's gallery: the pictures found so far (ids from src/lib/untanglePictures.ts). */
  untanglePics: string[]
  /** Digit span: whether Chunks is unlocked (see offersChunks in src/lib/memory.ts). Saved, because `sessions` forgets old runs. */
  chunks: boolean
  /** Bookkeeping for a signed-in player, kept in this record so it can never disagree with the numbers it describes. */
  sync?: SyncMeta
}

const KEY = 'mathme:v1'
const MAX_SESSIONS = 1000

export const empty = (): Data => ({
  version: 1, sessions: [], levels: {}, cards: {}, best: {}, daily: {}, dailyGoal: 3,
  xp: 0, gems: 0, badges: {}, freezes: 0, frozenDays: [], chests: [], sound: true, tried: [], howto: [], news: [], bossLooks: [], untanglePics: [], chunks: false,
})

function readRaw(): string | null { try { return localStorage.getItem(KEY) } catch { return null } }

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
/** What this tab last read or wrote. */
let saved = readRaw()
const listeners = new Set<() => void>()

/** Another tab saved: take its copy, or this tab's next save would wipe out what was played there. */
export function reload() {
  const raw = readRaw()
  if (!raw || raw === saved) return
  saved = raw
  data = load()
  listeners.forEach(l => l())
}
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY) reload() })

/** Hears every change made in this tab (not ones that arrive from another tab). */
let onUpdate: () => void = () => {}
export function setUpdateHook(fn: () => void) { onUpdate = fn }

export function getData(): Data { return data }

export function update(fn: (d: Data) => Data | void) {
  const copy: Data = structuredClone(data)
  data = fn(copy) ?? copy
  try { const raw = JSON.stringify(data); localStorage.setItem(KEY, raw); saved = raw } catch { /* storage full or disabled: keep in memory */ }
  listeners.forEach(l => l())
  onUpdate()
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

/**
 * The records where less is better: moves, presses and times. Everything else
 * is a score, a streak or stars. It goes by key because syncing has to compare
 * two devices' records long after the game that set them. A new game that
 * records a time or a move count must be added here.
 */
const LOWER = /^(slide:|glow:\d+$|untangle:time:|liars:flawless:|dots:|dominoes:time:|trick:|gates:.*:time$)/
export const lowerIsBetter = (key: string) => LOWER.test(key)

/** Records a best score; returns true if it is a new record. */
export function setBest(key: string, value: number): boolean {
  const prev = data.best[key]
  const better = prev === undefined || (lowerIsBetter(key) ? value < prev : value > prev)
  if (better) update(d => { d.best[key] = value })
  return better
}

/** Remember that the player has seen a puzzle's How to play, so it stops opening by itself (see src/lib/howto.ts). */
export function markHowTo(mode: Mode) {
  if (!data.howto.includes(mode)) update(d => { d.howto.push(mode) })
}

/** Digit span: Chunks is a way to play from now on. */
export function unlockChunks() {
  if (!data.chunks) update(d => { d.chunks = true })
}

/** Remember that the player has had a go at a puzzle (see src/lib/onboarding.ts). */
export function markTried(mode: Mode) {
  if (!data.tried.includes(mode)) update(d => { d.tried.push(mode) })
}

/** Remember that the player has seen these What's new entries (see src/lib/news.ts). */
export function markNewsSeen(ids: readonly string[]) {
  const fresh = ids.filter(id => !data.news.includes(id))
  if (fresh.length) update(d => { d.news.push(...fresh) })
}

export function resetAll() { update(() => empty()) }

/** A backup holds progress only: a copy of the sync bookkeeping would confuse another device. */
export function exportData(): string { return JSON.stringify({ ...data, sync: undefined }, null, 2) }

export function importData(json: string) {
  const parsed = JSON.parse(json)
  if (parsed?.version !== 1) throw new Error('Not a MathMe backup')
  update(() => ({ ...empty(), ...parsed, sync: undefined }))
}

/** Games that count toward a day's goal: everything finished that day except retries. */
export const playedOn = (sessions: readonly Session[], day: string) => sessions.filter(s => s.day === day && !s.retry).length

/** Consecutive days (ending today or yesterday) with at least one session. */
export function streak(sessions: Session[], today = dayKey(), frozenDays: string[] = data.frozenDays): number {
  const days = new Set([...sessions.map(s => s.day), ...frozenDays])
  let n = dayNumberFromKey(today)
  if (!sessions.some(s => s.day === today)) n -= 1 // today not played yet: streak still alive from yesterday
  let count = 0
  while (days.has(keyOfDayNumber(n))) { count++; n-- }
  return count
}
