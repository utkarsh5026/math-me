import { boardXp, CAPPED_STARS, type Stars } from './puzzle'
import { shuffle, type Rng } from './rng'

/**
 * Loop (Slitherlink): draw one closed loop along the dots of a grid. Each
 * number says how many of its four sides the loop uses. Every board has
 * exactly one answer, checked by an exact solver when the board is made.
 *
 * Geometry. A board is w×h squares, so (w+1)×(h+1) dots. Edges are numbered
 * with the horizontal ones first: edge r*w+c joins dot (r,c) to (r,c+1), for
 * r in 0..h and c in 0..w-1. Then vertical ones: edge H + r*(w+1)+c joins dot
 * (r,c) to (r+1,c), where H = (h+1)*w. Dot (r,c) is number r*(w+1)+c, square
 * (r,c) is r*w+c.
 *
 * A single loop is the same thing as a set of "inside" squares that is one
 * piece, whose outside is also one piece reaching the edge of the board, with
 * no 2×2 checkerboard (that would make a dot with four lines). A number is
 * then how many of its four neighbours (off the board counts as outside) are
 * on the other side of the loop from it. The exact solver works on squares.
 */

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

interface Spec {
  size: number
  /** Fewest numbers left, as a share of all squares. 0 = take out every number the answer doesn't need. */
  keep: number
  /**
   * How the board must be solvable: 'simple' by the plain rules in `nextStep`
   * alone, 'try' when one step of "what if this were a line?" is allowed too,
   * 'any' when it only has to have one answer.
   */
  logic: 'simple' | 'try' | 'any'
}
export const SPEC: Record<Level, Spec> = {
  Learn: { size: 4, keep: 0.6, logic: 'simple' },
  Easy: { size: 5, keep: 0.4, logic: 'simple' },
  Medium: { size: 6, keep: 0, logic: 'try' },
  Hard: { size: 7, keep: 0, logic: 'any' },
}

/** An edge's state as the player (or a solver) sees it. */
export const UNKNOWN = 0, LINE = 1, CROSS = 2
export type Mark = typeof UNKNOWN | typeof LINE | typeof CROSS

export interface Board {
  w: number
  h: number
  level: Level
  /** One per square, row by row: the number shown there, or null. */
  clues: (number | null)[]
  /** One per square: inside the answer's loop. */
  inside: boolean[]
  /** One per edge: on the answer's loop. */
  loop: boolean[]
}

// ---------- geometry ----------

export const edgeCount = (w: number, h: number) => (h + 1) * w + h * (w + 1)
export const hEdge = (w: number, r: number, c: number) => r * w + c
export const vEdge = (w: number, h: number, r: number, c: number) => (h + 1) * w + r * (w + 1) + c

/** The two dots (as [row, col]) an edge joins. */
export function edgeEnds(w: number, h: number, e: number): [[number, number], [number, number]] {
  const H = (h + 1) * w
  if (e < H) { const r = Math.floor(e / w), c = e % w; return [[r, c], [r, c + 1]] }
  const k = e - H, r = Math.floor(k / (w + 1)), c = k % (w + 1)
  return [[r, c], [r + 1, c]]
}
export const isVertical = (w: number, h: number, e: number) => e >= (h + 1) * w

/** A square's four sides: top, bottom, left, right. */
export const sides = (w: number, h: number, r: number, c: number) => [hEdge(w, r, c), hEdge(w, r + 1, c), vEdge(w, h, r, c), vEdge(w, h, r, c + 1)]

/** The edges that meet at dot (r,c): 2 at a corner, 3 on a side, 4 inside. */
export function dotEdges(w: number, h: number, r: number, c: number): number[] {
  const out: number[] = []
  if (c > 0) out.push(hEdge(w, r, c - 1))
  if (c < w) out.push(hEdge(w, r, c))
  if (r > 0) out.push(vEdge(w, h, r - 1, c))
  if (r < h) out.push(vEdge(w, h, r, c))
  return out
}

const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const

