import { ball, line, star, type Ctx, type Mood } from '../components/chaserArt'
import { Bits } from '../components/show/bits'
import { Cam } from '../components/show/camera'
import { clamp, Clock, ease, lerp, out } from '../components/show/clock'
import { bestPlay, layCard, lineState, type Best, type Hand, type Op, type PerkId, type Placed, type Refusal } from '../lib/deckrun'
import { seeded } from '../lib/rng'
import { scoreParts, type Part } from './deckrun-score'
import { bell, CARD, cardShadow, chip, drawDealer, drawHat, drawNum, drawOp, groove, numCoat, OP_COAT, pill, room, sign, strip, table, text, TOKEN, wall, type Alive, type Place } from './deckrun-art'

/**
 * Lab: Deck Run on a card table, three ways on one engine. The rules
 * (src/lib/deckrun.ts) answer every tap first and this only stages the answer,
 * so `line` is always right already and nobody ever waits for a card.
 */
export type Look = 'dealer' | 'folk' | 'tower'
export type Tell =
  | { k: 'flick'; i: number } | { k: 'lay'; kind: 'num' | 'op' } | { k: 'land'; kind: 'num' | 'op'; i: number } | { k: 'order'; wants: 'num' | 'op' } | { k: 'no'; why: 'below' | 'split' } | { k: 'back' } | { k: 'exact' }
  | { k: 'bank' } | { k: 'score'; i: number; points: number; perks: PerkId[] } | { k: 'bonus' } | { k: 'par' } | { k: 'bell' } | { k: 'hat' } | { k: 'short'; by: number } | { k: 'slide' } | { k: 'turn'; i: number } | { k: 'pass' } | { k: 'done' } | { k: 'yawn' }

export interface Options {
  hand: Hand; perks: ReadonlySet<PerkId>; look: Look
  /** Living cards in a look that hasn't got them by itself. */
  faces?: boolean
  quick?: boolean; calm?: boolean; dark?: boolean
  tell?: (e: Tell) => void
  make?: (w: number, h: number) => HTMLCanvasElement
}

interface Flight { from: Place; t: number; dur: number; high: number; spins: number; flips: number; to?: Place; land?: () => void }
interface Piece {
  id: string; kind: 'num' | 'op'; i: number; face: number; op: Op; v?: number
  at: 'deck' | 'hand' | 'line' | 'gone' | 'miss'; slot: number
  p: Place; fl: Flight | null
  /** Squash, a hop off the table, a shake of the head: each with its speed or the time it has left. */
  sq: number; sv: number; j: number; jv: number; no: number; lit: number
  /** What it scored, and the perks that fired on it. */
  got: { s: string; t: number } | null; seals: { s: string; t: number }[]
  blink: number; look: number; face2: { m: Alive['mood']; t: number } | null
}

const N = 8, TILT = 0.92, LINE_Y = 4.05, RAIL_Y = 6.3, HAND_Y = 8.35, OPS_Y = 10.4, RAIL = 0.32, SMALL = 0.86
const PI_AT = { x: 4, y: 0.55 }, SPOT = { x: 6.75, y: 2.05 }, SIGN = { x: 1.25, y: 1.75 }, BOARD = { x: 6.75, y: 1.75 }, CHIPS_Y = 10.45, BELL = 5.6
/** How tall the canvas is for its width. */
export const showHeight = (w: number) => Math.round(w * 1.2)
/** `up` leans the camera back to look up at the bell, and `low` makes room for Pi's line in front of you. */
const camera = (w: number, h: number, up = 0, low = 0) => {
  const cam = new Cam(N, TILT + up * 0.34, 2.2)
  cam.fit(w, h, up > 0 ? [[lerp(-0.15, 0.2, up), HAND_Y, 0], [lerp(8.15, 7.8, up), HAND_Y, 0], [4, lerp(0.6, SPOT.y, up), lerp(3.55, BELL + 4.15, up)], [4, lerp(10.55, lerp(6.9, 13.2, low), up), 0]] : [[-0.15, HAND_Y, 0], [8.15, HAND_Y, 0], [4, 0.6, 3.55], [4, 10.55, 0]])
  return cam
}
const PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b']
const wide = (kind: 'num' | 'op') => (kind === 'num' ? CARD.w : TOKEN * 2) * SMALL
const tall = (kind: 'num' | 'op') => (kind === 'num' ? CARD.h : TOKEN * 2)

export class DeckShow {
  o: Options
  /** The truth: the cards laid, and where the round is. */
  line: Placed[] = []
  state: 'play' | 'score' | 'done' = 'play'
  readonly par: Best
  turned = false
  points = 0
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(5)
  private pieces: Piece[]
  private miss: Piece[] = []
  private cam: Cam
  private W = 1
  private H = 1
  private up = 0
  private upTo = 0
  private low = 0
  /** The beats of the count still to come, so a tap can play them all at once. */
  private beats: ((quick: boolean) => void)[] = []
  private shown = 0
  private bump = 0
  private towers: { h: number; col: string; side: string }[] = []
  private chips: { x: number; y: number; z: number; t: number; dur: number; col: string; side: string; to: number }[] = []
  private glow = 0
  private ring = { a: 0, v: 0, on: false }
  private hat: { on: boolean; x: number; z: number; vx: number; vz: number; a: number } | null = null
  private pi = { x: PI_AT.x, y: PI_AT.y, z: 0, zv: 0, dip: 0, dv: 0, mood: null as Mood | null, hold: 0, blink: 2, look: 0, lookY: 0.5, up: 0, swing: 0, hop: null as null | { t: number; from: number } }
  private quiet = 0
  private toss = -1
  private awake = 1
  private bg: { key: string; cv: HTMLCanvasElement } | null = null
  private dance = false

