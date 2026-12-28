import { bustWhy, hitAt, judge, par, R, SPECS, VISIT, type Dart, type Level, type Ring, type Verdict } from '../lib/checkout'
import { seeded } from '../lib/rng'
import { ball, drawSweet, INK, line, type Ctx, type Look as Eyes, type Mood } from './chaserArt'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { box, CAR, dartShadow, drawCar, drawDart, drawGate, drawKey, drawRider, drawSpare, drawWeight, glint, label, lightUp, paintBoard, ROOF, type P, type Pose3, type Rider } from './checkoutArt'
import { HOUSE, wall, type Spot, type View } from './checkoutHouse'

/**
 * Checkout on a canvas, with the score as a height. Pi is in a lift, as many points up
 * as the score says. A dart's points land on the roof as a weight, so the lift
 * sinks by that much. At the bottom is a gate with a gold lock, and only a
 * dart in the gold ring, a double, is a key. The rules (src/lib/checkout.ts)
 * judge a dart first and this only stages it, so the state is always right
 * already and nobody waits for a show: a second dart flies while the first
 * one's points are still on their way. `throwAt` throws, `aim` answers a
 * press, `update` moves time on, `draw` paints a frame and `tell` reports each
 * moment, so the page can play its sound.
 *
 * Nothing here touches the page, so checkoutShow.test.ts can play whole runs
 * and hold the lift on screen against the rules.
 */
export type Tell =
  | { k: 'aim' } | { k: 'off' } | { k: 'throw' } | { k: 'stick'; ring: Ring } | { k: 'clink' } | { k: 'weigh'; ring: Ring; v: number } | { k: 'sink'; dur: number } | { k: 'stop' }
  | { k: 'key' } | { k: 'unlock' } | { k: 'home'; par: boolean } | { k: 'under' } | { k: 'boing' } | { k: 'locked' } | { k: 'short' } | { k: 'spill'; nth: number } | { k: 'empty' }
  | { k: 'slam' } | { k: 'up'; dur: number } | { k: 'nope' } | { k: 'proved' } | { k: 'yawn' } | { k: 'glint' }
export interface Hit { d: Dart; x: number; y: number }
export interface Options {
  level: Level; card: number
  /** Reduced motion: short plain slides, no shake, freeze or flying bits. */
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** Skip the start, where the lift runs off with Pi. */
  quick?: boolean
  /** A canvas to keep the board on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement
}
/** Seconds: a dart in the air, its points on their way to the roof, and what the darts in the hand and on the board look like. */
const FLY = 0.22, RUN = 0.2, WEIGHT_H = 14, WEIGHT_W = 50
interface Stuck { hit: Hit; kind: number; from: P; k: number; wob: number; wv: number; off: boolean; fall: number; fv: number; spin: number }
interface Load { ring: Ring; n: string; v: number; from: P; k: number; on: boolean; key: number; fly: { x: number; y: number; vx: number; vy: number; r: number; vr: number } | null }
interface Spring { x: number; v: number }
const spring = (s: Spring, k: number, c: number, d: number) => { s.v += (-k * s.x - c * s.v) * d; s.x += s.v * d }

export class CheckoutShow {
  o: Options
  // The truth, always right already.
  card: number
  darts: Dart[] = []
  verdict: Verdict | null = null
  state: 'play' | 'done' | 'cant' = 'play'
  private readonly clock = new Clock()
  private readonly bits: Bits
  private dice = seeded(11)
  private board: HTMLCanvasElement | null = null
  // What is drawn.
  private h: number
  private cam: number
  private from = 0
  private to = 0
  private dk = 1
  private dd = 1
  private falling = false
  private bob: Spring = { x: 0, v: 0 }
  private squash: Spring = { x: 0, v: 0 }
  private jig: Spring = { x: 0, v: 0 }
  private lean: Spring = { x: 0, v: 0 }
  private stuck: Stuck[] = []
  private loads: Load[] = []
  private landed = 0
  private flash: { d: Dart; inner: boolean; t: number } | null = null
  private open = 0
  private lock: { y: number; v: number; r: number } | null = null
  private keyFly = 0
  private shut = 1
  /** How far Pi is out of the lift, towards the friend, and how high in a hop. */
  private outside = 0
  private hop = 0
  private mood: Mood | null = null
  private palMood: Mood | null = null
  private pal = 0
  private lamp = 1
  private gasp = 0
  private wave = 0
  private bad = false
  private shine = -1
  private aimed: { d: Dart; inner: boolean; x: number; y: number } | null = null
  private pull: P & { k: number } = { x: 0, y: 0, k: 0 }
  private refuse = 0
  private quiet = 0
  private awake = 1
  private idle: { k: 'yawn' | 'peek' | 'wave'; t: number } | null = null
  nervous = false