/** The loop round a set of inside squares. */
export function loopOf(w: number, h: number, inside: boolean[]): boolean[] {
  const I = (r: number, c: number) => r >= 0 && r < h && c >= 0 && c < w && inside[r * w + c]
  const loop = Array<boolean>(edgeCount(w, h)).fill(false)
  for (let r = 0; r <= h; r++) for (let c = 0; c < w; c++) loop[hEdge(w, r, c)] = I(r - 1, c) !== I(r, c)
  for (let r = 0; r < h; r++) for (let c = 0; c <= w; c++) loop[vEdge(w, h, r, c)] = I(r, c - 1) !== I(r, c)
  return loop
}

/** Every square's number for a set of inside squares. */
export function cluesOf(w: number, h: number, inside: boolean[]): number[] {
  const loop = loopOf(w, h, inside)
  return inside.map((_, i) => sides(w, h, Math.floor(i / w), i % w).filter(e => loop[e]).length)
}

/** Inside is one piece, outside is one piece that reaches the board's edge, and there is no 2×2 checkerboard. */
export function isLoopRegion(w: number, h: number, inside: boolean[]): boolean {
  const n = w * h
  const ins = inside.reduce((s, v) => s + (v ? 1 : 0), 0)
  if (ins === 0) return false
  for (let r = 1; r < h; r++) for (let c = 1; c < w; c++) {
    const a = inside[(r - 1) * w + c - 1], b = inside[(r - 1) * w + c], x = inside[r * w + c - 1], d = inside[r * w + c]
    if (a === d && b === x && a !== b) return false
  }
  const seen = new Uint8Array(n)
  const grow = (start: number[], want: boolean) => {
    const q = start.slice()
    for (const s of q) seen[s] = 1
    let k = 0
    while (k < q.length) {
      const i = q[k++], r = Math.floor(i / w), c = i % w
      for (const [dr, dc] of NB) {
        const rr = r + dr, cc = c + dc
        if (rr < 0 || rr >= h || cc < 0 || cc >= w) continue
        const j = rr * w + cc
        if (!seen[j] && inside[j] === want) { seen[j] = 1; q.push(j) }
      }
    }
    return q.length
  }
  if (grow([inside.indexOf(true)], true) !== ins) return false
  const border: number[] = []
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / w), c = i % w
    if (!inside[i] && (r === 0 || c === 0 || r === h - 1 || c === w - 1)) border.push(i)
  }
  return grow(border, false) === n - ins
}

// ---------- the exact solver ----------

/**
 * How many answers a board has, stopping at `limit`. Fills squares row by row
 * as inside or outside, pruning on the numbers, on checkerboards, and after
 * each row on pieces that got cut off (an inside piece that can't meet the
 * rest, or an outside piece walled in away from the board's edge).
 */
