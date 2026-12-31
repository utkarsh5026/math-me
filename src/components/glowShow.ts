import { ball, line, star, type Ctx } from './chaserArt'
import { drawFace, drawFrame, drawLife, drawMoon, drawMoth, drawPet, drawRoom, EDGE, paintPool, paintShip, paintWall, paintWide, PIPE, SIZE, WIDE, type Figure, type Place } from './glowArt'
import { Bits } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { reach } from '../lib/glow'
import { seeded } from '../lib/rng'

/**
 * Glow's board: a wall of bedroom windows at dusk, and at the end the place it
 * is part of. It draws what the page says and decides nothing: the page asks
 * the rules (src/lib/glow.ts) and hands over the next board.
 *
 * Darker isn't closer in this game (about 4 in 10 of the best taps wake more
 * lights than they put to sleep), so the show never rewards the dark. It is
 * never told par, a best tap, or whether a board can be cleared. The only
 * counts it reacts to are one awake and none awake, which anyone can see. And
 * as a lamp's warm pool closes, moonlight comes up in the same spot, so the
 * wall turns from warm to cool and darkens only about half as much.
 */
export type Tell = 'click' | 'stir' | 'place' | 'shush'
export interface Options {
  place: Place; n: number; board: readonly number[]
  /** Reduced motion. */ calm?: boolean
  /** No entrance. */ quick?: boolean
  make?: (w: number, h: number) => HTMLCanvasElement
  tell?: (e: Tell) => void
}
/** How the board ended: the lights that counted (their notes sound again), and whether it was full marks. */
export interface End { counted: readonly number[]; full: boolean
  /** When the good-job wave gets to each step from the top-left corner, and when it is over, in ms. */ wave: (step: number) => number; rest: number
  /** Pull back to show the place. How to play leaves that for the game. */ reveal?: boolean }

/** Seconds until a spark reaches the neighbours, and until the faces say good job. */
export const LAND = 0.17, FACE = 0.8
/** When the place is in full view, in seconds after the wave starts, for a wave that lasts `rest` ms. */
export const seenAt = (rest: number) => rest / 1000 + 1.25
const INSET = 10, PX = 34, WS = 1.35

interface Lamp {
  i: number; x: number; y: number
  /** What is seen now; `board` is what is true. They differ only while a spark is on its way. */ on: number
  /** Changes on their way to it. */ due: number
  up: number; upv: number; lit: number; sq: number; sqv: number; tip: number; tipv: number; cord: number; cordv: number
  look: { x: number; y: number }; to: { x: number; y: number }; gaze: number
  blink: number; nextBlink: number; wide: number; proud: number; pulse: number; wave: number; roll: number; ph: number; born: number; z: number
}
interface Pulse { a: number; b: number; t: number }
interface Art { wall: HTMLCanvasElement; /** The wall with its pools, kept for as long as no lamp changes. */ lit: { cv: HTMLCanvasElement; key: string } | null; pools: HTMLCanvasElement[]; wide: HTMLCanvasElement | null; ship: HTMLCanvasElement | null }
/** Somebody at rest, kept as pictures. Awake: the room, them, and the frame in front, which slide against each other. Asleep, all of it is one picture (`frame`). */
interface Still { room?: HTMLCanvasElement; pet?: HTMLCanvasElement; frame: HTMLCanvasElement }

/** Flying bits measure in units of PX. */
const EYE = { p: (x: number, y: number, z: number) => ({ x: x * PX, y: (y - z) * PX, f: PX }), cos: 1 }
/** Half the box a window is drawn in, out of 100. */
const R = 56
/** Half of what can be seen of a room. */
const IN = 40

