import { centre, ORDER, R, ringBand, type Dart, type Ring } from '../lib/checkout'
import { ball, drawPi, INK, line, type Ctx, type Look as Eyes, type Mood } from './chaserArt'

/** Checkout's pieces, drawn on a canvas: the board, the darts, the weights, the lift, the gate and its lock. Nothing here knows the rules or the clock; checkoutShow.ts decides what happens when. */
export type P = { x: number; y: number }
export const poly = (c: Ctx, pts: readonly P[], fill?: string) => { c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); if (fill) { c.fillStyle = fill; c.fill() } }
export const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
export const label = (c: Ctx, s: string, x: number, y: number, px: number, col: string, align: CanvasTextAlign = 'center') => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.04) }
const TAU = Math.PI * 2, rad = Math.PI / 180

// ---------- the board: always faces you, because you have to hit a thin ring ----------

/** The doubles are gold, like the lock at the bottom of the shaft. That is the rule, in a colour. */
const GOLD = ['#ffc83d', '#ffdd7a'], TREBLE = ['#ff6b6b', '#22c493'], SINGLE = ['#fffaf0', '#e3d4f7']
const wedge = (c: Ctx, r1: number, r2: number, a1: number, a2: number) => { c.beginPath(); c.arc(0, 0, r2, a1 * rad, a2 * rad); c.arc(0, 0, r1, a2 * rad, a1 * rad, true); c.closePath() }

/** Paints the board once, in board units, middle at (0, 0). */
export function paintBoard(c: Ctx) {
  ball(c, 0, 7, R.edge, R.edge, '#4d1730'); ball(c, 0, 0, R.edge, R.edge, '#8c2f55')
  c.strokeStyle = '#b5557c'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R.edge - 2, 0, TAU); c.stroke()
  ORDER.forEach((n, i) => {
    const m = centre(i), a = m - 9, b = m + 9
    for (const [r1, r2, col] of [[R.outer, R.tIn, SINGLE[i % 2]], [R.tIn, R.tOut, TREBLE[i % 2]], [R.tOut, R.dIn, SINGLE[i % 2]], [R.dIn, R.dOut, GOLD[i % 2]]] as const) { wedge(c, r1, r2, a, b); c.fillStyle = col; c.fill() }
    label(c, `${n}`, R.num * Math.cos(m * rad), R.num * Math.sin(m * rad), 12.5, '#fff')
  })
  // The wires: a light edge and a dark one, so the bands look set in.
  for (const [o, col] of [[0.5, '#00000033'], [0, '#ffffffaa']] as const) {
    c.strokeStyle = col; c.lineWidth = 0.8
    for (const r of [R.outer, R.tIn, R.tOut, R.dIn, R.dOut]) { c.beginPath(); c.arc(o, o, r, 0, TAU); c.stroke() }
    for (let i = 0; i < 20; i++) { const a = (centre(i) - 9) * rad; c.beginPath(); c.moveTo(o + R.outer * Math.cos(a), o + R.outer * Math.sin(a)); c.lineTo(o + R.dOut * Math.cos(a), o + R.dOut * Math.sin(a)); c.stroke() }
  }
  ball(c, 0, 0, R.outer, R.outer, '#22c493'); ball(c, 0, 0, R.bull, R.bull, GOLD[0])
  c.strokeStyle = '#ffffffaa'; c.lineWidth = 0.8; c.beginPath(); c.arc(0, 0, R.bull, 0, TAU); c.stroke()
  const g = c.createRadialGradient(-50, -60, 10, 0, 0, R.edge)
  g.addColorStop(0, '#ffffff30'); g.addColorStop(0.5, '#ffffff00'); g.addColorStop(1, '#4d173022'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R.edge, 0, TAU); c.fill()
}
/** The segment under your finger, or the one just hit. */
export function lightUp(c: Ctx, d: Dart, inner: boolean, k: number, aiming: boolean) {
  const go = () => { if (d.n === 25) { c.beginPath(); c.arc(0, 0, d.ring === 'D' ? R.bull : R.outer, 0, TAU) } else { const m = centre(ORDER.indexOf(d.n)), [a, b] = ringBand(d.ring, inner); wedge(c, a, b, m - 9, m + 9) } }
  c.save(); c.globalAlpha *= k; go(); c.fillStyle = aiming ? '#6fd3ff' : '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.restore()
}
/** A glint that runs round the gold ring. */
export function glint(c: Ctx, k: number) { c.save(); c.globalAlpha *= Math.sin(Math.min(1, k) * Math.PI); c.strokeStyle = '#ffffff'; c.lineWidth = R.dOut - R.dIn; c.beginPath(); c.arc(0, 0, (R.dOut + R.dIn) / 2, k * TAU - 1.9, k * TAU - 1.3); c.stroke(); c.restore() }

