import { type Ctx } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, out } from '../components/show/clock'
import type { Show } from '../components/show/stage'
import { scene, type Part } from '../lib/liarsAntics'
import { seeded, type Rng } from '../lib/rng'
import { drawArms, drawPerson, PEOPLE, REST, topOf, type Pose } from './liars-cast'
import { backdrop, behindOne, finder, frontOne, plan, ringOne, WIDE, type Look, type Plan } from './liars-stage'

/**
 * The show of Liars, for the lab. It has no page in it, and it is never told
 * who lies: only the shape of the board, and then, mark by mark, what the
 * player has proven. Everything somebody does is worked out in `want`, and a
 * spring takes them there.
 *
 * Two sets of dice: one for what people do, one for sparks and smoke. So a
 * halo and a pair of horns, which throw different sparks, can't make anybody
 * else behave differently.
 */
export type Tell = 'halo' | 'horns' | 'whisper' | 'yawn' | 'sneeze' | 'lean' | 'look' | 'prove' | 'nope' | 'slide' | 'card' | 'flash' | 'ahh' | 'in'
export interface Opts {
  look: Look; rows: number; cols: number; marks: ArrayLike<number>
  night?: boolean; calm?: boolean; quick?: boolean; seed?: number
  /** How much they fidget: 1 a lot, 0.35 a little, 0 not at all. */ busy?: number
  make: (w: number, h: number) => HTMLCanvasElement
  tell?: (e: Tell, at?: number) => void
}
type Doing = Part & { t0: number }
type Now = { act: 'honest' | 'liar' | 'prove' | 'wrong'; t0: number }
const LONG = { honest: 1.1, liar: 1.1, prove: 1.8, wrong: 1.3 } as const
const BODY = ['x', 'y', 'lean', 'tip', 'turn', 'nod', 'grow'] as const
const REST_KEYS = ['ex', 'ey', 'lid', 'brow', 'knit', 'smile', 'open', 'wide', 'puff', 'lx', 'ly', 'rx', 'ry', 'fold'] as const
/** How long a clue has to be pointed at before the show counts as leaning: people look up one after another, this far apart. */
const RIPPLE = 0.035
const bump = (k: number) => Math.sin(clamp(k, 0, 1) * Math.PI)

export class LiarsShow implements Show {
  readonly plan: Plan
  readonly clock = new Clock()
  readonly pose: Pose[]
  readonly marks: Int8Array
  /** How far each halo or pair of horns has come. */ readonly proof: number[]
  tilt: { x: number; y: number } | null = null
  busy: number
  night: boolean
  private v: Record<(typeof BODY)[number], number>[]
  private doing: Doing[] = []
  private now: (Now | null)[]
  private noticed: { to: number; until: number; from: number }[]
  private pick: number | null = null
  private hover: number | null = null
  private meant: { ids: readonly number[]; by: number; t0: number } | null = null
  private lit: number[]
  private dim = 0
  private run = 0
  private last = -1
  private cheer = -9
  private nextScene = 0.9
  private bye: { at: number[]; cards: readonly string[]; stars: number; t0: number } | null = null
  private flash = 0
  private seen = { x: 0, y: 0 }
  private readonly dice: Rng
  private readonly blinks: number[]
  private readonly bits: Bits
  private readonly o: Opts
  /** The place with every frame that isn't changing, and the rails and names in front, painted once and copied. */
  private still: { key: string; back: HTMLCanvasElement; front: HTMLCanvasElement } | null = null
  /** Somebody standing quietly, painted once: most of the people, most of the time. */
  private quiet = new Map<string, HTMLCanvasElement>()
  private fonts = 0
  private floats: { s: string; x: number; y: number; t0: number }[] = []
  private readonly eye: Eye = { cos: 1, p: (x, y, z = 0) => ({ x, y: y - z * 40, f: 40 }) }

  constructor(o: Opts) {
    this.o = o; this.plan = plan(o.look, o.rows, o.cols); this.busy = o.busy ?? 1; this.night = !!o.night
    const n = o.rows * o.cols, seed = o.seed ?? Math.floor(Math.random() * 1e9)
    this.dice = seeded(seed); this.bits = new Bits(seeded(seed + 1)); this.clock.calm = this.bits.calm = !!o.calm
    this.marks = Int8Array.from(o.marks); this.proof = Array.from(this.marks, m => (m === -1 ? 0 : 1))
    const down = !o.calm && !o.quick
    this.pose = Array.from({ length: n }, () => ({ ...REST, y: down ? 96 : 0 }))
    this.v = Array.from({ length: n }, () => ({ x: 0, y: 0, lean: 0, tip: 0, turn: 0, nod: 0, grow: 0 }))
    this.now = Array(n).fill(null); this.noticed = Array.from({ length: n }, () => ({ to: -1, until: -1, from: 0 })); this.lit = Array(n).fill(0)
    this.blinks = Array.from({ length: n }, () => this.dice() * 4)
    if (down) this.tell('in')
  }
  private tell(e: Tell, at?: number) { this.o.tell?.(e, at) }
  private get t() { return this.clock.t }
  /** Nobody moves and nobody will: with reduced motion the board may rest between moves. */
  get resting() { return !!this.o.calm && !this.clock.busy && !this.bits.busy && !this.floats.length && this.settled }
  private settled = false

