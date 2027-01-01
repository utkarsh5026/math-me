import { castPainter, loadModels, modelOf, putPicture } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'
import file from './minesGarden.bin?url'
import { BASKET, BOARD, HILL, MinesShow, VIEW, type Look, type Tile } from './minesShow'
import { Bits, type Eye } from './show/bits'
import { clamp, ease, lerp } from './show/clock'
import { copyTo, I, move, mul, put, rgb, turnX, type Finish, type Lens, type Mat, type Mood, type Painter, type Solid, type V3 } from './show/solid3d'
import { seeded } from '../lib/rng'

/**
 * Mines as a mole's garden, in 3D: a bed of turf early in the morning, its
 * models made in Blender (src/lab/blender/mines.py). What moves, and when, is
 * in minesShow.ts.
 *
 * The bed faces you dead on, so every cell stays square and every number can be
 * read, and only what comes off it uses the depth. The eye can move with the
 * phone's tilt: the plane the numbers lie on stays where it is under your
 * finger, and everything in front of it and behind it slides.
 */
export interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }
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
/** Fetched the first time somebody plays. */
export const loadGarden = async () => { await Promise.all([loadModels(file, true), printNumbers()]) }

/** Which of the three ways a lid breaks, from where it is and nothing else. */
const breakOf = (i: number) => (i * 5 + (i >> 2)) % 3
const COUNT = [3, 3, 4], UP = turnX(Math.PI / 2)
const FALLBACK: readonly V3[] = [[-0.22, 0.2, 0.17], [0.2, 0.22, 0.17], [0.02, -0.22, 0.17], [0.25, -0.3, 0.17]]

/** What an open cell is made of: paper under a number, soil where there is none; and what flies about when a sod goes. */
const PLATE = '#f7e3bf', SOIL = '#c08f63', CRUMBS = ['#8a5a3c', '#a87450', '#6e4630', '#8fcf5f', '#8a5a3c', '#b98a62']
/** The sun comes up low over the left of the garden. In the dark theme it is the last of the evening, with the lamp on. */
const DAWN: Mood = { sun: [1.12, 0.92, 0.6], sky: [0.5, 0.58, 0.6], floor: [0.34, 0.42, 0.26], top: rgb('#cfe9b0'), low: rgb('#a9d77c'), light: [-1.0, 0.55, 0.72] }
const EVE: Mood = { sun: [0.72, 0.42, 0.34], sky: [0.42, 0.4, 0.46], floor: [0.3, 0.28, 0.26], top: rgb('#6a7a4a'), low: rgb('#58703f'), light: [-1.0, 0.45, 0.62], lamps: [{ at: [3.1, -3.3, 1.8], colour: [1.0, 0.62, 0.26], reach: 6 }, { at: [-3.2, -3.2, 2.2], colour: [0.8, 0.5, 0.24], reach: 5 }] }

export class MinesGarden extends MinesShow implements BuddyShow {
  private readonly pane = new Pane(); private readonly bits = new Bits(seeded(3))
  private readonly mids = new Map<string, V3>()
  /** Where the player looks from, -1 to 1 across and up. */
  private want: readonly [number, number] = [0, 0]; private at: [number, number] = [0, 0]

