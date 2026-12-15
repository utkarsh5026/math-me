/**
 * Pour: the two-jug measuring puzzle.
 *
 * Two unmarked jugs hold `a` and `b` litres. A move fills a jug from the tap,
 * empties it into the sink, or pours one jug into the other until the first is
 * empty or the second is full. The goal is exactly `target` litres in either
 * jug. A state is the pair (left, right).
 *
 * There are at most (a+1)(b+1) states, so a breadth-first search finds the
 * fewest moves (par), the next move of a shortest route (Pi's hint) and
 * whether the target can be made at all. Some boards can't be done, and
 * saying so is part of the game: every amount the jugs can hold is a multiple
 * of gcd(a, b), so 6 and 10 litres can never make 5.
 */

import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

export type Pair = [number, number]
export type Kind = 'fill' | 'empty' | 'pour'
/** `pour` pours jug `i` into the other one. */
export interface Move { k: Kind; i: 0 | 1 }
/** Capacities a and b, then the target. */
export type Board = readonly [number, number, number]

export const MOVES: readonly Move[] = [
  { k: 'fill', i: 0 }, { k: 'fill', i: 1 }, { k: 'empty', i: 0 }, { k: 'empty', i: 1 }, { k: 'pour', i: 0 }, { k: 'pour', i: 1 },
]

/** The state after a move, or null when the move changes nothing (filling a full jug, pouring into a full one…). */
export function step(caps: Pair, s: Pair, m: Move): Pair | null {
  const n: Pair = [s[0], s[1]], j = (1 - m.i) as 0 | 1
  if (m.k === 'fill') { if (s[m.i] === caps[m.i]) return null; n[m.i] = caps[m.i] }
  else if (m.k === 'empty') { if (s[m.i] === 0) return null; n[m.i] = 0 }
  else { const t = Math.min(s[m.i], caps[j] - s[j]); if (t === 0) return null; n[m.i] -= t; n[j] += t }
  return n
}

export const hasTarget = (s: Pair, target: number) => s[0] === target || s[1] === target

/** A shortest list of moves from `start` to a state holding `target`, or null if no sequence of moves gets there. */
export function solve(caps: Pair, start: Pair, target: number): Move[] | null {
  const key = (s: Pair) => `${s[0]},${s[1]}`
  const prev = new Map<string, [Move, string] | null>([[key(start), null]])
  const queue: Pair[] = [start]
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q]
    if (hasTarget(s, target)) {
      const path: Move[] = []
      let k = key(s)
      for (let p = prev.get(k); p; p = prev.get(k)) { path.unshift(p[0]); k = p[1] }
      return path
    }
    for (const m of MOVES) {
      const n = step(caps, s, m)
      if (n && !prev.has(key(n))) { prev.set(key(n), [m, key(s)]); queue.push(n) }
    }
  }
  return null
}

