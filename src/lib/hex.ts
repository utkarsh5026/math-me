import type { Rng } from './rng'

/**
 * Hex: a duel against Pi on a rhombus of hexagons. You are yellow and link the
 * top side to the bottom side; Pi is purple and links left to right. You always
 * go first. A full board always has exactly one winner (no draws, the Hex
 * theorem), and the first player always has a winning plan (strategy
 * stealing), so every board is fair to you: a win is there to be found.
 *
 * Cell i is row floor(i / n), column i % n. Each row sits half a hex to the
 * right of the one above, so a cell touches the six cells at the offsets in
 * DIRS. The page and its pieces are src/pages/Hex.tsx and
 * src/components/HexPieces.tsx.
 */

/** A player: you (1) or Pi (2). */
export type Who = 1 | 2
/** A cell: empty (0), yours or Pi's. */
export type Cell = 0 | Who
export const YOU: Who = 1
export const PI: Who = 2

/** The six neighbours of a hex as (row, column) offsets. */
export const DIRS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]] as const

export const empty = (n: number): Cell[] => new Array<Cell>(n * n).fill(0)

/** The cells touching cell i. */
export function nbrs(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n, out: number[] = []
  for (const [dr, dc] of DIRS) {
    const rr = r + dr, cc = c + dc
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc)
  }
  return out
}

/** Whether cell i touches one of a player's sides: yours are the top (end 0) and bottom (end 1) rows, Pi's the left and right columns. */
export function onSide(n: number, i: number, who: Who, end: 0 | 1): boolean {
  const k = who === YOU ? Math.floor(i / n) : i % n
  return k === (end ? n - 1 : 0)
}

/**
 * How many more hexes `who` needs to link its two sides, and one shortest
 * route that does it, side to side. A 0-1 search: the player's own hex costs
 * 0, an empty one 1, and the other player's can't be crossed. `need` is
 * Infinity once the other player has cut every way through.
 */
export function race(n: number, cells: readonly Cell[], who: Who): { need: number; route: number[] } {
  const cost = (i: number) => (cells[i] === who ? 0 : cells[i] === 0 ? 1 : Infinity)
  const dist = new Array<number>(n * n).fill(Infinity), prev = new Array<number>(n * n).fill(-1)
  const dq: number[] = []
  for (let i = 0; i < n * n; i++) {
    const w = cost(i)
    if (!onSide(n, i, who, 0) || w === Infinity) continue
    dist[i] = w
    if (w === 0) dq.unshift(i); else dq.push(i)
  }
  while (dq.length) {
    const i = dq.shift()!
    for (const j of nbrs(n, i)) {
      const w = cost(j)
      if (w === Infinity || dist[i] + w >= dist[j]) continue
      dist[j] = dist[i] + w; prev[j] = i
      if (w === 0) dq.unshift(j); else dq.push(j)
    }
  }
  let best = -1
  for (let i = 0; i < n * n; i++) if (onSide(n, i, who, 1) && dist[i] < (best < 0 ? Infinity : dist[best])) best = i
  if (best < 0) return { need: Infinity, route: [] }
  const route: number[] = []
  for (let i = best; i >= 0; i = prev[i]) route.push(i)
  return { need: dist[best], route: route.reverse() }
}

/** Who has linked their sides, or 0 if nobody has yet. */
export function winner(n: number, cells: readonly Cell[]): Cell {
  if (race(n, cells, YOU).need === 0) return YOU
  if (race(n, cells, PI).need === 0) return PI
  return 0
}

/** The winner's shortest chain of their own hexes from side to side, lit up after a win. */
export const chain = (n: number, cells: readonly Cell[], who: Who): number[] => race(n, cells, who).route

/** The board seen from the other side: turned over its long diagonal, colours swapped, so your top-bottom race becomes Pi's left-right one. */
export function flip(n: number, cells: readonly Cell[]): Cell[] {
  const out = empty(n)
  for (let i = 0; i < n * n; i++) {
    const v = cells[i]
    out[(i % n) * n + Math.floor(i / n)] = v === YOU ? PI : v === PI ? YOU : 0
  }
  return out
}
/** Where cell i lands in flip (flipping twice gives it back). */
export const flipCell = (n: number, i: number) => (i % n) * n + Math.floor(i / n)

