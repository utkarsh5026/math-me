import type { Rng } from './rng'
import { boardXp, CAPPED_STARS, type Stars } from './puzzle'

/**
 * Mines: a Minesweeper where guessing is never needed.
 *
 * Each number counts the mines in the (up to) 8 cells around it. Some boards
 * add a twist, a second rule about where the mines are:
 * - All mines touch: the mines form one group (corners count).
 * - No mines touch: no two mines are next to each other, corners included.
 * - No three in a row: never three mines in a line across, down or diagonally.
 *
 * Every board is fair: the generator keeps a board only if the logic solver
 * below can finish it from the opening without a single guess, and a twist
 * board only if the twist is needed at least once (the board can't be
 * finished from the numbers alone). The idea to discover is that two simple
 * rules together prove more than either does alone.
 *
 * The solver works in levels, which also grade a board:
 * 1. Singles: one number (or the twist, or the mine count) settles its cells.
 * 2. Pairs: two numbers that share cells, compared.
 * 3. Deep: "if this cell were a mine, could everything still fit?", checked
 *    exactly by a backtracking search with a node budget. A search that runs
 *    out of budget counts as "not proved", so a board is only kept when every
 *    step is really proved.
 *
 * Knowledge arrays use -1 for unknown, 0 for open (its number is visible) and
 * 1 for a cell known to be a mine.
 */

export type Twist = 'classic' | 'touch' | 'loners' | 'nothree'
export const TWISTS: readonly Twist[] = ['touch', 'loners', 'nothree', 'classic']

export interface Board {
  w: number
  h: number
  mines: boolean[]
  twist: Twist
  total: number
  /** The cell that opens the board (a cell with no mine around it). */
  open: number
  /** The hardest solver level the board needs (1 to 3). */
  grade: number
}

const nbrCache = new Map<string, number[][]>()
/** The neighbours of each cell, corners included. */
export function nbrs(w: number, h: number): number[][] {
  const key = `${w}x${h}`
  const hit = nbrCache.get(key)
  if (hit) return hit
  const n: number[][] = []
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i / w) | 0, out: number[] = []
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy
      if ((dx || dy) && X >= 0 && X < w && Y >= 0 && Y < h) out.push(Y * w + X)
    }
    n.push(out)
  }
  nbrCache.set(key, n)
  return n
}

const tripCache = new Map<string, number[][]>()
/** Every run of three cells in a straight line: across, down or diagonal. */
export function triples(w: number, h: number): number[][] {
  const key = `${w}x${h}`
  const hit = tripCache.get(key)
  if (hit) return hit
  const t: number[][] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const X = x + 2 * dx, Y = y + 2 * dy
      if (X >= 0 && X < w && Y >= 0 && Y < h) t.push([y * w + x, (y + dy) * w + x + dx, Y * w + X])
    }
  }
  tripCache.set(key, t)
  return t
}

/** Whether a full mine layout keeps the twist. */
export function keepsTwist(w: number, h: number, mines: readonly boolean[], twist: Twist): boolean {
  const N = nbrs(w, h)
  if (twist === 'loners') return mines.every((m, i) => !m || N[i].every(j => !mines[j]))
  if (twist === 'nothree') return triples(w, h).every(([a, b, c]) => !(mines[a] && mines[b] && mines[c]))
  if (twist === 'touch') {
    const all = mines.flatMap((m, i) => (m ? [i] : []))
    if (all.length < 2) return true
    const seen = new Set([all[0]]), st = [all[0]]
    while (st.length) { const i = st.pop()!; for (const j of N[i]) if (mines[j] && !seen.has(j)) { seen.add(j); st.push(j) } }
    return seen.size === all.length
  }
  return true
}

/** The number on a cell: how many of its neighbours are mines. */
export const numberAt = (w: number, h: number, mines: readonly boolean[], i: number) => nbrs(w, h)[i].reduce((s, j) => s + (mines[j] ? 1 : 0), 0)
/** Every cell's number. */
export const numbers = (b: Pick<Board, 'w' | 'h' | 'mines'>) => b.mines.map((_, i) => numberAt(b.w, b.h, b.mines, i))

