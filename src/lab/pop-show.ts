import { ball, line, type Ctx } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { seeded } from '../lib/rng'
import { dealer, drawMate, hands, plate, TONES, type Kind, type Mate, type Mood, type Pose } from './pop-art'
import type { Riser } from './pop-run'
import { live, paintProp, paintSea, PROPS, SEAS } from './pop-tank'

/**
 * Pop's tank: the bubbles, who is in them, and everyone who has been let out.
 *
 * It is never told which bubbles fit the rule. A bubble arrives as its words,
 * its size, its lane and whether it is golden (`Riser`), and who is in it comes
 * from the show's own dice. So nobody in a bubble can give the answer away:
 * there is nothing for them to know. What a tap or a lost bubble meant is said
 * afterwards, by `right`, `wrong` and `away`.
 */
export type Look = 'lagoon' | 'puffers' | 'deep'
/** The tank's height, and where bubbles are born: just above the rule card. The same as today's game. */
export const H = 460, BORN = H - 130
/** The deep tank's camera: how far it stands from the glass, and the height of its eye. */
export const D = 420, HORIZON = 176
export type Tell =
  | { k: 'born' } | { k: 'pop'; run: number; golden: boolean } | { k: 'join' } | { k: 'whizz' } | { k: 'thud' } | { k: 'huff' } | { k: 'press' } | { k: 'loop' } | { k: 'combo' } | { k: 'fizz' } | { k: 'sink' }
export interface Options { look: Look; calm?: boolean; dark?: boolean; tell?: (e: Tell) => void; make?: (w: number, h: number) => HTMLCanvasElement; /** The clock the run is on, in ms. */ now: () => number; seed?: number }

type Antic = 'blink' | 'glance' | 'wave' | 'turn' | 'peek'
/** Somebody in a bubble, on the way up. */
interface Rider { b: Riser; m: Mate; phase: number; grow: number; gv: number; sq: number; sv: number; antic: { a: Antic; t: number; dur: number; side: number } | null; next: number; look: { x: number; y: number; left: number }; st: 'live' | 'fizz' | 'sink'; t: number }
/** Somebody who has been let out: joyful at first, then one of the shoal. */
interface Pal { m: Mate; x: number; y: number; z: number; yaw: number; t: number; st: 'free' | 'shoal'; from: { x: number; y: number; r: number }; seat: number; side: number; up: number; scale: number; vx: number; turn: number; puff: number; hop: number; hv: number }
interface Sulker { m: Mate; x: number; y: number; t: number; why: string; r: number; side: number; /** Where its sign is. */ sign: { x: number; y: number } }
interface Presser { m: Mate; x: number; t: number; why: string }
interface Drop { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number }

const TAU = Math.PI * 2, U = 34
/** The scene is flat, so for the flying bits a unit is U pixels and nothing is ever farther away. */
const EYE: Eye = { p: (x, y, z = 0) => ({ x: x * U, y: (y - z) * U, f: U }), cos: 1 }
/** How big each kind is drawn, so that claws and fins stay inside the glass. */
const FIT: Record<Kind, number> = { fish: 0.86, crab: 0.8, octopus: 0.94, jelly: 0.98, turtle: 0.84, star: 0.92, puffer: 0.94, axolotl: 0.8, narwhal: 0.86, ray: 0.88 }
/** How many of the shoal are drawn in full. The rest swim far behind as plain shapes. */
export const NEAR = 10
const FAR = 44
const farCol = (m: Mate) => (m.crown ? TONES[5] : m.tone)[0]
const LOOP = 1.45
/** The same curve the bubbles rise on today, cubic-bezier(.35, .15, .7, 1), and the one they spread out on (ease-out). */
const curve = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  if (x <= 0) return 0; if (x >= 1) return 1
  let a = 0, b = 1; const at = (p: number, q: number, u: number) => 3 * p * u * (1 - u) ** 2 + 3 * q * u * u * (1 - u) + u ** 3
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (at(x1, x2, m) < x) a = m; else b = m }
  return at(y1, y2, (a + b) / 2)
}
export const RISE = curve(0.35, 0.15, 0.7, 1), SPREAD = curve(0, 0, 0.58, 1)

export class PopShow {
  readonly o: Options
  riders: Rider[] = []
  shoal: Pal[] = []
  /** Everyone in the shoal, the far ones too. */
  freed = 0
  /** Where the player looks from (-1 to 1 each way), when the phone's tilt or a mouse says so. */
  tilt: { x: number; y: number } | null = null
  w = 360
  private clock = new Clock()
  private bits: Bits
  private dice: () => number
  private deal: (golden: boolean) => Mate
  private crowd: { col: string; k: number }[] = []
  private sulkers: Sulker[] = []
  private pressers: Presser[] = []
  private drops: Drop[] = []
  private gains: { x: number; y: number; s: string; t: number }[] = []
  private loop = -1
  private cam = { x: 0, y: 0 }
  private push = 0
  private dim = 0
  private dimTo = 0
  private glow = 0
  private awake = 2
  private art: { key: string; back: HTMLCanvasElement; glass: HTMLCanvasElement; gold: HTMLCanvasElement; props: HTMLCanvasElement[] } | null = null

