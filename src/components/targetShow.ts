import { clamp, lerp } from './show/clock'
import { box, copyTo, I, Lens, mix, put, rgb, type Mat, type Mood, type Painter, type V3 } from './show/solid3d'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from './buddies/body'
import { castPainter, modelOf } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'
import type { Frac } from '../lib/target'
import { needleAt, type HandEvent, type Lump, type TargetHand } from '../lib/targetHand'
import { golden, TINTS } from './TargetPieces'

/**
 * Make 24 on a baker's table: lumps of dough you squash together, a stamp that
 * presses the answer in, and Pi's scale, which rings a bell at 24. It shows one
 * hand (src/lib/targetHand.ts), decides nothing, and can join one that has
 * already begun. Pi and the sounds do the same whatever number you make, until
 * the scale has weighed all four. The models are made by src/lab/blender/dough.py.
 */
export type Noise = 'plop' | 'lift' | 'touch' | 'squash' | 'stamp' | 'part' | 'leap' | 'pan' | 'bell' | 'miss' | 'nod' | 'spin' | 'proved' | 'poke'
const tintOf = (l: Lump): V3 => golden(l.from, l.from.map(k => rgb(TINTS[k])))
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }, DAY: Mood = { ...LIGHT, low: rgb('#fff0e2') }
/** A lump of one number, across half. More numbers, more dough. */
const R = 0.56, big = (n: number) => R * Math.cbrt(n)
const LEAN = 0.66, REST = 0.72, SLOTS: readonly V3[] = [[-0.86, 0.09, -0.68], [0.86, 0.09, -0.68], [-0.86, 0.09, 0.76], [0.86, 0.09, 0.76]]
const PLACE: V3 = [-1.12, 1.02, -2.25], PIK = 0.95, SCALE: V3 = [1.12, 0, -2.3], PAN = 1.36, HOOK: V3 = [0.5, 0, -3.15]
const PITCH = 0.78, FOV = 0.5, STEPS = 9, SQUASH = 0.3, STAMP = 0.34
const MUST: readonly V3[] = [[-1.95, 0, 1.4], [1.95, 0, 1.4], [-1.95, 0.3, -1.2], [1.95, 0.3, -1.2], [-1.12, 2.35, -2.25], [1.2, 2.6, -2.3], [0, 2.75, -3.15], [-1.95, 1, -2.25], [1.98, 1.4, -2.3], [0, -0.05, 1.62]]
/** The scale up close, for the weighing: each point of MUST moves to one of these. */
const NEAR: readonly V3[] = [[0, 0, -1.55], [0, 0, -1.55], [0, 0, -1.55], [0, 0, -1.55], [-1.12, 2.5, -2.25], [1.12, 3, -2.3], [0, 2.75, -3.15], [-2.15, 1.6, -2.25], [2.12, 2, -1.7], [0, 0, -1.55]]

/** How wide each number is when it stands 1 high (printed by build.py). */
const WIDE: Record<string, number> = { 0: 0.743, 1: 0.489, 2: 0.765, 3: 0.744, 4: 0.738, 5: 0.663, 6: 0.692, 7: 0.732, 8: 0.706, 9: 0.692, '−': 0.731 }, GAP = 0.09
const wide = (s: string) => [...s].reduce((n, c) => n + WIDE[c], 0) + GAP * (s.length - 1)
interface Mark { ch: string; x: number; y: number; h: number; /** Stretched, for the bar of a fraction. */ w?: number }
/** The numbers on a stamped face of radius 0.6: as big as they fit, a fraction as one over the other with a bar. */
export function marks([n, d]: Frac): Mark[] {
  const row = (s: string, y: number, h: number): Mark[] => { let x = -wide(s) * h / 2; return [...s].map(ch => { const m = { ch, x: x + WIDE[ch] * h / 2, y, h }; x += (WIDE[ch] + GAP) * h; return m }) }
  const top = `${n < 0 ? '−' : ''}${Math.abs(n)}`
  if (d === 1) return row(top, 0, Math.min(0.9, 1.16 / Math.hypot(wide(top), 1)))
  // The far corner of each row must stay on the face: (width / 2)² + (gap + height)² ≤ 0.6².
  const under = String(d), fit = (s: string) => { const a = (wide(s) / 2) ** 2 + 1, b = 0.14, c = 0.07 ** 2 - 0.345; return Math.min(0.46, (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)) }
  const h = fit(top), g = fit(under), bar = Math.min(1, Math.max(0.42, wide(top) * h, wide(under) * g) + 0.1)
  return [...row(top, 0.07 + h / 2, h), { ch: '−', x: 0, y: 0, h: 0.34, w: bar / 0.731 }, ...row(under, -0.07 - g / 2, g)]
}
const turnOf = (v: Frac) => needleAt(v) * Math.PI / 180

interface Body { l: Lump; at: V3; v: V3; sq: number; vs: number; tint: V3; wait: number; /** Not here yet: the squash isn't done. */ hidden: boolean }
interface Joining { a: Body; b: Body; made: Body; t: number; from: V3; way: number; back: boolean; stamped: boolean }
interface Puff { at: V3; v: V3; t: number; c: string; r: number }
/** Something thrown in the air for a 24: a paper chip or a gold star, turning as it falls. */
interface Bit { at: V3; v: V3; t: number; c: string; r: number; chip: boolean; turn: number; live: number }

