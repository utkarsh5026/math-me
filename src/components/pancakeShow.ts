import { ball, line, type Ctx, type Mood } from './chaserArt'
import { Bits } from './show/bits'
import { Cam } from './show/camera'
import { clamp, Clock, ease, lerp } from './show/clock'
import { box, CIRCLE, oval, poly } from './show/solids'
import { berry, drawCook, drawPancake, number, outline, plate, pour, spot, steam, strawberry, type Disc } from './pancakeArt'
import { thickOn, wideOn } from './pancakePlace'
import { flip, matches } from '../lib/pancakes'
import { seeded } from '../lib/rng'

/**
 * Pancakes on a canvas: thick, soft pancakes on a plate, with Pi the cook on
 * top. What the spatula holds up hangs over its ends, a flip throws the whole
 * lot over as one with Pi in the air above it, and the stack below takes the
 * landing. The more of the stack is in the air, the slower, higher and harder.
 *
 * The rules (`flip` in src/lib/pancakes.ts) decide every flip first and this
 * only stages it, so `stack` is always right already. A flip never waits:
 * whatever is still in the air is thrown again from where it is. `lift`
 * answers a press, `go` flips, `update` moves time on, `draw` paints a frame
 * and `tell` reports each moment, so the page can play its sound. Nothing here
 * touches the page, so pancakeShow.test.ts can play whole stacks.
 *
 * There are two pictures of it. `draw` paints the flat one, for browsers without
 * 3D and while the models load. pancakePicnic.ts paints the real one: it calls
 * `seat`, after which a flip slips off Pi's spatula one pancake at a time.
 */
export type Tell =
  | { k: 'deal'; i: number } | { k: 'slide' } | { k: 'slap' } | { k: 'throw'; load: number } | { k: 'slam'; load: number } | { k: 'plop'; load: number }
  | { k: 'home' } | { k: 'silly' } | { k: 'spent' } | { k: 'sorted'; best: boolean } | { k: 'count'; i: number } | { k: 'leap' } | { k: 'bop'; i: number } | { k: 'tuck'; i: number } | { k: 'berry'; i: number } | { k: 'cherry' } | { k: 'yum' } | { k: 'fall' } | { k: 'butter' } | { k: 'syrup' } | { k: 'done' } | { k: 'yawn' }

/** The hints, drawn on the stack. Places count from the top, and the plate comes after the last pancake. */
export interface Aids {
  /** The places with a gap under them. */
  gaps: ReadonlySet<number>
  /** Where the top pancake's neighbours are. */
  homes: ReadonlySet<number>
  /** The place to flip at. */
  ring: number | null
  /** How many, from the plate up, already match the ticket. */
  settled: number
}

export interface Options {
  stack: readonly number[]
  /** The order it must end in, top first. */
  goal: readonly number[]
  /** How many stars this finish is worth. Three get the butter. */
  stars: (flips: number) => number
  /** The fewest flips, so Pi can worry once they are used up. */
  par: number
  /** Skip the entrance: a stack you have just seen, or a How to play that loops. */
  quick?: boolean
  /** Reduced motion: short plain slides, no turning, shake, slow motion or flying bits. */
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** A canvas to keep the kitchen wall on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement
  /** Already served, for How to play with reduced motion. */
  served?: boolean
}

/** A trip through the air: from where, how long, how high, how many half turns, round which middle, and how deep the crouch before it. */
export interface Flight { t: number; dur: number; z: number; y: number; th: number; turn: number; high: number; mid: number; dip: number; quiet?: boolean; drop?: boolean; leap?: boolean; slip?: Slip }
/** A pancake slipping off Pi's spatula: its turn, where it left from, how far it has been carried up, and how wide the widest of the lot is. */
interface Slip { i: number; from: number | null; up: number; wide: number }
export interface Body {
  v: number; r: number; y: number; z: number; th: number; side: number
  /** Squash and how fast it changes; the spring in its hanging edges; the gap the spatula holds open under it. */
  s: number; sv: number; f: number; fv: number; up: number; uv: number
  /** How far from its middle it is held up, how fast it falls away from there, how far it has settled onto what's below, and how much its edges trail. */
  g: number; c: number; set: number; lag: number; fl: Flight | null
  /** How brightly it is lit up, 0 to 1. */
  lit: number
  /** How far it hangs down, by distance from its middle. */
  sag: Float64Array
}

const TAU = Math.PI * 2, TILT = Math.acos(0.13), N = 4, HALF = 2.32, STEPS = 24, REACH = 2.4
/** Where the pancakes start, how wide half the spatula is, how far it lifts, and how tall Pi is with the hat on. */
const BASE = 0.2, BLADE = 1.02, GAP = 0.27, PI = 1.3
/** Seconds between two pancakes in the roll call at the end, and how fast Pi hops: the stack dances to the same beat. */
const BEAT = 0.1, HOPS = 7
/** A lot slipping off the spatula: seconds to lift off, and one pancake's trip round to the bottom. */
const RISE = 0.13, TRIP = 0.28
/** Seconds between two of them: far enough apart that they don't fall through each other, and the biggest lot still takes just over a second. */
const gapFor = (n: number) => clamp(0.62 / n, 0.095, 0.17)
const thickness = (n: number) => (n <= 5 ? 0.5 : n === 6 ? 0.45 : n === 7 ? 0.43 : 0.377)
/** How tall the canvas should be for a width: room for the stack held up on the spatula, with Pi on it. */
export const showHeight = (w: number, n: number) => Math.round((w * (2.36 + n * thickness(n))) / (HALF * 2))
const camera = (w: number, h: number) => { const cam = new Cam(N, TILT, 11), H = (h / w) * HALF * 2; cam.fit(w, h, [[2 - HALF, 2, 0], [2 + HALF, 2, 0], [2, 4.4, -0.05], [2, 2, H - 0.62]]); return cam }
const WALL = { day: ['#d8f5ec', '#a5e0d2'], night: ['#4a2c42', '#2a1628'] }, TILES = { day: '#ffffff66', night: '#ffffff0f' }
const COUNTER = { day: ['#fff4e4', '#ffb3c7', '#e27f9d'], night: ['#8b6a7c', '#6d3f5c', '#4a2843'] }
const PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b']

