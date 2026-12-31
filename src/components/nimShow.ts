import { clamp, ease, lerp } from './show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Mat, type Mood, type Painter, type V3 } from './show/solid3d'
import { DARK, LIGHT, PiBody, type Pen } from './buddies/body'
import { castPainter } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'
import { isCold } from '../lib/nim'
import { GAP, SAVOUR, type DuelEvent, type NimDuel, type Pick } from '../lib/nimDuel'
import { DEEP, Macaron, Sweets } from './nimSweets'
import { CREAM, MACARON } from './nimColours'

/**
 * Nim's table in 3D: Ip across from you, Pi by your bowl, the heaps as towers
 * of macarons that lift under your finger and tumble into the bowls. It shows
 * one duel (src/lib/nimDuel.ts) and decides nothing: every move, face and word
 * comes from there. The models are made by src/lab/blender/table.py, the
 * tumbling by nimSweets.ts. NimTable.tsx puts it on the page.
 */
export type Noise = /** A macaron lands; how high up the tower, 0 to 8. */ 'clack' | 'hop' | 'shake' | 'squish'
const NIGHT: Mood = { ...DARK, top: rgb('#4b3a72'), low: rgb('#a37196') }, DAY: Mood = { ...LIGHT, low: rgb('#ffe9ee') }
/** How far back the heaps stand. */
const ROW = -0.6
/** How tall a macaron is, and how much flatter than the model that makes it: nine must not hide Ip. */
const TALL = 0.2, FLAT = TALL / 0.24, BASE = 0.06, SMALL = 0.76
/** Yours is by your hand; Ip's stands on a pole so the towers never hide it. */
const BOWLS = [{ x: 0.86, y: 0, z: 1.82 }, { x: 1.74, y: 0.82, z: -1.85 }] as const
/** Where Pi is, how big the two of them are, and where Ip sits. */
const PLACE: V3 = [-0.98, 0.66, 1.9], IPK = 1.18, PIK = 0.56, REST: V3 = [0.1, 1.02, -2.62]
/**
 * What the picture must always hold, however narrow the screen: while you play,
 * and at the end, when Ip and Pi leap about and somebody wears a crown. The
 * heights were measured from the models through whole duels.
 */
const MUST: readonly (readonly [V3, V3])[] = [
  [[0.1, 3.6, -2.6], [0.1, 4.1, -2.6]], // Ip's topknot, or its crown
  [[-1.42, 0.7, 1.9], [-1.8, 0.9, 1.9]], [[-0.98, 0, 2.3], [-0.98, -0.05, 2.65]], // Pi's cape, and Pi's feet
  [[1.68, 0.4, 1.82], [1.68, 0.4, 1.82]], [[0.86, -0.12, 2.68], [0.86, -0.12, 2.68]], // your bowl, and its number
  [[2.5, 1.2, -1.85], [2.5, 1.2, -1.85]], // Ip's bowl
  [[-2.5, 1.3, -1.4], [-1.9, 1.3, -1.4]], // Ip's cape, by the tower furthest left
]
const PITCH = 0.54, FOV = 0.52
interface Sweet { heap: number; i: number; up: number; vy: number; to: 'tower' | 'bowl' | 'mouth'; who: 0 | 1; t: number; from: V3; long: number; gone: boolean }

