import { pick, shuffle, type Rng } from './rng'
import { boardXp } from './puzzle'

/**
 * Gate Runner (Training): a crowd of Pis climbs a track of gates. Each row has
 * one gate per lane; the crowd stays in its lane or steps one lane sideways and
 * runs through that gate (+20, ×3, −30, ÷2, n²). At the top a wall needs a
 * crowd of at least N.
 *
 * "Pick the bigger gate" must not be the strategy. With only + and × gates and
 * a free choice of gate it is provably the best play (every gate is an
 * increasing function, so a bigger crowd now is never worse later), so the
 * levels above Easy add structure that breaks it:
 * - lanes: you can only step one lane sideways, so the big gate now can carry
 *   you away from the ×3 two rows later;
 * - traps: − and ÷ (whole crowds only: the stragglers who don't make a full
 *   group are left behind) and n², whose worth depends on the crowd;
 * - pick-two rows: run two of three gates, in the order you choose
 *   (+10 then ×3 beats ×3 then +10).
 * From Medium up a board is kept only if "bigger every time" falls short of
 * the wall and the best route (par, from an exact search) clears it.
 *
 * Everything is whole numbers; a crowd that reaches 0 has nobody left and the
 * run is over.
 */

export type OpKind = '+' | '-' | 'x' | '/' | '^'
export type Gate = readonly [OpKind, number]
export interface Row { gates: readonly Gate[]; pick2?: boolean }
export type Level = 'Easy' | 'Medium' | 'Hard' | 'Expert'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard', 'Expert']

export interface Board { level: Level; lanes: 2 | 3; start: number; wall: number; rows: readonly Row[] }

/** A move on one row: a lane, or on a pick-two row the two gates in the order run. */
export type Choice = number | readonly [number, number]

interface Spec {
  lanes: 2 | 3
  start: number
  rows: number
  /** Rows (0-based) that are pick-two rows. */
  pick2: readonly number[]
  ops: readonly (readonly [OpKind, readonly number[]])[]
  /** Gate kinds every board must show at least once. */
  needs: readonly OpKind[]
  /** Par stays in this range, so crowds stay readable and the board is worth playing. */
  minPar: number
  maxPar: number
  /** "Bigger every time" must stay at or under this share of par (Medium up), so the gap is real. */
  greedyShare: number
}

export const SPECS: Record<Level, Spec> = {
  Easy: { lanes: 2, start: 10, rows: 4, pick2: [], ops: [['+', [10, 20, 30, 40, 50]], ['x', [2, 3]]], needs: ['+', 'x'], minPar: 100, maxPar: 999, greedyShare: 1 },
  Medium: { lanes: 3, start: 10, rows: 5, pick2: [], ops: [['+', [5, 10, 15, 20, 30, 40, 60]], ['x', [2, 3]]], needs: ['+', 'x'], minPar: 200, maxPar: 1500, greedyShare: 0.85 },
  Hard: { lanes: 3, start: 10, rows: 6, pick2: [], ops: [['+', [10, 20, 30, 50]], ['x', [2, 3]], ['-', [10, 20, 30, 40]], ['/', [2, 3]], ['^', [2]]], needs: ['-', '/', '^'], minPar: 300, maxPar: 9999, greedyShare: 0.8 },
  Expert: { lanes: 3, start: 6, rows: 6, pick2: [1, 4], ops: [['+', [10, 20, 40]], ['x', [2, 3]], ['-', [10, 25, 50]], ['/', [2, 3]], ['^', [2]]], needs: ['-', '/', '^'], minPar: 500, maxPar: 20000, greedyShare: 0.8 },
}

/** The crowd after a gate. Whole numbers only: ÷ leaves the stragglers behind, and a crowd never drops below 0. */
export function apply(x: number, [k, v]: Gate): number {
  switch (k) {
    case '+': return x + v
    case '-': return Math.max(0, x - v)
    case 'x': return x * v
    case '/': return Math.floor(x / v)
    case '^': return x * x
  }
}

