import { shuffle, type Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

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

/** A random stack of n pancakes whose par is in [lo, hi], and not the `avoid` stack. */
function deal(n: number, [lo, hi]: readonly [number, number], rng: Rng, avoid?: readonly number[]): { stack: number[]; par: number } {
  const sizes = Array.from({ length: n }, (_, i) => i + 1)
  for (let tries = 0; tries < 20000; tries++) {
    const s = shuffle(rng, sizes)
    if (avoid && same(s, avoid)) continue
    const par = solve(s).length
    if (par >= lo && par <= hi) return { stack: s, par }
  }
  /* v8 ignore next */
  throw new Error(`no ${n}-pancake stack found`)
}

/** A random stack whose par is in the level's range, and not the `avoid` stack. */
export function generate(level: Level, rng: Rng = Math.random, avoid?: readonly number[]): Board {
  const { n, par } = RULES[level]
  const b = deal(n, par, rng, avoid)
  return { level, stack: b.stack, par: b.par, gaps: gaps(b.stack) }
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `pancakes:${level}`

/**
 * Diner orders (pancakes-3): a customer's ticket asks for an exact order, top
 * first, instead of smallest on top.
 *
 * Nothing new is needed for the math. Read each pancake by its place on the
 * ticket (the ticket's top pancake is 1, the next 2, and so on) and the ticket
 * becomes "smallest on top". A flip moves positions, not sizes, so it does the
 * same thing to the relabelled stack, and every result above carries over: the
 * fewest flips to the ticket is the fewest flips to sort the relabelled stack,
 * and a gap is two neighbours that aren't next to each other on the ticket (the
 * plate counts as the place under the ticket's bottom pancake).
 */
export const relabel = (s: readonly number[], ticket: readonly number[]): number[] => {
  const place = new Map(ticket.map((v, i) => [v, i + 1]))
  return s.map(v => place.get(v)!)
}

export const matches = (s: readonly number[], ticket: readonly number[]) => same(s, ticket)

/** Positions whose pancake has a gap under it, measured against the ticket's order. */
export const gapListFor = (s: readonly number[], ticket: readonly number[]) => gapList(relabel(s, ticket))

/** A shortest list of flips that turns the stack into the ticket's order. */
export const solveFor = (s: readonly number[], ticket: readonly number[]) => solve(relabel(s, ticket))

/**
 * The "where to look" hint. A flip changes one pair only: the pancake on top
 * lands on whatever is under the spatula. So look for the top pancake's
 * neighbours (one place away in the goal's order; the plate, at position n, is
 * the neighbour of the last one). `at` lists where they are, leaving out one
 * it already sits on; `closes` says whether landing on one of them would close
 * a gap now. When it's false no flip can close a gap, and the next one has to
 * be a set-up.
 */
export function topNeighbours(s: readonly number[], goal: readonly number[]): { at: number[]; closes: boolean } {
  const r = [...relabel(s, goal), s.length + 1], open = new Set(gapList(r.slice(0, -1)))
  const at = r.map((_, i) => i).filter(i => i > 1 && Math.abs(r[i] - r[0]) === 1)
  return { at, closes: at.some(i => open.has(i - 1)) }
}

/** How many pancakes, from the plate up, already match the ticket and never need to move again. */
export function settledFor(s: readonly number[], ticket: readonly number[]): number {
  let k = 0
  while (k < s.length && s[s.length - 1 - k] === ticket[ticket.length - 1 - k]) k++
  return k
}

/**
 * The Orders level: 6 pancakes, par 4 to 6. Between Learn and Easy in size,
 * because reading a ticket is harder than "smallest on top".
 */
export const ORDERS = { n: 6, par: [4, 6] as const }

export interface OrderBoard { stack: readonly number[]; ticket: readonly number[]; par: number; gaps: number }

/**
 * A ticket and a stack for it, with par in the Orders range. A stack for the
 * relabelled game is dealt the usual way, then a random ticket (never plain
 * smallest on top) names which real pancake each place stands for. Relabelling
 * keeps par, so the range holds unchanged.
 */
export function generateOrder(rng: Rng = Math.random, avoid?: readonly number[]): OrderBoard {
  const { n, par } = ORDERS
  const sizes = Array.from({ length: n }, (_, i) => i + 1)
  let ticket = shuffle(rng, sizes)
  while (isSorted(ticket)) ticket = shuffle(rng, sizes)
  const b = deal(n, par, rng, avoid && avoid.length === n ? relabel(avoid, ticket) : undefined)
  return { stack: b.stack.map(p => ticket[p - 1]), ticket, par: b.par, gaps: gaps(b.stack) }
}

/** Orders pay like Easy: 30 on top of the base, more for 3 stars. */
export const xpForOrder = (stars: number) => boardXp(30, stars)
export const ORDERS_KEY = 'pancakes:Orders'
