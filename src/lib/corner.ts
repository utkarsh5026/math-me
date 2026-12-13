/**
 * Corner: a duel against Pi on a square board.
 *
 * A queen stands somewhere on the board. Players take turns sliding it any
 * distance left, down, or diagonally down-left. Whoever moves it into the
 * bottom-left corner wins. A position is the pair (x, y): columns and rows
 * away from the corner. This is Wythoff's game.
 *
 * Working backwards from the corner, a square is "cold" (gold in the game)
 * when no move reaches another cold square: the corner is cold, and from
 * every other square some move does reach one. So whoever hands the other
 * player a cold square can always win. The cold squares are exactly
 * (⌊kφ⌋, ⌊kφ⌋ + k) and their mirrors, a staircase that spreads out as it
 * climbs, but the game only needs the backwards table below.
 *
 * Every deal is fair: a normal duel starts on a square you can win from by
 * moving first. A tricky start is a cold square, where the win is to let Pi
 * go first.
 */
import type { Rng } from './rng'
import { int } from './rng'

export type Pos = readonly [number, number]

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Board size and how often Pi slips: when Pi could win, it plays the winning
 * move unless it slips, and then takes the smallest step instead.
 */
export const LEVEL: Record<Level, { n: number; slip: number }> = {
  Easy: { n: 8, slip: 1 / 3 },
  Medium: { n: 11, slip: 1 / 6 },
  Hard: { n: 14, slip: 0 },
}
export const MAX_N = 14

/** Every move from (x, y), smallest step first; at equal distance left, then down, then diagonal. */
export function moves([x, y]: Pos): Pos[] {
  const out: Pos[] = []
  for (let k = 1; k <= Math.max(x, y); k++) {
    if (k <= x) out.push([x - k, y])
    if (k <= y) out.push([x, y - k])
    if (k <= x && k <= y) out.push([x - k, y - k])
  }
  return out
}

export const isCorner = (p: Pos) => p[0] === 0 && p[1] === 0

/** COLD[x][y], filled in order of distance from the corner so every move's target is already known. */
const COLD: boolean[][] = (() => {
  const t = Array.from({ length: MAX_N }, () => Array<boolean>(MAX_N).fill(false))
  for (let s = 0; s <= 2 * (MAX_N - 1); s++) for (let x = 0; x < MAX_N; x++) {
    const y = s - x
    if (y < 0 || y >= MAX_N) continue
    t[x][y] = !moves([x, y]).some(([a, b]) => t[a][b])
  }
  return t
})()

export function isCold(p: Pos): boolean {
  if (p[0] < 0 || p[1] < 0 || p[0] >= MAX_N || p[1] >= MAX_N) throw new RangeError(`(${p[0]}, ${p[1]}) is off the largest board`)
  return COLD[p[0]][p[1]]
}

/** The moves that hand the other player a cold square, smallest step first. */
export const winningMoves = (p: Pos) => moves(p).filter(isCold)

/** Every cold square on an n×n board, nearest the corner first (the order "Show me why" reveals them). */
export function coldSquares(n: number): Pos[] {
  const out: Pos[] = []
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (COLD[x][y]) out.push([x, y])
  return out.sort((p, q) => p[0] + p[1] - (q[0] + q[1]) || p[0] - q[0])
}

/**
 * Pi's move: the first winning move, unless there is none or Pi slips (one
 * roll of `rng` below `slip`); then the smallest step, so the game lasts and
 * the player gets another chance. Null at the corner, where the game is over.
 */
export function piMove(p: Pos, slip: number, rng: Rng = Math.random): Pos | null {
  const all = moves(p)
  if (!all.length) return null
  const win = winningMoves(p)
  if (win.length && rng() >= slip) return win[0]
  return all[0]
}

/**
 * A start in the far half of an n×n board (both coordinates at least n/2).
 * Normal starts are warm, so moving first wins; a tricky start is cold.
 */
export function deal(n: number, tricky: boolean, rng: Rng = Math.random): Pos {
  const lo = Math.floor(n / 2)
  for (;;) {
    const p: Pos = [int(rng, lo, n - 1), int(rng, lo, n - 1)]
    if (isCold(p) === tricky) return p
  }
}

/** How many squares a move passes, for one plink per square. */
export const distance = (from: Pos, to: Pos) => Math.max(from[0] - to[0], from[1] - to[1])

const LEVEL_XP: Record<Level, number> = { Easy: 20, Medium: 40, Hard: 70 }
/** XP for beating Pi: harder levels are worth more, plus 20 for a win without Pi's coaching. */
export const xpForWin = (level: Level, coached: boolean) => 30 + LEVEL_XP[level] + (coached ? 0 : 20)

/** Best win streak against Pi, saved per level. */
export const bestKey = (level: Level) => `corner:${level}`