export class NimShow implements BuddyShow {
  readonly pi = new PiBody(); readonly ip = new PiBody(); dark = false
  on?: (what: Noise, n: number) => void
  private sweets: Sweet[] = []; private crumbs: { at: V3; v: V3; t: number; c: string }[] = []; private readonly bowls = new Sweets(BOWLS)
  private t = 0; private night = -1
  /** Seconds since anything happened, for a picture that needn't be drawn again. */
  private still = 0
  /** What Ip is holding on to, on which side of it, and how firmly. */
  private paw: V3 | null = null; private hand: [number, number, number] = [0, 0, 0]; private side: 1 | -1 = 1; private out = 0; private let = 0
  private hop: { from: V3; to: V3; t: number } | null = null; private stand: V3 | null = null
  private slow = 1; private near = 0; /** From the picture of play, 0, to the one of the ending, 1. */ private end = 0; private focus: V3 = [0, 0.5, -0.15]; private yaw = 0; private turn = 0; private held = false; private poked = 0
  /** Ip sits up higher behind tall towers, so you can always read its face. */
  private rise = 0; private seat: [number, number, number] = [...REST]
  private readonly lens = new Lens(); private readonly off: () => void
  constructor(readonly duel: NimDuel, private readonly rng: () => number = Math.random) {
    const { ip, pi } = this
    ip.sly = true; ip.home = [REST[0] / IPK, REST[1] / IPK, REST[2] / IPK]; ip.calm = true; ip.update(1 / 60); ip.calm = false
    // They keep to their places: jumping is fine, walking off isn't.
    ip.led = pi.led = pi.floor = true; ip.room = pi.room = 0
    this.bowls.onLand = m => { this.on?.('clack', m.id % 5) }
    // The models can arrive when the duel is well under way: then everything is where it has got to.
    const fresh = duel.moves === 0 && duel.phase !== 'ip'
    this.sweets = duel.heaps.flatMap((n, heap) => Array.from({ length: n }, (_, i): Sweet => ({ heap, i, up: fresh ? 1.6 + i * 0.5 + heap * 0.3 : 0, vy: 0, to: 'tower', who: 0, t: 0, from: [0, 0, 0], long: 1, gone: false })))
    duel.bowls.forEach((ids, who) => { ids.forEach((id, k) => { const [heap, i] = id.split('-').map(Number); if (duel.winner !== who || k < ids.length - 1) this.drop(heap, i, who as 0 | 1, 0.3 + k * 0.16) }) })
    if (!fresh) this.settle()
    this.faces(); this.off = duel.on(e => { this.hear(e) })
  }
  /** The page is done with it. */
  close() { this.off() }
  private settle() { const say = this.bowls.onLand; this.bowls.onLand = undefined; for (let k = 0; k < 240 && !this.bowls.resting; k++) this.bowls.step(1 / 60); this.bowls.onLand = say }
  private drop(heap: number, i: number, who: 0 | 1, high: number) { const b = BOWLS[who], r = () => this.rng() - 0.5; this.bowls.add(new Macaron(heap * 16 + i, who, [b.x + r() * 0.36, b.y + DEEP + high, b.z + r() * 0.36], [r() * 0.5, -1.4, r() * 0.5], [r() * 9, 0, r() * 9], [r() * 4, 0, r() * 4], SMALL)) }

