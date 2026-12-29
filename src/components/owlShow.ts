import { ball, type Ctx } from './chaserArt'
import { BAR, barrelLight, barrelSkin, CELL, DOOR, drawAir, drawBarrel, drawBeams, drawBranch, drawCode, drawDoor, drawDoorway, drawGuest, drawMotes, drawNest, drawNestEdge, drawOwl, drawShade, drawToadstool, feather, leaf, LOCK, OWLS, paintFar, paintMid, paintNear, paintOf, paintTrunk, pill, sign, SPARE, STILL, tall, text, tick, type Paint, type Pose } from './owlArt'
import { Bits, type BitKind } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { codeOf, FAMILIES } from '../lib/code'
import { seeded } from '../lib/rng'

/**
 * Code's stage: the owls on their branch, and the lock on the door of their
 * tree. Everything here is a picture of what the page says; nothing is decided
 * in it.
 *
 * The show never learns the secret, the owls' real rules, or whether the code
 * on the barrels is right. The page asks the rules and hands over one answer at
 * a time, and until the owl nods or shakes its head, a yes and a no look
 * exactly the same. Where an owl looks comes only from its public topic, and
 * what goes on while nobody plays comes only from the show's own dice.
 */
export type Tell =
  | { k: 'tick'; i: number; v: number } | { k: 'value'; i: number; v: number } | { k: 'stop'; i: number }
  | { k: 'flap'; far: boolean } | { k: 'perch'; on: 'branch' | 'door' } | { k: 'look' } | { k: 'answer'; j: number; code: number; yes: boolean } | { k: 'again'; j: number }
  | { k: 'pull' } | { k: 'clank' } | { k: 'puff'; j: number } | { k: 'click' } | { k: 'open' } | { k: 'plate'; i: number } | { k: 'cheer' } | { k: 'guest' } | { k: 'leap' } | { k: 'party' } | { k: 'done' }
  | { k: 'doze'; j: number } | { k: 'wake' } | { k: 'hello'; j: number } | { k: 'knock' }
type Mood = 'idle' | 'peer' | 'yes' | 'no' | 'again' | 'gasp' | 'puff' | 'wave' | 'win' | 'wake'
type Antic = 'blink' | 'glance' | 'spin' | 'shuffle' | 'stretch' | 'yawn' | 'tilt'

export interface Options {
  /** Each owl's topic, as an index into FAMILIES. That is public; the rule isn't handed over. */
  fams: readonly number[]
  dial: readonly number[]
  calm?: boolean; dark?: boolean; quick?: boolean
  tell?: (e: Tell) => void
  make?: (w: number, h: number) => HTMLCanvasElement
}

/** What makes the picture deep, each from 0 (flat) through 1 (as the game has it) and on. The lab turns them up and down. */
export interface Depth {
  /** The camera leaning and moving in, by itself. */ camera: number
  /** Owls growing as they come nearer. */ size: number
  /** The round trunk, the plate's edge and the room behind the door. */ thick: number
  /** Shadows and sunbeams. */ light: number
}

export const W = 360, H = 336
/** The barrels an owl's topic is about: all it takes to know where that owl looks. */
export const cares = (fam: number): readonly number[] => { const m = /^(?:v3|par)(\d)$|^cmp(\d)(\d)$/.exec(FAMILIES[fam].id); return !m ? [0, 1, 2] : m[1] ? [+m[1]] : [+m[2], +m[3]] }

/** Seconds: down to the lock, looking, and back. The answer comes after the first two, whatever it is. */
export const DOWN = 0.26, PEER = 0.3, STAY = 0.62, BACK = 0.34
const N = 46, DX = 8, U = 34, FLOOR = 326

