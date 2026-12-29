import { comboMult } from '../lib/game'
import { drawPi, INK, line, ball, type Ctx, type Mood } from './chaserArt'
import { Bits, type Eye } from './show/bits'
import { clamp } from './show/clock'
import type { Show } from './show/stage'

/**
 * The strip above a drill's question, where your answers happen: Pi runs, and
 * every right answer is a leap over a hurdle. This is the plain one, and the
 * base the other modes' strips are built on.
 *
 * A strip only ever hears about what has already been scored. It is moved by
 * plain physics with nothing queued, so an answer in the middle of a leap just
 * leaps again from where Pi is, and nobody waits for it.
 */

/** What a play screen tells its strip. The screen doesn't know which strip it has. */
export interface SceneEvents {
  /** A right answer, the `combo`-th in a row. */
  leap(combo: number): void
  /** A miss or a skip. */
  stumble(): void
  /** Hearts left. */
  heart(n: number): void
  /** The whole level you're on. */
  level(n: number): void
  /** Points ahead of your best run at this moment, below 0 when behind. */
  ghost(gap: number): void
}
export interface Look { dark: boolean; calm: boolean }
export interface Scene extends Show, SceneEvents { setLook(l: Look): void }
/** Makes a mode's strip. Handed to the play screen as its `scene`. */
export type MakeScene = (l: Look) => Scene

/** How tall the strip is, and where Pi's feet run, in CSS pixels. */
export const HEIGHT = 96
export const GROUND = 86
/** Pi is 100 units tall as drawn. */
export const PI_SIZE = 0.4
export const HURDLE = 9
const GRAVITY = 900
/** Running speed and take-off speed, by combo multiplier: x1 to x4. */
const SPEED = [95, 130, 165, 200] as const
const JUMP = [210, 235, 255, 270] as const
/** As high as Pi goes, however many answers land while it is in the air: any higher and its head leaves the strip. */
const CEILING = 46
/** A leap carries Pi this much faster than the run it came from. */
const CARRY = 1.25
/** How long a stumble lasts. Shorter than the miss sheet, so Pi is up again before the next question. */
export const TRIP = 0.85
/** With reduced motion a right answer slides the ground this far, this fast. */
const SLIDE = 44, SLIDE_V = 180
const STEP = 1 / 60
/** Pixels to one of the units `Bits` thinks in. */
const U = 34

interface Hurdle { /** Where it stands along the track. */ x: number; age: number; down: boolean; tilt: number }

export interface Palette { sky: string; far: string; near: string; grass: string; track: string; edge: string }
export const DAY: Palette = { sky: '#dff4ff', far: '#c3ecd2', near: '#9fe0b6', grass: '#86d6a2', track: '#ffb48f', edge: '#ee9268' }
export const NIGHT: Palette = { sky: '#33264f', far: '#3f3a5e', near: '#38554f', grass: '#2f6b55', track: '#99583f', edge: '#74402f' }

const rand = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

export class RunStrip implements Scene {
  dark: boolean
  calm: boolean
  /** Seconds of show, for blinking, feet and faces. Stands still with reduced motion. */
  t = 0
  /** How far Pi has run, in pixels. Pi stays put on screen and the ground moves. */
  dist = 0
  v = 0
  /** Height off the ground. */
  z = 0
  vz = 0
  run = 0
  /** Seconds left of a stumble. */
  trip = 0
  hurdles: Hurdle[] = []
  protected readonly bits: Bits
  /** Something changed while still, so a resting strip must paint once more. */
  protected dirty = true
  private slide = 0
  private stride = 0
  private squash = 0
  private left = 0

