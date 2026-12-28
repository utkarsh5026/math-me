import { ball, star, word, type Ctx } from '../components/chaserArt'
import { mul, type Dir, type Mat } from '../lib/roll'

/**
 * The parts of the show kit Roll needs (K2 to K5 in docs/feel/kit.md), with
 * nothing about Roll in them but the turn of a die: a clock of acts, a camera
 * over a table that can lean, a lit box, and the bits, rings and words that
 * fly about. They sit here while the lab is open and move to
 * src/components/show/ with the look that is picked.
 *
 * Space: x to the right, y towards you, z up, one unit to a square, measured
 * from the board's top left corner.
 */
export type Vec = readonly [number, number, number]
export type Pt = { x: number; y: number; f: number }

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const ease = (k: number) => k * k * (3 - 2 * k)
export const out = (k: number) => 1 - (1 - k) ** 3
export const on = (m: Mat, v: readonly number[]): Vec => [0, 1, 2].map(i => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) as unknown as Vec
export const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

/** Part of a roll: `deg` degrees over the leading bottom edge (90 is TURN[d]). */
export function partTurn(d: Dir, deg: number): Mat {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), t = { E: 1, W: -1, S: -1, N: 1 }[d] * Math.sin(a)
  return d === 'E' || d === 'W' ? [[c, 0, t], [0, 1, 0], [-t, 0, c]] : [[1, 0, 0], [0, c, -t], [0, t, c]]
}
/** A turn on the spot, seen from above. */
export const spinZ = (a: number): Mat => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]] }

// ---------- the clock (K2) ----------

interface Act { at: number; dur: number; run?: (k: number) => void; start?: () => void; on: boolean }

/** A scene is a list of acts. A move that is waiting makes the whole clock run faster, so nobody waits for a show. */
export class Clock {
  t = 0
  calm = false
  /** A move is waiting. */
  hurry = false
  shake = 0
  private now = 0
  private acts: Act[] = []
  private stop = 0
  private slow = 1
  private slowFor = 0

  get busy() { return this.acts.length > 0 }
  act(at: number, dur: number, run?: (k: number) => void, start?: () => void) { this.acts.push({ at: this.now + at, dur, run, start, on: false }) }
  at(at: number, go: () => void) { this.act(at, 0.001, undefined, go) }
  freeze(s: number) { if (!this.calm) this.stop = Math.max(this.stop, s) }
  slowdown(k: number, s: number) { if (!this.calm && !this.hurry) { this.slow = k; this.slowFor = s } }
  jolt(k: number) { if (!this.calm) this.shake = Math.min(1.2, Math.max(this.shake, k)) }
  clear() { this.acts = []; this.stop = 0; this.slow = 1; this.slowFor = 0 }

  /** Moves time on, runs what is due, and says how much the world moved. */
  tick(dt: number): number {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2.6)
    if (this.stop > 0) { this.stop -= dt * (this.hurry ? 4 : 1); return 0 }
    if (this.slowFor > 0) { this.slowFor -= dt; if (this.slowFor <= 0 || this.hurry) { this.slow = 1; this.slowFor = 0 } }
    const d = dt * (this.hurry ? 2.6 : 1) * this.slow
    this.now += d
    for (const a of this.acts.filter(x => x.at <= this.now).sort((x, y) => x.at - y.at)) {
      if (!this.acts.includes(a)) continue
      if (!a.on) { a.on = true; a.start?.() }
      const k = clamp((this.now - a.at) / a.dur + 1e-6, 0, 1)
      a.run?.(k)
      if (k >= 1) this.acts = this.acts.filter(x => x !== a)
      if (this.stop > 0) break
    }
    return d
  }
}

// ---------- the camera (K3) ----------