export class GlowShow {
  readonly o: Options
  board: number[]
  over = false
  /** 0 on the board, 1 pulled back to the whole place. */ pull = 0
  /** Where the player looks from, -1 to 1 each way. */ tilt: { x: number; y: number } | null = null
  /** The window under a mouse, or with the keyboard on it. */ aim: number | null = null
  readonly lamps: Lamp[]
  /** How wide one window's square is. */ readonly u: number
  private clock = new Clock()
  private bits: Bits
  private dice = seeded(23)
  private pulses: Pulse[] = []
  private solo = 0
  private soloAt = -1
  private lean = { x: 0, y: 0 }
  private antic = 1.2
  private full = false
  private streak = -1
  private moth = { x: 180, y: -30, to: -1, a: 0, left: 0 }
  private art: Art | null = null
  /** How many pixels a unit is on the page's canvas, so nothing is painted larger or smaller than it is shown. */ private S = 0
  private still = new Map<number, Still>()
  private stars = (() => { const d = seeded(5); return Array.from({ length: 90 }, () => ({ x: -230 + d() * 820, y: -176 + d() * 500, r: 1 + d() * 2.2, ph: d() * 6, at: d() })) })()

  constructor(o: Options) {
    this.o = o; this.board = [...o.board]; this.u = (SIZE - INSET * 2) / o.n; this.bits = new Bits(this.dice); this.setCalm(!!o.calm)
    this.lamps = o.board.map((v, i) => {
      const r = Math.floor(i / o.n), c = i % o.n
      return { i, x: INSET + (c + 0.5) * this.u, y: INSET + (r + 0.5) * this.u, on: v, due: 0, up: v, upv: 0, lit: v, sq: 0, sqv: 0, tip: 0, tipv: 0, cord: 0, cordv: 0, look: { x: 0, y: 0 }, to: { x: 0, y: 0 }, gaze: 0, blink: 0, nextBlink: 1 + this.dice() * 4, wide: 0, proud: 0, pulse: 0, wave: 0, roll: 0, ph: this.dice() * 6, born: o.calm || o.quick ? -9 : (r + c) * 0.045, z: this.dice() * 3 }
    })
  }
  setCalm(calm: boolean) { this.o.calm = this.bits.calm = this.clock.calm = calm; this.fresh = true }
  private get awake() { return this.board.reduce((s, v) => s + v, 0) }
  /** With reduced motion a still board needn't be painted again, until something is new on it. */
  private fresh = true
  private aimed: number | null = null
  get resting() { return !!this.o.calm && !this.busy && !this.bits.busy && !this.fresh && this.aim === this.aimed }
  /** Something the page asked for is still going on. */
  get busy() { return this.clock.busy || this.pulses.length > 0 }
  /** Where to lay the page's real buttons, in percent. */
  static spots(n: number) { const u = (SIZE - INSET * 2) / n, p = (v: number) => `${(v / SIZE) * 100}%`; return Array.from({ length: n * n }, (_, i) => ({ left: p(INSET + (i % n) * u), top: p(INSET + Math.floor(i / n) * u), width: p(u), height: p(u) })) }

  // ---------- what happens ----------

