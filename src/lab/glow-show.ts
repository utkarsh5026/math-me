import { ball, line, star, type Ctx } from '../components/chaserArt'
import { Bits } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { reach } from '../lib/glow'
import { seeded } from '../lib/rng'
import { NIGHTS, paintNear, paintPool, paintWide, SIZE, WIDE, type Look, type NightId, type Place } from './glow-art'
import { CAST, type Face } from './glow-cast'

/**
 * Glow's board as a place at night. It draws what the page says and decides
 * nothing: the page asks the rules (src/lib/glow.ts) and hands over the next
 * board, and the show works out who changed.
 *
 * Darker isn't closer in this game, so the show never rewards the dark. It is
 * never told par, a best press, or whether a board can be cleared. The only
 * counts it reacts to are one awake and none awake, which anyone can see. And
 * as a lamp's warm pool closes, moonlight comes up in the same spot, so the
 * board turns from warm to cool and darkens only about half as much (`moon`).
 */
export type Tell = 'click' | 'land' | 'stir' | 'place' | 'shush'
export interface Options {
  look: Look; night: NightId; place: Place; n: number; board: readonly number[]
  calm?: boolean; quick?: boolean
  /** Moonlight fills in where a pool closes. Off: the board really gets darker. */ moon?: boolean
  /** Lamps light what is round them. */ pools?: boolean
  make: (w: number, h: number) => HTMLCanvasElement
  tell?: (e: Tell) => void
}
/** Seconds until a spark reaches the neighbours, and until the faces say good job (LAND_MS and FACE_MS in GlowBoard.tsx). */
export const LAND = 0.17, FACE = 0.8
const M = 16, WS = 1.35, INSET = 10, PX = 34

interface Lamp {
  i: number; x: number; y: number
  /** What is seen now; `board` is what is true. They differ only while a spark is on its way. */ on: number
  /** Changes on their way to it. */ due: number
  up: number; upv: number; lit: number; sq: number; sqv: number; tip: number; tipv: number; cord: number; cordv: number
  look: { x: number; y: number }; to: { x: number; y: number }; gaze: number
  blink: number; nextBlink: number; wide: number; proud: number; pulse: number; ph: number; born: number; z: number
}
/** Flying bits measure in units of PX. */
const EYE = { p: (x: number, y: number, z: number) => ({ x: x * PX, y: (y - z) * PX, f: PX }), cos: 1 }
interface Pulse { a: number; b: number; t: number; wakes: boolean }

export class GlowShow {
  readonly o: Options
  board: number[]
  over = false
  /** 0 on the board, 1 pulled back to the whole place. */ pull = 0
  /** Where the player looks from, -1 to 1 each way. */ tilt: { x: number; y: number } | null = null
  aim: number | null = null
  readonly lamps: Lamp[]
  readonly u: number
  private clock = new Clock()
  private bits: Bits
  private dice = seeded(23)
  private pulses: Pulse[] = []
  private pending = 0
  private solo = 0
  private soloAt = -1
  private gloom = 0
  private lean = { x: 0, y: 0 }
  private antic = 1.2
  private full = false
  private streak = -1
  private moth = { x: 180, y: -30, to: -1, a: 0, left: 0 }
  private koi = Array.from({ length: 4 }, (_, k) => ({ x: 60 + k * 80, y: 80 + ((k * 97) % 200), a: k * 1.9, turn: 0, left: 0, c: k }))
  private art: { near: HTMLCanvasElement; wide: HTMLCanvasElement | null; pools: HTMLCanvasElement[] } | null = null
  /** How many pixels a unit is on the page's canvas, so nothing is painted larger or smaller than it is shown. */
  private S = 2
  /** Everyone at rest, as a picture: body first, the face is drawn over it live. */
  private still = new Map<number, HTMLCanvasElement>()
  private stars = (() => { const d = seeded(5); return Array.from({ length: 90 }, () => ({ x: -230 + d() * 820, y: -170 + d() * 560, r: 1 + d() * 2.2, ph: d() * 6, at: d() })) })()

