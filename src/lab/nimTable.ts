import { ball, INK, line, star, type Ctx } from '../components/chaserArt'
import { box, text } from '../components/keysArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import type { Show } from '../components/show/stage'
import { moundSpot } from '../lib/nim'
import { seeded } from '../lib/rng'

/**
 * Lab: three stages for Nim, one duel. The page asks src/lib/nim.ts first and
 * these only stage the answer. What Pi's face says comes from the page
 * (`isCold`), and it never reacts to where your finger is, because that would
 * tell you whether a move is good before you make it.
 */
export const W = 360, H = 440
export type Who = 'you' | 'pi'
export type Tell = { k: 'hug' | 'gulp' | 'reach' | 'quiet' | 'last' | 'bite' | 'pop' | 'flop' | 'wait' | 'bump' | 'yours' | 'done' | 'grab' | 'took' | 'toss' } | { k: 'land'; who: Who; i: number }
type Face = 'ok' | 'think' | 'frozen' | 'fret' | 'smug' | 'dizzy' | 'watch' | 'open' | 'chew'
export interface Sweet { h: number; i: number; x: number; y: number; rot: number; s: number; sq: number; sv: number; hop: number; at: 'heap' | 'air' | 'bowl' | 'last' | 'gone'; who: Who; n: number; bare: number; bites: number; a: number; blink: number }

const COAT = [['#ff8fb8', '#d65a8a'], ['#ffa76b', '#d6702e'], ['#6fd3ff', '#2a9fd6'], ['#b8f28c', '#7cc24a']] as const
const YOU = '#ffc83d', YOU_D = '#d99a00', PI = '#7b61ff', PINK = '#ff8fb8', PINK_D = '#e8628f'
const colOf = (w: Who) => (w === 'you' ? YOU : PI)
const FLAT: Eye = { p: (x, y, z = 0) => ({ x: x * 36, y: y * 36 - z * 36, f: 36 }), cos: 0.45 } as Eye

export abstract class NimShow implements Show {
  /** Seconds left to keep painting after something changed: with reduced motion a still table is not painted again. */
  private awake = 1
  private night = false
  get dark() { return this.night }
  set dark(v: boolean) { this.night = v; this.awake = 1 }
  stage: 'you' | 'think' | 'aim' | 'over' = 'you'
  readonly clock = new Clock()
  protected bits: Bits
  protected dice = seeded(7)
  sizes: number[] = []
  sweets: Sweet[] = []
  protected got: Record<Who, number> = { you: 0, pi: 0 }
  protected hov: { h: number; i: number } | null = null
  protected aim: { h: number; i: number } | null = null
  protected face: Face = 'ok'
  protected look = { x: 0, y: 0.6 }; protected eye: { x: number; y: number } | null = null
  /** 0 is Pi's turn, 1 is yours: the light on the table slides between them. */
  protected mine = 1
  protected quiet = 0
  protected shake = [0, 0, 0, 0]
  protected scold = 0; protected crown = 0; protected flop = 0
  protected won: Who | null = null
  protected after = 0
  private art: { dark: boolean; w: number; cv: HTMLCanvasElement } | null = null
  protected readonly tell: (e: Tell) => void
  protected readonly make: (w: number, h: number) => HTMLCanvasElement
  constructor(tell: (e: Tell) => void, make: (w: number, h: number) => HTMLCanvasElement) { this.tell = tell; this.make = make; this.bits = new Bits(this.dice) }
  get calm() { return this.clock.calm }
  set calm(v: boolean) { this.clock.calm = v; this.bits.calm = v; this.awake = 1 }

  // ---------- where things are ----------
  protected abstract size(): number
  protected abstract plate(h: number): { x: number; y: number }
  /** Where the n-th sweet somebody takes ends up. */
  protected abstract seat(who: Who, n: number): { x: number; y: number; s: number }
  protected abstract piAt: { x: number; y: number; s: number }
  protected abstract paintBack(c: Ctx): void
  protected abstract paintScene(c: Ctx): void
  protected abstract carry(list: Sweet[], who: Who, at: number, last: boolean): number
  protected abstract finale(s: Sweet, who: Who, at: number): void
  protected abstract reach(h: number, i: number, at: number, dur: number, scared: boolean): void
  protected startled(at: number): void { void at }

  spot(h: number, i: number) {
    const { x, y } = this.plate(h), q = this.size(), m = moundSpot(i)
    return { x: x + (m.half - 2) * q / 2, y: y - q * 0.5 - m.row * q * 0.8 }
  }
  /** Where the real button over a sweet goes, in percent. */
  button(h: number, i: number) { const p = this.spot(h, i), q = this.size(); return { left: `${((p.x - q / 2) / W) * 100}%`, top: `${((p.y - q / 2) / H) * 100}%`, width: `${(q / W) * 100}%`, height: `${(q / H) * 100}%` } }

  // ---------- what can happen ----------
  deal(sizes: number[], first: Who | null) {
    this.clock.clear(); this.bits.clear(); this.clock.hurry = false; this.awake = 1
    this.sizes = [...sizes]; this.got = { you: 0, pi: 0 }; this.hov = this.aim = null; this.face = 'ok'; this.eye = null
    this.crown = this.flop = this.scold = 0; this.won = null; this.after = 0; this.stage = first === 'you' ? 'you' : 'think'
    this.sweets = sizes.flatMap((n, h) => Array.from({ length: n }, (_, i): Sweet => ({ h, i, ...this.spot(h, i), rot: 0, s: 1, sq: 0, sv: 0, hop: 0, at: 'heap', who: 'you', n: 0, bare: 0, bites: 0, a: 1, blink: 1 + this.dice() * 4 })))
    if (!this.calm) for (const s of this.sweets) {
      const y = s.y, wait = s.h * 0.07 + s.i * 0.03
      s.y = -40
      this.clock.act(wait, 0.3, k => { s.y = lerp(-40, y, k * k); if (k >= 1) this.bonk(s, 5) })
    }
    this.reset()
  }
  protected reset(): void { /* a stage with its own bodies puts them back */ }
  protected bonk(s: Sweet, v: number) { if (!this.calm) s.sv += v }

