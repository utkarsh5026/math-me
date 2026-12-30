import { ball, line, type Ctx } from '../components/chaserArt'
import { mix } from '../components/rollArt'
import { dot, type Vec } from '../components/show/camera'
import { lerp } from '../components/show/clock'
import { hull, poly } from '../components/show/solids'
import { L, T, W } from './dominoFall'

/** Lab: a camera that can rise and ride along, and a domino with two faces, any way up. x goes right, y towards you, z up; a square is one unit. */

export interface View { x: number; y: number; z: number; /** 0 looks straight down. */ tilt: number; dist: number; px: number; /** Where on the canvas it looks, from the middle. */ ox: number; oy: number }
export const between = (a: View, b: View, k: number): View => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), tilt: lerp(a.tilt, b.tilt, k), dist: lerp(a.dist, b.dist, k), px: lerp(a.px, b.px, k), ox: lerp(a.ox, b.ox, k), oy: lerp(a.oy, b.oy, k) })

export class Eye {
  readonly v: View
  readonly sin: number
  readonly cos: number
  readonly at: Vec
  private readonly cx: number
  private readonly cy: number
  constructor(v: View, w: number, h: number) {
    this.v = v; this.sin = Math.sin(v.tilt); this.cos = Math.cos(v.tilt); this.cx = w / 2 + v.ox; this.cy = h / 2 + v.oy
    this.at = [v.x, v.y + v.dist * this.sin, v.z + v.dist * this.cos]
  }
  p(x: number, y: number, z = 0) {
    const { v } = this, Y = y - v.y, Z = z - v.z, f = (v.dist / Math.max(0.6, v.dist - (Y * this.sin + Z * this.cos))) * v.px
    return { x: this.cx + (x - v.x) * f, y: this.cy + (Y * this.cos - Z * this.sin) * f, f }
  }
  /** The spot on the table under a point of the canvas. */
  floor(px: number, py: number) {
    const { v } = this, a = (px - this.cx) / v.px, b = (py - this.cy) / v.px, Z = -v.z, Y = (b * (v.dist - Z * this.cos) + v.dist * Z * this.sin) / (v.dist * this.cos + b * this.sin)
    return { x: v.x + (a * (v.dist - Y * this.sin - Z * this.cos)) / v.dist, y: v.y + Y }
  }
  /** A view that fits these points, leaning back by `tilt`. */
  static fit(pts: readonly Vec[], tilt: number, dist: number, w: number, h: number): View {
    const mid = (i: number) => (Math.min(...pts.map(p => p[i])) + Math.max(...pts.map(p => p[i]))) / 2
    const v: View = { x: mid(0), y: mid(1), z: 0, tilt, dist, px: 1, ox: 0, oy: 0 }, q = pts.map(p => new Eye(v, 0, 0).p(...p))
    const x0 = Math.min(...q.map(p => p.x)), x1 = Math.max(...q.map(p => p.x)), y0 = Math.min(...q.map(p => p.y)), y1 = Math.max(...q.map(p => p.y)), px = Math.min(w / (x1 - x0), h / (y1 - y0))
    return { ...v, px, ox: (-(x0 + x1) / 2) * px, oy: (-(y0 + y1) / 2) * px }
  }
}

/** How a domino stands: the middle of its foot, which way it falls (`a`), how far over it is (`t`, a quarter turn is flat), and its size. */
export interface Pose { x: number; y: number; z: number; a: number; t: number; k: number }
/** Where it is drawn from: `len` along it from its foot, `side` across, `back` through it. */
export interface Frame { o: Vec; len: Vec; side: Vec; back: Vec; k: number }
export function frameOf(p: Pose): Frame {
  const ca = Math.cos(p.a), sa = Math.sin(p.a), ct = Math.cos(p.t), st = Math.sin(p.t)
  return { o: [p.x + (ca * T) / 2, p.y + (sa * T) / 2, p.z + Math.max(0, -T * st)], len: [st * ca, st * sa, ct], side: [-sa, ca, 0], back: [-ct * ca, -ct * sa, st], k: p.k }
}
export const spot = (f: Frame, u: number, s: number, b: number): Vec => [0, 1, 2].map(i => f.o[i] + (f.len[i] * u + f.side[i] * s + f.back[i] * b) * f.k) as unknown as Vec
const neg = (v: Vec): Vec => [-v[0], -v[1], -v[2]]

