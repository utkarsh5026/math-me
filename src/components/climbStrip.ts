import type { Cue } from '../lib/drillSound'
import { comboMult } from '../lib/game'
import { ball, line, type Ctx, type Mood } from './chaserArt'
import { balloon, chute, fan, flag, mix, orbit, prop, ribbon, type Prop } from './runArt'
import { GRAVITY, paintRunner, rand, RISE, Runner, TRIP, type Look, type MakeScene, type Scene } from './runStrip'
import { Bits, type Eye } from './show/bits'
import { clamp } from './show/clock'

/**
 * Survival's strip: a climb. A right answer is one ledge up, a miss is one
 * ledge down and a balloon gone, and every level is a new kind of rock. Pi
 * carries a heart-shaped balloon for each heart; when the last one bursts, a
 * parachute opens, so nobody ever hits the ground.
 *
 * As in the other strips nothing is queued. Where Pi belongs (`at`) is right
 * the moment an answer is scored, and Pi flies there from wherever it is.
 */

/** Pixels from one ledge to the next, along and up. */
const ALONG = 62, UP = 24
/** Where a ledge is. The first is the ground, and no two steps are quite the same. */
export const ledge = (i: number) => ({ x: i * ALONG + (rand(i + 70) - 0.5) * 9, z: i <= 0 ? i * 3 : i * UP + (rand(i + 30) - 0.5) * 7 })
/** The rock of ledge i starts this far left of where Pi stands on it. */
const BACK = 25
/** Pi's feet on screen while it waits. */
const FEET = 82
const SIZE = 0.37
/** Seconds after the last balloon until the parachute opens. */
const OPENS = 0.3
/** Seconds in the air, by combo multiplier: a hot streak hangs longer and turns over more. */
const HANG = [0.4, 0.44, 0.5, 0.56] as const
const FALL = 0.5
/** With reduced motion the view slides to the next ledge in about this long. */
const SLIDE = 0.25
const U = 34

interface Rock { sky: string; far: string; rock: string; cap: string; prop: Prop; leaf: string }
const ROCKS: readonly Rock[] = [
  { sky: '#dff4ff', far: '#c3e6d4', rock: '#d3a679', cap: '#7fd49c', prop: 'tree', leaf: '#5cc587' },
  { sky: '#fff0d0', far: '#ffd9a0', rock: '#f0a56c', cap: '#ffd884', prop: 'cactus', leaf: '#58b06a' },
  { sky: '#ffe6f1', far: '#ffc7dd', rock: '#f58fb6', cap: '#fff3f8', prop: 'lolly', leaf: '#ff6f9f' },
  { sky: '#e2f7ff', far: '#c4e6f5', rock: '#8fcdeb', cap: '#ffffff', prop: 'pine', leaf: '#3fae8d' },
  { sky: '#e5fbef', far: '#bfeedd', rock: '#b99ae6', cap: '#7fdcb9', prop: 'shroom', leaf: '#ff7f8f' },
  { sky: '#f0e8ff', far: '#d6c6ff', rock: '#8f7ad6', cap: '#cdbcff', prop: 'crystal', leaf: '#5fc8f0' },
  { sky: '#ffe3cf', far: '#ffbd9b', rock: '#96595f', cap: '#ff9a52', prop: 'flame', leaf: '#ff6b4a' },
  { sky: '#fff6d8', far: '#ffe6a6', rock: '#dfe6fb', cap: '#ffffff', prop: 'star', leaf: '#ffc83d' },
]
const PLUM = '#2b1833'
const night = (r: Rock): Rock => ({ ...r, sky: mix(r.sky, '#36213f', 0.93), far: mix(r.far, PLUM, 0.72), rock: mix(r.rock, PLUM, 0.42), cap: mix(r.cap, PLUM, 0.35), leaf: mix(r.leaf, PLUM, 0.2) })
const NIGHTS = ROCKS.map(night)
/** After the last kind of rock they come round again. */
export const rockOf = (level: number) => (Math.max(1, level) - 1) % ROCKS.length

const HEARTS = [['#ff6b6b', '#c43d4f'], ['#ffc83d', '#d99a00'], ['#ff8fb8', '#d65a8a']] as const
/** Where each balloon floats, from Pi's feet. The last to go is the lowest. */
const FLOAT = [[-30, 41], [-19, 55], [-41, 53]] as const

