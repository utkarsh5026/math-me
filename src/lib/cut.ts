/**
 * Cut: a duel against Pi over a drawing that stands on the ground (the game
 * mathematicians call Blue-Red Hackenbush).
 *
 * The drawing is made of sticks. Yours are yellow, Pi's are purple, and each
 * player may only cut their own. After a cut, every stick no longer joined to
 * the ground (through other sticks) falls off. Whoever can't cut on their turn
 * loses.
 *
 * The idea to discover: every drawing is worth a number. A stalk of three of
 * your sticks is worth +3, one of Pi's −1, and a yellow stick with a purple
 * one on top +½. Separate pieces add up like numbers, and the total says who
 * wins whoever starts: above 0 you do, below 0 Pi does, and at exactly 0
 * whoever has to move first loses. (Berlekamp, Conway and Guy, Winning Ways.)
 *
 * The value of a drawing is worked out exactly: it is the simplest number
 * that lies between the best value you can cut to and the best value Pi can
 * cut to. These numbers are dyadic (a whole number over a power of two), so a
 * double holds every one of them exactly and comparing them is exact.
 */
import type { Rng } from './rng'
import { int, pick } from './rng'

export type Who = 'you' | 'pi'
export type Pt = { x: number; y: number; ground?: boolean }
export type Stick = { a: number; b: number; who: Who }
export type Drawing = { nodes: Pt[]; sticks: Stick[] }

/** The drawing's size: 360 wide, 290 high, with the ground line at y = 250. */
export const W = 360
export const H = 290
export const GROUND = 250

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** A set of sticks as a bitmask: bit i is stick i. */
export const has = (mask: number, i: number) => (mask & (1 << i)) !== 0
export const all = (d: Drawing) => (1 << d.sticks.length) - 1
export const count = (d: Drawing, mask: number, who: Who) => d.sticks.filter((s, i) => has(mask, i) && s.who === who).length
export const canMove = (d: Drawing, mask: number, who: Who) => count(d, mask, who) > 0
export const other = (who: Who): Who => (who === 'you' ? 'pi' : 'you')

/** The sticks in `mask` still joined to the ground through other sticks in `mask`. */
export function standing(d: Drawing, mask: number): number {
  const seen = d.nodes.map(n => !!n.ground)
  let grew = true
  while (grew) {
    grew = false
    d.sticks.forEach((s, i) => {
      if (has(mask, i) && seen[s.a] !== seen[s.b]) { seen[s.a] = seen[s.b] = true; grew = true }
    })
  }
  return d.sticks.reduce((m, s, i) => (has(mask, i) && seen[s.a] ? m | (1 << i) : m), 0)
}

/** What a cut of stick i brings down, stick i included. */
export const drop = (d: Drawing, mask: number, i: number) => mask & ~standing(d, mask & ~(1 << i))

/** After a cut: the sticks still standing. */
export const cut = (d: Drawing, mask: number, i: number) => standing(d, mask & ~(1 << i))

/**
 * The separate pieces: sticks joined to each other through a point above the
 * ground. Two pieces that only meet at the ground are separate games, and
 * their values add.
 */
export function pieces(d: Drawing, mask: number): number[] {
  const out: number[] = []
  let left = mask
  while (left) {
    let piece = left & -left
    let grew = true
    while (grew) {
      grew = false
      d.sticks.forEach((s, i) => {
        if (!has(left, i) || has(piece, i)) return
        const touches = d.sticks.some((t, j) => has(piece, j) && [t.a, t.b].some(n => !d.nodes[n].ground && (n === s.a || n === s.b)))
        if (touches) { piece |= 1 << i; grew = true }
      })
    }
    out.push(piece)
    left &= ~piece
  }
  return out
}

/** The simplest number strictly between lo and hi (lo < hi; either may be infinite). */
export function simplest(lo: number, hi: number): number {
  if (lo < 0 && hi > 0) return 0
  if (hi <= 0) return -simplest(-hi, -lo)
  const n = Math.floor(lo) + 1
  if (n < hi) return n
  for (let den = 2; ; den *= 2) {
    const k = Math.floor(lo * den) + 1
    if (k / den < hi) return k / den
  }
}

/**
 * The drawing's value: above 0 you win whoever starts, below 0 Pi wins
 * whoever starts, 0 means whoever moves first loses. Worked out piece by
 * piece, since the pieces add.
 */