  constructor(o: Options) {
    this.o = o; this.card = o.card; this.h = this.cam = this.to = o.card; this.bits = new Bits(this.dice); this.setLook(!!o.dark, !!o.calm)
    if (!o.quick && !o.calm) { this.h = this.cam = 0; this.outside = 1; this.open = 1; this.shut = 0; this.rise(0.55) }
  }
  get max() { return SPECS[this.o.level].hi }
  get left() { return this.card - this.darts.reduce((s, d) => s + d.v, 0) }
  /** The number on the lift is its height, so it counts down as it sinks. */
  private get count() { return `${Math.round(this.h)}`.replace('-', '−') }
  get busy() { return this.clock.busy || this.stuck.some(s => s.k < 1) }
  get resting() { return !!this.o.calm && this.awake <= 0 }
  /** Where the dart you are aiming would leave the lift. On Easy only: on the others it would do your sum for you. */
  get outline(): number | null { return this.o.level === 'Easy' && this.aimed ? this.left - this.aimed.d.v : null }
  /** The keyhole glows when one double would do it, on Easy only. Which double is for you to find. */
  get wants() { return this.o.level === 'Easy' && this.state === 'play' && this.darts.length < VISIT && par(this.left) === 1 && this.dk >= 1 }
  /** What is on the screen, for a test to hold against the rules. */
  get seen() { return { h: this.h, loads: this.loads.filter(l => l.on && !l.fly && !l.key).length, stuck: this.stuck.filter(s => s.k >= 1 && !s.off).length, open: this.open, outside: this.outside } }
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = this.bits.calm = calm; this.wake() }
  private wake() { this.quiet = 0; this.awake = 1.2; this.idle = null }
  private tell(e: Tell) { this.o.tell?.(e) }
  private view(): View { return { cam: this.cam, max: this.max, t: this.o.calm ? 0 : this.clock.t, dark: !!this.o.dark, h: this.h, gasp: this.gasp, pal: this.pal } }
  private car(h = this.h): Spot { return HOUSE.at(h, this.view()) }

  // ---------- aiming ----------

  /** The board's units under a point of the canvas, `w` wide. */
  spot(px: number, py: number, w: number) { const b = HOUSE.board, u = 360 / w; return { x: (px * u - b.x) / b.s, y: (py * u - b.y) / b.s } }
  aim(p: P | null) {
    if (this.state !== 'play') { this.aimed = null; return null }
    const h = p && hitAt(p.x, p.y), was = this.aimed?.d
    this.aimed = h && p ? { ...h, ...p } : null
    if (p) { this.wake(); this.pull.x = p.x; this.pull.y = p.y }
    if (h && h.d !== was) this.tell({ k: 'aim' })
    return this.aimed
  }
  /** Let go where there is no score: the dart stays in the hand and shakes its head. */
  off() { this.aimed = null; if (this.state !== 'play') return; this.refuse = 1; this.tell({ k: 'off' }) }

  // ---------- a dart ----------