export function countSolutions(w: number, h: number, clues: (number | null)[], limit = 2): { count: number; first: boolean[] | null } {
  const n = w * h
  const val = new Int8Array(n).fill(-1)
  let count = 0, first: boolean[] | null = null

  const get = (r: number, c: number) => (r < 0 || r >= h || c < 0 || c >= w ? 0 : val[r * w + c])
  const clueOk = (r: number, c: number) => {
    if (r < 0 || r >= h || c < 0 || c >= w) return true
    const v = clues[r * w + c]
    if (v === null || v === undefined) return true
    const me = val[r * w + c]
    if (me < 0) return true
    let diff = 0, open = 0
    for (const [dr, dc] of NB) {
      const o = get(r + dr, c + dc)
      if (o < 0) open++
      else if (o !== me) diff++
    }
    return diff <= v && diff + open >= v
  }
  const seen = new Int32Array(n)
  let stamp = 0
  /** After row r is filled: false if some piece is cut off. Returns 'closed' when the inside is finished (everything after must be outside). */
  const rowCheck = (r: number): boolean | 'closed' => {
    stamp++
    let insidePieces = 0, insideCut = false
    for (let i = 0; i < (r + 1) * w; i++) {
      if (seen[i] === stamp) continue
      const want = val[i]
      let touchesRow = false, touchesEdge = false
      const q = [i]; seen[i] = stamp
      for (let k = 0; k < q.length; k++) {
        const j = q[k], rr = Math.floor(j / w), cc = j % w
        if (rr === r) touchesRow = true
        if (rr === 0 || cc === 0 || cc === w - 1) touchesEdge = true
        for (const [dr, dc] of NB) {
          const r2 = rr + dr, c2 = cc + dc
          if (r2 < 0 || r2 > r || c2 < 0 || c2 >= w) continue
          const x = r2 * w + c2
          if (seen[x] !== stamp && val[x] === want) { seen[x] = stamp; q.push(x) }
        }
      }
      if (want === 1) { insidePieces++; if (!touchesRow) insideCut = true }
      else if (!touchesRow && !touchesEdge) return false
    }
    if (insideCut) return insidePieces === 1 ? 'closed' : false
    return true
  }

  const rec = (i: number, closed: boolean): boolean => {
    if (i === n) {
      const inside = Array.from(val, v => v === 1)
      if (!isLoopRegion(w, h, inside)) return false
      count++
      if (!first) first = inside
      return count >= limit
    }
    const r = Math.floor(i / w), c = i % w
    for (const v of closed ? [0] : [0, 1]) {
      val[i] = v
      let ok = clueOk(r, c) && clueOk(r - 1, c) && clueOk(r, c - 1) && clueOk(r + 1, c) && clueOk(r, c + 1)
      if (ok && r > 0 && c > 0) {
        const a = val[i - w - 1], b = val[i - w], x = val[i - 1]
        if (a === v && b === x && a !== b) ok = false
      }
      let nextClosed = closed
      if (ok && c === w - 1 && r < h - 1) {
        const rc = rowCheck(r)
        if (rc === false) ok = false
        else if (rc === 'closed') nextClosed = true
      }
      if (ok && rec(i + 1, nextClosed)) { val[i] = -1; return true }
    }
    val[i] = -1
    return false
  }
  rec(0, false)
  return { count, first }
}

// ---------- the step-by-step solver (hints, and grading boards) ----------

export type Why =
  | { kind: 'full'; cell: number } // a number already has all its sides
  | { kind: 'needs'; cell: number } // a number needs every side it has left
  | { kind: 'busy'; dot: number } // a dot already has two lines
  | { kind: 'dead'; dot: number } // a dot with no line and one way out
  | { kind: 'onward'; dot: number } // a dot with one line and one way on
  | { kind: 'early'; edge: number } // this edge would close a loop too soon
  | { kind: 'try'; edge: number; cell: number | null; dot: number | null } // a line here would break this number or dot

export interface Step {
  /** The edges this step settles. */
  edges: number[]
  mark: typeof LINE | typeof CROSS
  why: Why
}

/**
 * The next thing that simple rules prove from `marks`, or null if they prove
 * nothing more. Rules, simplest first: a number with all its sides; a number
 * that needs all it has left; a dot with two lines; a dead end; the only way
 * on; and an edge that would close a small loop too early.
 */
export function nextStep(b: Pick<Board, 'w' | 'h' | 'clues'>, marks: ArrayLike<number>, deep = false): Step | null {
  const simple = simpleStep(b, marks)
  if (simple || !deep) return simple
  return tryStep(b, marks)
}

