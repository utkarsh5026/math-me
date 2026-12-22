import type { Rng } from './rng'
import { int, shuffle } from './rng'
import { boardXp, starsFor } from './puzzle'

export { starsFor }

/**
 * Kaleidoscope: one tile sits in one wedge of a square (or hexagonal) window.
 * Lay mirrors and turn pins on the window and every piece copies every copy,
 * the way a kaleidoscope's mirrors multiply a few beads. Rebuild the target
 * pattern with as few pieces as possible.
 *
 * The maths: the window's symmetries are the dihedral group of order 2n
 * (n = 4 for the square, 6 for the hexagon): n turns and n mirrors. The pieces
 * on the window generate a subgroup, and each symmetry sends the tile's wedge
 * to a different wedge, so the pattern on the window is exactly that subgroup.
 *
 * Elements are numbered 0..2n−1: k < n is the turn by k·360/n degrees (R_k),
 * n + k is the mirror whose line is at k·180/n degrees (M_k). Angles are
 * measured the way the screen draws them (clockwise, y down), from the line
 * through the middle of the tile's wedge's outer edge. They compose by
 *   R_a·R_b = R_(a+b),  R_a·M_b = M_(a+b),  M_b·R_a = M_(b−a),  M_b·M_c = R_(b−c),
 * all mod n, which is what the 2×2 matrices do (checked in the tests).
 *
 * Why a board can be impossible, in a way the player can see: a piece that is
 * not a symmetry of the target adds a copy the target doesn't have, so only
 * the pieces that are symmetries of the target can be used. If those can't
 * make the whole target together, it can't be done. Mirrors flip the tile and
 * turns never do, so a target with no flipped copies takes no mirrors at all.
 */

export type Sides = 4 | 6
/** A piece in the tray: a mirror `m<k>` (line at k·180/n degrees) or a turn pin `t<k>` (k·360/n degrees). */
export type PieceId = `m${number}` | `t${number}`
export type El = number

export const isMirror = (p: PieceId) => p[0] === 'm'
export const stepOf = (p: PieceId) => Number(p.slice(1))
/** Every piece a window has: all n mirrors, and turns up to a half turn (a turn and its reverse make the same copies). */
export const piecesFor = (n: Sides): PieceId[] => [
  ...Array.from({ length: n }, (_, k) => `m${k}` as PieceId),
  ...Array.from({ length: n / 2 }, (_, k) => `t${k + 1}` as PieceId),
]

const mod = (a: number, n: number) => ((a % n) + n) % n
export const isFlip = (n: Sides, e: El) => e >= n
/** x·y: do y first, then x. */
export function compose(n: Sides, x: El, y: El): El {
  const xf = x >= n, yf = y >= n, a = x % n, b = y % n
  if (!xf && !yf) return mod(a + b, n)
  if (!xf && yf) return n + mod(a + b, n)
  if (xf && !yf) return n + mod(a - b, n)
  return mod(a - b, n)
}
export const elOf = (n: Sides, p: PieceId): El => (isMirror(p) ? n + stepOf(p) : stepOf(p))
/** The 2×2 matrix of an element [a, b, c, d], sending (x, y) to (a·x + b·y, c·x + d·y). Rounded so equal matrices compare equal. */
export function matrixOf(n: Sides, e: El): [number, number, number, number] {
  const r = (v: number) => Math.round(v * 1e9) / 1e9 + 0
  if (e < n) { const t = (2 * Math.PI * e) / n; return [r(Math.cos(t)), r(-Math.sin(t)), r(Math.sin(t)), r(Math.cos(t))] }
  const t = (2 * Math.PI * (e - n)) / n // reflection over the line at angle t/2
  return [r(Math.cos(t)), r(Math.sin(t)), r(Math.sin(t)), r(-Math.cos(t))]
}
/** Which wedge (0..2n−1, clockwise from the tile's own) an element sends the tile to. */
export const wedgeOf = (n: Sides, e: El) => (e < n ? 2 * e : mod(2 * (e - n) - 1, 2 * n))
/** Angle in degrees of a mirror's line, or a turn's turn. */
export const angleOf = (n: Sides, p: PieceId) => (isMirror(p) ? (stepOf(p) * 180) / n : (stepOf(p) * 360) / n)

/** One copy of the tile: the element that put it there, and the copy and piece it was made from (for the fold or swing). */
export interface Copy { e: El; from: El; via: PieceId | null; depth: number }

/** Every copy the pieces make together, breadth first from the tile: the subgroup they generate. */
export function copies(n: Sides, pieces: readonly PieceId[]): Copy[] {
  const out: Copy[] = [{ e: 0, from: 0, via: null, depth: 0 }]
  const seen = new Set([0])
  for (let i = 0; i < out.length; i++) for (const p of pieces) {
    const e = compose(n, elOf(n, p), out[i].e)
    if (!seen.has(e)) { seen.add(e); out.push({ e, from: out[i].e, via: p, depth: out[i].depth + 1 }) }
  }
  return out
}
export const groupOf = (n: Sides, pieces: readonly PieceId[]): El[] => copies(n, pieces).map(c => c.e).sort((a, b) => a - b)
const sameSet = (a: readonly El[], b: readonly El[]) => a.length === b.length && a.every((x, i) => x === b[i])

export interface Board {
  level: Level
  n: Sides
  /** The target pattern: the elements whose copies it shows, sorted. */
  target: El[]
  tray: PieceId[]
  /** Fewest pieces that make exactly the target, or null when it can't be done. */
  par: number | null
}