  constructor(o: Options) {
    this.o = o; this.par = bestPlay(o.hand, o.perks)!; this.bits = new Bits(this.dice); this.cam = camera(100, 120)
    this.pieces = [...o.hand.nums.map((f, i) => this.piece('num', i, f, '+')), ...o.hand.ops.map((op, i) => this.piece('op', i, 0, op))]
    this.setLook(!!o.dark, !!o.calm)
    if (o.quick || o.calm) for (const q of this.pieces) { q.at = 'hand'; q.p = this.goal(q) } else this.deal()
  }

  // ---------- small helpers ----------

  private piece(kind: 'num' | 'op', i: number, face: number, op: Op): Piece {
    return { id: `${kind[0]}${i}`, kind, i, face, op, at: 'deck', slot: 0, p: { x: PI_AT.x, y: 1.1, z: 0.6, lean: 0, spin: 0, flip: Math.PI, s: 0.8, sq: 0 }, fl: null, sq: 0, sv: 0, j: 0, jv: 0, no: 0, lit: 0, got: null, seals: [], blink: 1 + this.dice() * 3, look: this.dice() * 6, face2: null }
  }
  private get alive() { return this.o.look === 'folk' || !!this.o.faces }
  private get tower() { return this.o.look === 'tower' }
  get st() { return lineState(this.o.hand, this.line, this.o.perks) }
  get resting() { return !!this.o.calm && this.awake <= 0 }
  get busy() { return this.clock.busy || this.pieces.some(q => q.fl) || this.miss.some(q => q.fl) }
  private tell(e: Tell) { this.awake = 2; this.o.tell?.(e) }
  private face(m: Mood, s: number) { this.pi.mood = m; this.pi.hold = s; this.toss = -1; this.quiet = 0 }
  private find(kind: 'num' | 'op', i: number) { return this.pieces.find(q => q.kind === kind && q.i === i)! }
  private laid() { return this.line.map(c => this.find(c.kind, c.i)) }
  private feel(q: Piece, m: Alive['mood'], t: number) { q.face2 = { m, t } }

  /** Where the pieces of a row stand, side by side round the middle. */
  private row(kinds: readonly ('num' | 'op')[], size = 1) {
    const gap = 0.1, total = kinds.reduce((a, k) => a + wide(k) + gap, -gap), xs: number[] = []
    let x = 4 - total / 2
    for (const k of kinds) { xs.push(x + wide(k) / 2); x += wide(k) + gap }
    return xs.map(v => 4 + (v - 4) * size)
  }
  /** Where Pi's line lies: nearer in Tower, where the camera looks up and squeezes the table. */
  private get missY() { return this.tower ? 11.7 : HAND_Y + 0.1 }
  private goal(q: Piece): Place {
    const base: Place = { x: 4, y: 0, z: 0, lean: 0.68, spin: 0, flip: 0, s: 1, sq: 0 }, foot = this.alive ? 0.14 : 0
    if (q.at === 'hand') return q.kind === 'num' ? { ...base, x: 4 + (q.i - 2) * 1.5, y: HAND_Y + Math.abs(q.i - 2) * 0.05, z: RAIL + foot, spin: (q.i - 2) * 0.025 } : { ...base, x: 4 + (q.i - 1) * 1.6, y: OPS_Y, z: RAIL + foot }
    if (q.at === 'line') {
      const x = this.row(this.line.map(c => c.kind))[q.slot] ?? 4, hum = this.state === 'play' && this.st.exact && !this.o.calm
      return { ...base, x, y: LINE_Y + (q.kind === 'num' ? 0.45 : 0.25), z: foot + (this.st.exact && this.state !== 'done' ? 0.16 : 0) + (hum ? Math.sin(this.clock.t * 9 - q.slot * 0.7) * 0.045 : 0), lean: 0.62, s: SMALL }
    }
    if (q.at === 'miss') { const size = this.miss.length > 5 ? 0.86 : 1, x = this.row(this.miss.map(m => m.kind), size)[q.slot] ?? 4; return { ...base, x, y: this.missY, z: RAIL + foot, flip: this.turned ? 0 : Math.PI, s: SMALL * size } }
    if (q.at === 'gone') return { ...base, x: q.p.x, y: 12.6, z: 0, s: 0.9 }
    return { ...base, x: PI_AT.x, y: 1.1, z: 0.6, lean: 0, flip: Math.PI, s: 0.8 }
  }
  private fly(q: Piece, dur: number, high: number, o: Partial<Flight> = {}) { q.fl = { from: { ...q.p }, t: 0, dur: this.o.calm ? 0.09 : dur, high: this.o.calm ? 0 : high, spins: 0, flips: 0, ...(this.o.calm ? { land: o.land, to: o.to } : o) } }

  setLook(dark: boolean, calm: boolean) { this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.awake = 1; this.bg = null }

  // ---------- what the player does ----------

