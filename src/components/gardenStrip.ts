import type { Cue } from '../lib/drillSound'
import { comboMult } from '../lib/game'
import type { Op } from '../lib/problems'
import { ball, line, type Ctx, type Mood } from './chaserArt'
import { butterfly, can, ladybird, plant, pot, POT_H, stemAt, strawHat, tallAt } from './gardenArt'
import { orbit, rays } from './runArt'
import { GRAVITY, paintRunner, rand, RISE, Runner, TRIP, type Look, type MakeScene, type Scene } from './runStrip'
import { Bits, type Eye } from './show/bits'
import { clamp } from './show/clock'

/**
 * Adaptive's strip: a garden with a plant for every operation you picked. Pi
 * jumps to the plant whose question is up, and a right answer waters it.
 *
 * A plant is as tall as the best level it has had since the run began, so a
 * miss never harms one. The level itself does go down after a miss, and that
 * is shown too: by the ladybird, which sits on the stem at your level now.
 */

/** What the page knows. The strip only reads it, and never works a level out for itself. */
export interface Garden { ops: readonly Op[]; level(op: Op): number; /** The operation on the card. */ asking(): Op | null }
export interface Plant {
  op: Op
  /** The level now, and the highest since the run began. */
  level: number; best: number
  /** What is on show, on its way there: the plant's level, and the ladybird's. */
  tall: number; bug: number
  /** A wobble in height, in pixels, on a spring. */
  wob: number; wobV: number
  /** Leaning towards Pi. */
  lean: number
  joy: number; worry: number
  /** Seconds since it reached a new whole level, or -1. */
  badge: number
}

const FLOOR = 90, SIZE = 0.31, U = 34
/** Pi stands this far left of the pot it's looking after. */
const BESIDE = 27
const HANG = [0.36, 0.42, 0.5, 0.56] as const
/** The highest its feet go, so that its hat stays in the picture. */
const CEILING = 48
/** How long the water flies. */
const POUR = 0.15
const FLIES = ['#ffa76b', '#c9b8ff', '#ff8fb8', '#ffe08a', '#8fe0ff', '#b8f28c'] as const

export class GardenStrip implements Scene {
  dark: boolean
  calm: boolean
  t = 0
  run = 0
  trip = 0
  readonly plants: Plant[]
  /** The plant Pi is at or on its way to. */
  at = 0
  /** Where Pi is, counted in plants, and how high. */
  u = 0
  z = 0
  air = 0
  /** Whole levels won since the run began: a butterfly for each. */
  won = 0
  readonly pi = new Runner()
  private readonly g: Garden
  private readonly bits: Bits
  private vu = 0
  private vz = 0
  private water: { to: number; from: number; z: number; t: number; big: number }[] = []
  private pouring = 0
  private dance = 0
  private sun = 0
  private shake = 0
  private left = 0
  private dirty = true
  /** How the last frame was laid out. */
  private cell = 88
  private x0 = 60

  private readonly say: (c: Cue) => void

