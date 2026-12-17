import { int, type Rng } from './rng'

/**
 * Sum Trail: a 4×4 board of numbers 1–9. Draw one line through touching
 * numbers (diagonals count) whose total is exactly the target, then lift to
 * clear them. A run is ten targets, scored with stars against par.
 *
 * Par is the most numbers any trail can use to make the target, worked out by
 * an exact search over every trail on the board. Small numbers stretch a
 * trail and big ones end it, so finding the longest one is the puzzle.
 *
 * Every target is the total of a real trail of three or more numbers, and no
 * single number or touching pair makes it, so it always takes adding. The run
 * climbs by how many different longest trails a target has: many at first,
 * then a few, then two or three, and target 10 (the hunt) has exactly one.
 *
 * Numbers are positive, so a trail's total only grows: once it passes the
 * target it can never come back.
 */

export const N = 4

/** Which numbers fill the board. */
export const RANGE = [1, 9] as const

/** Targets in one run. The last one is the hunt. */
export const RUN = 10
/** Seconds on one target before hints are offered (an overshoot offers them at once). */
export const HINT_AFTER_MS = 20_000
/** Where the run's best total of stars is kept. */
export const BEST_KEY = 'sumtrail:stars'

/** Cells are numbered 0..n²−1 row by row. Two cells touch if they are next to each other, diagonals included. */
export function touching(a: number, b: number, n = N): boolean {
  return Math.max(Math.abs((a % n) - (b % n)), Math.abs(Math.floor(a / n) - Math.floor(b / n))) === 1
}

/** The cells touching cell i. */
export function neighbours(i: number, n = N): number[] {
  const out: number[] = []
  for (let j = 0; j < n * n; j++) if (touching(i, j, n)) out.push(j)
  return out
}

/** A trail is one or more distinct cells on the board, each touching the one before. */
export function isTrail(path: readonly number[], n = N): boolean {
  if (path.length === 0) return false
  if (path.some(i => !Number.isInteger(i) || i < 0 || i >= n * n)) return false
  if (new Set(path).size !== path.length) return false
  return path.every((c, k) => k === 0 || touching(path[k - 1], c, n))
}

export const trailSum = (board: readonly number[], path: readonly number[]) => path.reduce((s, i) => s + board[i], 0)

export function randomBoard(rng: Rng, n = N): number[] {
  return Array.from({ length: n * n }, () => int(rng, RANGE[0], RANGE[1]))
}

/**
 * A random trail of exactly `len` cells: a walk that never revisits a cell.
 * A walk can trap itself in a corner, so it starts again until it fits.
 */
export function randomTrail(rng: Rng, len: number, n = N, start?: number): number[] {
  for (;;) {
    const path = [start ?? int(rng, 0, n * n - 1)]
    while (path.length < len) {
      const open = neighbours(path[path.length - 1], n).filter(j => !path.includes(j))
      if (!open.length) break
      path.push(open[int(rng, 0, open.length - 1)])
    }
    if (path.length === len) return path
  }
}

/** After a clear: the cleared cells get new numbers, every other cell stays. */
export function refill(rng: Rng, board: readonly number[], cleared: readonly number[]): number[] {
  const gone = new Set(cleared)
  return board.map((v, i) => (gone.has(i) ? int(rng, RANGE[0], RANGE[1]) : v))
}

// ---------------------------------------------------------------------------
// The exact search
// ---------------------------------------------------------------------------

/**
 * Every set of cells a trail can cover, with its total at most `cap`.
 *
 * A trail's total depends only on which cells it uses, not their order, so
 * the search works on sets of cells (bitmasks) rather than on paths: for each
 * set it keeps which cells a trail through exactly that set can end on. A set
 * grows by one cell touching one of those ends. Listing paths instead blows up
 * on boards of small numbers (a 4×4 board of 1s has millions of paths but only
 * 65,536 sets). Boards are at most 4×4, so a set fits in 16 bits.
 *
 * `ends[mask]` is a bitmask of the cells a trail covering `mask` can end on
 * (0 if no trail covers exactly those cells); `total[mask]` is their sum.
 */
