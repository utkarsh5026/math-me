import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * The Dollar Game: get every villager out of debt.
 *
 * Villagers sit on dots joined by lines, and each holds a whole number of
 * dollars; a negative amount is a debt. Tapping a villager makes them give $1
 * along each of their lines. You win when nobody is in debt.
 *
 * Two ideas to discover:
 * - A tap only moves money, so the total never changes. If the total is
 *   negative, somebody is always in debt: that board can't be done, and the
 *   reveal adds the money up to show it.
 * - The order of taps doesn't matter. Tapping v takes deg(v) from v and adds 1
 *   to each neighbour, and additions commute, so only how many times each
 *   villager taps counts. Debt partway through is fine.
 *
 * So a solution is a tap count sigma (one whole number per villager), and the
 * board it leaves is money − L·sigma, where L is the graph's Laplacian. Par is
 * the smallest sum of a sigma ≥ 0 that leaves nobody in debt, found exactly by
 * trying every sigma in order of its sum.
 *
 * Dot 0 is in the centre and the rest sit on a ring. Lines are only ring edges
 * and spokes to the centre, so they never cross. A board is a random spanning
 * tree of those lines plus `genus` more, so it has exactly `genus` loops.
 * Winnable boards start debt-free and are scrambled by running taps
 * backwards (each un-tap takes $1 from every neighbour), so there is always a
 * way back. Impossible boards are scrambled from all zeros and then lose $1
 * or $2, so their total is negative: the one reason a board can't be done
 * that a player can see. Boards with a total of 0 or more that still can't be
 * won (too little money for the loops) are never dealt, because proving them
 * takes more than adding up.
 */

/** Every line that may be drawn: a spoke from the centre to each ring dot, and the ring. */
export function candidates(n: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 1; i < n; i++) out.push([0, i], [i, (i % (n - 1)) + 1].sort((a, b) => a - b) as [number, number])
  return out
}

/** Dot positions in a 100 × 100 box: the centre, then the ring clockwise from the top. */
export function layout(n: number): [number, number][] {
  const pts: [number, number][] = [[50, 49]]
  for (let i = 0; i < n - 1; i++) {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / (n - 1)
    pts.push([+(50 + 34 * Math.cos(a)).toFixed(2), +(49 + 34 * Math.sin(a)).toFixed(2)])
  }
  return pts
}

/** Each dot's neighbours. */
export function adjacency(n: number, edges: readonly (readonly [number, number])[]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a) }
  return adj
}

/** A random spanning tree of the candidate lines (shuffled Kruskal), plus `extra` more lines. */
export function randomGraph(n: number, extra: number, rng: Rng): [number, number][] {
  const cand = candidates(n)
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]] }
  const parent = Array.from({ length: n }, (_, i) => i)
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])))
  const tree: [number, number][] = [], rest: [number, number][] = []
  for (const e of cand) {
    const a = find(e[0]), b = find(e[1])
    if (a !== b) { parent[a] = b; tree.push(e) } else rest.push(e)
  }
  return [...tree, ...rest.slice(0, extra)]
}

/** Villager v gives $1 along each line, `times` times (negative runs it backwards). Returns a new array. */
export function tap(money: readonly number[], adj: readonly (readonly number[])[], v: number, times = 1): number[] {
  const m = money.slice()
  m[v] -= adj[v].length * times
  for (const u of adj[v]) m[u] += times
  return m
}

export const total = (m: readonly number[]) => m.reduce((s, x) => s + x, 0)
export const solved = (m: readonly number[]) => m.every(x => x >= 0)

/**
 * Fewest taps that leave nobody in debt, or null if none within `maxTaps`.
 * Tries every tap count sigma ≥ 0 in order of its sum, so the first hit is
 * the minimum. A negative total is null at once: taps keep the total, and
 * nobody in debt needs a total of 0 or more.
 *
 * The search fills in sigma one villager at a time and drops a branch as soon
 * as some villager can't end at $0 or more even if every tap still to be
 * shared out landed on their side: a villager whose lines are all filled in
 * gets nothing more, and one with lines still open gets at most the taps left.
 * Nothing it drops could have worked, so the first hit is still the minimum.
 */