/** The branch, as a row of points that pull on their neighbours. What sits or hangs on it bends it. */
class Branch {
  y = new Float64Array(N); v = new Float64Array(N); load = new Float64Array(N)
  /** How firmly each point is held: tight where it grows out of the trunk, looser the farther out. */
  private readonly k = Float64Array.from({ length: N }, (_, i) => 80 + 1500 * Math.exp(-(((i * DX - 180) / 74) ** 2)))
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
interface Flight { from: { x: number; y: number }; to: Spot; t: number; dur: number; high: number; land?: () => void; 
  /** Once round the tree, this way round. */
  round?: 1 | -1 }
interface Bird {
  /** How much nearer than the branch it is (1 is right in front of you), and whether the tree is in front of it. */
  near: number; behind: boolean
  j: number; home: number; p: { x: number; y: number }; on: Spot; at: 'branch' | 'door' | 'air'
  fl: Flight | null; pose: Pose; sq: number; sv: number; flap: number
  mood: { m: Mood; t: number; left: number }; antic: { a: Antic; t: number; dur: number; side: number } | null
  face: number; look: { x: number; y: number; left: number } | null
}
/** A leaf or a feather, on its way down. */
interface Drift { feather: boolean; x: number; y: number; vx: number; vy: number; a: number; w: number; t: number; r: number; col: string }
interface Barrel { rot: number; v: number; aim: number; held: boolean; grab: number; hv: number; last: number; still: boolean; glow: number; glowTo: number }

export class OwlShow {
  readonly o: Options
  /** The digits as the player has set them: a barrel still rolling is already on its way to this one. */
  value: number[]
  depth: Depth = { camera: 1, size: 1, thick: 1, light: 1 }
  /** Where the player looks from (-1 to 1 each way), when a phone's tilt says so. */
  tilt: { x: number; y: number } | null = null
  state: 'play' | 'open' = 'play'
  /** ✓ or ✗ on an owl's tag, for the code on the barrels now. */
  marks: (boolean | null)[]
  nudge: number | null = null
  readonly birds: Bird[]
  readonly barrels: Barrel[]
  readonly branch = new Branch()
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(11)
  private readonly luck = seeded(29)
  private queue: (() => void)[] = []
  private playing = false
  private P: Paint
  private art: { skins: HTMLCanvasElement[]; light: HTMLCanvasElement; far: HTMLCanvasElement; mid: HTMLCanvasElement; trunk: HTMLCanvasElement; front: HTMLCanvasElement; key: string } | null = null
  /** Where the camera looks from (-1 to 1 each way), where it is going, and how far it has moved in. */
  private cam = { x: 0, y: 0, tx: 0, ty: 0, left: 0, zoom: 0 }
  private pull = 0
  private hit = { a: 0, v: 0 }
  /** How far the door is pushed out from inside. */
  private bulge = { a: 0, v: 0 }
  private stools = { a: 0, v: 0 }
  private door = 0
  private room = 0
  private guest = { who: 0, up: 0, z: 0, spin: 0, glad: 0 }
  /** When each digit's plate went up over the doorway. */
  private plateAt = [-1, -1, -1]
  private peek = 0
  private peeking = 0
  private knock = 7
  private drift: Drift[] = []
  private bubbles: { j: number; s: string; t: number; life: number; yes?: boolean }[] = []
  private quiet = 0
  private asleep = -1
  private next = 1.4
  private awake = 2

  constructor(o: Options) {
    this.o = o; this.value = [...o.dial]; this.marks = o.fams.map(() => null); this.bits = new Bits(this.dice); this.P = paintOf(!!o.dark)
    this.barrels = o.dial.map(v => ({ rot: v - 1, v: 0, aim: v - 1, held: false, grab: 0, hv: 0, last: v - 1, still: true, glow: 0, glowTo: 0 }))
    this.birds = o.fams.map((_, j) => ({ near: 0, behind: false, j, home: this.homeOf(j), p: { x: 0, y: 0 }, on: () => this.perch(j), at: 'branch', fl: null, pose: { ...STILL }, sq: 0, sv: 0, flap: j * 1.7, mood: { m: 'idle', t: 0, left: 0 }, antic: null, face: 0, look: null }))
    this.setLook(!!o.dark, !!o.calm)
    for (let k = 0; k < 150; k++) { this.weigh(); this.branch.step(1 / 60) }
    for (const b of this.birds) b.p = b.on()
    // A new board: they drop onto the branch one after another.
    if (!o.quick && !o.calm) this.birds.forEach((b, n) => { b.at = 'air'; const x = b.home + (n % 2 ? 70 : -70); b.p = { x, y: -70 }; b.fl = { from: { x, y: -70 }, to: () => this.perch(b.j), t: -0.1 - n * 0.09, dur: 0.42, high: 0, land: () => this.landed(b) } })
  }

  // ---------- where things are ----------

  private homeOf(j: number) { const n = this.o.fams.length; return n === 1 ? 180 : lerp(40, 320, j / (n - 1)) }
  branchAt = (x: number) => 104 - Math.sin((x / 360) * Math.PI) * 3 + this.branch.at(x)
  private perch(j: number) { const x = this.homeOf(j); return { x, y: this.branchAt(x) + 1.5 } }
  /** Where an owl stands on the door: over the middle of the barrels its topic is about. */
  private spotOn(j: number): Spot { const c = cares(this.o.fams[j]), x = c.reduce((a, i) => a + LOCK.xs[i], 0) / c.length; return () => ({ x, y: LOCK.top }) }

  /** Where the page puts its buttons, in percent of the canvas. */
  static spots(n: number) {
    const pc = (x: number, y: number, w: number, h: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }), half = Math.min(33, 140 / Math.max(1, n - 1))
    return { owls: Array.from({ length: n }, (_, j) => pc(clamp((n === 1 ? 180 : lerp(40, 320, j / (n - 1))) - half, 0, W - half * 2), 30, half * 2, 100)), dials: LOCK.xs.map(x => pc(x - 33, LOCK.y - 52, 66, 104)), ring: pc(LOCK.ring[0] - 24, LOCK.ring[1] - 34, 48, 72) }
  }

  // ---------- small helpers ----------

