import type { Rng } from './rng'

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
 */
export function solve(money: readonly number[], adj: readonly (readonly number[])[], maxTaps = 18): { par: number; sigma: number[] } | null {
  if (total(money) < 0) return null
  const n = money.length, sigma = new Array<number>(n).fill(0)
  const ok = () => adj.every((nb, v) => money[v] - nb.length * sigma[v] + nb.reduce((s, u) => s + sigma[u], 0) >= 0)
  const fill = (v: number, left: number): boolean => {
    if (v === n - 1) { sigma[v] = left; return ok() }
    for (let k = 0; k <= left; k++) { sigma[v] = k; if (fill(v + 1, left - k)) return true }
    sigma[v] = 0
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

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Villagers, loops, par range and the share of boards that can't be done.
 * Easy is 5 villagers with at most one loop and never impossible; Hard is 7
 * villagers with 3 loops, par 5 to 9, and about 3 in 10 can't be done.
 */
export const RULES: Record<Level, { n: number; genus: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Easy: { n: 5, genus: [0, 1], par: [2, 4], impossible: 0 },
  Medium: { n: 6, genus: [2, 2], par: [3, 6], impossible: 0.25 },
  Hard: { n: 7, genus: [3, 3], par: [5, 9], impossible: 0.3 },
}

export interface Board {
  level: Level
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
 * A random board for the level. `impossible` forces either kind; by default
 * the level's share decides. Amounts stay within ±9, it never starts solved,
 * and an impossible board looks like a real one (at least two villagers in
 * debt and two with money). It isn't the `avoid` board.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board, impossible?: boolean): Board {
  const R = RULES[level], ri = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
  const imp = impossible ?? rng() < R.impossible
  for (let tries = 0; tries < 20000; tries++) {
    const g = ri(R.genus[0], R.genus[1]), edges = randomGraph(R.n, g, rng), adj = adjacency(R.n, edges)
    let m = new Array<number>(R.n).fill(0)
    for (let i = imp ? 0 : g + ri(0, 1); i > 0; i--) m[ri(0, R.n - 1)]++
    for (let i = ri(R.par[0], R.par[1] + 1); i > 0; i--) m = tap(m, adj, ri(0, R.n - 1), -1)
    if (imp) for (let i = ri(1, 2); i > 0; i--) m[ri(0, R.n - 1)]--
    if (m.some(x => Math.abs(x) > 9) || solved(m)) continue
    let b: Board
    if (imp) {
      const debts = m.filter(x => x < 0).length
      if (debts < 2 || debts > R.n - 2 || m.filter(x => x > 0).length < 2) continue
      b = { level, n: R.n, edges, adj, money: m, par: null, sigma: [] }
    } else {
      const s = solve(m, adj, R.par[1])
      if (!s || s.par < R.par[0]) continue
      b = { level, n: R.n, edges, adj, money: m, par: s.par, sigma: s.sigma }
    }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/**
 * 3 stars at par, 2 within two taps, 1 otherwise; a board that can't be done
 * and was called out is worth 3. The second hint, or a wrong "Can't be done",
 * caps it at 2.
 */
export function starsFor(taps: number, par: number | null, capped: boolean): 1 | 2 | 3 {
  const s = par === null ? 3 : taps <= par ? 3 : taps <= par + 2 ? 2 : 1
  return (capped ? Math.min(s, 2) : s) as 1 | 2 | 3
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
/** XP for a board: harder levels are worth more, plus 20 for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => 30 + LEVEL_XP[level] + (stars === 3 ? 20 : 0)

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `dollar:${level}`
