import { busyAt, cooking, finished, nextOf, send, served, START, STATIONS, stepsOf, wait, type Board, type Kitchen, type State, type Station } from '../lib/kitchen'
import { ball, INK, line, star, type Ctx } from './chaserArt'
import { drawFood, mug } from './kitchenArt'
import { Bits } from './show/bits'
import { Cam } from './show/camera'
import { clamp, ease, lerp } from './show/clock'
import { box, oval, slab } from './show/solids'
import type { Show } from './show/stage'

/**
 * Kitchen's show: a knife, a pan and an oven who are awake while they work and
 * asleep while they don't, and the dishes hopping between them. The rules
 * (src/lib/kitchen.ts) decide what a tap does at once; everything on screen
 * then follows from the list of started steps and one number, the minute
 * shown, which runs after the rules' own minute. So undo, a second tap or a
 * replay can never leave anybody in the wrong place.
 */

export type Tell =
  /** A dish set off, or the player let the clock run, or took a move back. */
  | { k: 'send'; d: number; m: Station } | { k: 'wait' } | { k: 'undo' }
  /** Taps that change nothing: its station is busy, it is being cooked itself, or it is finished. */
  | { k: 'busy'; d: number; m: Station; left: number } | { k: 'cooking'; d: number; m: Station; left: number } | { k: 'ready'; d: number }
  /** The clock on the wall moved on to this minute. */
  | { k: 'minute'; t: number }
  /** A station started or finished a dish; `n` counts the steps finished so far. */
  | { k: 'on'; m: Station } | { k: 'off'; n: number; ready: boolean } | { k: 'chop' }
  /** The clock stopped: it's the player's turn. */
  | { k: 'rest' }
  | { k: 'served'; how: How } | { k: 'done' }
export type How = 'best' | 'good' | 'late'

/** The scene's own size; it is drawn to fit whatever canvas it gets. */
const W = 440, H = 372
export const showHeight = (w: number) => (w * H) / W
/** Where the stations stand, and how far back. */
const SX = [1.02, 3, 4.98] as const, SY = 1.5
/** Minutes a second, and when somebody is in a hurry. */
const PACE = 5.2, HURRY = 22, HOP = 0.32, LAST = 1.3
const DAY = { wall: '#ffe9cf', tile: '#ffdcb4', table: '#fff8ee', edge: '#e7c79b' }, NIGHT = { wall: '#4a3a58', tile: '#544264', table: '#8a7196', edge: '#5f4a6e' }
const RING = ['#2a9fd6', '#f07a2e', '#e0558a'] as const

const camera = () => { const c = new Cam(6, 0.98, 2.1); c.fit(W, H, [[-0.02, 0.4, 2.62], [6.02, 0.4, 2.62], [-0.02, 5.35, -0.3], [6.02, 5.35, -0.3]]); return c }
const home = (d: number, n: number) => [((d + 0.5) * 6) / n, 4.5, 0.12] as const
const spot = (m: Station) => (m === 0 ? [SX[0] - 0.05, SY + 0.25, 0.7] : m === 1 ? [SX[1], SY + 0.1, 0.72] : [SX[2], SY + 0.8, 0.36]) as readonly [number, number, number]

interface Body { x: number; y: number; z: number; from: readonly [number, number, number]; /** How far through its hop, 0 to 1. Below 0 it hasn't dropped in yet. */ k: number; at: Station | null; /** Shaking its head for this much longer. */ no: number }
export interface Options { kitchen: Kitchen & Partial<Pick<Board, 'par'>>; state?: State; dark?: boolean; calm?: boolean; /** The dishes drop onto their plates. */ enter?: boolean; make?: (w: number, h: number) => HTMLCanvasElement; tell?: (e: Tell) => void }

export class KitchenShow implements Show {
  /** What the rules say, right away. */
  state: State
  readonly hist: State[] = []
  /** The minute on screen. It runs after `state.t`. */
  now: number
  over: How | null = null
  tell: (e: Tell) => void
  private readonly k: Options['kitchen']
  private readonly make: Options['make']
  private readonly cam = camera()
  private readonly bits = new Bits(Math.random)
  private readonly bodies: Body[]
  private readonly grump = [0, 0, 0]
  private readonly gulp = [0, 0, 0]
  private dark: boolean
  private calm: boolean
  private glow: Station | null = null
  private waiting: (number | 'wait')[] = []
  private rushed = false
  private settled = true
  private left = 0
  private beat = 0
  private t = 0
  private back: { key: string; cv: HTMLCanvasElement } | null = null