  constructor(o: Options) {
    this.o = o; this.board = [...o.board]; this.u = (SIZE - INSET * 2) / o.n; this.bits = new Bits(this.dice); this.bits.calm = this.clock.calm = !!o.calm
    this.lamps = o.board.map((v, i) => {
      const r = Math.floor(i / o.n), c = i % o.n
      return { i, x: INSET + (c + 0.5) * this.u, y: INSET + (r + 0.5) * this.u, on: v, due: 0, up: v, upv: 0, lit: v, sq: 0, sqv: 0, tip: 0, tipv: 0, cord: 0, cordv: 0, look: { x: 0, y: 0 }, to: { x: 0, y: 0 }, gaze: 0, blink: 0, nextBlink: 1 + this.dice() * 4, wide: 0, proud: 0, pulse: 0, ph: this.dice() * 6, born: o.calm || o.quick ? -9 : (r + c) * 0.045, z: this.dice() * 3 }
    })
  }
  /** Nothing moves until something happens. */
  get resting() { return !!this.o.calm && !this.clock.busy && !this.bits.busy && !this.pulses.length && this.lamps.every(l => l.lit === l.on && l.proud === 0) }
  /** Where to lay the page's real buttons, in percent. */
  static spots(n: number) { const u = (SIZE - INSET * 2) / n, p = (v: number) => `${(v / SIZE) * 100}%`; return Array.from({ length: n * n }, (_, i) => ({ left: p(INSET + (i % n) * u), top: p(INSET + Math.floor(i / n) * u), width: p(u), height: p(u) })) }
  /** The paintings are made again, for another night or another light. */
  repaint(o: Partial<Pick<Options, 'night' | 'moon' | 'pools' | 'place'>>) { Object.assign(this.o, o); this.art = null; this.still.clear() }

  // ---------- what happens ----------

  /** The page tapped `pos` and the rules say the board is now `next`. */
  tap(pos: number, next: readonly number[]) {
    const was = this.board, l = this.lamps[pos]; this.board = [...next]
    l.cordv += 26; l.sqv += 5; this.o.tell?.('click')
    this.clear()
    const near = reach(pos, this.o.n).filter(q => was[q] !== next[q])
    if (this.o.calm) { this.lamps.forEach(m => { m.on = next[m.i]; m.up = m.lit = m.on }); this.o.tell?.('land'); return }
    this.pending++; near.forEach(q => { this.lamps[q].due++ }); this.clock.at(0.045, () => this.swap(pos))
    for (const q of near) if (q !== pos) this.pulses.push({ a: pos, b: q, t: 0, wakes: next[q] === 1 })
    this.clock.at(LAND, () => { for (const q of near) if (q !== pos) this.swap(q); this.pending--; this.o.tell?.('land') })
    // Whoever is awake beside it looks up at the click.
    for (const m of this.lamps) if (m.on && m.i !== pos && !near.includes(m.i) && Math.hypot(m.x - l.x, m.y - l.y) < this.u * 2.3) this.lookAt(m, l.x, l.y, 0.7)
  }
  /** Another board of the same size (a restart, or Pi giving yours back): it runs over in a wave. */
  set(next: readonly number[]) {
    this.clear(); this.board = [...next]
    if (this.o.calm) { this.lamps.forEach(m => { m.on = next[m.i]; m.up = m.lit = m.on }); return }
    this.pending++
    for (const m of this.lamps) { m.due++; this.clock.at(((m.i % this.o.n) + Math.floor(m.i / this.o.n)) * 0.03, () => this.swap(m.i, false)) }
    this.clock.at(0.4, () => { this.pending-- })
  }
  /** A change arrives. Several can be on their way at once, from quick taps or a restart, so the last to arrive goes by the board itself. */
  private swap(i: number, flips = true) {
    const l = this.lamps[i], want = --l.due ? (flips ? l.on ^ 1 : l.on) : this.board[i]
    if (want === l.on) return
    l.on = want
    if (l.on) { l.sqv -= 7; l.upv += 5; l.gaze = 0; l.nextBlink = 0.5; this.bits.ring(l.x / PX, l.y / PX, 0, (this.u * 0.5) / PX, '#ffe9a8', 0.42) }
    else { l.sqv += 5; l.tipv += (i % 2 ? 1 : -1) * 1.4; l.z = 0 }
  }
  private lookAt(l: Lamp, x: number, y: number, s: number) { const d = Math.hypot(x - l.x, y - l.y) || 1; l.to = { x: (x - l.x) / d, y: (y - l.y) / d }; l.gaze = s }
  private clear() { this.solo = 0; this.soloAt = -1 }
  /** Turning over in their sleep. They stay asleep, and look it. */
  private stir(l: Lamp, k = 1) { if (!l.on) { l.tipv += (this.dice() < 0.5 ? -1 : 1) * 2.6 * k; l.sqv += 2.2 * k } }

