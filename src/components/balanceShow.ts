import type { Out, Place, Side } from '../lib/balance'
import type { Ctx } from './chaserArt'
import { ARM_X, drawCoin, drawScales, drawTent, drawTub, GROUND, H, MID, PITCH, seatAt, TUB, W, type Face, type PiPose } from './balanceArt'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp } from './show/clock'

/**
 * Balance as a show: Pi is the scales, with a tray in each hand and the coins
 * waiting in line. The page asks src/lib/balance.ts first and hands over the
 * answer; this only stages it.
 *
 * It must never give anything away. The show is told where every coin is,
 * which ones are cleared and which way a weighing went, all things the player
 * can see. It is never told how many or which coins Pi could still pick, so no
 * face, fidget or sound can hint at one. Coins still in question, in the same
 * spot, always feel the same.
 */
export type Tell =
  | { k: 'deal'; i: number } | { k: 'pick' } | { k: 'hop' } | { k: 'land' } | { k: 'back' } | { k: 'no' }
  | { k: 'hush' } | { k: 'shiver' } | { k: 'tip'; out: Out; load: number } | { k: 'even' } | { k: 'heap'; i: number } | { k: 'free'; i: number }
  | { k: 'sneak' } | { k: 'caught' } | { k: 'spin' } | { k: 'thud'; heavy: boolean; full: boolean } | { k: 'me' }

/** From Weigh to the tip, and how long of that the trays tremble, in seconds. */
export const HOLD = 0.8, SHIVER = 0.2
const CALM_HOLD = 0.4, DROP = 0.15, U = 30

/** Each coin's own spot in line, two rows that never move (one for the few coins of How to play). */
export const homeAt = (c: number, n: number) => {
  if (n <= 7) return { x: MID + (c - (n - 1) / 2) * 49, y: 304 }
  const front = Math.ceil(n / 2), row = c < front ? 0 : 1, m = row ? n - front : front, i = row ? c - front : c
  return { x: MID + (i - (m - 1) / 2) * 49, y: row ? 330 : 274 }
}
type Seat = { side: Side; u: number; v: number } | null
/** Rows of four on a tray, the next row on their shoulders. */
function seats(place: Place): Seat[] {
  const out: Seat[] = place.map(() => null)
  for (const side of ['L', 'R'] as const) {
    const ids = place.flatMap((s, c) => (s === side ? [c] : []))
    ids.forEach((c, i) => { const row = Math.floor(i / 4), m = Math.min(4, ids.length - row * 4), k = (i % 4) - (m - 1) / 2; out[c] = { side, u: ARM_X + (side === 'L' ? -1 : 1) * k * PITCH, v: row * 33 } })
  }
  return out
}
const onTray = (place: Place, side: Side) => place.filter(s => s === side).length
/** Before a weighing the trays lean toward the one with more coins, as if every coin were real. */
export const leanOf = (place: Place) => clamp((onTray(place, 'L') - onTray(place, 'R')) * 0.18, -0.6, 0.6)
/** Where every coin's feet end up, for taps and the How to play hand. `tilt` is the last result, or null before a weighing. */
export function spotsOf(place: Place, tilt: Out | null) {
  const s = seats(place), a = tilt ?? leanOf(place)
  return place.map((_, c) => { const q = s[c]; return q ? seatAt(q.side, q.u, q.v, a) : homeAt(c, place.length) })
}

interface Body {
  x: number; y: number; rot: number
  /** A jump from here to wherever its place is by then. */
  jump: { x: number; y: number; r: number; t: number; dur: number; h: number; spin: number; k: Tell['k']; i: number } | null
  u: number; v: number
  sq: number; sv: number
  /** Lying in a heap: how far out of place, dying away. */
  mess: { x: number; r: number; t: number } | null
  face: Face | null; until: number; up: number
  look: number; blink: number
}
export interface Options {
  place: Place
  /** How many of the last coins are known to be real. */
  spare: number
  dark?: boolean; calm?: boolean
  /** Skips the entrance. */
  quick?: boolean
  dice?: () => number
  tell?: (e: Tell) => void
  make?: (w: number, h: number) => HTMLCanvasElement
}

