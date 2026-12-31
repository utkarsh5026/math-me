import { int, pick, type Rng } from './rng'
import { boardXp, CAPPED_STARS, type Stars } from './puzzle'

/**
 * Bridges (Hashiwokakero): islands on a grid, each with a number. Lay straight
 * bridges between neighbours, at most two side by side, never crossing, so
 * every number is met and every island is linked. Solvable boards have exactly
 * one answer. The rest have numbers that add up to an odd total, which can't be
 * done: every bridge has two ends, so the total is always twice the bridges.
 */

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Most bridges side by side between two islands. */
export const MAX = 2

export interface Spec {
  w: number; h: number
  isles: readonly [number, number]
  /** Fewest "what if"s that finish a board. Counting alone never does, and the numbers alone always fit several ways, so linking everyone matters too. */
  whatIfs: number
  /** Share of boards that can't be done. */
  odd: number
}
export const SPEC: Record<Level, Spec> = {
  Easy: { w: 6, h: 6, isles: [7, 8], whatIfs: 1, odd: 0 },
  Medium: { w: 7, h: 7, isles: [11, 13], whatIfs: 2, odd: 1 / 6 },
  Hard: { w: 7, h: 9, isles: [16, 19], whatIfs: 3, odd: 1 / 6 },
}
/** Boards a new player solves on Easy before they need a "what if": until then counting is enough. */
export const GENTLE = 3

/** An island: row, column, and how many bridges it wants. */
export type Isle = readonly [r: number, c: number, n: number]

export interface Net {
  isles: readonly Isle[]
  /** Pairs of islands that see each other along a row or column, the upper or left one first. */
  gaps: readonly (readonly [number, number])[]
  /** For each gap, the gaps it would cross. */
  cross: readonly (readonly number[])[]
  /** For each island, its gaps. */
  at: readonly (readonly number[])[]
}

export interface Board extends Net {
  level: Level; w: number; h: number
  /** Bridges in each gap of the only answer; null when the board can't be done. */
  answer: readonly number[] | null
}

export const isFlat = (isles: readonly Isle[], [a, b]: readonly [number, number]) => isles[a][0] === isles[b][0]

/** Works out who sees whom, and which bridges would cross. */
export function netOf(isles: readonly Isle[]): Net {
  const gaps: [number, number][] = []
  isles.forEach(([r, c], a) => {
    let right = -1, down = -1
    isles.forEach(([y, x], b) => {
      if (y === r && x > c && (right < 0 || x < isles[right][1])) right = b
      if (x === c && y > r && (down < 0 || y < isles[down][0])) down = b
    })
    if (right >= 0) gaps.push([a, right])
    if (down >= 0) gaps.push([a, down])
  })
  const cross = gaps.map(g => gaps.flatMap((o, k) => {
    if (isFlat(isles, g) === isFlat(isles, o)) return []
    const [[p, q], [u, d]] = isFlat(isles, g) ? [g, o] : [o, g]
    const [row, left] = isles[p], [top, col] = isles[u]
    return left < col && col < isles[q][1] && top < row && row < isles[d][0] ? [k] : []
  }))
  return { isles, gaps, cross, at: isles.map((_, i) => gaps.flatMap((g, k) => (g.includes(i) ? [k] : []))) }
}

/** Bridges touching each island. */
export const degrees = (b: Net, v: readonly number[]) => b.at.map(ks => ks.reduce((s, k) => s + v[k], 0))

/** For each island, the lowest-numbered island it is linked to. */
export function groups(b: Net, v: readonly number[]): number[] {
  const g = b.isles.map(() => -1)
  b.isles.forEach((_, i) => {
    if (g[i] >= 0) return
    const todo = [i]
    g[i] = i
    for (let x = todo.pop(); x !== undefined; x = todo.pop()) {
      for (const k of b.at[x]) for (const o of b.gaps[k]) if (v[k] > 0 && g[o] < 0) { g[o] = i; todo.push(o) }
    }
  })
  return g
}

/** Groups (by lowest island) whose numbers are all met while other islands are outside: they can never link up. */
export function cutOff(b: Net, v: readonly number[]): number[] {
  const g = groups(b, v), deg = degrees(b, v)
  if (g.every(x => x === 0)) return []
  return [...new Set(g)].filter(k => g.every((x, i) => x !== k || deg[i] === b.isles[i][2]))
}