export function value(d: Drawing, mask: number, memo: Map<number, number> = new Map()): number {
  let total = 0
  for (const p of pieces(d, mask)) total += pieceValue(d, p, memo)
  return total
}

function pieceValue(d: Drawing, piece: number, memo: Map<number, number>): number {
  const hit = memo.get(piece)
  if (hit !== undefined) return hit
  let lo = -Infinity, hi = Infinity
  d.sticks.forEach((s, i) => {
    if (!has(piece, i)) return
    const v = value(d, cut(d, piece, i), memo)
    if (s.who === 'you') lo = Math.max(lo, v); else hi = Math.min(hi, v)
  })
  const v = simplest(lo, hi)
  memo.set(piece, v)
  return v
}

/** The best cut for `who`: yours leaves the highest value, Pi's the lowest. Ties go to the lowest stick number; -1 when there is none. */
export function bestCut(d: Drawing, mask: number, who: Who, memo: Map<number, number> = new Map()): number {
  let best = -1, bestV = 0
  d.sticks.forEach((s, i) => {
    if (!has(mask, i) || s.who !== who) return
    const v = value(d, cut(d, mask, i), memo)
    if (best < 0 || (who === 'you' ? v > bestV : v < bestV)) { best = i; bestV = v }
  })
  return best
}

/** Pi's cut: its best, unless it slips (one roll of `rng` below `slip`) and cuts any of its sticks at random. -1 when Pi has none. */
export function piMove(d: Drawing, mask: number, slip: number, rng: Rng = Math.random, memo?: Map<number, number>): number {
  const mine = d.sticks.flatMap((s, i) => (has(mask, i) && s.who === 'pi' ? [i] : []))
  if (!mine.length) return -1
  if (rng() < slip) return pick(rng, mine)
  return bestCut(d, mask, 'pi', memo)
}

/** Pi's coaching: the cut Pi would make in your place. */
export const coachMove = (d: Drawing, mask: number, memo?: Map<number, number>) => bestCut(d, mask, 'you', memo)

/** A value as players read it: +½, −1, +1¼, +3/8, 0. */
export function formatValue(v: number, sign = true): string {
  if (v === 0) return '0'
  const s = v < 0 ? '−' : sign ? '+' : ''
  const a = Math.abs(v), whole = Math.floor(a), f = a - whole
  if (f === 0) return `${s}${whole}`
  let den = 2
  while ((f * den) % 1) den *= 2
  const frac = ({ 0.5: '½', 0.25: '¼', 0.75: '¾' } as Record<number, string>)[f] ?? `${f * den}/${den}`
  return `${s}${whole || ''}${whole && frac.includes('/') ? ' ' : ''}${frac}`
}

// ---------- shapes and boards ----------

type Shape = { w: number; nodes: Pt[]; sticks: [number, number][] }
const g = (x: number): Pt => ({ x, y: GROUND, ground: true })
const p = (x: number, y: number): Pt => ({ x, y })

const STALK_Y = [[180], [185, 120], [190, 130, 70]]
/** A straight stalk of 1 to 3 sticks. */
const stalk = (n: number): Shape => ({ w: 40, nodes: [g(20), ...STALK_Y[n - 1].map(y => p(20, y))], sticks: STALK_Y[n - 1].map((_, k) => [k, k + 1]) })

