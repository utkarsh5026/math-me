import { int, type Rng } from './rng'
import type { Step } from './sumtrail'

/**
 * Sum Trail's third way to play, Clear the board (hook sumtrail-4): a small
 * board (3×3 or 4×3) and one target. Every line you draw must add to exactly
 * the target, and the level is done when the board is empty. Par is the
 * fewest lines that clear it.
 *
 * With one fixed target and nothing else leaving the board, the number of
 * lines would always be the board's total divided by the target, so "fewest"
 * would mean nothing. Twins make it mean something: when a line clears, every
 * number touching it that equals one of its numbers pops too, for free. Then
 * gravity, as on the climb: the numbers above a gap fall down their column.
 * No new numbers come in, so the board settles and waits while you plan, and
 * which line you take first changes who touches whom.
 *
 * Par comes from an exact search. A line's effect depends only on which
 * places it covers (their total, the twins next to them), never on the order
 * it was drawn in, and the board after a clear depends only on which of the
 * first numbers are left. So the search is over sets: a position is a bitmask
 * of the numbers still on the board (at most 2¹² of them on a 4×3 board) and a
 * move is a set of places some line covers. Each position is solved once.
 *
 * Words used here: a *cell* is one of the level's first numbers (its index in
 * `board`, which never changes); a *place* is a spot on the grid. Gravity
 * moves cells between places.
 */

/** A board's size. Places are numbered row by row, 0..w·h−1. */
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

/** Every cell still on the board: the start of a level. */
export const fullMask = ({ w, h }: Shape) => (1 << (w * h)) - 1

/**
 * Where the cells still on the board (`left`, a bitmask of cells) sit now:
 * for each place, the cell whose number is there, or −1 if it's empty. Each
 * column's cells sit at its bottom in their old order.
 */
export function layout(left: number, { w, h }: Shape): number[] {
  const at = new Array<number>(w * h).fill(-1)
  for (let col = 0; col < w; col++) {
    let row = h - 1
    for (let r = h - 1; r >= 0; r--) {
      const c = r * w + col
      if (left & (1 << c)) at[row-- * w + col] = c
    }
  }
  return at
}

/** The number at each place now, or null where it's empty. */
export const valuesAt = (board: readonly number[], left: number, shape: Shape): (number | null)[] =>
  layout(left, shape).map(c => (c >= 0 ? board[c] : null))

const bits = (m: number) => { let k = 0; for (; m; m &= m - 1) k++; return k }
const lowBit = (m: number) => 31 - Math.clz32(m & -m)
/** The places (or cells) in a bitmask, smallest first. */
export const listOf = (m: number) => { const out: number[] = []; for (; m; m &= m - 1) out.push(lowBit(m)); return out }
export const maskOf = (xs: readonly number[]) => xs.reduce((m, x) => m | (1 << x), 0)

/**
 * Twins: the numbers touching the line (by place) that equal one of the
 * line's numbers. Places in the line never count, and a single number pops
 * nothing. `line` and the answer are bitmasks of places; `at` is layout's.
 */
export function twinsAt(board: readonly number[], at: readonly number[], line: number, shape: Shape): number {
  if (bits(line) < 2) return 0
  const vals = new Set<number>()
  let near = 0
  for (let t = line; t; t &= t - 1) { const p = lowBit(t); vals.add(board[at[p]]); near |= around(p, shape) }
  let out = 0
  for (let m = near & ~line; m; m &= m - 1) { const q = lowBit(m); if (at[q] >= 0 && vals.has(board[at[q]])) out |= 1 << q }
  return out
}

/** One clear: the line's places, what pops with it, and which cells leave. */
export interface ClearMove {
  /** The places the line covers (bitmask). */
  line: number
  /** The places that pop as twins (bitmask). */
  pop: number
  /** The cells that leave the board: line and twins. */
  gone: number
}

/** What a line covering `line` (places) does on the board now. */
export function moveFor(board: readonly number[], left: number, line: number, shape: Shape): ClearMove {
  const at = layout(left, shape)
  const pop = twinsAt(board, at, line, shape)
  let gone = 0
  for (let m = line | pop; m; m &= m - 1) gone |= 1 << at[lowBit(m)]
  return { line, pop, gone }
}

/**
 * Every different line that makes the target right now: sets of two or more
 * places with numbers, all coverable by one line through touching places,
 * adding to exactly the target. Numbers are positive, so a set that passes
 * the target never grows.
 */