  hover(h: number | null, i = 0) {
    if (this.stage !== 'you') h = null
    this.awake = 1
    if (h === null) { this.hov = null; return }
    if (this.hov?.h === h && this.hov.i === i) return
    this.hov = { h, i }; this.tell({ k: 'hug' })
  }
  /** Your move, already played by the rules. */
  take(h: number, from: number) {
    this.hov = null; this.stage = 'think'; this.after = this.go(h, from, 'you', 0)
  }
  /** Pi's answer, already chosen. `lost`: Pi can't win from here. `fret`: nor will it like what it leaves. */
  reply(h: number, from: number, lost: boolean, fret: boolean) {
    this.stage = 'think'
    const t = this.after, c = this.clock
    this.after = 0
    let at = t
    if (lost) {
      c.at(at, () => { this.face = 'frozen'; this.eye = { x: W / 2, y: H * 0.7 }; this.tell({ k: 'gulp' }) }); this.startled(at)
      at += 0.75
    }
    c.at(at, () => { this.face = lost ? 'fret' : 'think'; this.eye = null })
    // It looks along all the heaps, every time, before it picks one.
    this.sizes.forEach((_, j) => c.at(at + j * 0.15, () => { this.eye = this.plate(j) }))
    at += lost ? 1.2 : 0.7
    c.at(at, () => { this.stage = 'aim'; this.aim = { h, i: from }; this.eye = this.spot(h, from); this.tell({ k: 'reach' }) })
    this.reach(h, from, at, lost ? 0.42 : 0.28, lost)
    at += (lost ? 0.42 : 0.28) + 0.5
    c.at(at, () => this.goPi(h, from, fret))
  }
  private goPi(h: number, from: number, fret: boolean) {
    this.aim = null; this.tell({ k: 'took' })
    const t = this.go(h, from, 'pi', 0)
    if (this.won) return
    this.clock.at(t, () => { this.stage = 'you'; this.face = fret ? 'fret' : 'ok'; this.eye = null; this.clock.hurry = false; this.tell({ k: 'yours' }) })
  }
  private go(h: number, from: number, who: Who, at: number): number {
    const list = this.sweets.filter(s => s.at === 'heap' && s.h === h && s.i >= from).sort((a, b) => b.i - a.i)
    this.sizes[h] = from
    for (const s of list) { s.at = 'air'; s.who = who; s.n = this.got[who]++; const p = this.spot(s.h, s.i); s.x = p.x; s.y = p.y; s.rot = 0 }
    for (const s of this.sweets) if (s.at === 'heap' && s.h === h) this.bonk(s, 4)
    const left = this.sizes.filter(n => n > 0).length
    if (left > 0) {
      const t = this.carry(list, who, at, false)
      if (left === 1) this.clock.at(t, () => this.tell({ k: 'quiet' }))
      return t
    }
    this.won = who; this.stage = 'over'
    const last = list.pop()!, t = list.length ? this.carry(list, who, at, true) : at + 0.05
    this.clock.at(t, () => { last.at = 'last'; this.clock.hurry = false; this.eye = null; if (who === 'you') this.face = 'watch'; this.tell({ k: 'last' }); this.finale(last, who, 0) })
    return t
  }
  /** A tap while Pi is still thinking. */
  wait() { this.awake = 1; this.scold = 0.6; this.tell({ k: 'wait' }) }
  bump(h: number) { this.awake = 1; this.shake[h] = 0.35; this.tell({ k: 'bump' }) }
  get resting() { return this.calm && this.awake <= 0 && !this.clock.busy && !this.bits.busy }

  // ---------- moving ----------
  protected fly(s: Sweet, at: number, dur: number, to: { x: number; y: number; s: number }, high: number, turns: number, land?: () => void) {
    let a = { x: 0, y: 0, s: 1, r: 0 }
    this.clock.act(at, dur, k => {
      const e = this.calm ? ease(k) : k
      s.x = lerp(a.x, to.x, e); s.s = lerp(a.s, to.s, e); s.y = lerp(a.y, to.y, e) - (this.calm ? 0 : Math.sin(k * Math.PI) * high); s.rot = this.calm ? 0 : a.r + turns * Math.PI * 2 * k
      if (k >= 1) land?.()
    }, () => { a = { x: s.x, y: s.y, s: s.s, r: s.rot } })
  }
  protected land(s: Sweet) {
    s.at = 'bowl'; s.rot = ((s.i * 37 + s.h * 53) % 9 - 4) * 0.11; this.bonk(s, 7)
    for (const o of this.sweets) if (o !== s && o.at === 'bowl' && o.who === s.who && Math.hypot(o.x - s.x, o.y - s.y) < 24) this.bonk(o, 3)
    this.tell({ k: 'land', who: s.who, i: s.n })
  }
  update(dt: number) {
    const d = this.clock.tick(dt), k = 1 - Math.exp(-dt * 9)
    this.bits.update(d)
    this.awake = this.clock.busy ? 1 : this.awake - dt
    const side = (this.won ?? this.stage) === 'you' ? 1 : 0
    this.mine = this.calm ? side : lerp(this.mine, side, k)
    const dim = this.sizes.filter(n => n > 0).length === 1 && !this.won ? 1 : this.won && this.stage === 'over' && !this.done ? 0.8 : 0
    this.quiet = this.calm ? dim : lerp(this.quiet, dim, 1 - Math.exp(-dt * 5))
    const last = this.sweets.find(s => s.at === 'last'), e = last ?? this.eye ?? { x: W / 2, y: H * 1.1 }
    this.look.x = lerp(this.look.x, clamp((e.x - this.piAt.x) / 110, -1, 1), k); this.look.y = lerp(this.look.y, clamp((e.y - this.piAt.y) / 140, -1, 1), k)
    this.scold = Math.max(0, this.scold - dt); this.shake = this.shake.map(v => Math.max(0, v - dt))
    for (const s of this.sweets) {
      s.sv += (-340 * s.sq - 13 * s.sv) * Math.min(dt, 0.02); s.sq = clamp(s.sq + s.sv * Math.min(dt, 0.02), -0.35, 0.35)
      s.blink -= dt; if (s.blink < (this.calm ? 0 : -0.12)) s.blink = 2 + this.dice() * 5
    }
    this.move(dt)
  }
  protected done = false
  protected move(dt: number): void { void dt }
  protected end(at: number) { this.clock.at(at, () => { this.clock.hurry = false; this.tell({ k: 'done' }) }) }

