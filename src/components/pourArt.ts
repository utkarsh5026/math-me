import { ball, drawPi, INK, line, star, type Ctx, type Mood } from './chaserArt'
import { clamp, lerp } from './show/clock'
import { hull, poly } from './show/solids'
import { surface, type P } from '../lib/pourBody'
import type { JugMood } from '../lib/pour'

/**
 * Everything Pour is drawn with: glass jugs, water, the wash-house, the Café's
 * counter, the golf course and Pi's cellar. Units are CSS pixels on a canvas
 * 360 wide, y down and z towards the player.
 *
 * It is seen through an `Eye` that looks down on the table. Whatever stands at
 * z = 0, the jugs above all, stays exactly where it is as the eye moves, so
 * the buttons over the canvas always fit. Everything nearer or further slides,
 * which is what gives the room its depth.
 */
export const W = 360
/** Where the tap lets go of its water. */
export const NOZZLE = 46
/** How far back the wall is, and how far the table comes forward. */
export const BACK = -120, FRONT = 45
/** Height of the picture, the line the jugs stand on, and the height of the biggest jug. */
export interface Lay { H: number; floor: number; tall: number }
export const LAYS = { full: { H: 340, floor: 272, tall: 146 }, mid: { H: 314, floor: 246, tall: 124 }, small: { H: 266, floor: 200, tall: 88 } } as const satisfies Record<string, Lay>
export type Scene = 'wash' | 'cafe' | 'golf'

export class Eye {
  x = 180
  y: number
  readonly d: number
  /** For Bits, which draws its rings flat: how round they look. */
  readonly cos = 0.42
  constructor(y: number, d: number) { this.y = y; this.d = d }
  p(x: number, y: number, z = 0) { const f = this.d / (this.d - z); return { x: this.x + (x - this.x) * f, y: this.y + (y - this.y) * f, f } }
  /** Draws a flat picture standing at depth z, in its own coordinates. */
  at(c: Ctx, z: number, go: () => void) { const f = this.d / (this.d - z); c.save(); c.transform(f, 0, 0, f, this.x * (1 - f), this.y * (1 - f)); go(); c.restore() }
}
export const eyeFor = (l: Lay) => new Eye(l.floor - 436, 900)

export const WATER = { body: '#58cdea', deep: '#2f9fcb', top: '#c6f3ff', foam: '#ffffff' }
/** Each jug has its own colour of rim and handle: face, side, light. */
export const RIMS = [['#9a85e6', '#7560c9', '#d9cfff'], ['#ff8f6b', '#d6653f', '#ffd0bf'], ['#2fc49a', '#158a68', '#a8f0da']] as const
const TAU = Math.PI * 2
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string) => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y) }
const fade = (c: Ctx, x0: number, y0: number, x1: number, y1: number, cols: readonly (readonly [number, string])[]) => { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [k, col] of cols) g.addColorStop(k, col); return g }
const CIRC = Array.from({ length: 32 }, (_, i) => [Math.cos((i / 32) * TAU), Math.sin((i / 32) * TAU)] as const)
/** Something round lying on a level: `rx` across, `rz` deep. */
export function lying(c: Ctx, e: Eye, x: number, y: number, z: number, rx: number, rz: number, col: string) { poly(c, CIRC.map(([a, b]) => e.p(x + a * rx, y, z + b * rz))); c.fillStyle = col; c.fill() }
/** A drop far off: one dab is enough. */
export const speck = (c: Ctx, x: number, y: number, r: number) => ball(c, x, y, r * 0.85, r * 1.2, '#7fdcf4')
const quad = (c: Ctx, e: Eye, pts: readonly (readonly [number, number, number])[], col: string | CanvasGradient) => { poly(c, pts.map(p => e.p(...p))); c.fillStyle = col; c.fill() }

// ---------- a jug ----------

export type Feel = JugMood | 'wet' | 'yawn'
export interface JugPose {
  /** Whose jug it is, for its colours and its face. */
  who: number
  w: number; h: number
  /** The middle of its base, and how far it has turned (clockwise, on the screen). */
  x: number; y: number; z: number; a: number
  /** How full, 0 to 1; how its water leans across and towards you, and how it ripples. */
  f: number; lean: number; lz: number; rip: number
  sq: number; t: number
  /** How far its face has turned from the player, and where its handle is (0 right, a quarter turn is nearest). */
  spin: number; grip: number
  feel: Feel; look: P; blink: boolean; glow: number; held: boolean
  bubbles: readonly { x: number; y: number; r: number }[]
}
type At = (x: number, y: number, z?: number) => { x: number; y: number; f: number }
/** From a jug's own frame (its base in the middle, y up, z towards the player) onto the canvas. */
export function frame(e: Eye, j: JugPose): At {
  const ca = Math.cos(j.a), sa = Math.sin(j.a), kx = 1 + j.sq * 0.5, ky = 1 - j.sq
  return (x, y, z = 0) => e.p(j.x + x * kx * ca + y * ky * sa, j.y + x * kx * sa - y * ky * ca, j.z + z * kx)
}
const ring = (at: At, r: number, y: number) => CIRC.map(([a, b]) => at(a * r, y, b * r))
/** The near half of a level circle, left to right (or the far half). */
const half = (at: At, r: number, y: number, near: boolean) => Array.from({ length: 17 }, (_, i) => { const a = Math.PI - (i / 16) * Math.PI; return at(Math.cos(a) * r, y, (near ? 1 : -1) * Math.sin(a) * r) })
const path = (c: Ctx, pts: readonly P[]) => { pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)) }
/** Paint across a jug from its left edge to its right, so it looks round. */
const across = (c: Ctx, at: At, r: number, y: number, cols: readonly (readonly [number, string])[]) => { const a = at(-r, y), b = at(r, y); return fade(c, a.x, a.y, b.x, b.y, cols) }
const shell = (at: At, r: number, h: number) => hull([...ring(at, r * 0.9, 0), ...ring(at, r, 6), ...ring(at, r, h)])

/** The water's surface in the jug's own frame: its left and right ends. */
export const level = (j: JugPose) => surface(j.w, j.h, j.f, j.a + j.lean)