  // ---------- what happens ----------
  private faces() { const { duel: d, ip, pi } = this; if (ip.feel !== d.ip) ip.set(d.ip); if (pi.feel !== d.pi) pi.set(d.pi); this.poked = 0 }
  private hear(e: DuelEvent) {
    this.still = 0
    if (e.kind !== 'point') this.faces()
    if (e.kind === 'go') this.goTo(e.to)
    else if (e.kind === 'grip') { if (!this.stand) this.goTo(e); this.paw = this.grip(e) }
    else if (e.kind === 'take') this.take(e)
    else if (e.kind === 'eat') this.eat(e.who)
    else if (e.kind === 'over') { const w = this.duel.winner ? this.ip : this.pi; this.ip.talking = this.pi.talking = false; w.crown = true }
  }
  private take({ heap, from, n, who, last }: Extract<DuelEvent, { kind: 'take' }>) {
    const calm = this.pi.calm
    for (const s of this.sweets) if (s.heap === heap && s.to === 'tower' && s.i >= from) {
      const final = last && s.i === 0
      Object.assign(s, { from: this.spot(s), to: final ? 'mouth' : 'bowl', who, t: calm ? 0 : -(n - 1 - (s.i - from)) * GAP, long: final ? SAVOUR : 0.5 })
    }
    if (who) { const p = this.grip({ heap, from }); this.paw = [p[0], p[1] + 0.5, p[2]]; this.let = 0.3 }
    // The last one goes in slow motion; the macarons keep the duel's own time.
    this.slow = last && !calm ? 0.55 : 1
  }
  private eat(who: 0 | 1) {
    const w = who ? this.ip : this.pi, at = this.mouth(who); this.slow = 1; w.talking = true
    for (const s of this.sweets) if (s.to === 'mouth') s.gone = true
    if (!this.pi.calm) for (let i = 0; i < 14; i++) this.crumbs.push({ at, v: [Math.sin(i * 2.4) * 0.9, 0.8 + (i % 4) * 0.35, 0.5 + Math.cos(i * 2.4) * 0.6], t: 0, c: i % 3 ? '#fff2f6' : MACARON[0] })
  }
  /** The side of the lowest macaron Ip wants. */
  private grip({ heap, from }: Pick): V3 { return [this.x(heap) - this.side * 0.33, BASE + (from + 0.5) * TALL + 0.14, ROW - 0.08] }
  /** Ip hops over the table to stand by a heap, on the side with the shorter neighbour so you still see its face, or back to its seat. */
  private goTo(p: Pick | null) {
    const from: V3 = [...this.seat], h = this.duel.heaps
    if (!p) { if (this.stand) this.hop = { from, to: REST, t: 0 }; this.stand = null; return }
    const tall = (i: number) => h[i] ?? 99; this.side = tall(p.heap - 1) <= tall(p.heap + 1) ? 1 : -1
    const y = Math.max(1.3, BASE + p.from * TALL + 0.55, BASE + (h.length > 1 ? tall(p.heap - this.side) : 0) * TALL - 0.1)
    this.stand = [this.x(p.heap) - this.side * 0.8, y, ROW - 0.58]; this.hop = { from, to: this.stand, t: 0 }
  }

  // ---------- where things are ----------
  private x(heap: number) { const n = this.duel.heaps.length; return (heap - (n - 1) / 2) * (n > 3 ? 0.98 : 1.2) }
  private spot(s: Sweet): V3 { return [this.x(s.heap) + Math.sin(s.i * 2.3 + s.heap) * 0.018, BASE + (s.i + 0.5) * TALL + s.up, ROW] }
  private top(heap: number, i: number): V3 { return [this.x(heap) + 0.1, BASE + (i + 1) * TALL + 0.22, ROW - 0.08] }
  /** Ip is over on the left, so its words go on the right. */
  get left() { return !!this.stand && this.stand[0] < -0.3 }
  /** The middle of Ip's head just now. */
  get head(): V3 { const a = this.ip.at; return [a[0] * IPK, a[1] * IPK, a[2] * IPK] }
  private mouth(who: 0 | 1): V3 { const h = this.head; return who ? [h[0], h[1] - 0.3, h[2] + 0.78] : [PLACE[0], PLACE[1] - 0.16, PLACE[2] + 0.42] }
  private lifted(s: Sweet) { const a = this.duel.aim; return !!a && s.to === 'tower' && a.heap === s.heap && s.i >= a.from }
  // ---------- fingers ----------
  /** Which macaron is under this point of the picture, 0 to 1 each way. */
  pick(px: number, py: number, aspect: number): Pick | null {
    let best: Pick | null = null, near = 1e9
    this.duel.heaps.forEach((n, heap) => {
      for (let i = 0; i < n; i++) {
        const c = this.lens.see([this.x(heap), BASE + (i + 0.5) * TALL, ROW + 0.22]), dx = Math.abs(px - c.x) * aspect / c.s, dy = Math.abs(py - c.y) / c.s
        if (dx < 0.52 && dy < (i === n - 1 ? 0.45 : 0.24) && dy + dx * 0.3 < near) { near = dy + dx * 0.3; best = { heap, from: i } }
      }
    })
    return best
  }
  /** Where a macaron is in the picture. */
  at(p: Pick) { return this.lens.see([this.x(p.heap), BASE + (p.from + 0.5) * TALL, ROW + 0.22]) }
  hover(x: number, y: number, aspect: number) { this.turn = (x - 0.5) * -0.16; if (!this.held) this.duel.point(this.pick(x, y, aspect)) }
  leave() { if (!this.held) this.duel.point(null) }
  down(x: number, y: number, aspect: number) {
    this.held = true; this.still = 0; const a = this.pick(x, y, aspect)
    if (a) { this.duel.point(a); return }
    const far = (p: V3, squash = 1) => { const c = this.lens.see(p); return Math.hypot((x - c.x) * aspect, (y - c.y) * squash) / c.s }
    const bowl = BOWLS.findIndex(b => far([b.x, b.y + 0.3, b.z], 1.3) < 0.78), who = far(this.head) < 0.66 * IPK ? this.ip : far(PLACE) < 0.66 * PIK ? this.pi : null
    if (bowl >= 0) { if (!this.pi.calm) { this.bowls.shake(bowl); for (const m of this.bowls.all) if (m.bowl === bowl) m.met = false } this.on?.('shake', bowl) }
    // A poke is only a poke: Ip keeps its worried face if it has one.
    else if (who) { this.on?.('squish', who.sly ? 1 : 0); if (this.duel.phase === 'you' && !(who.sly && isCold(this.duel.heaps) === false && this.duel.ip === 'oops')) { who.set(who.sly ? 'fume' : 'giggle'); this.poked = 1.8 } }
  }
  move(x: number, y: number, aspect: number) { if (this.held) this.duel.point(this.pick(x, y, aspect)) }
  /** Letting go takes them; sliding off the tower first means "never mind". */
  up() { const a = this.duel.aim; this.held = false; if (a?.who === 0) this.duel.play(a) }
  cancel() { this.held = false; this.duel.point(null) }