function simpleStep(b: Pick<Board, 'w' | 'h' | 'clues'>, marks: ArrayLike<number>): Step | null {
  const { w, h, clues } = b
  for (let i = 0; i < w * h; i++) {
    const v = clues[i]
    if (v === null) continue
    const s = sides(w, h, Math.floor(i / w), i % w)
    const lines = s.filter(e => marks[e] === LINE).length, open = s.filter(e => marks[e] === UNKNOWN)
    if (!open.length) continue
    if (lines === v) return { edges: open, mark: CROSS, why: { kind: 'full', cell: i } }
    if (lines + open.length === v) return { edges: open, mark: LINE, why: { kind: 'needs', cell: i } }
  }
  for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) {
    const es = dotEdges(w, h, r, c), dot = r * (w + 1) + c
    const lines = es.filter(e => marks[e] === LINE).length, open = es.filter(e => marks[e] === UNKNOWN)
    if (!open.length) continue
    if (lines === 2) return { edges: open, mark: CROSS, why: { kind: 'busy', dot } }
    if (lines === 0 && open.length === 1) return { edges: open, mark: CROSS, why: { kind: 'dead', dot } }
    if (lines === 1 && open.length === 1) return { edges: open, mark: LINE, why: { kind: 'onward', dot } }
  }
  const early = earlyClose(b, marks)
  if (early !== null) return { edges: [early], mark: CROSS, why: { kind: 'early', edge: early } }
  return null
}

/**
 * Where simple rules are stuck: an open edge that, drawn as a line (or as a
 * ✕), leads by simple rules to a number or dot that can't be right. Then it
 * must be the other one.
 */
function tryStep(b: Pick<Board, 'w' | 'h' | 'clues'>, marks: ArrayLike<number>): Step | null {
  const E = edgeCount(b.w, b.h)
  for (let e = 0; e < E; e++) {
    if (marks[e] !== UNKNOWN) continue
    for (const guess of [LINE, CROSS] as const) {
      const m = Int8Array.from(marks as ArrayLike<number>)
      m[e] = guess
      const bad = settle(b, m)
      if (bad) return { edges: [e], mark: guess === LINE ? CROSS : LINE, why: { kind: 'try', edge: e, ...bad } }
    }
  }
  return null
}

/** Run simple rules on `m` in place. Returns the number or dot that breaks, if one does. */
function settle(b: Pick<Board, 'w' | 'h' | 'clues'>, m: Int8Array): { cell: number | null; dot: number | null } | null {
  // Each simple step settles at least one open edge, so this always ends.
  for (;;) {
    const bad = broken(b, m)
    if (bad) return bad
    const s = simpleStep(b, m)
    if (!s) return null
    for (const x of s.edges) m[x] = s.mark
  }
}

/** A number or dot that can no longer be right, or a loop closed too soon. */
export function broken(b: Pick<Board, 'w' | 'h' | 'clues'>, m: ArrayLike<number>): { cell: number | null; dot: number | null } | null {
  const { w, h, clues } = b
  for (let i = 0; i < w * h; i++) {
    const v = clues[i]
    if (v === null) continue
    const s = sides(w, h, Math.floor(i / w), i % w)
    const lines = s.filter(e => m[e] === LINE).length, open = s.filter(e => m[e] === UNKNOWN).length
    if (lines > v || lines + open < v) return { cell: i, dot: null }
  }
  for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) {
    const es = dotEdges(w, h, r, c)
    const lines = es.filter(e => m[e] === LINE).length, open = es.filter(e => m[e] === UNKNOWN).length
    if (lines > 2 || (lines === 1 && open === 0)) return { cell: null, dot: r * (w + 1) + c }
  }
  // A closed loop is only allowed if it's the whole answer.
  if (hasCycle(w, h, m) && !check(b, m).solved) return { cell: null, dot: null }
  return null
}

/** Some lines make a closed loop (not necessarily all of them). */
function hasCycle(w: number, h: number, m: ArrayLike<number>): boolean {
  const parent = Int32Array.from({ length: (w + 1) * (h + 1) }, (_, i) => i)
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  for (let e = 0; e < edgeCount(w, h); e++) if (m[e] === LINE) {
    const [[a, b2], [c, d]] = edgeEnds(w, h, e)
    const x = find(a * (w + 1) + b2), y = find(c * (w + 1) + d)
    if (x === y) return true
    parent[x] = y
  }
  return false
}