export const solved = (b: Net, v: readonly number[]) =>
  degrees(b, v).every((d, i) => d === b.isles[i][2]) && groups(b, v).every(x => x === 0)

export const totalOf = (isles: readonly Isle[]) => isles.reduce((s, x) => s + x[2], 0)

// ---------- playing ----------

export type Press =
  | { ok: true; v: number[] }
  | { ok: false; why: 'cross'; gap: number }
  | { ok: false; why: 'full'; isles: number[] }

/** One go at a gap: one more bridge, or none again when no more fit. */
export function press(b: Net, v: readonly number[], k: number): Press {
  const over = b.cross[k].find(o => v[o] > 0)
  if (over !== undefined) return { ok: false, why: 'cross', gap: over }
  const deg = degrees(b, v), full = b.gaps[k].filter(i => deg[i] >= b.isles[i][2])
  if (v[k] === 0 && full.length) return { ok: false, why: 'full', isles: full }
  const to = v[k] === MAX || full.length ? 0 : v[k] + 1
  return { ok: true, v: v.map((x, o) => (o === k ? to : x)) }
}

/** The gap leaving island `i` towards (dr, dc), or -1 if nobody is that way. */
export function toward(b: Net, i: number, dr: number, dc: number): number {
  return b.at[i].find(k => {
    const o = b.isles[b.gaps[k][0] === i ? b.gaps[k][1] : b.gaps[k][0]]
    return Math.sign(o[0] - b.isles[i][0]) === dr && Math.sign(o[1] - b.isles[i][1]) === dc
  }) ?? -1
}

/** Every island in walking order from the first, stepping back over bridges as needed: Pi's stroll, and the winning wave. */
export function stroll(b: Net, v: readonly number[]): number[] {
  const seen = new Set<number>(), out: number[] = []
  let end = 0
  const go = (i: number) => {
    seen.add(i); out.push(i); end = out.length
    for (const k of b.at[i]) for (const o of b.gaps[k]) if (v[k] > 0 && !seen.has(o)) { go(o); out.push(i) }
  }
  go(0)
  return out.slice(0, end)
}

// ---------- the exact solver ----------

interface Range { lo: number[]; hi: number[] }

/** Tightens every gap's range by counting and by "no crossing". False when some number can't be met. */
function count(b: Net, { lo, hi }: Range): boolean {
  for (let again = true; again;) {
    again = false
    for (let i = 0; i < b.isles.length; i++) {
      const n = b.isles[i][2]
      let low = 0, high = 0
      for (const k of b.at[i]) { low += lo[k]; high += hi[k] }
      if (low > n || high < n) return false
      for (const k of b.at[i]) {
        const l = Math.max(lo[k], n - (high - hi[k])), h = Math.min(hi[k], n - (low - lo[k]))
        if (l === lo[k] && h === hi[k]) continue
        // low <= n <= high keeps the range from emptying. The sums are now stale, but only ever too loose, so this is still right; go round again.
        lo[k] = l; hi[k] = h; again = true
      }
    }
    for (let k = 0; k < lo.length; k++) if (lo[k] > 0) for (const o of b.cross[k]) {
      if (lo[o] > 0) return false
      if (hi[o] > 0) { hi[o] = 0; again = true }
    }
  }
  return true
}

/** Counting, plus: could everything still link up, and is no group already cut off? */
const fits = (b: Net, x: Range, linked: boolean) => count(b, x) && (!linked || (groups(b, x.hi).every(g => g === 0) && !cutOff(b, x.lo).length))

const fresh = (b: Net): Range => ({ lo: b.gaps.map(() => 0), hi: b.gaps.map(() => MAX) })
const copy = (x: Range): Range => ({ lo: x.lo.slice(), hi: x.hi.slice() })

/** Counts answers up to `limit` by trying every value the ranges leave. `linked: false` drops the "link every island" rule. */
export function solve(b: Net, { limit = 2, linked = true } = {}): { count: number; first: number[] | null } {
  let n = 0, first: number[] | null = null
  const go = (x: Range) => {
    if (!fits(b, x, linked)) return
    let k = -1
    for (let e = 0; e < x.lo.length; e++) if (x.lo[e] < x.hi[e] && (k < 0 || x.hi[e] - x.lo[e] < x.hi[k] - x.lo[k])) k = e
    if (k < 0) { n++; first ??= x.lo; return }
    for (let val = x.hi[k]; val >= x.lo[k] && n < limit; val--) {
      const y = copy(x)
      y.lo[k] = y.hi[k] = val
      go(y)
    }
  }
  go(fresh(b))
  return { count: n, first }
}

