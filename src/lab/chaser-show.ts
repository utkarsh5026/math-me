import { DIRS, doorSide, piStep, stepTo, turn, WAIT, type Board, type Maze, type Turn } from '../lib/chaser'
import { seeded } from '../lib/rng'
import { ball, drawPi, drawStars, drawSweet, INK, line, star, SWEETS, word, type Ctx, type Mood } from './chaser-art'

/**
 * Chaser as a cartoon on a canvas. The rules (src/lib/chaser.ts) decide what
 * happens on a move; this decides how it looks: hops with weight, Pi running
 * flat into a licorice stick, a near miss, a catch, and the door slammed in
 * Pi's face. `go` makes a move, `update` moves time on, `draw` paints a frame
 * and `tell` reports each moment, so the page can play its sound.
 *
 * A move made while the last one is still playing is kept and hurries it
 * along, so nobody ever waits for an animation.
 *
 * The board is a floor in 3D: x to the right, y towards you, z up, one unit
 * to a square.
 */
export type Style = 'bouncy' | 'big' | 'comic'
export type Tell =
  | { k: 'drop' } | { k: 'thud' } | { k: 'step' } | { k: 'wait' } | { k: 'blocked' } | { k: 'undo' }
  | { k: 'turn'; moves: number; t: Turn } | { k: 'hop'; nth: number } | { k: 'bonk'; row: number } | { k: 'near' } | { k: 'phew' }
  | { k: 'leap' } | { k: 'caught' } | { k: 'door' } | { k: 'slam' } | { k: 'won' }

interface Kit { tilt: number; far: number; pi: number; you: number; wall: number; wave: number; shake: number; zoom: number; ink: number; hop: number; high: number }
const KITS: Record<Style, Kit> = {
  bouncy: { tilt: 0.62, far: 4.2, pi: 1.02, you: 0.88, wall: 0.26, wave: 0.5, shake: 0.7, zoom: 0.6, ink: 0, hop: 0.2, high: 0.5 },
  big: { tilt: 0.98, far: 2.1, pi: 1.34, you: 0.86, wall: 0.27, wave: 2.6, shake: 1.2, zoom: 1, ink: 0, hop: 0.24, high: 0.72 },
  comic: { tilt: 0.42, far: 7, pi: 1, you: 0.9, wall: 0.2, wave: 0, shake: 0.8, zoom: 0.35, ink: 3.4, hop: 0.19, high: 0.5 },
}

interface Body { x: number; y: number; z: number; sq: number; sqv: number; rot: number; size: number; kick: number; up: number; swing: number; mood: Mood | null; hide: boolean }
const body = (): Body => ({ x: 0, y: 0, z: 0, sq: 0, sqv: 0, rot: 0, size: 1, kick: 0, up: 0, swing: 0, mood: null, hide: false })
interface Stick { cell: number; d: number; x1: number; y1: number; x2: number; y2: number; z: number; bend: number; bv: number; hot: number }
type BitKind = 'crumb' | 'puff' | 'star' | 'ring' | 'paper' | 'drop' | 'dash'
interface Bit { k: BitKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; r: number; col: string; a: number; va: number }
interface Word { s: string; x: number; y: number; z: number; t: number; life: number; px: number; col: string; rot: number; /** Above the spot, or below it when there was no room; decided once, so it never jumps. */ below?: boolean }
interface Act { at: number; dur: number; run?: (k: number) => void; start?: () => void; on: boolean }
interface Mark { x: number; y: number; t: number; col: string; mine: boolean }
interface Fleck { x: number; y: number; z: number; vz: number; a: number; va: number; col: string }

const CANDY = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b']
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const ease = (k: number) => k * k * (3 - 2 * k)
const out = (k: number) => 1 - (1 - k) ** 3
const BOLD = '700'

/** Every stick to draw once, with the door's side of the edge left open. */
export function sticksOf(m: Maze): Stick[] {
  const { n, walls, exit } = m, door = doorSide(n, exit), list: Stick[] = []
  const add = (cell: number, d: number, x1: number, y1: number, x2: number, y2: number) => { if (cell !== exit || d !== door) list.push({ cell, d, x1, y1, x2, y2, z: 0, bend: 0, bv: 0, hot: 0 }) }
  for (let cell = 0; cell < n * n; cell++) {
    const r = Math.floor(cell / n), c = cell % n, w = walls[cell]
    if (w & 1 && r === 0) add(cell, 0, c, 0, c + 1, 0)
    if (w & 8 && c === 0) add(cell, 3, 0, r, 0, r + 1)
    if (w & 2) add(cell, 1, c + 1, r, c + 1, r + 1)
    if (w & 4) add(cell, 2, c, r + 1, c + 1, r + 1)
  }
  return list
}

export interface Options { board: Board; style: Style; sweet: number; calm?: boolean; dark?: boolean; tell?: (e: Tell) => void
  /** A canvas to keep the backdrop on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement }

export class ChaserShow {
  o: Options
  n: number
  you: number
  pi: number
  hist: { you: number; pi: number }[]
  state: 'play' | 'caught' | 'won' = 'play'
  /** How many times in a row Pi has just run into something. */
  row = 0
  private kit: Kit
  private dice = seeded(11)
  private t = 0
  private clock = 0
  private acts: Act[] = []
  private queue: number[] = []
  private stop = 0
  private slow = 1
  private slowFor = 0
  private me = body()
  private him = body()
  private sticks: Stick[]
  private tiles: { h: number; v: number; z: number }[]
  private flecks: Fleck[] = []
  private bits: Bit[] = []
  private words: Word[] = []
  private marks: Mark[] = []
  private shake = 0
  private cam = { x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tz: 1 }
  private fear = 0
  /** Big Pi swells while it moves and settles when it rests, so it doesn't hide the board while you think. */
  private swell = 1
  private dance = false
  private ghost = 1
  private flash = 0
  private door = { a: 0, v: 0, to: 0, k: 1, face: 0, glow: 0 }
  private side: number
  private stuck = false
  private stuckFor = 0
  private quiet = 0
  private carried = false
  private blink = 2
  private W = 1
  private H = 1
  private S = 1
  private cx = 0
  private cy = 0
  /** The close-up strip of the comic. */
  private strip = { gap: 6, run: 0, speed: 0, wall: 0, burst: 0, door: 0 }

  constructor(o: Options) {
    this.o = o; const b = o.board
    this.n = b.n; this.you = b.you; this.pi = b.pi; this.hist = [{ you: b.you, pi: b.pi }]
    this.kit = KITS[o.style]; this.side = doorSide(b.n, b.exit)
    this.sticks = sticksOf(b)
    this.tiles = Array.from({ length: b.n * b.n }, () => ({ h: 0, v: 0, z: 0 }))
    for (let i = 0; i < b.n * b.n * 2; i++) this.flecks.push({ x: (i % b.n) + 0.1 + this.dice() * 0.8, y: (Math.floor(i / b.n) % b.n) + 0.1 + this.dice() * 0.8, z: 0, vz: 0, a: this.dice() * 3.1, va: 0, col: CANDY[i % 5] })
    this.cam.x = this.cam.tx = this.cam.y = this.cam.ty = b.n / 2
    this.put(this.me, b.you); this.put(this.him, b.pi)
    this.strip.gap = this.apart()
    if (!o.calm) this.intro()
  }

  // ---------- small helpers ----------

  private say(e: Tell) { this.o.tell?.(e) }
  private at(cell: number) { return { x: (cell % this.n) + 0.5, y: Math.floor(cell / this.n) + 0.5 } }
  private put(b: Body, cell: number) { const p = this.at(cell); b.x = p.x; b.y = p.y; b.z = 0 }
  private apart(a = this.you, b = this.pi) { return Math.abs((a % this.n) - (b % this.n)) + Math.abs(Math.floor(a / this.n) - Math.floor(b / this.n)) }
  private act(at: number, dur: number, run?: (k: number) => void, start?: () => void) { this.acts.push({ at: this.clock + at, dur, run, start, on: false }) }
  get busy() { return this.acts.length > 0 }
  private freeze(s: number) { if (!this.o.calm) this.stop = Math.max(this.stop, s) }
  private slowdown(k: number, s: number) { if (!this.o.calm && !this.queue.length) { this.slow = k; this.slowFor = s } }
  private jolt(k: number) { if (!this.o.calm) this.shake = Math.min(1.3, Math.max(this.shake, k * this.kit.shake)) }
  private look(x: number, y: number, zoom: number) { if (this.o.calm) return; const z = 1 + (zoom - 1) * this.kit.zoom, k = clamp((z - 1) * 2.4, 0, 0.75); this.cam.tx = lerp(this.n / 2, x, k); this.cam.ty = lerp(this.n / 2, y, k); this.cam.tz = z }
  private wide() { this.cam.tx = this.cam.ty = this.n / 2; this.cam.tz = 1 }

