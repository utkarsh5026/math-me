import { pick, shuffle, type Rng } from './rng'
import { boardXp, type Stars } from './puzzle'

/**
 * Fold: cube nets. You see a cube with three faces showing (front, top and
 * right) and a few flat nets of six coloured squares. Tap the net that folds
 * into that cube; it folds up in 3D and turns to match. A wrong net folds too,
 * and the fold shows why it can't make the cube:
 *
 * - opposite: two of the colours you can see land on opposite faces, so you
 *   could never see both at once;
 * - mirror: it makes the mirror image, so the third colour lands on the
 *   wrong side;
 * - mark (Hard): the colours fit, but a symbol sits by the wrong edge.
 *
 * Everything is exact: squares are whole-number cells, and folding is a chain
 * of quarter turns, so every vector here is made of 0, 1 and -1. Coordinates
 * follow CSS, the way the page draws the fold: x right, y down, z toward you.
 * The net's base square stays facing you (the front, +z) and every other
 * square turns 90° away from you about the edge it shares with its parent.
 *
 * Fair by construction: each round is built from one net that makes the cube
 * and wrong nets that each fail for the reason their level promises, checked
 * against all 24 ways to turn the cube.
 */

export type Sq = readonly [number, number] // [column, row]
export type V3 = readonly [number, number, number]
/** A 3×3 matrix, row by row. */
export type M3 = readonly number[]
/** Which side of its parent a square sits on: right, left, up or down. */
export type Dir = 'r' | 'l' | 'u' | 'd'

const mul = (a: M3, b: M3): M3 => {
  const o: number[] = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j])
  return o
}
export const apply = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
export const same = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]]
const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

/** A turn by q quarter turns about one axis, as CSS's rotateX/rotateY/rotateZ(q·90deg) does it. */
export function rot(axis: 'x' | 'y' | 'z', q: number): M3 {
  const k = ((q % 4) + 4) % 4
  const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k]
  if (axis === 'x') return [1, 0, 0, 0, c, -s, 0, s, c]
  if (axis === 'y') return [c, 0, s, 0, 1, 0, -s, 0, c]
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}

/**
 * Each hinge, in its parent square's frame: where the child sits, and the CSS
 * turn (and its sign) that folds the child away from you about the shared edge.
 */
export const HINGE: Record<Dir, { step: Sq; css: 'rotateX' | 'rotateY'; sign: 1 | -1; m: M3 }> = {
  r: { step: [1, 0], css: 'rotateY', sign: 1, m: rot('y', 1) },
  l: { step: [-1, 0], css: 'rotateY', sign: -1, m: rot('y', -1) },
  u: { step: [0, -1], css: 'rotateX', sign: 1, m: rot('x', 1) },
  d: { step: [0, 1], css: 'rotateX', sign: -1, m: rot('x', -1) },
}
const DIRS: Dir[] = ['r', 'l', 'u', 'd']

export type Face = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'
/** Each face's outward direction (y points down, so the top is -y). */
export const NORMAL: Record<Face, V3> = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, -1, 0], bottom: [0, 1, 0] }
const FACES = Object.keys(NORMAL) as Face[]
export const faceOf = (n: V3): Face => FACES.find(f => same(NORMAL[f], n))!

/* ---- Folding ---- */