/** Whether counting alone doesn't yet show that a board can't be done. */
const looksFine = (b: Net) => count(b, fresh(b))

/**
 * The answer by counting plus one "what if" at a time: try a value in one gap,
 * and rule it out if it breaks at once. Only ever rules out what can't be, so an
 * answer found this way is the only one, with no guessing. Null when it gets stuck.
 */
export function byRules(b: Net): number[] | null {
  const x = fresh(b)
  if (!fits(b, x, true)) return null
  for (let again = true; again;) {
    again = false
    for (let k = 0; k < x.lo.length; k++) for (const end of ['lo', 'hi'] as const) {
      if (x.lo[k] === x.hi[k]) continue
      const y = copy(x)
      y.lo[k] = y.hi[k] = x[end][k]
      if (fits(b, y, true)) continue
      x[end][k] += end === 'lo' ? 1 : -1
      count(b, x)
      again = true
    }
  }
  return x.lo.every((l, k) => l === x.hi[k]) && solved(b, x.lo) ? x.lo : null
}

/**
 * Whether a board takes at least `n` "what if"s, counting as you go: no choice
 * of fewer finishes it. Ruling something out never hurts, so it is enough to
 * try every first one. For a board that `byRules` finishes.
 */
export function needsWhatIfs(b: Net, n: number): boolean {
  const stuck = (x: Range, left: number): boolean => {
    if (x.lo.every((l, k) => l === x.hi[k])) return false
    if (left === 0) return true
    for (let k = 0; k < x.lo.length; k++) for (const end of ['lo', 'hi'] as const) {
      if (x.lo[k] === x.hi[k]) continue
      const y = copy(x)
      y.lo[k] = y.hi[k] = x[end][k]
      if (fits(b, y, true)) continue
      const z = copy(x)
      z[end][k] += end === 'lo' ? 1 : -1
      count(b, z)
      if (!stuck(z, left - 1)) return false
    }
    return true
  }
  const x = fresh(b)
  count(b, x)
  return n <= 0 || stuck(x, n - 1)
}

// ---------- making boards ----------

const WAYS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const

/** Islands with no numbers yet, and which gaps hold them all together. */
interface Land { net: Net; tree: readonly boolean[] }

/** Grows islands out of each other, so everything is linked. */
function grow(w: number, h: number, size: number, rng: Rng): Land | null {
  const land = new Set<number>(), used = new Set<number>()
  const spots: [number, number][] = [[int(rng, 0, h - 1), int(rng, 0, w - 1)]]
  land.add(spots[0][0] * w + spots[0][1])
  const laid = new Set<string>()
  for (let t = 0; spots.length < size && t < 40 * size; t++) {
    const [r, c] = pick(rng, spots), [dr, dc] = pick(rng, WAYS), far = int(rng, 2, 5)
    const y = r + dr * far, x = c + dc * far
    if (y < 0 || x < 0 || y >= h || x >= w) continue
    const way = Array.from({ length: far }, (_, i) => (r + dr * (i + 1)) * w + c + dc * (i + 1))
    if (way.some(p => land.has(p) || used.has(p))) continue
    // Islands never touch, so there is always water to build over.
    if (WAYS.some(([a, b]) => x + b >= 0 && x + b < w && land.has((y + a) * w + x + b))) continue
    way.slice(0, -1).forEach(p => used.add(p))
    land.add(y * w + x); spots.push([y, x])
    laid.add([r * w + c, y * w + x].sort((a, b) => a - b).join())
  }
  const span = (k: 0 | 1, most: number) => spots.some(s => s[k] === 0) && spots.some(s => s[k] === most)
  if (spots.length < size || !span(0, h - 1) || !span(1, w - 1)) return null
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const net = netOf(spots.map(([r, c]) => [r, c, 0] as const))
  return { net, tree: net.gaps.map(g => laid.has(g.map(i => spots[i][0] * w + spots[i][1]).join())) }
}