/** A box ready to be put in order: its corners, and each face as a direction and how far out it is. */
export interface Solid { pts: Vec[]; planes: [Vec, number][]; mid: Vec }
export function solid(f: Frame): Solid {
  const pts: Vec[] = []
  for (const u of [0, L]) for (const s of [-W / 2, W / 2]) for (const b of [0, T]) pts.push(spot(f, u, s, b))
  const far = pts[7], near = pts[0], planes: [Vec, number][] = [f.len, f.side, f.back].flatMap(n => [[n, dot(n, far)], [neg(n), -dot(n, near)]] as [Vec, number][])
  return { pts, planes, mid: spot(f, L / 2, 0, T / 2) }
}
/** Whether `a` has to be painted after `b` (1), before it (-1), or it makes no difference (0). */
export function order(a: Solid, b: Solid, eye: Vec): number {
  const split = (p: Solid, q: Solid) => {
    for (const [n, d] of p.planes) if (q.pts.every(v => dot(n, v) >= d - 0.035)) return dot(n, eye) > d ? -1 : 1
    return 0
  }
  return split(a, b) || -split(b, a) || (dot(eye, a.mid) - dot(a.mid, a.mid) / 2 > dot(eye, b.mid) - dot(b.mid, b.mid) / 2 ? 1 : -1)
}
/** From the back to the front. */
export function sorted<T extends { s: Solid }>(list: T[], eye: Eye): T[] {
  const box = list.map(({ s }) => { const q = s.pts.map(p => eye.p(...p)); return [Math.min(...q.map(p => p.x)), Math.max(...q.map(p => p.x)), Math.min(...q.map(p => p.y)), Math.max(...q.map(p => p.y))] })
  const under: number[][] = list.map(() => [])
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
    const a = box[i], b = box[j]
    if (a[0] > b[1] || b[0] > a[1] || a[2] > b[3] || b[2] > a[3]) continue
    if (order(list[i].s, list[j].s, eye.at) > 0) under[i].push(j); else under[j].push(i)
  }
  const out: T[] = [], seen = new Set<number>()
  const visit = (i: number) => { if (seen.has(i)) return; seen.add(i); under[i].forEach(visit); out.push(list[i]) }
  list.map((_, i) => i).sort((i, j) => list[i].s.mid[1] - list[j].s.mid[1]).forEach(visit)
  return out
}

// ---------- the faces ----------

export type Mood = 'sleep' | 'peek' | 'worry' | 'happy' | 'wow' | 'dizzy' | 'cross'
export interface Feel { mood: Mood; /** Where it looks, -1 to 1 each way. */ lx: number; ly: number }
const INK = '#2a1f5c'

/** One face, about 60 wide, in the middle of a half. No two halves of a tray get the same one. */
function face(c: Ctx, who: number, f: Feel, t: number, blush: string) {
  const gap = 11 + (who * 7) % 5, r = 5.6 + (who % 3) * 0.7, y = -4 + (who % 2) * 2, m = f.mood
  ball(c, -gap - 9, y + 10, 5.5, 3.6, blush); ball(c, gap + 9, y + 10, 5.5, 3.6, blush)
  if (who % 5 === 1) for (const d of [-1, 1]) for (const k of [0, 1]) ball(c, d * (gap + 6 + k * 5), y + 9 + k * 3, 1.1, 1.1, '#00000033')
  if (who % 5 === 3) line(c, 2.6, INK, () => { for (const d of [-1, 1]) { c.moveTo(d * (gap - 5), y - 12); c.lineTo(d * (gap + 5), y - 13 + (m === 'worry' ? 3 : 0)) } })
  for (const d of [-1, 1]) {
    const x = d * gap
    if (m === 'sleep' || (m === 'peek' && d === (who % 2 ? 1 : -1))) line(c, 2.8, INK, () => { c.moveTo(x - r, y); c.quadraticCurveTo(x, y + r * 0.9, x + r, y); if (who % 4 === 2) { c.moveTo(x + d * r, y); c.lineTo(x + d * (r + 3), y + 3) } })
    else if (m === 'happy') line(c, 3, INK, () => { c.moveTo(x - r, y + 2); c.quadraticCurveTo(x, y - r * 1.3, x + r, y + 2) })
    else if (m === 'dizzy') line(c, 2.6, INK, () => { c.moveTo(x - 4, y - 4); c.lineTo(x + 4, y + 4); c.moveTo(x + 4, y - 4); c.lineTo(x - 4, y + 4) })
    else {
      const big = m === 'wow' || m === 'worry' ? 1.3 : 1.1
      ball(c, x, y, r * big, r * big * 1.1, '#ffffff'); ball(c, x + f.lx * r * 0.5, y + f.ly * r * 0.5, r * 0.62, r * 0.66, INK); ball(c, x + f.lx * r * 0.5 - 1.3, y + f.ly * r * 0.5 - 1.6, 1.3, 1.3, '#ffffff')
      if (m === 'cross') line(c, 3, INK, () => { c.moveTo(x - d * -r, y - r - 4); c.lineTo(x - d * r, y - r + 1) })
    }
  }
  const M = y + 13
  if (m === 'happy') { c.fillStyle = INK; c.beginPath(); c.moveTo(-7, M - 2); c.quadraticCurveTo(0, M + 11, 7, M - 2); c.closePath(); c.fill(); ball(c, 0, M + 3, 3, 1.8, '#ff6b8b') }
  else if (m === 'wow' || m === 'dizzy') ball(c, 0, M + 1, 3.6, 4.6, INK)
  else if (m === 'worry' || m === 'cross') line(c, 2.6, INK, () => { c.moveTo(-5, M + 3); c.quadraticCurveTo(0, M - 3, 5, M + 3) })
  else if (m === 'sleep' && who % 3 === 0) { const b = 2.2 + Math.sin(t * 1.7 + who) * 0.8; ball(c, 0, M, b, b, INK) }
  else line(c, 2.6, INK, () => { if (who % 3 === 1) { c.moveTo(-6, M); c.quadraticCurveTo(-3, M + 4, 0, M); c.quadraticCurveTo(3, M + 4, 6, M) } else { c.moveTo(-4, M); c.quadraticCurveTo(0, M + 4, 4, M) } })
}

