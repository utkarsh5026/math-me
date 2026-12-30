import { busyAt, busiest, cooking, finished, nextOf, STATIONS, stepsOf, workOf, type Food, type Kitchen, type State, type Station } from '../lib/kitchen'
import type { Rng } from '../lib/rng'
import { word as fat } from './chaserArt'
import { food } from './kitchenFood'
import { KitchenShow, runsFor, showHeight, type How, type Options as ShowOptions, type Tell as ShowTell } from './kitchenShow'
import { box, copyTo, cut, I, Lens, mix, move, mul, painter, put, rgb, spun, turnX, turnY, type Brush, type Mat, type Mood, type V3 } from './show/solid3d'
import { clamp, lerp } from './show/clock'
import type { Show } from './show/stage'

/**
 * Kitchen in real 3D: a dinner party on an island in the sky. The knife, the
 * pan and the oven cook on a round table, a guest waits for every dish, and
 * the sun goes down as the clock runs, touching the edge of the island at 7:00.
 *
 * Nothing is decided here. The rules, the clock, taps that wait their turn and
 * undo are kitchenShow.ts (`core`); this stages what it says. Where there is
 * no WebGL 2, `flat` is on and kitchenShow's own drawing is used instead.
 */

export type Tell = Exclude<ShowTell, { k: 'chop' }>
  /** A dish is in your hand, falls back on its plate, or lands at a cook. */
  | { k: 'grab' } | { k: 'drop' } | { k: 'land' }
  /** It was thrown at a cook who isn't next: it comes straight back. */
  | { k: 'wrong'; d: number; m: Station }
  /** A cook was poked, and a sleeper's bubble popped. */
  | { k: 'poke'; m: Station } | { k: 'pop' }
  /** Who is cooking on this beat of the band. */
  | { k: 'beat'; n: number; who: readonly boolean[] } | { k: 'chop' }
  /** "Can't be done": the next dish landed on the tower. And an angry table. */
  | { k: 'stack'; n: number } | { k: 'bang' }

export const ASPECT = 1000 / 940
const soft = (k: number) => k * k * (3 - 2 * k)
const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
const DEEP = ['#2f86c4', '#dc6a20', '#d8528a'] as const
const INK = '#2a1f5c'
const SX = [-1.95, 0, 1.95] as const
/** How long a dish is in the air, how high the camera looks from, and how long each ending plays. */
const FLY = 0.42, TILT = 0.45, ENDING: Record<How, number> = { best: 2.9, good: 1.7, late: 1.9 }

const DAY: Mood = { sun: [0.86, 0.78, 0.64], sky: [0.44, 0.48, 0.56], floor: [0.32, 0.26, 0.28], top: rgb('#5fc4ff'), low: rgb('#d8f3ff'), light: [-0.5, 1, 0.62] }
const EVE: Mood = { sun: [0.98, 0.64, 0.4], sky: [0.44, 0.37, 0.5], floor: [0.38, 0.24, 0.3], top: rgb('#ff9a76'), low: rgb('#ffe0a0'), light: [-0.95, 0.72, 0.5] }
const LATE: Mood = { sun: [0.62, 0.48, 0.66], sky: [0.4, 0.32, 0.52], floor: [0.24, 0.17, 0.28], top: rgb('#5d4580'), low: rgb('#f08c86'), light: [-0.95, 0.72, 0.5] }
const NIGHT = (m: Mood): Mood => ({ ...m, sun: m.sun.map(x => x * 0.8) as unknown as V3, sky: m.sky.map(x => x * 0.78) as unknown as V3, floor: m.floor.map(x => x * 0.75) as unknown as V3, top: mix(m.top, rgb('#5a3558'), 0.9), low: mix(m.low, rgb('#a86a7c'), 0.62) })
const blend = (a: Mood, b: Mood, k: number): Mood => ({ sun: mix(a.sun, b.sun, k), sky: mix(a.sky, b.sky, k), floor: mix(a.floor, b.floor, k), top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), light: mix(a.light, b.light, k) })


const PLATE = spun('plate', [[0, 0], [0.34, 0], [0.4, 0.03], [0.56, 0.1], [0.58, 0.13], [0.54, 0.13], [0.4, 0.07], [0, 0.06]])
const TABLE = spun('table', [[0, -0.34], [2.9, -0.34], [3.05, -0.28], [3.1, -0.16], [3.05, -0.04], [2.95, 0], [0, 0]])
const PAN = spun('pan', [[0, 0], [0.5, 0], [0.58, 0.05], [0.68, 0.24], [0.64, 0.25], [0.54, 0.09], [0, 0.07]])
const BLADE = cut('blade', [[-0.62, -0.34], [0.44, -0.34], [0.52, -0.26], [0.52, 0.3], [0.44, 0.36], [-0.56, 0.36], [-0.64, 0.26]], 0.07)

interface Body { p: V3; from: V3; k: number; at: Station | null | 'pile'; spin: number; land: number; no: number; hold: V3 | null }
interface Cook { /** 0 asleep, 1 awake. */ up: number; lid: number; tx: number; ty: number; /** Saying no, being poked. */ no: number; poke: number; /** The bubble a sleeper blows. */ bub: number }
interface Guest { lid: number; hop: number; joy: number; tx: number; ty: number }
interface Bit { k: 'puff' | 'chip' | 'star' | 'fire' | 'paper'; p: [number, number, number]; v: [number, number, number]; t: number; life: number; s: number; c: V3; g: number; r: number }
type Drag = { kind: 'dish'; d: number; x: number; y: number; t: number; far: number } | { kind: 'turn'; x: number; y: number; yaw: number; pitch: number; poke: Station | null; far: number }
export interface Options { kitchen: ShowOptions['kitchen']; state?: State; dark?: boolean; calm?: boolean; enter?: boolean; tell?: (e: Tell) => void; make?: ShowOptions['make']; /** Draw the flat kitchen. Left out, it's whether this browser can do 3D. */ flat?: boolean; rng?: Rng }

