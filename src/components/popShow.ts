import { ball, line, type Ctx } from './chaserArt'
import { dealer, drawMate, hands, plate, TONES, type Kind, type Mate, type Mood, type Pose } from './popArt'
import { D, DAY, horizon, live, NIGHT, paintProp, paintSea, PROPS, sizeIn } from './popTank'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { seeded } from '../lib/rng'

/**
 * Pop's tank: the bubbles, who is in them, and everyone who has been let out.
 *
 * It is never told which bubbles fit the rule. A bubble arrives as its words,
 * its size, its lane and whether it is golden (`Riser`), and who is in it comes
 * from the show's own dice. So nobody in a bubble can give the answer away:
 * there is nothing for them to know. What a tap or a lost bubble meant is said
 * afterwards, by `right`, `wrong` and `away`.
 *
 * Whatever isn't a bubble you can still pop is drawn behind the ones you can,
 * so nothing ever covers a number that matters.
 */

/** The tank's height, and how far above its bottom bubbles are born: just over the rule card. */
export const H = 460, BORN = H - 130
/** A number bubble's size; sum bubbles are bigger. */
export const SIZE = 64, SUM_SIZE = 84
/** Everything the tank is told about a new bubble. Whether it fits the rule isn't in here, and mustn't be. */
export interface Riser { id: number; text: string; golden: boolean; size: number; /** Its lane, in percent of the width. */ x: number; /** Where its middle waits with reduced motion, in pixels from the top. */ rest: number; /** When it was born, on the show's clock, and how long it takes to float away, in ms. */ at: number; dur: number }
export type Tell = { k: 'pop'; run: number; golden: boolean } | { k: 'join' } | { k: 'thud' } | { k: 'huff' } | { k: 'press' } | { k: 'loop' } | { k: 'fizz' } | { k: 'sink' } | { k: 'miss' }
export interface Options { calm?: boolean; dark?: boolean; tell?: (e: Tell) => void; make?: (w: number, h: number) => HTMLCanvasElement; /** The clock bubbles are timed on, in ms: the page's own, because the show's stops for a hit. */ now: () => number; seed?: number; /** A smaller tank, for How to play and the start screen. */ h?: number }

type Antic = 'blink' | 'glance' | 'wave' | 'turn' | 'peek'
/** Somebody in a bubble, on the way up. */
interface Rider { b: Riser; m: Mate; phase: number; grow: number; gv: number; sq: number; sv: number; antic: { a: Antic; t: number; dur: number; side: number } | null; next: number; look: { x: number; y: number; left: number }; st: 'live' | 'fizz' | 'sink'; t: number; /** Held at a spot instead of floating up, and the spot it is on its way to. */ pin: { x: number; y: number; tx: number; ty: number } | null }
/** Somebody who has been let out: joyful at first, then one of the shoal. x is from the middle of the tank and z goes away from the glass. */
interface Pal { m: Mate; x: number; y: number; z: number; yaw: number; t: number; st: 'free' | 'shoal'; from: { x: number; y: number; r: number }; seat: number; side: number; up: number; scale: number; vx: number; turn: number }
interface Sulker { m: Mate; x: number; y: number; t: number; why: string; r: number; side: number; /** Where its sign is. */ sign: { x: number; y: number } }
interface Presser { m: Mate; x: number; t: number; why: string }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number }

const TAU = Math.PI * 2, U = 34
/** The bubbles live on the glass, so for the flying bits a unit is U pixels and nothing is ever farther away. */
const EYE: Eye = { p: (x, y, z = 0) => ({ x: x * U, y: (y - z) * U, f: U }), cos: 1 }
/** How big each kind is drawn, so that claws and fins stay inside the glass. */
const FIT: Record<Kind, number> = { fish: 0.86, crab: 0.8, octopus: 0.94, jelly: 0.98, turtle: 0.84, star: 0.86, puffer: 0.94, axolotl: 0.8, narwhal: 0.86, ray: 0.88 }
/** How many of the shoal are drawn in full, and how many more as plain shapes far behind. A phone that can't keep up gets the next pair. The bubbles are never touched. */
export const CROWD: readonly (readonly [near: number, far: number])[] = [[7, 24], [5, 16], [3, 8]]
const NEAR = CROWD[0][0], FAR = CROWD[0][1]
/** Seconds: once round the tank, a sulk before it leaves, a sulk in all, a face against the glass, and the last bubbles sinking. */
export const LOOP = 1.45, SULK = 1.95, HUFF = 0.75, PRESS = 1.55, SINK = 1.6
/** How far behind each other they swim past, as a part of the way round. */
const GAP = 0.055
/** A frame slower than this on average (in seconds) means the phone is struggling. */
const SLOW = 0.025
/** The way today's bubbles have always risen, cubic-bezier(.35, .15, .7, 1), and spread out to their lanes (ease-out). */
const curve = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  if (!(x > 0)) return 0; if (x >= 1) return 1
  let a = 0, b = 1; const at = (p: number, q: number, u: number) => 3 * p * u * (1 - u) ** 2 + 3 * q * u * u * (1 - u) + u ** 3
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (at(x1, x2, m) < x) a = m; else b = m }
  return at(y1, y2, (a + b) / 2)
}
export const RISE = curve(0.35, 0.15, 0.7, 1), SPREAD = curve(0, 0, 0.58, 1)
const farCol = (m: Mate) => (m.crown ? TONES[5] : m.tone)[0]

