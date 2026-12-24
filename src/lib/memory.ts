import { int, type Rng } from './rng'
import type { Data, Session } from './storage'

/** Digit span's rules: the digits, the three ways to play, and when Chunks unlocks. */

/** Chunks is forwards too, but the digits arrive in tiles of three and keep their own best. */
export type Dir = 'forward' | 'backward' | 'chunks'
/** How many digits a forwards or backwards run starts with, and the fewest a Chunks run can. */
export const START = 4
export const CHUNK = 3
/** This many finished forwards runs in a row without a new best is a plateau. */
export const STUCK_RUNS = 3

/** The key of a direction's best span in `Data.best`. */
export const spanKey = (dir: Dir) => `span:${dir}`

/** `n` random digits, never the same one twice running. */
export function makeDigits(n: number, rng: Rng = Math.random): string {
  let s = ''
  while (s.length < n) {
    const d = String(int(rng, 0, 9))
    if (d !== s[s.length - 1]) s += d
  }
  return s
}

/** The digits in tiles of three; the last tile holds what is left. */
export const chunks = (s: string): string[] => s.match(/.{1,3}/g) ?? []

/** What the player should type back. */
export const expected = (s: string, dir: Dir) => (dir === 'backward' ? [...s].reverse().join('') : s)

/** For each tile, whether the player got all of it right. */
export const tilesRight = (s: string, input: string): boolean[] => chunks(s).map((c, i) => input.slice(i * CHUNK, (i + 1) * CHUNK) === c)

/**
 * Stuck: none of the last STUCK_RUNS forwards runs beat the best of the runs before them.
 * Runs with a span of 0 don't count either way.
 */
export function isPlateau(sessions: readonly Session[]): boolean {
  const spans = sessions.filter(s => s.mode === 'memory' && s.tag === 'forward' && s.score > 0).map(s => s.score)
  if (spans.length <= STUCK_RUNS) return false
  return Math.max(...spans.slice(-STUCK_RUNS)) <= Math.max(...spans.slice(0, -STUCK_RUNS))
}

/** Whether the results screen should offer the chunking card: at a plateau, once. */
export const offersChunks = (d: Pick<Data, 'chunks' | 'sessions'>) => !d.chunks && isPlateau(d.sessions)

/** How many digits a run starts with. Chunks starts just under the forwards best, so the tiles matter from the first round. */
export const startLength = (dir: Dir, forwardBest = 0) => (dir === 'chunks' ? Math.max(START, forwardBest - 1) : START)
