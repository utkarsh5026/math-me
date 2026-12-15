import { comboMult } from './game'
import { int, type Rng } from './rng'

/**
 * Sum Trail: a 4×4 board of numbers. Draw one line through touching numbers
 * (diagonals count) whose total is exactly the target, then lift to clear them.
 *
 * Every target is the sum of a trail that is really on the board, so there is
 * always at least one way to make it. Numbers are positive, so a trail's total
 * only grows: once it passes the target it can never come back. No single
 * number on the board ever equals the target, so it can't be spotted at a
 * glance: it always takes adding.
 */

export const N = 4

/** Which numbers fill the board. */
export type Level = 'small' | 'big'
export const RANGE: Record<Level, readonly [number, number]> = { small: [1, 9], big: [1, 20] }
/** How long a target's hidden trail can be. Shorter with big numbers, so targets stay mental-maths sized. */
export const TRAIL_LEN: Record<Level, readonly [number, number]> = { small: [2, 5], big: [2, 4] }

/** Cells are numbered 0..n²−1 row by row. Two cells touch if they are next to each other, diagonals included. */
export function touching(a: number, b: number, n = N): boolean {
  return Math.max(Math.abs((a % n) - (b % n)), Math.abs(Math.floor(a / n) - Math.floor(b / n))) === 1
}

/** The cells touching cell i. */
export function neighbours(i: number, n = N): number[] {
  const out: number[] = []
  for (let j = 0; j < n * n; j++) if (touching(i, j, n)) out.push(j)
  return out
}

/** A trail is one or more distinct cells on the board, each touching the one before. */
export function isTrail(path: readonly number[], n = N): boolean {
  if (path.length === 0) return false
  if (path.some(i => !Number.isInteger(i) || i < 0 || i >= n * n)) return false
  if (new Set(path).size !== path.length) return false
  return path.every((c, k) => k === 0 || touching(path[k - 1], c, n))
}

export const trailSum = (board: readonly number[], path: readonly number[]) => path.reduce((s, i) => s + board[i], 0)

export function randomBoard(rng: Rng, level: Level, n = N): number[] {
  const [lo, hi] = RANGE[level]
  return Array.from({ length: n * n }, () => int(rng, lo, hi))
}

/**
 * A random trail of exactly `len` cells: a walk that never revisits a cell.
 * A walk can trap itself in a corner, so it starts again until it fits.
 */
export function randomTrail(rng: Rng, len: number, n = N, start?: number): number[] {
  for (;;) {
    const path = [start ?? int(rng, 0, n * n - 1)]
    while (path.length < len) {
      const open = neighbours(path[path.length - 1], n).filter(j => !path.includes(j))
      if (!open.length) break
      path.push(open[int(rng, 0, open.length - 1)])
    }
    if (path.length === len) return path
  }
}

/**
 * A new target, taken from a trail on this board, so it can always be made,
 * and never equal to a single number on the board, so it isn't given away.
 *
 * Random trails are tried first. Should they all hit a number on the board,
 * a trail through the board's biggest number is used: with every number at
 * least 1, its total is bigger than any one number, so it always qualifies.
 */
export function pickTarget(rng: Rng, board: readonly number[], level: Level, n = N): { target: number; trail: number[] } {
  const [lo, hi] = TRAIL_LEN[level]
  const onBoard = new Set(board)
  for (let tries = 0; tries < 40; tries++) {
    const trail = randomTrail(rng, int(rng, lo, hi), n)
    const target = trailSum(board, trail)
    if (!onBoard.has(target)) return { target, trail }
  }
  const biggest = board.indexOf(Math.max(...board))
  const trail = randomTrail(rng, int(rng, lo, hi), n, biggest)
  return { target: trailSum(board, trail), trail }
}

/** After a clear: the cleared cells get new numbers, every other cell stays. */
export function refill(rng: Rng, board: readonly number[], cleared: readonly number[], level: Level): number[] {
  const [lo, hi] = RANGE[level]
  const gone = new Set(cleared)
  return board.map((v, i) => (gone.has(i) ? int(rng, lo, hi) : v))
}

export type Step =
  | { kind: 'ignore' }
  | { kind: 'undo'; chain: number[] }
  | { kind: 'extend'; chain: number[]; sum: number }
  | { kind: 'over'; chain: number[]; sum: number }

/**
 * The pen moved onto `cell`. Drawing back onto the cell before the last one
 * undoes the last step. A cell already in the trail, or one that doesn't touch
 * the end of it, is ignored. Anything else joins, and if the total passes the
 * target that is an overshoot.
 */
export function step(board: readonly number[], chain: readonly number[], cell: number, target: number, n = N): Step {
  const last = chain[chain.length - 1]
  if (chain.length === 0 || cell === last) return { kind: 'ignore' }
  if (chain.length > 1 && cell === chain[chain.length - 2]) return { kind: 'undo', chain: chain.slice(0, -1) }
  if (chain.includes(cell) || !touching(last, cell, n)) return { kind: 'ignore' }
  const next = [...chain, cell]
  const sum = trailSum(board, next)
  return { kind: sum > target ? 'over' : 'extend', chain: next, sum }
}

/** Lifting the pen clears the trail when it is two or more numbers and hits the target exactly. */
export const hits = (board: readonly number[], chain: readonly number[], target: number) =>
  chain.length >= 2 && trailSum(board, chain) === target

/** XP for a cleared trail: 5 per number, times the combo. Longer trails are harder to plan, so they pay more. */
export const xpForTrail = (length: number, run: number) => 5 * length * comboMult(run)

/** Seconds per game; 0 is Calm (no clock, end it yourself). */
export type Seconds = 60 | 90 | 0
export const bestKey = (level: Level, seconds: Seconds) => `sumtrail:${level}:${seconds ? `${seconds}s` : 'calm'}`
