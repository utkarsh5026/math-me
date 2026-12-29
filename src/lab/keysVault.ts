import { ball, drawPi, line, star, type Ctx, type Look, type Mood } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { makeCanvas, type Show } from '../components/show/stage'
import { LOOKS } from '../components/KeysPieces'
import { PALETTE } from '../components/ui'

/**
 * Lab only: three looks for Keys (docs/feel/games-2-lift.md). One base holds
 * what every look shares (the keys that fly in, when each thing happens) and
 * each look says where its locks are and draws itself. The page asks
 * src/lib/keys.ts first; a show only stages the answer.
 */
export const W = 360, H = 300
const TAU = Math.PI * 2, INK = '#2a1f5c'
export type Tell = 'pick' | 'in' | 'turn' | 'bolt' | 'bend' | 'jam' | 'spit' | 'bar' | 'barUp' | 'spin' | 'slam' | 'shut' | 'swing' | 'light' | 'step' | 'done' | 'bump'
type P = { x: number; y: number }
/** Where a key goes in: its tip, and which way it points (0 is to the right). */
type Hole = P & { a: number }
interface Held { i: number; lock: number; side: 0 | 1; from: P; fly: number; inn: number; turn: number; bend: number; jig: number; gone: number; spit: boolean }

const back = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], col: string | CanvasGradient) => { rr(c, x, y, w, h, r); c.fillStyle = col; c.fill() }
const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string) => { c.font = `700 ${px}px Fredoka, "Nunito", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.06) }
const tick = (c: Ctx, x: number, y: number, s: number, col: string) => line(c, s * 0.32, col, () => { c.moveTo(x - s * 0.6, y); c.lineTo(x - s * 0.15, y + s * 0.45); c.lineTo(x + s * 0.65, y - s * 0.45) })

const SHAPES: Record<string, string> = {
  star: 'M12 2.8 14.7 8.6 21 9.3 16.3 13.6 17.6 19.9 12 16.7 6.4 19.9 7.7 13.6 3 9.3 9.3 8.6z',
  heart: 'M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z',
  moon: 'M15.5 3.2a8.8 8.8 0 1 0 5.3 13.5A7.2 7.2 0 0 1 15.5 3.2z',
  drop: 'M12 2.8c4.3 5.2 6.5 8.6 6.5 11.7a6.5 6.5 0 0 1-13 0c0-3.1 2.2-6.5 6.5-11.7z',
  diamond: 'M12 2.5 20.5 12 12 21.5 3.5 12z', triangle: 'M12 3.5 21 19.5 3 19.5z', circle: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z',
}
const paths = new Map<string, Path2D>()
const shape = (n: string) => { let p = paths.get(n); if (!p) paths.set(n, p = new Path2D(SHAPES[n])); return p }

/** A key with its tip at (0, 0) and its bow at the left, turned about its own shaft and bent. */
function drawKey(c: Ctx, i: number, turn: number, bend: number, a: number) {
  const { shape: s, tone } = LOOKS[i % LOOKS.length], [face, side] = PALETTE[tone], k = Math.cos(turn)
  c.save(); c.scale(1, Math.sign(k || 1) * Math.max(0.2, Math.abs(k)))
  const shaft = (dy: number, w: number, col: string) => line(c, w, col, () => { c.moveTo(-34, dy); c.quadraticCurveTo(-14, dy, -2, dy + bend * 16) })
  shaft(2.5, 8, side); shaft(0, 7, face)
  c.save(); c.translate(-2, bend * 16); c.rotate(bend * 0.9); box(c, -7, 2, 5, 9, 1.5, side); box(c, -15, 2, 5, 7, 1.5, side); c.restore()
  ball(c, -42, 3, 15, 15, side); ball(c, -42, 0, 15, 15, face)
  // The picture stays the right way up, whichever way the key points.
  c.translate(-42, 0); c.rotate(-a); c.scale(0.86, 0.86); c.translate(-12, -12)
  c.fillStyle = '#fff'; c.fill(shape(s)); c.strokeStyle = 'rgb(42 31 92 / .35)'; c.lineWidth = 1.2; c.stroke(shape(s))
  c.restore()
}

export const PRIZES = ['a heap of gold', 'a giant cake', 'a sleepy dragon', 'a rubber duck'] as const
const heap = (c: Ctx, w: number, h: number) => {
  for (let r = 0; r < 4; r++) for (let i = 0, n = 7 - r * 2; i < n; i++) {
    const x = ((i - (n - 1) / 2) / 3.4) * w * 0.5 + (r % 2) * 2, y = -r * h * 0.25 - 5
    ball(c, x, y + 3, 9, 6, '#c98a00'); ball(c, x, y, 9, 6, '#ffc83d'); ball(c, x - 2, y - 1, 4, 2.2, '#fff0b0')
  }
}
/** What was locked away, standing at (0, 0), about 90 units tall. */
export function drawPrize(c: Ctx, kind: number, t: number) {
  ball(c, 0, 2, 52, 9, 'rgb(60 20 40 / .25)')
  if (kind === 0) {
    heap(c, 90, 62)
    const gem = (x: number, y: number, s: number, a: string, b: string) => { c.fillStyle = b; c.beginPath(); c.moveTo(x - s, y - s * 0.3); c.lineTo(x, y + s); c.lineTo(x + s, y - s * 0.3); c.lineTo(x + s * 0.5, y - s * 0.9); c.lineTo(x - s * 0.5, y - s * 0.9); c.closePath(); c.fill(); c.fillStyle = a; c.beginPath(); c.moveTo(x - s * 0.5, y - s * 0.3); c.lineTo(x, y + s); c.lineTo(x + s * 0.5, y - s * 0.3); c.closePath(); c.fill() }
    gem(0, -66, 15, '#ffb3cf', '#ff6b9d'); gem(-31, -26, 9, '#bdf0ff', '#2a9fd6'); gem(30, -24, 9, '#c9f7e5', '#22c493')
    c.save(); c.translate(18, -74 + Math.sin(t * 3) * 2); c.rotate(t); star(c, 6 + Math.sin(t * 6) * 2, '#fff'); c.restore()
  } else if (kind === 1) {
    const tier = (w: number, y: number, h: number, a: string, b: string) => { box(c, -w, y - h, w * 2, h, 7, b); box(c, -w, y - h, w * 2, h - 5, 7, a); c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const x = -w + (i + 0.5) * (w / 2.5); rr(c, x - w / 5, y - h - 2, w / 2.5, 10 + (i % 2) * 5, 5); c.fill() } }
    tier(48, 0, 32, '#ff8fb8', '#d65a8a'); tier(34, -30, 28, '#ffc83d', '#d99a00'); tier(20, -56, 22, '#6fd3ff', '#2a9fd6')
    for (const x of [-11, 0, 11]) { box(c, x - 2, -94, 4, 15, 2, '#7b61ff'); ball(c, x, -99 + Math.sin(t * 9 + x), 3.4, 6, '#ffa03d'); ball(c, x, -98, 1.7, 3, '#fff2b8') }
  } else if (kind === 2) {
    const b = Math.sin(t * 2) * 1.5
    line(c, 13, '#138a66', () => { c.moveTo(20, -10); c.quadraticCurveTo(62, -2, 54, -32) }); ball(c, 54, -36, 7, 9, '#ffc83d')
    ball(c, 8, -25, 37, 25 + b, '#138a66'); ball(c, 8, -28, 36, 24 + b, '#22c493')
    for (let i = 0; i < 4; i++) { c.fillStyle = '#ffc83d'; c.beginPath(); c.moveTo(-8 + i * 13, -47 - b); c.lineTo(0 + i * 13, -62 - b + Math.abs(i - 1) * 3); c.lineTo(6 + i * 13, -45 - b); c.closePath(); c.fill() }
    ball(c, -30, -24, 25, 20, '#138a66'); ball(c, -30, -27, 25, 20, '#22c493'); ball(c, -41, -18, 13, 9, '#7ee8c4')
    for (const x of [-45, -37]) ball(c, x, -20, 1.8, 2.2, INK)
    for (const x of [-38, -20]) line(c, 3, INK, () => { c.moveTo(x - 5, -33); c.quadraticCurveTo(x, -28, x + 5, -33) })
    for (const d of [0, 0.5]) { const k = (t * 0.4 + d) % 1; c.globalAlpha = 1 - k; text(c, 'z', -54 - k * 16, -40 - k * 34, 13 + k * 9, '#fff'); c.globalAlpha = 1 }
  } else {
    c.save(); c.translate(0, Math.sin(t * 3) * 2); c.rotate(Math.sin(t * 2.2) * 0.04)
    ball(c, 6, -22, 46, 25, '#d99a00'); ball(c, 6, -26, 46, 25, '#ffd84d'); c.fillStyle = '#ffd84d'; c.beginPath(); c.moveTo(36, -40); c.lineTo(63, -56); c.lineTo(50, -22); c.closePath(); c.fill()
    ball(c, -16, -66, 26, 25, '#ffd84d'); ball(c, 14, -28, 22, 13, '#f0b90b')
    ball(c, -41, -61, 13, 6, '#ff8a3d'); ball(c, -40, -57, 11, 4, '#d6602e'); ball(c, -23, -72, 5.5, 6.5, INK); ball(c, -25, -74, 2, 2.4, '#fff')
    c.restore()
  }
}

const eye: Eye = { cos: 1, p: (x, y, z = 0) => ({ x: x * 34, y: (y - z) * 34, f: 34 }) }

export abstract class VaultShow implements Show {
  protected clock = new Clock()
  protected bits = new Bits(Math.random)
  protected locks: number[] = []
  protected open: boolean[] = []
  /** How far each bolt is pulled back: 0 shut, 1 open. */
  protected pull: number[] = []
  protected drop: number[] = []
  protected held: Held[] = []
  protected sel = 0
  protected trouble: number[] = []
  protected label: { lock: number; s: string } | null = null
  protected wheel = 0
  protected bar = 0
  /** The door: 0 shut, 1 as open as it goes. */
  protected door = 0
  protected glow = 0
  protected mood: Mood = 'ok'
  protected look: Look = { x: 0, y: 0 }
  protected hop = 0
  protected ending = false
  /** Two keys are being tried, and nobody has moved on yet. */
  private staging = false
  prize = 0
  dark = false
  private readonly tell: (e: Tell) => void
  constructor(tell: (e: Tell) => void) { this.tell = tell }
  set calm(v: boolean) { this.clock.calm = v; this.bits.calm = v }
  get calm() { return this.clock.calm }

  abstract spot(l: number): P & { w: number; h: number }
  protected abstract hole(l: number, side: 0 | 1): Hole
  protected abstract scene(c: Ctx): void
  /** How the door opens, starting `at` seconds from now. */
  protected abstract opening(at: number): void
  protected say(e: Tell) { this.tell(e) }
  protected puff(x: number, y: number, n: number, k: 'chip' | 'puff' | 'star' | 'paper', cols: readonly string[], speed = 3, r = 0.16, life = 0.6) { this.bits.spray(k, n, x / 34, H / 34, (H - y) / 34, speed, cols, r, life) }

  deal(locks: number[]) {
    this.clock.clear(); this.bits.clear(); this.locks = locks; this.open = locks.map(() => false); this.pull = locks.map(() => 0); this.held = []; this.label = null; this.trouble = []
    this.door = this.glow = this.bar = this.wheel = 0; this.ending = this.staging = false; this.mood = 'ok'; this.prize = (this.prize + 1) % PRIZES.length
    this.drop = locks.map(() => (this.calm ? 1 : 0))
    if (!this.calm) locks.forEach((_, l) => this.clock.act(0.1 + l * 0.09, 0.3, k => { this.drop[l] = back(k) }))
  }
  /** Lab only: start with some locks open already. */
  sync(shut: readonly number[]) { this.open = this.locks.map((_, l) => !shut.includes(l)); this.settle() }
  /** Whatever still plays jumps to its end, so the next move never waits. */
  protected settle() {
    this.clock.clear(); this.staging = false; this.mood = 'ok'; this.held = []; this.label = null; this.pull = this.open.map(o => (o ? 1 : 0)); this.drop = this.drop.map(() => 1)
  }
  select(l: number) { this.sel = l; this.look = { x: clamp((this.spot(l).x - 180) / 90, -1, 1), y: -0.3 } }
  /** The keys picked so far: the first waits at its keyhole. */
  pick(picks: readonly number[], from: (i: number) => P) {
    if (this.staging) { if (!picks.length) return; this.settle() }
    this.held = this.held.filter(h => picks.includes(h.i))
    picks.forEach((i, n) => {
      if (this.held.some(h => h.i === i)) return
      const side = this.held.some(h => h.side === 0) ? 1 : 0
      const h: Held = { i, lock: this.sel, side: n === 0 ? 0 : side as 0 | 1, from: from(i), fly: this.calm ? 1 : 0, inn: 0, turn: 0, bend: 0, jig: 0, gone: 0, spit: false }
      this.held.push(h); if (!this.calm) this.clock.act(0, 0.17, k => { h.fly = out(k) })
    })
  }
  good(lock: number, worn: readonly number[], left: number) {
    const c = this.clock, hs = this.held
    this.staging = true; this.open[lock] = true; this.mood = 'happy'
    c.act(0.17, 0.12, k => { for (const h of hs) h.inn = ease(k) }, () => this.say('in'))
    c.act(0.32, 0.2, k => { for (const h of hs) h.turn = this.calm ? 0 : ease(k) * Math.PI }, () => this.say('turn'))
    c.at(0.52, () => { this.say('bolt'); c.freeze(0.06); c.jolt(0.5); const s = this.spot(lock); this.puff(s.x, s.y, 8, 'star', ['#ffc83d', '#fff', '#22c493'], 3.4, 0.2) })
    c.act(0.52, 0.2, k => { this.pull[lock] = this.calm ? 1 : back(k) })
    for (const h of hs) if (worn.includes(h.i)) c.act(0.68, 0.14, k => { h.bend = ease(k) }, () => this.say('bend'))
    const go = hs.some(h => worn.includes(h.i)) ? 0.86 : 0.7
    c.act(go, 0.3, k => { for (const h of hs) { h.inn = 1 - out(Math.min(1, k * 3)); h.gone = k } })
    c.at(go + 0.31, () => { this.held = []; this.staging = false; if (!this.ending && !this.bar) this.mood = 'ok' })
    if (left === 0) { this.ending = true; this.opening(0.8) }
  }
  bad(lock: number, sum: number) {
    const c = this.clock, hs = this.held
    this.staging = true
    c.act(0.17, 0.09, k => { for (const h of hs) h.inn = k * 0.6 })
    c.at(0.26, () => { this.say('jam'); this.mood = 'shock'; this.label = { lock, s: `${sum} is ${sum > this.locks[lock] ? 'too high' : 'too low'}` }; c.jolt(0.35) })
    c.act(0.26, 0.3, k => { for (const h of hs) h.jig = this.calm ? 0 : Math.sin(k * 34) * (1 - k * 0.4) })
    c.at(0.58, () => { this.say('spit'); for (const h of hs) { h.spit = true; const s = this.hole(lock, h.side); this.puff(s.x, s.y, 4, 'puff', ['#ffffffcc'], 1.6, 0.2, 0.4) } })
    c.act(0.58, 0.45, k => { for (const h of hs) { h.jig = 0; h.inn = 0; h.gone = k } })
    c.at(1.04, () => { this.held = []; this.mood = 'ok' }); c.at(1.7, () => { this.label = null; this.staging = false })
  }
  /** No way to open the rest any more. */
  stuck(trouble: readonly number[]) {
    const c = this.clock; this.trouble = [...trouble]
    c.act(0.85, 0.22, k => { this.bar = this.calm ? 1 : k * k }, () => { this.mood = 'shock' })
    c.at(1.07, () => { this.say('bar'); c.freeze(0.08); c.jolt(1); this.mood = 'scared'; this.barHit() })
  }
  protected barHit() { this.puff(70, 160, 6, 'chip', ['#ffc83d', '#8a7f9e'], 3); this.puff(290, 160, 6, 'chip', ['#ffc83d', '#8a7f9e'], 3) }
  takeBack(lock: number) {
    this.settle(); this.open[lock] = false; this.trouble = []; this.mood = 'ok'; this.say('barUp')
    this.clock.act(0, 0.25, k => { this.bar = 1 - ease(k); this.pull[lock] = 1 - ease(k) }); this.clock.at(0.25, () => this.say('slam'))
  }
  lose() {
    const c = this.clock; c.clear(); this.staging = false; this.held = []; this.label = null; const from = [...this.pull], w = this.wheel
    this.mood = 'scared'; this.say('spin'); c.act(0, 0.6, k => { this.wheel = w - ease(k) * 9 })
    const slam = (l: number) => { c.act(0.35 + l * 0.09, 0.08, k => { this.pull[l] = from[l] * (1 - k) - 0.25 * Math.sin(k * Math.PI) }); c.at(0.43 + l * 0.09, () => { this.say('slam'); c.jolt(0.5) }) }
    this.locks.forEach((_, l) => slam(l))
    const end = 0.5 + this.locks.length * 0.09
    this.open = this.open.map(() => false)
    c.at(end, () => { this.say('shut'); c.jolt(1.1); this.mood = 'dizzy'; this.puff(180, 280, 10, 'puff', ['#ffffffaa'], 2.4, 0.4, 0.7) })
  }
  /** A tap once it opens goes straight to the end. */
  skip() { if (this.ending) this.clock.hurry = true }
  bump() { this.clock.jolt(0.2); this.say('bump') }

  update(dt: number) {
    // A hurried ending runs several clocks' worth at once.
    const d = this.clock.tick(this.clock.hurry ? dt * 3 : dt)
    if (!this.clock.busy) this.clock.hurry = false
    this.bits.update(d); this.hop = this.mood === 'happy' && !this.calm ? Math.abs(Math.sin(this.clock.t * 9)) * 12 : this.hop * 0.8
    const t = this.clock.t; this.look.shut = !this.calm && t % 3.7 < 0.12
  }
  draw(c: Ctx, w: number) {
    c.save(); c.scale(w / W, w / W); c.clearRect(0, 0, W, H)
    const s = this.clock.shake * 5, t = this.clock.t
    c.save(); if (s > 0.05) c.translate(Math.sin(t * 71) * s, Math.cos(t * 59) * s)
    this.scene(c); this.bits.draw(c, eye); c.restore()
    if (this.label) this.drawLabel(c)
    this.bits.drawWords(c, eye, W, H); c.restore()
  }
  protected drawLabel(c: Ctx) {
    const { lock, s } = this.label!, p = this.spot(lock), w = s.length * 8.6 + 18, x = clamp(p.x, w / 2 + 4, W - w / 2 - 4), y = Math.max(15, p.y - p.h / 2 - 17)
    box(c, x - w / 2, y - 12, w, 28, 13, '#b8324a'); box(c, x - w / 2, y - 13, w, 26, 13, '#ff6b6b'); text(c, s, x, y, 16, '#fff')
  }
  protected drawKeys(c: Ctx, lock: number) {
    for (const h of this.held) {
      if (h.lock !== lock) continue
      const o = this.hole(lock, h.side), wait = 15 * (1 - h.inn) - 18 * h.inn, tx = o.x - Math.cos(o.a) * wait, ty = o.y - Math.sin(o.a) * wait
      let x = lerp(h.from.x, tx, h.fly), y = lerp(h.from.y, ty, h.fly) - Math.sin(h.fly * Math.PI) * 26, a = o.a + (1 - h.fly) * 1.2
      if (h.gone > 0) { const g = h.gone, d = h.side ? 1 : -1; if (h.spit) { x += d * g * 60; y += -90 * g + 330 * g * g; a += d * g * 7 } else { y += 260 * g * g; x += d * 16 * g } }
      c.save(); c.translate(x, y); c.rotate(a + h.jig * 0.16)
      // A key put in from the right points left: mirrored, so its teeth hang down too.
      if (Math.cos(a) < -0.5 && !h.gone) { c.scale(1, -1); drawKey(c, h.i, h.turn, h.bend, -a) } else drawKey(c, h.i, h.turn, h.bend, a)
      c.restore()
    }
  }
  /** A number plate with a keyhole on each side. */
  protected plate(c: Ctx, l: number, x: number, y: number, s = 1) {
    const on = this.open[l] && this.pull[l] > 0.3, bad = this.trouble.includes(l) || this.label?.lock === l
    const [face, side, ink] = on ? PALETTE.mint : bad ? PALETTE.coral : l === this.sel && !this.bar ? PALETTE.sun : ['#fffaf0', '#cfc3dd', INK]
    c.save(); c.translate(x, y); const k = (this.drop[l] ?? 1) * s * (l === this.sel && !on ? 1.08 : 1); c.scale(k, k)
    for (const d of [-1, 1]) { ball(c, d * 27, 2, 8, 10, side); ball(c, d * 28, 1, 4, 5.5, INK) }
    box(c, -28, -19, 56, 45, 13, side); box(c, -28, -22, 56, 43, 13, face)
    if (on) tick(c, 0, -1, 20, ink); else text(c, String(this.locks[l]), 0, 0, 29, ink)
    c.restore()
  }
  protected pi(c: Ctx, x: number, y: number, s: number, back = 0) {
    c.save(); c.translate(x, y); ball(c, 0, 0, 26 * s, 6 * s, 'rgb(40 20 60 / .22)'); c.translate(0, -this.hop); c.scale(s, s)
    drawPi(c, { mood: this.mood, look: this.look, t: this.clock.t, up: this.mood === 'happy' ? 1 : 0, swing: back } as Parameters<typeof drawPi>[1]); c.restore()
  }
}

// ---------- a round door that turns on a hinge ----------

type Pt3 = (x: number, y: number, z: number) => { x: number; y: number; f: number }
/** A thick round door, hinged at its left, turned by `th` (towards you when positive). Its two faces are pictures, pasted on in strips, which is exact for a turn about an upright hinge. */
function swingDoor(c: Ctx, cam: Pt3, eyeAt: { z: number }, R: number, T: number, th: number, front: HTMLCanvasElement, rear: HTMLCanvasElement, rim: string, rim2: string) {
  const cs = Math.cos(th), sn = Math.sin(th), at = (u: number, v: number, h: number) => cam(-R + u * cs - h * sn, v, u * sn + h * cs)
  const N = 48
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, m = (a + b) / 2, u = R + R * Math.cos(m), v = R * Math.sin(m)
    if (Math.cos(m) * (cs * -(-R + u * cs) + sn * (eyeAt.z - u * sn)) - Math.sin(m) * v <= 0) continue
    const q = [at(R + R * Math.cos(a), R * Math.sin(a), 0), at(R + R * Math.cos(b), R * Math.sin(b), 0), at(R + R * Math.cos(b), R * Math.sin(b), -T), at(R + R * Math.cos(a), R * Math.sin(a), -T)]
    if (q.some(p => p.f <= 0)) continue
    c.beginPath(); q.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = c.strokeStyle = i % 4 < 2 ? rim : rim2; c.lineWidth = 1; c.fill(); c.stroke()
  }
  const showsFront = -sn * R + cs * eyeAt.z > 0, pic = showsFront ? front : rear, h = showsFront ? 0 : -T, S = 150, sw = pic.width / S
  const loop = Array.from({ length: 72 }, (_, i) => at(R + (R - 0.6) * Math.cos((i / 72) * TAU), (R - 0.6) * Math.sin((i / 72) * TAU), h))
  if (loop.some(p => p.f <= 0)) return
  c.save(); c.beginPath(); loop.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = rim2; c.fill(); c.clip()
  for (let i = 0; i < S; i++) {
    const p = at((i / S) * 2 * R, 0, h), q = at(((i + 1) / S) * 2 * R, 0, h), f = (p.f + q.f) / 2
    if (p.f <= 0 || q.f <= 0) continue
    c.drawImage(pic, i * sw, 0, sw, pic.height, Math.min(p.x, q.x) - 0.4, (p.y + q.y) / 2 - R * f, Math.abs(q.x - p.x) + 0.8, 2 * R * f)
  }
  c.restore()
}
const picture = (R: number, go: (c: Ctx) => void) => { const cv = makeCanvas(R * 5, R * 5), c = cv.getContext('2d')!; c.scale(2.5, 2.5); c.translate(R, R); go(c); return cv }

const RING: Record<number, [number, number][]> = {
  2: [[0, -66], [0, 66]], 3: [[-62, -50], [62, -50], [0, 68]], 4: [[-61, -56], [61, -56], [-61, 56], [61, 56]],
}
const BOLTS: Record<number, number[]> = { 0: [], 2: [-90, 90], 3: [-140, -40, 90], 4: [-140, -40, 140, 40] }

function wheelArt(c: Ctx, r: number, a: number, face: string, side: string) {
  c.save(); c.translate(0, 3); c.rotate(a)
  const spokes = (col: string) => { for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * TAU) / 4); line(c, 7, col, () => { c.moveTo(0, 0); c.lineTo(r + 5, 0) }); ball(c, r + 6, 0, 5.5, 5.5, col); c.restore() } ; c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, r * 0.72, 0, TAU); c.stroke() }
  spokes(side); c.rotate(-a); c.translate(0, -3); c.rotate(a); spokes(face); ball(c, 0, 0, 9, 9, side); ball(c, 0, -1, 7, 7, '#fff2c4'); c.restore()
}

// ---------- A: the big vault ----------

export class BigVault extends VaultShow {
  private readonly R = 114
  private readonly O = { x: 180, y: 148 }
  private pics: [HTMLCanvasElement, HTMLCanvasElement] | null = null
  spot(l: number) { const [x, y] = RING[this.locks.length][l]; return { x: 180 + x, y: 148 + y, w: 62, h: 52 } }
  protected hole(l: number, side: 0 | 1): Hole { const s = this.spot(l); return { x: s.x + (side ? 30 : -30), y: s.y, a: side ? Math.PI : 0 } }
  override deal(l: number[]) { super.deal(l); this.pics = null }
  protected opening(at: number) {
    const c = this.clock, w = this.wheel
    c.at(at, () => { this.say('spin'); this.mood = 'happy' })
    c.act(at, 0.4, k => { this.wheel = w + k * k * 11 })
    c.at(at + 0.4, () => { this.pics = [picture(this.R, x => this.face(x)), picture(this.R, x => this.rear(x))]; this.say('swing'); c.freeze(0.07); c.jolt(0.8) })
    c.act(at + 0.4, 0.62, k => { this.door = this.calm ? 1 : k < 0.25 ? (k / 0.25) ** 2 * 0.12 : 0.12 + 0.88 * out((k - 0.25) / 0.75); this.glow = this.door })
    c.at(at + 0.62, () => { this.say('light'); this.puff(180, 170, 24, 'paper', ['#ffc83d', '#ff8fb8', '#6fd3ff', '#b8f28c'], 6, 0.24, 1.3); this.puff(180, 150, 10, 'star', ['#fff', '#ffc83d'], 5, 0.26, 0.9) })
    c.at(at + 1.1, () => this.say('done'))
  }
  private face(c: Ctx) {
    const R = this.R, g = c.createRadialGradient(-34, -44, 10, 0, 0, R)
    g.addColorStop(0, '#e9ddff'); g.addColorStop(0.6, '#c9b8ff'); g.addColorStop(1, '#a893ee')
    ball(c, 0, 0, R, R, '#8b74dc'); ball(c, 0, 0, R - 4, R - 4, g)
    c.strokeStyle = '#9a85e6'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R - 17, 0, TAU); c.stroke()
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; ball(c, Math.cos(a) * (R - 10), Math.sin(a) * (R - 10) + 1, 3.4, 3.4, '#7c66cf'); ball(c, Math.cos(a) * (R - 10), Math.sin(a) * (R - 10), 2.8, 2.8, '#f3ecff') }
    BOLTS[this.locks.length].forEach((d, l) => {
      const k = this.pull[l]; c.save(); c.rotate((d * Math.PI) / 180)
      box(c, R - 24 - k * 24, -9, 44, 21, 6, '#a87400'); box(c, R - 24 - k * 24, -11, 44, 19, 6, this.open[l] && k > 0.3 ? '#7fe3bf' : '#ffd766'); box(c, R - 20 - k * 24, -8, 34, 4, 2, '#ffffff88')
      box(c, R - 28, -15, 12, 32, 4, '#6d57c2'); box(c, R - 28, -16, 12, 29, 4, '#8b74dc'); c.restore()
    })
    wheelArt(c, 27, this.wheel, '#ffc83d', '#b97f00')
    this.locks.forEach((_, l) => { const [x, y] = RING[this.locks.length][l]; this.plate(c, l, x, y) })
  }
  private rear(c: Ctx) {
    const R = this.R; ball(c, 0, 0, R, R, '#6d57c2'); ball(c, 0, 0, R - 6, R - 6, '#a893ee')
    for (const d of BOLTS[this.locks.length]) { c.save(); c.rotate(Math.PI - (d * Math.PI) / 180); box(c, 16, -5, R - 40, 10, 4, '#ffd766'); c.restore() }
    for (const [x, y, r] of [[0, 0, 34], [-34, 40, 20], [38, -34, 22]]) { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; ball(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 6, 6, '#d99a00') } ball(c, x, y, r, r, '#ffc83d'); ball(c, x, y, r * 0.4, r * 0.4, '#b97f00') }
  }
  protected scene(c: Ctx) {
    const { x: ox, y: oy } = this.O, R = this.R, dark = this.dark, t = this.clock.t
    // The wall, in big blocks.
    box(c, -9, -9, W + 18, H + 18, 0, dark ? '#4a3350' : '#ffe6cf')
    for (let r = 0; r < 7; r++) for (let i = -1; i < 6; i++) box(c, i * 72 + (r % 2) * 36 + 2, r * 46 - 6, 68, 42, 9, dark ? '#573d5c' : '#fff1e0')
    box(c, -9, 276, W + 18, 40, 0, dark ? '#38253e' : '#f2c9a4')
    ball(c, ox, oy + 9, R + 25, R + 25, dark ? '#2c1b33' : '#d9a479'); ball(c, ox, oy, R + 25, R + 25, '#ffa76b'); ball(c, ox, oy, R + 14, R + 14, '#d6702e')
    // Each bolt has a socket in the frame, and a lamp that says whether it still holds.
    BOLTS[this.locks.length].forEach((d, l) => { const a = (d * Math.PI) / 180; c.save(); c.translate(ox, oy); c.rotate(a); box(c, R - 2, -14, 24, 28, 5, '#8a3d12'); c.restore(); const b = a + 0.24, x = ox + Math.cos(b) * (R + 19), y = oy + Math.sin(b) * (R + 19), on = this.pull[l] > 0.5; ball(c, x, y, 5.5, 5.5, '#8a3d12'); ball(c, x, y, 4, 4, on ? '#4ff0b4' : '#ff6b6b') })
    const D = 560, cam: Pt3 = (x, y, z) => { const f = D / (D - z); return { x: ox + x * f, y: oy + y * f, f } }
    if (this.door > 0) {
      c.save(); c.beginPath(); c.arc(ox, oy, R, 0, TAU); c.clip()
      // The room: a tube going away, then a floor and a bright back wall.
      const rings = ['#7a3b1e', '#a9552b', '#d98142', '#ffc067']; rings.forEach((col, i) => { const p = cam(0, 0, -i * 34); ball(c, p.x, p.y, R * p.f, R * p.f, col) })
      const g = c.createRadialGradient(ox, oy, 6, ox, oy, R * 0.86); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.7, '#ffe28a'); g.addColorStop(1, '#ffc067')
      ball(c, ox, oy, R * 0.8, R * 0.8, g)
      c.globalAlpha = 0.5; for (let i = 0; i < 10; i++) { const a = i * 0.628 + t * 0.35; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(a) * 160, oy + Math.sin(a) * 160); c.lineTo(ox + Math.cos(a + 0.22) * 160, oy + Math.sin(a + 0.22) * 160); c.fill() } c.globalAlpha = 1
      ball(c, ox, oy + R * 0.98, R * 1.1, R * 0.42, '#e59a4c'); ball(c, ox, oy + R * 1.02, R * 1.1, R * 0.42, '#f4b25f')
      const k = 0.5 + 0.7 * back(clamp((this.door - 0.35) / 0.65, 0, 1)); c.save(); c.translate(ox, oy + R * 0.72); c.scale(k, k); drawPrize(c, this.prize, t); c.restore()
      c.restore()
      // Light falling out of the doorway onto the floor.
      c.globalAlpha = this.glow * 0.45; c.fillStyle = '#fff3b0'; c.beginPath(); c.moveTo(ox - 60, 262); c.lineTo(ox + 60, 262); c.lineTo(ox + 130, H); c.lineTo(ox - 130, H); c.fill(); c.globalAlpha = 1
      if (this.pics) swingDoor(c, cam, { z: D }, R, 30, this.door * 1.92, this.pics[0], this.pics[1], '#f3ecff', '#b7a3f5')
    } else {
      c.save(); c.translate(ox, oy); ball(c, 0, 7, R, R, '#5b45ad'); this.face(c); c.restore()
      this.drawHeld(c)
      if (this.bar > 0) { const y = lerp(-40, oy, this.bar); for (const x of [30, 330]) { box(c, x - 13, oy - 22, 26, 48, 6, '#57468a'); box(c, x - 13, oy - 24, 26, 46, 6, '#8b7bc0') } box(c, 14, y - 9, 332, 27, 8, '#8c2f3a'); box(c, 14, y - 14, 332, 27, 8, '#ff6b6b'); for (let i = 0; i < 9; i++) box(c, 24 + i * 37, y - 10, 16, 19, 3, '#fff') }
    }
    this.pi(c, 326, 292, 0.62)
  }
  /** The keys, with their own lock's plate over their tips. */
  private drawHeld(c: Ctx) { for (const l of new Set(this.held.map(h => h.lock))) { this.drawKeys(c, l); const s = this.spot(l); this.plate(c, l, s.x, s.y) } }
}

// ---------- B: the door is somebody ----------

export class Muncher extends VaultShow {
  private get step() { return 58 }
  spot(l: number) { const n = this.locks.length; return { x: 180 + (l - (n - 1) / 2) * this.step, y: 168, w: 54, h: 58 } }
  protected hole(l: number, side: 0 | 1): Hole { const s = this.spot(l); return { x: s.x + (side ? 11 : -11), y: 196, a: -Math.PI / 2 + (side ? -0.3 : 0.3) } }
  protected opening(at: number) {
    const c = this.clock, w = this.wheel
    c.at(at, () => { this.say('spin') }); c.act(at, 0.35, k => { this.wheel = w + k * k * 9 })
    c.at(at + 0.35, () => { this.say('swing'); c.freeze(0.05); c.jolt(0.5) })
    c.act(at + 0.35, 0.65, k => { this.door = this.calm ? 1 : back(k); this.glow = k })
    c.at(at + 0.6, () => { this.say('light'); this.puff(180, 190, 24, 'paper', ['#ffc83d', '#ff8fb8', '#6fd3ff', '#b8f28c'], 6, 0.24, 1.3) })
    c.at(at + 1.1, () => this.say('done'))
  }
  protected override barHit() { this.puff(60, 220, 6, 'chip', ['#ffc83d', '#8a7f9e'], 3); this.puff(300, 220, 6, 'chip', ['#ffc83d', '#8a7f9e'], 3) }
  protected scene(c: Ctx) {
    const t = this.clock.t, dark = this.dark, o = clamp(this.door, 0, 1.1), m = this.mood, chew = this.held.some(h => h.jig) ? Math.sin(t * 40) * 3 : 0, br = this.calm ? 0 : Math.sin(t * 1.8) * 1.6
    box(c, -9, -9, W + 18, H + 18, 0, dark ? '#24473f' : '#d9f5df')
    for (let i = 0; i < 9; i++) ball(c, 20 + i * 41, 10 + (i % 3) * 120 + (i % 2) * 40, 24, 24, dark ? '#2b5349' : '#c6ecd0')
    // Paws holding on to the wall, and the big round body with its rim of rivets.
    const R = 146; ball(c, 180, 164, R + 9, R + 9, dark ? '#16302a' : '#9bcfae'); ball(c, 180, 153, R + 8, R + 8 + br, '#d6702e'); ball(c, 180, 149, R + 4, R + 3 + br, '#ffa76b'); ball(c, 180, 146, R - 10, R - 11 + br, '#ffba87')
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; ball(c, 180 + Math.cos(a) * (R - 3), 149 + Math.sin(a) * (R - 3), 3.6, 3.6, '#fff1e0') }
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { ball(c, 180 + d * 154, 132 + i * 17 + 3, 15, 9, '#b8551c'); ball(c, 180 + d * 154, 132 + i * 17, 15, 9, '#ffa76b') }
    // Eyes: on the lock you chose, never on a key that would fit.
    const up = o * 24, big = m === 'shock' ? 1.18 : 1
    for (const d of [-1, 1]) {
      const x = 180 + d * 48, y = 66 - up
      if (m === 'happy') { ball(c, x, y, 28, 27, '#fff'); line(c, 7, INK, () => { c.moveTo(x - 15, y + 6); c.quadraticCurveTo(x, y - 17, x + 15, y + 6) }) }
      else if (m === 'dizzy') { ball(c, x, y, 28, 27, '#fff'); line(c, 4, INK, () => { for (let i = 0; i < 28; i++) c[i ? 'lineTo' : 'moveTo'](x + Math.cos(i * 0.5 + t * 5) * i * 0.75, y + Math.sin(i * 0.5 + t * 5) * i * 0.75) }) }
      else if (this.look.shut) line(c, 6, INK, () => { c.moveTo(x - 20, y); c.quadraticCurveTo(x, y + 13, x + 20, y) })
      else { ball(c, x, y + 2, 29 * big, 29 * big, '#d6702e'); ball(c, x, y, 28 * big, 27 * big, '#fff'); const px = x + this.look.x * 10 - d * 4, py = y + 9; const q = m === 'scared' ? 0.6 : 1 / big; ball(c, px, py, 12 * q, 13 * q, INK); ball(c, px - 4, py - 5, 4, 4, '#fff') }
      const lift = m === 'scared' || m === 'shock' ? -9 : m === 'happy' ? -5 : 0
      line(c, 8, '#a84a14', () => { c.moveTo(x - 20, y - 33 + lift + (d > 0 ? 4 : 0)); c.quadraticCurveTo(x, y - 42 + lift, x + 20, y - 33 + lift + (d < 0 ? 4 : 0)) })
      ball(c, 180 + d * 112, 122, 15, 10, '#ff8a6b')
      if (m === 'scared') { const k = this.calm ? 0.4 : (t * 0.8 + (d > 0 ? 0.5 : 0)) % 1; c.globalAlpha = 1 - k * 0.8; ball(c, 180 + d * 96, 62 + k * 40, 5, 8, '#6fd3ff'); c.globalAlpha = 1 }
    }
    // The mouth, and once it opens, the room at the back of it.
    const y0 = lerp(136, 100, o), y1 = lerp(230 + chew, 296, o), hw = lerp(126, 134, o), lip = () => rr(c, 180 - hw, y0, hw * 2, y1 - y0, [lerp(20, 60, o), lerp(20, 60, o), 60, 60])
    line(c, 14, '#b8551c', () => { c.roundRect(180 - hw, y0 + 4, hw * 2, y1 - y0, [lerp(20, 60, o), lerp(20, 60, o), 60, 60]) }); lip(); c.fillStyle = '#6b1a3a'; c.fill()
    c.save(); lip(); c.clip()
    if (o > 0) {
      ['#8c2850', '#b8456a', '#e2766f', '#ffb15c'].forEach((col, i) => { const k = (1 - i * 0.17) * Math.min(1, o * 1.2); ball(c, 180, 196, hw * k, 98 * k, col) })
      const g = c.createRadialGradient(180, 186, 4, 180, 186, 66); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, '#ffd35c'); ball(c, 180, 190, 66 * o, 52 * o, g)
    }
    const tw = lerp(76, 96, o), ty = lerp(218, 214, o); ball(c, 180, ty + 34, tw, 38, '#d94a72'); ball(c, 180, ty + 30, tw - 4, 34, '#ff7b9c')
    c.restore()
    if (o > 0) {
      // The tongue rolls out as a carpet, and what he kept rides down it.
      const e = lerp(214, 300, o); c.fillStyle = '#d94a72'; c.beginPath(); c.moveTo(142, 208); c.lineTo(218, 208); c.lineTo(180 + 38 + 62 * o, e); c.lineTo(180 - 38 - 62 * o, e); c.fill(); c.fillStyle = '#ff7b9c'; c.beginPath(); c.moveTo(148, 206); c.lineTo(212, 206); c.lineTo(180 + 32 + 58 * o, e - 5); c.lineTo(180 - 32 - 58 * o, e - 5); c.fill()
      line(c, 4, '#e8628f', () => { c.moveTo(180, 212); c.lineTo(180, e - 12) })
      const k = 0.3 + o * 0.85; c.save(); c.translate(180, lerp(204, 270, o)); c.scale(k, k); drawPrize(c, this.prize, t); c.restore()
    }
    c.save(); rr(c, 180 - hw, y0, hw * 2, 26, [20, 20, 0, 0]); c.fillStyle = '#ff7b9c'; if (o < 0.3) c.fill(); c.restore()
    // Teeth: the locks still to open. An opened one slides up into the gum.
    if (o < 1) this.locks.forEach((_, l) => {
      const s = this.spot(l), k = this.pull[l]
      this.drawKeys(c, l)
      if (k > 0.98 || o > 0) return
      const on = this.open[l] && k > 0.05, bad = this.trouble.includes(l) || this.label?.lock === l, [face, side, ink] = on ? PALETTE.mint : bad ? PALETTE.coral : l === this.sel && !this.bar ? PALETTE.sun : ['#fffaf0', '#cfc0b0', INK]
      c.save(); c.beginPath(); c.rect(0, y0, W, H); c.clip(); c.translate(s.x + (bad ? chew : 0), y0 + 34 - k * 66 - (1 - (this.drop[l] ?? 1)) * 60); c.rotate(k * 0.5)
      box(c, -26, -34, 52, 67, [4, 4, 17, 17], side); box(c, -26, -36, 52, 63, [4, 4, 17, 17], face)
      for (const d of [-1, 1]) ball(c, d * 11, 22, 3.4, 4.4, INK)
      text(c, String(this.locks[l]), 0, -2, 28, ink); c.restore()
    })
    // His nose is the wheel.
    c.save(); c.translate(180, 112 - up * 1.4); wheelArt(c, 15, this.wheel, '#ffc83d', '#b97f00'); c.restore()
    if (m === 'dizzy') { ball(c, 206, 240, 17, 22, '#d94a72'); ball(c, 206, 237, 15, 21, '#ff7b9c') }
    if (this.bar > 0) { const y = lerp(330, 214, this.bar); box(c, 34, y - 6, 292, 26, 9, '#4c4668'); box(c, 34, y - 11, 292, 26, 9, '#a49cc6'); box(c, 42, y - 8, 276, 5, 2, '#ffffff77'); for (const x of [48, 312]) { ball(c, x, y + 2, 7, 7, '#4c4668'); ball(c, x, y + 1, 5, 5, '#ffc83d') } }
  }
}

// ---------- C: walk in, and there's another ----------

const NEXT = 640
export class Rooms extends VaultShow {
  private readonly R = 100
  private walk = 0
  private room = 1
  private pics: [HTMLCanvasElement, HTMLCanvasElement] | null = null
  spot(l: number) { const [x, y] = RING[this.locks.length][l]; return { x: 180 + x * 0.88, y: 142 + y * 0.88, w: 56, h: 48 } }
  protected hole(l: number, side: 0 | 1): Hole { const s = this.spot(l); return { x: s.x + (side ? 27 : -27), y: s.y, a: side ? Math.PI : 0 } }
  override deal(l: number[]) { super.deal(l); this.pics = null; if (this.walk > 0.5) this.room++; this.walk = 0 }
  protected opening(at: number) {
    const c = this.clock, w = this.wheel
    c.at(at, () => this.say('spin')); c.act(at, 0.3, k => { this.wheel = w + k * k * 9 })
    c.at(at + 0.3, () => { this.pics = [picture(this.R, x => this.face(x)), picture(this.R, x => this.face(x))]; this.say('swing'); c.freeze(0.05); c.jolt(0.6) })
    c.act(at + 0.3, 0.4, k => { this.door = out(k); this.glow = k })
    c.at(at + 0.4, () => this.say('light'))
    c.act(at + 0.5, 0.95, k => { this.walk = this.calm ? (k < 1 ? 0 : 1) : ease(k) })
    for (const s of [0.6, 0.85, 1.1, 1.35]) c.at(at + s, () => this.say('step'))
    c.at(at + 0.95, () => this.puff(250, 170, 16, 'star', ['#ffc83d', '#fff'], 5, 0.24, 0.8))
    c.at(at + 1.45, () => this.say('done'))
  }
  private face(c: Ctx) {
    const R = this.R; ball(c, 0, 0, R, R, '#7a3f1c'); c.save(); c.beginPath(); c.arc(0, 0, R - 5, 0, TAU); c.clip()
    for (let i = -4; i < 4; i++) box(c, i * 26 + 1, -R, 24, R * 2, 3, i % 2 ? '#d98a4c' : '#cc7c3f')
    c.restore(); c.strokeStyle = '#6d5a86'; c.lineWidth = 11; c.beginPath(); c.arc(0, 0, R - 9, 0, TAU); c.stroke()
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; ball(c, Math.cos(a) * (R - 9), Math.sin(a) * (R - 9), 3, 3, '#cdbde6') }
    BOLTS[this.locks.length].forEach((d, l) => { const k = this.pull[l]; c.save(); c.rotate((d * Math.PI) / 180); box(c, R - 22 - k * 22, -8, 38, 18, 5, '#8a6200'); box(c, R - 22 - k * 22, -10, 38, 16, 5, this.open[l] && k > 0.3 ? '#7fe3bf' : '#ffd766'); c.restore() })
    wheelArt(c, 22, this.wheel, '#ffc83d', '#b97f00')
    this.locks.forEach((_, l) => { const [x, y] = RING[this.locks.length][l]; this.plate(c, l, x * 0.88, y * 0.88, 0.9) })
  }
  /** One room, whose far wall is at `z`: floor, sides, arches, then the wall with its round doorway. */
  private hall(c: Ctx, cam: Pt3, z: number, first: boolean, near: number) {
    const dark = this.dark, HW = 152, T = -132, B = 126, col = dark ? ['#4c3a4e', '#59455a', '#3a2b3f', '#664f62'] : ['#f0cf9f', '#f8dfb8', '#d9aa74', '#ffebcc']
    const quad = (pts: [number, number, number][], fill: string) => { const q = pts.map(p => cam(...p)); c.fillStyle = c.strokeStyle = fill; c.lineWidth = 0.7; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fill(); c.stroke() }
    const z1 = near
    if (z1 > z) {
      quad([[-HW, B, z], [HW, B, z], [HW, B, z1], [-HW, B, z1]], col[2]); quad([[-HW, T, z], [HW, T, z], [HW, T, z1], [-HW, T, z1]], col[0])
      for (const d of [-1, 1]) quad([[d * HW, T, z], [d * HW, B, z], [d * HW, B, z1], [d * HW, T, z1]], d < 0 ? col[1] : col[0])
      quad([[-46, B, z], [46, B, z], [46, B, z1], [-46, B, z1]], '#e0567c')
      for (let a = z + 60; a < z1; a += 110) { const b = Math.min(z1, a + 22), i = 16; for (const d of [-1, 1]) { quad([[d * (HW - i), T, a], [d * (HW - i), B, a], [d * HW, B, a], [d * HW, T, a]], col[3]); quad([[d * (HW - i), T, a], [d * (HW - i), B, a], [d * (HW - i), B, b], [d * (HW - i), T, b]], col[2]) } quad([[-HW, T, a], [HW, T, a], [HW, T + i, a], [-HW, T + i, a]], col[3]) }
    }
    const o = cam(0, 0, z), r = this.R * o.f
    if (o.f <= 0 || o.f > 12) return
    c.beginPath(); const p = cam(-HW, T, z), q = cam(HW, B, z); c.rect(p.x, p.y, q.x - p.x, q.y - p.y); c.arc(o.x, o.y, r, 0, TAU, true); c.fillStyle = col[3]; c.fill('evenodd')
    c.strokeStyle = dark ? '#8f7488' : '#c78f58'; c.lineWidth = 13 * o.f; c.beginPath(); c.arc(o.x, o.y, r + 6 * o.f, 0, TAU); c.stroke()
    // A torch for each lock: it lights when that lock opens.
    this.locks.forEach((_, l) => {
      const n = this.locks.length, x = l % 2 ? 128 : -128, y = n > 2 && l > 1 ? 56 : -46, s = cam(x, y, z), lit = first && this.pull[l] > 0.5, t = this.clock.t
      c.save(); c.translate(s.x, s.y); c.scale(s.f, s.f); if (lit) { ball(c, 0, -10, 26, 28, 'rgb(255 214 92 / .35)'); ball(c, Math.sin(t * 11 + l), -15, 9, 16 + Math.sin(t * 17 + l) * 2, '#ff8a3d'); ball(c, 0, -11, 5, 9, '#ffe88a') }
      box(c, -5, -4, 10, 26, 4, '#8a4a22'); box(c, -9, -6, 18, 8, 3, '#6d5a86'); c.restore()
    })
  }
  protected scene(c: Ctx) {
    const D = 460, t = this.clock.t, go = this.walk * NEXT, bob = this.walk > 0 && this.walk < 1 && !this.calm ? Math.sin(this.walk * 26) * 5 : 0
    const cam: Pt3 = (x, y, z) => { const d = D - go - z; const f = d > 25 ? D / d : -1; return { x: 180 + x * (f < 0 ? 18 : f), y: 142 + bob + y * (f < 0 ? 18 : f), f } }
    const near = D - go - 40
    c.fillStyle = this.dark ? '#3a2b3f' : '#d9aa74'; c.fillRect(-9, -9, W + 18, H + 18)
    const o = cam(0, 0, 0)
    if (this.door > 0) {
      c.save(); if (o.f > 0 && o.f < 6) { c.beginPath(); c.arc(o.x, o.y, this.R * o.f, 0, TAU); c.clip() }
      this.hall(c, cam, -NEXT, false, Math.min(-1, near))
      const far = cam(0, 0, -NEXT), pic = this.pics?.[0]
      if (pic) { const r = this.R * far.f; ball(c, far.x, far.y, r, r, '#7a3f1c'); c.save(); c.translate(far.x, far.y); c.scale(far.f, far.f); this.blank(c); c.restore() }
      const g = cam(92, 122, -330); if (g.f > 0) { c.save(); c.translate(g.x, g.y); c.scale(g.f, g.f); box(c, -48, -18, 96, 22, 5, '#8d79ad'); box(c, -44, -24, 88, 12, 5, '#cdbde6'); c.translate(0, -22); drawPrize(c, this.prize, t); c.restore() }
      c.restore()
      c.globalAlpha = 0.35 * this.glow * (1 - this.walk); ball(c, o.x, o.y, Math.max(0, this.R * Math.min(o.f, 8)), Math.max(0, this.R * Math.min(o.f, 8)), '#fff3b0'); c.globalAlpha = 1
    }
    if (o.f > 0) this.hall(c, cam, 0, true, near)
    if (this.door > 0) { if (this.pics && o.f > 0 && o.f < 6) swingDoor(c, cam, { z: D - go }, this.R, 22, -this.door * 1.7, this.pics[0], this.pics[1], '#8a6fb0', '#6d5a86') }
    else {
      c.save(); c.translate(180, 142); ball(c, 0, 5, this.R, this.R, '#5c2c10'); this.face(c); c.restore()
      for (const l of new Set(this.held.map(h => h.lock))) { this.drawKeys(c, l); const s = this.spot(l); this.plate(c, l, s.x, s.y, 0.9) }
      if (this.bar > 0) { const y = lerp(-40, 142, this.bar); for (const x of [58, 302]) { box(c, x - 12, 122, 24, 46, 5, '#57468a'); box(c, x - 12, 120, 24, 44, 5, '#8b7bc0') } box(c, 40, y - 7, 280, 26, 5, '#5c2c10'); box(c, 40, y - 12, 280, 26, 5, '#a9602c'); line(c, 2, '#7a3f1c', () => { c.moveTo(56, y - 3); c.lineTo(300, y - 5); c.moveTo(70, y + 6); c.lineTo(280, y + 5) }) }
    }
    box(c, 134, 5, 92, 25, 8, '#7a3f1c'); box(c, 134, 3, 92, 24, 8, '#d98a4c'); text(c, `Room ${this.room}`, 180, 15, 15, '#fff')
    const stepping = this.walk > 0 && this.walk < 1
    this.pi(c, 48, 294 - (stepping ? Math.abs(Math.sin(this.walk * 20)) * 9 : 0), 0.62)
  }
  /** The next door before its locks are dealt. */
  private blank(c: Ctx) { const l = this.locks, p = this.pull, o = this.open, w = this.wheel; this.locks = []; this.pull = []; this.open = []; this.wheel = 0; this.face(c); this.locks = l; this.pull = p; this.open = o; this.wheel = w }
}
