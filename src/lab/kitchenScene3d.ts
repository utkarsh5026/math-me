import { KitchenShow, type Tell } from '../components/kitchenShow'
import { word as say } from '../components/chaserArt'
import { busyAt, cooking, finished, nextOf, STATIONS, stepsOf, workOf, busiest, type Board, type Food, type Station } from '../lib/kitchen'
import { food } from './kitchenFood3d'
import { box, cut, I, mix, move, mul, put, rgb, spun, turnX, turnY, turnZ, type Mat, type Mood, type Painter, type V3 } from './solid3d'

/**
 * Kitchen in real 3D, for the lab. The timing, the waiting taps and undo come
 * from the real game's own show (kitchenShow.ts), which is never drawn here:
 * this only stages what it says. Two casts, one world.
 */
export type Look = 'dragon' | 'party'
export type Say = Tell | { k: 'grab' | 'drop' | 'poke' | 'pop' | 'spit' | 'boing' | 'cheer' | 'bang' } | { k: 'wrong'; m: Station } | { k: 'beat'; n: number; who: readonly boolean[] } | { k: 'fly'; m: Station } | { k: 'stack'; n: number }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, k: number) => a + (b - a) * k
const soft = (k: number) => k * k * (3 - 2 * k)
const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
const SKIN = ['#4fb3f0', '#ff944d', '#ff7fb0'] as const, DEEP = ['#2f86c4', '#dc6a20', '#d8528a'] as const
const INK = '#2a1f5c'
const SX = [-1.95, 0, 1.95] as const
const FLY = 0.46

interface Body { p: V3; from: V3; k: number; at: Station | null | 'pile'; spin: number; land: number; no: number; hold: V3 | null; tilt: number }
interface Head { up: number; jaw: number; lid: number; x: number; y: number; z: number; tx: number; ty: number; no: number; poke: number; gulp: number; bub: number; puff: number }
interface Guest { lid: number; hop: number; joy: number; tx: number; ty: number }
type Bit = { k: 'puff' | 'chip' | 'star' | 'fire' | 'paper'; p: [number, number, number]; v: [number, number, number]; t: number; life: number; s: number; c: V3; g: number; r: number }

const DAY: Mood = { sun: [0.86, 0.78, 0.64], sky: [0.44, 0.48, 0.56], floor: [0.32, 0.26, 0.28], top: rgb('#5fc4ff'), low: rgb('#d8f3ff'), light: [-0.5, 1, 0.62] }
const EVE: Mood = { sun: [0.98, 0.64, 0.4], sky: [0.44, 0.37, 0.5], floor: [0.38, 0.24, 0.3], top: rgb('#ff9a76'), low: rgb('#ffe0a0'), light: [-0.95, 0.72, 0.5] }
const LATE: Mood = { sun: [0.62, 0.48, 0.66], sky: [0.4, 0.32, 0.52], floor: [0.24, 0.17, 0.28], top: rgb('#5d4580'), low: rgb('#f08c86'), light: [-0.95, 0.72, 0.5] }
const NIGHT = (m: Mood): Mood => ({ ...m, sun: m.sun.map(x => x * 0.8) as unknown as V3, sky: m.sky.map(x => x * 0.78) as unknown as V3, floor: m.floor.map(x => x * 0.75) as unknown as V3, top: mix(m.top, rgb('#5a3558'), 0.9), low: mix(m.low, rgb('#a86a7c'), 0.62) })
const blend = (a: Mood, b: Mood, k: number): Mood => ({ sun: mix(a.sun, b.sun, k), sky: mix(a.sky, b.sky, k), floor: mix(a.floor, b.floor, k), top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), light: mix(a.light, b.light, k) })

const PLATE = spun('plate', [[0, 0], [0.34, 0], [0.4, 0.03], [0.56, 0.1], [0.58, 0.13], [0.54, 0.13], [0.4, 0.07], [0, 0.06]])
const TABLE = spun('table', [[0, -0.34], [2.9, -0.34], [3.05, -0.28], [3.1, -0.16], [3.05, -0.04], [2.95, 0], [0, 0]])
const PAN = spun('pan', [[0, 0], [0.5, 0], [0.58, 0.05], [0.68, 0.24], [0.64, 0.25], [0.54, 0.09], [0, 0.07]])
const BLADE = cut('blade', [[-0.62, -0.34], [0.44, -0.34], [0.52, -0.26], [0.52, 0.3], [0.44, 0.36], [-0.56, 0.36], [-0.64, 0.26]], 0.07)
const WING = cut('wing', [[0, 0.1], [0.5, 0.95], [1.5, 1.25], [1.28, 0.68], [1.42, 0.22], [0.98, 0.18], [0.9, -0.24], [0.5, -0.06], [0.1, -0.2]], 0.05)
const HAT = spun('hat', [[0, 0], [0.26, 0], [0.27, 0.24], [0.4, 0.34], [0.42, 0.5], [0.3, 0.62], [0, 0.66]])

export class Scene3 {
  readonly core: KitchenShow
  readonly board: Board
  look: Look
  calm = false
  dark = false
  tell: (e: Say) => void = () => {}
  private t = 0
  private readonly bodies: Body[]
  private readonly heads: Head[] = STATIONS.map(m => ({ up: 0, jaw: 0, lid: 1, x: SX[m], y: 0.6, z: 0, tx: 0, ty: 0, no: 0, poke: 0, gulp: 0, bub: m * 0.7, puff: 0 }))
  private readonly guests: Guest[]
  private bits: Bit[] = []
  private drag: { kind: 'dish'; d: number; from: { x: number; y: number; t: number }; far: number } | { kind: 'turn'; x: number; y: number; yaw: number; pitch: number; poke: Station | null; far: number } | null = null
  private yaw = 0
  private pitch = 0
  private wantYaw = 0
  private wantPitch = 0
  private spinT = 0
  private jolt = 0
  private finger: V3 | null = null
  private beatT = 0
  private beatN = 0
  private pile: { m: Station; t: number; said: number } | null = null
  private act: { how: 'best' | 'good' | 'late'; t: number } | null = null
  private words: { s: string; t: number; c: string }[] = []
  private P: Painter | null = null
  private late = 0
  private enter = 1

  constructor(board: Board, look: Look) {
    this.board = board; this.look = look
    this.core = new KitchenShow({ kitchen: board, calm: true, tell: e => this.hear(e) })
    this.bodies = board.dishes.map((_, d) => { const p = this.home(d); return { p: [p[0], p[1] + 4 + d, p[2]], from: [p[0], p[1] + 4 + d * 0.8, p[2]], k: -d * 0.22, at: null, spin: 0, land: 0, no: 0, hold: null, tilt: 0 } })
    this.guests = board.dishes.map(() => ({ lid: 0, hop: 0, joy: 0, tx: 0, ty: 0 }))
  }
  get over() { return this.act !== null }
  /** The ending has been seen. */
  get done() { return this.act !== null && this.act.t > (this.calm ? 0.8 : this.act.how === 'best' ? 3.2 : 2) }
  skip() { if (this.act) this.act.t = 9 }