  constructor(o: Options) {
    this.k = o.kitchen; this.make = o.make; this.dark = !!o.dark; this.calm = !!o.calm; this.tell = o.tell ?? (() => {}); this.state = o.state ?? START; this.now = this.state.t
    const n = o.kitchen.dishes.length
    this.bodies = o.kitchen.dishes.map((_, d) => {
      const at = cooking(this.state.log, d, this.now)?.m ?? null, p = at === null ? home(d, n) : spot(at), drop = !!o.enter && !this.calm
      return { x: p[0], y: p[1], z: p[2], from: [p[0], p[1], drop ? 2.5 + d * 0.5 : p[2]], k: drop ? -d * 0.35 : 1, at, no: 0 }
    })
  }

  // ---------- what a player does ----------

  /** The clock is running. */
  get moving() { return this.now < this.state.t }
  get served() { return served(this.k, this.state) }
  /** Something is still on its way, on the clock or in the air. */
  get busy() { return this.moving || !this.settled || this.left > 0 || this.bodies.some(b => b.k < 1) }
  get resting() { return this.calm && !this.busy && !this.bits.busy && this.bodies.every(b => b.no <= 0) && this.grump.every(g => g <= 0) }

  /** Sends a dish to its next station. While the clock runs, the tap waits its turn and hurries it. */
  tap(d: number) {
    if (this.served) { this.hurry(); return }
    if (this.moving) { this.rushed = true; if (this.waiting.length < 2) this.waiting.push(d); return }
    const { log, t } = this.state, mine = cooking(log, d, t), m = nextOf(this.k, log, d)
    if (mine) { this.tell({ k: 'cooking', d, m: mine.m, left: mine.to - t }); return }
    if (m === undefined) { this.tell({ k: 'ready', d }); return }
    const by = busyAt(log, m, t)
    if (by) { this.bodies[d].no = 0.4; this.grump[m] = 0.45; this.tell({ k: 'busy', d, m, left: by.to - t }); return }
    this.step(send(this.k, this.state, d)!)
    this.tell({ k: 'send', d, m })
  }
  /** Lets the clock run on to the next finish, though something could still be sent. */
  wait() {
    if (this.served) return
    if (this.moving) { this.rushed = true; if (this.waiting.length < 2) this.waiting.push('wait'); return }
    const next = wait(this.k, this.state)
    if (next) { this.step(next); this.tell({ k: 'wait' }) }
  }
  private step(s: State) { this.hist.push(this.state); this.state = s; this.settled = false; this.glow = null }
  undo(): boolean {
    const last = this.served && !this.moving ? undefined : this.hist.pop()
    if (!last) return false
    this.state = last; this.now = last.t; this.waiting = []; this.rushed = false; this.settled = true; this.glow = null
    this.tell({ k: 'undo' }); this.tell({ k: 'minute', t: this.now })
    return true
  }
  /** Shows a whole plan from the start: Pi's way, or a step of How to play. */
  play(s: State) { this.state = s; this.now = 0; this.settled = false; this.over = null; this.left = 0 }
  /** Moves on to a later state of the same dinner. */
  follow(s: State) { this.state = s; this.settled = false }
  hurry() { this.rushed = true; if (this.left > 0) this.left = 0.001 }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.calm = calm }
  /** Lights a station up (a hint, or the reason a kitchen can't be done). */
  light(m: Station | null) { this.glow = m }
  /** What stands under a point of a canvas `w` wide: a dish's place on the table, a station, or neither. */
  under(px: number, py: number, w: number): { dish: number } | { station: Station } | null {
    const x = (px * W) / w, y = (py * W) / w, n = this.k.dishes.length, table = this.cam.p(3, 3.2, 0).y
    if (y > table) return y > this.cam.p(3, 5.35, 0).y + 14 ? null : { dish: clamp(Math.floor((x / W) * n), 0, n - 1) }
    const m = STATIONS.find(i => Math.abs(this.cam.p(SX[i], SY, 0.5).x - x) < 62)
    return m === undefined || y < this.cam.p(3, SY, m === 2 ? 2 : 1.7).y ? null : { station: m }
  }
  /** Where a dish stands now, for tests. */
  pose(d: number) { const { x, y, z, at, k } = this.bodies[d]; return { x, y, z, at, still: k >= 1 } }

  // ---------- time ----------

  update(dt: number) {
    this.t += dt; this.bits.calm = this.calm
    const { log } = this.state, was = this.now, n = this.k.dishes.length
    if (this.moving) this.now = Math.min(this.state.t, this.now + dt * (this.rushed ? HURRY : PACE))
    if (Math.floor(this.now) !== Math.floor(was)) this.tell({ k: 'minute', t: Math.floor(this.now) })
    this.bodies.forEach((b, d) => {
      const at = cooking(log, d, this.now)?.m ?? null
      if (at !== b.at) {
        const done = finished(log, d, this.now)
        // Off a station because its time was up, and not because of an undo.
        if (b.at !== null && this.now > was) { this.tell({ k: 'off', n: log.filter(j => j.to <= this.now).length, ready: done === stepsOf(this.k, d).length }); this.bits.spray('puff', 4, b.x, b.y, b.z + 0.3, 0.5, ['#ffffff'], 0.15, 0.5) }
        if (at !== null) { this.tell({ k: 'on', m: at }); this.gulp[at] = 0.5 }
        b.from = [b.x, b.y, b.z]; b.k = 0; b.at = at
      }
      const to = at === null ? home(d, n) : spot(at), before = b.k
      b.k = Math.min(1, b.k + dt / (this.rushed || this.calm ? HOP / 2 : HOP))
      const e = ease(clamp(b.k, 0, 1)), far = Math.hypot(to[0] - b.from[0], to[1] - b.from[1])
      b.x = lerp(b.from[0], to[0], e); b.y = lerp(b.from[1], to[1], e); b.z = lerp(b.from[2], to[2], e) + (this.calm ? 0 : Math.sin(e * Math.PI) * Math.min(1.1, far * 0.45))
      if (before < 1 && b.k >= 1) this.bits.ring(b.x, b.y, b.z, 0.42, '#ffffff', 0.3)
      b.no = Math.max(0, b.no - dt)
    })
    for (const m of STATIONS) { this.grump[m] = Math.max(0, this.grump[m] - dt); this.gulp[m] = Math.max(0, this.gulp[m] - dt) }
    if (this.moving) this.work(dt)
    this.bits.update(dt)
    if (!this.settled && !this.moving) this.stopped()
    else if (this.left > 0) { this.left -= dt * (this.waiting.length ? 3 : 1); if (this.left <= 0) { this.left = 0; this.tell({ k: 'done' }) } }
  }
  /** Chips, steam and puffs, in step with the work. */
  private work(dt: number) {
    this.beat += dt * (this.rushed ? 2 : 1)
    if (this.beat <= 0.17) return
    this.beat = 0
    const [cut, fry, bake] = STATIONS.map(m => busyAt(this.state.log, m, this.now))
    if (cut) { this.tell({ k: 'chop' }); this.bits.spray('chip', 3, SX[0], SY + 0.4, 0.95, 1.2, ['#ff9238', '#7cc24a', '#ffe1a8'], 0.09, 0.45) }
    if (fry) this.bits.spray('puff', 2, SX[1], SY, 1.1, 0.4, ['#ffffff'], 0.12, 0.5, 0.4)
    if (bake) this.bits.spray('puff', 1, SX[2] + 0.4, SY, 1.95, 0.25, ['#ffffff'], 0.14, 0.6)
  }
  /** The clock has caught up with the rules. */
  private stopped() {
    this.settled = true; this.rushed = false
    if (!this.served) { this.tell({ k: 'rest' }); const next = this.waiting.shift(); if (next === 'wait') this.wait(); else if (next !== undefined) this.tap(next); return }
    this.waiting = []
    const { t } = this.state, how: How = t > this.k.time ? 'late' : t === this.k.par ? 'best' : 'good'
    this.over = how; this.left = LAST
    this.bits.shout(how === 'best' ? 'PERFECT!' : how === 'good' ? 'SERVED!' : 'LATE!', 3, 3, 1.6, how === 'best' ? 44 : 34, how === 'late' ? '#ff8f8f' : '#ffc83d', LAST + 0.2)
    if (how !== 'late') for (const b of this.bodies) this.bits.spray('star', how === 'best' ? 8 : 3, b.x, b.y, 0.9, 1.7, ['#ffc83d', '#ff8fb8', '#6fd3ff'], 0.14, 1)
    this.tell({ k: 'served', how })
  }

  // ---------- painting ----------

  /** The wall, the table and the plates never move, so they are painted once. */
  private scenery(c: Ctx) {
    const { cam } = this, P = this.dark ? NIGHT : DAY, n = this.k.dishes.length, base = cam.p(3, 0.3, 0).y
    c.fillStyle = P.wall; c.fillRect(0, 0, W, H); c.fillStyle = P.tile
    for (let y = 0, r = 0; y < base; y += 26, r++) for (let x = (r % 2) * -26; x < W; x += 52) { c.beginPath(); c.roundRect(x + 2, y + 2, 48, 22, 6); c.fill() }
    box(c, cam, -0.6, 0.3, 6.6, 5.3, -0.35, 0, { top: P.table, front: P.edge, side: P.edge })
    c.globalAlpha = 0.5; c.fillStyle = P.tile; slab(c, cam, 0.05, 0.55, 5.95, 2.6, 0.01, 0.25); c.fill(); c.globalAlpha = 1
    for (let d = 0; d < n; d++) {
      const [x, y] = home(d, n), r = Math.min(0.66, 2.7 / n), o = (z: number, k: number, col: string) => oval(c, cam, x - 3, y - 3, z, r * k, col)
      o(0.005, 1.06, '#00000022'); o(0.03, 1, '#c9d6ee'); o(0.08, 1, '#ffffff'); o(0.085, 0.72, '#e6edf9')
    }
  }
  /** The wall clock. Yellow is the time left until 7:00, red is how late it is. */
  private clock(c: Ctx) {
    const x = this.cam.p(1.95, 0.3, 0).x - 8, y = 40, r = 31, ang = (m: number) => ((m / 60) * 2 - 0.5) * Math.PI, from = 60 - this.k.time, min = from + this.now
    ball(c, x, y + 4, r + 5, r + 5, '#00000026'); ball(c, x, y, r + 5, r + 5, '#ff6b6b'); ball(c, x, y, r, r, '#ffffff')
    const wedge = (a: number, z: number, col: string) => { if (z <= a) return; c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 3, ang(a), ang(z)); c.closePath(); c.fill() }
    wedge(from, 60, '#ffe08a'); wedge(from, Math.min(60, min), '#e2d9ff'); wedge(60, min, '#ff9c9c')
    line(c, 3, INK, () => { for (const q of [0, 15, 30, 45]) { c.moveTo(x + Math.cos(ang(q)) * (r - 5), y + Math.sin(ang(q)) * (r - 5)); c.lineTo(x + Math.cos(ang(q)) * (r - 2), y + Math.sin(ang(q)) * (r - 2)) } })
    const hand = (a: number, long: number, w: number, col: string) => line(c, w, col, () => { c.moveTo(x, y); c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long) })
    hand(ang((7 - (this.k.time - this.now) / 60) * 5), 13, 5, INK); hand(ang(min), 23, 3.4, '#d64545'); ball(c, x, y, 3.6, 3.6, INK)
  }
  /** Draws standing up at a spot, 100 units to `tall`. */
  private stand(c: Ctx, x: number, y: number, z: number, tall: number, go: () => void, rot = 0, sq = 0) { const p = this.cam.p(x, y, z), k = (p.f * tall) / 100; c.save(); c.translate(p.x, p.y); c.rotate(rot); c.scale(k * (1 + sq), k * (1 - sq)); go(); c.restore() }

  private food(c: Ctx, d: number, inside = false) {
    const b = this.bodies[d], { log } = this.state, j = cooking(log, d, this.now), run = this.moving && !!j, T = this.t
    if (b.k <= 0 && b.from[2] > 2) return
    const did: [boolean, boolean, boolean] = [false, false, false]
    for (const x of log) if (x.d === d && x.to <= this.now) did[x.m] = true
    const ready = finished(log, d, this.now) === stepsOf(this.k, d).length
    let dz = 0, rot = 0, sq = 0, flip = 0
    if (!this.calm) {
      if (b.k < 1) sq = -0.1 * Math.sin(b.k * Math.PI)
      else if (run && j.m === 1) { const q = (T * 1.7) % 1; dz = Math.sin(q * Math.PI) * 0.5; flip = q * Math.PI * 2 }
      else if (run && j.m === 0) sq = Math.max(0, Math.sin(T * 18)) * 0.08
      else if (this.over === 'best' || this.over === 'good') dz = Math.abs(Math.sin(T * 5 + d * 0.8)) * (this.over === 'best' ? 0.45 : 0.2)
      if (b.no > 0) rot = Math.sin(b.no * 40) * 0.12
    }
    if (!inside && b.at === null) { c.globalAlpha = 0.16; oval(c, this.cam, b.x - 3, b.y - 3, 0.1, clamp(0.36 - (b.z + dz) * 0.1, 0.12, 0.36), '#2a1f5c'); c.globalAlpha = 1 }
    this.stand(c, b.x, b.y, b.z + dz, inside ? 0.78 : 0.98, () => { if (flip) { c.translate(0, -40); c.rotate(flip); c.translate(0, 40) } drawFood(c, this.k.dishes[d], did) }, rot, sq)
    if (ready && !this.over && b.at === null) this.stand(c, b.x + 0.42, b.y, b.z + 0.95 + (this.calm ? 0 : Math.sin(T * 3 + d) * 0.03), 1, () => star(c, 13, '#ffc83d'))
  }

  /** What a station's mouth is doing. */
  private mouth(m: Station, on: boolean) { return this.grump[m] > 0 ? 'flat' : this.over === 'late' ? 'worry' : this.over ? 'grin' : on ? (this.moving ? 'grin' : 'smile') : 'sleep' }
  /** A busy station shakes its head at another dish. */
  private shakes(m: Station) { return this.calm ? 0 : Math.sin(this.grump[m] * 42) * this.grump[m] * 14 }
  private lit(c: Ctx, m: Station) {
    if (this.glow !== m) return
    c.globalAlpha = this.calm ? 0.8 : 0.6 + Math.sin(this.t * 5) * 0.3; oval(c, this.cam, SX[m] - 3, SY + 0.15 - 3, 0.012, 1.18, '#ffc83d'); c.globalAlpha = 1
  }
  private board(c: Ctx) {
    const x = SX[0], { cam } = this
    box(c, cam, x - 0.82, SY - 0.45, x + 0.82, SY + 0.7, 0, 0.55, { top: '#7cc7ee', front: '#4ba6d8', side: '#3a8bb8' }, 0.08)
    box(c, cam, x - 0.76, SY - 0.38, x + 0.76, SY + 0.64, 0.55, 0.68, { top: '#f3cf94', front: '#d3a35c', side: '#b98746' }, 0.06)
  }
  /** The cleaver: asleep on its board, or hopping along the dish. */
  private knife(c: Ctx) {
    const T = this.t, on = !!busyAt(this.state.log, 0, this.now), run = on && this.moving, x = SX[0], chop = run && !this.calm ? Math.abs(Math.sin(T * 9)) : 0
    this.stand(c, on ? x + 0.35 + (run && !this.calm ? Math.sin(T * 2.2) * 0.18 : 0) : x + 0.18, SY + (on ? 0.62 : 0.1), 0.72 + (on ? 0.3 + (1 - chop) * 0.42 : 0), 1.25, () => {
      c.translate(this.shakes(0), 0); c.rotate(on ? 0.18 - chop * 0.12 : -0.12 + (this.calm ? 0 : Math.sin(T * 1.6) * 0.03))
      c.fillStyle = '#7a4a22'; c.strokeStyle = '#4f2c10'; c.lineWidth = 3; c.beginPath(); c.roundRect(30, -62, 38, 15, 7); c.fill(); c.stroke()
      c.fillStyle = '#eef4ff'; c.strokeStyle = '#8f9cb8'; c.beginPath(); c.roundRect(-38, -66, 72, 58, [10, 6, 4, 14]); c.fill(); c.stroke(); line(c, 4, '#c6d2e8', () => { c.moveTo(-32, -14); c.lineTo(29, -14) }); ball(c, -29, -57, 4, 4, '#8f9cb8')
      c.translate(0, -44); mug(c, { eye: 2, mouth: this.mouth(0, on), lx: -0.4, ly: 0.9 })
    })
    if (!on) this.snore(c, x + 0.5, 1.65)
  }
  private pan(c: Ctx) {
    const T = this.t, on = !!busyAt(this.state.log, 1, this.now), run = on && this.moving, x = SX[1], y = SY + 0.1, { cam } = this
    box(c, cam, x - 0.86, SY - 0.45, x + 0.86, SY + 0.7, 0, 0.58, { top: '#ffbf8f', front: '#ff9a57', side: '#d6702e' }, 0.08)
    if (on) for (let i = 0; i < 7; i++) { const s = this.calm ? 0.8 : 0.75 + Math.sin(T * 13 + i * 2) * 0.25; this.stand(c, x + (i - 3) * 0.16, y + 0.52, 0.56, 0.3 * s, () => { c.fillStyle = i % 2 ? '#ffd84d' : '#ff7a3d'; c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-24, -60, 0, -100); c.quadraticCurveTo(24, -60, 26, 0); c.fill() }) }
    const wob = run && !this.calm ? Math.sin(T * 11) * 0.03 : 0, a = cam.p(x + 0.5, y + 0.25, 0.72), b = cam.p(x + 1.12, y + 0.72, 0.8)
    line(c, 9, '#33284f', () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }); line(c, 5, '#5b4a86', () => { c.moveTo(a.x, a.y - 1); c.lineTo(b.x, b.y - 1) })
    for (let z = 0; z <= 0.16; z += 0.04) oval(c, cam, x - 3, y - 3, 0.62 + z, 0.6 + z * 0.5, z > 0.14 ? '#6a5a94' : '#3d3160', wob)
    oval(c, cam, x - 3, y - 3, 0.74, 0.58, '#4a3d70', wob)
    const p = cam.p(x, SY + 0.7, 0.36); c.save(); c.translate(p.x + this.shakes(1), p.y); c.scale(0.88, 0.88)
    mug(c, { eye: 1, mouth: this.mouth(1, on), ly: on ? -0.9 : 0, lx: run && !this.calm ? Math.sin(T * 5) * 0.3 : 0, cheek: on ? '#ff5b3a99' : '#ff5b3a44' }, 15); c.restore()
    if (!on) this.snore(c, x + 0.45, 0.95)
  }
  /** The oven's door is its mouth: it eats a dish, and hands it back baked. */
  private oven(c: Ctx) {
    const T = this.t, on = !!busyAt(this.state.log, 2, this.now), run = on && this.moving, x = SX[2], y2 = SY + 0.75, in3 = this.bodies.flatMap((b, d) => (b.at === 2 && b.k > 0.6 ? [d] : []))
    const puff = run && !this.calm ? Math.sin(T * 7) * 0.02 : 0, g = this.gulp[2] > 0 && !this.calm ? Math.sin(this.gulp[2] * 12) * 0.05 : 0, w = 0.88 + puff - g * 0.5, q = (u: number, z: number) => this.cam.p(x + u, y2, z)
    box(c, this.cam, x - w, SY - 0.45, x + w, y2, 0, 1.72 + g, { top: '#ffc0d8', front: '#ff8fb8', side: '#d65a8a' }, 0.1)
    const o = q(0, 0), a = q(-0.6, 0.16), b = q(0.6, 0.16), top = q(0, on ? 1.18 : 0.79).y, wide = b.x - a.x
    c.save(); c.beginPath(); c.roundRect(a.x, top, wide, a.y - top, [16, 16, 22, 22]); c.fillStyle = on ? '#ff9a3d' : '#5c1a3a'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#b03a6a'; c.stroke(); c.clip()
    if (on) ball(c, o.x, a.y, wide * 0.5, (a.y - top) * (0.55 + (run && !this.calm ? Math.sin(T * 9) * 0.05 : 0)), '#ffe08a'); else ball(c, o.x, a.y + 2, wide * 0.3, 10, '#ff6b8b')
    for (const d of in3) this.food(c, d, true)
    c.fillStyle = '#fff'; for (const k of [-1.5, -0.5, 0.5, 1.5]) { c.beginPath(); c.roundRect(o.x + k * 16 - 6, top - 3, 12, 11, 4); c.fill() }
    c.restore()
    const f = q(0, 1.45), s = (o.f / 100) * 1.35, shut = !on && !this.over, cross = this.grump[2] > 0
    c.save(); c.translate(f.x + this.shakes(2), f.y); c.scale(s, s)
    for (const k of [-1, 1]) {
      if (shut || cross) line(c, 3.4, INK, () => { c.moveTo(k * 20 - 8, cross ? -k * 3 : 0); c.quadraticCurveTo(k * 20, cross ? 0 : 6, k * 20 + 8, cross ? k * 3 : 0) })
      else { ball(c, k * 20, 0, 9, 11, INK); ball(c, k * 20 - 2.5, -4, 3, 3.6, '#fff'); if (this.over === 'late') line(c, 3, INK, () => { c.moveTo(k * 28, -12); c.lineTo(k * 14, -19) }) }
      ball(c, k * 40, 10, 8, 5, on ? '#ff3f6b88' : '#ff3f6b33')
    }
    c.restore()
    if (!on) this.snore(c, x + 0.45, 2)
  }
  private snore(c: Ctx, x: number, z: number) {
    if (this.over || this.calm || !this.state.log.length) return
    for (const i of [0, 1]) { const k = (this.t * 0.45 + i * 0.5) % 1; this.stand(c, x + k * 0.25, SY, z + k * 0.5, 0.5 + k * 0.4, () => { c.globalAlpha = Math.sin(k * Math.PI); c.font = "700 44px 'Fredoka', sans-serif"; c.lineWidth = 8; c.strokeStyle = '#fff'; c.strokeText('z', 0, 0); c.fillStyle = INK; c.fillText('z', 0, 0) }) }
    c.globalAlpha = 1
  }
  /** How long until each station is free: a ring that empties, with the minutes in it. */
  private rings(c: Ctx) {
    for (const m of STATIONS) {
      const j = busyAt(this.state.log, m, this.now)
      if (!j) continue
      const p = this.cam.p(SX[m] - 0.71, SY, m === 2 ? 2.15 : 1.75), k = (j.to - this.now) / (j.to - j.from)
      ball(c, p.x, p.y + 3, 19, 19, '#00000026'); ball(c, p.x, p.y, 19, 19, '#ffffff'); line(c, 5, '#e2d9ff', () => c.arc(p.x, p.y, 14.5, 0, 7)); line(c, 5, RING[m], () => c.arc(p.x, p.y, 14.5, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2))
      c.save(); c.font = "700 17px 'Fredoka', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(String(Math.ceil(j.to - this.now - 1e-6)), p.x, p.y + 1); c.restore()
    }
  }
  draw(c: Ctx, w: number) {
    const s = w / W, key = `${w}${this.dark}`
    if (!this.make) { c.save(); c.scale(s, s); this.scenery(c); c.restore() }
    else {
      if (this.back?.key !== key) { const cv = this.make(Math.round(w * 2), Math.round(showHeight(w) * 2)), b = cv.getContext('2d')!; b.scale(s * 2, s * 2); this.scenery(b); this.back = { key, cv } }
      c.drawImage(this.back.cv, 0, 0, w, showHeight(w))
    }
    c.save(); c.scale(s, s)
    this.clock(c); for (const m of STATIONS) this.lit(c, m)
    this.board(c); this.pan(c); this.oven(c)
    const all = this.bodies.map((_, d) => d), out = all.filter(d => !(this.bodies[d].at === 2 && this.bodies[d].k > 0.6)), up = (d: number) => this.bodies[d].at !== null
    out.filter(up).forEach(d => this.food(c, d)); this.knife(c); this.rings(c); out.filter(d => !up(d)).forEach(d => this.food(c, d))
    this.bits.draw(c, this.cam); this.bits.drawWords(c, this.cam, W, H); c.restore()
  }
}

/** Where a dish's plate is, in percent of the canvas, for a pointing hand. */
export function plateAt(d: number, n: number) { const p = camera().p(home(d, n)[0], home(d, n)[1], 0.4); return { left: (p.x / W) * 100, top: (p.y / H) * 100 } }
/** How many seconds the clock takes from one minute to a later one. */
export const runsFor = (minutes: number) => minutes / PACE