  /** The board is dark, and the rules agreed. `notes` are the lights that counted, with the times their notes sound. */
  solve(end: { notes: readonly { pos: number; ms: number }[]; rest: number; wave: (step: number) => number; full: boolean }) {
    this.over = true; this.full = end.full; this.aim = null
    const rest = end.rest / 1000, n = this.o.n
    if (this.o.calm) { this.clock.at(0.3, () => { this.pull = 1; this.o.tell?.('place') }); return }
    for (const l of this.lamps) {
      const at = FACE + end.wave((l.i % n) + Math.floor(l.i / n)) / 1000, counted = end.notes.some(x => x.pos === l.i)
      this.clock.act(at, 1, k => { l.proud = k < 0.8 ? 1 : 0; l.pulse = Math.sin(Math.min(1, k * 1.25) * Math.PI) * (counted ? 0.95 : 0.35) }, () => { l.sqv -= counted ? 6 : 3.5; if (counted) this.bits.spray('star', 3, l.x / PX, (l.y - this.u * 0.3) / PX, 0, 1.3, ['#ffe9a8', '#fff'], 0.15, 0.7) })
    }
    this.clock.act(FACE + 0.25, rest + 1, k => { this.pull = ease(k) })
    this.clock.at(FACE + 0.25 + (rest + 1) * 0.55, () => this.o.tell?.('place'))
    if (end.full) this.clock.act(FACE + rest + 1.35, 0.9, k => { this.streak = k < 1 ? k : -1 })
  }
  /** A tap on a board that is done. */
  hush(i: number) { const l = this.lamps[i]; if (this.over && l) { this.stir(l, 0.7); this.o.tell?.('shush') } }

  // ---------- every frame ----------