  throwAt(hit: Hit): Verdict | null {
    if (this.state !== 'play' || this.darts.length >= VISIT) return null
    this.wake(); this.aimed = null
    const { clock } = this, calm = this.o.calm, nth = this.darts.length, before = this.left
    this.darts = [...this.darts, hit.d]
    const v = (this.verdict = judge(this.card, this.darts)), left = this.left
    if (v) this.state = 'done'
    const F = calm ? 0.01 : FLY, land = Math.max(F + (calm ? 0.02 : RUN), this.landed - clock.t + 0.1), drop = calm ? 0.2 : 0.17 + Math.min(0.17, hit.d.v * 0.0035)
    this.landed = clock.t + land
    const b = HOUSE.board, s: Stuck = { hit, kind: nth, from: { x: (HOUSE.hand.x - b.x) / b.s * 0.45, y: (HOUSE.hand.y - b.y) / b.s * 0.62 }, k: 0, wob: 0, wv: 0, off: false, fall: 0, fv: 0, spin: 0 }
    this.stuck.push(s); this.tell({ k: 'throw' })
    const load: Load = { ring: hit.d.ring, n: hit.d.ring === 'S' ? `${hit.d.v}` : `${hit.d.ring === 'D' ? 2 : 3}×${hit.d.n}`, v: hit.d.v, from: { x: b.x + hit.x * b.s, y: b.y + hit.y * b.s }, k: 0, on: false, key: 0, fly: null }
    // The friend sees it coming: the cheer starts before the dart lands.
    if (v === 'par' || v === 'over') clock.at(F * 0.5, () => { this.palMood = 'shock' })
    clock.act(0, F, k => { s.k = k }, undefined)
    clock.at(F, () => this.stick(s))
    clock.act(land - (calm ? 0.02 : RUN), calm ? 0.02 : RUN, k => { load.k = k }, () => { this.loads.push(load) })
    clock.at(land, () => {
      load.on = true; load.n = `${load.v}`; this.squash.v = 2.4 + load.v * 0.05; this.bob.v = 60 + load.v * 1.6
      this.tell({ k: 'weigh', ring: load.ring, v: load.v }); this.glide(left, drop); this.tell({ k: 'sink', dur: drop })
      this.mood = before - left > 30 ? 'shock' : left < 0 ? 'terror' : 'happy'
    })
    const end = land + drop
    if (!v) clock.at(end, () => { this.stop(); this.mood = null })
    else if (v === 'par' || v === 'over') this.home(end, v === 'par')
    else if (v === 'noout') this.noDarts(end)
    else if (left < 0) this.tooLow(end, -left)
    else if (left === 1) this.oneLeft(end)
    else this.noKey(end)
    return v
  }
  private stick(s: Stuck) {
    const b = s.hit
    s.wv = 26; this.tell({ k: 'stick', ring: b.d.ring }); if (!this.o.calm) this.jig.v = 90
    this.flash = { d: b.d, inner: Math.hypot(b.x, b.y) < R.tIn, t: 0 }
    const near = this.stuck.filter(o => o !== s && o.k >= 1 && Math.hypot(o.hit.x - b.x, o.hit.y - b.y) < 17)
    if (near.length) { this.tell({ k: 'clink' }); for (const o of near) { o.wv = 34; o.wob = 0.2 } }
    this.spray('puff', 5, b, 1.4, ['#ffffff', '#ffe6d3'], 0.12, 0.35)
  }
  /** The lift goes to a height, from wherever it is. */
  private glide(to: number, dur: number) { this.from = this.h; this.to = to; this.dk = 0; this.dd = dur; this.falling = to < this.from }
  private stop() { this.bob.v = -70; this.squash.v = 3.5; this.tell({ k: 'stop' }) }
  private say(s: string, col: string, life = 1, px = 34) { const w = HOUSE.word; this.bits.shout(s, w.x / 36, 0, -w.y / 36, px, col, life) }
  private spray(k: 'puff' | 'star' | 'paper' | 'chip', n: number, at: P, speed: number, cols: readonly string[], r = 0.2, life = 0.8) { const b = HOUSE.board; this.burst(k, n, { x: b.x + at.x * b.s, y: b.y + at.y * b.s }, speed, cols, r, life) }
  private burst(k: 'puff' | 'star' | 'paper' | 'chip', n: number, at: P, speed: number, cols: readonly string[], r = 0.2, life = 0.8) { this.bits.spray(k, n, at.x / 36, 0, -at.y / 36 + 20, speed, cols, r, life) }

  // ---------- how a card ends ----------