export function solve(money: readonly number[], adj: readonly (readonly number[])[], maxTaps = 30): { par: number; sigma: number[] } | null {
  if (total(money) < 0) return null
  const n = money.length, sigma = new Array<number>(n).fill(0)
  /** got[v]: $ villager v gets from the neighbours filled in so far. */
  const got = new Array<number>(n).fill(0)
  /** open[i][v]: after villagers 0..i are filled in, does v still have a neighbour (or itself) to fill in? */
  const open = Array.from({ length: n }, (_, i) => adj.map((nb, v) => v > i || nb.some(u => u > i)))
  const deg = adj.map(nb => nb.length)
  const fits = (i: number, left: number) => {
    for (let v = 0; v < n; v++) {
      const now = money[v] + got[v] - (v <= i ? deg[v] * sigma[v] : 0)
      if (now + (open[i][v] ? left : 0) < 0) return false
    }
    return true
  }
  const fill = (i: number, left: number): boolean => {
    for (let k = i === n - 1 ? left : 0; k <= left; k++) {
      sigma[i] = k
      for (const u of adj[i]) got[u] += k
      const ok = fits(i, left - k) && (i === n - 1 || fill(i + 1, left - k))
      for (const u of adj[i]) got[u] -= k
      if (ok) return true
    }
    sigma[i] = 0
    return false
  }
  for (let s = 0; s <= maxTaps; s++) if (fill(0, s)) return { par: s, sigma: sigma.slice() }
  return null
}

/** The hint's villager: one who taps the most times in a shortest finish from here (the first, on a tie). */
export function hintTap(money: readonly number[], adj: readonly (readonly number[])[]): number | null {
  const s = solve(money, adj)
  if (!s || s.par === 0) return null
  return s.sigma.indexOf(Math.max(...s.sigma))
}

/**
 * The "where to look" hint: a villager who never has to give in a shortest
 * finish from here (the richest such, so it rules out a tempting one). There
 * always is one: if everybody gives once, every line carries $1 each way and
 * nothing changes, so a finish where everybody gives could drop a round.
 * Null when it's already solved or can't be done.
 */
export function sitsOut(money: readonly number[], adj: readonly (readonly number[])[]): number | null {
  const s = solve(money, adj)
  if (!s || s.par === 0) return null
  return s.sigma.reduce((a, k, v) => (k === 0 && (a < 0 || money[v] > money[a]) ? v : a), -1)
}

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

export interface Rung {
  /** Villagers. */
  n: number
  /** Loops (lines beyond a tree), lowest and highest. */
  genus: readonly [number, number]
  /** Fewest taps, lowest and highest. */
  par: readonly [number, number]
  /** Share of boards that can't be done. */
  impossible: number
  /**
   * Money on a winnable board, as its total minus its loops (never below $0
   * in all). A total of at least the loops can always be won (Baker and
   * Norine's Riemann–Roch for graphs), so 0 or 1 leaves room to spare; below
   * 0 the money is tight and only a few tap counts work (at a total of $0,
   * exactly one, up to everyone tapping alike).
   */
  spare: readonly [number, number]
  /** Dollars taken from a scrambled $0 village to make one that can't be done: 1 makes the total just −$1, which is easy to miss. */
  drop: readonly [number, number]
}

/**
 * The difficulty ladder. A run climbs a rung after a board done at par with
 * no help and steps down after a 1-star or helped one (see `nextRung`), so it
 * settles where the player hits par about as often as not. Each level is a
 * band of rungs: Easy opens on a newcomer's board and never deals an
 * impossible one; Hard tops out at 7 villagers with 5 or 6 loops, tight
 * money and par 11 to 15.
 */
export const LADDER: readonly Rung[] = [
  { n: 5, genus: [0, 1], par: [2, 4], impossible: 0, spare: [0, 1], drop: [1, 2] },
  { n: 5, genus: [1, 1], par: [3, 5], impossible: 0, spare: [0, 1], drop: [1, 2] },
  { n: 6, genus: [1, 2], par: [4, 6], impossible: 0, spare: [-1, 1], drop: [1, 2] },
  { n: 6, genus: [2, 2], par: [4, 7], impossible: 0.25, spare: [0, 1], drop: [1, 2] },
  { n: 6, genus: [2, 3], par: [5, 8], impossible: 0.25, spare: [-1, 0], drop: [1, 2] },
  { n: 7, genus: [3, 3], par: [6, 9], impossible: 0.3, spare: [-1, 0], drop: [1, 1] },
  { n: 7, genus: [3, 4], par: [7, 10], impossible: 0.3, spare: [-2, 0], drop: [1, 1] },
  { n: 7, genus: [4, 4], par: [8, 12], impossible: 0.3, spare: [-3, 0], drop: [1, 1] },
  { n: 7, genus: [4, 5], par: [10, 13], impossible: 0.3, spare: [-4, -1], drop: [1, 1] },
  { n: 7, genus: [5, 6], par: [11, 15], impossible: 0.3, spare: [-6, -2], drop: [1, 1] },
]

