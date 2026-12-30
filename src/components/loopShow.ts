import { CROSS, crossings, rings, type Check } from '../lib/loop'
import { ball, line, type Ctx } from './chaserArt'
import { drawCandy, drawCross, drawDrop, drawRope, drawSweet, LIME, paper, PINK, R, RAINBOW, type Lump, type Trio } from './loopArt'
import { K, P, Rope, S, SHOOT } from './loopRope'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import type { Show } from './show/stage'
import { PALETTE } from './ui'

/**
 * The show for Loop: the rope, its sweets, and the scoop when it closes
 * (docs/feel/games-2-lift.md, Loop).
 *
 * The page asks the rules, then hands over the board as it now stands
 * (`sync`). The show stages what changed. It is given the numbers the player
 * sees and never the answer: what is boxed in is worked out from the player's
 * own closed rope.
 */
export type Tell =
  | { k: 'lay'; n: number } | { k: 'up' } | { k: 'cross' } | { k: 'met'; streak: number } | { k: 'over' }
  | { k: 'zip'; lap: number; dur: number } | { k: 'hit'; stars: number } | { k: 'thud'; stars: number } | { k: 'ring'; i: number } | { k: 'done'; stars: number }
  | { k: 'sour' } | { k: 'spit'; i: number }

export interface Opts { w: number; h: number; clues: readonly (number | null)[]; dark?: boolean; calm?: boolean; dice?: () => number; tell?: (t: Tell) => void }

/** Room round the board for things that fly, in board units: left and right, above, below. */
export const SIDE = 12, ABOVE = 76, BELOW = 14
const G = 1050
/** The raised piece of tray: how much bigger it gets, and how far it leans. */
const GROW = 0.085, TILT = -0.045
const PAPERS = RAINBOW.map(c => c[0])

interface Sweet { i: number; x: number; y: number; v: number; state: 'open' | 'met' | 'over'; z: number; vz: number; q: number; vq: number; puff: number; wob: number; spun: number }
/** A square of a closed loop: the sweet that was there, or an empty one, and the candy it turns into. */
interface Cell { i: number; x: number; y: number; v: number | null; ring: number; candy: boolean; show: number; z: number; vz: number; q: number; vq: number; turn: number; spin: number; landed: boolean; /** How far from its square the scoop has carried it. */ ox: number; oy: number }

export class LoopShow implements Show {
  readonly w: number
  readonly h: number
  readonly rope: Rope
  readonly clock = new Clock()
  private readonly o: Opts
  private readonly bits: Bits
  private readonly eye: Eye = { p: (x, y, z = 0) => ({ x: x * S, y: (y - z) * S, f: S }), cos: 1 }
  private readonly dice: () => number
  private p
  readonly sweets: Sweet[] = []
  private readonly crossed: Uint8Array
  private readonly crossAt: Float32Array
  private readonly dropQ: Float32Array
  private readonly dropV: Float32Array
  private was: { closed: boolean; deg: number[] } = { closed: false, deg: [] }
  private streak = 0
  private t = 0

  /** The closed rope, from the dot where it closed, and what's inside. */
  private loop: { beads: Int32Array; dirs: Int8Array; dots: Set<number>; inside: boolean[]; at: number } | null = null
  cells: Cell[] = []
  state: 'play' | 'sour' | 'won' = 'play'
  /** The whole ending has been shown. */
  over = false
  private lump: Lump | null = null
  private run = 0
  private lift = 0
  private warm = 0
  private squeeze = { k: 0, v: 0 }
  private readonly puffs: { d: number; at: number }[] = []
  private readonly drips: { x: number; y: number; tx: number; ty: number; t: number }[] = []
  private readonly splats: { x: number; y: number; t: number; r: number }[] = []
  /** Where the finger is, on the board, or null. */
  finger: { x: number; y: number } | null = null
  /** Where the keyboard is, if it's in use: on a gumdrop, with the rope in hand (`holds`) or a ✕ (`cross`). */
  cursor: { dot: number; holds: boolean; cross: boolean } | null = null