export class BalanceShow {
  private readonly clock = new Clock()
  private readonly bits: Bits
  private tilt: number
  private vel = 0
  private place: Place
  private seat: Seat[]
  private readonly body: Body[]
  private cleared = new Set<number>()
  private marks: readonly (string | null)[]
  private sel: number | null = null
  private named: number | null = null
  /** Setting up, the hush, the drop, or showing a result. */
  private mode: 'set' | 'hold' | 'fall' | 'down' = 'set'
  private held = 0
  private down: Out = 0
  private pi: { mood: PiPose['mood']; until: number } = { mood: 'ok', until: 0 }
  private piHop = 0
  private piNo = 0
  private drag: { c: number; x: number; y: number } | null = null
  /** The fake, caught: `spin` is null while it still tiptoes off. */
  private act: { c: number; d: 1 | -1; spin: number | null; seen: boolean } | null = null
  private other: number | null = null
  private idle = 2
  private dealing: boolean
  private stale = true
  private bg: HTMLCanvasElement | null = null
  private bgKey = ''
  private dark: boolean
  private readonly n: number
  private readonly labels: readonly string[]
  private readonly spare: number
  private readonly tell: (e: Tell) => void
  private readonly dice: () => number
  private readonly make?: Options['make']

  constructor(o: Options) {
    this.place = o.place; this.n = o.place.length; this.spare = o.spare; this.dark = !!o.dark; this.tell = o.tell ?? (() => {}); this.make = o.make; this.dice = o.dice ?? Math.random
    this.labels = o.place.map((_, c) => (c >= this.n - o.spare ? 'R' : `${c + 1}`)); this.marks = o.place.map(() => null)
    this.bits = new Bits(this.dice); this.clock.calm = this.bits.calm = !!o.calm
    this.seat = seats(o.place); this.tilt = leanOf(o.place)
    this.dealing = !o.quick && !o.calm
    this.body = o.place.map((_, c) => {
      const q = this.goal(c), b: Body = { ...q, jump: null, u: this.seat[c]?.u ?? 0, v: this.seat[c]?.v ?? 0, sq: 0, sv: 0, mess: null, face: null, until: 0, up: 0, look: 0, blink: this.dice() * 4 }
      if (this.dealing) { b.x = q.x < MID ? -40 : W + 40; b.jump = { x: b.x, y: b.y, r: 0, t: -0.05 * c, dur: 0.42, h: 70, spin: 0, k: 'deal', i: c } }
      return b
    })
  }

  // ---------- what the player can see, for the page and the tests ----------

  /** Something is still on its way. */
  get busy() { return this.clock.busy || this.bits.busy || this.body.some(b => b.jump || b.mess) || (this.mode !== 'fall' && (Math.abs(this.tilt - this.want()) > 0.002 || Math.abs(this.vel) > 0.02)) }
  get resting() { return this.clock.calm && !this.stale && !this.busy && this.clock.t > this.pi.until && !this.body.some(b => b.face && b.until < Infinity) }
  at(c: number) { const { x, y } = this.body[c]; return { x, y } }
  /** 1 with the left tray right down, -1 with the right one. */
  get angle() { return this.tilt }
  faceOf(c: number): Face {
    const b = this.body[c]
    if (this.act?.c === c) return this.act.seen ? 'caught' : 'sneak'
    if (this.other === c) return 'me'
    if (this.mode === 'hold' || this.mode === 'fall') return 'held'
    return b.face ?? (this.cleared.has(c) ? 'home' : 'wait')
  }

  // ---------- what the page asks for ----------