export const solved = (b: Pick<Board, 'n' | 'target'>, placed: readonly PieceId[]) => sameSet(groupOf(b.n, placed), b.target)
/** Copies on the window that the target doesn't have, and target copies still missing. */
export function compare(b: Pick<Board, 'n' | 'target'>, placed: readonly PieceId[]) {
  const have = groupOf(b.n, placed), want = new Set(b.target), got = new Set(have)
  return { extra: have.filter(e => !want.has(e)), missing: b.target.filter(e => !got.has(e)) }
}

/** The tray pieces that are symmetries of the target: the only ones a solution can use. */
export const usable = (b: Pick<Board, 'n' | 'target' | 'tray'>) => b.tray.filter(p => b.target.includes(elOf(b.n, p)))

/** Subsets of xs from smallest to largest. */
function* subsets<T>(xs: readonly T[]): Generator<T[]> {
  for (let size = 0; size <= xs.length; size++) {
    const idx = Array.from({ length: size }, (_, i) => i)
    for (;;) {
      yield idx.map(i => xs[i])
      let i = size - 1
      while (i >= 0 && idx[i] === xs.length - size + i) i--
      if (i < 0) break
      idx[i]++
      for (let j = i + 1; j < size; j++) idx[j] = idx[j - 1] + 1
    }
  }
}

/**
 * The fewest more pieces to lay so the window shows exactly the target, given
 * the pieces already on it; null if none will do (a piece on the window isn't
 * a symmetry of the target, or the usable pieces can't make it). An exact
 * search: smallest sets first.
 */
export function solve(b: Pick<Board, 'n' | 'target' | 'tray'>, placed: readonly PieceId[] = []): PieceId[] | null {
  if (placed.some(p => !b.target.includes(elOf(b.n, p)))) return null
  const rest = usable(b).filter(p => !placed.includes(p))
  for (const s of subsets(rest)) if (sameSet(groupOf(b.n, [...placed, ...s]), b.target)) return s
  return null
}

/** What the "Can't be done" reveal shows: which tray pieces fit the target, and how many copies they make together. */
export function proof(b: Pick<Board, 'n' | 'target' | 'tray'>) {
  const fit = usable(b)
  return { fit, misfit: b.tray.filter(p => !fit.includes(p)), makes: groupOf(b.n, fit).length, need: b.target.length, flips: b.target.filter(e => isFlip(b.n, e)).length }
}

/** The mirror lines in a pattern (as pieces), and how many ways it turns onto itself. */
export function symmetry(n: Sides, els: readonly El[]) {
  return { mirrors: els.filter(e => e >= n).map(e => `m${e - n}` as PieceId), turns: els.filter(e => e < n).length }
}

export const PIECE_NAME = (n: Sides, p: PieceId) =>
  isMirror(p) ? `mirror at ${angleOf(n, p)}°` : `${stepOf(p) * 2 === n ? 'half' : n / stepOf(p) === 4 ? 'quarter' : n / stepOf(p) === 3 ? 'third of a' : 'sixth of a'} turn`

// ---------------------------------------------------------------- levels

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Learn: the square window, every piece in the tray, a target one piece makes.
 * Easy: the square, a tray missing up to two pieces, targets that need two,
 * one board in five can't be done. Hard: the hexagon (12 wedges), a tray of 4
 * or 5 of its 9 pieces, par 2–3, one board in four can't be done.
 */
export const RULES: Record<Level, { n: Sides; tray: readonly [number, number]; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 4, tray: [6, 6], par: [1, 1], impossible: 0 },
  Easy: { n: 4, tray: [4, 6], par: [2, 2], impossible: 0.2 },
  Hard: { n: 6, tray: [4, 5], par: [2, 3], impossible: 0.25 },
}
const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `kaleidoscope:${level}`

const sameBoard = (a: Board, b: Board) => a.n === b.n && sameSet(a.target, b.target) && a.tray.join() === b.tray.join()

/**
 * Deals a fair board: the target is a real pattern (the copies some pieces
 * make), and either par from the exact search is in the level's range, or it
 * can't be done and the proof says why. Never repeats `avoid`.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const R = RULES[level], all = piecesFor(R.n)
  const wantCant = rng() < R.impossible
  for (;;) {
    const target = groupOf(R.n, shuffle(rng, [...all]).slice(0, int(rng, 1, 3)))
    const keep = new Set(shuffle(rng, [...all]).slice(0, int(rng, R.tray[0], R.tray[1])))
    const tray = all.filter(p => keep.has(p))
    const base: Board = { level, n: R.n, target, tray, par: null }
    if (avoid && sameBoard(base, avoid)) continue
    const path = solve(base)
    if (wantCant) {
      // An impossible board still offers a piece that fits, so the reveal has something to show.
      if (!path && usable(base).length > 0) return base
      continue
    }
    if (path && path.length >= R.par[0] && path.length <= R.par[1]) return { ...base, par: path.length }
  }
}

/** A board from a fixed tray and target pieces, with par from the solver (for How to play and tests). */
export function makeBoard(level: Level, n: Sides, targetPieces: readonly PieceId[], tray: readonly PieceId[]): Board {
  const b: Board = { level, n, target: groupOf(n, targetPieces), tray: [...tray], par: null }
  return { ...b, par: solve(b)?.length ?? null }
}

