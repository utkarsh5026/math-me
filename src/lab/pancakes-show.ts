import { ball, line, type Ctx, type Mood } from '../components/chaserArt'
import { Bits } from '../components/show/bits'
import { Cam } from '../components/show/camera'
import { clamp, Clock, ease, lerp } from '../components/show/clock'
import { box, poly } from '../components/show/solids'
import { flip } from '../lib/pancakes'
import { seeded } from '../lib/rng'
import { drawCook, drawPancake, number, oval, plate, pour, spot, steam, type Disc } from './pancakes-art'

/**
 * Lab: Pancakes as soft, heavy things, in three looks on one engine
 * (docs/feel, Pancakes). `flip` in src/lib/pancakes.ts decides every flip
 * first and this only stages it, so `stack` is always right already. A new
 * flip never waits: whatever is still in the air is thrown again from there.
 *
 * cook: Pi looks over the stack from behind and the pancakes turn over one
 * after another. toss: Pi rides on top and the whole lot goes over as one.
 * carry: Pi holds the plate up from below and its knees take every landing.
 */
export type Look = 'cook' | 'toss' | 'carry'
export type Tell =
  | { k: 'deal'; i: number } | { k: 'slide' } | { k: 'slap' } | { k: 'throw'; load: number } | { k: 'land'; i: number; heavy: number } | { k: 'slam'; load: number }
  | { k: 'home' } | { k: 'silly' } | { k: 'sorted'; par: boolean } | { k: 'fall' } | { k: 'butter' } | { k: 'syrup' } | { k: 'catch' } | { k: 'plop'; load: number } | { k: 'yawn' } | { k: 'spent' }

export interface Options {
  stack: readonly number[]; par: number; look: Look
  quick?: boolean; calm?: boolean; dark?: boolean; faces?: boolean
  /** Pretend this finish was over par. */
  over?: boolean
  tell?: (e: Tell) => void
  make?: (w: number, h: number) => HTMLCanvasElement
}

/** One pancake's trip through the air. */
interface Flight { t: number; dur: number; z: number; y: number; x: number; th: number; turn: number; high: number; mid: number; dip: number; quiet?: boolean }
interface Body {
  v: number; r: number; x: number; y: number; z: number; th: number; side: number
  /** Squash and how fast it changes; the hanging edges' spring; the gap under it. */
  s: number; sv: number; f: number; fv: number; up: number; uv: number
  /** Where it stops being held up (distance from the middle), how fast it falls away from there, and how far it has settled on what's below. */
  g: number; c: number; set: number; lag: number; fl: Flight | null
  sag: Float64Array
}

const TAU = Math.PI * 2, TILT = Math.acos(0.13), N = 4, HALF = 2.32, STEPS = 24, REACH = 2.4
/** How tall the canvas should be for a width. */
export const showHeight = (w: number) => Math.round(w * 1.18)
const camera = (w: number, h: number) => { const cam = new Cam(N, TILT, 11), H = (h / w) * HALF * 2; cam.fit(w, h, [[2 - HALF, 2, 0], [2 + HALF, 2, 0], [2, 4.4, -0.05], [2, 2, H - 0.62]]); return cam }
const WALL = { day: ['#d8f5ec', '#a5e0d2'], night: ['#4a2c42', '#2a1628'] }, TILE = { day: '#ffffff66', night: '#ffffff0f' }
const COUNTER = { day: ['#fff4e4', '#ffb3c7', '#e27f9d'], night: ['#8b6a7c', '#6d3f5c', '#4a2843'] }

export class PancakeShow {
  o: Options
  /** The truth: sizes from the top, and the flips made. */
  stack: number[]
  hist: number[] = []
  state: 'play' | 'sorted' = 'play'
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(11)
  private cam: Cam
  private body = new Map<number, Body>()
  private want: number | null = null
  /** The spatula: how far it is pulled out (0 is under the pancakes), and where. */
  private spat = { k: 1, out: 1, z: 0 }
  private lean = 0
  private leanV = 0
  private way = 1
  private zoom = 1
  private air = 0
  /** Pi: how low it ducks or bends, how high it jumps, its face, and what it does while you think. */
  private pi = { dip: 0, dv: 0, z: 0, spin: 0, mood: null as Mood | null, hold: 0, blink: 2, look: 0, lookY: 0, up: 0, flat: 0, fl: null as null | { t: number; dur: number; high: number; z: number; turns: number; load: number } }
  private quiet = 0
  private fid: { k: Mood; t: number; dur: number } | null = null
  private butter: { z: number; s: number; v: number; on: boolean; tip: number } | null = null
  private run = 0
  private cheer = 0
  private W = 1
  private H = 1
  private readonly T: number
  /** The load of the flip in the air, and how many still have to land. */
  private flight = { load: 0, left: 0, k: 0 }

  constructor(o: Options) {
    this.o = o; this.stack = [...o.stack]; this.bits = new Bits(this.dice); this.cam = camera(100, 118)
    const n = o.stack.length
    const low = o.look === 'cook' ? 1 : 0.92
    this.T = low * (n <= 5 ? 0.54 : n <= 7 ? 0.47 : 0.41)
    for (const v of o.stack) this.body.set(v, { v, r: this.size(v), x: 0, y: 0, z: 0, th: 0, side: 0, s: 0, sv: 0, f: 1, fv: 0, up: 0, uv: 0, g: 2, c: 0, set: 1, lag: 0, fl: null, sag: new Float64Array(STEPS + 1) })
    this.setLook(!!o.dark, !!o.calm)
    this.settle(1)
    if (!o.quick && !o.calm) this.deal()
  }