  // ---------- what the page tells it ----------
  /** The player taps somebody, or taps away. */
  choose(i: number | null) { this.pick = i }
  /** The mouse or the keyboard is on somebody. */
  aim(i: number | null) { this.hover = i }
  /** A clue that is showing is pointed at: everyone it speaks of looks up. */
  point(ids: readonly number[] | null, by = -1) { this.meant = ids ? { ids, by, t0: this.t } : null; if (ids) this.tell('look', ids.length) }
  /** Somebody has been proven honest (0) or a liar (1). `run` is how many right marks in a row. */
  right(i: number, mark: 0 | 1, run: number) {
    this.marks[i] = mark; this.run = run; this.last = i; this.pick = null
    this.now[i] = { act: mark ? 'liar' : 'honest', t0: this.t }
    const { x, y, s } = this.plan.at[i]
    this.clock.act(0.06, 0.26, k => { this.proof[i] = this.o.calm ? 1 : k < 1 ? out(k) * 1.12 : 1 }, () => this.tell(mark ? 'horns' : 'halo', run))
    this.clock.at(0.3, () => {
      this.proof[i] = 1; this.clock.freeze(0.06)
      const up = (y - 24 * s) / 1
      this.bits.ring(x, y, 0, 0.8 * s, mark ? '#ff8a86' : '#ffd95e', 0.45)
      if (mark) this.bits.spray('puff', 7, x, up, 0, 0.9, ['#cbbfe0', '#e4dcf0', '#b9abd6'], 0.2 * s, 0.8, 8)
      else this.bits.spray('star', 8, x, up, 0, 2.2, ['#ffc83d', '#ffe08a', '#22c493'], 0.17 * s, 0.7, 6)
    })
    // Whoever stands near looks, in the same way whatever came out.
    this.near(i, 1.6).forEach((j, k) => { this.noticed[j] = { to: i, from: this.t + 0.22 + k * 0.03, until: this.t + 1.15 + k * 0.04 } })
    if (run >= 3) { this.cheer = this.t + 0.45; this.tell('lean', run) }
  }
  /** The clues showing don't prove it yet. */
  unproven(i: number) { this.pick = null; this.now[i] = { act: 'prove', t0: this.t }; this.tell('prove', i) }
  /** A wrong mark. The chain is broken. */
  wrong(i: number) {
    this.pick = null; this.run = 0; this.now[i] = { act: 'wrong', t0: this.t }; this.tell('nope', i); this.clock.jolt(0.35)
    this.near(i, 1.6).forEach((j, k) => { this.noticed[j] = { to: i, from: this.t + 0.1 + k * 0.03, until: this.t + 1 } })
  }
  /**
   * Everyone is marked. The liars slide down out of sight in the order they
   * were caught, and the honest hold up what they said. `cards` is each
   * person's clue in a few letters.
   */
  solve(order: readonly number[], cards: readonly string[], stars: number) {
    const at = Array(this.pose.length).fill(0), gone = order.filter(i => this.marks[i] === 1), kept = order.filter(i => this.marks[i] !== 1), first = 0.75
    const step = Math.min(0.11, 0.9 / Math.max(1, gone.length)), then = first + gone.length * step + 0.35, hold = Math.min(0.08, 0.7 / Math.max(1, kept.length))
    gone.forEach((i, k) => { at[i] = first + k * step; this.clock.at(at[i] + 0.12, () => this.tell('slide', k)) })
    kept.forEach((i, k) => { at[i] = then + k * hold; this.clock.at(at[i], () => this.tell('card', k)) })
    this.bye = { at, cards, stars, t0: this.t }; this.pick = null; this.meant = null; this.doing = []
    const end = then + kept.length * hold + 0.3
    this.clock.at(end, () => {
      this.tell(this.plan.look === 'photo' ? 'flash' : 'ahh', stars)
      if (this.plan.look === 'photo') { this.clock.act(0, 0.5, k => { this.flash = 1 - k }); this.tell('ahh', stars) }
      const h = this.plan.h
      if (stars === 3) { this.bits.spray('paper', 46, WIDE / 2, h * 0.4, 0, 6.5, ['#ffc83d', '#ff8fb8', '#22c493', '#c9b8ff', '#ffa76b'], 0.18, 1.7, 90); this.bits.shout('Perfect!', WIDE / 2, h * 0.45, 0, 44, '#ffc83d', 1.5) }
      else if (stars === 2) this.bits.spray('paper', 20, WIDE / 2, h * 0.4, 0, 5, ['#ffc83d', '#ff8fb8', '#22c493'], 0.16, 1.4, 70)
    })
    return end
  }
  /** Skips the end, or the way in. */
  rush() { this.clock.hurry = true; if (this.bye) this.bye.t0 -= 0.6 }
  /** What somebody is busy with, for tests. */
  what(i: number) { return this.doing.find(d => d.at === i && this.t >= d.t0 + d.wait / 1000)?.act ?? null }

