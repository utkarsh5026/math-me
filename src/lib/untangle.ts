import { shuffle, type Rng } from './rng'
import { boardXp, CAPPED_STARS, starsFor } from './puzzle'
import { pickPicture, pictureById, PICTURE_SHARE } from './untanglePictures'

/**
 * Untangle: a network of dots joined by lines. Drag the dots until no two
 * lines cross (and no line runs over a dot it isn't part of).
 *
 * The idea to discover is Euler's formula. A network drawn flat with no
 * crossings and V ≥ 3 dots has at most 3V − 6 lines, and at most 2V − 4 when
 * every line joins two teams of dots (no triangles). So a network with more
 * lines than that can never be untangled, however long you drag: the five
 * all-linked dots (10 lines, room for 9) and the three houses joined to three
 * utilities (9 lines, room for 8) are the classic two.
 *
 * Every board is fair:
 * - A board that can be done is built from a drawing with no crossings: dots
 *   are scattered, then lines are added only where they cross nothing and
 *   pass clear of every other dot. That drawing is kept as `solution`, the
 *   proof that it can be done. The start puts the dots on a circle in a
 *   shuffled order, which tangles the lines.
 * - A board that can't is built around five all-linked dots, or three houses
 *   and three utilities, with extra dots that keep the count over the limit:
 *   each extra dot brings 3 more lines to the five (the limit grows by 3), or
 *   2 or more lines to one team of the houses board (the limit grows by 2).
 *   So `proof` always finds the reason, and the reveal shows it.
 * - On the big levels (Expert and Master) that whole-board count would need far
 *   more lines than a board that can be done, so the pattern hides instead: a
 *   few dots inside the network break the limit by themselves (`hidden`), while
 *   the board as a whole has a perfectly ordinary number of lines. If a part
 *   can't be drawn flat, neither can the whole, so the count of that part is
 *   the proof.
 *
 * The board is an integer grid, SIZE by SIZE, and dots sit on whole points,
 * so every crossing test is exact integer arithmetic, with no rounding.
 */

export { starsFor }

/** A point on the board, in whole units from the top left. */
export type Pt = { x: number; y: number }
export type Edge = readonly [number, number]

/** The board is SIZE × SIZE units. */
export const SIZE = 1000
/** A dot's radius (smaller on the big levels, see RULES). A line closer than this to a dot it isn't part of runs over it, which counts as a tangle. */
export const R = 44
/** Dots stay this far inside the edge of the board. */
export const EDGE = R + 8

// ---------------------------------------------------------------- the rule

const orient = (a: Pt, b: Pt, c: Pt) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))

/** Whether segments ab and cd cross at a point inside both (touching or overlapping is caught by `runsOver`). */
export function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/**
 * Whether the segment ab passes within r of p (p not an end of it). Exact:
 * compares squared distances, all whole numbers well under 2^53.
 */
export function runsOver(p: Pt, a: Pt, b: Pt, r = R): boolean {
  const abx = b.x - a.x, aby = b.y - a.y, apx = p.x - a.x, apy = p.y - a.y
  const ab2 = abx * abx + aby * aby, dot = apx * abx + apy * aby
  if (ab2 === 0 || dot <= 0) return apx * apx + apy * apy < r * r
  if (dot >= ab2) { const bx = p.x - b.x, by = p.y - b.y; return bx * bx + by * by < r * r }
  // Squared distance to the line is (|ap|² · |ab|² − dot²) / |ab|².
  return (apx * apx + apy * apy) * ab2 - dot * dot < r * r * ab2
}

/** Where two crossing segments meet, for drawing the marker (not used to decide anything). */
export function meet(a: Pt, b: Pt, c: Pt, d: Pt): Pt {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
}

export interface Tangles {
  /** Pairs of lines (by index) that cross. */
  pairs: [number, number][]
  /** Dots a line runs over, with the line. */
  over: [number, number][]
  /** Lines in a crossing or running over a dot. */
  bad: Set<number>
  /** Dots that are part of a bad line or have a line over them. */
  upset: Set<number>
  /** Crossings plus dots run over: 0 means untangled. */
  count: number
}

