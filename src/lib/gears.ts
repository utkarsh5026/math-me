import type { Rng } from './rng'
import { pick, shuffle } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Gears: every hole has a gear in it and the whole machine is stuck. Take
 * gears out until the motor turns every friend, the way they like to spin.
 *
 * Touching. All gears are the same size and sit in the holes of a honeycomb,
 * so two gears in neighbouring holes always touch and nothing else does.
 *
 * Turning. Touching gears turn opposite ways. So a machine can only run when
 * its gears split into two kinds, clockwise and anticlockwise, with no two of
 * a kind touching. Three gears that all touch can't be split like that: they
 * jam. Neither can any other ring with an odd number of gears. A machine with
 * no odd ring always runs (it is a 2-colouring of the touching graph).
 *
 * Coming loose. A gear the motor can't reach any more drops off by itself, so
 * one gear out can take a whole bunch with it for free.
 *
 * Par is the fewest gears to take out, from an exact search (solve).
 */

export type Way = 1 | -1
export const WAY_WORD: Record<Way, string> = { 1: 'clockwise', [-1]: 'anticlockwise' }

/** A hole on the honeycomb: q steps right, then r steps down and to the right. */
export type Hole = readonly [q: number, r: number]
/** Whether two holes are neighbours, so the gears in them touch. */
export const touches = ([a, b]: Hole, [c, d]: Hole) => Math.max(Math.abs(a - c), Math.abs(b - d), Math.abs(a - c + b - d)) === 1
/** The six steps to a neighbour. */
export const STEPS: readonly Hole[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]
/** Where a hole's middle is, with neighbours 1 apart. */
export const spot = ([q, r]: Hole) => ({ x: q + r / 2, y: (r * Math.sqrt(3)) / 2 })

/** A friend riding a gear: the hole they are in, and the way they like to spin (0: they don't mind). */
export interface Friend { at: number; way: Way | 0 }

export interface Board {
  level: Level
  /** Every hole, each with a gear in it at the start. Everything else points into this list. */
  holes: readonly Hole[]
  /** For each hole, the holes next to it. */
  nb: readonly (readonly number[])[]
  motor: number
  friends: readonly Friend[]
  /** Fewest gears to take out, from the exact solver. */
  par: number
}

export const neighbours = (holes: readonly Hole[]): number[][] => holes.map(a => holes.flatMap((b, j) => (touches(a, b) ? [j] : [])))

/** The gears the player may take out: all but the motor and the friends'. */
export const free = (b: Pick<Board, 'holes' | 'motor' | 'friends'>): number[] => b.holes.flatMap((_, i) => (i === b.motor || b.friends.some(f => f.at === i) ? [] : [i]))

export interface Machine {
  /** Whether each hole still has a gear in it: not taken out, and not dropped off. */
  on: boolean[]
  /** For each hole: 1 clockwise, −1 anticlockwise, 0 not linked to the motor. While jammed it is the way each gear is pushed first. */
  way: (Way | 0)[]
  jam: boolean
  /** The gears that jam: every three that all touch, or one odd ring when there is no three. */
  bad: number[][]
}

