import { ball, type Ctx } from '../components/chaserArt'
import { OWLS } from '../components/CodePieces'
import { Bits } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { FAMILIES } from '../lib/code'
import { seeded } from '../lib/rng'
import { backdrop, BAR, barrelLight, barrelSkin, CELL, DOOR, drawAir, drawBarrel, drawBow, drawBranch, drawCord, drawDoor, drawHollow, drawOwl, drawPadlock, drawTrunk, drawTube, paintOf, pill, PLACE, sign, SLOT, STILL, tall, text, type Look, type Paint, type Pose } from './code-art'

/**
 * Lab: Code's owls on a branch over a real lock, three ways on one engine.
 *
 * The show never learns the secret, the owls' real rules, or whether the code
 * on the barrels is right. The page asks the rules and hands over one answer at
 * a time, and until the owl nods or shakes its head, a yes and a no look
 * exactly the same. Where an owl looks comes only from its public topic.
 */
export type { Look }
export type Tell =
  | { k: 'tick'; i: number; v: number } | { k: 'value'; i: number; v: number } | { k: 'stop'; i: number }
  | { k: 'flap'; far: boolean } | { k: 'perch'; on: 'branch' | 'lock' } | { k: 'look' } | { k: 'answer'; j: number; code: number; yes: boolean } | { k: 'again'; j: number }
  | { k: 'pull' } | { k: 'clank' } | { k: 'puff'; j: number } | { k: 'click' } | { k: 'open' } | { k: 'cheer' } | { k: 'done' }
  | { k: 'doze'; j: number } | { k: 'wake' } | { k: 'hello'; j: number }
type Mood = 'idle' | 'peer' | 'yes' | 'no' | 'again' | 'gasp' | 'puff' | 'wave' | 'win' | 'wake'
type Antic = 'blink' | 'glance' | 'spin' | 'shuffle' | 'stretch' | 'yawn' | 'tilt'

export interface Options {
  look: Look
  /** Each owl's topic, as an index into FAMILIES. That is public; the rule isn't handed over. */
  fams: readonly number[]
  dial: readonly number[]
  calm?: boolean; dark?: boolean; quick?: boolean
  tell?: (e: Tell) => void
  make?: (w: number, h: number) => HTMLCanvasElement
}

export const W = 360, H = 360
/** The barrels an owl's topic is about: all it takes to know where that owl looks. */
export const cares = (fam: number): readonly number[] => { const m = /^(?:v3|par)(\d)$|^cmp(\d)(\d)$/.exec(FAMILIES[fam].id); return !m ? [0, 1, 2] : m[1] ? [+m[1]] : [+m[2], +m[3]] }

/** Seconds: down to the lock, looking, and back. The answer comes after the first two, whatever it is. */
export const DOWN = 0.26, PEER = 0.3, STAY = 0.62, BACK = 0.34
const N = 46, DX = 8

/** The branch, as a row of points that pull on their neighbours. What sits or hangs on it bends it. */
class Branch {
  y = new Float64Array(N); v = new Float64Array(N); load = new Float64Array(N)
  private readonly k: Float64Array
  constructor(look: Look) {
    // Held at the trunk, and looser the farther out.
    this.k = Float64Array.from({ length: N }, (_, i) => { const x = i * DX; return look === 'padlock' ? 90 + 5200 * Math.exp(-x / 26) : look === 'door' ? 80 + 1500 * Math.exp(-(((x - 180) / 74) ** 2)) : 85 + 5200 * (Math.exp(-x / 26) + Math.exp(-(360 - x) / 26)) })
  }
  at(x: number) { const q = clamp(x / DX, 0, N - 1.001), i = Math.floor(q); return lerp(this.y[i], this.y[i + 1], q - i) }
  speed(x: number) { return this.v[clamp(Math.round(x / DX), 0, N - 1)] }
  slope(x: number) { return (this.at(x + 12) - this.at(x - 12)) / 24 }
  kick(x: number, dv: number, wide = 3) { for (let i = 0; i < N; i++) this.v[i] += dv * Math.exp(-(((i * DX - x) / (wide * DX)) ** 2)) }
  weigh(x: number, w: number) { for (let i = 0; i < N; i++) this.load[i] += w * Math.exp(-(((i * DX - x) / 14) ** 2)) }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 300)), h = dt / n, T = 7000
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < N; i++) { const l = this.y[Math.max(0, i - 1)], r = this.y[Math.min(N - 1, i + 1)]; this.v[i] += (T * (l + r - 2 * this.y[i]) - this.k[i] * this.y[i] - 5.5 * this.v[i] + this.load[i]) * h }
      for (let i = 0; i < N; i++) this.y[i] = clamp(this.y[i] + this.v[i] * h, -34, 34)
    }
  }
}
type Spot = () => { x: number; y: number }
interface Flight { from: { x: number; y: number }; to: Spot; t: number; dur: number; high: number; land?: () => void; loop?: { ax: number; ay: number } }
interface Bird {
  j: number; home: number; p: { x: number; y: number }; on: Spot; at: 'branch' | 'lock' | 'air'
  fl: Flight | null; pose: Pose; sq: number; sv: number; flap: number
  mood: { m: Mood; t: number; left: number }; antic: { a: Antic; t: number; dur: number; side: number } | null
  face: number; look: { x: number; y: number; left: number } | null
}
interface Barrel { rot: number; v: number; aim: number; held: boolean; grab: number; hv: number; last: number; still: boolean; glow: number; glowTo: number }

