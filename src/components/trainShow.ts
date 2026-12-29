import { ball, type Ctx } from './chaserArt'
import type { Mood as PalMood } from './stampedeArt'
import { Bits } from './show/bits'
import { clamp, Clock, ease, lerp } from './show/clock'
import type { Show } from './show/stage'
import { CHUNK, expected, type Dir } from '../lib/memory'
import { showEnds, spans, stops } from '../lib/memoryTime'
import { seeded } from '../lib/rng'
import { arch, BOARD_Z, COATS, coupler, DIGIT, drawEngine, drawWagon, ENGINE, gate, Lens, LONG, mountain, pal, rails, strip, tree, TRIOS, tunnel, WIDE, type Face, type Pair, type Place, type View } from './trainArt'

/**
 * Digit span's train on its toy table. Digits ride past in wagons and into a
 * tunnel, then the player calls the wagons back: engine first out of the far
 * end, or backing out of the end they went into, last wagon first.
 *
 * It's a memory test, so the show may not change it. When a digit can be read
 * comes from src/lib/memoryTime.ts and what counts as right from
 * src/lib/memory.ts. The train stands still while a digit is up, nobody fidgets
 * meanwhile, and until the player checks, a wrong digit rolls out exactly like
 * a right one.
 */
export type Tell =
  /** The train comes in; the i-th digit is up; it rolls to the next stop; every wagon is in the tunnel; the player may type. */
  | { k: 'arrive' } | { k: 'digit'; i: number } | { k: 'joint' } | { k: 'tunnel' } | { k: 'ready' }
  /** The no-th wagon is called back, or sent away again, or there is none to call or send. */
  | { k: 'roll'; no: number } | { k: 'back' } | { k: 'none' }
  | { k: 'right'; best: boolean } | { k: 'ride'; i: number } | { k: 'leave' }
  /** The first wrong wagon stops dead, the ones behind bump into it, and the wrong ones show what was on them. `close`: only one was wrong. */
  | { k: 'brake'; close: boolean } | { k: 'bump'; i: number } | { k: 'truth' }
export interface Options {
  dark?: boolean; calm?: boolean
  /** The best span so far, 0 for none. The engine flies a flag once there is one, and a new best hoists it again. */
  best?: number
  tell?: (e: Tell) => void
  /** The real time in ms, so a slow phone never keeps a digit up for longer. Without it the show counts its own. */
  now?: () => number
  /** How big a digit is while it is up, in pixels: what it always was, unless the stage is a small one (How to play). */
  px?: number
}
/** show: the digits ride past. call: the player types. right, miss: the answer is checked. */
export type Phase = 'show' | 'call' | 'right' | 'miss'

/** How far the middle of the first wagon is behind the engine's, from one wagon to the next, and the extra gap between threes. */
const FIRST = ENGINE.back + 0.1 + LONG / 2, PITCH = LONG + 0.1, TRIO_GAP = 0.2
/** How tight the bends are. */
const BEND = 0.85
/** A blind takes this long to go up, and the same to come down again, so a digit is up for as long as it ever was. */
const BLIND = 50
/** The size a digit is shown at: 9rem one by one, 6rem in a three. */
export const SHOWN_PX = { one: 144, three: 96 }
/** Seconds without a tap before the pals on the grass nod off. */
const DOZE = 9

const PALETTES = {
  light: { wall: ['#ffe9d6', '#ffdcc0'], table: ['#e8b98a', '#c98f5c'], mat: ['#9bdc9a', '#6cb874'], rock: ['#c9b3e6', '#a488cc'] as Pair, snow: '#ffffff' },
  dark: { wall: ['#4a3642', '#5a4048'], table: ['#7a5140', '#573728'], mat: ['#4b7a5c', '#345a43'], rock: ['#7f6b93', '#5d4c70'] as Pair, snow: '#e6dcef' },
}
interface Loose { z: number; v: number; x: number; vx: number }