  setLook(dark: boolean, calm: boolean) { if (dark === this.dark && calm === this.clock.calm) return; this.dark = dark; this.clock.calm = this.bits.calm = calm; this.stale = true }
  /** The coins were moved: each hops from wherever it is, even in mid-air. */
  put(place: Place) {
    this.drag = null; this.stale = true
    const was = this.place
    this.place = place; this.seat = seats(place)
    place.forEach((s, c) => {
      if (s === was[c]) return
      const b = this.body[c], q = this.seat[c]
      if (q) { b.u = q.u; b.v = q.v }
      b.mess = null
      this.hop(c, s ? 'land' : 'back', 46, 0.24)
      this.tell({ k: 'hop' })
    })
    if (this.mode === 'down') this.mode = 'set'
  }
  /** A coin picked up, or let go of with null. */
  select(c: number | null) { if (c !== null && c !== this.sel) this.tell({ k: 'pick' }); this.sel = c; this.stale = true }
  /** A coin pointed at as the fake. */
  choose(c: number) { if (c === this.named) return; this.named = c; this.hop(c, 'pick', 16, 0.2); this.tell({ k: 'pick' }) }
  /** A coin under the finger, and one let go where it can't stay. */
  carry(c: number, x: number, y: number) { this.drag = { c, x, y }; this.body[c].jump = null; this.stale = true }
  drop(c: number) { this.drag = null; this.hop(c, 'back', 12, 0.18) }
  /** A move is waiting, or a tap wants to get on with it. */
  hurry() { if (this.dealing || this.mode === 'hold' || this.mode === 'fall') this.clock.hurry = true }
  setMarks(m: readonly (string | null)[]) { this.marks = m; this.stale = true }
  /** Coins already cleared when the show starts. */
  clearedAre(ids: readonly number[]) { this.cleared = new Set(ids); this.body.forEach((b, c) => { if (!b.jump) Object.assign(b, this.goal(c)) }); this.stale = true }

  /** Something that can't be done: Pi shakes its head. For a weighing that isn't ready, the fuller tray knocks too. */
  refuse(knock = true) { this.wearPi('cross', 0.8); this.piNo = this.clock.calm ? 0 : 0.5; if (knock && !this.clock.calm) this.vel += (leanOf(this.place) < 0 ? -1 : 1) * 5; this.tell({ k: 'no' }) }

  /** The trays go level, everyone holds their breath, a tremble, and then `out`. `freed` are the coins this result clears. `done` runs as it lands, never before. */
  weigh(out: Out, freed: readonly number[], done: () => void) {
    const { clock } = this, wait = clock.calm ? CALM_HOLD : HOLD
    this.mode = 'hold'; this.held = 0; this.sel = this.drag = null; clock.hurry = false; this.stale = true
    this.tell({ k: 'hush' })
    clock.act(0, wait, k => { this.held = k * wait })
    clock.at(wait - SHIVER, () => this.tell({ k: 'shiver' }))
    clock.at(wait, () => {
      this.down = out
      if (out === 0) { this.even(); this.free(freed, 0.7); done(); return }
      this.mode = 'fall'
      clock.act(0, DROP, k => { this.tilt = out * k * k })
      clock.at(DROP, () => { this.hit(out); this.free(freed, 1); done() })
    })
  }
  /** Every path left one coin, which the page has just said: Pi knows it is beaten. */
  sulk() { this.wearPi('scared', 2.4); this.stale = true }
  private even() {
    this.mode = 'down'; this.vel = this.clock.calm ? 0 : 3.4; this.clock.hurry = false
    this.body.forEach((_, c) => this.wear(c, 'phew', 1.1)); this.wearPi('happy', 1.4); this.tell({ k: 'even' })
  }
  private hit(out: 1 | -1) {
    const low: Side = out === 1 ? 'L' : 'R', x = seatAt(low, ARM_X + 20, 0, out).x / U, calm = this.clock.calm
    this.mode = 'down'; this.vel = 0; this.tilt = out; this.clock.hurry = false
    this.clock.freeze(0.085); this.clock.jolt(0.8); this.wearPi('happy', 1.5); this.piHop = calm ? 0 : 1
    this.tell({ k: 'tip', out, load: onTray(this.place, low) })
    this.bits.spray('puff', 18, x, 0, 0, 2.6, ['#ffe2b0', '#e9b978'], 0.16, 0.8, 1.2); this.bits.ring(x, 0, 0, 1.8, '#ffffff', 0.45)
    let k = 0
    this.place.forEach((s, c) => {
      const b = this.body[c]
      if (s === low) { this.wear(c, 'oof', 0.9); if (!calm) b.sv = 9 }
      else if (s) {
        this.wear(c, 'whee', 0.95)
        if (!calm) {
          // Up as high as the tent allows, over once, and down in a heap.
          this.hop(c, 'heap', Math.min(48 + (k % 3) * 13, Math.max(18, b.y - 52 - (k % 3) * 6)), 0.56 + (k % 4) * 0.05, (k % 2 ? 1 : -1) * Math.PI * 2, 0, k)
          b.mess = { x: (((k * 7) % 5) - 2) * 4.5, r: (((k * 5) % 7) - 3) * 0.2, t: -0.62 - (k % 4) * 0.05 }
        }
        k++
      } else { this.wear(c, 'gasp', 0.7); if (!calm) b.sv = -5 }
    })
  }
  /** Cleared coins breathe out, wave and sit down. */
  private free(ids: readonly number[], after: number) {
    ids.forEach((c, i) => this.clock.at(this.clock.calm ? 0 : after + i * 0.05, () => {
      this.cleared.add(c); this.wear(c, 'proud', 1); this.body[c].up = this.clock.calm ? 0 : 1; this.tell({ k: 'free', i })
      if (!this.place[c] && !this.body[c].jump) this.hop(c, 'free', 14, 0.22)
    }))
  }

