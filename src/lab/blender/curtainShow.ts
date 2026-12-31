import { between, castPainter } from '../../components/buddies/painter'
import { near, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { box, copyTo, I, Lens, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { clamp, ease, lerp } from '../../components/show/clock'
import type { Move } from '../../lib/curtain'

/**
 * Curtain in the lab: one row of cards that knows how to move, and two
 * theatres that paint it (models: curtain.py). The page owns the game and says
 * what happens; nothing here decides anything. Cards never pass behind each
 * other unseen: whatever travels furthest goes over the top.
 */
export type Phase = 'shut' | 'study' | 'trick' | 'blind' | 'peek' | 'roll' | 'ok' | 'bad'
/** From one card to the next, and how tall a card is. */
export const STEP = 0.72
const HIGH = 0.86, FOV = 0.42, WHITE = '#ffffff', DUR = 0.42, sin = Math.sin
interface Card { v: number; from: number; to: number; t: number; high: number; /** 0 face up, 1 face down, and how fast. */ turn: number; tv: number; wait: number; hop: number; shake: number }

export abstract class CurtainShow implements BuddyShow {
  /** Ip does the tricks. Pi is on your side: it watches with you, and shows nothing until it's over. */
  readonly ip = new PiBody(); readonly pi = new PiBody(); dark = false; phase: Phase = 'shut'
  protected cards: Card[] = []; protected lens = new Lens(); protected t = 0; protected still = 0
  protected down = false; protected light: readonly [number, number] = [0, 3]; protected lx = 0; protected lw = 2; protected house = 0; protected open = 0; protected ov = 0; protected win = 0; protected drop = 0
  /** Which places a ⇄ under the pointer would trade. */
  hover: number | null = null
  constructor() { for (const b of [this.pi, this.ip]) { b.led = true; b.room = 0 } this.ip.sly = true; this.ip.hat = 1.05 }
  protected get n() { return this.cards.length }
  /** Half the row, and how big the theatre is round it, so a long row gets a bigger one. */
  protected get half() { return (this.n * STEP) / 2 + 0.1 }
  protected get k() { return this.half / 1.75 }
  protected spot(i: number) { return (i - (this.n - 1) / 2) * STEP }
  get resting() { return this.pi.calm && this.still > 1.2 }
  get quiet() { return this.still > 1.6 && this.phase !== 'ok' }

  // ---------- what the page says ----------
  deal(row: readonly number[]) { this.cards = row.map((v, i) => ({ v, from: i, to: i, t: 1, high: 0, turn: 0, tv: 0, wait: 0, hop: 9, shake: 9 })); this.down = false; this.open = 0; this.win = this.drop = 0; this.light = [0, row.length - 1]; this.lx = 0; this.lw = 2; this.go('study', 'hello') }
  go(p: Phase, feel?: Feel) { this.phase = p; this.still = 0; if (feel) this.ip.set(feel); if (p !== 'ok' && p !== 'bad') { if (this.pi.feel !== 'wait') this.pi.set('wait') } else this.pi.set(p === 'ok' ? 'party' : 'oops') }
  /** Turns the whole row, one card after another. */
  turn(down: boolean, gap = 0.07) { this.down = down; this.still = 0; this.cards.forEach(c => { c.wait = this.pi.calm ? 0 : c.to * gap }) }
  /** The light goes to one card and it turns up. */
  up(i: number) { this.light = [i, i]; this.still = 0; const c = this.cards.find(q => q.to === i); if (c) { c.wait = -1 } }
  move(m: Move, lit = false) {
    const n = this.n; this.still = 0
    for (const c of this.cards) {
      const p = c.to, to = m.k === 'swap' ? (p === m.i ? p + 1 : p === m.i + 1 ? p - 1 : p) : m.k === 'left' ? (p + n - 1) % n : m.k === 'right' ? (p + 1) % n : n - 1 - p
      if (to === p) continue
      const d = to - p, far = Math.abs(d); c.from = this.x(c); c.to = to; c.t = 0
      // The one that goes furthest goes over the top. When two cross, the one going right is above.
      c.high = far > 1 ? (d > 0 || m.k !== 'rev' ? 0.55 + far * 0.11 : 0.18 + far * 0.06) : m.k === 'swap' ? (d > 0 ? 0.5 : 0.12) : 0.14
    }
    if (lit) { this.light = m.k === 'swap' ? [m.i, m.i + 1] : [0, n - 1]; this.ip.set('point') }
  }
  cheer() { this.light = [0, this.n - 1]; this.cards.forEach(c => { c.hop = -c.to * 0.07 }); this.go('ok', 'fume') }
  sorry() { const first = this.cards.filter(c => c.v !== c.to + 1).map(c => c.to); this.light = [first[0] ?? 0, first[0] ?? 0]; this.cards.forEach(c => { if (c.v !== c.to + 1) c.shake = 0 }); this.go('bad', 'gloat') }

  /** Where a card is, counted in places. */
  protected x(c: Card) { return lerp(c.from, c.to, ease(clamp(c.t, 0, 1))) }
  protected wrong(c: Card) { return this.phase === 'bad' && c.v !== c.to + 1 }
  update(dt: number) {
    const h = Math.min(dt, 1 / 30), calm = this.pi.calm; this.t += dt; this.still += dt
    for (const c of this.cards) {
      c.t = calm ? 1 : Math.min(1, c.t + dt / DUR); c.hop += dt; c.shake += dt
      if (c.wait > 0) c.wait -= dt
      const to = c.wait > 0 ? c.turn > 0.5 ? 1 : 0 : c.wait <= -1 ? 0 : this.down ? 1 : 0
      if (calm) c.turn = to; else { c.tv += ((to - c.turn) * 260 - c.tv * 24) * h; c.turn += c.tv * h }
    }
    const shut = this.phase === 'shut', op = shut ? 0 : 1
    if (calm) { this.open = op; this.ov = 0 } else { this.ov += ((op - this.open) * 34 - this.ov * 9.5) * h; this.open += this.ov * h }
    const lit = { shut: 0.5, study: 1, trick: 0.12, blind: 0.5, peek: 0.8, roll: 0.05, ok: 1.25, bad: 0.4 }[this.phase]
    this.house = near(this.house, lit, calm ? 99 : 6, dt); this.win = near(this.win, this.phase === 'ok' ? 1 : 0, 4, dt); this.drop = near(this.drop, this.phase === 'bad' ? 1 : 0, 3, dt)
    const [a, b] = this.light, all = this.phase !== 'trick' && this.phase !== 'roll' && this.phase !== 'bad'
    this.lx = near(this.lx, all ? 0 : (this.spot(a) + this.spot(b)) / 2, calm ? 99 : 13, dt); this.lw = near(this.lw, all ? this.half + 0.25 : (this.spot(b) - this.spot(a)) / 2 + 0.52, calm ? 99 : 13, dt)
    this.ip.calm = calm; this.ip.look = [clamp(this.lx / (this.half || 1), -1, 1), -0.6]; this.ip.update(dt); this.pi.update(dt)
  }
  /** Where card i is, its height included. `z` is how far out the row stands. */
  protected place(c: Card, z: number): Mat {
    const s = sin(clamp(c.t, 0, 1) * Math.PI), over = c.high > 0.3 ? 1 : -1, p = Math.round(this.x(c)), lift = this.hover !== null && this.phase === 'blind' && c.t >= 1 && (p === this.hover || p === this.hover + 1) ? 0.1 : 0, calm = this.pi.calm
    const jump = this.phase === 'ok' && !calm && c.hop > 0 && c.hop < 0.42 ? sin((c.hop / 0.42) * Math.PI) * 0.3 : 0, shake = !calm && c.shake < 0.45 ? sin(c.shake * 42) * 0.05 * (1 - c.shake / 0.45) : 0
    return put(I, this.spot(this.x(c)) + shake, HIGH / 2 + 0.02 + s * c.high + lift + jump, z + s * 0.24 * over, 0, 0, s * (c.to > c.from ? -0.14 : 0.14))
  }
  /** Ip in its top hat. The hat goes wherever the hood goes. */
  protected magician(P: Pen, at: Mat, hat = WHITE) {
    this.ip.draw({ draw: (s, m, c, f) => { P.draw(s, m, c, f); if (s === 'hood2') P.draw('topHat', put(m, 0.05, 0.67, -0.08, -0.06, 0, -0.12, 0.62), hat) } }, at)
  }
  protected look(aspect: number, pitch: number, side: number, foot: number) {
    const t = Math.tan(FOV / 2), far = side / (aspect * t), h = far * t
    this.lens.look([0, h - foot, 0], 0, pitch, far, FOV, aspect)
  }
  /** How far across the picture (0 to 1) the gap after place i is, for the page's own buttons. */
  gapAt(i: number, n: number) { const half = (n * STEP) / 2 + 0.1; return 0.5 + ((i - (n - 2) / 2) * STEP) / (2 * this.side(half)) }
  protected abstract side(half: number): number
  protected abstract mood(): Mood
  protected abstract solids(P: Pen): void
  protected abstract aim(aspect: number): void
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P || !this.n) return
    this.aim(w / h); this.solids(P); const W = c.canvas.width, H = c.canvas.height
    P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}

const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], SOFT: Finish = { shine: -1, glow: 1, shadow: false }

