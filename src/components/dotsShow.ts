import { ball, line, star, type Ctx } from './chaserArt'
import { corner, drawBug, drawCard, drawLantern, drawShade, HUE, lantern, mark, middle, paintBranch, paintHill, paintMeadow, paintSky, Pose3, seat, TAU, type Facet } from './dotsArt'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import type { Show } from './show/stage'
import { coloursOf, type TapResult } from '../lib/dots'

/**
 * Dots on a stage: a lantern on a branch with a room for every colour, and
 * the cards on the meadow under it. A picked card's colours fly up as
 * fireflies. One of a colour waits in its room; a second one comes and they
 * leave together. When every room is dark the group is done.
 *
 * It decides nothing. The page asks src/lib/dots.ts and hands over what a tap
 * did. `table`, `sel` and `mask` are right at once and the picture follows:
 * every firefly that lands turns its room over, so whatever overlaps, the
 * lantern ends up showing exactly the colours that are odd. Nobody ever looks
 * at a card or points to one, and everything that flies goes under the cards.
 */
export const W = 360
/** The stage's height: How to play has a single row of cards. */
export const heightOf = (n: number) => (n > 4 ? 452 : 330)
const TABLE = 190, HANG = { x: 180, y: 113 }, R = 70
/** Radius of a card, and how the cards lie: 4-3 for seven of them and so on, so keys 1 to 7 go in reading order. */
const CARD = 36, STEP = 83, ROWS: Record<number, readonly number[]> = { 7: [4, 3], 6: [3, 3], 5: [3, 2], 4: [4] }
/** Seconds a firefly flies, between two from one card, and from the last one landing until the new cards show. */
const FLY = 0.17, GAP = 0.045, DEAL = 0.03
/** Seconds the last scene lasts once the deck is clear, and with reduced motion. */
const FINALE = 2.6, FINALE_CALM = 1

export type Tell = { k: 'odd' | 'pair'; c: number; run: number } | { k: 'clear'; combo: number; size: number } | { k: 'deal'; n: number } | { k: 'alone' | 'back' | 'lost' | 'dusk' | 'ring' | 'done' }
export interface Options {
  /** How many colours there are. */
  k: number
  table: readonly (number | null)[]
  sel?: readonly number[]; combo?: number
  /** The deck has run out already. */
  last?: boolean
  dark?: boolean; calm?: boolean
  /** Start with everything in its place. */
  quick?: boolean
  tell?: (e: Tell) => void
  /** Makes a canvas. Without one (in a test) nothing can be drawn. */
  make?: (w: number, h: number) => HTMLCanvasElement
  dice?: () => number
}

interface Slot { card: number | null; /** 0 above the table, 1 in its place. */ drop: number; /** How much of its light has gone up. */ spent: number }
interface Flight { c: number; from: { x: number; y: number }; k: number; down: boolean; side: number }
interface Pair { c: number; t: number; x: number; y: number }
interface Couple { c: number; t: number; gone: number }
interface Art { s: number; sky: HTMLCanvasElement; hills: HTMLCanvasElement[]; meadow: HTMLCanvasElement; branch: HTMLCanvasElement; cards: Map<string, HTMLCanvasElement>; glow: HTMLCanvasElement[]; small: HTMLCanvasElement[] }
const PX = 34
const eye: Eye = { cos: 0.4, p: (x, y, z = 0) => ({ x: x * PX, y: (y - z) * PX, f: PX }) }
/** Goes a little too far and comes back. */
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2
/** Couples on the branch, the most there is room for, and where each sits. */
const PERCH = [118, 242, 90, 270, 146, 62, 214, 298, 34]
/** How many dance at the end. */
const DANCERS = 18
/** A heart, as evenly spaced points round it, so nobody bunches up at its tip. */
const HEART = (() => {
  const at = (a: number) => [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))] as const, N = 400, far = [0]
  for (let i = 1; i <= N; i++) { const [x, y] = at((i / N) * TAU), [u, v] = at(((i - 1) / N) * TAU); far.push(far[i - 1] + Math.hypot(x - u, y - v)) }
  return (k: number) => { const d = (((k % 1) + 1) % 1) * far[N]; return at((far.findIndex(f => f >= d) / N) * TAU) }
})()

export class DotsShow implements Show {
  // What the rules said.
  table: (number | null)[]
  sel: number[]
  mask: number
  combo: number
  // What is on show.
  slots: Slot[]
  /** Who is in: which rooms are lit. Once everybody has landed it is `mask`. */
  readonly lit: boolean[]
  flights: Flight[] = []
  /** The one colour left inside, or -1. */
  alone = -1
  couples: Couple[] = []
  /** A hint: the slot it rules out and the slot it points at, or -1. */
  hint = { out: -1, glow: -1 }
  /** No hints were taken, so the last scene is the big one. */
  full = true
  /** Where the phone is tilted to or the mouse or finger is, -1 to 1 each way. */
  tilt: { x: number; y: number } | null = null
  finger: { x: number; y: number } | null = null
  readonly pose = new Pose3()
  readonly H: number
  private readonly k: number
  private readonly n: number
  private readonly o: Options
  private readonly solid: Facet[]
  private readonly dice: () => number
  private readonly clock = new Clock()
  private readonly bits: Bits
  private glow: number[]
  private flash: number[]
  private all = 0
  private warm = 0
  private lean = { x: 0, y: 0 }
  private spin = 1
  private wob = { v: 0, d: 0 }
  private hang = 0
  private gone: { x: number; y: number; card: number; t: number; a: number }[] = []
  private cracks: { c: number; t: number; a: number }[] = []
  private pairs: Pair[] = []
  private wave = 1
  private dim = 0
  private dusk: boolean
  private cheer = 0
  private bye = 0
  private finale = -1
  private finished = false
  private dirty = true
  private dark: boolean
  private art: Art | null = null