  /** The right coin: it tiptoes off, freezes, and spins round to show what it is made of. `full` (no coaching) gets the big ending. */
  catchIt(c: number, d: 1 | -1, full: boolean, done: () => void) {
    const { clock } = this, { calm } = clock, b = this.body[c], from = { x: b.x, y: b.y }, way = b.x < MID ? 1 : -1, walk = calm ? 0 : 0.75, spin = calm ? 0.1 : 0.9
    const act: NonNullable<BalanceShow['act']> = { c, d, spin: null, seen: false }
    this.act = act
    this.sel = this.named = this.drag = null; b.jump = b.mess = null; clock.hurry = false; this.stale = true
    this.tell({ k: 'sneak' })
    if (!calm) clock.act(0, walk, k => { b.x = from.x + way * 46 * k; b.y = from.y - Math.abs(Math.sin(k * 16)) * 3; b.rot = Math.sin(k * 16) * 0.12 })
    clock.at(walk, () => { act.seen = true; this.wearPi('shock', Infinity); clock.freeze(0.12); this.tell({ k: 'caught' }); this.bits.shout('GOTCHA!', MID / U, 0, 5.2, 34, '#ffc83d', 1.3) })
    const mid = from.x + (calm ? 0 : way * 46)
    clock.act(walk + 0.12, 0.35, k => { b.x = lerp(mid, MID, ease(k)); b.y = lerp(from.y, 226, ease(k)) - Math.sin(k * Math.PI) * (calm ? 0 : 50); b.rot = 0 })
    clock.at(walk + 0.5, () => { this.tell({ k: 'spin' }); this.body.forEach((q, o) => { if (o === c) return; this.wear(o, 'cheer', Infinity); if (!calm && full) { q.up = 1; this.hop(o, 'pick', 16, 0.3, 0, (o % 5) * 0.07) } }) })
    clock.act(walk + 0.5, spin, k => { act.spin = k })
    clock.at(walk + 0.5 + spin, () => {
      if (d === 1) { clock.jolt(0.5); if (!calm) b.sv = 8 }
      this.tell({ k: 'thud', heavy: d === 1, full })
      if (full) this.bits.spray('paper', 40, MID / U, 0, 4, 3.4, ['#ffc83d', '#7b61ff', '#ff8fb8', '#22c493'], 0.2, 1.5)
    })
    clock.at(walk + 0.5 + spin + (full ? 1.2 : 0.8), done)
  }
  /** Named too early: another coin puts its hand up, because it could have been that one. */
  tooEarly(other: number | null) {
    this.named = this.sel = null; this.other = other; this.wearPi('gotcha', Infinity); this.piHop = this.clock.calm ? 0 : 1; this.stale = true; this.tell({ k: 'me' })
    if (other === null) return
    this.body.forEach((_, c) => { if (c !== other) this.wear(c, 'gasp', 1.6) })
    this.hop(other, 'pick', 26, 0.34); this.bits.shout('ME!', this.goal(other).x / U, 0, -0.2, 24, '#ff8fb8', 1.1)
  }