// ---------------------------------------------------------------------------
// The solver.
// ---------------------------------------------------------------------------

/** What the player can see: the numbers (read only where open), the twist and the mine total. */
export interface Ctx { w: number; h: number; nums: readonly number[]; twist: Twist; total: number }
export const ctxOf = (b: Board): Ctx => ({ w: b.w, h: b.h, nums: numbers(b), twist: b.twist, total: b.total })

/** One deduction: these cells are all mines (or all safe), because of the `why` cells. */
export interface Step {
  cells: number[]
  mine: boolean
  level: 1 | 2 | 3
  why: number[]
  rule: 'count' | 'pair' | 'twist' | 'total' | 'deep'
}

/** The default node budget for one exact check. */
export const BUDGET = 40000

function singles(c: Ctx, k: Int8Array, useTwist: boolean): Step | null {
  const N = nbrs(c.w, c.h)
  for (let i = 0; i < k.length; i++) {
    if (k[i] !== 0) continue
    const U = N[i].filter(j => k[j] === -1)
    if (!U.length) continue
    const r = c.nums[i] - N[i].filter(j => k[j] === 1).length
    if (r === 0) return { cells: U, mine: false, level: 1, why: [i], rule: 'count' }
    if (r === U.length) return { cells: U, mine: true, level: 1, why: [i], rule: 'count' }
  }
  if (useTwist && c.twist === 'loners') {
    for (let i = 0; i < k.length; i++) if (k[i] === 1) {
      const U = N[i].filter(j => k[j] === -1)
      if (U.length) return { cells: U, mine: false, level: 1, why: [i], rule: 'twist' }
    }
  }
  if (useTwist && c.twist === 'nothree') {
    for (const t of triples(c.w, c.h)) {
      const m = t.filter(j => k[j] === 1), u = t.filter(j => k[j] === -1)
      if (m.length === 2 && u.length === 1) return { cells: u, mine: false, level: 1, why: m, rule: 'twist' }
    }
  }
  return null
}

function totals(c: Ctx, k: Int8Array): Step | null {
  const U: number[] = []
  let m = 0
  k.forEach((x, i) => { if (x === -1) U.push(i); else if (x === 1) m++ })
  if (!U.length) return null
  if (m === c.total) return { cells: U, mine: false, level: 1, why: [], rule: 'total' }
  if (c.total - m === U.length) return { cells: U, mine: true, level: 1, why: [], rule: 'total' }
  return null
}

function pairs(c: Ctx, k: Int8Array): Step | null {
  const N = nbrs(c.w, c.h)
  const cons: { i: number; U: number[]; r: number }[] = []
  for (let i = 0; i < k.length; i++) {
    if (k[i] !== 0) continue
    const U = N[i].filter(j => k[j] === -1)
    if (U.length) cons.push({ i, U, r: c.nums[i] - N[i].filter(j => k[j] === 1).length })
  }
  for (const A of cons) for (const B of cons) {
    if (A === B) continue
    const I = A.U.filter(j => B.U.includes(j))
    if (!I.length) continue
    const Ao = A.U.filter(j => !I.includes(j)), Bo = B.U.filter(j => !I.includes(j))
    // How many of the shared cells can be mines, given both numbers.
    const lo = Math.max(0, A.r - Ao.length, B.r - Bo.length), hi = Math.min(I.length, A.r, B.r)
    if (Ao.length) {
      if (A.r - hi === Ao.length) return { cells: Ao, mine: true, level: 2, why: [A.i, B.i], rule: 'pair' }
      if (A.r - lo === 0) return { cells: Ao, mine: false, level: 2, why: [A.i, B.i], rule: 'pair' }
    }
  }
  return null
}