  // ---------- painting ----------
  draw(c: Ctx, w: number, h: number) {
    const k = w / W, dpr = c.getTransform().a
    if (!this.art || this.art.dark !== this.dark || this.art.w !== w * dpr) {
      const cv = this.make(Math.ceil(w * dpr), Math.ceil(h * dpr)), b = cv.getContext('2d')!
      b.scale(k * dpr, k * dpr); this.paintBack(b); this.art = { dark: this.dark, w: w * dpr, cv }
    }
    c.save(); c.drawImage(this.art.cv, 0, 0, w, h); c.scale(k, k)
    if (this.clock.shake > 0) c.translate(Math.sin(this.clock.t * 70) * this.clock.shake * 4, Math.cos(this.clock.t * 60) * this.clock.shake * 3)
    this.paintScene(c); this.bits.draw(c, FLAT); c.restore()
  }
  /** Puts out the light everywhere but round one spot. */
  protected hush(c: Ctx, x: number, y: number, rx: number, ry: number) {
    if (this.quiet < 0.02) return
    for (const g of [1, 1.16, 1.34]) { c.globalAlpha = this.quiet * (this.dark ? 0.26 : 0.2); c.fillStyle = '#3a1230'; c.beginPath(); c.rect(-20, -20, W + 40, H + 40); c.ellipse(x, y, rx * g, ry * g, 0, 0, 7); c.fill('evenodd') }
    c.globalAlpha = 1
  }
  protected lone() { return this.sizes.findIndex(n => n > 0) }
  protected heapSweets(c: Ctx, h: number, legs = false) {
    const lit = this.hov ?? this.aim, who: Who = this.hov ? 'you' : 'pi', q = this.size(), sh = this.shake[h] > 0 && !this.calm ? Math.sin(this.shake[h] * 60) * 3 : 0
    const mid = this.plate(h), on = (s: Sweet) => lit?.h === h && s.i >= lit.i
    for (const s of this.sweets) {
      if (s.at !== 'heap' || s.h !== h) continue
      const hug = on(s), t = this.clock.t
      const x = s.x + sh + (hug ? (mid.x - s.x) * 0.1 + (this.calm ? 0 : Math.sin(t * 46 + s.i * 2) * 0.7) : 0), y = s.y - (hug ? 6 : 0)
      if (hug) for (const o of this.sweets) if (o.at === 'heap' && o.h === h && o.i < s.i && on(o) && Math.hypot(o.x - s.x, o.y - s.y) < q * 1.1) line(c, 3, COAT[h][1], () => { c.moveTo(x, y); c.lineTo(o.x + sh + (mid.x - o.x) * 0.1, o.y - 6) })
      drawSweet(c, s, x, y, q, { ring: hug ? colOf(who) : null, mood: hug ? 'hug' : s.at === 'heap' && lit?.h === h ? 'up' : 'ok', t, legs, lx: this.stage === 'you' ? 0 : 0.2, ly: this.stage === 'you' ? 0.6 : -0.8 })
    }
  }
  protected loose(c: Ctx, legs = false) { for (const s of this.sweets) if (s.at === 'air') drawSweet(c, s, s.x, s.y, this.size(), { ring: null, mood: 'whee', t: this.clock.t, legs }) }
  protected kept(c: Ctx, who: Who) { for (const s of this.sweets.filter(o => o.at === 'bowl' && o.who === who).sort((a, b) => a.y - b.y || a.x - b.x)) drawSweet(c, s, s.x, s.y - s.hop, this.size(), { ring: null, mood: 'nap', t: this.clock.t }) }
  protected count(c: Ctx, h: number, x: number, y: number) { text(c, `${this.sizes[h]}`, x, y, 19, this.dark ? '#fff3e6' : INK) }
  protected pi(c: Ctx) { drawPi(c, this.piAt.x, this.piAt.y, this.piAt.s, { face: this.face, lx: this.look.x, ly: this.look.y, t: this.clock.t, crown: this.crown, calm: this.calm }) }
  protected star(c: Ctx) { const s = this.sweets.find(o => o.at === 'last'); if (s) drawSweet(c, s, s.x, s.y, this.size(), { ring: null, mood: 'last', t: this.clock.t }) }
  /** The last sweet comes up to you, out of its wrapper, and is gone in three bites. */
  protected eatIt(s: Sweet, x: number, y: number) {
    const c = this.clock
    if (this.calm) { this.fly(s, 0, 0.5, { x, y, s: 3.4 }, 0, 0); c.act(0.8, 0.3, k => { s.a = 1 - k }); c.at(1.1, () => { s.at = 'gone'; this.face = 'dizzy'; this.done = true }); this.end(1.2); return }
    c.slowdown(0.55, 0.9)
    this.fly(s, 0, 0.55, { x, y, s: 4.4 }, 30, 1)
    c.at(0.68, () => { s.bare = 1; this.bits.spray('paper', 14, x / 36, y / 36, 0, 3, COAT[s.h], 0.2, 0.9); this.tell({ k: 'pop' }) })
    ;[0.88, 1.08, 1.28].forEach((t, i) => c.at(t, () => { s.bites = i + 1; s.sv += 6; c.freeze(0.05); c.jolt(0.35); this.bits.spray('chip', 9, x / 36, y / 36, 0, 3, COAT[s.h], 0.16, 0.6); this.tell({ k: 'bite' }) }))
    c.at(1.3, () => { s.at = 'gone'; this.face = 'dizzy'; this.done = true; this.bits.spray('star', 12, x / 36, y / 36, 0, 4, [YOU, '#fff2b8', PINK], 0.2, 1) })
    this.end(1.75)
  }
  /** Pi opens wide, and has all the time in the world. */
  protected piEats(s: Sweet, up: (k: number) => void) {
    const c = this.clock, m = { x: this.piAt.x, y: this.piAt.y + 17 * this.piAt.s }
    this.face = 'open'; c.slowdown(0.6, 1)
    this.fly(s, 0, 0.7, { ...m, s: 0.8 }, 14, 0); c.act(0, 0.7, up)
    c.at(0.72, () => { s.at = 'gone'; this.face = 'chew'; this.tell({ k: 'bite' }); this.bits.spray('chip', 6, m.x / 36, m.y / 36, 0, 2, COAT[s.h], 0.12, 0.5) })
    c.at(1.0, () => this.tell({ k: 'bite' })); c.act(1.05, 0.3, k => { this.flop = out(k) }, () => this.tell({ k: 'flop' }))
    c.act(1.25, 0.25, k => { this.crown = k }, () => { this.face = 'smug'; this.done = true })
    this.end(1.6)
  }
}

// ---------- drawing ----------
interface SweetLook { ring: string | null; mood: 'ok' | 'hug' | 'up' | 'whee' | 'nap' | 'last'; t: number; legs?: boolean; lx?: number; ly?: number }
/** A wrapped sweet with a face. No two in a heap look the same: stripes, dots, a swirl, and eyes near or far apart. */
function drawSweet(c: Ctx, s: Sweet, x: number, y: number, size: number, o: SweetLook) {
  const [col, side] = COAT[s.h], r = 12, seed = s.i * 3 + s.h
  c.save(); c.globalAlpha = s.a; c.translate(x, y); c.rotate(s.rot); const k = (size / 24) * s.s; c.scale(k * (1 + s.sq * 0.7), k * (1 - s.sq))
  if (o.legs) { const w = o.mood === 'whee' ? Math.sin(o.t * 30) * 4 : 0; line(c, 2.6, INK, () => { c.moveTo(-4, r - 2); c.lineTo(-4 + w, r + 5); c.moveTo(4, r - 2); c.lineTo(4 - w, r + 5) }) }
  if (!s.bare) for (const d of [-1, 1]) {
    const f = o.mood === 'whee' ? Math.sin(o.t * 34 + d) * 2.4 : 0
    c.fillStyle = side; c.beginPath(); c.moveTo(d * 9, 0); c.lineTo(d * 18, -6 + f); c.lineTo(d * 16, f); c.lineTo(d * 18, 7 + f); c.closePath(); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(d * 9, -1); c.lineTo(d * 17.4, -6.5 + f); c.lineTo(d * 15.4, f - 0.6); c.lineTo(d * 17.4, 5 + f); c.closePath(); c.fill()
  }
  for (let i = 0; i < s.bites; i++) { const a = [-0.7, 0.5, 2.6][i]; c.beginPath(); c.rect(-30, -30, 60, 60); c.arc(Math.cos(a) * 11, Math.sin(a) * 11, 8, 0, 7); c.clip('evenodd') }
  if (o.ring) ball(c, 0, 0, r + 2.6, r + 2.6, o.ring)
  ball(c, 0, 0, r, r, side); ball(c, 0, -1.2, r - 0.2, r - 1.3, col)
  c.save(); c.globalAlpha *= 0.42
  if (seed % 4 === 1) line(c, 2.4, '#fff', () => { c.moveTo(-8, 5); c.quadraticCurveTo(0, 11, 8, 5) })
  else if (seed % 4 === 2) for (const [a, b] of [[-8, 4], [8, 4], [0, 8.5], [-5, -9], [6, -8.6]]) ball(c, a, b, 1.5, 1.5, '#fff')
  else if (seed % 4 === 3) line(c, 2, '#fff', () => c.arc(0, -1, 9.6, 0.4, 2.7))
  c.restore(); ball(c, -5, -7.4, 3, 1.8, '#ffffffc0')
  const e = 3.7 + (seed % 3) * 0.7, wide = o.mood === 'hug' || o.mood === 'last' ? 1.25 : 1, shut = s.blink < 0 && o.mood !== 'whee', R = 2.9 * wide
  if (o.mood === 'nap' || o.mood === 'whee') line(c, 1.5, INK, () => { for (const d of [-1, 1]) { c.moveTo(d * e - 2.2, 0.6); c.quadraticCurveTo(d * e, -2.6, d * e + 2.2, 0.6) } })
  else if (o.mood === 'hug' && seed % 2) line(c, 1.6, INK, () => { for (const d of [-1, 1]) { c.moveTo(d * (e + 2), -3); c.lineTo(d * (e - 1.4), -0.8); c.lineTo(d * (e + 2), 1.4) } })
  else for (const d of [-1, 1]) if (shut) line(c, 1.4, INK, () => { c.moveTo(d * e - 2, 0); c.lineTo(d * e + 2, 0) }); else { ball(c, d * e, -0.8, R, R, '#fff'); ball(c, d * e + (o.mood === 'up' ? 0 : o.lx ?? 0), -0.8 + (o.mood === 'up' ? -1.3 : o.ly ?? 0), 1.5, 1.5, INK) }
  if (o.mood === 'hug' || o.mood === 'whee' || o.mood === 'last') ball(c, 0, 5, 2, 2.3, INK)
  else line(c, 1.3, INK, () => { c.moveTo(-1.8, 4.2); c.quadraticCurveTo(0, 5.6 + (seed % 2), 1.8, 4.2) })
  c.restore()
}

