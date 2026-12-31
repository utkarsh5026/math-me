import type { Cue } from '../lib/drillSound'
import { comboMult } from '../lib/game'
import { ball, line, type Ctx, type Mood } from './chaserArt'
import { boxBack, boxFront, BOX_H, card, room, stack, zzz } from './boxArt'
import { fan, orbit } from './runArt'
import { GRAVITY, paintRunner, RISE, Runner, TRIP, type Look, type MakeScene, type Scene } from './runStrip'
import { Bits, type Eye } from './show/bits'
import { clamp, ease, lerp } from './show/clock'

/**
 * Review's strip: a pile of cards and a box to put them in. Pi holds the card
 * that is up. A solved one goes in the box. A missed one goes back under the
 * pile, or on the floor if it was missed twice and has to wait for another
 * day. When no card is left Pi shuts the lid, sits on it and nods off.
 *
 * How many cards there are is always read from the page, never counted here.
 */

/** What the page knows about the session. */
export interface Deck {
  /** The card that is up, or null when there are no more. */
  card(): { op: string } | null
  /** Goes up by one for every card shown. */
  turn(): number
  /** Cards still to come, without the one that is up. */
  left(): number
  solved(): number
  /** Whether the last answer took a card out of the deck for good. */
  mastered(): boolean
  /** Whether the card just missed is asked again. After a second miss it isn't. */
  again(): boolean
}
/** How long the finish needs, in ms, from the last card to the results. */
export const FINISH_MS = 2600

const FLOOR = 89, SIZE = 0.36, U = 34
/** The highest Pi's feet go, so that its head stays in the picture. */
const CEILING = 36
const HANG = [0.32, 0.38, 0.46, 0.52] as const
/** Seconds a card flies to the box, and falls back to the pile. */
const TOSS = 0.34, DROP = 0.75
/** Seconds into the finish: the hop, when Pi lands on the lid, and when it nods off. */
const HOP = 0.36, SHUT = 0.86, NOD = 1.55

interface Flight { op: string; to: 'box' | 'pile' | 'floor'; t: number; secs: number; z: number; gold: boolean; heat: number }

export class BoxStrip implements Scene {
  dark: boolean
  calm: boolean
  t = 0
  run = 0
  trip = 0
  z = 0
  air = 0
  /** Cards on the floor, for another day. */
  aside: string[] = []
  flights: Flight[] = []
  /** The card in Pi's hands, and how far it has come from the pile, 0 to 1. */
  held: { op: string; k: number } | null = null
  /** Seconds since the last card was dealt with, or -1. */
  end = -1
  readonly pi = new Runner()
  private readonly deck: Deck
  private readonly bits: Bits
  private vz = 0
  private seen: number
  private box = { dip: 0, v: 0, joy: 0, worry: 0, gape: 0 }
  private pile = { wob: 0, v: 0 }
  private cheer = 0
  private left = 0
  private dirty = true
  private at = { pile: 48, pi: 150, box: 236 }

  private readonly say: (c: Cue) => void

  constructor(deck: Deck, l: Look, dice: () => number = Math.random) {
    this.deck = deck; this.say = l.say ?? (() => {}); this.dark = l.dark; this.calm = l.calm; this.bits = new Bits(dice); this.bits.calm = l.calm
    this.seen = deck.turn(); const now = deck.card(); if (now) this.held = { op: now.op, k: 1 }
  }
  setLook({ dark, calm }: Look) {
    if (calm !== this.calm) { this.flights = []; this.z = this.vz = this.air = this.trip = 0; this.box = { dip: 0, v: 0, joy: 0, worry: 0, gape: 0 }; this.pile = { wob: 0, v: 0 }; this.pi.still('stand') }
    this.dark = dark; this.calm = this.bits.calm = calm; this.dirty = true
  }
  private get heat() { return comboMult(this.run) }
  /** What can be seen: a card counts once it has landed. */
  get piled() { return Math.max(0, this.deck.left() - this.flights.filter(f => f.to === 'pile').length) }
  get boxed() { return Math.max(0, this.deck.solved() - this.flights.filter(f => f.to === 'box').length) }

