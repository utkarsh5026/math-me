import { clamp, ease, lerp } from '../../components/show/clock'
import { move, mul, put, turnX, turnY, turnZ, type Mat, type V3 } from '../../components/show/solid3d'
import { between } from '../../components/buddies/painter'
import { PiBody, WHITE, type Feel, type Pen } from '../../components/buddies/body'

/**
 * Pi, the other half of the crew in the deep sea station. It does things to
 * the room and the room does things to it: it bashes a clamp open, rides the
 * wheel, hangs off the bar, and gets a jet of water in the face. The show
 * (keysSolid.ts) says when; this says how. Nothing here holds up a move:
 * `drop` leaves whatever it is in the middle of.
 *
 * It never looks at a key, and until the lock has answered it does the same
 * for a right pair as for a wrong one.
 */

/** How big Pi is here, and how far the middle of its head and of its tummy are over its feet, in its own size. */
export const PI = 0.56, TALL = 1.1, TUMMY = 0.68
const TAU = Math.PI * 2, { sin, cos, abs, max, min, sign } = Math

/** What Pi has to know about the room. Places are in the scene, which comes towards you by `go` as you walk. */
export interface Room {
  readonly calm: boolean; readonly go: number; readonly floor: number
  /** The chosen lock, or -1, and whether its first key is waiting. */
  readonly sel: number; readonly waiting: boolean
  /** Nothing going on: time for a pastime. */
  readonly idle: boolean
  /** The player is learning the keys on the panel. */
  readonly study: boolean
  readonly wheel: number; readonly bar: number
  /** The middle of a lock, where its clamp is, the middle of the wheel, and how far the door has swung. */
  lock(l: number): V3; clamp(l: number): V3; hub(): V3; readonly swung: number
  /** Its two spots: on the deck to the left, and up on the crate to the right. */
  stand(side: -1 | 1): V3
}
type Place = { k: 'stand' | 'wheel' | 'bar' | 'lead' } | { k: 'hit'; l: number }
type Trick = 'none' | 'flip' | 'cart'
export type Pastime = 'glance' | 'hop' | 'knock' | 'wave' | 'bubble' | 'mop' | 'yawn'
const LASTS: Record<Pastime, number> = { glance: 1.1, hop: 0.55, knock: 2.1, wave: 2.2, bubble: 3.8, mop: 3.6, yawn: 2.6 }
type Plan = readonly (readonly [Feel, number])[]
const DONE: Record<number, Plan> = { 1: [['happy', 99]], 2: [['star', 1.4], ['happy', 99]], 3: [['party', 99]] }

export class KeysPi {
  readonly body = new PiBody()
  fid: { k: Pastime; t: number; x: number } | null = null
  /** Seconds since water came out of a lock: a jet that reaches Pi, or a dribble that falls short. */
  private water: { l: number; jet: boolean; t: number } | null = null
  /** A puddle on the deck, 1 to 0, until it dries or is mopped. */
  private wet = 0
  private place: Place = { k: 'stand' }; private side: -1 | 1 = -1; private held = false; private eyes = -1; private placed = false
  private at: V3 | null = null; private from: V3 = [0, 0, 0]; private key = ''
  private k = 1; private dur = 0.3; private high = 0; private trick: Trick = 'none'; private way = 1
  private todo: { feel: Feel; left: number }[] = []
  private spin = 0; private stars = 0; private rode = 0; private quiet = 0; private bored = 0; private t = 0
  private readonly room: Room; private readonly dice: () => number

  /** The page's loop sets this; the room has the last word. */
  get calm() { return this.body.calm }
  set calm(v: boolean) { this.body.calm = v }

  constructor(room: Room, dice: () => number = Math.random) { this.room = room; this.dice = dice; this.body.led = true; this.body.room = 0; this.body.floor = true }

