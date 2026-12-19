import { int, type Rng } from './rng'

/**
 * Sum Trail's clear-the-board puzzles: a small board (3×3 or 4×3) and one
 * target. Every trail you draw must add to exactly the target, and the level is
 * done when the board is empty. Par is the fewest trails that clear it.
 *
 * With one fixed target and nothing else leaving the board, the number of
 * trails would always be the board's total divided by the target, so "fewest"
 * would mean nothing. Twins make it mean something: when a trail clears, every
 * number touching it that equals one of its numbers pops too, for free. Under
 * the `fall` rules the numbers above a gap then fall down their column (no new
 * numbers come in), so which trail you take first changes who touches whom.
 *
 * Three rule sets, for the lab:
 * - `fall`: twins pop, then gravity. No new numbers.
 * - `still`: twins pop, but nothing moves: cleared cells stay empty holes.
 * - `split`: no twins, no gravity. The board must be cut into trails that each
 *   make the target, so the count is fixed and the only question is whether
 *   you can.
 *
 * Par comes from an exact search. A trail's effect depends only on which
 * cells it covers (their total, the twins next to them), never on the order it
 * was drawn in, and the board after a clear depends only on which of the
 * original numbers are left. So the search is over sets: a position is a
 * bitmask of the numbers still on the board (at most 2¹² of them on a 4×3
 * board) and a move is a set of cells some trail covers. Each position is
 * solved once.
 */

export type ClearRules = 'fall' | 'still' | 'split'

/** A board's size. Cells are numbered row by row, 0..w·h−1. */
export interface Shape { w: number; h: number }

/** The biggest board the search takes: 16 cells, so a set fits in 16 bits. */
export const MAX_CELLS = 16

/** Two places touch if they are next to each other, diagonals included. */
export const touchingAt = (a: number, b: number, w: number) =>
  a !== b && Math.abs((a % w) - (b % w)) <= 1 && Math.abs(Math.floor(a / w) - Math.floor(b / w)) <= 1

/** The places touching place p, as a bitmask. */
export function around(p: number, { w, h }: Shape): number {
  let m = 0
  for (let q = 0; q < w * h; q++) if (touchingAt(p, q, w)) m |= 1 << q
  return m
}

/** All the numbers still on the board: the start of a level. */
export const fullMask = ({ w, h }: Shape) => (1 << (w * h)) - 1

/**
 * Where each of the numbers still on the board (`left`, a bitmask of original
 * cells) sits now: for each place, the original cell whose number is there, or
 * −1 if it's empty. Under `fall` each column's numbers sit at its bottom in
 * their old order; otherwise every number stays where it started.
 */
export function layout(left: number, { w, h }: Shape, rules: ClearRules): number[] {
  const at = new Array<number>(w * h).fill(-1)
  if (rules !== 'fall') {
    for (let c = 0; c < w * h; c++) if (left & (1 << c)) at[c] = c
    return at
  }
  for (let col = 0; col < w; col++) {
    let row = h - 1
    for (let r = h - 1; r >= 0; r--) {
      const c = r * w + col
      if (left & (1 << c)) at[row-- * w + col] = c
    }
  }
  return at
}

const bits = (m: number) => { let k = 0; for (; m; m &= m - 1) k++; return k }
const lowBit = (m: number) => 31 - Math.clz32(m & -m)

/**
 * Twins: the numbers touching the trail (by place) that equal one of the
 * trail's numbers. Places in the trail never count. Empty under `split`.
 * `trail` and the answer are bitmasks of places.
 */
export function twinsAt(board: readonly number[], at: readonly number[], trail: number, shape: Shape, rules: ClearRules): number {
  if (rules === 'split' || bits(trail) < 2) return 0
  const vals = new Set<number>()
  let near = 0
  for (let t = trail; t; t &= t - 1) { const p = lowBit(t); vals.add(board[at[p]]); near |= around(p, shape) }
  let out = 0
  for (let m = near & ~trail; m; m &= m - 1) { const q = lowBit(m); if (at[q] >= 0 && vals.has(board[at[q]])) out |= 1 << q }
  return out
}

/** One clear: the trail's places, what pops with it, and which original numbers leave. */
export interface ClearMove {
  /** The places the trail covers (bitmask). */
  trail: number
  /** The places that pop as twins (bitmask). */
  pop: number
  /** The original cells that leave the board: trail and twins. */
  gone: number
}