  update(dt: number) {
    const o = this.o, d = this.clock.tick(dt), t = this.clock.t
    this.bits.update(d)
    this.pulses.forEach(p => { p.t += d / LAND }); this.pulses = this.pulses.filter(p => p.t < 1)
    const awake = this.board.reduce((s, v) => s + v, 0), k = (v: number) => 1 - Math.exp(-d * v)
    this.gloom += ((1 - awake / this.board.length) - this.gloom) * (o.calm ? 1 : k(5))
    this.lean.x += ((this.tilt ? this.tilt.x : Math.sin(t * 0.31) * 0.35) - this.lean.x) * k(4); this.lean.y += ((this.tilt ? this.tilt.y : Math.cos(t * 0.23) * 0.3) - this.lean.y) * k(4)
    // One left awake: only the count on the board starts this, and it is the same whatever comes next.
    if (awake === 1 && !this.over && !this.pending) { this.solo += d; if (this.solo > 0.55 && this.soloAt < 0) { this.soloAt = t; this.wake1() } if (this.soloAt >= 0 && t - this.soloAt > 8) { this.soloAt = t } }
    if (!o.calm) this.idle(d)
    for (const l of this.lamps) {
      if (o.calm) { l.up = l.lit = l.on; l.proud = this.over && this.pull < 1 ? 1 : 0; l.wide = awake === 1 && l.on ? 1 : 0; continue }
      const steps = Math.max(1, Math.ceil(d * 240)), h = d / steps
      for (let s = 0; s < steps; s++) {
        l.upv += ((l.on - l.up) * 230 - l.upv * 19) * h; l.up += l.upv * h
        l.sqv += (-l.sq * 340 - l.sqv * 13) * h; l.sq += l.sqv * h
        l.tipv += (-l.tip * 60 - l.tipv * 5) * h; l.tip += l.tipv * h
        l.cordv += (-l.cord * 420 - l.cordv * 17) * h; l.cord += l.cordv * h
      }
      l.lit = clamp(l.lit + (l.on ? 9 : -3.4) * d, 0, 1)
      const only = this.soloAt >= 0 && l.on, st = t - this.soloAt
      l.wide += ((only ? 1 : 0) - l.wide) * k(8)
      if (only && st < 3) l.to = { x: Math.sin(st * 2.5) * 1, y: Math.sin(st * 1.4 + 0.4) * 0.7 }
      else if (this.aim !== null && this.aim !== l.i && reach(this.aim, o.n).includes(l.i)) { const a = this.lamps[this.aim]; this.lookAt(l, a.x, a.y, 0.1); if (!l.on && this.dice() < d * 2.4) this.stir(l, 0.5) }
      else if ((l.gaze -= d) <= 0) l.to = { x: 0, y: 0 }
      l.look.x += (l.to.x - l.look.x) * k(12); l.look.y += (l.to.y - l.look.y) * k(12)
      l.nextBlink -= d; if (l.nextBlink < 0) { l.blink = 1; if (l.nextBlink < -0.11) { l.blink = 0; l.nextBlink = 1.6 + this.dice() * 4 } }
      l.z += d
    }
  }
  /** The one lamp left looks round at everyone, and they turn over, nearest first. */
  private wake1() {
    const l = this.lamps.find(m => m.on); if (!l || this.o.calm) return
    l.sqv -= 6
    for (const m of this.lamps) if (m !== l) this.clock.at(0.35 + Math.hypot(m.x - l.x, m.y - l.y) / this.u * 0.16, () => { if (this.soloAt >= 0) this.stir(m) })
    this.clock.at(0.5, () => { if (this.soloAt >= 0) this.o.tell?.('stir') })
  }
  /** What they do while you think. Who and what come from the show's own dice, never from the board's answer. */
  private idle(d: number) {
    if ((this.antic -= d) < 0) {
      this.antic = 0.5 + this.dice() * 0.9
      const l = this.lamps[Math.floor(this.dice() * this.lamps.length)], q = this.dice()
      if (!l.on) { if (q < 0.5) this.stir(l, 0.55) }
      else if (q < 0.45) { const m = this.lamps[Math.floor(this.dice() * this.lamps.length)]; if (m !== l) { this.lookAt(l, m.x, m.y, 0.9); if (m.on && this.dice() < 0.5) this.lookAt(m, l.x, l.y, 0.9) } }
      else if (q < 0.7) l.sqv -= 5
      else if (q < 0.9) l.tipv += this.dice() < 0.5 ? 1.8 : -1.8
      else l.cordv += 12
    }
    const m = this.moth
    if ((m.left -= d) < 0) { const on = this.lamps.filter(l => l.on); m.to = on.length ? on[Math.floor(this.dice() * on.length)].i : -1; m.left = 2.5 + this.dice() * 3 }
    const g = m.to >= 0 ? this.lamps[m.to] : { x: 400, y: -40 }, w = this.u * 0.62; m.a += d * 3.1
    m.x += (g.x + Math.cos(m.a) * w - m.x) * (1 - Math.exp(-d * 2.2)); m.y += (g.y + Math.sin(m.a * 1.3) * w - m.y) * (1 - Math.exp(-d * 2.2))
    for (const f of this.koi) { if ((f.left -= d) < 0) { f.left = 1 + this.dice() * 2.5; f.turn = (this.dice() - 0.5) * 1.5 } const home = Math.atan2(180 - f.y, 180 - f.x), off = Math.hypot(f.x - 180, f.y - 180) > 150; let q = home - f.a; q = Math.atan2(Math.sin(q), Math.cos(q)); f.a += (off ? q * 1.6 : f.turn) * d; f.x += Math.cos(f.a) * 24 * d; f.y += Math.sin(f.a) * 24 * d }
  }

  // ---------- drawing ----------