// ---------- darts: real solids, seen from behind ----------

export const FLIGHTS = [['#ff6b6b', '#c23a4e'], ['#6fd3ff', '#2a86c4'], ['#b8f28c', '#6aa836']] as const
type V = readonly [number, number, number]
/** The eye is this far from the board (board units). */
export const EYE = 480
export interface Pose3 { /** The point. */ tip: V; /** Towards the tail. */ dir: V; roll: number }
/** Draws a dart in board units. `see` puts a point in space onto the board's plane. */
const see = ([x, y, z]: V) => { const f = EYE / Math.max(40, EYE - z); return { x: x * f, y: y * f, f } }
const along = (p: Pose3, s: number, a = 0, r = 0): V => {
  const [dx, dy, dz] = p.dir, l = Math.hypot(dx, dz) || 1, ax: V = [dz / l, 0, -dx / l], ay: V = [dy * ax[2] - dz * ax[1], dz * ax[0] - dx * ax[2], dx * ax[1] - dy * ax[0]], q = a + p.roll
  return [0, 1, 2].map(i => p.tip[i] + p.dir[i] * s + (ax[i] * Math.cos(q) + ay[i] * Math.sin(q)) * r) as unknown as V
}
export function dartShadow(c: Ctx, p: Pose3) {
  const at = (v: V) => ({ x: v[0] + v[2] * 0.34, y: v[1] + v[2] * 0.42 }), a = at(p.tip), b = at(along(p, 34)), k = Math.max(0, 1 - p.tip[2] / 260)
  if (k <= 0) return
  c.save(); c.globalAlpha *= 0.26 * k; line(c, 5, '#3a1030', () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }); ball(c, b.x, b.y, 9, 8, '#3a1030'); c.restore()
}
export function drawDart(c: Ctx, p: Pose3, kind: number) {
  const [face, side] = FLIGHTS[kind % 3], q = (s: number) => see(along(p, s))
  const rod = (s1: number, s2: number, w1: number, w2: number, col: string) => {
    const a = q(s1), b = q(s2), n = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2, u = Math.cos(n), v = Math.sin(n), wa = w1 * a.f, wb = w2 * b.f
    poly(c, [{ x: a.x + u * wa, y: a.y + v * wa }, { x: b.x + u * wb, y: b.y + v * wb }, { x: b.x - u * wb, y: b.y - v * wb }, { x: a.x - u * wa, y: a.y - v * wa }], col); ball(c, a.x, a.y, wa, wa, col); ball(c, b.x, b.y, wb, wb, col)
  }
  rod(0, 9, 0.7, 1.1, '#8a8499'); rod(8, 23, 3.6, 3.8, INK); rod(9, 22, 2.6, 2.8, '#d9d3e8'); for (const s of [12, 15, 18]) rod(s, s + 0.8, 2.7, 2.7, '#8a8499')
  rod(22, 31, 1.9, 1.9, INK); rod(22, 31, 1.1, 1.1, side)
  // Four fins, the far ones first. The two that catch the light are paler.
  const fins = [0, 1, 2, 3].map(i => { const a = (i * TAU) / 4 + TAU / 8; return { a, z: along(p, 32, a, 6)[2] } }).sort((m, n) => m.z - n.z)
  for (const { a } of fins) {
    const pts = [see(along(p, 24, a, 0.6)), see(along(p, 28, a, 9.4)), see(along(p, 36, a, 10)), see(along(p, 38, a, 0.4))], up = along(p, 0, a, 1)[1] - p.tip[1]
    const f = pts[0].f; c.lineJoin = 'round'; poly(c, pts); c.strokeStyle = INK; c.lineWidth = 4.6 * f; c.stroke(); poly(c, pts, up < 0 ? face : side); c.strokeStyle = up < 0 ? face : side; c.lineWidth = 2 * f; c.stroke()
  }
  const e = q(38); ball(c, e.x, e.y, 1.8 * e.f, 1.8 * e.f, INK)
}
/** A dart waiting in your hand, seen from the side, `s` long. */
export function drawSpare(c: Ctx, kind: number, s: number) {
  const [face, side] = FLIGHTS[kind % 3]
  line(c, s * 0.05, '#8a8499', () => { c.moveTo(0, -s * 0.5); c.lineTo(0, -s * 0.2) })
  line(c, s * 0.17, INK, () => { c.moveTo(0, -s * 0.24); c.lineTo(0, s * 0.08) }); line(c, s * 0.1, '#d9d3e8', () => { c.moveTo(0, -s * 0.24); c.lineTo(0, s * 0.08) }); line(c, s * 0.07, INK, () => { c.moveTo(0, s * 0.1); c.lineTo(0, s * 0.3) })
  for (const d of [-1, 1]) { poly(c, [{ x: 0, y: s * 0.16 }, { x: d * s * 0.2, y: s * 0.28 }, { x: d * s * 0.2, y: s * 0.48 }, { x: 0, y: s * 0.42 }], d < 0 ? face : side); c.strokeStyle = INK; c.lineWidth = s * 0.035; c.lineJoin = 'round'; c.stroke() }
}