function handle(c: Ctx, at: At, j: JugPose) {
  const [rim, side, light] = RIMS[j.who % 3], r = j.w / 2, dx = Math.cos(j.grip), dz = Math.sin(j.grip), top = j.h * 0.78, low = j.h * 0.3
  const pts = Array.from({ length: 13 }, (_, i) => { const k = i / 12, d = r - 2 + 21 * Math.sin(k * Math.PI) ** 0.62; return at(dx * d, lerp(top, low, k), dz * d) })
  line(c, 10.5, side, () => path(c, pts)); c.save(); c.translate(-0.6, -1.2); line(c, 7.4, rim, () => path(c, pts)); line(c, 2, light, () => path(c, pts.slice(1, 7))); c.restore()
}
/** The back of a jug: the far side of the glass. What falls into it is drawn after this and `jugWater`, and before `jugFront`. */
export function jugBack(c: Ctx, e: Eye, j: JugPose) {
  const at = frame(e, j), r = j.w / 2, side = RIMS[j.who % 3][1]
  if (Math.sin(j.grip) <= 0.02) handle(c, at, j)
  poly(c, shell(at, r, j.h)); c.fillStyle = across(c, at, r, j.h / 2, [[0, 'rgba(255,255,255,0.5)'], [0.24, 'rgba(255,255,255,0.2)'], [0.7, 'rgba(255,255,255,0.26)'], [1, 'rgba(214,240,255,0.55)']]); c.fill()
  poly(c, ring(at, r * 0.9, 1)); c.fillStyle = 'rgba(140,190,220,0.35)'; c.fill()
  line(c, 5, side, () => path(c, half(at, r, j.h, false)))
}
/** Its water: a round body of it, and the surface you look down on. */
export function jugWater(c: Ctx, e: Eye, j: JugPose) {
  const s = level(j)
  if (!s || j.f <= 0.004) return
  const at = frame(e, j), r = j.w / 2 - 1.5, [p, q] = s, n = 14, near: P[] = [], far: P[] = []
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = clamp(lerp(p.x, q.x, k), -r, r), y = lerp(p.y, q.y, k), z = Math.sqrt(Math.max(0, r * r - x * x)), w = j.rip * Math.sin(k * 9.4 - j.t * 17) * Math.sin(k * Math.PI)
    near.push(at(x, clamp(y + w + j.lz * z, 0, j.h), z)); far.push(at(x, clamp(y - w * 0.6 - j.lz * z, 0, j.h), -z))
  }
  const top = [...near, ...far.reverse()], slope = (q.y - p.y) / (q.x - p.x || 1e-3)
  const base = CIRC.filter(([a]) => p.y + (a * r - p.x) * slope > 0).map(([a, b]) => at(a * r * 0.92, 1.5, b * r * 0.92))
  c.save(); poly(c, hull([...top, ...base])); c.globalAlpha = 0.93
  c.fillStyle = across(c, at, r, j.h * 0.3, [[0, '#2f9fcb'], [0.16, '#7fdcf4'], [0.3, '#8be4f8'], [0.52, WATER.body], [0.82, '#3db4da'], [1, '#2386b4']]); c.fill(); c.clip()
  // Deeper is darker, and light comes back up off the bottom.
  const a = at(0, 0), b = at(0, j.h * Math.max(0.2, j.f)); c.globalAlpha = 1; c.fillStyle = fade(c, a.x, a.y, b.x, b.y, [[0, 'rgba(16,96,150,0.42)'], [0.45, 'rgba(16,96,150,0)'], [1, 'rgba(255,255,255,0.12)']]); c.fillRect(-60, -60, W + 120, 700)
  c.globalAlpha = 0.35; const glint = at(Math.sin(j.t * 0.9) * r * 0.3, 7, r * 0.4); ball(c, glint.x, glint.y, r * 0.5, 4, '#dffaff')
  c.globalAlpha = 0.85; for (const o of j.bubbles) { const m = at(o.x * j.w, o.y, r * 0.5); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.beginPath(); c.arc(m.x, m.y, o.r, 0, 7); c.stroke() }
  c.restore()
  c.save(); poly(c, top); const m = at((p.x + q.x) / 2, (p.y + q.y) / 2), L = Math.max(8, Math.hypot(top[n].x - top[0].x, top[n].y - top[0].y) / 2)
  c.fillStyle = fade(c, m.x - L, m.y - 12, m.x + L, m.y + 12, [[0, '#7fdcf4'], [0.4, '#d8f8ff'], [0.62, '#b4eefc'], [1, '#6fd3ee']]); c.fill(); c.clip()
  if (j.rip > 0.25) for (const o of [0, 0.33, 0.66]) { const k = (o + j.t * 1.3) % 1; c.globalAlpha = Math.min(0.85, j.rip * 0.4) * (1 - k); c.strokeStyle = '#fff'; c.lineWidth = 2; poly(c, CIRC.map(([x, z]) => at((p.x + q.x) / 2 + x * r * k, (p.y + q.y) / 2 + x * r * k * slope, z * r * k))); c.stroke() }
  c.globalAlpha = 0.5; ball(c, m.x - L * 0.35 + Math.sin(j.t * 1.7) * 3, m.y - 2, L * 0.24, 2.2, '#fff'); c.restore()
  line(c, 1.8, '#ffffffd9', () => path(c, near))
}
export function jugFront(c: Ctx, e: Eye, j: JugPose) {
  const at = frame(e, j), [rim, side, light] = RIMS[j.who % 3], r = j.w / 2, h = j.h, edge = j.held ? '#7b61ff' : side, out = shell(at, r, h)
  if (j.glow > 0) { poly(c, out); c.save(); c.globalAlpha = j.glow * (0.6 + 0.4 * Math.sin(j.t * 8)); c.strokeStyle = '#ffc83d'; c.lineJoin = 'round'; c.lineWidth = 9; c.stroke(); c.globalAlpha *= 0.35; c.lineWidth = 18; c.stroke(); c.restore() }
  // Shines run down the glass and slide round it as the eye moves.
  const shine = (mid: number, wide: number, lo: number, hi: number, a: number) => { const q = mid + (180 - e.x) / 260 - Math.sin(j.spin) * 0.2, pts: P[] = [[q - wide, lo], [q - wide, hi], [q + wide, hi], [q + wide, lo]].map(([k, y]) => at(Math.sin(k) * r * 0.97, y, Math.cos(k) * r * 0.97)); poly(c, pts); c.fillStyle = c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 3; c.lineJoin = 'round'; c.fill(); c.stroke() }
  if (h > 34) { shine(-0.82, 0.09, h * 0.3, h - 17, 0.6); shine(-0.82, 0.07, h * 0.16, h * 0.21, 0.55); shine(0.98, 0.05, h * 0.2, h - 20, 0.35) }
  poly(c, out); c.strokeStyle = edge; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke()
  // A thick glass foot, and a band of colour round the lip.
  line(c, 4.5, edge, () => path(c, half(at, r * 0.9, 1.5, true))); line(c, 1.6, 'rgba(255,255,255,0.7)', () => path(c, half(at, r * 0.9, 4, true).slice(2, 9)))
  const up = half(at, r + 1.4, h + 1.5, true), low = half(at, r + 1.4, h - 7, true).reverse()
  poly(c, [...up, ...low]); c.fillStyle = across(c, at, r, h, j.held ? [[0, '#5a3fe0'], [0.3, '#b7a8ff'], [0.55, '#7b61ff'], [1, '#4a32c4']] : [[0, side], [0.26, light], [0.5, rim], [1, side]]); c.strokeStyle = edge; c.lineWidth = 1.4; c.fill(); c.stroke()
  line(c, 2, 'rgba(255,255,255,0.75)', () => path(c, up.slice(2, 8)))
  if (Math.sin(j.grip) > 0.02) handle(c, at, j)
  // The face is painted on the glass, so it goes round with it.
  const k = Math.cos(j.spin)
  if (k > 0.12) {
    const y = h * 0.5, o = at(Math.sin(j.spin) * r, y, k * r), a = at(Math.sin(j.spin + 0.06) * r, y, Math.cos(j.spin + 0.06) * r), b = at(Math.sin(j.spin) * r, y - 2, k * r), s = clamp((h * 0.8) / 60, 0.62, 1.12)
    c.save(); c.transform((a.x - o.x) / (0.06 * r), (a.y - o.y) / (0.06 * r), (b.x - o.x) / 2, (b.y - o.y) / 2, o.x, o.y); c.scale(s, s); jugFace(c, j); c.restore()
  }
}