/** Runs the machine with the gears in `out` taken out. */
export function run(b: Pick<Board, 'holes' | 'nb' | 'motor' | 'friends'>, out: readonly number[]): Machine {
  const here = b.holes.map((_, i) => !out.includes(i))
  const way: (Way | 0)[] = b.holes.map(() => 0), up = b.holes.map(() => -1)
  way[b.motor] = 1
  const q = [b.motor]
  let clash: [number, number] | null = null
  for (let h = 0; h < q.length; h++) for (const v of b.nb[q[h]]) {
    if (!here[v]) continue
    if (!way[v]) { way[v] = -way[q[h]] as Way; up[v] = q[h]; q.push(v) }
    else if (!clash && way[v] === way[q[h]]) clash = [q[h], v]
  }
  const on = here.map((o, i) => o && (way[i] !== 0 || b.friends.some(f => f.at === i)))
  if (!clash) return { on, way, jam: false, bad: [] }
  const bad: number[][] = []
  for (const x of [...q].sort((a, c) => a - c)) for (const y of b.nb[x]) if (y > x && way[y]) for (const z of b.nb[y]) if (z > y && way[z] && b.nb[x].includes(z)) bad.push([x, y, z])
  if (!bad.length) {
    const climb = (i: number) => { const p = [i]; while (up[p[p.length - 1]] >= 0) p.push(up[p[p.length - 1]]); return p }
    const p = climb(clash[0]), r = climb(clash[1]), meet = p.find(i => r.includes(i))!
    bad.push([...p.slice(0, p.indexOf(meet) + 1), ...r.slice(0, r.indexOf(meet)).reverse()])
  }
  return { on, way, jam: true, bad }
}

/** Whether a friend is getting the ride they want. */
export const riding = (m: Machine, f: Friend) => !m.jam && m.way[f.at] !== 0 && (f.way === 0 || m.way[f.at] === f.way)
export const solved = (b: Board, out: readonly number[]) => { const m = run(b, out); return b.friends.every(f => riding(m, f)) }

// ---------------------------------------------------------------- the solver

/** Most holes a board may have: a set of holes is the bits of one number. */
export const MAX_HOLES = 30
const bit = (i: number) => 1 << i
const list = (m: number) => { const o: number[] = []; for (let i = 0; m; i++, m >>>= 1) if (m & 1) o.push(i); return o }

/**
 * What stops the machine whose gears are the bits of `on`: 0 when nothing does,
 * −1 when a friend is cut off (taking more out can't fix that), or else gears
 * of which at least one has to go. Those are an odd ring together with the
 * gears linking it to the motor, or the chain that turns a friend the wrong way:
 * leave them all in and the same thing goes wrong again.
 */
function trouble(nb: readonly number[], on: number, motor: number, friends: readonly Friend[]): number {
  // The gears on the way from the motor to each gear, itself included.
  const path = new Array<number>(nb.length).fill(0)
  path[motor] = bit(motor)
  let near = bit(motor), seen = near, odd = 0, step = 0
  while (near) {
    let next = 0
    for (let x = near; x; x &= x - 1) {
      const i = 31 - Math.clz32(x & -x), n = nb[i] & on
      // Two gears the same number of steps from the motor would turn the same way, so they mustn't touch.
      if (n & near) { const j = 31 - Math.clz32(n & near); return path[i] | path[j] }
      for (let y = n & ~seen; y; y &= y - 1) { const j = 31 - Math.clz32(y & -y); if (!path[j]) path[j] = path[i] | bit(j); next |= bit(j) }
    }
    near = next; seen |= next; step ^= 1
    if (step) odd |= next
  }
  for (const f of friends) if (!(seen & bit(f.at))) return -1
  for (const f of friends) if (f.way && (odd & bit(f.at) ? -1 : 1) !== f.way) return path[f.at]
  return 0
}

/**
 * Every way to finish in the fewest gears, starting with `out` already taken
 * out, or null if it can't be done within `max` more. Each answer lists only
 * the gears still to take out. Tries 0 gears, then 1, then 2…, and at each
 * stage only gears that `trouble` says one of must go, so nothing is missed.
 */