  // ---------- what the game says ----------

  private hear(e: Tell) {
    if (e.k === 'on') { const h = this.heads[e.m]; h.gulp = 0.5; h.bub = 0 }
    if (e.k === 'off' && this.look === 'dragon') this.tell({ k: 'spit' })
    if (e.k === 'busy') { this.heads[e.m].no = 0.6; this.bodies[e.d].no = 0.5 }
    if (e.k === 'served') {
      this.act = { how: e.how, t: 0 }; this.words.push({ s: e.how === 'best' ? 'PERFECT!' : e.how === 'good' ? 'YUM!' : 'TOO LATE!', t: 0, c: e.how === 'late' ? '#ff9c9c' : '#ffd23d' })
      if (!this.calm) { if (e.how === 'late') this.jolt = 0.5; else { this.party(e.how === 'best' ? 70 : 22); if (e.how === 'best') this.spinT = 2.6 } }
      if (e.how !== 'late') this.tell({ k: 'cheer' })
    }
    if (e.k === 'send') { this.tell({ k: 'fly', m: e.m }); if (!this.calm) this.wantYaw = clamp(this.wantYaw - SX[e.m] * 0.03, -0.2, 0.2) }
    this.tell(e)
  }
  private home(d: number): V3 { const n = this.board.dishes.length; if (this.look === 'party') { const a = ((d + 0.5) / n - 0.5) * 1.75; return [Math.sin(a) * 2.5, 0.08, Math.cos(a) * 2.35 + 0.02] } return [((d + 0.5) / n - 0.5) * Math.min(5.5, n * 1.7), 0.09, 2.05] }
  private seat(d: number): V3 { const n = this.board.dishes.length, a = ((d + 0.5) / n - 0.5) * 2; return [Math.sin(a) * 3.55, 0, -Math.cos(a) * 3.25 + 0.15] }
  private isReady(d: number) { return finished(this.core.state.log, d, this.core.now) === stepsOf(this.board, d).length }
  /** Where a dish belongs right now. */
  private place(d: number, at: Body['at']): V3 {
    if (at === 'pile') { const w = workOf(this.board, this.pile!.m), i = w.findIndex(x => x.d === d); return i < 0 ? this.home(d) : [SX[this.pile!.m] + Math.sin(i * 2 + this.t * 2) * 0.05, 1.9 + i * 0.62, 0.45] }
    if (at === null) { if (this.look === 'party' && this.isReady(d)) { const s = this.seat(d); return [s[0] * 0.83, 0.95, s[2] * 0.83] } return this.home(d) }
    if (this.look === 'dragon') { const h = this.heads[at]; return at === 0 ? [SX[0], 0.5, 0.62] : at === 1 ? [SX[1], 0.38, 0.72] : [h.x, h.y - 0.05, h.z + 0.42] }
    return at === 0 ? [SX[0] - 0.05, 0.42, 0.4] : at === 1 ? [SX[1], 0.72, 0.28] : [SX[2], 0.42, 0.42]
  }

  // ---------- fingers ----------

  private seen(p: V3) { return this.P!.see(p) }
  private dishAt(x: number, y: number, asp: number) {
    let best = -1, far = 0.13
    this.bodies.forEach((b, d) => { if (b.at !== null) return; const q = this.seen([b.p[0], b.p[1] + 0.3, b.p[2]]), r = Math.hypot((q.x - x) * asp, q.y - y); if (r < far) { far = r; best = d } })
    return best
  }
  private stationAt(x: number, y: number, asp: number, r = 0.17): Station | null {
    let best: Station | null = null, far = r
    for (const m of STATIONS) { const h = this.heads[m], p: V3 = this.look === 'dragon' ? [h.x, h.y - 0.2, h.z + 0.3] : [SX[m], 0.8, 0.3], q = this.seen(p), k = Math.hypot((q.x - x) * asp, (q.y - y) * 0.75); if (k < far) { far = k; best = m } }
    return best
  }
  down(x: number, y: number, asp: number) {
    if (!this.P) return
    if (this.act) { this.skip(); return }
    if (this.pile) return
    const d = this.dishAt(x, y, asp)
    if (d >= 0) { this.drag = { kind: 'dish', d, from: { x, y, t: this.t }, far: 0 }; return }
    this.drag = { kind: 'turn', x, y, yaw: this.wantYaw, pitch: this.wantPitch, poke: this.stationAt(x, y, asp, 0.14), far: 0 }
  }
  moved(x: number, y: number, asp: number) {
    if (!this.P) return
    this.finger = this.P.under(x, y, [0, 1, 1])
    const g = this.drag
    if (!g) return
    if (g.kind === 'turn') { g.far = Math.max(g.far, Math.hypot((x - g.x) * asp, y - g.y)); if (g.far > 0.02) { this.wantYaw = clamp(g.yaw - (x - g.x) * 2.6, -1.25, 1.25); this.wantPitch = clamp(g.pitch + (y - g.y) * 1.2, -0.3, 0.55) } return }
    g.far = Math.max(g.far, Math.hypot((x - g.from.x) * asp, y - g.from.y))
    if (g.far < 0.025) return
    const b = this.bodies[g.d]
    if (!b.hold) this.tell({ k: 'grab' })
    const p = this.P.under(x, y, [0, 0.9, 1.5]); b.hold = [p[0], Math.max(0.15, p[1] - 0.3), p[2]]
  }
  up(x: number, y: number, asp: number) {
    const g = this.drag
    this.drag = null
    if (!g || !this.P) return
    if (g.kind === 'turn') {
      if (g.far > 0.02) return
      if (this.core.moving) { this.core.hurry(); return }
      if (g.poke !== null) { const h = this.heads[g.poke]; h.poke = 1; h.bub = 0; this.tell({ k: 'poke' }); if (g.poke === 1 && !this.calm) this.fire(h, 7) }
      return
    }
    const b = this.bodies[g.d], held = b.hold
    if (held) { b.p = held; b.from = held; b.k = 0; b.hold = null }
    if (!held) { this.core.tap(g.d); return }
    const m = this.stationAt(x, y, asp), quick = (g.from.y - y) / Math.max(0.05, this.t - g.from.t), next = nextOf(this.board, this.core.state.log, g.d)
    if (m === null ? quick > 0.9 : m === next || next === undefined) { this.core.tap(g.d); return }
    if (m === null) { this.tell({ k: 'drop' }); return }
    // The wrong station spits it straight back.
    this.heads[m].no = 0.6; b.no = 0.5; this.tell({ k: 'wrong', m })
  }
  leave() { this.finger = null }

  // ---------- moments, for the page and the lab's buttons ----------