/** The shape moved so its leftmost column and top row are 0, in reading order. */
export function norm(sqs: readonly Sq[]): Sq[] {
  const mx = Math.min(...sqs.map(s => s[0])), my = Math.min(...sqs.map(s => s[1]))
  return sqs.map(s => [s[0] - mx, s[1] - my] as Sq).sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

/** The square nearest the middle of the net: it stays facing you and the rest fold around it. */
export function centre(sqs: readonly Sq[]): number {
  const cx = sqs.reduce((t, s) => t + s[0], 0) / sqs.length, cy = sqs.reduce((t, s) => t + s[1], 0) / sqs.length
  const d = (s: Sq) => (s[0] - cx) ** 2 + (s[1] - cy) ** 2
  let best = 0
  sqs.forEach((s, i) => { if (d(s) < d(sqs[best])) best = i })
  return best
}

/** How a net folds: the base square, and for every other square its parent and which side of the parent it hangs from. */
export type Plan = { base: number; parent: number[]; dir: (Dir | null)[]; depth: number[] }

/** A breadth-first fold plan from the centre square, so the page and the rules fold every net the same way. */
export function plan(sqs: readonly Sq[]): Plan {
  const base = centre(sqs)
  const parent = sqs.map(() => -1), dir: (Dir | null)[] = sqs.map(() => null), depth = sqs.map(() => 0)
  const seen = new Set([base]), queue = [base]
  while (queue.length) {
    const i = queue.shift()!
    for (const k of DIRS) {
      const [dx, dy] = HINGE[k].step
      const j = sqs.findIndex(s => s[0] === sqs[i][0] + dx && s[1] === sqs[i][1] + dy)
      if (j < 0 || seen.has(j)) continue
      seen.add(j); parent[j] = i; dir[j] = k; depth[j] = depth[i] + 1; queue.push(j)
    }
  }
  return { base, parent, dir, depth }
}

/** Each square's turn once folded: its own frame (right, down, out) carried by every hinge between it and the base. */
export function frames(sqs: readonly Sq[]): M3[] {
  const p = plan(sqs)
  const ms: M3[] = sqs.map(() => I)
  const order = sqs.map((_, i) => i).sort((a, b) => p.depth[a] - p.depth[b])
  for (const i of order) if (i !== p.base) ms[i] = mul(ms[p.parent[i]], HINGE[p.dir[i]!].m)
  return ms
}

/** The outward direction of each square once the net is folded. */
export const normals = (sqs: readonly Sq[]): V3[] => frames(sqs).map(m => apply(m, NORMAL.front))

/** Six squares make a cube when they fold onto six different faces. */
export const isNet = (sqs: readonly Sq[]) => new Set(normals(sqs).map(faceOf)).size === 6

/* ---- Shapes ---- */

const key = (sqs: readonly Sq[]) => sqs.map(s => s.join(',')).join(' ')

/** The different ways a shape looks turned and flipped (up to 8). */
export function variants(sqs: readonly Sq[]): Sq[][] {
  const out: Sq[][] = [], seen = new Set<string>()
  for (const flip of [false, true]) for (let r = 0; r < 4; r++) {
    const v = norm(sqs.map(([x, y]) => {
      let a = flip ? -x : x, b = y
      for (let k = 0; k < r; k++) [a, b] = [-b, a]
      return [a, b] as Sq
    }))
    if (!seen.has(key(v))) { seen.add(key(v)); out.push(v) }
  }
  return out
}

/** One name for a shape however it's turned or flipped. */
export const canon = (sqs: readonly Sq[]) => variants(sqs).map(key).sort()[0]

/** Every shape made of n squares joined edge to edge, one of each up to turning and flipping, grown a square at a time. */
export function polyominoes(n: number): Sq[][] {
  let level = new Map<string, Sq[]>([['0,0', [[0, 0]]]])
  for (let size = 2; size <= n; size++) {
    const next = new Map<string, Sq[]>()
    for (const sqs of level.values()) for (const [x, y] of sqs) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c: Sq = [x + dx, y + dy]
      if (sqs.some(s => s[0] === c[0] && s[1] === c[1])) continue
      const v = norm([...sqs, c]), k = canon(v)
      if (!next.has(k)) next.set(k, v)
    }
    level = next
  }
  return [...level.values()]
}

/** The 35 shapes of six squares, and the 11 of them that fold into a cube. */
export const HEXOMINOES = polyominoes(6)
export const NETS = HEXOMINOES.filter(isNet)

/* ---- Turning the cube ---- */

/** One way to turn the cube: its matrix, and the quarter turns (rotateY, then rotateX, then rotateZ) the page uses to show it. */
export type Turn = { m: M3; q: readonly [number, number, number] }

/** All 24 ways to turn a cube, each with the fewest quarter turns that make it. */
export const TURNS: Turn[] = (() => {
  const out: Turn[] = []
  const qs = [0, 1, -1, 2]
  const cand: [number, number, number][] = []
  for (const a of qs) for (const b of qs) for (const c of qs) cand.push([a, b, c])
  const size = (q: readonly number[]) => q.reduce((t, x) => t + Math.abs(x), 0)
  cand.sort((p, q) => size(p) - size(q))
  for (const q of cand) {
    const m = mul(mul(rot('y', q[0]), rot('x', q[1])), rot('z', q[2]))
    if (!out.some(o => o.m.join() === m.join())) out.push({ m, q })
  }
  return out
})()