/** Every tangle on a board with dots of radius r. */
export function tangles(edges: readonly Edge[], pos: readonly Pt[], r = R): Tangles {
  const pairs: [number, number][] = [], over: [number, number][] = [], bad = new Set<number>(), upset = new Set<number>()
  edges.forEach(([u, v], i) => {
    for (let j = i + 1; j < edges.length; j++) {
      const [s, t] = edges[j]
      if (u === s || u === t || v === s || v === t) continue
      if (crosses(pos[u], pos[v], pos[s], pos[t])) { pairs.push([i, j]); bad.add(i); bad.add(j) }
    }
    for (let w = 0; w < pos.length; w++) {
      if (w !== u && w !== v && runsOver(pos[w], pos[u], pos[v], r)) { over.push([w, i]); bad.add(i); upset.add(w) }
    }
  })
  for (const i of bad) { upset.add(edges[i][0]); upset.add(edges[i][1]) }
  return { pairs, over, bad, upset, count: pairs.length + over.length }
}

export const isUntangled = (edges: readonly Edge[], pos: readonly Pt[], r = R) => tangles(edges, pos, r).count === 0

// ---------------------------------------------------------------- why some can't be done

/** The most lines a flat drawing of v dots can hold (Euler's formula, v ≥ 3). */
export const flatLimit = (v: number) => 3 * v - 6
/** The most when every line joins two teams of dots (no triangles), v ≥ 3. */
export const teamLimit = (v: number) => 2 * v - 4

/** Splits the dots into two teams with every line between the teams, or null if that can't be done. */
export function twoTeams(n: number, edges: readonly Edge[]): number[] | null {
  const team: number[] = Array(n).fill(-1), nb: number[][] = Array.from({ length: n }, () => [])
  for (const [u, v] of edges) { nb[u].push(v); nb[v].push(u) }
  for (let s = 0; s < n; s++) {
    if (team[s] !== -1) continue
    team[s] = 0
    const q = [s]
    for (let k = 0; k < q.length; k++) {
      for (const w of nb[q[k]]) {
        if (team[w] === -1) { team[w] = 1 - team[q[k]]; q.push(w) }
        else if (team[w] === team[q[k]]) return null
      }
    }
  }
  return team
}

/**
 * Why a network can't be drawn flat: more lines than there is room for.
 * `part` is there when only some of the dots break the limit: those dots, and
 * which lines (by index) join them. Then `teams` is −1 for every other dot.
 */
export type Proof = { lines: number; limit: number; part?: { dots: number[]; at: number[] } } & (
  | { kind: 'flat' }
  | { kind: 'teams'; teams: number[] })

/** The counting reason a network can't be drawn flat, or null if counting doesn't rule it out. */
export function proof(n: number, edges: readonly Edge[]): Proof | null {
  if (n < 3) return null
  if (edges.length > flatLimit(n)) return { kind: 'flat', lines: edges.length, limit: flatLimit(n) }
  const teams = twoTeams(n, edges)
  if (teams && edges.length > teamLimit(n)) return { kind: 'teams', lines: edges.length, limit: teamLimit(n), teams }
  return null
}

/** The counting reason some of the dots can't be drawn flat by themselves, or null. Looks only at the lines between those dots. */
export function partProof(n: number, edges: readonly Edge[], dots: readonly number[]): Proof | null {
  const at = edges.flatMap(([u, v], i) => (dots.includes(u) && dots.includes(v) ? [i] : []))
  const p = proof(dots.length, at.map((i): Edge => norm(dots.indexOf(edges[i][0]), dots.indexOf(edges[i][1]))))
  if (!p) return null
  const part = { dots: [...dots], at }
  if (p.kind === 'flat') return { ...p, part }
  const teams: number[] = Array(n).fill(-1)
  dots.forEach((v, i) => { teams[v] = p.teams[i] })
  return { ...p, teams, part }
}

// ---------------------------------------------------------------- levels and boards