export class TrainShow implements Show {
  readonly o: Options
  readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(11)
  seq = ''; dir: Dir = 'forward'; typed = ''
  phase: Phase = 'call'
  /** ms since this phase began. */
  ms = 0
  private n = 0
  /** How far each wagon is behind the engine. */
  private at: number[] = []
  /** Where the engine is along the rails, and how fast it goes. */
  private q = 0
  private v = 0
  private from = 0
  /** in: off into the tunnel. out: to where the called wagons stand. off: away with everyone on board. */
  private part: 'in' | 'out' | 'off' = 'out'
  private open: number[] = []
  /** Each wagon's own hop and jerk. */
  private loose: Loose[] = []
  private riders: number[] = []
  private truth: number[] = []
  private smoke: { x: number; y: number; z: number; t: number; r: number }[] = []
  private puffed = 0
  /** The camera goes from one view to the other: close on a wagon, or over the whole table. */
  private view: ['near' | 'far', 'near' | 'far'] = ['far', 'far']
  private vk = 1
  private vt = 0.6
  private best = 0
  private beaten = false
  private flagUp = 0
  private toot = 0
  private pals = Array.from({ length: 5 }, (_, i) => ({ look: i * 7 + 2, z: 0, v: 0, next: 1 + i * 0.7 }))
  private digits = 0
  private joints = 0
  private t = 0
  private began = 0
  private quiet = 0
  /** This round has one wagon more than the last. */
  private grew = false
  /** Something has changed since the last picture. */
  private fresh = true

  constructor(o: Options = {}) { this.o = o; this.clock.calm = !!o.calm; this.bits = new Bits(this.dice); this.bits.calm = !!o.calm; this.wait(4, 'forward', o.best ?? 0) }
  private tell(e: Tell) { this.o.tell?.(e) }
  setLook(dark: boolean, calm: boolean) { this.fresh = true; this.o.dark = dark; this.o.calm = this.clock.calm = this.bits.calm = calm }

  // ---------- the rails ----------
  private get len() { return (this.at[this.n - 1] ?? FIRST) + LONG / 2 + ENGINE.front }
  /** Half the front of the track: just long enough for the whole train. */
  private get half() { return this.len / 2 + 0.08 }
  /** How far back the rails run from the bends to the tunnel. */
  private get deep() { return 1.15 + this.half * 0.36 }
  /** The way into the tunnel is this far along the rails from the middle, and the way out this far before it. */
  private get mouth() { return this.half + (BEND * Math.PI) / 2 + this.deep }
  /** Where a point of the rails is. 0 is the middle of the front, and the train runs left. */
  path(s: number): Place {
    if (Math.abs(s) <= this.half) return { x: -s, y: 0, a: Math.PI, hop: 0, tip: 0 }
    const A = this.half, d = s > 0 ? 1 : -1, f = Math.min(Math.PI / 2, (Math.abs(s) - A) / BEND), on = Math.max(0, Math.abs(s) - A - (BEND * Math.PI) / 2)
    return { x: -d * (A + BEND * Math.sin(f)), y: BEND * (Math.cos(f) - 1) - on, a: Math.PI + d * f, hop: 0, tip: 0 }
  }
  /** Where the engine stands with `k` wagons called. The last one called is just round the bend, the next one still on it. */
  private slot(k: number) {
    const s = this.half - LONG / 2 - 0.12, { at, n } = this
    if (this.dir === 'backward') return k ? s + at[n - k] : s + at[n - 1] + PITCH
    return k ? at[k - 1] - s : at[0] - s - PITCH
  }
  /** Which wagon the k-th typed digit belongs to. */
  private wagon(k: number) { return this.dir === 'backward' ? this.n - 1 - k : k }