  /** The page tapped `pos` and the rules say the board is now `next`. */
  tap(pos: number, next: readonly number[]) {
    const was = this.board, l = this.lamps[pos]; this.board = [...next]
    this.o.tell?.('click'); this.alone()
    if (this.o.calm) { this.snap(); return }
    l.cordv += 26; l.sqv += 5
    const near = reach(pos, this.o.n).filter(q => was[q] !== next[q])
    near.forEach(q => { this.lamps[q].due++ }); this.clock.at(0.045, () => this.swap(pos))
    for (const q of near) if (q !== pos) this.pulses.push({ a: pos, b: q, t: 0 })
    this.clock.at(LAND, () => { for (const q of near) if (q !== pos) this.swap(q) })
    // Whoever else is awake nearby looks up at the click.
    for (const m of this.lamps) if (m.on && !near.includes(m.i) && Math.hypot(m.x - l.x, m.y - l.y) < this.u * 2.3) this.lookAt(m, l.x, l.y, 0.7)
  }
  /** Another board of the same size (a restart, or Pi giving yours back): it runs over in a wave, and any ending is off. */
  set(next: readonly number[]) {
    this.clock.clear(); this.pulses = []; this.alone(); this.board = [...next]; this.over = false; this.pull = 0; this.streak = -1
    for (const l of this.lamps) { l.due = 0; l.proud = l.pulse = 0 }
    if (this.o.calm) { this.snap(); return }
    for (const l of this.lamps) if (l.on !== next[l.i]) { l.due++; this.clock.at(((l.i % this.o.n) + Math.floor(l.i / this.o.n)) * 0.03, () => this.swap(l.i, false)) }
  }
  private snap() { for (const l of this.lamps) { l.due = 0; l.on = l.up = l.lit = this.board[l.i] } }
  /** A change arrives. Several can be on their way at once, from quick taps, so the last to arrive goes by the board itself. */
  private swap(i: number, flips = true) {
    const l = this.lamps[i], want = --l.due ? (flips ? l.on ^ 1 : l.on) : this.board[i]
    if (want === l.on) return
    l.on = want
    if (l.on) { l.sqv -= 7; l.upv += 5; l.gaze = 0; l.nextBlink = 0.5; this.bits.ring(l.x / PX, l.y / PX, 0, (this.u * 0.5) / PX, '#ffe9a8', 0.42) }
    else { l.sqv += 5; l.tipv += (i % 2 ? 1 : -1) * 1.4; l.z = 0 }
  }
  private lookAt(l: Lamp, x: number, y: number, s: number) { const d = Math.hypot(x - l.x, y - l.y) || 1; l.to = { x: (x - l.x) / d, y: (y - l.y) / d }; l.gaze = s }
  private alone() { this.solo = 0; this.soloAt = -1; this.fresh = true }
  /** Turning over in their sleep. They stay asleep, and look it. */
  private stir(l: Lamp, k = 1) { if (!l.on) { l.tipv += (this.dice() < 0.5 ? -1 : 1) * 2.6 * k; l.sqv += 2.2 * k } }

  /** The board has been here before: those who are awake roll their eyes, and everybody rocks, all the way round. */
  circle() {
    if (this.o.calm) return
    for (const l of this.lamps) this.clock.at(LAND + (Math.atan2(l.y - 180, l.x - 180) / Math.PI + 1) * 0.16, () => { l.roll = 0.8; l.tipv += l.on ? 2.4 : 1.4 })
  }
  /** Everybody says good job, in a wave from the top-left corner. Those that counted say it louder. */
  private wave(at: number, step: (k: number) => number, counted: readonly number[], stay = false) {
    const n = this.o.n
    for (const l of this.lamps) {
      const loud = counted.includes(l.i)
      this.clock.act(at + step((l.i % n) + Math.floor(l.i / n)) / 1000, 1, k => { l.proud = stay || k < 0.85 ? 1 : 0; l.pulse = l.on || k >= 0.8 ? 0 : Math.sin(k * 1.25 * Math.PI) * (loud ? 0.95 : 0.35) }, () => { if (this.o.calm) return; l.sqv -= loud ? 6 : 3.5; if (loud) this.bits.spray('star', 3, l.x / PX, (l.y - this.u * 0.3) / PX, 0, 1.3, ['#ffe9a8', '#fff'], 0.15, 0.7) })
    }
  }
  /** The board can't go dark, and the player said so: a good job for that too, but nobody goes to sleep and the camera stays. */
  cheer(step: (k: number) => number) { this.over = true; this.aim = null; this.alone(); this.wave(0.3, step, []) }
  /** The board is dark, and the rules agreed. */
  solve({ counted, full, wave, rest, reveal = true }: End) {
    this.over = true; this.full = full; this.aim = null; this.alone()
    // A still picture of the ending (How to play with reduced motion) keeps its smiles.
    this.wave(FACE, wave, counted, !reveal && !!this.o.calm)
    if (!reveal) return
    const end = seenAt(rest)
    if (this.o.calm) { this.clock.at(FACE + end, () => { this.pull = 1; this.o.tell?.('place') }); return }
    this.clock.act(FACE + 0.25, end - 0.25, k => { this.pull = ease(k) })
    this.clock.at(FACE + end * 0.6, () => this.o.tell?.('place'))
    if (full) this.clock.act(FACE + end + 0.05, 0.9, k => { this.streak = k < 1 ? k : -1 })
  }
  /** A tap on a board that is over. */
  hush() { this.lamps.forEach(l => { if (this.dice() < 0.4) this.stir(l, 0.6) }); this.o.tell?.('shush') }