  // ---------- time ----------
  get resting() { return this.pi.calm && this.still > 0.7 }
  /** You're thinking and nothing much moves. */
  get quiet() { return this.duel.phase === 'you' && !this.duel.aim && !this.duel.hint && this.still > 2.5 && this.bowls.resting }
  doze(asleep: boolean) { this.still = 0; if (this.duel.phase !== 'you' && this.duel.phase !== 'ask') return; if (asleep) { this.ip.set('sleep'); this.pi.set('sleep') } else this.faces() }
  update(real: number) {
    const dt = real * this.slow, { ip, pi, duel } = this, calm = ip.calm = pi.calm
    this.t += real; this.still += real
    if (this.poked > 0 && (this.poked -= real) <= 0) this.faces()
    if (this.let > 0 && (this.let -= real) <= 0) this.paw = null
    const soft = (k: number) => (calm ? 1 : 1 - Math.exp(-k * real)), sky = +this.dark
    if (this.night < 0) this.night = sky
    if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, soft(3)) }
    this.yaw = lerp(this.yaw, calm ? 0 : this.turn, soft(3))
    this.fall(dt, real)
    for (const c of this.crumbs) { c.t += dt; c.v = [c.v[0], c.v[1] - 5 * dt, c.v[2]]; c.at = [c.at[0] + c.v[0] * dt, c.at[1] + c.v[1] * dt, c.at[2] + c.v[2] * dt] }
    this.crumbs = this.crumbs.filter(c => c.t < 0.9)
    // Everybody watches what's going on.
    const flying = this.sweets.find(s => !s.gone && s.to !== 'tower'), see = flying ? this.flight(flying) : duel.aim ? this.top(duel.aim.heap, duel.aim.from) : null
    ip.look = see ? [clamp((see[0] - this.seat[0]) * 0.8, -1, 1), clamp((see[1] - this.seat[1]) * 0.7, -1, 0.6)] : duel.phase === 'you' ? [0, -0.15] : [0.1, -0.7]
    pi.look = see ? [clamp((see[0] - PLACE[0]) * 0.5, -1, 1), 0.7] : [0.55, 0.55]; pi.yaw = duel.winner === 0 ? 0 : 0.5
    this.travel(real, soft); ip.update(dt); pi.update(dt)
    const close = duel.winner !== null ? 1 : duel.heaps.filter(Boolean).length === 1 ? 0.35 : 0; this.near = calm ? 0 : lerp(this.near, close, soft(1.6))
    this.end = calm ? 1 : lerp(this.end, +(duel.winner !== null), soft(3))
    this.focus = mix(this.focus, duel.winner === 1 && !calm ? [0.15, 0.75, -0.7] : duel.winner === 0 && !calm ? [0, 0.5, 0.1] : [0, 0.5 + this.rise * 0.6, -0.15], soft(1.8))
  }
  /** Ip's hops, and its hand on what it wants. */
  private travel(real: number, soft: (k: number) => number) {
    const { ip } = this, calm = ip.calm
    this.rise = lerp(this.rise, clamp(Math.max(0, ...this.duel.heaps) - 5, 0, 4) * 0.13, soft(3))
    const j = this.hop
    if (j) {
      const u = calm ? 1 : Math.min(1, (j.t += real) / 0.4), e = u * u * (3 - 2 * u); this.seat = [lerp(j.from[0], j.to[0], e), lerp(j.from[1], j.to[1] + (j.to === REST ? this.rise : 0), u) + 4 * 0.42 * u * (1 - u), lerp(j.from[2], j.to[2], e)]
      if (u === 1) { this.hop = null; this.on?.('hop', 0) }
    } else if (!this.stand) this.seat = [REST[0], REST[1] + this.rise, REST[2]]
    ip.home = [this.seat[0] / IPK, this.seat[1] / IPK, this.seat[2] / IPK]; ip.yaw = this.stand && !this.hop ? this.side * 0.3 : 0
    this.out = calm ? +!!this.paw : lerp(this.out, +!!this.paw, soft(this.paw ? 14 : 9))
    if (this.paw) for (const k of [0, 1, 2]) this.hand[k] = this.out < 0.1 ? this.paw[k] : lerp(this.hand[k], this.paw[k], soft(14))
    const h = this.head, c = Math.cos(ip.yaw), s = Math.sin(ip.yaw), d = [0, 1, 2].map(k => (this.hand[k] - h[k]) / IPK)
    ip.grab = this.out > 0.02 ? { side: this.side, at: [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c], k: this.out } : null
  }
  /** The macarons: on their towers, in the air, and in the bowls. */
  private fall(dt: number, real: number) {
    const { duel, pi: { calm } } = this, { aim, hint } = duel
    for (const s of this.sweets) {
      if (s.gone) continue
      if (s.to === 'tower') {
        const lit = this.lifted(s), glow = !aim && hint?.heap === s.heap && s.i >= hint.from, hold = lit && aim ? 0.13 + (s.i - aim.from) * 0.03 : glow ? 0.08 : 0
        if (calm) { s.up = hold; s.vy = 0; continue }
        const below = this.sweets.find(o => o.heap === s.heap && o.i === s.i - 1 && o.to === 'tower'), floor = lit || glow ? hold : Math.min(hold, below ? below.up : 0)
        if (s.up > 0.45) { s.vy -= 16 * dt; s.up += s.vy * dt; if (s.up < 0.1) { s.up = floor; s.vy = 0; this.on?.('clack', s.i) } } else { s.vy += ((floor - s.up) * 420 - s.vy * 22) * dt; s.up += s.vy * dt }
        continue
      }
      s.t += real
      if (s.to === 'mouth' || (s.t < s.long && !calm)) continue
      s.gone = true; this.drop(s.heap, s.i, s.who, calm ? 0.2 + s.i * 0.14 : 0.42)
    }
    if (calm) { if (!this.bowls.resting) this.settle() } else this.bowls.step(Math.min(dt, 1 / 40))
  }
  private flight(s: Sweet): V3 {
    if (s.t <= 0) return s.from
    const u = clamp(s.t / s.long, 0, 1), b = BOWLS[s.who], to: V3 = s.to === 'mouth' ? this.mouth(s.who) : [b.x, b.y + DEEP + 0.42, b.z], e = s.to === 'mouth' ? ease(u) : u, high = s.to === 'mouth' ? 0.75 : 1 + s.from[1] * 0.25 + s.who * 0.5
    return [lerp(s.from[0], to[0], e), lerp(s.from[1], to[1], e) + 4 * high * u * (1 - u), lerp(s.from[2], to[2], e)]
  }

  // ---------- the picture ----------
  /** Everything on and round the table. */
  private solids(P: Pen) {
    const n = this.night, T = this.pi.calm ? 0 : this.t, tint = (a: string, b: string) => mix(rgb(a), rgb(b), n), white = tint('#ffffff', '#e2d4f0')
    const hill = (at: V3, s: V3, a: string, b: string) => P.draw('orb', put(I, at[0], at[1], at[2], 0, 0, 0, s[0], s[1], s[2]), tint(a, b), { shine: 0.05, shadow: false })
    hill([-4.6, -3.6, -9], [5, 3.6, 2], '#d5c8ff', '#8f7fc4'); hill([4.4, -4.2, -8.4], [5.4, 3.9, 2], '#a9e3c8', '#6fae9d'); hill([0, -6.2, -4], [11, 4.4, 9], '#c3f0d4', '#7fc0a6')
    P.draw('tree', put(I, -3.1, -1.75, -5, 0, 0.4, 0, 1.3), white, { shadow: false }); P.draw('tree', put(I, 3.5, -1.85, -5.4, 0, 2, 0, 1.15), white, { shadow: false })
    for (let i = 0; i < 3; i++) P.draw('cloud', put(I, ((i * 3.6 + T * 0.05 + 1) % 11) - 5.5, 1.4 + (i % 2) * 0.8, -10, 0, 0, 0, 0.8), tint('#ffffff', '#c9b2d8'), { shadow: false })
    P.draw('cloth', put(I, 0, 0, 0, 0, 0, 0, 0.95, 1, 0.88), white)
    this.duel.heaps.forEach((_, h) => P.draw('plate', put(I, this.x(h), 0, ROW), white))
    P.draw('pole', put(I, BOWLS[1].x, 0, BOWLS[1].z, 0, 0, 0, 0.9, BOWLS[1].y, 0.9), tint('#d9c8ff', '#b7a1e6'))
    BOWLS.forEach((b, i) => P.draw('dish', put(I, b.x, b.y, b.z), i ? tint('#a888e0', '#8f70cc') : tint('#ffd98a', '#e8bd70')))
    const sweet = (m: Mat, h: number, glow = 0) => { P.draw('shell', m, MACARON[h % MACARON.length], glow ? { shine: 0.5, glow } : { shine: 0.55 }); P.draw('cream', m, CREAM[h % CREAM.length], { shine: 0.2, shadow: false }) }
    for (const s of this.sweets) {
      if (s.gone) continue
      if (s.to === 'tower') {
        const at = this.spot(s), on = this.lifted(s), ip = on && this.duel.aim!.who === 1, wig = this.pi.calm ? 0 : on ? Math.sin(T * 26 + s.i * 1.7) * (ip ? 0.07 : 0.035) : 0, hint = this.duel.hint, h = hint?.heap === s.heap && s.i >= hint.from
        sweet(put(I, at[0], at[1], at[2], wig, s.i * 1.1, wig * 0.7, 1, FLAT, 1), s.heap, on ? 0.16 : h ? 0.36 + Math.sin(T * 6) * 0.2 : 0)
      } else { const p = this.flight(s), u = clamp(s.t / s.long, 0, 1), k = s.to === 'mouth' ? 1 - 0.55 * u ** 3 : lerp(1, SMALL, u); sweet(put(I, ...p, u * (s.to === 'mouth' ? 6.28 : 5 + s.i), s.i * 1.1, u * 2 * (s.i % 2 ? 1 : -1), k, k * lerp(FLAT, 1, u), k), s.heap) }
    }
    for (const m of this.bowls.all) sweet(m.matrix(), m.id >> 4)
    for (const c of this.crumbs) P.draw('orb', put(I, ...c.at, 0, 0, 0, 0.045 * (1 - c.t / 0.9)), c.c, { shine: 0.2, shadow: false })
    this.ip.draw(P, put(I, 0, 0, 0, 0, 0, 0, IPK)); this.pi.draw(P, put(I, ...PLACE, 0, 0, 0, PIK))
  }
  /**
   * Points the camera for a picture of this shape. It moves in for the big
   * moments, but never so close, nor so far to one side, that something in MUST
   * is cut: a narrow or a short screen gets a camera further back.
   */
  aim(aspect: number) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = Math.sin(PITCH), cp = Math.cos(PITCH), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const back: V3 = [s * cp, sp, c * cp], sides: [V3, number][] = [[[c, 0, -s], Math.tan(FOV / 2) * aspect * 0.97], [[-s * sp, cp, -c * sp], Math.tan(FOV / 2) * 0.96]]
    const must = MUST.map(([play, end], i): V3 => { const p = mix(play, end, this.end); return i ? p : [p[0], p[1] + this.rise, p[2]] })
    // A point is in the picture while it is no further from the middle than its distance times `t`. Both edges at once give the least distance.
    const edge = ([way, t]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, way) + t * dot(p, back)))
    const least = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1]))), mid = dot(this.focus, back)
    const far = Math.max(Math.max(5.5, 4.75 / aspect) / (2 * Math.tan(0.26)) * (1 - this.near * 0.12), least - mid), at: [number, number, number] = [...this.focus]
    for (const q of sides) { const now = dot(this.focus, q[0]), room = q[1] * (mid + far), by = clamp(now, edge(q, 1) - room, room - edge(q, -1)) - now; for (const i of [0, 1, 2]) at[i] += q[0][i] * by }
    this.lens.look(at, this.yaw, PITCH, far, FOV, aspect)
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter()
    if (!P) return
    const W = c.canvas.width, H = c.canvas.height
    this.aim(w / h); this.solids(P)
    const k = this.night, m = (a: V3, b: V3) => mix(a, b, k)
    P.flush(this.lens, W, H, { sun: m(DAY.sun, NIGHT.sun), sky: m(DAY.sky, NIGHT.sky), floor: m(DAY.floor, NIGHT.floor), top: m(DAY.top, NIGHT.top), low: m(DAY.low, NIGHT.low), light: DAY.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
    this.tags(c, w, h)
  }
  /** The numbers: how many in each heap, how many you're about to take, and who has what. */
  private tags(c: CanvasRenderingContext2D, w: number, h: number) {
    const tag = (at: V3, s: string, back: string, ink: string, size: number) => { const p = this.lens.see(at), u = Math.max(15, h * p.s * size); c.font = `700 ${u}px Fredoka, ui-rounded, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const q = Math.max(u * 1.5, c.measureText(s).width + u * 0.8); c.fillStyle = back; c.beginPath(); c.roundRect(w * p.x - q / 2, h * p.y - u * 0.72, q, u * 1.44, u * 0.72); c.fill(); c.fillStyle = ink; c.fillText(s, w * p.x, h * p.y + u * 0.06) }
    if (this.duel.winner === null) this.duel.heaps.forEach((n, i) => { if (n) tag([this.x(i), 0, ROW + 0.64], String(n), '#ffffff', '#2a1f5c', 0.2) })
    const a = this.duel.aim; if (a) { const n = this.duel.heaps[a.heap] - a.from, p = this.top(a.heap, this.duel.heaps[a.heap]); tag([this.x(a.heap) + (a.who ? this.side * 0.45 : 0), p[1] + 0.2, 0], `−${n}`, a.who ? '#7c56bd' : '#ffc83d', a.who ? '#ffffff' : '#4a2c00', 0.22) }
    BOWLS.forEach((b, i) => { const n = this.bowls.all.filter(m => m.bowl === i).length; if (n) tag([b.x, b.y + 0.05, b.z + 0.78], String(n), i ? '#7c56bd' : '#ffc83d', i ? '#ffffff' : '#4a2c00', 0.17) })
  }
  /** How many macarons there are in each bowl. */
  get count() { return [0, 1].map(i => this.bowls.all.filter(m => m.bowl === i).length) }
}