  private spray(k: BitKind, count: number, x: number, y: number, z: number, speed: number, cols: readonly string[], r = 0.06, life = 0.7, aim?: { x: number; y: number }) {
    if (this.o.calm) return
    for (let i = 0; i < count; i++) {
      const a = this.dice() * Math.PI * 2, v = speed * (0.45 + this.dice() * 0.75)
      this.bits.push({ k, x: x + (z < 0.1 ? Math.cos(a) * 0.3 : 0), y: y + (z < 0.1 ? Math.sin(a) * 0.24 + 0.08 : 0), z: z + this.dice() * 0.1, vx: Math.cos(a) * v + (aim?.x ?? 0) * speed, vy: Math.sin(a) * v + (aim?.y ?? 0) * speed, vz: k === 'puff' ? 0.4 * this.dice() : speed * (0.7 + this.dice() * 0.9), t: 0, life: life * (0.7 + this.dice() * 0.6), r: r * (0.7 + this.dice() * 0.7), col: cols[i % cols.length], a: a * 2, va: (this.dice() - 0.5) * 16 })
    }
    if (this.bits.length > 260) this.bits.splice(0, this.bits.length - 260)
  }
  private ring(x: number, y: number, r: number, col: string, life = 0.4) { if (!this.o.calm) this.bits.push({ k: 'ring', x, y, z: 0.02, vx: 0, vy: 0, vz: 0, t: 0, life, r, col, a: 0, va: 0 }) }
  private shout(s: string, x: number, y: number, z: number, px: number, col: string, life = 0.85) { this.words.push({ s, x, y, z, t: 0, life, px, col, rot: (this.dice() - 0.5) * 0.3 }) }

  /** Something heavy lands: the floor dips and the dip rolls outwards, sprinkles jump, and the sticks near it rattle. */
  private land(x: number, y: number, w: number) {
    if (this.o.calm) return
    const c = clamp(Math.floor(x), 0, this.n - 1), r = clamp(Math.floor(y), 0, this.n - 1)
    this.tiles[r * this.n + c].v -= 5.2 * w * this.kit.wave
    for (const f of this.flecks) { const d = Math.hypot(f.x - x, f.y - y); if (d < 2.6) { f.vz = Math.max(f.vz, (2.6 - d) * 1.5 * w); f.va = (this.dice() - 0.5) * 22 } }
    for (const s of this.sticks) { const d = Math.hypot((s.x1 + s.x2) / 2 - x, (s.y1 + s.y2) / 2 - y); if (d < 1.8) s.bv += (this.dice() - 0.5) * 3.4 * w * (1.8 - d) }
  }

  // ---------- what the player does ----------

  /** One move: a side (0 up, 1 right, 2 down, 3 left) or WAIT. */
  go(m: number) {
    if (this.state !== 'play') return
    if (this.acts.length) { if (this.queue.length < 2) this.queue.push(m); return }
    this.play(m)
  }

  undo() {
    if (this.state === 'won' || this.hist.length < 2) return false
    this.hist.pop()
    const p = this.hist[this.hist.length - 1], a = { ...this.me }, b = { ...this.him }, to = this.at(p.you), ti = this.at(p.pi)
    this.you = p.you; this.pi = p.pi; this.state = 'play'; this.acts = []; this.queue = []; this.row = 0; this.stuck = false; this.carried = false
    this.stop = 0; this.slow = 1; this.slowFor = 0; this.words = []; this.wide(); this.strip.wall = 0; this.strip.burst = 0; this.strip.gap = this.apart()
    for (const x of [this.me, this.him]) { x.mood = null; x.up = 0; x.swing = 0; x.kick = 0; x.size = 1; x.hide = false }
    this.act(0, this.o.calm ? 0.01 : 0.24, k => {
      const e = ease(k), arc = Math.sin(k * Math.PI) * 0.35
      Object.assign(this.me, { x: lerp(a.x, to.x, e), y: lerp(a.y, to.y, e), z: a.z * (1 - e) + arc, rot: lerp(a.rot, 0, e) - Math.sin(k * Math.PI) * 0.35 })
      Object.assign(this.him, { x: lerp(b.x, ti.x, e), y: lerp(b.y, ti.y, e), z: b.z * (1 - e) + arc, rot: lerp(b.rot, 0, e) - Math.sin(k * Math.PI) * 0.35 })
      if (!this.o.calm && k < 0.9) for (const q of [this.me, this.him]) this.bits.push({ k: 'dash', x: q.x, y: q.y, z: q.z + 0.35, vx: 0, vy: 0, vz: 0, t: 0, life: 0.16, r: 0.16, col: q === this.me ? SWEETS[this.o.sweet % 6].face : '#ff8fb8', a: 0, va: 0 })
    })
    this.act(0.24, 0.01, undefined, () => { this.me.sqv = -3; this.him.sqv = -3 })
    this.say({ k: 'undo' })
    return true
  }

  // ---------- the scenes ----------

  /** Tiles pop up, sticks rain down, you drop in, and Pi lands last and hardest. */
  private intro() {
    const { n } = this, me = this.at(this.you), him = this.at(this.pi)
    this.tiles.forEach((q, i) => { q.z = -1.5; const at = ((i % n) + Math.floor(i / n)) * 0.028; this.act(at, 0.22, k => { q.z = -1.5 * (1 - out(k)) + Math.sin(k * Math.PI) * 0.16 }) })
    this.sticks.forEach((s, i) => {
      s.z = 9; const at = 0.2 + (((s.x1 + s.y1) / (2 * n)) * 0.3) + (i % 3) * 0.02
      this.act(at, 0.2, k => { s.z = 2.6 * (1 - k * k) }, () => { s.z = 2.6 }); this.act(at + 0.2, 0.01, () => { s.z = 0 }, () => { s.bv = (i % 2 ? 1 : -1) * 3.4 })
    })
    this.act(0.25, 0.01, undefined, () => this.say({ k: 'drop' }))
    this.door.k = 0; this.act(0.5, 0.26, k => { this.door.k = k < 1 ? 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2 : 1 })
    this.me.hide = this.him.hide = true
    this.act(0.56, 0.2, k => { this.me.z = 3 * (1 - k * k); this.me.sq = 0.25 }, () => { this.me.hide = false; this.me.up = 1 })
    this.act(0.76, 0.01, undefined, () => { this.me.z = 0; this.me.up = 0; this.me.sqv = -7; this.land(me.x, me.y, 0.4); this.spray('puff', 5, me.x, me.y, 0, 1, ['#ffffff']); this.say({ k: 'step' }) })
    this.act(0.8, 0.24, k => { this.him.z = 4.5 * (1 - k * k); this.him.sq = 0.3; this.him.mood = 'pounce' }, () => { this.him.hide = false })
    this.act(1.04, 0.01, undefined, () => { this.him.z = 0; this.him.sqv = -11; this.him.mood = null; this.me.sqv = 5; this.stomp(him.x, him.y, 1.5); this.say({ k: 'thud' }) })
    this.act(1.05, 0.12, k => { this.me.z = Math.sin(k * Math.PI) * 0.3 })
  }

  private stomp(x: number, y: number, w: number) {
    this.land(x, y, w); this.jolt(0.32 * w)
    this.ring(x, y, 0.55 + 0.45 * w, this.o.style === 'comic' ? INK : '#ffffff', 0.32)
    this.spray('puff', 5, x, y, 0, 1.3 * w, ['#ffffff'], 0.09, 0.4)
    this.spray('crumb', 4, x, y, 0.05, 1.7 * w, ['#d99a00', '#b87400'], 0.045)
  }

  private leap(b: Body, a: { x: number; y: number }, to: { x: number; y: number }, at: number, dur: number, high: number, start?: () => void, end?: () => void) {
    if (this.o.calm) { this.act(at, 0.09, k => { b.x = lerp(a.x, to.x, k); b.y = lerp(a.y, to.y, k) }, start); this.act(at + 0.09, 0.01, undefined, end); return }
    const lean = clamp(to.x - a.x, -1, 1) * 0.2
    this.act(at, dur, k => {
      if (k < 0.2) { const q = k / 0.2; b.sq = -0.26 * Math.sin(q * Math.PI * 0.6); b.sqv = 0; b.swing = -q; return }
      const p = (k - 0.2) / 0.8
      b.x = lerp(a.x, to.x, p); b.y = lerp(a.y, to.y, p); b.z = high * 4 * p * (1 - p)
      b.sq = 0.24 * Math.abs(Math.cos(p * Math.PI)); b.sqv = 0; b.rot = lean * Math.sin(p * Math.PI); b.kick = Math.sin(p * Math.PI) * 1.6; b.swing = Math.sin(p * Math.PI) * 0.9
    }, start)
    this.act(at + dur, 0.01, undefined, () => { b.x = to.x; b.y = to.y; b.z = 0; b.rot = 0; b.kick = 0; b.swing = 0; end?.() })
  }