/** A camera in front of a table, leaning back by `tilt` (0 looks straight down). The table itself can lean, by `ax` (away from you) and `ay` (to the right). */
export class Cam {
  ax = 0
  ay = 0
  zoom = 1
  private S = 1
  private cx = 0
  private cy = 0
  private readonly D: number
  readonly sin: number
  readonly cos: number
  /** The way that is up on the screen, and the way to the camera. */
  readonly up: Vec
  readonly eye: Vec
  readonly n: number
  constructor(n: number, tilt: number, far = 2.3) {
    this.n = n; this.D = n * far; this.sin = Math.sin(tilt); this.cos = Math.cos(tilt)
    this.up = [0, -this.cos, this.sin]; this.eye = [0, this.D * this.sin, this.D * this.cos]
  }
  /** Fits these points of the scene into the canvas. */
  fit(w: number, h: number, pts: readonly Vec[]) {
    const { ax, ay, zoom } = this
    this.ax = this.ay = 0; this.zoom = 1; this.S = 1; this.cx = this.cy = 0
    const q = pts.map(v => this.p(...v)), x = Math.max(...q.map(p => Math.abs(p.x))), y0 = Math.min(...q.map(p => p.y)), y1 = Math.max(...q.map(p => p.y))
    this.S = Math.min((w * 0.5) / x, h / (y1 - y0)); this.cx = w / 2; this.cy = h / 2 - ((y0 + y1) / 2) * this.S
    this.ax = ax; this.ay = ay; this.zoom = zoom
  }
  /** A direction on the table, as the leaning table turns it. */
  turn(v: readonly number[]): Vec {
    const ca = Math.cos(this.ay), sa = Math.sin(this.ay), x = v[0] * ca + v[2] * sa, z = -v[0] * sa + v[2] * ca, cb = Math.cos(this.ax), sb = Math.sin(this.ax)
    return [x, v[1] * cb - z * sb, v[1] * sb + z * cb]
  }
  world(x: number, y: number, z: number): Vec { return this.turn([x - this.n / 2, y - this.n / 2, z]) }
  /** From space to the canvas; f is how many pixels one unit is there. */
  px(v: Vec): Pt {
    const f = (this.D / Math.max(0.5, this.D - (v[1] * this.sin + v[2] * this.cos))) * this.S * this.zoom
    return { x: this.cx + v[0] * f, y: this.cy + (v[1] * this.cos - v[2] * this.sin) * f, f }
  }
  p(x: number, y: number, z = 0) { return this.px(this.world(x, y, z)) }
  /** Whether a face at `at` pointing along `n` (both in space) can be seen. */
  sees(at: Vec, n: Vec) { return dot(n, [this.eye[0] - at[0], this.eye[1] - at[1], this.eye[2] - at[2]]) > 0 }
  /** The square under a point of the canvas, or -1. For a table at rest. */
  cellAt(px: number, py: number) {
    const z = this.S * this.zoom, u = (px - this.cx) / z, v = (py - this.cy) / z
    const Y = v / (this.cos + (v * this.sin) / this.D), X = u * (1 - (Y * this.sin) / this.D), x = Math.floor(X + this.n / 2), y = Math.floor(Y + this.n / 2)
    return x < 0 || y < 0 || x >= this.n || y >= this.n ? -1 : y * this.n + x
  }
}

// ---------- shapes on the table (K4) ----------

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
    if (!cam.sees(cam.world(...pts[0]), cam.turn(n))) continue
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
export { mul }

// ---------- bits, rings and words (K5) ----------

export type BitKind = 'chip' | 'puff' | 'star' | 'ring' | 'paper'
interface Bit { k: BitKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; r: number; col: string; a: number; va: number }
interface Word { s: string; x: number; y: number; z: number; t: number; life: number; px: number; col: string; rot: number }

