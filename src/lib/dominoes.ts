import type { Rng } from './rng'
import { boardXp } from './puzzle'

/**
 * Dominoes: a board with holes in it. Cover every square with dominoes (each
 * covers two squares side by side), or show that it can't be done.
 *
 * The idea to discover: colour the board like a chessboard. Every domino
 * covers one dark and one light square, so a board with more of one colour
 * can never be covered. Later boards have equal counts and still can't be
 * done: somewhere a group of dark squares only touches a few light squares,
 * so they can't all get their own partner. That is Hall's theorem, and it is
 * the whole story: a board can be covered exactly when no group of squares of
 * one colour touches fewer squares of the other colour than it has.
 *
 * Every board is fair:
 * - `matching` finds the largest set of dominoes that fit (augmenting paths,
 *   exact). A board that can be done comes with that covering.
 * - A board that can't comes with `proof`: a group of squares of one colour
 *   (`many`) and every square of the other colour they touch (`few`), with
 *   few shorter than many. It is read off the matching (König's theorem), so
 *   it always exists, and the page lights it up.
 * - The player says "it can't be done" by marking an area; `judge` checks
 *   that area the same way. On a board that can be done no area passes, so a
 *   guess never wins.
 */

/** A board w × h. Square i is in row floor(i / w), column i % w; `hole[i]` marks a hole. */
export interface Board { w: number; h: number; hole: boolean[] }
/** Which squares are still open (not a hole, not covered). */
export type Open = (i: number) => boolean
export type Domino = readonly [number, number]

/** Chessboard colour: a square is dark when its row + column is even. */
export const isDark = (b: Board, i: number) => (Math.floor(i / b.w) + (i % b.w)) % 2 === 0
/** The squares a board has, holes left out. */
export const squares = (b: Board): number[] => b.hole.flatMap((x, i) => (x ? [] : [i]))
const notHole = (b: Board): Open => i => !b.hole[i]

/** The open squares next to i (up, right, down, left). */
export function nbrs(b: Board, i: number, open: Open = notHole(b)): number[] {
  const r = Math.floor(i / b.w), c = i % b.w, out: number[] = []
  if (r > 0 && open(i - b.w)) out.push(i - b.w)
  if (c < b.w - 1 && open(i + 1)) out.push(i + 1)
  if (r < b.h - 1 && open(i + b.w)) out.push(i + b.w)
  if (c > 0 && open(i - 1)) out.push(i - 1)
  return out
}

/** Whether a domino fits on squares a and b: both open and side by side. */
export const fits = (b: Board, a: number, c: number, open: Open = notHole(b)) => open(a) && nbrs(b, a, open).includes(c)

/**
 * A largest set of dominoes on the open squares, by augmenting paths from the
 * dark squares (Kuhn's algorithm). mate[i] is i's partner, or -1.
 */
export function matching(b: Board, open: Open = notHole(b)): number[] {
  const n = b.w * b.h, mate = new Array<number>(n).fill(-1)
  const augment = (u: number, seen: boolean[]): boolean => {
    for (const v of nbrs(b, u, open)) {
      if (seen[v]) continue
      seen[v] = true
      if (mate[v] < 0 || augment(mate[v], seen)) { mate[v] = u; mate[u] = v; return true }
    }
    return false
  }
  for (let u = 0; u < n; u++) if (open(u) && isDark(b, u)) augment(u, new Array(n).fill(false))
  return mate
}

/** A covering of the whole board, or null when there is none. */
export function tiling(b: Board): Domino[] | null {
  const mate = matching(b), out: Domino[] = []
  for (const i of squares(b)) {
    if (mate[i] < 0) return null
    if (mate[i] > i) out.push([i, mate[i]])
  }
  return out
}

/**
 * Why a board can't be covered.
 * - count: the whole board has more squares of one colour.
 * - pocket: a cut-off area with more of one colour (nothing outside touches it).
 * - neck: an area whose `many` squares only reach the rest through `few`.
 */
export type ProofKind = 'count' | 'pocket' | 'neck'
export type Proof = { kind: ProofKind; dark: boolean; many: number[]; few: number[] }

/**
 * Why the open squares can't all be covered, or null when they can. The
 * smallest area found is kept, so the reveal points at one corner of the board
 * rather than the whole of it.
 */
export function proof(b: Board, open: Open = notHole(b)): Proof | null {
  const cells = [...Array(b.w * b.h).keys()].filter(open)
  const D = cells.filter(i => isDark(b, i)), L = cells.filter(i => !isDark(b, i))
  if (D.length !== L.length) {
    const dark = D.length > L.length
    return { kind: 'count', dark, many: dark ? D : L, few: dark ? L : D }
  }
  const mate = matching(b, open)
  let best: Proof | null = null
  for (const u of cells.filter(i => mate[i] < 0)) {
    // Everything u reaches by alternating paths: its colour into many, the other into few.
    // Each square in few is already partnered with one in many, so few is one shorter.
    const seen = new Set([u]), queue = [u], many = [u], few: number[] = []
    for (let k = 0; k < queue.length; k++) {
      for (const y of nbrs(b, queue[k], open)) {
        if (seen.has(y)) continue
        seen.add(y); few.push(y)
        seen.add(mate[y]); many.push(mate[y]); queue.push(mate[y])
      }
    }
    if (best && best.many.length + best.few.length <= many.length + few.length) continue
    const inside = new Set([...many, ...few])
    const pocket = few.every(y => nbrs(b, y, open).every(z => inside.has(z)))
    best = { kind: pocket ? 'pocket' : 'neck', dark: isDark(b, u), many, few }
  }
  return best
}