// ---------- keys, locks and weights ----------

export function drawKey(c: Ctx, s: number, col = '#ffc83d') {
  for (const [w, k] of [[s * 0.34, INK], [s * 0.18, col]] as const) line(c, w, k, () => { c.moveTo(-s * 0.05, 0); c.lineTo(s * 0.75, 0); c.moveTo(s * 0.5, 0); c.lineTo(s * 0.5, s * 0.26); c.moveTo(s * 0.72, 0); c.lineTo(s * 0.72, s * 0.26) })
  ball(c, -s * 0.3, 0, s * 0.36, s * 0.36, INK); ball(c, -s * 0.3, 0, s * 0.28, s * 0.28, col); ball(c, -s * 0.3, 0, s * 0.12, s * 0.12, INK)
}
/** The gold padlock. `open` lifts its hoop, `glow` lights the keyhole. */
export function drawLock(c: Ctx, s: number, open: number, glow: number) {
  const up = -s * 0.42 - open * s * 0.22
  c.save(); if (open > 0) { c.translate(s * 0.26, 0); c.rotate(open * 0.5); c.translate(-s * 0.26, 0) }
  for (const [w, k] of [[s * 0.26, INK], [s * 0.13, '#d9d3e8']] as const) line(c, w, k, () => { c.moveTo(-s * 0.26, -s * 0.2); c.lineTo(-s * 0.26, up); c.arc(0, up, s * 0.26, Math.PI, 0); c.lineTo(s * 0.26, -s * 0.2) })
  c.restore()
  box(c, -s * 0.5, -s * 0.34, s, s * 0.86, s * 0.2, INK); box(c, -s * 0.42, -s * 0.26, s * 0.84, s * 0.7, s * 0.14, '#d99a00'); box(c, -s * 0.42, -s * 0.26, s * 0.84, s * 0.58, s * 0.14, '#ffc83d')
  if (glow > 0) { c.save(); c.globalAlpha *= glow; ball(c, 0, s * 0.06, s * 0.34, s * 0.34, '#fffbe0'); c.restore() }
  ball(c, 0, s * 0.0, s * 0.12, s * 0.12, INK); poly(c, [{ x: -s * 0.05, y: 0 }, { x: s * 0.05, y: 0 }, { x: s * 0.1, y: s * 0.24 }, { x: -s * 0.1, y: s * 0.24 }], INK)
}
export const WEIGHT: Record<Ring, [string, string]> = { S: ['#fffaf0', '#c9b3e6'], T: ['#ff8a8a', '#c23a4e'], D: ['#ffc83d', '#d99a00'] }
/** A dart's points as a weight, `w` wide, its foot at (0, 0). */
export function drawWeight(c: Ctx, ring: Ring, s: string, w: number, h: number) {
  const [face, side] = WEIGHT[ring]
  box(c, -w / 2 - 1.6, -h - 1.6, w + 3.2, h + 3.2, h * 0.34, INK); box(c, -w / 2, -h, w, h, h * 0.28, side); box(c, -w / 2, -h, w, h * 0.76, h * 0.28, face)
  label(c, s, ring === 'D' ? h * 0.42 : 0, -h * 0.56, h * 0.82, INK)
  if (ring === 'D') { c.save(); c.translate(-w * 0.3, -h * 0.58); drawKey(c, h * 0.52, '#fff6d8'); c.restore() }
}