  constructor(o: Opts) {
    this.o = o; this.w = o.w; this.h = o.h; this.dice = o.dice ?? Math.random
    this.rope = new Rope(o.w, o.h); this.bits = new Bits(this.dice); this.p = paper(!!o.dark)
    this.crossAt = new Float32Array(this.rope.E); this.crossed = new Uint8Array(this.rope.E); this.dropQ = new Float32Array(this.rope.D); this.dropV = new Float32Array(this.rope.D)
    o.clues.forEach((v, i) => { if (v !== null) this.sweets.push({ i, x: P + (i % o.w) * S + S / 2, y: P + Math.floor(i / o.w) * S + S / 2, v, state: v === 0 ? 'met' : 'open', z: 0, vz: 0, q: 0, vq: 0, puff: 0, wob: 0, spun: 0 }) })
    this.setLook(!!o.dark, !!o.calm)
  }
  setLook(dark: boolean, calm: boolean) { this.p = paper(dark); this.setCalm(calm); this.settled = false; this.quiet = this.t + 0.1 }
  private get calm() { return this.clock.calm }
  private say(t: Tell) { if (!this.mute) this.o.tell?.(t) }
  get candies() { return this.cells.length }
  /** Nothing has moved since the last picture: only blinks, looks and wriggles do while you think, so most frames needn't be painted. */
  get resting() { return this.settled && this.pose() === this.painted }
  private settled = false
  private painted = ''
  /** What still changes on a quiet board. */
  private pose() {
    let out = `${this.finger ? `${Math.round(this.finger.x / 6)},${Math.round(this.finger.y / 6)}` : this.calm ? '' : Math.floor(this.t / 1.1)}|${this.cursor ? `${this.cursor.dot}${this.cursor.holds}${this.cursor.cross}` : ''}|`
    if (!this.calm) for (const s of this.sweets) if (this.blink(s.i)) out += `${s.i},`
    return out
  }
  /** Works out whether everything but the blinks has come to rest. */
  private settle() {
    const small = (v: number) => Math.abs(v) < 0.004, r = this.rope
    if (this.over && !this.calm || this.t < this.quiet || this.clock.busy || this.clock.shake > 0 || this.bits.busy || !r.still || this.puffs.length || this.drips.length || this.splats.length) return false
    for (let d = 0; d < r.D; d++) if (!small(this.dropQ[d]) || !small(this.dropV[d] / 20) || (r.deg[d] > 2 && !this.calm)) return false
    for (let e = 0; e < r.E; e++) if (r.on[e] && (r.grown[e] < 1 || (r.wriggle(e) !== 0 && r.dotsOf(e).some(d => r.deg[d] === 1)))) return false
    return this.sweets.every(s => s.z === 0 && s.vz <= 0 && small(s.q) && small(s.vq / 20) && s.wob === 0 && s.spun === 0)
  }
  private quiet = 0.5

  // ---------- the board changes ----------

  /** Lays out a board that is already part drawn, with no show about it. */
  begin(marks: ArrayLike<number>, from: ArrayLike<number> | undefined, info: Check) {
    const calm = this.calm
    this.mute = true; this.setCalm(true); this.sync(marks, from, info); this.setCalm(calm); this.mute = false
    this.dropV.fill(0); this.crossAt.fill(-9); this.streak = 0
    for (const s of this.sweets) { s.vz = s.vq = s.wob = s.spun = 0 }
  }
  private mute = false
  private setCalm(v: boolean) { this.clock.calm = this.bits.calm = this.rope.calm = v }

