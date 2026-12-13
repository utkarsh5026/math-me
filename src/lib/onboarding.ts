import type { Data, Mode, Session } from './storage'
import { PUZZLE_MODES, type PuzzleMode } from './puzzleStats'

/**
 * The first-visit rules: where a newcomer starts, which puzzles are still new
 * to them, and when a puzzle's "How to think about it" card opens.
 *
 * The strategy card names the idea a puzzle is built on (the gcd in Pour, the
 * 8-4-2-1 columns in Nim). Seeing that idea for yourself is the best moment in
 * a puzzle, so the card stays shut until the player has had a real go: a
 * finished game, a restart, a loss, a hint, or two minutes of thinking. Then
 * it opens for good, so a stuck player is never left without it.
 */

/** Time on a puzzle after which the strategy card opens even without a finished game. */
export const STUCK_MS = 120_000

/** The puzzle a brand-new player is pointed at: Pour's Learn boards teach the moves in under a minute. */
export const START_HERE: PuzzleMode = 'pour'

const isPuzzle = (m: Mode): m is PuzzleMode => (PUZZLE_MODES as readonly Mode[]).includes(m)

/** Whether any game of this mode has been saved, a give-up or a run with no score included. */
export const hasPlayed = (sessions: readonly Session[], mode: Mode) => sessions.some(s => s.mode === mode)

/** Whether the player has had a go at this puzzle, so its strategy card is open. */
export const strategyOpen = (d: Pick<Data, 'sessions' | 'tried'>, mode: Mode) =>
  d.tried.includes(mode) || hasPlayed(d.sessions, mode)

/** The puzzle to suggest on Home, or null once any puzzle has been played. */
export const startHere = (sessions: readonly Session[]): PuzzleMode | null =>
  sessions.some(s => isPuzzle(s.mode)) ? null : START_HERE

/**
 * Puzzles not played yet, to mark as new on Home. Empty for a brand-new
 * player: when everything is new, a badge on every card says nothing, and
 * "Start here" does that job instead.
 */
export function newPuzzles(sessions: readonly Session[]): Set<PuzzleMode> {
  const played = new Set(sessions.map(s => s.mode))
  if (!PUZZLE_MODES.some(m => played.has(m))) return new Set()
  return new Set(PUZZLE_MODES.filter(m => !played.has(m)))
}

/**
 * A remembered setting (a board size, a tile set), read back only if it is
 * still one of the allowed values; anything missing, broken or out of date
 * falls back to the easy default.
 */
export function parsePref<T extends string | number>(raw: string | null, fallback: T, allowed: readonly T[]): T {
  if (raw === null) return fallback
  try {
    const v: unknown = JSON.parse(raw)
    return allowed.includes(v as T) ? (v as T) : fallback
  } catch {
    return fallback
  }
}

export function loadPref<T extends string | number>(key: string, fallback: T, allowed: readonly T[]): T {
  try { return parsePref(localStorage.getItem(key), fallback, allowed) } catch { return fallback }
}

export function savePref(key: string, value: string | number) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage disabled: the choice lasts this visit */ }
}