  private home(at: number, atPar: boolean) {
    const { clock } = this, calm = this.o.calm
    clock.at(at - 0.06, () => { this.keyFly = 0.001; this.tell({ k: 'key' }) })
    clock.act(at - 0.06, calm ? 0.05 : 0.13, k => { this.keyFly = k; const l = this.loads[this.loads.length - 1]; if (l) l.key = 1 })
    clock.at(at, () => { this.stop() })
    clock.at(at + 0.08, () => { this.tell({ k: 'unlock' }); this.lock = { y: 0, v: -90, r: 0 }; this.keyFly = 0; clock.freeze(0.04) })
    clock.act(at + 0.09, calm ? 0.05 : 0.14, k => { this.open = out(k); this.shut = 1 - k })
    clock.at(at + 0.13, () => { this.mood = this.palMood = 'happy'; this.tell({ k: 'home', par: atPar }) })
    clock.act(at + 0.13, calm ? 0.05 : 0.22, k => { this.outside = ease(k); this.hop = Math.sin(k * Math.PI) * 26 })
    clock.at(at + 0.26, () => {
      const f = HOUSE.friend(this.view())
      if (atPar) {
        this.say('Home!', '#ffc83d', 1, 44)
        // A bigger score is a bigger party.
        this.burst('paper', 20 + Math.round(this.card * 0.3), { x: f.x + 22, y: f.y - 40 }, 5, ['#ff6b6b', '#ffc83d', '#6fd3ff', '#22c493', '#ff8fb8'], 0.2, 1.1); this.burst('star', 8, { x: f.x + 22, y: f.y - 40 }, 6, ['#ffc83d', '#fff2b8'], 0.3, 0.8)
      } else { this.say('Phew!', '#6fd3ff', 0.9, 34); this.burst('puff', 6, { x: f.x + 20, y: f.y }, 2, ['#ffffff'], 0.2, 0.5) }
    })
  }
  private spill(at: number) {
    this.clock.at(at, () => this.loads.forEach((l, i) => { const c = this.roof(i); l.fly = { x: c.x, y: c.y, vx: (i - 1) * 70 - 60 + this.dice() * 40, vy: -230 - this.dice() * 120, r: 0, vr: (this.dice() - 0.5) * 14 } }))
    // Then the darts drop out of the board, one by one.
    this.stuck.forEach((s, i) => this.clock.at(at + 0.3 + i * 0.13, () => { s.off = true; s.fv = -70; s.spin = (this.dice() - 0.5) * 6; this.tell({ k: 'spill', nth: i }) }))
  }
  private tooLow(at: number, by: number) {
    const { clock } = this, calm = this.o.calm
    clock.at(at, () => { this.bad = true; this.gasp = 1; this.palMood = 'shock'; this.mood = 'squished'; this.squash.v = 9; this.tell({ k: 'under' }); clock.jolt(0.5); clock.freeze(0.09) })
    clock.at(at + 0.12, () => { this.mood = 'terror'; this.say('Too much!', '#ff6b6b', 1.1, 38); this.tell({ k: 'boing' }); this.glide(Math.min(this.max * 1.02, this.card + 6 + by * 0.1), calm ? 0.25 : 0.42); this.squash.v = -10 })
    this.spill(at + 0.16)
    clock.at(at + 0.56, () => { this.glide(this.card, 0.3); this.mood = 'dizzy'; this.gasp = 0 })
  }
  private noKey(at: number) {
    const { clock } = this
    clock.at(at, () => { this.stop(); this.mood = 'shock' })
    for (const t of [0.12, 0.34]) clock.at(at + t, () => { this.jigGate(); this.tell({ k: 'locked' }) })
    clock.at(at + 0.2, () => { this.say('No key!', '#ff6b6b', 1.2, 38); this.bad = true; this.palMood = 'scared'; this.mood = 'scared' })
    this.spill(at + 0.8); clock.at(at + 0.9, () => { this.glide(this.card, 0.6) })
  }
  private oneLeft(at: number) {
    const { clock } = this
    clock.at(at, () => { this.stop(); this.mood = 'scared'; this.tell({ k: 'short' }) })
    clock.at(at + 0.15, () => { this.say('1 too high!', '#ff6b6b', 1.2, 34); this.bad = true; this.palMood = 'scared'; this.bob.v = 40 })
    this.spill(at + 0.8); clock.at(at + 0.9, () => { this.glide(this.card, 0.6) })
  }
  private noDarts(at: number) {
    const { clock } = this
    clock.at(at, () => { this.stop(); this.mood = 'scared' })
    clock.at(at + 0.18, () => { this.say('No darts left!', '#ffa76b', 1.2, 30); this.lamp = 0; this.palMood = 'scared'; this.tell({ k: 'empty' }) })
    this.spill(at + 0.9); clock.at(at + 1, () => { this.glide(this.card, 0.6); this.lamp = 1 })
  }
  private gate: Spring = { x: 0, v: 0 }
  private jigGate() { if (!this.o.calm) this.gate.v = 190 }

  // ---------- can't be done ----------

  /** A right "Can't be done": the lift sticks between floors for good. */
  prove() {
    if (this.state !== 'play') return
    this.wake(); this.state = 'cant'; this.aimed = null
    const { clock } = this
    clock.at(0, () => { this.jigGate(); this.lean.v = 5; this.lamp = 0; this.mood = 'shock' })
    clock.at(0.16, () => { this.lamp = 1; this.bob.v = 70 }); clock.at(0.28, () => { this.lamp = 0; this.lean.v = -5 })
    clock.at(0.36, () => { this.lamp = 1; this.say('No way down!', '#22c493', 1.4, 32); this.mood = this.palMood = 'happy'; this.tell({ k: 'proved' }); const p = this.car(); this.burst('star', 10, { x: p.x, y: p.y - 30 }, 5, ['#ffc83d', '#fff2b8'], 0.28, 0.8) })
  }
  /** A wrong one: Pi stamps, because there is a way. */
  nope() { if (this.state !== 'play') return; this.wake(); this.mood = 'cross'; this.bob.v = 90; this.lean.v = 3; this.say('There is a way!', '#ff6b6b', 1.1, 28); this.tell({ k: 'nope' }); this.clock.at(1.1, () => { this.mood = null }) }

  // ---------- the next card ----------