export function solve(b: Pick<Board, 'holes' | 'nb' | 'motor' | 'friends'>, out: readonly number[] = [], max = b.holes.length): number[][] | null {
  const nb = b.nb.map(ns => ns.reduce((m, j) => m | bit(j), 0))
  const all = b.holes.reduce((m, _, i) => m | bit(i), 0)
  const can = free(b).reduce((m, i) => m | bit(i), 0)
  const start = out.reduce((m, i) => m & ~bit(i), all)
  for (let most = 0; most <= max; most++) {
    const seen = new Set<number>(), found: number[] = []
    let more = false
    const go = (on: number, left: number) => {
      if (seen.has(on)) return
      seen.add(on)
      const t = trouble(nb, on, b.motor, b.friends)
      if (t === 0) { found.push(start & ~on); return }
      if (t < 0) return
      if (!left) { more ||= (t & can) !== 0; return }
      for (let x = t & can; x; x &= x - 1) go(on & ~(x & -x), left - 1)
    }
    go(start, most)
    if (found.length) return found.map(list).sort((x, y) => x.join().localeCompare(y.join()))
    if (!more) return null
  }
  return null
}

/**
 * The habit: always take out the gear that is in the most jams. Whether it can
 * reach par on this board, whichever way it breaks ties. The harder levels only
 * deal boards where it can't.
 */
export function habitWorks(b: Board): boolean {
  const can = free(b), seen = new Set<string>()
  const go = (out: number[]): boolean => {
    const key = [...out].sort((x, y) => x - y).join()
    if (seen.has(key)) return false
    seen.add(key)
    const m = run(b, out)
    if (!m.jam) return b.friends.every(f => riding(m, f))
    if (out.length >= b.par) return false
    const jams = can.map(i => m.bad.filter(t => t.includes(i)).length), top = Math.max(...jams)
    return top > 0 && can.some((i, k) => jams[k] === top && go([...out, i]))
  }
  return go([])
}

// ---------------------------------------------------------------- hints

/**
 * One step towards finishing in the fewest gears from the start: take a gear
 * out, or put one back that didn't have to go. It follows whichever best
 * answer has the most in common with what the player has done. Null when the
 * machine already runs.
 */
export function nextStep(b: Board, out: readonly number[]): { at: number; put: 'out' | 'back' } | null {
  if (solved(b, out)) return null
  const plans = solve(b)!
  const same = (p: readonly number[]) => p.filter(i => out.includes(i)).length
  const plan = plans.reduce((best, p) => (same(p) > same(best) ? p : best))
  const extra = out.find(i => !plan.includes(i))
  return extra !== undefined ? { at: extra, put: 'back' } : { at: plan.find(i => !out.includes(i))!, put: 'out' }
}

/**
 * Where to look: a jam to break, chosen so that pointing at it doesn't give the
 * gear away (at least two of its gears could be taken out). Null when there
 * is none like that.
 */
export function lookAt(b: Board, m: Machine): number[] | null {
  const can = free(b)
  return m.bad.map(t => ({ t, n: t.filter(i => can.includes(i)).length })).filter(x => x.n >= 2).sort((x, y) => x.n - y.n)[0]?.t ?? null
}

// ---------------------------------------------------------------- levels

export const LEVELS = ['Learn', 'Easy', 'Hard', 'Expert'] as const
export type Level = (typeof LEVELS)[number]

/** The nth board of a level: how many gears, how many friends, how many of them mind which way, and the par wanted. `tricky`: the habit mustn't work. */
export interface Rung { gears: number; friends: number; arrows: number; par: readonly [number, number]; tricky?: boolean }

/**
 * Each level is a short climb: boards grow until the last rung, then stay
 * there. Learn starts with three gears and one to take out; arrows come in
 * at its fourth board.
 */