  // ---------- every frame ----------

  update(dt: number) {
    const o = this.o, d = this.clock.tick(dt), t = this.clock.t, k = (v: number) => 1 - Math.exp(-d * v), awake = this.awake
    this.bits.update(d)
    this.pulses.forEach(p => { p.t += d / LAND }); this.pulses = this.pulses.filter(p => p.t < 1)
    if (o.calm) { for (const l of this.lamps) { l.up = l.lit = l.on; l.wide = !this.over && awake === 1 && l.on ? 1 : 0 } return }
    this.lean.x += ((this.tilt ? this.tilt.x : Math.sin(t * 0.31) * 0.35) - this.lean.x) * k(4); this.lean.y += ((this.tilt ? this.tilt.y : Math.cos(t * 0.23) * 0.3) - this.lean.y) * k(4)
    // One left awake: only the count on the board starts this, and it is the same whatever comes next.
    if (awake === 1 && !this.over && !this.busy) { this.solo += d; if (this.solo > 0.55 && this.soloAt < 0) { this.soloAt = t; this.company() } else if (this.soloAt >= 0 && t - this.soloAt > 8) this.soloAt = t }
    this.idle(d)
    const steps = Math.max(1, Math.ceil(d * 240)), h = d / steps
    for (const l of this.lamps) {
      for (let s = 0; s < steps; s++) {
        l.upv += ((l.on - l.up) * 230 - l.upv * 19) * h; l.up += l.upv * h
        l.sqv += (-l.sq * 340 - l.sqv * 13) * h; l.sq += l.sqv * h
        l.tipv += (-l.tip * 60 - l.tipv * 5) * h; l.tip += l.tipv * h
        l.cordv += (-l.cord * 420 - l.cordv * 17) * h; l.cord += l.cordv * h
      }
      l.lit = clamp(l.lit + (l.on ? 9 : -3.4) * d, 0, 1); l.wave = Math.max(0, l.wave - d); l.roll = Math.max(0, l.roll - d); l.z += d
      const only = this.soloAt >= 0 && !!l.on, st = t - this.soloAt
      l.wide += ((only ? 1 : 0) - l.wide) * k(8)
      if (l.roll > 0) l.to = { x: Math.sin(l.roll * 11), y: Math.cos(l.roll * 11) }
      else if (only && st < 3) l.to = { x: Math.sin(st * 2.5), y: Math.sin(st * 1.4 + 0.4) * 0.7 }
      else if (this.aim !== null && this.aim !== l.i && reach(this.aim, o.n).includes(l.i)) { const a = this.lamps[this.aim]; this.lookAt(l, a.x, a.y, 0.1); if (!l.on && this.dice() < d * 2.4) this.stir(l, 0.5) }
      else if ((l.gaze -= d) <= 0) l.to = { x: 0, y: 0 }
      l.look.x += (l.to.x - l.look.x) * k(12); l.look.y += (l.to.y - l.look.y) * k(12)
      l.nextBlink -= d; if (l.nextBlink < 0) { l.blink = 1; if (l.nextBlink < -0.11) { l.blink = 0; l.nextBlink = 1.6 + this.dice() * 4 } }
    }
  }
  /** The one left awake looks round at everyone, and they turn over, nearest first. */
  private company() {
    const l = this.lamps.find(m => m.on); if (!l) return
    l.sqv -= 6
    for (const m of this.lamps) if (m !== l) this.clock.at(0.35 + (Math.hypot(m.x - l.x, m.y - l.y) / this.u) * 0.16, () => { if (this.soloAt >= 0) this.stir(m) })
    this.clock.at(0.5, () => { if (this.soloAt >= 0) this.o.tell?.('stir') })
  }
  /** What they do while you think. Who and what come from the show's own dice, never from the board's answer. */
  private idle(d: number) {
    const any = () => this.lamps[Math.floor(this.dice() * this.lamps.length)]
    if ((this.antic -= d) < 0) {
      this.antic = 0.5 + this.dice() * 0.9
      const l = any(), q = this.dice()
      if (!l.on) { if (q < 0.5) this.stir(l, 0.55) }
      else if (q < 0.35) { const m = any(); if (m !== l) { this.lookAt(l, m.x, m.y, 0.9); if (m.on && this.dice() < 0.5) this.lookAt(m, l.x, l.y, 0.9) } }
      else if (q < 0.6) { const m = any(); if (m !== l) this.lookAt(l, m.x, m.y, 1.1); l.wave = 1.1 }
      else if (q < 0.75) l.sqv -= 5
      else if (q < 0.9) l.tipv += this.dice() < 0.5 ? 1.8 : -1.8
      else l.cordv += 12
    }
    const m = this.moth
    if ((m.left -= d) < 0) { const on = this.lamps.filter(l => l.on); m.to = on.length ? on[Math.floor(this.dice() * on.length)].i : -1; m.left = 2.5 + this.dice() * 3 }
    const g = m.to >= 0 ? this.lamps[m.to] : { x: 400, y: -40 }, w = this.u * 0.62, f = 1 - Math.exp(-d * 2.2); m.a += d * 3.1
    m.x += (g.x + Math.cos(m.a) * w - m.x) * f; m.y += (g.y + Math.sin(m.a * 1.3) * w - m.y) * f
  }

