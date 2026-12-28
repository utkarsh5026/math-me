import { dayNumberFromKey } from './dates'
import type { Data } from './storage'

/**
 * The Daily Puzzle's calendar and results: which game is on today, what a
 * solve was worth, the last seven days, and the line a player shares. It knows
 * nothing about boards, so Home can use it without loading any game: the
 * boards themselves, and the links that carry them, are in sharedBoard.ts.
 */

/** The games that take turns. Each scores every solve exactly, by par or by mistakes. */
export const DAILY_MODES = ['pour', 'loop', 'code', 'wrap', 'liars', 'mines'] as const
export type DailyMode = (typeof DAILY_MODES)[number]
export const TITLE: Record<DailyMode, string> = { pour: 'Pour', loop: 'Loop', code: 'Code', wrap: 'Wrap', liars: 'Liars', mines: 'Mines' }

/** Daily #1. */
export const LAUNCH = '2026-12-24'
export const puzzleNumber = (day: string) => dayNumberFromKey(day) - dayNumberFromKey(LAUNCH) + 1

export type DailyLevel = 'Easy' | 'Medium' | 'Hard'
/** Monday to Saturday, one game each at its middle level. Sunday is a Hard board, a different game each week. */
export function planFor(day: string): { mode: DailyMode; level: DailyLevel } {
  const n = dayNumberFromKey(day), weekday = (n + 3) % 7 // 0 = Monday (day 0, 1 January 1970, was a Thursday)
  if (weekday === 6) return { mode: DAILY_MODES[Math.floor((n + 3) / 7) % DAILY_MODES.length], level: 'Hard' }
  const mode = DAILY_MODES[weekday]
  return { mode, level: mode === 'liars' ? 'Easy' : 'Medium' } // Liars has no Medium: Easy is its 4×4 board.
}

/** How a solve went. `moves` only for games scored against par, and `proved` for a right "Can't be done". */
export interface Solve { stars: number; ms: number; moves?: number; proved?: boolean }
export type DayResult = Solve & { mode: DailyMode }

/** Days and boards remembered. Old ones drop off, so the record can't grow for ever. */
export const KEEP_DAYS = 60, KEEP_BOARDS = 200

/**
 * Remembers a finished shared board. On the daily the first solve is the one
 * that counts: a later one never replaces it. `paid` is the most XP the board
 * has been worth, so playing it again only pays for doing better.
 */
export function saveSolve(d: Pick<Data, 'dailyPuzzle' | 'sharedPaid'>, x: { code: string; xp: number; day: string | null; result: DayResult }): void {
  if (x.day !== null && !d.dailyPuzzle[x.day]) {
    d.dailyPuzzle[x.day] = x.result
    d.dailyPuzzle = Object.fromEntries(Object.entries(d.dailyPuzzle).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-KEEP_DAYS))
  }
  const xp = Math.max(x.xp, d.sharedPaid[x.code] ?? 0)
  delete d.sharedPaid[x.code] // put back at the end, so the boards played longest ago drop off first
  d.sharedPaid = Object.fromEntries([...Object.entries(d.sharedPaid), [x.code, xp]].slice(-KEEP_BOARDS))
}

const keyOf = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10)
/** The seven days up to today: each one's letter and stars, or null for a day not solved. */
export function lastWeek(days: Data['dailyPuzzle'], today: string): { day: string; letter: string; stars: number | null }[] {
  const n = dayNumberFromKey(today)
  return Array.from({ length: 7 }, (_, i) => {
    const day = keyOf(n - 6 + i)
    return { day, letter: 'MTWTFSS'[(n - 6 + i + 3) % 7], stars: days[day]?.stars ?? null }
  })
}

export const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

/** "THU 24 DEC", for the top of the calendar page. */
export const dateLabel = (day: string) => {
  const d = new Date(dayNumberFromKey(day) * 86400000)
  return `${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getUTCDay()]} ${d.getUTCDate()} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getUTCMonth()]}`
}

/** The line that goes with a link. Stars and time only: a move count, or "I proved it", would say whether the board can be done. */
export const shareLine = (mode: DailyMode, r: Solve, day: string | null) =>
  `MathMe ${day === null ? '' : `Daily #${puzzleNumber(day)} `}· ${TITLE[mode]} · ${starText(r.stars)} · ${clock(r.ms)}`

/** Your solve against a friend's on the same board: more stars, then fewer moves, then the faster time. Above 0 when you did better, 0 for a tie. */
export function compareSolves(you: Solve, friend: Solve): number {
  if (you.stars !== friend.stars) return you.stars - friend.stars
  if (you.moves !== undefined && friend.moves !== undefined && you.moves !== friend.moves) return friend.moves - you.moves
  return Math.floor(friend.ms / 1000) - Math.floor(you.ms / 1000)
}

/** The headline over the two results. */
export function versusLine(you: Solve, friend: Solve): string {
  const c = compareSolves(you, friend)
  if (c === 0) return 'A perfect tie!'
  if (c < 0) return 'Your friend keeps the lead'
  const saved = (friend.moves ?? 0) - (you.moves ?? 0)
  if (you.stars > friend.stars) return 'More stars than your friend!'
  if (you.moves !== undefined && friend.moves !== undefined && saved > 0) return `You saved ${saved} ${saved === 1 ? 'move' : 'moves'}!`
  return 'Just as good, and faster!'
}
