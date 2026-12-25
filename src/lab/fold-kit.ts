import { apply, faceOf, frames, NETS, NORMAL, plan, same, TURNS, variants, type Dir, type Face, type Plan, type Sq, type Turn, type V3 } from '../lib/fold'
import { pick, shuffle, type Rng } from '../lib/rng'

/**
 * The paper engine behind the Fold prototypes: a net whose every hinge can sit
 * at any angle, springs to move them, and a plain orthographic camera. Seen
 * that way each square of paper is one SVG matrix, so anything drawn on a
 * square stays on it while it folds. Axes as in lib/fold.ts: x right, y down,
 * z toward you; the outside of the box faces you while the net lies flat.
 */

export type Vec = [number, number, number]
export type Mat = [Vec, Vec, Vec] // rows
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const mix = (a: Vec, ka: number, b: Vec, kb: number): Vec => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb]
export const mv = (m: Mat, v: Vec): Vec => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as Vec
export const mm = (a: Mat, b: Mat): Mat => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])) as Mat
const RAD = Math.PI / 180
export const rotX = (d: number): Mat => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [[1, 0, 0], [0, c, -s], [0, s, c]] }
export const rotY = (d: number): Mat => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [[c, 0, s], [0, 1, 0], [-s, 0, c]] }
export const rotZ = (d: number): Mat => { const c = Math.cos(d * RAD), s = Math.sin(d * RAD); return [[c, -s, 0], [s, c, 0], [0, 0, 1]] }

/** One square of paper in space: its middle, its right and down directions, and the way its outside faces. */
export type Sheet = { c: Vec; x: Vec; y: Vec; n: Vec }

/** The square hinged to side `d` of `p`, folded `deg` degrees back from flat (90 is a box corner). */
export function hinge(p: Sheet, d: Dir, deg: number): Sheet {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD)
  if (d === 'r' || d === 'l') {
    const k = d === 'r' ? 1 : -1
    const x = mix(p.x, c, p.n, -s * k), n = mix(p.n, c, p.x, s * k)
    return { c: add(add(p.c, p.x, k / 2), x, k / 2), x, y: p.y, n }
  }
  const k = d === 'd' ? 1 : -1
  const y = mix(p.y, c, p.n, -s * k), n = mix(p.n, c, p.y, s * k)
  return { c: add(add(p.c, p.y, k / 2), y, k / 2), x: p.x, y, n }
}

/** Every square of a net with hinge i at `deg[i]`. The base square stays put at its place in the net. */
export function sheets(sqs: readonly Sq[], pl: Plan, deg: readonly number[]): Sheet[] {
  const out: Sheet[] = []
  for (const i of sqs.map((_, i) => i).sort((a, b) => pl.depth[a] - pl.depth[b]))
    out[i] = i === pl.base ? { c: [sqs[i][0], sqs[i][1], 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] } : hinge(out[pl.parent[i]], pl.dir[i]!, deg[i])
  return out
}

/* ---- Springs ---- */

export type Spring = { v: number; vel: number; to: number; k: number; c: number }
export const spring = (v: number, k = 170, c = 16): Spring => ({ v, vel: 0, to: v, k, c })
export const step = (s: Spring, dt: number) => { s.vel += (s.k * (s.to - s.v) - s.c * s.vel) * dt; s.v += s.vel * dt }

/* ---- Turning the finished box ---- */

type Quat = [number, number, number, number]
/** The turn as an axis and an angle in degrees, so it can be shown part way. */
export function axisAngle(m: Mat): { axis: Vec; deg: number } {
  const t = m[0][0] + m[1][1] + m[2][2]
  const q: Quat = t > 0 ? [1 + t, m[2][1] - m[1][2], m[0][2] - m[2][0], m[1][0] - m[0][1]]
    : m[0][0] >= m[1][1] && m[0][0] >= m[2][2] ? [m[2][1] - m[1][2], 1 + m[0][0] - m[1][1] - m[2][2], m[0][1] + m[1][0], m[0][2] + m[2][0]]
      : m[1][1] >= m[2][2] ? [m[0][2] - m[2][0], m[0][1] + m[1][0], 1 - m[0][0] + m[1][1] - m[2][2], m[1][2] + m[2][1]]
        : [m[1][0] - m[0][1], m[0][2] + m[2][0], m[1][2] + m[2][1], 1 - m[0][0] - m[1][1] + m[2][2]]
  const L = Math.hypot(...q), w = q[0] / L, s = Math.hypot(q[1], q[2], q[3]) / L
  if (s < 1e-9) return { axis: [0, 1, 0], deg: 0 }
  let deg = (2 * Math.atan2(s, w)) / RAD
  let axis: Vec = [q[1] / L / s, q[2] / L / s, q[3] / L / s]
  if (deg > 180) { deg = 360 - deg; axis = [-axis[0], -axis[1], -axis[2]] }
  return { axis, deg }
}
export function about(a: Vec, deg: number): Mat {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), k = 1 - c, [x, y, z] = a
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]
}
export const turnMat = (t: Turn): Mat => [0, 1, 2].map(r => [t.m[r * 3], t.m[r * 3 + 1], t.m[r * 3 + 2]]) as Mat

