import { type Gate } from '../lib/gateRunner'
import { seeded, type Rng } from '../lib/rng'
import {
  begin, bestFrom, canStep, FIRST_RIDERS, FRIEND, fight, power, SEATS, secondsPerRow, signOf, START, step, stretch, worldOf,
  type Fight, type Monster, type Pace, type Spot, type Step, type Stretch,
} from '../lib/stampede'
import {
  ball, bossLook, CANDY, drawBoss, drawBus, drawGate, drawMonster, drawPi, drawProp, INK, LOOKS, pill, SCENES, text,
  type Ctx, type GateLook, type Mood,
} from './stampedeArt'

/**
 * Stampede on a canvas: every Pi in the crowd is its own little body, and the
 * whole road moves. The rules decide what happens (stampede.ts); this decides
 * when, and what it looks like. `update` moves time on, `draw` paints a frame,
 * and `tell` reports each moment so the page can play a sound or show a card.
 *
 * The camera sits behind the crowd, with the boss at the end of the road.
 * Nothing here touches the page, so stampedeShow.test.ts can run whole roads
 * and hold every crowd, boss and bus against the rules.
 */
export type Tell =
  | { k: 'stretch'; no: number } | { k: 'steer' } | { k: 'bump' } | { k: 'dash' }
  | { k: 'gate'; gate: Gate; from: number; to: number; best: boolean; streak: number }
  | { k: 'monster'; happy: boolean; m: Monster; from: number; to: number }
  | { k: 'boss'; boss: number; worth: number } | { k: 'hit'; left: number; of: number; big?: boolean } | { k: 'honk' }
  | { k: 'won'; no: number; perfect: boolean; spare: number; record: boolean } | { k: 'seat'; bus: number }
  | { k: 'over'; no: number; short: number; worth: number; st: Stretch; path: number[] }

export interface Options {
  seed: number; pace: Pace
  /** Reduced motion: no shake, no bounce, no flying about. */
  calm?: boolean
  tell?: (e: Tell) => void
  /** A canvas to draw sprites on (the page passes the DOM's). */
  make: (w: number, h: number) => HTMLCanvasElement
  /** The most bosses beaten so far, so passing it can be cheered on the spot. */
  best?: number
  /** Fixed stretches in place of a random road, for the How to play. */
  road?: readonly Stretch[]
}

/** World units between rows; a lane is one unit wide. */
const GAP = 8
/** The most Pis drawn. A bigger crowd still counts in full. */
export const DRAWN = 220
const HALF_ROAD = 1.62
/** How far beside the road a monster waits. */
const BESIDE = 2.15
/** How far short of a row a walking crowd stops. */
export const STOP = 2.1

type Doing = 'run' | 'bubble' | 'left' | 'leap' | 'bonk' | 'ride' | 'cheer'
interface Pi { look: number; ph: number; x: number; z: number; y: number; vx: number; vz: number; vy: number; s: number; doing: Doing; t: number; ev: number; wait: number; from: [number, number, number]; to: [number, number, number]; /** Came off the bus, so it flies from there. */ off?: boolean }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; r: number; col: string; ring?: boolean }
interface Word { s: string; x: number; y: number; z: number; t: number; col: string; px: number }
interface Crossing { id: number; z: number; g: Gate; from: number; to: number; seen: number; want: number; t: number }
interface Beast { m: Monster; row: number; z: number; x: number; side: number; y: number; mood: Mood; full: number; doing: 'wait' | 'come' | 'join' | 'eat' | 'sulk' | 'charge' | 'done'; t: number }

const CONFETTI = ['#ffc83d', '#ff8fb8', '#6fd3ff', '#4fdcb0', '#c9b8ff', '#ff7f7f']
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const laneX = (j: number) => j - 1

export class Show {
  o: Options
  private rng: Rng
  /** Its own dice for looks and confetti, so they never change the road. */
  private dice: Rng = seeded(7)
  t = 0
  no = 0
  st!: Stretch
  spot: Spot = begin()
  path: number[] = []
  aim = 1
  bus = FIRST_RIDERS
  busShown = FIRST_RIDERS
  /** Boss-beaten count, stretches kept at their best, and the biggest crowd. */
  beaten = 0
  perfect = 0
  biggest = 0
  streak = 0
  phase: 'go' | 'run' | 'fight' | 'after' | 'over' = 'go'
  private pt = 0
  private z0 = 0
  private cz = 0
  private cx = 0
  private speed = 0
  private pis: Pi[] = []
  private bits: Bit[] = []
  private words: Word[] = []
  private crossing: Crossing | null = null
  private ids = 0
  beasts: Beast[] = []
  private goNow = false
  private dash = false
  private slow = 0
  private shake = 0
  private kick: number[] = []
  /** The number over the crowd, which counts as Pis stream through. */
  shown = START
  private pop = 0
  bossLeft = 0
  private bossWob = 0
  private bossGone = 0
  private bossLoss = false
  private fightPlan: { left: number; every: number; next: number; per: number; bus: number; out: Fight; friends: number } | null = null
  private nextStep: Step | null = null
  private sprites = new Map<string, HTMLCanvasElement>()
  private busKick = 0

  constructor(o: Options) { this.o = o; this.rng = seeded(o.seed); this.nextStretch() }

  // ---------- the road ----------

  private gateZ = (r: number) => this.z0 + GAP * (r + 0.95)
  private beastZ = (r: number) => this.gateZ(r) + GAP * 0.56
  private bossZ = () => this.gateZ(this.st.rows.length - 1) + GAP * 1.2
  private say(e: Tell) { this.o.tell?.(e) }