  // ---------- moving ----------

  private want() { return this.mode === 'hold' ? 0 : this.mode === 'down' ? this.down : leanOf(this.place) }
  private goal(c: number) {
    const s = this.seat[c], b = this.body?.[c]
    if (s) return seatAt(s.side, b?.u ?? s.u, b?.v ?? s.v, this.tilt)
    const h = homeAt(c, this.n)
    return { x: h.x, y: h.y - (this.cleared.has(c) ? TUB : 0), rot: 0 }
  }
  private hop(c: number, k: Tell['k'], h: number, dur: number, spin = 0, delay = 0, i = c) { const b = this.body[c], calm = this.clock.calm; b.jump = { x: b.x, y: b.y, r: b.rot, t: -delay, dur: calm ? 0.14 : dur, h: calm ? 0 : h, spin: calm ? 0 : spin, k, i } }
  private wear(c: number, face: Face, s: number) { const b = this.body[c]; b.face = face; b.until = this.clock.t + s }
  private wearPi(mood: PiPose['mood'], s: number) { this.pi = { mood, until: this.clock.t + s } }

  update(dt: number) {
    const moving = !this.resting, d = this.clock.tick(dt), { t, calm } = this.clock
    if (moving) this.stale = true
    if (d <= 0) return
    this.bits.update(d); this.piHop = Math.max(0, this.piHop - d * 2.4); this.piNo = Math.max(0, this.piNo - d)
    if (this.mode !== 'fall') this.sway(d)
    if (this.dealing && !this.body.some(b => b.jump?.k === 'deal')) { this.dealing = false; this.clock.hurry = false }
    if (!calm) this.fidget(d)
    this.body.forEach((b, c) => this.move(b, c, d, t))
  }
  /** The trays on their spring. An even result sways for a while; anything else settles fast. */
  private sway(d: number) {
    const to = this.want()
    if (this.clock.calm) { this.tilt = lerp(this.tilt, to, Math.min(1, d * 14)); this.vel = 0; if (Math.abs(this.tilt - to) < 0.004) this.tilt = to; return }
    const [k, f] = this.mode === 'hold' ? [500, 40] : this.mode === 'down' && this.down === 0 ? [110, 3.2] : [260, 15]
    for (let i = 0; i < 4; i++) { this.vel += ((to - this.tilt) * k - this.vel * f) * (d / 4); this.tilt += this.vel * (d / 4) }
    if (Math.abs(this.tilt) > 1) { this.tilt = Math.sign(this.tilt); this.vel *= -0.3 }
  }
  /** While you think: a glance or a bounce from anyone at all, picked by dice and nothing else. */
  private fidget(d: number) {
    if ((this.idle -= d) > 0 || this.mode === 'hold' || this.mode === 'fall' || this.act) return
    this.idle = 1.1 + this.dice() * 1.6
    const c = Math.floor(this.dice() * this.n), b = this.body[c]
    if (this.dice() < 0.55) b.look = this.dice() < 0.5 ? -1 : 1
    else if (!b.jump && !this.place[c] && !this.cleared.has(c)) b.sv = -6
  }
  private move(b: Body, c: number, d: number, t: number) {
    const { calm } = this.clock, s = this.seat[c]
    if (s) { const k = calm ? 1 : Math.min(1, d * 16); b.u = lerp(b.u, s.u, k); b.v = lerp(b.v, s.v, k) }
    if (!calm && (b.blink -= d) < -0.12) b.blink = 1.6 + this.dice() * 3.4
    if (b.face && t > b.until) { b.face = null; b.up = 0 }
    for (let i = 0; i < 3; i++) { b.sv += (-b.sq * 340 - b.sv * 13) * (d / 3); b.sq = clamp(b.sq + b.sv * (d / 3), -0.3, 0.45) }
    if (this.act?.c === c) return
    if (this.drag?.c === c) { b.x = this.drag.x; b.y = this.drag.y + 22; b.rot = 0; return }
    const g = this.goal(c), j = b.jump
    if (b.mess && (b.mess.t += d) > 0.62) b.mess = null
    const m = b.mess, left = !m ? 0 : m.t < 0.18 ? 1 : 1 - ease((m.t - 0.18) / 0.44), x = g.x + (m?.x ?? 0) * left, rot = g.rot + (m?.r ?? 0) * left
    if (!j) { b.x = x; b.y = g.y; b.rot = rot; return }
    j.t += d
    const k = clamp(j.t / j.dur, 0, 1)
    b.x = lerp(j.x, x, k); b.y = lerp(j.y, g.y, k) - Math.sin(k * Math.PI) * j.h; b.rot = lerp(j.r, rot, k) + j.spin * k
    if (k < 1) return
    b.jump = null; b.rot = rot
    if (!calm) { b.sv = 6; if (j.k === 'land' && this.mode === 'set') this.vel += s?.side === 'L' ? 2.2 : -2.2 }
    if (j.k === 'deal' || j.k === 'heap') this.tell({ k: j.k, i: j.i }); else if (j.k === 'land' || j.k === 'back') this.tell({ k: j.k })
  }

