import type { Ctx, Mood } from '../components/chaserArt'
import { ball, line } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { into, type Move } from '../lib/pour'
import type { Stars } from '../lib/puzzle'
import { BED, bee, bird, bucket, BUCKET, cellarPi, CRATE, drop, flood, FLOATERS, FLOOR, frog, gardener, GROUND, jugBack, jugFront, jugShadow, K, lantern, level, NOZZLE, paintCellar, paintGarden, paintRoom, PI_X, plant, plate, rainbow, ribbon, ROW, ruler, snail, TALL, tap, UNDER, W, waterY, wish, type Feel, type JugPose } from './pour-art'
import { mostLean, tipFor, type P } from './pour-body'
import type { Plant } from './pour-garden'

/**
 * Pour with real water, on a canvas. The page asks src/lib/pour.ts first and
 * hands over each move with the state it leads to; this only stages it. Water
 * is never made or lost on the way: what has left one jug is in the air until
 * it lands in the other, and a jug at rest shows its exact amount.
 *
 * It is never told the target, or whether a board can be done, until the board
 * is over. Under the jugs there may be a cellar (the flood run) or a garden.
 */
export type Place = 'yard' | 'cellar' | 'garden'
export type Tell =
  | { k: 'lift' } | { k: 'down' } | { k: 'no' } | { k: 'deal'; i: number }
  /** Water runs for `dur` seconds into a jug (or out of one, when `f1` is lower) that goes from `f0` to `f1` full. */
  | { k: 'flow'; how: Move['k'] | 'water'; dur: number; f0: number; f1: number } | { k: 'brim' }
  | { k: 'drip'; f: number } | { k: 'rise'; left: number } | { k: 'bail' } | { k: 'nose' } | { k: 'out' }
  | { k: 'grow' } | { k: 'bloom'; stars: Stars; gnome: boolean } | { k: 'win'; stars: Stars } | { k: 'visitor' }

/** Height of the picture for each place. */
export const tallOf = (p: Place) => (p === 'yard' ? K : K + UNDER)
/** Where each jug stands and how big it is. Its height is what it holds. */
export function homesFor(caps: readonly number[]) {
  const unit = TALL / Math.max(...caps), trio = caps.length === 3, w = trio ? 64 : 80, xs = trio ? [64, 180, 296] : [106, 254]
  return caps.map((cap, i) => ({ x: xs[i], w, h: cap * unit }))
}
const G = 3000, LIFT = -15
const flowing = (k: number) => k * k * (3 - 2 * k)

interface Jug {
  cap: number; x: number; w: number; h: number
  /** Litres to be seen in it now. */
  v: number
  /** Where it is, as a shift of its lip, and how far it has turned (clockwise). Which side its lip is on. */
  dx: number; dy: number; vx: number; vy: number; ang: number; va: number; side: 1 | -1
  lean: number; vl: number; rip: number; sq: number; vs: number; pop: number
  look: P; blink: number; wet: number; oops: number; yawn: number
  bubbles: { x: number; y: number; r: number }[]
  /** Dropping in on a new board: seconds until it starts, then falling. */
  wait: number; falling: boolean
}
interface Slug { x: number; y: number; vx: number; vy: number; w: number; vol: number }
interface Job {
  how: Move['k'] | 'water'; i: number; j: number
  /** Litres that move, and what the jugs hold after it. */
  amt: number; after: readonly number[]
  t: number; lead: number; flow: number; k: number
  from: { dx: number; dy: number; ang: number } | null; to: { dx: number; dy: number }
  a0: number; b0: number; slugs: Slug[]; told: boolean; freed: boolean
}
interface Spray { x: number; y: number; vx: number; vy: number; r: number; floor: number; /** Thrown up inside a jug: it falls back on the water there, unless it got out. */ j?: Jug }
interface Grown { p: Plant; g: number }
export interface Options {
  place: Place; caps: readonly number[]
  dark?: boolean; calm?: boolean; quick?: boolean
  dice?: () => number; tell?: (e: Tell) => void; make?: (w: number, h: number) => HTMLCanvasElement
}

export class PourShow {
  /** How a tilted phone is held, -1 to 1 each way: water stays level while the phone leans. */
  tilt: P | null = null
  readonly place: Place
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice: () => number
  private readonly tell: (e: Tell) => void
  private readonly make?: Options['make']
  private dark: boolean
  private jugs: Jug[] = []
  private gone: { pose: JugPose; v: number }[] = []
  private jobs: Job[] = []
  /** What the jugs will hold when everything staged so far is over. */
  private due: readonly number[] = []
  private sel: number | null = null
  private drag: { i: number; x: number; y: number } | null = null
  private spray: Spray[] = []
  private tapX = 180
  private tapOpen = 0
  private end: { i: number; stars: Stars; gnome: boolean; go: boolean; t: number } | null = null
  private t = 0
  private idle = 2
  // The cellar.
  private nose = 8
  private lvl = 0
  private seen = 0
  private vseen = 0
  private chop = 0
  private fill = 0
  private room = { used: 0, size: 1 }
  private blobs: { t: number; f: number; over: boolean; water: number; left: number }[] = []
  private spill = 0
  private swing = 0
  private vswing = 0
  private pi: { mood: Mood | null; until: number; hop: number; up: number; ring: number; x: number; y: number; rot: number; out: boolean } = { mood: null, until: 0, hop: 0, up: 0, ring: 0, x: PI_X, y: 0, rot: 0, out: false }
  private zoom = 0
  private zoomTo = 0
  // The garden.
  private bed: Grown[] = []
  private wants = ''
  private slide = 0
  private pan = 0
  private panTo = 0
  private guests = 0
  private bg: HTMLCanvasElement | null = null
  private bgKey = ''