  constructor(o: Options) {
    this.o = o; this.k = o.k; this.n = o.table.length; this.H = heightOf(this.n); this.dark = !!o.dark; this.dice = o.dice ?? Math.random
    this.bits = new Bits(this.dice); this.clock.calm = this.bits.calm = !!o.calm
    this.table = [...o.table]; this.sel = [...(o.sel ?? [])]; this.combo = o.combo ?? 0
    this.mask = this.sel.reduce((a, s) => a ^ this.table[s]!, 0)
    this.lit = Array.from({ length: o.k }, (_, c) => ((this.mask >> c) & 1) === 1); this.glow = this.lit.map(Number); this.flash = this.lit.map(() => 0)
    this.solid = lantern(o.k, R * 0.97, 0.24)
    const there = !!o.calm || !!o.quick
    this.slots = o.table.map((card, i) => ({ card, drop: +there, spent: +this.sel.includes(i) }))
    for (let i = 0; i < Math.min(this.combo, PERCH.length); i++) this.couples.push({ c: i % o.k, t: 9, gone: 0 })
    this.dusk = !!o.last; this.dim = +this.dusk; this.hang = +there
    if (!there) { this.clock.act(0, 0.5, k => { this.hang = back(k) }); this.drop(o.table.flatMap((c, i) => (c === null ? [] : [i])), 0.12) }
  }
  private get calm() { return this.clock.calm }
  get busy() { return this.clock.busy }
  get resting() { return this.calm && !this.dirty && !this.clock.busy && !this.bits.busy && this.gone.length + this.cracks.length + this.pairs.length === 0 }
  setLook(dark: boolean, calm: boolean) { if (dark !== this.dark) this.art = null; this.dark = dark; this.clock.calm = this.bits.calm = calm; this.dirty = true }
  setHint(out: number, glow: number) { if (out !== this.hint.out || glow !== this.hint.glow) { this.hint = { out, glow }; this.dirty = true } }
  private say(e: Tell) { this.o.tell?.(e) }
  /** A word beside the lantern, clear of every card. */
  shout(s: string, good = true) { this.dirty = true; this.bits.shout(s, (HANG.x + 104) / PX, 78 / PX, 0, good ? 27 : 20, good ? '#fff' : '#ffb3b3', 0.8) }

  static at(n: number, slot: number) { const rows = ROWS[n], row = slot < rows[0] ? 0 : 1, i = row ? slot - rows[0] : slot; return { x: W / 2 + (i - (rows[row] - 1) / 2) * STEP, y: rows.length > 1 ? 272 + row * 100 : 274 } }
  /** Where a card's button goes over the picture. */
  static spot(n: number, slot: number) { const p = DotsShow.at(n, slot), w = STEP - 3, h = 92, H = heightOf(n); return { left: `${((p.x - w / 2) / W) * 100}%`, top: `${((p.y - h / 2 + 3) / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` } }
  /** Whether the card in a slot can be seen yet. Nobody means to tap one that can't. */
  ready(slot: number) { const s = this.slots[slot]; return !!s && s.card !== null && s.card === this.table[slot] && s.drop > 0.3 }

  private drop(which: readonly number[], at: number) {
    which.forEach((i, j) => { const s = this.slots[i]; if (this.calm) this.clock.at(at, () => { s.drop = 1 }); else this.clock.act(at + j * 0.018, 0.2, k => { s.drop = k }) })
  }
  /** Where colour c's firefly is on a card, and in the lantern as it hangs now. */
  private onCard(slot: number, c: number) { const p = DotsShow.at(this.n, slot), [x, y] = middle(this.k, c, CARD * seat(this.k)); return { x: p.x + x, y: p.y + y } }
  private room(c: number) { const [x, y] = middle(this.k, c, R * seat(this.k)); return this.pose.p([x, y, R * 0.24]) }
  private spray(k: 'chip' | 'star' | 'paper', n: number, x: number, y: number, speed: number, cols: readonly string[], r: number, life: number) { this.bits.spray(k, n, x / PX, this.H / PX, (this.H - y) / PX, speed, cols, r, life) }