export class PancakeShow {
  o: Options
  /** The truth: sizes from the top, and the flips made. */
  stack: number[]
  hist: number[] = []
  state: 'play' | 'sorted' = 'play'
  readonly clock = new Clock()
  readonly bits: Bits
  private readonly dice = seeded(11)
  T: number
  /** On Pi's spatula: a flip slips off it one at a time, instead of going over as one. */
  private slips = false
  cam: Cam
  body = new Map<number, Body>()
  private aids: Aids | null = null
  /** Where the spatula is wanted; where it is, and how far it is pulled out (0 is under the pancakes). */
  want: number | null = null
  spat = { k: 1, out: 1 }
  private lean = 0
  private leanV = 0
  private way = 1
  zoom = 1
  /** The throw in the air: how much of the stack's weight, how many still to land, the highest it gets, and who Pi stood on. */
  private toss = { load: 0, left: 0, k: 0, peak: 0, lead: 1 }
  air = 0
  /** Pi: how squashed, how high, how far round, its face, its arms, where it looks. */
  pi = { dip: 0, dv: 0, z: 0, spin: 0, mood: null as Mood | null, hold: 0, blink: 2, look: 0, lookY: 0, up: 0, fl: null as null | { t: number; dur: number; high: number; z: number; turns: number; load: number } }
  fid: { k: Mood; t: number; dur: number } | null = null
  private quiet = 0
  butter: { z: number; s: number; v: number; on: boolean; tip: number } | null = null
  run = 0
  cheer = false
  /** The party: berries on the ledges (`k` is how far each has fallen), the strawberry on the butter, the light behind it all, and the dancing. */
  berries: { j: number; q: number; a: number; k: number }[] = []
  cherry: { z: number; on: boolean } | null = null
  private glow = 0
  dance = false
  private beat = 0
  private awake = 1
  W = 1
  H = 1

  constructor(o: Options) {
    const n = o.stack.length
    this.o = o; this.stack = [...o.stack]; this.bits = new Bits(this.dice); this.T = thickness(n); this.cam = camera(100, showHeight(100, n))
    for (const v of o.stack) this.body.set(v, { v, r: this.size(v), y: 0, z: 0, th: 0, side: 0, s: 0, sv: 0, f: 1, fv: 0, up: 0, uv: 0, g: 2, c: 0, set: 1, lag: 0, fl: null, lit: 0, sag: new Float64Array(STEPS + 1) })
    this.setLook(!!o.dark, !!o.calm)
    this.settle(1); this.pi.z = this.crown()
    if (o.served) { this.state = 'sorted'; this.run = 1; this.cheer = true; this.pi.up = 1; this.dress(1); this.zoom = this.fits(this.above + 0.6) } else if (!o.quick && !o.calm) this.deal()
  }

  // ---------- small helpers ----------

  private get n() { return this.stack.length }
  /** The smallest is about two fifths as wide as the biggest. */
  size(v: number) { const n = this.o.stack.length; return this.slips ? wideOn(v, n) : 2 * (0.34 + (0.66 * v) / n) }
  private get top() { return BASE + this.n * this.T }
  /** Where a word goes: over Pi's hat. */
  private get above() { return this.top + 2.15 }
  get busy() { return this.clock.busy || this.air > 0 || this.pi.fl !== null }
  /** With reduced motion there is nothing to repaint once everything has settled. */
  get resting() { return !!this.o.calm && this.awake <= 0 }
  /** How much of the stack's weight the top k + 1 pancakes are, 0 to 1. */
  private load(k: number) { const w = (a: readonly number[]) => a.reduce((t, v) => t + this.size(v) ** 2, 0); return w(this.stack.slice(0, k + 1)) / w(this.stack) }
  private tell(e: Tell) { this.awake = 1; this.o.tell?.(e) }
  private face(m: Mood, s: number) { this.pi.mood = m; this.pi.hold = s; this.fid = null }
  private at(s: Float64Array, x: number) { const q = clamp((x / REACH) * STEPS, 0, STEPS - 0.001), i = Math.floor(q); return s[i] + (s[i + 1] - s[i]) * (q - i) }
  private thick(b: Body) { return this.T * (1 - b.s) }
  /** The top of the top pancake, where Pi stands. */
  private crown() { const b = this.body.get(this.stack[0])!; return b.fl ? this.top : b.z + this.thick(b) }
  /** How much smaller to draw everything so that this height fits. */
  private fits(z: number) { const room = (this.H / this.W) * HALF * 2 - 0.75; return clamp(room / Math.max(room, z), this.slips ? 0.56 : 0.66, 1) }