  constructor(o: Options) { this.o = o; this.dice = seeded(o.seed ?? 5); this.deal = dealer(this.dice); this.bits = new Bits(this.dice); this.setLook(!!o.dark, !!o.calm) }
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.art = null; this.awake = 1 }
  get resting() { return !!this.o.calm && this.awake <= 0 && !this.riders.length }
  private tell(e: Tell) { this.awake = 1.6; this.o.tell?.(e) }

  // ---------- where things are ----------

  /** Where a bubble is now: the same path, speed and sway as in today's game. */
  at(r: Rider) {
    const age = this.o.now() - r.b.at, R = r.b.size / 2, X = (r.b.x / 100) * this.w
    if (this.o.calm) return { x: X, y: 40 + r.b.rest * (BORN - 120) + R }
    const sway = 6 * Math.sin((age / 1000 / (2.4 + (r.b.id % 3) * 0.4)) * TAU)
    return { x: lerp(this.w / 2, X, SPREAD(age / 500)) + sway, y: lerp(BORN, -30 - R, RISE(age / r.b.dur)) - (r.st === 'fizz' ? r.t * 130 : r.st === 'sink' ? -r.t * r.t * 95 : 0) }
  }
  /** The bubble under a finger, or undefined. A few pixels past the edge still count, and the nearest one wins. */
  hit(x: number, y: number) {
    let best: number | undefined, d0 = 1e9
    for (const r of this.riders) if (r.st === 'live') { const p = this.at(r), d = Math.hypot(p.x - x, p.y - y); if (d <= r.b.size / 2 + 5 && d < d0) { d0 = d; best = r.b.id } }
    return best
  }
  /** A point in the deep tank (x from the middle, y down, z away from the glass) on the canvas. What is on the glass (z = 0) never moves as the camera leans. */
  private see(x: number, y: number, z: number) { const f = D / (D + z), k = 1 - f; return { x: this.w / 2 + x * f - this.cam.x * 62 * k, y: HORIZON + (y - HORIZON) * f - this.cam.y * 26 * k, f } }
  /** Where number `i` of the shoal belongs right now. */
  private seat(i: number, t: number): { x: number; y: number; z: number } {
    const w = this.w, L = this.o.look, still = !!this.o.calm
    if (L === 'puffers') { const n = Math.min(this.shoal.length, NEAR), row = i % 2, k = n < 2 ? 0.5 : (i + 0.5) / n; return { x: 18 + k * (w - 36), y: 361 + row * 13 + Math.sin(k * Math.PI) * 7, z: 0 } }
    if (L === 'deep') { const a = (still ? 0 : t * 0.5) - i * 0.36, r = 1 - (i % 3) * 0.13; return { x: Math.cos(a) * w * 0.52 * r, y: H - 92 - (i % 3) * 15 + Math.sin(t * 1.7 + i) * (still ? 0 : 4), z: 250 + Math.sin(a) * 165 * r } }
    const a = (still ? 0 : t * 0.42) - i * 0.31
    return { x: w / 2 + Math.sin(still ? i * 0.45 - 3 : a) * (w / 2 - 26), y: 359 + ((i % 3) - 1) * 15 + Math.sin(t * 1.9 + i * 1.3) * (still ? 0 : 3), z: 0 }
  }
  /** Once round the tank after a clean wave. `k` runs from 0 to 1. */
  private round(i: number, k: number): { x: number; y: number; z: number } {
    const w = this.w
    if (this.o.look === 'deep') { const a = lerp(-0.62, 0.62, k), z = lerp(330, -175, Math.sin(k * Math.PI)); return { x: Math.sin(a * 1.5) * w * 0.85 * (D + z) / D, y: 330 - Math.sin(k * Math.PI) * 130 + ((i % 3) - 1) * 24, z: z + (i % 4) * 22 } }
    const a = Math.PI / 2 - k * TAU, r = 1 - (i % 3) * 0.12
    return { x: w / 2 + Math.cos(a) * (w / 2 - 30) * r, y: 196 + Math.sin(a) * 158 * r, z: 0 }
  }

  // ---------- what happens ----------

  rise(b: Riser) {
    this.riders.push({ b, m: this.deal(b.golden), phase: this.dice() * TAU, grow: this.o.calm ? 1 : 0.25, gv: 0, sq: 0, sv: 0, antic: null, next: 0.5 + this.dice() * 1.6, look: { x: 0, y: 0, left: 0 }, st: 'live', t: 0 })
    this.tell({ k: 'born' })
  }
  private take(id: number) { const r = this.riders.find(x => x.b.id === id); this.riders = this.riders.filter(x => x !== r); return r }
  /** A bubble bursts: a ring, drops, and every other bubble is pushed and looks round. All of them alike, whatever the tap meant. */
  private burst(x: number, y: number, R: number, col: string, dull: boolean) {
    if (!this.o.calm) {
      this.bits.ring(x / U, y / U, 0, (R * 1.5) / U, dull ? '#8d86a8' : '#ffffff', 0.38); if (!dull) this.bits.ring(x / U, y / U, 0, (R * 1.05) / U, col, 0.5)
      const n = dull ? 7 : 14
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.dice() * 0.3, v = (dull ? 55 : 120) * (0.6 + this.dice() * 0.7); this.drops.push({ x: x + Math.cos(a) * R * 0.8, y: y + Math.sin(a) * R * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, r: 1.8 + this.dice() * 3, t: 0, life: 0.5 + this.dice() * 0.5 }) }
      if (this.drops.length > 90) this.drops.splice(0, this.drops.length - 90)
    }
    for (const r of this.riders) {
      const p = this.at(r), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1
      r.look = { x: clamp(dx / 70, -1, 1), y: clamp(dy / 70, -1, 1), left: 0.7 }; r.antic = null; r.sv += 9 * Math.exp(-d / 110)
    }
  }
  /** It fitted. Out they come, and off to join the others. */
  right(id: number, gain: number, run: number) {
    const r = this.take(id); if (!r) return
    const p = this.at(r), R = r.b.size / 2, calm = !!this.o.calm
    this.burst(p.x, p.y, R, r.m.tone[0], false); this.gains.push({ x: p.x, y: p.y - R * 0.4, s: `+${gain}`, t: 0 })
    if (r.b.golden && !calm) this.bits.spray('star', 12, p.x / U, H / U, (H - p.y) / U, 3.4, ['#ffc83d', '#fff3b8', '#ffffff'], 0.17, 0.8)
    this.freed++
    if (this.shoal.length >= NEAR) { const old = this.shoal.shift()!; this.crowd.push({ col: farCol(old.m), k: 0 }); if (this.crowd.length > FAR) this.crowd.shift() }
    this.shoal.push({ m: r.m, x: p.x, y: p.y, z: 0, yaw: 0, t: calm ? 9 : 0, st: calm ? 'shoal' : 'free', from: { x: p.x, y: p.y, r: R }, seat: 0, side: this.dice() < 0.5 ? -1 : 1, up: 1, scale: R / 27, vx: 0, turn: 0, puff: this.o.look === 'puffers' ? 1 : 0, hop: 0, hv: 0 })
    this.shoal.forEach((s, i) => { s.seat = i }); if (calm) { const s = this.shoal[this.shoal.length - 1]; Object.assign(s, this.seat(s.seat, 0)); s.scale = this.sized() }
    this.push = Math.min(1, this.push + 0.4)
    this.tell({ k: 'pop', run, golden: r.b.golden }); if (this.o.look === 'puffers') this.clock.at(0.16, () => this.tell({ k: 'whizz' }))
  }
  /** It didn't fit. A dull thud, and whoever was in there holds up the reason. */
  wrong(id: number, why: string) {
    const r = this.take(id); if (!r) return
    const p = this.at(r); this.burst(p.x, p.y, r.b.size / 2, '#8d86a8', true); this.clock.jolt(0.55); this.clock.freeze(0.05)
    this.sulkers.push({ m: r.m, x: p.x, y: p.y, t: 0, why, r: r.b.size / 2, side: p.x < this.w / 2 ? -1 : 1, sign: this.signSpot(p.x, p.y, r.b.size / 2, why) })
    for (const s of this.shoal) s.up = 0
    this.tell({ k: 'thud' }); this.clock.at(1.95, () => this.tell({ k: 'huff' }))
  }
  /** Where the sign with the reason goes: over or under, and how far to the side, wherever the fewest bubbles will cross it in the next second. They come from below, so over it is the usual place. */
  private signSpot(x: number, y: number, R: number, why: string) {
    const half = why.length * 3.6 + 12, now = this.o.now(), rows = [y - R - 16, y + R + 21].filter(Y => Y > 16 && Y < BORN + 22)
    let best = { x, y: rows[0] ?? y - R - 16 }, least = 1e9
    for (const Y of rows) for (const side of [0, -0.6, 0.6]) {
      const X = clamp(x + side * half, half + 6, this.w - half - 6), n = this.riders.reduce((sum, r) => sum + [0, 400, 900, 1400].filter(ms => { const ry = lerp(BORN, -30 - r.b.size / 2, RISE((now + ms - r.b.at) / r.b.dur)); return Math.abs((r.b.x / 100) * this.w - X) < half + r.b.size / 2 - 4 && Math.abs(ry - Y) < 12 + r.b.size / 2 }).length, 0) + Math.abs(X - x) / 400
      if (n < least) { least = n; best = { x: X, y: Y } }
    }
    return best
  }
  /** A right one got away. Only now, when it is out of the tank, does it look back in. */
  away(id: number, why: string) { const r = this.take(id); if (!r) return; this.pressers.push({ m: r.m, x: clamp((r.b.x / 100) * this.w, 50, this.w - 50), t: 0, why }); this.tell({ k: 'press' }) }
  /** For the lab: puts a bubble farther along its way. */
  rush(id: number, at: number) { const r = this.riders.find(x => x.b.id === id); if (r) r.b = { ...r.b, at } }
  /** It floated away and that was fine. */
  gone(id: number) { this.take(id) }
  /** The wave is over: whoever is still in a bubble goes, all of them the same way. */
  end(left: readonly number[], clean: boolean) {
    for (const r of this.riders) if (left.includes(r.b.id)) { r.st = 'fizz'; r.t = 0 }
    if (left.length) this.tell({ k: 'fizz' })
    if (clean) { this.glow = 1; if (this.shoal.length && !this.o.calm) { this.loop = 0; this.tell({ k: 'loop' }) } }
  }
  combo(mult: number) { this.bits.shout(`COMBO x${mult}!`, this.w / 2 / U, 92 / U, 0, 34, '#ffa03d', 0.95); if (!this.o.calm) this.bits.spray('star', 14, this.w / 2 / U, H / U, (H - 110) / U, 4.6, ['#ffc83d', '#ff8fb8', '#6fd3ff', '#ffffff'], 0.2, 0.9, 1); for (const s of this.shoal) { s.up = 1; s.hv += 90 } this.tell({ k: 'combo' }) }
  /** Out of hearts: the light goes, and every bubble still up loses its air and sinks. */
  over(left: readonly number[]) { for (const r of this.riders) if (left.includes(r.b.id)) { r.st = 'sink'; r.t = 0; r.antic = null } this.dimTo = 1; this.tell({ k: 'sink' }) }
  /** For the lab: a shoal that has been growing for a while. */
  fillUp(n: number) { for (let i = 0; i < n; i++) { this.freed++; const m = this.deal(false); if (this.shoal.length >= NEAR) { this.crowd.push({ col: farCol(m), k: 1 }); if (this.crowd.length > FAR) this.crowd.shift(); continue } const s: Pal = { m, x: 0, y: 0, z: 0, yaw: 0, t: 9, st: 'shoal', from: { x: 0, y: 0, r: 32 }, seat: this.shoal.length, side: 1, up: 0, scale: this.sized(), vx: 0, turn: 0, puff: 0, hop: 0, hv: 0 }; this.shoal.push(s) } for (const s of this.shoal) if (s.st === 'shoal') Object.assign(s, this.seat(s.seat, this.clock.t)) }
  private sized() { return this.o.look === 'puffers' ? 0.66 : this.o.look === 'deep' ? 0.98 : 0.64 }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt), calm = !!this.o.calm, t = this.clock.t, L = this.o.look
    this.awake -= dt; this.bits.update(d); this.push *= Math.exp(-dt * 2); this.glow = Math.max(0, this.glow - dt * 0.8); this.dim += (this.dimTo - this.dim) * (1 - Math.exp(-dt * 4))
    const want = calm ? { x: 0, y: 0 } : this.tilt ?? { x: Math.sin(t * 0.23) * 0.32, y: Math.sin(t * 0.17) * 0.2 }, q = 1 - Math.exp(-dt * 5); this.cam.x += (want.x - this.cam.x) * q; this.cam.y += (want.y - this.cam.y) * q
    for (const p of this.drops) { p.t += d; p.vx *= Math.exp(-d * 4); p.vy = p.vy * Math.exp(-d * 4) - 60 * d; p.x += p.vx * d; p.y += p.vy * d }
    this.drops = this.drops.filter(p => p.t < p.life)
    for (const g of this.gains) g.t += dt
    this.gains = this.gains.filter(g => g.t < 0.75)
    for (const r of this.riders) this.ride(r, dt)
    this.riders = this.riders.filter(r => !(r.st === 'fizz' && r.t > 0.32) && !(r.st === 'sink' && r.t > 1.6))
    if (this.loop >= 0) { this.loop += d / LOOP; if (this.loop > 1 + NEAR * 0.03) this.loop = -1 }
    for (const s of this.shoal) this.swim(s, d, t)
    for (const s of this.sulkers) s.t += d
    this.sulkers = this.sulkers.filter(s => s.t < 2.7)
    for (const p of this.pressers) p.t += d
    this.pressers = this.pressers.filter(p => p.t < 1.55)
    for (const c of this.crowd) c.k = Math.min(1, c.k + dt)
    if (L === 'puffers') for (const s of this.shoal) { s.hv -= 420 * d; s.hop += s.hv * d; if (s.hop < 0) { s.hop = 0; s.hv = s.hv < -60 ? -s.hv * 0.35 : 0 } }
  }
  /** What goes on in a bubble. It comes from the show's own dice, the time and what everyone can see. */
  private ride(r: Rider, dt: number) {
    r.t += dt
    r.gv += ((1 - r.grow) * 400 - r.gv * 15) * Math.min(dt, 0.02); r.grow += r.gv * Math.min(dt, 0.02); if (this.o.calm) r.grow = 1
    r.sv += (-r.sq * 300 - r.sv * 9) * Math.min(dt, 0.02); r.sq += r.sv * Math.min(dt, 0.02)
    r.look.left -= dt
    if (r.antic) { r.antic.t += dt; if (r.antic.t > r.antic.dur) r.antic = null }
    r.next -= dt
    if (r.next <= 0 && !this.o.calm) {
      const a = this.dice(), side = this.dice() < 0.5 ? -1 : 1, kind: Antic = a < 0.4 ? 'blink' : a < 0.66 ? 'glance' : a < 0.82 ? 'wave' : a < 0.93 ? 'peek' : 'turn'
      r.next = 0.6 + this.dice() * 1.5
      if (!r.antic) r.antic = { a: kind, t: 0, side, dur: { blink: 0.14, glance: 0.9, wave: 0.9, peek: 0.8, turn: 0.75 }[kind] }
    }
  }
  private swim(s: Pal, d: number, t: number) {
    s.t += d; s.up = Math.max(0, s.up - d * 1.1)
    const L = this.o.look, calm = !!this.o.calm, seat = this.seat(s.seat, t), size = this.sized()
    if (s.st === 'free') {
      const dur = L === 'puffers' ? 0.95 : 0.95, hold = L === 'puffers' ? 0.16 : 0.34, k = clamp((s.t - hold) / dur, 0, 1), was = s.x
      if (s.t < hold) { const q = s.t / hold; s.turn = L === 'puffers' ? 0 : ease(q) * TAU * s.side; s.y = s.from.y - Math.sin(q * Math.PI * 0.5) * 12; s.scale = (s.from.r / 27) * (1 + Math.sin(q * Math.PI) * 0.22); return }
      s.turn = 0; const e = ease(k)
      if (L === 'puffers') {
        // Let go like a balloon: round and round, smaller and smaller, and down onto the shelf.
        const a = -Math.PI / 2 + s.side * k * TAU * 2.1, A = Math.sin(k * Math.PI) * lerp(74, 34, k)
        s.x = clamp(lerp(s.from.x, seat.x, e) + Math.cos(a) * A, 14, this.w - 14); s.y = Math.max(16, lerp(s.from.y - 12, seat.y, e) + Math.sin(a) * A * 0.8); s.puff = 1 - e; s.turn = s.side * k * TAU * 2; s.scale = lerp(s.from.r / 27, size, e)
        if (this.dice() < d * 40) this.drops.push({ x: s.x, y: s.y, vx: (this.dice() - 0.5) * 30, vy: 10, r: 1.6 + this.dice() * 2.4, t: 0, life: 0.45 })
      } else {
        s.x = lerp(s.from.x, L === 'deep' ? seat.x + this.w / 2 : seat.x, e) + Math.sin(k * Math.PI) * 26 * s.side; s.y = lerp(s.from.y - 12, seat.y, e) - Math.sin(k * Math.PI) * 18; s.z = lerp(0, seat.z, e); s.scale = lerp(s.from.r / 27, size, e)
      }
      s.vx = lerp(s.vx, (s.x - was) / Math.max(d, 1e-3), 0.3); s.yaw = lerp(s.yaw, clamp(s.vx / 70, -1.35, 1.35), 1 - Math.exp(-d * 12))
      if (k >= 1) { s.st = 'shoal'; s.up = 0.7; if (L === 'deep') s.x -= this.w / 2; if (L === 'puffers') { s.puff = 0; s.hop = 0; for (const o of this.shoal) if (o !== s && o.st === 'shoal' && Math.abs(o.x - s.x) < 90) o.hv += 70 - Math.abs(o.x - s.x) * 0.5; s.hv = 95 } this.tell({ k: 'join' }) }
      return
    }
    if (calm) { Object.assign(s, seat); s.yaw = 0; return }
    const k = this.loop < 0 ? -1 : this.loop - s.seat * 0.03, on = k > 0 && k < 1, to = on ? this.round(s.seat, k) : seat, f = 1 - Math.exp(-d * (on ? 11 : 4)), was = s.x
    s.x += (to.x - s.x) * f; s.y += (to.y - s.y) * f; s.z += (to.z - s.z) * f
    if (on && L === 'puffers') s.puff = Math.sin(k * Math.PI); else s.puff *= Math.exp(-d * 6)
    s.vx = lerp(s.vx, (s.x - was) / Math.max(d, 1e-3), Math.min(1, d * 14)); const go = L === 'puffers' && !on ? 0 : clamp(s.vx / 55, -1.3, 1.3); s.yaw += (go - s.yaw) * (1 - Math.exp(-d * 7))
    if (on) s.up = Math.max(s.up, 0.5)
  }

  // ---------- drawing ----------

  private ready(w: number, h: number) {
    const key = `${w}|${h}|${this.o.dark}|${this.o.look}`, make = this.o.make
    if (!make || this.art?.key === key) return
    const S = SEAS[this.o.look][this.o.dark ? 'night' : 'day'], z = 2, pic = (a: number, b: number, go: (c: Ctx) => void) => { const v = make(Math.ceil(a * z), Math.ceil(b * z)), c = v.getContext('2d')!; c.scale(z, z); go(c); return v }
    const glass = (gold: boolean) => pic(116, 116, c => {
      c.translate(58, 58)
      if (gold) { const g = c.createRadialGradient(0, 0, 40, 0, 0, 57); g.addColorStop(0, '#ffc83dcc'); g.addColorStop(1, '#ffc83d00'); c.fillStyle = g; c.fillRect(-58, -58, 116, 116) }
      const g = c.createRadialGradient(-6, -8, 12, 0, 0, 42); g.addColorStop(0, '#ffffff1c'); g.addColorStop(0.7, '#ffffff30'); g.addColorStop(0.92, gold ? '#fff0b0b0' : '#ffffff80'); g.addColorStop(1, gold ? '#ffd24d' : '#ffffffd0'); ball(c, 0, 0, 42, 42, g)
    })
    this.art = { key, back: pic(w, h, c => paintSea(c, this.o.look, S, w, h)), glass: glass(false), gold: glass(true), props: this.o.look === 'deep' ? PROPS.map(p => pic(p.w, p.h, c => paintProp(c, p.id, S, p.w, p.h))) : [] }
  }
  draw(c: Ctx, w: number, h: number) {
    this.w = w; this.ready(w, h)
    const L = this.o.look, S = SEAS[L][this.o.dark ? 'night' : 'day'], t = this.clock.t, deep = L === 'deep'
    c.save(); if (this.clock.shake > 0) { const a = this.clock.shake ** 2 * 7; c.translate(Math.sin(t * 71) * a, Math.cos(t * 83) * a) }
    if (this.art) c.drawImage(this.art.back, 0, 0, w, h); else { c.fillStyle = S.mid; c.fillRect(0, 0, w, h) }
    live(c, L, S, w, h, this.o.calm ? 0 : t, deep ? this.cam.x : 0, this.push, !!this.o.dark)
    this.distant(c, t)
    const near: Pal[] = []
    if (deep) {
      // From the back to the front, so the shoal passes behind the arch and then in front of it.
      const list = [...PROPS.map((p, i) => ({ z: p.z, go: () => this.prop(c, i) })), ...this.shoal.map(s => ({ z: s.z, go: () => (s.z < 0 && this.loop >= 0 ? void near.push(s) : this.pal(c, s, t)) }))].sort((a, b) => b.z - a.z)
      for (const o of list) o.go()
    } else for (const s of [...this.shoal].sort((a, b) => a.y - b.y)) this.pal(c, s, t)
    // Everything else goes behind the bubbles that can still be popped, so nothing ever covers a number that matters.
    for (const p of this.pressers) this.press(c, p, t)
    for (const s of this.sulkers) this.sulk(c, s, t)
    for (const s of this.sulkers) this.reason(c, s)
    for (const r of this.riders) this.rider(c, r, t)
    for (const s of near) this.pal(c, s, t)
    this.waterdrops(c)
    if (this.dim > 0.01) { c.globalAlpha = this.dim * 0.26; c.fillStyle = '#4a1f3d'; c.fillRect(-10, -10, w + 20, h + 20); c.globalAlpha = 1 }
    if (this.glow > 0) { c.globalAlpha = Math.min(0.16, this.glow * 0.3); c.fillStyle = '#fff6cf'; c.fillRect(-10, -10, w + 20, h + 20); c.globalAlpha = 1 }
    this.bits.draw(c, EYE)
    for (const g of this.gains) { const k = g.t / 0.75; c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1; c.font = '700 25px Fredoka, Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.lineWidth = 5; const y = g.y - (this.o.calm ? 18 : out(k) * 36); c.strokeText(g.s, g.x, y); c.fillStyle = '#0f7a59'; c.fillText(g.s, g.x, y); c.globalAlpha = 1 }
    this.bits.drawWords(c, EYE, w, h)
    c.restore()
  }
  private prop(c: Ctx, i: number) { const p = PROPS[i], q = this.see(p.x * (this.w / 360), H, p.z), pic = this.art?.props[i]; if (pic) c.drawImage(pic, q.x - (p.w * q.f) / 2, q.y - p.h * q.f + 6 * q.f, p.w * q.f, p.h * q.f) }
  /** The many at the back: plain little shapes with a tail, and never a number. One fill for each colour. */
  private distant(c: Ctx, t: number) {
    const w = this.w, T = this.o.calm ? 0 : t, top = this.o.look === 'puffers' ? 262 : 250
    c.globalAlpha = 0.5
    for (const [col] of TONES) {
      c.fillStyle = col; c.beginPath()
      this.crowd.forEach((f, i) => {
        if (f.col !== col) return
        const a = T * (0.16 + (i % 5) * 0.012) + i * 2.4, d = Math.cos(a) >= 0 ? 1 : -1, x = w / 2 + Math.sin(a) * w * 0.54, y = top + ((i * 37) % 70) + Math.sin(T + i) * 3, r = (4.4 + (i % 3)) * f.k
        c.moveTo(x + r * 1.35, y); c.ellipse(x, y, r * 1.35, r * 0.82, 0, 0, TAU); c.moveTo(x - d * r, y); c.lineTo(x - d * r * 2.3, y - r * 0.8); c.lineTo(x - d * r * 2.3, y + r * 0.8); c.closePath()
      })
      c.fill()
    }
    c.globalAlpha = 1
  }
  private pal(c: Ctx, s: Pal, t: number) {
    const deep = this.o.look === 'deep', free = s.st === 'free', p = deep && !free ? this.see(s.x, s.y, s.z) : deep ? { x: lerp(s.x, this.see(s.x - this.w / 2, s.y, s.z).x, s.z > 0 ? 1 : 0), y: this.see(0, s.y, s.z).y, f: D / (D + s.z) } : { x: s.x, y: s.y - s.hop, f: 1 }, k = s.scale * p.f
    const fast = clamp(Math.abs(s.vx) / 150, 0.15, 1), whizz = free && this.o.look === 'puffers' && s.t > 0.16
    c.save(); c.translate(p.x, p.y); if (whizz) c.rotate(s.turn); else if (Math.abs(s.yaw) > 0.2) c.rotate(Math.sin(t * 5 + s.seat) * 0.04); c.scale(k, k)
    if (deep && s.z > 60) c.globalAlpha = clamp(1.12 - s.z / 900, 0.6, 1)
    const mood: Mood = free || this.loop >= 0 || s.up > 0.35 ? 'glad' : this.dimTo ? 'sad' : 'idle'
    drawMate(c, s.m, { t: this.o.calm ? 0 : t + s.seat * 1.7, mood, yaw: whizz ? 0 : s.yaw + s.turn, look: { x: Math.sin(t * 0.7 + s.seat) * 0.5, y: this.o.look === 'puffers' ? -0.6 : 0 }, shut: (t * 0.9 + s.seat * 0.37) % 3 < 0.09, swim: free ? 1 : fast, up: s.up, puff: s.puff })
    c.restore()
  }
  private pose(r: Rider, t: number): Pose {
    const a = r.antic, k = a ? Math.sin(clamp(a.t / a.dur, 0, 1) * Math.PI) : 0, seen = r.look.left > 0
    return { t: this.o.calm ? 0 : t + r.phase, mood: r.st === 'sink' ? 'sad' : 'idle', yaw: a?.a === 'turn' ? ease(clamp(a.t / a.dur, 0, 1)) * TAU * a.side : a?.a === 'glance' ? k * 0.45 * a.side : Math.sin(t * 1.3 + r.phase) * 0.1, look: seen ? r.look : a?.a === 'glance' ? { x: a.side * k, y: 0 } : a?.a === 'peek' ? { x: 0, y: k } : { x: Math.sin(t * 0.8 + r.phase) * 0.35, y: 0.1 }, shut: a?.a === 'blink', swim: 0.12, up: a?.a === 'wave' ? k * (0.7 + 0.3 * Math.sin(a.t * 26)) : 0, holds: true }
  }
  private rider(c: Ctx, r: Rider, t: number) {
    const p = this.at(r), R = r.b.size / 2, age = this.o.now() - r.b.at, calm = !!this.o.calm, sum = r.b.size > 64, puffed = this.o.look === 'puffers', T = calm ? 0 : t
    const fade = calm ? clamp(age / (r.b.dur * 0.04), 0, 1) * clamp((r.b.dur - age) / (r.b.dur * 0.2), 0, 1) : 1, end = r.st === 'fizz' ? 1 - clamp(r.t / 0.3, 0, 1) : r.st === 'sink' ? 1 - clamp((r.t - 1.1) / 0.5, 0, 1) : 1
    c.save(); c.globalAlpha = fade * end; c.translate(p.x, p.y); const g = Math.max(0.05, r.grow) * (r.st === 'fizz' ? 0.5 + end * 0.5 : r.st === 'sink' ? 1 - Math.min(0.2, r.t * 0.2) : 1); c.scale(g, g)
    const s = R / 27, q = clamp(r.sq, -0.2, 0.2), wob = Math.sin(T * 3 + r.phase) * 0.018, sx = 1 + wob + q, sy = 1 - wob - q
    // The words never stretch or lean: only what is round them does.
    const len = r.b.text.length, px = r.b.size * (len <= 2 ? 0.39 : len === 3 ? 0.33 : 0.215)
    if (!puffed) {
      if (this.art) { const G = r.b.golden ? this.art.gold : this.art.glass, k = (58 / 42) * R; c.drawImage(G, -k * sx, -k * sy, k * 2 * sx, k * 2 * sy) }
      c.save(); const fit = s * FIT[r.m.kind]; c.scale(fit * sx, fit * sy); c.translate(0, 1); drawMate(c, r.m, this.pose(r, t)); c.restore()
      const w = sum ? R * 1.74 : len === 3 ? 45 : 41, h = sum ? 26 : 25, y = R * (sum ? 0.3 : 0.29)
      plate(c, r.b.text, y, px, w, h, r.b.golden ? '#d99a00' : '#c9a877'); hands(c, r.m, w / 2 - (sum ? 1 : 0.5), y + h * 0.36)
      this.skin(c, r, R, T, sx, sy)
    } else {
      if (r.b.golden && this.art) { const k = (58 / 42) * R; c.globalAlpha *= 0.8; c.drawImage(this.art.gold, -k, -k, k * 2, k * 2); c.globalAlpha = fade * end }
      c.save(); c.scale(s * sx, s * sy); drawMate(c, r.m, { ...this.pose(r, t), yaw: clamp(this.pose(r, t).yaw, -0.3, 0.3), puff: 1 }); c.restore()
      const y = R * 0.24, bw = sum ? R * 0.92 : R * 0.76, bh = sum ? R * 0.42 : R * 0.5
      ball(c, 0, y + 1.4, bw + 1.2, bh + 0.6, r.m.tone[1]); ball(c, 0, y, bw, bh, '#fffdf6')
      c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2a1f5c'; c.fillText(r.b.text, 0, y + px * 0.05)
      if (r.b.golden) line(c, 2.6, '#ffffff', () => c.ellipse(0, 0, R * sx + 1.5, R * sy + 1.5, 0, 0, TAU))
    }
    c.restore()
  }
  /** The bubble's skin: it wobbles, and its shine slides round it. */
  private skin(c: Ctx, r: Rider, R: number, t: number, sx: number, sy: number) {
    const f = r.phase, q = Math.abs(r.sq), edge = (a: number) => R * (1 + (0.022 + q * 0.4) * Math.sin(2 * a + t * 3.3 + f) + (0.014 + q * 0.3) * Math.sin(3 * a - t * 4.1 + f * 2))
    line(c, r.b.golden ? 3 : 2, r.b.golden ? '#ffffff' : '#ffffffe6', () => { const n = 14, at = (i: number) => { const a = (i / n) * TAU, e = edge(a); return [Math.cos(a) * e * sx, Math.sin(a) * e * sy] }; let [x, y] = at(0), [X, Y] = at(1); c.moveTo((x + X) / 2, (y + Y) / 2); for (let i = 1; i <= n; i++) { [x, y] = at(i); [X, Y] = at(i + 1); c.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2) } })
    const a = -2.25 + Math.sin(t * 0.9 + f) * 0.4, k = R * 0.84
    line(c, R * 0.13, '#ffffffd9', () => c.arc(0, 0, k, a, a + 0.62)); ball(c, Math.cos(a + 0.86) * k, Math.sin(a + 0.86) * k, R * 0.065, R * 0.065, '#ffffffd9')
    line(c, R * 0.055, '#ffffff8c', () => c.arc(0, 0, k, a + Math.PI - 0.1, a + Math.PI + 0.75))
  }
  /** Where a sulker is: a small drop as the bubble goes, a sit, and off in a huff. */
  private sulkAt(s: Sulker) { const off = clamp((s.t - 1.95) / 0.75, 0, 1), d = this.o.calm ? 1 : clamp(s.t / 0.3, 0, 1); return { x: s.x + s.side * off * off * 230, y: s.y + 9 * out(d) - Math.sin(d * Math.PI) * 9 + off * 30, off } }
  private sulk(c: Ctx, s: Sulker, t: number) {
    const p = this.sulkAt(s), k = (s.r / 27) * 0.93, q = this.o.calm ? 0 : Math.exp(-s.t * 7) * Math.sin(s.t * 34) * 0.3
    if (this.o.calm && p.off) return
    c.save(); c.translate(p.x, p.y); c.scale(k * (1 + q), k * (1 - q)); drawMate(c, s.m, { t: t * 0.6, mood: 'sulk', yaw: p.off ? s.side * Math.min(1.25, p.off * 5) : -s.side * 0.25, look: { x: -s.side * 0.7, y: 0.5 }, shut: false, swim: p.off, up: 0 }); c.restore()
  }
  /** The sign with the reason. It goes behind the bubbles that can still be popped. */
  private reason(c: Ctx, s: Sulker) {
    const p = this.sulkAt(s); if (p.off > 0.35) return
    c.font = '700 13.5px Fredoka, Nunito, sans-serif'; const w = Math.min(this.w - 14, c.measureText(s.why).width + 20), x = clamp(s.sign.x + p.x - s.x, w / 2 + 6, this.w - w / 2 - 6), y = s.sign.y, k = this.o.calm ? 1 : clamp(s.t / 0.12, 0, 1), pop = this.o.calm ? 1 : 0.6 + 0.4 * out(k) + Math.sin(k * Math.PI) * 0.12
    c.save(); c.globalAlpha = clamp(1 - p.off / 0.35, 0, 1); c.translate(x, y + 9 * out(clamp(s.t / 0.3, 0, 1))); c.scale(pop, pop); plate(c, s.why, 0, 13.5, w, 24, '#d64545', '#a8232b'); c.restore()
  }
  /** The one that got away, face against the top of the tank from outside. */
  private press(c: Ctx, p: Presser, t: number) {
    const calm = !!this.o.calm, k = calm ? 1 : p.t < 0.2 ? out(p.t / 0.2) : p.t > 1.25 ? 1 - ease((p.t - 1.25) / 0.3) : 1, flat = calm ? 0.12 : 0.16 + Math.exp(-p.t * 6) * Math.sin(p.t * 30) * 0.18
    c.save(); c.translate(p.x, lerp(-34, 15, k)); c.globalAlpha = 0.5 * k; ball(c, 0, 3, 42, 26, '#ffffff'); c.globalAlpha = 1; c.scale(1.3 * (1 + flat), 1.3 * (1 - flat)); drawMate(c, p.m, { t: calm ? 0 : t, mood: 'press', yaw: 0, look: { x: 0, y: 0.8 }, shut: false, swim: 0.1, up: 0.9 }); c.restore()
    const s = `${p.why} · combo lost`; c.font = '700 13px Fredoka, Nunito, sans-serif'; const w = Math.min(this.w - 14, c.measureText(s).width + 20)
    c.save(); c.globalAlpha = k; c.translate(clamp(p.x, w / 2 + 6, this.w - w / 2 - 6), 60); plate(c, s, 0, 13, w, 23, '#16916c', '#0f6b4f'); c.restore()
  }
  private waterdrops(c: Ctx) { for (const p of this.drops) { const k = p.t / p.life; c.globalAlpha = 1 - k; ball(c, p.x, p.y, p.r, p.r, '#ffffffd0'); c.globalAlpha = 1 } }
}