  constructor(l: Look, dice: () => number = Math.random) {
    this.dark = l.dark; this.calm = l.calm
    this.bits = new Bits(dice); this.bits.calm = l.calm
    this.v = l.calm ? 0 : SPEED[0]
  }

  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.v = calm ? 0 : SPEED[0]; this.z = this.vz = this.slide = this.squash = 0; this.hurdles = [] }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }

  // ---------- what happened ----------
  leap(combo: number) {
    const m = comboMult(combo) - 1
    this.run = combo; this.trip = 0; this.dirty = true
    if (this.calm) { this.slide += SLIDE; return }
    // From wherever Pi is: a quick answer in the air is a second push.
    this.vz = Math.max(60, Math.min(JUMP[m], Math.sqrt(2 * GRAVITY * Math.max(0, CEILING - this.z)))); this.v = SPEED[m] * CARRY
    const up = (this.vz + Math.sqrt(this.vz ** 2 + 2 * GRAVITY * this.z)) / GRAVITY
    this.hurdles.push({ x: this.dist + (this.v * up) / 2, age: 0, down: false, tilt: 0 })
    this.dust(5)
  }
  stumble() {
    this.run = 0; this.trip = TRIP; this.dirty = true
    if (this.calm) return
    this.vz = Math.min(this.vz, -260)
    this.hurdles.push({ x: this.dist + 14, age: 0.1, down: true, tilt: 0 })
    this.bits.spray('star', 5, (this.dist + 10) / U, 0, 0.9, 2.2, ['#ffc83d', '#ffffff'], 0.16, 0.7)
  }
  heart(_n: number) {}
  level(_n: number) {}
  ghost(_gap: number) {}

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.slide <= 0 && this.trip <= 0 && !this.bits.busy }

  update(dt: number) {
    // Whole steps only, so a slow phone runs the same leap as a fast one.
    for (this.left += dt; this.left >= STEP - 1e-9; this.left -= STEP) this.step(STEP)
  }

  protected step(d: number) {
    if (this.trip > 0 && (this.trip = Math.max(0, this.trip - d)) === 0) this.dirty = true
    this.bits.update(d)
    if (this.calm) { const by = Math.min(this.slide, SLIDE_V * d); this.slide -= by; this.dist += by; return }
    this.t += d
    const aim = this.trip > 0 ? 12 : SPEED[comboMult(this.run) - 1]
    if (this.z === 0 || this.trip > 0) this.v += (aim - this.v) * Math.min(1, d * (this.trip > 0 ? 9 : 4))
    const was = this.dist
    this.dist += this.v * d; this.stride += this.v * d
    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.z <= 0) { this.z = 0; this.vz = 0; this.squash = 1; this.dust(4) }
    } else this.vz = 0
    this.squash = Math.max(0, this.squash - d * 6)
    for (const h of this.hurdles) {
      h.age += d
      if (h.x > was && h.x <= this.dist && this.z < HURDLE) h.down = true
      if (h.down) h.tilt = Math.min(1.45, h.tilt + d * 9)
    }
    this.hurdles = this.hurdles.filter(h => h.x > this.dist - 400)
  }

  protected dust(n: number) { this.bits.spray('puff', n, (this.dist - 8) / U, 0, 0.1, 0.9, [this.dark ? '#c98f78' : '#ffffff'], 0.13, 0.4) }

  // ---------- paint ----------
  protected palette(): Palette { return this.dark ? NIGHT : DAY }
  /** Where Pi runs on screen. */
  protected home(w: number) { return Math.round(w * 0.46) }
  /** Where the track begins, from the top. A second lane needs it higher. */
  protected readonly trackTop: number = 74
  protected mood(): Mood { return this.trip > 0 ? 'dizzy' : this.z > 0 || comboMult(this.run) > 2 ? 'happy' : 'ok' }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    const p = this.palette(), hx = this.home(w)
    this.scenery(c, w, h, p)
    this.behind(c, w, hx)
    for (const o of this.hurdles) this.hurdle(c, hx + o.x - this.dist, o)
    if (!this.calm && this.trip <= 0 && comboMult(this.run) > 1) this.streaks(c, hx)
    // The shadow stays on the ground and shrinks: that's what says "high".
    const k = clamp(1 - this.z / 70, 0.4, 1)
    ball(c, hx, GROUND + 1, 17 * k, 4 * k, '#2a1f5c33')
    this.runner(c, hx, GROUND - this.z, PI_SIZE, this.mood(), { air: this.z > 0, squash: this.squash, trip: this.trip })
    const eye: Eye = { cos: 0.3, p: (x, y, z = 0) => ({ x: hx + x * U - this.dist, y: GROUND + y * U * 0.2 - z * U, f: U }) }
    this.bits.draw(c, eye); this.bits.drawWords(c, eye, w, h)
  }
  /** What stands behind Pi on the track. */
  protected behind(_c: Ctx, _w: number, _hx: number) {}

  /** Pi with its feet at (x, y), running to the right. */
  protected runner(c: Ctx, x: number, y: number, size: number, mood: Mood, o: { air?: boolean; squash?: number; trip?: number; at?: number }) {
    const beat = ((this.stride + (o.at ?? 0)) / 26) * Math.PI, moving = !this.calm && !o.trip
    const kick = o.air ? 1 : moving ? Math.sin(beat) : 0, bob = !o.air && moving ? Math.abs(Math.cos(beat)) * 2.5 : 0
    const fall = !this.calm && o.trip ? Math.sin(Math.min(1, (TRIP - o.trip) / 0.2, o.trip / 0.3) * (Math.PI / 2)) : 0
    const sq = (o.squash ?? 0) * 0.2
    c.save(); c.translate(x, y - bob - fall * 5); c.rotate(fall * 1.15 + (moving ? 0.1 : 0)); c.scale(size * (1 + sq), size * (1 - sq))
    drawPi(c, { mood, look: { x: 0.9, y: o.air ? -0.4 : 0.1, shut: !this.calm && this.t % 3.1 < 0.12 }, t: this.t, kick, up: o.air ? 0.9 : 0, swing: moving ? Math.sin(beat) * 0.8 : 0 })
    c.restore()
  }

  private hurdle(c: Ctx, x: number, o: Hurdle) {
    if (x < -20) return
    const up = clamp(o.age / 0.08, 0, 1) * HURDLE
    c.save(); c.translate(x, GROUND + 1); c.rotate(o.tilt)
    line(c, 3, '#7b61ff', () => { c.moveTo(0, 0); c.lineTo(0, -up) }); line(c, 4.5, '#ffffff', () => { c.moveTo(-4, -up); c.lineTo(4, -up) })
    c.restore()
  }
  private streaks(c: Ctx, hx: number) {
    const m = comboMult(this.run)
    line(c, 2.5, this.dark ? '#ffd36b99' : '#ffffffdd', () => {
      for (let i = 0; i < m; i++) { const x = hx - 26 - ((this.t * 160 + i * 23) % 34), y = GROUND - this.z - 8 - i * 8; c.moveTo(x, y); c.lineTo(x - 7 - m * 3, y) }
    })
  }
  private scenery(c: Ctx, w: number, h: number, p: Palette) {
    c.fillStyle = p.sky; c.fillRect(0, 0, w, h)
    const top = this.trackTop
    /** A row of things that repeats for ever, `far` times as slow as the ground. */
    const row = (gap: number, far: number, go: (x: number, i: number) => void) => { const s = this.dist * far; for (let i = Math.floor(s / gap) - 1; i * gap - s < w + gap; i++) go(i * gap - s + rand(i) * gap * 0.4, i) }
    row(130, 0.06, (x, i) => { const y = 16 + rand(i + 9) * 16, col = this.dark ? '#ffffff14' : '#ffffffcc'; ball(c, x, y, 17, 5.5, col); if (!this.dark) ball(c, x + 5, y - 4, 9, 6, col) })
    row(90, 0.15, (x, i) => ball(c, x, top + 6, 74, 22 + rand(i + 3) * 16, p.far))
    row(46, 0.4, (x, i) => ball(c, x, top + 2, 13 + rand(i + 5) * 11, 8 + rand(i + 6) * 7, p.near))
    c.fillStyle = p.grass; c.fillRect(0, top - 3, w, h)
    c.fillStyle = p.track; c.fillRect(0, top, w, h - top)
    c.fillStyle = p.edge; c.fillRect(0, h - 3, w, 3)
    row(64, 1, (x, i) => { c.fillStyle = '#ffffff66'; c.fillRect(i * 64 - this.dist, top, 14, 2); ball(c, x, h - 6, 2, 1, INK + '22') })
  }
}

export const plainStrip: MakeScene = l => new RunStrip(l)