/** How a gate is written on the track. */
export function label([k, v]: Gate): string {
  return k === '+' ? `+${v}` : k === '-' ? `−${v}` : k === 'x' ? `×${v}` : k === '/' ? `÷${v}` : 'n²'
}

export const startLane = (b: Board) => (b.lanes === 3 ? 1 : 0)

/** Easy lets you take either gate; on three lanes you stay or step one lane sideways. */
export const canMove = (b: Board, from: number, to: number) =>
  to >= 0 && to < b.lanes && (b.lanes === 2 || Math.abs(from - to) <= 1)

/** One row run: the crowd and lane after it, or null if the choice isn't allowed. */
export function runRow(b: Board, r: number, lane: number, x: number, c: Choice): { x: number; lane: number } | null {
  const row = b.rows[r]
  if (!row) return null
  if (row.pick2) {
    if (typeof c === 'number') return null
    const [p, q] = c
    if (p === q || !row.gates[p] || !row.gates[q]) return null
    const mid = apply(x, row.gates[p])
    return { x: mid <= 0 ? 0 : apply(mid, row.gates[q]), lane: q }
  }
  if (typeof c !== 'number' || !canMove(b, lane, c)) return null
  return { x: apply(x, row.gates[c]), lane: c }
}

/** Runs a whole route. Null if any choice is illegal or the route is the wrong length. */
export function run(b: Board, path: readonly Choice[]): { x: number; lane: number; xs: number[] } | null {
  if (path.length !== b.rows.length) return null
  let x = b.start, lane = startLane(b)
  const xs: number[] = []
  for (let r = 0; r < path.length; r++) {
    if (x <= 0) return null
    const out = runRow(b, r, lane, x, path[r])
    if (!out) return null
    x = out.x; lane = out.lane; xs.push(x)
  }
  return { x, lane, xs }
}

/** Every legal choice on row r from `lane`. */
export function choices(b: Board, r: number, lane: number): Choice[] {
  const row = b.rows[r]
  if (row.pick2) {
    const out: Choice[] = []
    for (let p = 0; p < row.gates.length; p++) for (let q = 0; q < row.gates.length; q++) if (p !== q) out.push([p, q])
    return out
  }
  return Array.from({ length: b.lanes }, (_, j) => j).filter(j => canMove(b, lane, j))
}

/**
 * Exact search: the biggest crowd reachable from row r, `lane` and crowd x,
 * and one route that gets it (ties go to the earliest choice in `choices`
 * order). Memoised on (row, lane, crowd).
 */
export function solve(b: Board, r = 0, lane = startLane(b), x = b.start, memo = new Map<string, { best: number; path: Choice[] }>()): { best: number; path: Choice[] } {
  if (x <= 0) return { best: 0, path: [] }
  if (r === b.rows.length) return { best: x, path: [] }
  const key = `${r}:${lane}:${x}`
  const hit = memo.get(key)
  if (hit) return hit
  let out = { best: -1, path: [] as Choice[] }
  for (const c of choices(b, r, lane)) {
    const step = runRow(b, r, lane, x, c)!
    const s = step.x <= 0 ? { best: 0, path: [] } : solve(b, r + 1, step.lane, step.x, memo)
    if (s.best > out.best) out = { best: s.best, path: [c, ...s.path] }
  }
  memo.set(key, out)
  return out
}

/** Par: the biggest crowd any route can bring to the wall. */
export const par = (b: Board) => solve(b).best

/** The smallest crowd any route can bring to the wall (0 if some route wipes it out). */
export function worst(b: Board, r = 0, lane = startLane(b), x = b.start): number {
  if (x <= 0) return 0
  if (r === b.rows.length) return x
  let w = Infinity
  for (const c of choices(b, r, lane)) { const s = runRow(b, r, lane, x, c)!; w = Math.min(w, worst(b, r + 1, s.lane, s.x)) }
  return w
}