  // ---------- drawing ----------

  private get reach() { return this.u * 0.98 }
  private get drop() { return this.u * 0.1 }
  private paint(): Art {
    if (this.art) return this.art
    const { make, place } = this.o, S = this.S, q = Math.round((SIZE + 2 * EDGE) * S), sheet = (w: number, go: (c: Ctx) => void) => { const cv = make!(w, w); go(cv.getContext('2d')!); return cv }
    const wall = (lamp: boolean) => sheet(q, c => { c.scale(S, S); c.translate(EDGE, EDGE); paintWall(c, place, lamp) })
    const warm = sheet(200, c => paintPool(c, 100, '255,255,255', 0.42)), cool = sheet(200, c => paintPool(c, 100, '238,230,255', 0.2)), lamplit = wall(true), moonlit = wall(false), m = moonlit.getContext('2d')!, r = this.reach, w = Math.ceil(r * 2 * S)
    // Moonlight on the whole wall, and a little more round every window. A lamp's pool covers it.
    m.save(); m.globalCompositeOperation = 'overlay'; m.fillStyle = 'rgba(236,232,255,.2)'; m.fillRect(-EDGE, -EDGE, SIZE + 2 * EDGE, SIZE + 2 * EDGE); m.restore()
    m.globalAlpha = 0.42; for (const l of this.lamps) { const k = this.u * 0.95; m.drawImage(cool, l.x - k, l.y - k, k * 2, k * 2) } m.globalAlpha = 1
    const pools = this.lamps.map(l => sheet(w, c => { c.drawImage(warm, 0, 0, w, w); c.globalCompositeOperation = 'source-in'; c.scale(S, S); c.drawImage(lamplit, r - l.x - EDGE, r - l.y - this.drop - EDGE, SIZE + 2 * EDGE, SIZE + 2 * EDGE) }))
    return (this.art = { wall: moonlit, lit: null, pools, wide: null, ship: null })
  }
  /** Half of what the camera sees at the end, with room for the ship to rock. */
  private get half() { return 180 / WIDE.z + 20 }
  private wide(A: Art) {
    if (A.wide) return A.wide
    const h = this.half, w = Math.round(h * 2 * WS), sheet = (go: (c: Ctx) => void) => { const cv = this.o.make!(w, w), c = cv.getContext('2d')!; c.scale(WS, WS); c.translate(h - WIDE.x, h - WIDE.y); go(c); return cv }
    if (this.o.place === 'ship') A.ship = sheet(paintShip)
    return (A.wide = sheet(c => paintWide(c, this.o.place)))
  }

