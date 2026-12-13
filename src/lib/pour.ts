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

/** Classic is the fixed set of hand-picked boards below; Endless deals a fresh generated board every time. */
export const PACKS = ['Classic', 'Endless'] as const
export type Pack = (typeof PACKS)[number]

/**
 * The Classic pack: hand-picked boards. Learn teaches fill, pour and then empty on the classic
 * 3 and 5 litres. Each later level has one board that can't be done.
 */
export const BOARDS: Record<Level, readonly Board[]> = {
  Learn: [[3, 5, 2], [3, 5, 1], [3, 5, 4]],
  Easy: [[3, 7, 1], [2, 9, 5], [4, 7, 2]],
  Medium: [[5, 7, 3], [4, 9, 6], [3, 8, 4], [6, 10, 5]],
  Hard: [[7, 11, 9], [5, 13, 9], [9, 12, 4], [8, 13, 4]],
}

export const ENDLESS_LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type EndlessLevel = (typeof ENDLESS_LEVELS)[number]

/**
 * How Endless boards are dealt at each level. `big` is the range of the bigger
 * jug (the smaller is 2 litres or more). A solvable board's par must fall in
 * `par`, so the level is set by how many moves best play takes, not by how big
 * the numbers look. `impossible` is the share of boards that can't be done.
 * From Medium on, an impossible board never has one jug a whole multiple of the
 * other (4 and 8 can't make 3 is too easy to see), so the gcd has to be found.
 */
export const ENDLESS: Record<EndlessLevel, { big: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Easy: { big: [4, 9], par: [4, 6], impossible: 0.1 },
  Medium: { big: [7, 11], par: [8, 12], impossible: 0.2 },
  Hard: { big: [9, 15], par: [14, Infinity], impossible: 0.25 },
}

const pools = new Map<EndlessLevel, { solvable: Board[]; impossible: Board[] }>()

/**
 * Every board Endless can deal at a level, split into those that can be done
 * (with par in range) and those that can't. Each pool is worked out once by
 * running the exact solver on every candidate (a few hundred boards), so a
 * board's par and whether it can be done are always known, never guessed.
 * A target is never 0, never the size of a jug (one fill would win) and never
 * more than the bigger jug holds (that would be impossible for a dull reason).
 */
export function endlessPool(level: EndlessLevel): { solvable: Board[]; impossible: Board[] } {
  const hit = pools.get(level)
  if (hit) return hit
  const r = ENDLESS[level], solvable: Board[] = [], impossible: Board[] = []
  for (let b = r.big[0]; b <= r.big[1]; b++) for (let a = 2; a < b; a++) for (let t = 1; t < b; t++) {
    if (t === a) continue
    const p = par([a, b, t])
    if (p === null) { if (level === 'Easy' || b % a !== 0) impossible.push([a, b, t]) }
    else if (p >= r.par[0] && p <= r.par[1]) solvable.push([a, b, t])
  }
  const pool = { solvable, impossible }
  pools.set(level, pool)
  return pool
}

/**
 * A fresh Endless board: impossible with the level's chance, otherwise a
 * solvable one whose par is in range. `avoid` (usually the board just played)
 * is never dealt twice in a row.
 */
export function generate(level: EndlessLevel, rng: () => number = Math.random, avoid?: Board): Board {
  const pool = endlessPool(level)
  const from = rng() < ENDLESS[level].impossible ? pool.impossible : pool.solvable
  const choices = avoid ? from.filter(b => bestKey(b) !== bestKey(avoid)) : from
  return choices[Math.floor(rng() * choices.length)]
}

/**
 * Stars for a board: 3 at par, 2 within two moves of par, 1 otherwise. A board
 * that can't be done and was called out correctly is worth 3. Letting Pi make
 * a move caps the stars at 2.
 */
export function starsFor(moves: number, parMoves: number | null, piHelped: boolean): 1 | 2 | 3 {
  const s = parMoves === null ? 3 : moves <= parMoves ? 3 : moves <= parMoves + 2 ? 2 : 1
  return (piHelped ? Math.min(s, 2) : s) as 1 | 2 | 3
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 70 }
/** XP for clearing a board: harder levels are worth more, plus a bonus for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => 30 + LEVEL_XP[level] + (stars === 3 ? 20 : 0)

export const bestKey = (b: Board) => `pour:${b[0]}-${b[1]}-${b[2]}`

/** Plain words for a move, used by hints and the replay. */
export const describe = (caps: Pair, m: Move) =>
  m.k === 'fill' ? `Fill the ${caps[m.i]} L jug` : m.k === 'empty' ? `Empty the ${caps[m.i]} L jug` : `Pour the ${caps[m.i]} L into the ${caps[1 - m.i]} L`