/** Drawn over glass or water, so every line is dark ink on a white halo. Eyes about 22 apart, middle at 0. */
function jugFace(c: Ctx, j: JugPose) {
  const { feel, look, t } = j, who = j.who % 3, eyeR = [6.2, 5.6, 7][who], gap = [11, 11.5, 11][who]
  const ink = (w: number, go: () => void) => { line(c, w + 2.4, 'rgba(255,255,255,0.85)', go); line(c, w, INK, go) }
  const spot = (x: number, y: number, rx: number, ry: number) => { ball(c, x, y, rx + 1.3, ry + 1.3, 'rgba(255,255,255,0.85)'); ball(c, x, y, rx, ry, '#4a1230') }
  const grin = (r: number, deep: number) => { c.beginPath(); c.moveTo(-r, 9); c.quadraticCurveTo(0, 7.6, r, 9); c.quadraticCurveTo(r * 0.8, 9 + deep, 0, 9 + deep); c.quadraticCurveTo(-r * 0.8, 9 + deep, -r, 9); c.closePath(); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = '#4a1230'; c.fill(); c.save(); c.clip(); ball(c, 0, 9 + deep, r * 0.6, deep * 0.45, '#ff6b8b'); if (who === 2) { c.fillStyle = '#fff'; c.fillRect(-3, 7.5, 6, 4) } c.restore() }
  const blush = (k = 1) => { for (const d of [-1, 1]) ball(c, d * (gap + 9), 6, 4.2 * k, 2.7 * k, '#ff6b8b88') }
  const open = (r: number, dx = look.x, dy = look.y) => {
    for (const d of [-1, 1]) {
      const x = d * gap, k = r / eyeR
      if (j.blink) { ink(2.6, () => { c.moveTo(x - r * 0.8, 0); c.quadraticCurveTo(x, 3, x + r * 0.8, 0) }); continue }
      ball(c, x, 0, r + 1.7, r + 1.7, INK); ball(c, x, 0, r, r, '#fff'); const px = x + dx * r * 0.42, py = dy * r * 0.42
      ball(c, px, py, 3.2 * k, 3.2 * k, INK); ball(c, px - 1, py - 1.2, 1.1, 1.1, '#fff')
      if (who === 0) line(c, 1.8, INK, () => { c.moveTo(x + d * r, -r * 0.6); c.lineTo(x + d * (r + 4), -r * 0.6 - 3); c.moveTo(x + d * r * 0.5, -r); c.lineTo(x + d * (r * 0.5 + 2.4), -r - 4) })
    }
    if (who === 1) for (const d of [-1, 1]) ink(3.4, () => { const y = -eyeR - 5 - (feel === 'lifted' || feel === 'gulping' ? 3 : 0); c.moveTo(d * (gap - 6), y + (feel === 'full' ? 2 : 0)); c.quadraticCurveTo(d * gap, y - 2.6, d * (gap + 6), y + 1) })
  }
  const arcs = (up: number) => { for (const d of [-1, 1]) ink(3, () => { c.moveTo(d * gap - 5.5, up > 0 ? 2 : -1); c.quadraticCurveTo(d * gap, up > 0 ? -5.5 : 4, d * gap + 5.5, up > 0 ? 2 : -1) }) }
  if (who === 2) for (const d of [-1, 1]) for (const [x, y] of [[8, 9], [12, 11], [10, 13]]) ball(c, d * (x + 5), y, 0.9, 0.9, '#b5562e')
  switch (feel) {
    case 'sleepy': arcs(-1); spot(0, 10, 2.2, 2 + 0.9 * Math.sin(t * 2)); for (const k of [0, 0.5]) { const z = (t * 0.35 + k) % 1; c.save(); c.globalAlpha = Math.sin(z * Math.PI); c.font = `700 ${7 + z * 5}px Fredoka, sans-serif`; c.textAlign = 'center'; c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.strokeText('z', 19 + z * 8, -5 - z * 15); c.fillStyle = INK; c.fillText('z', 19 + z * 8, -5 - z * 15); c.restore() } break
    case 'yawn': arcs(-1); spot(0, 11, 4.4, 5.4); break
    case 'calm': open(eyeR); ink(2.6, () => { c.moveTo(-5, 9.5); c.quadraticCurveTo(0, 14, 5, 9.5) }); break
    case 'full': open(eyeR + 0.4, look.x, Math.min(look.y, -0.5)); blush(1.4); ink(2.2, () => { c.moveTo(-5, 11); c.quadraticCurveTo(-2.5, 8.6, 0, 11); c.quadraticCurveTo(2.5, 13.4, 5, 11) }); break
    case 'lifted': open(eyeR + 1); grin(7, 7); break
    case 'pouring': arcs(1); blush(); grin(8, 9); break
    case 'gulping': open(eyeR + 0.8, look.x * 0.4, -0.8); spot(0, 11, 3.8, 1.8 + 2.6 * Math.abs(Math.sin(t * 13))); break
    case 'oops': for (const d of [-1, 1]) ink(2.8, () => { c.moveTo(d * (gap + 5), -4); c.lineTo(d * (gap - 4), 0); c.lineTo(d * (gap + 5), 4) }); ink(2.2, () => { for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](-7 + i * 1.75, 11 + (i % 2 ? -1.6 : 1.6)) }); break
    case 'wet': arcs(-1); spot(0, 11, 3, 2.2); break
    case 'won': for (const d of [-1, 1]) { c.save(); c.translate(d * gap, 0); c.rotate(Math.sin(t * 5) * 0.4); star(c, 9.4, INK); star(c, 7, '#ffc83d'); c.restore() } blush(1.2); grin(9, 11); break
    case 'happy': arcs(1); blush(); grin(7, 7); break
  }
}
/** A jug's shadow on the table, and the light its water throws in front of it. It shrinks as the jug goes up. */
export function jugShadow(c: Ctx, e: Eye, l: Lay, o: { x: number; z: number; w: number; h: number; up: number; f: number; t: number }) {
  const k = 1 / (1 + Math.max(0, o.up) * 0.012), r = o.w / 2
  c.save(); c.globalAlpha = 0.2 * k; lying(c, e, o.x, l.floor, o.z + 10, (r + 15) * k, (r + 12) * k, '#3a1d14'); c.globalAlpha = 0.24 * k; lying(c, e, o.x, l.floor, o.z + 3, (r + 5) * k, (r + 4) * k, '#3a1d14')
  if (o.f > 0.02) { const a = o.f * k; c.globalAlpha = 0.34 * a; lying(c, e, o.x + 6, l.floor, o.z + r + 6, r * 0.72, 11, '#8fe9ff'); c.globalAlpha = 0.6 * a; for (const d of [0, 1]) lying(c, e, o.x + 6 + Math.sin(o.t * 1.9 + d * 2.4) * 7, l.floor, o.z + r + 3 + d * 6, r * (0.32 + 0.1 * Math.sin(o.t * 2.3 + d)), 2, '#f2feff') }
  c.restore()
}

/** A ribbon of falling water, thick at the top and thinner as it speeds up, with a light side and a dark one. */
export function ribbon(c: Ctx, pts: readonly { x: number; y: number; w: number }[], t: number) {
  if (pts.length < 2) return
  const side = (i: number, d: number) => { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = p.w / 2 + Math.sin(p.y * 0.16 - t * 34) * 0.7; return { x: p.x - ((b.y - a.y) / L) * w * d, y: p.y + ((b.x - a.x) / L) * w * d } }
  const all: P[] = []
  for (let i = 0; i < pts.length; i++) all.push(side(i, 1))
  for (let i = pts.length - 1; i >= 0; i--) all.push(side(i, -1))
  c.save(); c.lineJoin = 'round'; poly(c, all); c.fillStyle = WATER.body; c.strokeStyle = WATER.deep; c.lineWidth = 1.6; c.stroke(); c.fill()
  const run = (k: number, w: number, col: string) => line(c, w, col, () => { pts.forEach((_, i) => { const p = side(i, k); c[i ? 'lineTo' : 'moveTo'](p.x, p.y) }) })
  c.globalAlpha = 0.5; run(-0.5, 2.6, WATER.deep); c.globalAlpha = 0.9; run(0.42, 2.6, '#e6fbff'); c.restore()
  const z = pts[pts.length - 1]; ball(c, z.x, z.y, z.w / 2 + 0.6, z.w / 2 + 0.6, WATER.body); ball(c, pts[0].x, pts[0].y, pts[0].w / 2, pts[0].w / 2, WATER.body)
}
export function drop(c: Ctx, x: number, y: number, r: number, vx: number, vy: number) { c.save(); c.translate(x, y); c.rotate(Math.atan2(vy, vx)); const s = Math.min(1.7, 1 + Math.hypot(vx, vy) / 500); ball(c, 0, 0, r * s, r / Math.sqrt(s), WATER.deep); ball(c, r * 0.1, 0, r * s * 0.72, (r * 0.72) / Math.sqrt(s), WATER.body); ball(c, r * 0.2, -r * 0.25, r * 0.3, r * 0.24, '#fff'); c.restore() }
/** A soap bubble. */
export function soap(c: Ctx, x: number, y: number, r: number, t: number) {
  c.save(); c.translate(x, y); c.scale(1 + Math.sin(t * 3) * 0.05, 1 - Math.sin(t * 3) * 0.05); ball(c, 0, 0, r, r, 'rgba(255,255,255,0.16)')
  c.lineWidth = Math.max(1, r * 0.13); for (const [a, b, col] of [[0.2, 1.8, '#ffb3d9'], [1.8, 3.4, '#a8f0ff'], [3.4, 5, '#ffffff'], [5, 6.5, '#ffe7a3']] as const) { c.strokeStyle = col; c.globalAlpha = 0.85; c.beginPath(); c.arc(0, 0, r, a, b); c.stroke() }
  ball(c, -r * 0.38, -r * 0.42, r * 0.2, r * 0.14, '#fff'); c.restore()
}