export const LEVELS = ['Learn', 'Easy', 'Hard', 'Expert', 'Master'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Dots, lines on a board that can be done, the fewest tangles at the start, how
 * often a board can't be done, and the radius of a dot. `core` is on the big
 * levels, where a board that can't be done has a line count from the same range
 * and hides a pattern of that many dots (fewest and most) in it.
 */
export const RULES: Record<Level, { n: number; lines: readonly [number, number]; minTangles: number; cant: number; r: number; core?: readonly [number, number] }> = {
  Learn: { n: 6, lines: [7, 9], minTangles: 3, cant: 0.2, r: R },
  Easy: { n: 8, lines: [11, 14], minTangles: 5, cant: 0.25, r: R },
  Hard: { n: 11, lines: [19, 23], minTangles: 8, cant: 0.25, r: R },
  Expert: { n: 14, lines: [26, 31], minTangles: 60, cant: 0.25, r: 36, core: [5, 7] },
  Master: { n: 18, lines: [33, 39], minTangles: 100, cant: 0.25, r: 30, core: [5, 8] },
}

export interface Board {
  level: Level
  n: number
  edges: Edge[]
  start: Pt[]
  /** A drawing with no tangles: the proof that it can be done. Null when it can't. */
  solution: Pt[] | null
  /** Why it can't be done. Null when it can. */
  proof: Proof | null
  /** The picture this network secretly is (an id in untanglePictures.ts), or null. Only boards that can be done are pictures. */
  picture: string | null
}

const key = (u: number, v: number) => (u < v ? `${u}-${v}` : `${v}-${u}`)
const norm = (u: number, v: number): Edge => (u < v ? [u, v] : [v, u])

function connectedMinDeg2(n: number, edges: readonly Edge[]): boolean {
  const deg = Array(n).fill(0), nb: number[][] = Array.from({ length: n }, () => [])
  for (const [u, v] of edges) { deg[u]++; deg[v]++; nb[u].push(v); nb[v].push(u) }
  if (deg.some(d => d < 2)) return false
  const seen = new Set([0]), q = [0]
  for (let k = 0; k < q.length; k++) for (const w of nb[q[k]]) if (!seen.has(w)) { seen.add(w); q.push(w) }
  return seen.size === n
}

/** Dots scattered at least `gap` apart inside the board's middle. */
function scatter(n: number, rng: Rng, gap = 190): Pt[] {
  const lo = 110, hi = SIZE - 110
  for (;;) {
    const pts: Pt[] = []
    for (let tries = 0; pts.length < n && tries < 4000; tries++) {
      const p = { x: lo + Math.floor(rng() * (hi - lo + 1)), y: lo + Math.floor(rng() * (hi - lo + 1)) }
      if (pts.every(q => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= gap * gap)) pts.push(p)
    }
    if (pts.length === n) return pts
  }
}

/**
 * A network that can be untangled, with its untangled drawing: lines are
 * tried shortest-ish first and kept only if they cross no line already kept
 * and pass well clear of every other dot.
 */
export function planar(n: number, lines: readonly [number, number], rng: Rng, r = R): { edges: Edge[]; solution: Pt[] } {
  for (;;) {
    const pts = scatter(n, rng, Math.round((190 * r) / R))
    const want = lines[0] + Math.floor(rng() * (lines[1] - lines[0] + 1))
    const cands: { e: Edge; w: number }[] = []
    for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) cands.push({ e: [u, v], w: Math.hypot(pts[u].x - pts[v].x, pts[u].y - pts[v].y) * (0.6 + 0.8 * rng()) })
    cands.sort((a, b) => a.w - b.w)
    const edges: Edge[] = []
    const clear = (p: Pt, a: Pt, b: Pt) => {
      // Keep lines at least 1.6 dot radii from other dots in the solution, so it reads clearly.
      const abx = b.x - a.x, aby = b.y - a.y, apx = p.x - a.x, apy = p.y - a.y
      const ab2 = abx * abx + aby * aby, dot = apx * abx + apy * aby, c = 1.6 * r
      if (dot <= 0 || dot >= ab2) return true
      return (apx * apx + apy * apy) * ab2 - dot * dot >= c * c * ab2
    }
    for (const { e: [u, v] } of cands) {
      if (edges.length >= want) break
      if (edges.some(([s, t]) => s !== u && s !== v && t !== u && t !== v && crosses(pts[u], pts[v], pts[s], pts[t]))) continue
      if (pts.some((p, w) => w !== u && w !== v && !clear(p, pts[u], pts[v]))) continue
      edges.push([u, v])
    }
    if (edges.length === want && connectedMinDeg2(n, edges) && isUntangled(edges, pts, r)) return { edges, solution: pts }
  }
}