export interface Coat { face: string; side: string }
/** Light from above, a little to the left and from your side. */
const SUN: Vec = [-0.34, 0.4, 0.85]
/** `who` picks the faces; `chess` tints the half on a dark square: which half (0 the foot) and how much. */
export function drawDomino(c: Ctx, eye: Eye, fr: Frame, coat: Coat, who: number, feel: Feel, t: number, chess?: { half: 0 | 1; k: number }) {
  const ro = 0.09, put = (u: number, s: number, b: number) => eye.p(...spot(fr, u, s, b)), ends: { x: number; y: number }[] = []
  for (const u of [ro, L - ro]) for (const s of [-W / 2 + ro, W / 2 - ro]) for (const b of [ro, T - ro]) ends.push(put(u, s, b))
  const f = put(L / 2, 0, T / 2).f * fr.k, rim = hull(ends)
  if (f < 5) return
  c.lineJoin = 'round'; poly(c, rim); c.strokeStyle = mix(coat.side, INK, 0.28); c.lineWidth = (ro * 2 + 0.045) * f; c.stroke()
  poly(c, rim); c.fillStyle = c.strokeStyle = coat.side; c.lineWidth = ro * 2 * f; c.fill(); c.stroke()
  // Its long edges and ends catch the light by which way they point.
  const flat = (n: Vec, pts: Vec[], shade = 0.5) => {
    if (dot(n, eye.at) <= dot(n, pts[0])) return false
    const lit = dot(n, SUN); poly(c, pts.map(p => eye.p(...p))); c.fillStyle = lit > 0.55 ? mix(coat.face, '#ffffff', Math.min(0.28, (lit - 0.55) * 0.6)) : mix(coat.face, coat.side, Math.min(1, (0.55 - lit) * shade)); c.fill(); return true
  }
  const e = 0.05
  for (const s of [-1, 1]) flat(s > 0 ? fr.side : neg(fr.side), [[e, e], [L - e, e], [L - e, T - e], [e, T - e]].map(([u, b]) => spot(fr, u, (s * W) / 2, b)), 1.1)
  flat(fr.len, [[-1, e], [1, e], [1, T - e], [-1, T - e]].map(([s, b]) => spot(fr, L, s * (W / 2 - e), b)), 1.1)
  for (const b of [T, 0]) {
    const n = b ? fr.back : neg(fr.back), r = 0.13, m = 0.035, pts: Vec[] = []
    const corner = (u: number, s: number, q: number) => { for (let i = 0; i <= 3; i++) { const v = q + (i / 3) * Math.PI * 0.5; pts.push(spot(fr, u + Math.cos(v) * r, s + Math.sin(v) * r, b)) } }
    corner(L - m - r, W / 2 - m - r, 0); corner(m + r, W / 2 - m - r, Math.PI / 2); corner(m + r, -W / 2 + m + r, Math.PI); corner(L - m - r, -W / 2 + m + r, Math.PI * 1.5)
    if (!flat(n, pts, 0.7)) continue
    if (chess && chess.k > 0) { const h = chess.half ? [L / 2, L - m] : [m, L / 2]; c.save(); c.clip(); poly(c, [[h[0], -W / 2], [h[1], -W / 2], [h[1], W / 2], [h[0], W / 2]].map(([u, s]) => put(u, s, b))); c.fillStyle = '#2a1f5c'; c.globalAlpha *= 0.42 * chess.k; c.fill(); c.restore() }
    const g = [put(L / 2, -W / 2 + 0.12, b), put(L / 2, W / 2 - 0.12, b)]
    line(c, 0.05 * f, mix(coat.face, coat.side, 0.85), () => { c.moveTo(g[0].x, g[0].y); c.lineTo(g[1].x, g[1].y) })
    if (f < 13) continue
    // Faces stay the right way up on the screen however the domino lies: down is as near to down as the side allows.
    const up: Vec = [0, -eye.cos, eye.sin], k = dot(up, n), D: Vec = [-(up[0] - n[0] * k), -(up[1] - n[1] * k), -(up[2] - n[2] * k)], l = Math.hypot(...D)
    if (l < 0.15) continue
    const d: Vec = [D[0] / l, D[1] / l, D[2] / l], x: Vec = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]
    for (const half of [0, 1]) {
      const at = spot(fr, L * (0.25 + half * 0.5), 0, b), o = eye.p(...at), z = 0.05, X = eye.p(at[0] + x[0] * z, at[1] + x[1] * z, at[2] + x[2] * z), Y = eye.p(at[0] + d[0] * z, at[1] + d[1] * z, at[2] + d[2] * z), q = (z * 82) / fr.k
      c.save(); c.transform((X.x - o.x) / q, (X.y - o.y) / q, (Y.x - o.x) / q, (Y.y - o.y) / q, o.x, o.y); face(c, who * 2 + half, feel, t, mix(coat.face, coat.side, 0.7)); c.restore()
    }
  }
}