export class KitchenScene implements Show {
  readonly core: KitchenShow
  readonly flat: boolean
  tell: (e: Tell) => void
  /** How to play is open on top: nothing needs painting. */
  held = false
  private readonly k: Kitchen
  private readonly rng: Rng
  private readonly lens = new Lens()
  private readonly bodies: Body[]
  private readonly heads: Cook[] = STATIONS.map(m => ({ up: 0, lid: 1, tx: 0, ty: 0, no: 0, poke: 0, bub: m * 0.5 }))
  private readonly guests: Guest[]
  private calm: boolean
  private dark: boolean
  private t = 0
  private bits: Bit[] = []
  private drag: Drag | null = null
  private yaw = 0
  private pitch = 0
  private wantYaw = 0
  private wantPitch = 0
  private swing = 0
  private jolt = 0
  private finger: V3 | null = null
  private beatT = 0
  private beatN = 0
  private glow: Station | null = null
  private pile: { m: Station; t: number; up: number } | null = null
  private act: { how: How; t: number; told: boolean } | null = null
  private word: { s: string; t: number; c: string } | null = null
  private late = 0

  constructor(o: Options) {
    this.k = o.kitchen; this.flat = o.flat ?? !painter(); this.calm = !!o.calm; this.dark = !!o.dark; this.tell = o.tell ?? (() => {}); this.rng = o.rng ?? Math.random
    this.core = new KitchenShow({ kitchen: o.kitchen, state: o.state, dark: o.dark, make: o.make, enter: this.flat && o.enter, calm: !this.flat || this.calm, tell: e => this.hear(e) })
    const drop = !!o.enter && !this.calm
    this.bodies = this.k.dishes.map((_, d) => { const at = cooking(this.core.state.log, d, this.core.now)?.m ?? null, p = this.place(d, at), from: V3 = drop ? [p[0], p[1] + 5, p[2]] : p; return { p: from, from, k: drop ? -d * 0.3 : 1, at, spin: 0, land: 0, no: 0, hold: null } })
    this.guests = this.k.dishes.map(() => ({ lid: 0, hop: 0, joy: 0, tx: 0, ty: 0 }))
    this.look(ASPECT)
  }

  // ---------- what a player does ----------