interface PiLook { face: Face; lx: number; ly: number; t: number; crown: number; calm: boolean }
/** Pi from the waist up: the same body as Mascot.tsx, with faces for sitting across a table. */
function drawPi(c: Ctx, x: number, y: number, k: number, o: PiLook) {
  const bob = o.calm ? 0 : Math.sin(o.t * (o.face === 'fret' ? 5 : 2)) * 1.2, sag = o.face === 'fret' ? 3 : o.face === 'dizzy' ? 5 : 0, jaw = o.face === 'chew' && !o.calm ? Math.abs(Math.sin(o.t * 13)) * 2 : 0
  c.save(); c.translate(x, y + bob * k + sag); c.scale(k, k); if (o.face === 'dizzy' && !o.calm) c.rotate(Math.sin(o.t * 3) * 0.07)
  if (o.face === 'frozen' && !o.calm) c.translate(Math.sin(o.t * 60) * 0.5, -2)
  c.translate(-52, -52)
  const body = () => { c.beginPath(); c.moveTo(20, 54); c.bezierCurveTo(12, 32, 30, 12, 52, 12); c.bezierCurveTo(74, 12, 92, 32, 84, 54); c.bezierCurveTo(80, 68, 68, 78, 52, 78); c.bezierCurveTo(36, 78, 24, 68, 20, 54); c.closePath() }
  c.save(); c.translate(0, 3); body(); c.fillStyle = PINK_D; c.fill(); c.restore(); body(); c.fillStyle = PINK; c.fill()
  line(c, 3, PINK_D, () => { c.moveTo(38, 22); c.bezierCurveTo(42, 28, 40, 34, 36, 38); c.moveTo(58, 16); c.bezierCurveTo(56, 24, 60, 30, 66, 32); c.moveTo(27, 40); c.quadraticCurveTo(33, 37, 37, 41); c.moveTo(72, 40); c.quadraticCurveTo(66, 38, 63, 42) })
  ball(c, 29, 67, 4, 4, '#ff6b8b90'); ball(c, 75, 67, 4, 4, '#ff6b8b90')
  const big = o.face === 'frozen' || o.face === 'watch' ? 11 : 9, pr = o.face === 'frozen' ? 2.6 : 4.5
  for (const ex of [40, 64]) {
    if (o.face === 'chew' || o.face === 'open') { line(c, 4, INK, () => { c.moveTo(ex - 7, 57); c.quadraticCurveTo(ex, 49, ex + 7, 57) }); continue }
    ball(c, ex, 56, big, big, '#fff')
    if (o.face === 'dizzy') { line(c, 2, INK, () => { for (let i = 0; i <= 26; i++) { const a = i * 0.5 + (o.calm ? 0 : o.t * 5), r = i * 0.3; c[i ? 'lineTo' : 'moveTo'](ex + Math.cos(a) * r, 56 + Math.sin(a) * r) } }); continue }
    ball(c, ex + o.lx * 4, 56 + o.ly * 4, pr, pr, INK); ball(c, ex + o.lx * 4 - 1.5, 54 + o.ly * 4, 1.4, 1.4, '#fff')
    if (o.face === 'smug') { c.fillStyle = PINK; c.fillRect(ex - 11, 45, 22, 9); line(c, 2.5, INK, () => { c.moveTo(ex - 9, 54); c.lineTo(ex + 9, 54) }) }
  }
  const L = (w: number, go: () => void) => line(c, w, INK, go)
  if (o.face === 'fret' || o.face === 'watch' || o.face === 'frozen') L(3, () => { c.moveTo(30, 45); c.lineTo(43, 40); c.moveTo(74, 45); c.lineTo(61, 40) })
  if (o.face === 'think') L(3, () => { c.moveTo(33, 43); c.lineTo(46, 45); c.moveTo(57, 42); c.quadraticCurveTo(64, 38, 71, 42) })
  if (o.face === 'ok') L(3.4, () => { c.moveTo(44, 69); c.quadraticCurveTo(52, 76, 60, 69) })
  else if (o.face === 'think') ball(c, 57, 71, 2.6, 2.8, INK)
  else if (o.face === 'frozen') ball(c, 52, 72, 3.4, 4, INK)
  else if (o.face === 'watch') ball(c, 52, 72, 6, 6, INK)
  else if (o.face === 'open') { ball(c, 52, 70, 10, 8.5, INK); ball(c, 52, 74, 6, 4, '#ff6b8b') }
  else if (o.face === 'chew') { ball(c, 66, 69 + jaw, 6, 5, PINK_D); L(3.4, () => { c.moveTo(45, 70 + jaw); c.quadraticCurveTo(52, 73 + jaw, 58, 70 - jaw) }) }
  else if (o.face === 'smug') L(3.4, () => { c.moveTo(45, 70); c.quadraticCurveTo(54, 75, 61, 66) })
  else L(3, () => { c.moveTo(42, 71); for (let i = 0; i < 4; i++) c.quadraticCurveTo(44.5 + i * 5, i % 2 ? 74 : 67, 47 + i * 5, 71) })
  if (o.face === 'fret' || o.face === 'frozen') { const d = o.calm ? 0 : (o.t * 14) % 14; c.fillStyle = '#6fd3ff'; c.beginPath(); c.moveTo(84, 28 + d); c.quadraticCurveTo(78, 38 + d, 84, 40 + d); c.quadraticCurveTo(90, 38 + d, 84, 28 + d); c.fill() }
  if (o.face === 'dizzy') { line(c, 3, '#9a85e6', () => { c.moveTo(88, 76); c.lineTo(96, 26) }); const f = o.calm ? 0 : Math.sin(o.t * 7) * 3; c.fillStyle = '#fff'; c.strokeStyle = '#9a85e6'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(96, 26); c.quadraticCurveTo(106, 20 + f, 118, 28 + f); c.lineTo(115, 43 + f); c.quadraticCurveTo(104, 38 - f, 94, 42); c.closePath(); c.fill(); c.stroke() }
  if (o.crown > 0) { c.save(); c.translate(52, lerp(-40, 14, ease(o.crown))); c.fillStyle = YOU; c.strokeStyle = YOU_D; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-14, 3); c.lineTo(-18, -14); c.lineTo(-8, -6); c.lineTo(0, -18); c.lineTo(8, -6); c.lineTo(18, -14); c.lineTo(14, 3); c.closePath(); c.fill(); c.stroke(); ball(c, 0, -3, 2.5, 2.5, '#ff6b6b'); c.restore() }
  c.restore()
}
/** Three round fingers and a thumb. `grip` closes it, `turn` turns it. */
function hand(c: Ctx, x: number, y: number, k: number, turn: number, grip: number, col: string, side: string) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(k, k)
  for (const [a, b] of [[side, 2.5], [col, 0]] as const) { for (const i of [-1, 0, 1]) ball(c, i * 9, 12 + b - grip * 5 - Math.abs(i) * 2, 6.4, 9, a); ball(c, -16 + grip * 3, 1 + b, 6, 8, a); ball(c, 0, b, 16, 14, a) }
  line(c, 1.8, side, () => { for (const d of [-4.5, 4.5]) { c.moveTo(d, 8 - grip * 4); c.lineTo(d, 14 - grip * 4) } }); c.restore()
}
const bowlBack = (c: Ctx, x: number, y: number, w: number, on: number, col: string, dark: boolean) => { ball(c, x, y + 30, w * 0.42, 5, '#3a123030'); if (on > 0.05) { c.globalAlpha = on; ball(c, x, y, w / 2 + 5, 14, col); c.globalAlpha = 1 } ball(c, x, y, w / 2, 9.5, dark ? '#c7b3dd' : '#d8cbf2'); ball(c, x, y + 1.5, w / 2 - 5, 7, '#6b4f8f') }
const bowlFront = (c: Ctx, x: number, y: number, w: number, col: string, side: string) => { c.fillStyle = side; c.beginPath(); c.moveTo(x - w / 2, y); c.bezierCurveTo(x - w * 0.44, y + 32, x - w * 0.2, y + 31, x, y + 31); c.bezierCurveTo(x + w * 0.2, y + 31, x + w * 0.44, y + 32, x + w / 2, y); c.ellipse(x, y, w / 2, 9.5, 0, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2, y); c.bezierCurveTo(x - w * 0.43, y + 27, x - w * 0.2, y + 27, x, y + 27); c.bezierCurveTo(x + w * 0.2, y + 27, x + w * 0.43, y + 27, x + w / 2, y); c.ellipse(x, y, w / 2, 9.5, 0, 0, Math.PI); c.closePath(); c.fill(); ball(c, x - w * 0.26, y + 15, w * 0.09, 3, '#ffffff70') }
const rowOf = (n: number, wide: number) => { let r = 0, w = wide; while (n >= w && w > 3) { n -= w; w--; r++ } return { r, i: n % w, w } }