/** A seat behind the front row of a small dark theatre. */
export class FrontRow extends CurtainShow {
  protected side(half: number) { return half + (half / 1.75) * 0.24 }
  protected aim(aspect: number) { this.look(aspect, 0.06, this.side(this.half), 0.74 * this.k) }
  protected mood(): Mood {
    const { k, house: h, win } = this, to: V3 = [this.lx, 0.42, 0], at: V3 = [this.lx * 0.4 - 1.1 * k, 4.1 * k, 6.6 * k], far = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2])
    const foot = 0.35 + h * 0.65, warm: V3 = mix([1.1, 0.5, 0.22], [1.3, 0.8, 0.3], win)
    return {
      sun: mix([1.0, 0.86, 0.64], [1.1, 0.95, 0.68], win), sky: mix([0.07, 0.05, 0.12], [0.4, 0.31, 0.34], h), floor: mix([0.09, 0.04, 0.06], [0.4, 0.22, 0.2], h), top: rgb('#12060f'), low: rgb('#1c0813'),
      light: [at[0] - to[0], at[1] - to[1], at[2] - to[2]], spot: { at, to, wide: Math.atan(((this.lw + (1 - 0) * 0.32) * (this.phase === 'ok' ? 2.4 : 1)) / far) },
      // The footlights, and one soft white lamp that is only for Ip's face: it stands behind the row, so it gives nothing to the cards.
      lamps: [...[-0.95, 0, 0.95].map(x => ({ at: [x * this.half, 0.16, 1.5] as V3, colour: times(warm, foot * 0.8), reach: 2.7 * k })), { at: [0.1 * k, 1.75 * k, 0.75 * k], colour: times([1.0, 0.92, 1.0], (0.46 + 0.14 * clamp(h, 0, 1)) * (1 - win * 0.45)), reach: 3.4 * k }],
    }
  }
  protected solids(P: Pen) {
    const { k, half, t: T } = this, calm = this.pi.calm, outer = half + 0.3 * k, rail = 2.92 * k, tall = rail + 0.15
    // The back cloth, the boards and the front of the stage.
    P.draw('drape', put(I, -outer - 0.6 * k, rail, -1.7 * k, 0, 0, 0, (outer + 0.6 * k) * 2.35, tall, 2.6 * k), '#54203f', { hang: [0.86, 0, calm ? 0 : T, 0], shine: 0.02 })
    P.draw(box(1, 1, 1, 0.02), put(I, 0, -0.1, -0.4 * k, 0, 0, 0, outer * 1.3, 0.1, 1.7 * k), '#b8693c', { shine: 0.35, pic: { name: 'wood', size: 2.4, at: [0.2, 0.1] } })
    P.draw(box(1, 1, 1, 0.02), put(I, 0, -0.75 * k, 1.3 * k, 0, 0, 0, outer * 1.3, 0.72 * k, 0.05), '#6d1230', { shine: 0.2 })
    P.draw(box(1, 1, 1, 0.3), put(I, 0, -0.04, 1.34 * k, 0, 0, 0, outer * 1.3, 0.045 * k, 0.06), '#ffc04a', { shine: 0.8 })
    const lamps = this.n + 1; for (let i = 0; i < lamps; i++) { const x = (i - (lamps - 1) / 2) * STEP; P.draw('footlamp', put(I, x, 0, 1.12 * k, 0, Math.PI, 0, 0.62 * k), WHITE); P.draw('bulb', put(I, x, 0.1 * k, 1.06 * k, 0, 0, 0, 0.7 * k), mix(rgb('#a8642a'), rgb('#ffe9b0'), clamp(this.house, 0, 1)), { glow: 0.9, shadow: false }); P.draw('glowy', put(I, x, 0.1 * k, 1.0 * k, 0, 0, 0, 0.42 * k), '#ffb45a', { ...SOFT, alpha: 0.16 + 0.2 * clamp(this.house, 0, 1) }) }
    // Ip on its drum, behind the row and above it.
    const s = 0.64 * k, drum = 0.95 * k, tread = 0.55 * 1.5 * k; P.draw('drum', put(I, 0, 0, -0.95 * k, 0, 0, 0, drum, 1.5 * k, drum), WHITE)
    const hand = this.phase === 'trick' ? sin(Math.min(1, this.ip.since * 3) * Math.PI) : 0
    this.magician(P, put(I, 0, tread + 1.05 * s, -0.9 * k, 0, 0, 0, s))
    if (this.phase === 'trick') P.draw('wand', put(I, 0.76 * s + 0.1, tread + 0.86 * s, -0.7 * k, 0.5, 0, -0.75 - hand * 0.7, s * 1.1), WHITE)
    // The row.
    for (const c of this.cards) {
      const m = put(this.place(c, 0.1), 0, 0, 0, 0, c.turn * Math.PI), bad = this.wrong(c), ok = this.win
      P.draw('cBody', m, bad ? '#ff9a88' : mix(rgb(WHITE), rgb('#ffe7a8'), ok)); P.draw(`cNum${c.v}`, m, bad ? '#8a1022' : '#3b1240'); P.draw('cBack', put(m, 0, 0, 0, 0, Math.PI), WHITE)
    }
    // The beam you can see, and the pool it makes.
    if (this.phase === 'trick' || this.phase === 'roll' || this.phase === 'bad') P.draw('ray', between(I, [this.lx, 0.05, 0.1], [this.lx * 0.6 - 1.7 * k, 3.4 * k, 0.6 * k], this.lw + 0.25), '#ffe6b0', { ...SOFT, alpha: 0.085 })
    // The curtain. It falls half shut on a wrong row, and its hem trails when it moves.
    const shut = clamp(1 - this.open + this.drop * 0.07, 0, 1.02), wide = outer + 0.04
    for (const e of [-1, 1]) {
      P.draw('drape', put(I, e * outer, rail, 0.95 * k, 0, 0, 0, -e * wide, tall, 2.1 * k), '#d0193a', { hang: [lerp(0.36, 1.0, shut), clamp(this.ov * 0.05, -0.16, 0.16) + (calm ? 0 : sin(T * 0.9 + e) * 0.004), calm ? 0 : T, clamp(1 - shut * 2.2, 0, 1)], shine: 0.04 })
      const tie = clamp(1 - shut * 3, 0, 1); if (tie > 0.2) { P.draw('orb', put(I, e * (outer - 0.065 * wide), rail - 0.6 * tall, 1.05 * k, 0, 0, 0, 0.09 * wide, 0.05 * k, 0.12 * k), '#ffc04a', { shine: 0.8 }); P.draw('tassel', put(I, e * (outer - 0.14 * wide), rail - 0.64 * tall, 1.14 * k, 0, 0, calm ? 0 : sin(T * 1.7 + e) * 0.06, 1.0 * k), WHITE) }
    }
    const m = 5, w = (outer * 2) / m; for (let i = 0; i < m; i++) { P.draw('swag', put(I, (i - (m - 1) / 2) * w, rail + 0.02, 1.15 * k, 0, 0, 0, w * 1.02, 1.15 * k, 1.0 * k), '#e8294a', { shine: 0.04 }); if (i) P.draw('tassel', put(I, (i - m / 2) * w, rail - 0.08 * k, 1.35 * k, 0, 0, 0, 0.85 * k), WHITE) }
    P.draw(box(1, 1, 1, 0.3), put(I, 0, rail + 0.12 * k, 1.2 * k, 0, 0, 0, outer * 1.3, 0.1 * k, 0.14 * k), '#ffc04a', { shine: 0.8 })
    // The people in front. They only move once it's over, or they'd be a hint.
    ;(['bunny', 'bear', null, 'cat', 'mouse'] as const).forEach((who, i) => {
      if (!who) return
      const x = (i - 2) * half * 0.46, up = !calm && this.phase === 'ok' ? Math.abs(sin(T * 7 + i * 1.3)) * 0.16 * k : this.phase === 'bad' ? -0.05 * k : 0, q = put(I, x, (-0.12 + [0, 0.02, -0.03, 0.02, -0.01][i]) * k + up + this.win * 0.1 * k, 2.35 * k, 0, 0, calm ? 0 : sin(T * 0.8 + i * 2) * 0.03, 0.5 * k)
      P.draw(who, q, mix(rgb(['#3d2340', '#40242c', '#46302a', '#2f2746', '#3a2838'][i]), rgb(['#ffc7d8', '#c98a5a', '#ffd766', '#9aa3e8', '#c9b7c4'][i]), this.win * 0.7), { shine: 0.04 })
      if (this.win > 0.1 && !calm) { const f = (T * 0.75 + i * 0.31) % 1; P.draw('party', put(I, x, (0.3 + sin(f * Math.PI) * 1.9) * k, -1.55 * k, T * 3 + i, 0, T * 2, 0.6 * k * this.win), ['#ff6f91', '#6fd3ff', '#8fe0a0', '#ffd34d', '#c9a0ff'][i], { shadow: false }) }
    })
    // Pi sits among them. When you win it flies up on its cape, turning round to cheer with you.
    const fly = ease(clamp(this.win, 0, 1)), p = mix([0, -0.16 * k, 2.2 * k], [-1.18 * k, 1.78 * k, -0.35 * k], fly)
    this.pi.bare = fly < 0.6
    this.pi.draw(P, put(I, p[0], p[1] + sin(fly * Math.PI) * 0.35 * k + (calm ? 0 : sin(T * 2.2) * 0.04 * k * fly), p[2], 0, Math.PI * (1 - fly), 0, lerp(0.42, 0.5, fly) * k))
  }
}

