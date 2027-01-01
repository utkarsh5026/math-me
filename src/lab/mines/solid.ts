import type { Pen } from '../../components/buddies/body'
import { castPainter, loadModels, modelOf, putPicture } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, move, mul, put, turnX, type Finish, type Lens, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { Bits, type Eye } from '../../components/show/bits'
import { seeded } from '../../lib/rng'
import { BOARD, DigShow, VIEW, type Tile } from './show'
import bitsUrl from './minesBits.bin?url'

/**
 * Lab only: what the two Blender looks share. The board faces you dead on, so
 * every cell stays square and every number can be read, and only what comes off
 * it uses the depth. The eye can move with the phone's tilt: the plane the
 * numbers lie on stays where it is under your finger, and everything in front
 * of it and behind it slides.
 */
const FAR = 15, NEAR = 1, END = 60, WHITE = '#ffffff', INK = '#3b2857', FLAT: Finish = { shadow: false }
const CX = (VIEW.left + VIEW.right) / 2, CY = (VIEW.top + VIEW.low) / 2, HW = (VIEW.right - VIEW.left) / 2, HH = (VIEW.top - VIEW.low) / 2

/** A camera that looks through a window. What lies in the window (z 0) is always in the same place on the picture. */
export class Pane {
  vp: Mat = I; eye: V3 = [CX, CY, FAR]
  look(x: number, y: number, jx = 0, jy = 0) {
    const ex = CX + x, ey = CY + y, cx = CX + jx, cy = CY + jy, a = -(END + NEAR) / (END - NEAR), b = (-2 * END * NEAR) / (END - NEAR); this.eye = [ex, ey, FAR]
    // Clip x is ((x D - ex z) / (D - z) - cx) / HW times w, and w is D - z.
    this.vp = new Float32Array([FAR / HW, 0, 0, 0, 0, FAR / HH, 0, 0, (cx - ex) / HW, (cy - ey) / HH, a, -1, (-cx * FAR) / HW, (-cy * FAR) / HH, b - a * FAR, FAR])
  }
  see(p: V3) { const m = this.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return { x: ((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w) * 0.5 + 0.5, y: 0.5 - ((m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) * 0.5, f: FAR / w } }
}

const COLOURS = ['#000', '#1f86c2', '#138a66', '#d64545', '#5a3fd0', '#c8601f', '#c2457a', '#2a1f5c', '#6a6480']
/** Prints the numbers 1 to 8 on one picture: bright, and again faded for when they are done. */
export async function printNumbers() {
  await document.fonts?.load('700 90px Fredoka', '12345678').catch(() => [])
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = 512; if (!c) return
  c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 96px Fredoka, Nunito, ui-rounded, system-ui, sans-serif'
  for (let k = 0; k < 16; k++) { c.globalAlpha = k > 7 ? 0.5 : 1; c.fillStyle = COLOURS[(k % 8) + 1]; c.fillText(String((k % 8) + 1), (k % 4) * 128 + 64, Math.floor(k / 4) * 128 + 69) }
  putPicture('mineNums', cv)
}
export const loadBits = async (own: string) => { await Promise.all([loadModels(bitsUrl, true), loadModels(own, true), printNumbers()]) }

/** Which of the three ways a lid breaks, from where it is and nothing else. */
const breakOf = (i: number) => (i * 5 + (i >> 2)) % 3
const COUNT = [3, 3, 4], UP = turnX(Math.PI / 2)
const FALLBACK: readonly V3[] = [[-0.22, 0.2, 0.17], [0.2, 0.22, 0.17], [0.02, -0.22, 0.17], [0.25, -0.3, 0.17]]

export abstract class SolidShow extends DigShow implements BuddyShow {
  /** useBuddies hands the wish for less motion to `pi`. */
  readonly pi: { calm: boolean }
  protected readonly pane = new Pane(); protected readonly bits = new Bits(seeded(3))
  private readonly mids = new Map<string, V3>()
  /** Where the player looks from, -1 to 1 across and up. */
  private want: readonly [number, number] = [0, 0]; private at: [number, number] = [0, 0]
  /** The lid's model, and what its crumbs are made of. */
  protected abstract readonly lidName: string
  protected abstract readonly crumbCols: readonly string[]
  protected abstract readonly plate: string
  /** An open cell with no number: dug out and done with. */
  protected abstract readonly bare: string
  protected abstract world(P: Pen): void
  protected abstract mood(): Mood
  /** Where sweets are kept: the place of the n-th, and its turn. */
  protected abstract keep(n: number): { at: V3; rz: number; s: number }

  constructor(...a: ConstructorParameters<typeof DigShow>) { super(...a); const own = this; this.pi = { get calm() { return own.calm }, set calm(on) { own.calm = on; own.bits.calm = on } } }
  override get resting() { return super.resting && !this.bits.busy }
  /** Follows a phone's tilt or a mouse. */
  lean(x: number, y: number) { this.want = [clamp(x, -1, 1), clamp(y, -1, 1)] }
  protected override bang(q: Tile) { this.bits.shout('POP!', q.x, q.y + 0.9 * this.s, 0.9, 34, '#ffc83d', 0.9) }
  override update(dt: number) { super.update(dt); this.bits.update(this.clock.busy || this.bits.busy ? dt : 0); const k = 1 - Math.exp(-dt * 7); for (const i of [0, 1] as const) this.at[i] = this.calm ? 0 : lerp(this.at[i], this.want[i], k) }

  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const j = this.shake, t = this.now * 60; this.pane.look(this.at[0] * 2.6, this.at[1] * 1.8, j * Math.sin(t * 1.3) * 0.16, j * Math.cos(t * 1.7) * 0.12)
    this.solids(P); const W = c.canvas.width, H = c.canvas.height
    P.flush(this.pane as unknown as Lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
    const u = w / (2 * HW), eye: Eye = { p: (x, y, z = 0) => { const p = this.pane.see([x, y, z]); return { x: p.x * w, y: p.y * h, f: p.f * u } }, cos: 1 }
    this.bits.drawWords(c, eye, w, h)
  }
  /** Everything there is, each thing once. */
  solids(P: Pen) {
    this.world(P); const { s } = this
    for (const q of this.tiles) this.cell(P, q, put(I, q.x, q.y, 0, 0, 0, 0, s))
    for (const k of this.crumbs) P.draw('mCrumb', put(I, k.x, k.y, k.z, k.a, k.a * 0.7, 0, k.r * (1 - ease(clamp((k.t / k.life - 0.6) / 0.4, 0, 1)))), this.crumbCols[k.col % this.crumbCols.length], FLAT)
  }
  private mid(name: string, j: number) { let m = this.mids.get(name); if (!m) { m = modelOf(name)?.mid as V3 | undefined; if (!m) return FALLBACK[j]; this.mids.set(name, m) } return m }
  private cell(P: Pen, q: Tile, at: Mat) {
    const { lidName: L, now } = this, gone = this.gone(q), lid = this.lid(q), k = q.knock > 0 && now - q.knock < 0.5 && q.c.s === 'open' ? Math.sin(clamp((now - q.knock) / 0.3, 0, 1) * Math.PI) * 0.16 * Math.hypot(...q.knockBy) : 0
    // The floor of a cell: bare, or with its number on it.
    if (!lid || gone > 0) {
      const n = this.num(q), v = q.c.n ?? 0
      P.draw('mPlate', mul(put(at, 0, 0, -0.03 + k), UP), v ? this.plate : this.bare, { shine: 0, glow: 0.12 })
      if (n && v) { const f = (q.c.done ? 8 : 0) + v - 1; P.draw('mPlate', mul(put(at, 0, 0, 0.005 + k, 0, 0, 0, n * 0.8), UP), this.plate, { shine: 0, glow: 0.3, shadow: false, pic: { name: 'mineNums', size: 4.2 * this.s * n * 0.8, at: [((f % 4) + 0.5) / 4, (Math.floor(f / 4) + 0.5) / 4], top: true } }) }
      if (q.c.chord && n) P.draw('mRing', put(at, 0, 0, 0.035 + k), '#35c98f', { glow: 0.5 + (this.calm ? 0 : Math.sin(now * 5) * 0.25), shadow: false })
    }
    if (lid && lid.s > 0.02) {
      const m = put(at, lid.x, lid.y, lid.z, lid.rx, lid.ry, lid.rz, lid.s * (1 + lid.flat * 0.25), lid.s * (1 + lid.flat * 0.25), lid.s * (1 - lid.flat))
      P.draw(L, m, WHITE); this.trim(P, q, m)
    } else if (gone > 0 && gone < 1) {
      const v = breakOf(q.i), names = Array.from({ length: COUNT[v] }, (_, j) => `${L}${v}${j}`), mids = names.map((n, j) => this.mid(n, j))
      for (const p of this.pieces(q, mids)) if (p.s > 0.02) P.draw(names[p.j], mul(put(at, p.x, p.y, p.z, p.rx, p.ry, p.rz, p.s), move(-mids[p.j][0], -mids[p.j][1], -mids[p.j][2])), WHITE)
    }
    const f = this.flagOf(q)
    if (f) { const m = put(put(at, f.x - 0.1, -0.3, 0.3 + f.z), 0, 0, 0, -0.98, 0, 0, f.s * 1.22), o = put(m, 0, 0, 0, 0, f.lean, f.tip); P.draw('mPole', o, WHITE); P.draw(`mCloth${Math.floor(((f.flutter % 1) + 1) * 6) % 6}`, o, WHITE) }
    const b = this.bombOf(q)
    if (b) { if (q.c.s === 'boom' && q.popped) P.draw('mSplat', put(at, 0, 0, 0.01, 0, 0, q.i, this.splat(q)), WHITE); this.bomb(P, put(at, b.x, -0.05 * b.s, 0.34 * b.s + b.z + (q.c.s === 'mine' ? 0.32 : 0.02), -0.15, 0, 0, b.s), b.mood) }
    const w = this.sweetOf(q)
    if (w && w.s > 0.02) {
      const home = this.keep(w.n), e = ease(w.way), from: V3 = [q.x, q.y, 0.25 * this.s], p: V3 = [lerp(from[0], home.at[0], e), lerp(from[1], home.at[1], e) + Math.sin(w.way * Math.PI) * 1.1, lerp(from[2], home.at[2], e) + Math.sin(w.way * Math.PI) * 1.6]
      P.draw('mSweet', put(I, ...p, 0, w.spin * 0.3, w.spin + lerp(-0.35, home.rz, e) + w.way * (1 - w.way) * 8, w.s * lerp(this.s, home.s, e) * 1.1), ['#a98bff', '#ff8fb8', '#57cfa6', '#ffb347', '#6cc4ff'][w.n % 5], { shine: 0.9 })
    }
  }
  private splat(q: Tile) { const t = this.now - q.fuse; return this.calm ? 1 : t > 1 ? 1 : lerp(0.3, 1, ease(clamp((t - 0.45) / 0.16, 0, 1))) }
  /** What a look puts on a whole lid. It may go by where the lid is, and by nothing else. */
  protected trim(_P: Pen, _q: Tile, _m: Mat) {}
  /** The bomb's face, drawn on like everybody's. */
  private bomb(P: Pen, m: Mat, mood: 'wide' | 'dizzy' | 'sleep') {
    P.draw('mBomb', m, WHITE)
    for (const k of [-1, 1]) {
      const e = put(m, k * 0.13, -0.01, 0.3, 0.05, k * 0.38)
      if (mood === 'wide') { P.draw('orb', put(e, 0, 0, 0, 0, 0, 0, 0.088, 0.105, 0.04), WHITE, FLAT); P.draw('orb', put(e, 0, -0.01, 0.022, 0, 0, 0, 0.05, 0.06, 0.03), INK, FLAT); P.draw('bead', put(e, -0.016, 0.02, 0.055, 0, 0, 0, 0.018), WHITE, { glow: 1, shadow: false }) }
      else if (mood === 'dizzy') P.draw('swirl', put(e, 0, 0, 0.02, 0, 0, this.calm ? 0 : -this.now * 4 * k, 0.1), WHITE, { glow: 0.4, shadow: false })
      else P.draw('shut', put(e, 0, -0.01, 0.01, 0, 0, 0, 0.075, 0.08, 0.07), WHITE, { glow: 0.3, shadow: false })
      P.draw('egg', put(m, k * 0.235, -0.1, 0.235, 0, k * 0.7, 0, 0.05, 0.034, 0.012), '#ff9fc6', { shadow: false, glow: 0.3 })
    }
    const mouth = put(m, 0, -0.13, 0.325, 0.2)
    if (mood === 'wide') P.draw('egg', put(mouth, 0, 0, 0, 0, 0, 0, 0.036, 0.046, 0.02), '#ffb3cf', FLAT)
    else P.draw(mood === 'dizzy' ? 'wavy' : 'smile', put(mouth, 0, mood === 'dizzy' ? 0 : 0.03, 0.005, 0, 0, 0, 0.05), mood === 'dizzy' ? WHITE : '#ffb3cf', FLAT)
    if (mood === 'wide') { const f = put(m, 0.2, 0.5, 0.06), r = this.calm ? 0.1 : 0.09 + Math.abs(Math.sin(this.now * 31)) * 0.06; P.draw('glint', put(f, 0, 0, 0, 0, 0, this.now * 9, r * 2.4), '#ffd24a', { glow: 1, shadow: false }); P.draw('bead', put(f, 0, 0, 0.02, 0, 0, 0, r * 0.6), '#fffbe8', { glow: 1, shadow: false }) }
  }
  /** Where the middle of the watched cell is, or null. */
  protected watched(): readonly [number, number] | null { const q = this.tiles[this.eye]; return q ? [q.x, q.y] : null }
  /** How far down the picture the board ends. */
  protected readonly foot = BOARD.y - BOARD.half
}