export class Bits {
  calm = false
  private bits: Bit[] = []
  private words: Word[] = []
  private readonly dice: () => number
  constructor(dice: () => number) { this.dice = dice }
  clear() { this.words = [] }
  spray(k: BitKind, count: number, x: number, y: number, z: number, speed: number, cols: readonly string[], r = 0.06, life = 0.7, wide = 0) {
    if (this.calm) return
    for (let i = 0; i < count; i++) {
      const a = (i / count + this.dice() * 0.2) * Math.PI * 2, v = speed * (0.5 + this.dice() * 0.7)
      this.bits.push({ k, x: x + Math.cos(a) * wide, y: y + Math.sin(a) * wide, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: k === 'puff' ? 0.3 * this.dice() : speed * (0.7 + this.dice()), t: 0, life: life * (0.7 + this.dice() * 0.6), r: r * (0.7 + this.dice() * 0.7), col: cols[i % cols.length], a: a * 2, va: (this.dice() - 0.5) * 16 })
    }
    if (this.bits.length > 120) this.bits.splice(0, this.bits.length - 120)
  }
  ring(x: number, y: number, z: number, r: number, col: string, life = 0.4) { if (!this.calm) this.bits.push({ k: 'ring', x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life, r, col, a: 0, va: 0 }) }
  shout(s: string, x: number, y: number, z: number, px: number, col: string, life = 0.9) { this.words.push({ s, x, y, z, t: 0, life, px, col, rot: (this.dice() - 0.5) * 0.2 }) }
  update(d: number) {
    for (const b of this.bits) {
      b.t += d; if (b.k === 'ring') continue
      const drag = b.k === 'puff' ? 4 : b.k === 'paper' ? 2 : 0.6, g = b.k === 'puff' ? -0.5 : b.k === 'paper' ? 3.2 : 11
      b.vx -= b.vx * drag * d; b.vy -= b.vy * drag * d; b.vz -= g * d; b.x += b.vx * d; b.y += b.vy * d; b.z += b.vz * d; b.a += b.va * d
      if (b.z < 0 && b.k !== 'puff') { b.z = 0; b.vz *= -0.4; b.vx *= 0.6; b.vy *= 0.6 }
    }
    this.bits = this.bits.filter(b => b.t < b.life)
    for (const w of this.words) w.t += d
    this.words = this.words.filter(w => w.t < w.life)
  }
  draw(c: Ctx, cam: Cam) {
    for (const b of this.bits) {
      const p = cam.p(b.x, b.y, b.z), k = b.t / b.life, r = b.r * p.f
      c.save(); c.translate(p.x, p.y); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1
      if (b.k === 'ring') { const q = p.f * b.r * (0.4 + out(k) * 0.9); c.globalAlpha = 1 - k; c.strokeStyle = b.col; c.lineWidth = p.f * 0.09 * (1 - k); c.beginPath(); c.ellipse(0, 0, q, q * cam.cos, 0, 0, 7); c.stroke() }
      else if (b.k === 'puff') { c.globalAlpha *= 0.8; ball(c, 0, 0, r * (0.7 + k), r * (0.7 + k), b.col) }
      else if (b.k === 'star') { c.rotate(b.a); star(c, r, b.col) }
      else { c.rotate(b.a); if (b.k === 'paper') c.scale(1, Math.cos(b.a * 2)); c.fillStyle = b.col; c.fillRect(-r / 2, -r / 2, r, b.k === 'paper' ? r * 1.6 : r) }
      c.restore()
    }
  }
  drawWords(c: Ctx, cam: Cam, w: number, h: number) {
    for (const o of this.words) {
      const p = cam.p(o.x, o.y, o.z + o.t * 0.25), px = (o.px * w) / 360, k = o.t / o.life, half = o.s.length * px * 0.41
      const pop = this.calm ? 1 : o.t < 0.1 ? 0.3 + (o.t / 0.1) * 1.1 : o.t < 0.2 ? 1.4 - ((o.t - 0.1) / 0.1) * 0.4 : 1
      c.save(); c.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1; c.translate(clamp(p.x, Math.min(half, w / 2), Math.max(w - half, w / 2)), clamp(p.y, px * 0.8, h - px * 0.8)); c.rotate(o.rot); c.scale(pop, pop); word(c, o.s, px, o.col); c.restore()
    }
  }
}