// ---------- 1. the same table ----------
export class SameTable extends NimShow {
  protected piAt = { x: 180, y: 129, s: 1.3 }
  private paw = { x: 226, y: 166, grip: 0, shiver: 0 }
  /** Which paw is out: Pi reaches left with its left one, so an arm never crosses its face. */
  private home = 226
  protected size() { return this.sizes.length > 3 ? 25 : 30 }
  protected plate(h: number) { const n = this.sizes.length; return { x: W / 2 + (h - (n - 1) / 2) * (n > 3 ? 86 : 108), y: 306 } }
  protected seat(who: Who, n: number) { const { r, i, w } = rowOf(n, 8), k = who === 'you' ? 0.62 : 0.5, q = who === 'you' ? 14 : 11, b = this.bowl(who); return { x: b.x + (i - (w - 1) / 2) * q, y: b.y - 1 - r * q * 0.7, s: k * (this.sizes.length > 3 ? 1.1 : 0.95) } }
  private bowl(who: Who) { return who === 'you' ? { x: 122, y: 394, w: 142 } : { x: 303, y: 180, w: 106 } }
  protected reset() { this.paw = { x: 226, y: 166, grip: 0, shiver: 0 }; this.home = 226; this.done = false }
  private to(at: number, dur: number, x: number, y: number, grip: number) { let a = { ...this.paw }; this.clock.act(at, dur, k => { const e = ease(k); this.paw.x = lerp(a.x, x, e); this.paw.y = lerp(a.y, y, e); this.paw.grip = lerp(a.grip, grip, e) }, () => { a = { ...this.paw } }) }
  protected startled(at: number) { this.to(at, 0.1, 252, 104, 0); this.to(at + 0.8, 0.35, 226, 166, 0) }
  protected reach(h: number, i: number, at: number, dur: number, scared: boolean) { const p = this.spot(h, Math.max(i, this.sizes[h] - 1)); const home = p.x < 180 ? 134 : 226; this.clock.at(at, () => { this.paw = { x: home, y: 166, grip: 0, shiver: scared ? 1 : 0 }; this.home = home }); this.to(at + 0.002, dur - 0.002, p.x + 6, p.y - 25, 0) }
  protected carry(list: Sweet[], who: Who, at: number) {
    list.forEach((s, j) => this.fly(s, at + j * 0.06, 0.32, this.seat(who, s.n), who === 'you' ? 34 : 24, who === 'you' ? 1 : -1, () => this.land(s)))
    const t = at + (list.length - 1) * 0.06 + 0.32
    if (who === 'pi') { this.to(at, 0.07, this.paw.x, this.paw.y + 12, 1); this.to(at + 0.1, 0.3, 284, 160, 1); this.to(Math.max(at + 0.42, t), 0.22, this.home, 166, 0); this.clock.at(t, () => { this.paw.shiver = 0 }) }
    return t
  }
  protected finale(s: Sweet, who: Who) {
    if (who === 'you') { this.eatIt(s, 180, 262); return }
    this.piEats(s, () => { this.paw.x = s.x + 14; this.paw.y = s.y + 4; this.paw.grip = 1 }); this.to(0.8, 0.3, this.home, 166, 0)
  }
  protected paintBack(c: Ctx) {
    const d = this.dark
    box(c, 0, 0, W, H, 0, d ? '#5a3346' : '#ffe6d1'); for (let i = 0; i < 9; i++) box(c, i * 44 + 4, 0, 18, 170, 0, d ? '#643b4f' : '#ffdcc0')
    // A shelf of jars.
    box(c, 14, 74, 76, 8, 4, d ? '#7d4a38' : '#d98a58'); [['#ff8fb8', 22, 26], ['#6fd3ff', 48, 34], ['#ffc83d', 72, 22]].forEach(([col, x, h]) => { box(c, x as number - 4, 74 - (h as number), 20, h as number, 6, d ? '#ffffff25' : '#ffffffb0'); box(c, x as number - 2, 74 - (h as number) * 0.6, 16, (h as number) * 0.6 - 2, 4, col as string); box(c, x as number - 3, 72 - (h as number) - 2, 18, 6, 3, '#9c5230') })
    ball(c, 180, 100, 112, 84, d ? '#ffd9a018' : '#ffffff60')
  }
  protected paintScene(c: Ctx) {
    const d = this.dark; this.pi(c)
    // The cloth hangs over an edge that is nearer to you, so the table has a near and a far.
    const T = (y: number) => 26 - (y - 166) * 0.2
    c.fillStyle = d ? '#6d3a4e' : '#e88a9f'; c.beginPath(); c.moveTo(T(166), 166); c.lineTo(W - T(166), 166); c.lineTo(W - T(428), 428); c.lineTo(W, H + 20); c.lineTo(0, H + 20); c.lineTo(T(428), 428); c.closePath(); c.fill()
    c.save(); c.beginPath(); c.moveTo(T(166), 166); c.lineTo(W - T(166), 166); c.lineTo(W - T(426), 426); c.lineTo(T(426), 426); c.closePath(); c.fillStyle = d ? '#9b5a70' : '#fff4ef'; c.fill(); c.clip()
    c.fillStyle = d ? '#8b4c62' : '#ffd3dc'; for (let i = 0; i < 8; i++) { const a = (i + 0.15) / 8, b = (i + 0.65) / 8, x = (k: number, y: number) => lerp(T(y), W - T(y), k); c.globalAlpha = 0.6; c.beginPath(); c.moveTo(x(a, 166), 166); c.lineTo(x(b, 166), 166); c.lineTo(x(b, 426), 426); c.lineTo(x(a, 426), 426); c.fill() }
    for (let i = 0, y = 170; i < 7; i++) { const h = 14 + i * 3.4; c.fillRect(0, y, W, h); y += h * 1.95 } c.globalAlpha = 1
    // The light is on whoever's turn it is.
    c.globalAlpha = d ? 0.24 : 0.6; ball(c, 180, lerp(176, 404, this.mine), lerp(150, 190, this.mine), lerp(28, 46, this.mine), d ? '#ffe3a0' : '#ffe08a'); c.globalAlpha = 1; c.restore()
    this.piBowl(c)
    this.sizes.forEach((n, h) => { const p = this.plate(h), q = this.size(), sh = this.shake[h] && !this.calm ? Math.sin(this.shake[h] * 60) * 3 : 0; ball(c, p.x, p.y + 5, q * 1.72, 9, '#3a123026'); ball(c, p.x + sh, p.y + 1, q * 1.66, 9, d ? '#a892c4' : '#c9b8ff'); ball(c, p.x + sh, p.y - 2, q * 1.66, 9, d ? '#e8dcf5' : '#ffffff'); ball(c, p.x + sh, p.y - 2, q * 1.25, 6, d ? '#d3c2e8' : '#efe8ff'); if (!this.quiet || n) this.count(c, h, p.x, p.y + 24) })
    this.sizes.forEach((_, h) => this.heapSweets(c, h))
    const y = this.bowl('you'); bowlBack(c, y.x, y.y, y.w, this.mine, YOU, d); this.kept(c, 'you'); bowlFront(c, y.x, y.y, y.w, '#6fd3ff', '#2a9fd6')
    const f = this.flop, up = this.mine * (1 - f), wig = this.calm ? 0 : Math.sin(this.clock.t * 3) * 0.08 * up
    c.save(); line(c, 26, '#7b61ff', () => { c.moveTo(300, H + 30); c.lineTo(292, 440 - up * 14 + f * 6) }); hand(c, 292, 424 - up * 18 + f * 8, 1.15, Math.PI + wig + f * 0.5, this.won === 'you' ? 0 : 0.15, YOU, YOU_D); c.restore()
    const h = this.lone(); if (h >= 0) { const p = this.plate(h); this.hush(c, p.x, p.y - 26, 62, 58) } else this.hush(c, 180, this.won === 'pi' ? 118 : 250, 96, 84)
    this.paws(c); this.loose(c); this.star(c)
  }
  private piBowl(c: Ctx) { const p = this.bowl('pi'); bowlBack(c, p.x, p.y, p.w, 1 - this.mine, PI, this.dark); this.kept(c, 'pi'); c.save(); bowlFront(c, p.x, p.y, p.w, '#c9b8ff', '#9a85e6'); c.restore() }
  private paws(c: Ctx) {
    const p = this.paw, t = this.clock.t, sh = !this.calm && p.shiver ? Math.sin(t * 40) * 1.6 : 0, no = this.scold > 0 && !this.calm ? Math.sin(t * 22) * 0.4 : 0
    const rest = this.home === 226 ? 134 : 226, side = this.home === 226 ? 1 : -1, sx = 180 + side * 50
    hand(c, rest, 168 + (this.face === 'think' && !this.calm ? -Math.abs(Math.sin(t * 7)) * 4 : 0), 0.9, 0, 0, PINK, PINK_D)
    const at = this.scold > 0 ? { x: 180 + side * 72, y: 118 } : p, away = Math.hypot(at.x - this.home, at.y - 166) > 8
    if (away) for (const [w, col] of [[19, PINK_D], [15, PINK]] as const) line(c, w, col, () => { c.moveTo(sx, 154); c.quadraticCurveTo(lerp(sx, at.x, 0.55) + side * 20, lerp(154, at.y, 0.3), at.x + sh, at.y - 4) })
    hand(c, at.x + sh, at.y, 0.9, at.y < 130 ? Math.PI + no : 0, p.grip, PINK, PINK_D)
  }
}

