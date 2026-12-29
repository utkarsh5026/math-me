import { ball, drawPi, line, type Ctx, type Pose } from './chaserArt'
import type { Cam, Pt } from './show/camera'
import { clamp } from './show/clock'
import { CIRCLE, disc, hull, oval, poly } from './show/solids'

/**
 * How the soft pancakes are drawn: thick discs with rounded edges that can sag,
 * turn over in the air and be squashed, the plate they lie on, the syrup, and
 * Pi in a cook's hat. Positions are in space with (0, 0, 0) on the counter: x
 * right, y towards you, z up. pancakeShow.ts decides where everything is.
 */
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
  /** How often it has been turned, so its spots change sides when it turns over. */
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

export function drawPancake(c: Ctx, cam: Cam, d: Disc) {
  const h = disc(c, (u, w, q) => spot(cam, d, u, w, q), RINGS.map(([inset, q]) => [(inset * d.t) / d.r, q] as const), d.shade ? SHADED : BANDS, FACE.edge)
  if (!h) return
  // The browned skin inside a pale ring, and a few spots.
  const blob = (u: number, w: number, r: number, col: string) => { poly(c, CIRCLE.filter((_, i) => i % 2 === 0).map(([a, b]) => spot(cam, d, u + a * r, w + b * r, h))); c.fillStyle = col; c.fill() }
  blob(0, 0, 0.8, FACE.skin)
  const k = d.v * 1.7 + ((h > 0) === (d.side % 2 === 0) ? 0 : 2.4)
  for (let i = 0; i < 5; i++) { const a = k + i * 1.35, q = 0.24 + ((i * 7 + d.v) % 5) * 0.08; blob(Math.cos(a) * q, Math.sin(a) * q, 0.09 + ((i + d.v) % 3) * 0.045, i % 2 ? FACE.dark : FACE.light) }
}

/** An outline round a pancake's edge, for the hints: the ring on the one to flip at, dots round a neighbour. */
export function outline(c: Ctx, cam: Cam, d: Disc, col: string, dotted: boolean) {
  const pts = hull([[0.08, 0.6], [0.05, 0.95], [-0.05, 1.2]].flatMap(([out, h]) => [h, -h].flatMap(q => CIRCLE.map(([a, b]) => spot(cam, d, a * (1 + out / d.r), b * (1 + out / d.r), q))))), f = cam.px([0, 0, 0]).f
  poly(c, pts); c.strokeStyle = col; c.lineJoin = c.lineCap = 'round'; c.lineWidth = f * 0.055; if (dotted) c.setLineDash([f * 0.01, f * 0.1]); c.stroke(); c.setLineDash([])
}

/** The number on the front edge, in the part of it a wider pancake above doesn't cover. `up` is that pancake. */
export function number(c: Ctx, cam: Cam, d: Disc, above: Disc | null) {
  const e0 = Math.cos(d.th) < 0 ? -1 : 1, low = spot(cam, d, 0, e0, -e0), high = spot(cam, d, 0, e0, e0), lid = above ? spot(cam, above, 0, 1, -1).y : -1e9
  const top = Math.max(high.y, lid), room = low.y - top, full = low.y - high.y
  if (room < full * 0.3) return
  const px = Math.min(full * 0.74, room * 1.02), y = (top + low.y) / 2
  c.save(); c.translate(low.x, y); c.rotate(-d.roll)
  c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = INK_NUM; c.fillText(`${d.v}`, 0, px * 0.05)
  c.restore()
}

/** The plate: a foot, a wide white rim and a painted ring. */
export function plate(c: Ctx, cam: Cam, x: number, z: number, tip: number) {
  const R = 2.2
  oval(c, cam, x, 0, z - 0.17, 1.2, '#b9a9d9', tip); oval(c, cam, x, 0, z - 0.1, R * 0.9, '#cfc2ea', tip)
  for (let i = 0; i <= 4; i++) oval(c, cam, x, 0, z - 0.1 + i * 0.022, R * (0.92 + i * 0.02), i < 4 ? '#ded3f3' : '#ffffff', tip)
  oval(c, cam, x, 0, z, R * 0.9, '#8ed8f5', tip); oval(c, cam, x, 0, z, R * 0.85, '#f6f1ff', tip)
}

/** Pi in a cook's hat. `flat` squashes the hat, 0 to 1. Feet at (0, 0), about 125 tall with the hat. Under the hat the folds on its head would look like cracks, so they are left out. */
export function drawCook(c: Ctx, p: Pose, flat = 0) {
  drawPi(c, { ...p, smooth: true })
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

/** A blueberry, or a raspberry when `red`. */
export function berry(c: Ctx, x: number, y: number, r: number, red: boolean) {
  ball(c, x, y + r * 0.12, r * 1.08, r * 1.02, red ? '#8f1238' : '#27306f'); ball(c, x, y, r, r * 0.94, red ? '#e8375f' : '#4a5cc4')
  if (red) for (const [a, b] of [[-0.45, 0.2], [0.05, 0.4], [0.5, 0.12], [0.1, -0.15]]) ball(c, x + a * r, y + b * r, r * 0.17, r * 0.17, '#ff8aa2')
  else ball(c, x + r * 0.1, y - r * 0.45, r * 0.36, r * 0.2, '#27306f')
  ball(c, x - r * 0.38, y - r * 0.4, r * 0.24, r * 0.18, '#ffffffc0')
}

/** A strawberry standing on its tip's side, leaves up; (x, y) is where it rests. */
export function strawberry(c: Ctx, x: number, y: number, r: number) {
  const body = (k: number, col: string) => { c.beginPath(); c.moveTo(0, k); c.bezierCurveTo(-0.75 * k, 0.75 * k, -1.25 * k, -0.75 * k, -0.5 * k, -0.85 * k); c.quadraticCurveTo(0, -k, 0.5 * k, -0.85 * k); c.bezierCurveTo(1.25 * k, -0.75 * k, 0.75 * k, 0.75 * k, 0, k); c.closePath(); c.fillStyle = col; c.fill() }
  c.save(); c.translate(x, y - r * 0.92); c.scale(r, r)
  body(1.1, '#a3123a'); body(1, '#f03a55')
  for (const [a, b] of [[-0.4, -0.3], [0.05, -0.2], [0.45, -0.35], [-0.2, 0.2], [0.25, 0.25], [0.02, 0.6]]) ball(c, a, b, 0.055, 0.09, '#ffe08a')
  ball(c, -0.52, -0.42, 0.12, 0.2, '#ffffff90')
  for (const a of [-1.15, -0.6, 0, 0.6, 1.15]) { c.save(); c.translate(0, -0.85); c.rotate(a); ball(c, 0, -0.22, 0.17, 0.36, '#2fae63'); c.restore() }
  c.restore()
}