export class OwlShow {
  readonly o: Options
  /** The digits as the player has set them: a barrel still rolling is already on its way to this one. */
  value: number[]
  state: 'play' | 'open' = 'play'
  /** ✓ or ✗ on an owl's tag, for the code on the barrels now. */
  marks: (boolean | null)[]
  nudge: number | null = null
  readonly birds: Bird[]
  readonly barrels: Barrel[]
  readonly branch: Branch
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(11)
  private readonly luck = seeded(29)
  private queue: (() => void)[] = []
  private playing = false
  private P: Paint
  private art: { skins: HTMLCanvasElement[]; light: HTMLCanvasElement; back: HTMLCanvasElement; key: string } | null = null
  private pull = 0
  private hit = { a: 0, v: 0 }
  private swing = { a: 0, v: 0 }
  private lockY = { a: 0, v: 0 }
  private bow = { up: 0, turn: 0 }
  private fall = 0
  private door = 0
  private owlet = 0
  private gap = 0
  private bubbles: { j: number; s: string; t: number; life: number; yes?: boolean }[] = []
  private quiet = 0
  private asleep = -1
  private next = 1.4
  private awake = 2

  constructor(o: Options) {
    this.o = o; this.value = [...o.dial]; this.marks = o.fams.map(() => null); this.bits = new Bits(this.dice); this.branch = new Branch(o.look); this.P = paintOf(o.look, !!o.dark)
    this.barrels = o.dial.map(v => ({ rot: v - 1, v: 0, aim: v - 1, held: false, grab: 0, hv: 0, last: v - 1, still: true, glow: 0, glowTo: 0 }))
    this.birds = o.fams.map((_, j) => ({ j, home: this.homeOf(j), p: { x: 0, y: 0 }, on: () => this.perch(j), at: 'branch', fl: null, pose: { ...STILL }, sq: 0, sv: 0, flap: j * 1.7, mood: { m: 'idle', t: 0, left: 0 }, antic: null, face: 0, look: null }))
    this.setLook(!!o.dark, !!o.calm)
    for (let k = 0; k < 150; k++) { this.weigh(); this.branch.step(1 / 60) }
    for (const b of this.birds) b.p = b.on()
    // A new board: they drop onto the branch one after another.
    if (!o.quick && !o.calm) this.birds.forEach((b, n) => { b.at = 'air'; const x = b.home + (n % 2 ? 70 : -70); b.p = { x, y: -70 }; b.fl = { from: { x, y: -70 }, to: () => this.perch(b.j), t: -0.1 - n * 0.09, dur: 0.42, high: 0, land: () => this.landed(b) } })
  }

  // ---------- where things are ----------

  private homeOf(j: number) {
    const n = this.o.fams.length
    if (this.o.look === 'padlock') return (n === 4 ? [48, 100, 246, 306] : n === 5 ? [36, 92, 170, 250, 312] : n === 3 ? [70, 170, 290] : [30, 82, 143, 197, 260, 316])[j]
    return lerp(this.o.look === 'door' ? 40 : 36, this.o.look === 'door' ? 320 : 324, n === 1 ? 0.5 : j / (n - 1))
  }
  branchAt = (x: number) => 104 - Math.sin((x / 360) * Math.PI) * 3 + this.branch.at(x)
  /** An owl over the padlock's bow stands on the bow. */
  private perch(j: number) { const x = this.homeOf(j), bow = this.o.look === 'padlock' && x > 130 && x < 210 && this.state === 'play'; return { x, y: this.branchAt(x) + (bow ? -12 : 1.5) } }
  private place() { return PLACE[this.o.look] }
  /** A spot on the lock, wherever the lock is swinging. */
  private onto(x: number, y: number) {
    if (this.o.look === 'door') return { x, y }
    const px = this.o.look === 'padlock' ? 170 : 180, py = 96, a = this.swing.a, dy = this.lift()
    return { x: px + (x - px) * Math.cos(a) - (y - py) * Math.sin(a), y: py + (x - px) * Math.sin(a) + (y - py) * Math.cos(a) + dy }
  }
  /** How far the lock hangs below its place: it goes with the branch, and falls off it at the end. */
  private lift() { return this.o.look === 'door' ? 0 : this.o.look === 'padlock' ? (this.fall > 0 ? this.fall * 17 : this.branch.at(170) - this.hang) + this.lockY.a : this.branch.at(80) * 0.5 + this.branch.at(280) * 0.5 - this.hang + this.lockY.a }
  private hang = 0
  private spotOn(j: number): Spot { const c = cares(this.o.fams[j]), xs = this.place().xs, x = c.reduce((a, i) => a + xs[i], 0) / c.length; return () => this.onto(x, this.place().top + (this.o.look === 'door' ? -3 : -2)) }

