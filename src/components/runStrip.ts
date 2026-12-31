import type { Cue } from '../lib/drillSound'
import { comboMult } from '../lib/game'
import { ball, INK, line, type Ctx, type Mood } from './chaserArt'
import { drawRunner, fan, limbs, orbit, prop, ribbon, thing, THINGS, type Limbs, type Prop, type Stance } from './runArt'
import { Bits, type Eye } from './show/bits'
import { clamp, ease } from './show/clock'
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
export interface Look { dark: boolean; calm: boolean; /** Hears what happens in the strip, on the frame it happens, for its sounds. Only the strip knows when that is. */ say?: (c: Cue) => void }
export interface Scene extends Show, SceneEvents { setLook(l: Look): void }
/** Makes a mode's strip. Handed to the play screen as its `scene`. */
export type MakeScene = (l: Look) => Scene

/** How tall the strip is, and where Pi's feet run, in CSS pixels. */
export const HEIGHT = 96
export const GROUND = 86
/** Pi is 100 units tall as drawn. */
export const PI_SIZE = 0.4
export const HURDLE = 11
export const GRAVITY = 900
/** Running speed and take-off speed, by combo multiplier: x1 to x4. */
const SPEED = [95, 130, 165, 200] as const
const JUMP = [210, 235, 255, 270] as const
/** As high as Pi goes, however many answers land while it is in the air: any higher and its head leaves the strip. */
const CEILING = 42
/** A leap carries Pi this much faster than the run it came from. */
const CARRY = 1.25
/** How long a stumble lasts. Shorter than the miss sheet, so Pi is up again before the next question. */
export const TRIP = 1.15
/** The part of it spent rolling, and the part getting up. Sitting there dizzy is what's between. */
const ROLL = 0.42
export const RISE = 0.2
/** With reduced motion a right answer slides the ground this far, this fast. */
const SLIDE = 44, SLIDE_V = 180
const STEP = 1 / 60
/** Pixels to one of the units `Bits` thinks in. */
const U = 34

interface Hurdle { /** Where it stands along the track. */ x: number; kind: number; age: number; down: boolean; tilt: number; /** Seconds since Pi went over it. */ over: number }

export interface Palette { sky: string; far: string; near: string; grass: string; track: string; edge: string; /** What grows here. */ prop: Prop; leaf: string }
export const DAY: Palette = { sky: '#dff4ff', far: '#c3ecd2', near: '#9fe0b6', grass: '#86d6a2', track: '#ffb48f', edge: '#ee9268', prop: 'tree', leaf: '#5cc587' }
export const NIGHT: Palette = { sky: '#3c2849', far: '#4a3b57', near: '#38554f', grass: '#2f6b55', track: '#99583f', edge: '#74402f', prop: 'tree', leaf: '#3f8a6a' }

/** A fixed roll of the dice for the i-th thing, 0 to 1. */
export const rand = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

/** Somebody running: where its hands and feet are now, on the way to where they belong. */
export class Runner {
  limbs: Limbs = limbs('stand', 0, 0)
  /** Turned this far forward, in radians, and how fast. */
  spin = 0
  private spinV = 0
  /** Squashed below 0 and stretched above, on a spring. */
  bend = 0
  private bendV = 0
  /** How far the headband is blown up, which lags behind. */
  lift = 0
  stance: Stance = 'stand'