/**
 * Can the unknown cells be filled in so that every open number, the mine
 * total and (with useTwist) the twist all hold, with cell `t` set to `v`?
 * true or false is exact; null means the search ran out of budget.
 */
export function canFit(c: Ctx, k: Int8Array, t: number, v: 0 | 1, useTwist = true, budget = BUDGET): boolean | null {
  const N = nbrs(c.w, c.h), n = k.length
  const tw = useTwist ? c.twist : 'classic'
  const a = new Int8Array(k)
  a[t] = v
  const front = new Set<number>()
  for (let i = 0; i < n; i++) if (k[i] === 0) for (const j of N[i]) if (k[j] === -1) front.add(j)
  const unknown: number[] = []
  for (let i = 0; i < n; i++) if (a[i] === -1) unknown.push(i)
  // Classic boards only need the cells next to a number searched: the rest just has to hold the leftover mines.
  const classic = tw === 'classic'
  const vars = unknown.filter(i => front.has(i)).concat(classic ? [] : unknown.filter(i => !front.has(i)))
  const free = classic ? unknown.length - vars.length : 0
  const need = new Map<number, number>(), left = new Map<number, number>()
  for (let i = 0; i < n; i++) if (k[i] === 0) {
    need.set(i, c.nums[i] - N[i].filter(j => a[j] === 1).length)
    left.set(i, N[i].filter(j => a[j] === -1).length)
  }
  for (const [i, r] of need) if (r < 0 || r > left.get(i)!) return false
  let minesLeft = c.total
  for (let i = 0; i < n; i++) if (a[i] === 1) minesLeft--
  const tripsOf: number[][][] = Array.from({ length: n }, () => [])
  if (tw === 'nothree') for (const tr of triples(c.w, c.h)) for (const j of tr) tripsOf[j].push(tr)
  const localOk = (i: number) =>
    tw === 'loners' ? N[i].every(j => a[j] !== 1)
      : tw === 'nothree' ? tripsOf[i].every(tr => !(a[tr[0]] === 1 && a[tr[1]] === 1 && a[tr[2]] === 1))
        : true
  for (let i = 0; i < n; i++) if (a[i] === 1 && !localOk(i)) return false
  let nodes = budget
  const rec = (d: number): boolean | null => {
    if (--nodes < 0) return null
    if (minesLeft < 0 || minesLeft > vars.length - d + free) return false
    if (d === vars.length) {
      // The count check above already makes minesLeft 0 here on twist boards.
      if (classic) return true
      return tw !== 'touch' || keepsTwist(c.w, c.h, Array.from(a, x => x === 1), 'touch')
    }
    const i = vars[d]
    let gaveUp = false
    for (const val of [0, 1] as const) {
      a[i] = val
      const touched = N[i].filter(j => need.has(j))
      let ok = true
      for (const j of touched) {
        left.set(j, left.get(j)! - 1)
        if (val) need.set(j, need.get(j)! - 1)
        if (need.get(j)! < 0 || need.get(j)! > left.get(j)!) ok = false
      }
      if (val) minesLeft--
      const r = ok && (!val || localOk(i)) ? rec(d + 1) : false
      for (const j of touched) { left.set(j, left.get(j)! + 1); if (val) need.set(j, need.get(j)! + 1) }
      if (val) minesLeft++
      a[i] = -1
      if (r === true) return true
      if (r === null) gaveUp = true
    }
    return gaveUp ? null : false
  }
  return rec(0)
}

function deep(c: Ctx, k: Int8Array, useTwist: boolean, budget: number): Step | null {
  const N = nbrs(c.w, c.h)
  const unknown = [...k.keys()].filter(i => k[i] === -1)
  const front = unknown.filter(i => N[i].some(j => k[j] === 0))
  const rule = useTwist && c.twist !== 'classic' ? 'twist' : 'deep'
  for (const t of front.concat(unknown.filter(i => !front.includes(i)))) {
    const why = N[t].filter(j => k[j] === 0)
    if (canFit(c, k, t, 1, useTwist, budget) === false) return { cells: [t], mine: false, level: 3, why, rule }
    if (canFit(c, k, t, 0, useTwist, budget) === false) return { cells: [t], mine: true, level: 3, why, rule }
  }
  return null
}