  // ---------- what the show tells it ----------
  feels(...plan: Plan) { this.todo = plan.map(([feel, left]) => ({ feel, left })); this.fid = null; this.quiet = 0; if (plan.length) this.body.set(plan[0][0]) }
  /** Goes somewhere for a job. With less motion asked for, it stays on its spot. */
  to(place: Place) { this.fid = null; this.quiet = 0; this.held = false; if (!this.room.calm) this.place = place }
  /** Stays on this side until the lock has answered, whichever lock the page picks next. */
  hold() { this.held = true; this.fid = null; this.quiet = 0 }
  drop() { this.place = { k: 'stand' }; this.held = false; this.fid = null; this.quiet = 0; this.todo = []; this.water = null; this.stars = this.spin = 0 }
  /** In it comes, over the edge of the picture. */
  arrive() { if (!this.room.calm) { this.key = 'out'; this.feels(['happy', 0.9]) } }
  /** The sum was too high: the lock can't hold it. */
  soak(l: number) { this.water = { l, jet: true, t: 0 } }
  dribble(l: number) { this.water = { l, jet: false, t: 0 } }
  hit() { this.wet = 1; if (!this.room.calm) { this.spin = 1; this.stars = 1 } this.feels(['shock', 0.4], ['dizzy', 1.1], ['cross', 0.9]) }
  done(stars: number) { this.feels(...DONE[clamp(stars, 1, 3)]) }

  /** Just standing about: nothing that a slower picture would spoil. */
  get still() { return !this.todo.length && this.k >= 1 && this.place.k === 'stand' && !this.fid && !this.water && this.body.since > 1 }
  get post() { return this.place.k }
  /** Where its feet are. */
  get feet(): V3 { return this.at ?? this.target() }

  // ---------- where it is ----------
  private target(): V3 {
    const { room: r, place: p } = this, back = PI * TUMMY
    if (p.k === 'hit') { const [x, y, z] = r.clamp(p.l), s = abs(x) > 0.3 ? sign(x) : this.side; return [x + s * 0.34, clamp(y - back, r.floor, r.floor + 2.55), z + 0.5] }
    if (p.k === 'wheel') { const [x, y, z] = r.hub(); return [x, y - back, z] }
    // Chin over the bar, feet off the deck, out at the end where it hides no lock.
    if (p.k === 'bar') return [-1.66, r.bar - PI * (TALL - 0.44) + abs(sin(this.t * 5)) * 0.09, 0.38]
    if (p.k === 'lead') return [-0.3, r.floor, -0.9]
    return r.stand(this.side)
  }
  /** How it gets there: how long that takes, how high it goes and what it does in the air. */
  private leap(was: string, now: string): [number, number, Trick] {
    if (was === 'out') return [0.5, 0.9, 'flip']
    if (now.startsWith('hit')) return [0.24, 0.3, 'none']
    if (now === 'wheel') return [0.2, 0.25, 'none']
    if (now === 'bar') return [0.34, 0.5, 'none']
    if (now === 'lead') return [0.3, 0.5, 'flip']
    if (was === 'lead') return [0.42, 0.7, 'flip']
    if (was === 'bar') return [0.34, 0.15, 'none']
    return was.startsWith('hit') ? [0.42, 0.45, 'flip'] : [0.55, 0.24, 'cart']
  }
  private follow(dt: number) {
    const { room: r, place: p } = this
    if (p.k === 'stand' && !this.held && r.sel >= 0) { const x = r.lock(r.sel)[0]; this.side = abs(x) > 0.1 ? (x > 0 ? 1 : -1) : r.sel % 2 ? 1 : -1 }
    const key = p.k === 'hit' ? `hit${p.l}` : p.k === 'stand' ? `stand${this.side}` : p.k, to = this.target()
    if (this.key === 'out' && !this.at) this.at = [to[0] - 1.3, to[1] + 0.6, to[2] + 0.5]
    if (!this.at || r.calm || !this.key) { this.at = to; this.key = key; this.k = 1; return }
    if (key !== this.key) { this.from = this.at; [this.dur, this.high, this.trick] = this.leap(this.key, key); this.k = 0; this.way = sign(to[0] - this.at[0]) || 1; this.key = key; this.fid = null; if (key === 'wheel') this.rode = r.wheel }
    this.k = min(1, this.k + dt / this.dur)
    const e = ease(this.k), f = this.from; this.at = [lerp(f[0], to[0], e), lerp(f[1], to[1], e) + this.high * 4 * this.k * (1 - this.k), lerp(f[2], to[2], e)]
  }