/** Its shadow on the table, slipping away from the light as it goes up. */
export function shadow(c: Ctx, eye: Eye, s: Solid) {
  poly(c, hull(s.pts.map(([x, y, z]) => eye.p(x + Math.max(0, z) * 0.26 + 0.03, y - Math.max(0, z) * 0.1 + 0.05, 0.004)))); c.fill()
}

/** A flat rounded square lying on the table. */
export function plate(c: Ctx, eye: Eye, x1: number, y1: number, x2: number, y2: number, z: number, r = 0.13) {
  const pts: { x: number; y: number }[] = [], corner = (x: number, y: number, a: number) => { for (let i = 0; i <= 4; i++) { const q = a + (i / 4) * Math.PI * 0.5; pts.push(eye.p(x + Math.cos(q) * r, y + Math.sin(q) * r, z)) } }
  corner(x2 - r, y2 - r, 0); corner(x1 + r, y2 - r, Math.PI / 2); corner(x1 + r, y1 + r, Math.PI); corner(x2 - r, y1 + r, Math.PI * 1.5)
  poly(c, pts); return pts
}

/** The bell the last one falls on. `swing` tips it. */
export function bell(c: Ctx, eye: Eye, x: number, y: number, tall: number, swing: number) {
  const p = eye.p(x, y, 0), q = eye.p(x, y, tall), u = q.f
  c.fillStyle = '#2a103033'; c.beginPath(); c.ellipse(p.x + u * 0.05, p.y, u * 0.34, u * 0.34 * Math.max(0.3, eye.cos), 0, 0, 7); c.fill()
  line(c, u * 0.13, '#7a4a24', () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) }); ball(c, p.x, p.y, u * 0.26, u * 0.26 * Math.max(0.35, eye.cos), '#99602f')
  c.save(); c.translate(q.x, q.y); c.rotate(swing); c.scale(u / 100, u / 100)
  ball(c, 0, 5, 9, 9, '#b97a00'); c.beginPath(); c.moveTo(-36, 0); c.bezierCurveTo(-30, -14, -30, -54, 0, -56); c.bezierCurveTo(30, -54, 30, -14, 36, 0); c.closePath(); c.fillStyle = '#ffc83d'; c.fill(); c.strokeStyle = '#b97a00'; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke()
  line(c, 6, '#fff3c4', () => { c.moveTo(-17, -16); c.quadraticCurveTo(-18, -38, -6, -45) }); ball(c, 0, -60, 7, 7, '#d99a00'); c.restore()
}