/** The easiest next deduction from what is known, or null if none is left (a guess would be needed). */
export function nextStep(c: Ctx, k: Int8Array, useTwist = true, budget = BUDGET): Step | null {
  return singles(c, k, useTwist) ?? totals(c, k) ?? pairs(c, k) ?? deep(c, k, useTwist, budget)
}

/**
 * Opens a safe cell, flooding on through cells with no mine around them.
 * Marks them open in `k` and returns each opened cell with its distance from
 * `i` in steps, for the ripple.
 */
export function flood(b: Pick<Board, 'w' | 'h' | 'mines'>, k: Int8Array, i: number): [number, number][] {
  if (k[i] !== -1 || b.mines[i]) return []
  const N = nbrs(b.w, b.h), out: [number, number][] = [[i, 0]]
  k[i] = 0
  for (let h = 0; h < out.length; h++) {
    const [x, d] = out[h]
    if (numberAt(b.w, b.h, b.mines, x) === 0) for (const j of N[x]) if (k[j] === -1) { k[j] = 0; out.push([j, d + 1]) }
  }
  return out
}

/** What the player knows at the start: the opening flooded open. */
export function opening(b: Board): Int8Array {
  const k = new Int8Array(b.w * b.h).fill(-1)
  flood(b, k, b.open)
  return k
}

/** Solves from the opening with logic only: the chain of deductions, or null if it gets stuck. */
export function solve(b: Board, useTwist = true, budget = BUDGET): Step[] | null {
  const k = opening(b), c = ctxOf(b), chain: Step[] = []
  while (k.includes(-1)) {
    const s = nextStep(c, k, useTwist, budget)
    if (!s) return null
    chain.push(s)
    for (const i of s.cells) if (s.mine) k[i] = 1; else flood(b, k, i)
  }
  return chain
}

/**
 * Could this cell have been proved safe (mine = false) or a mine from what is
 * known now? Opening a cell that couldn't is a lucky guess. A search that runs
 * out of budget counts as proved, so a player is never wrongly told they guessed.
 */
export const isForced = (c: Ctx, k: Int8Array, i: number, mine: boolean, budget = BUDGET) => canFit(c, k, i, mine ? 0 : 1, true, budget) !== true

/** Cells whose marks break the twist: two touching mines, three in a row, or (once all are marked) mines in more than one group. */
export function twistBreaks(b: Pick<Board, 'w' | 'h' | 'twist' | 'total'>, marked: readonly boolean[]): Set<number> {
  const out = new Set<number>(), N = nbrs(b.w, b.h)
  if (b.twist === 'loners') marked.forEach((x, i) => { if (x) for (const j of N[i]) if (marked[j]) out.add(i) })
  if (b.twist === 'nothree') for (const t of triples(b.w, b.h)) if (t.every(j => marked[j])) t.forEach(j => out.add(j))
  if (b.twist === 'touch' && marked.filter(Boolean).length === b.total && !keepsTwist(b.w, b.h, marked, 'touch')) marked.forEach((x, i) => { if (x) out.add(i) })
  return out
}

// ---------------------------------------------------------------------------
// Making boards.
// ---------------------------------------------------------------------------

function layout(w: number, h: number, m: number, twist: Twist, rng: Rng): boolean[] | null {
  const n = w * h, N = nbrs(w, h), mines: boolean[] = Array(n).fill(false)
  if (twist === 'touch') {
    // Grow one group: each new mine goes next to one already placed.
    mines[Math.floor(rng() * n)] = true
    for (let placed = 1; placed < m; placed++) {
      const edge = [...new Set(mines.flatMap((x, i) => (x ? N[i].filter(j => !mines[j]) : [])))]
      mines[edge[Math.floor(rng() * edge.length)]] = true
    }
    return mines
  }
  const cells = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]] }
  let placed = 0
  for (const i of cells) {
    if (placed === m) break
    mines[i] = true
    if (keepsTwist(w, h, mines, twist)) placed++
    else mines[i] = false
  }
  return placed === m ? mines : null
}

