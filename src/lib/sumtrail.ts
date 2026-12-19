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
 *
 * After a clear, numbers touching the trail that match one of its numbers pop
 * too (twins), then gravity: every number above a gap falls down its column
 * and new numbers drop in at the top. The next target comes from the settled
 * board, so it is fair in the same way.
 *
 * The ladder is the other way to play: targets go up by one from 10, a line
 * that misses ends the round, and the score is the highest target made.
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

// ---------------------------------------------------------------------------
// Pops and gravity
// ---------------------------------------------------------------------------

/**
 * Twins: when a trail clears, every number touching it that equals one of the
 * trail's numbers pops too. The trail's own cells never count. Every number
 * that can pop is on the board before the line is drawn, so pops reward the
 * choice of trail, never luck. Sorted by cell.
 */
export function pops(board: readonly number[], trail: readonly number[], n = N): number[] {
  if (trail.length < 2) return []
  const inTrail = new Set(trail), vals = new Set(trail.map(c => board[c]))
  const out = new Set<number>()
  for (const c of trail) for (const j of neighbours(c, n)) if (!inTrail.has(j) && vals.has(board[j])) out.add(j)
  return [...out].sort((a, b) => a - b)
}

/** XP for popped numbers, on top of the target's own XP. */
export const POP_XP = 1
export const popXp = (count: number) => count * POP_XP

/**
 * Gravity: once the cells in `gone` empty, which old cell each cell's number
 * comes from. In each column the numbers left fall to the bottom in the same
 * order; the cells above them get new numbers (−1). Depends only on which
 * cells emptied, not on the numbers.
 */
export function fall(gone: Iterable<number>, n = N): number[] {
  const out = new Set(gone)
  const src = new Array<number>(n * n).fill(-1)
  for (let col = 0; col < n; col++) {
    let to = n - 1
    for (let row = n - 1; row >= 0; row--) {
      const i = row * n + col
      if (!out.has(i)) src[to-- * n + col] = i
    }
  }
  return src
}

/** How many rows a new number at cell i starts above its place: the count of new numbers in its column, so it drops in from off the board. */
export const dropRows = (src: readonly number[], i: number, n = N) => {
  let k = 0
  for (let row = 0; row < n; row++) if (src[row * n + (i % n)] < 0) k++
  return k
}

/** After a clear: the cells in `gone` empty, the numbers above fall, and new numbers from 1 to 9 fill the top. `src` is fall's answer. */
export function collapse(rng: Rng, board: readonly number[], gone: Iterable<number>, n = N): { board: number[]; src: number[] } {
  const src = fall(gone, n)
  return { board: src.map(s => (s >= 0 ? board[s] : int(rng, RANGE[0], RANGE[1]))), src }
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

// ---------------------------------------------------------------------------
// The ladder
// ---------------------------------------------------------------------------

/** The ladder's first target. Targets go up by one after each clear. */
export const LADDER_START = 10
/** The ladder's opt-in clock. */
export const LADDER_CLOCK_MS = 90_000
/** Where the ladder's best target is kept, without and with the clock. */
export const LADDER_KEY = 'sumtrail:ladder'
export const LADDER_CLOCK_KEY = 'sumtrail:ladder:clock'
export const ladderKey = (clock: boolean) => (clock ? LADDER_CLOCK_KEY : LADDER_KEY)
/** XP for each target made on the ladder (as a one-star target on the climb), pops on top. */
export const LADDER_XP = 5
/** How many times the new numbers are rolled again before the ladder deals a fresh board. */
export const LADDER_TRIES = 200

/** Whether some trail of two or more numbers adds to exactly `target` on this board. */
export function reachable(board: readonly number[], target: number, n = N): boolean {
  const { ends, total, size } = coverings(board, target, n)
  for (let m = 1; m < size; m++) if (ends[m] && total[m] === target && (m & (m - 1))) return true
  return false
}

/**
 * A board built around a trail that makes the target: a random trail of just
 * enough cells (one cell per 6 of the target, at least 2), numbers 1–9 adding
 * to exactly the target, the rest random. The ladder's last resort; targets
 * stop at 16 × 9, the most a board can hold.
 */
export function builtBoard(rng: Rng, target: number, n = N): number[] {
  const t = Math.min(target, n * n * RANGE[1])
  const len = Math.min(n * n, Math.max(2, Math.ceil(t / 6), Math.ceil(t / RANGE[1])))
  const path = randomTrail(rng, len, n)
  const parts = path.map(() => 1)
  // One at a time onto a random part that still has room, so it always ends (the target is at most 9 per cell).
  for (let left = t - len; left > 0; left--) {
    const open = parts.flatMap((p, k) => (p < RANGE[1] ? [k] : []))
    parts[open[int(rng, 0, open.length - 1)]]++
  }
  const board = randomBoard(rng, n)
  path.forEach((c, k) => { board[c] = parts[k] })
  return board
}

/** The ladder's first board: a fresh deal on which some trail makes 10. */
export function ladderStart(rng: Rng, n = N): number[] {
  for (let k = 0; k < LADDER_TRIES; k++) { const b = randomBoard(rng, n); if (reachable(b, LADDER_START, n)) return b }
  return builtBoard(rng, LADDER_START, n)
}

/**
 * The board for the ladder's next target after a clear: gravity as on the
 * climb, with the new numbers rolled again until some trail makes the target
 * (up to LADDER_TRIES times), so every target is reachable on the board it
 * appears on. If that fails, a fresh deal (src null), and last a built board.
 * On random 4×4 boards every target up to 50 has a trail almost always, so the
 * fallbacks are for very high targets.
 */
export function ladderBoard(rng: Rng, board: readonly number[], gone: Iterable<number>, target: number, n = N): { board: number[]; src: number[] | null } {
  const g = [...gone]
  for (let k = 0; k < LADDER_TRIES; k++) {
    const c = collapse(rng, board, g, n)
    if (reachable(c.board, target, n)) return c
  }
  for (let k = 0; k < LADDER_TRIES; k++) { const b = randomBoard(rng, n); if (reachable(b, target, n)) return { board: b, src: null } }
  return { board: builtBoard(rng, target, n), src: null }
}

/** A ladder lift: hits go up a rung, a line of two or more that misses ends the round, a single number is a tap and does nothing. */
export const ladderLift = (board: readonly number[], chain: readonly number[], target: number): 'up' | 'miss' | 'none' =>
  hits(board, chain, target) ? 'up' : chain.length >= 2 ? 'miss' : 'none'

/** The ladder's score: the highest target made (0 before 10). */
export const ladderScore = (target: number) => (target > LADDER_START ? target - 1 : 0)
