import { pick, shuffle, type Rng } from './rng'
import { boardXp, type Stars } from './puzzle'

/**
 * Fold: box pals. A pal's sleeping face is printed on one square of a flat cube
 * net. Stick the rest of it on (ears, paws, a tail, feet) so that every part is
 * in the right place once the net folds up. Then fold it: a pal with everything
 * in place wakes up, and any other one folds anyway, with its tail on its head.
 *
 * Everything is exact: squares are whole-number cells, and folding is a chain
 * of quarter turns, so every vector here is made of 0, 1 and -1. Coordinates
 * follow CSS and SVG: x right, y down, z toward you. The net's base square
 * stays facing you (the front, +z) and every other square turns 90° away from
 * you about the edge it shares with its parent.
 *
 * Fair by construction: where each square ends up is worked out by folding the
 * net and standing the box up with its face to the front, so each part has one
 * right home (either side, for a pair of paws).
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

/* ---- Box pals ---- */

/** What gets stuck on. `hold` is a paw with something in it, on Hard. */
export type Part = 'top' | 'side' | 'hold' | 'back' | 'feet'
/** Up in a square's own frame after r quarter turns clockwise. */
export const QUARTER: readonly V3[] = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]]
/** Which way is up for whatever is drawn on each side of a standing box: toward the lid, the back of the lid, and the toes to the front underneath. */
const UP: Record<Face, V3> = { front: [0, -1, 0], back: [0, -1, 0], left: [0, -1, 0], right: [0, -1, 0], top: [0, 0, -1], bottom: [0, 0, 1] }

/**
 * A net with a face printed on square `face`, turned `faceR` quarter turns:
 * the turn that stands the folded box up with that face to the front, the side
 * of the box each square ends up on, and which way is up there.
 */
export type PalNet = { sqs: Sq[]; face: number; faceR: number; turn: Turn; place: Face[]; up: number[] }
export function palNet(sqs: Sq[], face: number, faceR: number): PalNet {
  const ms = frames(sqs)
  const turn = TURNS.find(t => same(apply(t.m, apply(ms[face], NORMAL.front)), NORMAL.front) && same(apply(t.m, apply(ms[face], QUARTER[faceR])), UP.front))!
  const place = ms.map(m => faceOf(apply(turn.m, apply(m, NORMAL.front))))
  const up = ms.map((m, i) => QUARTER.findIndex(q => same(apply(turn.m, apply(m, q)), UP[place[i]])))
  return { sqs, face, faceR, turn, place, up }
}

export type Side = 'left' | 'right'
/** The part that belongs on a side of the box. `hold` is the side holding something, if either does. */
export function partFor(at: Face, hold: Side | null): Part | null {
  if (at === 'front') return null
  if (at === 'top' || at === 'back') return at
  return at === 'bottom' ? 'feet' : at === hold ? 'hold' : 'side'
}

/** One pal to make: its net, what belongs on each square (null for the face), which squares come printed, and the stickers handed out. */
export type Round = { net: PalNet; parts: (Part | null)[]; printed: boolean[]; tray: Part[]; hold: Side | null }

export const LEVELS = ['Learn', 'Easy', 'Normal', 'Hard'] as const
export type Level = (typeof LEVELS)[number]
/** The parts left for the player to stick on; anything else is printed already. One set is picked per pal. */
export const TO_STICK: Record<Level, readonly (readonly Part[])[]> = {
  Learn: [['top', 'feet'], ['top', 'back'], ['back', 'feet']],
  Easy: [['top', 'back', 'feet']],
  Normal: [['top', 'back', 'feet', 'side', 'side']],
  Hard: [['top', 'back', 'feet', 'side', 'hold']],
}

const strip = (sqs: readonly Sq[]) => Math.max(...sqs.map(([x, y]) => Math.max(sqs.filter(s => s[0] === x).length, sqs.filter(s => s[1] === y).length)))
/** The six nets with a straight strip of four, which wraps round the box like a belt: the gentle ones. The other five twist. */
export const STRAIGHT = NETS.filter(s => strip(s) === 4)
export const TWISTY = NETS.filter(s => strip(s) < 4)
const POOL: Record<Level, readonly Sq[][]> = { Learn: STRAIGHT, Easy: STRAIGHT, Normal: NETS, Hard: TWISTY }