/** Lays one or two bridges in every gap that holds the islands together, and a few extra so answers can have rings. The numbers are what that adds up to. */
function number({ net, tree }: Land, rng: Rng): Net {
  const bridges = () => (rng() < 0.45 ? 2 : 1), v = tree.map(t => (t ? bridges() : 0))
  v.forEach((x, k) => { if (!x && !net.cross[k].some(o => v[o]) && rng() < 0.3) v[k] = bridges() })
  const deg = degrees(net, v)
  return { ...net, isles: net.isles.map(([r, c], i) => [r, c, deg[i]] as const) }
}
/** Times the same islands get new numbers before growing others: finding a place for the islands is the slow part. */
const ROLLS = 12

/** A solvable board changed by one on one island, so the total is odd but no single number gives it away. */
function spoil(net: Net, rng: Rng): Net | null {
  const i = int(rng, 0, net.isles.length - 1), by = rng() < 0.5 ? 1 : -1
  if (net.isles[i][2] + by < 1) return null
  const bad = { ...net, isles: net.isles.map((x, k) => (k === i ? [x[0], x[1], x[2] + by] as const : x)) }
  return looksFine(bad) ? bad : null
}

/**
 * Looks for a board a few tries at a time, so a slow one can be made while the
 * last is being played. Each call gives a board, or null to be called again.
 * A `gentle` board (Easy, for a new player) falls to the numbers alone.
 */
export function maker(level: Level, rng: Rng = Math.random, gentle = false): (tries?: number) => Board | null {
  const { w, h, isles: [lo, hi], whatIfs, odd } = SPEC[level]
  const cant = rng() < odd
  let land: Land | null = null, rolls = 0
  return (tries = 1) => {
    for (let t = 0; t < tries; t++) {
      if (!land || rolls++ === ROLLS) { land = grow(w, h, int(rng, lo, hi), rng); rolls = 1; if (!land) continue }
      const net = number(land, rng)
      // Quickest checks first.
      if (needsWhatIfs(net, 1) === gentle) continue
      const answer = byRules(net)
      if (!answer || (!gentle && (solve(net, { linked: false }).count < 2 || !needsWhatIfs(net, whatIfs)))) continue
      if (!cant) return { ...net, level, w, h, answer }
      const bad = spoil(net, rng)
      if (bad) return { ...bad, level, w, h, answer: null }
    }
    return null
  }
}

export function generate(level: Level, rng: Rng = Math.random, gentle = false): Board {
  const make = maker(level, rng, gentle)
  for (;;) { const b = make(50); if (b) return b }
}

// ---------- hints and scoring ----------

/**
 * Hint 2: the unfinished island with the least room to spare, counting what its
 * gaps can still take. It only uses what is on the board, so it never shows
 * whether the board can be done. Null when every number is met.
 */
export function tightest(b: Net, v: readonly number[]): number | null {
  const deg = degrees(b, v), left = b.isles.map((x, i) => x[2] - deg[i])
  let best: number | null = null, room = Infinity
  b.isles.forEach((_, i) => {
    if (!left[i]) return
    const spare = b.at[i].reduce((s, k) => {
      const o = b.gaps[k][0] === i ? b.gaps[k][1] : b.gaps[k][0]
      return s + (b.cross[k].some(x => v[x] > 0) ? 0 : Math.min(MAX - v[k], left[o]))
    }, 0) - left[i]
    if (spare < room) { room = spare; best = i }
  })
  return best
}

/** Hint 3: the gap to put right and how many bridges it takes. Bridges that don't belong come first, so it never cuts a group off. */
export function advise(b: Board, v: readonly number[]): { gap: number; to: number } | null {
  const { answer } = b
  if (!answer) return null
  const extra = answer.findIndex((x, k) => v[k] > x), at = tightest(b, v)
  const near = at === null ? undefined : b.at[at].find(k => v[k] < answer[k])
  const gap = extra >= 0 ? extra : near ?? answer.findIndex((x, k) => v[k] < x)
  return gap < 0 ? null : { gap, to: answer[gap] }
}

/** 3 stars, less one for each group cut off, never below 1. Help or a wrong "Can't be done" caps it at 2. */
export function starsFor(cuts: number, capped: boolean): Stars {
  return Math.min(capped ? CAPPED_STARS : 3, Math.max(1, 3 - cuts)) as Stars
}

const LEVEL_XP: Record<Level, number> = { Easy: 10, Medium: 30, Hard: 60 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const levelKey = (level: Level) => `bridges:${level}`