  undo() { return this.core.undo() }
  proof() { this.pile = { m: busiest(this.board), t: 0, said: 0 }; const w = workOf(this.board, this.pile.m); w.forEach((x, i) => { const b = this.bodies[x.d]; b.from = b.p; b.at = 'pile'; b.k = -i * 0.9 }) }
  /** Only for the lab: plays an ending without cooking. */
  show(how: 'best' | 'good' | 'late') { this.act = null; this.late = how === 'late' ? 1 : 0; this.hear({ k: 'served', how }) }

  private bit(k: Bit['k'], p: V3, n: number, o: { v?: number; up?: number; s?: number; c?: readonly string[]; life?: number; g?: number; dir?: V3 } = {}) {
    if (this.calm) return
    const { v = 1, up = 1, s = 0.1, c = ['#ffffff'], life = 0.7, g = 5, dir = [0, 0, 0] } = o, r = () => Math.random() * 2 - 1
    for (let i = 0; i < n && this.bits.length < 130; i++) this.bits.push({ k, p: [p[0] + r() * 0.12, p[1] + r() * 0.08, p[2] + r() * 0.12], v: [r() * v + dir[0], Math.random() * up * 1.4 + up * 0.4 + dir[1], r() * v + dir[2]], t: 0, life: life * (0.7 + Math.random() * 0.6), s: s * (0.7 + Math.random() * 0.6), c: rgb(c[Math.floor(Math.random() * c.length)]), g, r: r() * 9 })
  }
  private party(n: number) { this.bit('paper', [0, 2.6, 0], n, { v: 4.2, up: 4.6, s: 0.1, c: ['#ff6b8b', '#ffd23d', '#5fd0ff', '#6ee7a0', '#b79bff'], life: 2.6, g: 3.6 }) }
  private fire(h: Head, n: number) { this.bit('fire', [h.x, h.y - 0.1, h.z + 0.75], n, { v: 0.5, up: 0.3, s: 0.17, life: 0.42, g: 0, dir: [0, -1.1, 1.3], c: ['#ffd23d', '#ff8a2b', '#ff5a36'] }) }

  // ---------- time ----------