  // ---------- drawing ----------

  private piPose(shiver: number, left: number): PiPose {
    const { t, calm } = this.clock, hold = this.mode === 'hold', worn = t < this.pi.until ? this.pi.mood : null, last = hold && left < SHIVER + 0.12
    const eyes = this.drag?.x ?? (this.sel !== null ? this.body[this.sel].x : MID)
    return {
      mood: worn ?? (hold ? 'cross' : 'ok'), t: calm ? 0 : t, up: worn === 'gotcha' || worn === 'shock' ? 1 : 0,
      // It looks at one tray, then the other, the same time each, and shuts its eyes for the tremble.
      lx: hold ? (calm ? 0 : Math.sin(this.held * 10)) : clamp((eyes - MID) / 90, -1, 1), ly: hold ? 0 : 0.5, shut: last || (!calm && t % 3.7 < 0.12),
      hop: Math.sin(this.piHop * Math.PI) * 8, shake: this.piNo > 0 ? Math.sin(this.piNo * 38) * 5 : shiver ? Math.sin(t * 90) * 1.5 : 0,
    }
  }
  draw(c: Ctx, w: number, h: number) {
    const k = w / W, { t, calm, shake } = this.clock, px = c.getTransform().a
    this.stale = false
    c.save()
    if (shake > 0) c.translate(Math.sin(t * 71) * shake * 4, Math.cos(t * 83) * shake * 4)
    this.backdrop(c, w, h, px)
    c.scale(k, k)
    const hold = this.mode === 'hold', left = (calm ? CALM_HOLD : HOLD) - this.held
    // The tremble grows until it goes.
    const shiver = hold && !calm && left < SHIVER ? Math.sin(t * 95) * (0.02 + 0.075 * (1 - left / SHIVER)) : 0, a = this.tilt + shiver
    const riding = (s: Side) => onTray(this.place, s) - (this.act && this.place[this.act.c] === s ? 1 : 0)
    drawScales(c, a, this.piPose(shiver, left), { L: riding('L'), R: riding('R') })

    const top = this.drag?.c ?? this.act?.c ?? this.other ?? undefined, all = this.body.map((_, i) => i).filter(i => i !== top), air = (i: number) => !!this.body[i].jump
    // On the trays, the upper rows first so that those below stand in front.
    all.filter(i => this.seat[i] && !air(i)).sort((p, q) => this.seat[q]!.v - this.seat[p]!.v).forEach(i => this.coin(c, i, a, shiver))
    all.filter(i => this.seat[i] && air(i)).forEach(i => this.coin(c, i, a, 0))
    this.body.forEach((_, i) => this.spot(c, i))
    all.filter(i => !this.seat[i] && !air(i)).forEach(i => this.coin(c, i, a, 0))
    all.filter(i => !this.seat[i] && air(i)).forEach(i => this.coin(c, i, a, 0))
    if (top !== undefined) this.coin(c, top, a, 0)
    c.restore()
    const eye: Eye = { cos: 0.28, p: (x, y, z = 0) => ({ x: x * U * k, y: (GROUND + y * U * 0.28 - z * U) * k, f: U * k }) }
    this.bits.draw(c, eye); this.bits.drawWords(c, eye, w, h)
  }
  /** The tent, painted once with a little room round it for the shake. */
  private backdrop(c: Ctx, w: number, h: number, px: number) {
    const m = 8, key = `${w}:${h}:${px}:${this.dark}`, paint = (b: Ctx) => { b.scale((w + 2 * m) / W, (h + 2 * m) / H); drawTent(b, this.dark) }
    if (!this.make) { c.save(); c.translate(-m, -m); paint(c); c.restore(); return }
    if (this.bgKey !== key) { this.bgKey = key; this.bg = this.make(Math.ceil((w + 2 * m) * px), Math.ceil((h + 2 * m) * px)); const b = this.bg.getContext('2d')!; b.scale(px, px); paint(b) }
    c.drawImage(this.bg!, -m, -m, w + 2 * m, h + 2 * m)
  }
  /** A coin's own spot in line: a tub once it is cleared, and its number while it is away. */
  private spot(c: Ctx, i: number) {
    const g = homeAt(i, this.n), tub = this.cleared.has(i)
    if (tub) { c.save(); c.translate(g.x, g.y); drawTub(c); c.restore() }
    if (!this.seat[i]) return
    if (!tub) { c.fillStyle = '#0000001c'; c.beginPath(); c.ellipse(g.x, g.y - 2, 15, 6, 0, 0, 7); c.fill() }
    c.fillStyle = this.dark && !tub ? '#ffffff99' : '#00000080'; c.font = '700 11px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.labels[i], g.x, g.y - 2 - (tub ? TUB - 2 : 0))
  }
  private coin(c: Ctx, i: number, a: number, shiver: number) {
    const { t, calm } = this.clock, b = this.body[i], s = this.seat[i], act = this.act?.c === i ? this.act : null, hold = this.mode === 'hold', cleared = this.cleared.has(i)
    const picked = this.sel === i || this.named === i, puff = hold && !calm ? Math.min(0.08, this.held * 0.2) : 0
    let { x, y } = b
    if (s && shiver) { const q = seatAt(s.side, b.u, b.v, a); x = q.x + Math.sin(t * 80 + i) * 0.7; y = q.y }
    if (!s && !act && !cleared) { const g = homeAt(i, this.n), up = 1 - clamp((g.y - y) / 60, 0, 1); c.globalAlpha = 0.18 * up; c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, g.y, 7 + 7 * up, 2.2 + 2.2 * up, 0, 0, 7); c.fill(); c.globalAlpha = 1 }
    const big = this.drag?.c === i ? 1.2 : act?.spin != null ? 1 + Math.min(1, act.spin * 3) * 0.9 : this.other === i ? 1.2 : 1
    const chase = this.act && !act ? clamp((this.body[this.act.c].x - x) / 60, -1, 1) : null
    c.save(); c.translate(x, y - (picked && !b.jump ? 7 + (calm ? 0 : Math.sin(t * 7) * 1.5) : 0))
    // A flip in the air is about the middle, a lean about the feet.
    if (b.jump?.spin) { c.translate(0, -20); c.rotate(b.rot); c.translate(0, 20) } else c.rotate(b.rot)
    c.scale(big * (1 + b.sq * 0.6 + puff), big * (1 - b.sq + puff * 0.4))
    drawCoin(c, {
      id: i, label: this.labels[i], silver: i >= this.n - this.spare, face: this.faceOf(i), t: calm ? 0 : t, up: b.up, pale: cleared && !act, shut: b.blink < 0 && !hold,
      lx: hold ? 0 : chase ?? (s ? b.look * 0.8 : b.look * 0.5 + clamp((MID - x) / 200, -0.5, 0.5)), ly: hold ? 0 : s ? 0.2 : -0.6,
      ring: picked ? '#7b61ff' : this.other === i ? '#ff6b6b' : undefined, mark: s || act ? undefined : this.marks[i] ?? undefined,
      spin: act?.spin != null ? act.spin * Math.PI * (calm ? 1 : 5) : 0, trick: act ? (act.d === 1 ? 'lead' : 'hollow') : null, step: act && !act.seen && !calm ? t : 0,
    })
    c.restore()
  }
}
export { H, W }