// 24 gets its own ending. All in seconds from the moment it leaves the board.
/** How long the big jump lasts, and when the needle has settled and the bell goes. */
const FLY = 0.8, BELL = 1.6
/** The bell swings back every BEAT, and strikes three times. The 24 leaves the pan on each. */
const BEAT = 0.41, HOPS = [0.6, 0.36, 0.17] as const
const CHIP = box(0.62, 0.05, 1, 0.05), GOLD = '#ffe27a'

export class TargetShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  on?: (what: Noise, n: number) => void
  /** The needle has settled on what the last lump weighs. */
  onWeighed?: () => void
  private readonly bodies = new Map<number, Body>(); private joins: Joining[] = []; private puffs: Puff[] = []
  private t = 0; private night = -1; private still = 0; private readonly lens = new Lens(); private readonly off: () => void
  private held: number | null = null; private finger: V3 = [0, 0, 0]; private moved = false; private pressed = false; private down0 = [0, 0]
  private needle = turnOf([0, 1]); private spin = 0; private swing = 0; private sv = 0; private sink = 0; private sinkV = 0
  /** The last lump's way up: seconds since it set off, below 0 while it waits. */
  private trip: { id: number; t: number; from: V3; landed: boolean; told: boolean } | null = null
  private mood = 0; private near = 0; private yaw = 0; private turn = 0; private gather = -1; private over = false
  /** Seconds since the bell rang for a 24, or -1; how far the lights are down; the knock of a landing; and a held breath. */
  private win = -1; private dim = 0; private knock = 0; private hold = 0; private bits: Bit[] = []; private trail = 0
  constructor(readonly hand: TargetHand) {
    this.pi.home = [PLACE[0] / PIK, PLACE[1] / PIK, PLACE[2] / PIK]; this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.set('hello'); this.mood = 1.6
    if (hand.proved) this.gather = 0.9
    else hand.lumps.forEach((l, i) => { const b = this.add(l); if (hand.last) this.send(b); else if (!hand.past.length && !hand.ask) { b.at = [b.at[0], 3 + i * 0.7, b.at[2]]; b.wait = i * 0.07 } })
    this.off = hand.on(e => { this.hear(e) })
  }
  close() { this.off() }

  // ---------- what happens ----------
  private home(l: Lump): V3 { const s = SLOTS[l.slot], r = big(l.from.length); return [s[0], s[1] + r * REST, s[2]] }
  private add(l: Lump): Body { const b: Body = { l, at: this.home(l), v: [0, 0, 0], sq: 0, vs: 0, tint: tintOf(l), wait: 0, hidden: false }; this.bodies.set(l.id, b); return b }
  private feel(f: Feel, long = 1.1) { this.pi.set(f); this.mood = long }
  private hear(e: HandEvent) {
    this.still = 0
    if (e.kind === 'pick') { if (this.hand.picked !== null && !this.pressed) this.on?.('lift', 0) }
    else if (e.kind === 'ask') { const b = this.bodies.get(e.b.id); if (b) b.vs -= 4; this.on?.('touch', 0); this.feel('think', 99) }
    else if (e.kind === 'never') this.feel('wait', 0)
    else if (e.kind === 'join' || e.kind === 'undo') {
      const back = e.kind === 'undo'
      // Whatever was still going on is over: nobody waits for a show.
      this.rush(); this.trip = null; this.held = null; this.win = -1; this.bits = []
      if (this.over) { this.over = false; this.pi.crown = false }
      const a = this.bodies.get(e.a.id) ?? this.add(e.a), b = this.bodies.get(e.b.id) ?? this.add(e.b), made = this.bodies.get(e.made.id) ?? this.add(e.made)
      if (!back) made.at = this.home(e.made)
      const d: V3 = back ? [e.a.slot === e.b.slot ? 1 : SLOTS[e.a.slot][0] - SLOTS[e.b.slot][0], 0, SLOTS[e.a.slot][2] - SLOTS[e.b.slot][2]] : [a.at[0] - b.at[0], 0, a.at[2] - b.at[2]]
      a.hidden = b.hidden = made.hidden = true; this.joins.push({ a, b, made, t: 0, from: a.at, way: Math.atan2(-d[2], d[0]), back, stamped: false })
      this.feel(back ? 'oops' : 'wait', back ? 0.7 : 0); if (!back) this.on?.('squash', made.l.from.length); if (this.pi.calm) this.rush()
      if (!back && this.hand.last) this.send(made)
    } else if (e.kind === 'proved') {
      this.rush(); this.trip = null; this.gather = 0; this.on?.('spin', 0)
      for (const b of this.bodies.values()) { b.hidden = false; b.wait = 0 }
    } else if (e.kind === 'wrong') this.feel('oops', 1.6)
  }
  private send(b: Body) { this.trip = { id: b.l.id, t: this.pi.calm ? 9 : -0.95, from: b.at, landed: false, told: false } }
  /** Ends every squash at once. */
  private rush() { for (const j of this.joins) this.finish(j); this.joins = [] }
  private finish(j: Joining) {
    if (j.back) {
      this.bodies.delete(j.made.l.id); j.a.hidden = j.b.hidden = false
      const c = Math.cos(j.way), s = -Math.sin(j.way), at = this.home(j.b.l), far = (big(j.a.l.from.length) + big(j.b.l.from.length)) * 0.9
      if (!this.pi.calm) { j.b.at = [at[0], at[1], at[2]]; j.a.at = [at[0] + c * far, this.home(j.a.l)[1], at[2] + s * far]; j.a.vs = j.b.vs = 3; j.a.v = [c * 3, 2.4, s * 3] } else { j.a.at = this.home(j.a.l); j.b.at = at }
    } else { this.bodies.delete(j.a.l.id); this.bodies.delete(j.b.l.id); j.made.hidden = false; if (!j.stamped) this.press(j) }
  }
  /** The stamp comes down: the number is in. */
  private press(j: Joining) {
    j.stamped = true; j.made.hidden = false; j.made.vs = -5.5; this.on?.('stamp', j.made.l.from.length); const r = big(j.made.l.from.length), at = j.made.at
    if (!this.pi.calm) for (let i = 0; i < 16; i++) { const a = i * 2.4; this.puffs.push({ at: [at[0] + Math.cos(a) * r * 0.75, at[1] - r * 0.1, at[2] + Math.sin(a) * r * 0.75], v: [Math.cos(a) * (0.8 + (i % 3) * 0.35), 0.5 + (i % 4) * 0.2, Math.sin(a) * (0.8 + (i % 3) * 0.35)], t: 0, c: '#fffaf0', r: 0.07 + (i % 3) * 0.02 }) }
    if (!this.hand.ask && !this.hand.last) this.feel('happy', 0.9)
  }

  // ---------- fingers ----------
  private get free() { return !this.hand.last && !this.hand.proved }
  private under(x: number, y: number, aspect: number): Body | null {
    let best: Body | null = null, near = 1
    for (const b of this.bodies.values()) { if (b.hidden) continue; const c = this.lens.see(b.at), d = Math.hypot((x - c.x) * aspect, y - c.y) / (c.s * big(b.l.from.length) * 1.12); if (d < near) { near = d; best = b } }
    return best
  }
  /** The point over the board that a finger is on, at the height of what it holds. */
  private over_(x: number, y: number, high: number): V3 { const e = this.lens.eye, p = this.lens.under(x, y, [0, 0.5, 0]), k = (high - e[1]) / (p[1] - e[1]); return [clamp(e[0] + (p[0] - e[0]) * k, -2.1, 2.1), high, clamp(e[2] + (p[2] - e[2]) * k, -1.6, 1.7)] }
  hover(x: number) { this.turn = (x - 0.5) * -0.14; this.still = 0 }
  down(x: number, y: number, aspect: number) {
    this.still = 0; this.moved = false; this.down0 = [x, y]
    const pi = this.lens.see(PLACE); if (Math.hypot((x - pi.x) * aspect, y - pi.y) / pi.s < 0.62) { this.on?.('poke', 0); if (!this.over) this.feel('giggle', 1.5); return }
    if (!this.free) return
    const b = this.under(x, y, aspect); if (!b) { this.hand.never(); return }
    // Tapping one and then another does the same as carrying it there.
    const { picked } = this.hand; if (picked !== null && picked !== b.l.id) { this.hand.touch(picked, b.l.id); return }
    if (this.hand.ask) this.hand.never()
    this.held = b.l.id; this.finger = this.over_(x, y, b.at[1] + 0.3); b.vs += 2.5; this.on?.('lift', 0)
  }
  move(x: number, y: number, aspect: number) {
    if (this.held === null) return
    this.still = 0; const b = this.bodies.get(this.held); if (!b) return
    if (Math.hypot((x - this.down0[0]) * aspect, y - this.down0[1]) > 0.025) this.moved = true
    this.finger = this.over_(x, y, this.home(b.l)[1] + 0.3)
  }
  up() {
    const id = this.held; this.held = null; if (id === null) return
    const b = this.bodies.get(id); if (!b) return
    if (!this.moved) { this.pressed = true; this.hand.tap(id); this.pressed = false; return }
    const t = this.target(b); if (t) this.hand.touch(id, t.l.id); else this.hand.pick(null)
  }
  cancel() { this.held = null }
  /** The lump that what you hold would land on. */
  private target(b: Body): Body | null {
    let best: Body | null = null, near = 1e9
    for (const o of this.bodies.values()) { if (o === b || o.hidden) continue; const d = Math.hypot(o.at[0] - this.finger[0], o.at[2] - this.finger[2]); if (d < (big(o.l.from.length) + big(b.l.from.length)) * 1.02 && d < near) { near = d; best = o } }
    return best
  }

  // ---------- time ----------
  get resting() { return this.pi.calm && this.still > 0.7 }
  get quiet() { return this.still > 3 && this.held === null && !this.trip && !this.joins.length && !this.over }
  doze(asleep: boolean) { this.still = 0; if (!this.over) this.pi.set(asleep ? 'sleep' : 'wait') }
  /** A 24 you made yourself. One that Pi shows you gets a nod. */
  private get grand() { return !!this.trip && this.hand.hit && !this.hand.watching }
  update(dt: number) {
    // The blink where everything stands still, so a hit lands.
    if (this.hold > 0) { this.hold -= dt; dt *= 0.06 }
    const { pi, hand } = this, calm = pi.calm, soft = (k: number) => (calm ? 1 : 1 - Math.exp(-k * dt)), h = Math.min(dt, 1 / 40)
    this.t += dt; this.still += dt
    if (this.mood > 0 && (this.mood -= dt) <= 0 && !this.over) pi.set(hand.ask ? 'think' : 'wait')
    const sky = +this.dark; if (this.night < 0) this.night = sky; if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, soft(3)) }
    this.yaw = lerp(this.yaw, calm ? 0 : this.turn, soft(3))
    for (const j of this.joins) { j.t += dt; if (!j.back && !j.stamped && j.t > this.reach(j) + SQUASH + STAMP * 0.45) this.press(j) }
    for (const j of this.joins.filter(q => q.t > (q.back ? SQUASH * 0.7 : this.reach(q) + SQUASH + STAMP))) { this.joins.splice(this.joins.indexOf(j), 1); if (j.back) this.on?.('part', 0); this.finish(j) }
    this.lumps(dt, h, soft)
    for (const p of this.puffs) { p.t += dt; p.v = [p.v[0] * (1 - 3 * h), p.v[1] - 1.6 * h, p.v[2] * (1 - 3 * h)]; p.at = [p.at[0] + p.v[0] * dt, Math.max(0.1, p.at[1] + p.v[1] * dt), p.at[2] + p.v[2] * dt] }
    this.puffs = this.puffs.filter(p => p.t < 0.7)
    for (const p of this.bits) { p.t += dt; if (p.t < 0) continue; const slow = 1 - (p.chip ? 1.9 : 2.6) * h; p.v = [p.v[0] * slow, p.v[1] * slow - (p.chip ? 3.4 : 2.2) * h, p.v[2] * slow]; p.at = [p.at[0] + p.v[0] * dt, Math.max(0.12, p.at[1] + p.v[1] * dt), p.at[2] + p.v[2] * dt] }
    this.bits = this.bits.filter(p => p.t < p.live)
    this.dim = lerp(this.dim, this.grand && this.trip!.t > -0.35 ? (this.win < 0 ? 0.62 : 0.4) : 0, soft(this.win < 0 ? 4 : 9)); this.knock = calm ? 0 : this.knock * Math.exp(-7 * dt)
    this.weigh(dt, h)
    const see = this.trip && this.trip.t > 0 ? this.flight()[0] : this.held !== null ? this.bodies.get(this.held)?.at : null
    pi.look = see ? [clamp((see[0] - PLACE[0]) * 0.6, -1, 1), clamp((see[1] - PLACE[1]) * 0.6, -0.9, 0.9)] : [0.25, -0.5]; pi.yaw = this.trip && !this.over ? 0.5 : 0.12; pi.update(dt)
    this.near = lerp(this.near, calm ? 0 : +(!!this.trip && this.trip.t > 0.4), soft(3.2))
  }
  /** How long one lump takes to get to the other. */
  private reach(j: Joining) { const d = Math.hypot(j.from[0] - j.b.at[0], j.from[2] - j.b.at[2]); return d > (big(j.a.l.from.length) + big(j.b.l.from.length)) * 1.15 ? 0.22 : 0.02 }
  private lumps(dt: number, h: number, soft: (k: number) => number) {
    const { hand, pi: { calm } } = this, ask = hand.ask
    for (const b of this.bodies.values()) {
      if (b.hidden || this.trip?.id === b.l.id) { if (calm) b.sq = b.vs = 0; else if (!b.hidden) { b.vs += (-b.sq * 260 - b.vs * 13) * h; b.sq = clamp(b.sq + b.vs * h, -0.42, 0.34) } continue }
      let to = this.home(b.l), want = 0
      if (this.gather >= 0) { const a = this.gather * 9 + b.l.slot * 1.57, r = 1.05 * Math.max(0, 1 - this.gather / 0.9); to = [Math.cos(a) * r, 0.9 + this.gather, Math.sin(a) * r * 0.8] }
      else if (this.held === b.l.id) { to = this.finger; want = 0.1; const t = this.moved ? this.target(b) : null; if (t && t.sq > -0.1) t.vs -= 30 * h }
      else if (ask?.a.id === b.l.id) { const o = this.bodies.get(ask.b.id)!, dx = b.at[0] - o.at[0], dz = b.at[2] - o.at[2], l = Math.hypot(dx, dz) || 1, r = (big(b.l.from.length) + big(o.l.from.length)) * 0.86, side = Math.abs(dx) < 0.05 && Math.abs(dz) < 0.05 ? [1, 0] : [dx / l, dz / l]; to = [o.at[0] + side[0] * r, to[1], o.at[2] + side[1] * r] }
      else if (this.hand.picked === b.l.id) { to = [to[0], to[1] + 0.24 + (calm ? 0 : Math.sin(this.t * 5) * 0.03), to[2]]; want = 0.07 }
      if (b.wait > 0) { b.wait -= dt; continue }
      const free = b.at[1] > to[1] + 0.02 && this.held !== b.l.id && this.gather < 0 && this.hand.picked !== b.l.id
      if (calm) { b.at = to; b.sq = want; b.vs = 0; continue }
      if (free) {
        // Falls and flops: soft things don't bounce, they spread.
        b.v = [b.v[0], b.v[1] - 17 * h, b.v[2]]; const y = b.at[1] + b.v[1] * h; b.at = [lerp(b.at[0], to[0], soft(9)), Math.max(to[1], y), lerp(b.at[2], to[2], soft(9))]
        if (y <= to[1]) { if (b.v[1] < -1.5) { b.vs += b.v[1] * 1.3; this.on?.('plop', b.l.from.length) } b.v = [0, 0, 0] }
      } else { const was = b.at; b.at = mix(b.at, to, soft(this.held === b.l.id ? 26 : 13)); b.v = [0, 0, 0]; if (this.held === b.l.id) want += clamp(Math.hypot(b.at[0] - was[0], b.at[2] - was[2]) / Math.max(dt, 0.004) * -0.02, -0.12, 0) }
      b.vs += ((want - b.sq) * 260 - b.vs * 13) * h; b.sq = clamp(b.sq + b.vs * h, -0.38, 0.3)
    }
    if (this.gather >= 0) {
      this.gather += calm ? 9 : dt
      if (this.gather > 0.9 && hand.proved) {
        this.gather = -1; this.bodies.clear(); const l: Lump = { id: -1, expr: '', value: hand.proved, slot: 0, from: [0, 1, 2, 3] }, b = this.add(l)
        b.at = [0, 1.8, 0]; b.vs = -5; this.trip = { id: -1, t: calm ? 9 : -0.15, from: b.at, landed: false, told: false }; this.on?.('squash', 4)
      }
    }
  }
  private flight(): [V3, number] {
    const t = this.trip!, b = this.bodies.get(t.id)!, grand = this.grand, u = clamp(t.t / (grand ? FLY : 0.55), 0, 1), to: V3 = [SCALE[0], SCALE[1] + (PAN - this.sink) + big(b.l.from.length) * REST + 0.02, SCALE[2]], from = t.from
    return [[lerp(from[0], to[0], u), lerp(from[1], to[1], u) + 4 * (grand ? 1.15 : 0.4) * u * (1 - u) + this.hop, lerp(from[2], to[2], u)], u]
  }
  /** How high the 24 is above the pan, dancing to the bell. */
  private get hop() { const k = Math.floor(this.win / BEAT), x = this.win / BEAT - k; return this.win < 0 || this.pi.calm ? 0 : 4 * (HOPS[k] ?? 0) * x * (1 - x) }
  /** Paper from both sides of the scale and stars out of the middle. */
  private shower() {
    for (let i = 0; i < 44; i++) { const side = i % 2 ? 1 : -1, a = i * 2.4; this.bits.push({ at: [SCALE[0] - 0.9 + side * 1.1, 0.9, SCALE[2] - 0.5], v: [side * (0.5 + (i % 5) * 0.42) + Math.sin(a) * 0.5 - 0.5, 4.6 + (i % 7) * 0.5, Math.cos(a) * 1.1 + 0.5], t: -(i % 4) * 0.03 - (i > 27 ? 2 * BEAT : 0), c: [...TINTS, '#cdb8ff', GOLD][i % 6], r: 0.075 + (i % 3) * 0.015, chip: true, turn: a, live: 2.6 }) }
    this.stars(14, 3.4)
  }
  private stars(n: number, speed: number) { const [x, y, z] = this.flight()[0]; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + n; this.bits.push({ at: [x + Math.cos(a) * 0.7, y + Math.sin(a) * 0.7, z + 0.2], v: [Math.cos(a) * speed, Math.sin(a) * speed + 0.6, 0.5], t: 0, c: GOLD, r: 0.13 + (i % 2) * 0.05, chip: false, turn: a, live: 0.95 }) } }
  /** Up onto the pan, and what the needle says about it. */
  private weigh(dt: number, h: number) {
    const t = this.trip, { calm } = this.pi, b = t ? this.bodies.get(t.id) : undefined, value: Frac = t?.landed && b ? b.l.value : [0, 1], to = turnOf(value)
    if (calm) { this.needle = to; this.spin = 0; this.sink = t?.landed ? 0.1 : 0 } else {
      this.spin += ((to - this.needle) * (this.grand ? 130 : 70) - this.spin * (this.grand ? 10 : 6.5)) * h; this.needle += this.spin * h; this.sinkV += (((t?.landed ? 0.1 : 0) - this.sink) * 300 - this.sinkV * 12) * h; this.sink += this.sinkV * h
      this.sv += (-this.swing * 60 - this.sv * 1.1) * h; this.swing += this.sv * h
    }
    if (!t || !b) return
    const was = t.t; t.t += dt
    const { grand } = this
    // It crouches before the big jump.
    if (grand && !calm && !b.hidden && t.t > -0.3 && t.t < 0) b.vs -= 75 * h
    if (!b.hidden && was < 0 && t.t >= 0) { t.from = b.at; b.vs += grand ? 9 : 4; this.on?.('leap', +grand); if (grand && !calm) this.flour(b, 20, 1.4); this.feel('aha', 99) }
    if (t.t < 0) return
    if (!t.landed && t.t >= (grand ? FLY : 0.55)) {
      t.landed = true; b.vs = grand ? -11 : -6; this.sinkV = grand ? 8 : 3; this.on?.('pan', +grand)
      if (grand && !calm) { this.knock = 1; this.hold = 0.07; this.sv += 1.6; this.pi.set('shock'); this.mood = 99; b.at = this.flight()[0]; this.flour(b, 44, 2.5) }
    }
    if (this.win >= 0) {
      const beat = Math.floor(this.win / BEAT); this.win += dt; const now = Math.floor(this.win / BEAT)
      // Back down on the beat, just as the bell strikes again.
      if (now > beat && now <= HOPS.length && !calm) { b.vs = -7 + now * 1.5; this.sinkV = 4 - now; this.knock = 0.5 / now; if (now < HOPS.length) { this.stars(8, 2.6) } }
    }
    b.at = this.flight()[0]
    if (grand && !calm && !t.landed && (this.trail += dt) > 0.028) { this.trail = 0; const a = this.t * 40; this.bits.push({ at: [b.at[0] + Math.cos(a) * 0.4, b.at[1] + Math.sin(a) * 0.4, b.at[2] - 0.3], v: [Math.cos(a) * 0.4, -0.3, 0], t: 0, c: GOLD, r: 0.11, chip: false, turn: a, live: 0.6 }) }
    if (!t.told && t.t > (grand ? BELL : 1.75)) {
      t.told = true; this.over = true; const off = Math.abs(value[0] / value[1] - 24), { hand } = this
      if (hand.watching) { this.pi.set('happy'); this.on?.('nod', 0) }
      else if (hand.proved) { this.pi.set('proud'); this.on?.('proved', 0) }
      else if (hand.hit) { this.win = 0; this.on?.('bell', 0); this.pi.set('party'); if (!calm) { this.hold = 0.06; this.knock = 0.8; this.sv = 11; b.vs += 8; this.shower() } }
      else { this.pi.set(off <= 2 ? 'oops' : 'dizzy'); this.on?.('miss', 0) }
      this.onWeighed?.()
    }
  }

  /** Flour thrown out in a ring from under a lump. */
  private flour(b: Body, n: number, speed: number) { const r = big(b.l.from.length); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = speed * (0.8 + (i % 3) * 0.25); this.puffs.push({ at: [b.at[0] + Math.cos(a) * r * 0.8, b.at[1] - r * 0.6, b.at[2] + Math.sin(a) * r * 0.8], v: [Math.cos(a) * k, 0.5 + (i % 4) * 0.25, Math.sin(a) * k], t: 0, c: '#fffaf0', r: 0.05 + (i % 4) * 0.022 }) } }

  // ---------- the picture ----------
  /** How the last lump is turned: head over heels on the way up, then side to side with the bell. */
  private pose(b: Body): [number, number] {
    if (!this.grand || this.trip!.id !== b.l.id || this.pi.calm || this.trip!.t < 0) return [0, 0]
    const u = clamp(this.trip!.t / FLY, 0, 1); return [u < 1 ? u * u * (3 - 2 * u) * Math.PI * 2 : 0, this.win < 0 ? 0 : Math.sin(this.win / BEAT * Math.PI) * 0.2 * Math.exp(-this.win * 0.9)]
  }
  private dough(P: Pen, b: Body, m?: Mat) {
    const r = big(b.l.from.length), wob = this.pi.calm ? 0 : Math.sin(this.t * 1.7 + b.l.id) * 0.006, sq = b.sq + wob, up = this.hand.picked === b.l.id || this.held === b.l.id, at = this.hand.focus === b.l.id && !this.hand.over
    const [flip, sway] = this.pose(b), lit = this.win >= 0 && this.trip?.id === b.l.id ? (this.pi.calm ? 1 : Math.min(1, this.win * 8)) : 0, tint = lit ? mix(b.tint, rgb('#ffc93a'), lit * 0.75) : b.tint
    const M = m ?? put(put(I, b.at[0], b.at[1], b.at[2], flip, 0, sway + (up && !this.pi.calm ? Math.sin(this.t * 7) * 0.03 : 0)), 0, -r * REST, 0, 0, 0, 0, r * (1 - sq * 0.5), r * (1 + sq), r * (1 - sq * 0.5)), L = put(M, 0, REST, 0), glow = lit ? { glow: 0.12 + 0.1 * lit, shine: 1 } : up ? { glow: 0.1 } : undefined
    // Where the keyboard is: a violet ring on the board.
    if (at) P.draw('egg', put(I, b.at[0], SLOTS[0][1], b.at[2], 0, 0, 0, r * 1.22, 0.03, r * 1.22), '#7b61ff', { shadow: false, glow: 0.4 })
    P.draw('lump', L, tint, glow); this.face(P, L, b.l.value, tint)
  }
  private face(P: Pen, L: Mat, v: Frac, tint: V3) { const F = put(L, 0, Math.cos(LEAN) * 0.674, Math.sin(LEAN) * 0.674, LEAN - Math.PI / 2); for (const k of marks(v)) P.draw(k.ch === '−' ? 'nminus' : `n${k.ch}`, put(F, k.x, k.y, 0, 0, 0, 0, k.w ? k.w : k.h, k.h, k.w ? 1 : k.h), tint, { shadow: false }) }
  /** Two lumps on their way to being one. */
  private joining(P: Pen, j: Joining) {
    const { a, b, made } = j, ready = j.back ? 0 : this.reach(j), t = j.t - ready
    if (t < 0) { const u = clamp(j.t / ready, 0, 1), far = (big(a.l.from.length) + big(b.l.from.length)) * 0.95, to: V3 = [b.at[0] + Math.cos(j.way) * far, a.at[1], b.at[2] - Math.sin(j.way) * far]; const p = mix(j.from, to, u * u * (3 - 2 * u)); a.at = [p[0], p[1] + Math.sin(u * Math.PI) * 0.35, p[2]]; this.dough(P, a); this.dough(P, b); return }
    if (j.stamped) { this.stampAt(P, made, t - SQUASH); return }
    const u = clamp(t / (j.back ? SQUASH * 0.7 : SQUASH), 0, 1), k = Math.round((j.back ? 1 - u : u) * (STEPS - 1)), small = Math.min(a.l.from.length, b.l.from.length), n = Math.max(a.l.from.length, b.l.from.length) / small, aBig = a.l.from.length >= b.l.from.length, s = big(small)
    const name = `join${n}${k}`, hd = modelOf(name); if (!hd) return
    const go = k / (STEPS - 1), e = go * go, home = this.home(made.l), A: V3 = [b.at[0] + Math.cos(j.way) * (big(a.l.from.length) + big(b.l.from.length)) * 0.9, 0, b.at[2] - Math.sin(j.way) * (big(a.l.from.length) + big(b.l.from.length)) * 0.9], w = a.l.from.length / (a.l.from.length + b.l.from.length), c: V3 = [lerp(lerp(b.at[0], A[0], w), home[0], e), 0, lerp(lerp(b.at[2], A[2], w), home[2], e)]
    const floor = REST * lerp(Math.cbrt(n), Math.cbrt(n + 1), go), m = put(I, c[0], SLOTS[0][1] + floor * s, c[2], 0, j.way + (aBig ? Math.PI : 0), 0, s), first = aBig ? a : b, second = aBig ? b : a, seam = (Math.cbrt(n) - (Math.cbrt(n) + 1) * 0.98 / (n + 1)) * (1 - go)
    for (const [o, from, to] of [[first, -9, seam], [second, seam, 9]] as const) { const tint = mix(o.tint, made.tint, go); P.draw(name, m, tint, { slice: { by: [hd.half, 0, 0, hd.mid[0]], from, to, inside: tint } }) }
    if (!j.back && u > 0.6) this.stampAt(P, made, t - SQUASH)
  }
  private stampAt(P: Pen, b: Body, t: number) {
    const u = clamp(t / STAMP, -0.4, 1), hit = 0.45, up = u < hit ? ((hit - u) / hit) ** 2 * 1.3 : ((u - hit) / (1 - hit)) ** 2 * 2.6, r = big(b.l.from.length), L = put(I, ...b.at, 0, 0, 0, r)
    P.draw('stamp', put(L, 0, Math.cos(LEAN) * (0.7 + up), Math.sin(LEAN) * (0.7 + up), LEAN), '#ffffff', { shine: 0.5 })
  }
  /** Beams of light behind the 24, slowly turning. */
  private rays(P: Pen) {
    if (this.win < 0) return
    const { calm } = this.pi, grow = calm ? 1 : 1 - Math.exp(-this.win * 7), T = calm ? 0 : this.win, C = put(I, SCALE[0], PAN + 0.62, SCALE[2] - 0.75, -0.42)
    for (let i = 0; i < 12; i++) {
      // They fade out before they would reach the table.
      const long = 7 * grow, a = i * Math.PI / 6 + T * 0.35, R = put(C, 0, 0, 0, 0, 0, a), high = clamp(Math.cos(a) * 1.6 + 1, 0, 1); if (high < 0.02) continue
      P.draw('cone', put(R, 0, long, -(i % 2) * 0.02, 0, 0, Math.PI, long * (i % 2 ? 0.07 : 0.12), long, 0.01), i % 2 ? '#fff4d6' : '#ffd9a0', { glow: 1, shine: 0, shadow: false, alpha: 0.42 * high }) }
  }
  private solids(P: Pen) {
    const n = this.night, T = this.pi.calm ? 0 : this.t, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n), white = tint('#ffffff', '#e2d4f0')
    const hill = (at: V3, s: V3, a: string, b: string) => { P.draw('orb', put(I, at[0], at[1], at[2], 0, 0, 0, s[0], s[1], s[2]), tint(a, b), { shine: 0.05, shadow: false }) }
    hill([-4.6, -3.2, -10], [5, 3.6, 2], '#ffd9c2', '#a07ab0'); hill([4.4, -3.6, -9.4], [5.4, 3.9, 2], '#ffe7ae', '#b894a8'); hill([0, -6.2, -4], [11, 4.4, 9], '#ffeacb', '#a98bb8')
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.6 + T * 0.05 + 1) % 11) - 5.5, 1.9 + (i % 2) * 0.8, -11, 0, 0, 0, 0.8), tint('#ffffff', '#c9b2d8'), { shadow: false })
    P.draw('linen', put(I, 0, 0, -0.7, 0, 0, 0, 0.88, 1, 0.98), white)
    P.draw('board', put(I, 0, 0, 0.1), white); P.draw('pin', put(I, -0.1, 0.17, -1.5, 0, 0.05, Math.PI / 2, 1), white)
    // Pi stands on a stool behind the table's edge; the scale is beside it.
    const S = put(I, ...SCALE); P.draw('scale', S, white, { shine: 0.6 }); P.draw('pan', put(S, 0, PAN - this.sink, 0), white, { shine: 0.6 })
    const D = put(S, 0, 0.62, 0.61); P.draw('ticks', D, white, { shadow: false }); P.draw('needle', put(D, 0, 0, 0.02, 0, 0, -this.needle, 0.66, 0.66, 1), '#ffffff', { shadow: false })
    const beat = this.win < 0 ? 0 : this.pi.calm ? 0.5 : Math.exp(-(this.win % BEAT) * 6) * +(this.win < BEAT * 3)
    for (const k of marks([24, 1])) P.draw(`n${k.ch}`, put(D, k.x * 0.21, 0.31, 0, 0, 0, 0, k.h * (0.21 + beat * 0.05)), '#ffffff', { shadow: false, glow: beat * 0.5 })
    const H = put(I, ...HOOK, 0, Math.PI, 0, 1.15); P.draw('hook', H, white); const B = put(H, 0.55, 1.95, 0, 0, 0, this.swing, 1.05); P.draw('bell', B, '#ffffff', { shine: 2 }); P.draw('clapper', put(B, 0, 0, 0, 0, 0, clamp(this.sv * -0.06, -0.4, 0.4)), '#ffffff', { shine: 1 }); P.draw('bow', put(H, 0.55, 1.98, -0.08, 0, Math.PI), white)
    this.pi.draw(P, put(I, 0, 0, 0, 0, 0, 0, PIK))
    for (const b of this.bodies.values()) if (!b.hidden) this.dough(P, b)
    for (const j of this.joins) this.joining(P, j)
    this.rays(P)
    for (const p of this.bits) if (p.t > 0) { const go = Math.min(1, p.t * 9) * Math.min(1, (p.live - p.t) * 4), a = p.turn + p.t * 7; P.draw(p.chip ? CHIP : 'star', p.chip ? put(I, ...p.at, a, p.turn, a * 0.6, p.r * go) : put(I, ...p.at, 0, 0, a * 0.4, p.r * go), p.c, { shadow: false, glow: p.chip ? 0.3 : 0.85 }) }
    for (const p of this.puffs) if (p.t < 0.7) P.draw('egg', put(I, ...p.at, 0, 0, 0, p.r * (1 - Math.max(0, p.t) / 0.7)), p.c, { shadow: false, glow: 0.35 })
  }
  /** Far enough back that everything in MUST is in the picture, whatever its shape. */
  aim(aspect: number) {
    const pitch = lerp(PITCH, 0.42, this.near), s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], back: V3 = [s * cp, sp, c * cp]
    const must = this.near < 0.02 ? [...MUST] : MUST.map((p, i) => mix(p, NEAR[i], this.near)), sides: [V3, number][] = [[[c, 0, -s], Math.tan(FOV / 2) * aspect * 0.97], [[-s * sp, cp, -c * sp], Math.tan(FOV / 2) * 0.97]], edge = ([way, t]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, way) + t * dot(p, back)))
    // The last lump stays in the picture the whole way up.
    const up = this.trip && this.bodies.get(this.trip.id); if (up) { const r = big(up.l.from.length) * (1.06 + Math.max(up.sq * 1.5, up.sq * -0.6)); for (const k of [r, -r]) must.push([up.at[0] + k, up.at[1], up.at[2]], [up.at[0], up.at[1] + k, up.at[2]], [up.at[0], up.at[1], up.at[2] + k]) }
    const least = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1]))), at: [number, number, number] = [0, 0, 0]
    // The middle of what must be seen, each way.
    for (const q of sides) { const m = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * m }
    // A knock pushes the camera back and shakes it, so nothing leaves the picture.
    at[1] += Math.sin(this.t * 55) * 0.05 * this.knock
    this.lens.look(at, this.yaw, pitch, least * (1 + this.knock * 0.05), FOV, aspect)
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height, k = Math.max(this.night, this.dim), m = (a: V3, b: V3) => mix(a, b, k)
    this.aim(w / h); this.solids(P)
    P.flush(this.lens, W, H, { sun: m(DAY.sun, NIGHT.sun), sky: m(DAY.sky, NIGHT.sky), floor: m(DAY.floor, NIGHT.floor), top: m(DAY.top, NIGHT.top), low: m(DAY.low, NIGHT.low), light: DAY.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}