  /** Turns over `n` times in `secs`, landing upright. A turn that was under way is finished first. */
  flip(n: number, secs: number) {
    const TURN = Math.PI * 2, at = this.spin % TURN
    this.spin = at
    this.spinV = ((n || (at > 0.2 ? 1 : 0)) * TURN - at) / secs
  }
  upright() { this.spin = this.spinV = 0 }
  kick(v: number) { this.bendV += v }
  step(d: number, stance: Stance, beat: number, gait: number, vz: number) {
    this.stance = stance
    const to = limbs(stance, beat, gait), k = stance === 'run' && gait > 0.8 ? 1 - Math.exp(-d * 45) : 1 - Math.exp(-d * 24)
    this.limbs = this.limbs.map((v, i) => v + (to[i] - v) * k)
    this.spin += this.spinV * d
    this.bendV += (-340 * this.bend - 15 * this.bendV) * d; this.bend = clamp(this.bend + this.bendV * d, -0.32, 0.3)
    this.lift += (clamp(vz / 260, -1.2, 1.2) - this.lift) * (1 - Math.exp(-d * 12))
  }
  still(stance: Stance) { this.stance = stance; this.limbs = limbs(stance, 0, 0); this.spin = this.spinV = this.bend = this.bendV = this.lift = 0 }
}

/** A runner with its feet at (x, y). It turns about its middle, not its feet. `go` is how hard it runs, 0 to 1. */
export function paintRunner(c: Ctx, r: Runner, x: number, y: number, size: number, p: { mood: Mood; look: { x: number; y: number }; heat: number; go: number; t: number; beat: number; calm: boolean; /** What it wears or holds, drawn on top in its own units. */ gear?: (c: Ctx) => void }) {
  const { go, calm, t } = p, run = !calm && r.stance === 'run', bob = run ? Math.abs(Math.sin(p.beat)) * 3 * go : 0, sat = r.stance === 'sit' || r.stance === 'tuck' ? 1 : 0
  // Leans into the run, and more the faster it goes.
  const lean = run ? 0.07 + 0.05 * go * p.heat : r.stance === 'leap' ? 0.16 : 0, mid = r.stance === 'tuck' ? 38 : 48
  c.save(); c.translate(x, y - bob); c.scale(size * (1 - r.bend * 0.7), size * (1 + r.bend))
  c.translate(0, -mid); c.rotate(r.spin + lean); c.translate(0, mid)
  drawRunner(c, { limbs: r.limbs, mood: p.mood, look: { ...p.look, shut: !calm && t % 3.1 < 0.12 }, t, heat: p.heat, wind: calm ? 0.2 : 0.15 + 0.85 * go, lift: r.lift, sat })
  p.gear?.(c)
  c.restore()
}

export class RunStrip implements Scene {
  dark: boolean
  calm: boolean
  /** Seconds of show, for blinking and faces. Stands still with reduced motion. */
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
  readonly pi = new Runner()
  protected readonly bits: Bits
  /** Something changed while still, so a resting strip must paint once more. */
  protected dirty = true
  /** How wild the crowd is, 0 to 1, and whether it is gasping. */
  protected cheer = 0
  private gasp = 0
  private shake = 0
  private slide = 0
  private stride = 0
  private left = 0
  /** Where Pi has just been, for the ribbon: along the track, and up. */
  private path: [number, number][] = []
  private things = 0

  protected readonly say: (c: Cue) => void