  // ---------- what it feels and does ----------
  private pastime() {
    const r = this.dice(), left = this.side < 0
    const k: Pastime = this.wet > 0.3 && left ? 'mop' : this.bored > 24 && r < 0.4 ? 'yawn' : r < 0.14 ? 'glance' : r < 0.26 ? 'hop' : r < 0.5 ? 'knock' : r < 0.74 ? 'wave' : r < 0.9 || !left ? 'bubble' : 'mop'
    this.act(k)
  }
  act(k: Pastime) { this.fid = { k, t: 0, x: this.dice() * 2 - 1 } }
  private feeling(): Feel {
    const p = this.place.k, f = this.fid
    if (this.k < 1 && (p === 'hit' || p === 'bar')) return 'push'
    if (p === 'bar') return 'push'; if (p === 'wheel') return 'giggle'
    if (this.todo.length) return this.todo[0].feel
    if (p === 'lead') return 'happy'
    if (f) return f.k === 'yawn' ? 'sleep' : f.k === 'wave' ? 'hello' : f.k === 'hop' ? 'happy' : f.k === 'bubble' && f.t > 3 ? 'star' : f.k === 'knock' && f.t > 1 ? 'think' : f.k === 'mop' && f.t > 3 ? 'proud' : 'wait'
    return 'wait'
  }
  update(dt: number) {
    const { room: r, body } = this, { calm } = r
    this.t += dt; this.bored += dt; this.wet = max(0, this.wet - dt * (this.fid?.k === 'mop' ? 0.34 : 0.05)); this.spin = max(0, this.spin - dt / 0.75); this.stars = max(0, this.stars - dt / 1.5)
    if (this.water && (this.water.t += dt) > 1.1) this.water = null
    if (this.todo.length && (this.todo[0].left -= dt) <= 0) this.todo.shift()
    this.follow(dt)
    const free = r.idle && !r.study && !this.todo.length && this.place.k === 'stand' && this.k >= 1 && !this.water
    this.quiet = free ? this.quiet + dt : 0; if (!r.idle) this.bored = 0
    if (this.fid && (!free || (this.fid.t += dt) > LASTS[this.fid.k])) { this.fid = null; this.quiet = 1 - this.dice() }
    if (free && !calm && !this.fid && this.quiet > 2.4) this.pastime()
    const feel = this.feeling(); if (feel !== body.feel) body.set(feel)

    // It faces what it is busy with, and otherwise you, turned a little to the door.
    const f = this.fid, p = this.place.k, s = this.side, flying = this.k < 1, at = this.at!, t = f?.t ?? 0
    body.yaw = p === 'hit' ? -s * 1.1 : p === 'lead' ? Math.PI : p === 'wheel' ? r.swung : p === 'bar' ? 0.15 : f?.k === 'knock' ? -s * 1.25 : f?.k === 'mop' ? sin(t * 4) * 0.35 : f?.k === 'wave' ? s * 0.25 : this.todo[0]?.left > 50 ? 0 : flying && this.trick === 'none' ? this.way : -s * 0.36
    let [x, y] = at; const z = at[2]
    if (!calm) {
      if (f?.k === 'mop') x += sin(t * 4) * 0.15 * min(1, t * 3)
      if (f?.k === 'hop') y += abs(sin((t / 0.55) * TAU)) * 0.13
      if (r.waiting && !flying && p === 'stand') y += abs(sin(this.t * 7)) * 0.035
    }
    // Its eyes: on the lock you chose, on the fish, on the keys while you learn them, always along the rows at the same pace.
    if (!this.held) this.eyes = r.sel
    const c = this.eyes >= 0 ? r.lock(this.eyes) : null, sweep = (this.t * 0.55) % 2
    body.look = f?.k === 'wave' ? [-s * 0.1, 1] : f?.k === 'glance' ? [f.x, 0.3] : f?.k === 'mop' ? [sin(t * 4) * 0.5, -0.8] : r.study ? [(sweep % 1) * 1.8 - 0.8, sweep < 1 ? -0.6 : -1] : c ? [clamp((c[0] - x) * 0.6, -1, 1), clamp((c[1] - y - 0.6) * 0.6, -0.5, 1)] : [0, 0.1]
    body.grab = this.reach(f); body.calm = calm
    body.home = [x / PI, y / PI + TALL, (z - r.go) / PI]
    // It is on its spot from the first picture on, not on the way there.
    if (!this.placed) { this.placed = true; body.calm = true; body.update(0); body.calm = calm }
    body.update(dt)
  }
  /** What its hand is on. Places are seen from the middle of its head. */
  private reach(f: KeysPi['fid']): PiBody['grab'] {
    const { room: r, side: s } = this, near = (s > 0 ? -1 : 1) as 1 | -1
    if (this.place.k === 'stand' && this.k >= 1 && !r.calm) {
      if (f?.k === 'knock' && f.t < 1) return { side: near, at: [near * 0.1, -0.3, 0.42 + abs(sin(f.t * 9.5)) * 0.24], k: min(1, f.t * 8) }
      if (f?.k === 'knock') return { side: near, at: [near * 0.5, 0.05, 0.3], k: 1 }
      if (f?.k === 'mop' && f.t < 3) return { side: 1, at: [0.56, -0.5, 0.42], k: min(1, f.t * 5) }
      if (f?.k === 'bubble' && f.t < 3) return { side: near, at: [near * 0.5, -0.5, 0.46], k: min(1, f.t * 5) }
      // One key is in: a hand goes up to the lock, ready.
if (r.waiting) return { side: near, at: [near * 0.74, 0.02, 0.26], k: 1 }
    }
    return null
  }