/* ---- Painted nets ---- */

/** The six colours (by index) and their names. */
export const COLOURS = ['purple', 'green', 'yellow', 'pink', 'blue', 'red'] as const
/** A square's paint: a colour, and on Hard a symbol by one edge (quarter turns clockwise from the top edge). */
export type Paint = { c: number; mark: number | null }
export type Piece = { sqs: Sq[]; paint: Paint[] }
/** The edge a mark sits by, in the square's own frame. */
const MARK: V3[] = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]]

/** A folded piece: where each colour ends up and which way its mark points. */
export type Cube = { normal: V3; c: number; mark: V3 | null }[]
export function painted(p: Piece): Cube {
  const ms = frames(p.sqs)
  return p.sqs.map((_, i) => ({ normal: apply(ms[i], NORMAL.front), c: p.paint[i].c, mark: p.paint[i].mark === null ? null : apply(ms[i], MARK[p.paint[i].mark!]) }))
}

/** The three faces you see on the cube. */
export const SHOWN: readonly Face[] = ['front', 'top', 'right']
export type View = { face: Face; c: number; mark: V3 | null }[]

/** What you see of a folded piece after a turn: front, top and right. */
export function look(cube: Cube, turn: M3): View {
  return SHOWN.map(face => {
    const s = cube.find(x => same(apply(turn, x.normal), NORMAL[face]))!
    return { face, c: s.c, mark: s.mark && apply(turn, s.mark) }
  })
}

const sameMark = (a: V3 | null, b: V3 | null) => (a === null || b === null ? a === b : same(a, b))
const sameView = (a: View, b: View) => a.every((x, i) => x.c === b[i].c && sameMark(x.mark, b[i].mark))

/** Every turn of the folded piece that shows exactly this view: none means the piece can't make the cube. */
export const turnsShowing = (p: Piece, v: View) => { const cube = painted(p); return TURNS.filter(t => sameView(look(cube, t.m), v)) }
export const makes = (p: Piece, v: View) => turnsShowing(p, v).length > 0

/** Why a piece can or can't make the view. */
export type Why = 'ok' | 'opposite' | 'mirror' | 'mark'

/** The two colours you can see that land on opposite faces of this piece, if any. */
export function oppositePair(p: Piece, v: View): [number, number] | null {
  const cube = painted(p)
  const at = (c: number) => cube.find(x => x.c === c)!.normal
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (same(at(v[i].c), neg(at(v[j].c)))) return [v[i].c, v[j].c]
  return null
}

const plain = (p: Piece): Piece => ({ sqs: p.sqs, paint: p.paint.map(q => ({ c: q.c, mark: null })) })
const plainView = (v: View): View => v.map(x => ({ ...x, mark: null }))

export function why(p: Piece, v: View): Why {
  if (makes(p, v)) return 'ok'
  if (oppositePair(p, v)) return 'opposite'
  return makes(plain(p), plainView(v)) ? 'mark' : 'mirror'
}

/**
 * The turn to show once a piece is folded: the one that makes the view, or
 * else the one that matches the most of it (the front first, then the top),
 * so what's left over is the reason it fails.
 */
export function revealTurn(p: Piece, v: View): Turn {
  const ok = turnsShowing(p, v)
  if (ok.length) return ok[0]
  const cube = painted(p)
  const score = (t: Turn) => { const l = look(cube, t.m); return (l[0].c === v[0].c ? 4 : 0) + (l[1].c === v[1].c ? 2 : 0) + (l[2].c === v[2].c ? 1 : 0) }
  return TURNS.reduce((best, t) => (score(t) > score(best) ? t : best))
}

/** The square of a piece that faces `face` after a turn. */
export const squareOn = (p: Piece, turn: M3, face: Face) => painted(p).findIndex(x => same(apply(turn, x.normal), NORMAL[face]))

/**
 * What the fold shows after a pick: the turn, the squares to ring, and the
 * colours to name. For an opposite pair the rings are both squares of the
 * pair, wherever they land, so the net can show them unfolded.
 */
export type Reveal =
  | { why: 'ok'; turn: Turn; rings: number[] }
  | { why: 'opposite'; turn: Turn; rings: number[]; pair: [number, number] }
  | { why: 'mirror'; turn: Turn; rings: number[]; front: number; top: number; got: number; want: number }
  | { why: 'mark'; turn: Turn; rings: number[] }

