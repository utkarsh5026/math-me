/**
 * Nim: a duel against Pi with heaps of candies.
 *
 * Players take turns taking any number of candies (at least one) from a
 * single heap. Whoever takes the last candy wins. A position is the list of
 * heap sizes.
 *
 * The secret is binary. Write every heap as 8s, 4s, 2s and 1s and count each
 * column: if every column is even (the heaps XOR to 0), the position is
 * "cold" and the player to move loses against perfect play. From any other
 * position some move makes every column even again, and that is the move
 * Pi looks for. (Bouton, 1901.)
 *
 * Every deal is fair: a normal duel starts warm, so moving first wins. A
 * tricky start is cold, where the win is to let Pi go first.
 */
import type { Rng } from './rng'
import { int } from './rng'

export type Heaps = readonly number[]

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * How many heaps, the biggest a heap can start, and how often Pi slips: when
 * Pi could win it plays the winning move unless it slips, and then takes the
 * smallest move instead.
 */
export const LEVEL: Record<Level, { heaps: number; max: number; slip: number }> = {
  Easy: { heaps: 3, max: 5, slip: 1 / 3 },
  Medium: { heaps: 3, max: 7, slip: 1 / 6 },
  Hard: { heaps: 4, max: 9, slip: 0 },
}

/** The XOR of the heaps: zero exactly when every 8-4-2-1 column has an even count. */
export const nimSum = (h: Heaps) => h.reduce((a, b) => a ^ b, 0)
export const isCold = (h: Heaps) => nimSum(h) === 0
export const isEmpty = (h: Heaps) => h.every(v => v === 0)

/** Every move: smallest take first, and at equal takes the leftmost heap first. */
export function moves(h: Heaps): number[][] {
  const out: number[][] = []
  for (let k = 1; k <= Math.max(0, ...h); k++) h.forEach((v, i) => { if (k <= v) out.push(h.map((w, j) => (j === i ? v - k : w))) })
  return out
}

/** The moves that leave every column even, smallest take first. */
export const winningMoves = (h: Heaps) => moves(h).filter(isCold)

/** How many candies a move takes. */
export const taken = (from: Heaps, to: Heaps) => from.reduce((s, v, i) => s + v - to[i], 0)

/** Which heap a move takes from (the first that shrank). */
export const heapOf = (from: Heaps, to: Heaps) => from.findIndex((v, i) => v !== to[i])

/** Each heap's 8-4-2-1 columns that matter for this level, biggest first. */
export const columns = (max: number) => [8, 4, 2, 1].filter(c => c <= max)

/**
 * Pi's move: the first winning move, unless there is none or Pi slips (one
 * roll of `rng` below `slip`); then the smallest move, so the game lasts and
 * the player gets another chance. Null when the heaps are empty.
 */
export function piMove(h: Heaps, slip: number, rng: Rng = Math.random): number[] | null {
  const all = moves(h)
  if (!all.length) return null
  const win = winningMoves(h)
  if (win.length && rng() >= slip) return win[0]
  return all[0]
}

/** A start for this level: every heap from 1 to max, warm for a normal duel and cold for a tricky one. */
export function deal(level: Level, tricky: boolean, rng: Rng = Math.random): number[] {
  const { heaps, max } = LEVEL[level]
  for (;;) {
    const h = Array.from({ length: heaps }, () => int(rng, 1, max))
    if (isCold(h) === tricky) return h
  }
}

/**
 * Where candy `i` (0 = bottom left) sits in a mound: rows of 3, 2, 3, 2… from
 * the bottom, each 2-row nested in the gaps of the row below like bricks.
 * Returns the column offset in half-candies (0 to 4) and the row.
 */
export function moundSpot(i: number): { half: number; row: number } {
  let row = 0, k = i
  while (k >= (row % 2 ? 2 : 3)) { k -= row % 2 ? 2 : 3; row++ }
  return { half: (row % 2 ? 1 : 0) + 2 * k, row }
}

/** How many rows a mound of n candies needs. */
export const moundRows = (n: number) => (n <= 0 ? 0 : moundSpot(n - 1).row + 1)

const LEVEL_XP: Record<Level, number> = { Easy: 20, Medium: 40, Hard: 70 }
/** XP for beating Pi: harder levels are worth more, plus 20 for a win without Pi's coaching. */
export const xpForWin = (level: Level, coached: boolean) => 30 + LEVEL_XP[level] + (coached ? 0 : 20)

/** Best win streak against Pi, saved per level. */
export const bestKey = (level: Level) => `nim:${level}`