  // ---------- drawing ----------
  private get head(): V3 { const [x, y, z] = this.body.at; return [x * PI, y * PI, z * PI] }
  /** What it does in the air, about its tummy. */
  private tumble(): Mat | null {
    if (this.room.calm) return null
    const e = ease(this.k)
    if (this.place.k === 'wheel') return turnZ(-(this.room.wheel - this.rode) * (TAU / 9))
    if (this.spin > 0) return mul(turnY(TAU * 3 * this.spin ** 2), turnZ(sin(this.spin * 9) * 0.3 * this.spin))
    if (this.k >= 1 || this.trick === 'none') return null
    return this.trick === 'cart' ? turnZ(-this.way * TAU * 2 * e) : this.key === 'lead' ? turnX(-TAU * e) : turnZ(-this.way * TAU * e)
  }
  draw(P: Pen) {
    const world = move(0, 0, this.room.go), t = this.tumble(), [x, y, z] = this.head, c: V3 = [x, y - (TALL - TUMMY) * PI, z]
    this.body.draw(P, put(t ? mul(world, mul(mul(move(...c), t), move(-c[0], -c[1], -c[2]))) : world, 0, 0, 0, 0, 0, 0, PI)); this.props(P, world)
  }
  private props(P: Pen, world: Mat) {
    const { fid: f, room: r } = this, H = put(mul(world, move(...this.head)), 0, 0, 0, 0, 0, 0, PI), s = this.side, near = s > 0 ? -1 : 1, t = f?.t ?? 0
    const [sx, , sz] = r.stand(-1)
    if (this.wet > 0 && this.place.k !== 'lead' && r.go === 0) for (const [dx, dz, w] of [[0.15, 0.2, 0.3], [0.45, 0.15, 0.16], [-0.14, 0.3, 0.16]]) P.draw('orb', put(world, sx + dx, r.floor + 0.07, sz + dz, 0, 0, 0, w * Math.sqrt(this.wet), 0.02, w * 0.6 * Math.sqrt(this.wet)), '#8fdcec', { shine: 2, glow: 0.3, shadow: false })
    if (f?.k === 'mop') {
      const k = min(1, t * 5, (3.6 - t) * 5), lean = sin(t * 8) * 0.2, foot: V3 = [0.78 + lean, -1.0, 0.7], top: V3 = [0.5, 0.12, 0.44]
      P.draw('arm', between(H, top, foot, 0.34 * k), '#f2b15a')
      for (let i = 0; i < 7; i++) P.draw('egg', put(H, foot[0] + (i - 3) * 0.075 - lean * 0.35 * abs(i - 3) * 0.3, foot[1] - 0.01, foot[2] + (i % 2) * 0.06, 0, 0, (i - 3) * 0.18 - lean, 0.06 * k, 0.12 * k, 0.07 * k), i % 2 ? '#ffffff' : '#d8f4ff')
    }
    if (f?.k === 'bubble') {
      // Blown up slowly, let go, and gone with a pop.
      const up = clamp((t - 1.9) / 1.1, 0, 1), big = 0.08 + 0.34 * ease(clamp((t - 0.35) / 1.5, 0, 1)), w: V3 = [near * 0.62, -0.34, 0.6]
      if (t < 3) { P.draw('arm', between(H, [near * 0.5, -0.6, 0.5], w, 0.2), '#ff8fb0'); P.draw('orb', put(H, w[0] + sin(t * 5) * 0.06 * up, w[1] + big + up * 1.0, w[2] + 0.1, 0, 0, 0, big * (1 + sin(t * 11) * 0.04), big * (1 - sin(t * 11) * 0.04), big), '#ffb6e6', { alpha: 0.6, shine: 2, glow: 0.45, shadow: false }); P.draw('bead', put(H, w[0] - big * 0.4, w[1] + big * 1.45 + up * 1.0, w[2] + 0.1 + big * 0.75, 0, 0, 0.5, big * 0.24, big * 0.15, 0.03), WHITE, { glow: 1, shadow: false }) }
      else for (let i = 0; i < 9; i++) { const q = (t - 3) / 0.35, a = (i / 9) * TAU; if (q < 1) P.draw('bead', put(H, w[0] + cos(a) * (0.42 + q * 0.3), w[1] + 1.42 + sin(a) * (0.42 + q * 0.3), w[2], 0, 0, 0, 0.05 * (1 - q)), '#e6fbff', { glow: 0.9, shadow: false }) }
    }
    if (f?.k === 'knock' && t < 1) { const n = abs(sin(t * 9.5)); if (n > 0.75) for (const d of [-1, 0, 1]) P.draw('bead', put(H, near * (0.72 + n * 0.12), -0.3 + d * 0.2, 0.2, 0, 0, d * 0.6, 0.09, 0.022, 0.02), '#fff3a6', { glow: 1, shadow: false }) }
    if (this.stars > 0 && !r.calm) for (let i = 0; i < 5; i++) { const a = this.t * 7 + (i / 5) * TAU; P.draw('glint', put(H, cos(a) * 0.66, 0.62, sin(a) * 0.6, 0, 0, a, 0.3 * min(1, this.stars * 3)), '#ffc83d', { glow: 0.9, shadow: false }) }
    this.splash(P, world)
  }
  /** Too high is a jet that knocks Pi round; too low is a dribble that never gets there. */
  private splash(P: Pen, world: Mat) {
    const w = this.water, r = this.room; if (!w || r.calm) return
    const [lx, ly, lz] = r.lock(w.l), [hx, hy, hz] = this.head, drop = (x: number, y: number, z: number, q: number, i: number) => P.draw('egg', put(world, x, y, z, 0, 0, 0, q), i % 4 ? '#a5ecff' : '#d9f8ff', { glow: 0.5, shine: 1, shadow: false })
    const s = hx < lx ? -1 : 1, mouth: V3 = [lx + s * 0.34, ly - 0.16, lz + 0.3]
    if (w.jet) {
      const on = clamp(w.t / 0.13, 0, 1), off = clamp((w.t - 0.55) / 0.15, 0, 1)
      for (let i = 0; i < 54; i++) { const u = (i / 54 + w.t * 4) % 1; if (u > on || u < off) continue; drop(lerp(mouth[0], hx, u) + sin(i * 7) * 0.035 * (0.4 + u), lerp(mouth[1], hy + 0.12, u) + sin(u * Math.PI) * 0.16 + cos(i * 5) * 0.035 * (0.4 + u), lerp(mouth[2], hz + 0.25, u), (0.05 + 0.04 * u) * (0.75 + (i % 3) * 0.2), i) }
      if (w.t > 0.13) for (let i = 0; i < 16; i++) { const q = (w.t - 0.13) * 1.7 - (i % 4) * 0.12, a = i * 2.4; if (q > 0 && q < 1) drop(hx + cos(a) * (0.25 + q * 0.75), hy + 0.1 + sin(a) * 0.3 + q * 0.8 - q * q * 1.7, hz + 0.25, 0.075 * (1 - q), i) }
    } else for (let i = 0; i < 9; i++) { const q = w.t * 1.5 - i * 0.09; if (q > 0 && q < 1) { const y = mouth[1] - q * q * 2.2; if (y > r.floor) drop(mouth[0] + s * q * 0.22, y, mouth[2] + q * 0.3, 0.06 * (1 - i * 0.07), i) } }
  }
}