/** An open edge joining the two ends of one stretch of line, where closing it can't be the whole answer. */
function earlyClose(b: Pick<Board, 'w' | 'h' | 'clues'>, marks: ArrayLike<number>): number | null {
  const { w, h } = b
  const D = (w + 1) * (h + 1), E = edgeCount(w, h)
  const parent = Int32Array.from({ length: D }, (_, i) => i)
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
  const dotOf = ([r, c]: [number, number]) => r * (w + 1) + c
  let total = 0
  for (let e = 0; e < E; e++) if (marks[e] === LINE) {
    total++
    const [a, z] = edgeEnds(w, h, e)
    parent[find(dotOf(a))] = find(dotOf(z))
  }
  const size = new Int32Array(D)
  for (let e = 0; e < E; e++) if (marks[e] === LINE) size[find(dotOf(edgeEnds(w, h, e)[0]))]++
  for (let e = 0; e < E; e++) {
    if (marks[e] !== UNKNOWN) continue
    const [a, z] = edgeEnds(w, h, e)
    const ra = find(dotOf(a))
    if (ra !== find(dotOf(z))) continue
    // Closing here makes a loop of size[ra]+1 lines. That's only fine if it's every line and every number is then met.
    if (size[ra] !== total) return e
    const after = Array.from({ length: E }, (_, k) => (k === e ? LINE : marks[k]))
    const met = b.clues.every((v, i) => v === null || sides(w, h, Math.floor(i / w), i % w).filter(x => after[x] === LINE).length === v)
    if (!met) return e
  }
  return null
}

/** Apply rules until they stop. True if they settle every edge to the answer. `deep` allows the one-step "what if" rule. */
export function solvesByRules(b: Pick<Board, 'w' | 'h' | 'clues' | 'loop'>, deep = false): boolean {
  const marks = new Int8Array(edgeCount(b.w, b.h))
  for (let guard = 0; guard < marks.length + 1; guard++) {
    const s = nextStep(b, marks, deep)
    if (!s) break
    for (const e of s.edges) marks[e] = s.mark
  }
  return b.loop.every((on, e) => (on ? marks[e] === LINE : marks[e] === CROSS))
}

// ---------- the board maker ----------

/** Grow a random inside region from one square, keeping it a valid loop shape, until it covers about `share` of the board. */
export function randomRegion(w: number, h: number, rng: Rng, share = 0.5): boolean[] {
  const n = w * h
  const inside = Array<boolean>(n).fill(false)
  inside[Math.floor(rng() * n)] = true
  const target = Math.max(2, Math.round(n * share))
  let have = 1
  // While short of the target there is always an outside square touching the inside, since the inside is one connected piece.
  for (let tries = 0; have < target && tries < n * 30; tries++) {
    const edge: number[] = []
    for (let i = 0; i < n; i++) {
      if (inside[i]) continue
      const r = Math.floor(i / w), c = i % w
      if (NB.some(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr >= 0 && rr < h && cc >= 0 && cc < w && inside[rr * w + cc] })) edge.push(i)
    }
    const pickI = edge[Math.floor(rng() * edge.length)]
    inside[pickI] = true
    if (isLoopRegion(w, h, inside)) have++
    else inside[pickI] = false
  }
  return inside
}

/**
 * A board for a level with exactly one answer. Grows a random loop, shows
 * every number, then takes numbers away in random order while the answer stays
 * the only one, down to the level's floor. Below Hard, a number only comes
 * out if the rules can still finish the board, so those boards never need a
 * guess.
 */
export function generate(level: Level, rng: Rng = Math.random): Board {
  const { size, keep, logic } = SPEC[level]
  const w = size, h = size, n = w * h
  for (;;) {
    const inside = randomRegion(w, h, rng, 0.4 + rng() * 0.2) // always a loop shape
    const all = cluesOf(w, h, inside)
    const clues: (number | null)[] = all.slice()
    const loop = loopOf(w, h, inside)
    const ok = () => (logic === 'any' ? countSolutions(w, h, clues, 2).count === 1 : solvesByRules({ w, h, clues, loop }, logic === 'try'))
    // Rules only make forced moves, so a board they finish has just one answer.
    if (logic !== 'any' && !ok()) continue
    const floor = Math.ceil(keep * n)
    let shown = n
    for (const i of shuffle(rng, Array.from({ length: n }, (_, k) => k))) {
      if (shown <= floor) break
      clues[i] = null
      if (ok()) shown--
      else clues[i] = all[i]
    }
    return { w, h, level, clues, inside, loop }
  }
}