  private nextStretch() {
    if (this.no) this.z0 = this.bossZ() + 1.5
    this.no++
    this.st = this.o.road ? this.o.road[(this.no - 1) % this.o.road.length] : stretch(this.no, this.rng)
    this.spot = begin(); this.path = []; this.aim = 1; this.goNow = false; this.dash = false
    this.shown = START; this.pop = 1; this.kick = this.st.rows.map(() => 0)
    this.bossLeft = this.st.boss; this.bossWob = 0; this.bossGone = 0; this.fightPlan = null; this.crossing = null
    this.beasts = this.st.rows.flatMap((r, i) => {
      if (!r.monster) return []
      const side = (i + this.no) % 2 ? 1 : -1
      return [{ m: r.monster, row: i, z: this.beastZ(i), x: side * BESIDE, side, y: 0, mood: 'run' as Mood, full: 0, doing: 'wait' as const, t: 0 }]
    })
    this.pis = this.pis.filter(p => p.doing !== 'run' && p.doing !== 'cheer')
    this.cz = this.z0; this.cx = 0
    for (let i = 0; i < START; i++) { const p = this.newPi(0, 0); p.x = (i % 2 ? 1 : -1) * (1.7 + this.dice()); p.z = -this.dice() * 1.5; p.vy = 3; p.wait = i * 0.04; p.s = 0.2 }
    this.phase = 'go'; this.pt = 0
    // The first stretch is there as soon as the show is, so nobody needs telling.
    if (this.no > 1) this.say({ k: 'stretch', no: this.no })
  }

  private newPi(x: number, z: number): Pi {
    const p: Pi = { look: Math.floor(this.dice() * LOOKS.length), ph: this.dice() * 6.28, x, z, y: 0, vx: 0, vz: 0, vy: 0, s: 1, doing: 'run', t: 0, ev: 0, wait: 0, from: [0, 0, 0], to: [0, 0, 0] }
    this.pis.push(p); return p
  }
  private running() { return this.pis.filter(p => p.doing === 'run') }
  /** How many Pis are on the road right now. */
  get crowd() { return this.running().length }

  // ---------- what the player does ----------

  /** Head for lane `j`. Heading where you already head means "go!". */
  steer(j: number) {
    if (this.phase !== 'run' && this.phase !== 'go') return
    if (this.spot.r >= this.st.rows.length) return
    if (!canStep(this.spot.lane, j)) { this.say({ k: 'bump' }); this.words.push({ s: 'One lane at a time', x: this.cx, y: 1.25, z: this.cz, t: 0, col: '#fff', px: 15 }); return }
    if (j === this.aim && this.phase === 'run') { if (!this.dash) this.say({ k: 'dash' }); this.dash = true } else if (j !== this.aim) this.say({ k: 'steer' })
    this.aim = j; this.goNow = true
  }
  /** One lane left (−1) or right (1) of where the crowd is heading, or 0 for straight on. */
  nudge(d: number) {
    const j = this.o.pace === 'walk' ? this.spot.lane + d : this.aim + d
    if (j < 0 || j > 2) { this.say({ k: 'bump' }); return }
    this.steer(j)
  }

  /** Whether a walking crowd has stopped in front of a row, waiting to be told. */
  get waiting() { return this.o.pace === 'walk' && this.phase === 'run' && this.spot.r < this.st.rows.length && !this.goNow && this.gateZ(this.spot.r) - this.cz < STOP + 0.12 }

  // ---------- time ----------

  update(dtRaw: number) {
    // Small steps, so a slow phone or a hidden tab never lets a crowd skip a gate.
    let left = Math.min(dtRaw, 0.25)
    while (left > 0) { const dt = Math.min(left, 1 / 60); this.tick(dt); left -= dt }
  }

  private tick(dt: number) {
    this.t += dt; this.pt += dt
    this.shake = Math.max(0, this.shake - dt * 3.2); this.pop = Math.max(0, this.pop - dt * 4); this.bossWob = Math.max(0, this.bossWob - dt * 5); this.busKick = Math.max(0, this.busKick - dt * 4)
    this.slow = Math.max(0, this.slow - dt)
    this.kick = this.kick.map(k => (k > 0 && k < 1 ? Math.min(1, k + dt * 1.7) : k))
    this.busShown += (this.bus - this.busShown) * Math.min(1, dt * 9)
    if (this.phase === 'go' && this.pt > 0.75) { this.phase = 'run'; this.pt = 0 }
    if (this.phase === 'go' || this.phase === 'run') this.run(dt)
    if (this.phase === 'fight') this.battle()
    if (this.phase === 'after') { this.bossGone += dt; if (this.pt > 1.8) this.nextStretch() }
    this.moveBeasts(dt); this.movePis(dt)
    for (const b of this.bits) { b.t += dt; b.vy -= (b.ring ? 0 : 9) * dt; b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt }
    this.bits = this.bits.filter(b => b.t < b.life)
    for (const w of this.words) w.t += dt
    this.words = this.words.filter(w => w.t < 1.1)
  }

  private run(dt: number) {
    const s = this.spot, rows = this.st.rows.length, next = s.r < rows ? this.gateZ(s.r) : Infinity
    const base = GAP / secondsPerRow(this.no)
    let want = this.phase === 'go' ? base * 0.35 : base * (this.o.pace === 'walk' ? 1.5 : 1)
    if (this.dash) want = base * 2.6
    if (s.r >= rows) want = base * 1.5
    if (this.slow > 0) want *= 0.25
    // Walking: slow to a stop in front of the gates until a lane is picked.
    if (this.o.pace === 'walk' && s.r < rows && !this.goNow) want = Math.min(want, Math.max(0, (next - STOP - this.cz) * 3))
    this.speed += (want - this.speed) * Math.min(1, dt * 8)
    this.cz += this.speed * dt
    this.cx += (laneX(this.aim) - this.cx) * (1 - Math.exp(-dt * 8.5))
    if (this.cz >= next) this.enter(s.r)
    this.stream(dt)
    if (s.r >= rows && this.cz >= this.bossZ() - 1.9 && !this.crossing && !this.beasts.some(b => b.doing === 'come' || b.doing === 'eat')) this.meet()
  }