// ---------- the lift ----------

export interface Rider { mood: Mood; look: Eyes; t: number; up: number; swing: number; kick: number; lift: number }
/** Pi in a lift boy's cap, feet at (0, 0), about 100 tall. */
export function drawRider(c: Ctx, p: Rider) {
  c.save(); c.translate(0, -p.lift); drawPi(c, { ...p, smooth: true })
  c.translate(0, -87); c.rotate(-0.1)
  box(c, -19, -17, 38, 20, 6, INK); box(c, -16.5, -14.5, 33, 15, 4, '#e0405f'); box(c, -16.5, -4, 33, 5, 2, '#ffc83d'); ball(c, 0, -17, 4.5, 4.5, INK); ball(c, 0, -17, 3, 3, '#ffc83d')
  c.restore()
}
export const CAR = { w: 60, h: 62 }
/**
 * The lift, open at the front, its floor's front edge at (0, 0). `vx`, `vy`
 * is where the eye is, in the lift's own units, so you see its ceiling when
 * it is high and its floor when it is low.
 */
export function drawCar(c: Ctx, o: { n: string; vx: number; vy: number; lamp: number; rider: Rider | null; bad?: boolean }) {
  const W = CAR.w / 2, H = CAR.h, k = 0.74, inn = (x: number, y: number) => ({ x: o.vx + (x - o.vx) * k, y: o.vy + (y - o.vy) * k })
  const A = { x: -W, y: -H }, B = { x: W, y: -H }, C = { x: W, y: 0 }, D = { x: -W, y: 0 }, a = inn(-W, -H), b = inn(W, -H), d = inn(-W, 0), e = inn(W, 0)
  box(c, -W - 5, -H - 5, CAR.w + 10, H + 10, 8, INK)
  poly(c, [A, B, C, D], '#a35a3c'); poly(c, [a, b, e, d], o.lamp > 0.5 ? '#ffe9b8' : '#9c7f74')
  poly(c, [A, B, b, a], '#d98a5c'); poly(c, [A, a, d, D], '#f0b98a'); poly(c, [B, b, e, C], '#e0a072'); poly(c, [D, d, e, C], '#8c4a34')
  c.strokeStyle = '#c98a5c'; c.lineWidth = 1; for (const q of [0.33, 0.66]) { c.beginPath(); c.moveTo(a.x + (b.x - a.x) * q, a.y); c.lineTo(d.x + (e.x - d.x) * q, d.y); c.stroke() }
  if (o.lamp > 0.5) { const l = inn(0, -H); ball(c, (l.x) * 0.5, (l.y - H) / 2 + 2, 7, 3.4, '#fffbe0') }
  if (o.rider) { c.save(); c.translate(((d.x + e.x) / 2) * 0.5, d.y * 0.5 - 1); c.scale(0.47, 0.47); ball(c, 0, 0, 26, 6, '#5c2a1c66'); drawRider(c, o.rider); c.restore() }
  // The frame, a half door with the number on it, and the roof.
  c.strokeStyle = '#ff6b6b'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeRect(-W - 1.5, -H - 1.5, CAR.w + 3, H + 3)
  box(c, -W - 5, -8, CAR.w + 10, 23, 6, INK); box(c, -W - 2.5, -5.5, CAR.w + 5, 18, 4, o.bad ? '#c23a4e' : '#fffaf0'); label(c, o.n, 0, 3.8, 18, o.bad ? '#fff' : INK)
  box(c, -W - 9, -H - 13, CAR.w + 18, 13, 5, INK); box(c, -W - 6.5, -H - 10.5, CAR.w + 13, 8, 3, '#ff6b6b'); box(c, -W - 6.5, -H - 10.5, CAR.w + 13, 3.5, 2, '#ff9b9b')
}
/** How far above the lift's floor its roof is: where the weights land. */
export const ROOF = CAR.h + 13