/** Each level's first and last rung. */
export const BANDS: Record<Level, readonly [number, number]> = { Easy: [0, 2], Medium: [3, 5], Hard: [6, 9] }

/** The level a rung belongs to. */
export const levelOf = (rung: number): Level => LEVELS.find(l => rung <= BANDS[l][1])!

/** A rung kept inside its level's band (a saved one may be stale). */
export const clampRung = (level: Level, rung: number) => Math.min(BANDS[level][1], Math.max(BANDS[level][0], Math.round(rung) || 0))

/**
 * The next board's rung: up one after 3 stars with no help (par, or a proof
 * nobody was told), down one after 1 star or with the stars capped, else the
 * same. It never leaves the level's band.
 */
export function nextRung(rung: number, stars: number, capped: boolean): number {
  const step = capped || stars <= 1 ? -1 : stars === 3 ? 1 : 0
  return clampRung(levelOf(rung), rung + step)
}

export interface Board {
  level: Level
  rung: number
  n: number
  edges: readonly (readonly [number, number])[]
  adj: readonly (readonly number[])[]
  money: readonly number[]
  /** Fewest taps, or null when the total is negative and it can't be done. */
  par: number | null
  /** How many times each villager taps in a shortest finish (empty when it can't be done). */
  sigma: readonly number[]
}

const same = (a: Board, b: Board) => a.money.join() === b.money.join() && a.edges.join() === b.edges.join()

/**
 * A random board for the rung (a level's name means its first rung).
 * `impossible` forces either kind; by default the rung's share decides.
 * Amounts stay within ±9, it never starts solved, and an impossible board
 * looks like a real one (at least two villagers in debt and two with money).
 * It isn't the `avoid` board.
 */
export function generate(rung: number | Level, rng: Rng = Math.random, avoid?: Board, impossible?: boolean): Board {
  const r = typeof rung === 'number' ? rung : BANDS[rung][0], R = LADDER[r], level = levelOf(r)
  const ri = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
  const imp = impossible ?? rng() < R.impossible
  for (let tries = 0; tries < 50000; tries++) {
    const g = ri(R.genus[0], R.genus[1]), edges = randomGraph(R.n, g, rng), adj = adjacency(R.n, edges)
    let m = new Array<number>(R.n).fill(0)
    for (let i = imp ? 0 : Math.max(0, g + ri(R.spare[0], R.spare[1])); i > 0; i--) m[ri(0, R.n - 1)]++
    for (let i = ri(R.par[0], R.par[1] + 1); i > 0; i--) m = tap(m, adj, ri(0, R.n - 1), -1)
    if (imp) for (let i = ri(R.drop[0], R.drop[1]); i > 0; i--) m[ri(0, R.n - 1)]--
    if (m.some(x => Math.abs(x) > 9) || solved(m)) continue
    let b: Board
    if (imp) {
      const debts = m.filter(x => x < 0).length
      if (debts < 2 || debts > R.n - 2 || m.filter(x => x > 0).length < 2) continue
      b = { level, rung: r, n: R.n, edges, adj, money: m, par: null, sigma: [] }
    } else {
      const s = solve(m, adj, R.par[1])
      if (!s || s.par < R.par[0]) continue
      b = { level, rung: r, n: R.n, edges, adj, money: m, par: s.par, sigma: s.sigma }
    }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no board found on rung ${r}`)
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
/** XP for a board: harder levels are worth more, plus 10 for each rung climbed within the level, plus 20 for 3 stars. */
export const xpForBoard = (rung: number, stars: number) => {
  const level = levelOf(rung)
  return boardXp(LEVEL_XP[level] + 10 * (rung - BANDS[level][0]), stars)
}

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `dollar:${level}`