  /** The front of the crowd reaches row `r`: the rules decide, then the Pis stream through one by one. */
  private enter(r: number) {
    if (this.crossing) this.settle()
    const j = this.aim, was = this.spot, g = this.st.rows[r].gates[j]
    const could = bestFrom(this.st, was).best, out = step(this.st, was, j)
    const best = bestFrom(this.st, out.spot).best === could
    this.streak = best ? this.streak + 1 : 0
    this.crossing = { id: ++this.ids, z: this.gateZ(r), g, from: was.n, to: out.gate, seen: 0, want: this.running().length, t: 0 }
    this.nextStep = out; this.spot = out.spot; this.path.push(j); this.kick[r] = 0.01
    this.goNow = false; this.dash = false
    this.biggest = Math.max(this.biggest, out.gate)
    const grew = out.gate > was.n
    this.words.push({ s: g[0] === 'x' ? `×${g[1]}!` : g[0] === '/' ? `÷${g[1]}` : `${g[0] === '-' ? '−' : '+'}${g[1]}`, x: laneX(j), y: 1.15, z: this.gateZ(r), t: 0, col: grew ? '#fff' : '#ffd6d6', px: g[0] === 'x' ? 34 : 26 })
    if (best) this.burst(laneX(j), 0.7, this.gateZ(r), 8 + Math.min(this.streak, 8) * 2)
    this.say({ k: 'gate', gate: g, from: was.n, to: out.gate, best, streak: this.streak })
    // A plus gate has its Pis waiting inside, and they tumble out as the crowd arrives.
    if (g[0] === '+') {
      const room = DRAWN - this.pis.length, add = Math.min(g[1], room)
      for (let i = 0; i < add; i++) { const p = this.newPi(laneX(j) + (this.dice() - 0.5) * 0.5, this.gateZ(r) - this.cz + 0.05); p.ev = this.crossing.id; p.s = 0; p.wait = i * (0.35 / add); p.vy = 2.5 + this.dice() * 2; p.vz = 1.5 + this.dice() * 2.5; p.vx = (this.dice() - 0.5) * 4 }
    }
  }

  private stream(dt: number) {
    const c = this.crossing
    if (!c) return
    c.t += dt
    const [k, v] = c.g
    for (const p of this.pis) {
      if (p.doing !== 'run' || p.ev === c.id || p.z + this.cz < c.z) continue
      p.ev = c.id; const i = c.seen++
      if (k === 'x') for (let q = 1; q < v; q++) { if (this.pis.length >= DRAWN) break; const n = this.newPi(p.x, p.z); n.ev = c.id; n.s = 0.15; n.vx = (q % 2 ? 1 : -1) * (1.4 + this.dice() * 1.6); n.vy = 2.2 + this.dice() * 1.6; n.vz = this.dice() * 1.5; p.vy = Math.max(p.vy, 1.6) }
      else if (k === '-' && i < v) { p.doing = 'bubble'; p.t = 0; p.vx = (this.dice() - 0.5) * 0.7 }
      else if (k === '/' && i % v !== v - 1) { p.doing = 'left'; p.t = 0; p.z += this.cz; p.vx = (p.x < this.cx ? -1 : 1) * 1.2; p.vy = 1.6 }
      this.pop = Math.max(this.pop, 0.35)
    }
    this.shown = Math.round(lerp(c.from, c.to, clamp(c.seen / Math.max(1, c.want), 0, 1)))
    if (c.seen >= c.want || c.t > 1.4) this.settle()
  }

  /** The whole crowd is through: put the count exactly right. */
  private settle() {
    const c = this.crossing
    if (!c) return
    this.crossing = null; this.shown = c.to; this.pop = 1
    this.fit(c.to)
    if (c.to <= 0) this.lose(0, this.st.boss)
  }
  private fit(n: number) {
    const live = this.running(), want = Math.min(n, DRAWN)
    for (let i = live.length; i < want; i++) { const p = this.newPi(this.cx, -0.3); p.s = 0.1; p.ev = this.ids }
    for (const p of live.slice(want)) { p.doing = 'left'; p.t = 0; p.z += this.cz }
  }

  // ---------- monsters ----------

  private moveBeasts(dt: number) {
    for (const b of this.beasts) {
      b.t += dt
      if (b.doing === 'wait') {
        const near = b.z - this.cz
        if (this.spot.r === b.row + 1 && near < 3.4 && this.phase === 'run') { b.doing = 'come'; b.t = 0 }
      } else if (b.doing === 'come') {
        const k = clamp(b.t / 0.4, 0, 1)
        b.x = lerp(b.side * BESIDE, laneX(this.aim) * 0.6, k); b.y = Math.sin(k * Math.PI) * 0.7
        if (b.z - this.cz < 1.15) { if (this.crossing) this.settle(); if (this.phase === 'run') this.judge(b) }
      } else if (b.doing === 'join') {
        const n = this.beasts.filter(o => o.doing === 'join' && o.row < b.row).length, side = n % 2 ? 1 : -1
        const tz = this.cz - 0.55 - Math.floor(n / 2) * 0.7, tx = clamp(this.cx + side * 0.95, -1.75, 1.75), e = 1 - Math.exp(-dt * 7)
        b.x += (tx - b.x) * e; b.z += (tz - b.z) * e; b.y = b.t < 0.5 ? Math.sin((b.t / 0.5) * Math.PI) * 1.1 : Math.abs(Math.sin(this.t * 8 + b.row)) * 0.12
        b.mood = 'yay'
      } else if (b.doing === 'eat') {
        b.full = Math.min(1, b.full + dt * 2)
        if (b.t > 0.85) { b.doing = 'sulk'; b.t = 0; b.mood = 'sleep' }
      } else if (b.doing === 'sulk') { b.x += (b.side * (BESIDE + 0.2) - b.x) * (1 - Math.exp(-dt * 5)); b.y = 0 }
      else if (b.doing === 'charge') {
        const k = clamp(b.t / 0.34, 0, 1)
        b.z = lerp(b.z, this.bossZ() - 0.5, k * 0.3); b.x = lerp(b.x, 0, k * 0.25); b.y = Math.sin(k * Math.PI) * 1.3
        if (k >= 1) { b.doing = 'done'; b.t = 0; this.strike(FRIEND, true); this.burst(0, 1, this.bossZ() - 0.4, 16) }
      } else if (b.doing === 'done') { b.x += (Math.sign(b.x || b.side) * 2.1 - b.x) * (1 - Math.exp(-dt * 4)); b.y = Math.abs(Math.sin(b.t * 7)) * 0.25; b.mood = 'yay' }
    }
  }

