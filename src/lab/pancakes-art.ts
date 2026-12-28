import { ball, drawPi, line, type Ctx, type Pose } from '../components/chaserArt'
import type { Cam, Pt } from '../components/show/camera'
import { clamp } from '../components/show/clock'
import { poly } from '../components/show/solids'

/**
 * Lab: how the soft pancakes are drawn. A pancake is a thick disc with rounded
 * edges, given as a few rings of points, so it can sag, turn over in the air
 * and be squashed, and still be lit and filled the same way. Positions are in
 * space with (0, 0, 0) on the counter: x right, y towards you, z up.
 */
const AROUND = 44, TAU = Math.PI * 2
/** The rounded edge: how far each ring is pulled in (in thicknesses) and how high it is, from the top face down. */
const RINGS = [[0.34, 1], [0.09, 0.66], [0, 0.24], [0, -0.24], [0.09, -0.66], [0.34, -1]] as const
const BANDS = ['#d9943f', '#f2c06a', '#fbe0a0', '#f2c06a', '#cf8a38']
const SHADED = ['#a9682a', '#d9a04e', '#f3d28c', '#f2c06a', '#cf8a38']
const FACE = { edge: '#e6ab58', skin: '#cc8436', dark: '#b06a24', light: '#dda050' }
export const INK_NUM = '#4a2a08'

export interface Disc {
  x: number; y: number
  /** The middle of the pancake. */
  z: number
  r: number; t: number
  /** Turning over, towards you (radians), and the stack's lean. */
  th: number; roll: number
  /** How far the pancake hangs down at a distance from its middle. */
  sag: (x: number) => number
  /** The trailing edges lag behind while it turns. */
  lag: number
  /** Which way up it is, so its spots change sides when it turns over. */
  side: number; v: number
  /** A wider pancake above keeps the light off its edge. */
  shade: boolean
}

/** A point of the pancake: along it (u), across it (w), both in radii, and h from its bottom (-1) to its top (1). */
export function spot(cam: Cam, d: Disc, u: number, w: number, h: number): Pt {
  const X = u * d.r, c = Math.cos(d.th), s = Math.sin(d.th)
  const H = h * d.t * 0.5 - d.sag(Math.abs(X)) * c - d.lag * w * Math.abs(w) * d.r
  const Y = w * d.r, y = Y * c + H * s, z = H * c - Y * s
  return cam.px([d.x + X * Math.cos(d.roll) - z * Math.sin(d.roll), d.y + y, d.z + z * Math.cos(d.roll) + X * Math.sin(d.roll)])
}

const facing = (q: readonly Pt[]) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p.x * n.y - n.x * p.y } return a }
const CIRCLE = Array.from({ length: AROUND }, (_, i) => [Math.cos((i / AROUND) * TAU), Math.sin((i / AROUND) * TAU)] as const)

export function drawPancake(c: Ctx, cam: Cam, d: Disc) {
  const ring = (inset: number, h: number) => { const k = 1 - (inset * d.t) / d.r; return CIRCLE.map(([a, b]) => spot(cam, d, a * k, b * k, h)) }
  const rings = RINGS.map(([i, h]) => ring(i, h)), bands = d.shade ? SHADED : BANDS
  // The edge: only the pieces that face the camera, one colour to a band.
  for (let b = 0; b < 5; b++) {
    const A = rings[b], B = rings[b + 1]
    c.beginPath()
    for (let i = 0; i < AROUND; i++) {
      const j = (i + 1) % AROUND, p = A[i], q = A[j], r = B[j], s = B[i]
      if ((r.x - p.x) * (s.y - q.y) - (r.y - p.y) * (s.x - q.x) >= 0) continue
      c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.lineTo(r.x, r.y); c.lineTo(s.x, s.y); c.closePath()
    }
    c.fillStyle = c.strokeStyle = bands[b]; c.lineWidth = 1; c.fill(); c.stroke()
  }
  // The face that looks at you: a pale ring, the browned skin and a few spots.
  const up = facing(rings[0]) > 0, h = up ? 1 : -1
  const face = up ? rings[0] : rings[5]
  if (Math.abs(facing(face)) < 2) return
  poly(c, face); c.fillStyle = FACE.edge; c.fill()
  const blob = (u: number, w: number, r: number, col: string) => { poly(c, CIRCLE.filter((_, i) => i % 2 === 0).map(([a, b]) => spot(cam, d, u + a * r, w + b * r, h))); c.fillStyle = col; c.fill() }
  blob(0, 0, 0.8, FACE.skin)
  const k = d.v * 1.7 + (up === (d.side % 2 === 0) ? 0 : 2.4)
  for (let i = 0; i < 5; i++) { const a = k + i * 1.35, q = 0.24 + ((i * 7 + d.v) % 5) * 0.08; blob(Math.cos(a) * q, Math.sin(a) * q, 0.09 + ((i + d.v) % 3) * 0.045, i % 2 ? FACE.dark : FACE.light) }
}