  /** The board as it now stands. `stars` is what a closed loop is worth right now. */
  sync(marks: ArrayLike<number>, from: ArrayLike<number> | undefined, info: Check, stars = 3) {
    const { laid, gone } = this.rope.set(marks, from), r = this.rope
    this.quiet = this.t + 0.6
    let crossed = 0, rubbed = 0
    for (let e = 0; e < r.E; e++) { const x = marks[e] === CROSS; if (x && !this.crossed[e]) { this.crossed[e] = 1; this.crossAt[e] = this.t; crossed++ } else if (!x && this.crossed[e]) { this.crossed[e] = 0; rubbed++ } }
    if (this.state !== 'play' && !info.closed) this.loosen()
    for (const e of [...laid, ...gone]) for (const d of r.dotsOf(e)) this.dropV[d] += laid.length > 8 ? 2 : 6
    if (laid.length === 1) { const e = laid[0], [a, z] = r.dotsOf(e), to = r.start[e] === a ? z : a; this.puffs.push({ d: to, at: this.t + SHOOT }) }
    if (laid.length) this.say({ k: 'lay', n: r.on.reduce((s, v) => s + v, 0) })
    else if (crossed) this.say({ k: 'cross' })
    else if (gone.length || rubbed) this.say({ k: 'up' })

    let met = 0, over = false
    for (const s of this.sweets) {
      const n = info.count[s.i], now = n === s.v ? 'met' : n > s.v ? 'over' : 'open'
      if (now === s.state) continue
      if (now === 'met') { met++; s.vz = 130; s.spun = 1; this.bits.spray('chip', 7, s.x / S, s.y / S, 0, 1.3, PAPERS, 0.07, 0.45, 0.2) }
      else if (now === 'over') { over = true; s.wob = 1 }
      s.vq += 5; s.state = now
    }
    const crowd = info.deg.some((x, i) => x > 2 && (this.was.deg[i] ?? 0) <= 2), shut = info.closed && !this.was.closed
    this.was = { closed: info.closed, deg: info.deg }
    if (shut && info.solved) { this.close(marks); this.win(stars); return }
    if (shut) { this.close(marks); this.turnSour(); this.streak = 0; return }
    if (over || crowd) { this.streak = 0; this.say({ k: 'over' }) }
    else if (met) { this.streak += met; this.say({ k: 'met', streak: this.streak }) }
  }

  /** The rope has closed: find the way round from where it closed, and what's inside. */
  private close(marks: ArrayLike<number>) {
    const { rope: r, w, h } = this
    let last = 0
    for (let e = 0; e < r.E; e++) if (r.on[e] && (!r.on[last] || r.born[e] > r.born[last])) last = e
    const [a, z] = r.dotsOf(last), at = r.start[last] === a ? z : a, beads = r.ring(at, last), dots = new Set<number>(), dirs = new Int8Array(r.E)
    for (let i = 0; i < beads.length; i += K) dots.add(beads[i])
    for (let i = 0; i < beads.length; i += K) { const from = beads[i], to = beads[(i + K) % beads.length]; for (let e = 0; e < r.E; e++) if (r.on[e]) { const [p, q] = r.dotsOf(e); if (p === from && q === to) dirs[e] = 1; else if (p === to && q === from) dirs[e] = -1 } }
    const inside = Array.from({ length: w * h }, (_, i) => crossings(w, h, marks, Math.floor(i / w), i % w).length % 2 === 1)
    this.loop = { beads, dirs, dots, inside, at }
    r.face((y, x) => y >= 0 && y < h && x >= 0 && x < w && inside[y * w + x])
  }
  /** The rope is open again: whatever the last closing was doing stops at once. */
  private loosen() {
    this.clock.clear(); this.state = 'play'; this.over = false; this.loop = null; this.cells = []; this.lump = null; this.rope.hug = 0; this.squeeze = { k: 0, v: 0 }; this.lift = 0; this.warm = 0
    this.rope.sour.fill(0)
    for (const s of this.sweets) s.puff = 0
  }
  /** A tap while the ending plays hurries it along. */
  hurry() { if (this.state === 'won' && !this.over) this.clock.hurry = true }

  // ---------- it closes, and every number is right ----------