// ---------- 2. the claw machine ----------
interface Claw { x: number; y: number; open: number }
export class ClawMachine extends NimShow {
  protected piAt = { x: 180, y: 150, s: 0.98 }
  private claws: Record<Who, Claw> = { you: { x: 58, y: 84, open: 1 }, pi: { x: 302, y: 84, open: 1 } }
  private held = new Map<Sweet, { x: number; y: number; who: Who }>()
  protected size() { return this.sizes.length > 3 ? 22.5 : 27 }
  protected plate(h: number) { const n = this.sizes.length; return { x: W / 2 + (h - (n - 1) / 2) * (n > 3 ? 73 : 92), y: 338 } }
  protected seat(who: Who, n: number) { return { x: (who === 'you' ? 18 : W - 18) + (n % 2 ? 6 : -6), y: 372 - n * 7.4, s: 0.6 * (this.sizes.length > 3 ? 1.07 : 0.9) } }
  protected reset() { this.claws = { you: { x: 58, y: 84, open: 1 }, pi: { x: 302, y: 84, open: 1 } }; this.held.clear(); this.done = false }
  private to(who: Who, at: number, dur: number, x: number | null, y: number | null, open: number | null) { const c = this.claws; let a = { ...c[who] }; this.clock.act(at, dur, k => { const e = ease(k), o = c[who]; if (x !== null) o.x = lerp(a.x, x, e); if (y !== null) o.y = lerp(a.y, y, e); if (open !== null) o.open = lerp(a.open, open, e) }, () => { a = { ...c[who] } }) }
  protected reach(h: number, i: number, at: number, dur: number, scared: boolean) { const p = this.spot(h, Math.max(i, this.sizes[h] - 1)); this.to('pi', at, dur, this.plate(h).x, null, 1); this.to('pi', at + dur * 0.6, scared ? 0.4 : 0.25, null, p.y - 50, 1) }
  private grab(list: Sweet[], who: Who, at: number) {
    const h = list[0].h, x = this.plate(h).x, top = Math.min(...list.map(s => s.y)), t = who === 'you' ? 0.14 : 0
    if (who === 'you') this.to(who, at, 0.14, x, null, 1)
    this.to(who, at + t, 0.13, x, top - 12, 1); this.to(who, at + t + 0.13, 0.06, null, null, 0)
    this.clock.at(at + t + 0.19, () => { const o = this.claws[who]; for (const s of list) this.held.set(s, { x: (s.x - o.x) * 0.82, y: s.y - o.y, who }); this.clock.jolt(0.12); this.tell({ k: 'grab' }) })
    this.to(who, at + t + 0.2, 0.16, null, 100, null)
    return at + t + 0.36
  }
  protected carry(list: Sweet[], who: Who, at: number, last: boolean) {
    // The last sweet goes up with the others and stays in the claw.
    const all = last ? [...list, ...this.sweets.filter(s => s.at === 'air' && !list.includes(s) && s.i === 0 && s.h === list[0].h)] : list
    const t = this.grab(all, who, at), x = who === 'you' ? 30 : W - 30
    this.to(who, t, 0.18, x, null, null); this.to(who, t + 0.18, 0.05, null, null, last ? 0.4 : 1)
    list.forEach((s, j) => { this.clock.at(t + 0.18 + j * 0.05, () => this.held.delete(s)); this.fly(s, t + 0.181 + j * 0.05, 0.2, this.seat(who, s.n), 0, 0.5, () => this.land(s)) })
    const end = t + 0.19 + (list.length - 1) * 0.05 + 0.2
    if (!last) this.to(who, end, 0.2, who === 'you' ? 58 : 302, 84, 1)
    return end
  }
  protected finale(s: Sweet, who: Who) {
    const alone = !this.held.has(s), t = alone ? this.grab([s], who, 0) : 0
    if (alone) this.clock.slowdown(0.7, 1)
    this.to(who, t, 0.3, who === 'you' ? 84 : 262, 100, 0)
    this.clock.at(t + 0.32, () => { this.held.delete(s); this.claws[who].open = 1; if (who === 'you') this.eatIt(s, 180, 250); else this.piEats(s, () => {}) })
  }
  protected move() { for (const [s, o] of this.held) { const k = this.claws[o.who], sw = this.calm ? 0 : Math.sin(this.clock.t * 9) * 2; s.x = k.x + o.x + sw * (o.y / 40); s.y = k.y + o.y } }
  protected paintBack(c: Ctx) {
    const d = this.dark
    box(c, 0, 0, W, H, 0, d ? '#a8405f' : '#ff7f9f'); box(c, 0, 396, W, 44, 0, d ? '#7d2c48' : '#e0587c')
    box(c, 36, 54, W - 72, 338, 16, d ? '#59304a' : '#fff0dc'); box(c, 36, 270, W - 72, 122, [0, 0, 16, 16], d ? '#6e3d59' : '#ffd9b8')
    for (let i = 0; i < 6; i++) box(c, 50 + i * 46, 64, 22, 200, 10, d ? '#ffffff08' : '#ffffff70')
    for (const x of [18, W - 18]) { box(c, x - 14, 110, 28, 276, 12, d ? '#45203a' : '#fff7fb'); box(c, x - 14, 110, 5, 276, 4, '#ffffff50') }
  }
  protected paintScene(c: Ctx) {
    const d = this.dark, t = this.clock.t
    for (let i = 0; i < 13; i++) { const x = 20 + i * 26.7, mine = i < 6.5, on = this.won ? (this.won === 'you') === mine || i === 6 : i === 6 || (mine ? this.mine > 0.5 : this.mine < 0.5), hot = on && (this.calm || Math.floor(t * 5 + i) % 3 > 0); ball(c, x, 24, 8.5, 8.5, d ? '#5a1f38' : '#c94468'); ball(c, x, 23, 7, 7, i === 6 ? '#fff' : hot ? (mine ? '#ffe08a' : '#c9b8ff') : mine ? '#a8811f' : '#584a9c') }
    this.pi(c); for (const x of [148, 212]) hand(c, x, 172, 0.55, 0, 0.2, PINK, PINK_D)
    box(c, 40, 176, W - 80, 7, 3, d ? '#8a5870' : '#f0b98c')
    this.kept(c, 'you'); this.kept(c, 'pi')
    for (const w of ['you', 'pi'] as const) { const x = w === 'you' ? 18 : W - 18, on = w === 'you' ? this.mine : 1 - this.mine; line(c, 4, colOf(w), () => c.roundRect(x - 14, 110, 28, 276, 12)); if (on > 0.05) { c.globalAlpha = on * 0.35; line(c, 9, colOf(w), () => c.roundRect(x - 14, 110, 28, 276, 12)); c.globalAlpha = 1 } }
    this.sizes.forEach((_, h) => { const p = this.plate(h), q = this.size(), sh = this.shake[h] && !this.calm ? Math.sin(this.shake[h] * 60) * 3 : 0; ball(c, p.x + sh, p.y + 4, q * 1.5, 9, d ? '#c26a3a' : '#d6702e'); ball(c, p.x + sh, p.y, q * 1.5, 9, '#ffa76b'); ball(c, p.x + sh, p.y - 1, q * 1.2, 6, '#ffc39a'); this.count(c, h, p.x, p.y + 27) })
    this.sizes.forEach((_, h) => this.heapSweets(c, h))
    const h = this.lone(); if (h >= 0) { const p = this.plate(h); this.hush(c, p.x, p.y - 26, 56, 56) } else this.hush(c, 180, this.won === 'pi' ? 134 : 240, 96, 84)
    line(c, 7, d ? '#8f7a9c' : '#b9a5c9', () => { c.moveTo(40, 58); c.lineTo(W - 40, 58) })
    this.loose(c)
    for (const w of ['pi', 'you'] as const) this.claw(c, this.claws[w], w)
    this.star(c); this.sticks(c)
    c.save(); c.globalAlpha = d ? 0.06 : 0.28; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(60, 60); c.lineTo(96, 60); c.lineTo(48, 230); c.lineTo(40, 230); c.fill(); c.restore()
  }
  private claw(c: Ctx, k: Claw, w: Who) {
    const on = w === 'you' ? this.mine : 1 - this.mine, bad = w === 'pi' && this.face === 'fret' && !this.calm && this.stage !== 'you' ? Math.sin(this.clock.t * 34) * 2 : 0, x = k.x + bad, no = w === 'pi' && this.scold > 0 && !this.calm ? Math.sin(this.clock.t * 24) * 6 : 0, col = colOf(w), side = w === 'you' ? YOU_D : '#4a2fc4'
    line(c, 3, this.dark ? '#cdbbe0' : '#7a6a94', () => { c.moveTo(k.x, 58); c.lineTo(x + no, k.y - 10) }); box(c, k.x - 13, 50, 26, 14, 5, side)
    c.save(); c.translate(x + no, k.y); for (const d of [-1, 1]) { const o = 9 + k.open * 13; for (const [wd, cc, dy] of [[8, side, 1.5], [5.5, col, 0]] as const) line(c, wd, cc, () => { c.moveTo(d * 6, -6 + dy); c.lineTo(d * (o + 9), 8 + dy); c.lineTo(d * o, 26 + dy) }) }
    box(c, -13, -15, 26, 15, 7, side); box(c, -13, -17, 26, 15, 7, on > 0.5 ? col : side); c.restore()
  }
  private sticks(c: Ctx) { for (const w of ['you', 'pi'] as const) { const x = w === 'you' ? 100 : 260, on = w === 'you' ? this.mine : 1 - this.mine, k = clamp((this.claws[w].x - 180) / 120, -1, 1) * 0.5; ball(c, x, 424, 26, 9, '#3a123040'); c.save(); c.translate(x, 424); c.rotate(on > 0.5 ? k : 0); line(c, 7, '#4a2333', () => { c.moveTo(0, 0); c.lineTo(0, -20) }); ball(c, 0, -23, 10, 10, colOf(w)); ball(c, -3, -26, 3, 2.4, '#ffffffb0'); c.restore() } }
}