  // ---------- a round ----------
  private couple(seq: string, dir: Dir) {
    this.grew = seq.length > this.n && dir === this.dir && this.phase === 'right'
    this.seq = seq; this.dir = dir; this.n = seq.length; this.typed = ''; this.clock.clear(); this.bits.clear()
    this.at = [...seq].map((_, i) => FIRST + i * PITCH + (dir === 'chunks' ? Math.floor(i / CHUNK) * TRIO_GAP : 0))
    this.open = this.at.map(() => 0); this.truth = this.at.map(() => 0); this.riders = this.at.map(() => 0); this.loose = this.at.map(() => ({ z: 0, v: 0, x: 0, vx: 0 }))
    this.ms = 0; this.v = 0; this.quiet = 0; this.fresh = true
  }
  /** Before a run: the train stands in the tunnel, ready to come out the way it will be called. `best` is the span to beat, 0 for none. */
  wait(n: number, dir: Dir, best: number) {
    this.couple('0'.repeat(n), dir); this.best = best; this.beaten = false; this.flagUp = best > 0 ? 1 : 0
    this.phase = 'call'; this.part = 'out'; this.q = this.slot(0); this.view = ['far', 'far']; this.vk = 1
  }
  /** A new row of digits. The train comes in at once, and the first digit is up after LEAD, as it always was. */
  round(seq: string, dir: Dir) {
    this.couple(seq, dir)
    this.phase = 'show'; this.began = this.o.now?.() ?? 0; this.digits = this.joints = 0
    this.from = this.stopAt(0) - 3.1; this.q = this.from
    this.look('near', 0.55); this.tell({ k: 'arrive' })
  }
  private look(to: 'near' | 'far', secs: number) { this.view = [this.vk >= 1 ? this.view[1] : this.view[0], to]; this.vk = 0; this.vt = secs }
  /** The engine's place when the wagons of a stop stand in the middle. */
  private stopAt(k: number) { const s = stops(this.n, this.dir)[k]; return (this.at[s.first] + this.at[s.last]) / 2 }
  /** How far up each blind is, `ms` into a round. This is the whole test. */
  up(ms = this.ms): number[] {
    return spans(this.n, this.dir).map(s => (ms < s.on || ms >= s.off + BLIND ? 0 : Math.min(1, (ms - s.on) / BLIND, 1 - (ms - s.off) / BLIND)))
  }

  type(d: string) {
    if (this.phase !== 'call') return
    this.quiet = 0
    if (this.typed.length >= this.n) { this.none(-0.6); return }
    this.typed += d; this.loose[this.wagon(this.typed.length - 1)].v = this.o.calm ? 0 : 1.1; this.tell({ k: 'roll', no: this.typed.length })
  }
  del() {
    if (this.phase !== 'call') return
    this.quiet = 0
    if (!this.typed) { this.none(0.6); return }
    this.open[this.wagon(this.typed.length - 1)] = 0; this.typed = this.typed.slice(0, -1); this.tell({ k: 'back' })
  }
  /** No wagon left to call, or none to send away: the train jerks, and that's all. */
  private none(v: number) { this.toot = 0.5; if (!this.o.calm) this.loose.forEach((h, i) => this.clock.at(i * 0.03, () => { h.vx += v })); this.tell({ k: 'none' }) }

  /** The player checks their answer. Says whether it was right, or null when there is nothing to check yet. */
  check(): boolean | null {
    if (this.phase !== 'call') return null
    this.quiet = 0
    if (!this.typed) { this.none(0.6); return null }
    const ok = this.typed === expected(this.seq, this.dir), n = this.n
    this.ms = 0; this.clock.clear(); this.part = 'out'
    if (ok) {
      this.phase = 'right'; this.toot = 1
      const best = n > this.best && !this.beaten, first = this.best === 0
      if (n > this.best) this.best = n
      this.tell({ k: 'right', best: best && !first })
      if (best) { this.beaten = true; this.flagUp = 0.01; if (!first) this.bits.shout('NEW BEST!', 0, 0, 2.7, 40, '#ffc83d', 0.95) }
      this.at.forEach((_, i) => this.clock.at(0.03 + i * 0.03, () => { this.riders[i] = 0.01; this.tell({ k: 'ride', i }) }))
      this.clock.at(0.36, () => { this.part = 'off'; this.v = 0.5; this.tell({ k: 'leave' }) })
      return true
    }
    this.phase = 'miss'
    const wrong = this.at.map((_, i) => i).filter(i => this.wrong(i)), slip = wrong[0], t = this.typed.length === n ? 0.12 : 0.42, kick = this.o.calm ? 0 : 1, close = wrong.length === 1 && this.typed.length === n
    this.clock.at(t, () => { this.tell({ k: 'brake', close }); this.loose[slip].v = 3.3 * kick; this.loose[slip].vx = -1.6 * kick; for (let i = 0; i < slip; i++) this.loose[i].vx = 1.2 * kick })
    if (close) this.clock.at(t + 0.3, () => this.bits.shout('SO CLOSE!', 0, 0, 2.7, 32, '#ffffff', 0.95))
    for (let i = slip + 1; i < n; i++) this.clock.at(t + 0.08 + (i - slip) * 0.07, () => { this.loose[i].vx = 2.2 * kick; this.loose[i].v = 2.1 * kick; this.tell({ k: 'bump', i: i - slip }) })
    this.clock.at(t + 0.24, () => this.tell({ k: 'truth' }))
    this.clock.act(t + 0.24, 0.16, k => { for (const i of wrong) this.truth[i] = k })
    return false
  }
  /** What the player typed for a wagon, or nothing. */
  said(i: number) { return this.typed[this.dir === 'backward' ? this.n - 1 - i : i] ?? '' }
  private wrong(i: number) { return this.said(i) !== this.seq[i] }