/** A marked area, judged: the colour with the most squares to spare, and whether they outnumber their partners. */
export type Verdict = { dark: boolean; many: number[]; few: number[]; proves: boolean }

/**
 * The player's "it can't be done": they mark an area. It proves the point
 * when, for one colour, the marked squares of that colour outnumber every
 * square of the other colour they touch (anywhere on the board). Returns null
 * when the area has no open square.
 */
export function judge(b: Board, marked: Iterable<number>, open: Open = notHole(b)): Verdict | null {
  const area = [...new Set(marked)].filter(open)
  let best: Verdict | null = null
  for (const dark of [true, false]) {
    const many = area.filter(i => isDark(b, i) === dark).sort((x, y) => x - y)
    if (!many.length) continue
    const few = [...new Set(many.flatMap(i => nbrs(b, i, open)))].sort((x, y) => x - y)
    if (!best || many.length - few.length > best.many.length - best.few.length) best = { dark, many, few, proves: many.length > few.length }
  }
  return best
}

/**
 * For the reveal after a proof: pairs each square in `few` with its own
 * square in `many` (a largest matching between the two, side by side only),
 * and the squares of `many` left without a partner. Since few is shorter,
 * at least many.length - few.length are always left over.
 */
export function pairUp(b: Board, many: readonly number[], few: readonly number[]): { pairs: [number, number][]; left: number[] } {
  const inMany = new Set(many), mate = new Map<number, number>()
  const augment = (f: number, seen: Set<number>): boolean => {
    for (const m of nbrs(b, f)) {
      if (!inMany.has(m) || seen.has(m)) continue
      seen.add(m)
      const g = mate.get(m)
      if (g === undefined || augment(g, seen)) { mate.set(m, f); return true }
    }
    return false
  }
  for (const f of few) augment(f, new Set())
  const pairs: [number, number][] = few.flatMap(f => { const m = many.find(x => mate.get(x) === f); return m === undefined ? [] : [[f, m] as [number, number]] })
  return { pairs, left: many.filter(m => !mate.has(m)) }
}

/** The order squares are reached by a wave from the top-left corner: row + column. */
export const waveIndex = (b: Board, i: number) => Math.floor(i / b.w) + (i % b.w)

/** Seconds from the start of the win's domino chain until wave `w` tips: a slow start, then quicker and quicker, but never closer than the ear can part (45 ms). */
export function fallAt(w: number): number {
  let at = 0
  for (let k = 0; k < w; k++) at += Math.max(0.045, 0.13 * 0.88 ** k)
  return at
}

/** A domino tips, then knocks the next this long after, in ms. */
const KNOCK = 60
/** The rest between the chain and its run back, in ms. */
const TURN = 620
/** Knock `k` of the `of` before the last, `ms` from the start; `back` on the way back. */
export type Knock = { ms: number; k: number; of: number; back: boolean }
export type Chain = {
  knocks: Knock[]
  /** When the run back starts, for full marks. */
  turn: number | null
  /** The highest wave, where the run back begins. */
  last: number
  /** When the last domino falls, which is when the chain comes home. */
  home: number
}

/** The win's domino chain, for the page to play: one knock for each wave with a domino in it, and with full marks the whole way back again. */
export function chain(b: Board, dominoes: readonly Domino[], full: boolean): Chain {
  const waves = [...new Set(dominoes.map(([x, y]) => waveIndex(b, Math.min(x, y))))].sort((x, y) => x - y)
  const of = waves.length - 1, last = waves[of]
  const there = waves.map((w, k): Knock => ({ ms: fallAt(w) * 1000 + KNOCK, k, of, back: false }))
  if (!full) return { knocks: there.slice(0, -1), turn: null, last, home: there[of].ms }
  const turn = there[of].ms + TURN
  const back = [...waves].reverse().map((w, k): Knock => ({ ms: turn + fallAt(last - w) * 1000 + KNOCK, k, of, back: true }))
  return { knocks: [...there, ...back.slice(0, -1)], turn, last, home: back[of].ms }
}

/** Open squares with no open neighbour: nothing can ever cover them now. */
export const stuck = (b: Board, open: Open): number[] => [...Array(b.w * b.h).keys()].filter(i => open(i) && nbrs(b, i, open).length === 0)

/**
 * How often a careful player who never looks ahead covers the board: they
 * place any forced domino first, else a random one on the most squeezed
 * square. A board that can be done but often traps this player is a good hard
 * board: it needs planning, not just filling.
 */