  private play(m: number) {
    const b = this.o.board, from = this.you, t = turn(b, this.you, this.pi, m), me = this.me, col = SWEETS[this.o.sweet % 6]
    this.quiet = 0
    if (t.out === 'blocked') {
      const p = this.at(from), D = DIRS[m]
      this.say({ k: 'blocked' })
      this.act(0, 0.2, k => { const q = Math.sin(k * Math.PI) * 0.24; me.x = p.x + D.dc * q; me.y = p.y + D.dr * q; me.rot = D.dc * q * 0.7; me.sq = -Math.sin(k * Math.PI) * 0.18; me.mood = 'squished' })
      this.act(0.1, 0.01, undefined, () => { this.twang(from, m, 0.45); this.spray('star', 3, p.x + D.dc * 0.4, p.y + D.dr * 0.4, 0.4, 1.4, ['#ffc83d'], 0.08, 0.35) })
      this.act(0.2, 0.01, undefined, () => { me.x = p.x; me.y = p.y; me.rot = 0; me.mood = null })
      return
    }
    this.you = t.you; this.pi = t.pi; this.hist.push({ you: t.you, pi: t.pi })
    if (t.out !== 'play') { this.state = t.out; this.queue = [] }
    this.say({ k: 'turn', moves: this.hist.length - 1, t })
    let at = 0
    if (m === WAIT) {
      this.say({ k: 'wait' })
      this.act(0, 0.16, k => { if (!this.o.calm) me.sq = -0.24 * Math.sin(k * Math.PI * 0.5) }, () => { me.mood = 'brave' })
      this.act(0.62, 0.01, undefined, () => { if (me.mood === 'brave') me.mood = null; me.sqv = 3 })
      at = 0.1
    } else {
      const a = this.at(from), p = this.at(t.you)
      this.strip.speed = 1
      if (!this.o.calm) for (let i = 1; i < 4; i++) this.marks.push({ x: lerp(a.x, p.x, i / 4) + (i % 2 ? 0.07 : -0.07) * DIRS[m].dr, y: lerp(a.y, p.y, i / 4) + (i % 2 ? 0.07 : -0.07) * DIRS[m].dc, t: 0, col: col.side, mine: true })
      this.leap(me, a, p, 0, 0.17, 0.34, () => { this.say({ k: 'step' }); this.spray('puff', 4, a.x, a.y, 0, 0.9, ['#ffffff'], 0.07, 0.35, { x: -DIRS[m].dc * 0.6, y: -DIRS[m].dr * 0.6 }) }, () => { me.sqv = -6; this.land(p.x, p.y, 0.22) })
      at = 0.13
    }
    if (t.out === 'won') { this.escape(); return }
    if (t.path.length === 1) { this.catchYou(0.17, this.at(t.pi), this.at(t.pi)); return }
    this.chase(t, at)
  }

  /** Pi's two steps: each one a hop, or a run into a stick. */
  private chase(t: Turn, at: number) {
    const { kit, him } = this
    let bumps = 0
    this.act(at, 0.01, undefined, () => { if (t.path[1] !== t.path[0]) { this.stuck = false; him.mood = null } })
    for (let i = 1; i < t.path.length; i++) {
      const a = this.at(t.path[i - 1]), b = this.at(t.path[i]), last = i === t.path.length - 1
      if (t.path[i] !== t.path[i - 1]) {
        if (last && t.out === 'caught') { this.catchYou(at, a, b); return }
        this.leap(him, a, b, at, kit.hop, kit.high * 0.62, () => { this.stuck = false; this.strip.speed = 1; if (!this.o.calm) this.marks.push({ x: a.x, y: a.y, t: 0, col: '#d99a00', mine: false }) }, () => {
          him.sqv = -8; this.stomp(b.x, b.y, this.o.style === 'big' ? 1.05 : 0.6); this.say({ k: 'hop', nth: i - 1 })
          this.strip.gap = Math.max(1, this.apart(t.you, t.path[i]))
        })
        at += this.o.calm ? 0.12 : kit.hop
        this.row = bumps ? this.row : 0
      } else {
        at += this.bonk(t.bumps[bumps], at, bumps > 0); bumps++
      }
    }
    if (bumps) return
    if (this.apart(t.you, t.pi) === 1) { if (piStep(this.n, this.o.board.walls, t.pi, t.you).bump === null) this.near(at + 0.02); else this.phew(at + 0.02) }
  }

  /** The best moment in the game: Pi runs flat into the licorice. */
  private bonk(w: { cell: number; d: number }, at: number, again: boolean) {
    const { him, kit } = this, p = this.at(w.cell), D = DIRS[w.d], reach = 0.5 - 0.14 * kit.pi, row = again ? this.row : ++this.row
    const hit = { x: p.x + D.dc * 0.46, y: p.y + D.dr * 0.46 }
    if (this.o.calm) { this.act(at, 0.05, undefined, () => { this.stuck = true; this.stuckFor = 0; this.twang(w.cell, w.d, 0); if (!again) { this.say({ k: 'bonk', row }); this.shout('BONK!', hit.x, hit.y, 0.7, 26, '#ffc83d') } }); return 0.06 }
    const run = again ? 0.1 : 0.15, back = again ? 0.16 : 0.24, force = again ? 0.55 : 1
    // Wind up, away from the stick; then the dash.
    this.act(at, run, k => {
      const q = k < 0.4 ? -0.16 * Math.sin((k / 0.4) * Math.PI * 0.5) : lerp(-0.16, reach, ((k - 0.4) / 0.6) ** 2)
      him.x = p.x + D.dc * q; him.y = p.y + D.dr * q; him.sq = k < 0.4 ? -0.2 : 0.18; him.sqv = 0; him.rot = D.dc * q * 0.6; him.swing = k < 0.4 ? -1 : 1; him.kick = Math.sin(k * 20)
    }, () => { him.mood = 'pounce'; this.stuck = false; this.strip.speed = 1.6; if (!again) this.look(hit.x, hit.y, 1.16) })
    this.act(at + run, back, k => {
      const q = reach * (1 - ease(clamp((k - 0.25) / 0.75, 0, 1)))
      him.x = p.x + D.dc * q; him.y = p.y + D.dr * q; him.z = Math.sin(clamp((k - 0.25) / 0.75, 0, 1) * Math.PI) * 0.22
      him.sq = k < 0.25 ? -0.34 : lerp(-0.34, 0.1, (k - 0.25) / 0.75); him.sqv = 0; him.rot = -D.dc * 0.34 * Math.sin(k * Math.PI)
    }, () => {
      him.mood = 'splat'; him.swing = 0; him.kick = 0; him.up = 0.5
      this.twang(w.cell, w.d, force); this.freeze(again ? 0.03 : 0.085); this.jolt(0.72 * force); this.flash = again ? 0 : 0.5
      this.strip.wall = 1; this.strip.burst = 1; this.strip.speed = 0
      this.spray('star', again ? 3 : 7, hit.x, hit.y, 0.5, 2.6 * force, ['#ffc83d', '#fff2b8'], 0.12, 0.6, { x: -D.dc * 0.5, y: -D.dr * 0.5 })
      this.spray('crumb', again ? 4 : 12, hit.x, hit.y, 0.3, 2.4 * force, ['#3b1f2b', '#ff6b6b', '#ffffff'], 0.05)
      for (const s of this.flecks) if (Math.hypot(s.x - hit.x, s.y - hit.y) < 1.4) { s.vz = 2.4 * force; s.va = 14 }
      if (!again) { this.shout(row > 1 ? `BONK ×${row}` : 'BONK!', hit.x - D.dc * 0.1, Math.min(hit.y, p.y), 1.12 * kit.pi + 0.3, 30 + Math.min(row, 5) * 3, row > 2 ? '#ff8fb8' : '#ffc83d') }
      this.say({ k: 'bonk', row: again ? 0 : row })
    })
    this.act(at + run + back, 0.01, undefined, () => { him.x = p.x; him.y = p.y; him.z = 0; him.rot = 0; him.up = 0; him.sqv = -6; him.mood = null; this.stuck = true; this.stuckFor = 0; this.wide(); if (this.apart() <= 2 && !again) { this.me.sqv = 5 } })
    return run + back
  }

  /** The stick on side d of a cell is hit and swings; with a force of 0 it only lights up. */
  private twang(cell: number, d: number, force: number) {
    const D = DIRS[d], r = Math.floor(cell / this.n) + D.dr, c = (cell % this.n) + D.dc, other = r >= 0 && c >= 0 && r < this.n && c < this.n ? stepTo(this.n, cell, d) : -1
    for (const s of this.sticks) {
      const mine = s.cell === cell && s.d === d, theirs = s.cell === other && s.d === (d + 2) % 4
      if (!mine && !theirs) continue
      s.hot = 1; s.bv = (D.dr + D.dc) * 11 * force
    }
  }

  /** Pi stops right beside you: a snap of the jaws, and you jump out of your skin. */
  private near(at: number) {
    if (this.queue.length) return
    const a = this.at(this.pi), b = this.at(this.you), dx = b.x - a.x, dy = b.y - a.y, { me, him } = this
    this.act(at, 0.3, k => {
      if (this.o.calm) return
      const q = Math.sin(k * Math.PI)
      him.x = a.x + dx * q * 0.2; him.y = a.y + dy * q * 0.2; him.rot = dx * q * 0.16; him.swing = q
      me.x = b.x + dx * q * 0.13; me.y = b.y + dy * q * 0.13; me.z = q * 0.34; me.up = q; me.sq = q * 0.14; me.sqv = 0
    }, () => { him.mood = 'pounce'; me.mood = 'terror'; this.slowdown(0.5, 0.16); this.look((a.x + b.x) / 2, (a.y + b.y) / 2, 1.2); this.spray('drop', 6, b.x, b.y, 0.6, 1.5, ['#6fd3ff'], 0.055, 0.5); this.shout(['Eek!', 'Yikes!', 'So close!'][this.hist.length % 3], b.x, b.y, 1.15, 21, '#ffffff', 0.7); this.say({ k: 'near' }) })
    this.act(at + 0.3, 0.01, undefined, () => { him.x = a.x; him.y = a.y; him.rot = 0; him.swing = 0; him.mood = null; me.x = b.x; me.y = b.y; me.z = 0; me.up = 0; me.mood = null; me.sqv = -5; this.wide() })
  }

  /** Pi is right there, but a stick stands between you: you let your breath out. */
  private phew(at: number) {
    const { me } = this, p = this.at(this.you)
    this.act(at, 0.01, undefined, () => { me.mood = 'happy'; me.sqv = 4; this.shout('Phew!', p.x, p.y, 1.1, 18, '#ffffff', 0.6); this.spray('puff', 3, p.x, p.y, 0.5, 0.8, ['#ffffff'], 0.06, 0.4); this.say({ k: 'phew' }) })
    this.act(at + 0.45, 0.01, undefined, () => { if (me.mood === 'happy') me.mood = null })
  }