/** Distinct picks of k from 0..m−1. */
function choose(rng: Rng, m: number, k: number): number[] {
  const a = Array.from({ length: m }, (_, i) => i)
  for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, k)
}

/**
 * A network that can't be untangled, with n dots: five all-linked dots plus
 * extra dots with 3 lines each, or three houses joined to three utilities
 * plus extra dots joined to 2 or 3 dots of one team. Dots are numbered in a
 * random order, so the core isn't always dots 0 to 4.
 */
export function tangled(n: number, rng: Rng): Edge[] {
  const flat = n < 6 || rng() < 0.5
  const edges: Edge[] = []
  if (flat) {
    for (let u = 0; u < 5; u++) for (let v = u + 1; v < 5; v++) edges.push([u, v])
    for (let x = 5; x < n; x++) for (const w of choose(rng, x, 3)) edges.push([w, x])
  } else {
    const team: number[] = [0, 0, 0, 1, 1, 1]
    for (let u = 0; u < 3; u++) for (let v = 3; v < 6; v++) edges.push([u, v])
    for (let x = 6; x < n; x++) {
      // Join the new dot to one team; it joins the other.
      const side = rng() < 0.5 ? 0 : 1, mates = team.map((t, i) => (t === side ? i : -1)).filter(i => i >= 0)
      const k = Math.min(mates.length, 2 + Math.floor(rng() * 2))
      for (const w of choose(rng, mates.length, k)) edges.push([mates[w], x])
      team.push(1 - side)
    }
  }
  const relabel = choose(rng, n, n)
  const seen = new Set<string>()
  return edges.map(([u, v]) => norm(relabel[u], relabel[v])).filter(([u, v]) => !seen.has(key(u, v)) && !!seen.add(key(u, v)))
}

/**
 * A big network that can't be untangled, with a line count from the same range
 * as one that can: a small `tangled` pattern of `core` dots, the other dots
 * joined on by two lines each, then lines added anywhere except between two
 * dots of the pattern until there are enough. Returns the pattern's dots too.
 * The count is picked first and the pattern to fit it, so neither the number
 * of lines nor the numbering of the dots gives the answer away.
 */
export function hidden(n: number, lines: readonly [number, number], core: readonly [number, number], rng: Rng): { edges: Edge[]; dots: number[] } {
  const want = lines[0] + Math.floor(rng() * (lines[1] - lines[0] + 1))
  for (;;) {
    const c = core[0] + Math.floor(rng() * (core[1] - core[0] + 1))
    const edges = tangled(c, rng), seen = new Set(edges.map(([u, v]) => key(u, v)))
    if (edges.length + 2 * (n - c) > want) continue
    const add = (u: number, v: number) => { if (u !== v && !seen.has(key(u, v))) { seen.add(key(u, v)); edges.push(norm(u, v)) } }
    for (let x = c; x < n; x++) for (const w of choose(rng, x, 2)) add(w, x)
    while (edges.length < want) add(Math.floor(rng() * n), c + Math.floor(rng() * (n - c)))
    const relabel = choose(rng, n, n)
    return { edges: shuffle(rng, edges.map(([u, v]) => norm(relabel[u], relabel[v]))), dots: relabel.slice(0, c).sort((a, b) => a - b) }
  }
}

/** The dots on a circle in a shuffled order: the classic tangled start. */
export function circleStart(n: number, rng: Rng): Pt[] {
  const order = choose(rng, n, n), pos: Pt[] = Array(n)
  order.forEach((v, k) => {
    const a = (k / n) * 2 * Math.PI - Math.PI / 2
    pos[v] = { x: Math.round(SIZE / 2 + 380 * Math.cos(a)), y: Math.round(SIZE / 2 + 380 * Math.sin(a)) }
  })
  return pos
}