export function carefulFinish(b: Board, rng: Rng, tries = 40): number {
  const total = squares(b).length
  let ok = 0
  for (let t = 0; t < tries; t++) {
    const used = new Set<number>(), open: Open = i => !b.hole[i] && !used.has(i)
    for (;;) {
      let at = -1, opts: number[] = []
      for (const i of squares(b)) if (open(i)) { const o = nbrs(b, i, open); if (at < 0 || o.length < opts.length) { at = i; opts = o } }
      if (at < 0 || !opts.length) break
      used.add(at); used.add(opts[Math.floor(rng() * opts.length)])
    }
    if (used.size === total) ok++
  }
  return ok / tries
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Each level's board: size and holes; how often a board can't be done and
 * what share of those are plain colour counts; the most often a careful player
 * may finish a board that can be done (lower means more traps); the fewest
 * squares in a proof (so the reason isn't a single cut-off square).
 * Learn's impossible boards are all colour counts; Hard's are all balanced.
 */
export const RULES: Record<Level, { w: number; h: number; holes: number; cant: number; countShare: number; maxFinish: number; minProof: number }> = {
  Learn: { w: 4, h: 4, holes: 2, cant: 0.35, countShare: 1, maxFinish: 1, minProof: 0 },
  Easy: { w: 5, h: 6, holes: 6, cant: 0.35, countShare: 0.5, maxFinish: 0.9, minProof: 3 },
  Hard: { w: 7, h: 7, holes: 9, cant: 0.35, countShare: 0, maxFinish: 0.6, minProof: 5 },
}

/** Open dark squares minus open light ones. */
export const colourGap = (b: Board) => squares(b).reduce((d, i) => d + (isDark(b, i) ? 1 : -1), 0)

/**
 * Holes laid as short walls (1 to 3 squares across or down), then single
 * holes until open dark minus open light is `gap`. Null when the walls left no
 * way to reach that gap with the holes left.
 */
export function wallBoard(w: number, h: number, holes: number, gap: number, rng: Rng): Board | null {
  const b: Board = { w, h, hole: new Array(w * h).fill(false) }
  let k = 0
  while (k < holes - 2) {
    const len = 1 + Math.floor(rng() * 3), across = rng() < 0.5
    let r = Math.floor(rng() * h), c = Math.floor(rng() * w)
    for (let s = 0; s < len && k < holes - 2 && r < h && c < w; s++) {
      if (!b.hole[r * w + c]) { b.hole[r * w + c] = true; k++ }
      if (across) c++; else r++
    }
  }
  for (let t = 0; t < 400 && k < holes; t++) {
    const need = colourGap(b) - gap, i = Math.floor(rng() * w * h)
    // Too many dark: take a dark square. Too many light: a light one. Even: alternate.
    if (!b.hole[i] && isDark(b, i) === (need === 0 ? k % 2 === 0 : need > 0)) { b.hole[i] = true; k++ }
  }
  return k === holes && colourGap(b) === gap ? b : null
}

export type Deal = { board: Board; proof: Proof | null; tiling: Domino[] | null }

/** A fresh board for the level: one that can be done (with its covering), or can't (with its proof). */
export function deal(level: Level, rng: Rng = Math.random): Deal {
  const R = RULES[level], even = (R.w * R.h - R.holes) % 2
  const cant = rng() < R.cant, count = cant && rng() < R.countShare
  for (;;) {
    const b = wallBoard(R.w, R.h, R.holes, count ? even + (rng() < 0.5 ? 2 : -2) : even, rng)
    if (!b) continue
    const p = proof(b)
    if (count) return { board: b, proof: p, tiling: null }
    if (cant) {
      if (p && p.many.length + p.few.length >= R.minProof) return { board: b, proof: p, tiling: null }
      continue
    }
    if (p || carefulFinish(b, rng) > R.maxFinish) continue
    return { board: b, proof: null, tiling: tiling(b) }
  }
}

/** Stars: 3 for a clean solve, one less for each area checked that didn't prove it, never below 1. */
export const starsForBoard = (misses: number) => Math.max(1, 3 - misses)

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `dominoes:${level}`
/** The best time (ms) covering a board on the level. */
export const bestKey = (level: Level) => `dominoes:time:${level}`

/** The reason in words, for Pi and the results card. */
export function proofWords(p: { kind?: ProofKind; dark: boolean; many: readonly number[]; few: readonly number[] }): string {
  const big = p.dark ? 'dark' : 'light', small = p.dark ? 'light' : 'dark'
  return p.kind === 'count'
    ? `${p.many.length} ${big} squares and only ${p.few.length} ${small}. Every domino covers one of each.`
    : `These ${p.many.length} ${big} squares only touch ${p.few.length} ${small} ones. Each domino needs one of each, so some are always left over.`
}

/** What Pi says when a marked area doesn't prove it. */
export function missWords(v: Verdict): string {
  const big = v.dark ? 'dark' : 'light', small = v.dark ? 'light' : 'dark'
  return `Your area: ${v.many.length} ${big} square${v.many.length === 1 ? '' : 's'} touching ${v.few.length} ${small}. Enough partners, so that doesn't prove it.`
}
