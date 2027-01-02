import { ball, drawPi, line, type Ctx, type Look, type Mood } from './chaserArt'
import { box, drawKey, drawPrize, INK, swingDoor, TAU, text, tick, wheelArt, type Pt3 } from './keysArt'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import type { Show } from './show/stage'
import { PALETTE } from './ui'

/**
 * Keys on a stage: a hall with a round door at its end. The locks are on the
 * door, each with a bolt and a torch. Open them all and the door swings away
 * from you, and you walk through, past what was inside, up to the next one.
 *
 * It decides nothing. The page asks src/lib/keys.ts and this stages the
 * answer: `open` is right the moment a move is made, and a new move puts
 * whatever still plays at its end, so nobody waits. It is never told the
 * keys' numbers, only a sum once the player has tried it.
 *
 * Everything is real perspective from an eye that leans about. The lean turns
 * round the door's face, so however far it goes the locks never move under a
 * finger: only what stands in front of the door or behind it slides.
 */
export const W = 360, H = 300
/** Seconds from the last pair's tap until the door starts to open, and until you stand in front of the next one. */
export const OPENS = 0.8, ARRIVES = 2.25

export type Tell = { k: 'in' | 'turn' | 'bend' | 'jam' | 'spit' | 'bar' | 'lift' | 'spin' | 'back' | 'slam' | 'shut' | 'swing' | 'step' | 'bump' | 'done' } | { /** Only the 3D station has these. */ k: 'gauge' | 'jet' | 'dribble' | 'tease' } | { k: 'bolt'; n: number } | { k: 'light'; full: boolean }
type P = { x: number; y: number }
type Hole = P & { /** Which way the key points (0 is to the right). */ a: number }
interface Held { i: number; lock: number; side: 0 | 1; from: P; fly: number; inn: number; turn: number; bend: number; jig: number; gone: number; spit: boolean }

export interface Options {
  locks: readonly number[]; tell?: (e: Tell) => void
  /** The number on the sign, or 0 for no sign. */
  room?: number
  /** What is in the next room (see PRIZES). */
  prize?: number
  dark?: boolean; calm?: boolean
  /** Makes a canvas. Without one (in a test) nothing can be drawn. */
  make?: (w: number, h: number) => HTMLCanvasElement
}

/** Where the locks sit round the wheel, and which way each one's bolt points, by how many there are. */
const RING: Record<number, readonly (readonly [number, number])[]> = { 2: [[0, -58], [0, 58]], 3: [[-55, -44], [55, -44], [0, 60]], 4: [[-54, -49], [54, -49], [-54, 49], [54, 49]] }
export const BOLTS: Record<number, readonly number[]> = { 2: [-90, 90], 3: [-140, -40, 90], 4: [-140, -40, 140, 40] }
/** The door's middle and radius, and how far it is to the next one. */
export const MID = { x: 180, y: 142 }, R = 100, NEXT = 640
/** How far the eye is from the door, and the hall round it: half its width, its ceiling and its floor. */
export const D = 460, HW = 138, TOP = -126, FLOOR = 122
/** How far the eye can lean, each way. */
const LEAN = { x: 58, y: 26 }
const mix = (a: string, b: string, k: number) => { const n = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16); return `rgb(${[1, 3, 5].map(i => Math.round(lerp(n(a, i), n(b, i), k))).join(' ')})` }
/** The hall's colours by torchlight: with none lit and with all. */
const HALL = {
  light: { wall: ['#d3aa80', '#fff0d2'], side: ['#b98d68', '#ffe0b0'], floor: ['#a97a55', '#f0c48c'], tile: ['#946848', '#dfab70'], arch: ['#dfb88d', '#fff8e6'], dark: ['#8d6245', '#c99258'], rug: ['#b53d60', '#ef6388'] },
  dark: { wall: ['#3d2d3f', '#7d6072'], side: ['#33253a', '#6d5266'], floor: ['#2b1e30', '#5c4256'], tile: ['#241829', '#4d374a'], arch: ['#4a384c', '#94748a'], dark: ['#1f1524', '#402c3e'], rug: ['#8c2c4c', '#d64f78'] },
} as const
const eye: Eye = { cos: 1, p: (x, y, z = 0) => ({ x: x * 34, y: (y - z) * 34, f: 34 }) }
/** Goes a little too far and comes back. */
const back = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2

