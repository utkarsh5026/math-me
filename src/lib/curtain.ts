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
 * (24, 120, 720 or 5,040 rows), and the solver walks downhill through those
 * distances. Every row can be sorted, so Curtain has no impossible boards.
 *
 * Ip's trick (hook curtain-1 in docs/hooks/curtain.md): once the row hides,
 * Ip does a few of the same moves on the face-down cards while you watch, and
 * you sort the row that comes out. The trick is always a shortest way from the
 * row you studied to the hidden one (so it is never padded), and par is the
 * exact distance from the hidden row.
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

/** A move and the one straight after it cancel out (a swap twice, Reverse twice, or the two shifts). */
export const undoes = (a: Move, b: Move) =>
  (a.k === 'swap' && b.k === 'swap' && a.i === b.i) || (a.k === 'rev' && b.k === 'rev') || (a.k === 'left' && b.k === 'right') || (a.k === 'right' && b.k === 'left')

/**
 * Fewest moves from row `a` to row `b` (same cards). The moves act on places,
 * not on card values, so going from a to b takes as many moves as going from
 * sorted to the row that lists, for each place of b, where its card sits in a.
 * That row's distance is in the sorted-row table.
 */
export function between(a: readonly number[], b: readonly number[]): number {
  return distances(a.length).get(b.map(v => a.indexOf(v) + 1).join())!
}

/**
 * Ip's trick on `row`: k moves, none undoing the one before, that are a
 * shortest way to the row they make, and that leave a row `accept` likes
 * (by default, any row that isn't sorted). Tries random tricks until one fits;
 * returns null if none did in `tries`.
 */
export function shuffleShow(row: readonly number[], k: number, rng: Rng = Math.random, accept: (end: number[]) => boolean = end => !isSorted(end), tries = 400): { trick: Move[]; row: number[] } | null {
  const all = movesFor(row.length)
  for (let t = 0; t < tries; t++) {
    const trick: Move[] = []
    while (trick.length < k) {
      const ok = trick.length ? all.filter(m => !undoes(trick[trick.length - 1], m)) : all
      trick.push(ok[Math.floor(rng() * ok.length)])
    }
    const end = applyAll(row, trick)
    if (between(row, end) === k && accept(end)) return { trick, row: end }
  }
  return null
}

export const LEVELS = ['Learn', 'Easy', 'Hard', 'Expert'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Row length and the par range per level (ROADMAP.md, Phase 5). Expert is
 * hook curtain-3: seven cards, and par one step up from Hard. The worst
 * 7-card row needs 8 moves, so 4–6 stays well inside what can be sorted.
 */
export const RULES: Record<Level, { n: number; par: readonly [number, number] }> = {
  Learn: { n: 4, par: [2, 3] },
  Easy: { n: 5, par: [2, 4] },
  Hard: { n: 6, par: [3, 5] },
  Expert: { n: 7, par: [4, 6] },
}

/** How many moves Ip's trick has on each level. */
export const TRICK_MOVES: Record<Level, number> = { Learn: 1, Easy: 2, Hard: 3, Expert: 4 }

/** `shown` is the row you study, `trick` what Ip does to it on it, `row` the hidden row you sort, `par` its fewest moves. */
export interface Board { level: Level; shown: readonly number[]; trick: readonly Move[]; row: readonly number[]; par: number }

/** Every row a level can deal, as keys like "3,1,2,4". */
export function pool(level: Level): string[] {
  const { n, par: [lo, hi] } = RULES[level]
  return [...distances(n)].filter(([, v]) => v >= lo && v <= hi).map(([k]) => k)
}

/**
 * A board: a row to study from the level's pool (not the `avoid` row), and
 * Ip's trick on it, ending on a row whose par is also in the level's range.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: readonly number[]): Board {
  const { n, par: [lo, hi] } = RULES[level], d = distances(n)
  const keys = pool(level).filter(k => !avoid || k !== avoid.join())
  for (;;) {
    const shown = keys[Math.floor(rng() * keys.length)].split(',').map(Number)
    const t = shuffleShow(shown, TRICK_MOVES[level], rng, end => { const p = d.get(end.join())!; return p >= lo && p <= hi }, 60)
    if (t) return { level, shown, trick: t.trick, row: t.row, par: d.get(t.row.join())! }
  }
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70, Expert: 120 }
/** Board XP, with 10 more for each of Ip's moves on the level. */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level] + 10 * TRICK_MOVES[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `curtain:${level}`