// ---------- the rooms ----------

const ROOM = {
  wash: {
    day: { wall: '#ffedd2', tile: '#ffdfb6', shade: '#f3c795', left: '#f8d7a8', right: '#ffe4bd', sky: ['#9fe3f7', '#e8fbff'], hill: ['#8ed477', '#b5e89c'], frame: '#ffffff', frame2: '#e5d3bb', slat: ['#f7cd98', '#eeb97c'], gap: '#c98a55', front: '#ff8f6b', front2: '#d6653f', tub: '#fff8ee', tub2: '#efdcc2' },
    night: { wall: '#6a434c', tile: '#7a505a', shade: '#5a3740', left: '#523138', right: '#74494f', sky: ['#7a4a6e', '#f0907a'], hill: ['#5b3b55', '#75486a'], frame: '#c49aa0', frame2: '#8d6470', slat: ['#b87a59', '#a0664a'], gap: '#6a3f31', front: '#e0785a', front2: '#a84c36', tub: '#8a6068', tub2: '#6b4650' },
  },
  cafe: {
    day: { wall: '#d9f2e4', tile: '#c4e8d4', shade: '#a8d8bf', left: '#b9dfca', right: '#d0eddd', sky: ['#ffe3b8', '#fff6e0'], hill: ['#f3b48a', '#ffd0a8'], frame: '#ffffff', frame2: '#cbb39a', slat: ['#d99c6c', '#c98957'], gap: '#8f5a35', front: '#ff8fb8', front2: '#d65a8a', tub: '#fff4f8', tub2: '#f3d8e3' },
    night: { wall: '#5d5a48', tile: '#6b6753', shade: '#4c4a3a', left: '#454334', right: '#625f4c', sky: ['#7a4a6e', '#f0907a'], hill: ['#5b3b55', '#75486a'], frame: '#c9b49a', frame2: '#8a7460', slat: ['#a06e4c', '#8c5d3f'], gap: '#553522', front: '#c96a8e', front2: '#94425f', tub: '#7b5a66', tub2: '#5f434e' },
  },
  golf: {
    day: { wall: '', tile: '', shade: '', left: '', right: '', sky: ['#8fdcf5', '#f2fdff'], hill: ['#8ed477', '#b5e89c'], frame: '', frame2: '', slat: ['#f7cd98', '#eeb97c'], gap: '#c98a55', front: '#5fbf5a', front2: '#3a8f45', tub: '#8bd873', tub2: '#6fc25c' },
    night: { wall: '', tile: '', shade: '', left: '', right: '', sky: ['#7a4a6e', '#f7a27e'], hill: ['#4f6b4a', '#64825a'], frame: '', frame2: '', slat: ['#b87a59', '#a0664a'], gap: '#6a3f31', front: '#4f8f4c', front2: '#34653a', tub: '#557c4c', tub2: '#43653e' },
  },
} as const
const look = (s: Scene, dark: boolean) => ROOM[s][dark ? 'night' : 'day']
const BRASS = ['#f2c14e', '#b57f18', '#ffe9ad'] as const
/** The window in the back wall, on the wall's own plane. */
const pane = (l: Lay) => ({ x: 180, y: l.floor - (l.tall < 100 ? 80 : 107), r: Math.min(54, l.tall * 0.42) })
/** The part of the back wall that is painted once: how far it reaches past the picture. */
export const WALL = { x: -70, y: -30, w: 500 }
/** The back wall, painted once. The window is a hole in it. */
export function paintWall(c: Ctx, l: Lay, s: Scene, dark: boolean) {
  if (s === 'golf') return
  const r = look(s, dark), g = pane(l), low = l.floor
  c.fillStyle = r.wall; c.fillRect(WALL.x, WALL.y, WALL.w, low - WALL.y)
  if (s === 'wash') for (let y = 0; y < 9; y++) for (let x = -2; x < 10; x++) { const odd = (((x * 7 + y * 3) % 5) + 5) % 5 === 0; c.globalAlpha = 0.75; box(c, x * 44 + (y % 2) * 22 + 2, 52 + y * 27, 40, 23, 5, odd ? r.shade : r.tile); c.globalAlpha = dark ? 0.1 : 0.35; box(c, x * 44 + (y % 2) * 22 + 4, 54 + y * 27, 36, 4, 2, '#fff') }
  else {
    for (let x = WALL.x; x < WALL.x + WALL.w; x += 26) { c.fillStyle = r.tile; c.fillRect(x, WALL.y, 13, low) }
    c.globalAlpha = 1; for (const [x0, w0] of [[-20, 128], [252, 128]]) for (const y of [low - 128, low - 74]) {
      box(c, x0, y + 5, w0, 6, 2, r.gap); box(c, x0, y, w0, 6, 2, r.slat[0])
      for (let i = 0; i < 5; i++) { const cx = x0 + 16 + i * 25, col = ['#ff8f6b', '#ffc83d', '#6fd3ff', '#9a85e6', '#7ac74f'][(i + (y % 3) + (x0 > 0 ? 2 : 0)) % 5]; box(c, cx - 7, y - 16, 14, 16, 4, col); box(c, cx - 5, y - 14, 3, 11, 1.5, 'rgba(255,255,255,0.5)'); line(c, 2.4, col, () => c.arc(cx + 8, y - 8, 4, -1.3, 1.3)) }
    }
  }
  c.globalAlpha = 1
  box(c, WALL.x, low - 13, WALL.w, 14, 2, r.shade); box(c, WALL.x, low - 14, WALL.w, 4, 2, r.frame)
  const down = fade(c, 0, low - 40, 0, low, [[0, 'rgba(70,30,20,0)'], [1, 'rgba(70,30,20,0.2)']]); c.fillStyle = down; c.fillRect(WALL.x, low - 40, WALL.w, 40)
  // The hole, then a frame thick enough to see into.
  ball(c, g.x, g.y + 3, g.r + 9, g.r + 9, r.frame2); ball(c, g.x, g.y, g.r + 8, g.r + 8, r.frame)
  c.save(); c.globalCompositeOperation = 'destination-out'; ball(c, g.x, g.y, g.r, g.r, '#000'); c.restore()
  line(c, 3, r.frame2, () => c.arc(g.x, g.y, g.r, 0, 7))
}
/** Clouds, hills and weather, far beyond the wall. */
function outside(c: Ctx, e: Eye, l: Lay, s: Scene, dark: boolean, t: number, storm: number) {
  const r = look(s, dark), y0 = l.floor - 107, golf = s === 'golf'
  c.fillStyle = fade(c, 0, golf ? 0 : y0 - 110, 0, golf ? l.floor - 60 : y0 + 20, [[0, r.sky[0]], [1, r.sky[1]]]); c.fillRect(-20, -20, W + 40, l.H + 40)
  if (storm > 0) { c.globalAlpha = storm * 0.75; c.fillStyle = dark ? '#574052' : '#93a3a8'; c.fillRect(-20, -20, W + 40, l.H); c.globalAlpha = 1 }
  // Each layer is drawn where it is seen from straight ahead, and slides by how far away it is.
  const layer = (z: number, go: () => void) => { const k = 1 - e.d / (e.d - z); c.save(); c.translate((e.x - 180) * k, (e.y - l.floor + 436) * k); go(); c.restore() }, Y = l.floor - 146
  layer(-900, () => { if (storm < 0.5) { const [x, y] = golf ? [262, Y - 34] : [204, Y - 22]; ball(c, x, y, 24, 24, dark ? '#ffcf8a55' : '#ffe27a77'); ball(c, x, y, 14, 14, dark ? '#ffd9a0' : '#ffe27a') } })
  layer(-640, () => {
    const cloud = (x: number, y: number, k: number, col: string) => { for (const [a, b, q] of [[-22, 4, 15], [0, -5, 20], [21, 3, 16], [38, 7, 10]]) ball(c, x + a * k, y + b * k, q * k, q * k * 0.72, col) }
    const col = storm > 0.5 ? (dark ? '#6d5264' : '#c3cdd0') : dark ? '#ffb99a' : '#ffffff'
    for (const [x, y, k, v] of [[60, -8, 0.6, 4], [190, -24, 0.45, 6.5], [330, 2, 0.55, 5]]) cloud(((x + t * v) % 460) - 50, Y + y, k, col)
  })
  layer(-520, () => { ball(c, 120, Y + 66, 96, 40, r.hill[0]); ball(c, 262, Y + 70, 110, 48, r.hill[0]); if (golf) ball(c, 10, Y + 70, 90, 34, r.hill[0]) })
  layer(-360, () => {
    ball(c, 176, Y + 92, 240, 50, r.hill[1])
    if (!golf) { line(c, 3, '#a5683d', () => { c.moveTo(158, Y + 48); c.lineTo(158, Y + 34) }); ball(c, 158, Y + 27, 8.5, 10, dark ? '#4f6b4a' : '#58b95c'); ball(c, 156, Y + 24, 5, 5.6, dark ? '#6f8f5e' : '#7fd672') }
    if (golf) { // The green: a flag that flaps, and the hole it stands in.
      ball(c, 262, Y + 74, 62, 11, dark ? '#7fa36c' : '#d3f5b8'); ball(c, 262, Y + 74, 7, 2, '#3f6b3a'); line(c, 2.8, '#ffffff', () => { c.moveTo(262, Y + 74); c.lineTo(262, Y + 20) })
      c.fillStyle = '#ff5c5c'; c.beginPath(); c.moveTo(262, Y + 20); const w = (k: number) => Math.sin(t * 5 - k * 4) * 3 * k; c.quadraticCurveTo(276, Y + 23 + w(0.5), 291, Y + 30 + w(1)); c.quadraticCurveTo(276, Y + 37 + w(0.5), 262, Y + 39); c.fill()
      for (const x of [24, 62, 98, 344]) { line(c, 5, '#a5683d', () => { c.moveTo(x, Y + 66); c.lineTo(x, Y + 46) }); ball(c, x, Y + 32, 15, 18, dark ? '#3f6b46' : '#58b95c'); ball(c, x - 3, Y + 27, 10, 11, dark ? '#578a58' : '#7fd672') }
    }
  })
  if (golf) { c.fillStyle = r.tub; c.fillRect(-20, l.floor - 62, W + 40, 60) }
  if (storm > 0) { c.save(); c.globalAlpha = storm * 0.8; line(c, 1.6, '#eaf8ff', () => { for (let i = 0; i < 26; i++) { const x = 100 + ((i * 61) % 170), y = y0 - 70 + ((i * 47 + t * 520) % 150); c.moveTo(x, y); c.lineTo(x - 4, y + 13) } }); if ((t * 0.31) % 1 < 0.035) { c.globalAlpha = 0.85; c.fillStyle = '#fff'; c.fillRect(0, 0, W, l.H) } c.restore() }
}
/** The whole room behind the jugs: weather, wall, sides and table. `wall` is the picture made by `paintWall`. */
export function room(c: Ctx, e: Eye, l: Lay, s: Scene, dark: boolean, t: number, storm: number, wall: { img: HTMLCanvasElement; px: number } | null) {
  const r = look(s, dark), F = l.floor
  // Only what the window lets you see is worth painting.
  const hole = pane(l), k = e.d / (e.d - BACK), wx = e.x + (hole.x - e.x) * k, wy = e.y + (hole.y - e.y) * k, wr = hole.r * k + 2
  c.save(); if (s !== 'golf') { c.beginPath(); c.rect(wx - wr, wy - wr, wr * 2, wr * 2); c.clip(); c.translate(0, (hole.y - l.floor + 107) * k) } outside(c, e, l, s, dark, t, storm); c.restore()
  if (s !== 'golf') {
    if (wall) e.at(c, BACK, () => c.drawImage(wall.img, WALL.x, WALL.y, wall.img.width / wall.px, wall.img.height / wall.px))
    // The glass bars stand in front of the view.
    e.at(c, BACK, () => { line(c, 4, r.frame, () => { c.moveTo(hole.x, hole.y - hole.r + 2); c.lineTo(hole.x, hole.y + hole.r - 2); c.moveTo(hole.x - hole.r + 2, hole.y); c.lineTo(hole.x + hole.r - 2, hole.y) }) })
    for (const [x, col] of [[0, r.left], [W, r.right]] as const) {
      quad(c, e, [[x, -200, BACK], [x, -200, 90], [x, F, 90], [x, F, BACK]], col)
      line(c, 1.6, r.shade, () => { for (let y = F - 27; y > -30; y -= 27) { const a = e.p(x, y, BACK), b = e.p(x, y, 90); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) } const a = e.p(x, -100, BACK), b = e.p(x, F, BACK); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) })
    }
  }
  // The table: planks that run away from you.
  for (let i = -1; i < 13; i++) { const x = i * 30, w = 28.4; quad(c, e, [[x, F, BACK], [x + 30, F, BACK], [x + 30, F, FRONT], [x, F, FRONT]], r.gap); quad(c, e, [[x, F, BACK], [x + w, F, BACK], [x + w, F, FRONT], [x, F, FRONT]], r.slat[((i * 5) % 3 + 3) % 3 ? 0 : 1]) }
  const a = e.p(0, F, BACK), b = e.p(0, F, FRONT); c.fillStyle = fade(c, 0, a.y, 0, b.y, [[0, 'rgba(70,30,20,0.26)'], [0.35, 'rgba(70,30,20,0)'], [1, 'rgba(255,255,255,0.16)']]); c.fillRect(-10, a.y, W + 20, b.y - a.y + 1)
  // Light from the window falls across it.
  if (s !== 'golf') { c.save(); c.globalAlpha = (dark ? 0.2 : 0.42) * (1 - storm * 0.8); quad(c, e, [[136, F, BACK], [224, F, BACK], [300, F, FRONT], [150, F, FRONT]], dark ? '#ffb27a' : '#fff6d8'); c.restore() }
  e.at(c, FRONT, () => { box(c, -40, F, W + 80, 90, 0, fade(c, 0, F, 0, F + 60, [[0, r.tub], [1, r.tub2]])); box(c, -40, F - 1, W + 80, 9, 3, r.front2); box(c, -40, F - 2, W + 80, 7, 3, r.front); box(c, -40, F - 1, W + 80, 2, 1, 'rgba(255,255,255,0.45)') })
}
/** The brass pipe the tap runs along, and its clamps. */
export function pipe(c: Ctx) {
  box(c, -8, 13, W + 16, 15, 7, fade(c, 0, 13, 0, 28, [[0, '#e0a934'], [0.28, BRASS[2]], [0.55, BRASS[0]], [1, BRASS[1]]]))
  for (const x of [34, 326]) { box(c, x - 8, 8, 16, 25, 5, fade(c, x - 8, 0, x + 8, 0, [[0, BRASS[1]], [0.35, BRASS[2]], [0.6, BRASS[0]], [1, BRASS[1]]])); ball(c, x, 15, 2.2, 2.2, BRASS[1]); ball(c, x, 26, 2.2, 2.2, BRASS[1]) }
}
/** The tap on its rail, `open` 0 to 1: its wheel turns, and it shakes while water runs. `lit` makes it glow. */
export function tap(c: Ctx, x: number, open: number, turn: number, t: number, lit: number) {
  const j = open * Math.sin(t * 60) * 0.8, brass = (w: number) => fade(c, -w, 0, w, 0, [[0, BRASS[1]], [0.3, BRASS[2]], [0.58, BRASS[0]], [1, BRASS[1]]])
  c.save(); c.translate(x + j, 0); if (lit > 0) { c.globalAlpha = lit * (0.55 + 0.35 * Math.sin(t * 6)); ball(c, 0, 26, 32, 30, '#ffc83d'); c.globalAlpha = 1 }
  box(c, -14, 8, 28, 24, 8, brass(14)); box(c, -8.5, 27, 17, 17, 4, brass(8.5)); ball(c, 0, 44, 8.5, 3, BRASS[1]); ball(c, 0, 44, 6, 2, open > 0 ? WATER.top : '#7a5410')
  // A wheel seen from the side and a little from above: four spokes go round.
  c.translate(0, 6); box(c, -3, -3, 6, 8, 2, BRASS[1]); ball(c, 0, -2.4, 17, 5.4, '#c23a3a'); ball(c, 0, -4, 17, 5.2, '#ff6b6b'); ball(c, 0, -4, 12.5, 3.3, '#c23a3a'); line(c, 3, '#ff9b9b', () => { for (let i = 0; i < 2; i++) { const a = turn + (i * Math.PI) / 2; c.moveTo(Math.cos(a) * 14, -4 + Math.sin(a) * 4); c.lineTo(-Math.cos(a) * 14, -4 - Math.sin(a) * 4) } }); ball(c, 0, -5, 3.6, 2.2, '#ffd0d0'); c.restore()
}
/** A drain in the table. */
export function drain(c: Ctx, e: Eye, l: Lay, x: number, lit: number, t: number, run: number) {
  if (lit > 0) { c.save(); c.globalAlpha = lit * (0.5 + 0.35 * Math.sin(t * 6)); lying(c, e, x, l.floor, 0, 33, 28, '#ffc83d'); c.restore() }
  lying(c, e, x, l.floor, 0, 20, 17, BRASS[1]); lying(c, e, x, l.floor - 1.5, 0, 19, 16, BRASS[0]); lying(c, e, x, l.floor - 1, 0, 15, 12.5, '#4a2a20')
  if (run > 0) { c.save(); c.globalAlpha = run; for (const k of [1, 0.66, 0.34]) lying(c, e, x + Math.cos(t * 14 + k * 5) * 2, l.floor - 1, Math.sin(t * 14 + k * 5) * 2, 15 * k, 12.5 * k, k > 0.9 ? WATER.body : k > 0.5 ? WATER.top : WATER.deep); c.restore() }
  line(c, 2.4, '#d9a437', () => { for (const d of [-8, 0, 8]) { const a = e.p(x + d, l.floor - 1.5, -11), b = e.p(x + d, l.floor - 1.5, 11); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) } })
}
/** The enamel plate under a jug, screwed to the table's edge: what it holds now and what fits. */
export function plate(c: Ctx, e: Eye, l: Lay, x: number, w: number, now: number, cap: number, pop: number, lit: boolean) {
  e.at(c, FRONT + 6, () => {
    c.translate(x, l.floor + 17); c.scale((1 + pop * 0.14) * 0.94, (1 + pop * 0.14) * 0.94); box(c, -w / 2, -13, w, 37, 9, lit ? '#b97f00' : '#b48a52'); box(c, -w / 2, -17, w, 37, 9, lit ? '#ffc83d' : '#ffeccb'); box(c, -w / 2 + 5, -15, w - 10, 3, 1.5, 'rgba(255,255,255,0.65)')
    text(c, `${now} L`, 0, -4.5, 21, INK); text(c, `holds ${cap}`, 0, 12, 11.5, '#6b4a2a')
  })
}

