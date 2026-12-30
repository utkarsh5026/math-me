import { ball, line, star, type Ctx } from '../components/chaserArt'
import { Bits, type Eye } from '../components/show/bits'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import type { Show } from '../components/show/stage'
import { coloursOf, type TapResult } from '../lib/dots'
import { corner, cutGem, drawBug, drawCard, drawFace, drawSolid, HUE, lantern, mark, paintBranch, paintTable, paintWall, Pose3, seat, middle, TAU, type Facet, type Look, type Mood, type V3 } from './dotsGemArt'

/**
 * Lab: Dots under a gem that wants to be clear (docs/feel, Dots), in three
 * looks. A picked card's colours fly up into it. One of a colour stays and
 * glows at its own place; a second one meets it and both go out.
 *
 * It decides nothing. The page asks src/lib/dots.ts and hands over what a tap
 * did. `table`, `sel` and `mask` are right at once, and the picture follows:
 * every light that lands turns its colour over, so whatever overlaps, the gem
 * ends up showing exactly the colours that are odd. No card is ever pointed at.
 */
export const W = 360, H = 452
const TABLE = 190, HANG = { x: 180, y: 107 }
/** Radius of a card, and where each row of them lies. */
export const CARD = 36
const ROWS_Y = [272, 372], STEP = 83
const ROWS: Record<number, number[]> = { 7: [4, 3], 6: [3, 3], 5: [3, 2] }
/** Seconds a light flies, between two from one card, and from the last one landing until the new cards show. */
export const FLY = 0.17, GAP = 0.045, DEAL = 0.03

export type Tell = { k: 'odd' | 'cancel'; c: number; run: number } | { k: 'clear'; combo: number; size: number } | { k: 'deal'; n: number } | { k: 'hum' | 'back' | 'lost' | 'dusk' | 'end' }
export interface Options { k: number; table: readonly (number | null)[]; look: Look; combo?: number; /** The deck has run out already. */ last?: boolean; shapes?: boolean; dark?: boolean; calm?: boolean; tell?: (e: Tell) => void; make?: (w: number, h: number) => HTMLCanvasElement; dice?: () => number }

interface Slot { card: number | null; /** 0 above the table, 1 in its place. */ drop: number; /** How much of its light has gone up. */ spent: number }
interface Beam { c: number; from: { x: number; y: number }; k: number; down: boolean; side: number }
interface Pair { c: number; t: number; x: number; y: number }
interface Couple { c: number; t: number; gone: number }
const eye: Eye = { cos: 0.4, p: (x, y, z = 0) => ({ x: x * 34, y: (y - z) * 34, f: 34 }) }
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2
const ones = (m: number) => { let n = 0; for (; m; m &= m - 1) n++; return n }

export const spotOf = (n: number, slot: number) => { const [a] = ROWS[n], row = slot < a ? 0 : 1, len = ROWS[n][row], i = row ? slot - a : slot; return { x: W / 2 + (i - (len - 1) / 2) * STEP, y: ROWS_Y[row] } }

export class DotsGem implements Show {
  // What the rules said.
  table: (number | null)[]
  sel: number[] = []
  mask = 0
  combo: number
  // What is on show.
  slots: Slot[]
  /** Which colours are lit in the gem. Once everything has landed it is `mask`. */
  readonly lit: boolean[]
  beams: Beam[] = []
  /** The one colour left inside, or -1. */
  alone = -1
  /** Where the phone is tilted to or the finger points, -1 to 1 each way. */
  tilt: { x: number; y: number } | null = null
  finger: { x: number; y: number } | null = null
  hint = { out: -1, glow: -1 }
  shapes: boolean
  readonly k: number
  readonly look: Look
  /** How big the gem is. */
  private readonly R: number
  private readonly o: Options
  private clock = new Clock()
  private bits: Bits
  private dice: () => number
  private glow: number[]
  private flash: number[]
  private all = 0
  private pose = new Pose3()
  private lean = { x: 0, y: 0 }
  private spin = 1
  private wob = { v: 0, d: 0 }
  private hang = 0
  private gone: { x: number; y: number; card: number; t: number; a: number }[] = []
  private cracks: { c: number; t: number; a: number }[] = []
  private pairs: Pair[] = []
  private couples: Couple[] = []
  private spikes: { v: number; to: number }[] = []
  private wave = 1
  private dim = 0
  private dusk = false
  private mood: { m: Mood; for: number } = { m: 'ok', for: 0 }
  private still = 0
  private blink = 2
  private glance = { x: 0, y: 0, next: 1 }
  private over = false
  private dirty = true
  private dark: boolean
  private solid: Facet[]
  private art: { s: number; wall: HTMLCanvasElement; table: HTMLCanvasElement; branch: HTMLCanvasElement | null; cards: Map<string, HTMLCanvasElement>; glow: HTMLCanvasElement[]; small: HTMLCanvasElement[] } | null = null