  /** A tap that did something, exactly as src/lib/dots.ts told it. */
  play(slot: number, t: TapResult) {
    const card = this.table[slot]
    if (t.kind === 'none' || card === null) return
    const cols = coloursOf(card, this.k), was = this.combo, me = this.slots[slot], from = me.spent
    this.dirty = true
    this.combo = t.run.combo; this.sel = [...t.run.sel]; this.table = [...t.run.table]; this.mask = this.sel.reduce((a, s) => a ^ this.table[s]!, 0)
    this.clock.act(0, 0.11, k => { if (me.card === card) me.spent = lerp(from, t.kind === 'unpick' ? 0 : 1, k) })
    if (t.kind === 'unpick') {
      for (const c of cols) { this.send({ c, from: this.onCard(slot, c), k: 0, down: true, side: 0 }, 0); this.lit[c] = !this.lit[c] }
      this.say({ k: 'back' }); if (was) this.lose()
      return
    }
    // The last card of a group sends everybody all but at once: nobody should wait for the new cards.
    const gap = t.kind === 'clear' ? 0.012 : GAP
    cols.forEach((c, j) => this.send({ c, from: this.onCard(slot, c), k: 0, down: false, side: (j - (cols.length - 1) / 2) * 16 }, j, gap))
    if (t.kind === 'clear') this.clock.at((this.calm ? 0.06 : FLY + (cols.length - 1) * gap) + 0.01, () => this.cleared(t))
  }
  /** The row of groups is over: whoever sat on the branch flies off. */
  lose() {
    this.combo = 0; this.dirty = true
    if (!this.couples.some(c => !c.gone)) return
    this.say({ k: 'lost' })
    if (this.calm) this.couples = []
    for (const c of this.couples) c.gone ||= 0.001 + this.dice() * 0.12
  }

  private send(b: Flight, j: number, gap = GAP) {
    if (this.calm) { if (!b.down) this.clock.at(0.05, () => this.land(b.c, j)); return }
    this.clock.act(b.down ? 0 : j * gap, FLY, k => { b.k = k; if (k >= 1) { this.flights = this.flights.filter(x => x !== b); if (!b.down) this.land(b.c, j) } }, () => { this.flights.push(b) })
  }
  /** A firefly reaches its room and turns it over. */
  private land(c: number, run: number) {
    const p = this.room(c), was = this.lit[c]
    this.lit[c] = !was; this.wob.v += was ? 1.1 : 0.7
    if (!was) { this.bits.ring(p.x / PX, p.y / PX, 0, 0.55, HUE[c].hex, 0.3); this.say({ k: 'odd', c, run }); return }
    // Somebody was waiting: they leave together, and the others wave.
    this.flash[c] = 1; this.bye = 0.7; this.say({ k: 'pair', c, run })
    if (this.calm) return
    this.cracks.push({ c, t: 0, a: this.dice() * TAU }); this.pairs.push({ c, t: 0, x: p.x, y: p.y })
    this.spray('chip', 6, p.x, p.y, 2.6, [HUE[c].hex, '#fff', HUE[c].hex], 0.16, 0.5)
  }

  /** The group leaves: the light goes, the used cards sink away under the lantern and new ones take their places. */
  private cleared(t: TapResult) {
    const { combo } = t.run, size = t.cleared.length, end = t.run.table.every(c => c === null)
    this.say({ k: 'clear', combo, size })
    this.all = 1; this.wave = 0; this.cheer = 1; if (!this.calm) this.spin = 0
    this.clock.jolt(size >= 4 || end ? 0.45 : 0.2)
    // The row may have been lost again already by a card taken back.
    if (this.combo >= combo && this.couples.filter(c => !c.gone).length < PERCH.length) this.couples.push({ c: coloursOf(this.slots[t.cleared[0]].card ?? 1, this.k)[0], t: 0, gone: 0 })
    if (!end) this.shout(size >= 4 ? `${size} cards!` : combo >= 2 ? `×${combo}` : 'Group!')
    this.spray('star', Math.min(14, 4 + combo * 2), HANG.x, HANG.y, 4.6, ['#fff', '#ffe08a', '#fff'], 0.2, 0.7)
    const fresh: number[] = []
    t.cleared.forEach((i, j) => {
      const s = this.slots[i], p = DotsShow.at(this.n, i)
      if (s.card !== null && !this.calm) this.gone.push({ ...p, card: s.card, t: -j * 0.025, a: (this.dice() - 0.5) * 1.6 })
      s.card = t.run.table[i]; s.drop = 0; s.spent = 0
      if (s.card !== null) fresh.push(i)
    })
    this.drop(fresh, this.calm ? 0.02 : DEAL)
    if (fresh.length) this.say({ k: 'deal', n: fresh.length })
    if (t.deckEmptied) this.clock.at(0.3, () => { this.dusk = true; this.say({ k: 'dusk' }) })
    if (end) this.end()
  }
  /** Whether there is a meadow's worth of room for the heart: How to play has only the ring. */
  private get big() { return this.full && this.H > 400 }
  /** The deck is clear: evening falls, the lantern glows by itself and everybody dances: in a ring round it, or in a big heart on the meadow if no hint was taken. */
  private end() {
    this.finale = 0; this.dusk = true
    this.clock.at(0.14, () => { this.say({ k: 'ring' }); this.bits.shout(this.full ? 'Everybody’s out!' : 'All paired up!', HANG.x / PX, (this.big ? this.H - 144 : 240) / PX, 0, this.big ? 25 : 33, '#ffc83d', this.calm ? 0.9 : 2.2) })
    if (!this.calm) for (const [at, x] of [[0.2, 90], [0.45, 270], [0.75, 180]]) this.clock.at(at, () => this.spray('paper', this.full ? 20 : 10, x, 70, 5, HUE.map(h => h.hex), 0.24, 1.5))
    this.clock.at(this.calm ? FINALE_CALM : FINALE, () => this.finish())
  }
  private finish() { if (this.finished) return; this.finished = true; this.say({ k: 'done' }) }
  /** A tap during the last scene goes straight on. */
  skip() { if (this.finale > 0.35) this.finish() }