  // ---------- what happened ----------
  leap(combo: number) {
    const m = comboMult(combo) - 1, gold = this.deck.mastered()
    this.run = combo; this.dirty = true; this.cheer = Math.max(this.cheer, 0.4 + m * 0.2)
    if (this.trip > 0) this.pi.upright()
    this.trip = 0
    this.let('box', TOSS, gold)
    if (this.calm) { this.box.joy = 0.7; this.say('land'); if (gold) this.say('gold'); return }
    if (this.air <= 0) this.bits.spray('puff', 3 + m, this.at.pi / U, 0, 0.05, 0.8, [this.dark ? '#d9b8c6' : '#ffffff'], 0.11, 0.35)
    // Up it goes with the throw.
    let secs: number = HANG[m]
    const up = () => -this.z / secs + (GRAVITY * secs) / 2
    while (up() > 0 && this.z + up() ** 2 / (2 * GRAVITY) > CEILING) secs *= 0.92
    this.air = secs; this.vz = up(); this.pi.flip(Math.max(0, m - 1), secs * 0.94)
  }
  stumble() {
    this.run = 0; this.trip = TRIP; this.dirty = true; this.cheer = this.box.joy = 0; this.box.worry = 1.2
    this.let(this.deck.again() ? 'pile' : 'floor', DROP, false)
    if (this.calm) return
    this.pi.upright(); this.pi.kick(-6)
    if (this.air > 0) { this.air = Math.max(0.12, Math.sqrt((2 * this.z) / GRAVITY)); this.vz = -this.z / this.air + (GRAVITY * this.air) / 2 }
  }
  heart(_n: number) {}
  level(_n: number) {}
  ghost(_gap: number) {}

  /** The card leaves Pi's hands. */
  private let(to: Flight['to'], secs: number, gold: boolean) {
    const op = this.deck.card()?.op ?? this.held?.op
    this.held = null
    if (op === undefined) return
    if (this.calm) { if (to === 'floor') { this.aside.push(op); this.say('floor') } return }
    this.flights.push({ op, to, t: 0, secs, z: this.z, gold, heat: this.heat })
  }

  // ---------- time ----------
  get resting() { return this.calm && !this.dirty && this.trip <= 0 && this.cheer <= 0 && this.box.joy <= 0 && this.box.worry <= 0 && this.deck.turn() === this.seen && (this.end < 0 || this.end > NOD) }
  update(dt: number) { for (this.left += dt; this.left >= 1 / 60 - 1e-9; this.left -= 1 / 60) this.step(1 / 60) }

  private step(d: number) {
    const b = this.box, was = this.trip + this.cheer + b.joy + b.worry, end = this.end
    this.trip = Math.max(0, this.trip - d); this.cheer = Math.max(0, this.cheer - d * 0.8); b.joy = Math.max(0, b.joy - d); b.worry = Math.max(0, b.worry - d)
    if (was > 0 && !(this.trip + this.cheer + b.joy + b.worry)) this.dirty = true
    if (this.deck.turn() !== this.seen) {
      this.seen = this.deck.turn(); this.dirty = true
      const now = this.deck.card()
      this.held = now && { op: now.op, k: this.calm ? 1 : 0 }
      if (!now) this.end = 0
      else if (!this.calm) this.pile.v += 60
    }
    if (this.end >= 0) { this.end += d; if (this.end <= NOD + 0.1) this.dirty = true }
    // With reduced motion Pi is on the lid as soon as it hops.
    const lid = this.calm ? HOP : SHUT
    if (end < lid && this.end >= lid) this.say('shut')
    if (end < NOD && this.end >= NOD) this.say('nap')
    if (this.calm) { this.pi.still(this.trip > 0 || this.end > HOP ? 'sit' : 'stand'); return }
    this.t += d; this.bits.update(d)
    if (this.held) this.held.k = Math.min(1, this.held.k + d * 6)
    for (const f of this.flights) if ((f.t += d) >= f.secs) this.arrive(f)
    this.flights = this.flights.filter(f => f.t < f.secs)
    if (this.air > 0) {
      this.air -= d; this.z += this.vz * d - (GRAVITY * d * d) / 2; this.vz -= GRAVITY * d
      if (this.air <= 1e-9) { this.air = this.z = this.vz = 0; this.pi.upright(); this.pi.kick(-5 - this.heat) }
    }
    if (end >= 0) this.close(end)
    const m = this.heat, down = this.trip > 0, up = this.end > HOP && this.end < SHUT
    this.pi.step(d, this.end >= SHUT ? 'sit' : up ? 'tuck' : this.air > 0 ? (m < 3 ? 'star' : 'tuck') : down ? (this.trip > RISE ? 'sit' : 'star') : 'stand', this.t * 11, 0, this.air > 0 ? this.vz : 0)
    if (this.air <= 0 && !down && this.end < HOP && this.t % (m > 1 ? 0.6 : 1.5) < d) this.pi.kick(m > 1 ? 2.2 : 1.2)
    b.v += (-300 * b.dip - 9 * b.v) * d; b.dip = clamp(b.dip + b.v * d, -0.25, 0.25)
    // Its mouth opens for a card on its way.
    const near = this.flights.some(f => f.to === 'box'); b.gape += ((near ? 1 : 0) - b.gape) * (1 - Math.exp(-d * (near ? 22 : 9)))
    const p = this.pile; p.v += (-140 * p.wob - 5 * p.v) * d; p.wob = clamp(p.wob + p.v * d, -9, 9)
  }
  private arrive(f: Flight) {
    if (f.to === 'floor') { this.aside.push(f.op); this.say('floor'); return }
    if (f.to === 'pile') { this.pile.v += 90; return }
    this.say('land'); if (f.gold) this.say('gold')
    const x = this.at.box / U, z = (BOX_H + 2) / U
    this.box.v -= 1.6 + f.heat * 0.5; this.box.joy = 0.6 + f.heat * 0.1
    this.bits.spray('puff', 3, x, 0, z, 1, ['#ffffff'], 0.1, 0.35)
    if (f.heat > 1) this.bits.spray('star', f.heat * 2, x, 0, z, 1.9, ['#ffc83d', '#ffffff', '#ff8fb8'], 0.12, 0.6)
    if (f.gold) { this.cheer = 1; this.bits.ring(x, 0, z, 1, '#ffd36b', 0.5); this.bits.spray('star', 16, x, 0, z, 2.6, ['#ffc83d', '#fff0b0'], 0.16, 0.9) }
  }
  /** The finish: a hop on to the lid, which gives a little, and more the fuller the box is. */
  private close(was: number) {
    const passed = (at: number) => was < at && this.end >= at, full = Math.min(1, this.boxed / 12), x = this.at.box / U
    if (passed(HOP)) { this.trip = 0; this.pi.flip(1, (SHUT - HOP) * 0.94) }
    if (passed(SHUT)) {
      this.pi.upright(); this.pi.kick(-9); this.box.v -= 4.5; this.box.joy = 1; this.cheer = 1
      this.bits.spray('puff', 10, x, 0, 0.8, 1.8, ['#ffffff'], 0.14, 0.45)
      // From both ends of the lid, so that Pi is seen between them.
      for (const q of [-1.1, 1.1]) this.bits.spray('paper', 13, x + q, 0, 0.8, 3, ['#7b61ff', '#ff8fb8', '#ffc83d', '#6fd3ff', '#5fd39a'], 0.15, 1.2)
    }
    if (full > 0 && passed(SHUT + 0.24)) { this.box.v += 1.5 + full * 1.5; this.pi.kick(5) }
  }