  constructor(o: Options) {
    this.o = o; this.k = o.k; this.look = o.look; this.R = o.look === 'bugs' ? 70 : 77; this.dark = !!o.dark; this.shapes = o.shapes !== false; this.dice = o.dice ?? Math.random
    this.bits = new Bits(this.dice); this.clock.calm = this.bits.calm = !!o.calm
    this.table = [...o.table]; this.combo = o.combo ?? 0
    this.lit = Array.from({ length: o.k }, () => false); this.glow = this.lit.map(() => 0); this.flash = this.lit.map(() => 0)
    this.solid = o.look === 'bugs' ? lantern(o.k, this.R * 0.97, 0.24) : o.look === 'face' ? cutGem(o.k, this.R, 0.6, 0.4, 0.62) : cutGem(o.k, this.R, 0.5, 0.42, 0.85)
    this.slots = o.table.map(card => ({ card, drop: +!!o.calm, spent: 0 }))
    for (let i = 0; i < this.combo; i++) this.grow(i + 1, i % o.k, true)
    if (o.last) { this.dusk = true; this.dim = 1 }
    if (o.calm) this.hang = 1
    else { this.clock.act(0, 0.5, k => { this.hang = back(k) }); this.drop(o.table.flatMap((c, i) => (c === null ? [] : [i])), 0.12) }
  }
  private get calm() { return this.clock.calm }
  get busy() { return this.clock.busy }
  get resting() { return this.calm && !this.dirty && !this.clock.busy && !this.bits.busy && this.gone.length + this.cracks.length + this.pairs.length === 0 }
  setLook(dark: boolean, calm: boolean) { if (dark !== this.dark) this.art = null; this.dark = dark; this.clock.calm = this.bits.calm = calm; this.dirty = true }
  setShapes(on: boolean) { if (on !== this.shapes) this.art = null; this.shapes = on; this.dirty = true }
  private say(e: Tell) { this.o.tell?.(e) }
  /** Where a card's button goes over the picture. */
  static spot(n: number, slot: number) { const p = spotOf(n, slot), w = STEP - 3, h = 92; return { left: `${((p.x - w / 2) / W) * 100}%`, top: `${((p.y - h / 2 + 3) / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` } }
  /** Whether the card in a slot can be seen yet. Nobody means to tap one that can't. */
  ready(slot: number) { const s = this.slots[slot]; return s.card !== null && s.card === this.table[slot] && s.drop > 0.3 }

  private drop(which: readonly number[], at: number) {
    which.forEach((i, j) => { const s = this.slots[i]; if (this.calm) this.clock.at(at, () => { s.drop = 1 }); else this.clock.act(at + j * 0.018, 0.2, k => { s.drop = k }) })
  }
  /** Where colour c's light is on a card, and in the gem as it hangs now. */
  private onCard(slot: number, c: number) { const p = spotOf(this.table.length, slot), [x, y] = middle(this.k, c, CARD * seat(this.k)); return { x: p.x + x, y: p.y + y } }
  private seatOf(): { r: number; z: number } { return this.look === 'face' ? { r: this.R * Math.cos(Math.PI / this.k) * 0.825, z: this.R * 0.24 } : this.look === 'bugs' ? { r: this.R * seat(this.k), z: this.R * 0.24 } : { r: this.R * (seat(this.k) + 0.05), z: this.R * 0.33 } }
  private inGem(c: number) { const { r, z } = this.seatOf(), [x, y] = middle(this.k, c, r); return this.pose.p([x, y, z]) }

  /** A tap that did something, exactly as src/lib/dots.ts told it. */
  play(slot: number, t: TapResult) {
    const card = this.slots[slot].card
    if (t.kind === 'none' || card === null) return
    this.dirty = true; this.still = 0; if (this.mood.m === 'sleepy') this.mood = { m: 'oof', for: 0.3 }
    const cols = coloursOf(card, this.k), was = this.combo
    this.combo = t.run.combo; this.mask = t.run.sel.reduce((a, s) => a ^ t.run.table[s]!, 0); this.sel = [...t.run.sel]; this.table = [...t.run.table]
    const me = this.slots[slot], from = me.spent
    this.clock.act(0, 0.11, k => { if (me.card === card) me.spent = lerp(from, t.kind === 'unpick' ? 0 : 1, k) })
    if (t.kind === 'unpick') {
      for (const c of cols) { this.send({ c, from: this.onCard(slot, c), k: 0, down: true, side: 0 }, 0); this.lit[c] = !this.lit[c] }
      this.say({ k: 'back' }); this.feel(was ? 'sad' : 'burp', was ? 0.8 : 0.3); if (was) this.lose()
      return
    }
    // The last card of a group sends its light all but at once: nobody should wait for the new cards.
    const gap = t.kind === 'clear' ? 0.012 : GAP
    cols.forEach((c, j) => this.send({ c, from: this.onCard(slot, c), k: 0, down: false, side: (j - (cols.length - 1) / 2) * 16 }, j, gap))
    if (t.kind === 'clear') this.clock.at((this.calm ? 0.06 : FLY + (cols.length - 1) * gap) + 0.01, () => this.cleared(t))
  }
  /** A hint was asked for, which costs the row of groups. */
  asked(out: number, glow: number) { this.hint = { out, glow }; this.combo = 0; this.dirty = true; this.lose() }

  private send(b: Beam, j: number, gap = GAP) {
    if (this.calm) { if (!b.down) this.clock.at(0.05, () => this.land(b.c, j)); return }
    this.clock.act(b.down ? 0 : j * gap, FLY, k => { b.k = k; if (k >= 1) { this.beams = this.beams.filter(x => x !== b); if (!b.down) this.land(b.c, j) } }, () => { this.beams.push(b) })
  }
  /** A light reaches the gem and turns its colour over. */
  private land(c: number, run: number) {
    const p = this.inGem(c), was = this.lit[c]
    this.lit[c] = !was; this.wob.v += was ? 1.1 : 0.7
    if (!was) { this.bits.ring(p.x / 34, p.y / 34, 0, 0.55, HUE[c].hex, 0.3); this.say({ k: 'odd', c, run }); if (this.mood.m !== 'giggle') this.feel('oof', 0.16); return }
    // Two of a colour: both go out with a crack of light.
    this.flash[c] = 1; this.cracks.push({ c, t: 0, a: this.dice() * TAU }); this.say({ k: 'cancel', c, run }); this.feel('giggle', 0.42)
    this.bits.spray('chip', 6, p.x / 34, H / 34, (H - p.y) / 34, 2.6, [HUE[c].hex, '#fff', HUE[c].hex], 0.16, 0.5)
    if (this.look === 'bugs') this.pairs.push({ c, t: 0, x: p.x, y: p.y })
  }
  private feel(m: Mood, s: number) { this.mood = { m, for: s } }