/**
 * Every different trail that makes the target right now: sets of two or more
 * places with numbers, all of them coverable by one line through touching
 * places, adding to exactly the target. Numbers are positive, so a set that
 * passes the target never grows.
 */
export function clearMoves(board: readonly number[], left: number, target: number, shape: Shape, rules: ClearRules): ClearMove[] {
  const { w, h } = shape
  const at = layout(left, shape, rules)
  const nb = Array.from({ length: w * h }, (_, p) => around(p, shape))
  const seen = new Set<number>()
  const found = new Set<number>()
  const walk = (set: number, end: number, sum: number) => {
    const key = set * 32 + end
    if (seen.has(key)) return
    seen.add(key)
    if (sum === target) { if (set & (set - 1)) found.add(set); return }
    for (let open = nb[end] & ~set; open; open &= open - 1) {
      const q = lowBit(open)
      if (at[q] >= 0 && sum + board[at[q]] <= target) walk(set | (1 << q), q, sum + board[at[q]])
    }
  }
  for (let p = 0; p < w * h; p++) if (at[p] >= 0 && board[at[p]] <= target) walk(1 << p, p, board[at[p]])
  return [...found].sort((a, b) => a - b).map(trail => {
    const pop = twinsAt(board, at, trail, shape, rules)
    let gone = 0
    for (let m = trail | pop; m; m &= m - 1) gone |= 1 << at[lowBit(m)]
    return { trail, pop, gone }
  })
}

/** A line through exactly the places in `set`, in drawing order (or null if no line covers them). */
export function trailThrough(set: number, { w }: Shape): number[] | null {
  const cells: number[] = []
  for (let m = set; m; m &= m - 1) cells.push(lowBit(m))
  const path: number[] = []
  const go = (used: number): boolean => {
    if (used === set) return true
    const last = path[path.length - 1]
    for (const c of cells) {
      if (used & (1 << c)) continue
      if (path.length && !touchingAt(last, c, w)) continue
      path.push(c)
      if (go(used | (1 << c))) return true
      path.pop()
    }
    return false
  }
  return go(0) ? path : null
}

/**
 * The exact solver for one level: `left(mask)` is the fewest trails that clear
 * the numbers in `mask` (Infinity if they can't be cleared), memoised so each
 * position is worked out once.
 */
export function clearSolver(board: readonly number[], target: number, shape: Shape, rules: ClearRules) {
  if (shape.w * shape.h > MAX_CELLS) throw new Error('board too big for the search')
  const memo = new Map<number, number>()
  const movesMemo = new Map<number, ClearMove[]>()
  const movesFrom = (mask: number) => {
    let m = movesMemo.get(mask)
    if (!m) { m = clearMoves(board, mask, target, shape, rules); movesMemo.set(mask, m) }
    return m
  }
  const left = (mask: number): number => {
    if (mask === 0) return 0
    const hit = memo.get(mask)
    if (hit !== undefined) return hit
    let best = Infinity
    for (const mv of movesFrom(mask)) {
      const r = 1 + left(mask & ~mv.gone)
      if (r < best) best = r
    }
    memo.set(mask, best)
    return best
  }
  return {
    left,
    moves: movesFrom,
    /** The moves from `mask` that keep the fewest trails in reach. */
    best: (mask: number) => { const d = left(mask); return movesFrom(mask).filter(mv => 1 + left(mask & ~mv.gone) === d) },
    /** How many positions the search has looked at. */
    positions: () => memo.size,
  }
}

/** A level: the board, its size, the target, and par (the fewest trails). */
export interface ClearLevel extends Shape { board: number[]; target: number; par: number; rules: ClearRules }

/** Facts about a level that say how hard it is. */
export interface ClearStats {
  par: number
  /** Trails a player would need with no twins at all: the board's total over the target. */
  plain: number
  /** Different first trails. */
  firsts: number
  /** First trails that still allow par. */
  goodFirsts: number
  /** First trails after which the board can't be cleared at all. */
  deadFirsts: number
}