  override get resting() { return super.resting && !this.bits.busy }
  /** Follows a phone's tilt or a mouse. */
  lean(x: number, y: number) { this.want = [clamp(x, -1, 1), clamp(y, -1, 1)] }
  protected override bang(q: Tile) { super.bang(q); this.bits.shout('POP!', q.x, q.y + 0.9 * this.s, 0.9, 34, '#ffc83d', 0.9) }
  override update(dt: number) { super.update(dt); this.bits.calm = this.calm; this.bits.update(this.clock.busy || this.bits.busy ? dt : 0); const k = 1 - Math.exp(-dt * 7); for (const i of [0, 1] as const) this.at[i] = this.calm ? 0 : lerp(this.at[i], this.want[i], k) }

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
    for (const k of this.crumbs) P.draw('mCrumb', put(I, k.x, k.y, k.z, k.a, k.a * 0.7, 0, k.r * (1 - ease(clamp((k.t / k.life - 0.6) / 0.4, 0, 1)))), CRUMBS[k.col % CRUMBS.length], FLAT)
  }
  private mid(name: string, j: number) { let m = this.mids.get(name); if (!m) { m = modelOf(name)?.mid as V3 | undefined; if (!m) return FALLBACK[j]; this.mids.set(name, m) } return m }
  private cell(P: Pen, q: Tile, at: Mat) {
    const L = 'mSod', { now } = this, gone = this.gone(q), lid = this.lid(q), k = q.knock > 0 && now - q.knock < 0.5 && q.c.s === 'open' ? Math.sin(clamp((now - q.knock) / 0.3, 0, 1) * Math.PI) * 0.16 * Math.hypot(...q.knockBy) : 0
    // The floor of a cell: bare, or with its number on it.
    if (!lid || gone > 0) {
      const n = this.num(q), v = q.c.n ?? 0
      P.draw('mPlate', mul(put(at, 0, 0, -0.03 + k), UP), v ? PLATE : SOIL, { shine: 0, glow: 0.12 })
      if (n && v) { const f = (q.c.done ? 8 : 0) + v - 1; P.draw('mPlate', mul(put(at, 0, 0, 0.005 + k, 0, 0, 0, n * 0.8), UP), PLATE, { shine: 0, glow: 0.3, shadow: false, pic: { name: 'mineNums', size: 4.2 * this.s * n * 0.8, at: [((f % 4) + 0.5) / 4, (Math.floor(f / 4) + 0.5) / 4], top: true } }) }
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
  private keep(n: number) { const a = n * 2.4, r = 0.11 * Math.sqrt(n) * 1.25; return { at: [BASKET[0] + Math.cos(a) * r * 1.2, BASKET[1] + 0.25 + Math.sin(a) * r * 0.8, BASKET[2] + 0.95 + (n % 4) * 0.1] as V3, rz: a, s: 0.78 } }
  private mood(): Mood { return this.dark ? EVE : DAWN }


  private world(P: Pen) {
    const T = this.calm ? 0 : this.now
    P.draw('mLawn', I)
    // The bed is as tall as its board: How to play has one that isn't square.
    const tall = (this.seen.h * this.s) / 2 + 0.22
    if (tall < 3.7) for (const k of [-1, 1]) { P.draw('mPlate', mul(put(I, 0, BOARD.y + (k * (tall + 3.92)) / 2, 0.02, 0, 0, 0, 10, 4.2 - tall, 1), UP), '#8ecb60', { shine: 0 }); for (const x of [-2.9, -1.1, 0.4, 2.3]) P.draw(x > 2 || x < -2 ? 'mDaisy' : 'mClover', put(I, x * k, BOARD.y + k * (tall + 0.55 + Math.abs(x) * 0.08), 0.1, 0.2, 0, x, 1.1), WHITE) }
    for (const k of [-1, 1]) { P.draw('mPlankV', put(I, k * 3.72, BOARD.y, 0.14, 0, 0, 0, 1, tall / 3.72, 1), WHITE); P.draw('mPlankH', put(I, 0, BOARD.y + k * tall, 0.18), WHITE) }
    // Flowers in the grass round the bed, nodding.
    FLOWERS.forEach(([x, y, r, kind], i) => { const b = put(I, x, y, 0.2, 0.25 + Math.sin(T * 1.3 + i) * 0.12, Math.sin(T * 1.1 + i * 2) * 0.14, i, r); P.draw(kind ? 'mClover' : 'mDaisy', b, kind === 2 ? '#ffffff' : WHITE) })
    P.draw('mStone0', put(I, 0.05, -4.75, 0.1, 0, 0, 0.3)); P.draw('mStone1', put(I, 0.35, -3.55, 0.08, 0, 0, 1.2, 0.8)); P.draw('mStone1', put(I, -0.5, -3.95, 0.05, 0, 0, 0.1, 0.55))
    // The basket, tipped towards you so you can see into it.
    const B = put(I, ...BASKET, 0.85, 0, 0, 1.18); P.draw('mBasket', B); P.draw('mHandle', put(B, 0, 0.6, -0.1, -0.5))
    P.draw('mCan', put(I, 3.25, -4.85, 0.5, 0.5, 0.5, -0.05, 0.92))
    const H = put(I, ...HILL, 0.75, 0, 0, 1.06); P.draw('mHill', H)
    const sink = (1 - this.up) * 1.25
    if (this.up > 0.04) this.pal(P, put(I, HILL[0], HILL[1] + 0.92 - sink * 0.66 + this.hop, HILL[2] + 0.72 - sink * 1.15, 0.08, this.gaze[0] * 0.3, this.calm ? 0 : Math.sin(T * 1.6) * 0.03 + (this.look === 'huh' ? 0.16 : 0), 0.95), this.look, true)
    // And under the lids: up with each sod, and straight back down.
    for (const q of this.tiles) { const u = this.digs(q); if (u >= 0.05) this.pal(P, put(I, q.x, q.y - 0.02, (-0.75 + u * 0.8) * this.s, -0.35, 0, 0, this.s * 0.62 * (0.7 + 0.3 * u)), 'dig', false) }
  }
  /** Grass on every sod, and a daisy on every fifth in an even pattern, so nobody takes one for a sign. */
  private trim(P: Pen, q: Tile, m: Mat) {
    P.draw('mBlades', put(m, 0, 0, 0, 0, 0, (q.i % 4) * (Math.PI / 2)), WHITE, { shadow: false })
    const x = q.i % this.seen.w, y = Math.floor(q.i / this.seen.w)
    if ((x + y * 2) % 5 === 1) P.draw('mDaisy', put(m, 0.2, 0.2, 0.35, this.calm ? 0 : Math.sin(this.now * 1.4 + q.i) * 0.13, 0, q.i, 0.95), WHITE)
  }
  /** The mole. `whole`: with its scarf, not only as much as shows through a cell. */
  private pal(P: Pen, m: Mat, look: Look, whole: boolean) {
    const T = this.calm ? 0 : this.now, t = this.since, talk = look === 'party' ? Math.sin(T * 12) * 0.1 : 0
    P.draw('mMole', m, WHITE)
    if (whole) P.draw('mScarf', put(m, 0, -0.42, 0, 0.1, 0, 0, 1.02, 1, 1))
    const sniff = this.calm ? 0 : Math.max(0, Math.sin(T * 1.9)) ** 8 * Math.sin(T * 40) * 0.02
    P.draw('mNose', put(m, 0, -0.03 + sniff, 0.655), WHITE)
    const G = put(m, 0, 0.13 - (look === 'huh' ? 0.05 : 0), 0.475, 0, 0, look === 'dizzy' ? 0.2 : 0)
    for (const k of [-1, 1]) {
      const e = put(G, k * 0.2, 0, -0.03), blink = !this.calm && T % 3.3 < 0.1
      if (look === 'dizzy') P.draw('swirl', put(e, 0, 0, 0.05, 0, 0, -T * 5 * k, 0.11), WHITE, FLAT)
      else if (look === 'party' || look === 'glad' || look === 'proud' || look === 'dig' || blink) P.draw('shut', put(e, 0, look === 'wait' ? -0.01 : 0.01, 0.05, 0, 0, look === 'wait' ? 0 : Math.PI, 0.1, 0.11, 0.09), INK, FLAT)
      else {
        const big = look === 'scared' ? 1.25 : 1, x = this.gaze[0] * 0.035, y = (this.gaze[1] - 0.3) * 0.04
        P.draw('orb', put(e, 0, 0, 0.0, 0, 0, 0, 0.13 * big, 0.14 * big, 0.06), WHITE, FLAT); P.draw('orb', put(e, x, y, 0.035, 0, 0, 0, 0.09, 0.1, 0.045), INK, FLAT)
        P.draw('bead', put(e, x - 0.03, y + 0.04, 0.075, 0, 0, 0, 0.034), WHITE, { glow: 1, shadow: false }); P.draw('bead', put(e, x + 0.032, y - 0.035, 0.078, 0, 0, 0, 0.016), WHITE, { glow: 1, shadow: false })
      }
      P.draw('blush', put(m, k * 0.4, -0.1, 0.33, 0, k * 0.85, 0, 0.11, 0.075, 0.012), '#ff8fb0', { shine: -1, glow: 0.7, shadow: false, alpha: 0.8 })
    }
    P.draw('mSpecs', put(G, 0, 0, 0.06), WHITE, FLAT)
    const M = put(m, 0, -0.235, 0.625, 0.3)
    if (look === 'scared') P.draw('egg', put(M, 0, 0, 0, 0, 0, 0, 0.045, 0.055, 0.02), '#8f3a5c', FLAT)
    else if (look === 'party' || look === 'proud' || look === 'dig' || look === 'glad') P.draw('laugh', put(M, 0, 0.03, 0, 0, 0, 0, 0.085 + talk * 0.1, 0.085 + talk * 0.15, 0.06), WHITE, FLAT)
    else P.draw(look === 'dizzy' ? 'wavy' : 'smile', put(M, 0, 0.035, 0, 0, 0, 0, 0.065), '#7c3d62', FLAT)
    // Paws: on the edge of its hill, up in the air, or holding up the sod.
    for (const k of [-1, 1]) {
      const up = look === 'dig' ? 1 : look === 'party' ? 0.75 + Math.sin(T * 14 + k) * 0.25 : look === 'huh' ? 0.5 : look === 'nod' ? (k > 0 ? 1 - ease(clamp(t / 0.5, 0, 1)) : 0) : 0
      P.draw('mPaw', put(m, k * lerp(0.52, look === 'dig' ? 0.42 : 0.66, up), lerp(-0.5, look === 'dig' ? 0.3 : 0.12, up), lerp(0.42, look === 'dig' ? 0.62 : 0.3, up), look === 'dig' ? 0.7 : 0, 0, k * lerp(0.1, -0.35, up), k * 1.05, 1.05, 1.05), WHITE)
    }
  }
}
/** Across, up, how big, and what: a daisy, a clover. */
const FLOWERS: readonly (readonly [number, number, number, 0 | 1 | 2])[] = [[-3.75, -3.2, 1.3, 0], [-3.4, -4.95, 1.1, 0], [-3.72, -4.4, 1.2, 1], [-0.95, -5.05, 1.2, 0], [-0.6, -3.2, 0.9, 1], [0.95, -3.15, 1.1, 0], [1.1, -5.05, 1.3, 1], [3.7, -3.2, 1.2, 0], [3.3, -3.35, 0.9, 1], [-1.2, -3.1, 0.9, 0], [2.5, -5.15, 1.0, 0], [0.55, -4.2, 0.9, 1]]