/**
 * A new board for the level. `wantCant` forces a board that can (false) or
 * can't (true) be done. About one board in three that can be done is a
 * picture (PICTURE_SHARE) on the levels that have pictures: its drawing is the solution, so it is fair the same
 * way. `found` is the gallery, so a new picture is preferred; `picture` forces
 * one by id.
 */
export function generate(level: Level, rng: Rng = Math.random, wantCant?: boolean, opts: { found?: ReadonlySet<string>; picture?: string } = {}): Board {
  const r = RULES[level]
  const forced = pictureById(opts.picture)
  const cant = forced ? false : wantCant ?? rng() < r.cant
  const pic = cant ? null : forced ?? (rng() < PICTURE_SHARE ? pickPicture(level, rng, opts.found) : null)
  const maze = cant && r.core ? hidden(r.n, r.lines, r.core, rng) : null
  const { edges, solution } = maze ? { edges: maze.edges, solution: null }
    : cant ? { edges: tangled(r.n, rng), solution: null }
    : pic ? { edges: pic.edges.map(([u, v]): Edge => [u, v]), solution: pic.pts.map(p => ({ ...p })) }
    : planar(r.n, r.lines, rng, r.r)
  // The most tangled of a few circle orders that reach the level's minimum.
  let start = circleStart(r.n, rng), best = tangles(edges, start, r.r).count
  for (let k = 0; k < 40 && best < r.minTangles; k++) {
    const s = circleStart(r.n, rng), c = tangles(edges, s, r.r).count
    if (c > best) { start = s; best = c }
  }
  return { level, n: r.n, edges, start, solution, proof: maze ? partProof(r.n, edges, maze.dots) : proof(r.n, edges), picture: pic?.id ?? null }
}

/** Keeps a dragged dot on the board, on a whole point. */
export const clampPt = (p: Pt): Pt => ({
  x: Math.max(EDGE, Math.min(SIZE - EDGE, Math.round(p.x))),
  y: Math.max(EDGE, Math.min(SIZE - EDGE, Math.round(p.y))),
})
/** The dots after moving dot v to p (kept on the board). Never changes its input. */
export const moveDot = (pos: readonly Pt[], v: number, p: Pt): Pt[] => pos.map((q, i) => (i === v ? clampPt(p) : q))

/** The average length of dot v's lines: how far its bands are stretched, for the note they sing. 0 for a dot with no lines. */
export function stretch(edges: readonly Edge[], pos: readonly Pt[], v: number): number {
  const mine = edges.filter(([a, b]) => a === v || b === v)
  return mine.reduce((sum, [a, b]) => sum + Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y), 0) / Math.max(1, mine.length)
}
/** Bands this short sing the lowest note (G3), and this long the highest (G5, two octaves up). */
export const SING = { short: 100, long: 900, low: 196 } as const
/** The pitch a band stretched to `length` sings, in Hz: the same stretch always climbs the same musical step. */
export const singHz = (length: number) => SING.low * Math.pow(2, 2 * Math.max(0, Math.min(1, (length - SING.short) / (SING.long - SING.short))))

/** How many lines from the dot to each other dot, for the win wave. */
export function hops(n: number, edges: readonly Edge[], from: number): number[] {
  const d: number[] = Array(n).fill(Infinity), nb: number[][] = Array.from({ length: n }, () => [])
  for (const [u, v] of edges) { nb[u].push(v); nb[v].push(u) }
  d[from] = 0
  const q = [from]
  for (let k = 0; k < q.length; k++) for (const w of nb[q[k]]) if (d[w] === Infinity) { d[w] = d[q[k]] + 1; q.push(w) }
  return d.map(x => (x === Infinity ? 0 : x))
}

/** What Pi says after a wrong "Can't be done": the board goes on, stars capped. */
export const WRONG_CLAIM = `It can be done. Keep dragging. Max ${CAPPED_STARS} stars now.`

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70, Expert: 120, Master: 180 }
/**
 * Untangle has no exact par (the fewest drags is too hard to work out
 * exactly), so a solve earns 3 stars, or 2 after a wrong "Can't be done".
 */
export const starsForSolve = (capped: boolean) => starsFor(0, null, capped)
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `untangle:${level}`
/** The best time (ms) untangling a board on the level. */
export const bestKey = (level: Level) => `untangle:time:${level}`