export class PopShow {
  readonly o: Options
  readonly h: number
  riders: Rider[] = []
  shoal: Pal[] = []
  sulkers: Sulker[] = []
  pressers: Presser[] = []
  /** Everyone who has been let out, the far ones too. */
  freed = 0
  /** Where the player looks from (-1 to 1 each way), when the phone's tilt or a mouse says so. */
  tilt: { x: number; y: number } | null = null
  /** How much of the shoal is drawn: 0 is all of it. */
  tier = 0
  w = 360
  private readonly born: number
  private readonly hor: number
  private readonly g: number
  private clock = new Clock()
  private bits: Bits
  private dice: () => number
  private deal: (golden: boolean) => Mate
  private crowd: { col: string; k: number }[] = []
  private drops: Drop[] = []
  private gains: { x: number; y: number; s: string; t: number }[] = []
  private loop = -1
  private cam = { x: 0, y: 0 }
  private push = 0
  private dim = 0
  private dimTo = 0
  private glow = 0
  private awake = 2
  private pace = { mean: 1 / 60, rest: 1.5 }
  private art: { key: string; back: HTMLCanvasElement; glass: HTMLCanvasElement; gold: HTMLCanvasElement; props: HTMLCanvasElement[] } | null = null

  constructor(o: Options) { this.o = o; this.h = o.h ?? H; this.born = this.h - 130; this.hor = horizon(this.h); this.g = sizeIn(this.h); this.dice = seeded(o.seed ?? 5); this.deal = dealer(this.dice); this.bits = new Bits(this.dice); this.setLook(!!o.dark, !!o.calm) }
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.art = null; this.awake = 1 }
  /** Still, and nothing will move until something happens. */
  get resting() { return !!this.o.calm && this.awake <= 0 && this.riders.every(r => r.pin) }
  /** The shoal is on its way round. */
  get looping() { return this.loop >= 0 }
  private tell(e: Tell) { this.awake = 1.6; this.o.tell?.(e) }

  // ---------- where things are ----------

  /** Where the middle of a bubble is now. */
  at(r: Rider) {
    if (r.pin) return { x: r.pin.x, y: r.pin.y + (this.o.calm ? 0 : Math.sin(this.clock.t * 1.7 + r.phase) * 2) }
    const age = this.o.now() - r.b.at, R = r.b.size / 2, X = (r.b.x / 100) * this.w
    if (this.o.calm) return { x: X, y: r.b.rest }
    const sway = 6 * Math.sin((age / 1000 / (2.4 + (r.b.id % 3) * 0.4)) * TAU)
    return { x: lerp(this.w / 2, X, SPREAD(age / 500)) + sway, y: lerp(this.born, -30 - R, RISE(age / r.b.dur)) - (r.st === 'fizz' ? r.t * 130 : r.st === 'sink' ? -r.t * r.t * 95 : 0) }
  }
  /** The bubble under a finger, or undefined. A few pixels past the edge still count, and the nearest one wins. */
  hit(x: number, y: number) {
    let best: number | undefined, d0 = Infinity
    for (const r of this.riders) if (r.st === 'live') { const p = this.at(r), d = Math.hypot(p.x - x, p.y - y); if (d <= r.b.size / 2 + 5 && d < d0) { d0 = d; best = r.b.id } }
    return best
  }
  /** A point in the tank on the canvas. What is on the glass (z = 0) never moves as the camera leans, so the bubbles stay under a finger. */
  see(x: number, y: number, z: number) { const f = D / (D + z), k = 1 - f; return { x: this.w / 2 + x * f - this.cam.x * 62 * k, y: this.hor + (y - this.hor) * f - this.cam.y * 26 * k, f } }
  /** Where number `i` of the shoal belongs: somewhere on a ring that goes behind the arch and in front of it. */
  private seat(i: number) { const still = !!this.o.calm, t = this.clock.t, a = (still ? 0 : t * 0.5) - i * 0.36, r = 1 - (i % 3) * 0.13; return { x: Math.cos(a) * this.w * 0.52 * r, y: this.h - (92 + (i % 3) * 15) * this.g + (still ? 0 : Math.sin(t * 1.7 + i) * 4), z: 250 + Math.sin(a) * 165 * r } }
  /** Out of the ring, past your nose and back, after a clean wave. `k` runs from 0 to 1. */
  private round(i: number, k: number) { const s = Math.sin(k * Math.PI), z = lerp(330, -175, s) + (i % 4) * 22; return { x: (Math.sin(lerp(-0.93, 0.93, k)) * this.w * 0.85 * (D + z)) / D, y: this.h * (0.72 - s * 0.28) + ((i % 3) - 1) * 24, z } }

  // ---------- what happens ----------

  rise(b: Riser, pin?: { x: number; y: number }) {
    this.awake = 1.6
    this.riders.push({ b, m: this.deal(b.golden), phase: this.dice() * TAU, grow: this.o.calm ? 1 : 0.25, gv: 0, sq: 0, sv: 0, antic: null, next: 0.5 + this.dice() * 1.6, look: { x: 0, y: 0, left: 0 }, st: 'live', t: 0, pin: pin ? { x: pin.x, y: this.o.calm ? pin.y : this.born, tx: pin.x, ty: pin.y } : null })
  }
  /** Sends a pinned bubble to another spot. */
  pin(id: number, x: number, y: number) { const p = this.riders.find(r => r.b.id === id)?.pin; if (!p) return; p.tx = x; p.ty = y; if (this.o.calm) { p.x = x; p.y = y } this.awake = 1.6 }
  private take(id: number) { const r = this.riders.find(x => x.b.id === id); this.riders = this.riders.filter(x => x !== r); return r }
  /** A bubble bursts: a ring, drops, and every other bubble is pushed and looks round. All of them alike, whatever the tap meant. */
  private burst(x: number, y: number, R: number, col: string, dull: boolean) {
    if (!this.o.calm) {
      this.bits.ring(x / U, y / U, 0, (R * 1.5) / U, dull ? '#8d86a8' : '#ffffff', 0.38); if (!dull) this.bits.ring(x / U, y / U, 0, (R * 1.05) / U, col, 0.5)
      this.spill(x, y, R * 0.8, dull ? 7 : 14, dull ? 55 : 120, 3)
    }
    this.turnTo(x, y, 9)
  }
  private spill(x: number, y: number, R: number, n: number, speed: number, fat: number) {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.dice() * 0.3, v = speed * (0.6 + this.dice() * 0.7); this.drops.push({ x: x + Math.cos(a) * R, y: y + Math.sin(a) * R, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, r: 1.8 + this.dice() * fat, t: 0, life: 0.5 + this.dice() * 0.5 }) }
    if (this.drops.length > 90) this.drops.splice(0, this.drops.length - 90)
  }
  /** Everyone in a bubble looks at a spot, and the nearer ones wobble. */
  private turnTo(x: number, y: number, hard: number) {
    for (const r of this.riders) { const p = this.at(r), dx = x - p.x, dy = y - p.y; r.look = { x: clamp(dx / 70, -1, 1), y: clamp(dy / 70, -1, 1), left: 0.7 }; r.antic = null; r.sv += hard * Math.exp(-Math.hypot(dx, dy) / 110) }
  }
  /** A tap on nothing but water: a little ring, and they look. */
  miss(x: number, y: number) { if (!this.o.calm) { this.bits.ring(x / U, y / U, 0, 20 / U, '#ffffff', 0.35); this.spill(x, y, 6, 4, 40, 1.4) } this.turnTo(x, y, 3); this.tell({ k: 'miss' }) }
  /** It fitted. Out they come, and off to join the others. */
  right(id: number, gain: number, run: number) {
    const r = this.take(id); if (!r) return
    const p = this.at(r), R = r.b.size / 2, calm = !!this.o.calm
    this.burst(p.x, p.y, R, r.m.tone[0], false); this.gains.push({ x: p.x, y: p.y - R * 0.4, s: `+${gain}`, t: 0 })
    if (r.b.golden && !calm) this.bits.spray('star', 12, p.x / U, this.h / U, (this.h - p.y) / U, 3.4, ['#ffc83d', '#fff3b8', '#ffffff'], 0.17, 0.8)
    this.join({ m: r.m, x: p.x - this.w / 2, y: p.y, z: 0, yaw: 0, t: calm ? 9 : 0, st: calm ? 'shoal' : 'free', from: { x: p.x - this.w / 2, y: p.y, r: R }, seat: 0, side: this.dice() < 0.5 ? -1 : 1, up: 1, scale: R / 27, vx: 0, turn: 0 }, 0)
    this.push = Math.min(1, this.push + 0.4)
    this.tell({ k: 'pop', run, golden: r.b.golden })
  }
  /** One more for the shoal. When it is full, whoever has been in it longest swims off to the back. */
  private join(s: Pal, k: number) {
    this.freed++; this.shoal.push(s)
    if (this.shoal.length > NEAR) { this.crowd.push({ col: farCol(this.shoal.shift()!.m), k }); if (this.crowd.length > FAR) this.crowd.shift() }
    this.shoal.forEach((q, i) => { q.seat = i }); if (s.st === 'shoal') { Object.assign(s, this.seat(s.seat)); s.scale = this.big }
  }
  /** A shoal that is there already: the start screen and How to play have a small one. */
  stock(n: number) { for (let i = 0; i < n; i++) this.join({ m: this.deal(false), x: 0, y: 0, z: 0, yaw: 0, t: 9, st: 'shoal', from: { x: 0, y: 0, r: 32 }, seat: 0, side: 1, up: 0, scale: this.big, vx: 0, turn: 0 }, 1); for (const s of this.shoal) if (s.st === 'shoal') Object.assign(s, this.seat(s.seat)) }
  /** How big somebody in the shoal is at the glass. */
  private get big() { return 0.98 * Math.max(0.72, this.g) }
  /** It didn't fit. A dull thud, and whoever was in there holds up the reason. */
  wrong(id: number, why: string) {
    const r = this.take(id); if (!r) return
    const p = this.at(r); this.burst(p.x, p.y, r.b.size / 2, '#8d86a8', true); this.clock.jolt(0.55); this.clock.freeze(0.05)
    this.sulkers.push({ m: r.m, x: p.x, y: p.y, t: 0, why, r: r.b.size / 2, side: p.x < this.w / 2 ? -1 : 1, sign: this.signSpot(p.x, p.y, r.b.size / 2, why) })
    for (const s of this.shoal) s.up = 0
    this.tell({ k: 'thud' }); this.clock.at(SULK, () => this.tell({ k: 'huff' }))
  }
  /** Where the sign with the reason goes: over or under, and how far to the side, wherever the fewest bubbles will cross it in the next second. They come from below, so over it is the usual place. */
  private signSpot(x: number, y: number, R: number, why: string) {
    const half = Math.min(this.w / 2 - 8, why.length * 3.6 + 12), now = this.o.now(), rows = [y - R - 16, y + R + 21].filter(Y => Y > 16 && Y < this.born + 22)
    let best = { x, y: rows[0] ?? y - R - 16 }, least = Infinity
    for (const Y of rows) for (const side of [0, -0.6, 0.6]) {
      const X = clamp(x + side * half, half + 6, this.w - half - 6), n = this.riders.reduce((sum, r) => sum + [0, 400, 900, 1400].filter(ms => { const q = r.pin ? r.pin.ty : lerp(this.born, -30 - r.b.size / 2, RISE((now + ms - r.b.at) / r.b.dur)), qx = r.pin ? r.pin.tx : (r.b.x / 100) * this.w; return Math.abs(qx - X) < half + r.b.size / 2 - 4 && Math.abs(q - Y) < 12 + r.b.size / 2 }).length, 0) + Math.abs(X - x) / 400
      if (n < least) { least = n; best = { x: X, y: Y } }
    }
    return best
  }
  /** A right one got away. Only now, when it is out of the tank, does it look back in. */
  away(id: number, why: string) { const r = this.take(id); if (!r) return; this.pressers.push({ m: r.m, x: clamp(r.pin ? r.pin.x : (r.b.x / 100) * this.w, 50, this.w - 50), t: 0, why }); this.tell({ k: 'press' }) }
  /** It floated away and that was fine. */
  gone(id: number) { this.take(id) }
  /** The wave is over: whoever is still in a bubble goes, all of them the same way. */
  end(left: readonly number[], clean: boolean) {
    for (const r of this.riders) if (left.includes(r.b.id)) { r.st = 'fizz'; r.t = 0 }
    if (left.length) this.tell({ k: 'fizz' })
    if (clean) { this.glow = 1; if (this.shoal.length) { if (!this.o.calm) this.loop = 0; this.clock.at(0.15, () => this.tell({ k: 'loop' })) } }
  }
  /** Something to be glad about: a combo, or a new level. */
  cheer() { this.awake = 1.6; for (const s of this.shoal) s.up = 1 }
  /** Out of hearts: the light goes, and every bubble still up loses its air and sinks. */
  over(left: readonly number[]) { for (const r of this.riders) if (left.includes(r.b.id)) { r.st = 'sink'; r.t = 0; r.antic = null } this.dimTo = 1; this.tell({ k: 'sink' }) }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt), calm = !!this.o.calm, t = this.clock.t
    this.watch(dt)
    this.awake -= dt; this.bits.update(d); this.push *= Math.exp(-dt * 2); this.glow = Math.max(0, this.glow - dt * 0.8); this.dim += (this.dimTo - this.dim) * (1 - Math.exp(-dt * 4))
    const want = calm ? { x: 0, y: 0 } : this.tilt ?? { x: Math.sin(t * 0.23) * 0.32, y: Math.sin(t * 0.17) * 0.2 }, q = 1 - Math.exp(-dt * 5); this.cam.x += (want.x - this.cam.x) * q; this.cam.y += (want.y - this.cam.y) * q
    for (const p of this.drops) { p.t += d; p.vx *= Math.exp(-d * 4); p.vy = p.vy * Math.exp(-d * 4) - 60 * d; p.x += p.vx * d; p.y += p.vy * d }
    this.drops = this.drops.filter(p => p.t < p.life)
    for (const g of this.gains) g.t += dt
    this.gains = this.gains.filter(g => g.t < 0.75)
    for (const r of this.riders) this.ride(r, dt)
    this.riders = this.riders.filter(r => !(r.st === 'fizz' && r.t > 0.32) && !(r.st === 'sink' && r.t > SINK))
    if (this.loop >= 0) { this.loop += d / LOOP; if (this.loop > 1 + NEAR * GAP) this.loop = -1 }
    for (const s of this.shoal) this.swim(s, d)
    for (const s of this.sulkers) s.t += d
    this.sulkers = this.sulkers.filter(s => s.t < SULK + HUFF)
    for (const p of this.pressers) p.t += d
    this.pressers = this.pressers.filter(p => p.t < PRESS)
    for (const c of this.crowd) c.k = Math.min(1, c.k + dt)
  }
  /** Frames that keep coming late mean the phone can't keep up, so fewer of the shoal are drawn. */
  private watch(dt: number) {
    const p = this.pace; p.rest -= dt; p.mean += (dt - p.mean) * 0.04
    if (p.rest <= 0 && p.mean > SLOW && this.tier < CROWD.length - 1) { this.tier++; p.rest = 2; p.mean = 1 / 60 }
  }
  /** What goes on in a bubble. It comes from the show's own dice, the time and what everyone can see. */
  private ride(r: Rider, dt: number) {
    const h = Math.min(dt, 0.02)
    r.t += dt
    r.gv += ((1 - r.grow) * 400 - r.gv * 15) * h; r.grow += r.gv * h; if (this.o.calm) r.grow = 1
    r.sv += (-r.sq * 300 - r.sv * 9) * h; r.sq += r.sv * h
    r.look.left -= dt
    if (r.pin) { const q = 1 - Math.exp(-dt * 5.5); r.pin.x += (r.pin.tx - r.pin.x) * q; r.pin.y += (r.pin.ty - r.pin.y) * q }
    if (r.antic) { r.antic.t += dt; if (r.antic.t > r.antic.dur) r.antic = null }
    r.next -= dt
    if (r.next <= 0 && !this.o.calm) {
      const a = this.dice(), side = this.dice() < 0.5 ? -1 : 1, kind: Antic = a < 0.4 ? 'blink' : a < 0.66 ? 'glance' : a < 0.82 ? 'wave' : a < 0.93 ? 'peek' : 'turn'
      r.next = 0.6 + this.dice() * 1.5
      if (!r.antic) r.antic = { a: kind, t: 0, side, dur: { blink: 0.14, glance: 0.9, wave: 0.9, peek: 0.8, turn: 0.75 }[kind] }
    }
  }
  private swim(s: Pal, d: number) {
    s.t += d; s.up = Math.max(0, s.up - d * 1.1)
    const seat = this.seat(s.seat), was = s.x, speed = (k: number) => { s.vx = lerp(s.vx, (s.x - was) / Math.max(d, 1e-3), k) }
    if (s.st === 'free') {
      // A turn for joy where the bubble was, then down into the ring.
      const hold = 0.34, k = clamp((s.t - hold) / 0.95, 0, 1)
      if (s.t < hold) { const q = s.t / hold; s.turn = ease(q) * TAU * s.side; s.y = s.from.y - Math.sin(q * Math.PI * 0.5) * 12; s.scale = (s.from.r / 27) * (1 + Math.sin(q * Math.PI) * 0.22); return }
      const e = ease(k); s.turn = 0
      s.x = lerp(s.from.x, seat.x, e) + Math.sin(k * Math.PI) * 26 * s.side; s.y = lerp(s.from.y - 12, seat.y, e) - Math.sin(k * Math.PI) * 18; s.z = lerp(0, seat.z, e); s.scale = lerp(s.from.r / 27, this.big, e)
      speed(0.3); s.yaw = lerp(s.yaw, clamp(s.vx / 70, -1.35, 1.35), 1 - Math.exp(-d * 12))
      if (k >= 1) { s.st = 'shoal'; s.up = 0.7; this.tell({ k: 'join' }) }
      return
    }
    if (this.o.calm) { Object.assign(s, seat); s.yaw = 0; return }
    const k = this.loop < 0 ? -1 : this.loop - s.seat * GAP, on = k > 0 && k < 1, to = on ? this.round(s.seat, k) : seat, f = 1 - Math.exp(-d * (on ? 11 : 4))
    s.x += (to.x - s.x) * f; s.y += (to.y - s.y) * f; s.z += (to.z - s.z) * f
    speed(Math.min(1, d * 14)); s.yaw += (clamp(s.vx / 55, -1.3, 1.3) - s.yaw) * (1 - Math.exp(-d * 7))
    if (on) s.up = Math.max(s.up, 0.5)
  }

  // ---------- drawing ----------

  /** Paints what never changes, once, at the canvas's own sharpness. */
  private ready(c: Ctx, w: number, h: number) {
    const make = this.o.make, z = clamp(c.getTransform?.().a || 1, 1, 2), key = `${w}|${h}|${z}|${this.o.dark}`
    if (!make || this.art?.key === key) return
    const S = this.o.dark ? NIGHT : DAY, pic = (a: number, b: number, go: (c: Ctx) => void) => { const v = make(Math.ceil(a * z), Math.ceil(b * z)), q = v.getContext('2d')!; q.scale(z, z); go(q); return v }
    // Everything is painted at the size it is shown. The glass is a number bubble's. A sum's is the same picture, bigger.
    const glass = (gold: boolean) => pic(G * 2, G * 2, q => {
      q.translate(G, G)
      if (gold) { const g = q.createRadialGradient(0, 0, 30, 0, 0, G); g.addColorStop(0, '#ffc83dcc'); g.addColorStop(1, '#ffc83d00'); q.fillStyle = g; q.beginPath(); q.rect(-G, -G, G * 2, G * 2); q.arc(0, 0, 31, 0, TAU, true); q.fill() }
      const g = q.createRadialGradient(0, 0, 20, 0, 0, 32); g.addColorStop(0, '#ffffff00'); g.addColorStop(0.75, gold ? '#fff0b040' : '#ffffff2e'); g.addColorStop(1, gold ? '#ffd24db0' : '#ffffff90'); ball(q, 0, 0, 32, 32, g)
      line(q, gold ? 3 : 2, gold ? '#ffffff' : '#ffffffe6', () => q.arc(0, 0, 32, 0, TAU))
    })
    this.art = { key, back: pic(w, h, q => paintSea(q, S, w, h)), glass: glass(false), gold: glass(true), props: PROPS.map(p => { const f = (this.g * D) / (D + p.z); return pic(p.w * f, p.h * f, q => { q.scale(f, f); paintProp(q, p.id, S, p.w, p.h) }) }) }
  }
  draw(c: Ctx, w: number, h: number) {
    this.w = w; this.ready(c, w, h)
    const S = this.o.dark ? NIGHT : DAY, t = this.clock.t
    c.save(); if (this.clock.shake > 0) { const a = this.clock.shake ** 2 * 7; c.translate(Math.sin(t * 71) * a, Math.cos(t * 83) * a) }
    if (this.art) c.drawImage(this.art.back, 0, 0, w, h); else { c.fillStyle = S.mid; c.fillRect(0, 0, w, h) }
    live(c, S, w, h, this.o.calm ? 0 : t, this.cam.x, this.push, !!this.o.dark)
    this.distant(c, t)
    // From the back to the front, so the shoal passes behind the arch and then in front of it.
    const past: Pal[] = [], shown = this.shoal.slice(-CROWD[this.tier][0])
    const list = [...PROPS.map((p, i) => ({ z: p.z, go: () => this.prop(c, i) })), ...shown.map(s => ({ z: s.z, go: () => (s.z < 0 && this.loop >= 0 ? void past.push(s) : this.pal(c, s, t)) }))].sort((a, b) => b.z - a.z)
    for (const o of list) o.go()
    for (const p of this.pressers) this.press(c, p, t)
    for (const s of this.sulkers) this.sulk(c, s, t)
    for (const s of this.sulkers) this.reason(c, s)
    // The shoal only comes past the glass once the wave is over, but a bubble you can pop is on top even then.
    for (const r of this.riders) if (r.st !== 'live') this.rider(c, r, t)
    for (const s of past.sort((a, b) => b.z - a.z)) this.pal(c, s, t)
    for (const r of this.riders) if (r.st === 'live') this.rider(c, r, t)
    for (const p of this.drops) { c.globalAlpha = 1 - p.t / p.life; ball(c, p.x, p.y, p.r, p.r, '#ffffffd0') }
    c.globalAlpha = 1
    const veil = (a: number, col: string) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(-10, -10, w + 20, h + 20); c.globalAlpha = 1 }
    if (this.dim > 0.01) veil(this.dim * 0.26, '#4a1f3d')
    if (this.glow > 0) veil(Math.min(0.16, this.glow * 0.3), '#fff6cf')
    this.bits.draw(c, EYE)
    for (const g of this.gains) { const k = g.t / 0.75, y = g.y - (this.o.calm ? 18 : out(k) * 36); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1; c.font = '700 25px Fredoka, Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.strokeText(g.s, g.x, y); c.fillStyle = '#0f7a59'; c.fillText(g.s, g.x, y); c.globalAlpha = 1 }
    c.restore()
  }
  private prop(c: Ctx, i: number) { const p = PROPS[i], q = this.see(p.x * (this.w / 360), this.h, p.z), pic = this.art?.props[i], f = q.f * this.g; if (pic) c.drawImage(pic, q.x - (p.w * f) / 2, q.y - p.h * f + 6 * f, p.w * f, p.h * f) }
  /** The many at the back: plain little shapes with a tail, and never a number. One fill for each colour. */
  private distant(c: Ctx, t: number) {
    const w = this.w, T = this.o.calm ? 0 : t, top = this.hor + 74 * this.g, many = this.crowd.slice(-CROWD[this.tier][1])
    if (!many.length) return
    c.globalAlpha = 0.5
    for (const [col] of TONES) {
      c.fillStyle = col; c.beginPath()
      many.forEach((f, i) => {
        if (f.col !== col) return
        const a = T * (0.16 + (i % 5) * 0.012) + i * 2.4, d = Math.cos(a) >= 0 ? 1 : -1, x = w / 2 + Math.sin(a) * w * 0.54, y = top + ((i * 37) % 70) * this.g + Math.sin(T + i) * 3, r = (4.4 + (i % 3)) * f.k
        c.moveTo(x + r * 1.35, y); c.ellipse(x, y, r * 1.35, r * 0.82, 0, 0, TAU); c.moveTo(x - d * r, y); c.lineTo(x - d * r * 2.3, y - r * 0.8); c.lineTo(x - d * r * 2.3, y + r * 0.8); c.closePath()
      })
      c.fill()
    }
    c.globalAlpha = 1
  }
  private pal(c: Ctx, s: Pal, t: number) {
    const free = s.st === 'free', p = this.see(s.x, s.y, s.z), k = s.scale * p.f
    c.save(); c.translate(p.x, p.y); if (Math.abs(s.yaw) > 0.2) c.rotate(Math.sin(t * 5 + s.seat) * 0.04); c.scale(k, k)
    if (s.z > 60) c.globalAlpha = clamp(1.12 - s.z / 900, 0.6, 1)
    const mood: Mood = this.dimTo ? 'sad' : free || this.loop >= 0 || s.up > 0.35 ? 'glad' : 'idle'
    drawMate(c, s.m, { t: this.o.calm ? 0 : t + s.seat * 1.7, mood, yaw: s.yaw + s.turn, look: { x: Math.sin(t * 0.7 + s.seat) * 0.5, y: 0 }, shut: !this.o.calm && (t * 0.9 + s.seat * 0.37) % 3 < 0.09, swim: free ? 1 : clamp(Math.abs(s.vx) / 150, 0.15, 1), up: s.up, far: k < 0.8 })
    c.restore()
  }
  private pose(r: Rider, t: number): Pose {
    const a = r.antic, k = a ? Math.sin(clamp(a.t / a.dur, 0, 1) * Math.PI) : 0, T = this.o.calm ? 0 : t
    return {
      t: T + r.phase, mood: r.st === 'sink' ? 'sad' : 'idle', shut: a?.a === 'blink', swim: 0.12, holds: true, up: a?.a === 'wave' ? k * (0.7 + 0.3 * Math.sin(a.t * 26)) : 0,
      yaw: a?.a === 'turn' ? ease(clamp(a.t / a.dur, 0, 1)) * TAU * a.side : a?.a === 'glance' ? k * 0.45 * a.side : Math.sin(T * 1.3 + r.phase) * 0.1,
      look: r.look.left > 0 ? r.look : a?.a === 'glance' ? { x: a.side * k, y: 0 } : a?.a === 'peek' ? { x: 0, y: k } : { x: Math.sin(T * 0.8 + r.phase) * 0.35, y: 0.1 },
    }
  }
  private rider(c: Ctx, r: Rider, t: number) {
    const p = this.at(r), R = r.b.size / 2, age = this.o.now() - r.b.at, calm = !!this.o.calm, sum = r.b.size > SIZE, T = calm ? 0 : t
    const fade = calm && !r.pin ? clamp(age / (r.b.dur * 0.04), 0, 1) * clamp((r.b.dur - age) / (r.b.dur * 0.2), 0, 1) : 1, end = r.st === 'fizz' ? 1 - clamp(r.t / 0.3, 0, 1) : r.st === 'sink' ? 1 - clamp((r.t - 1.1) / 0.5, 0, 1) : 1
    c.save(); c.globalAlpha = fade * end; c.translate(p.x, p.y); const g = Math.max(0.05, r.grow) * (r.st === 'fizz' ? 0.5 + end * 0.5 : r.st === 'sink' ? 1 - Math.min(0.2, r.t * 0.2) : 1); c.scale(g, g)
    const q = clamp(r.sq, -0.2, 0.2), wob = Math.sin(T * 3 + r.phase) * 0.018, sx = 1 + wob + q, sy = 1 - wob - q
    c.save(); const fit = (R / 27) * FIT[r.m.kind]; c.scale(fit * sx, fit * sy); c.translate(0, 1); drawMate(c, r.m, this.pose(r, t)); c.restore()
    // The words never stretch or lean: only what is round them does.
    const s = sizeOf(r.b.text, r.b.size); plate(c, r.b.text, s.y, s.px, s.w, s.h, r.b.golden ? '#d99a00' : '#c9a877'); hands(c, r.m, s.w / 2 - (sum ? 1 : 0.5), s.y + s.h * 0.36)
    this.skin(c, r, R, T, q)
    c.restore()
  }
  /** The bubble's skin: a stretch that travels round it, harder when it was just shaken, and a shine that slides. The glass is a picture, so its rim costs nothing extra. */
  private skin(c: Ctx, r: Rider, R: number, t: number, hit: number) {
    const f = r.phase, e = 0.022 + Math.sin(t * 2.1 + f) * 0.012 + Math.abs(hit) * 0.5, k = (G / 32) * R
    if (this.art) { c.save(); c.rotate(t * 0.8 + f); c.scale(1 + e, 1 - e); c.drawImage(r.b.golden ? this.art.gold : this.art.glass, -k, -k, k * 2, k * 2); c.restore() }
    const a = -2.25 + Math.sin(t * 0.9 + f) * 0.4, q = R * 0.84
    line(c, R * 0.13, '#ffffffd0', () => { c.arc(0, 0, q, a, a + 0.62); c.moveTo(Math.cos(a + 0.86) * q, Math.sin(a + 0.86) * q); c.arc(0, 0, q, a + 0.86, a + 0.88) })
  }
  /** Where a sulker is: a small drop as the bubble goes, a sit, and off in a huff. */
  private sulkAt(s: Sulker) { const off = clamp((s.t - SULK) / HUFF, 0, 1), d = this.o.calm ? 1 : clamp(s.t / 0.3, 0, 1); return { x: s.x + s.side * off * off * 230, y: s.y + 9 * out(d) - Math.sin(d * Math.PI) * 9 + off * 30, off } }
  private sulk(c: Ctx, s: Sulker, t: number) {
    const p = this.sulkAt(s), calm = !!this.o.calm, k = (s.r / 27) * 0.93, q = calm ? 0 : Math.exp(-s.t * 7) * Math.sin(s.t * 34) * 0.3
    if (calm && p.off) return
    c.save(); c.translate(p.x, p.y); c.scale(k * (1 + q), k * (1 - q)); drawMate(c, s.m, { t: calm ? 0 : t * 0.6, mood: 'sulk', yaw: p.off ? s.side * Math.min(1.25, p.off * 5) : -s.side * 0.25, look: { x: -s.side * 0.7, y: 0.5 }, shut: false, swim: p.off, up: 0 }); c.restore()
  }
  /** The sign with the reason. */
  private reason(c: Ctx, s: Sulker) {
    const p = this.sulkAt(s), calm = !!this.o.calm; if (p.off > 0.35) return
    const { px, w } = signFor(c, s.why, 13.5, this.w), k = calm ? 1 : clamp(s.t / 0.12, 0, 1), pop = calm ? 1 : 0.6 + 0.4 * out(k) + Math.sin(k * Math.PI) * 0.12
    c.save(); c.globalAlpha = clamp(1 - p.off / 0.35, 0, 1); c.translate(clamp(s.sign.x + p.x - s.x, w / 2 + 6, this.w - w / 2 - 6), s.sign.y + 9 * out(clamp(s.t / 0.3, 0, 1))); c.scale(pop, pop); plate(c, s.why, 0, px, w, 24, '#d64545', '#a8232b'); c.restore()
  }
  /** The one that got away, its face against the top of the tank from outside. */
  private press(c: Ctx, p: Presser, t: number) {
    const calm = !!this.o.calm, k = calm ? 1 : p.t < 0.2 ? out(p.t / 0.2) : p.t > PRESS - 0.3 ? 1 - ease((p.t - PRESS + 0.3) / 0.3) : 1, flat = calm ? 0.12 : 0.16 + Math.exp(-p.t * 6) * Math.sin(p.t * 30) * 0.18
    c.save(); c.translate(p.x, lerp(-34, 15, k)); c.globalAlpha = 0.5 * k; ball(c, 0, 3, 42, 26, '#ffffff'); c.globalAlpha = 1; c.scale(1.3 * (1 + flat), 1.3 * (1 - flat)); drawMate(c, p.m, { t: calm ? 0 : t, mood: 'press', yaw: 0, look: { x: 0, y: 0.8 }, shut: false, swim: 0.1, up: 0.9 }); c.restore()
    const s = `${p.why} · combo lost`, { px, w } = signFor(c, s, 13, this.w)
    c.save(); c.globalAlpha = k; c.translate(clamp(p.x, w / 2 + 6, this.w - w / 2 - 6), 60); plate(c, s, 0, px, w, 23, '#16916c', '#0f6b4f'); c.restore()
  }
}

/** Half the width of the picture of a bubble's glass, with room for a golden glow. */
const G = 44
/** How big a bubble's words and their plate are. Never smaller than on the flat bubbles Pop had before. */
export function sizeOf(text: string, size: number) {
  const n = text.length, R = size / 2, sum = size > SIZE
  return { px: size * (n <= 2 ? 0.39 : n === 3 ? 0.33 : 0.215), w: sum ? R * 1.74 : n === 3 ? 45 : 41, h: sum ? 26 : 25, y: R * (sum ? 0.3 : 0.29) }
}
/** The size of a sign for these words. Long ones get smaller letters, so the whole reason always fits the tank. */
export function signFor(c: Ctx, s: string, px: number, width: number) {
  c.font = `700 ${px}px Fredoka, Nunito, sans-serif`
  const room = width - 34, long = c.measureText(s).width, k = Math.min(1, room / long)
  return { px: px * k, w: long * k + 20 }
}