  private paint() {
    if (this.art) return this.art
    const { make, look, place, night } = this.o, S = this.S, q = Math.round((SIZE + 2 * M) * S), sheet = (go: (c: Ctx) => void, w = q) => { const cv = make(w, w); go(cv.getContext('2d')!); return cv }
    const cool = sheet(c => paintPool(c, 100, look === 'pond' ? '214,240,250' : '238,230,255', 0.2), 200)
    const near = (lit: boolean) => sheet(c => { c.scale(S, S); c.translate(M, M); paintNear(c, look, place, night, lit, M); if (!lit && this.o.moon !== false) { c.globalCompositeOperation = 'overlay'; c.fillStyle = 'rgba(236,232,255,.2)'; c.fillRect(-M, -M, SIZE + 2 * M, SIZE + 2 * M); c.globalCompositeOperation = 'source-over'; if (this.o.pools !== false) { c.globalAlpha = 0.42; const R = this.u * 0.95; for (const l of this.lamps) c.drawImage(cool, l.x - R, l.y - R, R * 2, R * 2) } } })
    const lit = near(true), warm = sheet(c => paintPool(c, 100, '255,255,255', 0.42), 200), R = this.reach, w = Math.ceil(R * 2 * S)
    const pools = this.lamps.map(l => sheet(c => { c.drawImage(warm, 0, 0, w, w); c.globalCompositeOperation = 'source-in'; c.scale(S, S); c.drawImage(lit, R - l.x - M, R - l.y - this.drop - M, SIZE + 2 * M, SIZE + 2 * M) }, w))
    return (this.art = { near: near(false), wide: null, pools })
  }
  private wide() {
    const A = this.paint(); if (A.wide) return A.wide
    const { make, look, place, night } = this.o, W = WIDE[look], half = 180 / W.z + 14, w = Math.round(half * 2 * WS), cv = make(w, w), c = cv.getContext('2d')!
    c.scale(WS, WS); c.translate(half - W.x, half - W.y); paintWide(c, look, place, night); return (A.wide = cv)
  }

  draw(c: Ctx, w: number, h: number) {
    const px = clamp((c.getTransform().a * w) / SIZE, 1, 2.6); if (Math.abs(px - this.S) > 0.02) { this.S = px; this.art = null; this.still.clear() }
    const o = this.o, A = this.paint(), W = WIDE[o.look], z = 1 / lerp(1, 1 / W.z, this.pull), P = NIGHTS[o.night], calm = !!o.calm
    const cx = lerp(180, W.x, this.pull), cy = lerp(180, W.y, this.pull), whole = (v: number) => (calm ? 0 : Math.round(v * 7 * (1 - this.pull) * this.S) / this.S), dx = whole(this.lean.x), dy = whole(this.lean.y)
    c.save(); c.scale(w / SIZE, h / SIZE); c.beginPath(); c.rect(0, 0, SIZE, SIZE); c.clip()
    c.translate(180, 180); c.scale(z, z); c.translate(-cx, -cy)
    if (this.pull > 0) { const cv = this.wide(), half = 180 / W.z + 14; c.drawImage(cv, W.x - half, W.y - half, half * 2, half * 2) }
    const fade = clamp(1 - this.pull * 8, 0, 1)
    if (fade > 0) {
      c.save(); c.globalAlpha = fade; c.translate(dx, dy)
      c.drawImage(A.near, -M, -M, SIZE + 2 * M, SIZE + 2 * M)
      if (o.look === 'pond') for (const f of this.koi) this.fish(c, f, P.near, P.mid)
      c.restore()
      if (o.moon === false) { c.save(); c.globalAlpha = fade * this.gloom * 0.62; c.fillStyle = P.near; c.fillRect(-M, -M, SIZE + 2 * M, SIZE + 2 * M); c.restore() }
      if (o.pools !== false && this.lamps.some(l => l.lit > 0 || l.pulse > 0)) this.light(c, A, fade, dx, dy)
    }
    if (this.pull > 0.15) this.sky(c, clamp((this.pull - 0.15) / 0.85, 0, 1))
    this.threads(c)
    for (const l of this.lamps) this.lamp(c, l)
    for (const p of this.pulses) this.spark(c, p)
    this.bits.draw(c, EYE)
    if (!calm) for (const l of this.lamps) if (!l.on && l.proud < 0.5) this.snore(c, l)
    c.restore()
  }