export class ClimbStrip implements Scene {
  dark: boolean
  calm: boolean
  t = 0
  /** The ledge Pi is on, or on its way to. */
  at = 0
  /** Balloons left. */
  hearts: number = FLOAT.length
  run = 0
  trip = 0
  /** Where Pi's feet are, on the cliff's own scale. */
  x = ledge(0).x
  z = ledge(0).z
  /** In the air, and for how much longer. */
  air = 0
  /** Seconds since the last balloon burst, or -1. */
  gone = -1
  /** Where each level began, lowest first. */
  readonly levels: { ledge: number; n: number; /** How far its flag is up. */ up: number }[] = [{ ledge: 0, n: 1, up: 1 }]
  readonly pi = new Runner()
  private readonly bits: Bits
  private vx = 0
  private vz = 0
  private falling = false
  private view = { x: this.x, z: this.z }
  private look: { from: Rock | null; k: number } = { from: null, k: 1 }
  private floats = FLOAT.map(([x, z]) => ({ x: x as number, z: z as number, vx: 0, vz: 0 }))
  private path: [number, number][] = []
  private cheer = 0
  private gasp = 0
  private shake = 0
  private left = 0
  private dirty = true
  /** The newest level whose flag has been said. */
  private flown = 1

  private readonly say: (c: Cue) => void