function coverings(board: readonly number[], cap: number, n: number) {
  const size = 1 << (n * n)
  const nb = Array.from({ length: n * n }, (_, i) => neighbours(i, n).reduce((m, j) => m | (1 << j), 0))
  const total = new Int32Array(size)
  for (let m = 1; m < size; m++) { const low = 31 - Math.clz32(m & -m); total[m] = total[m & (m - 1)] + board[low] }
  const ends = new Uint16Array(size)
  for (let i = 0; i < n * n; i++) if (board[i] <= cap) ends[1 << i] = 1 << i
  // Adding a cell only makes a mask bigger, so counting up visits every set after all its smaller ones.
  for (let m = 1; m < size; m++) {
    let e = ends[m]
    while (e) {
      const last = 31 - Math.clz32(e & -e)
      e &= e - 1
      let open = nb[last] & ~m
      while (open) {
        const j = 31 - Math.clz32(open & -open)
        open &= open - 1
        const next = m | (1 << j)
        if (total[next] <= cap) ends[next] |= 1 << j
      }
    }
  }
  return { ends, total, size, nb }
}

const cellsIn = (mask: number) => { let c = 0; for (let m = mask; m; m &= m - 1) c++; return c }

/**
 * The totals a fair target can be: made by some trail of three or more
 * numbers, but by no single number and no touching pair. For each, how many
 * different longest trails make it. "Different" means a different set of
 * cells: a trail drawn backwards, or the same cells in another order, is the
 * same trail to the player, since it clears the same numbers.
 */
export function fairTotals(board: readonly number[], cap: number, n = N): Map<number, number> {
  const { ends, total, size } = coverings(board, cap, n)
  const best = new Map<number, { par: number; ways: number }>()
  const pairs = new Set<number>()
  for (let m = 1; m < size; m++) {
    if (!ends[m]) continue
    const len = cellsIn(m), t = total[m]
    if (len === 2) pairs.add(t)
    if (len < 3) continue
    const e = best.get(t)
    if (!e || len > e.par) best.set(t, { par: len, ways: 1 })
    else if (len === e.par) e.ways++
  }
  const out = new Map<number, number>()
  for (const [t, e] of best) if (!pairs.has(t) && !board.includes(t)) out.set(t, e.ways)
  return out
}

export interface Solution {
  /** The most numbers a trail making the target can use. 0 if no trail makes it. */
  par: number
  /** How many different longest trails there are (different sets of cells). */
  parWays: number
  /** One longest trail, its set picked at random among them: what hints point at and what the par reveal draws. */
  trail: number[]
  /** Cells in no longest trail: hint 1 fades these. */
  dead: number[]
}

/** Everything about one target on one board, from an exact search over every set of cells a trail can cover. */
export function solve(rng: Rng, board: readonly number[], target: number, n = N): Solution {
  const { ends, total, size, nb } = coverings(board, target, n)
  let par = 0, ways = 0, inPar = 0, pick = 0
  for (let m = 1; m < size; m++) {
    if (!ends[m] || total[m] !== target) continue
    const len = cellsIn(m)
    if (len < 2 || len < par) continue
    if (len > par) { par = len; ways = 0; inPar = 0 }
    ways++
    inPar |= m
    // Reservoir sampling: every longest set is equally likely to be the one shown.
    if (rng() * ways < 1) pick = m
  }
  // Walk the picked set back to front: end on a cell a trail can end on, then
  // step to a cell the rest of the set can end on that touches it.
  const trail: number[] = []
  const choose = (bits: number) => {
    const opts: number[] = []
    for (let b = bits; b; b &= b - 1) opts.push(31 - Math.clz32(b & -b))
    return opts[int(rng, 0, opts.length - 1)]
  }
  for (let m = pick, can = par ? ends[pick] : 0; can; ) {
    const c = choose(can)
    trail.unshift(c)
    m &= ~(1 << c)
    can = m ? ends[m] & nb[c] : 0
  }
  const dead = board.map((_, i) => i).filter(i => !(inPar & (1 << i)))
  return { par, parWays: ways, trail, dead }
}

// ---------------------------------------------------------------------------
// The climb
// ---------------------------------------------------------------------------

export interface Rung {
  label: string
  /** How many different longest trails a target on this rung has. */
  ways: readonly [number, number]
  /** How big its target is. */
  target: readonly [number, number]
}

/**
 * Targets 1–3, 4–6, 7–9 and 10. Bigger targets take longer trails, so the
 * targets grow a little as the longest trails get scarcer. The hunt is capped
 * at 32 so its par stays around 7 to 9 numbers.
 */
export const RUNGS: readonly Rung[] = [
  { label: 'Lots', ways: [11, Infinity], target: [14, 24] },
  { label: 'A few', ways: [4, 10], target: [18, 30] },
  { label: '2 or 3', ways: [2, 3], target: [20, 32] },
  { label: 'Only one', ways: [1, 1], target: [22, 32] },
]
export const HUNT_CAP = 32
const CAP = Math.max(...RUNGS.map(r => r.target[1]))

