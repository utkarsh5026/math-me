import type { Ctx, Mood } from './chaserArt'
import { ball } from './chaserArt'
import { Bits, type Eye as FlatEye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { into, jugMood, type Move } from '../lib/pour'
import type { Stars } from '../lib/puzzle'
import { mostLean, tipFor, type P } from '../lib/pourBody'
import { BUCKET, bucket, cellarEye, cellarPi, cellarRoom, CRATE, cup, drain, drop, eyeFor, flood, FLOATERS, GROUND, jugBack, jugFront, jugShadow, jugWater, lantern, LAYS, level, NOZZLE, paintBricks, paintWall, pipe, PI_X, plate, props, ribbon, room, ruler, soap, speck, tap, TOP, UNDER, W, WALL, waterY, type Eye, type Feel, type JugPose, type Lay, type Scene } from './pourArt'

/**
 * Pour with real water, on a canvas (docs/feel/games-3-keep.md#pour). The page
 * asks src/lib/pour.ts first and hands over each move with the state it leads
 * to; this only stages it. Water is never made or lost on the way: what has
 * left one jug is in the air until it lands in the other, and a jug at rest
 * shows its exact amount.
 *
 * It is never told the target, or whether a board can be done, until the board
 * is over. Under the jugs there may be Pi's cellar (the flood run), and on the
 * Café's counter a customer's cup.
 */
export type Tell =
  | { k: 'lift' } | { k: 'down' } | { k: 'no' } | { k: 'deal'; i: number }
  /** Water runs for `dur` seconds into a jug (or out of one, when `f1` is lower) that goes from `f0` to `f1` full. */
  | { k: 'flow'; how: Pour['k']; dur: number; f0: number; f1: number } | { k: 'brim' } | { k: 'served' }
  | { k: 'drip'; f: number } | { k: 'rise'; left: number } | { k: 'bail' } | { k: 'nose' } | { k: 'out' } | { k: 'storm' }
  | { k: 'win'; stars: Stars }
/** A move of the game, or serving the customer at the front of the Café's queue. */
export type Pour = Move | { k: 'serve'; i: number }

/** Where each jug stands and how big it is. Its height is what it holds. */
export function homesFor(caps: readonly number[], l: Lay = LAYS.full) {
  const unit = l.tall / Math.max(...caps), trio = caps.length === 3, thin = l.tall < 100 ? 0.86 : 1, w = (trio ? 64 : 80) * thin, xs = trio ? [64, 180, 296] : [106, 254]
  return caps.map((cap, i) => ({ x: xs[i], w, h: cap * unit }))
}
const G = 3000, LIFT = -15
const flowing = (k: number) => k * k * (3 - 2 * k)
/** The Café's cup: where it stands on the counter, a little nearer than the jugs. */
const CUP = { x: 29, z: 26, h: 42 }

interface Jug {
  cap: number; x: number; w: number; h: number
  /** Litres to be seen in it now. */
  v: number
  /** Where it is, as a shift of its lip, and how far it has turned (clockwise). Which side its lip is on. */
  dx: number; dy: number; vx: number; vy: number; ang: number; va: number; side: 1 | -1; z: number
  lean: number; vl: number; lz: number; vz: number; rip: number; sq: number; vs: number; pop: number
  /** Turning on its base: where the handle is, a twirl still to do, and how far it has done it. */
  grip: number; twirl: number
  look: P; blink: number; wet: number; oops: number; yawn: number
  bubbles: { x: number; y: number; r: number }[]
  /** Dropping in on a new board: seconds until it starts, then falling. */
  wait: number; falling: boolean
}
interface Slug { x: number; y: number; vx: number; vy: number; w: number; vol: number }
interface Job {
  how: Pour['k']; i: number; j: number
  /** Litres that move, and what the jugs hold after it. */
  amt: number; after: readonly number[]
  t: number; lead: number; flow: number; k: number
  from: { dx: number; dy: number; ang: number } | null; to: { dx: number; dy: number }
  a0: number; b0: number; slugs: Slug[]; told: boolean; freed: boolean
}
interface Spray { x: number; y: number; vx: number; vy: number; r: number; floor: number; /** Nearer than the jugs, or further. */ z: number; vz: number; /** Thrown up inside a jug: it falls back on the water there, unless it got out. */ j?: Jug }
interface Float { x: number; y: number; z: number; r: number; ph: number }
export interface Options {
  caps: readonly number[]; /** What the jugs hold at first. */ s?: readonly number[]
  lay?: Lay; scene?: Scene; /** Pi is in the cellar below: the flood run. */ cellar?: boolean
  dark?: boolean; calm?: boolean; quick?: boolean
  dice?: () => number; tell?: (e: Tell) => void; make?: (w: number, h: number) => HTMLCanvasElement
}

export class PourShow {
  /** How a tilted phone is held, -1 to 1 each way: water stays level while the phone leans, and the room is seen from another side. */
  tilt: P | null = null
  /** Where a mouse is over the picture, the same way. */
  gaze: P | null = null
  readonly lay: Lay
  readonly H: number
  private readonly scene: Scene
  private readonly cellared: boolean
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice: () => number
  private readonly tell: (e: Tell) => void
  private readonly make?: Options['make']
  private readonly eye: Eye
  private readonly low = cellarEye()
  private dark: boolean
  private jugs: Jug[] = []
  private gone: { pose: JugPose; v: number }[] = []
  private jobs: Job[] = []
  /** What the jugs will hold when everything staged so far is over. */
  private due: readonly number[] = []
  private sel: number | null = null
  private drag: { i: number; x: number; y: number } | null = null
  private spray: Spray[] = []
  private foam: Float[] = []
  private tapX = 180
  private tapOpen = 0
  private wheel = 0
  private sink = 0
  private duck = { y: 0, v: 0 }
  private end: { i: number; stars: Stars; cant: boolean; go: boolean; t: number } | null = null
  private t = 0
  private idle = 2
  private ready: readonly boolean[] = []
  private hints: { jugs: readonly number[]; tap: boolean; drain: boolean } | null = null
  private mug: { label: string; f: number; y: number; v: number; go: boolean; slide: number } | null = null
  private nextMug: string | null = null
  private storm = 0
  private stormTo = 0
  // The cellar.
  private nose = 8
  private lvl = 0
  private seen = 0
  private vseen = 0
  private chop = 0
  private fill = 0
  private pail = { used: 0, size: 1 }
  private blobs: { t: number; f: number; over: boolean; water: number; left: number }[] = []
  private spill = 0
  private swing = 0
  private vswing = 0
  private pi: { mood: Mood | null; until: number; hop: number; up: number; ring: number; x: number; y: number; rot: number; out: boolean } = { mood: null, until: 0, hop: 0, up: 0, ring: 0, x: PI_X, y: 0, rot: 0, out: false }
  private zoom = 0
  private zoomTo = 0
  private walls: { key: string; wall: { img: HTMLCanvasElement; px: number } | null; bricks: { img: HTMLCanvasElement; px: number } | null } | null = null

  constructor(o: Options) {
    this.lay = o.lay ?? LAYS.full; this.scene = o.scene ?? 'wash'; this.cellared = !!o.cellar; this.H = this.cellared ? TOP + UNDER : this.lay.H
    this.dice = o.dice ?? Math.random; this.tell = o.tell ?? (() => {}); this.make = o.make; this.dark = !!o.dark; this.eye = eyeFor(this.lay)
    this.bits = new Bits(this.dice); this.clock.calm = this.bits.calm = !!o.calm
    for (let i = 0; i < 5; i++) this.foam.push({ x: this.dice() * W, y: 60 + this.dice() * this.lay.floor, z: -90 + i * 38, r: 4 + this.dice() * 6, ph: this.dice() * 9 })
    this.deal(o.caps, !!o.quick, o.s)
  }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.clock.calm = this.bits.calm = calm }
  private get calm() { return this.clock.calm }
  /** Everything has landed and every jug stands still with its exact amount. */
  get settled() { return this.jobs.length === 0 && this.jugs.every(j => j.dy === 0 && j.dx === 0 && j.ang === 0 && j.z === 0 && Math.abs(j.lean) < 1e-3 && Math.abs(j.lz) < 1e-3 && j.rip === 0 && !j.falling) }
  /** For tests: what each jug shows, and all the water there is, in the jugs and in the air. */
  get shown() { return this.jugs.map(j => j.v) }
  get water() { return this.jugs.reduce((a, j) => a + j.v, 0) + this.jobs.reduce((a, q) => a + q.slugs.reduce((b, s) => b + s.vol, 0), 0) }
  get busy() { return this.jobs.length }

  // ---------- what the page says ----------

  deal(caps: readonly number[], quick = false, s?: readonly number[]) {
    if (!this.calm && this.jugs.length && !quick) this.gone = this.jugs.map((j, i) => ({ pose: this.pose(j, i), v: -60 - i * 40 }))
    this.jobs = []; this.end = null; this.sel = null; this.drag = null; this.ready = []; this.hints = null; this.due = s ?? caps.map(() => 0)
    const drops = !quick && !this.calm
    this.jugs = homesFor(caps, this.lay).map((h, i) => { const side = i === caps.length - 1 ? -1 : 1; return { cap: caps[i], ...h, v: this.due[i], dx: 0, dy: drops ? -330 : 0, vx: 0, vy: drops ? 420 : 0, ang: 0, va: 0, side, z: 0, lean: 0, vl: 0, lz: 0, vz: 0, rip: 0, sq: 0, vs: 0, pop: 0, grip: this.gripFor(side), twirl: drops ? 1 : 0, look: { x: 0, y: 0 }, blink: 1 + this.dice() * 3, wet: 0, oops: 0, yawn: 0, bubbles: [], wait: drops ? 0.12 + i * 0.11 : 0, falling: drops } })
  }
  select(i: number | null) { if (i === this.sel) return; if (i !== null && this.jugs[i]) { this.jugs[i].vy -= 120; this.jugs[i].vz += 0.9; this.tell({ k: 'lift' }) } else if (i === null) this.tell({ k: 'down' }); this.sel = i }
  /** A finger carries jug `i`: where the finger is on the picture. */
  carry(i: number, x: number, y: number) { this.sel = i; this.drag = { i, x, y } }
  letGo() { this.drag = null }
  no(i: number) { const j = this.jugs[i]; if (!j) return; j.oops = 0.7; j.va += (this.calm ? 0 : 5) * (this.dice() < 0.5 ? 1 : -1); this.drag = null; this.tell({ k: 'no' }) }
  /** A move the rules allowed, and what the jugs hold after it. */
  play(m: Pour, after: readonly number[]) {
    this.sel = null; this.drag = null
    const before = this.due; this.due = after
    const j = m.k === 'pour' ? into(m) : m.i, amt = m.k === 'fill' ? after[m.i] - before[m.i] : before[m.i] - after[m.i]
    this.add(m.k, m.i, j, amt, after)
    // Never more than two behind: the oldest is over at once.
    while (this.jobs.length > 3) this.finish()
  }
  /** Back to empty jugs, or to `s`. */
  clearJugs(s?: readonly number[]) { this.jobs = []; this.end = null; this.sel = null; this.drag = null; this.due = s ?? this.jugs.map(() => 0); this.jugs.forEach((j, i) => { if (j.v > 0) this.splash(j.x, this.lay.floor, 5, 0.7); j.v = this.due[i]; j.bubbles = []; if (!this.calm) j.vy -= 150 }) }
  /** The board is done: jug `i` holds the amount, or -1 for a right "Can't be done". */
  win(i: number, stars: Stars) { this.end = { i, stars, cant: i < 0, go: false, t: 0 }; this.ready = []; this.hints = null }
  /** The Café: which jugs hold just what the customer wants (it says so on the page too). */
  shine(ready: readonly boolean[]) { ready.forEach((r, i) => { if (r && !this.ready[i] && this.jugs[i] && !this.calm) this.jugs[i].vy -= 190 }); this.ready = ready }
  /** The cup of the customer at the front, or none. */
  order(label: string | null) {
    if (this.mug && (this.mug.go || this.jobs.some(q => q.how === 'serve'))) { this.nextMug = label; return }
    this.nextMug = null; this.mug = label === null ? null : { label, f: 0, y: 0, v: 0, go: false, slide: this.calm ? 0 : 1 }
  }
  /** A hint the player asked for: the pieces of the next move glow. */
  hint(h: { jugs: readonly number[]; tap: boolean; drain: boolean } | null) { this.hints = h }

  /** The flood run: how the cellar stands after a move. */
  cellar(o: { used: number; size: number; water: number; nose: number }, how: 'now' | 'drip' | 'rise' | 'bail') {
    this.nose = o.nose; this.pail = { used: o.used, size: o.size }
    const left = o.nose - o.water, f = clamp(o.used / o.size, 0, 1)
    if (how === 'drip') { this.blobs.push({ t: this.calm ? 0.3 : 0, f, over: o.used > o.size, water: o.water, left }); return }
    this.blobs = this.blobs.filter(b => b.over && how !== 'now')
    if (how === 'rise') this.rise(o.water, left)
    else if (how === 'bail') { this.lvl = o.water; this.chop = 3; this.feel('happy', 1.6); this.pi.up = 1; if (!this.calm) for (let i = 0; i < 9; i++) this.spray.push({ x: PI_X + 20, y: waterY(o.water + 1, o.nose) - 6, vx: 120 + this.dice() * 150, vy: -190 - this.dice() * 90, r: 2 + this.dice() * 2.4, floor: GROUND, z: 0, vz: 0 }); this.tell({ k: 'bail' }) }
    else { this.lvl = this.seen = o.water; this.fill = f; this.clock.clear(); this.pi = { ...this.pi, ring: 0, x: PI_X, y: 0, rot: 0, out: false, mood: null }; this.zoomTo = 0 }
  }
  /** A fresh bucket for the next board. */
  bucket(size: number) { this.pail = { used: 0, size }; this.fill = 0; this.blobs = []; this.vswing += 2 }
  /** The weather turns: from here Pi can't bail any more. */
  weather(storm: boolean) { this.stormTo = storm ? 1 : 0; if (storm) this.tell({ k: 'storm' }); if (this.calm) this.storm = this.stormTo }
  private rise(water: number, left: number) { this.lvl = water; this.chop = Math.min(5, this.chop + 3); this.feel(left <= 2 ? 'terror' : 'scared', 0.9); this.pi.hop = this.calm ? 0 : 7; this.clock.jolt(left <= 2 ? 0.7 : 0.35); this.tell({ k: 'rise', left }); if (left <= 0) this.drown() }
  /** The water is at Pi's nose: a deep breath, a rubber ring, and out by the round door. */
  private drown() {
    if (this.pi.out) return
    const c = this.clock, p = this.pi
    p.out = true; p.mood = 'terror'; p.until = Infinity; this.zoomTo = 1; this.tell({ k: 'nose' }); c.freeze(0.1)
    c.act(0.75, 0.3, k => { p.ring = out(k) * (1 + Math.sin(k * Math.PI) * 0.3) }, () => { p.mood = 'happy'; this.splash(PI_X, waterY(this.nose, this.nose), 16, 1) })
    c.act(0.8, 0.5, k => { p.y = -26 * ease(k); p.up = k })
    c.act(1.3, 1.0, k => { p.x = lerp(PI_X, 318, ease(k)); p.rot = Math.sin(k * 13) * 0.13; p.y = -26 - 16 * ease(k) })
    c.at(2.45, () => this.tell({ k: 'out' }))
  }
  private feel(m: Mood, s: number) { this.pi.mood = m; this.pi.until = this.t + s }

  // ---------- pouring ----------

  private get floor() { return this.lay.floor }
  /** Where jug `i` empties: the drain between it and the next one. */
  private gap(i: number) { const n = this.jugs.length, k = i === n - 1 ? Math.max(0, n - 2) : i, a = this.jugs[k], b = this.jugs[k + 1] ?? a; return n < 2 ? a.x - a.w : (a.x + a.w / 2 + b.x - b.w / 2) / 2 }
  private gripFor(side: 1 | -1) { return side === 1 ? Math.PI : Math.PI * 2 }
  private add(how: Job['how'], i: number, j: number, amt: number, after: readonly number[]) {
    const s = this.jugs[i], far = (amt / s.cap) * (s.h / 146)
    this.jobs.push({ how, i, j, amt, after, t: 0, lead: how === 'fill' ? 0.1 : how === 'serve' ? 0.22 : 0.15, flow: how === 'fill' ? 0.17 + 0.3 * far : how === 'empty' ? 0.14 + 0.22 * far : 0.18 + 0.3 * far, k: 0, from: null, to: { dx: 0, dy: 0 }, a0: 0, b0: 0, slugs: [], told: false, freed: false })
  }
  /** Turns a jug about its other lip without moving it. */
  private flip(j: Jug, side: 1 | -1) {
    if (j.side === side) return
    const c = Math.cos(j.ang), s = Math.sin(j.ang), wx = side * j.w
    j.dx += wx * c - wx; j.dy += wx * s; j.side = side
  }
  private begin(q: Job) {
    const s = this.jugs[q.i], d = this.jugs[q.j], F = this.floor
    s.falling = d.falling = false; s.wait = d.wait = 0
    q.a0 = q.how === 'fill' ? 0 : s.v; q.b0 = d.v
    if (q.how === 'fill') { q.from = { dx: this.tapX, dy: 0, ang: 0 }; return }
    if (d !== s) { d.dx = d.dy = 0 }
    const side = q.how === 'pour' ? (d.x > s.x ? 1 : -1) : q.how === 'serve' || q.i === this.jugs.length - 1 ? -1 : 1
    this.flip(s, side)
    const X = q.how === 'pour' ? d.x - side * (d.w / 2 - 13) : q.how === 'serve' ? CUP.x + 5 : this.gap(q.i) - side * 3, Y = q.how === 'pour' ? F - d.h - 17 : q.how === 'serve' ? F - CUP.h - 16 : F - s.h - 4
    q.to = { dx: X - (s.x + (side * s.w) / 2), dy: Math.max(Y, NOZZLE + 12) - (F - s.h) }; q.from = { dx: s.dx, dy: s.dy, ang: s.ang }
  }
  /** Where falling water lands: on the water in a jug, in the cup, or down the drain. */
  private landing(q: Job) { if (q.how === 'empty') return this.floor + 2; if (q.how === 'serve') return this.floor - CUP.h * (0.35 + 0.57 * (this.mug?.f ?? 0)); const d = this.jugs[q.j]; return this.floor + d.dy - (d.v / d.cap) * d.h }
  private finish() {
    const q = this.jobs.shift(); if (!q) return
    this.jugs.forEach((j, i) => { j.v = q.after[i] })
    const d = this.jugs[q.j]
    if ((q.how === 'fill' || q.how === 'pour') && q.after[q.j] === d.cap) { this.tell({ k: 'brim' }); d.vs += this.calm ? 0 : 2.4 }
    if (q.how === 'pour' || q.how === 'fill') d.pop = 1
    if (q.how === 'serve') { this.tell({ k: 'served' }); if (this.mug) { this.mug.f = 1; this.mug.go = true; this.mug.v = -60; if (this.calm) this.away() } }
  }
  /** The full cup is off to its customer, and the next one's stands there. */
  private away() { const n = this.nextMug; this.nextMug = null; this.mug = n === null ? null : { label: n, f: 0, y: 0, v: 0, go: false, slide: this.calm ? 0 : 1 } }
  private run(q: Job, d: number, speed: number) {
    const s = this.jugs[q.i], e = this.jugs[q.j]
    if (!q.from) this.begin(q)
    q.t += d
    const lead = clamp(q.t / q.lead, 0, 1), k = clamp((q.t - q.lead) / q.flow, 0, 1), was = q.k, f = q.from!, into2 = q.how === 'fill' || q.how === 'pour'
    if (this.calm) { // A plain slide, with nothing in the air.
      const y = clamp(q.t / 0.2, 0, 1); if (q.how === 'fill') s.v = q.b0 + q.amt * y; else { s.v = q.a0 - q.amt * y; if (q.how === 'pour') e.v = q.b0 + q.amt * y }
      if (!q.told) { q.told = true; this.told(q, speed) } if (y >= 1) this.finish(); return
    }
    q.k = k
    const dk = flowing(k) - flowing(was)
    if (q.how === 'fill') { this.tapX = lerp(f.dx, s.x, ease(lead)); this.tapOpen = k > 0 && k < 1 ? 1 : this.tapOpen }
    else if (k < 1) {
      s.v = q.a0 - q.amt * flowing(k)
      const need = tipFor(s.w, s.h, s.v / s.cap), go = ease(lead), was2 = s.ang
      s.dx = lerp(f.dx, q.to.dx, go); s.ang = lerp(f.ang, s.side * need, go); if (q.how === 'serve') s.z = CUP.z * go
      // A tall jug over a short one comes down only as it leans, or its foot would go through the table.
      s.dy = Math.min(lerp(f.dy, q.to.dy, go), s.h * (1 - Math.cos(s.ang)) - 3 * go); s.va = (s.ang - was2) / d; s.vx = s.vy = 0
      s.lean *= 0.86; s.lz *= 0.9
    } else if (!q.freed) { q.freed = true; s.v = q.after[q.i]; s.va = 0; s.vx = -s.side * 60; s.vz += 0.8; s.lean = clamp(-s.side * 0.3, -mostLean(s.w, s.h, s.v / s.cap), mostLean(s.w, s.h, s.v / s.cap)) }
    if (dk > 0) {
      if (!q.told) { q.told = true; this.told(q, speed) }
      const w = 4 + 8.5 * Math.sqrt((dk / d) * q.flow * 0.66) * clamp(Math.sqrt((q.amt / s.cap) * (s.h / 70)), 0.6, 1.15), lip = this.lip(s)
      q.slugs.push(q.how === 'fill' ? { x: this.tapX, y: NOZZLE, vx: 0, vy: 260, w: w + 2, vol: q.amt * dk } : { x: lip.x, y: lip.y, vx: s.side * 34, vy: 150, w, vol: q.amt * dk })
    }
    const floor = this.landing(q)
    let hit = 0, hx = 0
    for (const g of q.slugs) { g.vy += G * d; g.x += g.vx * d; g.y += g.vy * d; if (g.y >= floor) { hit += g.vol; hx = g.x } }
    if (hit > 0) {
      q.slugs = q.slugs.filter(g => g.y < floor)
      if (into2) {
        e.v = Math.min(e.cap, e.v + hit); e.rip = Math.min(3.6, e.rip + 0.5); e.vl += (this.dice() - 0.5) * 0.9; e.vz += (this.dice() - 0.5) * 0.7
        if (e.bubbles.length < 9 && this.dice() < 0.5) e.bubbles.push({ x: clamp((hx - e.x) / e.w + (this.dice() - 0.5) * 0.3, -0.42, 0.42), y: (e.v / e.cap) * e.h * (0.2 + this.dice() * 0.5), r: 1.2 + this.dice() * 2 })
        if (this.dice() < 0.42) this.splash(hx, floor, 1, 0.55, e)
      } else if (q.how === 'serve') { if (this.mug) this.mug.f = Math.min(1, this.mug.f + hit / q.amt); if (this.dice() < 0.3) this.splash(CUP.x, floor, 1, 0.45) }
      else { this.sink = 1; if (this.dice() < 0.8) this.splash(hx, floor, 2, 0.8) }
    }
    if (k >= 1 && !q.slugs.length) this.finish()
  }
  private told(q: Job, speed: number) {
    const e = this.jugs[q.j], dur = (this.calm ? 0.2 : q.flow + 0.1) / speed, gone = q.how === 'empty' || q.how === 'serve'
    this.tell({ k: 'flow', how: q.how, dur, f0: (gone ? q.a0 : q.b0) / e.cap, f1: (gone ? q.a0 - q.amt : q.b0 + q.amt) / e.cap })
  }
  private lip(j: Jug): P { return { x: j.x + (j.side * j.w) / 2 + j.dx, y: this.floor - j.h + j.dy } }
  private splash(x: number, y: number, n: number, k: number, j?: Jug) {
    if (this.calm) return
    for (let i = 0; i < n; i++) this.spray.push({ x, y: y - 2, vx: (this.dice() - 0.5) * 230 * k, vy: -(130 + this.dice() * 230) * k, r: 1.6 + this.dice() * 2.6, floor: Math.max(y + 3, this.floor + 2), z: j ? 0 : 2, vz: j ? 0 : (this.dice() - 0.4) * 150 * k, j })
    this.duck.v = Math.min(120, this.duck.v + 26 * n * k)
    if (this.spray.length > 90) this.spray.splice(0, this.spray.length - 90)
  }

  // ---------- time ----------

  update(dt: number) {
    const w = this.jobs.length - 1, speed = w <= 0 ? 1 : w === 1 ? 2.6 : 4.5
    let left = dt
    while (left > 1e-6) { const d = Math.min(left, 1 / 120); left -= d; for (let i = 0; i < Math.ceil(speed); i++) { const q = this.jobs[0]; if (q) this.run(q, (d * speed) / Math.ceil(speed), speed) } this.jugs.forEach((j, i) => this.body(j, i, d)) }
    this.t += dt; this.clock.tick(dt); this.bits.update(dt)
    for (const p of this.spray) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z = clamp(p.z + p.vz * dt, -110, 60) }
    this.spray = this.spray.filter(p => p.vy < 0 || p.y < (p.j && Math.abs(p.x - p.j.x - p.j.dx) < p.j.w / 2 + 4 ? this.floor + p.j.dy - (p.j.v / p.j.cap) * p.j.h : p.floor))
    for (const g of this.gone) { g.v -= 2600 * dt; g.pose.y += g.v * dt; g.pose.spin += dt * 9 }
    this.gone = this.gone.filter(g => g.pose.y > -80)
    if (this.jobs[0]?.how !== 'fill') this.tapOpen = Math.max(0, this.tapOpen - dt * 7)
    this.wheel += this.tapOpen * dt * 16; this.sink = Math.max(0, this.sink - dt * 2.4)
    this.duck.v -= 700 * dt; this.duck.y = Math.max(0, this.duck.y + this.duck.v * dt); if (this.duck.y === 0) this.duck.v = 0
    this.faces(dt); this.view(dt); this.drift(dt); this.mugs(dt)
    this.storm += (this.stormTo - this.storm) * (this.calm ? 1 : 1 - Math.exp(-dt * 1.6))
    if (this.end) this.ending(dt)
    if (this.cellared) this.below(dt)
  }
  /** The eye: it follows a tilted phone or a mouse, leans towards whatever happens, and swings round for a win. */
  private view(dt: number) {
    const base = this.lay.floor - 436, q = this.jobs[0], g = this.tilt ?? this.gaze, at = q ? this.jugs[q.j].x : this.sel !== null ? this.jugs[this.sel]?.x ?? 180 : 180
    if (this.calm) { this.eye.x = this.low.x = 180; this.eye.y = base; return }
    const e = this.end?.go ? this.end.t : 0, orbit = e > 0 && e < 2.2 ? Math.sin((e / 2.2) * Math.PI * 2) * 130 : 0
    const tx = 180 + (g ? g.x * 150 : Math.sin(this.t * 0.33) * 34) + (at - 180) * 0.22 + orbit, ty = base + (g ? g.y * 90 : Math.sin(this.t * 0.21) * 14), k = 1 - Math.exp(-dt * (orbit ? 9 : 4))
    this.eye.x += (tx - this.eye.x) * k; this.eye.y += (ty - this.eye.y) * k; this.low.x = 180 + (this.eye.x - 180) * 0.8
  }
  /** Soap bubbles rise and wander, near and far; they pop at the top and start again at the bottom. */
  private drift(dt: number) {
    if (this.calm) return
    for (const b of this.foam) {
      b.y -= (13 + b.r * 1.6) * dt; b.x += Math.sin(this.t * 0.9 + b.ph) * 9 * dt; b.z += Math.cos(this.t * 0.6 + b.ph) * 8 * dt
      if (b.y < 40) { const p = this.eye.p(b.x, b.y, b.z); this.bits.spray('puff', 4, p.x, p.y, 0, 26, ['#ffffff', '#ffd3ea'], 2, 0.35); b.y = this.floor - 4; b.x = 20 + this.dice() * (W - 40) }
    }
    if (this.storm > 0.5 && this.cellared && this.dice() < dt * 9) this.spray.push({ x: 20 + this.dice() * 320, y: TOP + 14, vx: 0, vy: 40, r: 1.6 + this.dice() * 1.6, floor: Math.min(GROUND, waterY(this.seen, this.nose)), z: 0, vz: 0 })
  }
  private mugs(dt: number) {
    const m = this.mug; if (!m) return
    m.slide = Math.max(0, m.slide - dt * 3.4)
    if (m.go) { m.v -= 2600 * dt; m.y += m.v * dt; if (m.y < -this.floor - 60) this.away() }
  }
  private body(j: Jug, i: number, d: number) {
    j.twirl = Math.max(0, j.twirl - d / 0.62)
    if (j.falling) {
      j.wait -= d; if (j.wait > 0) return
      j.vy += 2900 * d; j.dy += j.vy * d
      if (j.dy >= 0) { j.dy = 0; j.vy = 0; j.falling = false; j.vs += 5.5; j.vz += 1.4; this.tell({ k: 'deal', i }); this.clock.jolt(0.18); this.bits.ring(j.x, this.floor + 4, 0, j.w * 0.62, '#ffffff', 0.35); this.jugs.forEach(o => { if (o !== j && !o.falling) o.vy -= 50 }) }
      return
    }
    const q = this.jobs[0], source = !this.calm && q && q.how !== 'fill' && q.i === i && !q.freed, held = this.drag?.i === i ? this.drag : null
    const was = j.vx, turn = j.ang
    if (!source) {
      // Springs home, up a little when picked up, or after the finger that carries it.
      const e = this.end, up = this.sel === i ? LIFT : 0, hop = e?.go && !this.calm && e.stars > 1 ? -Math.abs(Math.sin(e.t * 7 + i)) * (e.i === i ? 17 : 8) * Math.max(0, 1 - e.t / 1.8) : 0
      const tx = held ? held.x - j.x : 0, ty = held ? held.y + j.h * 0.4 - this.floor : up + hop, ta = held ? clamp(j.vx * 0.0006, -0.4, 0.4) : 0, k = held ? 900 : 520, c = held ? 46 : 34
      if (this.calm) { j.dx = tx; j.dy = ty; j.ang = 0; j.vx = j.vy = j.va = 0; j.z = 0 }
      else { j.vx += ((tx - j.dx) * k - j.vx * c) * d; j.vy += ((ty - j.dy) * k - j.vy * c) * d; j.va += ((ta - j.ang) * 420 - j.va * 27) * d; j.dx += j.vx * d; j.dy += j.vy * d; j.ang += j.va * d; j.z += ((held ? 14 : 0) - j.z) * (1 - Math.exp(-d * 14)); if (!held && Math.abs(j.z) < 0.05) j.z = 0 }
    }
    // Its handle swings round the back, away from whichever lip it pours over.
    const g = this.gripFor(j.side); j.grip = this.calm ? g : j.grip + clamp(g - j.grip, -d * 15, d * 15)
    // Its water: level in the world, and late for every move of the glass.
    const f = j.v / j.cap, most = Math.min(0.5, mostLean(j.w, j.h, f) * 0.85)
    if (this.calm) { j.lean = j.lz = 0; j.rip = 0 } else {
      const rest = clamp(-(this.tilt?.x ?? 0) * 0.17, -most, most)
      j.vl += ((rest - j.lean) * 210 - j.vl * 5.2) * d - (j.vx - was) * 0.011 - (j.ang - turn) * (source ? 0 : 2.6); j.lean += j.vl * d
      if (Math.abs(j.lean) > most) { j.lean = clamp(j.lean, -most, most); j.vl *= -0.3 }
      if (Math.abs(j.vl) < 0.012 && Math.abs(j.lean - rest) < 4e-4) { j.lean = rest; j.vl = 0 }
      const deep = Math.min(0.22, most * 0.6); j.vz += (-j.lz * 190 - j.vz * 5) * d; j.lz = clamp(j.lz + j.vz * d, -deep, deep); if (Math.abs(j.vz) < 0.012 && Math.abs(j.lz) < 4e-4) j.lz = j.vz = 0
      j.rip *= Math.exp(-3.4 * d); if (j.rip < 0.04) j.rip = 0
    }
    j.vs += (-j.sq * 420 - j.vs * 15) * d; j.sq = this.calm ? 0 : clamp(j.sq + j.vs * d, -0.16, 0.2)
    if (Math.abs(j.sq) < 5e-4 && Math.abs(j.vs) < 0.02) j.sq = j.vs = 0
    if (!source && !held) { // Close enough to home is home, so a jug at rest is exactly upright.
      if (Math.abs(j.dx) + Math.abs(j.vx) < 0.05) j.dx = j.vx = 0
      if (this.sel !== i && Math.abs(j.dy) + Math.abs(j.vy) < 0.05) j.dy = j.vy = 0
      if (Math.abs(j.ang) + Math.abs(j.va) < 4e-3) j.ang = j.va = 0
    }
    j.pop = Math.max(0, j.pop - d * 4)
    for (const b of j.bubbles) b.y += (26 + b.r * 14) * d
    j.bubbles = j.bubbles.filter(b => b.y < f * j.h - 3)
  }
  private faces(dt: number) {
    const q = this.jobs[0]
    this.idle -= dt
    if (this.idle < 0) { // Now and then one of them does something by itself: a yawn, a wobble, a hop or a turn on the spot.
      this.idle = 1.3 + this.dice() * 2.2; const j = this.jugs[Math.floor(this.dice() * this.jugs.length)], free = !this.calm && this.sel === null && !q && !j?.falling, what = this.dice()
      if (j) { if (what < 0.26) j.yawn = 0.9; else if (free && what < 0.6) { j.vl += (this.dice() - 0.5) * 2.4; j.vz += (this.dice() - 0.5) * 2; j.va += (this.dice() - 0.5) * 1.1 } else if (free && what < 0.86) j.vy -= 150; else if (free) { j.twirl = 1; j.vy -= 120 } }
    }
    this.jugs.forEach((j, i) => {
      j.blink -= dt; if (j.blink < -0.12) j.blink = 1.8 + this.dice() * 3.4
      j.wet = Math.max(0, j.wet - dt); j.oops = Math.max(0, j.oops - dt); j.yawn = Math.max(0, j.yawn - dt)
      const eye = this.sel !== null && this.sel !== i ? this.jugs[this.sel] : null, F = this.floor
      let to: P
      if (q && q.slugs.length && q.i !== i) { const g = q.slugs[0]; to = { x: (g.x - j.x) / 90, y: (g.y - (F - j.h / 2)) / 90 } }
      else if (eye) to = { x: (eye.x + eye.dx - j.x) / 90, y: -0.6 }
      else if (this.sel === i) to = { x: Math.sin(this.t * 2.2) * 0.9, y: -0.5 }
      else if (this.ready[i]) to = { x: -1, y: -0.8 }
      else to = { x: Math.sin(this.t * 0.7 + i * 2.1) * 0.9, y: Math.sin(this.t * 0.43 + i) * 0.5 }
      const k = 1 - Math.exp(-dt * 12); j.look.x += (clamp(to.x, -1, 1) - j.look.x) * k; j.look.y += (clamp(to.y, -1, 1) - j.look.y) * k
      if (!j.wet && q?.how === 'fill' && q.i !== i && this.spray.some(p => Math.abs(p.x - j.x) < j.w / 2 && Math.abs(p.y - F + j.h) < 14)) j.wet = 0.4
    })
  }
  private moodOf(j: Jug, i: number): Feel {
    const q = this.jobs[0], e = this.end?.go ? this.end : null, on = !!q && q.k > 0
    const m = jugMood({ amount: j.v < 1e-6 ? 0 : j.v, cap: j.v >= j.cap - 1e-6 ? j.v : j.cap, lifted: this.sel === i || !!this.ready[i], oops: j.oops > 0, end: e ? (i === e.i ? 'won' : 'cheer') : null, flow: on && q.how !== 'fill' && q.i === i && q.k < 1 ? 'out' : on && (q.how === 'fill' || q.how === 'pour') && q.j === i ? 'in' : null })
    if (m !== 'sleepy' && m !== 'calm' && m !== 'full') return m
    return j.wet > 0 ? 'wet' : j.yawn > 0 && m !== 'full' ? 'yawn' : m
  }
  /** The best moment, as big as the board was played well. It waits for the last drop to land. */
  private ending(dt: number) {
    const e = this.end!, F = this.floor
    if (!e.go) {
      if (this.jobs.length) return
      e.go = true; e.t = 0; this.tell({ k: 'win', stars: e.stars })
      const x = e.cant ? 180 : this.jugs[e.i].x, y = e.cant ? F - 120 : F - this.jugs[e.i].h
      if (!this.calm) this.jugs.forEach((j, i) => { if (e.stars > 1 || i === e.i) j.twirl = 1 + (i === e.i ? 0.5 : 0) })
      this.bits.ring(x, y, 0, 60, '#ffffff', 0.5); this.bits.spray('star', e.stars * 5, x, y, 6, 90, ['#ffc83d', '#fff2b8', '#c6f3ff'], 7, 0.9)
      this.bits.shout(e.cant ? 'RIGHT!' : e.stars === 3 ? 'PERFECT!' : e.stars === 2 ? 'NICE!' : 'DONE!', 180, F - 166, 0, e.stars === 3 ? 42 : 32, e.stars === 3 ? '#ffc83d' : '#6fd3ff', 1.4)
    }
    e.t += dt
    // Fountains out of the table, some nearer and some further: a row of them for full marks, one small one otherwise.
    if (!this.calm && e.t < 1.25 && !e.cant) {
      const at = e.stars === 3 ? [[14, 20], [96, -95], [180, 26], [264, -95], [346, 20]] : [[180, 20]], power = (e.stars === 3 ? 1.7 : e.stars === 2 ? 1.2 : 0.8) * Math.sqrt(F / 272)
      for (const [x, z] of at) if (this.dice() < 0.55) this.spray.push({ x, y: F, vx: (this.dice() - 0.5) * 110, vy: -(330 + this.dice() * 120) * power, r: 2 + this.dice() * 3.4, floor: F + 2, z, vz: (this.dice() - 0.5) * 40 })
      if (this.spray.length > 90) this.spray.splice(0, this.spray.length - 90)
    }
  }
  private below(dt: number) {
    for (const b of [...this.blobs]) {
      b.t += dt * Math.max(1, this.blobs.length)
      if (b.t < 0.3) continue
      this.blobs.splice(this.blobs.indexOf(b), 1); this.fill = b.f; this.vswing += 0.9 * (this.dice() < 0.5 ? 1 : -1)
      if (b.over) { this.spill = 0.7; this.rise(b.water, b.left) } else { this.tell({ k: 'drip', f: b.f }); this.plop() }
    }
    this.spill = Math.max(0, this.spill - dt); this.chop *= Math.exp(-1.7 * dt)
    if (this.calm) { this.seen = this.lvl; this.chop = 0 } else { this.vseen += ((this.lvl - this.seen) * 60 - this.vseen * 9) * dt; this.seen = clamp(this.seen + this.vseen * dt, 0, this.nose + 0.4) }
    this.vswing += (-this.swing * 30 - this.vswing * 2.2) * dt; this.swing = this.calm ? 0 : clamp(this.swing + this.vswing * dt, -0.2, 0.2)
    const p = this.pi; p.hop = Math.max(0, p.hop - dt * 26); if (!p.out) p.up = Math.max(0, p.up - dt * 1.1)
    if (this.t > p.until) p.mood = null
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 6))
  }
  private plop() { if (!this.calm) for (let i = 0; i < 4; i++) this.spray.push({ x: BUCKET.x, y: BUCKET.y, vx: (this.dice() - 0.5) * 120, vy: -60 - this.dice() * 90, r: 1.4 + this.dice() * 1.6, floor: BUCKET.y + 6, z: 0, vz: 0 }) }

  // ---------- drawing ----------

  private pose(j: Jug, i: number): JugPose {
    const ca = Math.cos(j.ang), sa = Math.sin(j.ang), lip = this.lip(j), hw = (j.side * j.w) / 2, turn = j.twirl > 0 ? -ease(Math.min(1, j.twirl)) * Math.PI * 2 : 0, spin = turn + j.look.x * 0.3
    const lit = this.end?.go && this.end.i === i ? 1 : this.ready[i] ? 0.9 : this.hints?.jugs.includes(i) && this.sel === null ? 0.9 : 0
    // Its base, found from its lip: that is what it turns about.
    return { who: i, w: j.w, h: j.h, x: lip.x - ca * hw - sa * j.h, y: lip.y - sa * hw + ca * j.h, z: j.z, a: j.ang, f: j.v / j.cap, lean: j.lean, lz: j.lz, rip: j.rip, sq: j.sq, t: this.t, spin, grip: j.grip - spin, feel: this.moodOf(j, i), look: j.look, blink: j.blink < 0, glow: lit, held: this.sel === i, bubbles: j.bubbles }
  }
  /** What never moves, painted once: the two back walls. */
  private backdrop(px: number) {
    const key = `${this.dark}|${px}`
    if (this.walls?.key === key) return this.walls
    const one = (h: number, go: (c: Ctx) => void) => { const img = this.make?.(Math.ceil(WALL.w * px), Math.ceil(h * px)), c = img?.getContext('2d'); if (!img || !c) return null; c.scale(px, px); go(c); return { img, px } }
    return (this.walls = { key, wall: this.scene === 'golf' ? null : one(this.floor - WALL.y, c => { c.translate(-WALL.x, -WALL.y); paintWall(c, this.lay, this.scene, this.dark) }), bricks: this.cellared ? one(UNDER + 40, c => { c.translate(-WALL.x, -(TOP - 40)); paintBricks(c, this.dark) }) : null })
  }
  draw(c: Ctx, w: number, h: number) {
    const s = w / W, m = c.getTransform().a || 1, bg = this.backdrop(Math.min(2, s * m)), sh = this.clock.shake
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.scale(s, s)
    if (sh > 0) c.translate(Math.sin(this.t * 71) * sh * 5, Math.cos(this.t * 57) * sh * 4)
    if (this.zoom > 0.002) { const z = 1 + this.zoom * 0.5; c.translate(300, this.H); c.scale(z, z); c.translate(-300, -this.H) }
    // A push in on the jug that did it.
    const e = this.end?.go && !this.calm && !this.cellared ? this.end : null
    if (e && e.t < 2.4) { const z = 1 + 0.07 * Math.sin(Math.min(1, e.t / 2.4) * Math.PI), x = e.cant ? 180 : this.jugs[e.i].x; c.translate(x, this.floor - 60); c.scale(z, z); c.translate(-x, -(this.floor - 60)) }
    room(c, this.eye, this.lay, this.scene, this.dark, this.t, this.storm, bg.wall)
    this.drawJugs(c)
    if (this.cellared) this.drawCellar(c, bg.bricks)
    const flat: FlatEye = { p: (x, y, z = 0) => ({ x, y: y - z, f: 1 }), cos: 0.42 }
    for (const p of this.spray) if (p.z > -30) this.drip(c, p)
    this.bits.draw(c, flat); this.bits.drawWords(c, flat, W, this.H)
    c.restore()
  }
  private drip(c: Ctx, p: Spray) { if (p.y > this.lay.H) { drop(c, p.x, p.y, p.r, p.vx, p.vy); return } const q = this.eye.p(p.x, p.y, p.z); if (p.z < -30) speck(c, q.x, q.y, p.r * q.f); else drop(c, q.x, q.y, p.r * q.f, p.vx, p.vy) }
  private bubble(c: Ctx, far: boolean) { if (this.scene === 'golf' || this.calm) return; for (const b of this.foam) if (b.z < -20 === far) { const p = this.eye.p(b.x, b.y, b.z); soap(c, p.x, p.y, b.r * p.f, this.t + b.ph) } }
  private drawJugs(c: Ctx) {
    const q = this.jobs[0], order = this.jugs.map((_, i) => i), F = this.floor, e = this.eye, hint = this.sel === null ? this.hints : null
    // Whoever pours, or is carried, is nearest.
    const front = this.drag?.i ?? (q && q.how !== 'fill' ? q.i : this.sel); if (front !== null && front !== undefined) { order.splice(order.indexOf(front), 1); order.push(front) }
    props(c, e, this.lay, this.scene, this.t, this.duck.y, this.calm)
    for (const p of this.spray) if (p.z <= -30) this.drip(c, p)
    this.bubble(c, true)
    for (let i = 0; i < this.jugs.length - 1; i++) drain(c, e, this.lay, this.gap(i), hint?.drain ? 1 : 0, this.t, q?.how === 'empty' && this.gap(q.i) === this.gap(i) ? this.sink : 0)
    for (const j of this.jugs) if (!j.falling || j.wait <= 0) jugShadow(c, e, this.lay, { x: j.x + j.dx, z: j.z, w: j.w, h: j.h, up: -j.dy, f: j.v / j.cap, t: this.t })
    if (this.sel !== null && !this.calm) for (const j of this.jugs) if (this.jugs[this.sel] !== j) { const k = (this.t * 1.1) % 1, r = j.w / 2 + 6 + k * 10; c.save(); c.globalAlpha = (1 - k) * 0.7; c.strokeStyle = '#7b61ff'; c.lineWidth = 3; const m = e.p(j.x, F); c.beginPath(); c.ellipse(m.x, m.y, r, r * 0.48, 0, 0, 7); c.stroke(); c.restore() }
    pipe(c); tap(c, this.tapX, this.tapOpen, this.wheel, this.t, hint?.tap ? 1 : 0)
    // A drop hangs from the tap when it has nothing to do.
    if (this.tapOpen === 0 && !this.calm) { const k = (this.t * 0.45) % 1; if (k < 0.7) ball(c, this.tapX, NOZZLE + 1, 2.4 * k, 3 * k, '#58cdea'); else { const y = NOZZLE + ((k - 0.7) / 0.3) ** 2 * (F - NOZZLE); if (!this.jugs.some(j => Math.abs(j.x + j.dx - this.tapX) < j.w / 2) || y < F - 150) drop(c, this.tapX, y, 2.4, 0, 300) } }
    const z = q?.how === 'serve' ? CUP.z : 0
    const pts = q ? q.slugs.map(g => { const p = e.p(g.x, g.y, z); return { x: p.x, y: p.y, w: Math.max(3, g.w * Math.sqrt(260 / (260 + g.vy * 0.5))) } }) : []
    if (q && pts.length && q.k < 1) { const l = this.lip(this.jugs[q.i]), last = q.how === 'fill' ? { x: this.tapX, y: NOZZLE - 3 } : e.p(l.x, l.y, z); pts.push({ x: last.x, y: last.y, w: pts[pts.length - 1].w }) }
    for (const g of this.gone) { jugBack(c, e, g.pose); jugWater(c, e, g.pose); jugFront(c, e, g.pose) }
    const mug = this.mug, cupAt = mug && { x: CUP.x - mug.slide * 70 - (mug.go ? Math.min(20, -mug.y * 0.1) : 0), y: F + mug.y, z: CUP.z, f: mug.f, label: mug.label, t: this.t }
    if (mug && cupAt && !mug.go) { jugShadow(c, e, this.lay, { x: cupAt.x, z: CUP.z, w: 26, h: CUP.h, up: 0, f: 0, t: this.t }); cup(c, e, cupAt, false); if (q?.how !== 'serve') cup(c, e, cupAt, true) }
    for (const i of order) {
      const j = this.jugs[i], o = this.pose(j, i), fed = q && (q.how === 'fill' || q.how === 'pour') && q.j === i
      if (q?.how === 'serve' && q.i === i) { ribbon(c, pts, this.t); if (cupAt) cup(c, e, cupAt, true) }
      jugBack(c, e, o); jugWater(c, e, o)
      if (fed) {
        const y = this.landing(q); ribbon(c, pts.length ? [{ ...pts[0], y: Math.min(y, pts[0].y + 6) }, ...pts] : pts, this.t)
        if (pts.length && pts[0].y > y - 26 && level(o)) { c.globalAlpha = 0.9; for (let n = 0; n < 6; n++) { const a = n * 1.05 + this.t * 19; ball(c, pts[0].x + Math.cos(a) * 9, y + Math.sin(a) * 4 - 1, 3 + Math.sin(a * 1.7), 2.5, '#fff') } c.globalAlpha = 1 }
      }
      jugFront(c, e, o)
    }
    if (q?.how === 'empty') ribbon(c, pts, this.t)
    this.jugs.forEach((j, i) => plate(c, e, this.lay, j.x, Math.min(76, j.w + 8), Math.round(j.v), j.cap, this.calm ? 0 : j.pop, !!this.end?.go && this.end.i === i))
    if (mug?.go && cupAt) { cup(c, e, cupAt, false); cup(c, e, cupAt, true) }
    this.bubble(c, false)
  }
  private drawCellar(c: Ctx, bricks: { img: HTMLCanvasElement; px: number } | null) {
    const t = this.t, y = waterY(this.seen, this.nose), p = this.pi, danger = this.seen / this.nose, e = this.low
    c.save(); c.beginPath(); c.rect(-20, TOP, W + 40, UNDER + 20); c.clip()
    cellarRoom(c, e, this.dark, bricks)
    lantern(c, e, this.calm ? 0 : Math.sin(t * 1.3) * (0.07 + this.storm * 0.1), this.dark)
    // The drain comes down from the basin and ends over the bucket.
    for (const [w, x, col] of [[13, 0, '#8a6a2a'], [10, -1, '#f2c14e'], [3, -3.4, '#ffe9ad']] as const) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(BUCKET.x + x, TOP); c.lineTo(BUCKET.x + x, TOP + 16); c.stroke() }
    if (this.seen > 0.01) flood(c, e, y, this.chop, t, false)
    const busy = this.jobs[0], up = busy ? this.jugs[busy.j] : this.sel !== null ? this.jugs[this.sel] : null, lift = y < GROUND - 3
    const things = (near: boolean) => FLOATERS.forEach((f, i) => { if (f.z > 0 !== near) return; const at = e.p(f.x + (lift && !this.calm ? Math.sin(t * 0.6 + i * 2) * 6 : 0), lift ? y + 4 + Math.sin(t * 2.2 + i) * 1.6 : GROUND, f.z); c.save(); c.translate(at.x, at.y); c.scale(at.f, at.f); if (!lift) { c.globalAlpha = 0.25; ball(c, 0, 1, 15, 4, '#2a130d'); c.globalAlpha = 1 } if (lift && !this.calm) c.rotate(Math.sin(t * 1.9 + i * 1.7) * (0.1 + this.chop * 0.05)); f.go(c); c.restore() })
    things(false)
    const mood: Mood = p.mood ?? (danger >= 0.8 ? 'terror' : danger >= 0.45 ? 'scared' : 'ok')
    const look = this.chop > 1.6 && !p.out ? { x: -0.3, y: 1 } : up ? { x: clamp((up.x - PI_X) / 110, -1, 1), y: -1 } : { x: Math.sin(t * 0.8) * 0.8, y: Math.sin(t * 0.5) * 0.4 }
    const shiver = this.calm || danger < 0.45 ? 0 : Math.sin(t * 40) * 0.5 * danger
    cellarPi(c, e, { mood, look, shut: Math.sin(t * 1.1) > 0.985, t, up: p.up, hop: p.hop, x: p.x + shiver, y: GROUND - CRATE + p.y + (p.out ? Math.sin(t * 5) * 2 : 0), ring: p.ring, rot: p.rot })
    things(true)
    bucket(c, this.fill, this.pail.size - Math.round(this.fill * this.pail.size), this.swing, t)
    for (const b of this.blobs) if (b.t < 0.3) { const k = b.t / 0.3; drop(c, BUCKET.x, lerp(TOP + 16, BUCKET.y + BUCKET.h * (1 - this.fill), k * k), 5.5, 0, 400) }
    if (this.spill > 0) { const a = Math.min(1, this.spill * 5); for (const d of [-1, 1]) { const x = BUCKET.x + d * (BUCKET.w / 2), n = 7, pts = Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return { x: x + d * (2 + Math.sqrt(k) * 9), y: lerp(BUCKET.y - 1, Math.min(GROUND, y), k), w: 9 * a * (1 - k * 0.3) } }); ribbon(c, pts, t) } }
    if (this.seen > 0.01) flood(c, e, y, this.chop, t, true)
    if (!p.out) ruler(c, e, this.nose, this.seen + 0.1, t)
    c.restore()
  }
}