  get state() { return this.core.state }
  get now() { return this.core.now }
  get hist() { return this.core.hist }
  get moving() { return this.core.moving }
  get served() { return this.core.served }
  /** Something is still on its way: on the clock, in the air, or on the tower. */
  get busy() { return this.core.busy || this.bodies.some(b => b.k < 1) || (!!this.act && !this.act.told) }
  get resting() { return this.held || (this.calm && !this.busy && !this.drag && (this.flat ? this.core.resting : this.heads.every(h => h.no <= 0 && h.poke <= 0 && (h.up < 0.01 || h.up > 0.99)))) }
  tap(d: number) { if (this.served && !this.moving) this.hurry(); else this.core.tap(d) }
  wait() { this.core.wait() }
  undo() { if (this.act) return false; const did = this.core.undo(); if (did) this.glow = null; return did }
  /** Hurries the clock, or cuts an ending short. */
  hurry() { if (this.act && !this.flat) this.act.t = Math.max(this.act.t, ENDING[this.act.how]); else this.core.hurry() }
  /** Moves on to a later state of the same dinner (How to play). */
  follow(s: State) { this.core.follow(s) }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.calm = calm; this.core.setLook(dark, calm || !this.flat) }
  /** Lights a station up: a hint. */
  light(m: Station | null) { this.glow = m; this.core.light(m) }
  /** Every dish the busiest station needs piles up on it, one by one. */
  proof() {
    const m = busiest(this.k)
    if (this.flat) { this.core.light(m); return }
    if (this.pile) return
    this.glow = null; this.pile = { m, t: 0, up: 0 }
    workOf(this.k, m).forEach((x, i) => { const b = this.bodies[x.d]; b.from = b.p; b.at = 'pile'; b.k = -i * 0.9; b.hold = null })
  }
  /** Runs until nothing is on its way, for a picture that stands still. */
  settle() { for (let i = 0; i < 600 && (i < 60 || this.busy); i++) this.update(1 / 60); return this }
  /** Where a dish stands now, and how many are on the tower, for tests. */
  pose(d: number) { const b = this.bodies[d]; return { p: b.p, at: b.at, still: b.k >= 1 && !b.hold, home: this.place(d, b.at) } }
  get stacked() { return this.pile?.up ?? 0 }
  get turned() { return this.wantYaw }

  // ---------- what the rules say ----------

  private hear(e: ShowTell) {
    if (this.flat) { this.tell(e); return }
    // The band and the longer endings are told from here.
    if (e.k === 'chop' || e.k === 'done') return
    if (e.k === 'busy') { this.heads[e.m].no = 0.6; this.bodies[e.d].no = 0.5 }
    if (e.k === 'send' || e.k === 'wait' || e.k === 'undo') this.glow = null
    if (e.k === 'send' && !this.calm) this.wantYaw = clamp(this.wantYaw - SX[e.m] * 0.03, -0.2, 0.2)
    if (e.k === 'served') {
      this.act = { how: e.how, t: 0, told: false }; this.word = { s: e.how === 'best' ? 'PERFECT!' : e.how === 'good' ? 'YUM!' : 'TOO LATE!', t: 0, c: e.how === 'late' ? '#ff9c9c' : '#ffd23d' }
      if (!this.calm) { if (e.how === 'late') this.jolt = 0.5; else { this.paper(e.how === 'best' ? 70 : 22); if (e.how === 'best') this.swing = 2.6 } }
    }
    this.tell(e)
  }
  /** A dish's own plate. */
  private home(d: number): V3 { const a = ((d + 0.5) / this.k.dishes.length - 0.5) * 1.75; return [Math.sin(a) * 2.5, 0.08, Math.cos(a) * 2.35 + 0.02] }
  private seat(d: number): V3 { const a = ((d + 0.5) / this.k.dishes.length - 0.5) * 2; return [Math.sin(a) * 3.55, 0, -Math.cos(a) * 3.25 + 0.15] }
  private isReady(d: number) { return finished(this.core.state.log, d, this.core.now) === stepsOf(this.k, d).length }
  /** Where a dish belongs right now: its plate, a station, its guest's hands, or the tower. */
  private place(d: number, at: Body['at']): V3 {
    if (at === 'pile') { const m = this.pile!.m; return [SX[m] + Math.sin(d * 2 + this.t * 2) * (this.calm ? 0 : 0.05), (m === 2 ? 1.62 : m ? 0.78 : 1.32) + workOf(this.k, m).findIndex(x => x.d === d) * 0.6, 0.3] }
    if (at === null) { if (!this.isReady(d)) return this.home(d); const s = this.seat(d); return [s[0] * 0.83, 0.95, s[2] * 0.83] }
    return at === 0 ? [SX[0] - 0.05, 0.42, 0.4] : at === 1 ? [SX[1], 0.72, 0.28] : [SX[2], 0.42, 0.42]
  }

  // ---------- fingers: places are 0 to 1 across and down the picture ----------

  private dishAt(x: number, y: number) {
    let best = -1, far = 0.13
    if (!this.pile) this.bodies.forEach((b, d) => { if (b.at !== null) return; const q = this.lens.see([b.p[0], b.p[1] + 0.3, b.p[2]]), r = Math.hypot((q.x - x) * ASPECT, q.y - y); if (r < far) { far = r; best = d } })
    return best
  }
  private cookAt(x: number, y: number, far = 0.17): Station | null {
    let best: Station | null = null
    for (const m of STATIONS) { const q = this.lens.see([SX[m], 0.8, 0.3]), k = Math.hypot((q.x - x) * ASPECT, (q.y - y) * 0.75); if (k < far) { far = k; best = m } }
    return best
  }
  /** Whether a finger here is on a dish that can be picked up, so the page mustn't scroll. */
  grabs(x: number, y: number) { return !this.flat && !this.act && this.dishAt(x, y) >= 0 }
  down(x: number, y: number) {
    if (this.act) { this.hurry(); return }
    if (this.pile) return
    this.cancel()
    const d = this.dishAt(x, y)
    this.drag = d >= 0 ? { kind: 'dish', d, x, y, t: this.t, far: 0 } : { kind: 'turn', x, y, yaw: this.wantYaw, pitch: this.wantPitch, poke: this.cookAt(x, y, 0.14), far: 0 }
  }
  drags(x: number, y: number) {
    const g = this.drag
    this.finger = this.lens.under(x, y, [0, 1, 1])
    if (!g) return
    g.far = Math.max(g.far, Math.hypot((x - g.x) * ASPECT, y - g.y))
    if (g.far < 0.025) return
    if (g.kind === 'turn') { this.wantYaw = clamp(g.yaw - (x - g.x) * 2.6, -1.25, 1.25); this.wantPitch = clamp(g.pitch + (y - g.y) * 1.2, -0.3, 0.55); return }
    const b = this.bodies[g.d]
    // It was sent off meanwhile, by a tap that had been waiting.
    if (b.at !== null) { this.drag = null; b.hold = null; return }
    if (!b.hold) this.tell({ k: 'grab' })
    const p = this.lens.under(x, y, [0, 0.9, 1.5])
    b.hold = [p[0], Math.max(0.15, p[1] - 0.3), p[2]]
  }
  /** Lets go. On its next cook, or flicked upwards, a dish is sent; on another cook it is thrown straight back. */
  up(x: number, y: number) {
    const g = this.drag
    this.drag = null
    if (!g) return
    if (g.kind === 'turn') {
      if (g.far >= 0.025) return
      if (this.moving) this.hurry(); else if (g.poke !== null) { this.heads[g.poke].poke = 1; this.tell({ k: 'poke', m: g.poke }) }
      return
    }
    const b = this.bodies[g.d]
    if (!b.hold) { this.tap(g.d); return }
    this.release(b)
    const m = this.cookAt(x, y), next = nextOf(this.k, this.state.log, g.d), flick = (g.y - y) / Math.max(0.05, this.t - g.t) > 0.9
    if (m === null ? flick : m === next || next === undefined) this.tap(g.d)
    else if (m === null) this.tell({ k: 'drop' })
    else { this.heads[m].no = 0.6; b.no = 0.5; this.tell({ k: 'wrong', d: g.d, m }) }
  }
  /** The browser took the finger away: put everything back. */
  cancel() { const g = this.drag; this.drag = null; this.finger = null; if (g?.kind === 'dish') this.release(this.bodies[g.d]) }
  leave() { if (!this.drag) this.finger = null }
  private release(b: Body) { if (b.hold) { b.from = b.p; b.k = 0; b.hold = null } }

  // ---------- time ----------

  private bit(k: Bit['k'], p: V3, n: number, o: { v?: number; up?: number; s?: number; c?: readonly string[]; life?: number; g?: number } = {}) {
    if (this.calm) return
    const { v = 1, up = 1, s = 0.1, c = ['#ffffff'], life = 0.7, g = 5 } = o, R = this.rng, r = () => R() * 2 - 1
    for (let i = 0; i < n && this.bits.length < 120; i++) this.bits.push({ k, p: [p[0] + r() * 0.12, p[1] + r() * 0.08, p[2] + r() * 0.12], v: [r() * v, R() * up * 1.4 + up * 0.4, r() * v], t: 0, life: life * (0.7 + R() * 0.6), s: s * (0.7 + R() * 0.6), c: rgb(c[Math.floor(R() * c.length)]), g, r: r() * 9 })
  }
  private paper(n: number) { this.bit('paper', [0, 2.4, 0], n, { v: 4.2, up: 4.4, s: 0.1, c: ['#ff6b8b', '#ffd23d', '#5fd0ff', '#6ee7a0', '#b79bff'], life: 2.4, g: 3.6 }) }

  update(dt: number) {
    const { core, calm } = this, was = core.now
    core.update(dt)
    if (this.flat) return
    this.t += dt
    const { log } = core.state, on = STATIONS.map(m => !!busyAt(log, m, core.now)), run = core.moving, e = this.act, chance = (perSecond: number) => run && !calm && this.rng() < dt * perSecond
    this.late = near(this.late, core.now > this.k.time || e?.how === 'late' ? 1 : 0, 4, dt)
    if (this.pile) this.pile.t += dt
    this.bodies.forEach((b, d) => this.carry(b, d, was, dt))
    for (const m of STATIONS) {
      const h = this.heads[m], coming = this.bodies.find(b => b.at === m && b.k < 1), wake = on[m] || !!coming || h.no > 0 || h.poke > 0.05 || !!e || this.pile?.m === m
      h.no = Math.max(0, h.no - dt); h.poke = Math.max(0, h.poke - dt * 1.1)
      h.up = near(h.up, wake ? 1 : 0, wake ? 13 : 3, dt); h.lid = near(h.lid, wake ? (e?.how === 'late' ? 0.45 : m === 0 ? 0.3 : 0.04) : 1, wake ? 16 : 5, dt)
      // They watch the dish in your hand, then one on its way, then your finger.
      const at = this.bodies.find(b => b.hold)?.p ?? coming?.p ?? (on[m] ? [SX[m], 0, 1.4] as const : this.finger ?? [0, 0.8, 4] as const)
      h.tx = near(h.tx, clamp((at[0] - SX[m]) * 0.5, -1, 1), 10, dt); h.ty = near(h.ty, clamp((at[1] - 0.6) * 0.6, -1, 1), 10, dt)
      // A bubble grows while they sleep, and pops when they wake.
      if (h.up < 0.2 && log.length && !calm) { h.bub += dt * 0.5; if (h.bub > 1.6) h.bub = 0.1 } else { if (h.bub > 0.6 && log.length) { this.bit('puff', [SX[m] + 0.15, 0.7, 0.9], 4, { v: 1, up: 0.5, s: 0.05, g: 0, life: 0.3 }); this.tell({ k: 'pop' }) } h.bub = 0 }
    }
    if (on[0] && chance(26)) this.bit('chip', [SX[0], 0.75, 0.6], 1, { v: 1.8, up: 2.4, s: 0.06, c: ['#ff8a2b', '#5cc46a', '#ffe1a8'], g: 9 })
    if (on[1] && chance(10)) this.bit('puff', [SX[1], 1.15, 0.2], 1, { v: 0.4, up: 0.9, s: 0.12, g: -0.5, life: 0.6 })
    if (on[2] && chance(9)) this.bit('puff', [SX[2] + 0.35, 1.75, -0.2], 1, { v: 0.15, up: 0.9, s: 0.16, g: -0.5, life: 0.8 })
    // Whoever is working keeps the beat: three at once is the whole band.
    if (run) { this.beatT += dt; if (this.beatT > 0.115) { this.beatT = 0; this.tell({ k: 'beat', n: this.beatN++, who: on }) } }
    this.party(dt, run)
    if (e) this.ending(e, dt)
    this.bits = this.bits.filter(b => { b.t += dt; b.v[1] -= b.g * dt; const drag = Math.exp(-dt * (b.k === 'paper' ? 1.6 : 0.8)); for (const i of [0, 1, 2] as const) { b.v[i] *= drag; b.p[i] += b.v[i] * dt } return b.t < b.life })
    if (this.word) this.word.t += dt
    this.jolt = near(this.jolt, 0, 9, dt); this.swing = Math.max(0, this.swing - dt)
    if (this.drag?.kind !== 'turn') { this.wantYaw = near(this.wantYaw, 0, 1.4, dt); this.wantPitch = near(this.wantPitch, 0, 1.4, dt) }
    this.yaw = near(this.yaw, this.wantYaw, 12, dt); this.pitch = near(this.pitch, this.wantPitch, 12, dt)
  }
  /** One dish: in your hand, in the air, or where the rules say it is. */
  private carry(b: Body, d: number, was: number, dt: number) {
    const { core, calm } = this, at = b.at === 'pile' ? 'pile' : (cooking(core.state.log, d, core.now)?.m ?? null), left = b.at
    if (at !== left) {
      b.from = b.p; b.k = 0; b.at = at; b.spin = calm ? 0 : at === null ? -1 : 1; b.hold = null
      // Off a station because its time was up, and not because of an undo.
      if (left !== null && core.now > was) { const s = this.place(d, left); this.bit(left === 1 ? 'fire' : 'puff', [s[0], s[1] + 0.4, s[2] + 0.2], 5, { v: 1, up: 0.8, s: 0.16, g: -0.4, life: 0.5, c: left === 1 ? ['#ffd23d', '#ff8a2b'] : ['#ffffff'] }) }
    }
    b.no = Math.max(0, b.no - dt); b.land = Math.max(0, b.land - dt * 3)
    if (b.hold) { b.p = b.p.map((x, i) => near(x, b.hold![i], 26, dt)) as unknown as V3; return }
    const to = this.place(d, at), before = b.k, tower = at === 'pile', fell = b.from[1] > 4
    // Onto a cook before a very short step is over.
    const j = cooking(core.state.log, d, core.now), fly = j ? Math.min(FLY, runsFor(j.to - j.from) * 0.7) : FLY
    b.k = Math.min(1, b.k + dt / (calm ? 0.16 : tower ? 0.55 : fly))
    const k = clamp(b.k, 0, 1), far = Math.hypot(to[0] - b.from[0], to[2] - b.from[2]), high = calm || fell ? 0 : tower ? 1 : Math.min(1.5, 0.35 + far * 0.32)
    b.p = [lerp(b.from[0], to[0], k), lerp(b.from[1], to[1], fell ? k * k : k) + 4 * k * (1 - k) * high, lerp(b.from[2], to[2], k)]
    if (before >= 1 || b.k < 1) return
    b.land = 1; b.spin = 0
    if (tower) { this.jolt = Math.max(this.jolt, 0.16); this.tell({ k: 'stack', n: ++this.pile!.up }) }
    else if (at !== null) this.tell({ k: 'land' })
    else if (this.isReady(d)) { this.guests[d].joy = 1; this.bit('star', [b.p[0], b.p[1] + 0.6, b.p[2]], 7, { v: 1.6, up: 2, s: 0.12, c: ['#ffd23d', '#ffef9e'], life: 0.8 }) }
    else this.bit('puff', [b.p[0], 0.15, b.p[2]], 5, { v: 1.5, up: 0.3, s: 0.1, life: 0.4, g: 0 })
  }
  /** The guests look at their own dish and nothing else, so they can't give anything away. */
  private party(dt: number, run: boolean) {
    const soon = clamp(1 - (this.k.time - this.core.now) / 5, 0, 1), e = this.act, T = this.t
    this.guests.forEach((g, d) => {
      const s = this.seat(d), b = this.bodies[d], eat = this.isReady(d) && b.k >= 1
      g.joy = near(g.joy, eat || e?.how === 'best' ? 1 : e?.how === 'late' ? 0 : g.joy * 0.98, 6, dt); g.lid = near(g.lid, eat && !e ? 1 : 0, 10, dt)
      const h = this.calm ? 0 : e ? (e.how === 'late' ? Math.abs(Math.sin(T * 13)) * 0.14 : Math.abs(Math.sin(T * 7 + d)) * (e.how === 'best' ? 0.5 : 0.25)) : eat ? Math.abs(Math.sin(T * 9)) * 0.04 : run ? soon * Math.abs(Math.sin(T * 15 + d)) * 0.07 : Math.sin(T * 1.7 + d * 2) * 0.02
      g.hop = near(g.hop, h, 30, dt); g.tx = near(g.tx, clamp((b.p[0] - s[0]) * 0.35, -1, 1), 9, dt); g.ty = near(g.ty, clamp((b.p[1] - 1.3) * 0.7, -1, 1), 9, dt)
    })
  }
  private ending(e: NonNullable<KitchenScene['act']>, dt: number) {
    const was = e.t
    e.t += dt
    if (e.how === 'late' && !this.calm && Math.floor(was * 3) !== Math.floor(e.t * 3) && e.t < 1.7) { this.jolt = 0.35; this.tell({ k: 'bang' }) }
    if (e.how === 'best' && was < 0.9 && e.t >= 0.9 && e.t < 1.2) this.paper(50)
    if (!e.told && e.t >= (this.calm ? 0.8 : ENDING[e.how])) { e.told = true; this.tell({ k: 'done' }) }
  }

  // ---------- painting ----------

  private look(asp: number) {
    const j = this.calm ? 0 : this.jolt, r = () => (j > 0.004 ? (this.rng() - 0.5) * j * 0.35 : 0), e = this.act, swing = this.swing > 0 && !this.calm ? Math.sin((1 - this.swing / 2.6) * Math.PI * 2) * 0.95 : 0
    const close = e && !this.calm ? Math.min(1, e.t * 2) * (e.how === 'best' ? 1 : 0.4) : 0, high = this.pile ? soft(clamp(this.pile.t, 0, 1)) : 0
    this.lens.look([r(), 0.8 + r() + high * 0.8, -0.45], this.yaw + (this.calm ? 0 : Math.sin(this.t * 0.5) * 0.035) + swing, TILT + this.pitch, 12.2 - close + high * 2, 0.52, asp, r() * 0.1)
  }
  /** Every solid of this moment, onto a brush. */
  solids(P: Brush) {
    this.world(P)
    if (this.glow !== null) P.draw('can', put(I, SX[this.glow], 0.012, 0.3, 0, 0, 0, 1.12, 0.02, 0.86), '#ffc83d', { glow: this.calm ? 0.8 : 0.6 + Math.sin(this.t * 5) * 0.3, shadow: false })
    this.kitchen(P); this.bodies.forEach((b, d) => this.dish(P, b, d))
    for (const b of this.bits) {
      const k = b.t / b.life, s = b.s * (b.k === 'puff' ? 0.6 + k : 1) * (k > 0.6 ? (1 - k) / 0.4 : 1), m = put(I, b.p[0], b.p[1], b.p[2], b.r * b.t, b.r * 0.7 * b.t, b.r * b.t * 0.5, s), f = { shadow: false, glow: b.k === 'fire' ? 1 : b.k === 'star' ? 0.7 : b.k === 'puff' ? 0.4 : b.k === 'paper' ? 0.2 : 0 }
      P.draw(b.k === 'chip' ? CHIP : b.k === 'paper' ? PAPER : b.k === 'star' ? 'star' : 'ball', m, b.c, f)
    }
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = this.flat ? null : painter()
    if (this.flat) { this.core.draw(c, w); return }
    // The graphics card is gone for good: keep the last picture, the tickets still work.
    if (!P) return
    const W = Math.round(c.canvas.width), H = Math.round(c.canvas.height), time = clamp(this.core.now / this.k.time, 0, 1), mood = this.late > 0.01 ? blend(EVE, LATE, this.late) : blend(DAY, EVE, time * time)
    this.look(w / h); this.solids(P); P.flush(this.lens, W, H, this.dark ? NIGHT(mood) : mood); copyTo(c, P, W, H, w, h); this.signs(c, w, h)
  }
  /** A round eye with a lid that closes over it. */
  private eye(P: Brush, at: Mat, r: number, lid: number, skin: V3 | string, lx: number, ly: number, big = 0.55) {
    P.draw('ball', mul(at, sz(r)), '#ffffff', { shine: 1, shadow: false })
    const g = mul(at, mul(turnY(lx * 0.55), turnX(-ly * 0.5)))
    P.draw('ball', put(g, 0, 0, r * 0.62, 0, 0, 0, r * big, r * big, r * 0.45), INK, { shine: 1, shadow: false }); P.draw('ball', put(g, -r * 0.18, r * 0.24, r * 0.98, 0, 0, 0, r * 0.15), '#ffffff', { glow: 1, shadow: false })
    P.draw('lid', put(at, 0, 0, 0, lerp(-1.3, 1.5, lid), 0, 0, r * 1.09), skin, { shine: 0.4, shadow: false })
  }
  private kitchen(P: Brush) {
    const T = this.calm ? 0 : this.t, log = this.core.state.log, on = STATIONS.map(m => !!busyAt(log, m, this.core.now)), run = this.core.moving, e = this.act, yay = e && e.how !== 'late' && !this.calm
    const shake = (m: Station) => (this.calm ? 0 : Math.sin(this.heads[m].no * 34) * this.heads[m].no * 0.25), hop = (m: Station) => (yay ? Math.abs(Math.sin(T * 7 + m)) * 0.3 : Math.max(0, this.calm ? 0 : Math.sin(this.heads[m].poke * 12) * this.heads[m].poke * 0.25))
    const mouth = (at: Mat, m: Station, w = 1) => { const g = e?.how === 'late' || this.heads[m].no > 0; P.draw('smile', put(at, 0, g ? -0.05 : 0.09, 0, 0, 0, g ? Math.PI : 0, 0.11 * w, 0.09 * w, 0.11), INK, { shadow: false }); if (on[m] && !g) P.draw('ball', put(at, 0, 0.0, -0.02, 0, 0, 0, 0.1 * w, 0.09 * w, 0.05), '#5c1a3a', { shadow: false }) }
    // A cook who is asked for too much at once turns red.
    const red = (m: Station, col: string) => mix(rgb(col), rgb('#ff4632'), clamp(this.heads[m].no * 1.2, 0, 0.6))
    const bubble = (at: Mat, m: Station) => { const r = Math.min(1.25, this.heads[m].bub) * 0.15; if (r > 0.015) P.draw('ball', mul(at, sz(r)), '#dff4ff', { shine: 1, alpha: 0.6, shadow: false }) }
    // The board and the cleaver.
    P.draw(box(0.78, 0.14, 0.55, 0.12), put(I, SX[0], 0.14, 0.35), '#4fb3f0'); P.draw(box(0.68, 0.07, 0.47, 0.06), put(I, SX[0], 0.33, 0.35), '#f2cc8f')
    const c0 = on[0] ? (run && !this.calm ? Math.abs(Math.sin(T * 10)) : 0.5) : 0, k0 = this.heads[0].up, C = put(I, SX[0] + shake(0) + (on[0] ? 0.05 : 0), 0.78 + k0 * 0.2 + c0 * 0.55 + hop(0), on[0] ? 0.42 : 0.1, lerp(-0.55, 0, k0), 0, on[0] ? 0.12 - c0 * 0.35 : lerp(0.1, 0, k0) + (yay ? Math.sin(T * 9) * 0.4 : 0))
    P.draw(BLADE, C, red(0, '#b9c7e2'), { shine: 1 }); P.draw(box(0.55, 0.035, 0.075, 0.03), put(C, -0.05, -0.32, 0), '#ffffff', { shine: 1 }); P.draw(box(0.34, 0.11, 0.11, 0.1), put(C, 0.82, 0.2, 0, 0, 0, 0.08), '#a35c2c', { shine: 0.6 }); P.draw('ball', put(C, 1.05, 0.22, 0.1, 0, 0, 0, 0.04), '#ffd23d', { shine: 1 })
    for (const k of [-1, 1]) { this.eye(P, put(C, -0.08 + k * 0.2, 0.08, 0.09), 0.14, this.heads[0].lid, '#8fa3cc', this.heads[0].tx, this.heads[0].ty); P.draw(box(0.12, 0.035, 0.03, 0.03), put(C, -0.08 + k * 0.2, 0.26, 0.14, 0, 0, k * 0.25), INK, { shadow: false }) }
    mouth(put(C, -0.08, -0.16, 0.09), 0); bubble(put(C, 0.04, -0.06, 0.2), 0)
    // The stove and its pan.
    const S = put(I, SX[1] + shake(1), hop(1), 0.1)
    P.draw(box(0.76, 0.3, 0.6, 0.16), put(S, 0, 0.3, 0), red(1, '#ff944d'), { shine: 0.6 }); P.draw('can', put(S, 0, 0.58, 0.05, 0, 0, 0, 0.42, 0.05, 0.42), on[1] ? '#ff6a3a' : '#7a4a3a', { glow: on[1] ? 0.7 : 0 })
    if (on[1]) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, f = 0.16 + (run ? Math.sin(T * 19 + i * 2) * 0.05 : 0); P.draw('cone', put(S, Math.cos(a) * 0.42, 0.6, 0.05 + Math.sin(a) * 0.42, 0, 0, 0, 0.09, f + 0.08, 0.09), i % 2 ? '#ffd23d' : '#ff7a36', { glow: 1, shadow: false }) }
    const toss = on[1] && run && !this.calm ? Math.sin(T * 10.7) : 0, F = put(S, 0, 0.68 + Math.max(0, toss) * 0.06, 0.08, toss * 0.16)
    P.draw(PAN, F, '#4b3d6e', { shine: 1 }); P.draw(box(0.4, 0.05, 0.08, 0.05), put(F, 0.82, 0.24, 0.45, 0, -0.65, 0.12), '#33284f')
    for (const k of [-1, 1]) this.eye(P, put(S, k * 0.24, 0.34, 0.58), 0.17, this.heads[1].lid, red(1, '#ff944d'), this.heads[1].tx, this.heads[1].ty)
    mouth(put(S, 0, 0.14, 0.61), 1, 1.2); bubble(put(S, 0.12, 0.26, 0.74), 1)
    // The oven, whose door is its mouth.
    const h = this.heads[2], puff = on[2] && run && !this.calm ? Math.sin(T * 9) * 0.03 : 0, O = put(I, SX[2] + shake(2), hop(2), 0, 0, 0, 0, 1 + puff, 0.86 - puff, 1 + puff), w = on[2] ? 1 : 0.45 + (e ? 0.4 : 0)
    P.draw(box(0.84, 0.86, 0.62, 0.22), put(O, 0, 0.88, -0.1), red(2, '#ff7fb0'), { shine: 0.6 }); P.draw(box(0.7, 0.42 * w + 0.06, 0.1, 0.1), put(O, 0, 0.56, 0.5), '#d8528a'); P.draw(box(0.6, 0.38 * w, 0.08, 0.08), put(O, 0, 0.56, 0.57), on[2] ? '#ff9a3d' : '#5c1a3a', { glow: on[2] ? 0.8 : 0, shadow: false })
    for (const x of [-0.42, -0.14, 0.14, 0.42]) P.draw(box(0.1, 0.075, 0.04, 0.04), put(O, x, 0.56 + 0.38 * w - 0.05, 0.64), '#ffffff', { shine: 0.9, shadow: false })
    P.draw('can', put(O, 0.35, 1.7, -0.25, 0, 0, 0, 0.16, 0.3, 0.16), '#d8528a')
    for (const k of [-1, 1]) { this.eye(P, put(O, k * 0.28, 1.34, 0.5), 0.2, h.lid, red(2, '#ff7fb0'), h.tx, h.ty); P.draw('ball', put(O, k * 0.6, 1.14, 0.5, 0, 0, 0, 0.11, 0.07, 0.04), '#ff4f8b', { shadow: false }) }
    bubble(put(O, 0.12, 1.12, 0.66), 2)
    this.bodies.forEach((_, d) => this.guest(P, d))
    // Lanterns over the table.
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 1.5, y = 3.5 + ((i - 3) / 3) ** 2 * 0.8 + Math.sin(T * 1.3 + i) * 0.03; P.draw('ball', put(I, x, y, -3.6, 0, 0, 0, 0.2, 0.24, 0.2), ['#ffd23d', '#ff8fb0', '#8fe0a8', '#8fd0ff'][i % 4], { glow: this.dark ? 1 : 0.55, shadow: false }) }
  }
  private guest(P: Brush, d: number) {
    const s = this.seat(d), g = this.guests[d], T = this.calm ? 0 : this.t, e = this.act, red = e?.how === 'late' ? 0.55 : 0, kind = (d + this.k.dishes[0].length) % 4
    const col = mix(rgb(['#f7b267', '#b79bff', '#7fd6a0', '#ffffff'][kind]), rgb('#ff4b3e'), red), dim = mix(rgb(['#d98a3a', '#8d6fe0', '#4fae78', '#d8dcec'][kind]), rgb('#c9302a'), red)
    const B = put(I, s[0], g.hop + 0.22, s[2], 0, Math.atan2(-s[0], 3.6 - s[2]) * 0.8, e && e.how !== 'late' ? Math.sin(T * 7 + d) * 0.12 : 0)
    P.draw('ball', put(B, 0, 0.2, 0, 0, 0, 0, 0.58, 0.72, 0.5), col); P.draw('ball', put(B, 0, 0.18, 0.12, 0, 0, 0, 0.42, 0.58, 0.42), kind === 3 ? '#ffd9e4' : '#fff2da')
    const chew = this.isReady(d) && this.bodies[d].k >= 1 && !this.calm ? Math.abs(Math.sin(T * 11)) * 0.05 : 0, H = put(B, 0, 1.2, 0.05, g.ty * -0.12, g.tx * 0.45, 0, 1 + chew, 1 - chew, 1)
    P.draw(box(0.6, 0.5, 0.48, 0.44), H, col, { shine: 0.3 })
    // A bear, a cat, a frog and a bunny.
    for (const k of [-1, 1]) {
      if (kind === 0) { P.draw('ball', put(H, k * 0.44, 0.42, 0, 0, 0, 0, 0.19, 0.19, 0.12), col); P.draw('ball', put(H, k * 0.44, 0.42, 0.08, 0, 0, 0, 0.11, 0.11, 0.08), '#ffd9b0', { shadow: false }) }
      if (kind === 1) P.draw('cone', put(H, k * 0.36, 0.36, 0, 0, 0, -k * 0.3, 0.2, 0.42, 0.12), dim)
      if (kind === 3) { const f = Math.sin(T * 2 + d + k) * 0.08; P.draw('ball', put(put(H, k * 0.2, 0.42, 0, 0, 0, -k * (0.18 + f)), 0, 0.38, 0, 0, 0, 0, 0.13, 0.44, 0.09), col); P.draw('ball', put(put(H, k * 0.2, 0.42, 0, 0, 0, -k * (0.18 + f)), 0, 0.38, 0.06, 0, 0, 0, 0.07, 0.34, 0.06), '#ffb3c7', { shadow: false }) }
      const up = kind === 2 ? 0.46 : 0.08
      this.eye(P, put(H, k * (kind === 2 ? 0.32 : 0.25), up, kind === 2 ? 0.14 : 0.4), kind === 2 ? 0.22 : 0.16, g.lid, col, g.tx, g.ty, 0.62)
      P.draw('ball', put(H, k * 0.44, -0.12, 0.36, 0, 0, 0, 0.1, 0.06, 0.06), '#ff7f96', { shadow: false })
      if (e?.how === 'late') P.draw(box(0.14, 0.035, 0.03, 0.03), put(H, k * 0.25, up + 0.2, 0.5, 0, 0, k * 0.45), INK, { shadow: false })
      // Hands: on the table with a fork, holding dinner, or in the air.
      const hold = this.isReady(d) && !e, air = e && e.how !== 'late'
      const hx = hold ? 0.38 : 0.66, hy = air ? 1.75 + Math.sin(T * 14 + k) * 0.12 : hold ? 0.86 : 0.22 + g.hop * 1.2, hz = hold ? 0.62 : air ? 0.1 : 0.55
      P.draw('ball', put(B, k * hx, hy, hz, 0, 0, 0, 0.17), dim)
      if (!hold && k > 0) { P.draw('can', put(B, k * hx, hy, hz + 0.04, 0, 0, 0, 0.03, 0.44, 0.03), '#d7dff0', { shine: 1 }); P.draw(box(0.08, 0.09, 0.02, 0.02), put(B, k * hx, hy + 0.46, hz + 0.04), '#d7dff0', { shine: 1 }) }
    }
    if (kind !== 2) P.draw('ball', put(H, 0, -0.06, 0.5, 0, 0, 0, 0.075, 0.055, 0.05), kind === 0 ? '#5a3420' : '#ff6f8f', { shadow: false })
    const sad = e?.how === 'late'
    P.draw('smile', put(H, 0, sad ? -0.3 : -0.12, 0.47, 0, 0, sad ? Math.PI : 0, 0.13 + g.joy * 0.05, 0.1 + g.joy * 0.05, 0.1), INK, { shadow: false })
  }

  private world(P: Brush) {
    const T = this.calm ? 0 : this.t, time = this.core.now / this.k.time
    // An island in the sky. The sun touches its edge at 7:00 exactly.
    const tilt = TILT, eye = 1 + 12 * Math.sin(tilt), drop = lerp(tilt - 0.15, tilt - 0.02, clamp(time, 0, 1)) + Math.max(0, time - 1) * 0.5
    P.draw('ball', put(I, -4.6, eye - 28 * Math.tan(drop), -17, 0, 0, 0, 1.15), mix(rgb('#fff09a'), rgb('#ff8a4a'), clamp(time, 0, 1)), { glow: 1, shadow: false })
    for (const [x, a, z, k] of [[-7.5, 0.05, -14, 0.8], [2.5, 0.16, -18, 0.8], [6.4, 0.09, -13, 0.7], [-1, 0.03, -15, 0.5]]) for (const [u, v, r] of [[-0.9, 0, 0.65], [0, 0.25, 0.95], [0.95, 0, 0.7]]) P.draw('ball', put(I, x + u * k + Math.sin(T * 0.2 + x) * 0.4, eye - (11 - z) * Math.tan(tilt - a) + v * k, z, 0, 0, 0, r * k, r * k * 0.7, r * k * 0.7), '#ffffff', { glow: this.dark ? 0.05 : 0.45, shadow: false })
    const hill = this.dark ? ['#4f8a5e', '#5f9f6a', '#b9824f'] : ['#5cbf5f', '#84d86b', '#d09a62']
    P.draw('ball', put(I, 0, -3.1, -0.6, 0, 0, 0, 6.6, 1.75, 6), hill[1], { shine: 0 }); P.draw('ball', put(I, 0, -4.1, -0.6, 0, 0, 0, 6.2, 2.4, 5.6), hill[2], { shine: 0, shadow: false })
    for (const [x, z, k] of [[-5, -2.8, 1], [5.1, -2.4, 0.85], [-4.4, -4, 0.7], [4.2, -4.2, 1]]) { const y = -3.1 + 1.75 * Math.sqrt(Math.max(0, 1 - (x / 6.6) ** 2 - ((z + 0.6) / 6) ** 2)), w = Math.sin(T * 1.4 + x) * 0.04; P.draw('can', put(I, x, y - 0.1, z, 0, 0, 0, 0.13, 0.6, 0.13), '#a5683a'); for (const [h, q] of [[0.8, 0.62], [1.35, 0.46]]) P.draw('ball', put(I, x + w * h, y + h * k, z, 0, 0, 0, q * k * 1.1), hill[0], { shine: 0.1 }) }
    P.draw(TABLE, put(I, 0, 0, 0.05, 0, 0, 0, 1.12, 1, 1), '#f0b878', { shine: 0.5 }); P.draw('can', put(I, 0, 0.004, 0.05, 0, 0, 0, 2.95, 0.012, 2.66), '#fff6e6'); P.draw('can', put(I, 0, -1.5, 0, 0, 0, 0, 0.8, 1.3, 0.8), '#c98a4a')
  }

  private dish(P: Brush, b: Body, d: number) {
    const log = this.core.state.log, did: [boolean, boolean, boolean] = [false, false, false], kind: Food = this.k.dishes[d], T = this.calm ? 0 : this.t, home = this.home(d), run = this.core.moving
    P.draw(PLATE, put(I, home[0], 0.02, home[2], 0, 0, 0, 1.06), '#ffffff', { shine: 0.9 })
    for (const j of log) if (j.d === d && j.to <= this.core.now) did[j.m] = true
    const j = b.at === 'pile' ? undefined : cooking(log, d, this.core.now), in3 = b.at === 2 && b.k >= 1
    const k = clamp(b.k, 0, 1), fly = b.k < 1 && !b.hold ? b.spin * soft(k) * Math.PI * 2 : 0, sq = this.calm ? 0 : Math.sin(b.land * 9) * b.land * 0.22
    let y = b.p[1], rx = fly, rz = b.no > 0 && !this.calm ? Math.sin(b.no * 38) * 0.22 : 0, ry = 0, s = b.hold ? 1.18 : 1, gap: number | undefined
    if (j && b.k >= 1 && j.m === 1 && run && !this.calm) { const q = (this.t * 1.7) % 1; y += Math.sin(q * Math.PI) * 0.75; rx = q * Math.PI * 2 }
    if (j && j.m === 0 && b.k >= 1) gap = clamp((this.core.now - j.from) / (j.to - j.from), 0, 1)
    if (in3) { s = 0.82; y -= 0.16 }
    if (b.hold) { rz = Math.sin(T * 9) * 0.12; ry = Math.sin(T * 3) * 0.3 }
    if (this.act && this.act.how !== 'late' && !this.calm) { y += Math.abs(Math.sin(T * 7 + d * 0.9)) * (this.act.how === 'best' ? 0.7 : 0.3); ry = this.act.how === 'best' ? T * 5 : 0 }
    // Turning about its own middle, not its feet.
    const M = mul(put(I, b.p[0], y + 0.34, b.p[2], rx, ry, rz, s * (1 + sq), s * (1 - sq), s * (1 + sq)), move(0, -0.34, 0))
    food(P, M, kind, did, gap)
  }

  /** Rings with the minutes left, z's, and the big words, flat on top. */
  private signs(c: CanvasRenderingContext2D, w: number, h: number) {
    const { log } = this.core.state, { now } = this.core, R = w / 26, text = (px: number) => { c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle' }
    const disc = (x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }, ring = (x: number, y: number, col: string, k: number) => { c.lineWidth = R * 0.32; c.strokeStyle = col; c.beginPath(); c.arc(x, y, R * 0.92, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke() }
    if (!this.act && !this.pile) for (const m of STATIONS) {
      const j = busyAt(log, m, now), p = this.lens.see([SX[m] - 0.75, m === 2 ? 1.75 : 1.5, 0.2]), x = Math.max(R * 1.3, p.x * w), y = p.y * h
      if (j) { disc(x, y + 2, R * 1.2, '#00000022'); disc(x, y, R * 1.2, '#ffffff'); ring(x, y, '#e2d9ff', 1); ring(x, y, DEEP[m], (j.to - now) / (j.to - j.from)); c.fillStyle = INK; text(R * 1.1); c.fillText(String(Math.ceil(j.to - now - 1e-6)), x, y + 1) }
      else if (this.heads[m].up < 0.15 && log.length && !this.calm) for (const i of [0, 1]) { const k = (this.t * 0.45 + i * 0.5) % 1, zx = x + w * 0.16 + k * 12, zy = y + 6 - k * 22; c.globalAlpha = Math.sin(k * Math.PI); text(R * (0.8 + k * 0.6)); c.lineWidth = 4; c.strokeStyle = '#fff'; c.fillStyle = INK; c.strokeText('z', zx, zy); c.fillText('z', zx, zy) }
      c.globalAlpha = 1
    }
    const big = (s: string, x: number, y: number, px: number, col: string) => { c.save(); c.translate(x, y); fat(c, s, px, col); c.restore() }
    if (this.pile?.up) { const sum = workOf(this.k, this.pile.m).slice(0, this.pile.up).reduce((a, x) => a + x.mins, 0), over = sum > this.k.time; big(`${sum} min${over ? '!' : ''}`, clamp(this.lens.see([SX[this.pile.m], 0.1, 1.6]).x * w, w * 0.22, w * 0.78), h * 0.9, w / 11, over ? '#ff8f8f' : '#ffd23d') }
    if (this.word) { const { t, s, c: col } = this.word, k = this.calm ? 1 : Math.min(1, t * 6), pop = k < 1 ? k * 1.3 : 1 + (this.calm ? 0 : Math.max(0, 0.3 - (t - 0.166) * 2)); big(s, w / 2, h * 0.9, (w / (s.length > 8 ? 8.6 : 7)) * pop, col) }
  }
}
const CHIP = box(1, 0.7, 0.8, 0.3), PAPER = box(0.9, 0.08, 0.6, 0.05)
const sz = (r: number): Mat => new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, 0, 0, 0, 1])
/** How tall the picture is for its width. */
export const sceneHeight = (w: number, flat: boolean) => (flat ? showHeight(w) : w / ASPECT)