  /** Where the page puts its buttons, in percent of the canvas. */
  static spots(look: Look, n: number) {
    const s = new OwlShow({ look, fams: Array.from({ length: n }, () => 0), dial: [1, 1, 1], quick: true }), pc = (x: number, y: number, w: number, h: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` })
    const { xs, y, handle } = s.place()
    return { owls: s.birds.map(b => pc(b.home - 26, 34, 52, 94)), dials: xs.map(x => pc(x - 33, y - 52, 66, 104)), handle: pc(clamp(handle[0] - 26, 0, W - 52), handle[1] - 40, 52, 92) }
  }

  // ---------- small helpers ----------

  get resting() { return !!this.o.calm && this.awake <= 0 }
  /** Something the player did is still being shown. */
  get busy() { return this.playing || this.queue.length > 0 || this.birds.some(b => b.fl) || this.barrels.some(b => !b.still) }
  private tell(e: Tell) { this.awake = 1.6; this.o.tell?.(e) }
  private feel(b: Bird, m: Mood, left: number) { b.mood = { m, t: 0, left }; b.antic = null }
  private say(j: number, s: string, life = 1.5, yes?: boolean) { this.bubbles = this.bubbles.filter(x => x.j !== j); this.bubbles.push({ j, s, t: 0, life, yes }) }
  private pick = (a: readonly string[]) => a[Math.floor(this.luck() * a.length)]
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.P = paintOf(this.o.look, dark); this.art = null; this.awake = 1 }

  private fly(b: Bird, to: Spot, dur: number, high: number, land?: () => void, loop?: Flight['loop']) {
    if (b.at === 'branch' && !this.o.calm) { this.branch.kick(b.home, 125); this.puffs(b.p.x, b.p.y, 3) }
    b.at = 'air'; b.antic = null; b.fl = { from: { ...b.p }, to, t: 0, dur: this.o.calm ? Math.min(dur, 0.16) : dur, high: this.o.calm ? 0 : high, land, loop: this.o.calm ? undefined : loop }
  }
  private landed(b: Bird) {
    b.at = 'branch'; b.on = () => this.perch(b.j); if (this.o.calm) return
    b.sv += 6; this.branch.kick(b.home, 165); this.tell({ k: 'perch', on: 'branch' })
  }
  private puffs(x: number, y: number, n: number) { this.bits.spray('puff', n, x, y, 0, 40, ['#ffffffb0'], 4, 0.35, 5) }
  private home(b: Bird, dur = BACK) { for (const q of this.bubbles) if (q.j === b.j) q.life = Math.min(q.life, q.t + 0.16); this.tell({ k: 'flap', far: true }); this.fly(b, () => this.perch(b.j), dur, 26, () => this.landed(b)) }

  /** Anything the player does wakes whoever dozed off. */
  private stir() {
    this.quiet = 0; this.awake = 1.6
    if (this.asleep >= 0) { const b = this.birds[this.asleep]; this.asleep = -1; if (b.at === 'branch' && b.mood.m === 'idle') { this.feel(b, 'wake', 0.6); b.sv -= 5; if (!this.o.calm) this.branch.kick(b.home, 90) } this.say(b.j, OWLS[b.j].wake, 1.1); this.tell({ k: 'wake' }) }
  }

  // ---------- barrels ----------

  private set(i: number, aim: number) {
    const b = this.barrels[i], v = (((aim % 5) + 5) % 5) + 1
    b.aim = aim; b.still = false
    if (v !== this.value[i]) { this.value[i] = v; this.marks = this.marks.map(() => null); this.tell({ k: 'value', i, v }) }
    // They look at the barrel that moved. That is all they do.
    for (const o of this.birds) if (o.at === 'branch') o.look = { x: clamp((this.place().xs[i] - o.home) / 90, -1, 1), y: 0.9, left: 0.8 }
  }
  /** One digit on (or back), by a tap, a button or a key. A tap while it rolls adds to where it is going. */
  turn(i: number, step: number) { if (this.state !== 'play' || this.barrels[i].held) return; this.stir(); this.set(i, this.barrels[i].aim + step) }
  /** Puts a whole code on the barrels, each the short way round. */
  dial(d: readonly number[]) { if (this.state !== 'play') return; this.stir(); d.forEach((v, i) => { const b = this.barrels[i], now = (((b.aim % 5) + 5) % 5) + 1, by = ((v - now + 7) % 5) - 2; b.held = false; if (by) this.set(i, b.aim + by) }) }
  hold(i: number) { if (this.state !== 'play') return; this.stir(); const b = this.barrels[i]; b.held = true; b.grab = b.rot; b.hv = 0; b.still = false }
  /** A finger has moved this far (in the show's own units, down is positive) since it took hold. */
  drag(i: number, dy: number, speed: number) { const b = this.barrels[i]; if (!b.held || this.state !== 'play') return; b.rot = b.grab - dy / CELL; b.hv = -speed / CELL; this.set(i, Math.round(b.rot)); this.ticks(i) }
  /** Let go: it rolls on as far as it was thrown, and always to a digit. */
  drop(i: number) { const b = this.barrels[i]; if (!b.held) return; b.held = false; b.v = clamp(b.hv, -22, 22); this.set(i, Math.round(b.rot + clamp(b.hv * 0.16, -5, 5))) }
  private ticks(i: number) { const b = this.barrels[i], r = Math.round(b.rot); if (r !== b.last) { b.last = r; this.tell({ k: 'tick', i, v: (((r % 5) + 5) % 5) + 1 }); if (this.o.look !== 'door' && !this.o.calm) this.swing.v += (i - 1) * 0.012 + 0.008 } }

  // ---------- what the player does ----------

  private run(scene: () => void) { this.queue.push(scene); this.clock.hurry = this.playing; if (!this.playing) this.go() }
  private go() { const s = this.queue.shift(); this.playing = !!s; this.clock.hurry = this.queue.length > 0; s?.() }

  /** An owl is asked. The rules have answered already; it shows in the nod. */
  ask(j: number, yes: boolean, line?: string) {
    if (this.state !== 'play') return
    this.stir(); const code = this.value.reduce((a, v) => a * 5 + v - 1, 0)
    this.run(() => {
      const b = this.birds[j], T = this.clock, calm = !!this.o.calm, down = calm ? 0.1 : DOWN, peer = calm ? 0.12 : PEER, care = cares(this.o.fams[j]), xs = this.place().xs
      this.tell({ k: 'flap', far: false }); this.fly(b, this.spotOn(j), down, 34, () => { b.at = 'lock'; b.on = this.spotOn(j); b.sv += 7; if (!calm) { this.lockY.v += 70; this.swing.v += (b.p.x - 180) * 0.0009 } this.tell({ k: 'perch', on: 'lock' }) })
      for (const o of this.birds) if (o !== b && o.at === 'branch') o.look = { x: clamp((this.spotOn(j)().x - o.home) / 90, -1, 1), y: 0.8, left: down + peer + 0.5 }
      T.at(down, () => { this.feel(b, 'peer', 9); this.tell({ k: 'look' }); for (const i of care) this.barrels[i].glowTo = 1 })
      T.act(down, peer, k => { const x = xs[care[Math.min(care.length - 1, Math.floor(k * care.length))]]; b.look = { x: clamp((x - b.p.x) / 40, -1, 1), y: 1, left: 0.2 } })
      T.at(down + peer, () => {
        for (const i of care) this.barrels[i].glowTo = 0
        b.look = null; this.feel(b, yes ? 'yes' : 'no', STAY + 0.2); this.say(j, line ?? this.pick(yes ? OWLS[j].yes : OWLS[j].no), 1.5, yes)
        if (this.now() === code) this.marks[j] = yes
        this.tell({ k: 'answer', j, code, yes })
      })
      T.at(down + peer + (calm ? 0.5 : STAY), () => { this.home(b); this.go() })
    })
  }
  now() { return this.value.reduce((a, v) => a * 5 + v - 1, 0) }
  /** The same question twice: no flight, only a look. */
  again(j: number) { if (this.state !== 'play') return; this.stir(); const b = this.birds[j]; this.feel(b, 'again', 0.95); this.say(j, OWLS[j].again); this.tell({ k: 'again', j }) }
  /** The hint picks this owl. */
  hello(j: number) { this.stir(); this.nudge = j; const b = this.birds[j]; this.feel(b, 'wave', 1.5); b.sv -= 4; this.say(j, OWLS[j].wave); this.tell({ k: 'hello', j }) }
  /** The code is tried: `no` is the owl whose rule says no, or null when it is right. */
  guess(no: number | null) {
    if (this.state !== 'play') return
    this.stir(); if (no === null) this.state = 'open'
    this.run(() => (no === null ? this.opens() : this.stuck(no)))
  }
  private stuck(j: number) {
    const T = this.clock, b = this.birds[j], calm = !!this.o.calm
    this.tell({ k: 'pull' })
    T.act(0, 0.1, k => { this.pull = 0.34 * k * k })
    T.at(0.1, () => {
      this.tell({ k: 'clank' }); T.freeze(0.085); T.jolt(0.5)
      if (!calm) { this.hit.v = 9; this.swing.v += 0.5; this.lockY.v += 40; this.barrels.forEach((q, i) => { if (!q.held && q.still) { q.v = (i % 2 ? 1 : -1) * 2.4; q.still = false } }); const [x, y] = this.place().handle; this.bits.spray('star', 7, x - 14, y, 0, 90, ['#ffc83d', '#ffffff', '#ff6b6b'], 5, 0.4) }
      for (const o of this.birds) if (o !== b) { this.feel(o, 'gasp', 0.75); if (o.at === 'branch' && !calm) o.sv -= 4 }
    })
    const [hx, hy] = this.place().perch
    T.at(0.2, () => { this.tell({ k: 'flap', far: false }); this.fly(b, () => this.onto(hx, hy), 0.28, 40, () => { b.at = 'lock'; b.on = () => this.onto(hx, hy); b.sv += 9; this.feel(b, 'puff', 1.1); this.say(j, OWLS[j].caught, 1.5, false); this.tell({ k: 'puff', j }); if (!calm) this.hit.v += 5 }) })
    T.act(0.5, 0.2, k => { this.pull = 0.34 * (1 - ease(k)) })
    T.at(0.62, () => { if (this.queue.length) { this.home(b); this.go() } else T.at(0.75, () => { this.home(b); this.go() }) })
  }
  private opens() {
    const T = this.clock, calm = !!this.o.calm, { look } = this.o
    this.tell({ k: 'pull' })
    T.act(0, 0.24, k => { this.pull = ease(k) })
    T.at(0.24, () => { this.tell({ k: 'click' }); T.freeze(0.09); this.barrels.forEach(b => { b.glowTo = 1 }) })
    T.at(0.36, () => {
      this.tell({ k: 'open' }); T.jolt(0.35)
      const [x, y] = [180, look === 'padlock' ? 150 : 246]; this.bits.spray('paper', 34, x, y, 0, 190, ['#ff8a8a', '#6fd3ff', '#ffc83d', '#22c493', '#a58bff', '#ff7ac6'], 8, 1.3, 26)
    })
    if (look === 'padlock') {
      T.act(0.36, 0.1, k => { this.bow.up = 18 * out(k) }); T.act(0.46, 0.26, k => { this.bow.turn = 2.5 * out(k) })
      T.act(0.7, 0.16, k => { this.fall = Math.max(0.001, k * k) }); T.at(0.86, () => { T.jolt(0.4); if (!calm) { this.lockY.v += 60; this.puffs(80, 348, 6); this.puffs(260, 348, 6) } this.tell({ k: 'clank' }) })
      T.at(0.72, () => this.branch.kick(170, calm ? 0 : -300, 9))
    } else if (look === 'door') {
      T.act(0.4, 0.55, k => { this.door = out(k) }); T.act(0.62, 0.4, k => { this.owlet = clamp(k * 1.25 - 0.1, 0, 1) + Math.sin(k * Math.PI) * 0.16 }); T.at(0.5, () => this.branch.kick(180, calm ? 0 : -260, 12))
    } else {
      T.act(0.36, 0.3, k => { this.gap = 13 * (1 - Math.cos(k * 7) * Math.exp(-k * 3)) }); T.at(0.5, () => this.branch.kick(180, calm ? 0 : -280, 10)); T.at(0.5, () => { if (!calm) this.swing.v += 1.1 })
    }
    // Off they all go, round once, and down again. On the swing, they come down on the swing.
    this.birds.forEach((b, n) => T.at(0.6 + n * 0.06, () => {
      this.feel(b, 'win', 99); this.tell({ k: 'flap', far: true }); const count = this.birds.length, x = lerp(84, 276, count === 1 ? 0.5 : n / (count - 1)), to: Spot = look === 'swing' ? () => this.onto(x, 190) : () => this.perch(b.j)
      this.fly(b, to, calm ? 0.1 : 0.95, 0, () => { if (look === 'swing') { b.at = 'lock'; b.on = to; b.sv += 7; this.lockY.v += 45; this.swing.v += (n % 2 ? -1 : 1) * 0.35; this.tell({ k: 'perch', on: 'lock' }) } else this.landed(b); this.feel(b, 'win', 99); if (n % 2 === 0) this.say(b.j, OWLS[b.j].win, 1.9) }, { ax: (b.home < 180 ? 1 : -1) * (34 + (n % 3) * 12), ay: 40 })
    }))
    T.at(0.8, () => this.tell({ k: 'cheer' }))
    T.at(calm ? 0.9 : 2.5, () => { this.tell({ k: 'done' }); this.go() })
  }
  /** A tap once the lock is open: get on with it. */
  hasten() { if (this.state === 'open') this.clock.hurry = true }

  // ---------- time ----------

  private weigh() {
    this.branch.load.fill(0)
    if (this.o.calm) { this.branch.y.fill(0); this.branch.v.fill(0); return }
    for (const b of this.birds) if (b.at === 'branch') this.branch.weigh(b.home, 2500)
    if (this.o.look === 'padlock' && this.fall === 0) this.branch.weigh(170, 2600); else if (this.o.look === 'swing') for (const x of [80, 280]) this.branch.weigh(x, 1700 + this.birds.filter(b => b.at === 'lock').length * 500)
  }
  private antics(d: number) {
    this.quiet += d; this.next -= d
    if (this.state !== 'play') return
    if (this.next <= 0) {
      // Who does what, and when, is a matter of the show's own dice and nothing else.
      const a = this.dice(), who = Math.floor(this.dice() * this.birds.length), side = this.dice() < 0.5 ? -1 : 1, b = this.birds[who]
      this.next = 0.35 + this.dice() * 0.9
      const kind: Antic = a < 0.5 ? 'blink' : a < 0.7 ? 'glance' : a < 0.79 ? 'tilt' : a < 0.86 ? 'shuffle' : a < 0.92 ? 'stretch' : a < 0.96 ? 'yawn' : 'spin'
      if (b.at === 'branch' && b.mood.m === 'idle' && !b.antic && this.asleep !== who && !this.o.calm) {
        b.antic = { a: kind, t: 0, side, dur: { blink: 0.13, glance: 1.1, tilt: 1.2, shuffle: 0.5, stretch: 1, yawn: 1, spin: 1.3 }[kind] }
        if (kind === 'glance') { const n = this.birds[who + side]; if (n?.at === 'branch' && n.mood.m === 'idle' && !n.antic && this.asleep !== who + side) n.antic = { a: 'glance', t: -0.35, side: -side, dur: 1 } }
        if (kind === 'shuffle') this.branch.kick(b.home, 70)
      }
    }
    if (this.quiet > 12 && this.asleep < 0 && !this.busy) { const who = Math.floor(this.dice() * this.birds.length); this.asleep = who; this.birds[who].antic = null; this.say(who, OWLS[who].doze, 1.8); this.tell({ k: 'doze', j: who }) }
  }

  update(dt: number) {
    for (let left = dt; left > 1e-6; left -= 1 / 60) this.step(Math.min(left, 1 / 60))
  }
  private step(dt: number) {
    const calm = !!this.o.calm, d = this.clock.tick(dt)
    if (!this.busy) this.awake -= dt
    this.weigh(); if (!calm) this.branch.step(d)
    this.hang = calm ? 0 : this.o.look === 'padlock' ? 4 : 3
    this.antics(d)
    // Barrels: a spring to the digit they are going to. The real clock moves them, so a freeze never holds a finger up.
    this.barrels.forEach((b, i) => {
      b.glow += (b.glowTo - b.glow) * Math.min(1, dt * 14)
      if (b.held || b.still) return
      const k = calm ? 1400 : 460, c = calm ? 75 : 33
      b.v += ((b.aim - b.rot) * k - b.v * c) * dt; b.rot += b.v * dt; this.ticks(i)
      if (Math.abs(b.rot - b.aim) < 0.004 && Math.abs(b.v) < 0.06) { b.rot = b.aim; b.v = 0; b.still = true; this.tell({ k: 'stop', i }) }
    })
    const spring = (s: { a: number; v: number }, k: number, c: number) => { if (calm) { s.a = s.v = 0; return } s.v += (-s.a * k - s.v * c) * d; s.a += s.v * d }
    spring(this.hit, 900, 14); spring(this.swing, this.o.look === 'swing' ? 26 : 60, this.o.look === 'swing' ? 1.5 : 4); spring(this.lockY, 420, 15)
    for (const b of this.birds) this.bird(b, d, dt)
    for (const q of this.bubbles) q.t += d
    this.bubbles = this.bubbles.filter(q => q.t < q.life)
    this.bits.update(d)
  }
  private bird(b: Bird, d: number, dt: number) {
    const calm = !!this.o.calm, F = b.fl
    if (F) {
      F.t += d; const k = clamp(F.t / F.dur, 0, 1), to = F.to(), e = F.loop ? k : ease(k)
      if (F.loop) { const back = ease(clamp((k - 0.55) / 0.45, 0, 1)); b.p = { x: lerp(F.from.x, to.x, back) + Math.sin(k * Math.PI * 2) * F.loop.ax, y: lerp(F.from.y, to.y, back) - Math.sin(k * Math.PI) * F.loop.ay } }
      else b.p = { x: lerp(F.from.x, to.x, e), y: lerp(F.from.y, to.y, e) - Math.sin(k * Math.PI) * F.high }
      if (k >= 1) { b.fl = null; b.p = to; F.land?.() }
    } else b.p = b.on()
    if (calm) b.sq = b.sv = 0; else { b.sv += (-b.sq * 340 - b.sv * 15) * d; b.sq = clamp(b.sq + b.sv * d, -0.3, 0.34) }
    const m = b.mood; m.t += d; if (m.left < 90) { m.left -= d; if (m.left <= 0 && m.m !== 'idle') b.mood = { m: 'idle', t: 0, left: 0 } }
    if (b.look) { b.look.left -= d; if (b.look.left <= 0) b.look = null }
    if (b.antic) { b.antic.t += d; if (b.antic.t > b.antic.dur) b.antic = null }
    b.flap += d * 30
    const w = this.poseOf(b), p = b.pose, q = Math.min(1, dt * (calm ? 60 : 22))
    // Wide swings are followed closely, everything else glides there.
    for (const key of Object.keys(w) as (keyof Pose)[]) p[key] = key === 'beat' || key === 'turn' || key === 'sq' ? w[key] : p[key] + (w[key] - p[key]) * q
  }

  /** What an owl's body does: its mood, what it's looking at, the branch under it, and its own little habits. */
  private poseOf(b: Bird): Pose {
    const p: Pose = { ...STILL }, { m, t } = b.mood, calm = !!this.o.calm, sleepy = this.asleep === b.j
    p.sq = b.sq
    if (b.look) { p.lx = b.look.x; p.ly = b.look.y; p.turn = b.look.x * 0.32 }
    if (b.fl && b.fl.t > 0 && !calm) { p.fly = 1; p.beat = Math.sin(b.flap) * 0.62 + 0.1; p.lean = clamp((b.fl.to().x - b.p.x) / 400, -0.25, 0.25) } else if (b.fl) { p.fly = calm ? 0 : 1; p.beat = 0.2 }
    if (b.at === 'branch' && !calm) {
      // Hold on: low, wings out for balance, eyes wide when it's rough.
      const v = this.branch.speed(b.home), rough = clamp((Math.abs(v) - 16) / 90, 0, 1)
      p.lean = clamp(this.branch.slope(b.home) * 0.8, -0.2, 0.2); p.wl = p.wr = rough * 0.75; p.wide = rough > 0.35 ? 1 : 0; p.hy = rough * 2.5 - v * 0.012
    }
    const a = b.antic
    if (a && a.t > 0 && m === 'idle') {
      const k = a.t / a.dur, s = Math.sin(k * Math.PI)
      if (a.a === 'blink') p.lid = 1
      else if (a.a === 'glance') { p.lx = a.side * s; p.turn = a.side * 0.55 * Math.min(1, s * 2); p.ly = 0 }
      else if (a.a === 'tilt') { p.tip = a.side * 0.5 * Math.min(1, s * 2); p.lx = a.side * -0.3 }
      else if (a.a === 'shuffle') { p.hx = 0; p.lean = Math.sin(k * Math.PI * 4) * 0.1; p.feet = Math.sin(k * Math.PI * 4) }
      else if (a.a === 'stretch') { p[a.side < 0 ? 'wl' : 'wr'] = 1.1 * s; p.lid = 0.5 * s; p.tip = a.side * -0.16 * s }
      else if (a.a === 'yawn') { p.beak = 1.4 * s; p.lid = 0.95 * s; p.hy = -2 * s }
      else p.turn = k * Math.PI * 2
    }
    if (sleepy && m === 'idle') { p.lid = 1; p.tip = 0.24; p.hy = 3 + (calm ? 0 : Math.sin(this.clock.t * 2.2) * 1.3); p.puff = 0.3; p.turn = 0; p.lx = 0 }
    const w = Math.min(1, t * 8)
    switch (m) {
      case 'peer': p.hy = 9; p.hx = p.lx * 7; p.tip = p.lx * 0.14; p.lid = 0.22; p.lean = p.lx * 0.08; break
      case 'yes': p.glad = 1; p.hy = calm ? 0 : 2 - Math.cos(t * 19) * 5 * Math.exp(-t * 1.6); p.beak = t < 0.4 ? 0.9 : 0; p.wl = p.wr = 0.5 * Math.exp(-t * 2); p.lx = 0; p.turn = 0; break
      case 'no': p.cross = 0.8; p.turn = calm ? 0 : Math.sin(t * 17) * 0.95 * Math.exp(-t * 1.7); p.lid = 0.25; p.beak = t < 0.4 ? 0.7 : 0; p.lx = 0; break
      case 'again': p.ly = -1; p.lx = 0.4; p.tip = 0.14; p.lid = 0.12; break
      case 'gasp': p.wide = 1; p.beak = 1.2 * w; p.wl = p.wr = 0.45; p.hy = -2; p.lx = clamp((this.place().handle[0] - b.p.x) / 120, -1, 1) * 0.7; p.ly = 0.6; break
      case 'puff': p.puff = 1; p.cross = 1; p.lid = 0.28; p.beak = t < 0.7 ? 1 : 0; p.wl = p.wr = 0.8; p.tip = calm ? 0 : Math.sin(t * 16) * 0.07; break
      case 'wave': p.wr = 1.25 + (calm ? 0 : Math.sin(t * 14) * 0.35); p.beak = t < 0.5 ? 0.8 : 0; p.wide = 0.6; p.tip = -0.12; break
      case 'wake': p.wide = 1; p.beak = 0.8; p.hy = -3; break
      case 'win': p.glad = 1; p.beak = 0.8; if (!b.fl) { const f = calm ? 0.5 : Math.max(0, Math.sin(t * 9 + b.j)); p.wl = p.wr = 0.3 + f; if (!calm) p.sq += Math.sin(t * 9 + b.j) * 0.06 } break
    }
    return p
  }

  // ---------- drawing ----------

  private cv(w: number, h: number) { return this.o.make!(w, h) }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.o.make) return
    const P = this.P, { look } = this.o, key = `${look}${P.dark}${Math.round(w)}`, s = w / W, t = this.o.calm ? 0 : this.clock.t
    if (this.art?.key !== key) {
      const back = this.cv(W * 2, H * 2), b = back.getContext('2d')!
      b.scale(2, 2); backdrop(b, look, P, W, H); if (look === 'door') drawTrunk(b, P, H)
      this.art = { key, back, light: this.art?.light ?? barrelLight(this.o.make), skins: this.art?.skins ?? [0, 1, 2].map(i => barrelSkin(this.o.make!, i)) }
    }
    c.save(); c.scale(s, h / H); c.drawImage(this.art.back, 0, 0, W, H)
    const sh = this.clock.shake; if (sh > 0) c.translate(Math.sin(this.clock.t * 71) * sh * 5, Math.cos(this.clock.t * 63) * sh * 4)
    if (look === 'door') this.drawDoorway(c, P, t)
    if (look === 'padlock') { c.fillStyle = '#00000018'; c.beginPath(); c.ellipse(170, 350, 112, 7, 0, 0, 7); c.fill() }
    // The far half of what hangs on the branch, the branch, and then the near half.
    if (look === 'swing') this.ropes(c)
    // Once it has let go of the branch, the bow is behind it.
    if (look === 'padlock' && this.fall > 0) { c.save(); c.translate(0, this.lift()); drawBow(c, this.bow.up, this.bow.turn); c.restore() }
    drawBranch(c, look, P, this.branchAt, t)
    if (look === 'swing') for (const x of [80, 280]) { const y = this.branchAt(x); pill(c, x - 5, y - 2, 10, 15, 4, '#d9a066'); pill(c, x - 5, y + 2, 10, 2, 1, '#a8703c'); pill(c, x - 5, y + 7, 10, 2, 1, '#a8703c') }
    this.tags(c, P)
    if (look !== 'door') this.drawLock(c, P)
    const near = this.birds.filter(b => b.at === 'branch'), rest = this.birds.filter(b => b.at !== 'branch')
    for (const b of [...near, ...rest]) this.drawBird(c, b, P, t)
    const eye = { p: (x: number, y: number, z: number) => ({ x, y: y - z, f: 1 }), cos: 0.5 }
    this.bits.draw(c, eye)
    for (const b of this.birds) this.bubble(c, b)
    c.restore()
  }
  private dials(c: Ctx, dy = 0) {
    const { xs, y } = this.place()
    xs.forEach((x, i) => { const b = this.barrels[i]; drawBarrel(c, x, y + dy, b.rot, this.art!.skins[i], this.art!.light, SLOT, { col: '#fff3b8', a: b.glow }) })
    xs.forEach((x, i) => sign(c, i, x, y + dy - BAR.hh - 11))
  }
  private drawLock(c: Ctx, P: Paint) {
    const pad = this.o.look === 'padlock', px = pad ? 170 : 180
    c.save(); c.translate(px, 96 + this.lift()); c.rotate(this.swing.a * (this.fall > 0 ? 0 : 1)); c.translate(-px, -96)
    if (pad) { if (this.fall === 0) drawBow(c, this.bow.up, this.bow.turn); drawPadlock(c, this.pull, this.hit.a * 0.02); this.dials(c) }
    else { drawCord(c, 322, 252, this.pull, this.hit.a * 0.02); c.save(); c.translate(180, 246); drawTube(c, this.gap, P); c.restore(); this.dials(c) }
    c.restore()
  }
  private ropes(c: Ctx) {
    for (const x of [80, 280]) { const a = { x, y: this.branchAt(x) + 6 }, b = this.onto(x, 198); for (const [w, col] of [[6, '#8f5f33'], [3.4, '#d9a066']] as const) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke() } }
  }
  private leaf: HTMLCanvasElement | null = null
  private drawDoorway(c: Ctx, P: Paint, t: number) {
    drawHollow(c, P, this.door > 0 ? Math.max(0.001, this.owlet) : 0, t, this.owlet > 0.9 ? 1 : 0)
    if (this.door <= 0) { drawDoor(c, P.dark, this.pull, this.hit.a * 0.03); this.dials(c); return }
    // Swinging out towards you round its hinges on the left, a strip at a time: the near edge grows.
    const { x, y, w } = DOOR, ss = 2, pad = 10
    if (!this.leaf) { this.leaf = this.cv((w + pad * 2) * ss, (H - y + pad) * ss) }
    const l = this.leaf.getContext('2d')!; l.setTransform(ss, 0, 0, ss, 0, 0); l.clearRect(0, 0, w + pad * 2, H); l.translate(pad - x, pad - y); drawDoor(l, P.dark, this.pull, 0); this.dials(l)
    const a = this.door * 1.95, D = 620, full = w + pad * 2, cut = 5
    for (let q = 0; q < full; q += cut) {
      const at = (u: number) => { const f = D / (D - (u - pad) * Math.sin(a)); return { x: x + (u - pad) * Math.cos(a) * f, f } }, A = at(q), B = at(Math.min(full, q + cut)), hh = H - y + pad, mid = 270
      if (Math.cos(a) < 0) { c.fillStyle = P.dark ? '#9c4534' : '#b9553f'; c.fillRect(Math.min(A.x, B.x) - 0.3, mid + (y - mid) * A.f, Math.abs(B.x - A.x) + 0.8, (H - y + 40) * A.f); continue }
      c.drawImage(this.leaf, q * ss, 0, Math.min(cut, full - q) * ss, hh * ss, A.x, mid + (y - pad - mid) * A.f, B.x - A.x + 0.6, hh * A.f)
    }
  }
  /** Each owl's name on a little plate under it, with ✓ or ✗ once it has answered for this code. */
  private tags(c: Ctx, P: Paint) {
    for (const b of this.birds) {
      const n = OWLS[b.j].name, x = b.home, y = this.branchAt(x) + 21, mark = this.marks[b.j], lit = this.nudge === b.j, w = 11 + n.length * 6.3 + (mark === null ? 0 : 13)
      c.strokeStyle = P.barkDark; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - w * 0.3, y - 13); c.lineTo(x - w * 0.3, y - 6); c.moveTo(x + w * 0.3, y - 13); c.lineTo(x + w * 0.3, y - 6); c.stroke()
      pill(c, x - w / 2, y - 6, w, 16, 6, '#00000030'); pill(c, x - w / 2, y - 7.5, w, 16, 6, lit ? '#ffc83d' : P.tag)
      ball(c, x - w / 2 + 1.5, y - 6, 2.6, 2.6, OWLS[b.j].col)
      text(c, n, x - (mark === null ? 0 : 6), y + 0.5, 11, P.tagInk)
      if (mark !== null) text(c, mark ? '✓' : '✗', x + w / 2 - 8.5, y + 0.5, 12, mark ? '#138a66' : '#d64545')
    }
  }
  private drawBird(c: Ctx, b: Bird, P: Paint, t: number) {
    const size = this.birds.length <= 4 ? 1.26 : 1.14
    c.save(); c.translate(b.p.x, b.p.y); c.scale(size, size); drawOwl(c, b.j, b.pose)
    if (this.asleep === b.j && b.mood.m === 'idle') drawAir(c, 'zzz', b.j, t, P.ink)
    else if (b.mood.m === 'peer') drawAir(c, 'think', b.j, t, '#ffffff')
    else if (b.mood.m === 'gasp') drawAir(c, 'gasp', b.j, t, P.ink)
    c.restore()
  }
  private bubble(c: Ctx, b: Bird) {
    const q = this.bubbles.find(x => x.j === b.j)
    if (!q) return
    const pop = this.o.calm ? 1 : clamp(q.t * 9, 0, 1), fade = clamp((q.life - q.t) * 6, 0, 1), px = 12.5
    c.font = `700 ${px}px Fredoka, Nunito, sans-serif`
    const mark = q.yes === undefined ? 0 : 20, w = c.measureText(q.s).width + 18 + mark, low = b.at !== 'branch' && b.mood.m !== 'puff' && b.mood.m !== 'win', h = 23
    // Beside its head when it's down on the lock, so nobody on the branch is covered; over its head otherwise.
    const side = b.p.x > W / 2 ? -1 : 1, over = b.p.y - tall(b.j) - 15
    const x = clamp(low ? b.p.x + side * (w / 2 + 23) : b.p.x, w / 2 + 4, W - w / 2 - 4), y = low ? Math.max(14, b.p.y - tall(b.j) * 0.62) : Math.max(13, over)
    c.save(); c.globalAlpha = fade; c.translate(x, y); c.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop)
    pill(c, -w / 2, -h / 2 + 2.5, w, h, 11, '#2a1f5c30'); pill(c, -w / 2, -h / 2, w, h, 11, '#ffffff')
    if (mark) { pill(c, -w / 2 + 3, -h / 2 + 3, h - 6, h - 6, 9, q.yes ? '#22c493' : '#ff6b6b'); text(c, q.yes ? '✓' : '✗', -w / 2 + 3 + (h - 6) / 2, 0, 12, '#ffffff') }
    text(c, q.s, mark / 2, 0, px, '#2a1f5c'); c.restore()
  }
}