  private judge(b: Beast) {
    const out = this.nextStep!, m = b.m
    b.t = 0
    if (out.happy) {
      b.doing = 'join'; b.mood = 'yay'
      this.words.push({ s: 'Friend!', x: this.cx, y: 0.75, z: this.cz, t: 0, col: '#d6ffe9', px: 27 }); this.burst(b.x, 0.8, b.z, 14)
      this.say({ k: 'monster', happy: true, m, from: out.gate, to: out.spot.n })
      return
    }
    b.doing = 'eat'; b.mood = 'cross'; this.slow = 0.75; this.shake = 0.8
    this.words.push({ s: m.taste === 'small' ? 'Woken up! Half gone' : `Not ${signOf(m)}! Half gone`, x: 0, y: 1.6, z: b.z, t: 0, col: '#ffd6d6', px: 22 })
    const live = this.running().sort((p, q) => q.z - p.z), keep = Math.min(out.spot.n, DRAWN)
    live.slice(0, Math.max(0, live.length - keep)).forEach((p, i) => this.fling(p, [b.x, 0.45, b.z], 0.12 + (i % 24) * 0.02, 'leap'))
    this.shown = out.spot.n; this.pop = 1; this.streak = 0
    this.say({ k: 'monster', happy: false, m, from: out.gate, to: out.spot.n })
    if (out.spot.n <= 0) this.lose(0, this.st.boss)
  }

  /** Send a Pi through the air to a point in the world. */
  private fling(p: Pi, to: [number, number, number], wait: number, doing: Doing) {
    if (p.doing === 'run' || p.doing === 'cheer') p.z += this.cz
    p.doing = doing; p.t = 0; p.wait = wait; p.from = [p.x, p.y, p.z]; p.to = to
  }

  // ---------- the boss ----------

  private meet() {
    const worth = power(this.spot), out = fight(this.st.boss, worth, this.bus), pis = Math.max(0, this.spot.n)
    this.phase = 'fight'; this.pt = 0; this.speed = 0
    const blows = Math.min(this.st.boss, pis) // Pis' worth of hits, after the friends have had their turn
    this.fightPlan = { left: blows, every: 1.5 / Math.max(1, Math.min(blows, 75)), next: 0.45 + this.spot.friends * 0.34, per: Math.max(1, Math.ceil(blows / 75)), bus: out.helped, out, friends: this.spot.friends }
    this.beasts.filter(b => b.doing === 'join').forEach((b, i) => { b.doing = 'charge'; b.t = -0.3 - i * 0.34 })
    this.say({ k: 'boss', boss: this.st.boss, worth })
  }

  private strike(n: number, big = false) {
    this.bossLeft = Math.max(0, this.bossLeft - n); this.bossWob = Math.min(1.2, this.bossWob + (big ? 1 : 0.28)); this.shake = Math.max(this.shake, big ? 0.9 : 0.22)
    this.say({ k: 'hit', left: this.bossLeft, of: this.st.boss, big })
  }

  private battle() {
    const f = this.fightPlan!, bz = this.bossZ()
    if (this.pt < f.next || this.beasts.some(b => b.doing === 'charge')) return
    if (this.bossLeft <= 0) return this.win()
    if (f.left > 0) {
      f.next = this.pt + f.every
      const n = Math.min(f.per, f.left, this.bossLeft); f.left -= n
      if (n < f.per) f.left = 0
      const live = this.running().sort((p, q) => q.z - p.z), drawn = Math.max(1, Math.round((n / Math.max(1, this.shown)) * live.length))
      this.shown -= n
      live.slice(0, drawn).forEach(p => this.fling(p, [(this.dice() - 0.5) * 0.9, 0.5 + this.dice() * 0.9, bz - 0.35], 0, 'bonk'))
      this.strike(n)
      return
    }
    if (f.bus > 0) {
      // The bus lends a hand.
      if (f.bus === f.out.helped) { this.say({ k: 'honk' }); this.words.push({ s: 'Bus to the rescue!', x: 0, y: 1.9, z: this.cz, t: 0, col: '#fff3b8', px: 22 }) }
      const n = Math.min(f.bus, Math.max(1, Math.ceil(f.out.helped / 14))); f.bus -= n; f.next = this.pt + 0.07
      this.bus -= n; this.busKick = 1
      const p = this.newPi(0, this.cz); p.off = true; p.doing = 'ride'; this.fling(p, [(this.dice() - 0.5) * 0.8, 1, bz - 0.35], 0, 'bonk')
      this.strike(n)
      if (f.bus === 0) f.next = this.pt + 0.35
      return
    }
    this.lose(f.out.short, power(this.spot))
  }