  next(card: number) {
    // The word a win ends on is left to finish: the next card comes soon after it.
    if (this.verdict !== 'par' && this.verdict !== 'over') this.bits.clear()
    this.wake(); this.clock.clear(); this.card = card; this.darts = []; this.verdict = null; this.state = 'play'; this.landed = 0
    this.loads = this.loads.filter(l => !l.key); this.loads.forEach(l => { l.fly ??= { ...this.roof(this.loads.indexOf(l)), vx: 60, vy: -120, r: 0, vr: 4 } }); this.stuck = this.stuck.filter(s => s.k >= 1); this.stuck.forEach(s => { if (!s.off) { s.off = true; s.fv = -40; s.spin = 2 } })
    this.mood = this.palMood = null; this.bad = false; this.gasp = 0; this.lamp = 1; this.keyFly = 0; this.aimed = null
    this.rise(0.32)
  }
  /** Pi steps in, the gate slams and locks, and the lift runs off with it. */
  private rise(dur: number) {
    const { clock } = this, was = this.outside, slam = was > 0
    const t = slam && !this.o.calm ? dur * 0.45 : 0
    if (slam) {
      clock.act(0, t || 0.01, k => { this.outside = was * (1 - ease(k)); this.hop = Math.sin(k * Math.PI) * 12 })
      clock.at(t, () => { this.lock = null; this.mood = 'shock'; this.palMood = 'shock'; this.tell({ k: 'slam' }); this.jigGate() })
      const o = this.open; clock.act(t * 0.6, 0.06, k => { this.open = o * (1 - k); this.shut = k })
    } else { this.open = 0; this.shut = 1; this.lock = null }
    clock.at(t + 0.04, () => { if (slam) this.pal++; if (this.loads.some(l => l.on && !l.fly)) return; this.glide(this.card, this.o.calm ? 0.2 : dur); this.tell({ k: 'up', dur }) })
    clock.at(t + 0.04 + dur, () => { if (this.state === 'play') { this.bob.v = -60; this.mood = null; this.palMood = null } if (this.shine < 0) this.shine = 0 })
  }

  // ---------- time ----------

  update(dt: number) {
    const calm = !!this.o.calm, d = this.clock.tick(dt)
    if (this.dk < 1) {
      this.dk = Math.min(1, this.dk + d / this.dd); const k = this.falling ? this.dk ** 1.7 : ease(this.dk)
      this.h = this.dk >= 1 ? this.to : lerp(this.from, this.to, calm ? ease(this.dk) : k)
    }
    // The camera is a little behind, so a drop pulls away from it.
    const aim = Math.max(this.h, -1); this.cam += (aim - this.cam) * (calm ? 1 : 1 - Math.exp(-dt * 16)); this.cam = clamp(this.cam, aim - 3.2, aim + 3.2)
    if (!calm) { spring(this.bob, 420, 13, d); spring(this.squash, 340, 13, d); spring(this.jig, 900, 26, d); spring(this.lean, 60, 3, d); spring(this.gate, 900, 12, d) } else this.bob = { x: 0, v: 0 }
    for (const s of this.stuck) {
      if (s.k >= 1 && !calm) { s.wv += (-1500 * s.wob - 13 * s.wv) * d; s.wob += s.wv * d }
      if (s.off) { s.fv += 1100 * d; s.fall += s.fv * d; if (calm) s.fall = 999 }
    }
    this.stuck = this.stuck.filter(s => s.fall < 420)
    for (const l of this.loads) if (l.fly) { l.fly.vy += 1300 * d; l.fly.x += l.fly.vx * d; l.fly.y += l.fly.vy * d; l.fly.r += l.fly.vr * d }
    this.loads = this.loads.filter(l => !l.fly || (!calm && l.fly.y < HOUSE.H + 40))
    if (this.lock) { this.lock.v += 900 * d; this.lock.y = Math.min(34, this.lock.y + this.lock.v * d); this.lock.r += d * 5 * (this.lock.y < 34 ? 1 : 0) }
    if (this.flash) { this.flash.t += d; if (this.flash.t > 0.34) this.flash = null }
    this.refuse = Math.max(0, this.refuse - dt * 2.4); this.pull.k = clamp(this.pull.k + (this.aimed ? dt : -dt) * 9, 0, 1)
    this.bits.update(d)
    if (this.shine >= 0) { if (this.shine === 0) this.tell({ k: 'glint' }); this.shine += dt * 1.1; if (this.shine > 1) this.shine = -1 }
    if (this.busy || this.aimed || this.state !== 'play') { this.quiet = 0; this.idle = null } else if (!calm) this.think(dt)
    this.wave = clamp(this.wave + (this.idle?.k === 'wave' ? dt : -dt) * 5, 0, 1)
    if (!this.busy && !this.aimed) this.awake -= dt; else this.awake = 1.2
  }
  /** Small things while you think: Pi peers down, the friend waves, the ring and the lock glint together. */
  private think(dt: number) {
    const was = this.quiet; this.quiet += dt
    if (this.idle) { this.idle.t += dt; if (this.idle.t > (this.idle.k === 'yawn' ? 1.3 : 1.1)) this.idle = null }
    const each = (s: number, off: number) => Math.floor((was + off) / s) !== Math.floor((this.quiet + off) / s)
    if (each(5, 1)) this.shine = 0
    if (each(3.4, 0) && !this.idle) { const n = Math.floor(this.quiet / 3.4) % 3; this.idle = { k: n === 1 ? 'wave' : n === 2 ? 'peek' : 'yawn', t: 0 }; if (this.idle.k === 'yawn') this.tell({ k: 'yawn' }) }
  }