// ---------- checking the player's lines ----------

export interface Check {
  /** Lines round each square. */
  count: number[]
  /** Lines at each dot. */
  deg: number[]
  /** The lines make exactly one closed loop. */
  closed: boolean
  /** Dots in order round the loop, when closed. */
  path: [number, number][]
  /** Closed, and every number has its count. */
  solved: boolean
}

export function check(b: Pick<Board, 'w' | 'h' | 'clues'>, marks: ArrayLike<number>): Check {
  const { w, h, clues } = b
  const L = (e: number) => marks[e] === LINE
  const count = clues.map((_, i) => sides(w, h, Math.floor(i / w), i % w).filter(L).length)
  const deg: number[] = []
  for (let r = 0; r <= h; r++) for (let c = 0; c <= w; c++) deg.push(dotEdges(w, h, r, c).filter(L).length)
  const lines: number[] = []
  for (let e = 0; e < edgeCount(w, h); e++) if (L(e)) lines.push(e)
  let closed = false, path: [number, number][] = []
  if (lines.length >= 4 && deg.every(d => d === 0 || d === 2)) {
    const a = edgeEnds(w, h, lines[0])[0]
    path = [a]
    let prev = -1, cur = a
    for (let guard = 0; guard <= lines.length; guard++) {
      const next = dotEdges(w, h, cur[0], cur[1]).find(e => L(e) && e !== prev)!
      const [p, q] = edgeEnds(w, h, next)
      cur = p[0] === cur[0] && p[1] === cur[1] ? q : p
      prev = next
      if (cur[0] === a[0] && cur[1] === a[1]) break
      path.push(cur)
    }
    closed = path.length === lines.length
  }
  const met = clues.every((v, i) => v === null || v === count[i])
  return { count, deg, closed, path, solved: closed && met }
}

/** How far each inside square is from the loop (0 = touching it), for the candy wave on a win. */
export function rings(w: number, h: number, inside: boolean[]): number[] {
  const d = inside.map(() => -1)
  let q: number[] = []
  inside.forEach((v, i) => {
    if (!v) return
    const r = Math.floor(i / w), c = i % w
    if (NB.some(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr < 0 || rr >= h || cc < 0 || cc >= w || !inside[rr * w + cc] })) { d[i] = 0; q.push(i) }
  })
  for (let k = 1; q.length; k++) {
    const nq: number[] = []
    for (const i of q) {
      const r = Math.floor(i / w), c = i % w
      for (const [dr, dc] of NB) {
        const rr = r + dr, cc = c + dc
        if (rr < 0 || rr >= h || cc < 0 || cc >= w) continue
        const j = rr * w + cc
        if (inside[j] && d[j] < 0) { d[j] = k; nq.push(j) }
      }
    }
    q = nq
  }
  return d
}

/** Lines between square (r,c) and the right-hand edge of the board: odd means the square is inside. */
export const crossings = (w: number, h: number, marks: ArrayLike<number>, r: number, c: number) =>
  Array.from({ length: w - c }, (_, k) => c + 1 + k).filter(cc => marks[vEdge(w, h, r, cc)] === LINE)

// ---------- scoring ----------

/**
 * Stars for a solved board: 3, less one for each wrong closed loop (a "sour"
 * loop), never below 1. The hint's last step caps it at 2.
 */
export function starsFor(sours: number, capped: boolean): Stars {
  const s = Math.max(1, 3 - sours)
  return (capped ? Math.min(s, CAPPED_STARS) : s) as Stars
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 10, Medium: 30, Hard: 60 }
/** XP for a board: 30, plus the level's bonus, plus 20 for 3 stars (the shared rule). */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag and best-time key for a level. */
export const levelKey = (level: Level) => `loop:${level}`