export function clearMoves(board: readonly number[], left: number, target: number, shape: Shape): ClearMove[] {
  const { w, h } = shape
  const at = layout(left, shape)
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
  return [...found].sort((a, b) => a - b).map(line => moveFor(board, left, line, shape))
}

/** A line through exactly the places in `set`, in drawing order (or null if no line covers them). */
export function lineThrough(set: number, { w }: Shape): number[] | null {
  const places = listOf(set)
  const path: number[] = []
  const go = (used: number): boolean => {
    if (used === set) return true
    const last = path[path.length - 1]
    for (const c of places) {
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
 * The exact solver for one level: `left(mask)` is the fewest lines that clear
 * the cells in `mask` (Infinity if they can't be cleared), memoised so each
 * position is worked out once.
 */
export function clearSolver(board: readonly number[], target: number, shape: Shape) {
  if (shape.w * shape.h > MAX_CELLS) throw new Error('board too big for the search')
  const memo = new Map<number, number>()
  const movesMemo = new Map<number, ClearMove[]>()
  const movesFrom = (mask: number) => {
    let m = movesMemo.get(mask)
    if (!m) { m = clearMoves(board, mask, target, shape); movesMemo.set(mask, m) }
    return m
  }
  const left = (mask: number): number => {
    if (mask === 0) return 0
    const hit = memo.get(mask)
    if (hit !== undefined) return hit
    let best = Infinity
    for (const mv of movesFrom(mask)) best = Math.min(best, 1 + left(mask & ~mv.gone))
    memo.set(mask, best)
    return best
  }
  return {
    left,
    moves: movesFrom,
    /** The moves from `mask` that keep the fewest lines in reach. */
    best: (mask: number) => { const d = left(mask); return movesFrom(mask).filter(mv => 1 + left(mask & ~mv.gone) === d) },
  }
}

/** A level: the board, its size, the target, and par (the fewest lines). */
export interface ClearLevel extends Shape { board: number[]; target: number; par: number }

/** Facts about a level that say how hard it is. */
export interface ClearStats {
  par: number
  /** Lines needed with no twins at all: the board's total over the target. */
  plain: number
  /** Different first lines. */
  firsts: number
  /** First lines that still allow par. */
  goodFirsts: number
  /** First lines after which the board can't be cleared at all. */
  deadFirsts: number
}

export function clearStats(board: readonly number[], target: number, shape: Shape): ClearStats {
  const s = clearSolver(board, target, shape)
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

/** One level of a run: the board's size, its biggest number, and the par it must have. */
export interface ClearTier extends Shape { label: string; hi: number; par: number }

/**
 * A run is four levels, one per tier, getting harder by board size and par.
 * Numbers 1–6 make lots of twins, so the first level clears in two lines; 1–9
 * makes fewer, so later boards take three or four. Each tier's par is the most
 * common one there, so dealing finds a level in a few deals.
 */
export const CLEAR_TIERS: readonly ClearTier[] = [
  { label: 'Warm-up', w: 3, h: 3, hi: 6, par: 2 },
  { label: 'Steady', w: 3, h: 3, hi: 9, par: 3 },
  { label: 'Wider', w: 4, h: 3, hi: 9, par: 3 },
  { label: 'Deep', w: 4, h: 3, hi: 9, par: 4 },
]
export const CLEAR_RUN = CLEAR_TIERS.length

/**
 * What makes a dealt board and target a good level: it clears in exactly the
 * tier's par; twins matter (par below the plain count, so taking the twins is
 * the point); and not every first line keeps par in reach, so there is
 * something to plan.
 */
export const goodLevel = (st: ClearStats, par: number) => st.par === par && st.goodFirsts < st.firsts && st.par < st.plain

/**
 * A level for a tier: deal boards of numbers 1 to the tier's biggest and try
 * every target from 6 to 16 until one makes a good level. Bounded: after
 * `tries` deals, the first clearable one seen is used, and in the very last
 * resort a board built from known lines.
 */
export function clearLevel(rng: Rng, tier: ClearTier, tries = 400): ClearLevel {
  const shape = { w: tier.w, h: tier.h }, n = tier.w * tier.h
  let fallback: ClearLevel | null = null
  for (let k = 0; k < tries; k++) {
    const board = Array.from({ length: n }, () => int(rng, 1, tier.hi))
    for (const target of shuffled(rng, range(CLEAR_TARGETS[0], CLEAR_TARGETS[1]))) {
      const st = clearStats(board, target, shape)
      if (st.par === Infinity) continue
      if (goodLevel(st, tier.par)) return { ...shape, board, target, par: st.par }
      if (st.par >= 2) fallback ??= { ...shape, board, target, par: st.par }
    }
  }
  return fallback ?? builtLevel(rng, shape)
}

/**
 * The last resort: cut each row into pieces of two (and one of three when the
 * width is odd) and give every piece the same total, 8, so clearing the rows
 * from the top down clears the board (nothing falls onto a row still to go).
 * Twins can only make it shorter.
 */
export function builtLevel(rng: Rng, shape: Shape): ClearLevel {
  const { w, h } = shape
  const target = 8
  const board = new Array<number>(w * h).fill(0)
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; ) {
      const len = w - c === 3 ? 3 : 2
      const parts = new Array<number>(len).fill(1)
      for (let more = target - len; more > 0; more--) {
        const open = parts.flatMap((v, k) => (v < 6 ? [k] : []))
        parts[open[int(rng, 0, open.length - 1)]]++
      }
      parts.forEach((v, k) => { board[r * w + c + k] = v })
      c += len
    }
  }
  const par = clearSolver(board, target, shape).left(fullMask(shape))
  return { ...shape, board, target, par }
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => a + k)
function shuffled<T>(rng: Rng, xs: T[]): T[] {
  const a = xs.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, 0, i); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// ---------------------------------------------------------------------------
// Drawing and scoring
// ---------------------------------------------------------------------------

/**
 * The pen moved onto `place`, as on the climb (sumtrail.ts `step`), on a board
 * with holes: drawing back onto the place before the last undoes the last
 * step; an empty place, a place already in the line, or one that doesn't
 * touch its end is ignored; anything else joins, and passing the target is an
 * overshoot.
 */
export function clearStep(vals: readonly (number | null)[], chain: readonly number[], place: number, target: number, w: number): Step {
  const last = chain[chain.length - 1]
  if (chain.length === 0 || place === last || vals[place] == null) return { kind: 'ignore' }
  if (chain.length > 1 && place === chain[chain.length - 2]) return { kind: 'undo', chain: chain.slice(0, -1) }
  if (chain.includes(place) || !touchingAt(last, place, w)) return { kind: 'ignore' }
  const next = [...chain, place]
  const sum = next.reduce((s, p) => s + vals[p]!, 0)
  return { kind: sum > target ? 'over' : 'extend', chain: next, sum }
}

/**
 * Lifting the pen: a line of two or more numbers, each touching the one
 * before, that makes exactly the target clears, with its twins; anything else
 * does nothing. Returns the move and the cells left after it, or null.
 */
export function clearLift(board: readonly number[], left: number, chain: readonly number[], target: number, shape: Shape): (ClearMove & { after: number }) | null {
  const vals = valuesAt(board, left, shape)
  if (chain.length < 2 || new Set(chain).size !== chain.length) return null
  if (chain.some((p, k) => vals[p] == null || (k > 0 && !touchingAt(chain[k - 1], p, shape.w)))) return null
  if (chain.reduce((s, p) => s + vals[p]!, 0) !== target) return null
  const mv = moveFor(board, left, maskOf(chain), shape)
  return { ...mv, after: left & ~mv.gone }
}

/** Stars for a cleared level: 3 at par, 2 one over, 1 otherwise. */
export const clearStars = (lines: number, par: number) => (lines <= par ? 3 : lines === par + 1 ? 2 : 1)

/** Where the best total of stars over a run is kept. */
export const CLEAR_KEY = 'sumtrail:clear'

/** XP for one level: 5 per star, 10 more for 3 stars (par), as a target on the climb. */
export const clearXp = (stars: number) => 5 * stars + (stars === 3 ? 10 : 0)

/** What the card under the target says: done, par still in reach, par gone, or the board can't be cleared from here. */
export type ClearState = 'cleared' | 'par' | 'over' | 'stuck'
export function clearState(lines: number, toGo: number, par: number): ClearState {
  if (toGo === 0) return 'cleared'
  if (toGo === Infinity) return 'stuck'
  return lines + toGo <= par ? 'par' : 'over'
}
