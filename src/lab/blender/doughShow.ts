import { clamp, lerp } from '../../components/show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { addModels, castPainter } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import type { Frac } from '../../lib/target'
import { type DoughHand, type HandEvent, type Lump } from './doughHand'
import bin from './dough.bin?url'

/**
 * Make 24 on a baker's table, for the lab: lumps of dough you squash together,
 * a stamp that presses the answer in, and Pi's scale, which rings a bell at
 * 24. It shows one hand (doughHand.ts) and decides nothing. With `stage` only
 * Pi, the scale and the bell are here, and the board is on the page.
 * Models: dough.py.
 */
export type Noise = 'plop' | 'lift' | 'touch' | 'squash' | 'stamp' | 'split' | 'leap' | 'pan' | 'bell' | 'near' | 'far' | 'poke' | 'gather'
export const TINTS = ['#8fd3ff', '#ff9fc0', '#ffd873', '#93e0b6'] as const
/** One number keeps its flavour; the more that's kneaded in, the more golden, so nothing goes grey. */
export function tintOf(l: Lump): V3 { const n = l.from.length, c = l.from.reduce<V3>((s, k) => { const q = rgb(TINTS[k]); return [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n] }, [0, 0, 0]); return mix(c, rgb('#ffcb7d'), [0, 0, 0.5, 0.72, 0.92][n]) }
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }, DAY: Mood = { ...LIGHT, low: rgb('#fff0e2') }
/** A lump of one number, across half. More numbers, more dough. */
const R = 0.56, big = (n: number) => R * Math.cbrt(n)
const LEAN = 0.66, REST = 0.72, SLOTS: readonly V3[] = [[-0.86, 0.09, -0.68], [0.86, 0.09, -0.68], [-0.86, 0.09, 0.76], [0.86, 0.09, 0.76]]
const PLACE: V3 = [-1.12, 1.02, -2.25], PIK = 0.95, SCALE: V3 = [1.12, 0, -2.3], PAN = 1.36, HOOK: V3 = [0.5, 0, -3.15]
const PITCH = 0.78, FOV = 0.5, STEPS = 9, SQUASH = 0.3, STAMP = 0.34
const MUST: readonly V3[] = [[-1.95, 0, 1.4], [1.95, 0, 1.4], [-1.95, 0.3, -1.2], [1.95, 0.3, -1.2], [-1.12, 2.35, -2.25], [1.2, 2.6, -2.3], [0, 2.75, -3.15], [-1.95, 1, -2.25], [1.98, 1.4, -2.3], [0, -0.05, 1.62]]
const MUST_STAGE: readonly V3[] = [[-1.12, 2.3, -2.25], [1.12, 3, -2.3], [0, 2.75, -3.15], [-1.95, 1, -2.25], [2.12, 2, -1.7], [0, 0, -1.55]]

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
/** The needle turns 20 degrees for the first 1 away from 24, and 20 more each time that doubles. */
export const needleAt = ([n, d]: Frac) => { const off = n / d - 24, a = Math.abs(off); return Math.sign(off) * Math.min(120, a <= 1 ? a * 20 : 20 + 20 * Math.log2(a)) * Math.PI / 180 }

interface Body { l: Lump; at: V3; v: V3; sq: number; vs: number; tint: V3; wait: number; /** Not here yet: the squash isn't done. */ hidden: boolean }
interface Joining { a: Body; b: Body; made: Body; t: number; from: V3; way: number; back: boolean; stamped: boolean }
interface Puff { at: V3; v: V3; t: number; c: string; r: number }

const heads = new Map<string, { half: number; mid: readonly [number, number, number] }>()
let asked: Promise<void> | null = null
/** Fetches the models once, and keeps each one's middle and size, which cutting one in two colours needs. */
export const loadDough = () => asked ??= fetch(bin).then(r => r.arrayBuffer()).then(b => {
  addModels(b); for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, new DataView(b).getUint32(0, true)))) as { name: string; half: number; mid: [number, number, number] }[]) heads.set(m.name, m)
}).catch((e: Error) => { asked = null; throw e })