  // ---------- time ----------
  /** Nothing moves and nothing will by itself. Only with reduced motion: otherwise somebody always fidgets. */
  get resting() { return this.settled && !this.fresh }
  private get settled() {
    if (!this.o.calm || this.phase === 'show' || this.clock.busy || this.vk < 1 || this.part !== 'out') return false
    return Math.abs(this.v) < 0.002 && Math.abs(this.slot(this.phase === 'call' ? this.typed.length : this.n) - this.q) < 0.002 && this.toot === 0 && !this.bits.busy
      && [...this.typed].every((_, k) => this.open[this.wagon(k)] >= 1)
  }
  update(dt: number) {
    if (!this.settled) this.fresh = true
    const d0 = this.clock.tick(dt), behind = this.phase === 'call' && this.typed.length > 0 && (this.part === 'in' || Math.abs(this.slot(this.typed.length) - this.q) > 2.2)
    // A wagon that has been called hurries.
    const d = d0 * (behind ? 2.6 : 1), was = this.q
    if (this.phase === 'show' && this.o.now) this.ms = this.o.now() - this.began; else this.ms += (this.phase === 'show' ? dt : d0) * 1000
    this.t += d; this.quiet += d0
    this.vk = Math.min(1, this.vk + d / this.vt)
    this.toot = Math.max(0, this.toot - d * 2.2)
    if (this.phase === 'show') this.ride()
    else this.chase(d)
    this.puff(Math.abs(this.q - was))
    if (this.phase === 'show') {
      this.open = this.up()
      while (this.digits < this.n && spans(this.n, this.dir)[this.digits].on <= this.ms) this.tell({ k: 'digit', i: this.digits++ })
    } else if (this.phase === 'call') [...this.typed].forEach((_, k) => { const i = this.wagon(k); this.open[i] = this.o.calm ? 1 : Math.min(1, this.open[i] + d * 14) })
    for (const h of this.loose) {
      h.v -= 22 * d; h.z += h.v * d; if (h.z < 0) { h.z = 0; h.v = h.v < -0.7 ? -h.v * 0.3 : 0 }
      h.vx += (-h.x * 330 - h.vx * 15) * d; h.x = clamp(h.x + h.vx * d, -0.12, 0.12)
    }
    this.riders = this.riders.map(k => (k > 0 ? Math.min(1, k + d * 5) : 0))
    if (this.flagUp > 0) this.flagUp = Math.min(1, this.flagUp + d * 3)
    for (const p of this.pals) {
      p.v -= 14 * d; p.z += p.v * d; if (p.z < 0) { p.z = 0; p.v = 0 }
      if (this.phase === 'show' || this.o.calm) continue // Nobody fidgets while there is something to remember.
      p.next -= d
      if (p.next < 0 && !p.z) { const glad = this.phase === 'right'; p.v = glad ? 3 : this.phase === 'miss' || this.dozing ? 0 : 1.4; p.next = glad ? 0.5 : 1.6 + this.dice() * 3 }
    }
    for (const s of this.smoke) s.t += d
    this.smoke = this.smoke.filter(s => s.t < 0.9)
    this.bits.update(d)
    if (this.phase === 'show' && this.ms >= showEnds(this.n, this.dir)) { this.phase = 'call'; this.ms = 0; this.quiet = 0; this.part = 'in'; this.v = this.dir === 'chunks' ? 0 : 5; this.open = this.at.map(() => 0); this.look('far', 0.6); this.tell({ k: 'ready' }) }
  }
  private get dozing() { return this.phase === 'call' && this.quiet > DOZE && !this.o.calm }
  /** While digits are shown the train is where the clock says, so it is always still when a digit is up. */
  private ride() {
    const all = stops(this.n, this.dir), k = all.findIndex(s => this.ms < s.off)
    if (k < 0) { this.q = this.stopAt(all.length - 1) + 20 * (Math.min(400, this.ms - all[all.length - 1].off) / 1000) ** 2; return }
    const s = all[k]
    if (this.ms >= s.on) this.q = this.stopAt(k)
    else if (!k) this.q = lerp(this.from, this.stopAt(0), 1 - (1 - this.ms / s.on) ** 2.6)
    else { const p = all[k - 1]; this.q = lerp(this.stopAt(k - 1), this.stopAt(k), ease((this.ms - p.off) / (s.on - p.off))); if (this.joints < k) { this.joints = k; this.tell({ k: 'joint' }) } }
  }
  private chase(d: number) {
    if (this.part === 'off') { this.v += 26 * d; this.q += this.v * d; return }
    if (this.part === 'in') {
      this.v = Math.min(18, this.v + 60 * d); this.q += this.v * d
      const tail = this.at[this.n - 1] + LONG / 2
      // Out of sight, so nobody sees how it gets to the other end.
      if (this.q - tail > this.mouth + 0.3) { this.part = 'out'; this.v = 0; this.q = this.dir === 'backward' ? this.mouth + 0.45 + tail : -this.mouth - ENGINE.front - 0.4; this.tell({ k: 'tunnel' }) }
      return
    }
    const to = this.slot(this.phase === 'call' ? this.typed.length : this.n), W = 19
    for (let left = d; left > 0; left -= 0.008) { const e = Math.min(left, 0.008); this.v = clamp(this.v + (W * W * (to - this.q) - 2 * (this.o.calm ? 1 : 0.82) * W * this.v) * e, -17, 17); this.q += this.v * e }
  }
  private puff(moved: number) {
    if (this.o.calm) return
    this.puffed += moved
    if (this.puffed < 0.55 && this.toot < 0.95) return
    this.puffed = 0; if (this.smoke.length > 24 || Math.abs(this.q) > this.mouth) return
    const p = this.path(this.q); this.smoke.push({ x: p.x + Math.cos(p.a) * 0.35, y: p.y + Math.sin(p.a) * 0.35, z: 1.2, t: 0, r: 0.12 + this.dice() * 0.07 })
  }