  update(dt: number) {
    const { core } = this, was = core.now
    this.t += dt; if (this.enter > 0) this.enter = Math.max(0, this.enter - dt)
    core.update(dt)
    const log = core.state.log, run = core.moving, at3 = STATIONS.map(m => !!busyAt(log, m, core.now)), look = this.look
    this.late = near(this.late, core.now > this.board.time ? 1 : 0, 4, dt)
    // The dishes.
    this.bodies.forEach((b, d) => {
      const at = b.at === 'pile' ? 'pile' : (cooking(log, d, core.now)?.m ?? null), left = b.at
      if (at !== b.at) {
        b.from = b.p; b.k = 0; b.at = at; b.spin = this.calm ? 0 : at === null ? -1 : 1
        if (left !== null && left !== 'pile' && core.now > was) { const s = this.place(d, left); this.bit(left === 1 ? 'fire' : 'puff', [s[0], s[1] + 0.4, s[2] + 0.2], 5, { v: 1, up: 0.8, s: 0.16, g: -0.4, life: 0.5, c: left === 1 ? ['#ffd23d', '#ff8a2b'] : ['#ffffff'] }); if (left === 2) this.heads[2].jaw = 1.2 }
      }
      b.no = Math.max(0, b.no - dt); b.land = Math.max(0, b.land - dt * 3)
      if (b.hold) { b.p = b.p.map((x, i) => near(x, b.hold![i], 26, dt)) as unknown as V3; return }
      const to = this.place(d, at), before = b.k, pile = at === 'pile'
      b.k = Math.min(1, b.k + dt / (this.calm ? 0.16 : pile ? 0.55 : FLY))
      const k = clamp(b.k, 0, 1), far = Math.hypot(to[0] - b.from[0], to[2] - b.from[2]), high = this.calm ? 0 : pile ? 1 : Math.min(1.5, 0.35 + far * 0.32)
      b.p = [lerp(b.from[0], to[0], k), lerp(b.from[1], to[1], b.from[1] > 3 && !pile ? k * k : k) + (b.from[1] > 3 ? 0 : 4 * k * (1 - k) * high), lerp(b.from[2], to[2], k)]
      if (before < 1 && b.k >= 1) {
        b.land = 1; b.spin = 0
        if (pile) { this.jolt = Math.max(this.jolt, 0.16); this.tell({ k: 'stack', n: ++this.pile!.said }) }
        else if (at === null) { this.bit('puff', [b.p[0], 0.15, b.p[2]], 5, { v: 1.5, up: 0.3, s: 0.1, life: 0.4, g: 0 }); if (this.isReady(d) && left === null) this.guests[d].joy = 1; if (this.isReady(d)) { this.guests[d].joy = 1; this.bit('star', [b.p[0], b.p[1] + 0.6, b.p[2]], 7, { v: 1.6, up: 2, s: 0.12, c: ['#ffd23d', '#ffef9e'], life: 0.8 }) } }
        else { this.heads[at].gulp = 0.5; this.tell({ k: 'boing' }) }
      }
    })
    if (this.pile) this.pile.t += dt
    // The three who cook.
    for (const m of STATIONS) {
      const h = this.heads[m], on = at3[m], cook = on && run, T = this.t * (cook ? 1 : 0.35), e = this.act, wake = on || h.no > 0 || h.poke > 0.05 || !!e || this.pile?.m === m || this.bodies.some(b => b.at === m), calm = this.calm
      h.no = Math.max(0, h.no - dt); h.poke = Math.max(0, h.poke - dt * 1.1); h.gulp = Math.max(0, h.gulp - dt)
      h.up = near(h.up, wake ? 1 : 0, wake ? 13 : 3, dt); h.lid = near(h.lid, wake ? (e?.how === 'late' ? 0.45 : m === 0 ? 0.3 : 0.04) : 1, wake ? 16 : 5, dt)
      let x: number = SX[m], y = lerp(0.6, 1.85, h.up), z = lerp(0.35, -0.15, h.up), jaw = 0.05
      if (on && m === 0) { const c = calm ? 0.4 : Math.abs(Math.sin(T * 10)); y = 1.02 + c * 0.42; z = 0.12; jaw = 0.15 + c * 0.75 }
      if (on && m === 1) { y = 1.5 + (calm ? 0 : Math.sin(T * 14) * 0.03); z = -0.3; jaw = cook ? 0.8 : 0.25; if (cook && !calm && Math.random() < dt * 60) this.fire(h, 1) }
      if (on && m === 2) { y = 1.45 + (calm ? 0 : Math.abs(Math.sin(T * 7)) * 0.1); jaw = 0; if (cook && !calm && Math.random() < dt * 14) for (const s of [-1, 1]) this.bit('puff', [h.x + s * 0.4, h.y + 0.35, h.z], 1, { v: 0.2, up: 0.8, s: 0.14, g: -0.6, life: 0.7, dir: [s * 0.9, 0, 0] }) }
      const coming = this.bodies.find(b => b.at === m && b.k < 1)
      if (coming) { jaw = 1; y = Math.max(y, 1.6) }
      if (!on && !e && !calm) y += Math.sin(this.t * 1.5 + m * 2) * 0.03
      if (e && !calm) { if (e.how === 'late') { x += Math.sin(this.t * 2 + m * 2) * 0.08; y = 1.35 } else { y = 1.9 + Math.abs(Math.sin(this.t * 6 + m)) * (e.how === 'best' ? 0.4 : 0.15); jaw = 0.6 + Math.sin(this.t * 9 + m) * 0.3; if (e.how === 'best' && look === 'dragon' && e.t < 2.4 && Math.random() < dt * 22) this.bit('fire', [h.x, h.y + 0.6, h.z + 0.3], 1, { v: 0.6, up: 4, s: 0.24, g: 1, life: 0.6, c: ['#ffd23d', '#ff8a2b', '#ff5a36', '#ff9adf'] }) } }
      if (h.no > 0 && !calm) x += Math.sin(h.no * 34) * 0.14
      const pop = h.poke > 0 && !calm ? Math.sin(h.poke * 16) * h.poke * 0.12 : 0
      h.x = near(h.x, x, 18, dt); h.y = near(h.y, y + pop, on ? 26 : 12, dt); h.z = near(h.z, z, 14, dt); h.jaw = near(h.jaw, jaw, 24, dt); h.puff = near(h.puff, on && m === 2 && !coming ? 1 : 0, 12, dt)
      // They watch a dish in your hand, then one that is coming, then your finger.
      const held = this.bodies.find(b => b.hold), see = held?.p ?? coming?.p ?? (on ? [h.x, 0, 1.4] as V3 : this.finger ?? [0, 0.8, 4] as V3)
      h.tx = near(h.tx, clamp((see[0] - h.x) * 0.5, -1, 1), 10, dt); h.ty = near(h.ty, clamp((see[1] + 0.3 - h.y) * 0.6, -1, 1), 10, dt)
      // A bubble grows while they sleep, and pops when they wake.
      if (h.up < 0.2 && log.length && !calm) { h.bub += dt * 0.5; if (h.bub > 1.6) h.bub = 0.1 } else { if (h.bub > 0.6) { this.bit('puff', [h.x + 0.2, h.y + 0.1, h.z + 0.6], 4, { v: 1, up: 0.5, s: 0.06, g: 0, life: 0.3 }); this.tell({ k: 'pop' }) } h.bub = 0 }
    }
    if (run && at3[0] && !this.calm && Math.random() < dt * 26) { const s = this.place(0, 0); this.bit('chip', [s[0], s[1] + 0.3, s[2] + 0.2], 1, { v: 1.8, up: 2.4, s: 0.06, c: ['#ff8a2b', '#5cc46a', '#ffe1a8'], g: 9 }) }
    if (run && at3[2] && look === 'party' && !this.calm && Math.random() < dt * 9) this.bit('puff', [SX[2] + 0.35, 1.9, -0.2], 1, { v: 0.15, up: 0.9, s: 0.16, g: -0.5, life: 0.8 })
    // Whoever is working keeps the beat: three at once is the whole band.
    if (run) { this.beatT += dt; if (this.beatT > 0.115) { this.beatT = 0; this.tell({ k: 'beat', n: this.beatN++, who: at3 }) } }
    // The guests.
    const soon = clamp(1 - (this.board.time - core.now) / 5, 0, 1)
    this.guests.forEach((g, d) => {
      const s = this.seat(d), b = this.bodies[d], e = this.act, eat = this.isReady(d) && b.k >= 1
      g.joy = near(g.joy, eat || e?.how === 'best' ? 1 : e?.how === 'late' ? 0 : g.joy * 0.98, 6, dt)
      g.lid = near(g.lid, eat && !e ? 1 : 0, 10, dt)
      const h = this.calm ? 0 : e ? (e.how === 'late' ? Math.abs(Math.sin(this.t * 13)) * 0.14 : Math.abs(Math.sin(this.t * 7 + d)) * (e.how === 'best' ? 0.55 : 0.25)) : eat ? Math.abs(Math.sin(this.t * 9)) * 0.04 : run ? soon * Math.abs(Math.sin(this.t * 15 + d)) * 0.07 : Math.sin(this.t * 1.7 + d * 2) * 0.02
      g.hop = near(g.hop, h, 30, dt)
      g.tx = near(g.tx, clamp((b.p[0] - s[0]) * 0.35, -1, 1), 9, dt); g.ty = near(g.ty, clamp((b.p[1] - 1.3) * 0.7, -1, 1), 9, dt)
    })
    if (this.act) { const e = this.act, k = e.t; e.t += dt; if (e.how === 'late' && look === 'party' && !this.calm && Math.floor(k * 3) !== Math.floor(e.t * 3) && e.t < 1.7) { this.jolt = 0.35; this.tell({ k: 'bang' }) } if (e.how === 'best' && k < 0.9 && e.t >= 0.9) this.party(this.calm ? 0 : 50) }
    this.bits = this.bits.filter(b => { b.t += dt; b.v[1] -= b.g * dt; const drag = Math.exp(-dt * (b.k === 'paper' ? 1.6 : 0.8)); for (const i of [0, 1, 2] as const) { b.v[i] *= drag; b.p[i] += b.v[i] * dt } return b.t < b.life })
    this.words = this.words.filter(w => (w.t += dt) < 2.2)
    this.jolt = near(this.jolt, 0, 9, dt); this.spinT = Math.max(0, this.spinT - dt)
    if (this.drag?.kind !== 'turn') { this.wantYaw = near(this.wantYaw, 0, 1.4, dt); this.wantPitch = near(this.wantPitch, 0, 1.4, dt) }
    this.yaw = near(this.yaw, this.wantYaw, 12, dt); this.pitch = near(this.pitch, this.wantPitch, 12, dt)
  }

  // ---------- painting ----------

  /** A round eye with a lid that closes over it. */
  private eye(P: Painter, at: Mat, r: number, lid: number, skin: V3 | string, lx: number, ly: number, big = 0.55) {
    P.draw('ball', mul(at, sz(r)), '#ffffff', { shine: 1, shadow: false })
    const g = mul(at, mul(turnY(lx * 0.55), turnX(-ly * 0.5)))
    P.draw('ball', put(g, 0, 0, r * 0.62, 0, 0, 0, r * big, r * big, r * 0.45), INK, { shine: 1, shadow: false }); P.draw('ball', put(g, -r * 0.18, r * 0.24, r * 0.98, 0, 0, 0, r * 0.15), '#ffffff', { glow: 1, shadow: false })
    P.draw('lid', put(at, 0, 0, 0, lerp(-1.3, 1.5, lid), 0, 0, r * 1.09), skin, { shine: 0.4, shadow: false })
  }
  private skin(m: Station): V3 { const h = this.heads[m], hot = h.puff * (0.35 + Math.sin(this.t * 9) * 0.15) + (h.no > 0 ? 0.35 : 0); return mix(rgb(SKIN[m]), rgb('#ff5236'), clamp(hot, 0, 0.7)) }