/* ---- Box pals: what goes where ---- */

export type Part = 'top' | 'side' | 'back' | 'feet'
export const PART_OF: Record<Face, Part | 'face'> = { front: 'face', back: 'back', top: 'top', bottom: 'feet', left: 'side', right: 'side' }
/** Which way is up for whatever is drawn on each side of a standing box: toward the top, and front to back on the lid, toes to the front underneath. */
const UP: Record<Face, V3> = { front: [0, -1, 0], back: [0, -1, 0], left: [0, -1, 0], right: [0, -1, 0], top: [0, 0, -1], bottom: [0, 0, 1] }
/** Up in the square's own frame after r quarter turns clockwise. */
export const QUARTER: readonly V3[] = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]]

export type Sticker = { part: Part | 'face'; r: number }
export type PalNet = { sqs: Sq[]; face: number; faceR: number; turn: Turn; place: Face[]; up: number[] }

/** A net with the pal's face printed on one square: where every other square ends up once the box stands with that face to the front, and which way is up there. */
export function palNet(sqs: Sq[], face: number, faceR: number): PalNet {
  const ms = frames(sqs)
  const turn = TURNS.find(t => same(apply(t.m, apply(ms[face], NORMAL.front)), NORMAL.front) && same(apply(t.m, apply(ms[face], QUARTER[faceR])), UP.front))!
  const place = sqs.map((_, i) => faceOf(apply(turn.m, apply(ms[i], NORMAL.front))))
  const up = sqs.map((_, i) => QUARTER.findIndex(q => same(apply(turn.m, apply(ms[i], q)), UP[place[i]])))
  return { sqs, face, faceR, turn, place, up }
}

/** The squares whose sticker is missing, on the wrong side of the box or (when turning counts) the wrong way up. */
export const wrongSquares = (n: PalNet, on: readonly (Sticker | null)[], turns: boolean) =>
  n.sqs.map((_, i) => i).filter(i => { const s = on[i]; return !s || s.part !== PART_OF[n.place[i]] || (turns && s.r !== n.up[i]) })

export const PAL_LEVELS = ['Learn', 'Easy', 'Normal', 'Hard'] as const
export type PalLevel = (typeof PAL_LEVELS)[number]
/** What the player sticks on at each level; the rest is printed on already. */
const MISSING: Record<PalLevel, readonly (readonly Part[])[]> = {
  Learn: [['top', 'feet'], ['top', 'back'], ['back', 'feet']],
  Easy: [['top', 'back', 'feet']],
  Normal: [['top', 'back', 'feet', 'side', 'side']],
  Hard: [['top', 'back', 'feet', 'side', 'side']],
}
const longest = (s: readonly Sq[]) => { const m = new Map<string, number>(); for (const [x, y] of s) for (const k of [`x${x}`, `y${y}`]) m.set(k, (m.get(k) ?? 0) + 1); return Math.max(...m.values()) }
/** The nets with a straight strip of four are the gentle ones; the others twist. */
export const STRAIGHT = NETS.filter(s => longest(s) === 4), TWISTY = NETS.filter(s => longest(s) < 4)

export type PalRound = { net: PalNet; start: (Sticker | null)[]; tray: Part[]; turns: boolean }
export function palRound(level: PalLevel, rng: Rng = Math.random): PalRound {
  const pool = level === 'Learn' || level === 'Easy' ? STRAIGHT : level === 'Normal' ? NETS : [...TWISTY, ...NETS]
  const sqs = pick(rng, variants(pick(rng, pool)))
  const sideways = level === 'Normal' || level === 'Hard'
  const net = palNet(sqs, Math.floor(rng() * 6), sideways ? Math.floor(rng() * 4) : 0)
  const missing = pick(rng, MISSING[level])
  const start = sqs.map((_, i): Sticker | null => { const p = PART_OF[net.place[i]]; return p !== 'face' && missing.includes(p) ? null : { part: p, r: net.up[i] } })
  return { net, start, tray: shuffle(rng, [...missing]), turns: level === 'Hard' }
}

/* ---- Snip: a box cut open ---- */

