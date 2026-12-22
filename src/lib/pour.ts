/**
 * Pour: the jug measuring puzzle, with two jugs or (on the Trio level) three.
 *
 * Unmarked jugs hold set amounts. A move fills a jug from the tap, empties it
 * into the sink, or pours one jug into another until the first is empty or
 * the second is full. The goal is exactly `target` litres in any one jug. A
 * state is the list of amounts, one per jug.
 *
 * There are at most (a+1)(b+1)(c+1) states, so a breadth-first search finds
 * the fewest moves (par), the next move of a shortest route (Pi's hint) and
 * whether the target can be made at all. Some boards can't be done, and
 * saying so is part of the game: every amount the jugs can hold is a multiple
 * of the gcd of their sizes, so 6 and 10 litres can never make 5.
 *
 * With three jugs the gcd is of all three, and that is the Trio level's trap:
 * 6, 10 and 15 share no factor, although every pair of them does (2, 3 and 5).
 * No two of those jugs alone can make 1 litre, but all three can.
 */

import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

export type Pair = [number, number]
export type Kind = 'fill' | 'empty' | 'pour'
/**
 * `fill` and `empty` act on jug `i`; `pour` pours jug `i` into jug `j`. With
 * two jugs `j` may be left out: it is the other jug.
 */
export interface Move { k: Kind; i: number; j?: number }
/** The jug sizes, then the target: [a, b, target] or, on Trio, [a, b, c, target]. */
export type Board = readonly number[]

/** The two-jug moves, in the order the solver tries them. */
export const MOVES: readonly Move[] = [
  { k: 'fill', i: 0 }, { k: 'fill', i: 1 }, { k: 'empty', i: 0 }, { k: 'empty', i: 1 }, { k: 'pour', i: 0 }, { k: 'pour', i: 1 },
]

/** The jug a pour goes into. */
export const into = (m: Move) => m.j ?? 1 - m.i

/** Every move with `n` jugs: fills, empties, then every pour from one jug into another. */
export function movesFor(n: number): readonly Move[] {
  if (n === 2) return MOVES
  const out: Move[] = []
  for (let i = 0; i < n; i++) out.push({ k: 'fill', i })
  for (let i = 0; i < n; i++) out.push({ k: 'empty', i })
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) out.push({ k: 'pour', i, j })
  return out
}

/** The state after a move, or null when the move changes nothing (filling a full jug, pouring into a full one…). */
export function step<S extends readonly number[]>(caps: readonly number[], s: S, m: Move): S | null {
  const n = [...s]
  if (m.k === 'fill') { if (s[m.i] === caps[m.i]) return null; n[m.i] = caps[m.i] }
  else if (m.k === 'empty') { if (s[m.i] === 0) return null; n[m.i] = 0 }
  else { const j = into(m), t = Math.min(s[m.i], caps[j] - s[j]); if (t === 0) return null; n[m.i] -= t; n[j] += t }
  return n as unknown as S
}

export const hasTarget = (s: readonly number[], target: number) => s.includes(target)

/** A shortest list of moves from `start` to a state holding `target`, or null if no sequence of moves gets there. */
export function solve(caps: readonly number[], start: readonly number[], target: number): Move[] | null {
  const moves = movesFor(caps.length)
  const key = (s: readonly number[]) => s.join()
  const prev = new Map<string, [Move, string] | null>([[key(start), null]])
  const queue: (readonly number[])[] = [start]
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q]
    if (hasTarget(s, target)) {
      const path: Move[] = []
      let k = key(s)
      for (let p = prev.get(k); p; p = prev.get(k)) { path.unshift(p[0]); k = p[1] }
      return path
    }
    for (const m of moves) {
      const n = step(caps, s, m)
      if (n && !prev.has(key(n))) { prev.set(key(n), [m, key(s)]); queue.push(n) }
    }
  }
  return null
}

/** A pour that ends on the target: jug `i` holding `from` poured into jug `j` holding `to`. */
export interface LastPour { i: number; j: number; from: number; to: number }

/**
 * The "where to look" hint: what the jugs hold just before the pour that makes
 * the target, so the player can work backwards. On a board that can be done
 * it's the end of a shortest route from `s`. On one that can't, it's a pour
 * that would work if those amounts could be made, so the hint looks the same
 * and never says which kind of board this is: a full smaller jug d goes into
 * the biggest jug c, which either had target − d in it, or had just enough
 * room to leave the target behind in d.
 *
 * Null only when the target is a jug's own size, or already there.
 */
export function lastPour(caps: readonly number[], s: readonly number[], target: number): LastPour | null {
  if (caps.includes(target) || hasTarget(s, target)) return null
  const path = solve(caps, s, target)
  if (path) {
    // Fills and empties only ever leave a jug full or empty, so the last move is a pour.
    const m = path[path.length - 1], j = into(m)
    const before = path.slice(0, -1).reduce<readonly number[]>((at, x) => step(caps, at, x)!, s)
    return { i: m.i, j, from: before[m.i], to: before[j] }
  }
  const j = caps.indexOf(Math.max(...caps)), i = caps.findIndex((_, x) => x !== j), d = caps[i]
  return { i, j, from: d, to: target > d ? target - d : caps[j] - (d - target) }
}

/** The jug sizes and the target of a board. */
export const capsOf = (b: Board): number[] => b.slice(0, -1)
export const targetOf = (b: Board): number => b[b.length - 1]

/** Fewest moves from empty jugs, or null when the board can't be done. */
export const par = (b: Board): number | null => solve(capsOf(b), capsOf(b).map(() => 0), targetOf(b))?.length ?? null

