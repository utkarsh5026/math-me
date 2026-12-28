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