  draw(c: Ctx, w: number, h: number) {
    this.fresh = false; this.aimed = this.aim
    const px = clamp((c.getTransform().a * w) / SIZE, 1, 2.6); if (Math.abs(px - this.S) > 0.02) { this.S = px; this.art = null; this.still.clear() }
    const o = this.o, A = this.paint(), calm = !!o.calm, t = calm ? 0 : this.clock.t, pull = this.pull, z = 1 / lerp(1, 1 / WIDE.z, pull), ship = o.place === 'ship'
    const whole = (v: number) => (calm ? 0 : Math.round(v * 7 * (1 - pull) * this.S) / this.S), dx = whole(this.lean.x), dy = whole(this.lean.y)
    c.save(); c.scale(w / SIZE, h / SIZE); c.beginPath(); c.rect(0, 0, SIZE, SIZE); c.clip()
    c.translate(180, 180); c.scale(z, z); c.translate(-lerp(180, WIDE.x, pull), -lerp(180, WIDE.y, pull))
    c.save()
    if (pull > 0) {
      const g = this.half, wide = this.wide(A), seen = clamp((pull - 0.15) / 0.85, 0, 1)
      c.drawImage(wide, WIDE.x - g, WIDE.y - g, g * 2, g * 2); this.sky(c, seen, t)
      // The ship rides the waves, with everybody on it.
      if (ship) { c.translate(180, 480 + Math.sin(t * 1.1) * 5 * pull); c.rotate(Math.sin(t * 0.8) * 0.016 * pull); c.translate(-180, -480); c.drawImage(A.ship!, WIDE.x - g, WIDE.y - g, g * 2, g * 2) }
    }
    const fade = clamp(1 - pull * 8, 0, 1)
    const steady = pull <= 0 && this.lamps.every(l => l.lit === l.on && l.pulse <= 0 && this.born(l) === 1)
    if (fade > 0) { c.save(); c.globalAlpha = fade; c.drawImage(steady ? this.lit(A) : A.wall, dx - EDGE, dy - EDGE, SIZE + 2 * EDGE, SIZE + 2 * EDGE); c.restore() }
    c.save(); c.translate(dx, dy); if (!steady) this.light(c, A, Math.max(fade, 0.5))
    if (!calm && pull <= 0) { const m = this.moth, k = this.lightAt(m.x, m.y); if (k > 0.03) { c.globalAlpha = k; drawMoth(c, m.x, m.y, m.a, t) } } c.restore()
    this.pipes(c)
    for (const l of this.lamps) this.window(c, l, t)
    for (const p of this.pulses) this.spark(c, p)
    this.bits.draw(c, EYE)
    if (!calm) for (const l of this.lamps) if (!l.on && l.proud < 0.5 && this.born(l) === 1) this.snore(c, l)
    c.restore()
    if (pull > 0) drawLife(c, o.place, t, clamp(pull * 1.4 - 0.4, 0, 1))
    c.restore()
  }

  /** The lamplit wall, let through wherever a pool falls: each window has its own round piece of it, cut out once. */
  private light(c: Ctx, A: Art, fade: number) {
    for (const l of this.lamps) {
      const q = Math.max(l.lit, l.pulse * 0.7) * this.born(l); if (q <= 0) continue
      const w = this.reach * (0.55 + 0.45 * out(q)), y = l.y + this.drop
      c.globalAlpha = fade * clamp(q * 1.5, 0, 1); c.drawImage(A.pools[l.i], l.x - w, y - w, w * 2, w * 2)
    }
  }
  private lit(A: Art) {
    const key = this.lamps.map(l => l.on).join(''); if (A.lit?.key === key) return A.lit.cv
    const cv = A.lit?.cv ?? this.o.make!(A.wall.width, A.wall.height), c = cv.getContext('2d')!
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(A.wall, 0, 0); c.setTransform(this.S, 0, 0, this.S, EDGE * this.S, EDGE * this.S); this.light(c, A, 1)
    A.lit = { cv, key }; return cv
  }
  /** How well lit a spot is, so what flies by shows only in the light. */
  private lightAt(x: number, y: number) { let k = 0; for (const l of this.lamps) if (l.lit > 0) k = Math.max(k, l.lit * clamp(1.9 - (Math.hypot(x - l.x, y - l.y) / this.reach) * 1.9, 0, 1)); return k }