/**
 * "Pick the bigger gate every time": on each row, the gate that leaves the
 * biggest crowd right now (ties: stay in your lane, then the leftmost). On a
 * pick-two row, the bigger gate first, then the bigger of the other two.
 */
export function greedy(b: Board): { x: number; path: Choice[] } {
  let x = b.start, lane = startLane(b)
  const path: Choice[] = []
  for (let r = 0; r < b.rows.length; r++) {
    if (x <= 0) return { x: 0, path }
    const row = b.rows[r]
    let c: Choice
    if (row.pick2) {
      const g = row.gates
      const p = argmax([0, 1, 2], i => apply(x, g[i]), -1)
      const mid = apply(x, g[p])
      const q = argmax([0, 1, 2].filter(i => i !== p), i => apply(mid, g[i]), -1)
      c = [p, q]
    } else c = argmax(choices(b, r, lane) as number[], j => apply(x, row.gates[j]), lane)
    const s = runRow(b, r, lane, x, c)!
    x = s.x; lane = s.lane; path.push(c)
  }
  return { x, path }
}

function argmax(xs: number[], f: (i: number) => number, prefer: number): number {
  let best = xs[0], bv = f(best)
  for (const i of xs.slice(1)) { const v = f(i); if (v > bv || (v === bv && i === prefer && best !== prefer)) { best = i; bv = v } }
  return best
}

/** A round number in (lo, hi]: the target rounded down to two significant figures if that stays above lo. */
export function niceWall(lo: number, hi: number, target: number): number {
  const t = Math.min(hi, Math.max(lo + 1, target))
  const step = 10 ** Math.max(0, String(t).length - 2)
  const r = Math.floor(t / step) * step
  return r > lo && r <= hi ? r : t
}

function randomBoard(level: Level, rng: Rng): Board {
  const s = SPECS[level]
  const rows: Row[] = []
  for (let r = 0; r < s.rows; r++) {
    const n = s.pick2.includes(r) ? 3 : s.lanes
    // Different gates in a row: the gate kinds in a random order (so × isn't drowned out by the many + values),
    // taken in turn, each with a value not used yet in the row. Every kind has enough values for that (see the tests).
    const gates: Gate[] = []
    const kinds = shuffle(rng, s.ops.map(o => o[0]))
    for (let t = 0; t < n; t++) {
      const k = kinds[t % kinds.length]
      gates.push([k, pick(rng, s.ops.find(o => o[0] === k)![1].filter(v => !gates.some(h => h[0] === k && h[1] === v)))])
    }
    rows.push(s.pick2.includes(r) ? { gates: shuffle(rng, gates), pick2: true } : { gates: shuffle(rng, gates) })
  }
  return { level, lanes: s.lanes, start: s.start, wall: 0, rows }
}

/** Why a board can't be used, or null if it is a fair, interesting board (the wall is not checked here). */
export function boardProblem(b: Board): string | null {
  const s = SPECS[b.level]
  const kinds = new Set(b.rows.flatMap(r => r.gates.map(g => g[0])))
  if (s.needs.some(k => !kinds.has(k))) return 'missing a gate kind'
  const best = solve(b), p = best.best, g = greedy(b).x
  if (p > s.maxPar) return 'par too big'
  if (p < s.minPar) return 'par too small'
  if (s.pick2.length && !orderMatters(b, best.path)) return 'order never matters on the best route'
  if (b.level === 'Easy') { if (worst(b) >= p) return 'every route ties' }
  else if (g > p * s.greedyShare) return 'bigger-every-time comes too close'
  return null
}

/** On some pick-two row of the route, running the same two gates the other way round leaves a different crowd. */
export function orderMatters(b: Board, path: readonly Choice[]): boolean {
  let x = b.start, lane = startLane(b)
  for (let r = 0; r < path.length; r++) {
    const c = path[r]
    if (typeof c !== 'number') {
      const there = runRow(b, r, lane, x, c), back = runRow(b, r, lane, x, [c[1], c[0]])
      if (there && back && there.x !== back.x) return true
    }
    const s = runRow(b, r, lane, x, c)
    if (!s) return false
    x = s.x; lane = s.lane
  }
  return false
}