  private win(stars: number) {
    const L = this.loop!, r = this.rope, c = this.clock, full = stars >= 3, N = L.beads.length, ring = rings(this.w, this.h, L.inside)
    this.state = 'won'; this.over = false
    this.cells = L.inside.flatMap((v, i) => (v ? [{ i, x: P + (i % this.w) * S + S / 2, y: P + Math.floor(i / this.w) * S + S / 2, v: this.o.clues[i], ring: ring[i], candy: false, show: this.o.clues[i] === null ? 0 : 1, z: 0, vz: 0, q: 0, vq: 0, turn: 0, spin: 0, landed: false, ox: 0, oy: 0 }] : []))
    const deep = Math.max(...this.cells.map(x => x.ring))
    const fill = (at: number) => { for (let q = 0; q <= deep; q++) c.at(at + q * 0.09, () => { this.say({ k: 'ring', i: q }); for (const x of this.cells) if (x.ring === q && !x.candy && x.v === null) this.pop(x) }); c.at(at + deep * 0.09 + 0.35, () => { this.over = true; this.clock.hurry = false; this.say({ k: 'done', stars }) }) }
    if (this.calm) {
      this.warm = 1; this.say({ k: 'zip', lap: 0, dur: 0.3 }); this.say({ k: 'hit', stars })
      c.at(0.25, () => { for (const x of this.cells) { x.candy = true; x.show = 1 } })
      fill(0.3); this.quiet = this.t + 1.5
      return
    }
    // It lies slack for a moment, then the pull runs all the way round. With full marks it runs round twice.
    const lap = clamp(0.3 + N / K * 0.01, 0.34, 0.62), laps = full ? [lap, lap * 0.6] : [lap]
    let at = SHOOT + 0.01
    c.act(at, 0.12, k => { this.squeeze.k = -2.4 * out(k) }); at += 0.12
    r.tight.fill(0)
    laps.forEach((dur, q) => {
      let seen = 0
      c.act(at, dur, k => {
        const to = Math.floor(k * N)
        for (; seen < to; seen++) { const i = L.beads[seen]; r.tight[i] = 1; r.tug(i, q ? 46 : 30); if (seen % K === 0) this.dropV[i] += 4 }
        this.lump = { beads: L.beads, at: k * N, fat: 2.4, long: 8 }
        this.run = q * 240 + k * 240
        this.warm = Math.max(this.warm, q ? 1 : k)
      }, () => { this.squeeze = { k: 3.2, v: 0 }; this.say({ k: 'zip', lap: q, dur }) })
      at += dur
    })
    const high = [0, 14, 26, 46][stars], up = (x: Cell, v: number, turns: number) => { x.vz = v * (1 + (this.dice() - 0.5) * 0.12); x.spin = (turns * Math.PI) / ((2 * x.vz) / G); x.landed = false }
    const v = Math.sqrt(2 * G * high)
    c.at(at, () => {
      this.lump = null; this.squeeze.v = 90; c.freeze(full ? 0.085 : 0.05); c.jolt([0, 0.15, 0.25, 0.45][stars]); this.say({ k: 'hit', stars })
      for (const i of L.beads) r.tug(i, 60)
      for (const d of L.dots) this.dropV[d] += 7
    })
    // The scoop: the whole piece of tray comes up, tips its sweets into the air and drops back under them.
    c.act(at + 0.02, 0.3, k => { this.lift = out(k) * (0.55 + stars * 0.15) })
    const tip = at + 0.32
    c.at(tip, () => { for (const x of this.cells) if (x.v !== null) { const [px, py] = this.carried(x.x, x.y); x.z = this.lift * 24; x.ox = px - x.x; x.oy = py - x.y + x.z; up(x, v * 1.25, full ? 3 : 1) } })
    let from = 0
    c.act(tip, 0.16, k => { this.lift = lerp(from, 0, k * k) }, () => { from = this.lift })
    c.at(tip + 0.16, () => {
      this.lift = 0; this.say({ k: 'thud', stars }); c.jolt([0, 0.3, 0.5, 0.8][stars]); this.squeeze.v = 70
      for (const i of L.beads) if (this.dice() < 0.25) this.bits.spray('puff', 1, r.hx[i] / S, r.hy[i] / S, 0, 0.7, [this.p.dark ? '#6b4a86' : '#ffd6e6'], 0.13, 0.45)
      for (const s of this.sweets) if (!L.inside[s.i]) { s.vz = 60 + stars * 30; s.vq += 3 }
      this.cheer(stars)
    })
    fill(tip + (2.5 * v) / G * 0.8)
  }
  /** Paper and a word. How much depends on how well the loop was closed. */
  private cheer(stars: number) {
    const x = this.cells.reduce((s, q) => s + q.x, 0) / this.cells.length / S, y = this.cells.reduce((s, q) => s + q.y, 0) / this.cells.length / S
    this.bits.spray('paper', [0, 0, 20, 64][stars], x, y, 0, stars >= 3 ? 3.4 : 2, PAPERS, 0.12, 1.5, 0.5)
    if (stars >= 3) this.bits.shout('Scoop!', x, y - 0.2, 0, 34, PALETTE.sun[0], 1)
  }
  private pop(x: Cell) { x.candy = true; x.show = Math.max(x.show, 0.01); x.vq += 7; if (this.calm) x.show = 1 }