  update(dt: number) {
    const flying = this.flights.some(b => !b.down)
    this.clock.tick(dt); this.bits.update(dt)
    const t = this.clock.t, live = this.calm ? 0 : 1, to = (v: number, goal: number, rate: number) => (live ? v + (goal - v) * Math.min(1, dt * rate) : goal)
    this.lit.forEach((l, c) => { this.glow[c] = to(this.glow[c], +l, l ? 26 : 16); this.flash[c] = live * Math.max(0, this.flash[c] - dt * 4.5) })
    this.all = live * Math.max(0, this.all - dt * 3.2); this.wave = Math.min(1, this.wave + dt / 0.5); this.cheer = Math.max(0, this.cheer - dt / 0.9); this.bye = Math.max(0, this.bye - dt)
    this.dim = to(this.dim, +this.dusk, 5); if (this.finale >= 0) { this.finale += dt; this.warm = to(this.warm, 1, 4) }
    // One left: it hums, and says only what is already lit.
    const on = this.lit.filter(Boolean).length, alone = !flying && on === 1 && this.sel.length >= 2 ? this.lit.indexOf(true) : -1
    if (alone !== this.alone) { this.alone = alone; if (alone >= 0) this.say({ k: 'alone' }) }
    // It leans towards the finger or the phone, never far enough to put a colour in another's place. A card picked mid-spin hurries the spin.
    this.spin = Math.min(1, this.spin + (dt / 0.6) * (flying || this.sel.length ? 2.6 : 1))
    const look = this.tilt ?? this.finger, q = Math.min(1, dt * 7)
    this.lean.x += ((look?.x ?? Math.sin(t * 0.7) * 0.3) * live - this.lean.x) * q; this.lean.y += ((look?.y ?? Math.sin(t * 0.9 + 1) * 0.25) * live - this.lean.y) * q
    if (live) { this.wob.v += -this.wob.d * 420 * dt - this.wob.v * 15 * dt; this.wob.d += this.wob.v * dt } else this.wob = { v: 0, d: 0 }
    const p = this.pose, hum = this.alone >= 0 ? live : 0
    p.yaw = this.lean.x * 0.3 + ease(this.spin) * TAU * live; p.nod = -this.lean.y * 0.2; p.roll = Math.sin(t * 1.1) * 0.018 * live + hum * Math.sin(t * 74) * 0.006
    p.x = HANG.x + Math.sin(t * 1.1) * 1.6 * live + hum * Math.sin(t * 81) * 0.5; p.y = lerp(-110, HANG.y, this.hang) - Math.sin(this.spin * Math.PI) * 5 * live
    p.size = 1 + this.wob.d * 0.9 + this.all * 0.05
    for (const g of this.gone) g.t += dt; this.gone = this.gone.filter(g => g.t < 0.36)
    for (const c of this.cracks) c.t += dt; this.cracks = this.cracks.filter(c => c.t < 0.3)
    for (const x of this.pairs) x.t += dt; this.pairs = this.pairs.filter(x => x.t < 0.95)
    for (const c of this.couples) { c.t += dt; if (c.gone) c.gone += dt } this.couples = this.couples.filter(c => c.gone < 0.9)
  }

  // ---------- painting ----------

