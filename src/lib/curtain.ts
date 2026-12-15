import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. The one peek caps them at 2. */
export { starsFor }

/**
 * Curtain: study a row of numbered cards, they turn face down, sort the
 * hidden row from memory, then reveal it.
 *
 * A row is a list of the numbers 1..n, left to right. There are four kinds of
 * move: swap two neighbours, shift the whole row one place left (the first
 * card goes to the end), shift it one place right, and reverse the whole row.
 *
 * The idea to discover is chunks. Shifts and Reverse move the whole row at
 * once without breaking its runs, so a row like 5 4 3 1 2 is "a backwards run
 * and a pair": Reverse all, then one swap. Spotting that before the cards hide
 * means remembering two moves instead of five cards.
 *
 * Every move has an undo among the moves (a swap undoes itself, the shifts
 * undo each other, Reverse undoes itself), so the fewest moves from a row to
 * sorted equals the fewest from sorted to that row. One breadth-first search
 * out from the sorted row therefore gives exact par for every row of that size
 * (24, 120 or 720 rows), and the solver walks downhill through those
 * distances. Every row can be sorted, so Curtain has no impossible boards.
 */

export type Move = { k: 'swap'; i: number } | { k: 'left' } | { k: 'right' } | { k: 'rev' }

/** The row after one move. Never changes its input. */
export function apply(a: readonly number[], m: Move): number[] {
  if (m.k === 'left') return [...a.slice(1), a[0]]
  if (m.k === 'right') return [a[a.length - 1], ...a.slice(0, -1)]
  if (m.k === 'rev') return [...a].reverse()
  const b = [...a]
  ;[b[m.i], b[m.i + 1]] = [b[m.i + 1], b[m.i]]
  return b
}

/** Every move on a row of n cards: the n − 1 neighbour swaps, then Shift left, Shift right and Reverse. */
export const movesFor = (n: number): Move[] => [...Array.from({ length: n - 1 }, (_, i): Move => ({ k: 'swap', i })), { k: 'left' }, { k: 'right' }, { k: 'rev' }]

export const sortedRow = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
export const isSorted = (a: readonly number[]) => a.every((v, i) => v === i + 1)
/** The row after a list of moves. */
export const applyAll = (a: readonly number[], ms: readonly Move[]) => ms.reduce<number[]>((r, m) => apply(r, m), [...a])

/** A move in a few words, for the move tapes. */
export const moveLabel = (m: Move) => (m.k === 'swap' ? `Swap ${m.i + 1}↔${m.i + 2}` : m.k === 'left' ? '← Shift' : m.k === 'right' ? 'Shift →' : '⇆ Reverse')

const dist = new Map<number, Map<string, number>>()
/** Fewest moves from every row of n cards to the sorted row (one BFS out from sorted, kept after the first call). */
export function distances(n: number): ReadonlyMap<string, number> {
  let d = dist.get(n)
  if (d) return d
  const start = sortedRow(n)
  d = new Map([[start.join(), 0]])
  const queue = [start]
  for (let q = 0; q < queue.length; q++) {
    const at = d.get(queue[q].join())! + 1
    for (const m of movesFor(n)) {
      const b = apply(queue[q], m), key = b.join()
      if (!d.has(key)) { d.set(key, at); queue.push(b) }
    }
  }
  dist.set(n, d)
  return d
}

/** A shortest list of moves that sorts the row: each step takes a move that brings it one closer. */
export function solve(row: readonly number[]): Move[] {
  const d = distances(row.length), path: Move[] = []
  let r = [...row], left = d.get(r.join())!
  while (left > 0) {
    for (const m of movesFor(r.length)) {
      const b = apply(r, m)
      if (d.get(b.join()) === left - 1) { path.push(m); r = b; left--; break }
    }
  }
  return path
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Row length and the par range per level (ROADMAP.md, Phase 5). */
export const RULES: Record<Level, { n: number; par: readonly [number, number] }> = {
  Learn: { n: 4, par: [2, 3] },
  Easy: { n: 5, par: [2, 4] },
  Hard: { n: 6, par: [3, 5] },
}

export interface Board { level: Level; row: readonly number[]; par: number }

/** Every row a level can deal, as keys like "3,1,2,4". */
export function pool(level: Level): string[] {
  const { n, par: [lo, hi] } = RULES[level]
  return [...distances(n)].filter(([, v]) => v >= lo && v <= hi).map(([k]) => k)
}

/** A random row whose par is in the level's range, and not the `avoid` row. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: readonly number[]): Board {
  const keys = pool(level).filter(k => !avoid || k !== avoid.join())
  const key = keys[Math.floor(rng() * keys.length)]
  return { level, row: key.split(',').map(Number), par: distances(RULES[level].n).get(key)! }
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `curtain:${level}`