  // ---------- it closes on a wrong count ----------

  private turnSour() {
    const L = this.loop!, r = this.rope, c = this.clock, N = L.beads.length
    this.state = 'sour'; this.say({ k: 'sour' })
    const cross = this.sweets.filter(s => s.state !== 'met')
    if (this.calm) { for (const i of L.beads) r.sour[i] = 1; for (const s of cross) s.puff = 0.9; c.at(1.4, () => { for (const s of cross) s.puff = 0 }); this.quiet = this.t + 1.8; return }
    r.tight.fill(1)
    const x = r.hx[L.at] / S, y = r.hy[L.at] / S
    c.act(SHOOT, 0.1, k => { this.squeeze.k = 4 * out(k) })
    // Sour runs out from where it closed, both ways, and meets on the far side.
    let seen = 0
    c.act(SHOOT + 0.14, 0.42, k => {
      const to = Math.round((ease(k) * N) / 2)
      for (; seen <= to; seen++) for (const i of [L.beads[seen % N], L.beads[(N - seen) % N]]) { r.sour[i] = 1; r.tug(i, seen % 2 ? 30 : -30); if (seen % K === 0) this.dropV[i] += 4 }
      this.squeeze.k = 4 * (1 - k)
    }, () => { this.bits.shout('Sour!', x, y - 0.25, 0, 26, LIME[0], 0.9); this.bits.spray('chip', 9, x, y, 0, 1.5, LIME, 0.09, 0.5) })
    c.at(SHOOT + 0.56, () => { c.jolt(0.25) })
    const gap = Math.min(0.09, 0.6 / Math.max(1, cross.length))
    cross.forEach((s, i) => {
      const at = SHOOT + 0.5 + i * gap
      c.act(at, 0.2, k => { s.puff = out(k) })
      c.at(at + 0.24, () => {
        const a = this.dice() * Math.PI * 2, far = 20 + this.dice() * 8
        this.drips.push({ x: s.x, y: s.y + 6, tx: s.x + Math.cos(a) * far, ty: s.y + Math.sin(a) * far, t: 0 }); s.vq -= 6; s.vz = 50; this.say({ k: 'spit', i })
      })
      c.act(at + 0.24, 0.12, k => { s.puff = 1 - k })
    })
  }

  // ---------- time ----------

  /** A tap on a candy after the ending. */
  tap(r: number, c: number) { const x = this.cells.find(q => q.i === r * this.w + c); if (!x || !this.over) return; x.vz = 170; x.vq += 5 }