// ---------- 3. two teams ----------
export class TwoTeams extends NimShow {
  protected piAt = { x: 52, y: 92, s: 0.86 }
  private bounce = 0
  protected size() { return this.sizes.length > 3 ? 25 : 30 }
  protected plate(h: number) { const n = this.sizes.length; return { x: W / 2 + (h - (n - 1) / 2) * (n > 3 ? 86 : 108), y: 292 } }
  protected seat(who: Who, n: number) { const r = Math.floor(n / 9), y = who === 'you' ? 376 + r * 19 : 124 - r * 19; return { x: 118 + (n % 9) * 26 + (r % 2 ? 8 : 0), y, s: this.sizes.length > 3 ? 0.86 : 0.72 } }
  protected reset() { this.done = false; this.bounce = 0 }
  protected reach() { /* Pi's flag does the pointing: the ones it wants stand up */ }
  protected carry(list: Sweet[], who: Who, at: number) {
    const p = this.plate(list[0].h)
    list.forEach((s, j) => { const t = at + j * 0.07, side = j % 2 ? 1 : -1; this.fly(s, t, 0.17, { x: p.x + side * 30, y: p.y + (who === 'you' ? 32 : -4), s: 0.92 }, 34, 0); this.fly(s, t + 0.171, 0.27, this.seat(who, s.n), 26, 0, () => this.land(s)) })
    return at + (list.length - 1) * 0.07 + 0.45
  }
  protected finale(s: Sweet, who: Who) {
    const c = this.clock, y = who === 'you' ? 352 : 64, to = { x: 214, y, s: 1.35 }, high = who === 'you' ? 46 : 14
    if (this.calm) { this.fly(s, 0, 0.5, to, 0, 0); c.at(0.7, () => this.over(who)); this.end(0.9); return }
    c.slowdown(0.5, 0.9); this.fly(s, 0, 0.5, to, 50, 0)
    ;[0, 1, 2].forEach(i => { const t = 0.5 + i * 0.36; c.at(t, () => { this.bounce = 1; this.tell({ k: 'toss' }) }); this.fly(s, t + 0.001, 0.355, to, high + i * 16, i === 2 ? 1 : 0) })
    c.at(0.55, () => this.over(who)); c.at(1.58, () => this.bits.spray('paper', 26, 214 / 36, y / 36, 0, 5, who === 'you' ? [YOU, '#ff8fb8', '#6fd3ff'] : ['#c9b8ff', PI], 0.2, 1.2)); this.end(1.9)
  }
  private over(who: Who) { if (who === 'you') this.face = 'dizzy'; else { this.face = 'smug'; this.clock.act(0, 0.3, k => { this.crown = k }) } this.clock.act(0, 0.3, k => { this.flop = who === 'pi' ? k : 0 }); this.done = true }
  protected move(dt: number) {
    this.bounce = Math.max(0, this.bounce - dt * 2.6)
    // A crowd keeps busy while you think. It says whose turn it is and nothing else.
    for (const s of this.sweets) if (s.at === 'bowl') { const up = this.won ? s.who === this.won : s.who === (this.stage === 'you' ? 'you' : 'pi'); s.hop = this.calm || !up ? 0 : this.won ? Math.max(0, Math.sin(this.bounce * 8.5)) * 9 : Math.max(0, Math.sin(this.clock.t * 6 + s.n * 0.9)) * 3 }
  }
  protected paintBack(c: Ctx) {
    const d = this.dark
    box(c, 0, 0, W, H, 0, d ? '#6b3f5e' : '#c9efff'); ball(c, 316, 26, 20, 20, d ? '#ffe3b0' : '#ffd76b'); for (const [x, y, s] of [[150, 20, 1], [236, 30, 0.8]]) for (const k of [-1, 0, 1]) ball(c, x + k * 15 * s, y - (k ? 0 : 6), 14 * s, 10 * s, d ? '#ffffff14' : '#ffffffc0')
    ball(c, 180, 420, 330, 270, d ? '#3f6b4c' : '#a8e08a'); ball(c, 180, 470, 330, 250, d ? '#4b7a56' : '#b8f28c')
    for (const [y, col] of [[136, '#d98a58'], [366, '#d98a58']] as const) for (let r = 0; r < 3; r++) { const yy = y === 136 ? y - r * 19 : y + 24 + r * 19; box(c, 98, yy, 252, 13, 6, d ? '#5e3a33' : '#9c5230'); box(c, 98, yy - 3, 252, 12, 6, d ? '#8a5644' : col) }
  }
  protected paintScene(c: Ctx) {
    const d = this.dark, t = this.clock.t
    c.globalAlpha = d ? 0.22 : 0.5; ball(c, 200, lerp(120, 398, this.mine), 190, 50, d ? '#ffe3a0' : '#fff2b8'); c.globalAlpha = 1
    this.flag(c, 88, 142, PI, 1 - this.mine, this.won === 'you'); this.flag(c, 88, 424, YOU, this.mine, this.won === 'pi')
    this.pi(c); if (this.scold > 0) hand(c, 90, 70, 0.6, Math.PI + (this.calm ? 0 : Math.sin(t * 22) * 0.4), 0, PINK, PINK_D)
    hand(c, 44, 404 - this.mine * 14 + this.flop * 12, 1.2, Math.PI + this.flop * 0.6 + (this.calm ? 0 : Math.sin(t * 3) * 0.08 * this.mine), this.won === 'you' ? 0 : 0.2, YOU, YOU_D)
    this.kept(c, 'pi'); this.kept(c, 'you')
    this.sizes.forEach((_, h) => { const p = this.plate(h), q = this.size(), sh = this.shake[h] && !this.calm ? Math.sin(this.shake[h] * 60) * 3 : 0; ball(c, p.x, p.y + 28, q * 1.6, 8, '#1e3a2830'); box(c, p.x - q * 1.45 + sh, p.y, q * 2.9, 28, 8, d ? '#6d4433' : '#b5683f'); ball(c, p.x + sh, p.y, q * 1.5, 10, d ? '#d9a877' : '#ffd9a8'); ball(c, p.x + sh, p.y, q * 1.1, 6.5, d ? '#c18f60' : '#f0bd84'); text(c, `${this.sizes[h]}`, p.x + sh, p.y + 19, 17, '#fff') })
    this.sizes.forEach((_, h) => this.heapSweets(c, h, true))
    const h = this.lone(); if (h >= 0) { const p = this.plate(h); this.hush(c, p.x, p.y - 26, 62, 60) }
    this.loose(c, true); this.star(c)
  }
  private flag(c: Ctx, x: number, y: number, col: string, on: number, down: boolean) {
    const up = down ? 0 : on, w = (i: number) => (this.calm ? 0 : Math.sin(this.clock.t * 6 + i) * 3 * up)
    line(c, 4, '#9c5230', () => { c.moveTo(x, y); c.lineTo(x, y - 74) })
    const top = y - lerp(30, 72, up); c.fillStyle = col; c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x + 13, top + w(0) - 3, x + 27, top + w(1) + 2); c.lineTo(x + 20, top + 10 + w(1)); c.lineTo(x + 27, top + 20 + w(1)); c.quadraticCurveTo(x + 13, top + 16 + w(0), x, top + 21); c.closePath(); c.fill(); if (up > 0.5) { c.save(); c.translate(x + 11, top + 10 + w(0)); star(c, 5, '#fff'); c.restore() }
  }
}
