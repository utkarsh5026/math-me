import { line, INK, ball, type Ctx } from '../components/chaserArt'
import type { Mood as PalMood } from '../components/stampedeArt'
import { Bits } from '../components/show/bits'
import { clamp, Clock, ease, lerp } from '../components/show/clock'
import { CHUNK, expected, type Dir } from '../lib/memory'
import { showEnds, spans, stops } from '../lib/memoryTime'
import { seeded } from '../lib/rng'
import { BOARD_Z, cloud, COATS, coupler, DIGIT, drawEngine, drawWagon, ENGINE, Lens, LONG, mountain, pal, portal, rails, ridge, tree, TRIOS, WIDE, type Face, type Pair, type Place, type View } from './train-art'

/**
 * Digit span as a train, for the lab: one train on one set of rules, three
 * places for it to run. The digits, the order they are typed back in and the
 * time each is up come from src/lib; nothing here decides whether an answer is
 * right before the player checks it.
 */
export type Look = 'station' | 'toy' | 'climb'
export type Tell =
  | { k: 'arrive' } | { k: 'digit' } | { k: 'shut' } | { k: 'joint' } | { k: 'tunnel' } | { k: 'ready' }
  | { k: 'roll'; no: number } | { k: 'back' } | { k: 'none' } | { k: 'full' }
  | { k: 'right'; n: number; best: boolean } | { k: 'ride'; i: number } | { k: 'leave' } | { k: 'brake' } | { k: 'bump'; i: number } | { k: 'truth' }
export interface Options { look: Look; dark: boolean; calm: boolean; best: number | null; tell?: (e: Tell) => void; /** The real time in ms, so a slow phone never keeps a digit up for longer. */ now?: () => number }
type Phase = 'show' | 'call' | 'right' | 'miss'

const FIRST = ENGINE.back + 0.1 + LONG / 2, PITCH = LONG + 0.1, TRIO_GAP = 0.2
/** Toy table: how tight the bends are. Station: where the tunnel begins, left of the middle. */
const BEND = 0.85, MOUTH = 1.02, MOUTH_WIDE = 1.66
/** The page's own waits: after a right answer, and after a wrong one. */
export const AFTER_RIGHT = 900
const BLIND = 50

const PALETTES = {
  light: { sky: ['#bfe9ff', '#fff3e0'], far: '#cfe6c9', mid: '#a9dba4', grass: '#8fd08c', stone: '#efe2cc', edge: '#d3bf9f', wall: ['#ffe9d6', '#ffdcc0'], table: ['#e8b98a', '#c98f5c'], mat: ['#9bdc9a', '#6cb874'], rock: ['#c9b3e6', '#a488cc'] as Pair, snow: '#ffffff', cloud: '#ffffffd9' },
  dark: { sky: ['#54384f', '#a8666a'], far: '#6b5566', mid: '#4f5f52', grass: '#456a50', stone: '#75645f', edge: '#594a47', wall: ['#4a3642', '#5a4048'], table: ['#7a5140', '#573728'], mat: ['#4b7a5c', '#345a43'], rock: ['#7f6b93', '#5d4c70'] as Pair, snow: '#e6dcef', cloud: '#ffffff26' },
}
/** The climb: what each stop on the way up looks like: sky, far hills, near hills, ground. */
const HEIGHTS = {
  light: [['#bfe9ff', '#fff3e0', '#cfe6c9', '#a9dba4', '#8fd08c'], ['#c9efff', '#f3fbe0', '#a5d6a0', '#7cc07f', '#74b877'], ['#ffd9b8', '#fff1d6', '#e8b98f', '#d99a6c', '#cf9a68'], ['#d8ecff', '#ffffff', '#dfe9f7', '#c5d6ea', '#eef4fb'], ['#ffd1e3', '#fff0f6', '#ffffff', '#f7e6f2', '#ffffff'], ['#d9c4ff', '#ffe3f1', '#f2e6ff', '#d8c6f2', '#f6f0ff']],
  dark: [['#54384f', '#a8666a', '#6b5566', '#4f5f52', '#456a50'], ['#4a3b46', '#8f6a5e', '#4c5f50', '#3c5644', '#3a5a45'], ['#5a3440', '#b8695a', '#7a4f49', '#69423d', '#7a5340'], ['#5a4a5e', '#a88a96', '#8a7c90', '#736780', '#a79bb0'], ['#6b4560', '#c98a94', '#a5889c', '#8b7088', '#b9a3b4'], ['#4d3350', '#94607c', '#7d5c80', '#67496b', '#8d7398']],
}