  /** The theme or the motion setting changed: carry on with the stack as it stands. */
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.wall = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.awake = 1 }
  setAids(a: Aids | null) { this.aids = a; this.awake = 1 }
  /** Pi has something to say. */
  nod() { if (this.state === 'play') { this.face('happy', 1.1); this.awake = 1 } }

  /** The 3D picture takes over, now or in the middle of a game, with its own sizes. Nothing about the rules or the stack changes. */
  seat() {
    this.slips = true; this.T = thickOn(this.o.stack.length)
    for (const b of this.body.values()) b.r = this.size(b.v)
    this.settle(1); if (!this.pi.fl) this.pi.z = this.crown()
    this.awake = 1
  }

  // ---------- what the player does ----------

  /** The spatula goes under place k (or away, with null), and what's above hangs over its ends. The top pancake alone is never lifted. */
  lift(k: number | null) {
    const to = k !== null && k > 0 ? k : null
    if (this.state !== 'play' || to === this.want) return
    if (to !== null) this.tell({ k: this.want ? 'slap' : 'slide' })
    this.want = to; this.quiet = 0; this.fid = null; this.awake = 1
  }

  /** Flips at k. The rules answer at once and the show catches up. False when it changed nothing. */
  go(k: number, undoing = false): boolean {
    if (this.state !== 'play') return false
    this.want = null; this.quiet = 0; this.fid = null
    if (k < 1) { this.silly(); return false }
    const load = this.load(k), moved = this.stack.slice(0, k + 1)
    this.stack = flip(this.stack, k)
    if (undoing) this.hist.pop(); else this.hist.push(k)
    const done = !undoing && matches(this.stack, this.o.goal)
    if (done) this.state = 'sorted'
    this.tell({ k: 'throw', load })
    this.launch(moved, k, load, undoing)
    const end = Math.max(...moved.map(v => { const f = this.body.get(v)!.fl!; return f.dur - f.t }))
    if (done) this.clock.at(end + 0.1, () => this.serve())
    else if (!undoing && this.hist.length === this.o.par) this.clock.at(end + 0.3, () => { if (this.state === 'play' && this.hist.length >= this.o.par) { this.tell({ k: 'spent' }); this.face('scared', 1.6) } })
    return true
  }

  /** One flip back. False when there is nothing to undo. */
  undo() { return this.state === 'play' && this.hist.length > 0 && this.go(this.hist[this.hist.length - 1], true) }

  // ---------- the scenes ----------

  private launch(moved: readonly number[], k: number, load: number, undoing: boolean) {
    this.toss = { load, left: moved.length, k, peak: 0, lead: moved[0] }; this.air = 1
    if (this.o.calm) { for (const v of moved) { const b = this.body.get(v)!; b.fl = { t: 0, dur: 0.09, z: b.z, y: 0, th: 0, turn: 0, high: 0, mid: 0, dip: 0 } } return }
    // A flip made while they are still falling is thrown, from wherever they are.
    if (this.slips && !moved.some(v => this.body.get(v)!.fl)) { this.slip(moved, k, undoing); return }
    // Wind up: the more there is, the longer it takes to get going, the deeper it dips and the longer it is in the air. One already in the air has no ground to push from.
    const wind = moved.some(v => this.body.get(v)!.fl) ? 0 : 0.06 + 0.07 * load
    const mid = BASE + (this.n - 1 - k + (k + 1) / 2) * this.T, big = Math.max(...moved.map(v => this.size(v)))
    const high = 0.55 + 0.5 * big + 0.35 * (1 - load), dur = (0.4 + 0.3 * load) * (undoing ? 0.72 : 1)
    moved.forEach((v, i) => {
      const b = this.body.get(v)!
      // A light lot spins once more on its way.
      b.fl = { t: -wind, dur: dur + i * 0.012, z: b.z, y: b.y, th: b.th, turn: load < 0.22 ? 3 : 1, high, mid, dip: k === this.n - 1 ? 0.06 : 0.05 + 0.2 * load }
      b.set = 0; b.fv += 6 * load; if (wind) b.sv += 5 * load
    })
    this.way = -this.way; if (load > 0.2) this.leanV += this.way * 0.5 * load
    const p = this.pi
    p.fl = { t: -wind - 0.02, dur: dur + 0.12 + 0.22 * load, high: 0.5 + 1.25 * load, z: p.z, turns: load > 0.75 ? 1 : 0, load }
    // How much room it needs. The camera only goes after Pi when the throw is a big one.
    this.toss.peak = Math.max(mid + high + Math.max((k + 1) * this.T * 0.5, big * 0.55), load > 0.4 ? this.top + p.fl.high + PI : 0)
    this.face(load > 0.45 ? 'terror' : 'happy', p.fl.dur + wind)
  }

  /** Up on Pi's spatula, and off it one at a time, the top one first. The first to go lands lowest, which is why the order turns round. */
  private slip(moved: readonly number[], k: number, undoing: boolean) {
    const bodies = moved.map(v => this.body.get(v)!), n = moved.length, wide = Math.max(...bodies.map(b => b.r)), low = Math.min(...bodies.map(b => b.z)), quick = undoing ? 0.75 : 1
    this.toss.peak = low + (n + 2) * this.T + 0.9
    bodies.forEach((b, i) => { b.fl = { t: -(RISE + i * gapFor(n)) * quick, dur: TRIP * quick, z: b.z, y: 0, th: 0, turn: 1, high: 0, mid: 0, dip: 0, slip: { i, from: null, up: 0, wide } }; b.set = 0; b.fv += 4 * this.toss.load })
    if (k) this.face('happy', 0.9)
  }

  /** Only the top one: it flops over where it is, and Pi doesn't know why either. */
  private silly() {
    const b = this.body.get(this.stack[0])!
    this.tell({ k: 'silly' }); this.face('brave', 1.2)
    if (this.o.calm || b.fl) return
    b.fl = { t: 0, dur: 0.42, z: b.z, y: 0, th: b.th, turn: 1, high: 0.55 + b.r * 0.3, mid: b.z + this.T / 2, dip: 0, quiet: true }; b.set = 0
    this.air = 1; this.toss = { load: 0.05, left: 0, k: 0, peak: 0, lead: b.v }
    this.pi.fl = { t: 0, dur: 0.55, high: 0.5, z: this.pi.z, turns: 0, load: 0.03 }
    this.clock.at(0.42, () => { b.fv += 9; this.leanV += 0.5 * this.way }); this.clock.at(0.58, () => { this.pi.up = 0.45 }); this.clock.at(1.15, () => { if (!this.cheer) this.pi.up = 0 })
  }

  /** A new stack: they drop onto the plate one by one, and Pi last. */
  private deal() {
    const n = this.n
    this.stack.forEach((v, i) => { const b = this.body.get(v)!, j = n - 1 - i; b.z = 9; b.set = 0; b.fl = { t: -0.12 - j * 0.075, dur: 0.24, z: 5.6 + this.T * j, y: 0, th: 0, turn: 0, high: 0, mid: 0, dip: 0, drop: true } })
    this.air = 1; this.toss = { load: 0.2, left: 0, k: 0, peak: 0, lead: this.stack[0] }
    this.pi.z = 9; this.pi.fl = { t: -0.25 - n * 0.075, dur: 0.4, high: 0, z: 7, turns: 0, load: 0.4 }; this.face('happy', 0.9 + n * 0.075)
  }

  /**
   * The stack is right, so breakfast is a party. First every pancake answers in
   * turn from the plate up, so you see the order you made. At par the whole
   * stack then leaps and lands in that order, the butter falls slowly, berries
   * drop into the syrup, everybody dances, and one strawberry goes on the very
   * top. Over par it is the roll call, syrup and a short dance.
   */
  private serve() {
    const best = this.o.stars(this.hist.length) >= 3, { clock, n } = this, high = this.above
    this.tell({ k: 'sorted', best }); this.pi.up = 1; this.cheer = true; this.face('happy', 99)
    const yum = (s: number) => { if (!best) this.tell({ k: 'yum' }); this.bits.shout(best ? 'PERFECT!' : 'Yum!', 2, 2, high, best ? 34 : 28, '#ffc83d', s) }
    if (this.o.calm) { this.run = 1; if (best) this.dress(1); this.tell({ k: 'syrup' }); yum(1.6); clock.at(1.6, () => this.tell({ k: 'done' })); return }

    for (let i = 0; i < n; i++) clock.at(0.1 + i * BEAT, () => this.answer(n - 1 - i, i))
    const called = 0.25 + n * BEAT
    const flow = (at: number) => { clock.at(at, () => { this.tell({ k: 'syrup' }); this.dance = true }); clock.act(at, 1.15, k => { this.run = 1 - (1 - k) ** 1.7 }) }
    const end = (at: number) => clock.at(at, () => { this.dance = false; this.tell({ k: 'done' }) })
    if (!best) { clock.at(called, () => yum(1.3)); flow(called); end(called + 1.9); return }

    clock.at(called, () => this.leap())
    // The butter is already on its way while the last ones land.
    const drop = called + 1.05, b = { z: 3.4, s: 0, v: 0, on: false, tip: 0.6 }
    clock.at(drop, () => { this.butter = b; this.tell({ k: 'fall' }) })
    clock.act(drop, 0.95, k => { b.z = 3.4 * (1 - k * k); b.tip = 0.6 * (1 - k) }); clock.act(drop, 0.5, k => { this.glow = k })
    clock.at(drop + 0.95, () => {
      b.z = 0; b.on = true; b.v = -6; b.tip = 0; this.tell({ k: 'butter' }); clock.freeze(0.085); clock.jolt(0.35); this.pi.dv += 6
      this.stack.forEach((v, i) => { this.body.get(v)!.sv += 7 * 0.8 ** i }); this.body.get(this.stack[0])!.fv += 14
      this.bits.spray('star', 14, 2, 2, this.top + 0.2, 2, ['#ffc83d', '#fff2b8', '#ffffff'], 0.12, 0.9); this.bits.spray('paper', 34, 2, 2, this.top + 0.3, 2.9, PAPER, 0.12, 1.7)
      yum(1.6)
    })
    const sweet = drop + 1.1
    flow(sweet)
    this.ledges().forEach((l, i) => {
      const o = { ...l, k: 0 }, at = sweet + 0.35 + i * 0.13
      clock.at(at, () => this.berries.push(o)); clock.act(at, 0.3, k => { o.k = k })
      clock.at(at + 0.3, () => { this.tell({ k: 'berry', i }); const q = this.body.get(this.stack[o.j])!; q.sv += 2.5; q.fv += 5 })
    })
    const last = sweet + 1.55, c = { z: 3, on: false }
    clock.at(last, () => { this.cherry = c }); clock.act(last, 0.42, k => { c.z = 3 * (1 - k * k) })
    clock.at(last + 0.42, () => {
      c.z = 0; c.on = true; b.v -= 5; this.pi.dv += 5; this.tell({ k: 'cherry' }); clock.jolt(0.25)
      this.stack.forEach((v, i) => { this.body.get(v)!.sv += 5 * 0.85 ** i })
      // Two poppers, one from each side of the plate, and a ring of stars at the top.
      for (const x of [0, 4]) this.bits.spray('paper', 30, x, 2.4, 0.9, 3.2, PAPER, 0.13, 1.9)
      this.bits.spray('star', 16, 2, 2, this.top + PI + 0.3, 2.2, ['#ffc83d', '#ff8fb8', '#ffffff'], 0.13, 1); this.bits.ring(2, 2, BASE + 0.02, 2.4, '#ffc83d', 0.5)
    })
    end(last + 1.75)
  }

  /** Everything that goes on top, already there: for reduced motion and How to play's still. */
  private dress(glow: number) {
    this.butter = { z: 0, s: 0, v: 0, on: true, tip: 0 }; this.cherry = { z: 0, on: true }; this.glow = glow
    this.berries = this.ledges().map(l => ({ ...l, k: 1 }))
  }

  /** The roll call: place j gives a hop, with everything on it, and lights up. */
  private answer(j: number, i: number) {
    const b = this.body.get(this.stack[j])!
    b.uv += 4.2; b.sv -= 3; b.fv += 6; b.lit = 1; this.tell({ k: 'count', i })
    if (j === 0) { this.pi.dv += 4; this.bits.spray('star', 8, 2, 2, this.top + 0.1, 1.5, ['#ffc83d', '#ffffff'], 0.1, 0.6) }
  }

  /** The whole stack jumps for joy. It opens up like an accordion, still in its order, and lands from the plate up, with Pi last. */
  private leap() {
    const n = this.n
    this.tell({ k: 'leap' }); this.air = 1; this.clock.jolt(0.3)
    this.toss = { load: 0.6, left: 0, k: 0, peak: this.top + 2 + PI, lead: this.stack[0] }
    this.stack.forEach((v, j) => {
      const b = this.body.get(v)!, up = (n - j) / n
      b.fl = { t: -0.14, dur: 0.56 + 0.52 * up, z: b.z, y: 0, th: 0, turn: 0, high: 0.25 + 1.4 * up, mid: 0, dip: 0.12 * up, leap: true }; b.set = 0; b.sv += 4; b.fv += 9
    })
    this.pi.fl = { t: -0.14, dur: 1.26, high: 2.1, z: this.pi.z, turns: 2, load: 0.35 }
    this.bits.spray('puff', 9, 2, 2.4, BASE + 0.05, 1.6, ['#ffffffb0'], 0.2, 0.5, 1.6)
  }

  /** Where a berry can sit: on the edge of a pancake that sticks out from under all those above it, left and right in turn. */
  private ledges() {
    const out: { j: number; q: number; a: number }[] = []
    let wide = 0
    this.stack.forEach((v, j) => {
      const r = this.size(v), room = r - wide
      if (j && room > 0.1) for (const side of out.length % 4 ? [1, -1] : [-1, 1]) out.push({ j, q: (wide + room * 0.45) / r, a: Math.PI / 2 + side * (0.8 + 0.22 * (j % 2)) })
      wide = Math.max(wide, r)
    })
    return out.reverse().slice(0, 10)
  }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    for (let left = d; left > 0; left -= 0.01) this.step(Math.min(left, 0.01))
    this.bits.update(d); this.live(dt)
    // Words are the last thing to go, a second or so after the last scene.
    this.awake = this.busy ? 1.7 : this.awake - dt
  }

  /** Each pancake's edges hang down from where it stops being held up, and it takes the shape of what it lies on. `q` is how much of the way there it gets. */
  private settle(q: number) {
    const lift = this.want ?? -1, L = lift > 0 ? this.load(lift) : 0
    let below: Body | null = null, z = BASE
    for (let j = this.n - 1; j >= 0; j--) {
      const b = this.body.get(this.stack[j])!, on = j === lift
      b.g = lerp(b.g, on ? BLADE : Math.min(b.r, below ? below.r : 2.2), q); b.c = lerp(b.c, j <= lift ? 0.19 + 0.24 * L : 0.17, q); b.set = Math.min(1, b.set + (b.fl ? 0 : q * 0.8))
      if (!b.fl) {
        const under = below && !on && !below.fl ? below.sag : null, edge = under ? this.at(under, b.g) : 0, slope = under ? (edge - this.at(under, Math.max(0, b.g - 0.1))) / 0.1 : 0
        for (let m = 0; m <= STEPS; m++) {
          const x = (m / STEPS) * REACH, o = x - b.g
          b.sag[m] = Math.min(0.62, b.set * (under ? (o <= 0 ? this.at(under, x) : edge + slope * o) : 0) + (o > 0 ? b.c * o * o * Math.max(0, b.f) : 0)) + (b.f - 1) * 0.02 * x * x
        }
        b.z = z + b.up
      }
      z = b.fl ? z + this.T : b.z + this.thick(b); below = b
    }
  }

  private step(d: number) {
    const { stack } = this, calm = !!this.o.calm, lift = this.want ?? -1, goal: number[] = []
    // Where each one is going: on top of what lies under it.
    let z = BASE
    for (let j = this.n - 1; j >= 0; j--) { goal[j] = z; const b = this.body.get(stack[j])!; z += b.fl ? this.T : this.thick(b) + b.up }
    this.air = 0
    stack.forEach((v, j) => {
      const b = this.body.get(v)!
      // Soft: slow to give, slow to come back, and it drags its neighbours along.
      const near = ((this.body.get(stack[j - 1])?.s ?? b.s) + (this.body.get(stack[j + 1])?.s ?? 0)) / 2 - b.s, up = j === lift ? GAP : 0
      b.sv += (-b.s * 300 + near * 260 - b.sv * 12) * d; b.s = calm ? 0 : clamp(b.s + b.sv * d, -0.32, 0.4)
      b.fv += ((1 - b.f) * 210 - b.fv * 7.5) * d; b.f = calm ? 1 : b.f + b.fv * d
      b.lit = Math.max(0, b.lit - d * 2.6)
      b.uv += ((up - b.up) * 520 - b.uv * 30) * d; b.up = calm ? up : Math.max(-0.02, b.up + b.uv * d)
      if (b.fl) { this.air++; this.fly(b, b.fl, j, goal[j], d) }
    })
    this.settle(calm ? 1 : Math.min(1, d * 24))
    // The stack sways like something soft on a plate, more the taller it is. It never falls.
    this.leanV += (-this.lean * 70 - this.leanV * 3.4) * d; this.lean = calm ? 0 : clamp(this.lean + this.leanV * d, -0.09, 0.09)
    const p = this.pi, b = this.butter
    p.dv += (-p.dip * 190 - p.dv * 13) * d; p.dip = calm ? 0 : clamp(p.dip + p.dv * d, -0.5, 0.75)
    if (b?.on) { b.v += (-b.s * 400 - b.v * 12) * d; b.s = clamp(b.s + b.v * d, -0.5, 0.4) }
    this.ride(d)
  }

  /** One pancake in the air. The lot turns as one: each goes round the middle of what was lifted, the old top one towards you and down. */
  private fly(b: Body, f: Flight, j: number, goal: number, d: number) {
    if (f.slip) { this.slide(b, f, f.slip, j, goal, d); return }
    f.t += d
    if (f.t < 0) { b.z = f.drop ? 9 : f.z - f.dip * Math.sin(clamp(1 + f.t / 0.12, 0, 1) * Math.PI * 0.5); return }
    const k = clamp(f.t / f.dur, 0, 1), a = f.turn ? ease(k ** 0.92) : 0, half = f.turn ? (1 - Math.cos(a * Math.PI)) / 2 : k * k, speed = f.turn ? Math.sin(a * Math.PI) : 0
    b.z = lerp(f.z - f.dip * (1 - k), goal, half) + f.high * 4 * k * (1 - k); b.th = lerp(f.th, f.turn * Math.PI, a)
    b.y = lerp(f.y, 0, k) + speed * (f.z - f.mid + 0.3 * b.r)
    if (f.leap) b.fv += Math.cos(k * TAU * 2) * 40 * d
    b.lag = 0.3 * speed * (f.turn > 1 ? 0.5 : 1) * (0.5 + b.r / 4)
    for (let m = 0; m <= STEPS; m++) { const x = (m / STEPS) * REACH; b.sag[m] = (0.02 + 0.05 * (1 - k)) * x * x * Math.max(0.2, b.f) }
    if (k >= 1) this.land(b, f, j)
  }

  /** One pancake's turn to slip off: carried up with the rest until then, then over the front edge, turning, and in underneath. */
  private slide(b: Body, f: Flight, s: Slip, j: number, goal: number, d: number) {
    f.t += d
    if (f.t < 0) {
      // Held up just high enough for what has gone in underneath.
      const landed = this.toss.k + 1 - this.toss.left
      s.up += (0.5 + this.T * (landed + 1.1) - s.up) * Math.min(1, d * 13); b.z = f.z + s.up
      for (let m = 0; m <= STEPS; m++) { const x = (m / STEPS) * REACH; b.sag[m] = Math.max(0, x - BLADE) ** 2 * 0.2 * b.f }
      return
    }
    s.from ??= b.z
    const k = clamp(f.t / f.dur, 0, 1), a = ease(k) * Math.PI
    b.th = a; b.y = Math.sin(a) * (s.wide * 0.98 + 0.25); b.z = lerp(s.from, goal, (1 - Math.cos(a)) / 2) + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.21 * b.r; b.lag = 0.34 * Math.sin(a) * (0.5 + b.r / 4)
    for (let m = 0; m <= STEPS; m++) { const x = (m / STEPS) * REACH; b.sag[m] = 0.05 * x * x * (1 - k * 0.6) }
    if (k >= 1) { this.land(b, f, j); this.tell({ k: 'tuck', i: s.i }) }
  }

  private land(b: Body, f: Flight, j: number) {
    const heavy = (b.r / 2) ** 2, last = !f.drop && !f.quiet && --this.toss.left === 0, { load, k } = this.toss, one = b.v === this.n
    b.fl = null; b.th = b.y = b.lag = 0; b.side += f.turn
    if (this.o.calm) { if (last) this.tell({ k: 'slam', load }); return }
    if (f.leap) { b.sv += 6; b.fv += 10; this.leanV += this.way * 0.2; this.way = -this.way; for (let m = j + 1; m < this.n; m++) this.body.get(this.stack[m])!.sv += 3 * 0.7 ** (m - j); this.tell({ k: 'bop', i: this.n - 1 - j }); return }
    if (f.quiet) { b.sv += 5; b.fv += 10; return }
    const hit = 3 + (f.drop ? 4 : 9) * heavy
    b.sv += hit * 1.1; b.fv += 8 + 9 * heavy
    for (let m = j + 1; m < this.n; m++) { const q = this.body.get(this.stack[m])!; if (q.fl) break; q.sv += hit * 0.78 ** (m - j); q.fv += hit * 0.5 * 0.7 ** (m - j) }
    this.leanV += this.way * (0.15 + 0.5 * heavy) * (j < this.n / 2 ? 1 : 0.4); this.way = -this.way
    if (f.drop) { this.tell({ k: 'deal', i: this.n - 1 - j }); return }
    // The biggest one is down on the plate: it settles deep, and the plate feels it.
    if (one && j === this.n - 1) { this.tell({ k: 'home' }); b.sv += 7; this.bits.ring(2, 2, BASE + 0.02, 2.4, '#ffffff', 0.45); this.clock.jolt(0.4) }
    if (!last) return
    this.tell({ k: 'slam', load }); this.clock.jolt(0.15 + 0.6 * load); if (load > 0.4) this.clock.freeze(0.03 + 0.05 * load)
    this.stack.forEach((v, i) => { const q = this.body.get(v)!; q.sv += 9 * load * 0.86 ** i; q.fv += 12 * load })
    this.bits.spray('puff', Math.round(3 + 9 * load), 2, 2.6, BASE + (this.n - 1 - k) * this.T + 0.1, 0.8 + 1.8 * load, ['#ffffffb0'], 0.16 + 0.08 * load, 0.5, 1.6)
  }

  /** Pi's own trip: thrown off the top, over once with a really big lot, and the last thing to land. */
  private ride(d: number) {
    const p = this.pi, f = p.fl
    if (!f || this.o.calm) { p.fl = null; p.z = this.crown(); p.spin = 0; return }
    f.t += d
    if (f.t < 0) { const b = this.body.get(this.toss.lead)!; if (f.z > 6) p.z = 9; else p.z = f.z = b.z + this.thick(b); return }
    const k = clamp(f.t / f.dur, 0, 1)
    p.z = lerp(f.z, this.crown(), f.high ? k : k * k) + f.high * 4 * k * (1 - k); p.spin = f.turns * TAU * ease(k); p.up = 1
    if (k < 1) return
    const w = 3 + 7 * f.load
    p.fl = null; p.spin = 0; p.up = this.cheer ? 1 : 0; p.dv += 5 + 4 * f.load; this.leanV += this.way * 0.4
    this.stack.forEach((v, i) => { const q = this.body.get(v)!; if (!q.fl) { q.sv += w * 0.75 ** i; q.fv += w * 0.8 ** i } })
    this.tell({ k: 'plop', load: f.load }); if (!this.cheer) this.face('squished', 0.2)
  }

  /** Blinks, glances, the camera's step back, the spatula, and what Pi gets up to while you think. */
  private live(d: number) {
    const p = this.pi, calm = !!this.o.calm, rest = !this.busy && this.state === 'play' && this.want === null
    p.blink -= d; if (p.blink < -0.12) p.blink = 1.6 + this.dice() * 2.8
    if (p.mood && (p.hold -= d) <= 0) p.mood = null
    this.quiet = rest ? this.quiet + d : 0
    if (rest && !calm && !this.fid && this.quiet > 2.8) {
      const r = this.dice(), k: Mood = this.quiet > 12 && r < 0.5 ? 'sleepy' : r < 0.45 ? 'drool' : r < 0.75 ? 'happy' : 'brave'
      this.fid = { k, t: 0, dur: k === 'sleepy' ? 2 : 1.3 }; if (k === 'sleepy') this.tell({ k: 'yawn' })
    }
    if (this.fid) { this.fid.t += d; if (this.fid.t > this.fid.dur || !rest) { this.fid = null; this.quiet = Math.min(this.quiet, 1 - this.dice()) } }
    // The stack dances: a squash and a sway each time Pi's feet come down.
    const beat = Math.floor((this.clock.t * HOPS) / Math.PI)
    if (beat !== this.beat) { this.beat = beat; if (this.dance && !calm) { this.leanV = (beat % 2 ? 1 : -1) * 0.42; this.stack.forEach((v, i) => { const b = this.body.get(v)!; b.sv += 2.6 * 0.9 ** i; b.fv += 3 }) } }
    // Eyes on the spatula, or down at the stack, or on whatever is interesting.
    const q = calm ? 1 : Math.min(1, d * 12)
    p.look += ((this.want ? 0.35 : calm ? 0 : Math.sin(this.clock.t * 0.7) * 0.7) - p.look) * q; p.lookY += ((this.want ? clamp((this.want / this.n) * 1.4, 0.2, 1) : 0.5) - p.lookY) * q
    // The camera steps back when a throw or the ending needs the room.
    const to = this.fits(this.cheer ? Math.max(this.above + 0.6, this.air > 0 ? this.toss.peak : 0) : this.air > 0 ? this.toss.peak : 0)
    this.zoom += (to - this.zoom) * (calm ? 1 : Math.min(1, d * (to < this.zoom ? 9 : 5)))
    const s = this.spat, k = this.want
    if (k === null) s.out = calm ? 1 : Math.min(1, s.out + d * 9)
    else if (s.k !== k && s.out < 1 && !calm) { s.out = Math.min(1, s.out + d * 18); if (s.out >= 1) s.k = k } else { s.k = k; s.out = calm ? 0 : Math.max(0, s.out - d * 11) }
  }

  // ---------- where things are ----------

  /** The place under a point of the canvas, by the stack at rest so it never moves under a finger, or null when it is off the stack. */
  rowAt(px: number, py: number): number | null {
    const side = Math.abs(px - this.W / 2) / (this.W / (HALF * 2))
    for (let j = this.n - 1, z = BASE; j >= 0; j--, z += this.T) {
      const r = this.size(this.stack[j]), y = (r + 1.4) / 2, lo = this.cam.px([0, y, z]).y, hi = this.cam.px([0, y, z + this.T]).y
      if (py <= lo + (j === this.n - 1 ? 14 : 0) && py > hi - (j === 0 ? 14 : 0)) return side <= Math.max(r + 0.3, 1.2) ? j : null
    }
    return null
  }

  // ---------- painting ----------

  /** Fits the scene to a canvas. `draw` calls it too. */
  frame(w: number, h: number) { if (this.W !== w || this.H !== h) { this.W = w; this.H = h; this.cam = camera(w, h); this.wall = null; if (this.o.served) this.zoom = this.fits(this.above + 0.6) } }

  disc(b: Body, j: number): Disc {
    const f = b.fl?.leap ? b.fl : null, k = f ? clamp(f.t / f.dur, 0, 1) : 0, swing = Math.sin(k * Math.PI)
    // In the leap they snake from side to side and tip as they go.
    const x = swing * 0.17 * Math.sin(k * TAU + j * 0.8), tip = swing * 0.13 * Math.cos(k * TAU + j * 0.8)
    const h = b.z - BASE, tall = h / 3.7, over = j ? this.body.get(this.stack[j - 1])! : null
    return { x: x + this.lean * h * tall * 1.6, y: b.y, z: b.z + this.thick(b) / 2, r: b.r * (1 + b.s * 0.3), t: this.thick(b), th: b.th, roll: b.fl ? tip : -this.lean * tall * 1.3, sag: x => this.at(b.sag, x), lag: b.lag, side: b.side, v: b.v, shade: !b.fl && !!over && !over.fl && over.r > b.r }
  }

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    this.backdrop(c)
    if (this.glow > 0) this.rays(c)
    const q = this.clock.shake ** 2, T = this.clock.t * 60, { cam } = this, foot = cam.px([0, 0, 0]).y
    c.translate(w / 2 + Math.sin(T * 1.7) * q * w * 0.02, foot + Math.cos(T * 2.3) * q * w * 0.03); c.scale(this.zoom, this.zoom); c.translate(-w / 2, -foot)
    this.counter(c); oval(c, cam, 0, 0.2, 0.005, 2.35, '#2a103026'); plate(c, cam, 0, BASE, 0)
    // From the back to the front: what is nearer to you, or higher up, covers the rest. A shadow lies on what is below it.
    const rows = this.stack.map((v, j) => { const b = this.body.get(v)!; return { b, d: this.disc(b, j) } }), jobs = rows.map((o, j) => ({ y: o.d.y + o.d.z * 0.13 + (o.b.fl ? 0.02 : 0), go: () => this.pancake(c, o.b, o.d, j && !rows[j - 1].b.fl ? rows[j - 1].d : null, j) }))
    rows.forEach(({ b }, j) => { const u = rows[j + 1]; if (!u?.b.fl) jobs.push({ y: u ? u.d.z * 0.13 + 1e-4 : -9, go: () => this.shade(c, b, u?.b ?? null) }) })
    jobs.sort((a, b) => a.y - b.y).forEach(j => j.go())
    if (this.hinting) this.hints(c, rows.map(o => o.d), this.hinting)
    if (this.run > 0) this.syrup(c, rows.map(o => o.d))
    this.berries.forEach((o, i) => { const d = this.disc(this.body.get(this.stack[o.j])!, o.j), p = spot(cam, d, Math.cos(o.a) * o.q, Math.sin(o.a) * o.q, 1); berry(c, p.x, p.y - p.f * (0.07 + 3.4 * (1 - o.k ** 2)), p.f * 0.125, i % 3 === 1) })
    this.drawPi(c)
    if (this.butter) this.drawButter(c, this.butter)
    if (!this.busy && this.state === 'play' && !this.o.calm) this.wisps(c)
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h, foot - foot / this.zoom)
    c.restore()
  }

  private shade(c: Ctx, b: Body, under: Body | null) {
    const z = under ? under.z + this.thick(under) : BASE, high = Math.max(0, b.z - z)
    if (high > 3) return
    c.globalAlpha = 0.24 * (1 - high / 3); oval(c, this.cam, 0.05, 0.06, z + 0.005, Math.min(b.r * (1 - high * 0.12), under ? under.r : 2.1), '#5a2a08'); c.globalAlpha = 1
  }

  private pancake(c: Ctx, b: Body, d: Disc, above: Disc | null, j: number) {
    const { cam } = this
    if (this.spat.k === j && this.spat.out < 1 && !b.fl) this.spatula(c, b.z)
    drawPancake(c, cam, d)
    if (b.lit > 0) { c.globalAlpha = Math.min(1, b.lit * 1.6); outline(c, cam, d, '#ffffff', false); c.globalAlpha = 1 }
    // The hints' rings go on before the pancakes above, so those cover their backs.
    const a = this.hinting, dark = !!this.o.dark
    if (a?.homes.has(j)) outline(c, cam, d, dark ? '#3fd9a6' : '#138a66', true)
    if (a?.ring === j) { c.globalAlpha = this.o.calm ? 1 : 0.75 + 0.25 * Math.sin(this.clock.t * 4); outline(c, cam, d, dark ? '#b3a3ff' : '#7b61ff', false); c.globalAlpha = 1 }
    if (Math.abs(Math.cos(b.th)) > 0.5) { number(c, cam, d, above); return }
    // Halfway over you see its round face, so the number is there too.
    const h = Math.sin(d.th) > 0 ? 1 : -1, m = spot(cam, d, 0, 0, h), px = Math.min(Math.abs(spot(cam, d, 0, 0.3, h).y - m.y) * 1.9, d.r * m.f * 0.75)
    if (px < 6) return
    c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fbe6b4'; c.fillText(`${d.v}`, m.x, m.y)
  }

  private spatula(c: Ctx, top: number) {
    const { cam } = this, x = this.spat.out * 4.2, z = top - 0.05, p = (a: number, b: number, h: number) => cam.px([a + x, b, h])
    box(c, cam, 2 - 1.12 + x, 1.9, 2 + 1.12 + x, 4.05, z - 0.07, z, { top: '#a897ff', front: '#4a2fc4', side: '#5a41d8' }, 0.03)
    const a = p(1.0, 2.02, z - 0.03), b = p(1.75, 2.1, z + 0.05), e = p(4.2, 2.3, z + 0.12)
    line(c, a.f * 0.1, '#4a2fc4', () => { c.moveTo(a.x, a.y); c.quadraticCurveTo(b.x, a.y, b.x, b.y) }); line(c, a.f * 0.17, '#4a2fc4', () => { c.moveTo(b.x, b.y + 2); c.lineTo(e.x, e.y + 2) }); line(c, a.f * 0.13, '#7b61ff', () => { c.moveTo(b.x, b.y); c.lineTo(e.x, e.y) })
  }

  /** The hints wait until everything lies still. */
  get hinting() { return !this.busy && this.state === 'play' ? this.aids : null }
  /** The crosses, the plate's ring and the ticket's ticks, on the stack itself. */
  hints(c: Ctx, rows: readonly Disc[], a: Aids) {
    const { cam } = this, f = cam.px([0, 0, 0]).f
    if (a.homes.has(this.n)) { poly(c, CIRCLE.map(([x, y]) => cam.px([x * 2.24, y * 2.24, BASE - 0.02]))); c.strokeStyle = '#138a66'; c.lineWidth = f * 0.055; c.setLineDash([f * 0.01, f * 0.1]); c.stroke(); c.setLineDash([]) }
    rows.forEach((d, j) => {
      if (a.gaps.has(j)) {
        // A cross in the seam under it, at its right end.
        const p = spot(cam, d, Math.min(1, 1.9 / d.r), 0.3, -1), x = Math.min(p.x + f * (d.r < 1.8 ? 0.2 : 0), this.W - f * 0.2), r = f * 0.09
        for (const [w, col] of [[0.13, '#ffffff'], [0.065, '#e0244f']] as const) line(c, f * w, col, () => { c.moveTo(x - r, p.y - r); c.lineTo(x + r, p.y + r); c.moveTo(x + r, p.y - r); c.lineTo(x - r, p.y + r) })
      }
      if (j >= this.n - a.settled) {
        const p = spot(cam, d, -0.82, 0.57, 0), r = f * 0.13
        ball(c, p.x, p.y, r * 1.25, r * 1.25, '#ffffff'); ball(c, p.x, p.y, r, r, '#138a66'); line(c, r * 0.36, '#ffffff', () => { c.moveTo(p.x - r * 0.45, p.y); c.lineTo(p.x - r * 0.1, p.y + r * 0.4); c.lineTo(p.x + r * 0.5, p.y - r * 0.4) })
      }
    })
  }

  /** It spreads on the top one, and each drip runs over the edge, down the side, along the ledge and over the next. */
  private syrup(c: Ctx, rows: readonly Disc[]) {
    const { cam } = this, top = rows[0], k = this.run, f = cam.px([0, 0, 0]).f
    poly(c, CIRCLE.map(([a, b], i) => { const r = (0.78 + 0.07 * Math.sin((i / CIRCLE.length) * TAU * 5 + 1)) * Math.min(1, k * 3); return spot(cam, top, a * r, b * r, 1.06) })); c.fillStyle = '#8a3d12'; c.fill()
    for (const [u, long, wide, late] of [[-0.8, 0.5, 0.11, 0.1], [-0.42, 0.86, 0.14, 0], [0.5, 0.95, 0.13, 0.04], [0.86, 0.62, 0.1, 0.14]] as const) {
      const X = u * top.r, pts: { x: number; y: number }[] = [spot(cam, top, u, 0.3, 1.05)]
      for (const d of rows) { if (Math.abs(X) > d.r) break; const w = Math.sqrt(1 - (X / d.r) ** 2); pts.push(spot(cam, d, X / d.r, w * 0.97, 1), spot(cam, d, X / d.r, w, 0.3), spot(cam, d, X / d.r, w, -0.8)) }
      const whole = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0)
      pour(c, pts, whole * long * clamp((k - late) / (1 - late), 0, 1), f * wide)
    }
  }

  /** How high Pi hops while it cheers. */
  private get hop() { return this.cheer && !this.o.calm ? Math.abs(Math.sin(this.clock.t * HOPS)) * 0.12 : 0 }
  private drawButter(c: Ctx, b: NonNullable<typeof this.butter>) {
    // It lands on Pi's hat, which is on the very top.
    const z = this.pi.z + this.hop + PI - 0.06 + b.z, r = 0.3 * (1 - b.s * 0.5), t = 0.24 * (1 + b.s), p = this.cam.px([this.lean * ((this.top - BASE) * 1.6 - PI * 1.2), 0, z])
    c.save(); c.translate(p.x, p.y); c.rotate(b.tip - this.lean * 1.2); c.translate(-p.x, -p.y)
    box(c, this.cam, 2 - r, 2 - r, 2 + r, 2 + r, z, z + t, { top: '#fff7c4', front: '#ffe680', side: '#f2c94c' }, 0.08)
    if (this.cherry) strawberry(c, p.x, p.y - p.f * (t + this.cherry.z), p.f * 0.19)
    c.restore()
  }

  private drawPi(c: Ctx) {
    const p = this.pi, t = this.o.calm ? 0 : this.clock.t, mood: Mood = p.mood ?? this.fid?.k ?? (this.cheer ? 'happy' : this.want && this.load(this.want) > 0.6 ? 'scared' : 'ok')
    const at = this.cam.px([this.lean * (this.top - BASE) * 1.6, 0.1, p.z + this.hop]), s = at.f * 0.0104, q = clamp(p.dip, -0.2, 0.45)
    c.save(); c.translate(at.x, at.y); c.rotate(-this.lean * 1.2); c.translate(0, -45 * s); c.rotate(p.spin); c.translate(0, 45 * s); c.scale(s * (1 + q * 0.4), s * (1 - q * 0.7))
    drawCook(c, { mood, look: { x: p.look, y: p.lookY, shut: p.blink < 0 && !this.o.calm }, t, up: p.up, kick: this.cheer ? Math.sin(t * 14) : 0 }, clamp(p.dip * 0.9, 0, 0.8)); c.restore()
  }

  /** Light turning slowly on the wall behind a perfect stack. */
  private rays(c: Ctx) {
    const { W: w, H: h } = this, x = w / 2, y = h * 0.52, R = Math.hypot(w, h), turn = this.o.calm ? 0 : this.clock.t * 0.25
    c.save(); c.globalAlpha = this.glow * (this.o.dark ? 0.16 : 0.5); c.fillStyle = this.o.dark ? '#ffd76a' : '#fff3b0'
    for (let i = 0; i < 12; i++) { const a = turn + (i / 12) * TAU; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); c.lineTo(x + Math.cos(a + TAU / 24) * R, y + Math.sin(a + TAU / 24) * R); c.closePath(); c.fill() }
    c.restore()
  }

  wisps(c: Ctx) {
    const t = this.clock.t
    for (const [i, x] of [-1.25, 1.3].entries()) { const p = this.cam.px([x, 0, this.top - 0.6]); steam(c, p.x, p.y, p.f, (t * 0.38 + i * 0.37) % 1, t + i * 2, this.o.dark ? 0.4 : 0.75) }
  }

  private counter(c: Ctx) {
    const { cam } = this, [top, edge, front] = COUNTER[this.o.dark ? 'night' : 'day']
    const strip = (y1: number, z1: number, y2: number, z2: number, col: string) => { poly(c, [cam.px([-5, y1, z1]), cam.px([5, y1, z1]), cam.px([5, y2, z2]), cam.px([-5, y2, z2])]); c.fillStyle = col; c.fill() }
    strip(-3, 0, 2.9, 0, top); strip(2.9, 0, 2.9, -0.14, edge); strip(2.9, -0.14, 2.9, -2, front)
  }

  private wall: HTMLCanvasElement | null = null
  /** The kitchen wall and its awning, painted once. */
  private backdrop(c: Ctx) {
    const { W: w, H: h } = this, { dark, make } = this.o, night = dark ? 'night' : 'day', paint = (c: Ctx) => {
      const [a, b] = WALL[night], g = c.createLinearGradient(0, 0, 0, h), u = w / 7, r = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.75), n = 9, s = w / n, y = w * 0.05
      g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h)
      line(c, 2, TILES[night], () => { for (let i = 0; i < 14; i++) { c.moveTo(0, i * u * 0.6); c.lineTo(w, i * u * 0.6); for (let j = 0; j < 8; j++) { const x = (j + (i % 2) / 2) * u; c.moveTo(x, i * u * 0.6); c.lineTo(x, (i + 1) * u * 0.6) } } })
      r.addColorStop(0, dark ? '#ffffff1c' : '#ffffffaa'); r.addColorStop(1, '#ffffff00'); c.fillStyle = r; c.fillRect(0, 0, w, h)
      for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? (dark ? '#a8859b' : '#ffffff') : dark ? '#b34a6c' : '#ff8fb8'; c.beginPath(); c.moveTo(i * s, 0); c.lineTo((i + 1) * s, 0); c.lineTo((i + 1) * s, y); c.arc((i + 0.5) * s, y, s / 2, 0, Math.PI); c.closePath(); c.fill() }
    }
    if (!make) { paint(c); return }
    if (!this.wall) { const cv = make(Math.ceil(w * 2), Math.ceil(h * 2)), q = cv.getContext('2d'); if (!q) return; q.scale(2, 2); paint(q); this.wall = cv }
    c.drawImage(this.wall, 0, 0, w, h)
  }
}