  constructor(l: Look, dice: () => number = Math.random) {
    this.say = l.say ?? (() => {})
    this.dark = l.dark; this.calm = l.calm
    this.bits = new Bits(dice); this.bits.calm = l.calm
  }

  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.v = this.z = this.vz = this.slide = this.trip = this.cheer = this.gasp = this.shake = 0; this.hurdles = []; this.path = []; this.pi.still('stand') }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }

  protected get heat() { return comboMult(this.run) }

  // ---------- what happened ----------
  leap(combo: number) {
    const m = comboMult(combo) - 1
    this.run = combo; this.dirty = true
    const sat = this.trip > 0
    this.trip = 0
    if (this.calm) { this.slide += SLIDE; this.cheer = 0.6; this.say('land'); return }
    if (sat) this.pi.upright()
    // From wherever Pi is: a quick answer in the air is a second push.
    this.vz = Math.max(60, Math.min(JUMP[m], Math.sqrt(2 * GRAVITY * Math.max(0, CEILING - this.z)))); this.v = SPEED[m] * CARRY
    const up = (this.vz + Math.sqrt(this.vz ** 2 + 2 * GRAVITY * this.z)) / GRAVITY
    this.hurdles.push({ x: this.dist + (this.v * up) / 2, kind: this.things++ % THINGS, age: 0, down: false, tilt: 0, over: -1 })
    // A hotter streak jumps with more style: a leap, a star, a flip, two flips.
    this.style = m === 0 ? 'leap' : m === 1 ? 'star' : 'tuck'
    this.pi.flip(Math.max(0, m - 1), up * 0.94)
    this.pi.kick(5 + m)
    this.cheer = Math.max(this.cheer, 0.3 + m * 0.23)
    this.dust(5 + m * 2)
  }
  private style: Stance = 'leap'

  stumble() {
    this.run = 0; this.trip = TRIP; this.dirty = true; this.gasp = 1; this.cheer = 0
    // With reduced motion nobody is ever in the air, so it is down at once.
    if (this.calm) { this.say('thud'); return }
    this.vz = Math.min(this.vz, -260)
    this.v = Math.max(this.v, SPEED[0])
    this.shake = 1; this.path = []
    this.pi.flip(1, ROLL); this.pi.kick(-6)
    this.hurdles.push({ x: this.dist + 14, kind: this.things++ % THINGS, age: 0.1, down: true, tilt: 0, over: -1 })
    this.bits.spray('star', 6, (this.dist + 12) / U, 0, 0.7, 2.6, ['#ffc83d', '#ffffff'], 0.15, 0.6)
    this.dust(8)
  }
  heart(_n: number) {}
  level(_n: number) {}
  ghost(_gap: number) {}

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.slide <= 0 && this.trip <= 0 && this.cheer <= 0 && this.gasp <= 0 && !this.bits.busy }

  update(dt: number) {
    // Whole steps only, so a slow phone runs the same leap as a fast one.
    for (this.left += dt; this.left >= STEP - 1e-9; this.left -= STEP) this.step(STEP)
  }

  protected step(d: number) {
    if (this.trip > 0 && (this.trip = Math.max(0, this.trip - d)) === 0) { this.dirty = true; this.pi.upright() }
    const loud = this.cheer + this.gasp
    this.cheer = Math.max(0, this.cheer - d * 0.8); this.gasp = Math.max(0, this.gasp - d * 1.1)
    if (loud > 0 && !(this.cheer + this.gasp)) this.dirty = true
    this.bits.update(d)
    if (this.calm) { const by = Math.min(this.slide, SLIDE_V * d); this.slide -= by; this.dist += by; this.pi.still(this.trip > 0 ? 'sit' : 'stand'); return }
    this.t += d; this.shake = Math.max(0, this.shake - d * 4)
    const down = this.trip > 0, aim = down ? 0 : SPEED[this.heat - 1]
    if (this.z === 0 || down) this.v += (aim - this.v) * Math.min(1, d * (down ? 6 : 4))
    const was = this.dist
    this.dist += this.v * d
    // Longer strides at speed, so the legs never turn into a blur.
    this.stride += (this.v * d * Math.PI) / (20 + this.v * 0.09)
    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.z <= 0) this.land()
    } else this.vz = 0
    if (!down && this.v > 60) { this.path.push([this.dist, this.z]); if (this.path.length > 30) this.path.shift() }
    const stance = down ? (TRIP - this.trip < ROLL ? 'tuck' : this.trip < RISE ? 'star' : 'sit') : this.z > 0 ? this.style : this.v < 12 ? 'stand' : 'run'
    this.pi.step(d, stance, this.stride, clamp(this.v / 90, 0, 1), this.vz)
    if (down && TRIP - this.trip >= ROLL) this.pi.upright()
    for (const h of this.hurdles) {
      h.age += d; if (h.over >= 0) h.over += d
      if (h.x > was && h.x <= this.dist) { if (this.z < HURDLE) h.down = true; else h.over = 0 }
      if (h.down) h.tilt = Math.min(1, h.tilt + d * 5)
    }
    this.hurdles = this.hurdles.filter(h => h.x > this.dist - 400)
  }
  private land() {
    this.z = this.vz = 0
    this.say(this.trip > 0 ? 'thud' : 'land')
    if (this.trip > 0) return
    this.pi.upright(); this.pi.kick(-7 - this.heat); this.dust(4 + this.heat * 2)
    if (this.heat < 3) return
    this.shake = 0.25 * (this.heat - 1)
    this.bits.ring(this.dist / U, 0, 0, 0.75, '#ffffffcc', 0.35)
    this.bits.spray('star', this.heat * 2, this.dist / U, 0, 0.15, 2.4, ['#ffc83d', '#ffffff', '#ff8fb8'], 0.12, 0.5)
  }

  protected dust(n: number) { this.bits.spray('puff', n, (this.dist - 8) / U, 0, 0.1, 0.9, [this.dark ? '#c98f78' : '#ffffff'], 0.13, 0.4) }

  // ---------- paint ----------
  protected palette(): Palette { return this.dark ? NIGHT : DAY }
  /** Where Pi runs on screen: a little farther along when it's fast. */
  protected home(w: number) { return Math.round(w * 0.46) + (this.calm ? 0 : clamp((this.v - 95) * 0.08, 0, 9)) }
  /** Where the track begins, from the top. A second lane needs it higher. */
  protected readonly trackTop: number = 74
  protected mood(): Mood { return this.trip > 0 ? (this.calm || TRIP - this.trip > ROLL ? 'dizzy' : 'squished') : this.z > 0 || this.heat > 2 || (this.calm && this.cheer > 0) ? 'happy' : 'ok' }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    const p = this.palette(), hx = this.home(w)
    c.save()
    if (this.shake > 0) c.translate(Math.sin(this.t * 71) * this.shake * 2.2, Math.sin(this.t * 93) * this.shake * 1.8)
    this.scenery(c, w, h, p, hx)
    this.behind(c, w, hx)
    for (const o of this.hurdles) this.hurdle(c, hx + o.x - this.dist, o)
    const mid = 21
    if (!this.calm && this.heat > 2) ribbon(c, this.path.map(([x, z]) => [hx + x - this.dist, GROUND - z - mid] as const), this.heat)
    if (!this.calm && this.trip <= 0 && this.heat > 1) this.streaks(c, hx)
    // The shadow stays on the ground and shrinks: that's what says "high".
    const k = clamp(1 - this.z / 70, 0.4, 1)
    ball(c, hx, GROUND + 1, 17 * k, 4 * k, '#2a1f5c33')
    this.runner(c, this.pi, hx, GROUND - this.z, PI_SIZE, this.mood(), { x: 0.9, y: this.z > 0 ? -0.3 : 0.1 }, this.heat)
    if (this.trip > 0 && (this.calm || TRIP - this.trip > ROLL)) orbit(c, hx + 4, GROUND - 38, this.t, clamp(this.trip / RISE, 0, 1))
    this.front(c, w, hx)
    const eye: Eye = { cos: 0.3, p: (x, y, z = 0) => ({ x: hx + x * U - this.dist, y: GROUND + y * U * 0.2 - z * U, f: U }) }
    this.bits.draw(c, eye); this.bits.drawWords(c, eye, w, h)
    c.restore()
  }
  /** What stands behind Pi on the track, and in front of it. */
  protected behind(_c: Ctx, _w: number, _hx: number) {}
  protected front(_c: Ctx, _w: number, _hx: number) {}

  protected runner(c: Ctx, r: Runner, x: number, y: number, size: number, mood: Mood, look: { x: number; y: number }, heat: number, go = clamp(this.v / 90, 0, 1)) {
    paintRunner(c, r, x, y, size, { mood, look, heat, go, t: this.t, beat: this.stride, calm: this.calm })
  }

  private hurdle(c: Ctx, x: number, o: Hurdle) {
    if (x < -40) return
    // It pops up a little too tall and settles, and sways in the wind of somebody going over.
    const k = clamp(o.age / 0.16, 0, 1), up = k < 1 ? ease(k) * 1.25 - 0.25 * k ** 3 : 1, wob = o.over < 0 ? 0 : Math.sin(o.over * 22) * 0.6 * Math.exp(-o.over * 4)
    ball(c, x, GROUND + 1, 9, 2.2, '#2a1f5c26')
    c.save(); c.translate(x, GROUND + 1); thing(c, o.kind, up, wob, ease(o.tilt)); c.restore()
  }
  private streaks(c: Ctx, hx: number) {
    const m = this.heat
    line(c, 2.2, this.dark ? '#ffd36b88' : '#ffffffdd', () => {
      for (let i = 0; i < m + 2; i++) { const x = hx - 28 - ((this.t * 230 + i * 29) % 70), y = GROUND - 6 - i * 9; c.moveTo(x, y); c.lineTo(x - 8 - m * 4, y) }
    })
  }
  private scenery(c: Ctx, w: number, h: number, p: Palette, hx: number) {
    // A little over the edge all round, for when the strip shakes.
    c.fillStyle = p.sky; c.fillRect(-4, -4, w + 8, h + 8)
    this.sky(c, hx)
    const top = this.trackTop
    /** A row of things that repeats for ever, `far` times as slow as the ground. */
    const row = (gap: number, far: number, go: (x: number, i: number) => void) => { const s = this.dist * far; for (let i = Math.floor(s / gap) - 1; i * gap - s < w + gap; i++) go(i * gap - s + rand(i) * gap * 0.4, i) }
    row(130, 0.06, (x, i) => { const y = 16 + rand(i + 9) * 16, col = this.dark ? '#ffffff14' : '#ffffffcc'; ball(c, x, y, 17, 5.5, col); if (!this.dark) ball(c, x + 5, y - 4, 9, 6, col) })
    row(90, 0.15, (x, i) => ball(c, x, top + 6, 74, 22 + rand(i + 3) * 16, p.far))
    row(46, 0.4, (x, i) => ball(c, x, top + 2, 13 + rand(i + 5) * 11, 8 + rand(i + 6) * 7, p.near))
    row(84, 0.55, (x, i) => { const k = 0.8 + rand(i + 2) * 0.35; c.save(); c.translate(x, top - 2); c.scale(k, k); prop(c, p.prop, p.leaf, p.leaf, this.calm ? 0 : Math.sin(this.t * 1.7 + i) * 0.05, i); c.restore() })
    c.fillStyle = p.grass; c.fillRect(-4, top - 3, w + 8, h)
    // The crowd: they lean to see, hop with you, and gasp with you.
    row(58, 1, (x, i) => {
      if (i % 4 > 2 || x < -20) return
      const wild = this.cheer, face = this.gasp > 0.15 ? 'terror' : wild > 0.15 ? 'happy' : 'ok', beat = this.t * (4 + wild * 9) + i * 1.3
      fan(c, Math.floor(rand(i + 40) * 6), face, x, top - 1, this.calm ? 0 : Math.abs(Math.sin(beat)) * (0.8 + wild * 8), clamp((hx - x) / 900, -0.15, 0.15) + (this.calm ? 0 : Math.sin(beat) * wild * 0.12))
    })
    c.fillStyle = p.track; c.fillRect(-4, top, w + 8, h - top + 4)
    c.fillStyle = p.edge; c.fillRect(-4, h - 3, w + 8, 8)
    row(64, 1, (x, i) => { c.fillStyle = '#ffffff66'; c.fillRect(i * 64 - this.dist, top, 14, 2); ball(c, x, h - 6, 2, 1, INK + '22') })
  }
  /** Something behind the hills. */
  protected sky(_c: Ctx, _hx: number) {}
}

export const plainStrip: MakeScene = l => new RunStrip(l)