  // ---------- drawing ----------

  /** The spot where the nth weight sits on the roof. */
  private roof(i: number): P & { s: number } { const p = this.car(), y = this.bob.x * 0.06 * p.s; return { x: p.x, y: p.y + y - (ROOF + 1 + i * (WEIGHT_H + 1.5)) * p.s, s: p.s } }
  private pose(s: Stuck): Pose3 {
    const { x, y } = s.hit, end: [number, number, number] = [x / 420 + (s.kind - 1) * 0.09, -0.34, 0.92], k = s.k
    if (s.off) { const a = s.spin * (s.fall / 160); return { tip: [x + s.spin * 3 * (s.fall / 100), y + s.fall, 10 + s.fall * 0.2], dir: norm([end[0] + Math.sin(a), end[1] + a * 0.4, end[2] * Math.cos(a)]), roll: a } }
    if (k >= 1) return { tip: [x, y, 0], dir: norm([end[0] + s.wob * 0.12, end[1] + s.wob * 0.34, end[2]]), roll: s.kind * 0.4 }
    const q = 1 - (1 - k) ** 1.5
    return { tip: [lerp(s.from.x, x, q), lerp(s.from.y, y, q) - Math.sin(k * Math.PI) * 34, lerp(300, 0, k)], dir: norm([end[0] * k, lerp(0.42, end[1], k), 0.92]), roll: s.kind * 0.4 + (1 - k) * 5 }
  }
  private rider(p: Spot): Rider {
    const b = HOUSE.board, t = this.clock.t, a = this.aimed, to = a ? { x: b.x + a.x * b.s, y: b.y + a.y * b.s } : null, id = this.idle
    let look: Eyes = to ? { x: clamp((to.x - p.x) / 120, -1, 1), y: clamp((to.y - p.y) / 120, -1, 1) } : { x: -0.5, y: 0.8 }
    if (id?.k === 'yawn') look = { x: 0, y: -0.4 }; else if (!to) look = { x: Math.sin(t * 0.9) * 0.6 - 0.2, y: 0.75 }
    const fall = this.dk < 1 && Math.abs(this.to - this.from) > 20
    let mood: Mood = this.mood ?? (id?.k === 'yawn' ? 'sleepy' : this.nervous ? 'scared' : 'ok')
    if (this.state === 'play' && this.dk >= 1 && this.mood === null && this.left <= 4 && this.darts.length) mood = 'happy'
    const wave = this.wave > 0 ? this.wave * (0.5 + Math.sin(t * 13) * 0.3) : 0
    return { mood, look: { ...look, shut: t % 3.7 < 0.11 }, t, up: this.outside > 0.95 ? 1 : fall ? 0.95 : wave, swing: 0, kick: this.outside > 0 && this.outside < 1 ? Math.sin(t * 30) : 0, lift: fall && this.falling && !this.o.calm ? 9 : 0 }
  }