  private win() {
    const f = this.fightPlan!, perfect = power(this.spot) >= this.st.best
    this.phase = 'after'; this.pt = 0; this.bossGone = 0.001; this.beaten++; this.shake = 1.2
    const record = !!this.o.best && this.beaten === this.o.best + 1
    if (perfect) this.perfect++
    for (let i = 0; i < (this.o.calm ? 12 : 70); i++) this.bits.push({ x: (this.dice() - 0.5) * 1.6, y: 0.6 + this.dice(), z: this.bossZ(), vx: (this.dice() - 0.5) * 6, vy: 3 + this.dice() * 5, vz: -this.dice() * 4, t: 0, life: 1.3 + this.dice() * 0.7, r: 0.05 + this.dice() * 0.05, col: CONFETTI[i % 6] })
    this.words.push({ s: perfect ? 'Perfect!' : f.out.spare ? `${f.out.spare} to spare` : 'Just made it!', x: 0, y: 2.3, z: this.cz + 1, t: -0.5, col: perfect ? '#ffe27a' : '#fff', px: perfect ? 40 : 30 })
    if (record) this.words.push({ s: 'New best!', x: 0, y: 1.2, z: this.cz + 1, t: -0.75, col: '#d6ffe9', px: 30 })
    const room = f.out.bus - this.bus, live = this.running()
    // The ones who fit get on the bus; everyone else stays behind and cheers.
    live.forEach((p, i) => {
      if (i < Math.min(room, live.length)) this.fling(p, [0, 0, 0], 0.45 + (i % 40) * 0.028, 'ride')
      else { p.doing = 'cheer'; p.t = 0; p.vy = 2 + this.dice() * 2 }
    })
    this.bus = f.out.bus
    this.say({ k: 'won', no: this.no, perfect, spare: f.out.spare, record })
  }

  private lose(short: number, worth: number) {
    if (this.phase === 'over') return
    this.phase = 'over'; this.pt = 0; this.bossLoss = true; this.bus = 0
    this.say({ k: 'over', no: this.no, short: short || this.st.boss - worth, worth, st: this.st, path: [...this.path] })
  }

  // ---------- the crowd ----------

  /** Where Pi `i` of `n` runs: a sunflower's spiral, stretched along the road as the crowd grows. */
  private slot(i: number, n: number): [number, number] {
    const sp = n > 60 ? 0.118 : 0.15, a = i * 2.39996, r = Math.sqrt(i + 0.4) * sp, R = Math.sqrt(n) * sp
    const wide = Math.min(1.3, 0.42 + n * 0.0055), sx = R > wide ? wide / R : 1
    return [Math.cos(a) * r * sx, (Math.sin(a) * r - R) / sx * 0.8]
  }
  /** The bus follows along on the hills, out of the way: where it is on the screen, and its unit. */
  private busAt(): [number, number, number] { return [52, Math.max(66, this.H * 0.13 + 12), 62] }