/** How loosely Pi plays: `slip` is the chance of a lesser idea, `wild` the chance of a move anywhere at all. */
export type Skill = { slip: number; wild: number }

/**
 * Pi's move. For every empty hex Pi asks: if I take it, how far are you from
 * linking, and how far am I? It wants you far and itself close, and ties go to
 * the hex nearer the middle. It always takes a winning hex. With chance `wild`
 * it then plays anywhere (only on the first boards); otherwise, when you are
 * one hex from winning, it always blocks if a block exists. Failing that, with
 * chance `slip` it plays one of its next four ideas instead of its best, so a
 * careful player can get ahead. Board must have an empty cell.
 */
export function piMove(n: number, cells: readonly Cell[], skill: Skill, rng: Rng): number {
  const open: number[] = []
  for (let i = 0; i < n * n; i++) if (cells[i] === 0) open.push(i)
  const mid = (n - 1) / 2
  const scored = open.map(i => {
    const next = cells.slice(); next[i] = PI
    const you = race(n, next, YOU).need, pi = race(n, next, PI).need
    const r = Math.floor(i / n), c = i % n
    const centre = Math.abs(r - mid) + Math.abs(c - mid) + Math.abs(r + c - 2 * mid)
    return { i, you, s: pi === 0 ? 1e6 : (you === Infinity ? 50 : you) * 10 - pi * 10 - centre * 0.1 + rng() * 0.05 }
  }).sort((a, b) => b.s - a.s)
  if (scored[0].s >= 1e6) return scored[0].i
  if (rng() < skill.wild) return open[Math.floor(rng() * open.length)]
  if (race(n, cells, YOU).need === 1) return (scored.find(m => m.you > 1) ?? scored[0]).i
  if (scored.length > 1 && rng() < skill.slip) return scored[1 + Math.floor(rng() * Math.min(4, scored.length - 1))].i
  return scored[0].i
}

/** The hex Pi would play in your place, at full strength: the coach's tip. */
export function coachMove(n: number, cells: readonly Cell[]): number {
  return flipCell(n, piMove(n, flip(n, cells), { slip: 0, wild: 0 }, () => 0.5))
}

/** The boards, one size up each time you win. Pi slips less as the board grows; the last one is Pi at full strength. */
export const LADDER = [
  { n: 3, slip: 0.5, wild: 0.7, name: 'Warm-up' },
  { n: 4, slip: 0.6, wild: 0.35, name: 'Small' },
  { n: 5, slip: 0.55, wild: 0.1, name: 'Medium' },
  { n: 6, slip: 0.45, wild: 0, name: 'Big' },
  { n: 7, slip: 0.3, wild: 0, name: 'Giant' },
  { n: 7, slip: 0, wild: 0, name: 'Full strength' },
] as const
export const TOP = LADDER.length - 1

/** What a board is called on its chip: its size, or "Full" for the last one. */
export const boardLabel = (step: number) => (step === TOP ? 'Full' : `${LADDER[step].n}×${LADDER[step].n}`)

/** Saved: the furthest board unlocked (a win unlocks the next one). */
export const TOP_KEY = 'hex:top'
/** Session tag for a win on a board, so Stats can find the biggest one beaten. */
export const levelKey = (step: number) => `hex:${step}`
/** Best win streak at full strength. */
export const FULL_KEY = 'hex:full'

/** The board to open on: the furthest unlocked, if it's a real board. */
export const startStep = (top: number | undefined) => Math.min(Math.max(0, Math.floor(top ?? 0)), TOP)

/** XP for a win: 30, plus 15 for each board up the ladder, plus 20 for a win without the coach. */
export const xpForWin = (step: number, coached: boolean) => 30 + 15 * step + (coached ? 0 : 20)