/** Fewest moves from empty jugs, or null when the board can't be done. */
export const par = (b: Board): number | null => solve([b[0], b[1]], [0, 0], b[2])?.length ?? null

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** Every amount either jug can ever hold, smallest first: the multiples of gcd(a, b) up to the bigger jug. */
export function amounts(a: number, b: number): number[] {
  const d = gcd(a, b), out: number[] = []
  for (let v = 0; v <= Math.max(a, b); v += d) out.push(v)
  return out
}

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * How boards are dealt at each level. Every board is generated: `big` is the
 * range of the bigger jug (the smaller is 2 litres or more), and a solvable
 * board's par must fall in `par`, so a level is set by how many moves best play
 * takes, not by how big the numbers look. `impossible` is the share of boards
 * that can't be done.
 *
 * Learn is for a first visit: small jugs, two to four moves, never impossible,
 * so the moves can be learnt before the gcd trap appears. From Medium on, an
 * impossible board never has one jug a whole multiple of the other (4 and 8
 * can't make 3 is too easy to see), so the gcd has to be found.
 */
export const RULES: Record<Level, { big: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Learn: { big: [4, 6], par: [2, 4], impossible: 0 },
  Easy: { big: [4, 9], par: [4, 6], impossible: 0.1 },
  Medium: { big: [7, 11], par: [8, 12], impossible: 0.2 },
  Hard: { big: [9, 15], par: [14, Infinity], impossible: 0.25 },
}

const pools = new Map<Level, { solvable: Board[]; impossible: Board[]; keys: Set<string> }>()

/**
 * Every board a level can deal, split into those that can be done (with par in
 * range) and those that can't. Each pool is worked out once by running the
 * exact solver on every candidate (a few hundred boards), so a board's par and
 * whether it can be done are always known, never guessed. A target is never 0,
 * never the size of a jug (one fill would win) and never more than the bigger
 * jug holds (that would be impossible for a dull reason).
 */
export function pool(level: Level): { solvable: Board[]; impossible: Board[]; keys: Set<string> } {
  const hit = pools.get(level)
  if (hit) return hit
  const r = RULES[level], solvable: Board[] = [], impossible: Board[] = []
  for (let b = r.big[0]; b <= r.big[1]; b++) for (let a = 2; a < b; a++) for (let t = 1; t < b; t++) {
    if (t === a) continue
    const p = par([a, b, t])
    if (p === null) { if (r.impossible > 0 && (level === 'Easy' || b % a !== 0)) impossible.push([a, b, t]) }
    else if (p >= r.par[0] && p <= r.par[1]) solvable.push([a, b, t])
  }
  const made = { solvable, impossible, keys: new Set([...solvable, ...impossible].map(bestKey)) }
  pools.set(level, made)
  return made
}

/**
 * A fresh board: impossible with the level's chance, otherwise a solvable one
 * whose par is in range. `avoid` (usually the board just played) is never
 * dealt twice in a row.
 */
export function generate(level: Level, rng: () => number = Math.random, avoid?: Board): Board {
  const { solvable, impossible } = pool(level)
  const from = rng() < RULES[level].impossible ? impossible : solvable
  const choices = avoid ? from.filter(b => bestKey(b) !== bestKey(avoid)) : from
  return choices[Math.floor(rng() * choices.length)]
}

/** How many different boards a level can deal that have 3 stars in `best`. */
export const threeStars = (best: Record<string, number>, level: Level) =>
  [...pool(level).keys].filter(k => (best[k] ?? 0) >= 3).length

/** Full Marks: 3 stars on this many different Hard boards. */
export const FULL_MARKS = 10

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 70 }
/** XP for clearing a board: harder levels are worth more, plus a bonus for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const bestKey = (b: Board) => `pour:${b[0]}-${b[1]}-${b[2]}`

/** Plain words for a move, used by hints and the replay. */
export const describe = (caps: Pair, m: Move) =>
  m.k === 'fill' ? `Fill the ${caps[m.i]} L jug` : m.k === 'empty' ? `Empty the ${caps[m.i]} L jug` : `Pour the ${caps[m.i]} L into the ${caps[1 - m.i]} L`

/**
 * Each jug has a little face, and its mood says what is happening to that jug
 * right now, so the board reads at a glance: an empty jug dozes, a brimming one
 * puffs its cheeks, the one you lift looks where it could pour. The face shows
 * only what the player can already see (how full the jug is, what it is doing),
 * never whether a move is a good one, so it never gives a hint away.
 */
export type JugMood = 'sleepy' | 'calm' | 'full' | 'lifted' | 'pouring' | 'gulping' | 'oops' | 'won' | 'happy'

export function jugMood(o: { amount: number; cap: number; lifted: boolean; flow: 'out' | 'in' | null; oops: boolean; end: 'won' | 'cheer' | null }): JugMood {
  if (o.end === 'won') return 'won'
  if (o.end === 'cheer') return 'happy'
  if (o.oops) return 'oops'
  if (o.flow === 'out') return 'pouring'
  if (o.flow === 'in') return 'gulping'
  if (o.lifted) return 'lifted'
  if (o.amount === o.cap) return 'full'
  return o.amount === 0 ? 'sleepy' : 'calm'
}