  private paintArt(s: number): Art {
    const sheet = (w: number, h: number, go: (c: Ctx) => void) => { const cv = this.o.make!(Math.ceil(w * s), Math.ceil(h * s)), c = cv.getContext('2d')!; c.scale(s, s); go(c); return cv }
    return {
      s, cards: new Map(),
      sky: sheet(W + 48, TABLE + 40, c => { c.translate(24, 12); paintSky(c, this.dark, W, TABLE) }),
      hills: [false, true].map(near => sheet(W + 80, 90, c => { c.translate(40, 80 - TABLE); paintHill(c, near, this.dark, W, TABLE) })),
      meadow: sheet(W, this.H - TABLE + 10, c => { c.translate(0, 10 - TABLE); paintMeadow(c, this.dark, W, this.H, TABLE) }),
      branch: sheet(W + 48, 96, c => { c.translate(24, 18); paintBranch(c, this.dark) }),
      small: HUE.map((_, i) => sheet(24, 24, c => { c.translate(12, 13); c.scale(0.52, 0.52); drawBug(c, i, { t: i, ly: 0.7 }) })),
      glow: [...HUE.map(h => h.face), [255, 246, 214] as const].map(h => sheet(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32), q = (o: number) => `rgba(${h[0]},${h[1]},${h[2]},${o})`; g.addColorStop(0, q(0.95)); g.addColorStop(0.4, q(0.42)); g.addColorStop(1, q(0)); c.fillStyle = g; c.fillRect(0, 0, 64, 64) })),
    }
  }
  /** A card's picture, painted the first time it is needed. `lying` has its shadow with it. */
  private card(mask: number, spent: boolean, lying = false) {
    const a = this.art!, key = `${mask}${spent}${lying}`, had = a.cards.get(key)
    if (had) return had
    const cv = this.o.make!(Math.ceil(100 * a.s), Math.ceil(100 * a.s)), c = cv.getContext('2d')!
    c.scale(a.s, a.s); c.translate(50, 48); if (lying) drawShade(c, this.k, 3, 11, CARD); drawCard(c, this.k, mask, CARD, spent, this.dark); a.cards.set(key, cv); return cv
  }
  /** Soft light: a colour's, or the lantern's own (6). */
  private halo(c: Ctx, i: number, x: number, y: number, r: number, a: number) { if (a <= 0.01) return; c.globalAlpha = Math.min(1, a); c.drawImage(this.art!.glow[i], x - r, y - r, r * 2, r * 2); c.globalAlpha = 1 }

  draw(c: Ctx, w: number, h: number) {
    const s = w / W, dpr = Math.abs(c.getTransform().a) || 1, { H } = this
    if (!this.art || Math.abs(this.art.s - s * dpr) > 0.01) this.art = this.paintArt(s * dpr)
    this.dirty = false
    const a = this.art, t = this.clock.t, p = this.pose, far = this.lean.x, sh = this.clock.shake
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.scale(s, s)
    c.save(); c.translate(Math.sin(t * 60) * sh * 3, Math.cos(t * 71) * sh * 3)
    c.drawImage(a.sky, -24 - far * 3, -12 - this.lean.y * 2, W + 48, TABLE + 40)
    this.halo(c, 6, p.x, p.y, 150, this.all * 0.6 + this.warm * 0.7)
    if (this.all > 0) { c.save(); c.translate(p.x, p.y); c.rotate(t * 0.6); c.fillStyle = `rgba(255,255,255,${0.5 * this.all})`; for (let i = 0; i < 10; i++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(-6, 0); c.lineTo(-24, -230); c.lineTo(24, -230); c.lineTo(6, 0); c.fill() } c.restore() }
    a.hills.forEach((v, i) => c.drawImage(v, -40 - far * (i ? 12 : 7), TABLE - 80 - this.lean.y * (i ? 3 : 2), W + 80, 90))
    c.drawImage(a.meadow, 0, TABLE - 10, W, H - TABLE + 10)
    // Evening: the last group is lit from the lantern.
    if (this.dim > 0.01) { c.fillStyle = `rgba(38,14,34,${(this.dark ? 0.3 : 0.5) * this.dim})`; c.fillRect(-6, -6, W + 12, H + 12); c.save(); c.globalAlpha = (this.finale >= 0 ? 0.32 : 0.2) * this.dim; c.fillStyle = '#ffeebb'; c.beginPath(); c.moveTo(p.x - 34, p.y + 40); c.lineTo(p.x + 34, p.y + 40); c.lineTo(W - 6, H); c.lineTo(6, H); c.fill(); c.restore() }
    this.drawMotes(c)
    c.drawImage(a.branch, -24 + far * 4, -18, W + 48, 96); this.drawCouples(c)
    // Clear: light runs out over the meadow, under the cards.
    if (this.wave < 1 && !this.calm) { const k = out(this.wave); c.save(); c.beginPath(); c.rect(0, TABLE, W, H - TABLE); c.clip(); c.globalAlpha = 1 - this.wave; c.strokeStyle = '#fff'; c.lineWidth = 34 * (1 - this.wave) + 3; c.beginPath(); c.ellipse(p.x, TABLE + 14, 40 + 260 * k, 16 + 260 * k, 0, 0, TAU); c.stroke(); c.restore() }
    // Its shadow, and the colours it spills on the grass, each at its own place.
    ball(c, p.x, TABLE + 9, 48, 6, 'rgba(50,15,45,0.22)')
    this.glow.forEach((g, i) => { const [x, y] = middle(this.k, i, 62); this.halo(c, i, p.x + x, TABLE + 14 + y * 0.12, 36, g * 0.5) })
    this.drawGone(c)
    const dancers = this.dancers()
    for (const d of dancers) if (d.z < 0) this.drawDancer(c, d)
    this.drawHanging(c)
    // Everything that flies goes under the cards, so nothing ever covers one that is still being read.
    for (const b of this.flights) this.drawFlight(c, b)
    this.bits.draw(c, eye)
    for (const x of this.pairs) this.drawPair(c, x)
    for (const d of dancers) if (d.z >= 0) this.drawDancer(c, d)
    // The jolt of a group shakes the meadow and never the cards: somebody is reading them.
    c.restore()
    this.slots.forEach((_, i) => this.drawSlot(c, i))
    c.restore()
    this.bits.drawWords(c, { cos: 1, p: (x, y, z = 0) => ({ x: x * PX * s, y: (y - z) * PX * s, f: PX * s }) }, w, h)
  }

  private drawSlot(c: Ctx, i: number) {
    const s = this.slots[i]
    if (s.card === null || s.drop <= 0) return
    const { x, y } = DotsShow.at(this.n, i), up = 1 - (s.drop < 1 ? back(s.drop) : 1), fade = Math.min(1, s.drop * 4), size = 1 + up * 0.35
    c.save(); c.globalAlpha = fade * 0.3; if (up) drawShade(c, this.k, x + 3 + up * 10, y + 11 + up * 14, CARD, 1); c.globalAlpha = fade * (this.hint.out === i ? 0.32 : 1)
    c.translate(x, y - up * 60); c.scale(size, size)
    c.drawImage(this.card(s.card, false, !up), -50, -48, 100, 100)
    if (s.spent > 0) { c.globalAlpha *= s.spent; c.drawImage(this.card(s.card, true), -50, -48, 100, 100); this.edge(c) }
    else if (this.hint.glow === i) { c.globalAlpha = this.calm ? 1 : 0.55 + 0.45 * Math.sin(this.clock.t * 6); this.edge(c) }
    c.restore()
  }
  private edge(c: Ctx) { c.beginPath(); for (let j = 0; j < this.k; j++) { const [x, y] = corner(this.k, j, CARD * 1.16); c[j ? 'lineTo' : 'moveTo'](x, y) } c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#ffc83d'; c.lineWidth = 4.5; c.stroke() }
  private drawGone(c: Ctx) {
    for (const g of this.gone) {
      const k = clamp(g.t / 0.36, 0, 1), q = k * k
      c.save(); c.globalAlpha = 1 - q; c.translate(g.x + (HANG.x - g.x) * q * 0.25, g.y + q * 26); c.rotate(g.a * q); c.scale((1 - q * 0.72), (1 - q * 0.72) * Math.cos(q * 1.35)); c.drawImage(this.card(g.card, true), -50, -48, 100, 100); c.restore()
    }
  }
  /** Specks of pollen in the evening light, the near ones bigger and quicker. */
  private drawMotes(c: Ctx) {
    if (this.calm) return
    const t = this.clock.t
    for (let i = 0; i < 12; i++) { const z = 0.5 + ((i * 7) % 5) / 5, x = (((i * 97 + t * 5 * z) % 400) + 400) % 400 - 20 - this.lean.x * 16 * z, y = 46 + ((i * 53) % 136) + Math.sin(t * 0.8 + i) * 6; ball(c, x, y, 1.5 * z, 1.5 * z, `rgba(255,250,220,${0.35 + 0.3 * Math.sin(t * 1.7 + i * 2)})`) }
  }

  private path(b: Flight, k: number) {
    const g = this.room(b.c), f = b.from, u = b.down ? 1 - k : k, mx = (f.x + g.x) / 2 + b.side + (f.x - W / 2) * 0.28, my = (f.y + g.y) / 2 + 12, i = 1 - u
    return { x: i * i * f.x + 2 * i * u * mx + u * u * g.x, y: i * i * f.y + 2 * i * u * my + u * u * g.y }
  }
  private drawFlight(c: Ctx, b: Flight) {
    const k = b.down ? b.k : ease(b.k) * 0.6 + b.k * 0.4, n = 9, at = this.path(b, k)
    c.lineCap = 'round'
    for (const [col, w] of [[HUE[b.c].hex, 10], ['#ffffff', 4.4]] as const) for (let i = 1; i <= n; i++) { const A = this.path(b, Math.max(0, k - ((n - i + 1) / n) * 0.62)), B = this.path(b, Math.max(0, k - ((n - i) / n) * 0.62)); c.strokeStyle = col; c.lineWidth = w * (0.2 + 0.8 * (i / n)); c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke() }
    this.halo(c, b.c, at.x, at.y, 24, 0.9)
    c.save(); c.translate(at.x, at.y); drawBug(c, b.c, { t: this.clock.t, fly: 1, mood: 'fly', ly: b.down ? 1 : -1 }); c.restore()
  }

  private drawHanging(c: Ctx) {
    const { pose: p, k } = this, t = this.clock.t, top = p.p([0, -R, 0]), front = Math.cos(p.yaw) * Math.cos(p.nod) > 0.12
    this.glow.forEach((g, i) => { const [x, y] = middle(k, i, R * 0.86), q = p.p([x, y, 0]), one = this.alone === i ? 0.25 + 0.2 * Math.sin(t * 9) : 0; this.halo(c, i, q.x, q.y, 46 + one * 26, g * (0.8 + one)) })
    line(c, 3.4, '#8a5a34', () => { c.moveTo(180, 30); c.lineTo(top.x, top.y - 6) }); ball(c, top.x, top.y - 3, 7, 7, '#c98a3c'); ball(c, top.x, top.y - 3, 3.4, 3.4, this.dark ? '#8a4f5e' : '#ffe3b4')
    drawLantern(c, this.solid, p, this.dark, { lit: this.glow, flash: this.flash, all: this.all, warm: this.warm * (this.calm ? 0.9 : 0.85 + 0.15 * Math.sin(t * 5)) })
    this.drawFrame(c, front)
    if (front) for (let i = 0; i < k; i++) { const [x, y] = middle(k, i, R * seat(k)); p.on(c, x, y, R * 0.24, () => { if (this.lit[i] && this.glow[i] > 0.05) this.drawGuest(c, i, this.glow[i]); else this.sign(c, i) }) }
    for (const q of this.cracks) this.drawCrack(c, q)
    if (this.alone >= 0) this.drawHum(c)
    // It twinkles by itself now and then.
    if (!this.calm) for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i * 0.37) % 1; if (q < 0.16) { const [x, y] = corner(k, (Math.floor(t * 0.45 + i * 0.37) * 5 + i * 2) % k, R * 0.95), u = p.p([x, y, R * 0.3]), z = Math.sin((q / 0.16) * Math.PI) * 9; c.save(); c.translate(u.x, u.y); c.rotate(q * 5); c.fillStyle = '#fff'; c.beginPath(); for (let j = 0; j < 8; j++) { const e = j % 2 ? z * 0.2 : z; c[j ? 'lineTo' : 'moveTo'](Math.cos(j * 0.785) * e, Math.sin(j * 0.785) * e) } c.fill(); c.restore() } }
  }
  /** Whose room it is while nobody is in: their shape, faintly, on the glass. */
  private sign(c: Ctx, i: number) { c.globalAlpha = 0.3; mark(c, i, 7.8, 'rgba(0,0,0,0)', this.dark ? '#5a3a5e' : '#8a5f8c', 1.6); c.globalAlpha = 1 }
  /** The metal: a bar between every two rooms and a rim round them all. */
  private drawFrame(c: Ctx, front: boolean) {
    const p = this.pose, z = (front ? 1 : -1) * R * 0.24, O = p.p([0, 0, z]), v = Array.from({ length: this.k }, (_, i) => { const [x, y] = corner(this.k, i, R * 0.97); return p.p([x, y, z]) })
    for (const [w, col, dy] of [[7, '#8a4f1e', 1.2], [5, '#d9963c', 0], [1.6, '#ffe2a4', -1.2]] as const) line(c, w, col, () => { v.forEach((q, i) => { const n = v[(i + 1) % v.length]; c.moveTo(O.x, O.y + dy); c.lineTo(q.x, q.y + dy); c.lineTo(n.x, n.y + dy) }) })
    ball(c, O.x, O.y, 6, 6, '#8a4f1e'); ball(c, O.x, O.y - 1, 4.4, 4.4, '#ffd98a')
  }
  private drawGuest(c: Ctx, i: number, g: number) {
    const t = this.calm ? 0 : this.clock.t, one = this.alone === i, size = (this.k > 5 ? 1.02 : this.k > 4 ? 1.16 : 1.3) * lerp(0.6, 1, g), hop = this.calm ? 0 : one ? Math.sin(t * 7) * 1.2 : Math.max(0, Math.sin(t * 2.4 + i * 1.9)) * 1.6
    // Eyes go to whoever has just left, to the finger, or about: never to a card.
    const gone = this.bye > 0 ? this.pairs.at(-1) : undefined, me = this.room(i), to = gone ? { x: Math.sign(gone.x - me.x) || 1, y: -0.6 } : one ? { x: Math.sin(t * 2.2), y: -0.3 } : { x: Math.sin(t * 0.8 + i * 2.1), y: Math.sin(t * 0.6 + i) * 0.6 }
    c.translate(0, -hop); c.scale(size, size); drawBug(c, i, { t, mood: one ? 'alone' : gone ? 'wave' : 'sit', lx: to.x, ly: to.y, shut: !this.calm && (t * 0.41 + i * 0.29) % 1 < 0.035 })
  }
  private drawPair(c: Ctx, x: Pair) {
    const k = x.t / 0.95, q = Math.max(0, (k - 0.12) / 0.88), e = q * q, t = this.clock.t
    // Straight out of their own room and round the lantern, never through another colour's.
    const [ax, ay] = middle(this.k, x.c, 1), side = Math.abs(ax) < 0.2 ? 1 : Math.sign(ax), o = out(Math.min(1, q * 2.4)) * 58, low = ay > 0.2, cx = x.x + (low ? side * 1.25 : ax) * o + Math.sin(q * 7) * 8 * q, cy = x.y + (low ? 0.2 : ay) * o - e * (x.y + 70) + Math.sin(k * 9) * 2, s = lerp(0.95, 0.72, q)
    this.halo(c, x.c, cx, cy, 40, 0.8 * (1 - q)); c.save(); c.translate(cx, cy)
    for (const d of [-1, 1]) { c.save(); c.translate(d * lerp(8, 13, Math.min(1, k * 5)), Math.sin(t * 9 + d) * 1.2); c.scale(s, s); drawBug(c, x.c, { t: t + d, fly: 1, mood: 'love' }); c.restore() }
    if (k < 0.75) { c.translate(0, -24 - k * 12); mark(c, 0, 5 * Math.min(1, k * 8), '#ff6b8b', '#fff', 2) }
    c.restore()
  }
  /** The couples who got out in this row of groups, on the branch. They hop when another group makes it. */
  private drawCouples(c: Ctx) {
    this.couples.forEach((o, i) => {
      const k = this.calm ? 1 : out(clamp((o.t - 0.5) / 0.4, 0, 1)), x = PERCH[i % PERCH.length] + this.lean.x * 4, y = lerp(-30, Math.abs(x - 150) > 120 ? 10.5 : 15.5, k) - o.gone * 90
      if (k <= 0) return
      for (const d of [-1, 1]) {
        const hop = this.calm ? 0 : Math.max(0, Math.sin(this.clock.t * (this.cheer > 0 ? 14 : 3) + i * 1.3 + d)) * -(1.4 + this.cheer * 5)
        if (k >= 1 && !o.gone) { c.drawImage(this.art!.small[o.c], x + d * 7 - 12, y + hop - 13, 24, 24); continue }
        c.save(); c.translate(x + d * 7, y + hop); c.scale(0.52, 0.52); drawBug(c, o.c, { t: this.clock.t + i, fly: 1, mood: 'sit', lx: Math.sin(this.clock.t * 0.7 + i), ly: 0.7 }); c.restore()
      }
    })
  }
  /** Who dances at the end, and where: a ring that goes behind the lantern, or a heart on the meadow. */
  private dancers() {
    if (this.finale < 0) return []
    const f = this.calm ? 9 : this.finale, y0 = HANG.y - 4
    return Array.from({ length: DANCERS }, (_, i) => {
      const k = out(clamp((f - 0.1 - i * 0.025) / 0.6, 0, 1)), a = (i / DANCERS) * TAU + (this.calm ? 0 : f * (this.big ? 0.9 : 1.9)), h = this.big
      const [hx, hy] = h ? HEART(a / TAU) : [0, 0], x = h ? 8.4 * hx : Math.cos(a) * 128, y = h ? this.H - 144 - y0 + 7.2 * hy : Math.sin(a) * 26 + 14, z = h ? 1 : Math.sin(a)
      return { c: i % this.k, x: HANG.x + x * k, y: lerp(-40, y0 + y + (this.calm ? 0 : Math.sin(f * 7 + i) * 2), k), z, s: 0.62 + 0.2 * z, i }
    })
  }
  private drawDancer(c: Ctx, d: { c: number; x: number; y: number; s: number; i: number }) {
    this.halo(c, d.c, d.x, d.y, 24 * d.s * 1.6, 0.55)
    c.save(); c.translate(d.x, d.y); c.scale(d.s, d.s); drawBug(c, d.c, { t: this.clock.t + d.i, fly: 1, mood: d.i % 3 ? 'love' : 'wave' }); c.restore()
  }
  /** Splinters of light shoot out of the room, longest towards the rim, so they stay out of the others. */
  private drawCrack(c: Ctx, q: { c: number; t: number; a: number }) {
    const p = this.room(q.c), k = q.t / 0.3, a = -Math.PI / 2 + (TAU * (q.c + 0.5)) / this.k + this.pose.roll
    c.save(); c.translate(p.x, p.y); c.globalAlpha = 1 - k * k
    for (let i = -3; i <= 3; i++) { const b = a + i * 0.36, long = (44 - Math.abs(i) * 8) * out(k), from = long * k * 0.8; line(c, (4.4 - Math.abs(i) * 0.6) * (1 - k) + 0.6, i % 2 ? HUE[q.c].hex : '#fff', () => { c.moveTo(Math.cos(b) * from, Math.sin(b) * from); c.lineTo(Math.cos(b) * long, Math.sin(b) * long) }) }
    c.rotate(q.a); star(c, 20 * (1 - k), HUE[q.c].hex); star(c, 15 * (1 - k), '#fff'); c.restore()
  }
  /** One left: rings of sound go out from it. */
  private drawHum(c: Ctx) {
    const p = this.room(this.alone), t = this.clock.t, h = HUE[this.alone]
    if (this.calm) { c.strokeStyle = h.dark; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 21, 0, TAU); c.stroke(); return }
    for (let i = 0; i < 3; i++) { const k = (t * 1.1 + i / 3) % 1; c.globalAlpha = (1 - k) * 0.75; c.strokeStyle = i % 2 ? '#fff' : h.hex; c.lineWidth = 2.6 * (1 - k) + 0.6; c.beginPath(); c.arc(p.x, p.y, 17 + k * 42, 0, TAU); c.stroke() } c.globalAlpha = 1
  }
}