export class DoughShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  on?: (what: Noise, n: number) => void
  /** The needle has settled on what the last lump weighs. */
  onWeighed?: () => void
  private readonly bodies = new Map<number, Body>(); private joins: Joining[] = []; private puffs: Puff[] = []
  private t = 0; private night = -1; private still = 0; private readonly lens = new Lens(); private readonly off: () => void
  private held: number | null = null; private finger: V3 = [0, 0, 0]; private moved = false; private picked: number | null = null; private down0 = [0, 0]
  private needle = needleAt([0, 1]); private spin = 0; private swing = 0; private sv = 0; private sink = 0; private sinkV = 0
  /** The last lump's way up: seconds since it set off, below 0 while it waits. */
  private trip: { id: number; t: number; from: V3; landed: boolean; told: boolean } | null = null
  private mood = 0; private near = 0; private yaw = 0; private turn = 0; private gather = -1; private over = false
  constructor(readonly hand: DoughHand, private readonly stage = false) {
    this.pi.home = [PLACE[0] / PIK, PLACE[1] / PIK, PLACE[2] / PIK]; this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.set('hello'); this.mood = 1.6
    hand.lumps.forEach((l, i) => { const b = this.add(l); if (!stage) { b.at = [b.at[0], 3 + i * 0.7, b.at[2]]; b.wait = i * 0.07 } })
    this.off = hand.on(e => { this.hear(e) })
  }
  close() { this.off() }

  // ---------- what happens ----------
  private tint(l: Lump): V3 { return tintOf(l) }
  private home(l: Lump): V3 { const s = SLOTS[l.slot], r = big(l.size); return [s[0], s[1] + r * REST, s[2]] }
  private add(l: Lump): Body { const b: Body = { l, at: this.home(l), v: [0, 0, 0], sq: 0, vs: 0, tint: this.tint(l), wait: 0, hidden: false }; this.bodies.set(l.id, b); return b }
  private feel(f: Feel, long = 1.1) { this.pi.set(f); this.mood = long }
  private hear(e: HandEvent) {
    this.still = 0
    if (e.kind === 'ask') { this.picked = null; const b = this.bodies.get(e.b.id); if (b) b.vs -= 4; this.on?.('touch', 0); this.feel('think', 99) }
    else if (e.kind === 'never') this.feel('wait', 0)
    else if (e.kind === 'join' || e.kind === 'undo') {
      const back = e.kind === 'undo'
      // Whatever was still going on is over: nobody waits for a show.
      this.rush(); this.trip = null; this.picked = this.held = null
      if (this.over) { this.over = false; this.pi.crown = false }
      const a = this.bodies.get(e.a.id) ?? this.add(e.a), b = this.bodies.get(e.b.id) ?? this.add(e.b), made = this.bodies.get(e.made.id) ?? this.add(e.made)
      if (!back) made.at = this.home(e.made)
      const d: V3 = back ? [e.a.slot === e.b.slot ? 1 : SLOTS[e.a.slot][0] - SLOTS[e.b.slot][0], 0, SLOTS[e.a.slot][2] - SLOTS[e.b.slot][2]] : [a.at[0] - b.at[0], 0, a.at[2] - b.at[2]]
      a.hidden = b.hidden = made.hidden = true; this.joins.push({ a, b, made, t: 0, from: a.at, way: Math.atan2(-d[2], d[0]), back, stamped: false })
      this.feel(back ? 'oops' : 'wait', back ? 0.7 : 0); if (this.pi.calm || this.stage) this.rush()
      if (!back && this.hand.last) this.send(made)
    } else if (e.kind === 'proved') {
      this.rush(); this.gather = 0; this.on?.('gather', 0)
      for (const b of this.bodies.values()) { b.hidden = false; b.wait = 0 }
    } else if (e.kind === 'wrong') this.feel('oops', 1.6)
  }
  private send(b: Body) { this.trip = { id: b.l.id, t: this.pi.calm ? 9 : this.stage ? -0.25 : -0.95, from: b.at, landed: false, told: false } }
  /** Ends every squash at once. */
  private rush() { for (const j of this.joins) this.finish(j); this.joins = [] }
  private finish(j: Joining) {
    if (j.back) {
      this.bodies.delete(j.made.l.id); j.a.hidden = j.b.hidden = false
      const c = Math.cos(j.way), s = -Math.sin(j.way), at = this.home(j.b.l), far = (big(j.a.l.size) + big(j.b.l.size)) * 0.9
      if (!this.pi.calm) { j.b.at = [at[0], at[1], at[2]]; j.a.at = [at[0] + c * far, this.home(j.a.l)[1], at[2] + s * far]; j.a.vs = j.b.vs = 3; j.a.v = [c * 3, 2.4, s * 3] } else { j.a.at = this.home(j.a.l); j.b.at = at }
    } else { this.bodies.delete(j.a.l.id); this.bodies.delete(j.b.l.id); j.made.hidden = false; if (!j.stamped) this.press(j) }
  }
  /** The stamp comes down: the number is in. */
  private press(j: Joining) {
    j.stamped = true; j.made.hidden = false; j.made.vs = -5.5; if (this.stage) return
    this.on?.('stamp', j.made.l.size); const r = big(j.made.l.size), at = j.made.at
    if (!this.pi.calm) for (let i = 0; i < 16; i++) { const a = i * 2.4; this.puffs.push({ at: [at[0] + Math.cos(a) * r * 0.75, at[1] - r * 0.1, at[2] + Math.sin(a) * r * 0.75], v: [Math.cos(a) * (0.8 + (i % 3) * 0.35), 0.5 + (i % 4) * 0.2, Math.sin(a) * (0.8 + (i % 3) * 0.35)], t: 0, c: '#fffaf0', r: 0.07 + (i % 3) * 0.02 }) }
    if (!this.hand.ask && !this.hand.last) this.feel('happy', 0.9)
  }

  // ---------- fingers ----------
  private get free() { return !this.hand.last && !this.hand.proved }
  private under(x: number, y: number, aspect: number): Body | null {
    let best: Body | null = null, near = 1
    for (const b of this.bodies.values()) { if (b.hidden) continue; const c = this.lens.see(b.at), d = Math.hypot((x - c.x) * aspect, y - c.y) / (c.s * big(b.l.size) * 1.12); if (d < near) { near = d; best = b } }
    return best
  }
  /** The point over the board that a finger is on, at the height of what it holds. */
  private over_(x: number, y: number, high: number): V3 { const e = this.lens.eye, p = this.lens.under(x, y, [0, 0.5, 0]), k = (high - e[1]) / (p[1] - e[1]); return [clamp(e[0] + (p[0] - e[0]) * k, -2.1, 2.1), high, clamp(e[2] + (p[2] - e[2]) * k, -1.6, 1.7)] }
  hover(x: number) { this.turn = (x - 0.5) * -0.14; this.still = 0 }
  down(x: number, y: number, aspect: number) {
    this.still = 0; this.moved = false; this.down0 = [x, y]
    const pi = this.lens.see(PLACE); if (Math.hypot((x - pi.x) * aspect, y - pi.y) / pi.s < 0.62) { this.on?.('poke', 0); if (!this.over) this.feel('giggle', 1.5); return }
    if (!this.free) return
    const b = this.under(x, y, aspect); if (!b) { this.hand.never(); this.picked = null; return }
    // Tapping one and then another does the same as carrying it there.
    if (this.picked !== null && this.picked !== b.l.id) { this.hand.touch(this.picked, b.l.id); return }
    this.hand.never(); this.held = b.l.id; this.finger = this.over_(x, y, b.at[1] + 0.3); b.vs += 2.5; this.on?.('lift', 0)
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
    if (!this.moved) { this.picked = this.picked === id ? null : id; return }
    this.picked = null; const t = this.target(b); if (t) this.hand.touch(id, t.l.id)
  }
  cancel() { this.held = null }
  /** For keys: the same as tapping it. */
  tap(id: number) { if (!this.free) return; this.still = 0; if (this.picked === null || this.picked === id) { this.hand.never(); this.picked = this.picked === id ? null : id; this.on?.('lift', 0) } else this.hand.touch(this.picked, id) }
  get chosen() { return this.picked }
  /** The lump that what you hold would land on. */
  private target(b: Body): Body | null {
    let best: Body | null = null, near = 1e9
    for (const o of this.bodies.values()) { if (o === b || o.hidden) continue; const d = Math.hypot(o.at[0] - this.finger[0], o.at[2] - this.finger[2]); if (d < (big(o.l.size) + big(b.l.size)) * 1.02 && d < near) { near = d; best = o } }
    return best
  }

  // ---------- time ----------
  get resting() { return this.pi.calm && this.still > 0.7 }
  get quiet() { return this.still > 3 && this.held === null && !this.trip && !this.joins.length && !this.over }
  doze(asleep: boolean) { this.still = 0; if (!this.over) this.pi.set(asleep ? 'sleep' : 'wait') }
  update(dt: number) {
    const { pi, hand } = this, calm = pi.calm, soft = (k: number) => (calm ? 1 : 1 - Math.exp(-k * dt)), h = Math.min(dt, 1 / 40)
    this.t += dt; this.still += dt
    if (this.mood > 0 && (this.mood -= dt) <= 0 && !this.over) pi.set(hand.ask ? 'think' : 'wait')
    const sky = +this.dark; if (this.night < 0) this.night = sky; if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, soft(3)) }
    this.yaw = lerp(this.yaw, calm ? 0 : this.turn, soft(3))
    for (const j of this.joins) { j.t += dt; if (!j.back && !j.stamped && j.t > this.reach(j) + SQUASH + STAMP * 0.45) this.press(j) }
    for (const j of this.joins.filter(q => q.t > (q.back ? SQUASH * 0.7 : this.reach(q) + SQUASH + STAMP))) { this.joins.splice(this.joins.indexOf(j), 1); if (j.back) this.on?.('split', 0); this.finish(j) }
    this.lumps(dt, h, soft)
    for (const p of this.puffs) { p.t += dt; p.v = [p.v[0] * (1 - 3 * h), p.v[1] - 1.6 * h, p.v[2] * (1 - 3 * h)]; p.at = [p.at[0] + p.v[0] * dt, Math.max(0.1, p.at[1] + p.v[1] * dt), p.at[2] + p.v[2] * dt] }
    this.puffs = this.puffs.filter(p => p.t < 0.7)
    this.weigh(dt, h)
    const see = this.trip && this.trip.t > 0 ? this.flight()[0] : this.held !== null ? this.bodies.get(this.held)?.at : null
    pi.look = see ? [clamp((see[0] - PLACE[0]) * 0.6, -1, 1), clamp((see[1] - PLACE[1]) * 0.6, -0.9, 0.9)] : [0.25, -0.5]; pi.yaw = this.trip && !this.over ? 0.5 : 0.12; pi.update(dt)
    this.near = lerp(this.near, calm || this.stage ? 0 : +(!!this.trip && this.trip.t > 0.4), soft(3.2))
  }
  /** How long one lump takes to get to the other. */
  private reach(j: Joining) { const d = Math.hypot(j.from[0] - j.b.at[0], j.from[2] - j.b.at[2]); return d > (big(j.a.l.size) + big(j.b.l.size)) * 1.15 ? 0.22 : 0.02 }
  private lumps(dt: number, h: number, soft: (k: number) => number) {
    const { hand, pi: { calm } } = this, ask = hand.ask
    for (const b of this.bodies.values()) {
      if (b.hidden || this.trip?.id === b.l.id) { if (calm) b.sq = b.vs = 0; else if (!b.hidden) { b.vs += (-b.sq * 260 - b.vs * 13) * h; b.sq += b.vs * h } continue }
      let to = this.home(b.l), want = 0
      if (this.gather >= 0) { const a = this.gather * 9 + b.l.slot * 1.57, r = 1.05 * Math.max(0, 1 - this.gather / 0.9); to = [Math.cos(a) * r, 0.9 + this.gather, Math.sin(a) * r * 0.8] }
      else if (this.held === b.l.id) { to = this.finger; want = 0.1; const t = this.moved ? this.target(b) : null; if (t && t.sq > -0.1) t.vs -= 30 * h }
      else if (ask?.a.id === b.l.id) { const o = this.bodies.get(ask.b.id)!, dx = b.at[0] - o.at[0], dz = b.at[2] - o.at[2], l = Math.hypot(dx, dz) || 1, r = (big(b.l.size) + big(o.l.size)) * 0.86, side = Math.abs(dx) < 0.05 && Math.abs(dz) < 0.05 ? [1, 0] : [dx / l, dz / l]; to = [o.at[0] + side[0] * r, to[1], o.at[2] + side[1] * r] }
      else if (this.picked === b.l.id) { to = [to[0], to[1] + 0.24 + (calm ? 0 : Math.sin(this.t * 5) * 0.03), to[2]]; want = 0.07 }
      if (b.wait > 0) { b.wait -= dt; continue }
      const free = b.at[1] > to[1] + 0.02 && this.held !== b.l.id && this.gather < 0 && this.picked !== b.l.id
      if (calm) { b.at = to; b.sq = want; b.vs = 0; continue }
      if (free) {
        // Falls and flops: soft things don't bounce, they spread.
        b.v = [b.v[0], b.v[1] - 17 * h, b.v[2]]; const y = b.at[1] + b.v[1] * h; b.at = [lerp(b.at[0], to[0], soft(9)), Math.max(to[1], y), lerp(b.at[2], to[2], soft(9))]
        if (y <= to[1]) { if (b.v[1] < -1.5) { b.vs += b.v[1] * 1.3; this.on?.('plop', b.l.size) } b.v = [0, 0, 0] }
      } else { const was = b.at; b.at = mix(b.at, to, soft(this.held === b.l.id ? 26 : 13)); b.v = [0, 0, 0]; if (this.held === b.l.id) want += clamp(Math.hypot(b.at[0] - was[0], b.at[2] - was[2]) / Math.max(dt, 0.004) * -0.02, -0.12, 0) }
      b.vs += ((want - b.sq) * 260 - b.vs * 13) * h; b.sq = clamp(b.sq + b.vs * h, -0.38, 0.3)
    }
    if (this.gather >= 0) {
      this.gather += calm ? 9 : dt
      if (this.gather > 0.9 && hand.proved) {
        this.gather = -1; this.bodies.clear(); const l: Lump = { id: -1, expr: '', value: hand.proved, size: 4, slot: 0, from: [0, 1, 2, 3] }, b = this.add(l)
        b.at = this.stage ? [SCALE[0], 5, SCALE[2]] : [0, 1.8, 0]; b.vs = -5; this.trip = { id: -1, t: calm ? 9 : -0.15, from: b.at, landed: false, told: false }; this.on?.('squash', 4)
      }
    }
  }
  private flight(): [V3, number] {
    const t = this.trip!, b = this.bodies.get(t.id)!, u = clamp(t.t / 0.55, 0, 1), to: V3 = [SCALE[0], SCALE[1] + (PAN - this.sink) + big(b.l.size) * REST + 0.02, SCALE[2]], from: V3 = this.stage ? [to[0], to[1] + 2.4, to[2]] : t.from
    return [[lerp(from[0], to[0], u), this.stage ? lerp(from[1], to[1], u * u) : lerp(from[1], to[1], u) + 4 * 0.4 * u * (1 - u), lerp(from[2], to[2], u)], u]
  }
  /** Up onto the pan, and what the needle says about it. */
  private weigh(dt: number, h: number) {
    const t = this.trip, { calm } = this.pi, b = t ? this.bodies.get(t.id) : undefined, value: Frac = t?.landed && b ? b.l.value : [0, 1], to = needleAt(value)
    if (calm) { this.needle = to; this.spin = 0; this.sink = t?.landed ? 0.1 : 0 } else {
      this.spin += ((to - this.needle) * 70 - this.spin * 6.5) * h; this.needle += this.spin * h; this.sinkV += (((t?.landed ? 0.1 : 0) - this.sink) * 300 - this.sinkV * 12) * h; this.sink += this.sinkV * h
      this.sv += (-this.swing * 60 - this.sv * 1.1) * h; this.swing += this.sv * h
    }
    if (!t || !b) return
    const was = t.t; t.t += dt
    if (!b.hidden && was < 0 && t.t >= 0) { t.from = b.at; b.vs += 4; this.on?.('leap', 0); this.feel('aha', 99) }
    if (t.t < 0) return
    if (!t.landed && t.t >= 0.55) { t.landed = true; b.vs = -6; this.sinkV = 3; this.on?.('pan', b.l.size) }
    b.at = this.flight()[0]
    if (!t.told && t.t > 1.75) {
      t.told = true; this.over = true; const off = Math.abs(value[0] / value[1] - 24), { hand } = this
      if (hand.proved) this.pi.set('proud')
      else if (hand.hit) { this.pi.set('party'); this.sv = 9; this.on?.('bell', 0); if (!calm) for (let i = 0; i < 26; i++) { const a = i * 2.4; this.puffs.push({ at: [HOOK[0] - 0.6, 2.2, HOOK[2] + 0.3], v: [Math.cos(a) * (1 + (i % 3) * 0.5), 1.6 + (i % 4) * 0.3, Math.sin(a) * 1.2 + 0.6], t: -0.4, c: [...TINTS, '#cdb8ff'][i % 5], r: 0.09 }) } }
      else { this.pi.set(off <= 2 ? 'oops' : 'dizzy'); this.on?.(off <= 2 ? 'near' : 'far', off) }
      this.onWeighed?.()
    }
  }

  // ---------- the picture ----------
  private dough(P: Pen, b: Body, m?: Mat) {
    const r = big(b.l.size), wob = this.pi.calm ? 0 : Math.sin(this.t * 1.7 + b.l.id) * 0.006, sq = b.sq + wob, up = this.picked === b.l.id || this.held === b.l.id
    const M = m ?? put(I, b.at[0], b.at[1] - r * REST, b.at[2], 0, 0, up && !this.pi.calm ? Math.sin(this.t * 7) * 0.03 : 0, r * (1 - sq * 0.5), r * (1 + sq), r * (1 - sq * 0.5)), L = put(M, 0, REST, 0), glow = up ? { glow: 0.1 } : undefined
    P.draw('lump', L, b.tint, glow); this.face(P, L, b.l.value, b.tint)
  }
  private face(P: Pen, L: Mat, v: Frac, tint: V3) { const F = put(L, 0, Math.cos(LEAN) * 0.674, Math.sin(LEAN) * 0.674, LEAN - Math.PI / 2); for (const k of marks(v)) P.draw(k.ch === '−' ? 'nminus' : `n${k.ch}`, put(F, k.x, k.y, 0, 0, 0, 0, k.w ? k.w : k.h, k.h, k.w ? 1 : k.h), tint, { shadow: false }) }
  /** Two lumps on their way to being one. */
  private joining(P: Pen, j: Joining) {
    const { a, b, made } = j, ready = j.back ? 0 : this.reach(j), t = j.t - ready
    if (t < 0) { const u = clamp(j.t / ready, 0, 1), far = (big(a.l.size) + big(b.l.size)) * 0.95, to: V3 = [b.at[0] + Math.cos(j.way) * far, a.at[1], b.at[2] - Math.sin(j.way) * far]; const p = mix(j.from, to, u * u * (3 - 2 * u)); a.at = [p[0], p[1] + Math.sin(u * Math.PI) * 0.35, p[2]]; this.dough(P, a); this.dough(P, b); return }
    if (j.stamped) { this.stampAt(P, made, t - SQUASH); return }
    const u = clamp(t / (j.back ? SQUASH * 0.7 : SQUASH), 0, 1), k = Math.round((j.back ? 1 - u : u) * (STEPS - 1)), small = Math.min(a.l.size, b.l.size), n = Math.max(a.l.size, b.l.size) / small, aBig = a.l.size >= b.l.size, s = big(small)
    const name = `join${n}${k}`, hd = heads.get(name); if (!hd) return
    const go = k / (STEPS - 1), e = go * go, home = this.home(made.l), A: V3 = [b.at[0] + Math.cos(j.way) * (big(a.l.size) + big(b.l.size)) * 0.9, 0, b.at[2] - Math.sin(j.way) * (big(a.l.size) + big(b.l.size)) * 0.9], w = a.l.size / (a.l.size + b.l.size), c: V3 = [lerp(lerp(b.at[0], A[0], w), home[0], e), 0, lerp(lerp(b.at[2], A[2], w), home[2], e)]
    const floor = REST * lerp(Math.cbrt(n), Math.cbrt(n + 1), go), m = put(I, c[0], SLOTS[0][1] + floor * s, c[2], 0, j.way + (aBig ? Math.PI : 0), 0, s), first = aBig ? a : b, second = aBig ? b : a, seam = (Math.cbrt(n) - (Math.cbrt(n) + 1) * 0.98 / (n + 1)) * (1 - go)
    for (const [o, from, to] of [[first, -9, seam], [second, seam, 9]] as const) { const tint = mix(o.tint, made.tint, go); P.draw(name, m, tint, { slice: { by: [hd.half, 0, 0, hd.mid[0]], from, to, inside: tint } }) }
    if (!j.back && u > 0.6) this.stampAt(P, made, t - SQUASH)
  }
  private stampAt(P: Pen, b: Body, t: number) {
    const u = clamp(t / STAMP, -0.4, 1), hit = 0.45, up = u < hit ? ((hit - u) / hit) ** 2 * 1.3 : ((u - hit) / (1 - hit)) ** 2 * 2.6, r = big(b.l.size), L = put(I, ...b.at, 0, 0, 0, r)
    P.draw('stamp', put(L, 0, Math.cos(LEAN) * (0.7 + up), Math.sin(LEAN) * (0.7 + up), LEAN), '#ffffff', { shine: 0.5 })
  }
  private solids(P: Pen) {
    const n = this.night, T = this.pi.calm ? 0 : this.t, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n), white = tint('#ffffff', '#e2d4f0')
    const hill = (at: V3, s: V3, a: string, b: string) => { P.draw('orb', put(I, at[0], at[1], at[2], 0, 0, 0, s[0], s[1], s[2]), tint(a, b), { shine: 0.05, shadow: false }) }
    hill([-4.6, -3.2, -10], [5, 3.6, 2], '#ffd9c2', '#a07ab0'); hill([4.4, -3.6, -9.4], [5.4, 3.9, 2], '#ffe7ae', '#b894a8'); hill([0, -6.2, -4], [11, 4.4, 9], '#ffeacb', '#a98bb8')
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.6 + T * 0.05 + 1) % 11) - 5.5, 1.9 + (i % 2) * 0.8, -11, 0, 0, 0, 0.8), tint('#ffffff', '#c9b2d8'), { shadow: false })
    P.draw('linen', put(I, 0, 0, -0.7, 0, 0, 0, 0.88, 1, 0.98), white)
    if (!this.stage) { P.draw('board', put(I, 0, 0, 0.1), white); P.draw('pin', put(I, -0.1, 0.17, -1.5, 0, 0.05, Math.PI / 2, 1), white) }
    // Pi stands on a stool behind the table's edge; the scale is beside it.
    const S = put(I, ...SCALE); P.draw('scale', S, white, { shine: 0.6 }); P.draw('pan', put(S, 0, PAN - this.sink, 0), white, { shine: 0.6 })
    const D = put(S, 0, 0.62, 0.61); P.draw('ticks', D, white, { shadow: false }); P.draw('needle', put(D, 0, 0, 0.02, 0, 0, -this.needle, 0.66, 0.66, 1), '#ffffff', { shadow: false })
    for (const k of marks([24, 1])) P.draw(`n${k.ch}`, put(D, k.x * 0.21, 0.31, 0, 0, 0, 0, k.h * 0.21), '#ffffff', { shadow: false })
    const H = put(I, ...HOOK, 0, Math.PI, 0, 1.15); P.draw('hook', H, white); const B = put(H, 0.55, 1.95, 0, 0, 0, this.swing, 1.05); P.draw('bell', B, '#ffffff', { shine: 2 }); P.draw('clapper', put(B, 0, 0, 0, 0, 0, clamp(this.sv * -0.06, -0.4, 0.4)), '#ffffff', { shine: 1 }); P.draw('bow', put(H, 0.55, 1.98, -0.08, 0, Math.PI), white)
    this.pi.draw(P, put(I, 0, 0, 0, 0, 0, 0, PIK))
    for (const b of this.bodies.values()) if (!b.hidden && !(this.stage && this.trip?.id !== b.l.id) && !(this.stage && this.trip!.t < 0)) this.dough(P, b)
    if (!this.stage) for (const j of this.joins) this.joining(P, j)
    for (const p of this.puffs) if (p.t < 0.7) P.draw('egg', put(I, ...p.at, 0, 0, 0, p.r * (1 - Math.max(0, p.t) / 0.7)), p.c, { shadow: false, glow: 0.35 })
  }
  /** Far enough back that everything in MUST is in the picture, whatever its shape. */
  private aim(aspect: number) {
    const pitch = this.stage ? 0.24 : lerp(PITCH, 0.42, this.near), s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], back: V3 = [s * cp, sp, c * cp]
    const must = this.stage ? MUST_STAGE : this.near < 0.02 ? MUST : MUST.map((p, i) => mix(p, MUST_STAGE[i] ?? [0, 0.4, -1.5], this.near)), sides: [V3, number][] = [[[c, 0, -s], Math.tan(FOV / 2) * aspect * 0.97], [[-s * sp, cp, -c * sp], Math.tan(FOV / 2) * 0.97]], edge = ([way, t]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, way) + t * dot(p, back)))
    const least = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1]))), at: [number, number, number] = [0, 0, 0]
    // The middle of what must be seen, each way.
    for (const q of sides) { const m = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * m }
    this.lens.look(at, this.yaw, pitch, least, FOV, aspect)
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height, k = this.night, m = (a: V3, b: V3) => mix(a, b, k)
    this.aim(w / h); this.solids(P)
    P.flush(this.lens, W, H, { sun: m(DAY.sun, NIGHT.sun), sky: m(DAY.sky, NIGHT.sky), floor: m(DAY.floor, NIGHT.floor), top: m(DAY.top, NIGHT.top), low: m(DAY.low, NIGHT.low), light: DAY.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}
