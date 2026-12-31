import type { Cue } from '../lib/drillSound'
import { comboMult } from '../lib/game'
import type { Op } from '../lib/problems'
import { ball, line, type Ctx, type Mood } from './chaserArt'
import { boat, fish, island, palm, rainbow, stone, type Stone } from './pathArt'
import { fan, flag, mix, orbit, rays, ribbon } from './runArt'
import { GRAVITY, paintRunner, rand, RISE, Runner, TRIP, type Look, type MakeScene, type Scene } from './runStrip'
import { Bits, type Eye } from './show/bits'
import { clamp, ease, lerp } from './show/clock'

/**
 * Daily Mix's strip: the day's set as stepping stones over a lake, from dawn
 * to sunset, with a flag on the far shore. Every answer is one stone on. A
 * right one lights the stone in its operation's colour; a miss leaves it grey
 * and Pi wet. At the end the view draws back over the whole path.
 *
 * A stone only shows its operation once it has been answered, so the strip
 * never says what comes next.
 */

/** What the page knows: the set, and how each answer went so far (a strip can appear in the middle of a run). */
export interface Trail { ops: readonly Op[]; soFar(): readonly boolean[] }
/** How long the finish needs, in ms, from the last answer to the results. */
export const FINISH_MS = 2400

const GAP = 60, SIZE = 0.36, U = 34
/** Where a stone's top is, and where the water begins. */
const TOP = 78, SHORE = 50
/** The highest Pi's feet go, so that its head stays in the picture. */
const CEILING = 34
const HANG = [0.38, 0.42, 0.48, 0.52] as const
const SLIP = 0.3
/** Seconds after Pi is ashore: the flag goes up, then the view draws back. */
const RAISE = 0.35, BACK = [0.4, 1] as const
/** When the rainbow of a flawless set begins to show. */
const BOW = BACK[1] - 0.22

/** From dawn to sunset: the sky, the hills and the water. */
const DAY = [
  ['#ffe6dc', '#e9cfd8', '#a9e0dc'], ['#dff4ff', '#c5e6dc', '#8fdfe0'], ['#d6f1ff', '#bfe6cf', '#7fdbe2'], ['#fff1cf', '#e6ddb0', '#93dccb'], ['#ffd3c4', '#e0a9bd', '#c7b0de'],
] as const
const PLUM = ['#36213f', '#2b1833', '#2b1833'] as const, DIM = [0.84, 0.72, 0.76] as const
const NIGHT = DAY.map(d => d.map((q, i) => mix(q, PLUM[i], DIM[i])))
/** The colours at `k`, 0 for dawn to 1 for sunset. */
export function hour(k: number, dark: boolean) {
  const set = dark ? NIGHT : DAY, p = clamp(k, 0, 1) * (set.length - 1), i = Math.min(set.length - 2, Math.floor(p))
  return [0, 1, 2].map(q => mix(set[i][q], set[i + 1][q], p - i))
}
const FISH = [['#ff9a6b', '#dd6f3a'], ['#ffd05e', '#d99a12'], ['#ff9fc4', '#cf5686']] as const
const BOATS = ['#ff6b8b', '#ffc83d', '#7b61ff', '#38bfa0'] as const

export class PathStrip implements Scene {
  dark: boolean
  calm: boolean
  t = 0
  run = 0
  trip = 0
  /** How many are answered: the stone Pi is on, or on its way to. */
  at = 0
  readonly stones: { op: Op; state: Stone; dip: number; v: number }[]
  /** Where Pi is, counted in stones, and how high. */
  u = 0
  z = 0
  air = 0
  /** After the last stone Pi hops ashore by itself. */
  ashore = false
  /** Seconds since Pi came ashore, or -1. */
  end = -1
  /** The time of day, 0 to 1. */
  hour = 0
  readonly pi = new Runner()
  private readonly bits: Bits
  private vu = 0
  private vz = 0
  private view = 0
  private slipping = false
  private cheer = 0
  private gasp = 0
  private path: [number, number][] = []
  private jumpers: { u: number; t: number; kind: number }[] = []
  private left = 0
  private dirty = true

  private readonly say: (c: Cue) => void

