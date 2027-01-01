import type { Dir, Plan, Sq, Turn } from './fold'

/**
 * Fold's paper: a net whose every hinge can sit at any angle, springs to move
 * them, and a plain camera with no perspective. Seen that way each square of
 * paper is one flat stretch of the picture, so anything drawn on it stays on it
 * while it folds. Axes as in fold.ts: x right, y down, z toward you; the
 * outside of the box faces you while the net lies flat. With every hinge at 90°
 * this is the same box fold.ts makes, which foldPaper.test.ts checks.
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

/** A sheet after the camera has turned about `pivot`: still in squares, y down, z toward you. */
export const seen = (m: Mat, s: Sheet, pivot: Vec): Sheet => ({ c: mv(m, [s.c[0] - pivot[0], s.c[1] - pivot[1], s.c[2] - pivot[2]]), x: mv(m, s.x), y: mv(m, s.y), n: mv(m, s.n) })
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 to 1 with a soft start and a soft landing, held at the ends. */
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }

/* ---- Word square: the square folded along its diagonal ---- */

/** How long Word square's Hard fold takes: down onto the twins, a beat shut, and open again. */
export const DIAGONAL_FOLD_MS = { down: 420, hold: 170, open: 400 } as const
export const DIAGONAL_FOLD_TOTAL = DIAGONAL_FOLD_MS.down + DIAGONAL_FOLD_MS.hold + DIAGONAL_FOLD_MS.open

/** The fold's angle `ms` after it starts: 0 flat, 180 shut. */
export function diagonalFoldDeg(ms: number): number {
  const { down, hold, open } = DIAGONAL_FOLD_MS
  if (ms <= 0 || ms >= down + hold + open) return 0
  if (ms < down) return 180 * ease(ms / down)
  if (ms < down + hold) return 180
  return 180 * (1 - ease((ms - down - hold) / open))
}

/**
 * Square (r, c) of a grid of paper folded `deg` degrees along its diagonal from
 * the top-left corner to the bottom-right one. Units are squares, as in
 * sheets(); the grid's top-left corner is the origin. The squares below the
 * diagonal (r > c) are the flap and lift toward you as they turn; the rest stay
 * put. Shut (180°), flap square (r, c) lies face down on (c, r): every letter on
 * its twin, which is why a square whose rows are also its columns folds onto itself.
 */
export function diagonalSheet(r: number, c: number, deg: number): Sheet {
  const flat: Sheet = { c: [c + 0.5, r + 0.5, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }
  if (r <= c || deg === 0) return flat
  const m = about([Math.SQRT1_2, Math.SQRT1_2, 0], deg)
  return { c: mv(m, flat.c), x: mv(m, flat.x), y: mv(m, flat.y), n: mv(m, flat.n) }
}