  private get n() { return this.stack.length }
  /** The same widths as before: the smallest about two fifths of the biggest. */
  private size(v: number) { return 2 * (0.34 + (0.66 * v) / this.o.stack.length) }
  private get base() { return this.o.look === 'carry' ? 1.12 - this.pi.dip * 0.5 : 0.2 }
  /** Where a word goes: over the stack, and over Pi when Pi stands on it. */
  private get above() { return this.top + (this.o.look === 'carry' ? 0.85 : 1.75) }
  private get top() { return this.base + this.n * this.T }
  get busy() { return this.clock.busy || this.air > 0 }
  /** How much of the stack's weight the top k + 1 pancakes are, 0 to 1. */
  private load(k: number, s = this.stack) { const w = (a: readonly number[]) => a.reduce((t, v) => t + this.size(v) ** 2, 0); return w(s.slice(0, k + 1)) / w(s) }
  private tell(e: Tell) { this.o.tell?.(e) }
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.back = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm }
  private face(m: Mood | null, s = 0.7) { this.pi.mood = m; this.pi.hold = s; this.fid = null }

  // ---------- what the player does ----------

  /** The spatula goes under pancake k (or away, with null) and what's above hangs over its ends. */
  lift(k: number | null) {
    if (this.state !== 'play' || k === this.want) return
    if (k !== null && k > 0) this.tell({ k: this.want ? 'slap' : 'slide' })
    this.want = k; this.quiet = 0; this.fid = null
  }

  /** Flips at k. The rules answer at once; the show catches up. False when it changed nothing. */
  go(k: number, undoing = false): boolean {
    if (this.state !== 'play') return false
    this.want = null
    if (k < 1) { this.silly(); return false }
    const load = this.load(k), moved = this.stack.slice(0, k + 1), first = !this.stack.slice(0, k + 1).some(v => this.body.get(v)!.fl)
    this.stack = flip(this.stack, k)
    if (undoing) this.hist.pop(); else this.hist.push(k)
    const done = !undoing && this.stack.every((v, i) => v === i + 1), par = done && this.hist.length <= this.o.par && !this.o.over
    if (done) this.state = 'sorted'
    this.quiet = 0; this.fid = null
    this.tell({ k: 'throw', load })
    this.flight = { load, left: moved.length, k }
    if (this.o.calm) { moved.forEach(v => { const b = this.body.get(v)!; b.fl = { t: 0, dur: 0.09, z: b.z, y: 0, x: b.x, th: 0, turn: 0, high: 0, mid: b.z, dip: 0 } }) }
    else this.launch(moved, k, load, first, undoing)
    const end = Math.max(...moved.map(v => { const f = this.body.get(v)!.fl!; return f.dur - f.t }))
    if (done) this.clock.at(end + (this.o.calm ? 0.02 : 0.1), () => this.sorted(par))
    else if (!undoing && this.hist.length === this.o.par) this.clock.at(end, () => { this.tell({ k: 'spent' }); this.face('scared', 1.6) })
    return true
  }

  undo() {
    if (this.state !== 'play' || !this.hist.length) return false
    return this.go(this.hist[this.hist.length - 1], true)
  }

  private launch(moved: number[], k: number, load: number, first: boolean, undoing: boolean) {
    const one = this.o.look === 'toss', n = this.n
    // Wind up: heavier takes longer to get going, dips deeper, and is in the air for longer.
    const wind = first ? 0.06 + 0.07 * load : 0, fast = undoing ? 0.72 : 1
    let floor = this.base; for (let j = n - 1; j > k; j--) floor += this.T
    const mid = floor + ((k + 1) * this.T) / 2, big = Math.max(...moved.map(v => this.size(v)))
    const lumpHigh = 0.55 + 0.5 * big + 0.35 * (1 - load), lumpTime = (0.4 + 0.3 * load) * fast
    moved.forEach((v, i) => {
      const b = this.body.get(v)!, light = 1 - b.r / 2
      const dur = one ? lumpTime + i * 0.012 : (0.32 + 0.12 * load + i * 0.052) * fast
      const high = one ? lumpHigh : 0.4 + 0.42 * b.r + light * 0.9 + i * 0.09
      // The lightest ones spin once more on their way.
      const turn = one ? (load < 0.22 ? 3 : 1) : light > 0.45 && k <= 3 ? 3 : 1
      b.fl = { t: -wind - (one ? 0 : i * 0.014), dur, z: b.z, y: b.y, x: b.x, th: b.th, turn, high, mid, dip: 0.05 + 0.2 * load }
      b.set = 0; b.fv += 6 * load
    })
    const peak = Math.max(...moved.map((v, i) => mid + this.body.get(v)!.fl!.high + (one ? ((k + 1) * this.T) / 2 : i * 0.05) + this.size(v) * 0.55))
    this.air = 1; this.lead = moved[0]
    this.roomFor = peak
    this.way = -this.way
    if (load > 0.2) this.leanV += this.way * 0.5 * load
    const p = this.pi
    if (one) p.fl = { t: -wind - 0.02, dur: lumpTime + 0.12 + 0.22 * load, high: 0.5 + 1.25 * load, z: p.z, turns: load > 0.75 ? 1 : 0, load }
    if (this.o.look === 'cook') { p.up = load > 0.45 ? 0 : 1; this.face(load > 0.45 ? 'terror' : 'happy', wind + lumpTime + 0.25) }
    if (one) this.face(load > 0.45 ? 'terror' : 'happy', p.fl!.dur + wind)
    if (this.o.look === 'carry') { p.dv += 2 + 5 * load; this.face(load > 0.45 ? 'shock' : 'ok', wind + 0.3) }
  }
  private roomFor = 0
  /** The one Pi stood on when the throw began. */
  private lead = 1

  /** Only the top one: it flops over where it is, and Pi doesn't know why either. */
  private silly() {
    const b = this.body.get(this.stack[0])!
    this.tell({ k: 'silly' }); this.quiet = 0
    if (this.o.calm) return
    if (!b.fl) { b.fl = { t: 0, dur: 0.42, z: b.z, y: 0, x: b.x, th: b.th, turn: 1, high: 0.55 + b.r * 0.3, mid: b.z + this.T / 2, dip: 0, quiet: true }; b.set = 0; this.air = 1; this.flight = { load: 0.05, left: 0, k: 0 } }
    if (this.o.look === 'toss') this.pi.fl = { t: 0, dur: 0.55, high: 0.5, z: this.pi.z, turns: 0, load: 0.03 }
    this.clock.at(0.42, () => { b.fv += 9; this.leanV += 0.5 * this.way; this.pi.up = 0.45 }); this.clock.at(1.15, () => { this.pi.up = 0 })
    this.face('brave', 1.2)
  }

  // ---------- scenes ----------

  /** A new stack: they drop onto the plate one by one. */
  private deal() {
    const n = this.n
    this.stack.forEach((v, i) => {
      const b = this.body.get(v)!, j = n - 1 - i
      b.z = 8; b.set = 0; b.fl = { t: -0.12 - j * 0.075, dur: 0.24, z: 5.6 + this.T * j, y: 0, x: 0, th: 0, turn: 0, high: 0, mid: 0, dip: 0 }
    })
    this.air = 1; this.flight = { load: 0.2, left: 0, k: 0 }; this.roomFor = 0
    this.face('happy', 0.9)
    if (this.o.look === 'toss') { this.pi.z = 9; this.pi.fl = { t: -0.25 - n * 0.075, dur: 0.4, high: 0, z: 7, turns: 0, load: 0.4 } }
  }

  /** Sorted. At par the butter falls in slow motion; over par there is only syrup. */
  private sorted(par: boolean) {
    this.tell({ k: 'sorted', par }); this.pi.up = 1; this.cheer = 1; this.face('happy', 99)
    if (this.o.calm) { this.run = 1; if (par) this.butter = { z: 0, s: 0, v: 0, on: true, tip: 0 }; this.tell({ k: 'syrup' }); this.bits.shout(par ? 'PERFECT!' : 'Yum!', 2, 2, this.above, par ? 34 : 28, '#ffc83d', 1.6); return }
    const flow = (at: number) => { this.clock.at(at, () => this.tell({ k: 'syrup' })); this.clock.act(at, 1.15, k => { this.run = 1 - (1 - k) ** 1.7 }) }
    if (!par) { flow(0.1); this.clock.at(0.35, () => this.bits.shout('Yum!', 2, 2, this.above, 28, '#ffc83d', 1.1)); return }
    const b: NonNullable<typeof this.butter> = { z: 3.4, s: 0, v: 0, on: false, tip: 0.6 }; this.butter = b
    this.tell({ k: 'fall' }); this.face('drool', 1)
    this.clock.act(0, 0.95, k => { b.z = 3.4 * (1 - k * k) ; b.tip = 0.6 * (1 - k) })
    this.clock.at(0.95, () => {
      b.z = 0; b.on = true; b.v = -6; b.tip = 0; this.tell({ k: 'butter' }); this.clock.freeze(0.085); this.face('happy', 99)
      this.stack.forEach((v, i) => { this.body.get(v)!.sv += 7 * 0.8 ** i }); this.body.get(1)!.fv += 14; this.pi.dv += 6; this.clock.jolt(0.35)
      this.bits.spray('star', 14, 2, 2, this.top + 0.2, 2, ['#ffc83d', '#fff2b8', '#ffffff'], 0.12, 0.9); this.bits.spray('paper', 34, 2, 2, this.top + 0.3, 2.9, ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b'], 0.12, 1.7)
      this.bits.shout('PERFECT!', 2, 2, this.above, 34, '#ffc83d', 1.5)
    })
    flow(1.1)
  }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    for (let left = d; left > 0; left -= 0.01) this.step(Math.min(left, 0.01))
    this.bits.update(d); this.live(dt)
  }

  /** Each pancake's edges hang from where it stops being held up, and it takes the shape of what it lies on. */
  private settle(q: number) {
    const lift = this.want && this.want > 0 ? this.want : -1, L = lift > 0 ? this.load(lift) : 0
    let below: Body | null = null, z = this.base
    for (let j = this.n - 1; j >= 0; j--) {
      const b = this.body.get(this.stack[j])!, on = j === lift
      const g = on ? 1.02 : Math.min(b.r, below ? below.r : 2.2), c = j <= lift ? 0.19 + 0.24 * L : 0.17
      b.g = lerp(b.g, g, q); b.c = lerp(b.c, c, q); b.set = Math.min(1, b.set + (b.fl ? 0 : q * 0.8))
      if (!b.fl) {
        const base = below && !on && !below.fl ? below.sag : null, edge = base ? this.at(base, b.g) : 0, slope = base ? (this.at(base, b.g) - this.at(base, b.g - 0.1)) / 0.1 : 0
        for (let m = 0; m <= STEPS; m++) { const x = (m / STEPS) * REACH, o = x - b.g; b.sag[m] = Math.min(0.62, b.set * (base ? (o <= 0 ? this.at(base, x) : edge + slope * o) : 0) + (o > 0 ? b.c * o * o * Math.max(0, b.f) : 0)) + (b.f - 1) * 0.02 * x * x }
        b.z = z + b.up
      }
      z = b.fl ? z + this.T : b.z + this.thick(b); below = b
    }
  }
  private at(s: Float64Array, x: number) { const q = clamp((Math.abs(x) / REACH) * STEPS, 0, STEPS - 0.001), i = Math.floor(q); return s[i] + (s[i + 1] - s[i]) * (q - i) }
  private thick(b: Body) { return this.T * (1 - clamp(b.s, -0.4, 0.5)) }

  private step(d: number) {
    const { stack, calm } = { stack: this.stack, calm: this.o.calm }, lift = this.want && this.want > 0 ? this.want : -1
    // Where each one is going: on top of what lies under it, at rest.
    let z = this.base
    const goal: number[] = []
    for (let j = this.n - 1; j >= 0; j--) { goal[j] = z; const b = this.body.get(stack[j])!; z += b.fl ? this.T : this.thick(b) + b.up }
    let air = 0
    stack.forEach((v, j) => {
      const b = this.body.get(v)!, f = b.fl
      // Soft: slow to give, slow to come back, and it drags its neighbours along.
      const near = ((this.body.get(stack[j - 1])?.s ?? b.s) + (this.body.get(stack[j + 1])?.s ?? 0)) / 2 - b.s
      b.sv += (-b.s * 300 + near * 260 - b.sv * 12) * d; b.s = calm ? 0 : clamp(b.s + b.sv * d, -0.32, 0.4)
      b.fv += ((1 - b.f) * 210 - b.fv * 7.5) * d; b.f = calm ? 1 : b.f + b.fv * d
      b.uv += (((j === lift ? 0.27 : 0) - b.up) * 520 - b.uv * 30) * d; b.up = calm ? (j === lift ? 0.27 : 0) : Math.max(-0.02, b.up + b.uv * d)
      if (!f) { b.x += (0 - b.x) * Math.min(1, d * 12); return }
      f.t += d; air++
      if (f.t < 0) { if (f.dip) { const k = clamp(1 + f.t / 0.12, 0, 1); b.z = f.z - f.dip * Math.sin(k * Math.PI * 0.5) } else if (!f.turn && !f.quiet) b.z = 9; return }
      const k = clamp(f.t / f.dur, 0, 1), a = f.turn ? ease(k ** 0.92) : 0, end = f.turn * Math.PI, half = f.turn ? (1 - Math.cos(a * Math.PI)) / 2 : k
      // Throws from a crouch, falls onto its place.
      const from = f.z - f.dip * (1 - k), fall = f.turn || f.high ? half : k * k
      b.z = lerp(from, goal[j], fall) + f.high * 4 * k * (1 - k)
      b.th = lerp(f.th, end, a); b.x = lerp(f.x, 0, k)
      b.y = lerp(f.y, 0, k) + Math.sin(a * Math.PI) * (f.z - f.mid + 0.5 * b.r * 0.6)
      const speed = f.turn ? Math.sin(a * Math.PI) : 0
      b.lag = 0.3 * speed * (f.turn > 1 ? 0.5 : 1) * (0.5 + b.r / 4)
      for (let m = 0; m <= STEPS; m++) { const x = (m / STEPS) * REACH; b.sag[m] = (0.02 + 0.05 * (1 - k)) * x * x * Math.max(0.2, b.f) }
      if (k >= 1) this.land(b, j)
    })
    this.air = air
    this.settle(calm ? 1 : Math.min(1, d * 24))
    // The stack sways like something soft on a plate, more the taller it is.
    this.leanV += (-this.lean * 70 - this.leanV * 3.4) * d; this.lean = calm ? 0 : clamp(this.lean + this.leanV * d, -0.09, 0.09)
    const p = this.pi
    p.dv += (-p.dip * 190 - p.dv * 13) * d; p.dip = calm ? 0 : clamp(p.dip + p.dv * d, -0.5, 0.75)
    if (this.butter?.on) { const b = this.butter; b.v += (-b.s * 400 - b.v * 12) * d; b.s = clamp(b.s + b.v * d, -0.5, 0.4) }
    this.ride(d)
  }

  private land(b: Body, j: number) {
    const f = b.fl!, one = this.o.look === 'toss', heavy = (b.r / 2) ** 2
    b.fl = null; b.th = 0; b.y = 0; b.lag = 0; b.side += f.turn
    if (this.o.calm) { if (--this.flight.left === 0) this.tell({ k: 'slam', load: this.flight.load }); return }
    if (f.quiet) { b.sv += 5; b.fv += 10; return }
    const hit = f.turn ? 3 + 9 * heavy : 3 + 4 * heavy
    b.sv += hit * 1.1; b.fv += 8 + 9 * heavy
    for (let m = j + 1; m < this.n; m++) { const q = this.body.get(this.stack[m])!; if (q.fl) break; q.sv += hit * 0.78 ** (m - j); q.fv += hit * 0.5 * 0.7 ** (m - j) }
    this.leanV += this.way * (0.15 + 0.5 * heavy) * (j < this.n / 2 ? 1 : 0.4); this.way = -this.way
    if (this.o.look === 'carry') { this.pi.dv += 1.2 + 4.4 * heavy; this.face('squished', 0.12 + 0.12 * heavy) }
    if (!f.turn) { this.tell({ k: 'deal', i: this.n - 1 - j }); return }
    const last = --this.flight.left === 0, { load, k } = this.flight, z = b.z + 0.05
    if (!one) this.tell({ k: 'land', i: k - j, heavy })
    if (heavy > 0.45) this.bits.spray('puff', Math.round(3 + 4 * heavy), 2, 2.4, z, 0.6 + 1.2 * heavy, ['#ffffffb0'], 0.15 + 0.07 * heavy, 0.36, b.r)
    if (heavy > 0.55 && !one) this.clock.jolt(0.12 + 0.2 * heavy)
    // The biggest one is home on the plate: it settles deep, and the plate feels it.
    if (j === this.n - 1 && b.v === this.n) { this.tell({ k: 'home' }); b.sv += 7; this.bits.ring(2, 2, this.base + 0.02, 2.4, '#ffffff', 0.45); this.clock.jolt(0.4); if (this.o.look === 'carry') this.pi.dv += 3 }
    if (this.o.look === 'cook' && last && b.v <= this.n / 3 && this.state === 'play') { this.tell({ k: 'catch' }); this.pi.up = 1; this.face('happy', 0.6); this.clock.at(0.5, () => { this.pi.up = 0 }) }
    if (!last) return
    if (one) {
      this.tell({ k: 'slam', load }); this.clock.jolt(0.15 + 0.6 * load); if (load > 0.4) this.clock.freeze(0.03 + 0.05 * load)
      this.stack.forEach((v, i) => { const q = this.body.get(v)!; q.sv += 9 * load * 0.86 ** i; q.fv += 12 * load })
      this.bits.spray('puff', Math.round(3 + 9 * load), 2, 2.6, this.base + (this.n - 1 - k) * this.T + 0.1, 0.8 + 1.8 * load, ['#ffffffb0'], 0.16 + 0.08 * load, 0.5, 1.6)
    } else if (load > 0.5) this.clock.freeze(0.04)
    if (this.o.look !== 'toss' && this.pi.up === 1 && this.state === 'play') this.clock.at(0.3, () => { if (this.state === 'play') this.pi.up = 0 })
  }

  /** Pi's own trip, in the look where it rides on top; elsewhere where it stands. */
  private ride(d: number) {
    const p = this.pi, f = p.fl, rest = this.o.look === 'toss' ? this.settledTop() : 0
    if (!f) { p.z = rest; p.spin = 0; return }
    f.t += d
    if (f.t < 0) { const b = this.body.get(this.lead)!; f.z = f.z > 6 ? f.z : b.z + this.thick(b); p.z = f.z > 6 ? 9 : f.z; return }
    const k = clamp(f.t / f.dur, 0, 1); p.z = lerp(f.z, rest, f.high ? k : k * k) + f.high * 4 * k * (1 - k); p.spin = f.turns * TAU * ease(k); p.up = 1
    if (k < 1) return
    p.fl = null; p.up = 0; p.spin = 0
    if (this.o.calm) return
    // Plop: the last and heaviest thing to land.
    const w = 3 + 7 * f.load
    p.dv += 5 + 4 * f.load; this.stack.forEach((v, i) => { const q = this.body.get(v)!; if (!q.fl) { q.sv += w * 0.75 ** i; q.fv += w * 0.8 ** i } })
    this.leanV += this.way * 0.4; this.tell({ k: 'plop', load: f.load }); this.face('squished', 0.2)
  }
  private settledTop() { const b = this.body.get(this.stack[0])!; return b.fl ? this.top : b.z + this.thick(b) }

  /** Blinks, glances, the camera's step back, and what Pi gets up to while you think. */
  private live(d: number) {
    const p = this.pi, { calm } = this.o, rest = !this.busy && this.state === 'play' && this.want === null
    p.blink -= d; if (p.blink < -0.12) p.blink = 1.6 + this.dice() * 2.8
    if (p.mood) { p.hold -= d; if (p.hold <= 0) p.mood = null }
    this.quiet = rest ? this.quiet + d : 0
    if (rest && !calm && !this.fid && this.quiet > 2.8) { const r = this.dice(), k: Mood = this.quiet > 12 && r < 0.5 ? 'sleepy' : r < 0.45 ? 'drool' : r < 0.75 ? 'happy' : 'brave'; this.fid = { k, t: 0, dur: k === 'sleepy' ? 2 : 1.3 }; if (k === 'sleepy') this.tell({ k: 'yawn' }) }
    if (this.fid) { this.fid.t += d; if (this.fid.t > this.fid.dur || !rest) { this.fid = null; this.quiet = Math.min(this.quiet, 1 - this.dice()) } }
    // Eyes on the spatula, or on what is in the air, or on whatever is interesting.
    const flying = this.air > 0 ? [...this.body.values()].filter(b => b.fl) : [], eye = this.o.look === 'carry' ? 0.6 : this.top
    const y = flying.length ? clamp((eye - flying.reduce((s, b) => s + b.z, 0) / flying.length) / 1.4, -1, 1) : this.want ? clamp((this.want / this.n) * 1.4, 0.2, 1) : this.o.look === 'carry' ? -0.5 : 0.5
    const x = this.want ? 0.35 : Math.sin(this.clock.t * 0.7) * 0.7, q = calm ? 1 : Math.min(1, d * 12)
    p.look += (x - p.look) * q; p.lookY += (y - p.lookY) * q
    p.flat += ((this.o.look === 'carry' ? 0.55 + Math.max(0, p.dip) * 0.6 : clamp(p.dip * 0.9, 0, 0.8)) - p.flat) * (calm ? 1 : Math.min(1, d * 20))
    const duck = this.air > 0 && this.flight.load > 0.45 && !calm ? 1 : 0; this.ducked += (duck - this.ducked) * (calm ? 1 : Math.min(1, d * 13))
    // The camera steps back when the throw needs the room.
    const room = this.H / this.unit - 0.75, want = this.cheer ? this.above + 0.75 : this.air > 0 ? this.roomFor : 0, need = clamp(room / Math.max(room, want), 0.66, 1)
    this.zoom += (need - this.zoom) * (calm ? 1 : Math.min(1, d * (need < this.zoom ? 9 : 5)))
    const s = this.spat, k = this.want && this.want > 0 ? this.want : null
    if (k === null) s.out = calm ? 1 : Math.min(1, s.out + d * 9)
    else if (s.k !== k && s.out < 1 && !calm) { s.out = Math.min(1, s.out + d * 18); if (s.out >= 1) s.k = k } else { s.k = k; s.out = calm ? 0 : Math.max(0, s.out - d * 11) }
  }

  // ---------- the page asks ----------

  private get unit() { return this.W / (HALF * 2) }
  /** The pancake under a point of the canvas, from the settled stack, or null when it is off the stack. */
  rowAt(px: number, py: number): number | null {
    let z = this.base
    const side = Math.abs(px - this.W / 2) / this.unit
    for (let j = this.n - 1; j >= 0; j--) {
      const r = this.size(this.stack[j]), y = (r + 1.4) / 2, lo = this.cam.px([0, y, z]).y, hi = this.cam.px([0, y, z + this.T]).y
      if (py <= lo + (j === this.n - 1 ? 14 : 0) && py > hi - (j === 0 ? 14 : 0)) return side <= Math.max(r + 0.3, 1.2) ? j : null
      z += this.T
    }
    return null
  }
  /** For the tests: where everyone is. */
  peek() { return this.stack.map(v => { const b = this.body.get(v)!; return { v, z: b.z, th: b.th, air: !!b.fl } }) }
  get rest() { return { base: this.base, T: this.T } }

  // ---------- painting ----------

  frame(w: number, h: number) { if (this.W !== w || this.H !== h) { this.W = w; this.H = h; this.cam = camera(w, h); this.back = null } }

  private disc(b: Body, j: number, shade: boolean): Disc {
    const h = b.z - this.base, grow = 1 + clamp(b.s, -0.3, 0.5) * 0.3, tall = h / 3.7
    return { x: b.x + this.lean * h * tall * 1.6, y: b.y, z: b.z + this.thick(b) / 2, r: b.r * grow, t: this.thick(b), th: b.th, roll: b.fl ? 0 : -this.lean * tall * 1.3, sag: x => this.at(b.sag, x), lag: b.lag, side: b.side, v: b.v, shade: shade && !b.fl && j > 0 }
  }

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    this.backdrop(c)
    const q = this.clock.shake ** 2, T = this.clock.t * 60, { cam } = this, foot = cam.px([0, 0, 0]).y
    c.translate(Math.sin(T * 1.7) * q * w * 0.02, Math.cos(T * 2.3) * q * w * 0.03)
    c.translate(w / 2, foot); c.scale(this.zoom, this.zoom); c.translate(-w / 2, -foot)
    if (this.o.look === 'cook') this.drawPi(c)
    this.counter(c)
    const tip = this.o.look === 'carry' ? this.lean * 0.5 : 0
    if (this.o.look === 'carry') { oval(c, cam, 0, 0, 0.01, 0.85, '#2a103033'); this.drawPi(c) }
    else oval(c, cam, 0, 0.2, 0.005, 2.35, '#2a103026')
    plate(c, cam, 0, this.base, tip)
    const rows = this.stack.map((v, j) => { const b = this.body.get(v)!, up = j ? this.body.get(this.stack[j - 1])! : null; return { b, j, d: this.disc(b, j, !!up && !up.fl && up.r > b.r) } })
    const jobs = rows.map(o => ({ y: o.b.fl ? o.d.y * 0.99 + o.d.z * 0.13 + 0.02 : o.d.z * 0.13, go: () => this.pancake(c, rows, o) }))
    for (const { b, j } of rows) { const u = rows[j + 1]?.b ?? null; if (!u?.fl) jobs.push({ y: u ? rows[j + 1].d.z * 0.13 + 1e-4 : -9, go: () => this.shade(c, b, u) }) }
    jobs.sort((a, b) => a.y - b.y).forEach(j => j.go())
    if (this.run > 0) this.syrup(c, rows)
    if (this.o.look === 'toss') this.drawPi(c)
    if (this.butter) this.drawButter(c)
    if (!this.busy && this.state === 'play' && !this.o.calm) this.wisps(c)
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    c.restore()
  }

  /** Its shadow, on the pancake below or on the plate. */
  private shade(c: Ctx, b: Body, under: Body | null) {
    const z = under ? under.z + this.thick(under) : this.base, high = b.z - z
    if (high > 3) return
    c.globalAlpha = 0.24 * (1 - Math.max(0, high) / 3); oval(c, this.cam, b.x + 0.05, 0.06, z + 0.005, Math.min(b.r * (1 - high * 0.12), under ? under.r : 2.1), '#5a2a08'); c.globalAlpha = 1
  }

  private pancake(c: Ctx, rows: { b: Body; j: number; d: Disc }[], o: { b: Body; j: number; d: Disc }) {
    const { cam } = this, { b, j, d } = o
    if (this.spat.k === j && this.spat.out < 1 && !b.fl) this.spatula(c, b.z)
    drawPancake(c, cam, d)
    if (Math.abs(Math.cos(b.th)) > 0.5) { const a = j ? rows[j - 1] : null; number(c, cam, d, a && !a.b.fl ? a.d : null, this.o.faces ? { shut: this.pi.blink < 0.1 * ((j % 3) + 1) - 0.12 || b.s > 0.12, look: this.want ? 0.4 : Math.sin(this.clock.t * 0.7 + j) } : null) }
    else this.onFace(c, d)
  }
  /** In the air you see its round face, so the number is there too. */
  private onFace(c: Ctx, d: Disc) {
    const h = Math.sin(d.th) > 0 ? 1 : -1, m = spot(this.cam, d, 0, 0, h), a = spot(this.cam, d, 0, 0.3, h), r = Math.abs(a.y - m.y) * 1.9
    if (r < 6) return
    c.font = `700 ${Math.min(r, d.r * m.f * 0.75)}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fbe6b4'; c.fillText(`${d.v}`, m.x, m.y)
  }

  private spatula(c: Ctx, top: number) {
    const { cam } = this, x = this.spat.out * 4.2, z = top - 0.05, p = (a: number, b: number, h: number) => cam.px([a + x, b, h])
    box(c, cam, 2 - 1.12 + x, 1.9, 2 + 1.12 + x, 4.05, z - 0.07, z, { top: '#a897ff', front: '#4a2fc4', side: '#5a41d8' }, 0.03)
    const a = p(1.0, 2.02, z - 0.03), b = p(1.75, 2.1, z + 0.05), e = p(4.2, 2.3, z + 0.12)
    line(c, a.f * 0.1, '#4a2fc4', () => { c.moveTo(a.x, a.y); c.quadraticCurveTo(b.x, a.y, b.x, b.y) }); line(c, a.f * 0.17, '#4a2fc4', () => { c.moveTo(b.x, b.y + 2); c.lineTo(e.x, e.y + 2) }); line(c, a.f * 0.13, '#7b61ff', () => { c.moveTo(b.x, b.y); c.lineTo(e.x, e.y) })
  }

  private syrup(c: Ctx, rows: { b: Body; d: Disc }[]) {
    const { cam } = this, top = rows[0].d, k = this.run, f = cam.px([0, 0, 0]).f
    poly(c, Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU, r = (0.78 + 0.07 * Math.sin(a * 5 + 1)) * Math.min(1, k * 3); return spot(cam, top, Math.cos(a) * r, Math.sin(a) * r, 1.06) })); c.fillStyle = '#8a3d12'; c.fill()
    // Each drip runs over the edge, down the side, along the ledge and over the next.
    for (const [u, long, wide, late] of [[-0.8, 0.5, 0.11, 0.1], [-0.42, 0.86, 0.14, 0], [0.5, 0.95, 0.13, 0.04], [0.86, 0.62, 0.1, 0.14]] as const) {
      const X = u * top.r, pts: { x: number; y: number }[] = [spot(cam, top, u, 0.3, 1.05)]
      for (const { d } of rows) { const w = Math.sqrt(Math.max(0, 1 - (X / d.r) ** 2)); if (Math.abs(X) > d.r) break; pts.push(spot(cam, d, X / d.r, w * 0.97, 1), spot(cam, d, X / d.r, w, 0.3), spot(cam, d, X / d.r, w, -0.8)) }
      const whole = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0)
      pour(c, pts, whole * long * clamp((k - late) / (1 - late), 0, 1), f * wide)
    }
  }

  private drawButter(c: Ctx) {
    const b = this.butter!, rider = this.o.look === 'toss', z = (rider ? this.pi.z + 1.28 : this.settledTop() + 0.03) + b.z, r = 0.3 * (1 - b.s * 0.5), t = 0.26 * (1 + b.s), p = this.cam.px([0, 0, z])
    if (rider && this.o.calm) return
    c.save(); c.translate(p.x, p.y); c.rotate(b.tip); c.translate(-p.x, -p.y)
    box(c, this.cam, 2 - r, 2 - r, 2 + r, 2 + r, z, z + t, { top: '#fff7c4', front: '#ffe680', side: '#f2c94c' }, 0.08); c.restore()
  }

  private drawPi(c: Ctx) {
    const p = this.pi, { look } = this.o, { cam } = this, t = this.clock.t, mood: Mood = p.mood ?? this.fid?.k ?? (this.want && this.load(this.want) > 0.6 ? 'scared' : 'ok')
    const pose = { mood, look: { x: p.look, y: p.lookY, shut: p.blink < 0 }, t, up: p.up, kick: this.cheer ? Math.sin(t * 14) : 0 }, hop = this.cheer && !this.o.calm ? Math.abs(Math.sin(t * 7)) * 0.12 : 0
    c.save()
    if (look === 'cook') {
      // On a stool behind the stack: its head over the top, down out of the way of a big throw.
      const at = cam.px([0.05, -1.2, this.settledTop() - 0.27 - this.ducked * 1.35 + hop + (this.o.calm ? 0 : Math.sin(t * 1.8) * 0.015)]), s = at.f * 0.0118
      for (const q of [-1, 1]) { const a = cam.px([0.05 + q * 0.28, -1.2, 0]); line(c, at.f * 0.1, this.o.dark ? '#7a4a34' : '#c98a55', () => { c.moveTo(at.x + q * at.f * 0.2, at.y); c.lineTo(a.x + q * at.f * 0.16, a.y) }) }
      c.fillStyle = this.o.dark ? '#94593c' : '#e0a26a'; c.beginPath(); c.roundRect(at.x - at.f * 0.42, at.y - at.f * 0.02, at.f * 0.84, at.f * 0.14, at.f * 0.06); c.fill()
      c.translate(at.x, at.y); c.scale(s, s); drawCook(c, pose, this.ducked * 0.5)
    } else if (look === 'toss') {
      const at = cam.px([this.lean * (this.top - this.base) * 1.6, 0.1, p.z + hop]), s = at.f * 0.0104, q = clamp(p.dip, -0.2, 0.45)
      c.translate(at.x, at.y); c.rotate(-this.lean * 1.2); c.translate(0, -45 * s); c.rotate(p.spin); c.translate(0, 45 * s); c.scale(s * (1 + q * 0.4), s * (1 - q * 0.7)); drawCook(c, pose, p.flat)
    } else {
      // Under the plate: hands on its rim, head and squashed hat below it, and knees that take the weight.
      const at = cam.px([0, 0.4, 0]), lift = this.base - 0.17, s = at.f * 0.0102, tall = lift / (0.0102 * 101), shiver = p.dip > 0.12 ? Math.sin(t * 50) * p.dip * 3 : 0
      c.translate(at.x + shiver, at.y); c.scale(s * (1 + (1 - tall) * 0.7), s * tall)
      for (const d of [-1, 1]) { const y = -99; line(c, 9, '#ff8fb8', () => { c.moveTo(d * 30, -40); c.quadraticCurveTo(d * 62, -52, d * 66, y + 8) }); ball(c, d * 66, y + 6, 8, 7, '#ff8fb8') }
      drawCook(c, { ...pose, up: 0, kick: Math.sin(t * 40) * clamp(p.dip, 0, 0.3) }, 0.72)
    }
    c.restore()
  }
  private ducked = 0

  private wisps(c: Ctx) {
    const t = this.clock.t, z = this.o.look === 'carry' ? this.settledTop() : this.top - (this.o.look === 'cook' ? 0.9 : 0.6), xs = this.o.look === 'carry' ? [-0.35, 0.1, 0.45] : [-1.25, 1.3]
    xs.forEach((x, i) => { const k = (t * 0.38 + i * 0.37) % 1, p = this.cam.px([x, 0, z]); steam(c, p.x, p.y, p.f, k, t + i * 2, this.o.dark ? 0.4 : 0.75) })
  }

  private counter(c: Ctx) {
    const { cam } = this, [top, edge, front] = COUNTER[this.o.dark ? 'night' : 'day'], X = 5, p = (x: number, y: number, z: number) => cam.px([x, y, z])
    if (this.o.look === 'carry') {
      // A diner floor.
      const cols = this.o.dark ? ['#5a3a52', '#46293f'] : ['#fff4e4', '#ffc2d2']
      for (let i = -5; i < 5; i++) for (let j = 0; j < 4; j++) { const y = -3 + j * 1.9; poly(c, [p(i, y, 0), p(i + 1.01, y, 0), p(i + 1.01, y + 1.92, 0), p(i, y + 1.92, 0)]); c.fillStyle = cols[(i + j + 20) % 2]; c.fill() }
      return
    }
    poly(c, [p(-X, -3, 0), p(X, -3, 0), p(X, 2.9, 0), p(-X, 2.9, 0)]); c.fillStyle = top; c.fill()
    poly(c, [p(-X, 2.9, 0), p(X, 2.9, 0), p(X, 2.9, -0.14), p(-X, 2.9, -0.14)]); c.fillStyle = edge; c.fill()
    poly(c, [p(-X, 2.9, -0.14), p(X, 2.9, -0.14), p(X, 2.9, -2), p(-X, 2.9, -2)]); c.fillStyle = front; c.fill()
  }

  private back: { cv: HTMLCanvasElement } | null = null
  /** The kitchen wall: painted once. */
  private backdrop(c: Ctx) {
    const { W: w, H: h } = this, night = this.o.dark ? 'night' : 'day', go = (c: Ctx) => {
      const [a, b] = WALL[night], g = c.createLinearGradient(0, 0, 0, h), u = w / 7
      g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h)
      line(c, 2, TILE[night], () => { for (let i = 0; i < 14; i++) { c.moveTo(0, i * u * 0.6); c.lineTo(w, i * u * 0.6); for (let j = 0; j < 8; j++) { const x = (j + (i % 2) / 2) * u; c.moveTo(x, i * u * 0.6); c.lineTo(x, (i + 1) * u * 0.6) } } })
      const r = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.75); r.addColorStop(0, this.o.dark ? '#ffffff1c' : '#ffffffaa'); r.addColorStop(1, '#ffffff00'); c.fillStyle = r; c.fillRect(0, 0, w, h)
      // An awning along the top.
      const n = 9, s = w / n, y = h * 0.045
      for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? (this.o.dark ? '#a8859b' : '#ffffff') : this.o.dark ? '#b34a6c' : '#ff8fb8'; c.beginPath(); c.moveTo(i * s, 0); c.lineTo((i + 1) * s, 0); c.lineTo((i + 1) * s, y); c.arc((i + 0.5) * s, y, s / 2, 0, Math.PI); c.closePath(); c.fill() }
    }
    if (!this.o.make) { go(c); return }
    if (!this.back) { const cv = this.o.make(Math.ceil(w * 2), Math.ceil(h * 2)), q = cv.getContext('2d'); if (!q) return; q.scale(2, 2); go(q); this.back = { cv } }
    c.drawImage(this.back.cv, 0, 0, w, h)
  }
}