  /** A card is tapped. The rules answer at once. */
  lay(kind: 'num' | 'op', i: number, v?: number): 'ok' | Refusal {
    if (this.state !== 'play') return 'used'
    this.quiet = 0
    const q = this.find(kind, i), next = layCard(this.o.hand, this.line, this.o.perks, { kind, i }, v), was = this.st
    if (next === 'used' || next === 'wild') return next
    if (next === 'order') {
      // It hops on the spot, and the ones that can go next put themselves forward.
      const wants = was.wantsNum ? 'num' : 'op'
      q.no = 0.4; this.feel(q, 'no', 0.7); this.tell({ k: 'order', wants })
      this.pieces.filter(o => o.kind === wants && o.at === 'hand').forEach((o, n) => this.clock.at(0.08 + n * 0.045, () => { if (o.at === 'hand' && !this.o.calm) { o.jv = 3.4; o.lit = 0.8 } }))
      return next
    }
    if (next === 'below' || next === 'split') {
      // Up to the line, no room, and back off the table's edge into your hand.
      const end = this.laid().slice(-1)[0], to: Place = { ...this.goal(q), x: this.goal(end).x + (wide(end.kind) + wide(kind)) / 2 + 0.1, y: LINE_Y + 0.45, z: 0.1, lean: 0.8, s: SMALL }
      this.tell({ k: 'no', why: next }); this.feel(q, 'no', 1); this.face('brave', 0.9)
      if (this.o.calm) { q.no = 0.3; return next }
      this.fly(q, 0.15, 0.7, { to, land: () => { this.laid().slice(-1).forEach(o => { o.jv = 2.2; o.sv += 4 }); this.clock.jolt(0.2); this.bits.spray('star', 6, to.x, to.y, 0.8, 1.6, ['#ff6b6b', '#ffffff'], 0.1, 0.4); this.fly(q, 0.3, 0.55, { spins: 0, land: () => { q.no = 0.35; q.sv += 5; this.tell({ k: 'back' }) } }) } })
      return next
    }
    this.line = next; q.at = 'line'; q.slot = next.length - 1; q.v = v
    this.tell({ k: 'lay', kind })
    const n = next.length - 1, exact = this.st.exact
    this.fly(q, 0.17, this.alive ? 1.5 : 0.9, { spins: this.alive ? 0 : kind === 'op' ? 1 : 0, land: () => {
      q.sv += kind === 'num' ? 9 : 6; this.tell({ k: 'land', kind, i: n }); this.clock.jolt(kind === 'num' ? 0.16 : 0.08); this.feel(q, 'happy', 0.5)
      this.bits.spray('puff', kind === 'num' ? 6 : 4, q.p.x, q.p.y + 0.1, 0.05, 1.3, ['#ffffffa0'], 0.13, 0.35, 0.4)
      for (const o of this.laid()) if (o !== q && Math.abs(o.slot - n) < 3) o.jv += 1.5 / Math.abs(o.slot - n)
      if (exact && this.state === 'play' && this.st.exact) { this.tell({ k: 'exact' }); this.face('happy', 1.4); this.laid().forEach((o, m) => { o.jv += 1.6; o.lit = 1; this.feel(o, 'wow', 0.8 + m * 0.05) }); this.bits.ring(4, LINE_Y + 0.2, 0.05, 3, '#ffc83d', 0.5) }
    } })
    this.pi.look = 0
    return 'ok'
  }

  undo() {
    if (this.state !== 'play' || !this.line.length) return false
    const c = this.line[this.line.length - 1], q = this.find(c.kind, c.i)
    this.line = this.line.slice(0, -1); q.at = 'hand'; q.v = undefined; this.quiet = 0
    this.fly(q, 0.17, 0.5, { land: () => { q.sv += 4 } })
    return true
  }

  /** The line is banked: the cards score one after another. */
  bank() {
    if (this.state !== 'play' || !this.st.exact) return false
    const { faces, ops, points } = this.st, { parts, bonus } = scoreParts(faces, ops, this.o.perks, this.o.hand.ops.length), laid = this.laid(), best = points === this.par.points
    this.state = 'score'; this.points = points; this.tell({ k: 'bank' }); this.face('shock', 9)
    for (const q of this.pieces) if (q.at === 'hand') { q.at = 'gone'; this.fly(q, 0.3 + this.dice() * 0.1, 0.1) }
    if (this.tower) { this.upTo = 1; this.pi.hop = { t: 0, from: this.pi.x } }
    // 0.17 s between the first two and a little less each time.
    const start = this.tower ? 0.3 : 0.14
    let at = start, sum = 0
    const n = parts.length + (bonus ? 1 : 0)
    parts.forEach((p, i) => { sum += p.points; const to = sum, last = i === n - 1; this.beat(at + (last && best ? 0.07 : 0), quick => this.score(laid[i], p, i, to, last && best, quick)); at += Math.max(0.085, 0.17 * 0.86 ** i) })
    if (bonus) this.beat(at + 0.05, quick => this.all(laid, bonus, sum + bonus, best, quick))
    if (this.o.calm) { this.finish(); return true }
    this.clock.at(at + (bonus ? 0.2 : 0.12) + (best ? 0.1 : 0), () => this.close(best))
    return true
  }
  private beat(at: number, go: (quick: boolean) => void) { this.beats.push(go); this.clock.at(at, () => { if (this.beats[0] === go) { this.beats.shift(); go(false) } }) }
  /** A tap or Enter while it counts: everything at once. */
  finish() {
    if (this.state !== 'score') return false
    this.clock.clear(); const left = this.beats; this.beats = []
    for (const go of left) go(true)
    this.close(this.points === this.par.points); return true
  }