  /** The group leaves: the light goes, the used cards fall away under the gem and new ones take their places. */
  private cleared(t: TapResult) {
    const { combo } = t.run, size = t.cleared.length, end = t.run.table.every(c => c === null)
    this.say({ k: 'clear', combo, size }); this.feel('joy', end ? 60 : 0.95); this.hint = { out: -1, glow: -1 }
    this.all = 1; this.wave = 0; if (!this.calm) this.spin = 0
    this.clock.jolt(size >= 4 || end ? 0.45 : 0.2)
    // The row may have been lost again already by a card taken back.
    if (this.combo >= combo) this.grow(combo, coloursOf(this.slots[t.cleared[0]].card ?? 1, this.k)[0])
    this.bits.shout(end ? (this.look === 'bugs' ? 'All paired up!' : 'Crystal clear!') : size >= 4 ? `${size} cards!` : combo >= 2 ? `×${combo}` : 'Group!', (HANG.x + (end ? 0 : 98)) / 34, (end ? 300 : 52) / 34, 0, end ? 34 : 27, end ? '#ffc83d' : '#fff', end ? 1.6 : 0.8)
    this.bits.spray('star', Math.min(14, 4 + combo * 2), HANG.x / 34, H / 34, (H - HANG.y) / 34, 4.6, ['#fff', '#ffe08a', '#fff'], 0.2, 0.7)
    const fresh: number[] = []
    t.cleared.forEach((i, j) => {
      const s = this.slots[i], p = spotOf(this.table.length, i)
      if (s.card !== null && !this.calm) this.gone.push({ ...p, card: s.card, t: -j * 0.025, a: (this.dice() - 0.5) * 1.6 })
      s.card = t.run.table[i]; s.drop = 0; s.spent = 0
      if (s.card !== null) fresh.push(i)
    })
    this.drop(fresh, this.calm ? 0.02 : DEAL)
    if (fresh.length) this.say({ k: 'deal', n: fresh.length })
    if (t.deckEmptied) this.clock.at(0.3, () => { this.dusk = true; this.say({ k: 'dusk' }) })
    if (end) this.finish()
  }
  private finish() {
    this.over = true; this.dusk = false
    for (const [at, x] of [[0.1, 90], [0.3, 270], [0.55, 180]]) this.clock.at(at, () => { this.bits.spray('paper', 20, x / 34, H / 34, (H - 60) / 34, 5, HUE.map(h => h.hex), 0.24, 1.5); this.all = Math.max(this.all, 0.8) })
    this.clock.at(1.5, () => this.say({ k: 'end' }))
  }
  /** One more group in a row: another point on the gem, or another couple on the branch. */
  private grow(combo: number, c: number, now = false) {
    if (this.look === 'bugs') { if (this.couples.filter(x => !x.gone).length < 9) this.couples.push({ c, t: now ? 9 : 0, gone: 0 }); return }
    if (combo <= 12) this.spikes[combo - 1] = { v: +(now || this.calm), to: 1 }
  }
  private lose() {
    const had = this.spikes.some(s => s.to) || this.couples.some(c => !c.gone)
    if (!had) return
    this.say({ k: 'lost' }); this.spikes.forEach(s => { s.to = 0 })
    if (this.look !== 'bugs') this.bits.spray('chip', 9, HANG.x / 34, H / 34, (H - HANG.y) / 34, 3.4, ['#ffe08a', '#fff'], 0.2, 0.8, 1.8)
    for (const c of this.couples) c.gone ||= 0.001 + this.dice() * 0.12
    if (this.calm) { this.spikes = []; this.couples = [] }
  }