/** The gate at the bottom, two leaves of gold bars. `open` swings them out, `shake` rattles them. */
export function drawGate(c: Ctx, open: number, shake: number, glow: number, lock: { x: number; y: number; r: number } | null) {
  const W = 40, H = 74, turn = Math.cos(open * 1.35)
  for (const d of [-1, 1]) { box(c, d * W - 4.5, -H - 5, 9, H + 6, 3, INK); box(c, d * W - 2.5, -H - 3, 5, H + 3, 2, '#d99a00'); ball(c, d * W, -H - 6, 5.5, 5.5, INK); ball(c, d * W, -H - 6, 3.6, 3.6, '#ffc83d') }
  for (const d of [-1, 1]) {
    c.save(); c.translate(d * (W - 3) + shake, 0); c.transform(turn, d * -open * 0.16, 0, 1, 0, 0)
    for (const [w, col] of [[5.6, INK], [2.8, '#ffc83d']] as const) line(c, w, col, () => { for (let i = 0; i < 4; i++) { const x = -d * (2 + i * 10.6); c.moveTo(x, -4); c.lineTo(x, -H + 4 + (i % 3 ? -3 : 0)) } c.moveTo(-d * 2, -H * 0.8); c.lineTo(-d * 34, -H * 0.8); c.moveTo(-d * 2, -12); c.lineTo(-d * 34, -12) })
    c.restore()
  }
  if (lock) { c.save(); c.translate(shake * 1.6 + lock.x, -H * 0.5 + lock.y); c.rotate(lock.r); drawLock(c, 25, Math.min(1, open * 5), glow); c.restore() }
}
/** A fat spring under the shaft, `h` tall. */
export function drawSpring(c: Ctx, h: number, w = 40) {
  for (const [q, col] of [[7, INK], [3.8, '#6fd3ff']] as const) line(c, q, col, () => { for (let i = 0; i <= 30; i++) { const a = (i / 30) * 4 * TAU, y = -(i / 30) * h; c[i ? 'lineTo' : 'moveTo'](Math.sin(a) * w * 0.42, y + Math.cos(a) * 3) } })
  box(c, -w / 2 - 2, -h - 7, w + 4, 9, 4, INK); box(c, -w / 2, -h - 5, w, 5, 2.5, '#ff6b6b')
}