  // ---------- paint ----------
  private mood(): Mood {
    if (this.trip > 0 && this.end < HOP) return 'dizzy'
    if (this.end >= NOD) return 'sleep'
    return this.air > 0 || this.end >= 0 || this.cheer > 0.3 || this.heat > 2 ? 'happy' : 'ok'
  }

  draw(c: Ctx, w: number, h: number) {
    this.dirty = false
    const a = this.at; a.pile = w * 0.13; a.pi = w * 0.415; a.box = w * 0.68
    const calm = this.calm, b = this.box, nod = this.end >= NOD, t = calm ? 0 : this.t
    c.save()
    room(c, w, h, FLOOR, a.pi, this.dark, this.end < 0 ? 0 : clamp((this.end - NOD) * 2, 0, 1))
    for (const [x, kind] of [[w * 0.94, 3], [w * 0.875, 0]] as const) fan(c, kind, b.worry > 0.3 ? 'terror' : this.cheer > 0.2 ? 'happy' : 'ok', x, FLOOR - 4, Math.abs(Math.sin(t * 9 + x)) * this.cheer * 8, 0)
    c.save(); c.translate(a.pile, FLOOR); const top = stack(c, this.piled, this.pile.wob, this.dark); c.restore()
    this.aside.forEach((op, i) => { c.save(); c.translate(a.pile + 27 + (i % 4) * 8, FLOOR + 1 - (i >> 2) * 2); c.scale(1, 0.32); c.rotate(1.2 + i); card(c, op, 0, false); c.restore() })
    // Where the lid is: it comes down with Pi, and gives a little.
    const lid = this.end < 0 ? 1 : calm ? (this.end > HOP ? 0 : 1) : clamp((SHUT - this.end) / 0.2, 0, 1)
    c.save(); c.translate(a.box, FLOOR); c.scale(1 - b.dip * 0.7, 1 + b.dip); boxBack(c, lid, this.boxed, this.dark); c.restore()
    for (const f of this.flights) this.fly(c, f, top)
    c.save(); c.translate(a.box, FLOOR); c.scale(1 - b.dip * 0.7, 1 + b.dip)
    boxFront(c, lid, { x: clamp((a.pi - a.box) / 60, -1, 1), y: -0.3 - (this.z / CEILING) * 0.6, shut: !calm && this.t % 3.7 < 0.12, mood: nod ? 'asleep' : b.joy > 0 ? 'happy' : b.worry > 0.1 ? 'worried' : 'ok', gape: b.gape }, this.dark, this.end < SHUT ? 0 : calm ? 1 : clamp((this.end - SHUT) * 7, 0, 1)); c.restore()

    // Pi, on the rug or up on the lid.
    const k = this.end < HOP ? 0 : calm ? 1 : clamp((this.end - HOP) / (SHUT - HOP), 0, 1), seat = (BOX_H + 3) * (1 + b.dip)
    const x = lerp(a.pi, a.box, k), y = FLOOR - this.z - lerp(0, seat, k) - Math.sin(k * Math.PI) * 24
    ball(c, x, k > 0 ? FLOOR - seat * k + 0.5 : FLOOR + 1, 13 * clamp(1 - this.z / 70, 0.4, 1), 2.8, '#2a1f5c33')
    const held = this.held
    paintRunner(c, this.pi, x, y, SIZE * lerp(1, 0.92, k), {
      mood: this.mood(), look: { x: held && held.k < 1 ? -0.8 : 0.8, y: held ? 0.3 : -0.2 }, heat: this.heat, go: this.air > 0 ? 0.6 : 0, t: this.t, beat: 0, calm,
      gear: held && held.k >= 1 ? g => { g.save(); g.translate(this.pi.limbs[6] - 2, this.pi.limbs[7] - 12); g.scale(2.7, 2.7); g.rotate(0.14); card(g, held.op, 0, false); g.restore() } : undefined,
    })
    if (held && held.k < 1) { const q = ease(held.k); c.save(); c.translate(lerp(a.pile, a.pi + 12, q), lerp(FLOOR - top - 6, FLOOR - 14 - this.z, q) - Math.sin(q * Math.PI) * 16); c.rotate((1 - q) * -1.4); card(c, held.op, Math.PI * (1 - q), false); c.restore() }
    if (this.trip > 0 && this.air <= 0) orbit(c, x + 2, y - 36, this.t, clamp(this.trip / RISE, 0, 1))
    if (nod) zzz(c, x + 15, y - 27, calm ? 0.35 : this.t)
    const eye: Eye = { cos: 0.3, p: (p, q, z = 0) => ({ x: p * U, y: FLOOR + q * U * 0.2 - z * U, f: U }) }
    this.bits.draw(c, eye)
    c.restore()
  }
  /** Cards in the air: straight into the box, or off Pi's head and back. */
  private fly(c: Ctx, f: Flight, top: number) {
    const a = this.at, k = f.t / f.secs, x0 = a.pi + 14, y0 = FLOOR - 16 - f.z, box = f.to === 'box'
    const at = (q: number) => {
      if (box) return { x: lerp(x0, a.box, q), y: lerp(y0, FLOOR - BOX_H + 6, q * q) - Math.sin(q * Math.PI) * 25 }
      // First up and on to its head, then away.
      const x1 = a.pi + 2, y1 = FLOOR - 40, x2 = f.to === 'pile' ? a.pile : a.pile + 27 + (this.aside.length % 4) * 8, y2 = f.to === 'pile' ? FLOOR - top - 3 : FLOOR
      return q < 0.35 ? { x: lerp(x0, x1, q / 0.35), y: lerp(y0, y1, q / 0.35) - Math.sin((q / 0.35) * Math.PI) * 13 } : { x: lerp(x1, x2, (q - 0.35) / 0.65), y: lerp(y1, y2, ((q - 0.35) / 0.65) ** 1.6) - Math.sin(((q - 0.35) / 0.65) * Math.PI) * 14 }
    }
    // A streak leaves a trail in its colours.
    if (box && (f.heat > 2 || f.gold)) (f.heat > 3 && !f.gold ? ['#ff6b6b', '#ffc83d', '#5fd39a', '#6fc6ff'] : ['#ffc83d', '#ffe9a0']).forEach((col, i, all) => line(c, 3, col + 'bb', () => { for (let n = 0; n <= 8; n++) { const p = at(Math.max(0, k - 0.4 + n * 0.05)); c[n ? 'lineTo' : 'moveTo'](p.x, p.y + (i - (all.length - 1) / 2) * 3) } }))
    const p = at(k)
    c.save(); c.translate(p.x, p.y); c.rotate(box ? k * 0.9 : -k * 5); card(c, f.op, box ? k * Math.PI * 2 * (f.heat - 1) : k * 7, f.gold); c.restore()
  }
}

export const boxStrip = (deck: Deck): MakeScene => l => new BoxStrip(deck, l)