/** Sets the wall: from Medium up above "bigger every time" and at or below par; on Easy above the worst route. */
export function wallFor(b: Board): number {
  const p = par(b)
  const lo = b.level === 'Easy' ? worst(b) : greedy(b).x
  return niceWall(lo, p, lo + Math.ceil((p - lo) * (b.level === 'Easy' ? 0.7 : 0.6)))
}

/**
 * A fresh board for a level. Tries random boards until one passes
 * `boardProblem`; if none does in time (very unlikely), falls back to a
 * hand-checked board, so a board is always returned.
 */
export function generate(level: Level, rng: Rng = Math.random): Board {
  for (let t = 0; t < 4000; t++) {
    const b = randomBoard(level, rng)
    if (!boardProblem(b)) return { ...b, wall: wallFor(b) }
  }
  return { ...FALLBACK[level], wall: wallFor(FALLBACK[level]) }
}

/** Hand-checked boards, one per level, used only if generation runs out of tries (their walls are set by `wallFor`). */
export const FALLBACK: Record<Level, Board> = {
  Easy: { level: 'Easy', lanes: 2, start: 10, wall: 0, rows: [{ gates: [['+', 20], ['x', 2]] }, { gates: [['x', 2], ['+', 20]] }, { gates: [['+', 40], ['x', 2]] }, { gates: [['x', 3], ['+', 50]] }] },
  Medium: { level: 'Medium', lanes: 3, start: 10, wall: 0, rows: [{ gates: [['x', 2], ['+', 5], ['+', 15]] }, { gates: [['+', 60], ['x', 2], ['+', 30]] }, { gates: [['x', 3], ['+', 20], ['+', 10]] }, { gates: [['+', 40], ['+', 10], ['x', 2]] }, { gates: [['+', 10], ['x', 2], ['+', 20]] }] },
  Hard: { level: 'Hard', lanes: 3, start: 10, wall: 0, rows: [{ gates: [['+', 20], ['x', 2], ['-', 10]] }, { gates: [['^', 2], ['+', 30], ['x', 3]] }, { gates: [['-', 40], ['/', 2], ['+', 10]] }, { gates: [['x', 2], ['+', 50], ['/', 3]] }, { gates: [['-', 30], ['/', 2], ['x', 3]] }, { gates: [['+', 30], ['x', 2], ['-', 30]] }] },
  Expert: { level: 'Expert', lanes: 3, start: 6, wall: 0, rows: [{ gates: [['/', 2], ['+', 20], ['x', 3]] }, { gates: [['-', 25], ['x', 3], ['/', 3]], pick2: true }, { gates: [['-', 50], ['/', 3], ['^', 2]] }, { gates: [['x', 2], ['/', 3], ['x', 3]] }, { gates: [['/', 2], ['+', 40], ['/', 3]], pick2: true }, { gates: [['x', 3], ['+', 40], ['+', 20]] }] },
}

// ---------- Playing a run, one tap at a time ----------

/** A run in progress. `first` is the gate already taken on a pick-two row. */
export interface State { r: number; lane: number; x: number; path: Choice[]; first: number | null }

export const begin = (b: Board): State => ({ r: 0, lane: startLane(b), x: b.start, path: [], first: null })
export const finished = (b: Board, s: State) => s.r >= b.rows.length || s.x <= 0

/** One tap on gate j of the current row. Null if that gate can't be taken (the page bumps). */
export function tap(b: Board, s: State, j: number): State | null {
  if (finished(b, s)) return null
  const row = b.rows[s.r]
  const gate = row.gates[j]
  if (!gate) return null
  if (row.pick2) {
    if (s.first === null) return { ...s, x: apply(s.x, gate), first: j }
    if (s.first === j) return null
    return { r: s.r + 1, lane: j, x: apply(s.x, gate), path: [...s.path, [s.first, j]], first: null }
  }
  if (!canMove(b, s.lane, j)) return null
  return { r: s.r + 1, lane: j, x: apply(s.x, gate), path: [...s.path, j], first: null }
}