  /** The pipes between windows, which show who is joined to whom. */
  private pipes(c: Ctx) {
    const n = this.o.n
    const join = (a: Lamp, b: Lamp) => {
      const k = Math.min(this.born(a), this.born(b)); if (k <= 0) return
      const hot = this.aim !== null && !this.over && (this.aim === a.i || this.aim === b.i), p = this.pulses.find(q => (q.a === a.i && q.b === b.i) || (q.a === b.i && q.b === a.i)), side = a.y === b.y, shake = p ? Math.sin(p.t * 20) * 2.4 * (1 - p.t) : 0
      const go = () => { c.moveTo(a.x + (side ? 0 : shake), a.y + (side ? shake : 0)); c.lineTo(lerp(a.x, b.x, k) + (side ? 0 : shake), lerp(a.y, b.y, k) + (side ? shake : 0)) }
      line(c, 8.5, PIPE.edge, go); line(c, hot ? 7 : 6, hot ? PIPE.hot : PIPE.face, go)
    }
    for (const l of this.lamps) { if (l.i % n < n - 1) join(l, this.lamps[l.i + 1]); if (l.i + n < n * n) join(l, this.lamps[l.i + n]) }
  }
  private spark(c: Ctx, p: Pulse) {
    const a = this.lamps[p.a], b = this.lamps[p.b], k = ease(p.t)
    for (let i = 3; i >= 0; i--) { const q = Math.max(0, k - i * 0.09); ball(c, lerp(a.x, b.x, q), lerp(a.y, b.y, q), 5.4 - i, 5.4 - i, i ? '#ffd98a88' : '#fff6cf') }
    c.save(); c.translate(lerp(a.x, b.x, k), lerp(a.y, b.y, k)); c.rotate(p.t * 3); star(c, 7, '#fff6cf'); c.restore()
  }
  /** How far a new board's window has popped in. Its light, its pipes and its snores wait for it. */
  private born(l: Lamp) { return this.o.calm ? 1 : clamp((this.clock.t - l.born) / 0.34, 0, 1) }
  private window(c: Ctx, l: Lamp, t: number) {
    const born = this.born(l); if (born <= 0) return
    const pop = born < 1 ? out(born) * (1 + Math.sin(born * Math.PI) * 0.16) : 1, s = (this.u / 100) * 0.98 * pop * (this.aim === l.i && !this.over ? 1.05 : 1), calm = !t, stay = calm ? 0 : (1 - this.pull) * clamp(l.up, 0, 1)
    const f: Figure = {
      up: l.up, lit: Math.max(l.lit, l.pulse), sq: l.sq, x: l.look.x, y: l.look.y, blink: l.on ? l.blink : 0, wide: l.wide, proud: l.proud, tip: l.tip, cord: clamp(l.cord, -0.3, 1.3),
      wave: l.on ? clamp(Math.min(l.wave, 1.1 - l.wave) * 5, 0, 1) : 0, breath: calm ? 0 : Math.sin(t * (l.on ? 2.6 : 1.7) + l.ph), px: this.lean.x * 3 * stay, py: this.lean.y * 1.6 * stay, t,
    }
    c.save(); c.translate(l.x, l.y); c.scale(s, s)
    const still = f.lit === l.on && Math.abs(l.up - l.on) < 0.012 && Math.abs(l.tip) < 0.008 && Math.abs(l.sq) < 0.008 && Math.abs(l.cord) < 0.03 && f.wave === 0
    if (!still) { drawRoom(c, f); drawPet(c, l.i, f); drawFace(c, l.i, f); drawFrame(c, l.i, f); c.restore(); return }
    const p = this.rest(l), put = (cv: HTMLCanvasElement, r: number) => c.drawImage(cv, -r, -r, r * 2, r * 2)
    if (!p.room || !p.pet) { put(p.frame, R); drawFace(c, l.i, f); c.restore(); return }
    put(p.room, IN); c.save(); c.translate(f.px, f.py + 38); c.scale(1 + f.breath * 0.008, 1 + f.breath * 0.012); c.translate(0, -38); put(p.pet, IN); c.restore(); drawFace(c, l.i, f); put(p.frame, R); c.restore()
  }
  private rest(l: Lamp): Still {
    const key = l.i * 2 + l.on, had = this.still.get(key); if (had) return had
    const q = (this.u / 100) * this.S, f: Figure = { up: l.on, lit: l.on, sq: 0, x: 0, y: 0, blink: 0, wide: 0, proud: 0, tip: 0, cord: 0, wave: 0, breath: 0, px: 0, py: 0, t: 0 }
    const sheet = (r: number, go: (c: Ctx) => void) => { const w = Math.ceil(r * 2 * q), cv = this.o.make!(w, w), c = cv.getContext('2d')!; c.scale(w / (r * 2), w / (r * 2)); c.translate(r, r); go(c); return cv }
    const made: Still = l.on ? { room: sheet(IN, c => drawRoom(c, f)), pet: sheet(IN, c => drawPet(c, l.i, f)), frame: sheet(R, c => drawFrame(c, l.i, f)) } : { frame: sheet(R, c => { drawRoom(c, f); drawPet(c, l.i, f); drawFrame(c, l.i, f) }) }
    this.still.set(key, made); return made
  }
  private snore(c: Ctx, l: Lamp) {
    const k = (l.z % 4.2) / 1.5; if (k >= 1 || (l.z > 1.5 && (l.i * 7 + Math.floor(l.z / 4.2)) % 3)) return
    const u = this.u, side = l.i % 2 ? 1 : -1, q = u * (0.055 + k * 0.05)
    c.save(); c.globalAlpha = Math.sin(k * Math.PI); c.translate(l.x - side * u * (0.24 + k * 0.1), l.y - u * (0.2 + k * 0.26)); c.rotate(side * -0.2 + Math.sin(k * 5) * 0.15)
    line(c, u * 0.036, '#ffffff', () => { c.moveTo(-q, -q); c.lineTo(q, -q); c.lineTo(-q, q); c.lineTo(q, q) }); c.restore()
  }
  /** What was behind it all along: stars, the moon, and for a perfect one a shooting star. */
  private sky(c: Ctx, k: number, t: number) {
    const full = this.full, tree = this.o.place === 'tree'
    for (const s of this.stars) {
      if (s.x > -60 && s.x < 420 || (tree && s.y < 60)) continue
      c.save(); c.globalAlpha = clamp((k - s.at * 0.7) * 4, 0, 1) * (0.55 + 0.45 * Math.sin(t * 2 + s.ph)); c.translate(s.x, s.y); star(c, s.r * (full ? 2.6 : 1.9), '#fff6dc'); c.restore()
    }
    c.save(); c.globalAlpha = clamp(k * 2.5, 0, 1); drawMoon(c, tree ? 508 : 500, lerp(220, tree ? 104 : -78, out(k)), full); c.restore()
    if (this.streak >= 0) { const q = this.streak, x = lerp(-230, tree ? -60 : 300, q), y = lerp(tree ? 40 : -165, tree ? 130 : -120, q) + q * q * 40; c.save(); c.globalAlpha = Math.sin(q * Math.PI); for (let i = 0; i < 9; i++) ball(c, x - i * 13, y - i * 5, 6 - i * 0.6, 6 - i * 0.6, i ? '#fff3c866' : '#fff'); c.translate(x, y); c.rotate(q * 6); star(c, 12, '#fff6dc'); c.restore() }
  }
}