/**
 * One search from empty jugs that gives the fewest moves to every amount at
 * once: `out[v]` is par for target v, or null when v can't be made. Used to
 * build the Trio pool with one search per set of jugs instead of one per target.
 */
export function parsFrom(caps: readonly number[]): (number | null)[] {
  const moves = movesFor(caps.length), out: (number | null)[] = Array(Math.max(...caps) + 1).fill(null)
  const start = caps.map(() => 0), dist = new Map([[start.join(), 0]]), queue = [start]
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q], d = dist.get(s.join())!
    for (const v of s) out[v] ??= d
    for (const m of moves) {
      const n = step(caps, s, m)
      if (n && !dist.has(n.join())) { dist.set(n.join(), d + 1); queue.push(n) }
    }
  }
  return out
}

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
/** The gcd of every jug size. */
export const gcdOf = (xs: readonly number[]) => xs.reduce(gcd, 0)

/** Every amount any jug can ever hold, smallest first: the multiples of the jugs' gcd up to the biggest jug. */
export function amounts(...caps: number[]): number[] {
  const d = gcdOf(caps), out: number[] = []
  for (let v = 0; v <= Math.max(...caps); v += d) out.push(v)
  return out
}

/** Whether two jugs on their own (the others never touched) can make `t`: the two-jug rule. */
export const pairCan = (x: number, y: number, t: number) => t <= Math.max(x, y) && t % gcd(x, y) === 0

/**
 * Why each pair of jugs can't make the target on its own, for the Trio reveal:
 * `step` when the target isn't a multiple of the pair's gcd (6 and 10 go up in
 * 2s), `small` when it is but neither jug is big enough to hold it.
 */
export function pairReasons(caps: readonly number[], target: number): { pair: Pair; why: 'step' | 'small' | 'can'; g: number }[] {
  const out: { pair: Pair; why: 'step' | 'small' | 'can'; g: number }[] = []
  for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
    const x = caps[i], y = caps[j], g = gcd(x, y)
    out.push({ pair: [x, y], g, why: target % g !== 0 ? 'step' : target > Math.max(x, y) ? 'small' : 'can' })
  }
  return out
}

/**
 * The Trio trap: three jugs where every pair shares a factor but all three
 * don't, like 6, 10 and 15. Checking pairs says "can't be done"; the gcd of
 * all three says otherwise. Solving one earns the All Three badge.
 */
export const pairsTrap = (caps: readonly number[]) => caps.length === 3 && gcdOf(caps) === 1 && pairReasons(caps, 0).every(r => r.g > 1)

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard', 'Trio'] as const
export type Level = (typeof LEVELS)[number]
/** The two-jug levels; Trio is the three-jug one. */
export const PAIR_LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const satisfies readonly Level[]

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
 *
 * Trio has three jugs, and `big` is the range of the biggest. A solvable Trio
 * board always needs all three: no two jugs alone can make the target, so the
 * third jug is never a spare. Trap boards (see pairsTrap) are always in, even
 * below the par range, because the trap is the point of the level. An impossible one has no jug a whole multiple of
 * another, so the gcd of all three has to be found.
 */
export const RULES: Record<Level, { big: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Learn: { big: [4, 6], par: [2, 4], impossible: 0 },
  Easy: { big: [4, 9], par: [4, 6], impossible: 0.1 },
  Medium: { big: [7, 11], par: [8, 12], impossible: 0.2 },
  Hard: { big: [9, 15], par: [14, Infinity], impossible: 0.25 },
  Trio: { big: [9, 18], par: [5, Infinity], impossible: 0.25 },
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
  if (level === 'Trio') trioBoards(solvable, impossible)
  else for (let b = r.big[0]; b <= r.big[1]; b++) for (let a = 2; a < b; a++) for (let t = 1; t < b; t++) {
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
 * Every Trio candidate: jugs a < b < c with c in the level's range and a of 2
 * litres or more, and a target that is no jug's size. Solvable boards need all
 * three jugs and have par in range (trap boards at any par); impossible ones break the gcd of all three
 * (which, tested against brute force, is exactly when they can't be done) and
 * have no jug a whole multiple of another.
 */
function trioBoards(solvable: Board[], impossible: Board[]) {
  const r = RULES.Trio
  for (let c = r.big[0]; c <= r.big[1]; c++) for (let b = 3; b < c; b++) for (let a = 2; a < b; a++) {
    const g = gcdOf([a, b, c]), plain = c % a !== 0 && c % b !== 0 && b % a !== 0
    let pars: (number | null)[] | undefined
    for (let t = 1; t < c; t++) {
      if (t === a || t === b) continue
      if (t % g !== 0) { if (plain) impossible.push([a, b, c, t]); continue }
      if (pairCan(a, b, t) || pairCan(a, c, t) || pairCan(b, c, t)) continue
      pars ??= parsFrom([a, b, c])
      const p = pars[t]!
      if ((p >= r.par[0] && p <= r.par[1]) || pairsTrap([a, b, c])) solvable.push([a, b, c, t])
    }
  }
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

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 70, Trio: 60 }
/** XP for clearing a board: harder levels are worth more, plus a bonus for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const bestKey = (b: Board) => `pour:${b.join('-')}`

/** Plain words for a move, used by hints and the replay. */
export const describe = (caps: readonly number[], m: Move) =>
  m.k === 'fill' ? `Fill the ${caps[m.i]} L jug` : m.k === 'empty' ? `Empty the ${caps[m.i]} L jug` : `Pour the ${caps[m.i]} L into the ${caps[into(m)]} L`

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