  /** One card scores: it jumps, says what it's worth, and throws its chips. */
  private score(q: Piece, p: Part, i: number, to: number, slam: boolean, quick: boolean) {
    const [col, side] = q.kind === 'num' ? numCoat(q.face) : OP_COAT[q.op], calm = !!this.o.calm
    q.got = { s: `+${p.points}`, t: quick || calm ? 1 : 0 }; q.seals = p.perks.map((k, n) => ({ s: k.label, t: quick || calm ? 1 : -n * 0.05 })); q.lit = 1; this.feel(q, 'happy', 9)
    this.shown = to; this.bump = 1; this.towers.push({ h: p.points, col, side })
    if (!quick) this.tell({ k: 'score', i, points: p.points, perks: p.perks.map(k => k.id) })
    if (quick || calm) return
    const big = p.perks.length > 0 || slam
    q.jv = slam ? 7.5 : big ? 6 : 4.6; q.sv -= 5
    if (big) { this.bits.spray('star', slam ? 14 : 7, q.p.x, q.p.y, 1, 2, ['#ffc83d', '#fff2b8', '#ffffff'], 0.12, 0.6); this.clock.jolt(0.2) }
    const m = clamp(Math.round(p.points / 4), 1, 5)
    for (let c = 0; c < m; c++) this.chips.push({ x: q.p.x + (this.dice() - 0.5) * 0.5, y: q.p.y, z: 1.2, t: -c * 0.025, dur: 0.26, col, side, to: to - (p.points * (m - 1 - c)) / m })
  }
  /** All in: the whole line jumps at once. */
  private all(laid: Piece[], bonus: number, to: number, slam: boolean, quick: boolean) {
    this.shown = to; this.bump = 1; this.towers.push({ h: bonus, col: '#fffaf0', side: '#c9b8ff' }); if (!quick) this.tell({ k: 'bonus' })
    if (quick || this.o.calm) return
    for (const q of laid) { q.jv = slam ? 7 : 5.5; q.lit = 1 } this.bits.shout(`ALL IN +${bonus}`, 4, LINE_Y, 1.9, 24, '#ffc83d', 0.9)
    laid.forEach(q => this.chips.push({ x: q.p.x, y: q.p.y, z: 1.2, t: 0, dur: 0.28, col: '#fffaf0', side: '#c9b8ff', to }))
  }

  private close(best: boolean) {
    this.state = 'done'
    if (best) {
      this.tell({ k: 'par' }); this.face('happy', 99); this.pi.up = 1; this.dance = !this.o.calm
      if (this.tower) { this.ring.on = true; this.ring.v = 9; this.tell({ k: 'bell' }) }
      this.clock.freeze(0.07); this.clock.jolt(0.9)
      if (!this.o.calm) { this.hat = { on: true, x: 0, z: 0, vx: this.tower ? -1.1 : 0.9, vz: 8.5, a: 0 }; this.tell({ k: 'hat' }) }
      for (const q of this.laid()) q.jv += 2.5
      this.bits.spray('paper', 40, 4, LINE_Y, 0.6, 3.4, PAPER, 0.15, 1.6); this.bits.spray('star', 14, 4, LINE_Y, 0.8, 2.6, ['#ffc83d', '#ffffff'], 0.14, 0.9)
      this.bits.shout('PAR!', this.tower ? 2.9 : 4, this.tower ? 2 : HAND_Y + 0.2, this.tower ? 4.2 : 1, this.tower ? 44 : 56, '#ffc83d', 1.4)
    } else {
      const by = this.par.points - this.points
      this.tell({ k: 'short', by }); this.face(this.points ? 'sleepy' : 'brave', 1.2)
      if (this.tower && !this.o.calm) { this.pi.zv += 5; this.pi.up = 1; this.clock.at(0.45, () => { this.pi.up = 0 }) }
      this.offer()
    }
    this.tell({ k: 'done' })
  }
  /** Pi slides over the line you missed, face down. */
  private offer() {
    const { par } = this
    par.faces.forEach((f, i) => { if (i) this.miss.push({ ...this.piece('op', 20 + i, 0, par.ops[i - 1]) }); const q = this.piece('num', 20 + i, f, '+'); q.v = par.nums[i]; this.miss.push(q) })
    this.miss.forEach((q, i) => {
      q.at = 'miss'; q.slot = i; q.p = { ...q.p, x: this.pi.x, y: 1.4, z: 0.1 }
      if (this.o.calm) { q.p = this.goal(q); return }
      this.fly(q, 0.5, 0.05); q.fl!.t = -0.25 - i * 0.045
    })
    if (!this.o.calm) this.clock.at(0.25, () => { this.tell({ k: 'slide' }); this.pi.swing = 1; this.face('gotcha', 1.5) })
  }
  /** A tap turns it. */
  turn() {
    if (this.state !== 'done' || !this.miss.length || this.turned) return false
    this.turned = true; const { parts } = scoreParts(this.par.faces, this.par.ops, this.o.perks, this.o.hand.ops.length)
    this.miss.forEach((q, i) => {
      const done = () => { q.got = { s: `+${parts[i].points}`, t: 0 }; q.sv += 4; this.feel(q, 'happy', 99); this.tell({ k: 'turn', i }) }
      if (this.o.calm) { q.p = this.goal(q); done(); return }
      this.fly(q, 0.26, 0.5, { land: done }); q.fl!.from = { ...q.fl!.from, flip: Math.PI }; q.fl!.t = -i * 0.06
    })
    this.face('happy', 1.5); return true
  }
  /** Give the hand up: Pi takes your cards and shows what was there. */
  pass() {
    if (this.state !== 'play') return false
    this.state = 'score'; this.points = 0; this.tell({ k: 'pass' })
    for (const q of this.pieces) { q.at = 'gone'; this.fly(q, 0.32 + this.dice() * 0.1, 0.1) }
    this.line = []; this.close(false); return true
  }

  // ---------- time ----------

