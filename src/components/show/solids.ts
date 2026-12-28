import type { Ctx } from '../chaserArt'
import { dot, type Cam, type Pt, type Vec } from './camera'

/** Shapes on a table, lit from above and a little to the left (K4 in docs/feel/kit.md). */

const unit = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

export const poly = (c: Ctx, pts: readonly { x: number; y: number }[]) => { c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath() }
/** The outline round a set of points. */
export function hull<T extends { x: number; y: number }>(pts: readonly T[]): T[] {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y), half = (list: T[]) => {
    const o: T[] = []
    for (const p of list) { while (o.length > 1 && (o[o.length - 1].x - o[o.length - 2].x) * (p.y - o[o.length - 2].y) - (o[o.length - 1].y - o[o.length - 2].y) * (p.x - o[o.length - 2].x) <= 0) o.pop(); o.push(p) }
    o.pop(); return o
  }
  return [...half(s), ...half(s.reverse())]
}
/** A flat rounded square lying at height z. */
export function slab(c: Ctx, cam: Cam, x1: number, y1: number, x2: number, y2: number, z: number, r = 0.12) {
  const pts: Pt[] = [], corner = (x: number, y: number, a: number) => { for (let i = 0; i <= 3; i++) { const q = a + (i / 3) * Math.PI * 0.5; pts.push(cam.p(x + Math.cos(q) * r, y + Math.sin(q) * r, z)) } }
  corner(x2 - r, y2 - r, 0); corner(x1 + r, y2 - r, Math.PI / 2); corner(x1 + r, y1 + r, Math.PI); corner(x2 - r, y1 + r, Math.PI * 1.5)
  poly(c, pts)
}
const ROUND = 44
/** The points of a circle, as (across, towards you). */
export const CIRCLE = Array.from({ length: ROUND }, (_, i) => [Math.cos((i / ROUND) * Math.PI * 2), Math.sin((i / ROUND) * Math.PI * 2)] as const)
/** A flat round thing lying at height z, given in space (the middle of the table is 0, 0). `tip` lifts its right side. */
export function oval(c: Ctx, cam: Cam, x: number, y: number, z: number, r: number, col: string, tip = 0) {
  poly(c, CIRCLE.map(([a, b]) => cam.px([x + a * r, y + b * r, z + a * r * tip]))); c.fillStyle = col; c.fill()
}
/** How much of the screen a loop of points covers: positive when its top looks at you. */
export const facing = (q: readonly { x: number; y: number }[]) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p.x * n.y - n.x * p.y } return a }
/**
 * A thick round thing with a soft edge, any way up and as bent as you like:
 * pancakes, coins, checkers. `at` says where a point of it is on the screen (u
 * across and w towards you, in radii, h from its bottom at -1 to its top at 1).
 * `rings` go from the top face down over the edge, each pulled in by a share of
 * the radius, and `bands` colour the strips between them. Fills the edge and
 * then the face that looks at you, and says which one that is (0 when it is
 * edge on), so its picture can be painted on.
 */
export function disc(c: Ctx, at: (u: number, w: number, h: number) => { x: number; y: number }, rings: readonly (readonly [inset: number, h: number])[], bands: readonly string[], face: string): 1 | 0 | -1 {
  const loops = rings.map(([inset, h]) => CIRCLE.map(([a, b]) => at(a * (1 - inset), b * (1 - inset), h)))
  bands.forEach((col, k) => {
    const A = loops[k], B = loops[k + 1]
    c.beginPath()
    for (let i = 0; i < ROUND; i++) {
      const j = (i + 1) % ROUND, p = A[i], q = A[j], r = B[j], s = B[i]
      // Only the pieces of the edge that face the camera.
      if ((r.x - p.x) * (s.y - q.y) - (r.y - p.y) * (s.x - q.x) >= 0) continue
      c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.lineTo(r.x, r.y); c.lineTo(s.x, s.y); c.closePath()
    }
    c.fillStyle = c.strokeStyle = col; c.lineWidth = 1; c.fill(); c.stroke()
  })
  const up = facing(loops[0]) > 0, top = up ? loops[0] : loops[loops.length - 1]
  if (Math.abs(facing(top)) < 2) return 0
  poly(c, top); c.fillStyle = face; c.fill()
  return up ? 1 : -1
}
export interface Coat { top: string; front: string; side: string }
/** A solid box: only the faces turned to the camera, the top lightest. */
export function box(c: Ctx, cam: Cam, x1: number, y1: number, x2: number, y2: number, z1: number, z2: number, col: Coat, round = 0.05) {
  const faces: [Vec, string, Vec[]][] = [
    [[-1, 0, 0], col.side, [[x1, y1, z1], [x1, y2, z1], [x1, y2, z2], [x1, y1, z2]]], [[1, 0, 0], col.side, [[x2, y1, z1], [x2, y2, z1], [x2, y2, z2], [x2, y1, z2]]],
    [[0, 1, 0], col.front, [[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]]], [[0, 0, 1], col.top, [[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]]],
  ]
  for (const [n, fill, pts] of faces) {
    if (!cam.sees(cam.world(...pts[0]), n)) continue
    const q = pts.map(p => cam.p(...p)); poly(c, q); c.fillStyle = c.strokeStyle = fill; c.lineWidth = q[0].f * round; c.lineJoin = 'round'; c.fill(); c.stroke()
  }
}
/** Draws with (1, 0) and (0, 1) lying along two directions in space, at a point. The plane is flat to the eye over so small a stretch. */
export function lay(c: Ctx, cam: Cam, at: Vec, right: Vec, down: Vec, go: () => void) {
  const e = 0.05, o = cam.px(at), a = cam.px([at[0] + right[0] * e, at[1] + right[1] * e, at[2] + right[2] * e]), b = cam.px([at[0] + down[0] * e, at[1] + down[1] * e, at[2] + down[2] * e])
  c.save(); c.transform((a.x - o.x) / e, (a.y - o.y) / e, (b.x - o.x) / e, (b.y - o.y) / e, o.x, o.y); go(); c.restore()
}
/** Directions along a face that points along `n`, with down as near to down on the screen as the face allows. */
export function upright(up: Vec, n: Vec): { right: Vec; down: Vec } {
  const k = dot(up, n), d = unit([-(up[0] - n[0] * k), -(up[1] - n[1] * k), -(up[2] - n[2] * k)])
  return { down: d, right: [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]] }
}