  private dragon(P: Painter) {
    const T = this.calm ? 0 : this.t, breath = Math.sin(T * 1.6) * 0.02, joy = this.act && this.act.how !== 'late'
    const B = put(I, 0, 0.35, -2.1, 0, 0, 0, 1 + breath, 1 - breath, 1)
    P.draw('ball', put(B, 0, 0.3, 0, 0, 0, 0, 1.75, 1.5, 1.2), '#8f6bea', { shine: 0.5 }); P.draw('ball', put(B, 0, 0.18, 0.36, 0, 0, 0, 1.28, 1.2, 0.95), '#ffe9b8', { shine: 0.3 })
    for (const s of [-1, 1]) { const f = (joy ? Math.sin(T * 16) * 0.5 : Math.sin(T * 1.6) * 0.08) + 0.15; P.draw(WING, s > 0 ? put(B, 1.2, 0.9, -0.5, 0, -0.35, f) : mul(put(B, -1.2, 0.9, -0.5, 0, 0.35, -f), turnY(Math.PI)), '#c9a8ff', { shine: 0.4 }) }
    for (let i = 0; i < 9; i++) { const a = i / 8, w = Math.sin(T * (joy ? 9 : 1.8) - a * 3) * 0.3 * a; P.draw('ball', put(I, 1.4 + a * 1.6, 0.1 + a * a * 2.3, -2.7 + a * 0.3 + w, 0, 0, 0, 0.42 - a * 0.28), '#9d7df0') }
    P.draw('star', put(I, 3.05, 2.65, -2.35 + Math.sin(T * (joy ? 9 : 1.8) - 3) * 0.3, 0, 0.4, T * 0.5, 0.34), '#ffd23d', { shine: 0.8 })
    for (const m of STATIONS) this.neckAndHead(P, m)
    // What they cook on: a stump, a hot stone, and nothing at all for the one who swallows.
    P.draw('can', put(I, SX[0], 0, 0.62, 0, 0, 0, 0.62, 0.46, 0.5), '#b9793f'); P.draw('can', put(I, SX[0], 0.44, 0.62, 0, 0, 0, 0.55, 0.05, 0.43), '#f0c98c')
    const hot = busyAt(this.core.state.log, 1, this.core.now) ? 1 : 0
    P.draw(box(0.66, 0.15, 0.48, 0.14), put(I, 0, 0.15, 0.72), '#7d7391'); P.draw(box(0.56, 0.05, 0.38, 0.05), put(I, 0, 0.31, 0.72), mix(rgb('#5a5070'), rgb('#ff7a3d'), hot * 0.75), { glow: hot * 0.6 })
    P.draw(PLATE, put(I, SX[2], 0, 0.72, 0, 0, 0, 1.05), '#ffd0e2', { shine: 0.8 })
  }
  private neckAndHead(P: Painter, m: Station) {
    const h = this.heads[m], s = this.skin(m), deep = DEEP[m], root: V3 = [SX[m] * 0.42, 1.15, -1.9], mid: V3 = [SX[m] * 0.95, lerp(2.0, 2.5, h.up), -1.75], end: V3 = [h.x, h.y, h.z - 0.32]
    for (let i = 0; i < 11; i++) {
      const k = i / 10, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k, p: V3 = [0, 1, 2].map(j => root[j] * a + mid[j] * b + end[j] * c) as unknown as V3, r = lerp(0.46, 0.33, k)
      P.draw('ball', put(I, p[0], p[1], p[2], 0, 0, 0, r), mix(rgb('#9d7df0'), s, clamp(k * 1.5 - 0.2, 0, 1)), { shine: 0.45 })
      if (i % 2 && i < 10) P.draw('cone', put(I, p[0], p[1] + r * 0.75, p[2] - r * 0.4, -0.7, 0, 0, 0.12, 0.24, 0.12), '#ffd23d')
    }
    const sleep = 1 - h.up, busy = this.calm ? 0 : h.puff, sq = 1 + busy * (0.12 + Math.sin(this.t * 14) * 0.05) + (h.gulp > 0 && !this.calm ? Math.sin(h.gulp * 12) * 0.08 : 0)
    const H = put(I, h.x, h.y, h.z, 0.12 + sleep * 0.15 - (this.act && this.act.how !== 'late' ? 0.25 : 0) + (m === 1 && h.jaw > 0.5 && !this.act ? 0.28 : 0), h.tx * 0.32, h.no > 0 && !this.calm ? Math.sin(h.no * 34) * 0.16 : sleep * (m - 1) * 0.12, sq * 1.2, 1.2 / Math.sqrt(sq), sq * 1.2)
    P.draw(box(0.47, 0.33, 0.42, 0.3), put(H, 0, 0.12, 0), s, { shine: 0.5 })
    const U = put(H, 0, 0.0, 0.2, -h.jaw * 0.22)
    P.draw(box(0.39, 0.17, 0.38, 0.16), put(U, 0, 0.02, 0.26), s, { shine: 0.5 }); for (const k of [-1, 1]) { P.draw('ball', put(U, k * 0.15, 0.16, 0.56, 0, 0, 0, 0.075, 0.06, 0.07), s); P.draw('ball', put(U, k * 0.15, 0.17, 0.62, 0, 0, 0, 0.03), deep, { shadow: false }) }
    for (const x of m === 0 ? [-0.27, -0.09, 0.09, 0.27] : [-0.26, 0.26]) P.draw('cone', put(U, x, -0.12, 0.52, Math.PI, 0, 0, m === 0 ? 0.085 : 0.065, m === 0 ? 0.17 : 0.15, 0.05), '#ffffff', { shine: 0.9, shadow: false })
    P.draw(box(0.35, 0.1, 0.36, 0.1), put(put(H, 0, -0.13, 0.12, h.jaw * 0.62), 0, -0.06, 0.3), deep, { shine: 0.4 })
    if (h.jaw > 0.12) { P.draw('ball', put(put(H, 0, -0.13, 0.12, h.jaw * 0.62), 0, 0.05, 0.32, 0, 0, 0, 0.19, 0.06, 0.28), '#ff5f7e', { shine: 0.9, shadow: false }); P.draw('ball', put(H, 0, -0.08, 0.24, 0, 0, 0, 0.32, 0.17, 0.2), '#5c1a3a', { shadow: false }) }
    if (h.puff > 0.05) for (const k of [-1, 1]) P.draw('ball', put(H, k * 0.38, -0.08, 0.26, 0, 0, 0, 0.27 * h.puff), s, { shine: 0.5, glow: 0.25 * h.puff })
    // No two have the same face: one has a brow, one is wide-eyed under a chef's hat, one has a single big eye.
    if (m === 2) { this.eye(P, put(H, 0, 0.42, 0.2), 0.3, h.lid, s, h.tx, h.ty, 0.5); for (const k of [-1, 0, 1]) P.draw('cone', put(put(H, 0, 0.42, 0.2, 0, 0, -k * 0.5), 0, 0.3, 0, 0, 0, 0, 0.045, 0.2, 0.045), deep) }
    else for (const k of [-1, 1]) this.eye(P, put(H, k * 0.22, 0.42, 0.18), m === 1 ? (k < 0 ? 0.2 : 0.24) : 0.19, h.lid, s, h.tx, h.ty)
    if (m === 0) for (const k of [-1, 1]) P.draw(box(0.16, 0.045, 0.06, 0.04), put(H, k * 0.23, 0.64 - (h.no > 0 ? 0.07 : 0), 0.3, 0, 0, k * (h.no > 0 ? 0.5 : 0.18)), deep)
    if (m === 1) P.draw(HAT, put(H, 0, 0.42, -0.14, -0.22, 0, 0.1), '#ffffff', { shine: 0.2 })
    else for (const k of [-1, 1]) P.draw('cone', put(H, k * 0.33, 0.36, -0.16, -0.4, 0, -k * 0.45, 0.1, 0.4, 0.1), '#ffe9b8', { shine: 0.7 })
    for (const k of [-1, 1]) P.draw('ball', put(H, k * 0.5, 0.12, -0.14, 0, k * 0.5, k * (0.4 + (this.calm ? 0 : Math.sin(this.t * 3 + m) * 0.08)), 0.2, 0.11, 0.05), deep)
    if (h.bub > 0.1) P.draw('ball', put(H, 0.16, 0.16, 0.66, 0, 0, 0, 0.2 * Math.min(1.25, h.bub)), '#dff4ff', { shine: 1, alpha: 0.6, shadow: false })
  }