  constructor(g: Garden, l: Look, dice: () => number = Math.random) {
    this.g = g; this.say = l.say ?? (() => {}); this.dark = l.dark; this.calm = l.calm; this.bits = new Bits(dice); this.bits.calm = l.calm
    this.plants = g.ops.map(op => { const v = g.level(op); return { op, level: v, best: v, tall: v, bug: v, wob: 0, wobV: 0, lean: 0, joy: 0, worry: 0, badge: -1 } })
    this.at = this.u = this.asked()
  }
  private asked() { const op = this.g.asking(), i = op ? this.g.ops.indexOf(op) : -1; return i < 0 ? this.at : i }
  private get heat() { return comboMult(this.run) }

  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.u = this.at; this.z = this.vz = this.vu = this.air = this.trip = this.shake = 0; this.water = []; this.pi.still('stand'); for (const p of this.plants) { p.tall = p.best; p.bug = p.level; p.wob = p.wobV = p.lean = 0 } }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }

  // ---------- what happened ----------
  leap(combo: number) {
    const m = comboMult(combo) - 1, i = this.asked(), p = this.plants[i]
    this.run = combo; this.dirty = true
    if (this.trip > 0) this.pi.upright()
    this.trip = 0
    if (!p) return
    const was = p.best
    p.level = this.g.level(p.op); p.best = Math.max(was, p.level)
    if (Math.floor(p.best) > Math.floor(was)) { p.badge = 0; this.won++ }
    if (this.calm) { p.tall = p.best; p.bug = p.level; p.joy = 0.8; this.say('land'); if (p.badge === 0) this.say('level'); return }
    this.water.push({ to: i, from: this.u, z: this.z, t: 0, big: m }); this.pouring = 0.22
    if (m === 3) { this.dance = 1; this.sun = 1 }
    this.throwTo(this.at, m)
  }
  stumble() {
    const p = this.plants[this.asked()]
    this.run = 0; this.trip = TRIP; this.dirty = true; this.dance = 0
    if (!p) return
    p.level = this.g.level(p.op); p.worry = 1.3; p.joy = 0
    if (this.calm) { p.bug = p.level; this.say('thud'); return }
    this.shake = 0.7; this.pi.upright(); this.pi.kick(-6)
    // In the air it drops, but still comes down where it was going.
    if (this.air > 0) { this.air = Math.max(0.12, Math.sqrt((2 * this.z) / GRAVITY)); this.vu = (this.at - this.u) / this.air; this.vz = -this.z / this.air + (GRAVITY * this.air) / 2 }
    // The can goes up and comes down on its head.
    this.bits.spray('chip', 12, this.X(this.u) / U, 0, 0.7, 2.4, ['#8fe0ff', '#6fd3ff', '#ffffff'], 0.12, 0.6)
  }
  heart(_n: number) {}
  level(_n: number) {}
  ghost(_gap: number) {}

  /** Off to plant i from wherever Pi is. */
  private throwTo(i: number, m: number) {
    let secs = HANG[m] * (i === this.at && this.air <= 0 ? 0.85 : 1)
    const up = () => -this.z / secs + (GRAVITY * secs) / 2
    // Thrown again in mid-air it could leave the strip, so that throw is a shorter one.
    while (up() > 0 && this.z + up() ** 2 / (2 * GRAVITY) > CEILING) secs *= 0.92
    this.at = i; this.air = secs; this.vu = (i - this.u) / secs; this.vz = up()
    this.pi.flip(Math.max(0, m - 1), secs * 0.94)
  }

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.trip <= 0 && this.asked() === this.at && this.u === this.at && this.plants.every(p => p.joy <= 0 && p.worry <= 0 && p.badge < 0) }
  update(dt: number) { for (this.left += dt; this.left >= 1 / 60 - 1e-9; this.left -= 1 / 60) this.step(1 / 60) }

  private step(d: number) {
    if (this.trip > 0 && (this.trip = Math.max(0, this.trip - d)) === 0) this.dirty = true
    for (const p of this.plants) {
      const was = p.joy + p.worry + p.badge
      p.joy = Math.max(0, p.joy - d); p.worry = Math.max(0, p.worry - d)
      if (p.badge >= 0 && (p.badge += d) > 1.5) p.badge = -1
      if (was > 0 && p.joy + p.worry + p.badge <= 0) this.dirty = true
    }
    const to = this.asked()
    if (this.calm) {
      if (to !== this.at) { this.at = to; this.dirty = true }
      const by = d * 4 * Math.max(1, Math.abs(this.at - this.u)); this.u = Math.abs(this.at - this.u) <= by ? this.at : this.u + Math.sign(this.at - this.u) * by
      this.pi.still(this.trip > 0 ? 'sit' : 'stand'); return
    }
    this.t += d; this.shake = Math.max(0, this.shake - d * 3.5); this.pouring = Math.max(0, this.pouring - d); this.dance = Math.max(0, this.dance - d * 0.6); this.sun = Math.max(0, this.sun - d * 0.8); this.bits.update(d)
    if (to !== this.at) {
      const p = this.plants[to]
      if (this.air <= 0) this.dust(4)
      this.throwTo(to, this.heat - 1); p.wobV -= 25
    }
    if (this.air > 0) {
      this.air -= d; this.u += this.vu * d; this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.air <= 1e-9) { this.air = this.z = this.vz = this.vu = 0; this.u = this.at; this.say(this.trip > 0 ? 'thud' : 'land'); this.pi.upright(); this.pi.kick(-6 - this.heat); this.dust(3 + this.heat); this.plants[this.at].wobV -= 30 }
    }
    const m = this.heat, down = this.trip > 0
    this.pi.step(d, this.air > 0 ? (down ? 'flail' : m === 1 ? 'leap' : m === 2 ? 'star' : 'tuck') : down ? (this.trip > RISE ? 'sit' : 'star') : 'stand', this.t * 11, 0, this.vz)
    if (this.air <= 0 && !down && this.t % (m > 1 ? 0.6 : 1.5) < d) this.pi.kick(m > 1 ? 2.2 : 1.2)
    for (const w of this.water) if ((w.t += d) >= POUR) this.drink(w.to, w.big)
    this.water = this.water.filter(w => w.t < POUR)
    this.plants.forEach((p, i) => {
      // Water on its way hasn't made it grow yet.
      const wet = this.water.some(w => w.to === i), go = 1 - Math.exp(-d * 9)
      if (!wet) p.tall = Math.abs(p.best - p.tall) < 0.004 ? p.best : p.tall + (p.best - p.tall) * go
      const off = p.level - p.bug, by = d * 1.6
      if (!wet) p.bug = Math.abs(off) <= by ? p.level : p.bug + Math.sign(off) * by
      p.wobV += (-260 * p.wob - 9 * p.wobV) * d; p.wob = clamp(p.wob + p.wobV * d, -7, 9)
      p.lean += ((p.worry > 0.2 ? -9 : 0) - p.lean) * (1 - Math.exp(-d * 6))
    })
  }
  private drink(i: number, big: number) {
    const p = this.plants[i], x = this.X(i, true) / U, top = (POT_H + tallAt(p.best)) / U
    p.wobV += 95 + big * 25; p.joy = 0.9 + big * 0.1
    this.bits.spray('chip', 7 + big * 3, x, 0, top, 1.6 + big * 0.3, ['#8fe0ff', '#ffffff', '#6fd3ff'], 0.09, 0.5)
    if (big > 1) this.bits.spray('star', big * 2, x, 0, top, 1.9, ['#ffc83d', '#ffffff'], 0.12, 0.6)
    if (p.badge >= 0 && p.badge < POUR + 0.05) { this.say('level'); p.wobV += 60; this.bits.ring(x, 0, top, 0.9, '#ffffff', 0.4); this.bits.spray('paper', 16, x, 0, top, 2.4, ['#ff8fb8', '#ffc83d', '#7b61ff', '#8fe0a6'], 0.14, 1.1) }
  }
  private dust(n: number) { this.bits.spray('puff', n, this.X(this.u) / U, 0, 0.08, 0.8, [this.dark ? '#b9a3b4' : '#ffffff'], 0.12, 0.35) }

  // ---------- paint ----------
  private X(u: number, plant = false) { return this.x0 + u * this.cell + (plant ? BESIDE : 0) }
  private mood(): Mood { return this.trip > 0 ? 'dizzy' : this.air > 0 && this.run > 0 || this.heat > 2 ? 'happy' : 'ok' }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    const n = Math.max(1, this.plants.length)
    this.cell = Math.min(92, (w - 8) / n); this.x0 = w / 2 - ((n - 1) * this.cell) / 2 - BESIDE / 2
    c.save()
    if (this.shake > 0) c.translate(Math.sin(this.t * 71) * this.shake * 1.8, Math.sin(this.t * 93) * this.shake * 1.6)
    this.yard(c, w, h)
    const px = this.X(this.u), py = FLOOR + 1 - this.z
    this.plants.forEach((p, i) => this.bed(c, p, i, px))
    for (let i = 0; i < Math.min(8, this.won); i++) { const s = this.calm ? i * 3 : this.t * (0.5 + rand(i) * 0.4) + i * 2; butterfly(c, w * (0.5 + 0.44 * Math.sin(s * 0.7 + i)), 42 + Math.sin(s * 1.9) * 14, this.calm ? 0 : this.t * 14 + i, FLIES[i % FLIES.length]) }
    for (const q of this.water) this.stream(c, q)
    ball(c, px, FLOOR + 2, 13 * clamp(1 - this.z / 70, 0.4, 1), 2.8, '#2a1f5c33')
    const sat = this.trip > RISE, tip = this.pouring > 0 ? 0.7 : 0.05
    paintRunner(c, this.pi, px, py, SIZE, {
      mood: this.mood(), look: { x: 0.9, y: -0.4 }, heat: this.heat, go: this.air > 0 ? 0.8 : 0, t: this.t, beat: 0, calm: this.calm,
      gear: g => { g.save(); if (sat) { g.translate(6, -76); can(g, Math.PI - 0.25); g.restore(); return } strawHat(g); g.translate(this.pi.limbs[6], this.pi.limbs[7] - 13); can(g, tip); g.restore() },
    })
    if (this.trip > 0 && this.air <= 0) orbit(c, px + 2, py - 38, this.t, clamp(this.trip / RISE, 0, 1))
    const eye: Eye = { cos: 0.3, p: (x, y, z = 0) => ({ x: x * U, y: FLOOR + y * U * 0.2 - z * U, f: U }) }
    this.bits.draw(c, eye)
    c.restore()
  }

  private bed(c: Ctx, p: Plant, i: number, px: number) {
    const x = this.X(i, true), on = i === this.at, sway = this.calm ? 0 : Math.sin(this.t * 1.4 + i * 1.7) * 1.5 + Math.sin(this.t * 11 + i) * 4 * this.dance + (p.joy > 0 ? Math.sin(this.t * 16) * 2 * p.joy : 0)
    // The one being asked about stands in the light.
    if (on) { c.fillStyle = this.dark ? '#ffe9a81c' : '#ffffff70'; c.beginPath(); c.moveTo(x - 9, -4); c.lineTo(x + 9, -4); c.lineTo(x + 24, FLOOR + 2); c.lineTo(x - 24, FLOOR + 2); c.closePath(); c.fill(); ball(c, x, FLOOR + 2, 24, 4, this.dark ? '#ffe9a82e' : '#ffffff90') }
    const h = Math.max(6, tallAt(p.tall) + p.wob), lean = p.lean + sway
    c.save(); c.translate(x, FLOOR - POT_H + 1); plant(c, p.op, p.tall, h, lean, this.calm ? 0 : this.t + i)
    const k = clamp(p.bug / p.tall, 0, 1) * 0.64, s = stemAt(h, lean, k); ladybird(c, s.x, s.y, this.calm ? 0 : p.bug * 30, p.bug > p.level + 0.01 ? -1 : 1); c.restore()
    c.save(); c.translate(x, FLOOR); pot(c, p.op, { x: clamp((px - x) / 40, -1, 1), y: this.z > 6 ? -0.8 : 0.1, shut: !this.calm && (this.t + i * 1.3) % 4 < 0.12, mood: p.worry > 0.1 ? 'worried' : p.joy > 0 || this.dance > 0.2 ? 'happy' : 'ok' }, p.wob * 0.012); c.restore()
    if (p.badge >= 0) {
      const b = p.badge, pop = this.calm ? 1 : b < 0.16 ? 0.2 + b * 7 : b < 0.28 ? 1.32 - (b - 0.16) * 2.7 : 1, y = clamp(FLOOR - POT_H - h - 13 - (this.calm ? 0 : b * 3), 42, 70)
      c.save(); c.globalAlpha = clamp((1.5 - b) * 4, 0, 1); c.translate(x + 17, y); c.scale(pop, pop); ball(c, 0, 1.4, 10, 10, '#5a3fd6'); ball(c, 0, 0, 10, 10, '#7b61ff'); c.fillStyle = '#fff'; c.font = '700 12px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.floor(p.best)), 0, 0.8); c.restore()
    }
  }
  /** Water in an arc from the can to the top of the plant, with a rainbow in it on a hot streak. */
  private stream(c: Ctx, q: { to: number; from: number; z: number; t: number; big: number }) {
    const x0 = this.X(q.from) + 18, y0 = FLOOR - 20 - q.z, p = this.plants[q.to], x1 = this.X(q.to, true), y1 = FLOOR - POT_H - tallAt(p.tall) - 2, k = q.t / POUR
    for (let i = 0; i < 9; i++) { const s = clamp(k * 1.25 - i * 0.05, 0, 1), y = y0 + (y1 - y0) * s - Math.sin(s * Math.PI) * 13; ball(c, x0 + (x1 - x0) * s, y, 3.2 - i * 0.22, 3.2 - i * 0.22, q.big > 2 ? ['#ff6b6b', '#ffc83d', '#22c493', '#6fd3ff', '#c9b8ff'][i % 5] : i % 3 ? '#6fd3ff' : '#d8f5ff') }
  }

  private yard(c: Ctx, w: number, h: number) {
    const dk = this.dark, top = 72
    c.fillStyle = dk ? '#3c2849' : '#e2f6ff'; c.fillRect(-4, -4, w + 8, h + 8)
    const sx = w * 0.5, sy = 17
    if (this.sun > 0) rays(c, sx, sy, this.t, this.sun, dk ? '#ffd36b66' : '#ffffff')
    // A sun by day and a moon by night, watching.
    ball(c, sx, sy, 10, 10, dk ? '#f3e6c4' : '#ffd96b'); if (dk) ball(c, sx + 4, sy - 2, 8, 8, '#3c2849')
    for (let i = 0; i < 4; i++) { const span = w + 80, x = ((i * span) / 4 + rand(i) * 40 + this.t * (2 + i * 0.7)) % span - 40, y = 14 + rand(i + 5) * 26, col = dk ? '#ffffff16' : '#ffffffd9'; ball(c, x, y, 17, 5.5, col); if (!dk) ball(c, x + 5, y - 4, 9, 6, col) }
    for (let x = -20, i = 0; x < w + 60; x += 84, i++) ball(c, x + rand(i + 3) * 20, top + 6, 66, 24 + rand(i + 8) * 12, dk ? '#4a3b57' : '#c9efd2')
    // A picket fence.
    c.fillStyle = dk ? '#7a6684' : '#ffffff'
    c.fillRect(-4, 59, w + 8, 3); c.fillRect(-4, 67, w + 8, 3)
    for (let x = 5; x < w + 8; x += 15) { c.beginPath(); c.moveTo(x - 3.5, 76); c.lineTo(x - 3.5, 55); c.lineTo(x, 51); c.lineTo(x + 3.5, 55); c.lineTo(x + 3.5, 76); c.closePath(); c.fill() }
    c.fillStyle = dk ? '#356b55' : '#93dca9'; c.fillRect(-4, top, w + 8, h)
    c.fillStyle = dk ? '#2c5a48' : '#7fcf98'; c.fillRect(-4, h - 7, w + 8, 12)
    line(c, 1.6, dk ? '#4a8a6d' : '#68bd84', () => { for (let i = 0; i * 19 < w + 10; i++) { const x = i * 19 + rand(i) * 10, y = 78 + rand(i + 2) * 13, b = this.calm ? 0 : Math.sin(this.t * 2 + i) * 0.8; c.moveTo(x, y); c.lineTo(x - 2 + b, y - 5); c.moveTo(x + 2, y); c.lineTo(x + 4 + b, y - 4) } })
  }
}

export const gardenStrip = (g: Garden): MakeScene => l => new GardenStrip(g, l)