// ---------- small things ----------

const DUCK = (c: Ctx) => { ball(c, 0, -5, 11, 7, '#ffc83d'); ball(c, 8, -14, 6.4, 6.2, '#ffd75e'); c.fillStyle = '#ff8f3d'; c.beginPath(); c.ellipse(15, -13, 4, 2.2, 0, 0, 7); c.fill(); ball(c, 9.5, -15.5, 1.3, 1.5, INK); ball(c, -2, -6, 5.5, 3.4, '#e6a800'); ball(c, 5.5, -17, 2.2, 1.4, '#fff6cf') }
const JAR = (c: Ctx, jam: string) => { box(c, -7, -17, 14, 17, 4, '#ffffffaa'); box(c, -6, -12, 12, 11, 3, jam); box(c, -4.6, -15, 2.4, 12, 1.2, '#ffffff99'); box(c, -8, -20, 16, 5, 2, '#ffe1ec'); box(c, -4.5, -9.5, 9, 5, 1.5, '#fff8e8') }
const BOOT = (c: Ctx) => { box(c, -7, -20, 10, 18, 3, '#7ac74f'); box(c, -7, -7, 18, 7, 4, '#7ac74f'); box(c, -7, -2, 18, 3, 1.5, '#4f8f2c'); box(c, -8, -21, 12, 4, 2, '#4f8f2c'); box(c, -5, -17, 2, 11, 1, '#b5e89c') }
const TUB = (c: Ctx) => { box(c, -13, -12, 26, 12, 5, '#c98a5a'); box(c, -13, -9, 26, 2.4, 1, '#8a5a35'); ball(c, 0, -12, 13, 3.4, '#e8b183'); ball(c, 0, -11.5, 10.5, 2.4, '#8a5a35') }
export const FLOATERS = [{ x: 128, z: -50, go: DUCK }, { x: 262, z: 16, go: (c: Ctx) => JAR(c, '#ff5c7a') }, { x: 292, z: -58, go: BOOT }, { x: 26, z: -20, go: TUB }, { x: 158, z: 20, go: (c: Ctx) => JAR(c, '#8558d6') }] as const
/** What stands about at the back of the table. `hop` lifts the duck when something splashes. */
export function props(c: Ctx, e: Eye, l: Lay, s: Scene, t: number, hop: number, still: boolean) {
  const stand = (x: number, z: number, k: number, r: number, go: () => void, up = 0) => { c.save(); c.globalAlpha = 0.24; lying(c, e, x, l.floor, z + 3, r, r * 0.6, '#3a1d14'); c.restore(); const p = e.p(x, l.floor, z); c.save(); c.translate(p.x, p.y - up); c.scale(p.f * k, p.f * k); go(); c.restore() }
  const sway = still ? 0 : Math.sin(t * 1.6) * 0.06
  if (s === 'golf') { stand(330, -78, 1, 12, () => { ball(c, 0, -9, 9, 9, '#dfe6ea'); ball(c, -0.6, -9.8, 8.4, 8.4, '#fff'); for (const [x, y] of [[-3, -12], [2, -13], [-1, -8], [4, -9]]) ball(c, x, y, 1, 1, '#c5d0d6') }, hop); stand(28, -80, 1, 9, () => { line(c, 3.4, '#ff8f6b', () => { c.moveTo(0, 0); c.lineTo(0, -14) }); ball(c, 0, -15, 7, 2.6, '#ffb59c') }); return }
  if (s === 'cafe') { stand(332, -82, 1, 13, () => { box(c, -11, -20, 22, 20, 6, '#ff8f6b'); box(c, -8, -17, 4, 13, 2, '#ffd0bf'); c.rotate(sway); for (const [x, y, col] of [[-7, -34, '#ff6b8b'], [6, -37, '#ffc83d'], [0, -29, '#c9a7ff']] as const) { line(c, 2.4, '#3fae5a', () => { c.moveTo(0, -19); c.lineTo(x, y) }); for (let i = 0; i < 5; i++) ball(c, x + Math.cos(i * 1.257) * 4, y + Math.sin(i * 1.257) * 4, 3.2, 3.2, col); ball(c, x, y, 2.4, 2.4, '#fff3c2') } }); return }
  stand(330, -76, 1.15, 13, () => { c.rotate(sway); c.scale(-1, 1); DUCK(c) }, hop)
  stand(30, -80, 1, 15, () => { box(c, -15, -11, 30, 11, 4, '#d99a00'); box(c, -15, -14, 30, 11, 4, '#ffd75e'); for (const [x, y] of [[-9, -10], [-1, -7], [7, -11], [11, -7]]) ball(c, x, y, 1.6, 1.2, '#e6a800'); box(c, -9, -21, 18, 8, 4, '#ffb3d9'); box(c, -7, -20, 8, 2, 1, '#ffe1f0') })
}
/** A customer's cup on the counter: `f` full, with their order on it. */
export function cup(c: Ctx, e: Eye, o: { x: number; y: number; z: number; f: number; label: string; t: number }, front: boolean) {
  const h = 42, rt = 17, rb = 12.5, at: At = (x, y, z = 0) => e.p(o.x + x, o.y - y, o.z + z), r = (y: number) => lerp(rb, rt, y / h)
  if (!front) { poly(c, hull([...ring(at, rb, 0), ...ring(at, rt, h)])); c.fillStyle = across(c, at, rt, h / 2, [[0, '#e8d6c4'], [0.35, '#ffffff'], [1, '#e2cdb8']]); c.fill(); poly(c, ring(at, rt, h)); c.fillStyle = '#d9c3ad'; c.fill(); if (o.f > 0.02) { poly(c, ring(at, r(h * (0.35 + 0.57 * o.f)) - 1, h * (0.35 + 0.57 * o.f))); c.fillStyle = WATER.top; c.fill() } return }
  const up = half(at, rt, h, true), low = half(at, rb, 0, true).reverse(); poly(c, [...up, ...low]); c.fillStyle = across(c, at, rt, h / 2, [[0, '#ff8fb8'], [0.3, '#ffc9de'], [0.55, '#ff9fc3'], [1, '#d65a8a']]); c.fill(); line(c, 3.4, '#fff', () => path(c, up)); line(c, 1.4, '#d65a8a', () => path(c, half(at, rt, h - 3, true)))
  const p = at(0, h * 0.5, 14); box(c, p.x - 14, p.y - 9, 28, 18, 7, '#fff'); text(c, o.label, p.x, p.y + 0.5, 12.5, INK)
}