  /** Pi flicks them across the table one by one. A tap on one that is still on its way plays it from where it is. */
  private deal() {
    this.pieces.forEach((q, i) => {
      q.at = 'hand'; const folk = this.alive
      this.fly(q, folk ? 0.5 : 0.42, folk ? 1.6 : 0.12, { spins: folk ? 0 : 1, flips: folk ? 0 : 1, land: () => { q.sv += 5; if (folk) q.jv = 1.5 } }); q.fl!.t = -0.25 - i * 0.065; if (folk) q.fl!.from.flip = 0
      this.clock.at(0.25 + i * 0.065, () => { this.pi.swing = i % 2 ? 1 : 0.7; this.pi.dv += 1.2; this.tell({ k: 'flick', i }) })
    })
    this.face('gotcha', 1)
  }

  update(dt: number) {
    const d = this.clock.tick(dt), calm = !!this.o.calm
    for (let left = d; left > 0; left -= 1 / 120) this.step(Math.min(left, 1 / 120))
    this.bits.update(d)
    const p = this.pi, rest = this.state === 'play' && !this.busy
    p.blink -= dt; if (p.blink < -0.12) p.blink = 1.6 + this.dice() * 2.8
    if (p.mood && (p.hold -= dt) <= 0) p.mood = null
    this.quiet = rest ? this.quiet + dt : 0
    // While you think Pi flips a chip, looks about, and yawns if it takes ages.
    if (rest && !calm) {
      if (this.toss < 0 && this.quiet > 2.2 && this.dice() < dt * 0.6) this.toss = 0
      if (this.quiet > 14 && !p.mood && this.dice() < dt * 0.25) { this.face('sleepy', 1.8); this.tell({ k: 'yawn' }) }
      if (this.alive && this.dice() < dt * 0.5) { const l = this.pieces.filter(q => q.at === 'hand' && !q.fl), q = l[Math.floor(this.dice() * l.length)]; if (q) { q.jv = 1.6; this.feel(q, 'happy', 0.5) } }
    }
    if (this.toss >= 0 && (this.toss += dt / 0.7) >= 1) this.toss = this.dice() < 0.5 && rest ? 0 : -1
    for (const q of [...this.pieces, ...this.miss]) { q.blink -= dt; if (q.blink < -0.12) { q.blink = 1.2 + this.dice() * 3.5; q.look = this.dice() * 6 } if (q.face2 && (q.face2.t -= dt) <= 0) q.face2 = null }
    this.awake = this.busy || !calm ? 1.7 : this.awake - dt
  }

  private step(d: number) {
    const calm = !!this.o.calm, soft = calm ? 1 : 1 - Math.exp(-d * 20)
    for (const q of [...this.pieces, ...this.miss]) {
      const g = this.goal(q), f = q.fl
      if (f) {
        f.t += d; const k = clamp(f.t / f.dur, 0, 1), to = f.to ?? g, e = f.spins || f.flips ? out(k) : k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2
        if (f.t >= 0) {
          q.p = { x: lerp(f.from.x, to.x, e), y: lerp(f.from.y, to.y, e), z: lerp(f.from.z, to.z, e) + f.high * 4 * k * (1 - k), lean: lerp(f.from.lean, to.lean, f.spins || f.flips ? ease(clamp((k - 0.45) / 0.55, 0, 1)) : e), spin: lerp(f.from.spin, to.spin, e) + f.spins * Math.PI * 2 * (e - 1), flip: lerp(f.from.flip, to.flip, f.flips ? ease(clamp((k - 0.4) / 0.6, 0, 1)) : e), s: lerp(f.from.s, to.s, e), sq: 0 }
          if (k >= 1) { q.fl = null; q.p.spin = to.spin; f.land?.() }
        }
      } else { const p = q.p; p.x += (g.x - p.x) * soft; p.y += (g.y - p.y) * soft; p.z += (g.z - p.z) * soft; p.lean += (g.lean - p.lean) * soft; p.spin += (g.spin - p.spin) * soft; p.flip += (g.flip - p.flip) * soft; p.s += (g.s - p.s) * soft }
      q.sv += (-q.sq * 420 - q.sv * 17) * d; q.sq = calm ? 0 : clamp(q.sq + q.sv * d, -0.25, 0.4)
      if (q.j > 0 || q.jv > 0) { q.jv -= 26 * d; q.j += q.jv * d; if (q.j <= 0) { q.sv += Math.min(8, -q.jv * 1.3); q.j = 0; q.jv = 0 } }
      if (calm) { q.j = 0; q.jv = 0 }
      q.no = Math.max(0, q.no - d); q.lit = Math.max(0, q.lit - d * (calm ? 9 : 2.6)); if (q.got) q.got.t = Math.min(1, q.got.t + d / 0.16); for (const s of q.seals) s.t = Math.min(1, s.t + d / 0.13)
    }
    // The line dances at par, one hop after another.
    if (this.dance) { const l = this.laid(), b = Math.floor(this.clock.t * 8) % (l.length + 3); const q = l[b]; if (q && q.j === 0 && q.jv === 0 && !q.fl) q.jv = 3 }
    for (const c of this.chips) { c.t += d; if (c.t >= c.dur) this.bump = Math.max(this.bump, 0.5) } this.chips = this.chips.filter(c => c.t < c.dur)
    this.bump = Math.max(0, this.bump - d * 6); this.glow += ((this.st.exact && this.state !== 'done' ? 1 : 0) - this.glow) * (calm ? 1 : 1 - Math.exp(-d * 10))
    this.up += (this.upTo - this.up) * (calm ? 1 : 1 - Math.exp(-d * 9)); if (this.upTo === 1 && this.up > 0.999) this.up = 1
    this.low += ((this.miss.length ? 1 : 0) - this.low) * (calm ? 1 : 1 - Math.exp(-d * 9))
    this.ring.v += (-this.ring.a * 130 - this.ring.v * 2.2) * d; this.ring.a = calm ? 0 : this.ring.a + this.ring.v * d
    const p = this.pi, h = p.hop, on = this.tower && this.state !== 'play', floor = on ? this.high : 0
    if (h) { h.t += d / 0.26; const k = Math.min(1, h.t); p.x = lerp(h.from, SPOT.x, k); p.y = lerp(PI_AT.y, SPOT.y, k); p.z = calm ? floor : lerp(0, floor, k) + 4 * k * (1 - k) * 1.2; if (k >= 1) { p.hop = null; p.dv += 4 } }
    else if (p.z > floor || p.zv > 0) { p.zv -= 24 * d; p.z += p.zv * d; if (p.z <= floor) { p.z = floor; p.zv = 0; p.dv += 3 } } else { if (floor > p.z + 0.02) p.dv += 0.4; p.z = calm ? floor : lerp(p.z, floor, 1 - Math.exp(-d * 26)) }
    p.dv += (-p.dip * 190 - p.dv * 13) * d; p.dip = calm ? 0 : clamp(p.dip + p.dv * d, -0.4, 0.6); p.swing *= Math.exp(-d * 9)
    const look = calm ? 0 : Math.sin(this.clock.t * 0.6) * 0.6; p.look += (look - p.look) * (1 - Math.exp(-d * 6))
    if (this.hat) { const q = this.hat; q.x += q.vx * d; q.z += q.vz * d; q.vz -= 13 * d; q.a += q.vx * 6 * d; if (q.z < 0 && q.vz < 0) { q.z = 0; q.vz = 0; q.vx = 0; q.a = 0; this.hat = null } }
  }
  /** How tall the tower is: the bell hangs at par. */
  private get high() { return (this.shown / this.par.points) * BELL }