  update(dt: number) {
    const d = this.clock.tick(dt), r = this.rope
    this.t += dt
    if (d <= 0) { this.settled = false; return }
    r.hug = this.squeeze.k
    r.update(d); this.bits.update(d)
    if (this.state !== 'play' && !this.lump) { const q = this.squeeze, rest = this.state === 'won' ? 1.6 : 0; if (this.state === 'won') { q.v += (-(q.k - rest) * 420 - q.v * 13) * d; q.k += q.v * d } }
    for (let i = 0; i < r.D; i++) { const q = this.dropQ[i]; this.dropV[i] += (-q * 480 - this.dropV[i] * 14) * d; this.dropQ[i] = clamp(q + this.dropV[i] * d, -0.4, 0.45) }
    const wobble = (s: { q: number; vq: number }) => { s.vq += (-s.q * 460 - s.vq * 13) * d; s.q = clamp(s.q + s.vq * d, -0.4, 0.4) }
    const fall = (s: { z: number; vz: number; vq: number }) => {
      if (s.z <= 0 && s.vz <= 0) return false
      s.vz -= G * d; s.z += s.vz * d
      if (s.z > 0) return false
      s.z = 0; s.vq += Math.min(6, -s.vz * 0.02); s.vz = s.vz < -120 ? -s.vz * 0.28 : 0
      return true
    }
    if (this.calm) for (const s of [...this.sweets, ...this.cells]) { s.z = s.vz = s.q = s.vq = 0 }
    else {
      for (const s of this.sweets) { fall(s); wobble(s); s.wob = Math.max(0, s.wob - d * 2.4); s.spun = Math.max(0, s.spun - d * 2.4) }
      for (const x of this.cells) {
        if (x.show > 0 && x.show < 1) x.show = Math.min(1, x.show + d * 7)
        x.turn += x.spin * d; if (x.z > 0) { const q = Math.exp(-d * 7); x.ox *= q; x.oy *= q } else x.ox = x.oy = 0
        if (fall(x) && !x.landed) { x.landed = true; x.spin = x.turn = 0; if (!x.candy && x.v !== null) this.pop(x); this.dust(x.x, x.y) }
        wobble(x)
      }
      // The candies keep busy: every few seconds a hop runs through them.
      if (this.over) { const k = this.t % 4.2; for (const x of this.cells) { const at = ((x.i % this.w) + Math.floor(x.i / this.w)) * 0.07; if (x.z === 0 && k >= at && k - d < at) x.vz = 95 } }
    }
    for (; this.puffs.length && this.puffs[0].at <= this.t;) { const { d: to } = this.puffs.shift()!; this.bits.spray('chip', 5, r.hx[to] / S, r.hy[to] / S, 0, 0.9, PAPERS, 0.07, 0.4) }
    for (const q of this.drips) q.t += d / 0.3
    for (const q of this.drips) if (q.t >= 1) this.splats.push({ x: q.tx, y: q.ty, t: 0, r: 4 + this.dice() * 2 })
    this.drips.splice(0, this.drips.length, ...this.drips.filter(q => q.t < 1))
    for (const q of this.splats) q.t += d
    this.splats.splice(0, this.splats.length, ...this.splats.filter(q => q.t < 1.6))
    this.settled = this.settle()
  }
  private dust(x: number, y: number) { this.bits.spray('chip', 4, x / S, y / S + 0.15, 0, 0.8, PAPERS, 0.06, 0.35, 0.15) }

  // ---------- drawing ----------

  /** Everybody blinks at their own time. */
  private blink(n: number) { return !this.calm && (this.t + n * 0.77) % 3.7 < 0.13 }
  /** Where a face looks: at the finger, or else about. It never depends on the board. */
  private gaze(x: number, y: number, n: number): [number, number] {
    if (this.calm) return [0, 0]
    if (this.finger) { const dx = this.finger.x - x, dy = this.finger.y - y, m = Math.max(24, Math.hypot(dx, dy)); return [dx / m, dy / m] }
    const a = [[0, 0], [1, 0], [0, 0], [-1, 0], [0, 0], [0, -1], [0, 0], [0, 1]][Math.floor(this.t / 1.1 + n * 3) % 8]
    return [a[0], a[1]]
  }