// ---------- the cellar ----------

/** How much lower the cellar's floor is than its ceiling, and the depth of the room. */
export const UNDER = 150
export const DEEP = -90, NEAR = 34
export const TOP = LAYS.full.H
export const GROUND = TOP + UNDER - 13, CRATE = 17
export const cellarEye = () => new Eye(TOP - 70, 560)
const PI_S = 1.22
export const PI_X = 210
/** Pi's nose: the line the water must not reach. */
export const NOSE_Y = GROUND - CRATE - 46
export const waterY = (lvl: number, nose: number) => lerp(GROUND + 1, NOSE_Y, lvl / nose)
const CELLAR = {
  day: { brick: '#f0c49b', mortar: '#dba678', floor: '#d6a273', floor2: '#c58f60', beam: '#b97543', beam2: '#935a30', left: '#d9a678', right: '#e8b88c' },
  night: { brick: '#7d524f', mortar: '#5f3c3d', floor: '#5a393a', floor2: '#4d2f31', beam: '#80523c', beam2: '#5f3a2b', left: '#573638', right: '#6d4647' },
} as const
/** The cellar's back wall, painted once on its own plane. */
export function paintBricks(c: Ctx, dark: boolean) {
  const r = CELLAR[dark ? 'night' : 'day']
  c.fillStyle = r.mortar; c.fillRect(WALL.x, TOP - 40, WALL.w, UNDER + 40)
  for (let y = 0; y < 13; y++) for (let x = -2; x < 10; x++) { c.globalAlpha = 0.65 + (((x * 5 + y * 11) % 7 + 7) % 7) * 0.05; box(c, x * 46 + (y % 2) * 23 + 1.5, TOP - 40 + y * 16, 43, 13, 3, r.brick); c.globalAlpha = dark ? 0.08 : 0.22; box(c, x * 46 + (y % 2) * 23 + 3.5, TOP - 38.5 + y * 16, 39, 3, 1.5, '#fff') }
  c.globalAlpha = 1
  // A way out, up a short ladder: daylight behind a round door.
  c.save(); c.translate(334, TOP + 52); ball(c, 0, 1, 27, 27, r.beam2); ball(c, 0, 0, 24, 24, r.beam); ball(c, 0, 0, 20, 20, dark ? '#ffcf8a' : '#d8f6ff'); c.beginPath(); c.arc(0, 0, 20, 0, 7); c.clip(); ball(c, -3, 16, 22, 11, '#a6e08c'); c.restore()
  line(c, 4.4, r.beam2, () => { for (const x of [322, 346]) { c.moveTo(x, TOP + 78); c.lineTo(x, GROUND) } for (let y = TOP + 86; y < GROUND; y += 13) { c.moveTo(322, y); c.lineTo(346, y) } })
  box(c, 236, TOP + 53, 58, 6, 2, r.beam2); box(c, 236, TOP + 50, 58, 6, 2, r.beam); for (const [x, col] of [[248, '#ff9f43'], [265, '#ff5c7a'], [282, '#8558d6']] as const) { c.save(); c.translate(x, TOP + 50); JAR(c, col); c.restore() }
}
/** The cellar as a room: its back wall, sides, floor and beams. */
export function cellarRoom(c: Ctx, e: Eye, dark: boolean, wall: { img: HTMLCanvasElement; px: number } | null) {
  const r = CELLAR[dark ? 'night' : 'day']
  c.fillStyle = r.mortar; c.fillRect(-10, TOP, W + 20, UNDER)
  if (wall) e.at(c, DEEP, () => c.drawImage(wall.img, WALL.x, TOP - 40, wall.img.width / wall.px, wall.img.height / wall.px))
  for (const [x, col] of [[0, r.left], [W, r.right]] as const) { quad(c, e, [[x, TOP - 60, DEEP], [x, TOP - 60, 70], [x, GROUND, 70], [x, GROUND, DEEP]], col); line(c, 1.5, r.mortar, () => { for (let y = GROUND - 16; y > TOP - 40; y -= 16) { const a = e.p(x, y, DEEP), b = e.p(x, y, 70); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) } }) }
  for (let i = 0; i < 9; i++) quad(c, e, [[i * 40, GROUND, DEEP], [i * 40 + 40, GROUND, DEEP], [i * 40 + 40, GROUND, 60], [i * 40, GROUND, 60]], i % 2 ? r.floor : r.floor2)
  // Beams come towards you under the wash-house floor.
  for (const x of [18, 180, 342]) quad(c, e, [[x - 9, TOP - 2, DEEP], [x + 9, TOP - 2, DEEP], [x + 9, TOP - 2, 60], [x - 9, TOP - 2, 60]], r.beam2)
  box(c, -6, TOP - 2, W + 12, 13, 0, r.beam2); box(c, -6, TOP - 2, W + 12, 9, 0, r.beam); box(c, -6, TOP - 2, W + 12, 2, 0, 'rgba(255,255,255,0.3)')
}
/** How far the water still has to go: a tick for every step, and a dotted line at Pi's nose. It stands at the front of the pool, where the water's edge is. */
export function ruler(c: Ctx, e: Eye, nose: number, lvl: number, t: number) {
  e.at(c, NEAR, () => {
    const x = 142
    for (let i = 1; i <= nose; i++) { const y = waterY(i, nose), last = i === nose; for (const [w, col] of [[last ? 5 : 4, '#ffffffcc'], [last ? 3 : 2.2, last ? '#ff4d6d' : i <= lvl ? '#1f8b9c' : '#8a5a35']] as const) line(c, w, col, () => { c.moveTo(x - (last ? 7 : 4), y); c.lineTo(x + 4, y) }) }
    c.save(); c.setLineDash([5, 6]); c.lineDashOffset = -t * 6; line(c, 4.4, '#ffffffbb', () => { c.moveTo(x + 9, NOSE_Y); c.lineTo(300, NOSE_Y) }); line(c, 2.6, '#ff4d6d', () => { c.moveTo(x + 9, NOSE_Y); c.lineTo(300, NOSE_Y) }); c.restore()
  })
}
/** Pi on a crate, looking up at the jugs. */
export function cellarPi(c: Ctx, e: Eye, o: { mood: Mood; look: P; shut: boolean; t: number; up: number; hop: number; x: number; y: number; ring: number; rot: number }) {
  if (o.ring < 1) { // The crate, a real box.
    const y = GROUND, a = PI_X - 25, b = PI_X + 25, T = y - CRATE
    c.save(); c.globalAlpha = 0.25; lying(c, e, PI_X, GROUND, 6, 36, 28, '#2a130d'); c.restore()
    quad(c, e, [[a, T, -18], [b, T, -18], [b, T, 16], [a, T, 16]], '#e0a06a'); quad(c, e, [[a, T, 16], [b, T, 16], [b, y, 16], [a, y, 16]], '#a9683a'); quad(c, e, [[a, T + 5, 16], [b, T + 5, 16], [b, T + 8, 16], [a, T + 8, 16]], '#7d4722')
    quad(c, e, e.x < a ? [[a, T, -18], [a, T, 16], [a, y, 16], [a, y, -18]] : [[b, T, -18], [b, T, 16], [b, y, 16], [b, y, -18]], '#8a5230')
  }
  c.save(); c.translate(o.x, o.y - o.hop); c.rotate(o.rot); c.scale(PI_S, PI_S)
  if (o.ring > 0) { c.save(); c.translate(0, -20); c.scale(o.ring, o.ring); line(c, 13, '#d64545', () => c.ellipse(0, 0, 36, 10, 0, Math.PI, 0)); c.restore() }
  drawPi(c, { mood: o.mood, look: { x: o.look.x, y: o.look.y, shut: o.shut }, t: o.t, up: o.up })
  if (o.ring > 0) { c.save(); c.translate(0, -20); c.scale(o.ring, o.ring); line(c, 14, '#d64545', () => c.ellipse(0, 1.5, 36, 10, 0, 0, Math.PI)); line(c, 12, '#ff6b6b', () => c.ellipse(0, 0, 36, 10, 0, 0, Math.PI)); c.setLineDash([11, 15]); line(c, 11, '#fff', () => c.ellipse(0, 0, 36, 10, 0, 0.1, Math.PI)); c.setLineDash([]); line(c, 2.4, '#ffffffaa', () => c.ellipse(0, -4, 34, 9, 0, 0.5, 1.6)); c.restore() }
  c.restore()
}
/** The cellar's water, a pool with depth. The back half goes behind Pi, the front half over its feet. */
export function flood(c: Ctx, e: Eye, y: number, chop: number, t: number, front: boolean) {
  if (y > GROUND) return
  const wave = (x: number, z: number) => y + Math.sin(x * 0.045 + z * 0.05 + t * 2.1) * (0.9 + chop * 0.9) + Math.sin(x * 0.11 - z * 0.03 - t * 3.1) * (0.4 + chop * 0.55)
  const row = (z: number) => Array.from({ length: 21 }, (_, i) => { const x = -10 + i * 19; return e.p(x, wave(x, z), z) })
  const crest = (z: number, w: number, a: number) => { c.globalAlpha = a; line(c, w, '#eafffd', () => path(c, row(z))) }
  c.save()
  if (!front) {
    const far = row(DEEP), mid = row(6), low = e.p(0, GROUND, DEEP).y
    c.globalAlpha = 0.55; poly(c, [...far, { x: W + 20, y: low + 60 }, { x: -20, y: low + 60 }]); c.fillStyle = '#2f9fa8'; c.fill()
    c.globalAlpha = 0.82; poly(c, [...far, ...[...mid].reverse()]); c.fillStyle = fade(c, 0, far[0].y, 0, mid[0].y, [[0, '#39b7bd'], [1, '#6fe0da']]); c.fill()
    crest(DEEP, 2, 0.7); crest(-58, 1.5, 0.45); crest(-26, 1.6, 0.5)
  } else {
    const mid = row(6), near = row(NEAR)
    c.globalAlpha = 0.62; poly(c, [...mid, ...[...near].reverse()]); c.fillStyle = '#86ece4'; c.fill()
    c.globalAlpha = 0.6; poly(c, [...near, { x: W + 20, y: TOP + UNDER + 4 }, { x: -20, y: TOP + UNDER + 4 }]); c.fillStyle = fade(c, 0, near[0].y, 0, TOP + UNDER, [[0, '#4fd0cf'], [1, '#1f8b9c']]); c.fill()
    crest(NEAR, 2.8, 0.95); crest(20, 1.4, 0.5)
  }
  c.restore()
}
export const BUCKET = { x: 76, y: TOP + 45, w: 60, h: 46 }
/** The bucket under the drain. Its number is how many more moves it can take. */
export function bucket(c: Ctx, f: number, left: number, swing: number, t: number) {
  const { x, y, w, h } = BUCKET, t2 = w / 2, b2 = w / 2 - 7, tin = (r: number) => fade(c, -r, 0, r, 0, [[0, '#8c94a8'], [0.28, '#f1f5ff'], [0.55, '#c3cbdc'], [1, '#7f879c']])
  c.save(); c.translate(x, TOP + 8); c.rotate(swing); c.translate(0, y - TOP - 8)
  line(c, 2.6, '#8a5a35', () => { c.moveTo(0, -36); c.lineTo(-t2, 0); c.moveTo(0, -36); c.lineTo(t2, 0) })
  const shape = () => { c.beginPath(); c.moveTo(-t2, 0); c.lineTo(-b2, h); c.ellipse(0, h, b2, 5, 0, Math.PI, 0, true); c.lineTo(t2, 0); c.ellipse(0, 0, t2, 6.5, 0, 0, Math.PI, true); c.closePath() }
  shape(); c.fillStyle = fade(c, -t2, 0, t2, 0, [[0, 'rgba(255,255,255,0.75)'], [0.4, 'rgba(255,255,255,0.4)'], [1, 'rgba(200,214,235,0.7)']]); c.fill()
  if (f > 0) { const ly = h * (1 - f), r = lerp(b2, t2, f); c.save(); shape(); c.clip(); c.fillStyle = fade(c, -t2, 0, t2, 0, [[0, WATER.deep], [0.28, '#8be4f8'], [0.6, WATER.body], [1, '#2386b4']]); c.globalAlpha = 0.94; c.fillRect(-t2, ly, w, h + 10); c.globalAlpha = 1; ball(c, 0, ly, r, 5.8, WATER.top); ball(c, -r * 0.3, ly - 1, r * 0.3, 1.6, '#fff'); c.restore() }
  c.strokeStyle = '#8c94a8'; c.lineWidth = 3; shape(); c.stroke()
  for (const k of [0.2, 0.82]) { const r = lerp(t2, b2, k); c.strokeStyle = tin(r); c.lineWidth = 4; c.beginPath(); c.ellipse(0, h * k, r, 5.6, 0, 0, Math.PI); c.stroke() }
  c.strokeStyle = tin(t2); c.lineWidth = 4.8; c.beginPath(); c.ellipse(0, 0, t2, 6.5, 0, 0, Math.PI); c.stroke()
  const full = left <= 0, s = full ? 1 + Math.sin(t * 9) * 0.05 : 1
  c.translate(0, h * 0.58); c.scale(s, s); box(c, -19, -13, 38, 28, 8, full ? '#c23a4e' : '#d99a00'); box(c, -19, -15, 38, 28, 8, full ? '#ff6b6b' : '#ffc83d'); box(c, -14, -13.5, 28, 2.6, 1.3, 'rgba(255,255,255,0.5)'); text(c, full ? 'FULL' : `${left}`, 0, 0, full ? 14 : 23, full ? '#fff' : INK)
  c.restore()
}
export function lantern(c: Ctx, e: Eye, swing: number, dark: boolean) {
  const p = e.p(118, TOP + 2, -40)
  c.save(); c.translate(p.x, p.y); c.scale(p.f, p.f); c.rotate(swing); line(c, 2.4, '#6a3f31', () => { c.moveTo(0, 0); c.lineTo(0, 18) })
  c.globalAlpha = dark ? 0.2 : 0.16; ball(c, 0, 30, 58, 52, '#ffd98a'); c.globalAlpha = dark ? 0.3 : 0.24; ball(c, 0, 30, 34, 31, '#ffd98a'); c.globalAlpha = 1; box(c, -8, 18, 16, 5, 2, '#6a3f31'); box(c, -7, 22, 14, 16, 3, '#ffe9a8'); box(c, -5, 23, 3, 13, 1.5, '#fffbe6'); ball(c, 0, 31, 3.6, 5.4, '#ff9f43'); box(c, -8, 37, 16, 4, 2, '#6a3f31'); c.restore()
}