export class KeysShow implements Show {
  readonly locks: readonly number[]
  /** Which locks are open: always what the rules last said. */
  open: boolean[]
  /** How far each bolt is pulled back: 0 shut, 1 open. */
  pull: number[]
  held: Held[] = []
  /** The chosen lock, or -1. */
  sel = -1
  /** The bar across a vault that can't be opened any more: 0 away, 1 down. */
  bar = 0
  /** The door: 0 shut, 1 wide open. */
  door = 0
  /** How far you've walked to the next door: 0 to 1. */
  walk = 0
  mood: Mood = 'ok'
  look: Look = { x: 0.3, y: 0.5 }
  /** Where the phone is tilted to, -1 to 1 each way, or null when it isn't followed. */
  tilt: { x: number; y: number } | null = null
  /** Where the eye is, off the middle of the door. */
  readonly lean = { x: 0, y: 0 }
  protected clock = new Clock()
  protected bits = new Bits(Math.random)
  protected drop: number[]
  protected trouble: readonly number[] = []
  protected label: { lock: number; s: string } | null = null
  protected wheel = 0
  protected hop = 0
  protected leap = 0
  protected ending = false
  /** Two keys are being tried, and nobody has moved on yet. */
  protected staging = false
  protected dirty = true
  dark: boolean
  private pic: HTMLCanvasElement | null = null
  protected readonly o: Options