/** A pal to make, on a different net from the last one. */
export function makeRound(level: Level, rng: Rng = Math.random, last?: Round): Round {
  const was = last && canon(last.net.sqs)
  const sqs = pick(rng, variants(pick(rng, POOL[level].filter(s => canon(s) !== was))))
  // From Normal up the face can be printed sideways or upside down.
  const net = palNet(sqs, Math.floor(rng() * 6), level === 'Normal' || level === 'Hard' ? Math.floor(rng() * 4) : 0)
  const hold = level === 'Hard' ? pick(rng, ['left', 'right'] as const) : null
  const missing = pick(rng, TO_STICK[level])
  const parts = net.place.map(at => partFor(at, hold))
  return { net, parts, printed: parts.map(p => p === null || !missing.includes(p)), tray: shuffle(rng, [...missing]), hold }
}

/** The table mid-game: the part on each square, and the stickers still in the tray (null where one has been taken). */
export type Desk = { on: (Part | null)[]; tray: (Part | null)[] }
export const deal = (r: Round): Desk => ({ on: r.parts.map((p, i) => (r.printed[i] ? p : null)), tray: [...r.tray] })
export const allOn = (d: Desk) => d.tray.every(t => t === null)

/** Where a sticker comes from: a place in the tray, or a square it's already on. */
export type From = { tray: number } | { square: number }
/** Sticks a sticker on square `to`. One that's there already swaps places with it. Null if it can't go there. */
export function stick(r: Round, d: Desk, from: From, to: number): Desk | null {
  const part = 'tray' in from ? d.tray[from.tray] : r.printed[from.square] ? null : d.on[from.square]
  if (!part || r.printed[to] !== false) return null
  const on = d.on.slice(), tray = d.tray.slice(), there = on[to]
  if ('tray' in from) tray[from.tray] = there; else on[from.square] = there
  on[to] = part
  return { on, tray }
}
/** Takes a sticker off a square and puts it back in the tray. Null if there's nothing there to take. */
export function peel(r: Round, d: Desk, i: number): Desk | null {
  const part = d.on[i]
  if (!part || r.printed[i]) return null
  const at = d.tray.indexOf(null)
  return { on: d.on.map((p, j) => (j === i ? null : p)), tray: d.tray.map((t, j) => (j === at ? part : t)) }
}
/** The squares with nothing on them, or a part that belongs somewhere else. */
export const wrongSquares = (r: Round, d: Desk) => r.parts.flatMap((p, i) => (p !== null && d.on[i] !== p ? [i] : []))
/** The table after a silly fold: what was right stays on, and the rest peels off. */
export const reopen = (r: Round, d: Desk): Desk => wrongSquares(r, d).reduce((t, i) => peel(r, t, i) ?? t, d)

/** The mistake worth pointing at: the part, the side of the box it came out on, and whether it's only on the mirror side. */
export type Blunder = { part: Part; at: Face; mirror: boolean }
export function blunder(r: Round, d: Desk): Blunder | null {
  const bad = wrongSquares(r, d).flatMap(i => (d.on[i] ? [{ part: d.on[i]!, at: r.net.place[i], mirror: partFor(r.net.place[i], null) === 'side' && (d.on[i] === 'hold' || d.on[i] === 'side') }] : []))
  // A tail on the head is a better story than a paw on the back.
  const rank = (b: Blunder) => (b.at === 'top' ? 0 : b.at === 'bottom' ? 1 : 2) + (b.part === 'side' ? 3 : 0)
  return bad.sort((a, b) => rank(a) - rank(b))[0] ?? null
}

/* ---- Runs ---- */

/** Pals in a run. */
export const RUN = 5
/** Every pal gets there in the end; each silly fold on the way is one more try. */
export const tally = (sillies: number) => ({ correct: RUN, attempted: RUN + sillies })
/** Stars for a run: 3 with no silly folds, 2 with one or two, else 1. */
export const starsFor = (sillies: number): Stars => (sillies === 0 ? 3 : sillies <= 2 ? 2 : 1)

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 10, Normal: 40, Hard: 80 }
export const xpForRun = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `fold:${level}`