export interface Spec { w: number; h: number; m: number; twist: Twist; minGrade?: number; maxGrade?: number }

/**
 * One try at a fair board for the spec: a mine layout that keeps the twist,
 * an opening that floods at least 3 cells and at most 45% of the board, a
 * logic solve from there, the twist needed at least once, and a grade in range.
 * null if this try failed any of those.
 */
export function attempt(spec: Spec, rng: Rng): Board | null {
  const { w, h, m, twist, minGrade = 1, maxGrade = 3 } = spec
  const mines = layout(w, h, m, twist, rng)
  if (!mines) return null
  const zeros = mines.flatMap((x, i) => (!x && numberAt(w, h, mines, i) === 0 ? [i] : []))
  if (!zeros.length) return null
  const b: Board = { w, h, mines, twist, total: m, open: zeros[Math.floor(rng() * zeros.length)], grade: 0 }
  const opened = opening(b).filter(x => x === 0).length
  if (opened < 3 || opened > w * h * 0.45) return null
  const chain = solve(b)
  if (!chain) return null
  if (twist !== 'classic' && solve(b, false)) return null
  b.grade = Math.max(...chain.map(s => s.level))
  return b.grade >= minGrade && b.grade <= maxGrade ? b : null
}

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** Mines per board for each level and twist. Easy is always plain rules. */
const MINES: Record<Exclude<Level, 'Easy'>, Record<Twist, number>> = {
  Medium: { classic: 7, touch: 7, loners: 6, nothree: 9 },
  Hard: { classic: 10, touch: 10, loners: 9, nothree: 13 },
}

/**
 * Each level is a clear step up:
 * - Easy: 5×5, 4 mines, plain rules, singles and pairs only.
 * - Medium: 6×6 with a twist (or plain), any grade.
 * - Hard: 7×7 with a twist (or plain), and always at least one deep step.
 */
export function specFor(level: Level, twist: Twist): Spec {
  if (level === 'Easy') return { w: 5, h: 5, m: 4, twist: 'classic', maxGrade: 2 }
  const s = level === 'Medium' ? 6 : 7
  return { w: s, h: s, m: MINES[level][twist], twist, minGrade: level === 'Hard' ? 3 : 1 }
}

const same = (a: Board, b: Board) => a.open === b.open && a.mines.join() === b.mines.join()

/** A fair board for the level and twist (Easy ignores the twist), never the `avoid` board. */
export function generate(level: Level, twist: Twist, rng: Rng = Math.random, avoid?: Board): Board {
  const spec = specFor(level, twist)
  for (let t = 0; t < 5000; t++) {
    const b = attempt(spec, rng)
    if (b && !(avoid && same(b, avoid))) return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} ${twist} board found`)
}

// ---------------------------------------------------------------------------
// Scoring.
// ---------------------------------------------------------------------------

/** Hearts per board: each wrong dig costs one, and the board carries on until they run out. */
export const HEARTS = 3

/**
 * Stars for a cleared board: 3 with no wrong digs, one fewer for each, never
 * below 1. A lucky guess (opening a cell that couldn't be proved yet) or the
 * hint that shows the answer caps it at 2.
 */
export function starsFor(booms: number, capped: boolean): Stars {
  const s = Math.max(1, 3 - booms)
  return (capped ? Math.min(s, CAPPED_STARS) : s) as Stars
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
/** XP for a board: 30, plus the level's bonus, plus 20 for 3 stars (the shared rule). */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag for a board: its level and twist. */
export const levelKey = (level: Level, twist: Twist = 'classic') => `mines:${level}:${level === 'Easy' ? 'classic' : twist}`