  /** Draws the board and `SIDE`, `ABOVE` and `BELOW` round it. */
  draw(c: Ctx, w: number, h: number) {
    this.painted = this.pose()
    const VW = this.w * S + 2 * P, VH = this.h * S + 2 * P, k = w / (VW + 2 * SIDE)
    c.clearRect(0, 0, w, h); c.save(); c.scale(k, k); c.translate(SIDE, ABOVE)
    const j = this.clock.shake ** 2 * 7
    c.translate(Math.sin(this.t * 71) * j, Math.cos(this.t * 83) * j)
    this.scene(c)
    this.bits.draw(c, this.eye)
    this.bits.drawWords(c, this.eye, VW, VH, -ABOVE)
    c.restore()
  }
  private scene(c: Ctx) {
    const r = this.rope, L = this.state === 'won' ? this.loop : null, won = !!L
    for (const q of this.splats) { c.save(); c.globalAlpha = Math.min(1, (1.6 - q.t) * 2); ball(c, q.x, q.y, q.r, q.r * 0.8, LIME[1]); ball(c, q.x - 0.6, q.y - 1, q.r * 0.8, q.r * 0.6, LIME[0]); for (const a of [0.4, 2.2, 4.1]) ball(c, q.x + Math.cos(a) * q.r * 1.5, q.y + Math.sin(a) * q.r * 1.3, 1.3, 1.1, LIME[1]); c.restore() }
    for (let e = 0; e < r.E; e++) if (this.crossed[e]) { const [a, z] = r.dotsOf(e), q = this.calm ? 1 : Math.min(1, (this.t - this.crossAt[e]) / 0.14); drawCross(c, (r.hx[a] + r.hx[z]) / 2, (r.hy[a] + r.hy[z]) / 2, q < 1 ? q * (1.7 - 0.7 * q) : 1, this.p.cross) }
    const lone = (d: number) => !L || !L.dots.has(d)
    if (won) for (let d = 0; d < r.D; d++) if (lone(d)) this.drop(c, d)
    if (won) for (const s of this.sweets) if (!L.inside[s.i]) this.sweet(c, s)
    c.save()
    if (L) this.mat(c, L)
    drawRope(c, r, this.lump ? [this.lump] : [], this.run, L?.dirs)
    for (let d = 0; d < r.D; d++) if (!won || !lone(d)) this.drop(c, d)
    c.restore()
    if (!won) for (const s of this.sweets) this.sweet(c, s)
    if (this.cursor && !won) { const q = this.cursor; line(c, 3.5, q.holds ? PINK[1] : q.cross ? PALETTE.lilac[1] : PALETTE.violet[0], () => c.ellipse(r.x[q.dot], r.y[q.dot], q.holds ? 11 : 13, q.holds ? 11 : 13, 0, 0, Math.PI * 2)) }
    for (const x of [...this.cells].sort((a, b) => a.z - b.z)) this.cell(c, x)
    for (const q of this.drips) { const x = lerp(q.x, q.tx, q.t), y = lerp(q.y, q.ty, q.t) - Math.sin(q.t * Math.PI) * 13; ball(c, x, y + 1.4, 3.4, 3.4, LIME[1]); ball(c, x, y, 3.2, 3.2, LIME[0]) }
  }
  /** The piece of tray inside the loop. In the scoop it comes right off the board, with its shadow left behind. */
  private mat(c: Ctx, L: NonNullable<LoopShow['loop']>) {
    const r = this.rope, z = this.lift
    const shape = (dx: number, dy: number, col: string) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < L.beads.length; i++) { const b = L.beads[i]; c[i ? 'lineTo' : 'moveTo'](r.x[b] + dx, r.y[b] + dy) } c.closePath(); c.fill() }
    if (z > 0.001) {
      shape(z * 5, 9 + z * 15, this.p.dark ? 'rgba(0,0,0,.45)' : 'rgba(92,15,48,.2)')
      const [x, y] = this.middle(); c.translate(x, y - z * 24); c.rotate(z * TILT); c.scale(1 + z * GROW, 1 + z * GROW); c.translate(-x, -y)
      for (let q = 5; q > 0; q--) shape(0, q * z * 3.6, this.p.trayEdge)
      shape(0, 0, this.p.trayTop)
    }
    c.save(); c.globalAlpha = this.warm; shape(0, 0, this.p.dark ? 'rgba(255,143,184,.13)' : 'rgba(255,143,184,.16)'); c.restore()
  }
  /** Where a point of the raised piece is: it grows as it comes towards you, and leans a little. */
  private carried(x: number, y: number): [number, number] {
    const z = this.lift, [mx, my] = this.middle(), a = z * TILT, dx = (x - mx) * (1 + z * GROW), dy = (y - my) * (1 + z * GROW)
    return [mx + dx * Math.cos(a) - dy * Math.sin(a), my + dx * Math.sin(a) + dy * Math.cos(a) - z * 24]
  }
  private middle(): [number, number] { let x = 0, y = 0; for (const q of this.cells) { x += q.x; y += q.y } const n = this.cells.length || 1; return [x / n, y / n] }

  private drop(c: Ctx, d: number) {
    const r = this.rope, deg = r.deg[d], bad = deg > 2, col: Trio = bad ? PALETTE.coral : !deg ? this.p.drop : r.sour[d] > 0.5 ? LIME : PINK
    let rock = 0
    if (deg === 1) for (let e = 0; e < r.E; e++) if (r.on[e] && (r.dotsOf(e)[0] === d || r.dotsOf(e)[1] === d)) rock = r.wriggle(e) * 0.3
    drawDrop(c, r.x[d], r.y[d], col, this.dropQ[d] + (bad && !this.calm ? Math.sin(this.t * 10) * 0.14 : 0), rock)
  }
  private shade(c: Ctx, x: number, y: number, z: number) { if (z > 1) { const k = 1 / (1 + z / 40); ball(c, x, y + 5, R * (0.6 + 0.4 * k), R * 0.7 * (0.6 + 0.4 * k), this.p.dark ? `rgba(0,0,0,${0.4 * k + 0.08})` : `rgba(92,15,48,${0.18 * k + 0.05})`) } }
  private sweet(c: Ctx, s: Sweet) {
    this.shade(c, s.x, s.y, s.z)
    c.save(); c.translate(s.x + (this.calm ? 0 : Math.sin(s.wob * 26) * s.wob * 5), s.y - 1.5 - s.z); c.rotate(Math.sin(s.spun * 12) * s.spun * 0.16); c.scale((1 + s.q) * (1 + s.z / 160), (1 - s.q) * (1 + s.z / 160))
    drawSweet(c, this.p, s.v, s.state, { puff: s.puff, shut: this.blink(s.i), lx: this.gaze(s.x, s.y, s.i)[0] }); c.restore()
  }
  private cell(c: Ctx, x: Cell) {
    if (x.show <= 0) return
    this.shade(c, x.x, x.y, x.z)
    const held = x.z === 0 && this.lift > 0, [px, py] = held ? this.carried(x.x, x.y) : [x.x + x.ox, x.y + x.oy], s = (1 + x.z / 130) * (x.show < 1 ? x.show * (1.8 - 0.8 * x.show) : 1), flip = Math.cos(x.turn), candy = x.candy || flip < 0
    c.save(); c.translate(px, py - 1.5 - x.z); if (held) { c.rotate(this.lift * TILT); c.scale(1 + this.lift * GROW, 1 + this.lift * GROW) } c.scale((1 + x.q) * s * Math.max(0.12, Math.abs(flip)), (1 - x.q) * s)
    const [lx, ly] = this.lump ? this.toLump(x) : this.gaze(x.x, x.y, x.i)
    if (candy) drawCandy(c, RAINBOW[(Math.floor(x.i / this.w) + (x.i % this.w) * 2) % RAINBOW.length], x.i * 5 + 2, x.z > 14 ? 'wow' : this.over && (this.t * 0.4 + x.i * 0.37) % 1 < 0.5 ? 'calm' : 'glad', { lx, ly, shut: this.blink(x.i) })
    else drawSweet(c, this.p, x.v!, 'met', { puff: 0, shut: this.blink(x.i), lx })
    c.restore()
  }
  /** While the pull runs round, everybody inside watches it. */
  private toLump(x: Cell): [number, number] { const l = this.lump!, b = l.beads[Math.min(l.beads.length - 1, Math.floor(l.at))], dx = this.rope.x[b] - x.x, dy = this.rope.y[b] - x.y, m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m] }
}