  update(dt: number) {
    const flying = this.beams.some(b => !b.down)
    this.clock.tick(dt); this.bits.update(dt)
    const t = this.clock.t, on = ones(this.lit.reduce((a, l, c) => a | (+l << c), 0))
    this.glow.forEach((g, c) => { const to = +this.lit[c]; this.glow[c] = this.calm ? to : g + (to - g) * Math.min(1, dt * (to > g ? 26 : 16)); this.flash[c] = Math.max(0, this.flash[c] - dt * 4.5) })
    this.all = this.calm ? 0 : Math.max(0, this.all - dt * 3.2); this.wave = Math.min(1, this.wave + dt / 0.5)
    this.dim += (+this.dusk - this.dim) * Math.min(1, dt * (this.calm ? 60 : 5))
    // The gem hums over its last colour: it says only what is already lit.
    const alone = !flying && on === 1 && this.sel.length >= 2 ? this.lit.indexOf(true) : -1
    if (alone !== this.alone) { this.alone = alone; if (alone >= 0) this.say({ k: 'hum' }) }
    // It leans towards the finger or the phone, never far enough to put a colour in another's place. A card picked mid-spin hurries the spin.
    this.spin = Math.min(1, this.spin + (dt / 0.6) * (flying || this.sel.length ? 2.6 : 1))
    const look = this.calm ? null : this.tilt ?? this.finger, q = Math.min(1, dt * 7), idle = this.calm ? 0 : 1
    this.lean.x += ((look?.x ?? Math.sin(t * 0.7) * 0.3) * idle - this.lean.x) * q; this.lean.y += ((look?.y ?? Math.sin(t * 0.9 + 1) * 0.25) * idle - this.lean.y) * q
    this.wob.v += -this.wob.d * 420 * dt - this.wob.v * 15 * dt; this.wob.d += this.wob.v * dt; if (this.calm) this.wob = { v: 0, d: 0 }
    const p = this.pose, hum = this.alone >= 0 && idle ? 1 : 0
    p.yaw = this.lean.x * 0.3 + ease(this.spin) * TAU * idle; p.nod = -this.lean.y * 0.2; p.roll = Math.sin(t * 1.1) * 0.018 * idle + hum * Math.sin(t * 74) * 0.006
    p.x = HANG.x + Math.sin(t * 1.1) * 1.6 * idle + hum * Math.sin(t * 81) * 0.5; p.y = lerp(-110, HANG.y + (this.look === 'bugs' ? 6 : 0), this.hang) + Math.sin(this.spin * Math.PI) * -5 * idle
    p.size = 1 + this.wob.d * 0.9 + this.all * 0.05
    for (const g of this.gone) g.t += dt; this.gone = this.gone.filter(g => g.t < 0.36)
    for (const c of this.cracks) c.t += dt; this.cracks = this.cracks.filter(c => c.t < 0.3)
    for (const x of this.pairs) x.t += dt; this.pairs = this.pairs.filter(x => x.t < 0.95)
    for (const c of this.couples) { c.t += dt; if (c.gone) c.gone += dt } this.couples = this.couples.filter(c => c.gone < 0.9)
    for (const s of this.spikes) s.v += (s.to - s.v) * Math.min(1, dt * 11); if (this.spikes.length && this.spikes.every(s => !s.to && s.v < 0.03)) this.spikes = []
    this.still += dt; this.blink -= dt; if (this.blink < -0.12) this.blink = 1.6 + this.dice() * 2.6
    this.glance.next -= dt; if (this.glance.next < 0) this.glance = { x: (this.dice() - 0.5) * 1.6, y: (this.dice() - 0.7) * 1.2, next: 0.9 + this.dice() * 1.8 }
    if (this.mood.for > 0) this.mood.for -= dt
    if (this.mood.for <= 0) this.mood.m = this.over ? 'joy' : this.alone >= 0 ? 'hold' : on >= 4 ? 'queasy' : on >= 2 ? 'full' : on || this.sel.length ? 'ok' : this.still > 9 ? 'sleepy' : 'ok'
  }

  // ---------- painting ----------