export function clearStats(board: readonly number[], target: number, shape: Shape, rules: ClearRules): ClearStats {
  const s = clearSolver(board, target, shape, rules)
  const full = fullMask(shape)
  const par = s.left(full)
  const firsts = s.moves(full)
  let good = 0, dead = 0
  for (const mv of firsts) {
    const r = 1 + s.left(full & ~mv.gone)
    if (r === par) good++
    if (r === Infinity) dead++
  }
  const total = board.reduce((a, b) => a + b, 0)
  return { par, plain: total / target, firsts: firsts.length, goodFirsts: good, deadFirsts: dead }
}

/** Targets tried for a dealt board. */
export const CLEAR_TARGETS = [6, 16] as const

/** One step of difficulty: the board's size, its biggest number, and the par a level must have. */
export interface ClearTier extends Shape { label: string; hi: number; par: number }

/**
 * Levels get harder by board size and par. Numbers 1–6 make lots of twins, so
 * the first tier clears in two trails; 1–9 makes fewer, so later boards take
 * three or four. Each tier's par is the most common one in it, so dealing finds
 * one fast (a few deals at most).
 */
export const CLEAR_TIERS: readonly ClearTier[] = [
  { label: 'Warm-up', w: 3, h: 3, hi: 6, par: 2 },
  { label: 'Steady', w: 3, h: 3, hi: 9, par: 3 },
  { label: 'Wider', w: 4, h: 3, hi: 9, par: 3 },
  { label: 'Deep', w: 4, h: 3, hi: 9, par: 4 },
]

/**
 * What makes a dealt board and target a good level: it clears in exactly the
 * tier's par; twins matter (par below the plain count, so taking the twins is
 * the point); and not every first trail keeps par in reach, so there is
 * something to plan.
 */
export const goodLevel = (st: ClearStats, par: number, rules: ClearRules) =>
  st.par === par && st.goodFirsts < st.firsts && (rules === 'split' || st.par < st.plain)

/**
 * A level for a tier: deal boards of numbers 1 to the tier's biggest and try
 * every target from 6 to 16 until one makes a good level. Bounded: after
 * `tries` deals, the first clearable one seen is used, and in the very last
 * resort a board built from known trails.
 */
export function clearLevel(rng: Rng, tier: ClearTier, rules: ClearRules, tries = 400): ClearLevel {
  const shape = { w: tier.w, h: tier.h }, n = tier.w * tier.h
  let fallback: ClearLevel | null = null
  for (let k = 0; k < tries; k++) {
    const board = Array.from({ length: n }, () => int(rng, 1, tier.hi))
    for (const target of shuffled(rng, range(CLEAR_TARGETS[0], CLEAR_TARGETS[1]))) {
      const st = clearStats(board, target, shape, rules)
      if (st.par === Infinity) continue
      if (goodLevel(st, tier.par, rules)) return { ...shape, board, target, par: st.par, rules }
      if (st.par >= 2) fallback ??= { ...shape, board, target, par: st.par, rules }
    }
  }
  return fallback ?? builtLevel(rng, shape, rules)
}

/**
 * The last resort: cut the board into dominoes along its rows (with one
 * triple when the width is odd) and give every piece the same total, so
 * clearing each piece clears the board. Under `split` that's a good
 * level already; elsewhere twins can only make it shorter.
 */
export function builtLevel(rng: Rng, shape: Shape, rules: ClearRules): ClearLevel {
  const { w, h } = shape
  const target = 8
  const board = new Array<number>(w * h).fill(0)
  for (let r = 0; r < h; r++) {
    const pieces: number[][] = []
    for (let c = 0; c < w; ) {
      const len = w - c === 3 ? 3 : 2
      pieces.push(Array.from({ length: len }, (_, k) => r * w + c + k))
      c += len
    }
    for (const p of pieces) {
      const parts = p.map(() => 1)
      for (let more = target - p.length; more > 0; more--) {
        const open = parts.flatMap((v, k) => (v < 6 ? [k] : []))
        parts[open[int(rng, 0, open.length - 1)]]++
      }
      p.forEach((c, k) => { board[c] = parts[k] })
    }
  }
  const par = clearSolver(board, target, shape, rules).left(fullMask(shape))
  return { ...shape, board, target, par, rules }
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k)
function shuffled<T>(rng: Rng, xs: T[]): T[] {
  const a = xs.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, 0, i); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Stars for a cleared level: 3 at par, 2 one over, 1 otherwise. */
export const clearStars = (trails: number, par: number) => (trails <= par ? 3 : trails === par + 1 ? 2 : 1)