/** The rung of the k-th target of a run (0-based). */
export const rungOf = (k: number) => (k < 3 ? 0 : k < 6 ? 1 : k < 9 ? 2 : 3)
/** Which rung a number of longest trails belongs to. */
export const rungForWays = (ways: number) => Math.max(0, RUNGS.findIndex(r => ways >= r.ways[0] && ways <= r.ways[1]))

/**
 * A target for the k-th target of a run. It is taken from the rung's range
 * when the board has one there; otherwise from the rung below, and so on.
 * `rung` says which rung's range it came from. Should no rung fit, any fair
 * total will do (rung −1), and there always is one: extend
 * the board's biggest touching pair by any neighbour, and that trail of three
 * beats every pair and every single number (and is at most 27).
 */
export function pickTarget(rng: Rng, board: readonly number[], k: number, n = N): { target: number; rung: number } {
  const all = [...fairTotals(board, CAP, n)].sort((a, b) => a[0] - b[0])
  for (let r = rungOf(k); r >= 0; r--) {
    const { ways, target } = RUNGS[r]
    const fit = all.filter(([t, w]) => t >= target[0] && t <= target[1] && w >= ways[0] && w <= ways[1])
    if (fit.length) return { target: fit[int(rng, 0, fit.length - 1)][0], rung: r }
  }
  return { target: all[int(rng, 0, all.length - 1)][0], rung: -1 }
}

/**
 * The hunt's board: a fresh deal, kept only when it has a target on the hunt's
 * rung (one longest trail, 22 to 32). About four boards in five do, so this
 * takes one or two deals; after 200 misses (never seen) the last deal is used
 * and pickTarget falls back to an easier rung.
 */
export function huntBoard(rng: Rng, n = N): number[] {
  const { ways, target } = RUNGS[3]
  let board = randomBoard(rng, n)
  for (let tries = 1; tries < 200; tries++) {
    if ([...fairTotals(board, target[1], n)].some(([t, w]) => t >= target[0] && w >= ways[0] && w <= ways[1])) break
    board = randomBoard(rng, n)
  }
  return board
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export type Step =
  | { kind: 'ignore' }
  | { kind: 'undo'; chain: number[] }
  | { kind: 'extend'; chain: number[]; sum: number }
  | { kind: 'over'; chain: number[]; sum: number }

/**
 * The pen moved onto `cell`. Drawing back onto the cell before the last one
 * undoes the last step. A cell already in the trail, or one that doesn't touch
 * the end of it, is ignored. Anything else joins, and if the total passes the
 * target that is an overshoot.
 */
export function step(board: readonly number[], chain: readonly number[], cell: number, target: number, n = N): Step {
  const last = chain[chain.length - 1]
  if (chain.length === 0 || cell === last) return { kind: 'ignore' }
  if (chain.length > 1 && cell === chain[chain.length - 2]) return { kind: 'undo', chain: chain.slice(0, -1) }
  if (chain.includes(cell) || !touching(last, cell, n)) return { kind: 'ignore' }
  const next = [...chain, cell]
  const sum = trailSum(board, next)
  return { kind: sum > target ? 'over' : 'extend', chain: next, sum }
}

/** Lifting the pen clears the trail when it is two or more numbers and hits the target exactly. */
export const hits = (board: readonly number[], chain: readonly number[], target: number) =>
  chain.length >= 2 && trailSum(board, chain) === target

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/**
 * Hints, in order: fade the numbers in no longest trail (free), ring where a
 * longest trail starts, then show its first step. The most stars a target can
 * still earn after `used` hints.
 */
export const HINTS = 3
export const starCap = (used: number) => (used >= 3 ? 1 : used >= 2 ? 2 : 3)

/** Stars for a trail of `len` numbers: 3 at par, 2 one short, 1 otherwise, capped by the hints used. */
export const starsFor = (len: number, par: number, hintsUsed = 0) =>
  Math.min(len >= par ? 3 : len === par - 1 ? 2 : 1, starCap(hintsUsed))

/** XP for one target: 5 per star, and 10 more for 3 stars (par, without a hint that gives a move away). */
export const xpForTarget = (stars: number) => 5 * stars + (stars === 3 ? 10 : 0)

/** What the par reveal shows after a clear: the old board, the trail drawn, and a longest trail for that target. */
export interface Reveal { board: number[]; target: number; mine: number[]; trail: number[]; par: number }