  private kitchen(P: Painter) {
    const T = this.calm ? 0 : this.t, log = this.core.state.log, on = STATIONS.map(m => !!busyAt(log, m, this.core.now)), run = this.core.moving, e = this.act, yay = e && e.how !== 'late' && !this.calm
    const shake = (m: Station) => (this.calm ? 0 : Math.sin(this.heads[m].no * 34) * this.heads[m].no * 0.25), hop = (m: Station) => (yay ? Math.abs(Math.sin(T * 7 + m)) * 0.3 : Math.max(0, this.calm ? 0 : Math.sin(this.heads[m].poke * 12) * this.heads[m].poke * 0.25))
    const mouth = (at: Mat, m: Station, w = 1) => { const g = e?.how === 'late' || this.heads[m].no > 0; P.draw('smile', put(at, 0, g ? -0.05 : 0.09, 0, 0, 0, g ? Math.PI : 0, 0.11 * w, 0.09 * w, 0.11), INK, { shadow: false }); if (on[m] && !g) P.draw('ball', put(at, 0, 0.0, -0.02, 0, 0, 0, 0.1 * w, 0.09 * w, 0.05), '#5c1a3a', { shadow: false }) }
    // The board and the cleaver.
    P.draw(box(0.78, 0.14, 0.55, 0.12), put(I, SX[0], 0.14, 0.35), '#4fb3f0'); P.draw(box(0.68, 0.07, 0.47, 0.06), put(I, SX[0], 0.33, 0.35), '#f2cc8f')
    const c0 = on[0] ? (run && !this.calm ? Math.abs(Math.sin(T * 10)) : 0.5) : 0, k0 = this.heads[0].up, C = put(I, SX[0] + shake(0) + (on[0] ? 0.05 : 0), 0.78 + k0 * 0.2 + c0 * 0.55 + hop(0), on[0] ? 0.42 : 0.1, lerp(-0.55, 0, k0), 0, on[0] ? 0.12 - c0 * 0.35 : lerp(0.1, 0, k0) + (yay ? Math.sin(T * 9) * 0.4 : 0))
    P.draw(BLADE, C, '#b9c7e2', { shine: 1 }); P.draw(box(0.55, 0.035, 0.075, 0.03), put(C, -0.05, -0.32, 0), '#ffffff', { shine: 1 }); P.draw(box(0.34, 0.11, 0.11, 0.1), put(C, 0.82, 0.2, 0, 0, 0, 0.08), '#a35c2c', { shine: 0.6 }); P.draw('ball', put(C, 1.05, 0.22, 0.1, 0, 0, 0, 0.04), '#ffd23d', { shine: 1 })
    for (const k of [-1, 1]) { this.eye(P, put(C, -0.08 + k * 0.2, 0.08, 0.09), 0.14, this.heads[0].lid, '#8fa3cc', this.heads[0].tx, this.heads[0].ty); P.draw(box(0.12, 0.035, 0.03, 0.03), put(C, -0.08 + k * 0.2, 0.26, 0.14, 0, 0, k * 0.25), INK, { shadow: false }) }
    mouth(put(C, -0.08, -0.16, 0.09), 0)
    // The stove and its pan.
    const S = put(I, SX[1] + shake(1), hop(1), 0.1)
    P.draw(box(0.76, 0.3, 0.6, 0.16), put(S, 0, 0.3, 0), '#ff944d', { shine: 0.6 }); P.draw('can', put(S, 0, 0.58, 0.05, 0, 0, 0, 0.42, 0.05, 0.42), on[1] ? '#ff6a3a' : '#7a4a3a', { glow: on[1] ? 0.7 : 0 })
    if (on[1]) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, f = 0.16 + (run ? Math.sin(T * 19 + i * 2) * 0.05 : 0); P.draw('cone', put(S, Math.cos(a) * 0.42, 0.6, 0.05 + Math.sin(a) * 0.42, 0, 0, 0, 0.09, f + 0.08, 0.09), i % 2 ? '#ffd23d' : '#ff7a36', { glow: 1, shadow: false }) }
    const toss = on[1] && run && !this.calm ? Math.sin(T * 10.7) : 0, F = put(S, 0, 0.68 + Math.max(0, toss) * 0.06, 0.08, toss * 0.16)
    P.draw(PAN, F, '#4b3d6e', { shine: 1 }); P.draw(box(0.4, 0.05, 0.08, 0.05), put(F, 0.82, 0.24, 0.45, 0, -0.65, 0.12), '#33284f')
    for (const k of [-1, 1]) this.eye(P, put(S, k * 0.24, 0.34, 0.58), 0.17, this.heads[1].lid, '#ff944d', this.heads[1].tx, this.heads[1].ty)
    mouth(put(S, 0, 0.14, 0.61), 1, 1.2)
    // The oven, whose door is its mouth.
    const h = this.heads[2], puff = on[2] && run && !this.calm ? Math.sin(T * 9) * 0.03 : 0, O = put(I, SX[2] + shake(2), hop(2), 0, 0, 0, 0, 1 + puff, 0.86 - puff, 1 + puff), w = on[2] ? 1 : 0.45 + (e ? 0.4 : 0)
    P.draw(box(0.84, 0.86, 0.62, 0.22), put(O, 0, 0.88, -0.1), '#ff7fb0', { shine: 0.6 }); P.draw(box(0.7, 0.42 * w + 0.06, 0.1, 0.1), put(O, 0, 0.56, 0.5), '#d8528a'); P.draw(box(0.6, 0.38 * w, 0.08, 0.08), put(O, 0, 0.56, 0.57), on[2] ? '#ff9a3d' : '#5c1a3a', { glow: on[2] ? 0.8 : 0, shadow: false })
    for (const x of [-0.42, -0.14, 0.14, 0.42]) P.draw(box(0.1, 0.075, 0.04, 0.04), put(O, x, 0.56 + 0.38 * w - 0.05, 0.64), '#ffffff', { shine: 0.9, shadow: false })
    P.draw('can', put(O, 0.35, 1.7, -0.25, 0, 0, 0, 0.16, 0.3, 0.16), '#d8528a')
    for (const k of [-1, 1]) { this.eye(P, put(O, k * 0.28, 1.34, 0.5), 0.2, h.lid, '#ff7fb0', h.tx, h.ty); P.draw('ball', put(O, k * 0.6, 1.14, 0.5, 0, 0, 0, 0.11, 0.07, 0.04), '#ff4f8b', { shadow: false }) }
    this.bodies.forEach((_, d) => this.guest(P, d))
    // Lanterns over the table.
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 1.5, y = 3.5 + ((i - 3) / 3) ** 2 * 0.8 + Math.sin(T * 1.3 + i) * 0.03; P.draw('ball', put(I, x, y, -3.6, 0, 0, 0, 0.2, 0.24, 0.2), ['#ffd23d', '#ff8fb0', '#8fe0a8', '#8fd0ff'][i % 4], { glow: this.dark ? 1 : 0.55, shadow: false }) }
  }
  private guest(P: Painter, d: number) {
    const s = this.seat(d), g = this.guests[d], T = this.calm ? 0 : this.t, e = this.act, red = e?.how === 'late' ? 0.55 : 0, kind = (d + this.board.dishes[0].length) % 4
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

  private get tilt() { return this.look === 'party' ? 0.45 : 0.36 }
  private world(P: Painter) {
    const late = this.late, T = this.calm ? 0 : this.t, time = this.core.now / this.board.time
    // An island in the sky. The sun touches its edge at 7:00 exactly.
    const tilt = this.tilt, eye = 1 + 12 * Math.sin(tilt), drop = lerp(tilt - 0.15, tilt - 0.02, clamp(time, 0, 1)) + Math.max(0, time - 1) * 0.5
    P.draw('ball', put(I, -4.6, eye - 28 * Math.tan(drop), -17, 0, 0, 0, 1.15), mix(rgb('#fff09a'), rgb('#ff8a4a'), clamp(time, 0, 1)), { glow: 1, shadow: false })
    for (const [x, a, z, k] of [[-7.5, 0.05, -14, 0.8], [2.5, 0.16, -18, 0.8], [6.4, 0.09, -13, 0.7], [-1, 0.03, -15, 0.5]]) for (const [u, v, r] of [[-0.9, 0, 0.65], [0, 0.25, 0.95], [0.95, 0, 0.7]]) P.draw('ball', put(I, x + u * k + Math.sin(T * 0.2 + x) * 0.4, eye - (11 - z) * Math.tan(tilt - a) + v * k, z, 0, 0, 0, r * k, r * k * 0.7, r * k * 0.7), '#ffffff', { glow: this.dark ? 0.05 : 0.45, shadow: false })
    const hill = this.dark ? ['#4f8a5e', '#5f9f6a', '#b9824f'] : ['#5cbf5f', '#84d86b', '#d09a62']
    P.draw('ball', put(I, 0, -3.1, -0.6, 0, 0, 0, 6.6, 1.75, 6), hill[1], { shine: 0 }); P.draw('ball', put(I, 0, -4.1, -0.6, 0, 0, 0, 6.2, 2.4, 5.6), hill[2], { shine: 0, shadow: false })
    for (const [x, z, k] of [[-5, -2.8, 1], [5.1, -2.4, 0.85], [-4.4, -4, 0.7], [4.2, -4.2, 1]]) { const y = -3.1 + 1.75 * Math.sqrt(Math.max(0, 1 - (x / 6.6) ** 2 - ((z + 0.6) / 6) ** 2)), w = Math.sin(T * 1.4 + x) * 0.04; P.draw('can', put(I, x, y - 0.1, z, 0, 0, 0, 0.13, 0.6, 0.13), '#a5683a'); for (const [h, q] of [[0.8, 0.62], [1.35, 0.46]]) P.draw('ball', put(I, x + w * h, y + h * k, z, 0, 0, 0, q * k * 1.1), hill[0], { shine: 0.1 }) }
    if (this.look === 'party') { P.draw(TABLE, put(I, 0, 0, 0.05, 0, 0, 0, 1.12, 1, 1), '#f0b878', { shine: 0.5 }); P.draw('can', put(I, 0, 0.004, 0.05, 0, 0, 0, 2.95, 0.012, 2.66), '#fff6e6'); P.draw('can', put(I, 0, -1.5, 0, 0, 0, 0, 0.8, 1.3, 0.8), '#c98a4a') }
    else { P.draw(box(3.3, 0.2, 1.4, 0.18), put(I, 0, -0.2, 1.3), '#f0b878', { shine: 0.5 }); P.draw(box(3.12, 0.02, 1.24, 0.02), put(I, 0, 0.004, 1.3), '#fff6e6'); for (const x of [-1, 1]) for (const z of [0.3, 2.4]) P.draw('can', put(I, x * 2.8, -1.4, z, 0, 0, 0, 0.2, 1.1, 0.2), '#c98a4a') }
    return late
  }

  /** Paints the solids. */
  paint(P: Painter, w: number, h: number) {
    this.P = P
    const time = clamp(this.core.now / this.board.time, 0, 1), spin = this.spinT > 0 && !this.calm ? Math.sin((1 - this.spinT / 2.6) * Math.PI * 2) * 0.95 : 0, j = this.calm ? 0 : this.jolt, r = () => (Math.random() - 0.5) * j * 0.35, asp = w / h, party = this.look === 'party'
    const idle = this.calm ? 0 : Math.sin(this.t * 0.5) * 0.035, e = this.act, close = e && !this.calm ? Math.min(1, e.t * 2) * (e.how === 'best' ? 1.1 : 0.4) : 0, high = this.pile ? Math.min(1, this.pile.t) : 0
    P.look([r(), (party ? 0.8 : 1.12) + r() + high * 0.9, (party ? -0.45 : 0.25)], this.yaw + idle + spin, this.tilt + this.pitch, (party ? 12.2 : 11.7) - close + high * 2, 0.52, asp, r() * 0.1)
    this.world(P); if (party) this.kitchen(P); else this.dragon(P)
    this.bodies.forEach((b, d) => this.dish(P, b, d))
    for (const b of this.bits) {
      const k = b.t / b.life, s = b.s * (b.k === 'puff' ? 0.6 + k : 1) * (k > 0.6 ? (1 - k) / 0.4 : 1), m = put(I, b.p[0], b.p[1], b.p[2], b.r * b.t, b.r * 0.7 * b.t, b.r * b.t * 0.5, s)
      if (b.k === 'chip') P.draw(box(1, 0.7, 0.8, 0.3), m, b.c, { shadow: false }); else if (b.k === 'paper') P.draw(box(0.9, 0.08, 0.6, 0.05), m, b.c, { shadow: false, glow: 0.2 }); else if (b.k === 'star') P.draw('star', m, b.c, { glow: 0.7, shadow: false }); else P.draw('ball', m, b.c, { glow: b.k === 'fire' ? 1 : 0.4, shadow: false })
    }
    const mood = this.late > 0.01 ? blend(EVE, LATE, this.late) : blend(DAY, EVE, time * time)
    P.flush(w, h, this.dark ? NIGHT(mood) : mood)
  }
  private dish(P: Painter, b: Body, d: number) {
    const log = this.core.state.log, did: [boolean, boolean, boolean] = [false, false, false], kind: Food = this.board.dishes[d], T = this.calm ? 0 : this.t, home = this.home(d), run = this.core.moving
    P.draw(PLATE, put(I, home[0], 0.02, home[2], 0, 0, 0, 1.12), '#ffffff', { shine: 0.9 })
    for (const j of log) if (j.d === d && j.to <= this.core.now) did[j.m] = true
    const j = b.at === 'pile' ? undefined : cooking(log, d, this.core.now), in3 = b.at === 2 && b.k >= 1
    if (in3 && this.look === 'dragon') return
    const k = clamp(b.k, 0, 1), fly = b.k < 1 && !b.hold ? b.spin * soft(k) * Math.PI * 2 : 0, sq = this.calm ? 0 : Math.sin(b.land * 9) * b.land * 0.22
    let y = b.p[1], rx = fly, rz = b.no > 0 && !this.calm ? Math.sin(b.no * 38) * 0.22 : 0, ry = 0, s = b.hold ? 1.18 : 1, gap: number | undefined
    if (j && b.k >= 1 && j.m === 1 && run && !this.calm) { const q = (this.t * 1.7) % 1; y += Math.sin(q * Math.PI) * 0.75; rx = q * Math.PI * 2 }
    if (j && j.m === 0 && b.k >= 1) gap = clamp((this.core.now - j.from) / (j.to - j.from), 0, 1)
    if (in3) { s = 0.82; y -= 0.16 }
    if (b.at === 2 && this.look === 'dragon') s = 1 - k * 0.45
    if (b.hold) { rz = Math.sin(T * 9) * 0.12; ry = Math.sin(T * 3) * 0.3 }
    if (this.act && this.act.how !== 'late' && !this.calm) { y += Math.abs(Math.sin(T * 7 + d * 0.9)) * (this.act.how === 'best' ? 0.7 : 0.3); ry = this.act.how === 'best' ? T * 5 : 0 }
    // Turning about its own middle, not its feet.
    const M = mul(put(I, b.p[0], y + 0.34, b.p[2], rx, ry, rz, s * (1 + sq), s * (1 - sq), s * (1 + sq)), move(0, -0.34, 0))
    food(P, M, kind, did, gap)
    if (this.isReady(d) && b.k >= 1 && !this.act && this.look === 'dragon') P.draw('star', mul(put(I, b.p[0] + 0.42, 1.0 + Math.sin(T * 3 + d) * 0.05, b.p[2]), mul(turnY(T * 2), mul(turnZ(0), sz(0.17)))), '#ffd23d', { shine: 1, glow: 0.35 })
  }

  /** Rings, z's and words, flat on top. `w` and `h` are CSS pixels. */
  over2d(c: CanvasRenderingContext2D, w: number, h: number) {
    c.clearRect(0, 0, w, h)
    if (!this.P) return
    const log = this.core.state.log, now = this.core.now
    for (const m of STATIONS) {
      const j = busyAt(log, m, now), hd = this.heads[m]
      const p = this.P.see(this.look === 'dragon' ? [hd.x - 0.62, hd.y + 0.62, hd.z] : [SX[m] - 0.75, m === 2 ? 1.95 : 1.55, 0.2]), x = p.x * w, y = p.y * h
      if (j && !this.act) {
        const k = (j.to - now) / (j.to - j.from), R = w / 26
        c.fillStyle = '#00000022'; c.beginPath(); c.arc(x, y + 2, R * 1.2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, R * 1.2, 0, 7); c.fill()
        c.lineWidth = R * 0.32; c.strokeStyle = '#e2d9ff'; c.beginPath(); c.arc(x, y, R * 0.92, 0, 7); c.stroke(); c.strokeStyle = DEEP[m]; c.beginPath(); c.arc(x, y, R * 0.92, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke()
        c.fillStyle = INK; c.font = `700 ${R * 1.1}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.ceil(j.to - now - 1e-6)), x, y + 1)
      } else if (hd.up < 0.15 && log.length && !this.calm && !this.act) for (const i of [0, 1]) { const k = (this.t * 0.45 + i * 0.5) % 1; c.globalAlpha = Math.sin(k * Math.PI); c.font = `700 ${(w / 26) * (0.8 + k * 0.6)}px Fredoka, sans-serif`; c.lineWidth = 4; c.strokeStyle = '#fff'; c.fillStyle = INK; const zx = x + w * 0.16 + k * 12, zy = y + 6 - k * 22; c.strokeText('z', zx, zy); c.fillText('z', zx, zy); c.globalAlpha = 1 }
    }
    if (this.pile) { const m = this.pile.m, n = workOf(this.board, m).slice(0, this.pile.said), sum = n.reduce((a, x) => a + x.mins, 0), p = this.P.see([SX[m], 0.1, 1.6]); if (n.length) word(c, sum > this.board.time ? `${sum} min!` : `${sum} min`, clamp(p.x * w, w * 0.2, w * 0.8), h * 0.9, w / 11, sum > this.board.time ? '#ff8f8f' : '#ffd23d') }
    for (const q of this.words) { const k = this.calm ? 1 : Math.min(1, q.t * 6), s = k < 1 ? k * 1.3 : 1 + Math.max(0, 0.3 - (q.t - 0.166) * 2); c.globalAlpha = clamp((2.2 - q.t) * 4, 0, 1); word(c, q.s, w / 2, h * 0.9, (w / (q.s.length > 8 ? 8.6 : 7)) * s, q.c); c.globalAlpha = 1 }
  }
}
/** A fat outlined word at a place on the canvas. */
const word = (c: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, col: string) => { c.save(); c.translate(x, y); say(c, s, px, col); c.restore() }
const sz = (r: number): Mat => new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, 0, 0, 0, 1])