/** The shapes boards are made of, by kind. Every one is a picture, not a heap. */
export const SHAPES: Record<'stalk1' | 'stalk2' | 'stalk3' | 'y' | 'tree' | 'flower' | 'house' | 'person' | 'arch', Shape> = {
  stalk1: stalk(1),
  stalk2: stalk(2),
  stalk3: stalk(3),
  /** A trunk that forks in two. */
  y: { w: 90, nodes: [g(45), p(45, 175), p(10, 115), p(80, 115)], sticks: [[0, 1], [1, 2], [1, 3]] },
  /** A fork with one branch growing on. */
  tree: { w: 120, nodes: [g(50), p(50, 180), p(10, 120), p(90, 120), p(110, 60)], sticks: [[0, 1], [1, 2], [1, 3], [3, 4]] },
  /** A stem with two leaves and two petals. */
  flower: { w: 120, nodes: [g(60), p(60, 190), p(60, 130), p(60, 85), p(10, 160), p(110, 160), p(30, 55), p(90, 55)], sticks: [[0, 1], [1, 2], [2, 3], [1, 4], [1, 5], [3, 6], [3, 7]] },
  /** Two posts, a beam and a roof: cutting one post doesn't bring it down. */
  house: { w: 110, nodes: [g(10), g(100), p(10, 170), p(100, 170), p(55, 110)], sticks: [[0, 2], [1, 3], [2, 3], [2, 4], [3, 4]] },
  /** Two legs, a body, arms up and a head that is a loop. */
  person: { w: 120, nodes: [g(20), g(100), p(60, 185), p(60, 120), p(10, 95), p(110, 95), p(42, 72), p(78, 72)], sticks: [[0, 2], [1, 2], [2, 3], [3, 4], [3, 5], [3, 6], [3, 7], [6, 7]] },
  /** Two posts with two rungs: a small ladder. */
  arch: { w: 80, nodes: [g(10), g(70), p(10, 180), p(70, 180), p(10, 110), p(70, 110)], sticks: [[0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5]] },
}
type ShapeName = keyof typeof SHAPES

/**
 * Each level: which shapes go on a board (one list of choices per piece), the
 * window the board's value must fall in (always above 0, so you win whoever
 * starts), whether it must be a fraction, the fewest sticks each side gets,
 * and how often Pi slips.
 */
export const LEVEL: Record<Level, { pieces: ShapeName[][]; max: number; fraction: boolean; least: number; slip: number }> = {
  Learn: { pieces: [['stalk1', 'stalk2', 'stalk3'], ['stalk2', 'stalk3'], ['stalk1', 'stalk2', 'stalk3']], max: 2, fraction: false, least: 2, slip: 0.3 },
  Easy: { pieces: [['y', 'tree', 'flower'], ['stalk2', 'stalk3', 'y']], max: 1, fraction: true, least: 3, slip: 0.15 },
  Hard: { pieces: [['house', 'person', 'arch'], ['stalk2', 'stalk3', 'y', 'arch']], max: 0.5, fraction: true, least: 4, slip: 0 },
}

/** Lay shapes side by side on the ground, evenly spaced, with the given colours. */
export function layout(names: ShapeName[], colours: Who[]): Drawing {
  const shapes = names.map(n => SHAPES[n])
  const gap = (W - shapes.reduce((t, s) => t + s.w, 0)) / (shapes.length + 1)
  const nodes: Pt[] = [], sticks: Stick[] = []
  let x = gap
  for (const s of shapes) {
    const base = nodes.length
    s.nodes.forEach(n => nodes.push({ ...n, x: n.x + x }))
    s.sticks.forEach(([a, b]) => sticks.push({ a: a + base, b: b + base, who: colours[sticks.length] }))
    x += s.w + gap
  }
  return { nodes, sticks }
}

/** Whether a drawing fits a level: its value in the window, a fraction if asked, and enough sticks on each side. */
export function fits(d: Drawing, level: Level): boolean {
  const { max, fraction, least } = LEVEL[level]
  const v = value(d, all(d))
  return v > 0 && v <= max && (!fraction || v % 1 !== 0) && count(d, all(d), 'you') >= least && count(d, all(d), 'pi') >= least
}

/** A new board for a level: shapes from its lists, random colours, until it fits. */
export function deal(level: Level, rng: Rng = Math.random): Drawing {
  for (;;) {
    const names = LEVEL[level].pieces.map(choices => pick(rng, choices))
    const n = names.reduce((t, s) => t + SHAPES[s].sticks.length, 0)
    const d = layout(names, Array.from({ length: n }, () => (int(rng, 0, 1) ? 'you' : 'pi')))
    if (fits(d, level)) return d
  }
}

/** Who starts duel number `round` (from 0): you, then Pi, taking turns, since the board's number decides it, not who goes first. */
export const starter = (round: number): Who => (round % 2 ? 'pi' : 'you')

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Hard: 40 }
/** XP for beating Pi: harder levels are worth more, plus 20 for a win without Pi's coaching. */
export const xpForWin = (level: Level, coached: boolean) => 30 + LEVEL_XP[level] + (coached ? 0 : 20)

/** Best win streak against Pi, saved per level. */
export const bestKey = (level: Level) => `cut:${level}`