export function reveal(p: Piece, v: View): Reveal {
  const w = why(p, v), turn = revealTurn(p, v)
  const on = SHOWN.map(f => squareOn(p, turn.m, f))
  if (w === 'ok') return { why: w, turn, rings: on }
  if (w === 'opposite') {
    const pair = oppositePair(p, v)!
    return { why: w, turn, pair, rings: p.paint.flatMap((q, i) => (pair.includes(q.c) ? [i] : [])) }
  }
  const l = look(painted(p), turn.m)
  if (w === 'mirror') return { why: w, turn, rings: [on[2]], front: v[0].c, top: v[1].c, got: l[2].c, want: v[2].c }
  return { why: w, turn, rings: on.filter((_, k) => !sameMark(l[k].mark, v[k].mark)) }
}

/* ---- Rounds ---- */

export const LEVELS = ['Easy', 'Normal', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * What each level's wrong nets are (one set is picked per round). Easy: two
 * colours you can see land opposite, which you can spot at a glance. Normal:
 * mirror images too. Hard: symbols by an edge, and four nets to choose from.
 */
export const WRONG: Record<Level, readonly (readonly Why[])[]> = {
  Easy: [['opposite', 'opposite']],
  Normal: [['mirror', 'opposite'], ['mirror', 'mirror']],
  Hard: [['mark', 'mirror', 'opposite'], ['mark', 'mark', 'mirror']],
}
/** Cubes in a run. */
export const RUN = 6

export type Round = { view: View; turn: Turn; options: Piece[]; answer: number; why: Why[] }

const randomShape = (rng: Rng, pool: readonly Sq[][]) => pick(rng, variants(pick(rng, pool)))
const randomPaint = (rng: Rng, marks: boolean): Paint[] => shuffle(rng, [0, 1, 2, 3, 4, 5]).map(c => ({ c, mark: marks ? Math.floor(rng() * 4) : null }))

/** One cube and its nets: one that makes it, the rest wrong for the level's reasons, every net a different shape. */
export function makeRound(level: Level, rng: Rng = Math.random): Round {
  const marks = level === 'Hard'
  const answer: Piece = { sqs: randomShape(rng, NETS), paint: randomPaint(rng, marks) }
  const turn = pick(rng, TURNS)
  const view = look(painted(answer), turn.m)
  const used = new Set([canon(answer.sqs)])
  const wrongs: Piece[] = [], whys: Why[] = []
  for (const want of pick(rng, WRONG[level])) {
    for (;;) {
      const sqs = randomShape(rng, NETS.filter(s => !used.has(canon(s))))
      let p: Piece = { sqs, paint: randomPaint(rng, marks) }
      // A wrong mark needs colours that do fit, so start from those and turn the marks.
      if (want === 'mark') {
        if (!makes(plain(p), plainView(view))) continue
        p = { sqs, paint: p.paint.map(q => ({ c: q.c, mark: Math.floor(rng() * 4) })) }
      }
      if (why(p, view) === want) { wrongs.push(p); whys.push(want); used.add(canon(sqs)); break }
    }
  }
  const at = Math.floor(rng() * (wrongs.length + 1))
  return {
    view, turn, answer: at,
    options: [...wrongs.slice(0, at), answer, ...wrongs.slice(at)],
    why: [...whys.slice(0, at), 'ok', ...whys.slice(at)],
  }
}

/** The one net left once every other net is crossed out: it has to be the answer, so the game shows it. Null while there's still a choice. */
export function lastNet(nets: number, crossed: readonly number[]): number | null {
  const left = Array.from({ length: nets }, (_, i) => i).filter(i => !crossed.includes(i))
  return left.length === 1 ? left[0] : null
}

/**
 * What a run counts as answered. A cube the game had to show isn't one the
 * player got right: its wrong nets count as tries, and nothing else does.
 */
export const tally = (misses: number, shown: number) => ({ correct: RUN - shown, attempted: RUN - shown + misses })

/** Stars for a run of six cubes: 3 with no wrong nets, 2 with one or two, else 1. */
export const starsFor = (misses: number): Stars => (misses === 0 ? 3 : misses <= 2 ? 2 : 1)

const LEVEL_XP: Record<Level, number> = { Easy: 0, Normal: 30, Hard: 70 }
export const xpForRun = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const levelKey = (level: Level) => `fold:${level}`