  private near(i: number, cells: number) {
    const a = this.plan.at[i], w = a.box.w * cells
    return this.plan.at.map((b, j) => ({ j, d: Math.hypot(b.x - a.x, b.y - a.y) })).filter(o => o.j !== i && o.d < w).sort((p, q) => p.d - q.d).map(o => o.j)
  }
  private to(i: number, j: number) { const a = this.plan.at[i], b = this.plan.at[j], x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d, d: d / a.box.w } }

  // ---------- who does what ----------
  /** The ones already found lean over to watch, once the chain is long enough. */
  private watching(i: number) {
    if (this.run < 3 || this.marks[i] === -1 || this.bye) return null
    const at = this.pick ?? (this.hover !== null && this.marks[this.hover] === -1 ? this.hover : null)
    return at === null || at === i ? null : at
  }
  private free(i: number) { return !this.now[i] && this.pick !== i && !this.meant?.ids.includes(i) && this.watching(i) === null && this.noticed[i].until < this.t && !this.doing.some(d => d.at === i) }

  private want(i: number): Pose {
    const w: Pose = { ...REST }, t = this.t, mark = this.marks[i], late = i * 1.7
    w.y = Math.sin(t * 1.9 + late) * 0.7; w.tip = Math.sin(t * 0.7 + late) * 0.025; w.grow = Math.sin(t * 1.9 + late) * 0.006
    if (this.o.calm) { w.y = 0; w.tip = 0; w.grow = 0 }
    if (mark === 0) w.smile = 0.8
    if (mark === 1) w.smile = 0.55
    if (this.bye) return this.leave(w, i)
    const now = this.now[i]
    if (now) return this.react(w, i, now)
    if (this.meant && t >= this.meant.t0) {
      const k = this.meant.ids.indexOf(i)
      if (k >= 0) { const q = t - this.meant.t0 - k * RIPPLE; if (q > 0) { w.nod = -1; w.ey = -1; w.brow = 0.9; w.open = 0.12; w.smile = 0.5; w.grow = 0.05; if (!this.o.calm) w.y -= bump(q / 0.32) * 13 + bump((q - 0.32) / 0.22) * 4 } }
      if (i === this.meant.by) { if (k < 0) { const m = this.middle(this.meant.ids), a = this.plan.at[i]; w.ex = clamp((m.x - a.x) / 90, -1, 1); w.ey = clamp((m.y - a.y) / 90, -1, 1); w.turn = w.ex * 0.5 } if (t - this.meant.t0 < 1.5 && !this.o.calm) w.open = 0.25 + 0.25 * Math.sin(t * 17) }
      if (k >= 0 || i === this.meant.by) return w
    }
    if (this.pick === i) { w.grow = 0.07; w.y -= 3; w.brow = 0.6; w.smile = 0.45; return w }
    const at = this.watching(i)
    if (at !== null) {
      const d = this.to(i, at), k = clamp(1.25 - d.d * 0.16, 0.45, 1) * Math.min(1, 0.6 + (this.run - 3) * 0.12)
      w.lean = d.x * 0.34 * k; w.x = d.x * 11 * k; w.y += d.y * 7 * k - 3; w.turn = d.x * 0.85; w.nod = d.y * 0.75; w.ex = d.x; w.ey = d.y; w.brow = 0.5; w.smile = 0.8
      return w
    }
    // Cheering the chain on: a hop runs outwards from the last one found.
    if (this.run >= 3 && mark !== -1 && this.last >= 0 && i !== this.last) { const q = t - this.cheer - this.to(i, this.last).d * 0.09; if (q > 0 && q < 0.6) { if (!this.o.calm) w.y -= bump(q / 0.34) * 10; w.smile = 1; w.open = 0.45; w.lx = -25; w.ly = -8; w.rx = 25; w.ry = -8; return w } }
    const see = this.noticed[i]
    if (t >= see.from && t < see.until) { const d = this.to(i, see.to); w.turn = d.x * 0.75; w.nod = d.y * 0.7; w.ex = d.x; w.ey = d.y; w.brow = 0.8; w.open = 0.22; w.smile = 0.6; w.lean = d.x * 0.08; return w }
    const doing = this.doing.find(d => d.at === i && t >= d.t0 + d.wait / 1000)
    if (doing) this.antic(w, i, doing, (t - doing.t0 - doing.wait / 1000) / (doing.ms / 1000))
    return w
  }

  private antic(w: Pose, i: number, p: Doing, u: number) {
    const q = u * p.ms / 1000, d = p.to === i ? { x: 0, y: 0 } : this.to(i, p.to), side = i % 2 ? 1 : -1, hand = (x: number, y: number, s = side) => { if (s > 0) { w.rx = Math.abs(x) * Math.sign(x || 1); w.ry = y } else { w.lx = -Math.abs(x) * Math.sign(x || 1); w.ly = y } }
    switch (p.act) {
      case 'glance': if (u < 0.78) { w.ex = d.x; w.ey = d.y; if (u > 0.1) { w.turn = d.x * 0.7; w.nod = d.y * 0.5 } } break
      case 'peek': w.lean = d.x * 0.24; w.x = d.x * 8; w.turn = d.x * 0.8; w.nod = d.y * 0.6; w.ex = d.x; w.ey = d.y; w.brow = 0.6; break
      case 'scratch': hand(18, -11 + Math.sin(q * 24) * 2.6); w.tip = side * 0.14; w.ex = -side * 0.5; w.ey = -0.7; w.smile = 0.1; break
      case 'yawn': if (u < 0.18) { w.nod = -0.3; w.open = 0.3; w.lid = 0.5 } else if (u < 0.72) { w.nod = -0.75; w.open = 1; w.wide = 0.8; w.lid = 1; w.grow = 0.05; w.smile = 0; hand(15, 17) } else { w.lid = 0.45; w.smile = 0.2 } break
      case 'whisper': w.lean = d.x * 0.24; w.x = d.x * 9; w.turn = d.x * 0.95; w.ex = d.x; w.open = 0.16 + 0.16 * Math.sin(q * 19); w.brow = 0.3; hand(23, 6, d.x > 0 ? 1 : -1); break
      case 'listen': w.lean = d.x * 0.17; w.x = d.x * 5; w.turn = -d.x * 0.2; w.ex = d.x * 0.9; w.brow = u > 0.5 ? 1 : 0.3; w.open = u > 0.6 ? 0.3 : 0; break
      case 'giggle': w.lid = 1; w.smile = 1; w.open = 0.4; w.turn = d.x * 0.35; w.y -= Math.abs(Math.sin(q * 15)) * 2.6; break
      case 'hum': w.tip = Math.sin(q * 5.2) * 0.17; w.lean = Math.sin(q * 5.2) * 0.05; w.lid = 0.95; w.smile = 0.9; break
      case 'nod off': if (u < 0.62) { w.lid = clamp(u * 3, 0.2, 1); w.nod = clamp(u * 1.7, 0, 0.95) + Math.sin(q * 2.4) * 0.07; w.tip = side * u * 0.3; w.smile = 0.1; w.y += u * 5 } else if (u < 0.75) { w.nod = -0.5; w.brow = 1; w.open = 0.35; w.wide = 0.6; w.y -= 5 } else { w.ex = Math.sin(q * 7) > 0 ? 0.8 : -0.8; w.smile = 0.5 } break
      case 'wave': hand(26 + Math.sin(q * 15) * 4.5, -15); w.turn = d.x * 0.45; w.nod = d.y * 0.3; w.ex = d.x; w.ey = d.y; w.smile = 0.95; w.open = 0.35; break
      case 'tidy': hand(PEOPLE[i].extra.includes('specs') ? 15 : 13, PEOPLE[i].extra.includes('specs') ? -1 : PEOPLE[i].extra === 'moustache' ? 8 : -20); w.nod = 0.15; w.lid = 0.35; w.smile = 0.6; break
      case 'sneeze': if (u < 0.5) { w.nod = -0.35 - u * 0.9; w.lid = 0.45 + u; w.open = 0.2 + u * 0.7; w.brow = 0.8; w.smile = -0.2 } else if (u < 0.64) { w.nod = 1; w.lid = 1; w.open = 0.6; w.y += 7; w.grow = -0.06 } else { w.smile = 0.5; w.lid = 0.2 } break
      case 'bless': w.turn = d.x * 0.7; w.nod = d.y * 0.6; w.ex = d.x; w.ey = d.y; w.brow = 0.8; w.open = u < 0.6 ? 0.25 + 0.15 * Math.sin(q * 16) : 0; w.smile = 0.6; break
      case 'stretch': { const k = bump(u); w.lx = -22; w.rx = 22; w.ly = w.ry = 6 - k * 34; w.grow = 0.08 * k; w.lid = 0.9; w.open = 0.3 * k; w.nod = -0.4 * k; break }
      case 'puff': if (u < 0.6) { w.puff = 1; w.smile = 0; w.wide = 0.6; w.ey = -0.6 } else { w.open = 0.28; w.wide = 0.5; w.ey = -0.8; w.nod = -0.15 } break
    }
  }

  private react(w: Pose, i: number, n: Now): Pose {
    const q = this.t - n.t0, calm = this.o.calm
    if (n.act === 'prove') { w.fold = 1; w.y -= this.plan.look === 'photo' ? 3 : 15; w.nod = -0.8; w.lid = 1; w.brow = 0.6; w.smile = -0.3; w.tip = -0.07; w.grow = 0.05; if (q > 1.35) { w.lid = 0; w.nod = -0.3; w.smile = 0.2 } return w }
    if (n.act === 'wrong') { w.knit = 0.7; w.smile = -0.65; w.open = q < 0.5 ? 0.3 : 0; if (!calm) { w.turn = q < 0.75 ? Math.sin(q * 21) * 0.95 : 0; w.y += q < 0.12 ? 4 : 0 } return w }
    // Proven. A crouch, a jump as it lands, and the same length whichever it is.
    if (!calm) { w.y += q < 0.12 ? 6 : -bump((q - 0.3) / 0.36) * 17; w.grow = q < 0.12 ? -0.12 : q < 0.5 ? 0.09 : 0 }
    if (n.act === 'honest') { w.smile = 1; w.open = 0.5; w.lid = q > 0.3 ? 1 : 0; w.lx = -26; w.ly = q > 0.24 ? -14 : 30; w.rx = 26; w.ry = w.ly }
    else { w.brow = 1; w.open = q < 0.6 ? 0.4 : 0; w.wide = 0.7; w.ex = i % 2 ? 0.8 : -0.8; w.smile = q < 0.6 ? 0 : 0.8; if (!calm) w.tip = Math.sin(q * 22) * 0.16 * Math.max(0, 1 - q); if (q > 0.6) { w.rx = 17; w.ry = -9 } }
    return w
  }

  private leave(w: Pose, i: number): Pose {
    const b = this.bye!, q = this.t - b.t0 - b.at[i], calm = this.o.calm
    if (this.marks[i] === 1) {
      if (q < -0.25) { w.ex = 0; w.brow = 0.5; return w }
      if (q < 0.12) { w.brow = 1; w.smile = 0.9; w.open = 0.3; w.rx = 25; w.ry = -13; w.y -= 5; return w }
      w.y = calm ? 110 : 110 * ease(clamp((q - 0.12) / 0.34, 0, 1)); w.brow = 1; w.smile = 0.9; w.rx = 25; w.ry = -13
      return w
    }
    w.smile = 0.9
    if (q > 0) { w.lx = -21; w.rx = 21; w.ly = w.ry = 27; w.open = 0.45; if (!calm) w.y -= bump(q / 0.3) * 8; const z = this.t - b.t0 - Math.max(...b.at) - 0.35 - (i % this.plan.cols) * 0.07; if (z > 0 && b.stars === 3 && !calm) w.y -= Math.abs(Math.sin(z * 6)) * 6 * Math.max(0, 1 - z * 0.35) }
    return w
  }
  private middle(ids: readonly number[]) { const p = ids.map(i => this.plan.at[i]); return { x: p.reduce((s, a) => s + a.x, 0) / p.length, y: p.reduce((s, a) => s + a.y, 0) / p.length } }

  // ---------- time ----------
  update(dt: number) {
    const d = this.clock.tick(dt)
    if (!this.clock.busy) this.clock.hurry = false
    this.bits.update(d)
    this.now.forEach((n, i) => { if (n && this.t - n.t0 > LONG[n.act]) this.now[i] = null })
    this.doing = this.doing.filter(p => this.t < p.t0 + (p.wait + p.ms) / 1000)
    this.floats = this.floats.filter(f => this.t - f.t0 < 1.5)
    if (!this.o.calm && !this.bye && this.busy > 0 && this.t >= this.nextScene) {
      const n = this.pose.length, free = this.pose.map((_, i) => i).filter(i => this.free(i))
      const parts = scene(this.plan, free, this.dice)
      this.doing.push(...parts.map(p => ({ ...p, t0: this.t })))
      this.nextScene = this.t + (11 / n) * (0.7 + this.dice() * 0.9) / this.busy
      const [a] = parts
      if (a?.act === 'whisper') this.tell('whisper', a.at)
      if (a?.act === 'yawn') this.clock.at(0.35, () => { if (this.what(a.at) === 'yawn') this.tell('yawn', a.at) })
      if (a?.act === 'sneeze') this.clock.at(0.86, () => { if (this.what(a.at) !== 'sneeze') return; this.tell('sneeze', a.at); const s = this.plan.at[a.at]; this.bits.spray('puff', 5, s.x, s.y + 12 * s.s, 0, 1.1, ['#ffffffcc'], 0.11 * s.s, 0.4, 4) })
      if (a?.act === 'hum') for (const k of [0.3, 0.9, 1.5]) this.clock.at(k, () => { if (this.what(a.at) === 'hum') this.float('♪', a.at) })
      if (a?.act === 'nod off') for (const k of [0.8, 1.4]) this.clock.at(k, () => { if (this.what(a.at) === 'nod off') this.float('z', a.at) })
    }
    const T = this.tilt ?? { x: 0, y: 0 }, soft = 1 - Math.exp(-dt * 7)
    this.seen.x += (T.x - this.seen.x) * soft; this.seen.y += (T.y - this.seen.y) * soft
    const on = this.meant && !this.bye ? 1 : 0; this.dim += (on - this.dim) * (1 - Math.exp(-dt * 16))
    this.settled = true
    for (let i = 0; i < this.pose.length; i++) {
      const w = this.want(i), p = this.pose[i], v = this.v[i], calm = this.o.calm
      this.lit[i] += ((this.meant?.ids.includes(i) && !this.bye ? 1 : 0) - this.lit[i]) * (1 - Math.exp(-dt * 16))
      // Blinking, each in their own time.
      this.blinks[i] -= d
      if (this.blinks[i] < 0) this.blinks[i] = 2 + ((i * 37) % 11) * 0.27 + ((this.t * 13) % 1.7)
      if (!calm && this.blinks[i] < 0.11) w.lid = 1
      if (calm) { const k = 1 - Math.exp(-dt * 18); for (const q of [...BODY, ...REST_KEYS]) { p[q] += (w[q] - p[q]) * k; if (Math.abs(w[q] - p[q]) > 0.02) this.settled = false } if (Math.abs(on - this.dim) > 0.01) this.settled = false; continue }
      // Bodies have weight and swing past; faces don't.
      const leaving = this.bye && this.marks[i] === 1, in0 = this.t < 0.9 && !this.o.quick ? clamp((this.t - i * 0.022) / 0.1, 0, 1) : 1
      for (const q of BODY) {
        const hard = q === 'lean' || q === 'x' ? 150 : 300, damp = q === 'lean' || q === 'x' ? 15 : 21
        let left = d
        while (left > 0) { const h = Math.min(left, 1 / 120); v[q] += ((w[q] + (q === 'y' && in0 < 1 ? 96 * (1 - in0) : 0) - p[q]) * (leaving && q === 'y' ? 900 : hard) - v[q] * (leaving && q === 'y' ? 46 : damp)) * h; p[q] += v[q] * h; left -= h }
      }
      for (const q of REST_KEYS) p[q] += (w[q] - p[q]) * (1 - Math.exp(-d * (q === 'lid' ? 38 : q === 'ex' || q === 'ey' ? 24 : 16)))
    }
  }
  private float(s: string, i: number) { const a = this.plan.at[i]; this.floats.push({ s, x: a.x + (i % 2 ? 1 : -1) * 20 * a.s, y: a.y - 14 * a.s, t0: this.t }) }

  // ---------- the picture ----------
  /** Paints the names again, once the letters have been loaded. */
  relabel() { this.fonts++ }
  /** A frame that is changing right now is painted as it goes; the rest are copied. */
  private moving(i: number) { const g = this.gone(i); return (this.proof[i] !== 0 && this.proof[i] !== 1) || (g > 0 && g < 1) }
  private layers(px: number) {
    const { plan: p, night } = this, n = this.pose.map((_, i) => i), key = [px, night, this.fonts, ...n.map(i => `${this.marks[i]}${this.moving(i) ? 'm' : this.gone(i)}`)].join()
    if (this.still?.key === key) return this.still
    const sheet = () => { const cv = this.o.make(Math.round(WIDE * px), Math.round(p.h * px)), q = cv.getContext('2d')!; q.scale(px, px); return [cv, q] as const }
    const [back, b] = sheet(), [front, f] = sheet()
    backdrop(b, p, night)
    if (p.look !== 'photo') for (const i of n) { behindOne(b, p, i, this.marks[i], this.moving(i) ? 0 : 1, night); if (!this.moving(i)) frontOne(f, p, i, this.marks[i], 0, night, this.gone(i)) }
    return (this.still = { key, back, front })
  }

  draw(c: Ctx, w: number, h: number) {
    const { plan: p } = this, k = w / WIDE, m = c.getTransform(), px = Math.round(w * m.a) / WIDE, { back, front } = this.layers(px)
    // Copied at whole pixels, which is quick and keeps the letters sharp.
    const copy = (cv: HTMLCanvasElement, y0: number, y1: number) => { const a = Math.max(0, Math.round(y0 * px)), z = Math.min(cv.height, Math.round(y1 * px)); if (z <= a) return; const j = c.getTransform(); c.save(); c.setTransform(1, 0, 0, 1, Math.round(j.e), Math.round(j.f)); c.drawImage(cv, 0, a, cv.width, z - a, 0, a, cv.width, z - a); c.restore() }
    c.save(); c.scale(k, k)
    if (this.clock.shake > 0) c.translate(Math.sin(this.t * 70) * this.clock.shake * 3, 0)
    copy(back, 0, p.h)
    const { x: dx, y: dy } = this.seen, photo = p.look === 'photo'
    for (let r = 0; r < p.rows; r++) {
      const row = Array.from({ length: p.cols }, (_, q) => r * p.cols + q)
      for (const i of row) {
        if (photo) behindOne(c, p, i, this.marks[i], clamp(this.proof[i], 0, 1), this.night, this.gone(i))
        else { if (this.moving(i)) behindOne(c, p, i, this.marks[i], clamp(this.proof[i], 0, 1), this.night); ringOne(c, p, i, this.lit[i], '#7b61ff', 5) }
      }
      // Whoever leans the furthest is drawn last, so they come in front of their neighbour.
      for (const i of [...row].sort((a, b) => Math.abs(this.pose[a].lean) - Math.abs(this.pose[b].lean))) this.person(c, i, dx, dy, px)
      if (!photo) copy(front, p.at[row[0]].box.y, p.at[row[0]].box.y + (p.at[row[0]].box.h + 14))
      for (const i of row) this.front(c, i, dx, dy)
    }
    // Everyone a pointed clue doesn't speak of steps back.
    if (this.dim > 0.01) for (let i = 0; i < this.pose.length; i++) { const a = this.dim * (1 - this.lit[i]) * 0.5; if (a < 0.01) continue; const { box } = p.at[i]; c.globalAlpha = a; c.fillStyle = this.night ? '#4a2c3a' : '#fff1e2'; c.beginPath(); c.roundRect(box.x - 1, box.y - 2, box.w + 2, box.h + 3, 10); c.fill(); c.globalAlpha = 1 }
    for (const f of this.floats) { const q = (this.t - f.t0) / 1.5; c.save(); c.globalAlpha = 1 - q; c.translate(f.x + Math.sin(q * 7) * 4, f.y - q * 22); c.font = `700 ${f.s === 'z' ? 13 + q * 5 : 17}px Fredoka, sans-serif`; c.textAlign = 'center'; c.fillStyle = this.night ? '#ffe3cd' : '#7b61ff'; c.fillText(f.s, 0, 0); c.restore() }
    this.bits.draw(c, this.eye)
    finder(c, p, this.t, 1 - this.flash)
    if (this.flash > 0) { c.globalAlpha = this.flash * 0.95; c.fillStyle = '#fff'; c.fillRect(0, 0, WIDE, p.h); c.globalAlpha = 1 }
    this.bits.drawWords(c, this.eye, WIDE, Math.min(p.h, h / k))
    c.restore()
  }
  /** How far somebody caught has gone, 0 to 1. */
  private gone(i: number) { const b = this.bye; return b && this.marks[i] === 1 ? ease(clamp((this.t - b.t0 - b.at[i] - 0.3) / 0.3, 0, 1)) : 0 }
  private place(c: Ctx, i: number, dx: number, dy: number) { const a = this.plan.at[i]; c.translate(a.x + dx * 2.2 * a.s, a.y + dy * 1.4 * a.s); c.scale(a.s, a.s) }
  private person(c: Ctx, i: number, dx: number, dy: number, px: number) {
    const a = this.plan.at[i], q = this.pose[i], mark = this.marks[i], photo = this.plan.look === 'photo'
    if (q.y > 100) return
    // Below the sill they're hidden. Above it they may lean out past the frame.
    c.save(); c.beginPath(); c.rect(-20, a.box.y - 60, WIDE + 40, a.sill - a.box.y + 60); c.clip()
    this.place(c, i, dx, dy)
    const smile = mark === 0 ? 0.8 : mark === 1 ? 0.55 : REST.smile, none = (v: number) => Math.abs(v) < 0.03
    if ((mark === -1 || this.proof[i] === 1) && q.ly > 57 && q.ry > 57 && none(q.smile - smile) && [q.turn, q.nod, q.ex, q.ey, q.lid, q.brow, q.knit, q.open, q.puff, q.fold].every(none)) {
      // Standing quietly: copied from a picture, and only breathing.
      const u = a.s * px, key = `${i},${mark},${u}`
      let cv = this.quiet.get(key)
      if (!cv) { cv = this.o.make(Math.ceil(100 * u), Math.ceil(152 * u)); const g = cv.getContext('2d')!; g.scale(u, u); g.translate(50, 58); drawPerson(g, i, { ...REST, smile }, { mark, k: 1 }, false); this.quiet.set(key, cv) }
      c.translate(q.x, q.y + 42); c.rotate(q.lean + q.tip * 0.6); c.scale(1 - q.grow * 0.5, 1 + q.grow); c.drawImage(cv, -50, -100, 100, 152)
    } else drawPerson(c, i, q, { mark, k: this.proof[i] }, photo)
    c.restore()
  }
  private front(c: Ctx, i: number, dx: number, dy: number) {
    const p = this.plan, a = p.at[i], q = this.pose[i], b = this.bye, liar = this.marks[i] === 1
    const since = b ? this.t - b.t0 - b.at[i] : -1
    if (p.look === 'photo') ringOne(c, p, i, Math.max(this.lit[i], this.pick === i ? 1 : 0), '#7b61ff', 4)
    if (p.look === 'photo') { if (q.y < 60 && q.fold < 0.98) { c.save(); c.globalAlpha = 1 - q.fold; c.translate(q.x * a.s * 0.4, q.y * a.s); frontOne(c, p, i, this.marks[i], this.pick === i ? 1 : 0, this.night); c.restore() } }
    else if (this.pick === i || this.moving(i)) frontOne(c, p, i, this.marks[i], this.pick === i ? 1 : 0, this.night, this.gone(i))
    if (this.pick === i && p.look !== 'photo') ringOne(c, p, i, 1, '#7b61ff', 4)
    if (p.look !== 'photo' && q.y < 90 && (q.ly < 56 || q.ry < 56)) { c.save(); c.beginPath(); if (q.y > 12) c.rect(-20, a.box.y - 60, WIDE + 40, a.sill - a.box.y + 60); else c.rect(-20, a.box.y - 60, WIDE + 40, a.sill - a.box.y + 78); c.clip(); this.place(c, i, dx, dy); drawArms(c, i, q); c.restore() }
    // What they said, held up in both hands.
    if (b && !liar && since > 0) {
      const g = this.o.calm ? 1 : Math.min(1.08, out(clamp(since / 0.2, 0, 1)) * 1.08), w = Math.min(a.box.w - 4, 62 * a.s), h2 = 21 * Math.min(1.25, a.s)
      c.save(); c.translate(a.x, a.y + (27 + q.y) * a.s); c.rotate(((i % 3) - 1) * 0.04); c.scale(g, g)
      c.fillStyle = '#138a66'; c.beginPath(); c.roundRect(-w / 2, -h2 / 2 + 2, w, h2, 5); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-w / 2, -h2 / 2, w, h2, 5); c.fill()
      c.fillStyle = '#2a1f5c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${11.5 * Math.min(1.3, a.s)}px Fredoka, sans-serif`; c.fillText(b.cards[i], 0, 1, w - 8); c.restore()
    }
  }

  /** Where somebody's card is on the canvas, in percent, for a real button over it. */
  static spots(look: Look, rows: number, cols: number) {
    const p = plan(look, rows, cols), pc = (v: number, of: number) => `${(v / of) * 100}%`
    return { ratio: `${WIDE} / ${p.h}`, at: p.at.map((a, i) => ({ box: { left: pc(a.box.x, WIDE), top: pc(a.box.y, p.h), width: pc(a.box.w, WIDE), height: pc(a.box.h, p.h) }, head: { x: (a.x / WIDE) * 100, top: pc(a.y - (topOf(i) + 4) * a.s, p.h), foot: pc(a.sill, p.h) } })) }
  }
}