const NIGHTINK = '#57301f'
/** Cards as paper puppets in front of a lantern. */
export class ShadowPlay extends CurtainShow {
  protected side(half: number) { return half + (half / 1.75) * 0.2 }
  protected aim(aspect: number) { this.look(aspect, 0.0, this.side(this.half), 0.72 * this.k) }
  protected mood(): Mood {
    const { k, win, house: h } = this, all = this.phase !== 'trick' && this.phase !== 'roll', flick = this.pi.calm ? 1 : 1 + sin(this.t * 9) * 0.015 + sin(this.t * 23) * 0.01
    const on = clamp(this.open, 0, 1.1), near_ = clamp((this.lw + 1.0) * 1.25, 1.6, 9), glow: V3 = this.phase === 'bad' ? [2.1, 1.0, 0.45] : [2.15, 1.3, 0.52]
    return {
      sun: times([0.95, 0.84, 0.68], win), sky: mix([0.16, 0.075, 0.05], [0.6, 0.52, 0.5], win), floor: mix([0.14, 0.06, 0.045], [0.58, 0.44, 0.38], win), top: rgb('#1a0a08'), low: rgb('#1a0a08'), light: [-0.5, 0.8, 1.2],
      lamps: [{ at: [this.phase === 'bad' ? 0 : this.lx, all ? 1.25 * k : 0.55, -0.95 - 0.3 * this.lw], colour: times(glow, (0.75 + 0.25 * h) * on * flick * lerp(1, 0.12, win)), reach: (all ? 4.4 * k : near_ + 0.9) }, { at: [0, 1.9 * k, -1.2 * k], colour: times(glow, (all ? 0.3 : 0.16) * on * lerp(1, 0.3, win)), reach: 4.6 * k }],
    }
  }
  protected solids(P: Pen) {
    const { k, half, t: T, win } = this, calm = this.pi.calm, go = calm ? 0 : 1, wide = this.side(half), ink = (c: string) => mix(rgb(NIGHTINK), rgb(c), ease(win)), PAPER: Finish = { shine: 0.03, shadow: win > 0.1 }
    P.draw(box(1, 1, 1, 0.02), put(I, 0, 1.6 * k, -0.03, 0, 0, 0, wide * 1.4, 3.4 * k, 0.02), mix(rgb('#ffe3b4'), rgb('#a4d6ff'), win), { thin: true, shine: 0.02, shadow: false, pic: { name: 'paper', size: 2.6, at: [0.1, 0.3] } })
    // Scenery, on its own strings.
    P.draw('paperMoon', put(I, -half * 0.74, 2.45 * k + sin(T * 0.7) * 0.02 * go, 0.03, 0, 0, 0.35, 0.62 * k), ink('#ffc83d'), PAPER)
    for (const [x, y, s, v] of [[0.7, 2.62, 0.66, 0.5], [-0.12, 2.95, 0.5, 0.36]]) P.draw('paperCloud', put(I, half * x + sin(T * v) * 0.12 * k * go, y * k, 0.05, 0, 0, 0, s * k), ink('#ffffff'), PAPER)
    for (const e of [-1, 1]) P.draw('paperTree', put(I, e * (wide - 0.08 * k), 1.28 * k, 0.05, 0, 0, sin(T * 0.8 + e) * 0.012 * go, 1.12 * k * -e, 1.25 * k, 1), ink('#5fae6a'), PAPER)
    P.draw('hillB', put(I, 0, -0.26 * k, 0.24, 0, 0, 0, k, 0.55 * k, 1), ink('#8fc77a'), PAPER); P.draw('hillA', put(I, 0.3 * k, -0.42 * k, 0.42, 0, 0, 0, k, 0.62 * k, 1), ink('#5fae6a'), PAPER)
    // Ip's shadow works the puppets. When you win the sun comes up, Ip is gone and Pi is there in its own colours.
    const s = 0.62 * k, bob = go * sin(T * 1.6) * 0.02, at = (z: number, flat: number) => put(I, 0, 1.13 * k + s * 0.95 + bob, z, 0, 0, 0, s, s, s * flat)
    if (win < 0.35) {
      // A puppet of oiled paper: its own colours, flat, with the lantern's warmth coming through.
      const lampy = (c?: V3 | string): V3 => { const [r, g, b] = c === undefined ? [1, 1, 1] : typeof c === 'string' ? rgb(c) : c; return [r * 0.86, g * 0.56, b * 0.4] }
      this.magician({ draw: (q, m, c, f) => { P.draw(q, m, lampy(c), { ...f, glow: 0.92, shadow: false }) } }, at(0.1, 0.14), '#c98a66')
    } else this.pi.draw(P, at(0.62 * ease((win - 0.35) / 0.65), 1))
    // The puppets: a card with its number cut right through, a flap that shuts it, and a stick.
    for (const c of this.cards) {
      const m = this.place(c, 0.2), bad = this.wrong(c), col = bad ? rgb('#a83218') : ink('#f2574f'), f = clamp(c.turn, 0, 1)
      const F2: Finish = bad ? { ...PAPER, glow: 0.35, shadow: false } : { ...PAPER, shadow: false }
      // Once the flap is shut the number isn't even drawn, so no edge of it can show.
      if (f > 0.96) P.draw('cFlap', put(m, 0, 0, 0, 0, 0, 0, 1.2, 1.132, 2), col, F2)
      else { P.draw(`cHole${c.v}`, m, col, F2); if (f > 0.01) P.draw('cFlap', put(m, 0, 0.38 * (1 - f), -0.022, 0, 0, 0, 1, f, 1), col, F2) }
      // A lit edge, so two that cross stay two.
      P.draw('cRim', m, bad ? '#ff9a6a' : mix(rgb('#d08a44'), rgb('#ffd9c9'), win), { glow: 0.55, shadow: false })
      P.draw(box(1, 1, 1, 0.4), put(m, 0, -HIGH / 2 - 0.75 * k, -0.02, 0, 0, 0, 0.018 * k, 0.76 * k, 0.012), ink('#a8703c'), PAPER)
    }
    if (win > 0.05 && go) for (let i = 0; i < 26; i++) { const q = (T * 0.22 + i * 0.137) % 1; P.draw('cFlap', put(I, sin(i * 12.9) * wide * 0.95 + sin(T * 1.7 + i) * 0.1, (3.2 - q * 3.6) * k, 0.8, T * 3 + i, T * 2 + i, i, 0.12 * win), ['#ff6f91', '#ffc83d', '#6fd3ff', '#8fe0a0', '#c9a0ff'][i % 5], { shadow: false }) }
    // The box it all happens in, and two red lanterns.
    const F: Finish = { shine: 0.7 }, wood = '#7a2a22'
    for (const e of [-1, 1]) P.draw(box(1, 1, 1, 0.02), put(I, e * (wide + 0.02), 1.6 * k, 0.7, 0, 0, 0, 0.09 * k, 3.4 * k, 0.1), wood, F)
    P.draw(box(1, 1, 1, 0.02), put(I, 0, -0.63 * k, 0.72, 0, 0, 0, wide * 1.4, 0.13 * k, 0.12), wood, F)
  }
}