  get resting() { return !!this.o.calm && this.awake <= 0 }
  /** Something the player did is still being shown. */
  get busy() { return this.playing || this.queue.length > 0 || this.birds.some(b => b.fl) || this.barrels.some(b => !b.still) }
  private tell(e: Tell) { this.awake = 1.6; this.o.tell?.(e) }
  private feel(b: Bird, m: Mood, left: number) { b.mood = { m, t: 0, left }; b.antic = null }
  private say(j: number, s: string, life = 1.5, yes?: boolean) { this.bubbles = this.bubbles.filter(x => x.j !== j); this.bubbles.push({ j, s, t: 0, life, yes }) }
  private pick = (a: readonly string[]) => a[Math.floor(this.luck() * a.length)]
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.P = paintOf(dark); this.art = null; this.awake = 1 }

  private fly(b: Bird, to: Spot, dur: number, high: number, land?: () => void, round?: 1 | -1) {
    if (b.at === 'branch' && !this.o.calm) { this.branch.kick(b.home, 125); this.puffs(b.p.x, b.p.y, 3); this.shed(b, 1) }
    b.at = 'air'; b.antic = null; b.fl = { from: { ...b.p }, to, t: 0, dur: this.o.calm ? Math.min(dur, 0.16) : dur, high: this.o.calm ? 0 : high, land, round: this.o.calm ? undefined : round }
  }
  private landed(b: Bird) {
    b.at = 'branch'; b.on = () => this.perch(b.j); if (this.o.calm) return
    b.sv += 6; this.branch.kick(b.home, 165); this.tell({ k: 'perch', on: 'branch' })
  }
  /** Bits fly in units of U pixels, and fall as far as the grass. */
  private spray(k: BitKind, count: number, x: number, y: number, speed: number, cols: readonly string[], r: number, life: number, wide = 0) { this.bits.spray(k, count, x / U, FLOOR / U, (FLOOR - y) / U, speed / U, cols, r / U, life, wide / U) }
  private ring(x: number, y: number, r: number, col: string, life: number) { this.bits.ring(x / U, y / U, 0, r / U, col, life) }
  /** The camera leans towards something for a while. It never moves the door, so nothing slips under a finger. */
  private aim(x: number, y: number, left: number) { this.cam.tx = clamp(x, -1, 1); this.cam.ty = clamp(y, -1, 1); this.cam.left = left }
  /** Leaves come off the branch, or a feather off an owl. */
  private leaves(count: number) { if (!this.o.calm) for (let k = 0; k < count; k++) { const x = 20 + this.dice() * 320; this.float({ feather: false, x, y: 20 + this.dice() * 90, vx: (this.dice() - 0.5) * 30, vy: 12 + this.dice() * 20, r: 8 + this.dice() * 5, col: this.dice() < 0.5 ? this.P.leaf : this.P.leaf2 }) } }
  private shed(b: Bird, count: number) { if (!this.o.calm) for (let k = 0; k < count; k++) this.float({ feather: true, x: b.p.x + (this.dice() - 0.5) * 20, y: b.p.y - 24, vx: (this.dice() - 0.5) * 70, vy: -20 - this.dice() * 20, r: 5.5, col: this.dice() < 0.5 ? OWLS[b.j].col : OWLS[b.j].side }) }
  private float(d: Omit<Drift, 'a' | 'w' | 't'>) { this.drift.push({ ...d, a: this.dice() * 6, w: this.dice() * 6, t: 0 }); if (this.drift.length > 26) this.drift.shift() }
  /** The big word. Whoever was speaking makes way for it. */
  private perfect() { for (const q of this.bubbles) q.life = Math.min(q.life, q.t + 0.16); this.bits.shout('PERFECT!', 180 / U, 62 / U, 0, 40, '#ffc83d', 1.5) }
  private puffs(x: number, y: number, n: number) { this.spray('puff', n, x, y, 40, ['#ffffffb0'], 4, 0.35, 5) }
  private home(b: Bird, dur = BACK) { for (const q of this.bubbles) if (q.j === b.j) q.life = Math.min(q.life, q.t + 0.16); this.tell({ k: 'flap', far: true }); this.fly(b, () => this.perch(b.j), dur, 26, () => this.landed(b)) }

  /** Anything the player does wakes whoever dozed off. */
  private stir() {
    this.quiet = 0; this.awake = 1.6
    if (this.asleep >= 0) { const b = this.birds[this.asleep]; this.asleep = -1; if (b.at === 'branch' && b.mood.m === 'idle') { this.feel(b, 'wake', 0.6); b.sv -= 5; if (!this.o.calm) this.branch.kick(b.home, 90) } this.say(b.j, OWLS[b.j].wake, 1.1); this.tell({ k: 'wake' }) }
  }

  // ---------- barrels ----------

  private set(i: number, aim: number) {
    const b = this.barrels[i], v = (((aim % 5) + 5) % 5) + 1
    b.aim = aim; b.still = false; this.peeking = 0
    if (v !== this.value[i]) { this.value[i] = v; this.marks = this.marks.map(() => null); this.tell({ k: 'value', i, v }) }
    this.aim((LOCK.xs[i] - 180) / 90, 0.25, 0.9)
    // They look at the barrel that moved. That is all they do.
    for (const o of this.birds) if (o.at === 'branch') o.look = { x: clamp((LOCK.xs[i] - o.home) / 90, -1, 1), y: 0.9, left: 0.8 }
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
  private ticks(i: number) { const b = this.barrels[i], r = Math.round(b.rot); if (r !== b.last) { b.last = r; this.tell({ k: 'tick', i, v: (((r % 5) + 5) % 5) + 1 }); if (!this.o.calm && Math.abs(b.v) + Math.abs(b.held ? b.hv : 0) > 11) this.spray('star', 2, LOCK.xs[i] + (this.dice() < 0.5 ? -26 : 26), LOCK.y, 60, ['#fff3b8', '#ffc83d'], 3, 0.3) } }

  // ---------- what the player does ----------

  private run(scene: () => void) { this.queue.push(scene); this.clock.hurry = this.playing; if (!this.playing) this.go() }
  private go() { const s = this.queue.shift(); this.playing = !!s; this.clock.hurry = this.queue.length > 0; s?.() }

  /** An owl is asked. The rules have answered already; it shows in the nod. */
  ask(j: number, yes: boolean, line?: string) {
    if (this.state !== 'play') return
    this.stir(); const code = this.now()
    this.run(() => {
      const b = this.birds[j], T = this.clock, calm = !!this.o.calm, down = calm ? 0.1 : DOWN, peer = calm ? 0.12 : PEER, care = cares(this.o.fams[j]), xs = LOCK.xs
      this.aim((this.spotOn(j)().x - 180) / 60, 0.7, 1.4); this.tell({ k: 'flap', far: false }); this.fly(b, this.spotOn(j), down, 34, () => { b.at = 'door'; b.on = this.spotOn(j); b.sv += 7; if (!calm) { this.hit.v += 5; this.puffs(b.p.x, b.p.y, 4) } this.tell({ k: 'perch', on: 'door' }) })
      for (const o of this.birds) if (o !== b && o.at === 'branch') o.look = { x: clamp((this.spotOn(j)().x - o.home) / 90, -1, 1), y: 0.8, left: down + peer + 0.5 }
      T.at(down, () => { this.feel(b, 'peer', 9); this.tell({ k: 'look' }); for (const i of care) this.barrels[i].glowTo = 1 })
      T.act(down, peer, k => { const x = xs[care[Math.min(care.length - 1, Math.floor(k * care.length))]]; b.look = { x: clamp((x - b.p.x) / 40, -1, 1), y: 1, left: 0.2 } })
      T.at(down + peer, () => {
        for (const i of care) this.barrels[i].glowTo = 0
        b.look = null; this.feel(b, yes ? 'yes' : 'no', STAY + 0.2); this.say(j, line ?? this.pick(yes ? OWLS[j].yes : OWLS[j].no), 1.5, yes)
        if (this.now() === code) this.marks[j] = yes
        // As much for a no as for a yes: both tell you something.
        this.ring(b.p.x, b.p.y - 30, 34, yes ? '#22c493' : '#ff6b6b', 0.45); this.spray(yes ? 'star' : 'chip', 7, b.p.x, b.p.y - 34, 85, yes ? ['#22c493', '#ffc83d', '#ffffff'] : ['#ff6b6b', '#ffb3b3', '#ffffff'], 4.5, 0.55, 12)
        this.tell({ k: 'answer', j, code, yes })
      })
      T.at(down + peer + (calm ? 0.5 : STAY), () => { this.home(b); this.go() })
    })
  }
  now() { return codeOf(this.value) }
  /** The same question twice: no flight, only a look. */
  again(j: number) { if (this.state !== 'play') return; this.stir(); const b = this.birds[j]; this.feel(b, 'again', 0.95); this.say(j, OWLS[j].again); this.tell({ k: 'again', j }) }
  /** The hint picks this owl. */
  hello(j: number) { this.stir(); this.nudge = j; const b = this.birds[j]; this.feel(b, 'wave', 1.5); b.sv -= 4; this.say(j, OWLS[j].wave); this.tell({ k: 'hello', j }) }
  /**
   * The code is tried. `no` is the owl whose rule says no, or null when it is
   * right; then `stars` says how big the end is, and `guest` who opens up.
   */
  guess(no: number | null, stars = 1, guest = 0) {
    if (this.state !== 'play') return
    this.stir(); if (no === null) { this.state = 'open'; this.nudge = null; for (const b of this.barrels) if (b.held) { b.held = false; b.v = 0 } }
    this.run(() => (no === null ? this.opens(stars, guest) : this.stuck(no)))
  }
  private stuck(j: number) {
    const T = this.clock, b = this.birds[j], calm = !!this.o.calm, [hx, hy] = LOCK.perch
    this.tell({ k: 'pull' })
    T.act(0, 0.1, k => { this.pull = 0.34 * k * k })
    T.at(0.1, () => {
      this.tell({ k: 'clank' }); T.freeze(0.085); T.jolt(0.6)
      if (!calm) {
        this.hit.v = 14; this.bulge.v = 9; this.stools.v = 150; this.branch.kick(180, 150, 14); this.leaves(7)
        this.barrels.forEach((q, i) => { if (!q.held && q.still) { q.v = (i % 2 ? 1 : -1) * 2.4; q.still = false } })
        this.spray('star', 9, LOCK.ring[0], LOCK.ring[1], 100, ['#ffc83d', '#ffffff', '#ff6b6b'], 5, 0.45); for (const x of [64, 180, 296]) this.puffs(x, DOOR.y + 4, 4)
      }
      for (const o of this.birds) if (o !== b) { this.feel(o, 'gasp', 0.75); if (o.at === 'branch' && !calm) { o.sv -= 4; this.shed(o, 1) } }
    })
    this.aim(0.9, 0.5, 2)
    T.at(0.2, () => { this.tell({ k: 'flap', far: false }); this.fly(b, () => ({ x: hx, y: hy }), 0.28, 40, () => { b.at = 'door'; b.on = () => ({ x: hx, y: hy }); b.sv += 9; this.feel(b, 'puff', 1.1); this.say(j, OWLS[j].caught, 1.5, false); this.shed(b, 4); this.tell({ k: 'puff', j }); if (!calm) this.hit.v += 9 }) })
    T.act(0.5, 0.2, k => { this.pull = 0.34 * (1 - ease(k)) })
    T.at(0.62, () => { if (this.queue.length) { this.home(b); this.go() } else T.at(0.75, () => { this.home(b); this.go() }) })
  }
  private opens(stars: number, guest: number) {
    const T = this.clock, calm = !!this.o.calm, full = stars >= 3, paper = ['#ff8a8a', '#6fd3ff', '#ffc83d', '#22c493', '#a58bff', '#ff7ac6']
    this.guest.who = guest; this.tell({ k: 'pull' })
    T.act(0, 0.24, k => { this.pull = ease(k) })
    // The barrels light up one after another, and the bolt goes.
    this.barrels.forEach((b, i) => T.at(0.14 + i * 0.06, () => { b.glowTo = 1; this.ring(LOCK.xs[i], LOCK.y, 30, '#fff3b8', 0.35) }))
    T.at(0.36, () => { this.tell({ k: 'click' }); T.freeze(0.1); if (!calm) this.bulge.v = 7 })
    T.at(0.48, () => { this.tell({ k: 'open' }); T.jolt(0.4); this.leaves(8); if (!calm) this.stools.v = 170; this.spray('paper', 34, 180, 230, 190, paper, 8, 1.3, 26) })
    T.act(0.5, 0.6, k => { this.door = out(k) }); T.act(0.6, 0.5, k => { this.room = k })
    T.act(0.5, 0.7, k => { this.cam.zoom = ease(k) }); T.act(1.7, 0.7, k => { this.cam.zoom = 1 - ease(k) })
    T.at(0.5, () => this.aim(-0.9, 0.2, 0.7)); T.at(1.2, () => this.aim(0.8, -0.2, 0.9))
    T.at(0.6, () => this.branch.kick(180, calm ? 0 : -260, 12))
    // The door takes the barrels with it, so the code goes up over the doorway.
    this.value.forEach((_, i) => T.at(0.9 + i * 0.1, () => { this.plateAt[i] = this.clock.t; this.tell({ k: 'plate', i }) }))
    T.act(0.85, 0.42, k => { this.guest.up = clamp(k * 1.25 - 0.1, 0, 1) + Math.sin(k * Math.PI) * 0.18 }); T.at(0.9, () => this.tell({ k: 'guest' })); T.at(1.25, () => { this.guest.glad = 1 })
    // Off they all go, once round the tree, and down again.
    this.birds.forEach((b, n) => T.at(0.7 + n * 0.06, () => {
      this.feel(b, 'win', 99); this.tell({ k: 'flap', far: true })
      this.fly(b, () => this.perch(b.j), calm ? 0.1 : 1.3, 0, () => { this.landed(b); this.feel(b, 'win', 99); if (n % 2 === 0) this.say(b.j, OWLS[b.j].win, 1.9) }, b.home < 180 ? -1 : 1)
    }))
    T.at(0.95, () => this.tell({ k: 'cheer' }))
    if (!full) { T.at(calm ? 2 : 3, () => { this.tell({ k: 'done' }); this.go() }); return }
    // Full marks: whoever lives here jumps for joy, two poppers go off, and a wave runs along the branch and back.
    if (!calm) {
      T.at(2.15, () => { this.tell({ k: 'leap' }); this.ring(180, 290, 60, '#ffffff', 0.4) })
      T.act(2.15, 0.62, k => { this.guest.z = Math.sin(k * Math.PI) * 54; this.guest.spin = ease(k) * Math.PI * 2 })
      T.at(2.5, () => { this.tell({ k: 'party' }); T.slowdown(0.55, 0.25); this.spray('paper', 24, 30, 300, 230, paper, 8, 1.5, 8); this.spray('paper', 24, 330, 300, 230, paper, 8, 1.5, 8); this.perfect(); this.leaves(6) })
      T.at(2.77, () => { this.guest.spin = 0; this.guest.z = 0; this.stools.v = 150; T.jolt(0.25); this.puffs(180, 296, 6) })
      const last = this.birds.length - 1
      for (const [at, back] of [[2.45, false], [3.05, true]] as const) this.birds.forEach((b, n) => T.at(at + (back ? last - n : n) * 0.09, () => { if (b.at === 'branch') this.fly(b, () => this.perch(b.j), 0.36, 24, () => { this.landed(b); this.feel(b, 'win', 99) }) }))
    } else T.at(0.6, () => { this.tell({ k: 'party' }); this.perfect() })
    T.at(calm ? 2.4 : 4.3, () => { this.tell({ k: 'done' }); this.go() })
  }

  // ---------- time ----------

  private weigh() {
    this.branch.load.fill(0)
    if (this.o.calm) { this.branch.y.fill(0); this.branch.v.fill(0); return }
    for (const b of this.birds) if (b.at === 'branch') this.branch.weigh(b.home, 2500)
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
    // Somebody in there would like to be let out. It knocks when nobody is busy, and says nothing about the code.
    this.knock -= d; this.peeking -= d
    if (this.knock <= 0) {
      this.knock = 9 + this.dice() * 8
      if (!this.busy && this.quiet > 2.5 && !this.o.calm) {
        for (const at of [0, 0.22, 0.44]) this.clock.at(at, () => { if (this.state !== 'play' || this.playing) return; this.bulge.v = 5; this.hit.v += 3; this.tell({ k: 'knock' }); this.puffs(180, DOOR.y + 3, 2) })
        for (const b of this.birds) if (b.at === 'branch' && this.asleep !== b.j) { b.antic = null; b.look = { x: clamp((180 - b.home) / 110, -1, 1), y: 1, left: 1.6 } }
        this.peeking = 3.4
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
    const v = this.cam; v.left -= d
    if (calm) v.x = v.y = v.zoom = 0
    else {
      const T = this.clock.t, held = v.left > 0, D = this.depth.camera * (this.tilt ? 0.3 : 1), hand = this.tilt ?? { x: 0, y: 0 }, q = Math.min(1, d * (this.tilt ? 9 : held ? 4 : 1.2))
      v.x += ((held ? v.tx : Math.sin(T * 0.5) * 0.45) * D + hand.x - v.x) * q; v.y += ((held ? v.ty : Math.sin(T * 0.37 + 1) * 0.3) * D + hand.y - v.y) * q
    }
    this.antics(d); this.peek += (+(this.peeking > 0 && this.peeking < 2.8) - this.peek) * Math.min(1, d * 9)
    // Barrels: a spring to the digit they are going to. The real clock moves them, so a freeze never holds a finger up.
    this.barrels.forEach((b, i) => {
      b.glow += (b.glowTo - b.glow) * Math.min(1, dt * 14)
      if (b.held || b.still) return
      const k = calm ? 1400 : 460, c = calm ? 75 : 33
      b.v += ((b.aim - b.rot) * k - b.v * c) * dt; b.rot += b.v * dt; this.ticks(i)
      if (Math.abs(b.rot - b.aim) < 0.004 && Math.abs(b.v) < 0.06) { b.rot = b.aim; b.v = 0; b.still = true; if (this.state === 'play' && b.glowTo < 1) b.glow = Math.max(b.glow, 0.55); this.tell({ k: 'stop', i }) }
    })
    const spring = (s: { a: number; v: number }, k: number, c: number) => { if (calm) { s.a = s.v = 0; return } s.v += (-s.a * k - s.v * c) * d; s.a += s.v * d }
    spring(this.hit, 900, 11); spring(this.bulge, 700, 16); spring(this.stools, 500, 9)
    for (const b of this.birds) this.bird(b, d, dt)
    for (const q of this.bubbles) q.t += d
    this.bubbles = this.bubbles.filter(q => q.t < q.life)
    for (const q of this.drift) { q.t += d; q.vy += ((q.feather ? 26 : 44) - q.vy) * Math.min(1, d * 3); q.vx *= 1 - Math.min(1, d * 0.9); q.x += (q.vx + Math.cos(q.t * 3 + q.w) * (q.feather ? 34 : 22)) * d; q.y += q.vy * d; q.a += Math.sin(q.t * 3 + q.w) * 2.6 * d }
    this.drift = this.drift.filter(q => q.y < H + 14)
    this.bits.update(d)
  }
  private bird(b: Bird, d: number, dt: number) {
    const calm = !!this.o.calm, F = b.fl
    if (F) {
      F.t += d; const k = clamp(F.t / F.dur, 0, 1), to = F.to(), e = ease(k)
      b.behind = false
      if (F.round) {
        // Round the trunk: out to the side, small behind it, and back big on the other side.
        const R = 150, a0 = Math.asin(clamp((b.home - 180) / R, -0.98, 0.98)), a = a0 + F.round * k * Math.PI * 2, deep = Math.cos(a), mix = Math.min(1, Math.min(k, 1 - k) * 7)
        b.near = deep * mix * 0.9; b.behind = deep < 0 && mix >= 1; b.p = { x: 180 + Math.sin(a) * R, y: lerp(k < 0.5 ? F.from.y : to.y, 100 + Math.max(0, deep) * 30, mix) }
      }
      else { b.near = F.high > 0 && F.high < 60 ? Math.sin(k * Math.PI) : 0; b.p = { x: lerp(F.from.x, to.x, e), y: lerp(F.from.y, to.y, e) - Math.sin(k * Math.PI) * F.high } }
      if (k >= 1) { b.fl = null; b.p = to; b.near = 0; b.behind = false; F.land?.() }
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
      case 'gasp': p.wide = 1; p.beak = 1.2 * w; p.wl = p.wr = 0.45; p.hy = -2; p.lx = clamp((LOCK.ring[0] - b.p.x) / 120, -1, 1) * 0.7; p.ly = 0.6; break
      case 'puff': p.puff = 1; p.cross = 1; p.lid = 0.28; p.beak = t < 0.7 ? 1 : 0; p.wl = p.wr = 0.8; p.tip = calm ? 0 : Math.sin(t * 16) * 0.07; break
      case 'wave': p.wr = 1.25 + (calm ? 0 : Math.sin(t * 14) * 0.35); p.beak = t < 0.5 ? 0.8 : 0; p.wide = 0.6; p.tip = -0.12; break
      case 'wake': p.wide = 1; p.beak = 0.8; p.hy = -3; break
      case 'win': p.glad = 1; p.beak = 0.8; if (!b.fl) { const f = calm ? 0.5 : Math.max(0, Math.sin(t * 9 + b.j)); p.wl = p.wr = 0.3 + f; if (!calm) p.sq += Math.sin(t * 9 + b.j) * 0.06 } break
    }
    return p
  }

  // ---------- drawing ----------

  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.o.make) return
    const P = this.P, s = w / W, t = this.o.calm ? 0 : this.clock.t, k = clamp(c.canvas.width / W, 1, 3), D = this.depth, key = `${P.dark}${k}${D.thick}`
    if (this.art?.key !== key) {
      const layer = (go: (b: Ctx) => void) => { const cv = this.o.make!(Math.round((W + SPARE * 2) * k), Math.round((H + SPARE * 2) * k)), b = cv.getContext('2d')!; b.scale(k, k); b.translate(SPARE, SPARE); go(b); return cv }
      this.art = { key, far: layer(b => paintFar(b, P, W, H)), mid: layer(b => paintMid(b, P, W, H)), trunk: layer(b => paintTrunk(b, P, H, D.thick)), front: layer(b => paintNear(b, P, W, H)), light: this.art?.light ?? barrelLight(this.o.make), skins: this.art?.skins ?? [0, 1, 2].map(i => barrelSkin(this.o.make!, i)) }
    }
    const art = this.art, v = this.cam
    // The door is where the camera turns: what's behind it slides one way and what's in front the other, the farther off the more.
    // Whole pixels, so a painted layer is only copied and never blended.
    const px = (n: number) => Math.round(n * k) / k
    const room = SPARE - 1, at = (depth: number, go: () => void) => { c.save(); c.translate(px(clamp(-v.x * depth, -room, room)), px(clamp(-v.y * depth * 0.5, -room, room))); go(); c.restore() }
    /** Copies the parts of a layer that have something on them: x, y, width and height of each. */
    const layer = (cv: HTMLCanvasElement, parts: readonly (readonly [number, number, number, number])[]) => { for (const [x, y, pw, ph] of parts) c.drawImage(cv, (x + SPARE) * k, (y + SPARE) * k, pw * k, ph * k, x, y, pw, ph) }
    c.save(); c.scale(s, h / H)
    const sh = this.clock.shake, z = 1 + v.zoom * 0.13 * D.camera; if (sh > 0) c.translate(Math.sin(this.clock.t * 71) * sh * 5, Math.cos(this.clock.t * 63) * sh * 4)
    c.translate(180, 236); c.scale(z, z); c.translate(-180, -236)
    at(-15, () => layer(art.far, [[-SPARE, 0, 96, H + SPARE], [70, 0, 224, 110], [290, 0, W - 290 + SPARE, H + SPARE]])); at(-9, () => layer(art.mid, [[-SPARE, -SPARE, W + SPARE * 2, 86], [-SPARE, H - 52, 130, 52 + SPARE], [290, H - 52, 70 + SPARE, 52 + SPARE]]))
    if (!P.dark && D.light > 0) at(-7, () => drawBeams(c, t, H, D.light))
    if (!this.o.calm) at(-11, () => drawMotes(c, t, P.dark))
    for (const b of this.birds) if (b.behind) this.drawBird(c, b, P, t)
    at(-2.5, () => layer(art.trunk, [[0, 76, W, H - 76 + 6]]))
    this.shadows(c)
    drawDoorway(c, P, this.door > 0, t, this.room, v.x, D.thick)
    const g = this.guest, eye = { p: (x: number, y: number, z = 0) => ({ x: x * U, y: (y - z) * U, f: U }), cos: 0.92 }
    if (this.door > 0) {
      at(2, () => drawCode(c, this.value, i => { const q = this.clock.t - this.plateAt[i]; return this.plateAt[i] < 0 ? 0 : this.o.calm ? 1 : clamp(q * 7, 0, 1) + Math.sin(clamp(q * 5, 0, Math.PI)) * 0.3 }))
      c.save(); c.beginPath(); c.rect(DOOR.x, DOOR.y - 60, DOOR.w, 260); c.clip()
      at(-4, () => {
        drawNest(c); const up = 1 + g.z * 0.005
        if (g.up > 0) { c.save(); c.translate(180, 306 - g.up * 26 - g.z); c.scale(1.45 * up * (Math.cos(g.spin) || 1), 1.45 * up); drawGuest(c, g.who, t, g.glad); c.restore() }
        if (g.z < 26) drawNestEdge(c)
      })
      c.restore()
    }
    if (this.door <= 0) this.shadeDoor(c)
    this.drawLeaf(c, P, t)
    if (this.door <= 0) this.shadows(c, true)
    at(5, () => { for (const [x, y, n] of [[38, 316, 1], [322, 322, 0.7]] as const) drawToadstool(c, x, y, Math.max(0, this.stools.a * n), clamp(-this.stools.a * 0.02 * n, -0.2, 0.35)) })
    at(4, () => { drawBranch(c, P, this.branchAt, t); this.tags(c, P) })
    at(4, () => { for (const b of this.birds) if (b.at === 'branch') this.drawBird(c, b, P, t) })
    for (const b of this.birds.filter(b => b.at !== 'branch' && !b.behind).sort((a, b) => a.near - b.near)) at(b.at === 'door' ? 2 : 4, () => this.drawBird(c, b, P, t))
    for (const q of this.drift) at(q.feather ? 7 : 9, () => { c.globalAlpha = clamp((H + 14 - q.y) / 30, 0, 1); if (q.feather) feather(c, q.x, q.y, q.r, q.a, q.col); else leaf(c, q.x, q.y, q.r, q.a, q.col, P.barkDark) })
    at(20, () => layer(art.front, [[-SPARE, -SPARE, 80, 90], [306, -SPARE, 54 + SPARE, 90], [-SPARE, H - 44, 72, 44 + SPARE], [314, H - 44, 46 + SPARE, 44 + SPARE]]))
    this.bits.draw(c, eye)
    for (const b of this.birds) if (!b.behind) this.bubble(c, b)
    this.bits.drawWords(c, eye, W, H)
    c.restore()
  }
  /** One light, top left: everything in front of the tree throws its shadow down and to the right, farther the nearer it is to you. */
  private shadows(c: Ctx, door = false) {
    const L = this.depth.light
    if (L <= 0) return
    c.save(); c.beginPath()
    if (door) c.rect(DOOR.x + 2, DOOR.y + 8, DOOR.w - 4, H - DOOR.y); else { c.moveTo(66, 94); c.lineTo(294, 94); c.lineTo(308, 200); c.lineTo(340, H); c.lineTo(20, H); c.lineTo(52, 200) }
    c.clip()
    if (!door) { c.strokeStyle = `rgba(40,14,10,${0.2 * L})`; c.lineWidth = 9; c.beginPath(); for (let x = 50; x <= 320; x += 15) c.lineTo(x + 7, this.branchAt(x) + 18); c.stroke() }
    for (const b of this.birds) {
      if (b.behind || (door && b.at === 'branch')) continue
      const far = (9 + Math.max(0, b.near) * 26) * (0.6 + L * 0.4), size = this.size * (1 + Math.max(0, b.near) * 0.1)
      c.save(); c.translate(b.p.x + far, b.p.y + far * 1.25); c.scale(size, size); drawShade(c, b.j, b.pose.fly, b.pose.beat, (0.24 - Math.max(0, b.near) * 0.12) * L); c.restore()
    }
    c.restore()
  }
  /** The frame's own shadow: the door is set back in the trunk. */
  private shadeDoor(c: Ctx) { c.fillStyle = '#280e0a55'; c.fillRect(DOOR.x + 30, DOOR.y - 2, DOOR.w - 60, 4) }
  private get size() { return this.birds.length <= 4 ? 1.26 : 1.14 }
  private dials(c: Ctx) {
    LOCK.xs.forEach((x, i) => { const b = this.barrels[i]; drawBarrel(c, x, LOCK.y, b.rot, this.art!.skins[i], this.art!.light, '#4a2536', { col: '#fff3b8', a: b.glow }) })
    LOCK.xs.forEach((x, i) => sign(c, i, x, LOCK.y - BAR.hh - 11))
  }
  private face(c: Ctx, t: number) { drawDoor(c, this.P.dark, this.pull, this.hit.a * 0.03, this.barrels.map(b => b.rot), this.state === 'play' ? this.peek : 0, t, this.cam.x, this.depth.thick); this.dials(c) }
  private sheet: HTMLCanvasElement | null = null
  /** The door: shut and rattling, or swinging out towards you on its hinges, a strip at a time, so its near edge grows. */
  private drawLeaf(c: Ctx, P: Paint, t: number) {
    const { x, y, w } = DOOR
    if (this.door <= 0) { const z = 1 + this.bulge.a * 0.05; c.save(); c.translate(180, 250); c.scale(z, z); c.translate(-180, -250); this.face(c, t); c.restore(); return }
    const ss = 2, pad = 10, full = w + pad * 2, tallness = H - y + pad, a = this.door * 1.95, D = 620, cut = 5, mid = 260
    if (!this.sheet) { this.sheet = this.o.make!(full * ss, tallness * ss); const l = this.sheet.getContext('2d')!; l.setTransform(ss, 0, 0, ss, 0, 0); l.translate(pad - x, pad - y); this.face(l, t) }
    const at = (u: number) => { const f = D / (D - (u - pad) * Math.sin(a)); return { x: x + (u - pad) * Math.cos(a) * f, f } }
    for (let q = 0; q < full; q += cut) {
      const A = at(q), B = at(Math.min(full, q + cut))
      if (Math.cos(a) < 0) { c.fillStyle = P.dark ? '#9c4534' : '#b9553f'; c.fillRect(Math.min(A.x, B.x) - 0.3, mid + (y - mid) * A.f, Math.abs(B.x - A.x) + 0.8, (H - y + 40) * A.f) }
      else c.drawImage(this.sheet, q * ss, 0, Math.min(cut, full - q) * ss, tallness * ss, A.x, mid + (y - pad - mid) * A.f, B.x - A.x + 0.6, tallness * A.f)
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
      if (mark !== null) tick(c, mark, x + w / 2 - 9, y + 0.5, 4.2, mark ? '#138a66' : '#d64545')
    }
  }
  private drawBird(c: Ctx, b: Bird, P: Paint, t: number) {
    const size = this.size * (1 + b.near * (b.near > 0 ? 0.42 : 0.36) * this.depth.size)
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
    if (mark) { pill(c, -w / 2 + 3, -h / 2 + 3, h - 6, h - 6, 9, q.yes ? '#22c493' : '#ff6b6b'); tick(c, !!q.yes, -w / 2 + 3 + (h - 6) / 2, 0, 4.4, '#ffffff') }
    text(c, q.s, mark / 2, 0, px, '#2a1f5c'); c.restore()
  }
}