  draw(c: Ctx, w: number) {
    const { o } = this, u = w / 360, v = this.view(), t = v.t, b = HOUSE.board, dark = !!o.dark, jig = this.jig.x * 0.05
    c.save(); c.scale(u, u)
    if (this.clock.shake > 0) c.translate(Math.sin(this.clock.t * 71) * this.clock.shake * 5, Math.cos(this.clock.t * 57) * this.clock.shake * 4)
    // The scene.
    c.save(); c.beginPath(); c.rect(-10, -10, 380, HOUSE.floor + 10); c.clip()
    HOUSE.back(c, v)
    const p = this.car(), bob = this.bob.x * 0.06 * p.s, sq = clamp(this.squash.x, -0.25, 0.25)
    const me = this.rider(p)
    c.save(); c.translate(p.x, p.y + bob); c.rotate(this.lean.x * 0.05); c.scale(p.s * (1 + sq * 0.6), p.s * (1 - sq))
    drawCar(c, { n: this.count, vx: clamp((HOUSE.eye.x - p.x) / p.s, -34, 34), vy: clamp((HOUSE.eye.y - p.y) / p.s, -120, 50), lamp: this.lamp, rider: this.outside > 0.02 ? null : me, bad: this.bad })
    c.restore()
    this.loads.forEach((l, i) => { if (l.on && !l.fly && !l.key) this.weight(c, l, this.roof(i), 0) })
    HOUSE.strip(c, v)
    // The gate, and whoever is waiting behind it.
    const g = HOUSE.at(0, v), f = HOUSE.friend(v)
    if (g.y - 90 * g.s < HOUSE.floor) {
      c.save(); c.translate(g.x, g.y + 5); c.scale(g.s, g.s)
      drawGate(c, this.open, this.gate.x * 0.05, Math.max(this.wants ? 0.55 + Math.sin(t * 6) * 0.35 : 0, this.shine >= 0 ? Math.sin(Math.min(1, this.shine) * Math.PI) : 0), this.shut < 0.5 && !this.lock ? null : { x: 0, y: this.lock?.y ?? 0, r: this.lock?.r ?? 0 }); c.restore()
    }
    if (this.outline !== null) this.ghost(c, this.outline)
    if (f.y < HOUSE.floor + 60) {
      const mood: Mood = this.palMood ?? (this.nervous ? 'scared' : 'ok'), glad = this.outside > 0.95, hop = glad && !o.calm ? Math.abs(Math.sin(t * 11)) * 12 : 0
      c.save(); c.translate(f.x, f.y - hop * f.s); c.scale(f.s, f.s); ball(c, 0, hop, 28, 6, '#5c2a1c44')
      drawSweet(c, this.pal, { mood, look: glad ? { x: 1, y: 0 } : { x: clamp((p.x - f.x) / 90, -1, 1), y: clamp((p.y - 40 - f.y) / 90, -1, 1), shut: (t + 1.3) % 4.1 < 0.12 }, t, up: glad ? 1 : this.wave > 0 ? this.wave : 0 }); c.restore()
      if (this.outside > 0.02) {
        const k = this.outside, x = lerp(g.x, f.x + 44 * f.s, k), y = lerp(g.y, f.y, k)
        c.save(); c.translate(x, y - this.hop - (glad && !o.calm ? Math.abs(Math.sin(t * 11 + 1.4)) * 12 * f.s : 0)); const s = lerp(0.5 * g.s, f.s * 0.86, k); c.scale(s, s); drawRider(c, { ...me, look: glad ? { x: -1, y: 0 } : me.look }); c.restore()
      }
    }
    c.restore()
    // The board.
    wall(c, HOUSE.floor, HOUSE.H, dark); box(c, -4, HOUSE.floor - 3, 368, 9, 0, INK); box(c, -4, HOUSE.floor - 1, 368, 5, 0, dark ? '#8c4a6a' : '#ff8fb8')
    c.save(); c.translate(b.x + jig, b.y + jig * 0.6); c.scale(b.s, b.s); c.save(); c.globalAlpha = 0.16; ball(c, 5, 16, R.edge, R.edge, '#3a1030'); c.restore()
    if (o.make) { this.board ??= this.bake(o.make); c.drawImage(this.board, -R.edge - 4, -R.edge - 4, (R.edge + 4) * 2, (R.edge + 8) * 2) } else paintBoard(c)
    if (this.shine >= 0) glint(c, this.shine)
    if (this.flash) lightUp(c, this.flash.d, this.flash.inner, 1 - this.flash.t / 0.34, false)
    if (this.aimed) lightUp(c, this.aimed.d, this.aimed.inner, 0.9, true)
    for (const s of this.stuck) dartShadow(c, this.pose(s))
    for (const s of this.stuck) if (s.k >= 1) drawDart(c, this.pose(s), s.kind)
    c.restore()
    this.hud(c)
    this.hand(c, b)
    c.save(); c.translate(b.x, b.y); c.scale(b.s, b.s); for (const s of this.stuck) if (s.k < 1) drawDart(c, this.pose(s), s.kind); c.restore()
    // Points on their way to the roof, and what flew off it.
    this.loads.forEach((l, i) => {
      if (l.fly) { this.weight(c, l, { ...l.fly, s: 1 }, l.fly.r); return }
      if (l.key && this.keyFly > 0) { const a = this.roof(i), z = { x: g.x, y: g.y - 32 * g.s }, k = ease(this.keyFly); c.save(); c.translate(lerp(a.x, z.x, k), lerp(a.y, z.y, k) - Math.sin(k * Math.PI) * 14); c.rotate(k * Math.PI * 2.5); drawKey(c, 24); c.restore(); return }
      if (l.on) return
      const z = this.roof(i), k = ease(l.k), s = lerp(1.25, z.s, k) * (l.k < 0.25 ? 0.5 + l.k * 2 : 1)
      this.weight(c, l, { x: lerp(l.from.x, z.x, k), y: lerp(l.from.y, z.y, k) - Math.sin(k * Math.PI) * 46, s }, Math.sin(k * Math.PI) * 0.3)
    })
    if (this.aimed) this.bubble(c, this.aimed.d, b)
    this.bits.draw(c, flat(20)); this.bits.drawWords(c, flat(0), 360, HOUSE.H)
    c.restore()
  }
  private bake(make: NonNullable<Options['make']>) { const k = 3, n = R.edge + 4, cv = make(Math.ceil(n * 2 * k), Math.ceil((n + 4) * 2 * k)), q = cv.getContext('2d')!; q.scale(k, k); q.translate(n, n); paintBoard(q); return cv }
  private weight(c: Ctx, l: Load, p: P & { s: number }, r: number) { c.save(); c.translate(p.x, p.y); c.rotate(r); c.scale(p.s, p.s); drawWeight(c, l.ring, l.n, WEIGHT_W, WEIGHT_H); c.restore() }
  /** A dashed outline where this dart would leave the lift: red if that loses the card. */
  private ghost(c: Ctx, left: number) {
    const d = this.aimed!.d, q = this.car(left), bad = left < 0 || left === 1 || (left === 0 && d.ring !== 'D'), col = bad ? '#ff4d5e' : '#ffffff'
    c.save(); c.translate(q.x, q.y); c.scale(q.s, q.s); c.globalAlpha = 0.6; c.setLineDash([7, 5]); c.lineDashOffset = -this.clock.t * 22
    line(c, 6, INK, () => c.roundRect(-CAR.w / 2 - 5, -CAR.h - 5, CAR.w + 10, CAR.h + 10, 8)); line(c, 3, col, () => c.roundRect(-CAR.w / 2 - 5, -CAR.h - 5, CAR.w + 10, CAR.h + 10, 8)); c.restore()
  }
  private hud(c: Ctx) {
    const { left, par: pr } = HOUSE, dark = !!this.o.dark
    box(c, left.x - 38, left.y - 22, 76, 47, 15, INK); box(c, left.x - 35, left.y - 19, 70, 41, 12, this.bad ? '#ff6b6b' : '#fffaf0'); label(c, this.count, left.x, left.y + 2, 38, INK)
    // On Hard par stays hidden while you aim: a missing one would give away a card with no checkout.
    const n = par(this.card), s = SPECS[this.o.level].cant && this.state === 'play' ? '?' : n <= VISIT ? `${n}` : '–'
    label(c, 'PAR', pr.x, pr.y - 17, 11, dark ? '#e0a6bd' : '#a8485f'); label(c, s, pr.x, pr.y + 4, 25, dark ? '#fff1f6' : INK)
  }
  /** The darts you have not thrown, and the one you are holding, which follows your finger. */
  private hand(c: Ctx, b: Spot) {
    const { hand } = HOUSE, rest = VISIT - this.darts.length, up = this.state === 'play' && rest > 0 ? this.pull.k : 0, no = this.refuse > 0 ? Math.sin(this.refuse * 26) * this.refuse : 0
    for (let i = rest - 1; i >= 0; i--) {
      const kind = this.darts.length + i, x = hand.x + (1 - i) * 13, lie = (1 - i) * 0.34, k = i ? 0 : ease(up)
      // The next one swells and turns to where you point.
      const want = Math.atan2(b.x + this.pull.x * b.s - x, -(b.y + this.pull.y * b.s - hand.y))
      c.save(); c.translate(x + k * 6, hand.y - k * 12); c.rotate(lerp(lie, want, k) + (i ? 0 : no * 0.5 + k * Math.sin(this.clock.t * 24) * 0.03)); drawSpare(c, kind, 42 * (1 + k * 0.35)); c.restore()
    }
  }
  private bubble(c: Ctx, d: Dart, b: Spot) {
    const key = d.ring === 'D', s = d.ring === 'S' ? `${d.v}` : d.n === 25 ? '50' : `${key ? 2 : 3}×${d.n} = ${d.v}`, w = (key ? 34 : 18) + s.length * 11.5, y = b.y - R.edge * b.s - 4, x = b.x
    box(c, x - w / 2 - 3, y - 17, w + 6, 35, 15, INK); box(c, x - w / 2, y - 14, w, 27, 12, key ? '#ffc83d' : '#fffaf0'); label(c, s, x + (key ? 11 : 0), y, 21, INK); if (key) { c.save(); c.translate(x - w / 2 + 16, y); drawKey(c, 14, '#fff6d8'); c.restore() }
  }
  /** Why it ended, for the page to say. */
  why() { return bustWhy(this.card, this.darts) }
}
/** Bits live in a flat picture here: 36 pixels to a unit, z going up. Their floor is `high` units above the top, so nothing bounces inside it. */
const flat = (high: number): Eye => ({ cos: 1, p: (x, y, z = 0) => ({ x: x * 36, y: (y - z + high) * 36, f: 36 }) })
const norm = (v: [number, number, number]): [number, number, number] => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