/** The best crowd still reachable from a state, so the page can tell whether par is still in reach. */
export function bestFrom(b: Board, s: State): number {
  if (s.x <= 0) return 0
  if (s.first !== null) {
    const row = b.rows[s.r]
    let best = 0
    for (let q = 0; q < row.gates.length; q++) if (q !== s.first) best = Math.max(best, solve(b, s.r + 1, q, apply(s.x, row.gates[q])).best)
    return best
  }
  return solve(b, s.r, s.lane, s.x).best
}

// ---------- Scoring and the reveal ----------

export type Stars = 0 | 1 | 2 | 3

/** 0 if the wall held; 1 for breaking it; 2 for at least halfway from the wall to par; 3 for par. */
export function starsFor(b: Board, crowd: number, parValue = par(b)): Stars {
  if (crowd < b.wall) return 0
  if (crowd >= parValue) return 3
  return 2 * crowd >= b.wall + parValue ? 2 : 1
}

/** How a run under par reads: short of the wall when it held, short of par when it broke, null at par. */
export function runMiss(b: Board, crowd: number, parValue = par(b)): string | null {
  if (crowd >= parValue) return null
  const held = crowd < b.wall, off = (held ? b.wall : parValue) - Math.max(0, crowd)
  return `${off.toLocaleString()} short of ${held ? 'the wall' : 'par'}`
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 20, Hard: 40, Expert: 70 }
/** Same shape as the puzzles' XP (`boardXp`, level bonuses as in Dots); nothing for a wall that held. */
export const xpFor = (level: Level, stars: Stars) => (stars === 0 ? 0 : boardXp(LEVEL_XP[level], stars))

/** The session tag that marks which level a run was on. */
export const levelTag = (level: Level) => `gates:${level}`

/** Par runs in a row before Pi suggests the next level. */
export const SUGGEST_AFTER = 3
export const nextLevel = (l: Level): Level | null => LEVELS[LEVELS.indexOf(l) + 1] ?? null

export const sameChoice = (a: Choice | undefined, b: Choice | undefined) =>
  a !== undefined && b !== undefined && (typeof a === 'number' ? a === b : typeof b !== 'number' && a[0] === b[0] && a[1] === b[1])

/**
 * Where par slipped away: the first row whose choice made the best crowd still
 * reachable smaller, the crowd before it, what that choice left, and the best
 * choice from that same spot (with what it left). Measured from the player's
 * own position, so a board with several best routes never blames a move that
 * was still perfect. Null if the route kept par to the end.
 */
export function split(b: Board, mine: readonly Choice[]) {
  let x = b.start, lane = startLane(b)
  for (let r = 0; r < b.rows.length && r < mine.length; r++) {
    const here = solve(b, r, lane, x)
    const a = runRow(b, r, lane, x, mine[r])
    if (!a) return null
    const after = a.x <= 0 ? 0 : solve(b, r + 1, a.lane, a.x).best
    if (after < here.best) {
      const c = runRow(b, r, lane, x, here.path[0])!
      return { row: r, before: x, mine: mine[r], best: here.path[0], mineX: a.x, bestX: c.x, kept: after, could: here.best }
    }
    if (a.x <= 0) return null
    x = a.x; lane = a.lane
  }
  return null
}

/** How a choice reads in the reveal: "+20", or "+10 then ×3" on a pick-two row. */
export function choiceLabel(b: Board, r: number, c: Choice): string {
  const g = b.rows[r].gates
  return typeof c === 'number' ? label(g[c]) : `${label(g[c[0]])} then ${label(g[c[1]])}`
}

/** Taps that play a route (a pick-two choice is two taps). */
export const taps = (path: readonly Choice[]) => path.flatMap(c => (typeof c === 'number' ? [c] : [c[0], c[1]]))