  constructor(o: Options) {
    this.place = o.place; this.dice = o.dice ?? Math.random; this.tell = o.tell ?? (() => {}); this.make = o.make; this.dark = !!o.dark
    this.bits = new Bits(this.dice); this.clock.calm = this.bits.calm = !!o.calm
    this.deal(o.caps, !!o.quick)
  }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.clock.calm = this.bits.calm = calm }
  private get calm() { return this.clock.calm }
  /** Everything has landed and every jug stands still with its exact amount. */
  get settled() { return this.jobs.length === 0 && this.jugs.every(j => j.dy === 0 && j.dx === 0 && j.ang === 0 && Math.abs(j.lean) < 1e-3 && j.rip === 0 && !j.falling) }
  /** For tests: what each jug shows, and all the water there is, in the jugs and in the air. */
  get shown() { return this.jugs.map(j => j.v) }
  get water() { return this.jugs.reduce((a, j) => a + j.v, 0) + this.jobs.reduce((a, q) => a + q.slugs.reduce((b, s) => b + s.vol, 0), 0) }
  get busy() { return this.jobs.length }

  // ---------- what the page says ----------

  deal(caps: readonly number[], quick = false) {
    if (!this.calm && this.jugs.length && !quick) this.gone = this.jugs.map((j, i) => ({ pose: this.pose(j, i), v: -60 - i * 40 }))
    this.jobs = []; this.end = null; this.sel = null; this.drag = null; this.due = caps.map(() => 0)
    const drops = !quick && !this.calm
    this.jugs = homesFor(caps).map((h, i) => ({ cap: caps[i], ...h, v: 0, dx: 0, dy: drops ? -330 : 0, vx: 0, vy: drops ? 420 : 0, ang: 0, va: 0, side: i === caps.length - 1 ? -1 : 1, lean: 0, vl: 0, rip: 0, sq: 0, vs: 0, pop: 0, look: { x: 0, y: 0 }, blink: 1 + this.dice() * 3, wet: 0, oops: 0, yawn: 0, bubbles: [], wait: drops ? 0.12 + i * 0.11 : 0, falling: drops }))
  }
  select(i: number | null) { if (i === this.sel) return; if (i !== null && this.jugs[i]) { this.jugs[i].vy -= 120; this.tell({ k: 'lift' }) } else if (i === null) this.tell({ k: 'down' }); this.sel = i }
  /** A finger carries jug `i`: where the finger is on the picture. */
  carry(i: number, x: number, y: number) { this.sel = i; this.drag = { i, x, y } }
  letGo() { this.drag = null }
  no(i: number) { const j = this.jugs[i]; if (!j) return; j.oops = 0.7; j.va += (this.calm ? 0 : 5) * (this.dice() < 0.5 ? 1 : -1); this.drag = null; this.tell({ k: 'no' }) }
  /** A move the rules allowed, and what the jugs hold after it. */
  play(m: Move, after: readonly number[]) {
    this.sel = null; this.drag = null
    const before = this.due; this.due = after
    const j = m.k === 'pour' ? into(m) : m.i, amt = m.k === 'fill' ? after[m.i] - before[m.i] : before[m.i] - after[m.i]
    this.add(m.k, m.i, j, amt, after)
    // Never more than two behind: the oldest is over at once.
    while (this.jobs.length > 3) this.finish()
  }
  /** Back to empty jugs. */
  clearJugs() { this.jobs = []; this.end = null; this.sel = null; this.due = this.jugs.map(() => 0); for (const j of this.jugs) { if (j.v > 0) this.splash(j.x, FLOOR, 5, 0.7); j.v = 0; j.bubbles = [] } }
  /** The board is done: jug `i` holds the amount, or -1 for a right "Can't be done". */
  win(i: number, stars: Stars, plantIt?: Plant) { if (plantIt) { const last = this.bed[this.bed.length - 1]; if (last) last.p = plantIt } this.end = { i, stars, gnome: i < 0, go: false, t: 0 } }

  /** The flood run: how the cellar stands after a move. */
  cellar(o: { used: number; size: number; water: number; nose: number }, how: 'now' | 'drip' | 'rise' | 'bail') {
    this.nose = o.nose; this.room = { used: o.used, size: o.size }
    const left = o.nose - o.water, f = clamp(o.used / o.size, 0, 1)
    if (how === 'drip') { this.blobs.push({ t: this.calm ? 0.3 : 0, f, over: o.used > o.size, water: o.water, left }); return }
    this.blobs = this.blobs.filter(b => b.over && how !== 'now')
    if (how === 'rise') this.rise(o.water, left)
    else if (how === 'bail') { this.lvl = o.water; this.chop = 3; this.feel('happy', 1.6); this.pi.up = 1; this.tell({ k: 'bail' }) }
    else { this.lvl = this.seen = o.water; this.fill = f; this.pi = { ...this.pi, ring: 0, x: PI_X, y: 0, rot: 0, out: false, mood: null }; this.zoomTo = 0 }
  }
  /** A fresh bucket for the next board. */
  bucket(size: number) { this.room = { used: 0, size }; this.fill = 0; this.blobs = []; this.vswing += 2 }
  private rise(water: number, left: number) { this.lvl = water; this.chop = Math.min(5, this.chop + 3); this.feel(left <= 2 ? 'terror' : 'scared', 0.9); this.pi.hop = this.calm ? 0 : 7; this.tell({ k: 'rise', left }); if (left <= 0) this.drown() }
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

  /** The garden: everything grown so far, then a new sprout and what it asks for. */
  garden(old: readonly Plant[], next: Plant, wants: string, quick = false) {
    this.bed = [...old.map(p => ({ p, g: 1 })), { p: next, g: 0 }]; this.wants = wants; this.slide = quick || this.calm ? 0 : 1; this.end = null
    this.guests = this.count()
  }
  /** Look over the whole garden, or back up at the jugs. */
  tour(on: boolean) { this.panTo = on ? 1 : 0 }
  private count() { return this.bed.filter(b => b.g >= 1 && b.p.stars === 3 && b.p.kind !== 'gnome').length }

  // ---------- pouring ----------

  private gap(i: number) { const n = this.jugs.length, k = i === n - 1 ? n - 2 : 0, a = this.jugs[k], b = this.jugs[k + 1] ?? a; return (a.x + a.w / 2 + b.x - b.w / 2) / 2 }
  private add(how: Job['how'], i: number, j: number, amt: number, after: readonly number[]) {
    const s = this.jugs[i], far = (amt / s.cap) * (s.h / TALL)
    this.jobs.push({ how, i, j, amt, after, t: 0, lead: how === 'fill' ? 0.1 : 0.15, flow: how === 'fill' ? 0.17 + 0.3 * far : how === 'pour' ? 0.18 + 0.3 * far : how === 'water' ? 0.5 : 0.14 + 0.22 * far, k: 0, from: null, to: { dx: 0, dy: 0 }, a0: 0, b0: 0, slugs: [], told: false, freed: false })
  }
  /** Turns a jug about its other lip without moving it. */
  private flip(j: Jug, side: 1 | -1) {
    if (j.side === side) return
    const c = Math.cos(j.ang), s = Math.sin(j.ang), wx = side * j.w
    j.dx += wx * c - wx; j.dy += wx * s; j.side = side
  }
  private begin(q: Job) {
    const s = this.jugs[q.i], d = this.jugs[q.j]
    s.falling = d.falling = false; s.wait = d.wait = 0
    q.a0 = q.how === 'fill' ? 0 : s.v; q.b0 = d.v
    if (q.how === 'fill') { q.from = { dx: this.tapX, dy: 0, ang: 0 }; return }
    if (d !== s) { d.dx = d.dy = 0 }
    const side = q.how === 'pour' ? (d.x > s.x ? 1 : -1) : q.how === 'water' ? (s.x > 220 ? -1 : 1) : q.i === this.jugs.length - 1 ? -1 : 1
    this.flip(s, side)
    const X = q.how === 'pour' ? d.x - side * (d.w / 2 - 13) : q.how === 'water' ? 220 - side * 4 : this.gap(q.i) - side * 3, Y = q.how === 'pour' ? FLOOR - d.h - 17 : q.how === 'water' ? FLOOR + 26 : FLOOR - s.h - 4
    q.to = { dx: X - (s.x + (side * s.w) / 2), dy: Math.max(Y, NOZZLE + 12) - (FLOOR - s.h) }; q.from = { dx: s.dx, dy: s.dy, ang: s.ang }
  }
  /** Where falling water at `x` lands: on the water in a jug, on the slats, or on a sprout. */
  private landing(q: Job) { if (q.how === 'empty') return FLOOR + 4; if (q.how === 'water') return BED - 12; const d = this.jugs[q.j]; return FLOOR + d.dy - (d.v / d.cap) * d.h }
  private finish() {
    const q = this.jobs.shift(); if (!q) return
    this.jugs.forEach((j, i) => { j.v = q.after[i] })
    const d = this.jugs[q.j]
    if (q.how !== 'empty' && q.how !== 'water' && q.after[q.j] === d.cap) { this.tell({ k: 'brim' }); d.vs += this.calm ? 0 : 2.4 }
    if (q.how === 'pour' || q.how === 'fill') d.pop = 1
    if (q.how === 'water') this.grow()
  }
  private run(q: Job, d: number, speed: number) {
    const s = this.jugs[q.i], e = this.jugs[q.j]
    if (!q.from) this.begin(q)
    q.t += d
    const lead = clamp(q.t / q.lead, 0, 1), k = clamp((q.t - q.lead) / q.flow, 0, 1), was = q.k, f = q.from!
    if (this.calm) { // A plain slide, with nothing in the air.
      const y = clamp(q.t / 0.2, 0, 1); if (q.how === 'fill') s.v = q.b0 + q.amt * y; else { s.v = q.a0 - q.amt * y; if (q.how === 'pour') e.v = q.b0 + q.amt * y }
      if (!q.told) { q.told = true; this.told(q, speed) } if (y >= 1) this.finish(); return
    }
    q.k = k
    const dk = flowing(k) - flowing(was)
    if (q.how === 'fill') { this.tapX = lerp(f.dx, s.x, ease(lead)); this.tapOpen = k > 0 && k < 1 ? 1 : this.tapOpen }
    else if (k < 1) {
      s.v = q.a0 - q.amt * flowing(k)
      const full = s.v / s.cap, need = tipFor(s.w, s.h, full)
      const go = ease(lead), was2 = s.ang; s.dx = lerp(f.dx, q.to.dx, go); s.ang = lerp(f.ang, s.side * need, go)
      // A tall jug over a short one comes down only as it leans, or its foot would go through the slats.
      s.dy = Math.min(lerp(f.dy, q.to.dy, go), s.h * (1 - Math.cos(s.ang)) - (q.how === 'water' ? -60 : 3) * go); s.va = (s.ang - was2) / d; s.vx = s.vy = 0
      s.lean *= 0.86
    } else if (!q.freed) { q.freed = true; s.v = q.after[q.i]; s.va = 0; s.vx = -s.side * 60; s.lean = clamp(-s.side * 0.3, -mostLean(s.w, s.h, s.v / s.cap), mostLean(s.w, s.h, s.v / s.cap)) }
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
      if (q.how === 'fill' || q.how === 'pour') {
        e.v = Math.min(e.cap, e.v + hit); e.rip = Math.min(3.6, e.rip + 0.5); e.vl += (this.dice() - 0.5) * 0.9
        if (e.bubbles.length < 9 && this.dice() < 0.5) e.bubbles.push({ x: clamp((hx - e.x) / e.w + (this.dice() - 0.5) * 0.3, -0.42, 0.42), y: (e.v / e.cap) * e.h * (0.2 + this.dice() * 0.5), r: 1.2 + this.dice() * 2 })
        if (this.dice() < 0.42) this.splash(hx, floor, 1, 0.55, e)
      } else if (this.dice() < 0.8) this.splash(hx, floor, q.how === 'water' ? 1 : 2, q.how === 'water' ? 0.6 : 0.8)
    }
    if (k >= 1 && !q.slugs.length) this.finish()
  }
  private told(q: Job, speed: number) {
    const e = this.jugs[q.j], dur = (this.calm ? 0.2 : q.flow + 0.1) / speed
    if (q.how === 'empty' || q.how === 'water') this.tell({ k: 'flow', how: q.how, dur, f0: q.a0 / e.cap, f1: (q.a0 - q.amt) / e.cap })
    else this.tell({ k: 'flow', how: q.how, dur, f0: q.b0 / e.cap, f1: (q.b0 + q.amt) / e.cap })
  }
  private lip(j: Jug): P { return { x: j.x + (j.side * j.w) / 2 + j.dx, y: FLOOR - j.h + j.dy } }
  private splash(x: number, y: number, n: number, k: number, j?: Jug) {
    if (this.calm) return
    for (let i = 0; i < n; i++) this.spray.push({ x, y: y - 2, vx: (this.dice() - 0.5) * 230 * k, vy: -(130 + this.dice() * 230) * k, r: 1.6 + this.dice() * 2.6, floor: Math.max(y + 3, FLOOR + 8), j })
    if (this.spray.length > 90) this.spray.splice(0, this.spray.length - 90)
  }

  // ---------- time ----------

  update(dt: number) {
    const w = this.jobs.length - 1, speed = w <= 0 ? 1 : w === 1 ? 2.6 : 4.5
    let left = dt
    while (left > 1e-6) { const d = Math.min(left, 1 / 120); left -= d; for (let i = 0; i < Math.ceil(speed); i++) { const q = this.jobs[0]; if (q) this.run(q, (d * speed) / Math.ceil(speed), speed) } this.jugs.forEach((j, i) => this.body(j, i, d)) }
    this.t += dt; this.clock.tick(dt); this.bits.update(dt)
    for (const p of this.spray) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt }
    this.spray = this.spray.filter(p => p.vy < 0 || p.y < (p.j && Math.abs(p.x - p.j.x - p.j.dx) < p.j.w / 2 + 4 ? FLOOR + p.j.dy - (p.j.v / p.j.cap) * p.j.h : p.floor))
    for (const g of this.gone) { g.v -= 2600 * dt; g.pose.ly += g.v * dt }
    this.gone = this.gone.filter(g => g.pose.ly > -260)
    if (this.jobs[0]?.how !== 'fill') this.tapOpen = Math.max(0, this.tapOpen - dt * 7)
    this.faces(dt)
    if (this.end) this.ending(dt)
    if (this.place === 'cellar') this.below(dt)
    if (this.place === 'garden') {
      this.slide = Math.max(0, this.slide - dt * 2.4); this.pan += (this.panTo - this.pan) * (this.calm ? 1 : 1 - Math.exp(-dt * 7))
      for (const b of this.bed) if (b.g > 0 && b.g < 1) { b.g = Math.min(1, b.g + dt / (this.calm ? 0.01 : 0.95)); if (b.g >= 1) { this.bloomed(b.p) } }
    }
  }
  private body(j: Jug, i: number, d: number) {
    if (j.falling) {
      j.wait -= d; if (j.wait > 0) return
      j.vy += 2900 * d; j.dy += j.vy * d
      if (j.dy >= 0) { j.dy = 0; j.vy = 0; j.falling = false; j.vs += 5.5; this.tell({ k: 'deal', i }); this.jugs.forEach(o => { if (o !== j && !o.falling) o.vy -= 50 }) }
      return
    }
    const q = this.jobs[0], source = !this.calm && q && q.how !== 'fill' && q.i === i && !q.freed, held = this.drag?.i === i ? this.drag : null
    const was = j.vx, turn = j.ang
    if (!source) {
      // Springs home, up a little when picked up, or after the finger that carries it.
      const up = this.sel === i ? LIFT : 0, hop = this.end?.go && this.end.i >= 0 && !this.calm && this.end.stars > 1 ? -Math.abs(Math.sin(this.end.t * 7 + i)) * (this.end.i === i ? 15 : 7) * Math.max(0, 1 - this.end.t / 1.8) : 0
      const tx = held ? held.x - j.x : 0, ty = held ? held.y + j.h * 0.4 - FLOOR : up + hop, ta = held ? clamp(j.vx * 0.0006, -0.4, 0.4) : 0, k = held ? 900 : 520, c = held ? 46 : 34
      if (this.calm) { j.dx = tx; j.dy = ty; j.ang = 0; j.vx = j.vy = j.va = 0 }
      else { j.vx += ((tx - j.dx) * k - j.vx * c) * d; j.vy += ((ty - j.dy) * k - j.vy * c) * d; j.va += ((ta - j.ang) * 420 - j.va * 27) * d; j.dx += j.vx * d; j.dy += j.vy * d; j.ang += j.va * d }
    }
    // Its water: level in the world, and late for every move of the glass.
    const most = Math.min(0.5, mostLean(j.w, j.h, j.v / j.cap) * 0.85)
    if (this.calm) { j.lean = 0; j.rip = 0 } else {
      const rest = clamp(-(this.tilt?.x ?? 0) * 0.17, -most, most)
      j.vl += ((rest - j.lean) * 210 - j.vl * 5.2) * d - (j.vx - was) * 0.011 - (j.ang - turn) * (source ? 0 : 2.6); j.lean += j.vl * d
      if (Math.abs(j.lean) > most) { j.lean = clamp(j.lean, -most, most); j.vl *= -0.3 }
      if (Math.abs(j.vl) < 0.012 && Math.abs(j.lean - rest) < 4e-4) { j.lean = rest; j.vl = 0 }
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
    j.bubbles = j.bubbles.filter(b => b.y < (j.v / j.cap) * j.h - 3)
  }
  private faces(dt: number) {
    const q = this.jobs[0]
    this.idle -= dt
    if (this.idle < 0) { this.idle = 1.4 + this.dice() * 2.4; const j = this.jugs[Math.floor(this.dice() * this.jugs.length)]; if (j) { if (this.dice() < 0.3) j.yawn = 0.9; else if (!this.calm && this.sel === null && !q) { j.vl += (this.dice() - 0.5) * 2.4; j.va += (this.dice() - 0.5) * 1.1 } } }
    this.jugs.forEach((j, i) => {
      j.blink -= dt; if (j.blink < -0.12) j.blink = 1.8 + this.dice() * 3.4
      j.wet = Math.max(0, j.wet - dt); j.oops = Math.max(0, j.oops - dt); j.yawn = Math.max(0, j.yawn - dt)
      const eye = this.sel !== null && this.sel !== i ? this.jugs[this.sel] : null
      let to: P
      if (q && q.slugs.length && q.i !== i) { const g = q.slugs[0]; to = { x: (g.x - j.x) / 90, y: (g.y - (FLOOR - j.h / 2)) / 90 } }
      else if (eye) to = { x: (eye.x + eye.dx - j.x) / 90, y: -0.6 }
      else if (this.sel === i) to = { x: Math.sin(this.t * 2.2) * 0.9, y: -0.5 }
      else if (this.drag) to = { x: (this.drag.x - j.x) / 90, y: (this.drag.y - FLOOR + j.h / 2) / 90 }
      else to = { x: Math.sin(this.t * 0.7 + i * 2.1) * 0.9, y: Math.sin(this.t * 0.43 + i) * 0.5 }
      const k = 1 - Math.exp(-dt * 12); j.look.x += (clamp(to.x, -1, 1) - j.look.x) * k; j.look.y += (clamp(to.y, -1, 1) - j.look.y) * k
      if (!j.wet && q?.how === 'fill' && q.i !== i && this.spray.some(p => Math.abs(p.x - j.x) < j.w / 2 && Math.abs(p.y - FLOOR + j.h) < 14)) j.wet = 0.4
    })
  }
  private moodOf(j: Jug, i: number): Feel {
    if (this.end?.go) return i === this.end.i ? 'won' : 'happy'
    const q = this.jobs[0]
    if (j.oops > 0) return 'oops'
    if (q && q.how !== 'fill' && q.i === i && q.k > 0 && q.k < 1) return 'pouring'
    if (q && (q.how === 'fill' || q.how === 'pour') && q.j === i && q.k > 0) return 'gulping'
    if (this.sel === i) return 'lifted'
    if (j.wet > 0) return 'wet'
    if (j.yawn > 0 && j.v < j.cap) return 'yawn'
    return j.v >= j.cap - 1e-6 ? 'full' : j.v < 1e-6 ? 'sleepy' : 'calm'
  }
  /** The best moment, as big as the board was played well. It waits for the last drop to land. */
  private ending(dt: number) {
    const e = this.end!
    if (!e.go) {
      if (this.jobs.length) return
      e.go = true; e.t = 0; this.tell({ k: 'win', stars: e.stars })
      const x = e.i < 0 ? 180 : this.jugs[e.i].x, y = e.i < 0 ? 150 : FLOOR - this.jugs[e.i].h
      if (this.place === 'garden') { if (e.i >= 0) { const v = this.jugs.map(j => j.v); v[e.i] = 0; this.add('water', e.i, e.i, this.jugs[e.i].v, v); this.due = v } else this.grow() }
      else { this.bits.ring(x, y, 0, 60, '#ffffff', 0.5); this.bits.spray('star', e.stars * 5, x, y, 6, 90, ['#ffc83d', '#fff2b8', '#c6f3ff'], 7, 0.9) }
      if (this.place === 'yard') this.bits.shout(e.gnome ? 'RIGHT!' : e.stars === 3 ? 'PERFECT!' : e.stars === 2 ? 'NICE!' : 'DONE!', 180, 108, 0, e.stars === 3 ? 44 : 32, e.stars === 3 ? '#ffc83d' : '#6fd3ff', 1.5)
    }
    e.t += dt
    // Fountains out of the slats: three for full marks, one small one otherwise.
    if (this.place === 'yard' && !this.calm && e.t < 1.25 && e.i >= 0) {
      const at = e.stars === 3 ? [18, 180, 342] : [180], power = e.stars === 3 ? 1.75 : e.stars === 2 ? 1.2 : 0.8
      for (const x of at) if (this.dice() < 0.9) this.spray.push({ x, y: FLOOR, vx: (this.dice() - 0.5) * 110, vy: -(330 + this.dice() * 120) * power, r: 2 + this.dice() * 3.4, floor: FLOOR + 8 })
      if (this.spray.length > 110) this.spray.splice(0, this.spray.length - 110)
    }
  }
  private grow() { const b = this.bed[this.bed.length - 1]; if (b && b.g === 0) { b.g = 0.001; this.tell({ k: 'grow' }) } }
  private bloomed(p: Plant) {
    this.tell({ k: 'bloom', stars: p.stars, gnome: p.kind === 'gnome' })
    const y = BED - 60
    if (p.kind === 'gnome') this.bits.shout('A GNOME!', 220, K + 62, 0, 26, '#ff6b6b', 1.2)
    else if (p.stars === 3) { this.bits.ring(220, y, 0, 46, '#fff2b8', 0.5); this.bits.spray('star', 14, 220, y, 4, 110, ['#ffc83d', '#ff8fb8', '#ffffff'], 6, 0.9) }
    const n = this.count(); if (n > this.guests) { this.guests = n; if ([2, 5, 9, 14].includes(n)) this.tell({ k: 'visitor' }) }
  }
  private below(dt: number) {
    for (const b of [...this.blobs]) {
      b.t += dt * Math.max(1, this.blobs.length)
      if (b.t < 0.3) continue
      this.blobs.splice(this.blobs.indexOf(b), 1); this.fill = b.f; this.vswing += 0.9 * (this.dice() < 0.5 ? 1 : -1)
      if (b.over) { this.spill = 0.7; this.rise(b.water, b.left) } else { this.tell({ k: 'drip', f: b.f }); this.splash2() }
    }
    this.spill = Math.max(0, this.spill - dt); this.chop *= Math.exp(-1.7 * dt)
    if (this.calm) { this.seen = this.lvl; this.chop = 0 } else { this.vseen += ((this.lvl - this.seen) * 60 - this.vseen * 9) * dt; this.seen = clamp(this.seen + this.vseen * dt, 0, this.nose + 0.4) }
    this.vswing += (-this.swing * 30 - this.vswing * 2.2) * dt; this.swing = this.calm ? 0 : clamp(this.swing + this.vswing * dt, -0.2, 0.2)
    const p = this.pi; p.hop = Math.max(0, p.hop - dt * 26); if (!p.out) p.up = Math.max(0, p.up - dt * 1.1)
    if (this.t > p.until) p.mood = null
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 6))
  }
  private splash2() { if (!this.calm) for (let i = 0; i < 4; i++) this.spray.push({ x: BUCKET.x, y: BUCKET.y, vx: (this.dice() - 0.5) * 120, vy: -60 - this.dice() * 90, r: 1.4 + this.dice() * 1.6, floor: BUCKET.y + 6 }) }

  // ---------- drawing ----------

  private pose(j: Jug, i: number): JugPose {
    return { who: i, w: j.w, h: j.h, lx: j.x + (j.side * j.w) / 2 + j.dx, ly: FLOOR - j.h + j.dy, side: j.side, tip: j.side * j.ang, f: j.v / j.cap, lean: j.lean, rip: j.rip, sq: j.sq, t: this.t, feel: this.moodOf(j, i), look: j.look, blink: j.blink < 0, glow: this.end?.go && this.end.i === i ? 1 : 0, held: this.sel === i, bubbles: j.bubbles }
  }
  /** What never moves, painted once. */
  private backdrop(px: number) {
    const key = `${this.dark}|${px}`
    if (this.bg && key === this.bgKey) return this.bg
    const low = this.place === 'garden' ? K * 2 + UNDER : tallOf(this.place), b = this.make?.(Math.ceil(W * px), Math.ceil(low * px)) ?? null, c = b?.getContext('2d')
    if (!b || !c) return null
    c.scale(px, px); if (this.place === 'garden') paintGarden(c, this.dark, low); else if (this.place === 'cellar') paintCellar(c, this.dark)
    paintRoom(c, this.dark); this.bg = b; this.bgKey = key
    return b
  }
  draw(c: Ctx, w: number, h: number) {
    const s = w / W, m = c.getTransform().a || 1, H = tallOf(this.place), bg = this.backdrop(Math.min(2, s * m))
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.scale(s, s)
    if (this.zoom > 0.002) { const z = 1 + this.zoom * 0.5; c.translate(300, K + UNDER); c.scale(z, z); c.translate(-300, -(K + UNDER)) }
    if (this.pan > 0.001) c.translate(0, -this.pan * K)
    if (bg) { // Only the part in view: the garden's is far taller than the picture.
      const k = bg.width / W, y = Math.floor(this.pan * K), high = Math.min(H + 1, Math.floor(bg.height / k) - y)
      c.drawImage(bg, 0, y * k, bg.width, high * k, 0, y, W, high)
    }
    if (this.place === 'cellar') this.drawCellar(c)
    if (this.place === 'garden') this.drawGarden(c)
    if (this.pan < 0.98) this.drawJugs(c)
    const flat: Eye = { p: (x, y, z = 0) => ({ x, y: y - z, f: 1 }), cos: 0.5 }
    for (const p of this.spray) drop(c, p.x, p.y, p.r, p.vx, p.vy)
    this.bits.draw(c, flat); this.bits.drawWords(c, flat, W, H + this.pan * K, this.pan * K)
    c.restore()
  }
  private drawJugs(c: Ctx) {
    const q = this.jobs[0], order = this.jugs.map((_, i) => i)
    // Whoever pours, or is carried, is nearest.
    const front = this.drag?.i ?? (q && q.how !== 'fill' ? q.i : this.sel); if (front !== null && front !== undefined) { order.splice(order.indexOf(front), 1); order.push(front) }
    for (const x of this.jugs.length === 3 ? [122, 238] : [180]) { ball(c, x, FLOOR + 3, 21, 5.5, '#6a3f31'); ball(c, x, FLOOR + 4, 18, 4, '#3f231d'); line(c, 2, '#a56a45', () => { for (const d of [-9, 0, 9]) { c.moveTo(x + d, FLOOR); c.lineTo(x + d, FLOOR + 7.500) } }) }
    if (this.end?.go && this.end.stars === 3 && this.place === 'yard' && this.end.i >= 0) rainbow(c, this.calm ? 1 : out(clamp(this.end.t / 0.7, 0, 1)), clamp(3.4 - this.end.t, 0, 1))
    for (const j of this.jugs) jugShadow(c, j.x + j.dx, j.w, -j.dy)
    tap(c, this.tapX, this.tapOpen, this.t)
    const pts = q ? q.slugs.map(g => ({ x: g.x, y: g.y, w: Math.max(3, g.w * Math.sqrt(260 / (260 + g.vy * 0.5))) })) : []
    if (q && pts.length && q.k < 1) { const last = q.how === 'fill' ? { x: this.tapX, y: NOZZLE - 3 } : this.lip(this.jugs[q.i]); pts.push({ ...last, w: pts[pts.length - 1].w }) }
    for (const g of this.gone) { jugBack(c, g.pose, g.pose.side === 1 ? -1 : 1); jugFront(c, g.pose) }
    for (const i of order) {
      const j = this.jugs[i], o = this.pose(j, i)
      jugBack(c, o, i === 0 ? -1 : 1)
      if (q && q.how !== 'empty' && q.how !== 'water' && q.j === i) {
        const y = this.landing(q); ribbon(c, pts.length ? [{ ...pts[0], y: Math.min(y, pts[0].y + 6) }, ...pts] : pts, this.t)
        jugFront(c, o)
        if (pts.length && pts[0].y > y - 26 && level(o)) { c.globalAlpha = 0.9; for (let n = 0; n < 5; n++) { const a = n * 1.3 + this.t * 19; ball(c, pts[0].x + Math.cos(a) * 8, y + Math.sin(a) * 2.5 - 1, 3 + Math.sin(a * 1.7), 2.4, '#fff') } c.globalAlpha = 1 }
      } else jugFront(c, o)
    }
    if (q && (q.how === 'empty' || q.how === 'water')) ribbon(c, pts, this.t)
    this.jugs.forEach((j, i) => plate(c, j.x, Math.min(76, j.w + 8), Math.round(j.v), j.cap, this.calm ? 0 : j.pop, !!this.end?.go && this.end.i === i))
  }
  private drawCellar(c: Ctx) {
    const t = this.t, y = waterY(this.seen, this.nose), p = this.pi, danger = this.seen / this.nose
    ruler(c, this.nose, this.seen + 0.1, t)
    lantern(c, this.calm ? 0 : Math.sin(t * 1.3) * 0.07, this.dark)
    // The drain comes down from the basin and ends over the bucket.
    line(c, 13, '#8a6a2a', () => { c.moveTo(BUCKET.x, K); c.lineTo(BUCKET.x, K + 17) }); line(c, 9, '#f2c14e', () => { c.moveTo(BUCKET.x - 1, K); c.lineTo(BUCKET.x - 1, K + 15) })
    if (this.seen > 0.01) flood(c, y, this.chop, t, false)
    const busy = this.jobs[0], up = busy ? this.jugs[busy.j] : this.sel !== null ? this.jugs[this.sel] : null
    const mood: Mood = p.mood ?? (danger >= 0.8 ? 'terror' : danger >= 0.45 ? 'scared' : 'ok')
    const look = this.chop > 1.6 && !p.out ? { x: -0.3, y: 1 } : up ? { x: clamp((up.x - PI_X) / 110, -1, 1), y: -1 } : { x: Math.sin(t * 0.8) * 0.8, y: Math.sin(t * 0.5) * 0.4 }
    const shiver = this.calm || danger < 0.45 ? 0 : Math.sin(t * 40) * 0.5 * danger
    cellarPi(c, { mood, look, shut: Math.sin(t * 1.1) > 0.985, t, up: p.up, hop: p.hop, x: p.x + shiver, y: GROUND - CRATE + p.y + (p.out ? Math.sin(t * 5) * 2 : 0), ring: p.ring, rot: p.rot })
    FLOATERS.forEach((f, i) => { const lift = y < GROUND - 3; c.save(); c.translate(f.x + (lift && !this.calm ? Math.sin(t * 0.6 + i * 2) * 6 : 0), lift ? y + 4 + Math.sin(t * 2.2 + i) * 1.6 : GROUND); if (lift && !this.calm) c.rotate(Math.sin(t * 1.9 + i * 1.7) * (0.1 + this.chop * 0.05)); f.go(c); c.restore() })
    bucket(c, this.fill, this.room.size - Math.round(this.fill * this.room.size), this.swing, t)
    for (const b of this.blobs) if (b.t < 0.3) { const k = b.t / 0.3; drop(c, BUCKET.x, lerp(K + 16, BUCKET.y + BUCKET.h * (1 - this.fill), k * k), 5.5, 0, 400) }
    if (this.spill > 0) { const a = Math.min(1, this.spill * 5); for (const d of [-1, 1]) { const x = BUCKET.x + d * (BUCKET.w / 2), n = 7, pts = Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return { x: x + d * (2 + Math.sqrt(k) * 9), y: lerp(BUCKET.y - 1, Math.min(GROUND, y), k), w: 9 * a * (1 - k * 0.3) } }); ribbon(c, pts, t) } }
    if (this.seen > 0.01) flood(c, y, this.chop, t, true)
    c.save(); c.globalAlpha = 0.25; c.fillStyle = '#3a1d14'; c.fillRect(0, K, W, 5); c.restore()
  }
  private drawGarden(c: Ctx) {
    const n = this.bed.length, t = this.t, last = n - 1, sl = ease(this.slide) * 62
    const spot = (i: number) => { const b = last - i; if (b < 4) return { x: 220 - b * 62 + (b ? sl : 0), y: BED }; const r = Math.floor((b - 4) / 5); return { x: 306 - ((b - 4) % 5) * 64, y: BED + ROW * (r + 1) } }
    const joy = !!this.end?.go, pour = this.jobs[0]?.how === 'water'
    if (this.guests >= 9) { c.save(); c.translate(64 + Math.sin(t * 0.3) * 6, K + 76); bird(c, t); c.restore() }
    // Far rows first, so a near flower stands in front.
    const rows = Array.from({ length: n }, (_, i) => i).sort((a, b) => spot(a).y - spot(b).y || a - b)
    for (const i of rows) {
      const at = spot(i), b = this.bed[i]; if (at.y > BED + 5 && (this.pan < 0.02 || at.y > K * 2 + UNDER)) continue
      if (at.x < -30) continue
      c.save(); c.translate(at.x, at.y); if (at.y > BED) c.scale(0.86, 0.86); if (i === last && this.slide > 0) c.scale(1 - ease(this.slide), 1 - ease(this.slide))
      plant(c, b.p, b.g, this.calm ? 0 : Math.sin(t * 1.5 + i * 1.3) * (1 + (joy ? 1.4 : 0)), { x: Math.sin(t * 0.6 + i) * 1, y: pour ? -1 : Math.sin(t * 0.37 + i) * 0.6 }, Math.sin(t * 1.3 + i * 2.7) > 0.975, joy && b.g >= 1)
      if (i === last && b.g === 0 && !this.end?.go) wish(c, this.wants, this.calm ? 0 : Math.sin(t * 2.6) * 2)
      c.restore()
    }
    const e = this.end?.go ? this.end : null
    gardener(c, { mood: e ? (e.stars === 3 ? 'happy' : 'ok') : 'ok', look: pour ? { x: -0.9, y: -0.4 } : { x: -0.6 + Math.sin(t * 0.7) * 0.4, y: this.jobs.length ? -1 : 0.2 }, shut: Math.sin(t * 1.2) > 0.985, t, up: e && e.stars === 3 ? 1 : 0, hop: e && e.stars === 3 && !this.calm ? Math.abs(Math.sin(e.t * 8)) * 9 * Math.max(0, 1 - e.t / 2) : 0 })
    if (this.guests >= 5) { c.save(); c.translate(this.calm ? 180 : 40 + ((t * 7) % 270), BED + 16); c.scale(0.9, 0.9); snail(c, t); c.restore() }
    if (this.guests >= 14) { c.save(); c.translate(270, BED + 8); c.scale(0.8, 0.8); frog(c, t); c.restore() }
    if (this.guests >= 2) { const k = this.calm ? 0 : t; c.save(); c.translate(150 + Math.sin(k * 0.9) * 92, K + 58 + Math.sin(k * 2.3) * 14); if (Math.cos(k * 0.9) > 0) c.scale(-1, 1); bee(c, k); c.restore() }
  }
  /** Fills the garden for a look at how it could be one day. */
  get plants() { return this.bed.map(b => b.p) }
}