  constructor(o: Options) {
    this.o = o; this.locks = o.locks; this.dark = !!o.dark; this.clock.calm = this.bits.calm = !!o.calm
    this.open = o.locks.map(() => false); this.pull = o.locks.map(() => 0); this.drop = o.locks.map(() => +!!o.calm)
    if (!o.calm) o.locks.forEach((_, l) => this.clock.act(0.1 + l * 0.09, 0.3, k => { this.drop[l] = back(k) }))
  }
  protected get calm() { return this.clock.calm }
  get busy() { return this.clock.busy }
  get resting() { return this.calm && !this.dirty && !this.clock.busy && !this.bits.busy }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.clock.calm = this.bits.calm = calm; this.dirty = true }
  /** Start with some locks open already (How to play). */
  sync(shut: readonly number[]) { this.open = this.locks.map((_, l) => !shut.includes(l)); this.settle() }

  /** Back to the start, in front of the same door, with only these locks shut. */
  restart(shut: readonly number[]) { this.door = this.walk = this.wheel = this.leap = 0; this.ending = false; this.trouble = []; this.bits.clear(); this.sync(shut) }

  static spot(n: number, l: number) { const [x, y] = RING[n][l]; return { x: MID.x + x, y: MID.y + y, w: 58, h: 50 } }
  /** Where each lock's button goes over the picture. */
  static spots(n: number) {
    return Array.from({ length: n }, (_, l) => { const s = KeysShow.spot(n, l); return { left: `${((s.x - s.w / 2) / W) * 100}%`, top: `${((s.y - s.h / 2) / H) * 100}%`, width: `${(s.w / W) * 100}%`, height: `${(s.h / H) * 100}%` } })
  }
  protected spot(l: number) { return KeysShow.spot(this.locks.length, l) }
  private hole(l: number, side: 0 | 1): Hole { const s = this.spot(l); return { x: s.x + (side ? 27 : -27), y: s.y, a: side ? Math.PI : 0 } }
  protected say(e: Tell) { this.o.tell?.(e) }
  protected spray(x: number, y: number, n: number, k: 'chip' | 'puff' | 'star' | 'paper', cols: readonly string[], speed: number, r: number, life = 0.6) { this.bits.spray(k, n, x / 34, H / 34, (H - y) / 34, speed, cols, r, life) }

  /** Whatever still plays jumps to its end. */
  protected settle() {
    this.clock.clear(); this.staging = false; this.held = []; this.label = null; this.mood = 'ok'; this.dirty = true
    this.pull = this.open.map(Number); this.drop = this.drop.map(() => 1); this.bar = 0
  }
  select(l: number) { this.sel = l; this.dirty = true; if (l >= 0) this.look = { x: clamp((this.spot(l).x - 48) / 170, -1, 1), y: -0.4 } }
  /** The keys picked so far. The first waits at its keyhole, picture side up. */
  pick(picks: readonly number[], from: (i: number) => P) {
    // The first goes to the outer keyhole, where it waits without covering the next lock's number.
    const outer = this.sel >= 0 && this.spot(this.sel).x > MID.x ? 1 : 0
    if (this.staging) { if (!picks.length) return; this.settle() }
    this.dirty = true; this.held = this.held.filter(h => picks.includes(h.i))
    for (const i of picks) {
      if (this.held.some(h => h.i === i)) continue
      const h: Held = { i, lock: this.sel, side: this.held.some(x => x.side === outer) ? (outer ? 0 : 1) : outer, from: from(i), fly: +this.calm, inn: 0, turn: 0, bend: 0, jig: 0, gone: 0, spit: false }
      this.held.push(h); if (!this.calm) this.clock.act(0, 0.17, k => { h.fly = out(k) })
    }
  }
  /** The two held keys open this lock. `worn` have no uses left, `left` locks are still shut, and `stars` is what the whole vault earned. */
  good(lock: number, worn: readonly number[], left: number, stars = 0) {
    const c = this.clock, hs = this.held, bent = hs.some(h => worn.includes(h.i)), go = bent ? 0.86 : 0.7
    this.staging = true; this.open[lock] = true; this.mood = 'happy'
    c.act(0.17, 0.12, k => { for (const h of hs) h.inn = ease(k) }, () => this.say({ k: 'in' }))
    c.act(0.32, 0.2, k => { for (const h of hs) h.turn = this.calm ? 0 : ease(k) * Math.PI }, () => this.say({ k: 'turn' }))
    c.at(0.52, () => { this.say({ k: 'bolt', n: this.locks.length - left }); c.freeze(0.06); c.jolt(0.5); const s = this.spot(lock); this.spray(s.x, s.y, 8, 'star', ['#ffc83d', '#fff', '#22c493'], 3.4, 0.2) })
    c.act(0.52, 0.2, k => { this.pull[lock] = this.calm ? 1 : back(k) })
    if (bent) c.act(0.68, 0.14, k => { for (const h of hs) if (worn.includes(h.i)) h.bend = ease(k) }, () => this.say({ k: 'bend' }))
    c.act(go, 0.3, k => { for (const h of hs) { h.inn = 1 - out(Math.min(1, k * 3)); h.gone = k } })
    c.at(go + 0.31, () => { this.held = []; this.staging = false; if (!this.ending && !this.bar) this.mood = 'ok' })
    if (left === 0) this.opening(stars)
  }
  /** The two held keys don't open it: they add up to `sum`. `last` was the last heart. */
  bad(lock: number, sum: number, last = false) {
    const c = this.clock, hs = this.held, gap = Math.abs(sum - this.locks[lock])
    this.staging = true
    c.act(0.17, 0.09, k => { for (const h of hs) h.inn = k * 0.6 })
    c.at(0.26, () => { this.say({ k: 'jam' }); this.mood = 'shock'; this.label = { lock, s: `${sum} is ${sum > this.locks[lock] ? 'too high' : 'too low'}` }; c.jolt(0.35) })
    c.act(0.26, 0.3, k => { for (const h of hs) h.jig = this.calm ? 0 : Math.sin(k * 34) * (1 - k * 0.4) })
    // One out: the bolt nearly goes. The sum says the same, so it gives nothing away.
    if (gap === 1 && !this.calm) c.act(0.26, 0.3, k => { this.pull[lock] = k < 1 ? 0.3 * Math.sin(k * Math.PI) : 0 })
    c.at(0.58, () => { this.say({ k: 'spit' }); for (const h of hs) { h.spit = true; const s = this.hole(lock, h.side); this.spray(s.x, s.y, 4, 'puff', ['#ffffffcc'], 1.6, 0.2, 0.4) } })
    c.act(0.58, 0.45, k => { for (const h of hs) { h.jig = 0; h.inn = 0; h.gone = k } })
    c.at(1.04, () => { this.held = []; this.mood = 'ok'; if (last) this.lose() }); c.at(1.7, () => { this.label = null; this.staging = false })
  }
  /** After `good`: the locks left can't all be opened any more, and these show why. */
  stuck(trouble: readonly number[]) {
    const c = this.clock
    c.act(0.85, 0.22, k => { this.bar = this.calm ? 1 : k * k }, () => { this.mood = 'shock'; this.trouble = trouble })
    c.at(1.07, () => { this.say({ k: 'bar' }); c.freeze(0.08); c.jolt(1); this.mood = 'scared'; for (const x of [58, 302]) this.spray(x, 142, 6, 'chip', ['#ffc83d', '#8a7f9e'], 3, 0.16) })
  }
  /** The last lock is shut again and the bar comes off. */
  takeBack(lock: number) {
    this.open[lock] = false; const was = this.bar; this.settle(); this.trouble = []; this.bar = was; this.pull[lock] = 1; this.say({ k: 'lift' })
    this.clock.act(0, 0.25, k => { this.bar = was * (1 - ease(k)); this.pull[lock] = 1 - ease(k) }); this.clock.at(0.25, () => this.say({ k: 'slam' }))
  }
  /** The wheel spins the other way and everything bolts shut. */
  protected lose() {
    const c = this.clock, from = [...this.pull], w = this.wheel
    this.open = this.open.map(() => false); this.label = null; this.sel = -1; this.mood = 'scared'; this.say({ k: 'back' })
    c.act(0, 0.6, k => { this.wheel = w - ease(k) * 9 })
    from.forEach((p, l) => {
      const at = 0.35 + l * 0.09
      c.act(at, 0.08, k => { this.pull[l] = p * (1 - k) - 0.25 * Math.sin(k * Math.PI) }); c.at(at + 0.08, () => { this.pull[l] = 0; this.say({ k: 'slam' }); c.jolt(0.5) })
    })
    c.at(0.5 + from.length * 0.09, () => { this.say({ k: 'shut' }); c.jolt(1.1); this.mood = 'dizzy'; this.spray(180, 280, 10, 'puff', ['#ffffffaa'], 2.4, 0.4, 0.7) })
  }
  /** The wheel spins, the door swings away from you, and you walk through to the next. */
  protected opening(stars: number) {
    const c = this.clock, w = this.wheel, at = OPENS, full = stars === 3
    this.ending = true
    c.at(at, () => { this.say({ k: 'spin' }); this.sel = -1 }); c.act(at, 0.3, k => { this.wheel = w + k * k * 9 })
    c.at(at + 0.3, () => { this.pic = this.picture(); this.say({ k: 'swing' }); c.freeze(0.05); c.jolt(0.6) })
    c.act(at + 0.3, 0.4, k => { this.door = out(k) })
    c.at(at + 0.4, () => this.say({ k: 'light', full }))
    c.act(at + 0.5, 0.95, k => { this.walk = this.calm ? Math.floor(k) : ease(k) })
    if (!this.calm) for (const s of [0.6, 0.85, 1.1, 1.35]) c.at(at + s, () => this.say({ k: 'step' }))
    // Full marks: what's inside jumps for you, with paper flying.
    if (full) {
      if (!this.calm) c.act(at + 0.6, 0.6, k => { this.leap = Math.abs(Math.sin(k * TAU)) * 26 })
      c.at(at + 0.75, () => { this.spray(180, 190, 30, 'paper', ['#ffc83d', '#ff8fb8', '#6fd3ff', '#b8f28c'], 6, 0.24, 1.3); this.bits.shout('CLEAN!', MID.x / 34, 4.4, 0, 40, '#ffc83d', 1.1) })
    } else c.at(at + 0.9, () => this.spray(245, 180, 8, 'star', ['#ffc83d', '#fff'], 4, 0.22, 0.7))
    c.at(ARRIVES, () => this.say({ k: 'done' }))
  }
  /** A tap once it opens goes straight to the next door. */
  skip() { if (this.ending) this.clock.hurry = true }
  /** An open lock or a worn-out key: nothing turns. */
  bump() { this.clock.jolt(0.2); this.say({ k: 'bump' }) }

  update(dt: number) {
    if (this.clock.busy) this.dirty = true
    const d = this.clock.tick(this.clock.hurry ? dt * 3 : dt)
    if (!this.clock.busy) this.clock.hurry = false
    this.bits.update(d); this.hop = this.mood === 'happy' && !this.calm ? Math.abs(Math.sin(this.clock.t * 9)) * 12 : this.hop * 0.8
    const t = this.clock.t, s = this.sel >= 0 ? this.spot(this.sel) : MID, still = 1 - this.walk
    this.look.shut = !this.calm && t % 3.7 < 0.12
    // Lean with the phone, or else drift, a little towards the lock you chose.
    const to = this.calm ? { x: 0, y: 0 } : this.tilt ? { x: clamp(this.tilt.x, -1, 1) * LEAN.x, y: clamp(this.tilt.y, -1, 1) * LEAN.y } : { x: Math.sin(t * 0.7) * 24 + (s.x - MID.x) * 0.35, y: Math.sin(t * 0.47) * 8 + (s.y - MID.y) * 0.12 }
    const k = this.calm ? 1 : Math.min(1, dt * 4)
    this.lean.x = lerp(this.lean.x, to.x, k) * still; this.lean.y = lerp(this.lean.y, to.y, k) * still
  }

  // ---------- drawing ----------
  draw(c: Ctx, w: number) {
    this.dirty = false
    c.save(); c.scale(w / W, w / W); c.clearRect(0, 0, W, H)
    const s = this.clock.shake * 5, t = this.clock.t
    c.save(); if (s > 0.05) c.translate(Math.sin(t * 71) * s, Math.cos(t * 59) * s)
    this.scene(c); this.bits.draw(c, eye); c.restore()
    if (this.label) {
      const { lock, s: say } = this.label, p = this.spot(lock), lw = say.length * 8.6 + 18, x = clamp(p.x, lw / 2 + 4, W - lw / 2 - 4), y = p.y - p.h / 2 - 17
      box(c, x - lw / 2, y - 12, lw, 28, 13, '#a82a40'); box(c, x - lw / 2, y - 13, lw, 26, 13, '#d64545'); text(c, say, x, y, 16, '#fff')
    }
    this.bits.drawWords(c, eye, W, H); c.restore()
  }
  /** Still when the player asked for less motion: flames don't flicker. */
  private get t() { return this.calm ? 1 : this.clock.t }

  private keys(c: Ctx, lock: number) {
    for (const h of this.held) {
      if (h.lock !== lock) continue
      const o = this.hole(lock, h.side), wait = 15 * (1 - h.inn) - 18 * h.inn, d = h.side ? 1 : -1, far = +!this.calm
      // From your hand to the door, so big and then small, and back in your face when it doesn't fit.
      let size = 1 + (1 - h.fly) * 1.8 * far
      let x = lerp(h.from.x, o.x + d * wait, h.fly), y = lerp(h.from.y, o.y, h.fly) - Math.sin(h.fly * Math.PI) * 26, a = o.a + (1 - h.fly) * 1.2
      if (h.gone > 0) { const g = h.gone; if (h.spit) { x += d * g * 60; y += -90 * g + 330 * g * g; a += d * g * 7; size += far * g * g * 3.4 } else { y += 260 * g * g; x += d * 16 * g } }
      c.save(); c.translate(x, y); c.rotate(a + h.jig * 0.16); c.scale(size, size)
      // A key put in from the right points left: mirrored, so its teeth hang down too.
      if (h.side) { c.scale(1, -1); drawKey(c, h.i, h.turn, h.bend, -a) } else drawKey(c, h.i, h.turn, h.bend, a)
      c.restore()
    }
  }
  /** How far something standing `z` off the door slides as the eye leans. */
  private off(z: number) { const k = 1 - D / (D - z); return { x: this.lean.x * k, y: this.lean.y * k } }
  /** A lock: its number, and a keyhole on each side. */
  private plate(c: Ctx, l: number, x: number, y: number) {
    const on = this.open[l] && this.pull[l] > 0.3, bad = this.trouble.includes(l) || this.label?.lock === l
    const [face, side, ink] = on ? PALETTE.mint : bad ? ['#d64545', '#a82a40', '#fff'] : l === this.sel && !this.bar ? PALETTE.sun : ['#fffaf0', '#cfc3dd', INK]
    // A new door's locks come from in front of it and land.
    const d = this.drop[l] ?? 1, k = (l === this.sel && !on ? 0.97 : 0.9) * (1 + (1 - d) * 1.8)
    if (d <= 0) return
    c.save(); c.globalAlpha = clamp(d * 2, 0, 1); c.translate(x, y); c.scale(k, k)
    ball(c, 3, 10, 33, 23, 'rgb(50 20 10 / .25)')
    for (const q of [-1, 1]) { ball(c, q * 27, 2, 8, 10, side); ball(c, q * 28, 1, 4, 5.5, INK) }
    const o = this.off(16); box(c, -28, -19, 56, 45, 13, side); box(c, -28 + o.x, -22 + o.y, 56, 43, 13, face); c.translate(o.x, o.y)
    if (on) tick(c, 0, -1, 20, ink); else text(c, String(this.locks[l]), 0, 0, 29, ink)
    c.restore()
  }
  /** The door's face, with its middle at (0, 0). The next door has no locks yet. */
  private face(c: Ctx, next = false) {
    ball(c, 0, 0, R, R, '#7a3f1c'); c.save(); c.beginPath(); c.arc(0, 0, R - 5, 0, TAU); c.clip()
    for (let i = -4; i < 4; i++) box(c, i * 26 + 1, -R, 24, R * 2, 3, i % 2 ? '#d98a4c' : '#cc7c3f')
    c.restore(); c.strokeStyle = '#6d5a86'; c.lineWidth = 11; c.beginPath(); c.arc(0, 0, R - 9, 0, TAU); c.stroke()
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; ball(c, Math.cos(a) * (R - 9), Math.sin(a) * (R - 9), 3, 3, '#cdbde6') }
    if (!next) BOLTS[this.locks.length].forEach((d, l) => { const k = this.pull[l], x = R - 22 - k * 22; c.save(); c.rotate((d * Math.PI) / 180); box(c, x, -8, 38, 18, 5, '#8a6200'); box(c, x, -10, 38, 16, 5, this.open[l] && k > 0.5 ? '#7fe3bf' : '#ffd766'); c.restore() })
    const turn = next ? 0 : this.wheel
    ball(c, 4, 9, 30, 28, 'rgb(50 20 10 / .22)'); ball(c, 0, 0, 14, 14, '#57468a')
    for (const z of next ? [0] : [10, 24, 38]) { const o = this.off(z); c.save(); c.translate(o.x, o.y); if (z < 38 && !next) { ball(c, 0, 0, 9, 9, z === 10 ? '#6d5a86' : '#8b7bc0') } else wheelArt(c, 22, turn, '#ffc83d', '#b97f00'); c.restore() }
    if (!next) this.locks.forEach((_, l) => { const [x, y] = RING[this.locks.length][l]; this.plate(c, l, x, y) })
  }
  private picture() {
    const cv = this.o.make?.(R * 5, R * 5), c = cv?.getContext('2d')
    if (!cv || !c) return null
    c.scale(2.5, 2.5); c.translate(R, R); this.face(c); return cv
  }
  /** One room, whose far wall is at `z`: tiles, sides and arches up to `near`, then the wall with its round doorway. `lit` is how many of its torches burn, 0 to 1. */
  private hall(c: Ctx, cam: Pt3, z: number, here: boolean, near: number, lit: number) {
    const set = HALL[this.dark ? 'dark' : 'light'], n = this.locks.length, t = this.t
    // Darker the farther from the torches, which hang by the door.
    const at = (k: keyof typeof set, from = z) => mix(set[k][0], set[k][1], clamp((0.35 + lit * 0.65) * (1 - (from - z) / 620), 0, 1))
    const quad = (pts: readonly (readonly [number, number, number])[], fill: string) => { c.fillStyle = c.strokeStyle = fill; c.lineWidth = 0.7; c.beginPath(); pts.forEach((v, i) => { const p = cam(...v); c[i ? 'lineTo' : 'moveTo'](p.x, p.y) }); c.closePath(); c.fill(); c.stroke() }
    const S = 46, W6 = (HW * 2) / 6
    for (let a = z, row = 0; a < near; a += S, row++) {
      const b = Math.min(near, a + S)
      quad([[-HW, FLOOR, a], [HW, FLOOR, a], [HW, FLOOR, b], [-HW, FLOOR, b]], at('floor', a)); quad([[-HW, TOP, a], [HW, TOP, a], [HW, TOP, b], [-HW, TOP, b]], at('dark', a))
      for (let i = row % 2; i < 6; i += 2) quad([[-HW + i * W6, FLOOR, a], [-HW + (i + 1) * W6, FLOOR, a], [-HW + (i + 1) * W6, FLOOR, b], [-HW + i * W6, FLOOR, b]], at('tile', a))
      quad([[-44, FLOOR, a], [44, FLOOR, a], [44, FLOOR, b], [-44, FLOOR, b]], at('rug', a))
      for (const d of [-1, 1]) {
        quad([[d * HW, TOP, a], [d * HW, FLOOR, a], [d * HW, FLOOR, b], [d * HW, TOP, b]], at('side', a))
        // Blocks in the walls, every other one a shade off.
        for (let i = row % 2; i < 5; i += 2) { const y = TOP + (i * (FLOOR - TOP)) / 5, h = (FLOOR - TOP) / 5; quad([[d * HW, y + 2, a + 2], [d * HW, y + h - 2, a + 2], [d * HW, y + h - 2, Math.max(a + 2, b - 2)], [d * HW, y + 2, Math.max(a + 2, b - 2)]], at('wall', a + 90)) }
      }
    }
    const o = cam(0, 0, z), r = R * o.f
    if (o.f > 0 && o.f <= 12) {
      const p = cam(-HW, TOP, z), q = cam(HW, FLOOR, z)
      c.beginPath(); c.rect(p.x, p.y, q.x - p.x, q.y - p.y); c.arc(o.x, o.y, r, 0, TAU, true); c.fillStyle = at('wall'); c.fill('evenodd')
      // The doorway's stone ring stands off the wall, so leaning shows the inside of it.
      const ring = (off: number, w: number, col: string) => { const q = cam(0, 0, z + off); if (q.f <= 0) return; c.strokeStyle = col; c.lineWidth = w * q.f; c.beginPath(); c.arc(q.x, q.y, (R + 8) * q.f, 0, TAU); c.stroke() }
      for (let i = 0; i < 6; i++) ring(i * 5, 17, at('dark'))
      ring(30, 17, at('arch')); ring(30, 4, at('side'))
      // Where the floor meets the wall.
      const s = cam(-HW, FLOOR - 7, z); c.fillStyle = at('dark'); c.fillRect(s.x, s.y, q.x - s.x, q.y - s.y)
    }
    // Arches, from the door towards you.
    for (let a = z + 150, i = 18; a < near; a += 150) {
      const b = Math.min(near, a + 26), y = TOP + i
      for (const d of [-1, 1]) { const x = d * (HW - i); quad([[x, TOP, a], [x, FLOOR, a], [x, FLOOR, b], [x, TOP, b]], at('dark', a)); quad([[x, TOP, b], [x, FLOOR, b], [d * HW, FLOOR, b], [d * HW, TOP, b]], at('arch', a)) }
      quad([[-HW, y, a], [HW, y, a], [HW, y, b], [-HW, y, b]], at('dark', a)); quad([[-HW, TOP, b], [HW, TOP, b], [HW, y, b], [-HW, y, b]], at('arch', a))
    }
    // A torch for each lock, out from the side walls: it lights when that lock opens.
    this.locks.forEach((_, l) => {
      const d = l % 2 ? 1 : -1, y = n > 2 && l > 1 ? 52 : -44, s = cam(d * (HW - 15), y, z + 40), w = cam(d * HW, y + 14, z + 40)
      if (s.f <= 0) return
      line(c, 6 * s.f, '#57468a', () => { c.moveTo(w.x, w.y); c.lineTo(s.x, s.y + 12 * s.f) })
      c.save(); c.translate(s.x, s.y); c.scale(s.f, s.f)
      if (here && this.pull[l] > 0.5) { const g = c.createRadialGradient(0, -12, 4, 0, -12, 58); g.addColorStop(0, 'rgb(255 214 92 / .6)'); g.addColorStop(1, 'rgb(255 214 92 / 0)'); c.fillStyle = g; c.fillRect(-58, -70, 116, 116); ball(c, Math.sin(t * 11 + l), -15, 9, 16 + Math.sin(t * 17 + l) * 2, '#ff8a3d'); ball(c, 0, -11, 5, 9, '#ffe88a') }
      box(c, -5, -4, 10, 26, 4, '#8a4a22'); box(c, -9, -6, 18, 8, 3, '#6d5a86'); c.restore()
    })
  }
  private scene(c: Ctx) {
    const go = this.walk * NEXT, walking = this.walk > 0 && this.walk < 1, bob = walking ? Math.sin(this.walk * 26) * 5 : 0, near = D - go - 40, e = this.lean, lit = this.pull.reduce((a, p) => a + clamp(p, 0, 1), 0) / this.locks.length
    const cam: Pt3 = (x, y, z) => { const d = D - go - z, f = d > 25 ? D / d : -1, k = f < 0 ? 18 : f; return { x: MID.x + e.x + (x - e.x) * k, y: MID.y + bob + e.y + (y - e.y) * k, f } }
    c.fillStyle = this.dark ? '#3a2b3f' : '#d9aa74'; c.fillRect(-9, -9, W + 18, H + 18)
    const o = cam(0, 0, 0), r = R * Math.min(o.f, 8)
    if (this.door > 0) {
      c.save(); if (o.f > 0 && o.f < 6) { c.beginPath(); c.arc(o.x, o.y, r, 0, TAU); c.clip() }
      this.hall(c, cam, -NEXT, false, Math.min(-1, near), 0.3 * this.door * (1 - this.walk))
      const far = cam(0, 0, -NEXT); c.save(); c.translate(far.x, far.y); c.scale(far.f, far.f); this.face(c, true); c.restore()
      const g = cam(86, FLOOR, -270)
      if (g.f > 0) { c.save(); c.translate(g.x, g.y); c.scale(g.f, g.f); ball(c, 0, 3, 56, 10, 'rgb(40 20 60 / .25)'); box(c, -46, -20, 92, 24, 4, '#8d79ad'); box(c, -46, -20, 20, 24, 4, '#a593c4'); ball(c, 0, -21, 46, 11, '#a593c4'); ball(c, 0, -24, 46, 11, '#ddd0f0'); c.translate(0, -22 - this.leap); drawPrize(c, this.o.prize ?? 0, this.t); c.restore() }
      c.restore()
      if (r > 0) { c.globalAlpha = 0.35 * this.door * (1 - this.walk); ball(c, o.x, o.y, r, r, '#fff3b0'); c.globalAlpha = 1 }
    }
    if (o.f > 0) this.hall(c, cam, 0, true, near, lit)
    if (this.door > 0) { if (this.pic && o.f > 0 && o.f < 6) swingDoor(c, cam, { x: e.x, y: e.y, z: D - go }, R, 22, -this.door * 1.7, this.pic, this.pic, '#8a6fb0', '#6d5a86') }
    else {
      c.save(); c.translate(MID.x, MID.y); ball(c, 0, 5, R, R, '#5c2c10'); this.face(c); c.restore()
      for (const l of new Set(this.held.map(h => h.lock))) { this.keys(c, l); const s = this.spot(l); this.plate(c, l, s.x, s.y) }
      if (this.bar > 0) {
        const y = lerp(-40, MID.y, this.bar), o = this.off(46)
        if (this.bar > 0.9) box(c, 84, y + 10, 192, 16, 6, 'rgb(50 20 10 / .3)')
        for (const x of [58, 302]) { box(c, x - 12, 122, 24, 46, 5, '#57468a'); box(c, x - 12, 120, 24, 44, 5, '#8b7bc0') }
        c.save(); c.translate(o.x, o.y); box(c, 40, y - 7, 280, 26, 5, '#5c2c10'); box(c, 40, y - 17, 280, 12, 5, '#c98148'); box(c, 40, y - 12, 280, 26, 5, '#a9602c'); line(c, 2, '#7a3f1c', () => { c.moveTo(56, y - 3); c.lineTo(300, y - 5); c.moveTo(70, y + 6); c.lineTo(280, y + 5) }); c.restore()
      }
    }
    const room = (this.o.room ?? 0) + +(this.walk === 1)
    if (this.o.room) { box(c, 132, 5, 96, 25, 8, '#5c2c10'); box(c, 132, 3, 96, 24, 8, '#9a5526'); text(c, `Room ${room}`, 180, 15, 15, '#fff') }
    // Dust in the torchlight, near and far, which is what makes the air look deep.
    if (!this.calm) for (let i = 0; i < 16; i++) { const p = cam(((i * 67) % 260) - 130, 110 - ((this.clock.t * (7 + (i % 4) * 3) + i * 41) % 220), ((i * 97) % 300) - go); if (p.f > 0) { c.globalAlpha = 0.25 + lit * 0.4; ball(c, p.x, p.y, 1.1 * p.f, 1.1 * p.f, '#fff6d0') } }
    c.globalAlpha = 1
    // Pi walks beside you, a step ahead.
    const me = cam(-92, FLOOR - 1, 86 - go), z = 0.5 * me.f
    c.save(); c.translate(me.x, me.y - bob - (walking ? Math.abs(Math.sin(this.walk * 20)) * 9 : 0)); ball(c, 0, 0, 26 * z, 6 * z, 'rgb(40 20 60 / .28)'); c.translate(0, -this.hop); c.scale(z, z)
    drawPi(c, { mood: this.mood, look: this.look, t: this.t, up: this.mood === 'happy' ? 1 : 0 }); c.restore()
  }
}