/** The number on the front edge, in the part of it a wider pancake above doesn't cover. `up` is that pancake. */
export function number(c: Ctx, cam: Cam, d: Disc, above: Disc | null, faces: null | { shut: boolean; look: number }) {
  const e0 = Math.cos(d.th) < 0 ? -1 : 1, low = spot(cam, d, 0, e0, -e0), high = spot(cam, d, 0, e0, e0), lid = above ? spot(cam, above, 0, 1, -1).y : -1e9
  const top = Math.max(high.y, lid), room = low.y - top, full = low.y - high.y
  if (room < full * 0.3) return
  const px = Math.min(full * 0.74, room * 1.02), y = (top + low.y) / 2
  c.save(); c.translate(low.x, y); c.rotate(-d.roll)
  c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = INK_NUM; c.fillText(`${d.v}`, 0, px * 0.05)
  if (faces) {
    // Small and to the sides, so the number still wins.
    const e = px * 0.13, x = px * 0.98
    for (const s of [-1, 1]) {
      if (faces.shut) line(c, e * 0.7, INK_NUM, () => { c.moveTo(s * x - e, 0); c.quadraticCurveTo(s * x, e, s * x + e, 0) })
      else { ball(c, s * x, -e * 0.4, e, e * 1.25, INK_NUM); ball(c, s * x + faces.look * e * 0.4 - e * 0.2, -e * 0.9, e * 0.36, e * 0.4, '#fff') }
      ball(c, s * (x + e * 2.3), e * 1.6, e * 1.25, e * 0.8, '#ff7a6b66')
    }
  }
  c.restore()
}

/** A flat round thing seen from the side: the plate, a hat's top, a shadow. */
export function oval(c: Ctx, cam: Cam, x: number, y: number, z: number, r: number, col: string, tip = 0) {
  poly(c, CIRCLE.map(([a, b]) => cam.px([x + a * r, y + b * r, z + a * r * tip]))); c.fillStyle = col; c.fill()
}

/** The plate: a foot, a wide white rim and a painted ring. */
export function plate(c: Ctx, cam: Cam, x: number, z: number, tip: number) {
  const R = 2.2
  oval(c, cam, x, 0, z - 0.17, 1.2, '#b9a9d9', tip); oval(c, cam, x, 0, z - 0.1, R * 0.9, '#cfc2ea', tip)
  for (let i = 0; i <= 4; i++) oval(c, cam, x, 0, z - 0.1 + i * 0.022, R * (0.92 + i * 0.02), i < 4 ? '#ded3f3' : '#ffffff', tip)
  oval(c, cam, x, 0, z, R * 0.9, '#8ed8f5', tip); oval(c, cam, x, 0, z, R * 0.85, '#f6f1ff', tip)
}

/** Pi in a cook's hat. `flat` squashes the hat, 0 to 1. Feet at (0, 0), about 125 tall with the hat. */
export function drawCook(c: Ctx, p: Pose & { swing?: number }, flat = 0, hat = 1) {
  drawPi(c, p)
  if (hat <= 0) return
  const h = 1 - flat * 0.62, w = 1 + flat * 0.3
  c.save(); c.translate(0, -84); c.rotate(Math.sin(p.t * 1.7) * 0.03); c.scale(w, h)
  for (const [x, y, r] of [[-15, -25, 13], [15, -25, 13], [0, -31, 15]]) ball(c, x, y, r + 2, r + 2, '#cdbfe8')
  for (const [x, y, r] of [[-15, -25, 13], [15, -25, 13], [0, -31, 15]]) ball(c, x, y, r, r, '#ffffff')
  c.fillStyle = '#ffffff'; c.strokeStyle = '#cdbfe8'; c.lineWidth = 2; c.beginPath(); c.roundRect(-17, -22, 34, 24, 5); c.fill(); c.stroke()
  c.fillStyle = '#ffffff'; c.fillRect(-15, -24, 30, 9)
  line(c, 1.6, '#cdbfe8', () => { for (const x of [-8, 0, 8]) { c.moveTo(x, -17); c.lineTo(x, -4) } })
  c.fillStyle = '#ff6b8b'; c.fillRect(-16, -4, 32, 5)
  c.restore()
}

/** A line through points, only its first `len` pixels, with a fat drop at the end: syrup. */
export function pour(c: Ctx, pts: readonly { x: number; y: number }[], len: number, w: number) {
  if (len <= 0 || pts.length < 2) return
  let left = len, end = pts[0]
  const go = (dx: number) => { left = len; c.moveTo(pts[0].x + dx, pts[0].y); for (let i = 1; i < pts.length && left > 0; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6, k = clamp(left / L, 0, 1); end = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; c.lineTo(end.x + dx, end.y); left -= L } }
  line(c, w, '#8a3d12', () => go(0)); ball(c, end.x, end.y, w * 0.72, w * 0.8, '#8a3d12')
  line(c, w * 0.22, '#c9743a', () => go(-w * 0.22))
}

/** A wisp of steam, `k` 0 to 1 through its life. */
export function steam(c: Ctx, x: number, y: number, f: number, k: number, t: number, a: number) {
  c.save(); c.globalAlpha = a * Math.sin(k * Math.PI)
  line(c, f * 0.07, '#ffffff', () => { for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](x + Math.sin(i * 0.8 + t * 2.4) * f * 0.07 * (i / 8 + 0.3), y - (k * 0.5 + (i / 8) * 0.42) * f) })
  c.restore()
}