  // ---------- pictures ----------
  private where(name: 'near' | 'far', w: number, h: number): View {
    if (name === 'near') { const three = this.dir === 'chunks'; return { x: 0, y: WIDE / 2, z: BOARD_Z, tilt: 1.4, dist: 5.2, px: ((three ? SHOWN_PX.three : SHOWN_PX.one) * (this.o.px ?? SHOWN_PX.one)) / SHOWN_PX.one / DIGIT } }
    // The whole table. A long train needs the width for its digits, so the bends may leave the picture.
    const half = this.half + lerp(BEND + 0.42, 0.5, clamp((this.n - 5) / 3, 0, 1)), dist = half * 3.4 + 2, tilt = 0.98, y = -(BEND + this.deep) * 0.5, mag = dist / (dist + y * Math.sin(tilt))
    const v = { x: 0, y, z: 0.55, tilt, dist, px: Math.min(w / 2 / half / mag, h / 4.6) }, L = new Lens(v, w, h), p = L.p(0, 0.7, -0.2)
    // The front of the mat lies near the bottom.
    return { ...v, z: v.z + (0.93 * h - p.y) / (p.f * L.sin) }
  }
  lens(w: number, h: number): Lens {
    const a = this.where(this.view[0], w, h), b = this.where(this.view[1], w, h), k = this.o.calm ? (this.vk > 0.5 ? 1 : 0) : ease(this.vk)
    return new Lens({ x: 0, y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), tilt: lerp(a.tilt, b.tilt, k), dist: lerp(a.dist, b.dist, k), px: lerp(a.px, b.px, k) }, w, h)
  }
  private coat(i: number): Pair { return this.dir === 'chunks' ? TRIOS[Math.floor(i / CHUNK) % 6] : COATS[i % 6] }
  /** What is on a wagon's board now. */
  face(i: number): Face | null {
    if (this.phase === 'show') return { digit: this.seq[i], open: this.open[i] }
    const said = this.said(i), k = this.truth[i]
    if (this.phase === 'miss' && this.wrong(i)) return k < 0.5 ? (said ? { digit: said, open: 1 - k * 2 } : null) : { digit: this.seq[i], open: k * 2 - 1, ink: '#c22f2f', board: '#ffdede' }
    if (said) return { digit: said, open: this.phase === 'call' ? this.open[i] : 1 }
    // Typing may start the moment the last three are over, while their blinds still come down.
    const k0 = this.phase === 'call' && this.part === 'in' && this.dir === 'chunks' && Math.floor(i / CHUNK) === Math.floor((this.n - 1) / CHUNK) ? 1 - this.ms / BLIND : 0
    return k0 > 0 ? { digit: this.seq[i], open: k0 } : null
  }
  /** Where a wagon stands. */
  place(i: number): Place { const h = this.loose[i]; return { ...this.path(this.q - this.at[i] + h.x), hop: h.z, tip: -h.x * 1.9 } }

  draw(c: Ctx, w: number, h: number) {
    this.fresh = false
    const L = this.lens(w, h), dark = !!this.o.dark
    c.clearRect(0, 0, w, h); this.table(c, L, w, h, dark)
    if (this.phase === 'show') strip(c, w, this.at.map((_, i) => this.coat(i)), this.at.map((_, i) => (this.dir === 'chunks' ? Math.floor(i / CHUNK) * 6 : 0)), this.digits, this.grew && !this.o.calm ? clamp((this.ms - 60) / 380, 0, 1) : 1, dark)
    this.bits.drawWords(c, L, w, h)
  }
  private mood(i: number): PalMood {
    if (this.phase === 'right') return 'yay'
    if (this.phase === 'miss') return this.ms > 200 ? 'scared' : 'run'
    if (this.dozing && i % 2 === 0) return 'sleep'
    return !this.o.calm && this.phase !== 'show' && (this.t + i * 1.3) % 4.1 < 0.14 ? 'sleep' : 'run'
  }
  /** The train, farthest part first. `wrap` clips what is going through the tunnel, and `among` is what else stands in between. */
  private train(c: Ctx, L: Lens, seen: (s: number) => boolean, wrap: (s: number, go: () => void) => void, among: readonly { y: number; go: () => void }[]) {
    const parts = [...among]
    const e = this.path(this.q), miss = this.phase === 'miss'
    for (let i = 0; i < this.n; i++) {
      const s = this.q - this.at[i]; if (!seen(s)) continue
      const p = this.place(i), wrong = miss && this.wrong(i)
      parts.push({ y: p.y, go: () => wrap(s, () => drawWagon(c, L, p, { coat: this.coat(i), face: this.face(i), turn: s / 0.135, was: wrong && this.truth[i] >= 0.5 ? this.said(i) : undefined, rider: this.riders[i] ? { look: i * 7 + 3, k: 1 - (1 - this.riders[i]) ** 3, mood: 'yay' } : null })) })
      const q = i ? this.place(i - 1) : e
      if (seen(s + PITCH)) parts.push({ y: Math.min(p.y, q.y) - 0.01, go: () => coupler(c, L, q, p, i ? LONG / 2 : ENGINE.back, LONG / 2) })
    }
    if (seen(this.q)) parts.push({ y: e.y, go: () => wrap(this.q, () => drawEngine(c, L, e, { turn: this.q / 0.17, t: this.t, mood: this.phase === 'right' ? 'happy' : miss ? 'shock' : 'ok', up: this.phase === 'right' ? 0.8 : 0, look: this.phase === 'show' ? -0.6 : 0.7, flagUp: this.flagUp, toot: this.toot, dark: !!this.o.dark, still: this.phase === 'show' || !!this.o.calm })) })
    parts.sort((a, b) => a.y - b.y).forEach(p => p.go())
    for (const s of this.smoke) { const k = s.t / 0.9, p = L.p(s.x, s.y, s.z + k * 0.7), r = p.f * s.r * (0.7 + k * 1.5); c.globalAlpha = 0.85 * (1 - k); ball(c, p.x, p.y, r, r * 0.9, this.o.dark ? '#e6d9e4' : '#ffffff'); c.globalAlpha = 1 }
  }
  private table(c: Ctx, L: Lens, w: number, h: number, dark: boolean) {
    const P = PALETTES[dark ? 'dark' : 'light'], A = this.half, X = A + BEND, y0 = -(BEND + this.deep), into = this.mouth
    const g = c.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, P.wall[0]); g.addColorStop(1, P.wall[1]); c.fillStyle = g; c.fillRect(0, 0, w, h)
    // The table, and a mat with a thick edge on it.
    const quad = (x1: number, ya: number, x2: number, yb: number, z: number, col: string) => { const q = [L.p(x1, ya, z), L.p(x2, ya, z), L.p(x2, yb, z), L.p(x1, yb, z)]; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = c.strokeStyle = col; c.lineWidth = L.v.px * 0.5; c.lineJoin = 'round'; c.fill(); c.stroke() }
    const top = L.p(0, y0 - 1.9, 0).y; c.fillStyle = P.table[0]; c.fillRect(0, top, w, h); c.fillStyle = P.table[1]; c.fillRect(0, top - 5, w, 5)
    c.globalAlpha = 0.25; for (let i = 1; i < 6; i++) { const y = L.p(0, y0 - 1.9 + i * 1.4, 0).y; c.fillStyle = P.table[1]; c.fillRect(0, y, w, 2) } c.globalAlpha = 1
    quad(-X - 0.45, y0 - 0.9, X + 0.45, 0.7, -0.2, P.mat[1]); quad(-X - 0.45, y0 - 0.9, X + 0.45, 0.7, 0, P.mat[0])
    mountain(c, L, -X * 0.8, X * 0.75, y0 - 0.8, 3.1 + A * 0.2, 1, [P.rock[1], P.rock[1]], P.snow, 5)
    mountain(c, L, -X - 0.9, X + 0.9, y0, 2.7 + A * 0.12, 1.55, P.rock, P.snow, 1)
    for (const d of [-1, 1]) tunnel(c, L, d * X, y0)
    rails(c, L, s => this.path(s), -into, into, dark)
    // Things in the middle, behind the front rails.
    const mid = (x: number) => x * (A - 0.2)
    tree(c, L, mid(-1), y0 + 0.4, 1, dark, 1.1); tree(c, L, mid(1), y0 + 0.4, 0, dark, 1.1)
    this.pals.forEach((p, i) => pal(c, L, mid((i - 2) * 0.4), y0 + 0.5 + (i % 2) * 0.2, 0, p.look, this.mood(i), p.z, 1))
    // Through the tunnel's mouth you see only what fits in it, and it fades into the dark.
    const through = (s: number, go: () => void) => {
      const q = arch(L, s > 0 ? -X : X, y0); c.save(); c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.lineTo(q[5].x, h * 2); c.lineTo(q[0].x, h * 2); c.closePath(); c.clip()
      c.globalAlpha = clamp((into + 0.36 - Math.abs(s)) / 0.45, 0, 1); go(); c.restore()
    }
    this.train(c, L, s => Math.abs(s) < into + 0.36, (s, go) => (Math.abs(s) > into - 0.75 ? through(s, go) : go()),
      [-1, 1].map(d => ({ y: y0, go: () => gate(c, L, d * X, y0, dark, Math.abs(this.q) > into - 1 && Math.sign(this.q) === -d) })))
    tree(c, L, -X - 0.25, 0.62, 0, dark, 0.8); tree(c, L, X + 0.3, 0.6, 1, dark, 0.8)
  }
}