export const SIDES: readonly Face[] = ['front', 'back', 'left', 'right', 'top', 'bottom']
/** Each side of a closed box as a sheet, drawn the way up it stands. */
export const BOX: Record<Face, Sheet> = {
  front: { c: [0, 0, .5], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] },
  back: { c: [0, 0, -.5], x: [-1, 0, 0], y: [0, 1, 0], n: [0, 0, -1] },
  right: { c: [.5, 0, 0], x: [0, 0, -1], y: [0, 1, 0], n: [1, 0, 0] },
  left: { c: [-.5, 0, 0], x: [0, 0, 1], y: [0, 1, 0], n: [-1, 0, 0] },
  top: { c: [0, -.5, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] },
  bottom: { c: [0, .5, 0], x: [1, 0, 0], y: [0, 0, -1], n: [0, 1, 0] },
}
/** The twelve edges, each by the two sides that meet there. */
export type Edge = readonly [Face, Face]
export const EDGES: readonly Edge[] = SIDES.flatMap((a, i) => SIDES.slice(i + 1).filter(b => !same(NORMAL[a], NORMAL[b].map(x => -x || 0) as unknown as V3)).map(b => [a, b] as const))
const near = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6
/** Which side of sheet `a` its neighbour `b` hangs from. */
export function sideTo(a: Face, b: Face): Dir {
  const p = BOX[a], n = BOX[b].n
  return near(p.x, n) ? 'r' : near(mix(p.x, -1, p.x, 0), n) ? 'l' : near(p.y, n) ? 'd' : 'u'
}
/** The sides still joined to each side, by the edges not cut. */
export const joined = (cut: ReadonlySet<number>) => {
  const m = new Map<Face, { to: Face; e: number }[]>(SIDES.map(s => [s, []]))
  EDGES.forEach(([a, b], e) => { if (!cut.has(e)) { m.get(a)!.push({ to: b, e }); m.get(b)!.push({ to: a, e }) } })
  return m
}
/** Whether the box is still one piece. */
export function onePiece(cut: ReadonlySet<number>): boolean {
  const m = joined(cut), seen = new Set<Face>(['front']), todo: Face[] = ['front']
  while (todo.length) for (const { to } of m.get(todo.pop()!)!) if (!seen.has(to)) { seen.add(to); todo.push(to) }
  return seen.size === 6
}
/**
 * How a partly cut box can move: sides left with one hinge swing free, and so
 * does anything that only hangs from those. What can't move is the core. After
 * seven cuts nothing is left but one side with the rest hanging from it.
 */
export type Loose = { core: Face[]; hang: { side: Face; from: Face; dir: Dir; e: number }[] }
export function loose(cut: ReadonlySet<number>, prefer: Face = 'front'): Loose {
  const m = joined(cut), left = new Set<Face>(SIDES), hang: Loose['hang'] = []
  for (;;) {
    const s = SIDES.filter(f => left.has(f) && left.size > 1 && m.get(f)!.filter(j => left.has(j.to)).length === 1)
    const f = s.find(x => x !== prefer) ?? s[0]
    if (!f) break
    const { to, e } = m.get(f)!.find(j => left.has(j.to))!
    left.delete(f); hang.unshift({ side: f, from: to, dir: sideTo(to, f), e })
  }
  return { core: [...left], hang }
}
/** The flat shape a fully cut box makes, one square per side. */
export function flatShape(cut: ReadonlySet<number>, root: Face): Map<Face, Sq> {
  // Each side's place in the plane, and its own right and down directions there.
  const at = new Map<Face, Sheet>([[root, { c: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }]])
  const m = joined(cut), todo = [root]
  while (todo.length) {
    const f = todo.pop()!
    for (const { to } of m.get(f)!) if (!at.has(to)) { at.set(to, swing(at.get(f)!, f, to, 0)); todo.push(to) }
  }
  return new Map([...at].map(([f, s]) => [f, [Math.round(s.c[0]), Math.round(s.c[1])] as Sq]))
}
/** Side `b` hanging from side `a` (which sits at `p`), folded `deg` from flat. Its own right and down are kept as they're drawn on the box. */
export function swing(p: Sheet, a: Face, b: Face, deg: number): Sheet {
  const h = hinge(p, sideTo(a, b), deg)
  // On the closed box, how side b's own axes read in the hinge's frame.
  const closed = hinge(BOX[a], sideTo(a, b), 90), B = BOX[b]
  const dot = (u: Vec, v: Vec) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const read = (v: Vec): Vec => add(mix(h.x, dot(v, closed.x), h.y, dot(v, closed.y)), h.n, dot(v, closed.n))
  return { c: h.c, x: read(B.x), y: read(B.y), n: h.n }
}

/** Every way to cut a box open flat: the 384 sets of five edges that keep it in one piece. */
export const OPENINGS: ReadonlySet<number>[] = (() => {
  const out: Set<number>[] = []
  const go = (from: number, keep: number[]) => {
    if (keep.length === 5) { const cut = new Set(EDGES.map((_, e) => e).filter(e => !keep.includes(e))); if (onePiece(cut)) out.push(cut); return }
    for (let e = from; e < 12; e++) go(e + 1, [...keep, e])
  }
  go(0, [])
  return out
})()