  private paintArt(s: number) {
    const make = this.o.make!, sheet = (w: number, h: number, go: (c: Ctx) => void) => { const cv = make(Math.ceil(w * s), Math.ceil(h * s)), c = cv.getContext('2d')!; c.scale(s, s); go(c); return cv }
    return { s, cards: new Map<string, HTMLCanvasElement>(),
      wall: sheet(W + 48, TABLE + 40, c => { c.translate(24, 12); paintWall(c, this.look, this.dark, W, TABLE); const g = c.createRadialGradient(HANG.x, HANG.y, 0, HANG.x, HANG.y, 150); g.addColorStop(0, `rgba(255,246,214,${this.dark ? 0.24 : 0.4})`); g.addColorStop(1, 'rgba(255,246,214,0)'); c.fillStyle = g; c.fillRect(-24, -12, W + 48, TABLE + 40) }),
      table: sheet(W, H - TABLE + 10, c => { c.translate(0, 10 - TABLE); paintTable(c, this.look, this.dark, W, H, TABLE) }),
      branch: this.look === 'bugs' ? sheet(W + 48, 96, c => { c.translate(24, 18); paintBranch(c, this.dark) }) : null,
      small: this.look === 'bugs' ? HUE.map((_, i) => sheet(24, 24, c => { c.translate(12, 13); c.scale(0.52, 0.52); drawBug(c, i, { t: i, ly: 0.7 }) })) : [],
      glow: [...HUE.map(h => h.face), [255, 246, 214] as const].map(h => sheet(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32), q = (o: number) => `rgba(${h[0]},${h[1]},${h[2]},${o})`; g.addColorStop(0, q(0.95)); g.addColorStop(0.4, q(0.42)); g.addColorStop(1, q(0)); c.fillStyle = g; c.fillRect(0, 0, 64, 64) })) }
  }
  private card(mask: number, spent: boolean, lying = false) {
    const a = this.art!, key = `${mask}${spent}${lying}`, had = a.cards.get(key)
    if (had) return had
    const cv = this.o.make!(Math.ceil(100 * a.s), Math.ceil(100 * a.s)), c = cv.getContext('2d')!
    c.scale(a.s, a.s); c.translate(50, 48); if (lying) ball(c, 3, 9, 40, 38, 'rgba(58,18,56,0.3)'); drawCard(c, this.k, mask, CARD, spent, this.shapes, this.dark); a.cards.set(key, cv); return cv
  }
  private halo(c: Ctx, i: number, x: number, y: number, r: number, a: number) { if (a <= 0.01) return; c.globalAlpha = Math.min(1, a); c.drawImage(this.art!.glow[i], x - r, y - r, r * 2, r * 2); c.globalAlpha = 1 }

  draw(c: Ctx, w: number, h: number) {
    const s = w / W, dpr = Math.abs(c.getTransform().a) || 1
    if (!this.art || Math.abs(this.art.s - s * dpr) > 0.01) this.art = this.paintArt(s * dpr)
    this.dirty = false
    const a = this.art, t = this.clock.t, p = this.pose
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.scale(s, s)
    const far = this.lean.x * -9, sh = this.clock.shake
    c.save(); c.translate(Math.sin(t * 60) * sh * 3, Math.cos(t * 71) * sh * 3)
    c.drawImage(a.wall, -24 + far, -12 - this.lean.y * 4, W + 48, TABLE + 40)
    this.halo(c, 6, p.x, p.y, 150, this.all * 0.6)
    if (this.all > 0 || this.over) { const k = Math.max(this.all, this.over ? 0.5 : 0); c.save(); c.translate(p.x, p.y); c.rotate(t * 0.6); c.fillStyle = `rgba(255,255,255,${0.5 * k})`; for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(-6, 0); c.lineTo(-24, -230); c.lineTo(24, -230); c.lineTo(6, 0); c.fill() } c.restore() }
    c.drawImage(a.table, 0, TABLE - 10, W, H - TABLE + 10)
    if (this.dim > 0.01) { c.fillStyle = `rgba(38,14,34,${0.5 * this.dim})`; c.fillRect(-6, -6, W + 12, H + 12); c.save(); c.globalAlpha = 0.2 * this.dim; c.fillStyle = '#ffeebb'; c.beginPath(); c.moveTo(p.x - 34, p.y + 40); c.lineTo(p.x + 34, p.y + 40); c.lineTo(W - 6, H); c.lineTo(6, H); c.fill(); c.restore() }
    if (a.branch) { c.drawImage(a.branch, -24 + far * 0.4, -18, W + 48, 96); this.drawCouples(c) }
    // Clear: white light runs out over the table, under the cards.
    if (this.wave < 1 && !this.calm) { const k = out(this.wave); c.save(); c.beginPath(); c.rect(0, TABLE, W, H - TABLE); c.clip(); c.globalAlpha = 1 - this.wave; c.strokeStyle = '#fff'; c.lineWidth = 34 * (1 - this.wave) + 3; c.beginPath(); c.ellipse(p.x, TABLE + 14, 40 + 260 * k, 16 + 260 * k, 0, 0, TAU); c.stroke(); c.restore() }
    // Its shadow, and the colours it spills on the table, each at its own place.
    ball(c, p.x + p.yaw % TAU * 4, TABLE + 9, 48, 6, 'rgba(50,15,45,0.22)')
    this.glow.forEach((g, i) => { const [x, y] = middle(this.k, i, 62); this.halo(c, i, p.x + x, TABLE + 14 + y * 0.12, 36, g * 0.5) })
    this.drawGone(c)
    this.drawGem(c)
    // Everything that flies goes under the cards, so nothing ever covers one that is still being read.
    for (const b of this.beams) this.drawBeam(c, b)
    this.bits.draw(c, eye)
    for (const x of this.pairs) this.drawPair(c, x)
    this.slots.forEach((_, i) => this.drawSlot(c, i))
    c.restore(); c.restore()
    this.bits.drawWords(c, { cos: 1, p: (x, y, z = 0) => ({ x: x * 34 * s, y: (y - z) * 34 * s, f: 34 * s }) }, w, h)
  }

  private drawSlot(c: Ctx, i: number) {
    const s = this.slots[i]
    if (s.card === null || s.drop <= 0) return
    const { x, y } = spotOf(this.table.length, i), up = 1 - (s.drop < 1 ? back(s.drop) : 1), fade = Math.min(1, s.drop * 4), size = 1 + up * 0.35
    c.save(); c.globalAlpha = fade * 0.3; if (up) ball(c, x + 3 + up * 10, y + 9 + up * 14, 40, 38, '#3a1238'); c.globalAlpha = fade * (this.hint.out === i ? 0.32 : 1)
    c.translate(x, y - up * 60); c.scale(size, size)
    c.drawImage(this.card(s.card, false, !up), -50, -48, 100, 100)
    if (s.spent > 0) { c.globalAlpha *= s.spent; c.drawImage(this.card(s.card, true), -50, -48, 100, 100); this.edge(c, '#ffc83d', 4.5) }
    else if (this.hint.glow === i) { c.globalAlpha = 0.55 + 0.45 * Math.sin(this.clock.t * 6); this.edge(c, '#ffc83d', 4.5) }
    c.restore()
  }
  private edge(c: Ctx, col: string, w: number) { c.beginPath(); for (let j = 0; j < this.k; j++) { const [x, y] = corner(this.k, j, CARD * 1.16); c[j ? 'lineTo' : 'moveTo'](x, y) } c.closePath(); c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = w; c.stroke() }
  private drawGone(c: Ctx) {
    for (const g of this.gone) {
      const k = clamp(g.t / 0.36, 0, 1), q = k * k
      c.save(); c.globalAlpha = 1 - q; c.translate(g.x + (HANG.x - g.x) * q * 0.25, g.y + q * 26); c.rotate(g.a * q); c.scale((1 - q * 0.72), (1 - q * 0.72) * Math.cos(q * 1.35)); c.drawImage(this.card(g.card, true), -50, -48, 100, 100); c.restore()
    }
  }

  private path(b: Beam, k: number) {
    const g = this.inGem(b.c), f = b.from, u = b.down ? 1 - k : k, mx = (f.x + g.x) / 2 + b.side + (f.x - W / 2) * 0.28, my = (f.y + g.y) / 2 + 12, i = 1 - u
    return { x: i * i * f.x + 2 * i * u * mx + u * u * g.x, y: i * i * f.y + 2 * i * u * my + u * u * g.y }
  }
  private drawBeam(c: Ctx, b: Beam) {
    const k = b.down ? b.k : ease(b.k) * 0.6 + b.k * 0.4, h = HUE[b.c], n = 9, at = this.path(b, k)
    c.lineCap = 'round'
    for (const [col, w] of [[h.hex, 10], ['#ffffff', 4.4]] as const) for (let i = 1; i <= n; i++) { const A = this.path(b, Math.max(0, k - ((n - i + 1) / n) * 0.62)), B = this.path(b, Math.max(0, k - ((n - i) / n) * 0.62)); c.strokeStyle = col; c.lineWidth = w * (0.2 + 0.8 * (i / n)); c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke() }
    this.halo(c, b.c, at.x, at.y, 24, 0.9)
    c.save(); c.translate(at.x, at.y)
    if (this.look === 'bugs') { c.scale(0.95, 0.95); drawBug(c, b.c, { t: this.clock.t, fly: 1, mood: 'fly', ly: b.down ? 1 : -1 }) } else mark(c, b.c, 6.5, '#fff', h.dark, 3.4)
    c.restore()
  }

  private drawGem(c: Ctx) {
    const { pose: p, k } = this, t = this.clock.t, top = p.p([0, -this.R, 0]), front = Math.cos(p.yaw) * Math.cos(p.nod) > 0.12, { r, z } = this.seatOf()
    // Behind it: the glow of every lit colour at its place, and what it hangs from.
    this.glow.forEach((g, i) => { const [x, y] = middle(k, i, this.R * 0.86), q = p.p([x, y, 0]), one = this.alone === i ? 0.25 + 0.2 * Math.sin(t * 9) : 0; this.halo(c, i, q.x, q.y, 46 + one * 26, g * (0.8 + one)) })
    if (this.look === 'cut') { line(c, 3.4, '#d99a3c', () => { c.moveTo(180, -8); c.lineTo(top.x, top.y - 12) }); line(c, 1.3, '#ffe7b0', () => { c.moveTo(179.4, -8); c.lineTo(top.x - 0.6, top.y - 12) }) }
    else if (this.look === 'face') this.drawRope(c, top)
    else { line(c, 3.4, '#8a5a34', () => { c.moveTo(180, 30); c.lineTo(top.x, top.y - 6) }); ball(c, top.x, top.y - 3, 7, 7, '#c98a3c'); ball(c, top.x, top.y - 3, 3.4, 3.4, this.dark ? '#8a4f5e' : '#ffe3b4') }
    this.spikes.forEach((s, i) => this.drawSpike(c, i, s.v))
    drawSolid(c, this.solid, p, this.look, this.dark, { lit: this.glow, flash: this.flash, all: this.all }, this.look !== 'face')
    if (this.look === 'cut') { ball(c, top.x, top.y - 7, 7.5, 7.5, '#d99a3c'); ball(c, top.x - 1.5, top.y - 9, 3, 2.4, '#ffe7b0') }
    if (this.look === 'bugs') this.drawFrame(c, front)
    if (front) {
      for (let i = 0; i < k; i++) {
        const [x, y] = middle(k, i, r), g = this.glow[i]
        p.on(c, x, y, z, () => {
          if (this.look === 'bugs') { if (this.lit[i] && g > 0.05) this.drawGuest(c, i, g); else this.sign(c, i, 9, 0) } else this.sign(c, i, this.look === 'face' ? 8.2 : k > 5 ? 11 : 12.5, g)
        })
      }
      if (this.look === 'face') { const q = Math.min(1.12, (0.6 * this.R * Math.cos(Math.PI / k)) / 34), n = this.glow.reduce((s, g) => s + g, 0), at = this.eyes(); p.on(c, 0, 1, this.R * 0.4, () => { c.scale(q, q); drawFace(c, this.mood.m, at.x, at.y, this.blink < 0 && !this.calm, clamp(n / 4, 0, 1), t) }) }
    }
    for (const q of this.cracks) this.drawCrack(c, q)
    if (this.alone >= 0) this.drawHum(c)
    // It twinkles by itself now and then.
    if (!this.calm) for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i * 0.37) % 1; if (q < 0.16) { const [x, y] = corner(k, (Math.floor(t * 0.45 + i * 0.37) * 5 + i * 2) % k, this.R * 0.72), u = p.p([x, y, this.R * 0.3]); c.save(); c.translate(u.x, u.y); c.rotate(q * 5); const z2 = Math.sin((q / 0.16) * Math.PI) * 9; c.fillStyle = '#fff'; c.beginPath(); for (let j = 0; j < 8; j++) { const e = j % 2 ? z2 * 0.2 : z2; c[j ? 'lineTo' : 'moveTo'](Math.cos(j * 0.785) * e, Math.sin(j * 0.785) * e) } c.fill(); c.restore() } }
  }
  /** Colour i's shape cut into the glass: a faint line while it is even, solid white while it is odd. */
  private sign(c: Ctx, i: number, r: number, g: number) {
    if (!this.shapes) return
    if (g < 0.95) { c.globalAlpha = 0.3 * (1 - g); mark(c, i, r * 0.86, 'rgba(0,0,0,0)', this.dark ? '#5a3a5e' : '#8a5f8c', 1.6); c.globalAlpha = 1 }
    if (g > 0.03) { c.save(); c.globalAlpha = g; const one = this.alone === i && !this.calm ? 1 + 0.1 * Math.sin(this.clock.t * 9) : 1; c.scale(one, one); mark(c, i, r, '#fff', HUE[i].dark, r * 0.44); c.restore() }
  }
  private eyes() { const l = this.alone >= 0 ? middle(this.k, this.alone, 1) : null; if (l) return { x: l[0], y: l[1] }; const b = this.beams.find(x => !x.down); if (b) { const q = this.path(b, b.k); return { x: clamp((q.x - HANG.x) / 60, -1, 1), y: clamp((q.y - HANG.y) / 90, -1, 1) } } if (this.finger && this.still < 1.5) return this.finger; return this.glance }
  private drawRope(c: Ctx, top: { x: number; y: number }) {
    const p = this.pose, joy = this.mood.m === 'joy', kick = this.calm ? 0 : Math.sin(this.clock.t * (joy ? 16 : 2.2)), hi = top.y - 13
    line(c, 6, '#a8672a', () => { c.moveTo(180, -8); c.lineTo(top.x, top.y + 8) }); line(c, 2, '#e8b878', () => { for (let y = -4; y < top.y; y += 7) { c.moveTo(lerp(180, top.x, (y + 8) / (top.y + 8)) - 1.6, y); c.lineTo(lerp(180, top.x, (y + 8) / (top.y + 8)) + 1.6, y + 3) } })
    for (const d of [-1, 1]) {
      const a = p.p([d * this.R * 0.6, -this.R * 0.52, -4]), foot = p.p([d * 17, this.R * 0.8, -6]), glove = this.dark ? '#dff3ec' : '#ffffff', arm = this.dark ? '#7fb3a6' : '#8fcdbd'
      line(c, 7, arm, () => { c.moveTo(a.x, a.y); c.quadraticCurveTo(a.x + d * 9, hi + 6, joy && d > 0 ? a.x + 26 : top.x + d * 5, joy && d > 0 ? hi + 8 + kick * 5 : hi + d * 3) })
      const gx = joy && d > 0 ? a.x + 26 : top.x + d * 5, gy = joy && d > 0 ? hi + 8 + kick * 5 : hi + d * 3; ball(c, gx, gy, 7, 6.4, arm); ball(c, gx, gy - 0.8, 6, 5.4, glove)
      const fy = foot.y + 24 + d * kick * (joy ? 4 : 1.6); line(c, 7, arm, () => { c.moveTo(foot.x, foot.y); c.quadraticCurveTo(foot.x + d * 3, foot.y + 12, foot.x + d * 4, fy) }); ball(c, foot.x + d * 7, fy + 1, 9.5, 6, '#e0607e'); ball(c, foot.x + d * 5.6, fy - 0.8, 5, 2.4, '#ff9db4')
    }
  }
  private drawSpike(c: Ctx, i: number, v: number) {
    if (v < 0.02) return
    // Blunt crystals round the rim: the first at the shoulders, then up and down either side in turn.
    const side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * [0.62, 0.95, 1.28, 0.3, 1.61, 1.94][Math.floor(i / 2) % 6], big = i % 4 < 2 ? 1 : 0.8, { R } = this
    const q = (r: number, b: number) => this.pose.p([Math.cos(a + b) * r, Math.sin(a + b) * r, -4] as V3), wide = 0.105 * big, end = R * (0.96 + 0.22 * v * big), A = q(R * 0.7, -wide * 1.35), B = q(R * 0.7, wide * 1.35), A2 = q(end - 7 * big, -wide), B2 = q(end - 7 * big, wide), T = q(end + 2, 0), M = q(R * 0.7, 0.02), M2 = q(end - 9 * big, 0.015), gold = this.combo >= 10
    const [l, d, e] = gold ? ['#fff0b8', '#eeb02e', '#c98414'] : this.look === 'cut' ? ['#fff4f8', '#f09cc0', '#cf6d9a'] : ['#ffffff', '#9fdcca', '#5fb39e']
    const face = (col: string, ...v: { x: number; y: number }[]) => { c.fillStyle = col; c.beginPath(); v.forEach((p, j) => c[j ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fill() }
    c.lineJoin = 'round'; c.strokeStyle = e; c.lineWidth = 2.4; c.beginPath(); [A, A2, T, B2, B].forEach((p, j) => c[j ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.stroke()
    face(l, A, A2, M2, M); face(d, M, M2, B2, B); face('#ffffff', A2, T, M2); face(l, M2, T, B2)
  }
  /** The lantern's metal: a bar between every two rooms and a rim round them all. */
  private drawFrame(c: Ctx, front: boolean) {
    const p = this.pose, z = (front ? 1 : -1) * this.R * 0.24, O = p.p([0, 0, z]), v = Array.from({ length: this.k }, (_, i) => { const [x, y] = corner(this.k, i, this.R * 0.97); return p.p([x, y, z]) })
    for (const [w, col, dy] of [[7, '#8a4f1e', 1.2], [5, '#d9963c', 0], [1.6, '#ffe2a4', -1.2]] as const) line(c, w, col, () => { v.forEach((q, i) => { const n = v[(i + 1) % v.length]; c.moveTo(O.x, O.y + dy); c.lineTo(q.x, q.y + dy); c.lineTo(n.x, n.y + dy) }) })
    ball(c, O.x, O.y, 6, 6, '#8a4f1e'); ball(c, O.x, O.y - 1, 4.4, 4.4, '#ffd98a')
  }
  private drawGuest(c: Ctx, i: number, g: number) {
    const t = this.clock.t, one = this.alone === i, size = (this.k > 5 ? 1.02 : this.k > 4 ? 1.16 : 1.3) * lerp(0.6, 1, g), hop = this.calm ? 0 : one ? Math.sin(t * 7) * 1.2 : Math.max(0, Math.sin(t * 2.4 + i * 1.9)) * 1.6
    const l = one ? { x: Math.sin(t * 2.2), y: -0.3 } : this.finger && this.still < 1.2 ? this.finger : { x: Math.sin(t * 0.8 + i * 2.1), y: Math.sin(t * 0.6 + i) * 0.6 }
    c.translate(0, -hop); c.scale(size, size); drawBug(c, i, { t: this.calm ? 0 : t, mood: one ? 'alone' : 'sit', lx: l.x, ly: l.y, shut: !this.calm && (t * 0.41 + i * 0.29) % 1 < 0.035 })
  }
  private drawPair(c: Ctx, x: Pair) {
    const k = x.t / 0.95, q = Math.max(0, (k - 0.12) / 0.88), e = q * q, t = this.clock.t
    // Straight out of their own room and round the lantern, never through another colour's.
    const [ax, ay] = middle(this.k, x.c, 1), side = Math.abs(ax) < 0.2 ? 1 : Math.sign(ax), o = out(Math.min(1, q * 2.4)) * 58, cx = x.x + (ay > 0.2 ? side : ax) * o * (ay > 0.2 ? 1.25 : 1) + Math.sin(q * 7) * 8 * q, cy = x.y + (ay > 0.2 ? 0.2 : ay) * o - e * (x.y + 70) + Math.sin(k * 9) * 2
    this.halo(c, x.c, cx, cy, 40, 0.8 * (1 - q)); c.save(); c.translate(cx, cy); const s = lerp(0.95, 0.72, q)
    for (const d of [-1, 1]) { c.save(); c.translate(d * lerp(8, 13, Math.min(1, k * 5)), Math.sin(t * 9 + d) * 1.2); c.scale(s, s); drawBug(c, x.c, { t: t + d, fly: 1, mood: 'love' }); c.restore() }
    if (k < 0.75) { c.translate(0, -24 - k * 12); mark(c, 0, 5 * Math.min(1, k * 8), '#ff6b8b', '#fff', 2) }
    c.restore()
  }
  /** The couples who got out, in a row on the branch. */
  private drawCouples(c: Ctx) {
    this.couples.forEach((o, i) => { const k = out(clamp((o.t - 0.5) / 0.4, 0, 1)), x = [118, 242, 90, 270, 146, 62, 214, 298, 34][i % 9] + this.lean.x * -3.6, y = lerp(-30, 15.5 + (Math.abs(x - 150) > 120 ? -5 : 0), k) - o.gone * 90; if (k <= 0) return; for (const d of [-1, 1]) { const hop = this.calm ? 0 : Math.max(0, Math.sin(this.clock.t * 3 + i * 1.3 + d)) * -1.4; if (k >= 1 && !o.gone) { c.drawImage(this.art!.small[o.c], x + d * 7 - 12, y + hop - 13, 24, 24); continue } c.save(); c.translate(x + d * 7, y + hop); c.scale(0.52, 0.52); drawBug(c, o.c, { t: this.clock.t + i, fly: o.gone || k < 1 ? 1 : 0, mood: 'sit', lx: Math.sin(this.clock.t * 0.7 + i), ly: 0.7 }); c.restore() } })
  }
  private drawCrack(c: Ctx, q: { c: number; t: number; a: number }) {
    const p = this.inGem(q.c), k = q.t / 0.3, a = -Math.PI / 2 + (TAU * (q.c + 0.5)) / this.k + this.pose.roll
    c.save(); c.translate(p.x, p.y); c.globalAlpha = 1 - k * k
    // Splinters of light shoot out of the wedge, longest towards the rim, so they stay out of the other colours.
    for (let i = -3; i <= 3; i++) { const b = a + i * 0.36, long = (44 - Math.abs(i) * 8) * out(k), from = long * k * 0.8; line(c, (4.4 - Math.abs(i) * 0.6) * (1 - k) + 0.6, i % 2 ? HUE[q.c].hex : '#fff', () => { c.moveTo(Math.cos(b) * from, Math.sin(b) * from); c.lineTo(Math.cos(b) * long, Math.sin(b) * long) }) }
    c.rotate(q.a); star(c, 20 * (1 - k), HUE[q.c].hex); star(c, 15 * (1 - k), '#fff'); c.restore()
  }
  /** One colour left: rings of sound go out from it. */
  private drawHum(c: Ctx) {
    const p = this.inGem(this.alone), t = this.clock.t, h = HUE[this.alone]
    if (this.calm) { c.strokeStyle = h.dark; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 21, 0, TAU); c.stroke(); return }
    for (let i = 0; i < 3; i++) { const k = (t * 1.1 + i / 3) % 1; c.globalAlpha = (1 - k) * 0.75; c.strokeStyle = i % 2 ? '#fff' : h.hex; c.lineWidth = 2.6 * (1 - k) + 0.6; c.beginPath(); c.arc(p.x, p.y, 17 + k * 42, 0, TAU); c.stroke() } c.globalAlpha = 1
  }
}