  /** The lamplit painting, let through wherever a pool falls: each lamp has its own round piece of it, cut out once. */
  private light(c: Ctx, A: NonNullable<GlowShow['art']>, fade: number, dx: number, dy: number) {
    const t = this.clock.t, calm = !!this.o.calm, R = this.reach
    c.save(); c.translate(dx, dy)
    for (const l of this.lamps) {
      const q = Math.max(l.lit, l.pulse * 0.7); if (q <= 0) continue
      const w = R * (0.55 + 0.45 * out(q)), y = l.y + this.drop
      c.globalAlpha = fade * clamp(q * 1.5, 0, 1) * (calm ? 1 : 0.95 + Math.sin(t * 2.1 + l.ph) * 0.05); c.drawImage(A.pools[l.i], l.x - w, y - w, w * 2, w * 2)
    }
    if (this.o.look === 'pond') for (const f of this.koi) { const k = this.lightAt(f.x, f.y); if (k > 0.05) { c.globalAlpha = fade * k; this.fish(c, f, ['#ff7a3d', '#fff4e6', '#ffb13d', '#ff9478'][f.c], ['#fff4e6', '#ff7a3d', '#fff4e6', '#fff4e6'][f.c]) } }
    else if (!calm) { c.globalAlpha = fade * this.lightAt(this.moth.x, this.moth.y); this.flutter(c) }
    c.restore()
  }
  private get reach() { return this.u * (this.o.look === 'windows' ? 0.98 : 0.94) }
  private get drop() { return this.o.look === 'windows' ? this.u * 0.1 : 0 }
  /** How well lit a spot is, so what swims or flies by shows only in the light. */
  private lightAt(x: number, y: number) { let k = 0; for (const l of this.lamps) if (l.lit > 0) k = Math.max(k, l.lit * clamp(1.9 - (Math.hypot(x - l.x, y - l.y) / this.reach) * 1.9, 0, 1)); return k }
  private fish(c: Ctx, f: { x: number; y: number; a: number; c: number }, col: string, spot: string) {
    const w = Math.sin(this.clock.t * 6 + f.c) * 0.3
    c.save(); c.translate(f.x, f.y); c.rotate(f.a); c.fillStyle = col
    c.save(); c.translate(-13, 0); c.rotate(w); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-13, -12, -19, -9); c.quadraticCurveTo(-13, 0, -19, 9); c.quadraticCurveTo(-13, 12, 0, 0); c.fill(); c.restore()
    for (const s of [-1, 1]) { c.save(); c.translate(3, s * 6); c.rotate(s * (0.9 + w * 0.5)); ball(c, -5, 0, 7, 3, col); c.restore() }
    ball(c, 0, 0, 17, 7.6, col); ball(c, -2, -1, 6, 4.6, spot); ball(c, 9, 1, 3.6, 4, spot); c.restore()
  }
  private flutter(c: Ctx) { const m = this.moth, f = Math.abs(Math.sin(this.clock.t * 17)); c.save(); c.translate(m.x, m.y); c.rotate(Math.sin(m.a) * 0.5); for (const s of [-1, 1]) { c.save(); c.scale(s * (0.35 + f * 0.65), 1); ball(c, 6, -3, 7, 5.4, '#c9713a'); ball(c, 5, 4, 5, 4, '#e59a58'); ball(c, 7, -3, 2.4, 2, '#fff3cf'); c.restore() } ball(c, 0, 0, 1.8, 6, '#7a4224'); c.restore() }

  private threads(c: Ctx) {
    const { look, n } = this.o, u = this.u, P = NIGHTS[this.o.night], calm = !!this.o.calm, t = this.clock.t
    const join = (a: Lamp, b: Lamp) => {
      const hot = this.aim !== null && !this.over && (this.aim === a.i || this.aim === b.i), p = this.pulses.find(q => (q.a === a.i && q.b === b.i) || (q.a === b.i && q.b === a.i)), shake = p && !calm ? Math.sin(p.t * 20) * 3 * (1 - p.t) : 0, side = a.y === b.y
      const go = () => { if (look === 'lanterns' && side) { const y = a.y - u * 0.43; c.moveTo(a.x, y); c.quadraticCurveTo((a.x + b.x) / 2, y + u * 0.13 + shake, b.x, y) } else if (look === 'pond') { c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2 + (side ? 0 : 5 + shake), (a.y + b.y) / 2 + (side ? 5 + shake : 0), b.x, b.y) } else { c.moveTo(a.x, a.y); c.lineTo(b.x + (side ? 0 : shake * 0.4), b.y) } }
      const wide = look === 'pond' ? 7 : look === 'windows' ? 6 : 3
      if (look !== 'lanterns') line(c, wide + 2.5, look === 'pond' ? P.leafDark : P.near, go)
      line(c, hot ? wide + 1 : wide, hot ? '#ffc83d' : look === 'pond' ? P.leaf : P.pale, go)
    }
    for (const l of this.lamps) { if (l.i % n < n - 1) join(l, this.lamps[l.i + 1]); if (l.i + n < n * n) join(l, this.lamps[l.i + n]) }
    // Once you can see what they hang from.
    if (look === 'lanterns' && this.pull > 0) for (let r = 0; r < n; r++) { const a = this.lamps[r * n], b = this.lamps[r * n + n - 1], y = a.y - u * 0.43; for (const [x0, x1] of [[-62, a.x], [b.x, 422]]) line(c, 3, P.pale, () => { c.moveTo(x0, y - (x0 < 0 ? 18 : 0)); c.quadraticCurveTo((x0 + x1) / 2, y + 8 + Math.sin(t + r) * 1.5, x1, y - (x0 < 0 ? 0 : 18)) }) }
  }
  private spark(c: Ctx, p: Pulse) {
    const a = this.lamps[p.a], b = this.lamps[p.b], k = ease(p.t), x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k)
    if (this.o.look === 'pond') { c.save(); c.globalAlpha = 1 - p.t * 0.6; line(c, 3, '#ffffffcc', () => { const r = this.u * (0.3 + k * 0.5), g = Math.atan2(b.y - a.y, b.x - a.x); c.arc(a.x, a.y, r, g - 0.5, g + 0.5) }); c.restore() }
    for (let i = 3; i >= 0; i--) { const q = Math.max(0, k - i * 0.09); ball(c, lerp(a.x, b.x, q), lerp(a.y, b.y, q), 5.4 - i, 5.4 - i, i ? '#ffd98a88' : '#fff6cf') }
    c.save(); c.translate(x, y); c.rotate(p.t * 3); star(c, 7, '#fff6cf'); c.restore()
  }
  private lamp(c: Ctx, l: Lamp) {
    const t = this.clock.t, age = t - l.born, calm = !!this.o.calm, born = calm ? 1 : clamp(age / 0.34, 0, 1); if (born <= 0) return
    const pop = born < 1 ? out(born) * (1 + Math.sin(born * Math.PI) * 0.16) : 1, s = (this.u / 100) * (this.o.look === 'pond' ? 1.06 : 0.98) * pop, breath = calm ? 0 : Math.sin(t * (l.on ? 2.6 : 1.7) + l.ph)
    const f: Face = { up: l.up, lit: Math.max(l.lit, l.pulse), sq: l.sq, x: l.look.x * clamp(l.up, 0, 1), y: l.look.y * clamp(l.up, 0, 1), blink: l.on ? l.blink : 0, wide: l.wide, proud: l.proud, tip: l.tip, cord: clamp(l.cord, -0.3, 1.3), breath, t: calm ? 0 : t }
    const near = this.aim === l.i && !this.over ? 1.05 : 1, bob = calm || this.o.look !== 'lanterns' ? 0 : l.on ? Math.sin(t * 3.4 + l.ph) * 1.6 : 0
    c.save(); c.translate(l.x, l.y + bob * (this.u / 100)); c.scale(s * near, s * near); this.figure(c, l, f); c.restore()
  }
  private figure(c: Ctx, l: Lamp, f: Face) {
    const { look, night } = this.o, P = NIGHTS[night], still = f.lit === l.on && l.pulse <= 0 && Math.abs(l.up - l.on) < 0.012 && Math.abs(l.tip) < 0.008 && Math.abs(l.sq) < 0.008 && Math.abs(l.cord) < 0.03 && this.pull < 0.02
    if (!still) return CAST[look](c, l.i, f, P)
    const R = 66, key = l.i * 2 + l.on, q = (this.u / 100) * this.S
    let cv = this.still.get(key)
    if (!cv) { cv = this.o.make(Math.ceil(R * 2 * q), Math.ceil(R * 2 * q)); const b = cv.getContext('2d')!; b.scale(q, q); b.translate(R, R); CAST[look](b, l.i, { up: l.on, lit: l.on, sq: 0, x: 0, y: 0, blink: 0, wide: 0, proud: 0, tip: 0, cord: 0, breath: 0, t: 0, part: 'body' }, P); this.still.set(key, cv) }
    c.save(); c.scale(1 + f.breath * 0.008, 1 + f.breath * 0.01); c.drawImage(cv, -R, -R, cv.width / q, cv.height / q); c.restore()
    CAST[look](c, l.i, { ...f, part: 'face' }, P)
  }
  private snore(c: Ctx, l: Lamp) {
    const k = (l.z % 4.2) / 1.5; if (k >= 1 || (l.z > 1.5 && (l.i * 7 + Math.floor(l.z / 4.2)) % 3)) return
    const u = this.u, side = l.i % 2 ? 1 : -1
    c.save(); c.globalAlpha = Math.sin(k * Math.PI); c.translate(l.x - side * u * (0.24 + k * 0.1), l.y - u * (0.2 + k * 0.26)); c.rotate(side * -0.2 + Math.sin(k * 5) * 0.15); const q = u * (0.055 + k * 0.05)
    line(c, u * 0.036, '#ffffff', () => { c.moveTo(-q, -q); c.lineTo(q, -q); c.lineTo(-q, q); c.lineTo(q, q) }); c.restore()
  }
  /** What was behind it all along: stars, the moon, and for a perfect one a shooting star. Over the pond, fireflies. */
  private sky(c: Ctx, k: number) {
    const t = this.o.calm ? 0 : this.clock.t, P = NIGHTS[this.o.night], full = this.full
    if (this.o.look === 'pond') {
      const g = full ? 26 : 12
      for (let i = 0; i < g; i++) { const s = this.stars[i], a = clamp((k - s.at * 0.6) * 3, 0, 1), x = 180 + ((s.x * 1.7 + i * 97) % 380) + Math.sin(t * 0.7 + s.ph) * 16, y = 180 + ((s.y * 2.3 + i * 61) % 380) + Math.cos(t * 0.6 + s.ph * 2) * 16, b = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.9 + s.ph)); c.save(); c.globalAlpha = a * b; ball(c, x, y, 13, 13, '#f4ff9a44'); ball(c, x, y, 4, 4, '#faffc4'); c.restore() }
      return
    }
    const inBoard = (x: number, y: number) => this.o.look === 'windows' ? x > -60 && x < 420 && y > -150 : x > -30 && x < 390 && y > 0
    for (const s of this.stars) { if (s.y > 330 || inBoard(s.x, s.y)) continue; c.save(); c.globalAlpha = clamp((k - s.at * 0.7) * 4, 0, 1) * (0.55 + 0.45 * Math.sin(t * 2 + s.ph)); c.translate(s.x, s.y); star(c, s.r * (full ? 2.6 : 1.9), '#fff6dc'); c.restore() }
    const y = lerp(160, this.o.look === 'windows' ? -66 : -58, out(k)), x = 498
    c.save(); c.globalAlpha = clamp(k * 2.5, 0, 1); c.translate(x, y); ball(c, 0, 0, 60, 60, '#fff3c81e'); ball(c, 0, 0, 40, 40, '#fff3c8'); ball(c, 11, -12, 7, 6, '#f0dca0'); ball(c, -20, 14, 5, 4, '#f0dca0')
    for (const e of [-1, 1]) line(c, 3, '#8a6a3c', () => { c.moveTo(e * 13 - 6, 2); c.quadraticCurveTo(e * 13, 8, e * 13 + 6, 2) }); line(c, 3, '#8a6a3c', () => { c.moveTo(-6, 15); c.quadraticCurveTo(0, 20, 6, 15) })
    if (full) { c.fillStyle = P.cap[0]; c.beginPath(); c.moveTo(-32, -24); c.quadraticCurveTo(-4, -74, 40, -46); c.quadraticCurveTo(58, -30, 54, -4); c.quadraticCurveTo(44, -26, 32, -24); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-37, -29, 74, 11, 6); c.fill(); ball(c, 54, 2, 8, 8, '#fff') }
    c.restore()
    if (this.streak >= 0) { const q = this.streak, sx = lerp(-190, 330, q), sy = lerp(-150, -96, q) + q * q * 60; c.save(); c.globalAlpha = Math.sin(q * Math.PI); for (let i = 0; i < 9; i++) ball(c, sx - i * 13, sy - i * 4, 6 - i * 0.6, 6 - i * 0.6, i ? '#fff3c866' : '#fff'); c.translate(sx, sy); c.rotate(q * 6); star(c, 12, '#fff6dc'); c.restore() }
  }
}