  // ---------- where things are ----------

  /** Where a card in the hand is, in percent of the canvas, for the button over it. */
  spot(kind: 'num' | 'op', i: number) {
    const w = 1000, h = showHeight(w), cam = camera(w, h), q = this.find(kind, i), g = this.goal({ ...q, at: 'hand' }), a = cam.p(g.x, g.y, g.z), up = tall(kind)
    const t = cam.p(g.x, g.y - Math.cos(g.lean) * up, g.z + Math.sin(g.lean) * up), half = ((kind === 'num' ? CARD.w : TOKEN * 2) / 2) * a.f + 0.06 * a.f
    return { left: `${((a.x - half) / w) * 100}%`, top: `${((t.y - 0.1 * a.f) / h) * 100}%`, width: `${((half * 2) / w) * 100}%`, height: `${((a.y - t.y + 0.25 * a.f) / h) * 100}%` }
  }

  // ---------- painting ----------

  private back(c: Ctx, w: number, h: number) {
    const R = room(!!this.o.dark); wall(c, w, h, R)
  }
  private felt(c: Ctx) {
    const R = room(!!this.o.dark), { cam } = this; table(c, cam, R, LINE_Y + 0.05, RAIL_Y); groove(c, cam, R, HAND_Y + 0.02, 0.2, 7.8); groove(c, cam, R, OPS_Y + 0.02, 1.4, 6.6)
  }