  constructor(l: Look, dice: () => number = Math.random) { this.say = l.say ?? (() => {}); this.dark = l.dark; this.calm = l.calm; this.bits = new Bits(dice); this.bits.calm = l.calm }

  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.place(); this.view = { x: this.x, z: this.z }; this.pi.still('stand'); this.path = []; this.shake = this.trip = 0 }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }
  private get heat() { return comboMult(this.run) }
  private place() { const l = ledge(this.at); this.x = l.x; this.z = l.z; this.vx = this.vz = this.air = 0; this.falling = false }
  /** Throws Pi from where it is so that it lands on its ledge in `secs`. */
  private throwTo(secs: number) {
    const to = ledge(this.at)
    this.air = secs; this.vx = (to.x - this.x) / secs; this.vz = (to.z - this.z) / secs + (GRAVITY * secs) / 2
  }

  // ---------- what happened ----------
  leap(combo: number) {
    const m = comboMult(combo) - 1
    this.run = combo; this.at++; this.dirty = true; this.falling = false
    if (this.trip > 0) this.pi.upright()
    this.trip = 0; this.cheer = Math.max(this.cheer, 0.35 + m * 0.2)
    if (this.calm) { this.say('land'); return }
    if (this.air <= 0) this.dust(4 + m)
    this.throwTo(HANG[m]); this.pi.flip(Math.max(0, m - 1), HANG[m] * 0.94); this.pi.kick(5 + m)
  }
  stumble() {
    this.run = 0; this.trip = TRIP; this.gasp = 1; this.cheer = 0; this.dirty = true; this.path = []
    const r = ROCKS[rockOf(this.levelAt(this.at))]
    if (!this.calm) {
      // The edge breaks off under it.
      this.bits.spray('chip', 9, this.x / U, 0, this.z / U, 2.2, [r.rock, r.cap, mix(r.rock, '#000000', 0.2)], 0.2, 0.7, 0.2)
      this.shake = 0.8
    }
    this.at = Math.max(0, this.at - 1)
    if (this.calm) { this.say('thud'); return }
    this.pi.upright(); this.falling = true; this.throwTo(FALL)
  }
  heart(n: number) {
    while (this.hearts > Math.max(0, n)) {
      const f = this.floats[--this.hearts], x = (this.x + f.x) / U, z = (this.z + f.z) / U
      this.bits.spray('paper', 9, x, 0, z, 2.6, HEARTS[this.hearts], 0.17, 0.9)
      this.bits.ring(x, 0, z, 0.8, '#ffffff', 0.3)
      this.say('pop')
    }
    if (n <= 0 && this.gone < 0) { this.gone = 0; this.vx = -95; this.vz = 190; if (this.calm) this.say('chute') }
    this.dirty = true
  }
  level(n: number) {
    const now = this.levels[this.levels.length - 1]
    if (n <= now.n) return
    this.look = { from: this.rocks[rockOf(now.n)], k: this.calm ? 1 : 0 }
    // The new rock starts on the ledge this answer jumps to.
    if (now.ledge >= this.at) now.n = this.flown = n
    else {
      this.levels.push({ ledge: this.at, n, up: this.calm ? 1 : 0 })
      if (this.calm) this.say('level')
    }
    this.cheer = 1; this.dirty = true
  }
  ghost(_gap: number) {}

  /** The level whose rock ledge i is made of. */
  levelAt(i: number) { let n = 1; for (const l of this.levels) if (l.ledge <= i) n = l.n; return n }
  private get rocks() { return this.dark ? NIGHTS : ROCKS }

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.trip <= 0 && this.cheer <= 0 && this.gasp <= 0 && this.home }
  /** Pi and the view are where they belong. */
  private get home() { const l = ledge(this.at); return this.x === l.x && this.z === l.z && this.view.x === l.x && this.view.z === l.z }

  update(dt: number) { for (this.left += dt; this.left >= 1 / 60 - 1e-9; this.left -= 1 / 60) this.step(1 / 60) }

  private step(d: number) {
    const was = this.trip + this.cheer + this.gasp
    this.trip = Math.max(0, this.trip - d); this.cheer = Math.max(0, this.cheer - d * 0.8); this.gasp = Math.max(0, this.gasp - d * 1.1)
    if (was > 0 && !(this.trip + this.cheer + this.gasp)) this.dirty = true
    this.look.k = Math.min(1, this.look.k + d * 1.3)
    if (this.calm) return this.slide(d)
    this.t += d; this.shake = Math.max(0, this.shake - d * 3.5); this.bits.update(d)
    if (this.gone >= 0) this.glide(d)
    else if (this.air > 0) {
      this.air -= d
      this.x += this.vx * d; this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.air <= 1e-9) this.land()
    }
    if (this.gone < 0 && !this.falling && this.trip <= 0) { this.path.push([this.x, this.z]); if (this.path.length > 26) this.path.shift() }
    const m = this.heat
    this.pi.step(d, this.gone > 0.3 ? 'sit' : this.falling || this.gone >= 0 ? 'flail' : this.air > 0 ? (m === 1 ? 'leap' : m === 2 ? 'star' : 'tuck') : this.trip > RISE ? 'sit' : this.trip > 0 ? 'star' : 'stand', this.t * 11, 0, this.air > 0 ? this.vz : 0)
    // On its toes while it waits, and more so on a streak.
    if (this.air <= 0 && this.trip <= 0 && this.t % (m > 1 ? 0.55 : 1.4) < d) this.pi.kick(m > 1 ? 2.4 : 1.2)
    for (const l of this.levels) if (l.ledge < this.at || (l.ledge === this.at && this.air <= 0)) l.up = Math.min(1, l.up + d * 3)
    this.floats.forEach((f, i) => {
      const [tx, tz] = FLOAT[i], pull = this.air > 0 ? 0.13 : 0
      f.vx += ((tx + Math.sin(this.t * 1.3 + i * 2) * 1.5 - this.vx * pull - f.x) * 60 - f.vx * 6) * d
      f.vz += ((tz + Math.sin(this.t * 1.7 + i) * 1.5 - clamp(this.vz, -200, 200) * pull * 0.35 - f.z) * 60 - f.vz * 6) * d
      f.x += f.vx * d; f.z += f.vz * d
    })
    const k = 1 - Math.exp(-d * 7)
    this.view.x += (this.x - this.view.x) * k; this.view.z += (this.z - this.view.z) * k
    // However fast the answers come, Pi stays in the picture.
    this.view.x = clamp(this.view.x, this.x - 70, this.x + 70); this.view.z = clamp(this.view.z, this.z - 34, this.z + 12)
  }
  private slide(d: number) {
    const to = ledge(this.at), go = (v: number, w: number, by: number) => (Math.abs(w - v) <= by ? w : v + Math.sign(w - v) * by)
    const far = Math.max(1, Math.abs(to.x - this.x) / ALONG)
    this.x = go(this.x, to.x, (ALONG / SLIDE) * d * far); this.z = go(this.z, to.z, (UP / SLIDE) * d * far)
    this.view = { x: this.x, z: this.z }
    this.pi.still(this.trip > 0 || this.gone >= 0 ? 'sit' : 'stand')
  }
  /** The last balloon is gone: a short drop, then a parachute, over the ledges it climbed. */
  private glide(d: number) {
    if (this.gone < OPENS && this.gone + d >= OPENS) this.say('chute')
    this.gone += d
    this.vz = this.gone < 0.32 ? this.vz - GRAVITY * d : this.vz + (-24 - this.vz) * Math.min(1, d * 9)
    this.x += this.vx * d; this.z += this.vz * d
    this.pi.upright()
  }
  private land() {
    const fell = this.falling, top = this.levels[this.levels.length - 1]
    this.say(fell ? 'thud' : 'land')
    if (!fell && top.ledge <= this.at && top.n > this.flown) { this.flown = top.n; this.say('level') }
    this.place(); this.pi.upright()
    this.pi.kick(-7 - this.heat); this.dust(fell ? 8 : 4 + this.heat)
    if (fell) { this.shake = 0.6; return }
    if (this.heat > 2) { this.bits.ring(this.x / U, 0, this.z / U, 0.7, '#ffffffcc', 0.35); this.bits.spray('star', this.heat * 2, this.x / U, 0, this.z / U, 2.2, ['#ffc83d', '#ffffff', '#ff8fb8'], 0.12, 0.5) }
    const l = this.levels.find(q => q.ledge === this.at)
    if (l && l.n > 1 && l.up === 0) this.bits.spray('paper', 16, (this.x + 10) / U, 0, this.z / U + 0.7, 2.6, ['#7b61ff', '#ff8fb8', '#ffc83d', '#6fd3ff'], 0.14, 1.1)
  }
  private dust(n: number) { this.bits.spray('puff', n, this.x / U, 0, this.z / U + 0.08, 0.9, [this.dark ? '#cbb6c8' : '#ffffff'], 0.13, 0.4) }

  // ---------- paint ----------
  private mood(): Mood {
    if (this.gone >= 0) return this.gone > 0.45 || this.calm ? 'brave' : 'terror'
    if (this.falling) return 'terror'
    if (this.trip > 0) return 'dizzy'
    if (this.air > 0 || this.cheer > 0.25 || this.heat > 2) return 'happy'
    return this.hearts === 1 ? 'scared' : 'ok'
  }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    const hx = Math.round(w * 0.5), X = (x: number) => hx + x - this.view.x, Y = (z: number) => FEET - (z - this.view.z)
    c.save()
    if (this.shake > 0) c.translate(Math.sin(this.t * 71) * this.shake * 2, Math.sin(this.t * 93) * this.shake * 2)
    this.backdrop(c, w, h)
    this.cliff(c, w, h, X, Y)
    const x = X(this.x), y = Y(this.z)
    if (this.heat > 2 && !this.calm) ribbon(c, this.path.map(([a, b]) => [X(a), Y(b) - 19] as const), this.heat)
    if (this.gone < 0) { const under = this.air > 0 ? clamp(1 - (this.z - ledge(this.at).z) / 60, 0.4, 1) : 1; ball(c, x, Y(this.air > 0 ? Math.min(this.z, ledge(this.at).z) : this.z) + 1, 15 * under, 3.4 * under, '#2a1f5c33') }
    for (let i = this.hearts - 1; i >= 0; i--) { const f = this.floats[i], [px, pz] = FLOAT[i], q = this.calm ? { x: px, z: pz } : f; balloon(c, x + q.x, y - q.z, x - 9, y - 21, HEARTS[i][0], HEARTS[i][1], clamp((q.x - px) * 0.03, -0.5, 0.5)) }
    const open = this.gone < 0 ? 0 : this.calm ? 1 : clamp((this.gone - OPENS) / 0.18, 0, 1), swing = open && !this.calm ? Math.sin(this.gone * 5) * 0.13 : 0
    c.save()
    if (swing) { c.translate(x, y - 60); c.rotate(swing); c.translate(-x, 60 - y) }
    if (open) chute(c, x, y - 33, open)
    // It looks up at where it's going.
    paintRunner(c, this.pi, x, y, SIZE, { mood: this.mood(), look: { x: 0.8, y: this.gone >= 0 || this.falling ? 0.7 : -0.6 }, heat: this.heat, go: this.air > 0 ? 0.8 : 0, t: this.t, beat: 0, calm: this.calm })
    c.restore()
    if (this.gone < 0 && this.trip > 0 && !this.falling) orbit(c, x + 4, y - 35, this.t, clamp(this.trip / RISE, 0, 1))
    const eye: Eye = { cos: 0.3, p: (a, b, z = 0) => ({ x: X(a * U), y: Y(z * U) + b * U * 0.2, f: U }) }
    this.bits.draw(c, eye)
    c.restore()
  }

  private backdrop(c: Ctx, w: number, h: number) {
    const n = this.levels[this.levels.length - 1].n, to = this.rocks[rockOf(n)], a = this.look.from, k = this.look.k
    const sky = a && k < 1 ? mix(a.sky, to.sky, k) : to.sky, far = a && k < 1 ? mix(a.far, to.far, k) : to.far
    c.fillStyle = sky; c.fillRect(-4, -4, w + 8, h + 8)
    // Peaks sink away as you climb, and never quite go.
    const high = Math.max(0, this.view.z), sink = 34 * (1 - Math.exp(-high / 500))
    const each = (gap: number, slow: number, go: (x: number, i: number) => void) => { const s = this.view.x * slow; for (let i = Math.floor(s / gap) - 1; i * gap - s < w + gap; i++) go(i * gap - s, i) }
    each(88, 0.1, (x, i) => {
      const t = 30 + rand(i + 4) * 22 + sink
      c.fillStyle = far; c.beginPath(); c.moveTo(x - 62, h + 4); c.lineTo(x - 7, t + 5); c.quadraticCurveTo(x, t - 3, x + 7, t + 5); c.lineTo(x + 62, h + 4); c.closePath(); c.fill()
      c.fillStyle = this.dark ? '#ffffff22' : '#ffffffaa'; c.beginPath(); c.moveTo(x - 14, t + 12); c.lineTo(x - 7, t + 5); c.quadraticCurveTo(x, t - 3, x + 7, t + 5); c.lineTo(x + 14, t + 12); c.lineTo(x + 5, t + 9); c.lineTo(x, t + 14); c.lineTo(x - 5, t + 9); c.closePath(); c.fill()
    })
    // Clouds come down past you.
    each(104, 0.28, (x, i) => { const y = ((rand(i + 9) * 130 + high * 0.3) % 130) - 16, col = this.dark ? '#ffffff1c' : '#ffffffd9'; ball(c, x, y, 19, 6, col); if (!this.dark) { ball(c, x + 6, y - 4, 10, 7, col); ball(c, x - 7, y - 3, 7, 5, col) } })
  }

  private cliff(c: Ctx, w: number, h: number, X: (x: number) => number, Y: (z: number) => number) {
    const mid = Math.round(this.view.x / ALONG), n = Math.ceil(w / 2 / ALONG) + 2
    // From the far steps to the near ones, so each stands in front of the one above it.
    for (let i = mid + n; i >= mid - n; i--) {
      const l = ledge(i), x = X(l.x) - BACK, x1 = X(ledge(i + 1).x) - BACK + 9, y = Y(l.z), lv = this.levelAt(i), r = this.rocks[rockOf(lv)], dark = mix(r.rock, this.dark ? '#000000' : '#6b2f4f', 0.22)
      if (y > h + 6) continue
      c.fillStyle = r.rock; c.beginPath(); c.moveTo(x, h + 8); c.lineTo(x, y + 6); c.quadraticCurveTo(x, y, x + 7, y); c.lineTo(x1, y); c.lineTo(x1, h + 8); c.closePath(); c.fill()
      // The side that faces away from the light, and a few cracks.
      if (i > 0) { c.fillStyle = dark; c.beginPath(); c.moveTo(x, h + 8); c.lineTo(x, y + 6); c.lineTo(x + 6, y + 9); c.lineTo(x + 4, y + 20); c.lineTo(x + 7, h + 8); c.closePath(); c.fill() }
      line(c, 2, dark, () => { for (const q of [0, 1]) { const cx = x + 16 + rand(i * 3 + q) * 26, cy = y + 13 + q * 15; c.moveTo(cx, cy); c.lineTo(cx + 7, cy + 2) } })
      // What grows on top, hanging over the edge.
      c.fillStyle = r.cap; c.beginPath(); c.moveTo(x - 2, y + 5); c.quadraticCurveTo(x - 3, y - 2, x + 6, y - 2); c.lineTo(x1, y - 2); c.lineTo(x1, y + 3)
      for (let q = x1; q > x + 6; q -= 9) c.quadraticCurveTo(q - 4.5, y + 9 + rand(i + Math.round((x1 - q) / 9)) * 3, q - 9, y + 3)
      c.lineTo(x - 2, y + 5); c.closePath(); c.fill()
      const start = this.levels.find(q => q.ledge === i && q.n > 1)
      if (start) flag(c, X(l.x) + 21, y - 1, start.n, this.calm ? 1 : start.up, this.t)
      else if (i % 3 === 1) {
        const near = Math.abs(i - this.at) < 4, wild = near ? this.cheer : 0, beat = this.t * (3 + wild * 10) + i
        fan(c, Math.floor(rand(i + 40) * 6), this.gasp > 0.15 && near ? 'terror' : wild > 0.15 ? 'happy' : 'ok', X(l.x) + 24, y - 1, this.calm ? 0 : Math.abs(Math.sin(beat)) * (0.6 + wild * 8), 0)
      } else if (i % 3 === 2 || i <= 0) { c.save(); c.translate(X(l.x) + 25, y - 1); c.scale(0.8, 0.8); prop(c, r.prop, r.leaf, r.leaf, this.calm ? 0 : Math.sin(this.t * 1.7 + i) * 0.05, i); c.restore() }
    }
  }
}

export const climbStrip: MakeScene = l => new ClimbStrip(l)