  private catchYou(at: number, a: { x: number; y: number }, b: { x: number; y: number }) {
    const { me, him, kit } = this, calm = !!this.o.calm, dur = calm ? 0.1 : 0.44, col = SWEETS[this.o.sweet % 6]
    this.row = 0
    this.act(at, dur, k => {
      if (calm) { him.x = lerp(a.x, b.x, k); him.y = lerp(a.y, b.y, k); return }
      const p = clamp((k - 0.22) / 0.78, 0, 1)
      him.sq = k < 0.22 ? -0.36 * (k / 0.22) : 0.24; him.sqv = 0; him.up = p; him.kick = p
      him.x = lerp(a.x, b.x, ease(p)); him.y = lerp(a.y, b.y, ease(p)); him.z = 1.35 * 4 * p * (1 - p) * (p < 0.5 ? 1 : 1)
      me.rot = Math.sin(k * 60) * 0.06
    }, () => { this.stuck = false; him.mood = 'pounce'; me.mood = 'terror'; me.up = calm ? 0 : 1; this.look(b.x, b.y, 1.5); this.say({ k: 'leap' }); this.strip.gap = 1.6 })
    this.act(at + dur * 0.45, 0.01, undefined, () => this.slowdown(0.38, 0.2))
    this.act(at + dur, 0.01, undefined, () => {
      him.x = b.x; him.y = b.y; him.z = 0; him.kick = 0; him.sqv = -13; me.x = b.x; me.y = b.y; me.rot = 0; me.up = 0; me.mood = 'squished'; me.sq = calm ? 0 : -0.72; me.sqv = 0; me.hide = !calm
      this.stomp(b.x, b.y, 1.9); this.jolt(1.2); this.freeze(0.1); this.flash = 0.7; this.strip.gap = 0.4; this.strip.burst = 1
      this.spray('crumb', 18, b.x, b.y, 0.3, 3.2, [col.face, col.pale, col.side], 0.07, 0.8)
      this.shout('GOTCHA!', b.x, b.y, 1.05 * kit.pi + 1.05, 34, '#ff6b6b', 1); this.say({ k: 'caught' })
    })
    if (calm) { me.mood = 'squished'; return }
    // Then you pop out, and Pi holds you up like a prize.
    this.act(at + dur + 0.34, 0.26, k => { me.z = lerp(0.2, 0.92 * kit.pi * this.swell, out(k)) + Math.sin(k * Math.PI) * 0.5; me.rot = k * Math.PI * 2; me.sq = 0 }, () => { me.hide = false; me.size = 0.8; him.mood = 'gotcha'; him.up = 1; this.look(b.x, b.y - 0.3, 1.3) })
    this.act(at + dur + 0.6, 0.01, undefined, () => { me.rot = 0; this.carried = true; me.mood = 'dizzy'; me.sqv = -6; him.sqv = -5 })
    // Back to the whole tray, to see what went wrong.
    this.act(at + dur + 1, 0.01, undefined, () => this.wide())
  }

  /** The door opens, you leap out, Pi dives after you, and it slams in Pi's face. */
  private escape() {
    const { me, him, side } = this, D = DIRS[side], cell = this.at(this.you), calm = !!this.o.calm
    const door = { x: cell.x + D.dc * 0.5, y: cell.y + D.dr * 0.5 }, far = { x: door.x + D.dc * 0.55, y: door.y + D.dr * 0.55 }
    this.door.to = 1.9; this.say({ k: 'door' }); this.stuck = false
    if (calm) { this.act(0.12, 0.05, undefined, () => { me.mood = 'happy'; him.mood = 'shock'; this.say({ k: 'won' }) }); return }
    him.mood = 'shock'; this.look(door.x, door.y, 1.22);
    this.act(0.2, 0.42, k => {
      const e = k
      me.x = lerp(cell.x, far.x, e); me.y = lerp(cell.y, far.y, e); me.z = Math.sin(k * Math.PI) * 0.85; me.rot = (D.dc || 1) * ease(k) * Math.PI * 2; me.size = lerp(1, 0.62, k); me.sq = 0.1
    }, () => { me.mood = 'happy'; me.up = 1; this.slowdown(0.55, 0.22) })
    const start = { x: him.x, y: him.y }, end = { x: door.x - D.dc * 0.16, y: door.y - D.dr * 0.16 }
    this.act(0.12, 0.56, k => {
      const p = clamp((k - 0.25) / 0.75, 0, 1)
      him.sq = k < 0.25 ? -0.32 * (k / 0.25) : 0.26; him.sqv = 0; him.x = lerp(start.x, end.x, p ** 1.3); him.y = lerp(start.y, end.y, p ** 1.3); him.z = 4 * p * (1 - p) * 0.95 + p * 0.3; him.rot = clamp(end.x - start.x, -1, 1) * 0.5 * Math.sin(p * Math.PI); him.kick = Math.sin(k * 30); him.swing = 1; him.up = p
      if (k > 0.1) him.mood = 'pounce'
    })
    this.act(0.6, 0.01, undefined, () => { this.door.to = 0; this.door.v = -34; me.hide = true })
    this.act(0.69, 0.5, k => { him.z = 0.3 * (1 - k * k); him.sq = -0.26 + 0.1 * k; him.sqv = 0; him.rot = 0 }, () => {
      this.door.a = 0; this.door.v = 0; this.door.face = 1; this.strip.door = 1; him.mood = 'splat'; him.up = 1; him.kick = 0; him.swing = 0; him.x = end.x; him.y = end.y
      this.freeze(0.09); this.jolt(1); this.flash = 0.7; this.strip.burst = 1; this.shout('SLAM!', door.x - D.dc * 0.7, door.y - D.dr * 0.3, 1.05 * this.kit.pi + 0.75, 32, '#6fd3ff', 1.1)
      this.spray('star', 8, end.x, end.y, 0.6, 2.4, ['#ffc83d', '#fff2b8'], 0.12, 0.7); this.say({ k: 'slam' })
      this.sticks.forEach(s => { s.bv += (this.dice() - 0.5) * 7 }); this.flecks.forEach(f => { f.vz = 1 + this.dice() * 1.6; f.va = 12 })
    })
    this.act(0.85, 0.01, undefined, () => { this.spray('paper', 60, door.x, door.y, 0.8, 3.4, CANDY, 0.075, 1.7, { x: -D.dc * 0.35, y: -D.dr * 0.35 }); this.say({ k: 'won' }) })
    // Pi peels off and sits down, seeing stars; you hop up on the beam and dance.
    const sat = { x: cell.x - D.dc * 0.12, y: cell.y - D.dr * 0.12 }
    this.act(1.2, 0.26, k => { him.x = lerp(end.x, sat.x, k); him.y = lerp(end.y, sat.y, k); him.z = Math.sin(k * Math.PI) * 0.4; him.sq = 0 }, () => { him.mood = 'dizzy'; him.up = 0; this.stuck = true; this.stuckFor = -1; this.look(cell.x, cell.y, 1.12) })
    this.act(1.46, 0.01, undefined, () => { him.z = 0; him.sqv = -9; this.land(sat.x, sat.y, 0.8) })
    const top = { x: door.x, y: door.y + (D.dr < 0 ? 0.02 : 0) }
    this.act(1.25, 0.3, k => { me.x = top.x; me.y = top.y; me.z = 0.98 * out(k) + Math.sin(k * Math.PI) * 0.7; me.rot = (k - 1) * Math.PI * 2; me.size = 0.86; me.sq = 0 }, () => { me.hide = false; this.door.face = 0 })
    this.act(1.55, 0.6, undefined, () => { me.sqv = -5; this.dance = true })
  }

