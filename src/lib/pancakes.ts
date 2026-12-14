import { shuffle, type Rng } from './rng'

/**
 * Pancakes: sort a stack by flipping its top part, smallest on top.
 *
 * A stack is a list of sizes 1..n, top first. `flip(s, k)` slides the spatula
 * under pancake k (counted from 0 at the top) and turns pancakes 0..k over, so
 * their order reverses. Flipping only the top pancake (k = 0) changes nothing,
 * so a real flip has k ≥ 1.
 *
 * The idea to discover is the gap count. Put the plate under the stack as a
 * pancake of size n + 1. A gap is a pair of neighbours whose sizes aren't next
 * to each other. A flip keeps every neighbour pair inside the flipped part
 * (only reversed) and every pair below it; the one pair it changes is the one
 * at the spatula: pancake k and the pancake (or plate) under it. So one flip
 * closes at most one gap, and a stack with g gaps needs at least g flips. A
 * sorted stack has no gaps, and a stack with no gaps is sorted, so this floor
 * is also how the solver knows it's done.
 *
 * Par comes from an exact search (IDA*) that uses the gap count as its bound,
 * which is admissible because of the argument above; it's instant up to the
 * 9-pancake Hard level. Every stack can be sorted, so Pancakes has no
 * "impossible" boards; its proof moment is the floor: par can be the gap count
 * or more, never less.
 */

export const flip = (s: readonly number[], k: number): number[] => s.slice(0, k + 1).reverse().concat(s.slice(k + 1))

export const isSorted = (s: readonly number[]) => s.every((v, i) => v === i + 1)

/** Positions i whose pancake has a gap under it: the next pancake down (or the plate) isn't one size away. */
export function gapList(s: readonly number[]): number[] {
  const n = s.length, out: number[] = []
  for (let i = 0; i < n; i++) {
    const below = i === n - 1 ? n + 1 : s[i + 1]
    if (Math.abs(s[i] - below) !== 1) out.push(i)
  }
  return out
}

export const gaps = (s: readonly number[]) => gapList(s).length

/** A shortest list of flips (spatula positions) that sorts the stack. */
export function solve(start: readonly number[]): number[] {
  const path: number[] = []
  let bound = gaps(start)
  // Depth-first search cut off at `bound` flips, counting the gaps still open as a floor on what's left.
  const search = (s: readonly number[], used: number, last: number): number => {
    const h = gaps(s)
    if (used + h > bound) return used + h
    if (h === 0) return -1
    let next = Infinity
    for (let k = 1; k < s.length; k++) {
      if (k === last) continue // the same flip twice in a row undoes itself
      path.push(k)
      const r = search(flip(s, k), used + 1, k)
      if (r === -1) return -1
      next = Math.min(next, r)
      path.pop()
    }
    return next
  }
  for (;;) {
    const r = search(start, 0, -1)
    if (r === -1) return path
    bound = r
  }
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Stack size and the par range per level. Learn's short stacks teach the flip;
 * Hard's 9 pancakes take 8 to 10 flips (10 is the most any 9-stack needs).
 */
export const RULES: Record<Level, { n: number; par: readonly [number, number] }> = {
  Learn: { n: 5, par: [3, 4] },
  Easy: { n: 7, par: [5, 7] },
  Hard: { n: 9, par: [8, Infinity] },
}

export interface Board { level: Level; stack: readonly number[]; par: number; gaps: number }

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i])

/** A random stack whose par is in the level's range, and not the `avoid` stack. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: readonly number[]): Board {
  const { n, par: [lo, hi] } = RULES[level]
  const sizes = Array.from({ length: n }, (_, i) => i + 1)
  for (let tries = 0; tries < 20000; tries++) {
    const s = shuffle(rng, sizes)
    if (avoid && same(s, avoid)) continue
    const par = solve(s).length
    if (par >= lo && par <= hi) return { level, stack: s, par, gaps: gaps(s) }
  }
  /* v8 ignore next */
  throw new Error(`no ${level} stack found`)
}

/** 3 stars at par, 2 within two flips of it, 1 otherwise; the next-flip hint caps it at 2. */
export function starsFor(flips: number, par: number, capped: boolean): 1 | 2 | 3 {
  const s = flips <= par ? 3 : flips <= par + 2 ? 2 : 1
  return (capped ? Math.min(s, 2) : s) as 1 | 2 | 3
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => 30 + LEVEL_XP[level] + (stars === 3 ? 20 : 0)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `pancakes:${level}`