  constructor(trail: Trail, l: Look, dice: () => number = Math.random) {
    this.say = l.say ?? (() => {}); this.dark = l.dark; this.calm = l.calm; this.bits = new Bits(dice); this.bits.calm = l.calm
    const been = trail.soFar()
    this.stones = trail.ops.map((op, i) => ({ op, state: i < been.length ? (been[i] ? 'right' : 'missed') : 'ahead', dip: 0, v: 0 }))
    this.at = this.u = this.view = Math.min(been.length, this.stones.length); this.hour = this.time
  }
  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.u = this.view = this.goal; this.z = this.vz = this.vu = this.air = this.trip = 0; this.slipping = false; this.hour = this.time; this.path = []; this.jumpers = []; this.pi.still('stand'); for (const s of this.stones) s.dip = s.v = 0 }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }
  private get heat() { return comboMult(this.run) }
  private get last() { return this.stones.length }
  /** The far shore's place on the path, one past the last stone, and where Pi belongs. */
  private get far() { return this.last + 1 }
  private get goal() { return this.ashore ? this.far : this.at }
  private get time() { return this.last ? this.at / this.last : 0 }
  get flawless() { return this.stones.every(s => s.state === 'right') }

  // ---------- what happened ----------
  leap(combo: number) {
    if (this.at >= this.last) return
    const m = comboMult(combo) - 1
    this.run = combo; this.dirty = true; this.cheer = Math.max(this.cheer, 0.4 + m * 0.2)
    if (this.trip > 0) this.pi.upright()
    this.trip = 0; this.slipping = false
    this.stones[this.at++].state = 'right'
    if (this.calm) { this.say('land'); return }
    if (this.air <= 0) { this.splash(3 + m, 1.2); this.push(this.at - 1, -40) }
    this.throwTo(HANG[m]); this.pi.flip(Math.max(0, m - 1), this.air * 0.94)
    // On a hot streak a fish jumps along.
    if (m > 1) this.jumpers.push({ u: this.at - 0.75, t: 0, kind: this.at % FISH.length })
  }
  stumble() {
    if (this.at >= this.last) return
    this.run = 0; this.trip = TRIP; this.gasp = 1; this.cheer = 0; this.dirty = true; this.path = []
    this.stones[this.at++].state = 'missed'
    if (this.calm) { this.say('thud'); return }
    this.pi.upright(); this.slipping = true; this.throwTo(SLIP)
  }
  heart(_n: number) {}
  level(_n: number) {}
  ghost(_gap: number) {}

  /** Off to its stone from wherever Pi is. */
  private throwTo(want: number) {
    let secs = want
    const up = () => -this.z / secs + (GRAVITY * secs) / 2
    // Thrown again in mid-air it could leave the strip, so that throw is a shorter one.
    while (up() > 0 && this.z + up() ** 2 / (2 * GRAVITY) > CEILING) secs *= 0.92
    this.air = secs; this.vu = (this.goal - this.u) / secs; this.vz = up()
  }
  /** Pushes the stone that answer n is on; the shores don't move. */
  private push(n: number, by: number) { if (n > 0 && n <= this.last) this.stones[n - 1].v += by }

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.trip <= 0 && this.cheer <= 0 && this.gasp <= 0 && this.u === this.goal && this.hour === this.time && (this.at < this.last || this.end > BACK[1]) }
  update(dt: number) { for (this.left += dt; this.left >= 1 / 60 - 1e-9; this.left -= 1 / 60) this.step(1 / 60) }

  private step(d: number) {
    const was = this.trip + this.cheer + this.gasp, end = this.end
    this.trip = Math.max(0, this.trip - d); this.cheer = Math.max(0, this.cheer - d * 0.8); this.gasp = Math.max(0, this.gasp - d * 1.1)
    if (was > 0 && !(this.trip + this.cheer + this.gasp)) this.dirty = true
    const go = (v: number, w: number, by: number) => (Math.abs(w - v) <= by ? w : v + Math.sign(w - v) * by)
    this.hour = go(this.hour, this.time, d * 0.12)
    if (this.last > 0 && this.at === this.last && this.trip <= 0 && this.air <= 0 && this.u === this.goal) {
      if (this.ashore) this.end = this.end < 0 ? 0 : this.end + d
      else { this.ashore = true; if (!this.calm) { this.push(this.last, -40); this.throwTo(HANG[0]) } }
    }
    if (end < 0 && this.end >= 0) this.say('flag')
    if (this.flawless && end < BOW && this.end >= BOW) this.say('rainbow')
    if (this.calm) {
      this.u = this.view = go(this.u, this.goal, d * 4 * Math.max(1, Math.abs(this.goal - this.u))); this.pi.still(this.trip > 0 ? 'sit' : this.end >= 0 ? 'star' : 'stand')
      if (this.end >= 0 && this.end <= BACK[1] + 0.1) this.dirty = true
      return
    }
    this.t += d; this.bits.update(d)
    if (this.air > 0) {
      this.air -= d; this.u += this.vu * d; this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.air <= 1e-9) this.land()
    }
    if (this.end >= 0) this.party(end, d)
    if (!this.slipping && this.trip <= 0) { this.path.push([this.u, this.z]); if (this.path.length > 26) this.path.shift() }
    const m = this.heat, down = this.trip > 0
    this.pi.step(d, this.slipping ? 'flail' : this.air > 0 ? (m === 1 ? 'leap' : m === 2 ? 'star' : 'tuck') : down ? (this.trip > RISE ? 'sit' : 'star') : this.end >= 0 ? 'star' : 'stand', this.t * 11, 0, this.air > 0 ? this.vz : 0)
    if (this.air <= 0 && !down && this.t % (m > 1 || this.end >= 0 ? 0.5 : 1.4) < d) this.pi.kick(this.end >= 0 ? 4 : m > 1 ? 2.4 : 1.2)
    for (const s of this.stones) { s.v += (-240 * s.dip - 7 * s.v) * d; s.dip = clamp(s.dip + s.v * d, -9, 4) }
    for (const j of this.jumpers) j.t += d
    this.jumpers = this.jumpers.filter(j => j.t < 0.75)
    this.view += (this.u - this.view) * (1 - Math.exp(-d * 7)); this.view = clamp(this.view, this.u - 1.2, this.u + 1.2)
  }
  /** Ashore: confetti with the flag, then the stones hop one after another. */
  private party(was: number, d: number) {
    const now = this.end, passed = (at: number) => was < at && now >= at
    this.cheer = Math.max(this.cheer, 0.6)
    if (passed(RAISE)) this.bits.spray('paper', this.flawless ? 40 : 24, (this.far * GAP + 16) / U, 0, 1.5, 3.4, ['#7b61ff', '#ff8fb8', '#ffc83d', '#6fd3ff', '#5fd39a'], 0.17, 1.2)
    this.stones.forEach((s, i) => { if (s.state === 'right' && now - d < 0.8 + i * 0.03 && now >= 0.8 + i * 0.03) s.v += 95 })
  }
  private land() {
    const slip = this.slipping
    this.say(slip ? 'thud' : 'land')
    this.air = this.z = this.vz = this.vu = 0; this.u = this.goal; this.slipping = false
    this.pi.upright(); this.pi.kick(-6 - this.heat); this.push(this.goal, slip ? -170 : -70 - this.heat * 12)
    this.splash(slip ? 16 : 4 + this.heat, slip ? 3 : 1.6)
    if (!slip && this.heat > 2) this.bits.spray('star', this.heat * 2, this.X(this.u), 0, 0.1, 2.2, ['#ffc83d', '#ffffff', '#ff8fb8'], 0.12, 0.5)
  }
  private splash(n: number, speed: number) {
    const x = this.X(this.u)
    this.bits.ring(x, 0, -0.2, 0.5 + speed * 0.12, '#ffffffbb', 0.4)
    if (!this.ashore) this.bits.spray('puff', n, x, 0, -0.1, speed, ['#ffffff', '#c9f3ff'], 0.09, 0.45)
  }
  private X(u: number) { return (u * GAP) / U }

  // ---------- paint ----------
  private mood(): Mood {
    if (this.slipping) return 'terror'
    if (this.trip > 0) return 'dizzy'
    return this.air > 0 || this.end >= 0 || this.cheer > 0.3 || this.heat > 2 ? 'happy' : 'ok'
  }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    // The view draws back until the whole path fits.
    const k = this.end < 0 ? 0 : this.calm ? (this.end > BACK[0] ? 1 : 0) : ease(clamp((this.end - BACK[0]) / (BACK[1] - BACK[0]), 0, 1))
    const s = lerp(1, (w - 78) / (this.far * GAP), k), big = lerp(1, 0.62, k), mid = lerp(this.view, this.far / 2, k), cx = lerp(w * 0.42, w / 2 - 14, k)
    // Seen from afar the shore stands clear of the last stone, so that one shows too.
    const X = (u: number) => cx + (u - mid) * GAP * s + clamp(u - this.last, 0, 1) * 16 * k
    const [sky, hill, sea] = hour(this.hour, this.dark)
    c.save()
    this.backdrop(c, w, h, sky, hill, sea)
    if (this.flawless && k > 0) rainbow(c, (X(0) + X(this.far)) / 2, TOP - 2, (X(this.far) - X(0)) / 2, 47, this.calm ? 1 : clamp((this.end - BACK[1] + 0.25) / 0.4, 0, 1))
    if (k < 1) this.boats(c, w, 1 - k)
    for (let i = Math.max(0, Math.floor(mid - w / GAP / s)); i <= this.last; i++) {
      const x = X(i); if (x < -60 || x > w + 60) continue
      if (i === 0) { this.at0(c, x, lerp(1, 0.5, k)); continue }
      const q = this.stones[i - 1]
      c.save(); c.translate(x, TOP - q.dip * big + (this.calm ? 0 : Math.sin(this.t * 1.8 + i) * 0.7)); c.scale(lerp(1, 0.33, k), lerp(1, 0.55, k)); stone(c, q.op, q.state, this.dark, k > 0.5); c.restore()
    }
    this.shore(c, X(this.far), big)
    for (const j of this.jumpers) { const a = j.t / 0.75, f = FISH[j.kind]; c.save(); c.translate(X(j.u + a * 0.9), 92 - Math.sin(a * Math.PI) * 38); c.rotate(-1 + a * 2); c.scale(0.8, 0.8); fish(c, f[0], f[1], Math.sin(this.t * 30)); c.restore() }
    const x = X(this.u), under = this.air <= 0 && this.at > 0 && !this.ashore ? this.stones[this.at - 1].dip : 0, y = TOP - (this.z + under) * big + (this.end >= 0 ? -2 * big : 0)
    if (this.heat > 2 && !this.calm && k === 0) ribbon(c, this.path.map(([a, b]) => [X(a), TOP - b - 19] as const), this.heat)
    ball(c, x, TOP + 0.5, 13 * big * clamp(1 - this.z / 70, 0.4, 1), 2.8 * big, '#2a1f5c33')
    const wet = this.trip > RISE && !this.slipping
    paintRunner(c, this.pi, x, y, SIZE * big, {
      mood: this.mood(), look: { x: this.end >= 0 ? 0 : 0.9, y: this.slipping ? 0.7 : 0 }, heat: this.heat, go: this.air > 0 ? 0.8 : 0, t: this.t, beat: 0, calm: this.calm,
      // Up it comes with a fish on its head.
      gear: wet ? g => { g.save(); g.translate(4, -86); g.scale(2.4, 2.4); g.rotate(this.calm ? 0 : Math.sin(this.t * 14) * 0.25); fish(g, FISH[this.at % 3][0], FISH[this.at % 3][1], this.calm ? 0 : Math.sin(this.t * 28)); g.restore() } : undefined,
    })
    if (this.trip > 0 && this.air <= 0) orbit(c, x + 2, y - 36, this.t, clamp(this.trip / RISE, 0, 1))
    const eye: Eye = { cos: 0.3, p: (a, b, z = 0) => ({ x: X((a * U) / GAP), y: TOP + b * U * 0.2 - z * U, f: U }) }
    this.bits.draw(c, eye)
    c.restore()
  }

  /** The near shore, where Pi starts. */
  private at0(c: Ctx, x: number, k: number) {
    c.save(); c.translate(x, TOP); c.scale(-k, k); island(c, this.dark); c.translate(22, -1); palm(c, this.calm ? 0 : Math.sin(this.t * 1.3)); c.restore()
  }
  private shore(c: Ctx, x: number, k: number) {
    if (x > 460) return
    const up = this.end < 0 ? 0 : this.calm ? 1 : ease(clamp(this.end / RAISE, 0, 1))
    c.save(); c.translate(x, TOP); c.scale(k, k); island(c, this.dark)
    fan(c, 1, this.cheer > 0.3 ? 'happy' : 'ok', 33, -1, this.calm ? 0 : Math.abs(Math.sin(this.t * 9)) * this.cheer * 8, 0)
    c.translate(15, -1); c.scale(1.35, 1.35); line(c, 2.6, '#ffffff', () => { c.moveTo(0, 0); c.lineTo(0, -28) }); flag(c, 0, 0, this.last, up, this.calm ? 0 : this.t); c.restore()
  }
  private boats(c: Ctx, w: number, a: number) {
    const span = 150, s = this.view * GAP * 0.55
    c.globalAlpha = a
    for (let i = Math.floor(s / span) - 1; i * span - s < w + span; i++) {
      const x = i * span - s + 60 + rand(i + 5) * 40, y = 64 + (this.calm ? 0 : Math.sin(this.t * 1.6 + i) * 1)
      const n = ((i % BOATS.length) + BOATS.length) % BOATS.length
      fan(c, (n + 2) % 6, this.gasp > 0.15 ? 'terror' : this.cheer > 0.2 ? 'happy' : 'ok', x, y - 5, this.calm ? 0 : Math.abs(Math.sin(this.t * 10 + i)) * this.cheer * 7, 0)
      c.save(); c.translate(x, y); if (!this.calm) c.rotate(Math.sin(this.t * 1.3 + i) * 0.06); boat(c, BOATS[n]); c.restore()
    }
    c.globalAlpha = 1
  }
  private backdrop(c: Ctx, w: number, h: number, sky: string, hill: string, sea: string) {
    const k = this.hour, still = this.calm ? 0 : this.t
    c.fillStyle = sky; c.fillRect(0, 0, w, h)
    // The sun comes up on the left and goes down on the right.
    const sx = w * lerp(0.14, 0.84, k), sy = SHORE + 1 - Math.sin(lerp(0.12, 0.93, k) * Math.PI) * 35
    if (this.end >= 0) rays(c, sx, sy, this.t, clamp(this.calm ? 1 : this.end * 2, 0, 1), this.dark ? '#ffd36b44' : '#ffffff88')
    const warm = Math.abs(k - 0.45) * 1.8; ball(c, sx, sy, 12, 12, mix('#ffdf7a', this.dark ? '#e08a72' : '#ff9a76', clamp(warm, 0, 1)))
    for (let i = 0; i < 4; i++) { const span = w + 80, x = (((i * span) / 4 + rand(i) * 40 + still * 2.5 - this.view * 6) % span + span) % span - 40, y = 13 + rand(i + 5) * 20, col = this.dark ? '#ffffff16' : '#ffffffd0'; ball(c, x, y, 17, 5.5, col); if (!this.dark) ball(c, x + 5, y - 4, 9, 6, col) }
    const s = this.view * 9; for (let i = Math.floor(s / 90) - 1; i * 90 - s < w + 90; i++) ball(c, i * 90 - s + rand(i + 6) * 30, SHORE + 3, 62, 12 + rand(i + 9) * 13, hill)
    c.fillStyle = sea; c.fillRect(0, SHORE, w, h - SHORE)
    c.fillStyle = this.dark ? '#ffffff0d' : '#ffffff40'; c.fillRect(0, SHORE, w, 2)
    // The sun on the water, and the ripples.
    for (let i = 0; i < 4; i++) ball(c, sx + Math.sin(still * 2 + i * 2) * 2, SHORE + 4 + i * 5, 11 - i * 2, 1.3, this.dark ? '#ffd9a03a' : '#fff6d8aa')
    line(c, 1.5, this.dark ? '#ffffff1c' : '#ffffff80', () => { for (let i = 0; i < 14; i++) { const near = i % 3, span = w + 40, x = ((i * 47 - this.view * GAP * (0.55 + near * 0.22) + Math.sin(still + i) * 3) % span + span) % span - 20, y = 58 + near * 14 + rand(i) * 6; c.moveTo(x, y); c.quadraticCurveTo(x + 5, y - 2, x + 10, y) } })
  }
}

export const pathStrip = (trail: Trail): MakeScene => l => new PathStrip(trail, l)