export const RUNGS: Record<Level, readonly Rung[]> = {
  Learn: [
    { gears: 3, friends: 1, arrows: 0, par: [1, 1] },
    { gears: 5, friends: 1, arrows: 0, par: [1, 1] },
    { gears: 7, friends: 1, arrows: 0, par: [2, 2] },
    { gears: 6, friends: 1, arrows: 1, par: [1, 2] },
    { gears: 7, friends: 2, arrows: 1, par: [2, 2] },
  ],
  Easy: [
    { gears: 8, friends: 2, arrows: 1, par: [2, 3] },
    { gears: 9, friends: 2, arrows: 2, par: [2, 3] },
    { gears: 10, friends: 2, arrows: 2, par: [3, 3] },
    { gears: 11, friends: 2, arrows: 2, par: [3, 4] },
  ],
  Hard: [
    { gears: 12, friends: 2, arrows: 2, par: [3, 4], tricky: true },
    { gears: 13, friends: 3, arrows: 3, par: [3, 5], tricky: true },
    { gears: 14, friends: 3, arrows: 3, par: [4, 5], tricky: true },
    { gears: 15, friends: 3, arrows: 3, par: [4, 6], tricky: true },
  ],
  Expert: [
    { gears: 16, friends: 3, arrows: 3, par: [5, 6], tricky: true },
    { gears: 18, friends: 3, arrows: 3, par: [5, 7], tricky: true },
    { gears: 20, friends: 4, arrows: 4, par: [6, 8], tricky: true },
  ],
}
/** The rung for a level's nth board, counting from 1. */
export const rungOf = (level: Level, n: number): Rung => RUNGS[level][Math.min(Math.max(n, 1), RUNGS[level].length) - 1]
/** The lowest and highest par a level deals. */
export const parSpan = (level: Level): [number, number] => [Math.min(...RUNGS[level].map(r => r.par[0])), Math.max(...RUNGS[level].map(r => r.par[1]))]

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70, Expert: 120 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `gears:${level}`

/** The honeycomb boards grow in: six rows of five, so the biggest still fits a phone. */
const FIELD: readonly Hole[] = Array.from({ length: 30 }, (_, i) => [(i % 5) - Math.floor(Math.floor(i / 5) / 2), Math.floor(i / 5)] as const)

/** A random clump of `n` holes that all hang together. Holes with more neighbours already in are likelier, so clumps stay thick enough to jam. */
function clump(n: number, rng: Rng): Hole[] {
  const got: Hole[] = [pick(rng, FIELD)]
  while (got.length < n) {
    const edge = FIELD.filter(h => !got.includes(h)).flatMap(h => { const k = got.filter(g => touches(g, h)).length; return Array.from({ length: k * k }, () => h) })
    got.push(pick(rng, edge))
  }
  return got
}

/** Whether looking past the arrows can go wrong: some shortest way to free everyone spins somebody the wrong way. */
export function arrowsMatter(b: Board): boolean {
  if (b.friends.every(f => f.way === 0)) return false
  return !!solve({ ...b, friends: b.friends.map(f => ({ ...f, way: 0 as const })) })?.some(p => !solved(b, p))
}

const sameShape = (a: Board, b: Board) => JSON.stringify([a.holes, a.motor, a.friends]) === JSON.stringify([b.holes, b.motor, b.friends])

/**
 * A fresh board: the nth of its level. Clumps are thrown back until the exact
 * solver's par is in the rung's range (so every board can be done), any arrows
 * matter, and, on a tricky rung, the habit fails. `avoid` skips repeating the
 * board just played.
 */
export function generate(level: Level, rng: Rng = Math.random, n = 1, avoid?: Board): Board {
  const R = rungOf(level, n)
  for (;;) {
    const holes = clump(R.gears, rng), nb = neighbours(holes)
    const [motor, ...rest] = shuffle(rng, holes.map((_, i) => i))
    const seats = rest.slice(0, R.friends)
    const base: Board = { level, holes, nb, motor, par: 0, friends: seats.map((at, i) => ({ at, way: i < R.arrows ? (rng() < 0.5 ? 1 : -1) : 0 })) }
    if (!run(base, []).jam) continue
    const plans = solve(base, [], R.par[1])
    if (!plans || plans[0].length < R.par[0]) continue
    const board = { ...base, par: plans[0].length }
    if ((avoid && sameShape(board, avoid)) || (R.arrows && !arrowsMatter(board)) || (R.tricky && habitWorks(board))) continue
    return board
  }
}