  // ---------- time ----------

  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 2.6); this.flash = Math.max(0, this.flash - dt * 5)
    if (this.stop > 0) { this.stop -= dt; return }
    if (this.slowFor > 0) this.slowFor -= dt; else this.slow = Math.min(1, this.slow + dt * 5)
    const d = dt * this.slow, hurry = this.queue.length ? 2.6 : 1
    this.t += d; this.quiet += d; this.stuckFor += d
    this.clock += d * hurry
    // Acts run in the order they start, so an ending always comes after the frames before it.
    const now = this.acts.filter(a => a.at <= this.clock).sort((a, b) => a.at - b.at)
    for (const a of now) {
      if (!this.acts.includes(a)) continue
      if (!a.on) { a.on = true; a.start?.() }
      const k = clamp((this.clock - a.at) / a.dur + 1e-6, 0, 1)
      a.run?.(k)
      if (k >= 1) this.acts = this.acts.filter(x => x !== a)
      if (this.stop > 0) break
    }
    if (!this.acts.length && this.queue.length && this.state === 'play') this.play(this.queue.shift()!)
    for (let left = d; left > 0; left -= 0.012) this.springs(Math.min(left, 0.012))
    this.feel(d)
  }

  private springs(d: number) {
    for (const b of [this.me, this.him]) { b.sqv += (-b.sq * 340 - b.sqv * 13) * d; b.sq = clamp(b.sq + b.sqv * d, -0.78, 0.45) }
    for (const s of this.sticks) { s.bv += (-s.bend * 620 - s.bv * 9) * d; s.bend = clamp(s.bend + s.bv * d, -0.42, 0.42); s.hot = Math.max(0, s.hot - d * 1.6) }
    const { n, tiles } = this
    if (this.kit.wave) {
      const pull = tiles.map((q, i) => { const c = i % n, r = Math.floor(i / n); let sum = 0, k = 0; for (const j of [c ? i - 1 : -1, c < n - 1 ? i + 1 : -1, r ? i - n : -1, r < n - 1 ? i + n : -1]) if (j >= 0) { sum += tiles[j].h; k++ } return sum / k - q.h })
      tiles.forEach((q, i) => { q.v += (-q.h * 90 + pull[i] * 420 - q.v * 7.5) * d; q.h += q.v * d })
    }
    const o = this.door
    o.v += ((o.to - o.a) * 260 - o.v * 15) * d; o.a = Math.max(0, o.a + o.v * d)
    for (const f of this.flecks) if (f.z > 0 || f.vz > 0) { f.vz -= 14 * d; f.z += f.vz * d; f.a += f.va * d; if (f.z <= 0) { f.z = 0; f.vz = f.vz < -1.2 ? -f.vz * 0.35 : 0; f.va *= 0.4 } }
    for (const b of this.bits) {
      b.t += d; if (b.k === 'ring' || b.k === 'dash') continue
      const drag = b.k === 'puff' ? 4 : b.k === 'paper' ? 2.2 : 0.6, g = b.k === 'puff' ? -0.6 : b.k === 'paper' ? 3.4 : 11
      b.vx -= b.vx * drag * d; b.vy -= b.vy * drag * d; b.vz -= g * d; b.x += b.vx * d; b.y += b.vy * d; b.z += b.vz * d; b.a += b.va * d
      if (b.z < 0 && b.k !== 'puff') { b.z = 0; b.vz *= -0.4; b.vx *= 0.6; b.vy *= 0.6 }
    }
  }

  private feel(d: number) {
    this.bits = this.bits.filter(b => b.t < b.life)
    this.words.forEach(w => { w.t += d }); this.words = this.words.filter(w => w.t < w.life)
    this.marks.forEach(m => { m.t += d }); this.marks = this.marks.filter(m => m.t < 4)
    const gap = Math.abs(this.me.x - this.him.x) + Math.abs(this.me.y - this.him.y)
    const want = this.state === 'play' && !this.me.hide && !this.him.hide ? clamp((3.4 - gap) / 2.2, 0, 1) : 0
    this.fear += (want - this.fear) * Math.min(1, d * 7)
    this.door.glow += ((this.state === 'won' ? 1 : 0.45 + Math.sin(this.t * 2.4) * 0.15) - this.door.glow) * Math.min(1, d * 6)
    const c = this.cam, q = 1 - Math.exp(-d * 9)
    c.x += (c.tx - c.x) * q; c.y += (c.ty - c.y) * q; c.zoom += (c.tz - c.zoom) * q
    if (this.carried) { const j = Math.abs(Math.sin(this.t * 7)); this.him.z = j * 0.2; this.me.x = this.him.x; this.me.y = this.him.y; this.me.z = 0.92 * this.kit.pi * this.swell + j * 0.26 }
    if (this.dance) { const { me } = this; me.rot = Math.sin(this.t * 13) * 0.16; me.z = 1 + Math.abs(Math.sin(this.t * 7)) * 0.24 }
    const grow = this.o.style === 'big' && !this.o.calm && (this.busy || this.carried) ? 1.3 : 1
    this.swell += (grow - this.swell) * Math.min(1, d * (grow > 1 ? 12 : 5))
    this.blink -= d; if (this.blink < -0.12) this.blink = 1.4 + this.dice() * 2.6
    const s = this.strip
    s.speed = Math.max(0, s.speed - d * 3.2); s.run += d * s.speed * 9; s.burst = Math.max(0, s.burst - d * 1.5)
    if (this.busy && this.state === 'play' && this.strip.speed <= 0.1 && this.strip.wall > 0 && !this.stuck) s.wall = Math.max(0, s.wall - d * 4)
    if (!this.stuck && this.him.mood !== 'splat') s.wall = Math.max(0, s.wall - d * 5)
  }

  /** The face each one is wearing right now. */
  private faces(): { me: Mood; him: Mood } {
    const me = this.me.mood ?? (this.fear > 0.72 ? 'terror' : this.fear > 0.36 ? 'scared' : 'ok')
    const him = this.him.mood ?? (this.stuck ? (this.stuckFor < 1.5 || this.state === 'won' ? 'dizzy' : 'cross') : this.fear > 0.36 ? 'drool' : 'hunt')
    return { me, him }
  }

  // ---------- the camera ----------

  /** How tall the canvas should be for a width. */
  static height(style: Style, w: number) { return Math.round(w * (style === 'comic' ? 1.44 : style === 'big' ? 0.92 : 1.04)) }
  private frame(w: number, h: number) {
    const { n, kit } = this, sin = Math.sin(kit.tilt), D = n * kit.far, near = D / (D - (n / 2) * sin)
    this.W = w; this.H = h; this.S = (w * 0.89) / (n * near)
    const top = this.o.style === 'comic' ? this.bandH() + 6 : 0, y0 = this.raw(n / 2, 0, this.o.style === 'comic' && this.side === 0 ? 2 : 0.55).y, y1 = this.raw(n / 2, n, -0.2).y
    this.cx = w / 2; this.cy = top + (h - top) / 2 - (y0 + y1) / 2
  }
  private bandH() { return this.W * 0.42 }
  private raw(x: number, y: number, z: number, fx = this.n / 2, fy = this.n / 2) {
    const s = Math.sin(this.kit.tilt), k = Math.cos(this.kit.tilt), X = x - fx, Y = y - fy, D = this.n * this.kit.far, f = (D / Math.max(0.5, D - (Y * s + z * k))) * this.S
    return { x: X * f, y: (Y * k - z * s) * f, f }
  }
  private p(x: number, y: number, z = 0) {
    const c = this.cam, q = this.raw(x, y, z, c.x, c.y)
    return { x: this.cx + q.x * c.zoom, y: this.cy + q.y * c.zoom, f: q.f * c.zoom }
  }
  /** The square under a point of the canvas, or -1. */
  cellAt(px: number, py: number) {
    const s = Math.sin(this.kit.tilt), k = Math.cos(this.kit.tilt), D = this.n * this.kit.far, z = this.S * this.cam.zoom, u = (px - this.cx) / z, v = (py - this.cy) / z
    const Y = v / (k + (v * s) / D), X = u * (1 - (Y * s) / D), x = Math.floor(X + this.cam.x), y = Math.floor(Y + this.cam.y)
    return x < 0 || y < 0 || x >= this.n || y >= this.n ? -1 : y * this.n + x
  }

  // ---------- painting ----------

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = 'round'; c.lineJoin = 'round'
    this.backdrop(c)
    c.save()
    const q = this.shake * this.shake, T = this.t * 60 + this.shake * 40
    c.translate(Math.sin(T * 1.7) * q * w * 0.035, Math.cos(T * 2.3) * q * w * 0.035); c.rotate(Math.sin(T * 1.1) * q * 0.018)
    this.tray(c); this.floor(c); this.drawMarks(c); this.shadows(c); this.drawFlecks(c)
    const { me, him } = this.faces(), jobs: { y: number; go: () => void }[] = []
    for (const s of this.sticks) if (s.z < 5) jobs.push({ y: (s.y1 + s.y2) / 2, go: () => this.stick(c, s) })
    const e = this.at(this.o.board.exit), D = DIRS[this.side]
    jobs.push({ y: e.y + D.dr * 0.5 + (D.dr ? 0 : -0.46), go: () => this.drawDoor(c) })
    if (!this.me.hide) jobs.push({ y: this.me.y + (this.carried || this.state === 'won' ? 0.02 : 0.01), go: () => this.actor(c, this.me, me, false) })
    if (!this.him.hide) jobs.push({ y: this.him.y, go: () => this.actor(c, this.him, him, true) })
    jobs.sort((a, b) => a.y - b.y).forEach(j => j.go())
    this.drawBits(c)
    for (const o of this.words) {
      const spot = this.p(o.x, o.y), over = { x: spot.x, y: spot.y - (o.z + o.t * 0.25) * spot.f * 0.92 }, low = this.o.style === 'comic' ? this.bandH() : 0, px = (o.px * w) / 360, p = (o.below ??= over.y < low + px * 0.7) ? this.p(o.x, o.y + 1.35, 0.1) : over, k = o.t / o.life, pop = o.t < 0.1 ? 0.3 + (o.t / 0.1) * 1.1 : o.t < 0.2 ? 1.4 - ((o.t - 0.1) / 0.1) * 0.4 : 1, half = o.s.length * px * 0.36
      c.save(); c.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1; c.translate(clamp(p.x, half, w - half), clamp(p.y, low + px * 0.7, h - px * 0.7)); c.rotate(o.rot); c.scale(this.o.calm ? 1 : pop, this.o.calm ? 1 : pop); word(c, o.s, px, o.col); c.restore()
    }
    c.restore()
    if (this.fear > 0.05 && !this.o.calm) {
      const beat = 0.55 + 0.45 * Math.max(0, Math.sin(this.t * 8)) ** 3, g = c.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.78)
      g.addColorStop(0, '#ff2d6b00'); g.addColorStop(1, '#ff2d6b'); c.globalAlpha = this.fear * beat * 0.42; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1
    }
    if (this.flash > 0) { c.globalAlpha = this.flash * 0.5; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalAlpha = 1 }
    if (this.o.style === 'comic') this.band(c, me, him)
    c.restore()
  }

  private back: { w: number; h: number; cv: HTMLCanvasElement } | null = null
  private backdrop(c: Ctx) {
    const { W: w, H: h } = this, { make } = this.o
    if (!make) { this.paintBack(c); return }
    if (this.back?.w !== w || this.back.h !== h) { const cv = make(Math.ceil(w * 2), Math.ceil(h * 2)), q = cv.getContext('2d'); if (!q) return; q.scale(2, 2); this.paintBack(q); this.back = { w, h, cv } }
    c.drawImage(this.back.cv, 0, 0, w, h)
  }
  private paintBack(c: Ctx) {
    const { W: w, H: h } = this, dark = !!this.o.dark, { style } = this.o
    if (style === 'comic') {
      c.fillStyle = dark ? '#3a2f7a' : '#ffd84d'; c.fillRect(0, 0, w, h)
      c.fillStyle = dark ? '#4a3d96' : '#ffc21f'
      for (let y = 0, r = 0; y < h + 8; y += 9, r++) for (let x = r % 2 ? 4.5 : 0; x < w + 8; x += 9) { c.beginPath(); c.arc(x, y, 0.6 + 2.6 * (y / h), 0, 7); c.fill() }
      return
    }
    const g = c.createLinearGradient(0, 0, 0, h)
    if (style === 'big') { g.addColorStop(0, dark ? '#2b1450' : '#7a4fd0'); g.addColorStop(1, dark ? '#150a30' : '#4a2a9c') } else { g.addColorStop(0, dark ? '#1f3f52' : '#c4f1ff'); g.addColorStop(1, dark ? '#16283f' : '#8fdcf7') }
    c.fillStyle = g; c.fillRect(0, 0, w, h)
    if (style === 'big') { const q = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.62); q.addColorStop(0, '#ffb3e666'); q.addColorStop(1, '#ffb3e600'); c.fillStyle = q; c.fillRect(0, 0, w, h); return }
    // A checked cloth under the tray.
    c.fillStyle = dark ? '#ffffff0a' : '#ffffff4d'; const s = w / 9
    for (let i = 0; i < 9; i += 2) c.fillRect(i * s, 0, s, h)
    for (let y = 0; y < h; y += 2 * s) c.fillRect(0, y, w, s)
  }

  /** A flat rounded square on the floor, `g` bigger than the board, at height z. */
  private slab(c: Ctx, g: number, z: number) {
    const { n } = this, r = 0.35, a = -g, b = n + g
    c.beginPath()
    const corner = (cx: number, cy: number, from: number) => { for (let i = 0; i <= 5; i++) { const q = from + (i / 5) * Math.PI * 0.5, p = this.p(cx + Math.cos(q) * r, cy + Math.sin(q) * r, z); c.lineTo(p.x, p.y) } }
    corner(b - r, b - r, 0); corner(a + r, b - r, Math.PI / 2); corner(a + r, a + r, Math.PI); corner(b - r, a + r, Math.PI * 1.5); c.closePath()
  }
  private tray(c: Ctx) {
    const { style } = this.o, comic = style === 'comic', big = style === 'big'
    if (!comic) { c.fillStyle = '#1c0d3a33'; this.slab(c, 0.34, -0.62); c.fill() }
    const f = comic ? [INK, '#ffffff'] : big ? ['#c9417a', '#ff8fb8'] : ['#e0709f', '#ffb3cf']
    for (let i = 0; i < 6; i++) { c.fillStyle = f[0]; this.slab(c, 0.26, -0.34 + i * 0.05); c.fill() }
    c.fillStyle = f[1]; this.slab(c, 0.26, -0.04); c.fill()
    if (comic) { c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke() }
    c.fillStyle = comic ? '#fff' : big ? '#8a2a5c' : '#ff8fb8'; this.slab(c, 0.07, -0.03); c.fill()
  }

  private quad(c: Ctx, x: number, y: number, x2: number, y2: number, z: number) { const q = [this.p(x, y, z), this.p(x2, y, z), this.p(x2, y2, z), this.p(x, y2, z)]; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath() }
  private floor(c: Ctx) {
    const { n, tiles } = this, { style } = this.o, e = this.o.board.exit
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), q = tiles[i], z = q.z + q.h * 0.4, odd = (x + y) % 2
      if (q.z < -1.3) continue
      if (style === 'comic') { this.quad(c, x, y, x + 1, y + 1, q.z); c.fillStyle = odd ? '#fff' : '#ffe9f2'; c.fill(); c.strokeStyle = '#2a1f5c22'; c.lineWidth = 1.2; c.stroke() } else {
        const g = style === 'big' ? 0.035 : 0.006, side = style === 'big' ? '#a8713f' : '#f58fb4'
        // The front of the tile, seen when it stands higher than the one before it.
        const a = this.p(x + g, y + 1 - g, z), b = this.p(x + 1 - g, y + 1 - g, z), a2 = this.p(x + g, y + 1 - g, z - 0.22), b2 = this.p(x + 1 - g, y + 1 - g, z - 0.22)
        c.fillStyle = side; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b2.x, b2.y); c.lineTo(a2.x, a2.y); c.closePath(); c.fill()
        const lit = clamp(z * 1.6, -0.35, 0.35)
        this.quad(c, x + g, y + g, x + 1 - g, y + 1 - g, z); c.fillStyle = style === 'big' ? (odd ? '#ffd9a0' : '#ffe8c4') : odd ? '#ffd3e4' : '#ffe9f2'; c.fill()
        if (style === 'big') { c.fillStyle = '#d99a5555'; for (const [u, v] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const p = this.p(x + u, y + v, z); c.beginPath(); c.ellipse(p.x, p.y, p.f * 0.035, p.f * 0.022, 0, 0, 7); c.fill() } }
        if (Math.abs(lit) > 0.01) { this.quad(c, x + g, y + g, x + 1 - g, y + 1 - g, z); c.fillStyle = lit > 0 ? '#ffffff' : '#7a1f4d'; c.globalAlpha = Math.abs(lit); c.fill(); c.globalAlpha = 1 }
      }
      if (i === e && this.door.k > 0) this.mat(c, x, y, z)
    }
  }
  /** The lit doormat on the door's square. */
  private mat(c: Ctx, x: number, y: number, z: number) {
    const m = 0.13; this.quad(c, x + m, y + m, x + 1 - m, y + 1 - m, z); c.fillStyle = this.o.style === 'comic' ? '#8fe0ff' : '#6fd3ff'; c.globalAlpha = 0.35 + this.door.glow * 0.5; c.fill(); c.globalAlpha = 1
    c.strokeStyle = this.o.style === 'comic' ? INK : '#ffffff'; c.lineWidth = 2; c.setLineDash([4, 4]); c.lineDashOffset = -this.t * 10 * (this.o.calm ? 0 : 1); c.stroke(); c.setLineDash([])
    const D = DIRS[this.side], p = this.p(x + 0.5, y + 0.5, z), q = this.p(x + 0.5 + D.dc * 0.2, y + 0.5 + D.dr * 0.2, z), s = this.o.calm ? 0 : (this.t * 0.9) % 1
    // OUT, and an arrow marching the way you leave.
    c.save(); const o = this.p(x + 0.5, y + (this.side === 0 ? 0.68 : 0.32), z); c.translate(o.x, o.y); c.scale(1, Math.cos(this.kit.tilt)); c.font = `700 ${o.f * 0.27}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = this.o.style === 'comic' ? INK : '#1f7fb0'; c.fillText('OUT', 0, 0); c.restore()
    const low = this.side === 0 ? -0.16 : 0.2
    const g = { x: x + 0.5 + D.dc * (s * 0.4 - 0.2), y: y + 0.5 + low + D.dr * (s * 0.24 - 0.12) }, at = this.p(g.x, g.y, z), to = Math.atan2(q.y - p.y, q.x - p.x)
    c.globalAlpha = 1 - Math.abs(s - 0.5) * 1.6; c.save(); c.translate(at.x, at.y); c.scale(1, Math.cos(this.kit.tilt)); c.rotate(D.dc ? to : (D.dr * Math.PI) / 2); c.scale(p.f / 100, p.f / 100)
    line(c, 8, this.o.style === 'comic' ? INK : '#ffffff', () => { c.moveTo(-14, 0); c.lineTo(12, 0); c.moveTo(2, -10); c.lineTo(12, 0); c.lineTo(2, 10) }); c.restore(); c.globalAlpha = 1
  }

  private drawMarks(c: Ctx) {
    for (const m of this.marks) {
      const p = this.p(m.x, m.y, 0), k = clamp(m.t / 0.12, 0, 1); c.globalAlpha = clamp((4 - m.t) / 2.5, 0, 1) * (m.mine ? 0.5 : 0.8)
      if (m.mine) { c.fillStyle = m.col; c.beginPath(); c.ellipse(p.x, p.y, p.f * 0.045 * k, p.f * 0.032 * k, 0, 0, 7); c.fill() } else { c.fillStyle = m.col; for (const [x, y, a] of [[-0.18, -0.08, 0.3], [0.12, -0.16, 1], [0.02, 0.12, 2], [0.22, 0.1, 0.7]]) { const q = this.p(m.x + x * k, m.y + y * k, 0), s = q.f * 0.075; c.save(); c.translate(q.x, q.y); c.rotate(a); c.fillRect(-s / 2, -s / 2, s, s * 0.8); c.restore() } }
      c.globalAlpha = 1
    }
  }
  private drawFlecks(c: Ctx) {
    for (const f of this.flecks) {
      const q = this.tiles[clamp(Math.floor(f.y), 0, this.n - 1) * this.n + clamp(Math.floor(f.x), 0, this.n - 1)]; if (q.z < -0.4) continue
      const p = this.p(f.x, f.y, f.z + q.h * 0.4 + q.z), s = p.f
      line(c, s * 0.05, f.col, () => { c.moveTo(p.x - Math.cos(f.a) * s * 0.035, p.y - Math.sin(f.a) * s * 0.03); c.lineTo(p.x + Math.cos(f.a) * s * 0.035, p.y + Math.sin(f.a) * s * 0.03) })
    }
  }
  private shadows(c: Ctx) {
    for (const [b, s] of [[this.me, this.kit.you], [this.him, this.kit.pi]] as const) {
      if (b.hide || (b === this.me && this.carried)) continue
      const p = this.p(b.x, b.y, 0), k = clamp(1 - b.z * 0.28, 0.3, 1)
      c.globalAlpha = 0.24 * k; ball(c, p.x, p.y, p.f * 0.36 * s * (1.5 - k * 0.5) * (1 - b.sq * 0.6) * b.size, p.f * 0.17 * s * b.size, '#1c0d3a'); c.globalAlpha = 1
    }
  }

  private stick(c: Ctx, s: Stick) {
    const comic = this.o.style === 'comic', up = s.y1 === s.y2, H = this.kit.wall * (s.y1 === this.n && up ? 0.45 : 1), mx = (s.x1 + s.x2) / 2 + (up ? 0 : s.bend), my = (s.y1 + s.y2) / 2 + (up ? s.bend : 0)
    const curve = (z: number) => { const a = this.p(s.x1, s.y1, s.z + z), b = this.p(s.x2, s.y2, s.z + z), m = this.p(mx, my, s.z + z); c.moveTo(a.x, a.y); c.quadraticCurveTo(m.x * 2 - (a.x + b.x) / 2, m.y * 2 - (a.y + b.y) / 2, b.x, b.y) }
    const f = this.p(mx, my, s.z).f, w = f * 0.15
    if (s.z > 0.05) { c.globalAlpha = 0.2; line(c, w, '#1c0d3a', () => { const z = s.z; s.z = 0; curve(0); s.z = z }); c.globalAlpha = 1 }
    if (s.hot > 0) { c.globalAlpha = s.hot * 0.7; line(c, w * 2.1, '#ffc83d', () => curve(H * 0.6)); c.globalAlpha = 1 }
    if (comic) line(c, w + 5, INK, () => { curve(0); curve(H) })
    for (let i = 0; i <= 4; i++) line(c, w, i < 4 ? (comic ? '#c93a55' : '#1c0d14') : comic ? '#ff5c7a' : '#4a2636', () => curve((H * i) / 4))
    // The twist: light bands across the top.
    const a = this.p(s.x1, s.y1, s.z + H), b = this.p(s.x2, s.y2, s.z + H), m = this.p(mx, my, s.z + H), kx = m.x * 2 - (a.x + b.x) / 2, ky = m.y * 2 - (a.y + b.y) / 2, len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
    line(c, w * 0.26, comic ? '#fff' : '#ff6b8b', () => { for (let i = 0; i < 6; i++) { const k = (i + 0.5) / 6, x = (1 - k) ** 2 * a.x + 2 * k * (1 - k) * kx + k * k * b.x, y = (1 - k) ** 2 * a.y + 2 * k * (1 - k) * ky + k * k * b.y, q = w * 0.3; c.moveTo(x - uy * q - ux * q * 0.7, y + ux * q - uy * q * 0.7); c.lineTo(x + uy * q + ux * q * 0.7, y - ux * q + uy * q * 0.7) } })
    if (!comic) { c.globalAlpha = 0.35; line(c, w * 0.14, '#fff', () => { c.moveTo(a.x, a.y - w * 0.28); c.quadraticCurveTo(kx, ky - w * 0.28, b.x, b.y - w * 0.28) }); c.globalAlpha = 1 }
  }

  /** The way out: two candy posts on the edge, a beam, and a door that swings outwards. */
  private drawDoor(c: Ctx) {
    const { n, door, side } = this, k = door.k
    if (k <= 0) return
    const D = DIRS[side], q = this.at(this.o.board.exit), ex = q.x + D.dc * 0.5, ey = q.y + D.dr * 0.5, H = 0.98 * k, comic = this.o.style === 'comic', flat = D.dr !== 0
    const A = { x: ex - (flat ? 0.42 : 0), y: ey - (flat ? 0 : 0.42) }, B = { x: ex + (flat ? 0.42 : 0), y: ey + (flat ? 0 : 0.42) }
    const post = (o: { x: number; y: number }) => { const a = this.p(o.x, o.y, 0), b = this.p(o.x, o.y, H), w = a.f * 0.11; if (comic) line(c, w + 5, INK, () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }); line(c, w, '#fff', () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }); c.setLineDash([w * 0.5, w * 0.9]); c.lineCap = 'butt'; line(c, w, '#ff6b8b', () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }); c.setLineDash([]) }
    const light = this.state === 'won' ? 1 : 0
    // Daylight pours in while it stands open.
    if (door.a > 0.1) { const z = Math.min(1, door.a), a = this.p(A.x, A.y, 0), b = this.p(B.x, B.y, 0), a2 = this.p(A.x - D.dc * 1.5 - (flat ? 0.35 : 0), A.y - D.dr * 1.5 - (flat ? 0 : 0.35), 0), b2 = this.p(B.x - D.dc * 1.5 + (flat ? 0.35 : 0), B.y - D.dr * 1.5 + (flat ? 0 : 0.35), 0); c.globalAlpha = 0.6 * z; c.fillStyle = '#fff6c9'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b2.x, b2.y); c.lineTo(a2.x, a2.y); c.closePath(); c.fill(); c.globalAlpha = 1 }
    post(A)
    // The panel turns about post A; its free end swings outwards.
    const s = Math.sin(door.a), o = Math.cos(door.a), F = flat ? { x: A.x + 0.84 * o, y: A.y + D.dr * 0.84 * s } : { x: A.x + D.dc * 0.84 * s, y: A.y + 0.84 * o }
    const a = this.p(A.x, A.y, 0.04), b = this.p(F.x, F.y, 0.04), b2 = this.p(F.x, F.y, H * 0.86), a2 = this.p(A.x, A.y, H * 0.86), front = side === 2 && this.state !== 'won' ? 0.72 : 1
    c.globalAlpha = front; c.fillStyle = '#6fd3ff'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b2.x, b2.y); c.lineTo(a2.x, a2.y); c.closePath(); c.fill(); c.strokeStyle = comic ? INK : '#2a9fd6'; c.lineWidth = Math.max(2, a.f * 0.045); c.stroke(); c.globalAlpha = 1
    const at = (u: number, v: number) => ({ x: lerp(lerp(a.x, b.x, u), lerp(a2.x, b2.x, u), v), y: lerp(lerp(a.y, b.y, u), lerp(a2.y, b2.y, u), v) })
    const w1 = at(0.18, 0.4), w2 = at(0.82, 0.4), w3 = at(0.82, 0.88), w4 = at(0.18, 0.88)
    c.save(); c.beginPath(); c.moveTo(w1.x, w1.y); c.lineTo(w2.x, w2.y); c.lineTo(w3.x, w3.y); c.lineTo(w4.x, w4.y); c.closePath(); c.fillStyle = light ? '#fff6c9' : '#e9f9ff'; c.fill(); c.clip()
    // Safe on the other side, you look back in.
    if (door.face) { const m = at(0.5, 0.38); c.translate(m.x, m.y + Math.abs(Math.sin(this.t * 7)) * -3); c.scale(a.f / 190, a.f / 190); drawSweet(c, this.o.sweet, { mood: 'happy', look: { x: 0, y: 0 }, t: this.t, up: 1 }) }
    c.restore(); c.strokeStyle = comic ? INK : '#2a9fd6'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(w1.x, w1.y); c.lineTo(w2.x, w2.y); c.lineTo(w3.x, w3.y); c.lineTo(w4.x, w4.y); c.closePath(); c.stroke()
    const knob = at(0.86, 0.3); ball(c, knob.x, knob.y, a.f * 0.035, a.f * 0.035, '#ffc83d')
    post(B)
    const t1 = this.p(A.x, A.y, H), t2 = this.p(B.x, B.y, H), w = t1.f * 0.15
    if (comic) line(c, w + 5, INK, () => { c.moveTo(t1.x, t1.y); c.lineTo(t2.x, t2.y) })
    line(c, w, '#22c493', () => { c.moveTo(t1.x, t1.y); c.lineTo(t2.x, t2.y) })
    if (side === 0 && n) { const m = this.p(ex, ey, H); c.save(); c.translate(m.x, m.y + 0.5); c.font = `${BOLD} ${t1.f * 0.13}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('OUT', 0, 0); c.restore() }
  }

  private actor(c: Ctx, b: Body, mood: Mood, isPi: boolean) {
    const q = this.tiles[clamp(Math.floor(b.y), 0, this.n - 1) * this.n + clamp(Math.floor(b.x), 0, this.n - 1)], p = this.p(b.x, b.y + (isPi ? 0.24 : 0.22), b.z + q.h * 0.4), o = isPi ? this.me : this.him, calm = this.o.calm
    const dx = o.x - b.x, dy = o.y - b.y, m = Math.hypot(dx, dy) || 1, scared = !isPi && (mood === 'terror' || mood === 'scared') && !calm
    const breathe = calm ? 0 : Math.sin(this.t * (isPi ? 3.4 : 2.8 + this.fear * 6) + (isPi ? 1 : 0)) * 0.022, sq = b.sq + breathe, z = (p.f / 100) * (isPi ? this.kit.pi * this.swell : this.kit.you) * 0.92 * b.size
    // Big Pi goes see-through while it rests in front of you.
    const hides = isPi && this.o.style === 'big' && !this.busy && this.state === 'play' && b.y > o.y + 0.5 && b.y < o.y + 1.7 && Math.abs(dx) < 0.8
    this.ghost += ((hides ? 0.5 : 1) - this.ghost) * (isPi ? 0.12 : 0)
    c.save(); if (isPi) c.globalAlpha = this.ghost
    c.translate(p.x + (scared ? Math.sin(this.t * 55) * this.fear * p.f * 0.012 : 0), p.y); c.rotate(b.rot); c.scale(z * (1 - sq * 0.72), z * (1 + sq))
    // Restless when left alone: Pi taps a foot.
    const idle = !calm && isPi && this.quiet > 3 && this.state === 'play' && !this.stuck ? Math.max(0, Math.sin(this.t * 9)) * 0.7 : 0
    const pose = { mood, look: { x: dx / m, y: dy / m, shut: this.blink < 0 && !calm }, t: calm ? 0 : this.t, kick: b.kick || idle, ink: this.kit.ink, up: b.up }
    const stars = isPi ? this.stuck && this.stuckFor < 1.7 : this.carried
    if (stars) drawStars(c, pose.t, isPi ? -96 : -74, 34, true, this.kit.ink * 0.6)
    if (isPi) drawPi(c, { ...pose, swing: b.swing }); else drawSweet(c, this.o.sweet, pose)
    if (stars) drawStars(c, pose.t, isPi ? -96 : -74, 34, false, this.kit.ink * 0.6)
    c.restore()
  }

  private drawBits(c: Ctx) {
    const comic = this.o.style === 'comic'
    for (const b of this.bits) {
      const p = this.p(b.x, b.y, b.z), k = b.t / b.life, r = b.r * p.f
      c.save(); c.translate(p.x, p.y); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1
      if (b.k === 'ring') { const q = p.f * b.r * (0.35 + out(k) * 0.9); c.globalAlpha = 1 - k; c.strokeStyle = b.col; c.lineWidth = p.f * 0.09 * (1 - k); c.beginPath(); c.ellipse(0, 0, q, q * Math.cos(this.kit.tilt), 0, 0, 7); c.stroke() }
      else if (b.k === 'puff') { c.globalAlpha *= 0.85; ball(c, 0, 0, r * (0.7 + k), r * (0.7 + k), b.col); if (comic) { c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke() } }
      else if (b.k === 'star') { c.rotate(b.a); star(c, r, b.col, comic ? 1.4 : 0) }
      else if (b.k === 'drop') ball(c, 0, 0, r * 0.7, r, b.col)
      else if (b.k === 'dash') { c.globalAlpha = 0.35 * (1 - k); ball(c, 0, 0, r * 1.4, r * 1.6, b.col) }
      else { c.rotate(b.a); if (b.k === 'paper') c.scale(1, Math.cos(b.a * 2)); c.fillStyle = b.col; c.fillRect(-r / 2, -r / 2, r, b.k === 'paper' ? r * 1.6 : r) }
      c.restore()
    }
  }

  // ---------- the comic's close-up ----------

  /** The strip on top: the same chase from the side, close enough to see their faces. */
  private band(c: Ctx, me: Mood, him: Mood) {
    const { W: w, strip: s, t } = this, h = this.bandH(), calm = this.o.calm, won = this.state === 'won', caught = this.state === 'caught' && this.him.mood === 'gotcha'
    const jump = this.shake * this.shake * 9
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = won ? '#8fe0ff' : this.stuck || s.wall > 0.5 ? '#7ff0c8' : this.fear > 0.6 ? '#ff7a9c' : '#b9a6ff'; c.fillRect(0, 0, w, h)
    c.translate(Math.sin(t * 90) * jump, Math.cos(t * 70) * jump)
    // Speed lines while they run; rays from the bump.
    if (s.speed > 0.05 && !calm) line(c, 3, '#ffffff', () => { for (let i = 0; i < 11; i++) { const y = ((i * 37) % 100) / 100 * h * 0.82, x = w - ((s.run * 90 + i * 83) % (w + 160)); c.moveTo(x, y); c.lineTo(x + 40 + (i % 4) * 26 * s.speed, y) } })
    const gap = clamp((s.gap - 1) / (this.n * 1.2), 0, 1), X = w * (0.74 + 0.1 * s.wall), P = s.gap < 1 ? X : w * (lerp(0.47, 0.17, gap) - (gap < 0.4 ? 0.12 * s.wall : 0))
    this.stripX ??= P; this.stripX += (P - this.stripX) * 0.16
    const px = this.stripX, u = (h / 100) * 0.84, y = h * 0.93
    if (s.burst > 0) { c.save(); c.translate(px + w * 0.1, h * 0.5); c.rotate(t * 0.6); c.fillStyle = '#ffffff'; c.globalAlpha = Math.min(1, s.burst * 1.4); for (let i = 0; i < 14; i++) { const a = (i * Math.PI) / 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.11) * w, Math.sin(a - 0.11) * w); c.lineTo(Math.cos(a + 0.11) * w, Math.sin(a + 0.11) * w); c.closePath(); c.fill() } c.restore() }
    c.fillStyle = '#ffe9f2'; c.fillRect(-20, h * 0.86, w + 40, h * 0.2); line(c, 3.5, INK, () => { c.moveTo(-20, h * 0.86); c.lineTo(w + 20, h * 0.86) })
    c.fillStyle = '#ff8fb8'; for (let i = 0; i < 8; i++) { const x = w + 20 - ((s.run * 60 + i * (w / 7)) % (w + 40)); c.fillRect(x, h * 0.92, 18, 4) }
    if (won) { // The door, with you behind its window.
      const x = w * 0.78, dw = h * 0.62; c.fillStyle = INK; c.beginPath(); c.roundRect(x - dw / 2 - 5, h * 0.06, dw + 10, h * 0.84, 12); c.fill(); c.fillStyle = '#6fd3ff'; c.beginPath(); c.roundRect(x - dw / 2, h * 0.1, dw, h * 0.78, 9); c.fill()
      c.save(); c.beginPath(); c.roundRect(x - dw * 0.38, h * 0.17, dw * 0.76, h * 0.42, 8); c.fillStyle = '#fff6c9'; c.fill(); c.clip(); c.translate(x, h * 0.66); c.scale(u * 0.72, u * 0.72); drawSweet(c, this.o.sweet, { mood: 'happy', look: { x: -1, y: 0 }, t, up: 1, ink: 3 }); c.restore()
      ball(c, x + dw * 0.36, h * 0.68, 5, 5, '#ffc83d')
    }
    const small = caught ? 0.7 : 1, hop = (b: Body) => -b.z * h * (caught ? 0.1 : 0.24), face = (x: number, b: Body, go: () => void) => { c.save(); c.translate(x, y + hop(b)); c.rotate(s.speed * 0.13 + b.rot * 0.4); c.scale(u * (1 - b.sq * 0.7) * small, u * (1 + b.sq) * small); go(); c.restore() }
    if (!won && !caught && !this.me.hide) face(X, this.me, () => drawSweet(c, this.o.sweet, { mood: me, look: { x: -1, y: 0, shut: this.blink < 0 }, t, kick: Math.sin(t * 26) * s.speed, ink: 3, up: this.me.up }))
    if (s.wall > 0 && !won) { // The stick that stopped Pi, bending.
      c.lineCap = 'butt'; const x = px + h * 0.5, q = Math.sin(t * 34) * s.burst * h * 0.12, top = h * (0.06 - (1 - s.wall) * 1.1), go = () => { c.moveTo(x, top); c.quadraticCurveTo(x + q * 2, top + h * 0.42, x, top + h * 0.84) }
      line(c, h * 0.13 + 7, INK, go); line(c, h * 0.13, '#ff5c7a', go); const near = (k: number) => ({ x: x + q * 4 * k * (1 - k), y: top + h * 0.84 * k }), hw = h * 0.05; line(c, 5, '#fff', () => { for (let i = 0; i < 9; i++) { const m = near((i + 0.6) / 9.4); c.moveTo(m.x - hw, m.y + 5); c.lineTo(m.x + hw, m.y - 5) } })
    }
    if (!this.him.hide) face(won ? px + (w * 0.56 - px) * s.door : px + (this.him.mood === 'splat' ? h * 0.12 : 0), this.him, () => {
      if (this.him.mood === 'splat') c.scale(0.72, 1.28)
      const dizzy = this.stuck && this.stuckFor < 1.7
      if (dizzy) drawStars(c, t, -98, 34, true, 2)
      drawPi(c, { mood: him, look: { x: 1, y: 0, shut: this.blink < 0 }, t, kick: this.him.kick || Math.sin(t * 24) * s.speed, ink: 3, up: this.him.up, swing: this.him.swing })
      if (caught) { c.save(); c.translate(0, -100); c.scale(0.7, 0.7); drawSweet(c, this.o.sweet, { mood: 'dizzy', look: { x: 0, y: 0 }, t, ink: 3 }); c.restore() }
      if (dizzy) drawStars(c, t, -98, 34, false, 2)
    })
    c.restore(); line(c, 5, INK, () => { c.moveTo(0, h); c.lineTo(w, h) })
  }
  private stripX: number | undefined
}