  private movePis(dt: number) {
    const live = this.running(), n = live.length
    const gate = this.phase === 'run' ? this.st.rows.map((_, r) => this.gateZ(r)) : []
    let i = 0
    for (const p of this.pis) {
      p.t += dt; p.ph += dt * (9 + (p.look % 5))
      if (p.wait > 0) { p.wait -= dt; if (p.doing === 'run') { if (p.wait <= 0) p.s = 0.15; i++; continue } if (p.wait > 0) continue; p.t = 0 }
      if (p.doing === 'run') {
        const [ox, oz] = this.slot(i++, n)
        // Everyone squeezes together to get through a gate, then spills out again.
        let squeeze = 1
        for (const g of gate) { const d = Math.abs(p.z + this.cz - g); if (d < 1.2) squeeze = Math.min(squeeze, d / 1.2) }
        const half = Math.max(0.42, Math.min(1.3, 0.42 + n * 0.0055)), tx = clamp(this.cx + ox * lerp(Math.min(1, 0.36 / half), 1, squeeze), -HALF_ROAD + 0.1, HALF_ROAD - 0.1)
        p.vx += ((tx - p.x) * 95 - p.vx * 15) * dt; p.vz += ((oz - p.z) * 70 - p.vz * 14) * dt
        p.x += p.vx * dt; p.z += p.vz * dt; p.vy -= 13 * dt; p.y += p.vy * dt
        if (p.y < 0) { p.y = 0; p.vy = this.o.calm ? 0 : this.speed > 0.6 ? 0.75 + (p.look % 4) * 0.16 : 0.35 }
        p.s += (1 - p.s) * Math.min(1, dt * 11)
      } else if (p.doing === 'bubble') { p.y += dt * (0.9 + p.t * 1.4); p.x += p.vx * dt }
      else if (p.doing === 'left') { p.x += p.vx * dt * Math.max(0, 1 - p.t * 2); p.vy -= 13 * dt; p.y = Math.max(0, p.y + p.vy * dt) }
      else if (p.doing === 'cheer') { p.vy -= 13 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = this.o.calm ? 0 : 2.2 + (p.look % 5) * 0.35 } }
      else {
        const dur = p.doing === 'ride' ? 0.5 : p.doing === 'leap' ? 0.3 : 0.24, k = Math.min(1, p.t / dur), up = 0.7
        if (k < 1 && p.doing !== 'ride' && !p.off) { p.x = lerp(p.from[0], p.to[0], k); p.z = lerp(p.from[2], p.to[2], k); p.y = lerp(p.from[1], p.to[1], k) + Math.sin(k * Math.PI) * up }
        else if (k < 1) { /* on its way to or from the bus: placed when it's drawn */ }
        else if (p.doing === 'ride') { p.t = 99; this.busKick = 1; this.say({ k: 'seat', bus: Math.round(this.busShown) }) }
        else if (p.doing === 'leap') p.t = 99
        else {
          // Bounced off the boss, spinning, and gone.
          if (k === 1 && p.t - dt < dur) { p.off = false; [p.x, p.y, p.z] = p.to; p.vx = (this.dice() - 0.5) * 7; p.vy = 3 + this.dice() * 3; p.vz = -2 - this.dice() * 3; this.bits.push({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.25, r: 0.22, col: '#fff', ring: true }) }
          p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        }
      }
    }
    const life: Record<Doing, number> = { run: Infinity, cheer: Infinity, bubble: 1.1, left: 1.3, ride: 50, leap: 50, bonk: 1.1 }
    this.pis = this.pis.filter(p => p.t < life[p.doing])
  }

  private burst(x: number, y: number, z: number, n: number) {
    this.bits.push({ x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.4, r: 0.75, col: '#fff', ring: true })
    if (this.o.calm) return
    for (let i = 0; i < n; i++) { const a = this.dice() * 6.28; this.bits.push({ x, y, z, vx: Math.cos(a) * (1 + this.dice() * 2), vy: 1.5 + this.dice() * 3.5, vz: Math.sin(a), t: 0, life: 0.5 + this.dice() * 0.5, r: 0.035 + this.dice() * 0.04, col: CONFETTI[i % 6] }) }
  }

  // ---------- the camera ----------

  private W = 380
  private H = 560
  /** World to screen: x, y and how many pixels one unit is there. */
  private at(x: number, z: number, y = 0): [number, number, number] {
    const { W, H } = this, d = z - this.cz, sh = this.o.calm ? 0 : this.shake * this.shake * 5
    const jx = Math.sin(this.t * 71) * sh, jy = Math.cos(this.t * 63) * sh
    const far = 9 + (this.phase === 'fight' ? 0.6 : 0), near = W / 3.75, u = (near * far) / Math.max(1.5, d + far), sky = H * 0.13, lift = (H * 0.8 - sky) / near
    return [W / 2 + (x - this.cx * 0.3) * u + jx, sky + lift * u - y * u + jy, u]
  }

  /** Which lane a tap at (px, py) means: the nearest gate of the row coming up. */
  laneAt(px: number): number {
    const z = this.spot.r < this.st.rows.length ? this.gateZ(this.spot.r) : this.cz
    return [0, 1, 2].reduce((a, j) => (Math.abs(this.at(laneX(j), z)[0] - px) < Math.abs(this.at(laneX(a), z)[0] - px) ? j : a), 0)
  }

  // ---------- painting ----------

  private sprite(look: number, mood: Mood) {
    const key = `${look}${mood}`, hit = this.sprites.get(key)
    if (hit) return hit
    const cv = this.o.make(150, 190), c = cv.getContext('2d')!
    c.translate(75, 160); c.scale(1.55, 1.55); drawPi(c, LOOKS[look], mood)
    this.sprites.set(key, cv)
    return cv
  }

  private paintPi(c: Ctx, x: number, y: number, u: number, p: Pi, mood: Mood, ground: number) {
    const k = u * 0.0046 * p.s
    if (ground > -1) ball(c, x, ground, 30 * k, 8 * k, '#2a1f5c2e')
    if (p.doing === 'run' || p.doing === 'cheer') { const f = Math.sin(p.ph * 1.3) * 7; const col = LOOKS[p.look].col[1]; ball(c, x - 12 * k, y - (3 + Math.max(0, f)) * k, 9 * k, 6 * k, col); ball(c, x + 12 * k, y - (3 + Math.max(0, -f)) * k, 9 * k, 6 * k, col) }
    const im = this.sprite(p.look, mood), sq = this.o.calm ? 0 : clamp(p.vy * 0.03, -0.14, 0.14)
    c.save(); c.translate(x, y - 3 * k)
    if (p.doing === 'bonk' && p.t > 0.24) c.rotate(p.t * 11 * (p.look % 2 ? 1 : -1))
    else if (p.doing === 'run') c.rotate(clamp(p.vx * 0.05, -0.3, 0.3) + Math.sin(p.ph * 0.65) * 0.07)
    c.scale((k * (1 - sq)) / 1.55, (k * (1 + sq)) / 1.55)
    c.drawImage(im, -75, -160)
    c.restore()
    if (p.doing === 'bubble') { c.strokeStyle = '#ffffffcc'; c.lineWidth = Math.max(1, 3 * k); c.fillStyle = '#bfeaff44'; c.beginPath(); c.arc(x, y - 32 * k, 44 * k, 0, Math.PI * 2); c.fill(); c.stroke() }
  }

  draw(c: Ctx, W: number, H: number) {
    this.W = W; this.H = H
    const w = worldOf(this.no), sc = SCENES[w], cam = this.cz
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip()
    // Sky, hills, land.
    const horizon = H * 0.13 + 6
    const g = c.createLinearGradient(0, 0, 0, horizon + 20); g.addColorStop(0, sc.sky[0]); g.addColorStop(1, sc.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, horizon + 20)
    if (w === 'night') for (let i = 0; i < 26; i++) ball(c, (i * 97) % W, (i * 53) % horizon, 1.2 + (i % 3) * 0.5, 1.2 + (i % 3) * 0.5, `rgba(255,255,255,${0.5 + Math.sin(this.t * 2 + i) * 0.4})`)
    else for (let i = 0; i < 4; i++) { const x = ((i * 137 + this.t * 5) % (W + 120)) - 60, y = 14 + (i * 23) % 34; ball(c, x, y, 24, 9, '#ffffffcc'); ball(c, x - 10, y - 6, 12, 9, '#ffffffcc'); ball(c, x + 8, y - 8, 14, 11, '#ffffffcc') }
    ball(c, W * 0.82, horizon * 0.42, 15, 15, w === 'night' ? '#fff3c4' : '#fff6cf')
    for (let i = 0; i < 6; i++) ball(c, ((i * 0.24 - 0.1) * W) - this.cx * 9, horizon + 8, W * 0.17, 20 + (i % 3) * 9, sc.hills[i % 2])
    c.fillStyle = sc.land[0]; c.fillRect(0, horizon, W, H - horizon)
    // Bands of land and road going by: this is what makes it feel fast.
    const from = Math.floor((cam - 5) / 2) * 2, till = cam + 74
    const quad = (x0: number, x1: number, a: number, b: number, col: string) => { const p = this.at(x0, a), q = this.at(x1, a), r = this.at(x1, b), s = this.at(x0, b); c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.lineTo(r[0], r[1]); c.lineTo(s[0], s[1]); c.closePath(); c.fill() }
    for (let z = from; z < till; z += 2) {
      const odd = (Math.round(z / 2) % 2 + 2) % 2
      if (odd) quad(-14, 14, z, z + 2, sc.land[1])
      quad(-HALF_ROAD - 0.1, HALF_ROAD + 0.1, z, z + 2.02, sc.edge)
      quad(-HALF_ROAD, HALF_ROAD, z, z + 2.02, sc.road[odd])
      for (const x of [-0.5, 0.5]) quad(x - 0.02, x + 0.02, z + 0.3, z + 1.2, sc.line)
    }
    // Arrows in the lane you're heading for.
    if (this.phase === 'run' && this.spot.r < this.st.rows.length) {
      const gz = this.gateZ(this.spot.r)
      for (let i = 0; i < 4; i++) { const z = gz - 0.7 - ((i * 0.9 - this.t * 2.2) % 3.6 + 3.6) % 3.6; if (z < cam + 0.7) continue; const [x, y, u] = this.at(laneX(this.aim), z); c.strokeStyle = '#ffffffd0'; c.lineWidth = u * 0.07; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - u * 0.16, y + u * 0.03); c.lineTo(x, y - u * 0.07); c.lineTo(x + u * 0.16, y + u * 0.03); c.stroke() }
    }

    // Everything that stands up, back to front.
    const things: { z: number; f: () => void }[] = []
    const seen = (z: number) => z > cam - 4 && z < till
    for (let k = Math.floor((cam - 4) / 1.7); k * 1.7 < till; k++) {
      const z = k * 1.7, side = k % 2 ? 1 : -1, x = side * (2.5 + ((k * 37) % 10) * 0.13)
      things.push({ z, f: () => { const [px, py, u] = this.at(x, z); if (px < -u || px > W + u) return; c.save(); c.translate(px, py); drawProp(c, w, Math.abs(k * 7) % 9, u, this.t); c.restore() } })
    }
    this.st.rows.forEach((row, r) => {
      const z = this.gateZ(r), k = this.kick[r]
      if (!seen(z) || k >= 1) return
      row.gates.forEach((g, j) => {
        const cur = r === this.spot.r && this.phase !== 'over'
        const look: GateLook = r < this.spot.r ? (this.path[r] === j ? 'gone' : 'shut') : cur ? (j === this.aim ? 'aim' : canStep(this.spot.lane, j) ? 'open' : 'shut') : 'far'
        if (r < this.spot.r && this.path[r] !== j && k > 0.5) return
        things.push({ z: z - (r < this.spot.r ? 0.02 : 0), f: () => { const [px, py, u] = this.at(laneX(j), z); c.save(); c.translate(px, py); drawGate(c, g, u, look, look === 'gone' ? k : 0, this.t); c.restore() } })
      })
    })
    for (const b of this.beasts) {
      if (!seen(b.z)) continue
      things.push({ z: b.z, f: () => {
        const [sx, py, u] = this.at(b.x, b.z), px = b.doing === 'join' ? clamp(sx, u * 0.3, W - u * 0.3) : sx, y = this.at(b.x, b.z, b.y)[1], waiting = b.doing === 'wait' || b.doing === 'come'
        ball(c, px, py, u * 0.42, u * 0.1, '#2a1f5c2e')
        const small = Math.max(u * 0.74, waiting ? 42 : 30)
        c.save(); c.translate(px - (waiting && b.x > 0 ? small * 0.25 : 0), y); if (b.doing === 'charge' || b.doing === 'join') c.rotate(Math.sin(b.t * 9) * 0.13)
        drawMonster(c, b.m, small, b.doing === 'charge' || b.doing === 'done' ? 'yay' : b.mood, this.t + b.row, waiting, b.full); c.restore()
      } })
    }
    const bz = this.bossZ()
    if (seen(bz)) things.push({ z: bz, f: () => this.paintBoss(c, bz) })
    const mood: Mood = this.phase === 'after' ? 'yay' : this.beasts.some(b => b.doing === 'eat') || (this.phase === 'fight' && this.bossLeft > this.shown + this.bus) ? 'scared' : 'run'
    for (const p of this.pis) {
      if (p.wait > 0 && p.doing === 'run') continue
      const own = p.doing === 'run', z = own ? p.z + cam : p.z
      const pz = p.doing === 'cheer' ? p.z + cam : z
      things.push({ z: pz - 0.001, f: () => {
        let [px, g, u] = this.at(p.x, pz), y = this.at(p.x, pz, p.y)[1]
        if ((p.doing === 'ride' || p.off) && p.wait <= 0) {
          // Between the road and the bus, which isn't on the road: a hop across the screen.
          const k = Math.min(1, p.t / (p.off ? 0.24 : 0.5)), b = this.busAt(), e = p.off ? this.at(p.to[0], p.to[2], p.to[1]) : this.at(p.from[0], p.from[2], p.from[1]), q = p.off ? k : 1 - k
          px = lerp(b[0], e[0], q); y = lerp(b[1] - b[2] * 0.6, e[1], q) - Math.sin(k * Math.PI) * 50; u = lerp(b[2] * 0.8, e[2], q); g = -99
        }
        const a = p.doing === 'left' ? clamp(1.3 - p.t, 0, 1) * 2 : p.doing === 'bubble' ? clamp((1.1 - p.t) * 4, 0, 1) : 1
        if (a < 1) c.globalAlpha = a
        this.paintPi(c, px, y, u, p, p.doing === 'cheer' || p.doing === 'ride' ? 'yay' : p.doing === 'bubble' || p.doing === 'leap' ? 'scared' : p.doing === 'left' ? 'sleep' : p.doing === 'bonk' && p.t > 0.24 ? 'dizzy' : mood, p.y > 2 ? -99 : g)
        c.globalAlpha = 1
      } })
    }
    for (const b of this.bits) things.push({ z: b.z, f: () => {
      const [px, , u] = this.at(b.x, b.z), y = this.at(b.x, b.z, b.y)[1], k = b.t / b.life
      if (b.ring) { c.globalAlpha = 1 - k; c.strokeStyle = b.col; c.lineWidth = u * 0.07 * (1 - k) + 0.5; c.beginPath(); c.arc(px, y, b.r * u * (0.4 + k), 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; return }
      c.save(); c.globalAlpha = clamp((1 - k) * 3, 0, 1); c.translate(px, y); c.rotate(b.t * 9 + b.r * 99); c.fillStyle = b.col; c.fillRect(-b.r * u, -b.r * u * 0.6, b.r * u * 2, b.r * u * 1.2); c.restore()
    } })
    things.sort((a, b) => b.z - a.z)
    const paintBus = () => { const [x, y, u] = this.busAt(); ball(c, x, y, u * 0.6, u * 0.1, '#2a1f5c2e'); c.save(); c.translate(x, y); drawBus(c, u * 0.94, this.busShown, SEATS, this.t, this.busKick); c.restore(); pill(c, `${Math.round(this.busShown)}/${SEATS}`, x, y + 11, 13) }
    this.tag = null
    for (const t of things) t.f()
    paintBus()
    ;(this.tag as (() => void) | null)?.()

    // Speed lines while dashing.
    if (this.dash && !this.o.calm) for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = W * 0.42 + ((this.t * 900 + i * 83) % (W * 0.4)); c.strokeStyle = '#ffffff70'; c.lineWidth = 3; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * r, H * 0.45 + Math.sin(a) * r); c.lineTo(W / 2 + Math.cos(a) * (r + 40), H * 0.45 + Math.sin(a) * (r + 40)); c.stroke() }

    // The number over the crowd.
    if (this.phase !== 'after' && this.shown > 0) {
      const [px, py, u] = this.at(this.cx, cam - 0.95), big = 1 + (this.o.calm ? 0 : Math.sin(this.pop * Math.PI) * 0.3)
      pill(c, this.shown.toLocaleString(), clamp(px, 34, W - 34), Math.min(py, H - 24), Math.min(30, u * 0.29) * big)
      const pals = this.beasts.filter(b => b.doing === 'join' || (b.doing === 'charge' && b.t < 0)).length
      if (pals) pill(c, `+${pals * FRIEND}`, clamp(px, 34, W - 34) + u * 0.62, Math.min(py, H - 24), Math.min(18, u * 0.18), CANDY.mint[0])
    }
    for (const q of this.words) {
      if (q.t < 0) continue
      const [px] = this.at(q.x, q.z), y = this.at(q.x, q.z, q.y)[1], k = q.t / 1.1, s = this.o.calm ? 1 : Math.min(1, q.t * 8) * (1 + Math.max(0, 0.25 - q.t) * 1.4)
      c.globalAlpha = clamp((1 - k) * 3, 0, 1); c.font = `700 ${q.px}px Fredoka, Nunito, sans-serif`
      const half = c.measureText(q.s).width / 2 + 8
      c.save(); c.translate(clamp(px, half, Math.max(half, W - half)), Math.max(28, y - k * 34)); c.scale(s, s); text(c, q.s, 0, 0, q.px, q.col, INK); c.restore(); c.globalAlpha = 1
    }
    c.restore()
  }

  /** The boss's number, painted last so no flying Pi covers it. */
  private tag: (() => void) | null = null

  private paintBoss(c: Ctx, z: number) {
    const g = this.bossGone
    let [px, py, u] = this.at(0, z)
    const frac = this.bossLeft / this.st.boss, look = bossLook(this.no)
    let size = u * 0.78 * (0.62 + 0.38 * frac)
    if (g > 0) {
      // Out of puff: it whizzes off round the sky like a balloon let go.
      const k = clamp(g / 1.3, 0, 1)
      if (k >= 1) return
      if (this.o.calm) { c.globalAlpha = 1 - k } else { px += Math.sin(k * 11) * this.W * 0.3 * k; py -= k * this.H * 0.75 - Math.sin(k * 15) * 40 }
      size *= 1 - k * 0.8
      c.save(); c.translate(px, py - size); c.rotate(this.o.calm ? 0 : k * 17); c.translate(0, size); drawBoss(c, look, size, 'puff', this.t, 0); c.restore(); c.globalAlpha = 1
      return
    }
    ball(c, px, py, size * 1, size * 0.2, '#2a1f5c30')
    const jump = this.bossLoss && !this.o.calm ? Math.abs(Math.sin(this.pt * 6)) * size * 0.4 : 0
    c.save(); c.translate(px, py - jump); drawBoss(c, look, size, this.bossLoss ? 'win' : frac < 0.35 ? 'worried' : 'grin', this.t, this.bossWob); c.restore()
    this.tag = () => pill(c, this.bossLeft.toLocaleString(), px, Math.max(18, py - jump - size * 2.62), clamp(size * 0.42, 17, 34), INK, '#fff')
  }
}

/** Plays a walking show up to a moment: each pick as soon as the crowd is waiting for it, then `after` seconds more. */
export function playTo(s: Show, picks: readonly number[], after: number) {
  for (const j of picks) {
    for (let t = 0; !s.waiting && t < 30; t += 1 / 30) s.update(1 / 30)
    s.steer(j); s.update(1 / 30)
  }
  for (let t = 0; t < after; t += 1 / 30) s.update(1 / 30)
}

/** Where gate `j` of the row ahead stands while a crowd in `lane` waits for it, in percent of the canvas: the How to play's hand points there. */
export function gateSpot(lane: number, j: number): { left: string; top: string } {
  const near = 9 / (STOP + 9)
  return { left: `${50 + ((laneX(j) - laneX(lane) * 0.3) * near * 100) / 3.75}%`, top: `${13 + 67 * near - 6}%` }
}