  draw(c: Ctx, w: number, h: number) {
    if (w !== this.W || h !== this.H || this.up > 0) { this.W = w; this.H = h; this.cam = camera(w, h, this.up, this.low) }
    const { cam, clock } = this, t = clock.t, calm = !!this.o.calm, K = w / 358
    c.save()
    if (clock.shake > 0) c.translate(Math.sin(t * 71) * clock.shake * 4 * K, Math.cos(t * 83) * clock.shake * 4 * K)
    // The wall never moves, so it is painted once.
    const key = `${w}x${h}${this.o.dark ? 'd' : ''}`, m = c.getTransform(), dpr = Math.max(1, m.a)
    if (this.o.make) { if (this.bg?.key !== key) { const cv = this.o.make(Math.ceil(w * dpr), Math.ceil(h * dpr)), q = cv.getContext('2d')!; q.scale(dpr, dpr); this.back(q, w, h); this.bg = { key, cv } } c.drawImage(this.bg.cv, -6, -6, w + 12, h + 12) } else this.back(c, w, h)
    const onTower = this.tower && this.state !== 'play'
    if (!onTower) this.dealer(c)
    this.felt(c)
    if (this.glow > 0.01) this.lamp(c)
    const dark = !!this.o.dark, play = this.state === 'play'
    this.standing(c, SIGN.x, SIGN.y, 1.02, q => sign(q, 'MAKE', this.o.hand.target, this.glow * 0.8, dark))
    if (!onTower) this.standing(c, BOARD.x, BOARD.y, 1.02, q => sign(q, play ? 'WORTH' : 'POINTS', play ? this.st.points : Math.round(this.shown), play ? 0 : this.bump, dark, this.bump))
    if (onTower) this.pole(c); else this.winnings(c)
    if (onTower) this.dealer(c)
    const all = [...this.pieces, ...this.miss].filter(q => !(q.at === 'gone' && !q.fl) && !(q.fl && q.fl.t < 0 && q.p.y < 2)).map(q => ({ q, p: this.pose(q) })).sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x)
    for (const { q, p } of all) {
      if (p.y < RAIL_Y) { if (p.z < 2.5) cardShadow(c, cam, p, q.kind === 'num' ? CARD.w : TOKEN * 2, tall(q.kind), 0.24) } else { const f = cam.p(p.x, p.y + 0.12, RAIL), up = Math.max(0, p.z - RAIL); c.globalAlpha = 0.22 / (1 + up); ball(c, f.x, f.y, f.f * (q.kind === 'num' ? 0.72 : 0.5) * p.s, f.f * 0.16, '#3a1a08'); c.globalAlpha = 1 }
    }
    const st = this.st, dimmed = (q: Piece) => (this.state === 'play' && q.at === 'hand' && (q.kind === 'num') !== st.wantsNum ? 0.27 : 0)
    for (const { q, p } of all) {
      const mood = q.face2?.m ?? 'ok', alive: Alive | null = this.alive ? { mood, look: { x: Math.sin(q.look) * 0.8, y: q.at === 'line' ? 0.2 : -0.6 + Math.cos(q.look) * 0.4, shut: q.blink < 0 }, t: t + q.i, up: q.fl || q.j > 0.05 || (mood === 'happy' && this.dance) ? 1 : 0, kick: q.fl ? Math.sin(t * 26) : 0 } : null
      if (q.kind === 'num') drawNum(c, cam, p, q.face, { alive, lit: q.lit, dim: dimmed(q), v: q.v }); else drawOp(c, cam, p, q.op, { alive, lit: q.lit, dim: dimmed(q) })
    }
    this.tags(c, all)
    for (const k of this.chips) if (k.t > 0) { const a = ease(k.t / k.dur), z1 = this.tower ? (k.to / this.par.points) * BELL : RAIL + 0.4, q = cam.p(lerp(k.x, this.tower ? SPOT.x : 4 + (k.x - 4) * 0.6, a), lerp(k.y, this.tower ? SPOT.y : CHIPS_Y, a), lerp(k.z, z1, a) + 4 * a * (1 - a) * 1.3); chip(c, q.x, q.y, q.f * 0.24, 0.5 + 0.4 * Math.abs(Math.sin(k.t * 30)), q.f * 0.08, k.col, k.side) }
    if (this.hat) { const q = cam.p(this.pi.x + this.hat.x, this.pi.y, this.pi.z + 2.3 + this.hat.z), s = q.f * 0.027; c.save(); c.translate(q.x, q.y); c.rotate(this.hat.a); c.scale(s, s); drawHat(c); c.restore() }
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    if (this.miss.length && !this.turned && !this.miss.some(q => q.fl)) { const q = cam.p(4, this.missY, RAIL + 0.55); pill(c, q.x, q.y, 178 * K, 26 * K, 13 * K, '#fffaf0'); text(c, 'Tap to turn Pi’s line over', q.x, q.y, 13.5 * K, '#4a2c00'); if (!calm) { const s = 1 + Math.sin(t * 5) * 0.12; c.save(); c.translate(q.x + 89 * K, q.y - 12 * K); c.scale(s, s); star(c, 7 * K, '#ffc83d'); c.restore() } }
    c.restore()
  }

  private pose(q: Piece): Place { return { ...q.p, z: q.p.z + q.j, spin: q.p.spin + (q.no > 0 ? Math.sin(q.no * 42) * 0.16 * Math.min(1, q.no * 5) : 0), sq: q.sq } }
  /** Something that stands up at a spot and faces you, drawn with its feet at (0, 0) and about 100 tall to 2.4 units. */
  private standing(c: Ctx, x: number, y: number, size: number, go: (c: Ctx) => void, z = 0) { const q = this.cam.p(x, y, z), s = q.f * 0.024 * size; c.save(); c.translate(q.x, q.y); c.scale(s, s); go(c); c.restore() }
  private dealer(c: Ctx) {
    const p = this.pi, t = this.clock.t, hop = this.dance ? Math.abs(Math.sin(t * 8)) * 0.18 : 0, low = this.tower && this.state !== 'play' ? 0 : -0.35
    this.standing(c, p.x, p.y, 1.12, q => {
      q.scale(1 + p.dip * 0.4, 1 - p.dip * 0.5)
      drawDealer(q, { mood: p.mood ?? (this.toss >= 0 ? 'happy' : 'ok'), look: { x: p.look, y: this.toss >= 0 ? -0.8 : p.lookY, shut: p.blink < 0 }, t, up: this.dance ? 1 : p.up, kick: 0, swing: p.swing }, !(this.hat || (this.state === 'done' && this.dance)))
      if (this.toss >= 0) { const k = this.toss; chip(q, 46, -40 - 70 * 4 * k * (1 - k) * 0.7, 9, 0.35 + 0.6 * Math.abs(Math.sin(k * 12)), 4, '#ff6b6b', '#b8324a') }
    }, p.z + hop + low)
  }
  private lamp(c: Ctx) {
    c.globalAlpha = this.glow * (this.o.calm ? 0.8 : 0.7 + 0.3 * Math.sin(this.clock.t * 6)); strip(c, this.cam, LINE_Y + 0.05, 0.08); c.fillStyle = '#ffe08a66'; c.fill(); c.strokeStyle = '#ffc83d'; c.lineWidth = this.cam.p(4, LINE_Y).f * 0.08; c.stroke(); c.globalAlpha = 1
  }
  /** The column of your points that Pi rides, with the bell at par. */
  private pole(c: Ctx) {
    const { cam } = this, K = this.W / 358, at = cam.p(SPOT.x, SPOT.y)
    const top = cam.p(SPOT.x, SPOT.y, BELL + 3.45), arm = cam.p(SPOT.x + 1.25, SPOT.y, 0), arm2 = cam.p(SPOT.x + 1.25, SPOT.y, BELL + 3.65)
    line(c, at.f * 0.13, '#9c5230', () => { c.moveTo(arm.x, arm.y); c.lineTo(arm2.x, arm2.y); c.lineTo(top.x, arm2.y) }); ball(c, arm.x, arm.y, at.f * 0.3, at.f * 0.12, '#7d4a38')
    let z = 0
    for (const s of this.towers) { const h = (s.h / this.par.points) * BELL, n = Math.max(1, Math.round(h / 0.17)); for (let i = 0; i < n; i++) { const top = Math.min(z + (h * (i + 1)) / n, this.high + 0.001), q = cam.p(SPOT.x, SPOT.y, z + (h * i) / n), e = cam.p(SPOT.x, SPOT.y, top); chip(c, q.x, q.y, q.f * 0.66, cam.cos, Math.max(1, q.y - e.y), s.col, s.side) } z += h }
    c.save(); c.translate(top.x, top.y); const s = at.f * 0.021; c.scale(s, s); bell(c, this.ring.a * 0.35, this.ring.on); c.restore()
    pill(c, top.x - 2 * K, arm2.y - 0.05 * at.f, 58 * K, 20 * K, 10 * K, '#fffaf0'); text(c, `par ${this.par.points}`, top.x - 2 * K, arm2.y - 0.05 * at.f, 12.5 * K, '#9c5230')
    // The number stands beside the tower, at its top.
    const y = cam.p(SPOT.x, SPOT.y, this.high).y, px = (30 + this.bump * 7) * K, x = at.x - at.f * 1.45
    pill(c, x, y, px * (this.shown > 99 ? 2.2 : 1.7), px * 1.25, px * 0.4, '#fffaf0'); text(c, `${Math.round(this.shown)}`, x, y, px, '#4a2c00')
    if (this.state === 'done' && this.shown < this.par.points) { const a = cam.p(SPOT.x, SPOT.y, this.high + 0.1).y, x2 = at.x + at.f * 0.95; c.setLineDash([4 * K, 4 * K]); line(c, 2.5 * K, '#e8375f', () => { c.moveTo(x2, a); c.lineTo(x2, top.y + at.f * 0.8) }); c.setLineDash([]); pill(c, x - 12 * K, y - 27 * K, 66 * K, 21 * K, 10 * K, '#e8375f'); text(c, `${this.par.points - this.shown} short`, x - 12 * K, y - 27 * K, 13 * K, '#ffffff') }
  }
  /** Your chips, in front of you. */
  private winnings(c: Ctx) {
    const { cam } = this
    // One chip for two points, five to a pile, in front of you, each card's chips in its own colour.
    const list: [string, string][] = []; for (const s of this.towers) for (let i = Math.max(1, Math.round(s.h / 2)); i > 0; i--) list.push([s.col, s.side])
    const n = Math.min(60, list.length), piles = Math.ceil(n / 5)
    for (let i = 0; i < n; i++) { const p = Math.floor(i / 5), q = cam.p(4 + (p - (piles - 1) / 2) * 0.68, CHIPS_Y, RAIL), up = (i % 5) * 0.13; if (i % 5 === 0) { c.globalAlpha = 0.2; ball(c, q.x, q.y + q.f * 0.05, q.f * 0.36, q.f * 0.36 * cam.cos, '#3a1a08'); c.globalAlpha = 1 } chip(c, q.x, q.y - up * q.f * cam.sin, q.f * 0.32, cam.cos, q.f * 0.1, ...list[i]) }
  }
  /** The running total at each number's feet, what each card scored, and the seals of the perks that fired. */
  private tags(c: Ctx, all: { q: Piece; p: Place }[]) {
    const { cam } = this, K = this.W / 358, { totals } = this.st
    for (const { q, p } of all) {
      if ((q.at !== 'line' && q.at !== 'miss') || (q.fl && q.at === 'line')) continue
      const foot = cam.p(q.p.x, q.p.y + 0.1, q.at === 'miss' ? RAIL : 0), y = foot.y + 0.3 * foot.f
      if (q.got) {
        const k = q.got.t, s = k < 1 ? 0.4 + out(k) * 0.8 : 1; c.save(); c.translate(foot.x, y); c.scale(s, s); const px = 14 * K; pill(c, 0, 0, px * (0.9 + q.got.s.length * 0.55), px * 1.4, px * 0.7, q.at === 'miss' ? '#fffaf0' : '#ffc83d'); text(c, q.got.s, 0, 0, px, '#4a2c00'); c.restore()
        const h = tall(q.kind) * p.s, head = cam.p(p.x + (q.kind === 'num' ? 0.42 : 0.36), p.y - Math.cos(p.lean) * h, p.z + Math.sin(p.lean) * h)
        q.seals.forEach((e, i) => { if (e.t <= 0) return; const z = lerp(2.6, 1, out(e.t)); c.save(); c.globalAlpha = Math.min(1, e.t * 2); c.translate(head.x, head.y + i * 17 * K); c.rotate(0.12); c.scale(z, z); star(c, 15 * K, '#e8375f'); ball(c, 0, 0, 10.5 * K, 10.5 * K, '#e8375f'); text(c, e.s, 0, 0, 12.5 * K, '#ffffff'); c.restore() })
      } else if (q.at === 'line' && q.kind === 'num' && q.slot > 0) {
        const v = totals[q.slot / 2], hit = v === this.o.hand.target; if (v === undefined) continue
        const px = 14 * K, s = `=${v}`; pill(c, foot.x, y, px * (0.9 + s.length * 0.56), px * 1.4, px * 0.7, hit ? '#ffc83d' : '#fffaf0'); text(c, s, foot.x, y, px, hit ? '#4a2c00' : '#2a1f5c')
      }
    }
  }
}