export class TrainShow {
  readonly o: Options
  readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(11)
  private look: Look
  seq = ''; dir: Dir = 'forward'; typed = ''
  phase: Phase = 'show'
  /** ms since this phase began. */
  ms = 0
  private n = 0
  private at: number[] = []
  /** How far along the rails the engine is. */
  private q = 0
  private v = 0
  private from = 0
  private part: 'in' | 'out' | 'stay' = 'stay'
  private open: number[] = []
  private hop: { z: number; v: number; x: number; vx: number }[] = []
  private riders: number[] = []
  private truth: number[] = []
  private smoke: { x: number; y: number; z: number; t: number; r: number }[] = []
  private puffed = 0
  private view: [string, string] = ['call', 'show']
  private vk = 1
  private vt = 0.6
  private flagUp = 0
  private flag: number | null
  private toot = 0
  private pals = Array.from({ length: 6 }, (_, i) => ({ look: i * 7 + 2, z: 0, v: 0, next: 1 + i * 0.7 }))
  private digits = 0
  private joints = 0
  private map = 0
  private dawdle = 0
  private began = 0

  constructor(o: Options) { this.o = o; this.look = o.look; this.clock.calm = o.calm; this.bits = new Bits(this.dice); this.bits.calm = o.calm; this.flag = o.best; this.flagUp = o.best === null ? 0 : 1 }
  private tell(e: Tell) { this.o.tell?.(e) }
  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = this.clock.calm = this.bits.calm = calm }

  // ---------- the rails ----------
  private get len() { return (this.at[this.n - 1] ?? FIRST) + LONG / 2 + ENGINE.front }
  /** Half the front of the toy table's track: just long enough for the whole train. */
  private get half() { return this.len / 2 + 0.08 }
  private get deep() { return 1.15 + this.half * 0.36 }
  private get flat() { return this.look !== 'toy' }
  /** Where the way in and the way out of the tunnel are. */
  private get mouths(): [into: number, out: number] {
    if (this.flat) { const m = this.dir === 'chunks' ? MOUTH_WIDE : MOUTH; return [m, m + this.len + 1.4] } // Never in front of a wagon with a digit on it.
    const m = this.half + (BEND * Math.PI) / 2 + this.deep; return [m, -m]
  }
  path(s: number): Place {
    const p = { hop: 0, tip: 0 }
    if (this.flat || Math.abs(s) <= this.half) return { x: -s, y: 0, a: Math.PI, ...p }
    const A = this.half, d = s > 0 ? 1 : -1, f = Math.min(Math.PI / 2, (Math.abs(s) - A) / BEND), on = Math.max(0, Math.abs(s) - A - (BEND * Math.PI) / 2)
    return { x: -d * (A + BEND * Math.sin(f)), y: BEND * (Math.cos(f) - 1) - on, a: Math.PI + d * f, ...p }
  }
  /** Where the engine stands with `k` wagons called: the last one called has just come out. */
  private slot(k: number) {
    const back = this.dir === 'backward', [into, out] = this.mouths, near = LONG / 2 + 0.12
    if (back) { const s = this.flat ? into - near - 0.12 : this.half - near; return k ? s + this.at[this.n - k] : s + this.at[this.n - 1] + PITCH }
    const s = this.flat ? out + near + 0.12 : -(this.half - near); return k ? s + this.at[k - 1] : s + this.at[0] - PITCH
  }

  // ---------- a round ----------
  /** A new row of digits. The train comes in at once, and the first digit is up after LEAD, as it always was. */
  round(seq: string, dir: Dir) {
    this.seq = seq; this.dir = dir; this.n = seq.length; this.typed = ''; this.clock.clear(); this.bits.clear()
    this.at = [...seq].map((_, i) => FIRST + i * PITCH + (dir === 'chunks' ? Math.floor(i / CHUNK) * TRIO_GAP : 0))
    this.open = this.at.map(() => 0); this.truth = this.at.map(() => 0); this.riders = this.at.map(() => 0); this.hop = this.at.map(() => ({ z: 0, v: 0, x: 0, vx: 0 }))
    this.phase = 'show'; this.ms = 0; this.began = this.o.now?.() ?? 0; this.digits = this.joints = 0; this.v = 0; this.map = 0
    this.from = this.stopAt(0) - 3.1; this.q = this.from; this.part = 'stay'
    this.look_at('show', 0.55); this.tell({ k: 'arrive' })
  }
  /** The train waits before a run: the engine out, its wagons still in the tunnel. */
  wait(seq: string, dir: Dir) { const t = this.o.tell; this.o.tell = undefined; this.round(seq, dir); this.o.tell = t; this.phase = 'call'; this.part = 'out'; this.q = this.slot(0); this.view = ['call', 'call']; this.vk = 1 }
  private look_at(to: string, secs: number) { this.view = [this.vk >= 1 ? this.view[1] : this.view[0], to]; this.vk = 0; this.vt = secs }
  /** The engine's place when the wagons of a stop stand in the middle. */
  private stopAt(k: number) { const s = stops(this.n, this.dir)[k]; return (this.at[s.first] + this.at[s.last]) / 2 }
  /** Which digits can be read now, and how far each blind is up. This is the whole test. */
  up(ms = this.ms): number[] {
    return spans(this.n, this.dir).map(s => (ms < s.on || ms >= s.off + BLIND ? 0 : Math.min(1, (ms - s.on) / BLIND + 1e-9, ms <= s.off ? 1 : 1 - (ms - s.off) / BLIND)))
  }
  get right() { return this.typed === expected(this.seq, this.dir) }
  /** Which wagon the k-th typed digit belongs to. */
  private wagon(k: number) { return this.dir === 'backward' ? this.n - 1 - k : k }

  type(d: string) {
    if (this.phase !== 'call') return
    if (this.typed.length >= this.n) { this.kick(-0.5); this.toot = 0.6; this.tell({ k: 'none' }); return }
    this.typed += d; const i = this.wagon(this.typed.length - 1)
    this.hop[i].v = 1.1; this.tell({ k: 'roll', no: this.typed.length })
    if (this.typed.length === this.n) this.tell({ k: 'full' })
  }
  del() {
    if (this.phase !== 'call') return
    if (!this.typed) { this.kick(0.4); this.tell({ k: 'none' }); return }
    this.open[this.wagon(this.typed.length - 1)] = 0; this.typed = this.typed.slice(0, -1); this.tell({ k: 'back' })
  }
  /** Every wagon jerks, one after another. */
  private kick(v: number) { this.hop.forEach((h, i) => this.clock.at(this.o.calm ? 0 : i * 0.03, () => { h.vx += v })) }

  /** The player has checked their answer. Says whether it was right. */
  check(): boolean {
    const ok = this.right, n = this.n; this.ms = 0; this.clock.clear(); this.part = 'out'
    if (ok) {
      this.phase = 'right'; const best = n > (this.o.best ?? 0)
      this.tell({ k: 'right', n, best }); this.toot = 1
      this.at.forEach((_, i) => this.clock.at(0.03 + i * 0.03, () => { this.riders[i] = 0.01; this.tell({ k: 'ride', i }) }))
      if (best) { this.o.best = n; this.flag = n; this.flagUp = 0.01; this.bits.shout('NEW BEST!', ...this.middle(2.7), 40, '#ffc83d', 0.95) }
      this.clock.at(0.36, () => { this.part = 'stay'; this.v = 0.5; this.tell({ k: 'leave' }) })
      if (this.look === 'climb') this.clock.act(0.3, 0.6, k => { this.map = k })
    } else {
      this.phase = 'miss'
      const slip = this.at.findIndex((_, i) => this.said(i) !== this.seq[i]), t = this.typed.length === n ? 0.12 : 0.42
      this.clock.at(t, () => { this.tell({ k: 'brake' }); this.hop[slip].v = 3.3; this.hop[slip].vx = -1.6; for (let i = 0; i < slip; i++) this.hop[i].vx = 1.2 })
      for (let i = slip + 1; i < n; i++) this.clock.at(t + 0.08 + (i - slip) * 0.07, () => { this.hop[i].vx = 2.2; this.hop[i].v = 2.1; this.tell({ k: 'bump', i: i - slip }) })
      this.clock.at(t + 0.24, () => this.tell({ k: 'truth' }))
      this.clock.act(t + 0.24, 0.16, k => { this.at.forEach((_, i) => { if (this.said(i) !== this.seq[i]) this.truth[i] = k }) })
    }
    return ok
  }
  /** What the player typed for a wagon. */
  said(i: number) { return this.typed[this.dir === 'backward' ? this.n - 1 - i : i] ?? '' }
  private middle(z: number): [number, number, number] { const p = this.path(this.rowMid()); return [p.x, 0, z] }
  private rowMid() { return this.flat ? (this.dir === 'backward' ? this.mouths[0] - this.len / 2 : this.mouths[1] + this.len / 2) : 0 }

  // ---------- time ----------
  update(dt: number) {
    const d0 = this.clock.tick(dt), hurry = this.phase === 'call' && (this.part === 'in' || (this.part === 'out' && Math.abs(this.slot(this.typed.length) - this.q) > 2.2)) && this.typed.length > 0
    const d = d0 * (hurry ? 2.6 : 1)
    if (this.phase === 'show' && this.o.now) this.ms = this.o.now() - this.began; else this.ms += (this.phase === 'show' ? dt : d0) * 1000
    this.vk = Math.min(1, this.vk + d / this.vt)
    this.toot = Math.max(0, this.toot - d * 2.2)
    const was = this.q
    if (this.phase === 'show') this.roll()
    else this.chase(d)
    this.puff(Math.abs(this.q - was))
    // Blinds, hops and riders.
    if (this.phase === 'show') { this.open = this.up(); const c = spans(this.n, this.dir).filter(s => s.on <= this.ms).length; if (c > this.digits) { this.digits = c; this.tell({ k: 'digit' }) } }
    else if (this.phase === 'call') this.typed.split('').forEach((_, k) => { const i = this.wagon(k); this.open[i] = Math.min(1, this.open[i] + d * 14) })
    for (const h of this.hop) {
      h.v -= 22 * d; h.z += h.v * d; if (h.z < 0) { h.z = 0; h.v = h.v < -0.7 ? -h.v * 0.3 : 0 }
      h.vx += (-h.x * 330 - h.vx * 15) * d; h.x = clamp(h.x + h.vx * d, -0.12, 0.12)
    }
    this.riders = this.riders.map(k => (k > 0 ? Math.min(1, k + d * 5) : 0))
    if (this.flagUp > 0) this.flagUp = Math.min(1, this.flagUp + d * 3)
    for (const p of this.pals) {
      p.v -= 14 * d; p.z += p.v * d; if (p.z < 0) { p.z = 0; p.v = 0 }
      if (this.phase === 'show' || this.o.calm) continue // Nobody fidgets while there is something to remember.
      p.next -= d
      if (p.next < 0) { const glad = this.phase === 'right'; p.v = glad ? 3 : this.phase === 'miss' ? 0 : 1.4; p.next = glad ? 0.3 : 1.6 + this.dice() * 3 }
    }
    this.dawdle += d
    for (const s of this.smoke) s.t += d
    this.smoke = this.smoke.filter(s => s.t < 0.9)
    this.bits.update(d)
    if (this.phase === 'show' && this.ms >= showEnds(this.n, this.dir)) { this.phase = 'call'; this.ms = 0; this.part = 'in'; this.v = 5; this.open = this.at.map(() => 0); this.look_at('call', 0.6); this.tell({ k: 'ready' }) }
  }
  /** While digits are shown the train is where the clock says, so it is always still when a digit is up. */
  private roll() {
    const all = stops(this.n, this.dir), k = all.findIndex(s => this.ms < s.off)
    if (k < 0) { const s = all[all.length - 1], e = this.ms - s.off; this.q = this.stopAt(all.length - 1) + 20 * (e / 1000) ** 2; return }
    const s = all[k]
    if (this.ms >= s.on) this.q = this.stopAt(k)
    else if (!k) { const e = this.ms / s.on; this.q = lerp(this.from, this.stopAt(0), 1 - (1 - e) ** 2.6) }
    else { const p = all[k - 1]; this.q = lerp(this.stopAt(k - 1), this.stopAt(k), ease((this.ms - p.off) / (s.on - p.off))); if (this.joints < k) { this.joints = k; this.tell({ k: 'joint' }) } }
  }
  private chase(d: number) {
    const [into] = this.mouths, tail = this.q - this.at[this.n - 1] - LONG / 2
    if (this.part === 'in') {
      this.v = Math.min(18, this.v + 60 * d); this.q += this.v * d
      if (tail > into + 0.3) { this.part = 'out'; this.v = 0; this.q = this.dir === 'backward' ? into + 0.45 + this.at[this.n - 1] + LONG / 2 : this.mouths[1] - ENGINE.front - 0.4; this.tell({ k: 'tunnel' }) }
      return
    }
    if (this.part === 'stay') { this.v += 26 * d; this.q += this.v * d; return }
    const k = this.phase === 'call' ? this.typed.length : this.n, to = this.slot(k), W = 19
    for (let left = d; left > 0; left -= 0.008) { const e = Math.min(left, 0.008); this.v += (W * W * (to - this.q) - 2 * 0.82 * W * this.v) * e; this.v = clamp(this.v, -17, 17); this.q += this.v * e }
  }
  private puff(moved: number) {
    if (this.o.calm) return
    this.puffed += moved
    if (this.puffed < 0.55 && this.toot < 0.95) return
    this.puffed = 0; const [into, out] = this.mouths; if (this.smoke.length > 24 || (this.flat ? this.q > into && this.q < out : Math.abs(this.q) > into)) return
    const p = this.path(this.q); this.smoke.push({ x: p.x + Math.cos(p.a) * 0.35, y: p.y + Math.sin(p.a) * 0.35, z: 1.2, t: 0, r: 0.12 + this.dice() * 0.07 })
  }

  // ---------- pictures ----------
  private where(name: string, w: number, h: number): View {
    if (name === 'show') { const px = (this.dir === 'chunks' ? 96 : 144) / DIGIT; return { x: 0, y: WIDE / 2, z: BOARD_Z, tilt: 1.4, dist: 5.2, px } }
    // The row fills the width; what is nearest you stands near the bottom.
    const fit = (v: View, y: number, z: number, at: number): View => { const L = new Lens(v, w, h), p = L.p(v.x, y, z); return { ...v, z: v.z + (at * h - p.y) / (p.f * L.sin) } }
    if (this.flat) { const half = this.len / 2 + 0.42; return fit({ x: -this.rowMid() + (this.dir === 'backward' ? -0.14 : 0.14), y: 0.55, z: 0.45, tilt: 1.12, dist: half * 4 + 3, px: Math.min(w / 2 / half, h / 3.4) }, 1.84, 0.14, 0.93) }
    // A long train needs the width for its digits, so the bends may leave the picture.
    const half = this.half + lerp(BEND + 0.42, 0.5, clamp((this.n - 5) / 3, 0, 1)), dist = half * 3.4 + 2, tilt = 0.98, y = -(BEND + this.deep) * 0.5, mag = dist / (dist + y * Math.sin(tilt))
    return fit({ x: 0, y, z: 0.55, tilt, dist, px: Math.min(w / 2 / half / mag, h / 4.6) }, 0.7, -0.2, 0.93)
  }
  lens(w: number, h: number): Lens {
    const a = this.where(this.view[0], w, h), b = this.where(this.view[1], w, h), k = this.o.calm ? (this.vk > 0.5 ? 1 : 0) : ease(this.vk)
    return new Lens({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), tilt: lerp(a.tilt, b.tilt, k), dist: lerp(a.dist, b.dist, k), px: lerp(a.px, b.px, k) }, w, h)
  }
  private coat(i: number): Pair { return this.dir === 'chunks' ? TRIOS[Math.floor(i / CHUNK) % 6] : COATS[i % 6] }
  /** What is on a wagon's board now. */
  face(i: number): Face | null {
    if (this.phase === 'show') return { digit: this.seq[i], open: this.open[i] }
    const said = this.said(i)
    if (this.phase === 'miss' && said !== this.seq[i]) {
      const k = this.truth[i]; if (k < 0.5) return said ? { digit: said, open: 1 - k * 2 } : null
      return { digit: this.seq[i], open: k * 2 - 1, ink: '#c22f2f', board: '#ffdede' }
    }
    return said ? { digit: said, open: this.open[i] } : null
  }
  /** Where a wagon stands, for the picture and for the tests. */
  place(i: number): Place { const h = this.hop[i], p = this.path(this.q - this.at[i] + h.x); return { ...p, hop: h.z, tip: this.o.calm ? 0 : -h.x * 1.9 } }

  draw(c: Ctx, w: number, h: number) {
    const L = this.lens(w, h), dark = this.o.dark
    c.clearRect(0, 0, w, h); c.save()
    if (this.flat) this.drawLine(c, L, w, h, dark); else this.drawToy(c, L, w, h, dark)
    c.restore()
    if (this.map > 0 && this.look === 'climb') this.drawMap(c, w, h, dark)
    this.bits.drawWords(c, L, w, h)
  }
  private palMood(i: number): PalMood { return this.phase === 'right' ? 'yay' : this.phase === 'miss' && this.clock.t && this.ms > 200 ? 'scared' : (this.dawdle + i * 1.3) % 4.1 < 0.14 ? 'sleep' : 'run' }
  /** The train, farthest part first. `clip` is run round a wagon that is going through the toy table's tunnel. */
  private train(c: Ctx, L: Lens, seen: (s: number) => boolean, around?: (s: number, go: () => void) => void) {
    const parts: { y: number; go: () => void }[] = [], wrap = around ?? ((_: number, go: () => void) => go())
    const e = this.path(this.q), miss = this.phase === 'miss'
    for (let i = 0; i < this.n; i++) {
      const s = this.q - this.at[i]; if (!seen(s)) continue
      const p = this.place(i), wrong = miss && this.said(i) !== this.seq[i]
      parts.push({ y: p.y, go: () => wrap(s, () => drawWagon(c, L, p, { coat: this.coat(i), face: this.face(i), turn: s / 0.135, was: wrong && this.truth[i] >= 0.5 ? this.said(i) : undefined, rider: this.riders[i] ? { look: i * 7 + 3, k: 1 - (1 - this.riders[i]) ** 3, mood: 'yay' } : null })) })
      const q = i ? this.place(i - 1) : e
      if (seen(s + PITCH)) parts.push({ y: Math.min(p.y, q.y) - 0.01, go: () => coupler(c, L, q, p, i ? LONG / 2 : ENGINE.back, LONG / 2) })
    }
    if (seen(this.q)) parts.push({ y: e.y, go: () => wrap(this.q, () => drawEngine(c, L, e, { turn: this.q / 0.17, t: this.dawdle, mood: this.phase === 'right' ? 'happy' : miss ? 'shock' : 'ok', up: this.phase === 'right' ? 0.8 : 0, look: this.phase === 'show' ? -0.6 : 0.7, flagUp: this.flagUp, toot: this.toot, dark: this.o.dark, still: this.phase === 'show' })) })
    parts.sort((a, b) => a.y - b.y).forEach(p => p.go())
    for (const s of this.smoke) { const k = s.t / 0.9, p = L.p(s.x, s.y, s.z + k * 0.7), r = p.f * s.r * (0.7 + k * 1.5); c.globalAlpha = 0.85 * (1 - k); ball(c, p.x, p.y, r, r * 0.9, this.o.dark ? '#e6d9e4' : '#ffffff'); c.globalAlpha = 1 }
  }

  // ---------- the station and the climb ----------
  private drawLine(c: Ctx, L: Lens, w: number, h: number, dark: boolean) {
    const P = PALETTES[dark ? 'dark' : 'light'], up = this.look === 'climb' ? HEIGHTS[dark ? 'dark' : 'light'][clamp(this.n - 4, 0, 5)] : [...P.sky, P.far, P.mid, P.grass], [into, out] = this.mouths
    const g = c.createLinearGradient(0, 0, 0, h * 0.8); g.addColorStop(0, up[0]); g.addColorStop(1, up[1]); c.fillStyle = g; c.fillRect(0, 0, w, h)
    const back = L.p(L.v.x, -3.4, 0).y, px = L.v.px, drift = L.v.x * px
    for (let i = 0; i < 5; i++) cloud(c, ((((i * 151 + drift * 0.12) % (w + 160)) + w + 160) % (w + 160)) - 80, back - 90 - (i % 3) * 34, 24 + (i % 2) * 10, P.cloud)
    ridge(c, w, h, back - 14, px * 0.75, drift * 0.25, 70, up[2]); ridge(c, w, h, back + 6, px * 0.42, drift * 0.5, 46, up[3])
    c.fillStyle = up[4]; c.fillRect(0, back + 4, w, h)
    const l = L.p(L.v.x, 0).f, half = w / 2 / l + 1.2, x0 = L.v.x - half, x1 = L.v.x + half
    for (let k = Math.floor(x0 / 1.3); k <= x1 / 1.3; k++) tree(c, L, k * 1.3 + ((k * 37) % 5) * 0.12, -2.1 - ((k * 13) % 3) * 0.35, Math.abs(k), dark, 1.25)
    // The far platform's fence, so the train runs through a place.
    rails(c, L, s => this.path(s), -x1, -x0, dark)
    for (const s of [into, out]) if (-s > x0 - 1 && -s < x1 + 1) portal(c, L, { x: -s, y: 0, a: Math.PI }, false, dark)
    this.train(c, L, s => s > -x1 - 1 && s < -x0 + 1 && !(s > into + 0.8 && s < out - 0.8))
    if (-into > x0 - 1 && -out < x1 + 1) mountain(c, L, -out, -into, 0.62, 3.6, 1.6, P.rock, P.snow, 2)
    for (const s of [into, out]) if (-s > x0 - 1 && -s < x1 + 1) portal(c, L, { x: -s, y: 0, a: Math.PI }, true, dark)
    // Your platform, and who is waiting on it.
    const a = L.p(x0, 0.86, 0.14), b = L.p(x1, 0.86, 0.14), a2 = L.p(x0, 0.86, 0), b2 = L.p(x1, 0.86, 0)
    c.fillStyle = P.edge; c.fillRect(0, Math.min(a.y, b.y), w, Math.max(a2.y, b2.y) - a.y + 2); c.fillStyle = P.stone; c.fillRect(0, a.y - 1, w, h - a.y + 60)
    c.fillStyle = P.edge; c.fillRect(0, b2.y, w, h); c.fillStyle = P.stone; const lip = L.p(L.v.x, 0.96, 0.14).y; c.fillRect(0, lip, w, h - lip + 1)
    c.fillStyle = dark ? '#c9a24a' : '#ffd766'; const y1 = L.p(L.v.x, 1.04, 0.14).y, y2 = L.p(L.v.x, 1.13, 0.14).y; c.fillRect(0, y1, w, y2 - y1)
    const mid = -this.rowMid(), wide = Math.min(this.len, (w / l) * 0.92)
    c.globalAlpha = clamp((130 - L.v.px) / 40, 0, 1)
    this.pals.forEach((p, i) => { const x = mid + ((i + 0.5) / 6 - 0.5) * wide; pal(c, L, x, 1.62 + (i % 2) * 0.22, 0.14, p.look, this.palMood(i), p.z, 0.95) }); c.globalAlpha = 1
  }
  /** The climb's map: a mountain with a stop for every length, and a flag at the best. */
  private drawMap(c: Ctx, w: number, h: number, dark: boolean) {
    const k = this.map, a = clamp(k * 5, 0, 1) * clamp((1 - k) * 8, 0, 1) , P = PALETTES[dark ? 'dark' : 'light'], n = this.n, first = Math.max(4, n - 2)
    c.save(); c.globalAlpha = a
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) cloud(c, (i * 0.31 + 0.05) * w, h * (0.12 + (i % 3) * 0.17), 26, P.cloud)
    c.beginPath(); c.moveTo(-10, h); c.quadraticCurveTo(w * 0.22, h * 0.8, w * 0.34, h * 0.45); c.quadraticCurveTo(w * 0.5, h * -0.12, w * 0.66, h * 0.45); c.quadraticCurveTo(w * 0.8, h * 0.8, w + 10, h); c.closePath(); c.fillStyle = P.rock[1]; c.fill()
    c.save(); c.clip(); c.translate(-w * 0.05, h * 0.04); c.fillStyle = P.rock[0]; c.beginPath(); c.moveTo(-10, h); c.quadraticCurveTo(w * 0.22, h * 0.8, w * 0.34, h * 0.45); c.quadraticCurveTo(w * 0.5, h * -0.12, w * 0.66, h * 0.45); c.quadraticCurveTo(w * 0.8, h * 0.8, w + 10, h); c.fill(); c.restore()
    const spot = (m: number) => { const i = m - first, y = h * (0.87 - i * 0.17); return { x: w * 0.5 + (i % 2 ? 1 : -1) * w * (0.27 - i * 0.045), y } }
    const S = [0, 1, 2, 3, 4].map(i => spot(first + i))
    line(c, 9, dark ? '#4a3a40' : '#8a6a52', () => S.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y))); line(c, 4, dark ? '#c9b9c4' : '#fff3d6', () => S.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)))
    S.forEach((p, i) => { const m = first + i, done = m <= n; ball(c, p.x, p.y, 17, 17, INK); ball(c, p.x, p.y, 14.5, 14.5, done ? '#35d3a2' : '#ffffff'); c.fillStyle = INK; c.font = '700 17px Fredoka, Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(m), p.x, p.y + 1)
      if (m === this.flag) { line(c, 4, INK, () => { c.moveTo(p.x + 15, p.y); c.lineTo(p.x + 15, p.y - 40) }); c.fillStyle = '#ffc83d'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(p.x + 15, p.y - 40); c.lineTo(p.x + 42, p.y - 31); c.lineTo(p.x + 15, p.y - 21); c.closePath(); c.stroke(); c.fill() } })
    const A = spot(n), B = spot(n + 1), m = ease(clamp((k - 0.25) / 0.6, 0, 1)), x = lerp(A.x, B.x, m), y = lerp(A.y, B.y, m) - 20
    for (let i = 3; i >= 0; i--) { const q = clamp(m - i * 0.1, 0, 1), X = i ? lerp(A.x, B.x, q) : x, Y = (i ? lerp(A.y, B.y, q) - 20 : y); c.fillStyle = INK; c.beginPath(); c.roundRect(X - 10, Y - 11, 20, 20, 6); c.fill(); c.fillStyle = i ? COATS[i][0] : '#ff6b6b'; c.beginPath(); c.roundRect(X - 7.5, Y - 8.5, 15, 15, 4); c.fill() }
    c.restore()
  }

  // ---------- the toy table ----------
  private drawToy(c: Ctx, L: Lens, w: number, h: number, dark: boolean) {
    const P = PALETTES[dark ? 'dark' : 'light'], A = this.half, X = A + BEND, y0 = -(BEND + this.deep), [into] = this.mouths
    const g = c.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, P.wall[0]); g.addColorStop(1, P.wall[1]); c.fillStyle = g; c.fillRect(0, 0, w, h)
    // The table, and a mat with a thick edge on it.
    const quad = (x1: number, ya: number, x2: number, yb: number, z: number, col: string) => { const q = [L.p(x1, ya, z), L.p(x2, ya, z), L.p(x2, yb, z), L.p(x1, yb, z)]; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = c.strokeStyle = col; c.lineWidth = L.v.px * 0.5; c.lineJoin = 'round'; c.fill(); c.stroke() }
    const top = L.p(0, y0 - 1.9, 0).y; c.fillStyle = P.table[0]; c.fillRect(0, top, w, h); c.fillStyle = P.table[1]; c.fillRect(0, top - 5, w, 5)
    c.globalAlpha = 0.25; for (let i = 1; i < 6; i++) { const y = L.p(0, y0 - 1.9 + i * 1.4, 0).y; c.fillStyle = P.table[1]; c.fillRect(0, y, w, 2) } c.globalAlpha = 1
    quad(-X - 0.45, y0 - 0.9, X + 0.45, 0.7, -0.2, P.mat[1]); quad(-X - 0.45, y0 - 0.9, X + 0.45, 0.7, 0, P.mat[0])
    mountain(c, L, -X * 0.8, X * 0.75, y0 - 0.8, 3.1 + A * 0.2, 1, [P.rock[1], P.rock[1]], P.snow, 5)
    mountain(c, L, -X - 0.9, X + 0.9, y0, 2.7 + A * 0.12, 1.55, P.rock, P.snow, 1)
    const doors = [{ x: -X, y: y0, a: Math.PI * 1.5 }, { x: X, y: y0, a: Math.PI / 2 }]
    doors.forEach(d => portal(c, L, d, false, dark))
    rails(c, L, s => this.path(s), -into, into, dark)
    // Things in the middle, behind the front rails.
    const mid = (x: number) => x * (A - 0.2)
    tree(c, L, mid(-1), y0 + 0.4, 1, dark, 1.1); tree(c, L, mid(1), y0 + 0.4, 0, dark, 1.1)
    const near = this.train.bind(this)
    this.pals.slice(0, 5).forEach((p, i) => pal(c, L, mid((i - 2) * 0.4), y0 + 0.5 + (i % 2) * 0.2, 0, p.look, this.palMood(i), p.z, 1))
    const arch = (d: { x: number; y: number }, go: () => void) => { const q = [[-0.5, 0], [-0.5, 1.1], [-0.3, 1.34], [0.3, 1.34], [0.5, 1.1], [0.5, 0]].map(([x, z]) => L.p(d.x + x, d.y, z)); c.save(); c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.lineTo(q[5].x, h * 2); c.lineTo(q[0].x, h * 2); c.closePath(); c.clip(); go(); c.restore() }
    near(c, L, s => Math.abs(s) < into + 0.36, (s, go) => (Math.abs(s) > into - 0.75 ? arch(doors[s > 0 ? 0 : 1], () => { c.globalAlpha = clamp((into + 0.36 - Math.abs(s)) / 0.45, 0, 1); go(); c.globalAlpha = 1 }) : go()))
    doors.forEach(d => { const face = Math.abs(this.q) > into - 1 && Math.sign(d.x) === -Math.sign(this.q); portal(c, L, d, true, dark, face ? 1 : 0) })
    tree(c, L, -X - 0.25, 0.62, 0, dark, 0.8); tree(c, L, X + 0.3, 0.6, 1, dark, 0.8)
  }
}
