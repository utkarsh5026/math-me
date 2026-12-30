import { ball, drawSweet, INK, line, type Ctx, type Mood } from '../components/chaserArt'
import { Bits, type BitKind, type Eye } from '../components/show/bits'
import { clamp, ease, lerp, out } from '../components/show/clock'
import { seeded } from '../lib/rng'
import { beam, bellLong, bellX, drawBell, drawBird, drawCloud, drawDial, drawWheel, H, onBell, PAINT, paintFront, paintSky, PLACE, SPARE, text, TINT, W, type BellPose, type Face, type Look, type Miss, type Peg, type Sky } from './chime-art'

/**
 * Chime's stage, in three looks. It never holds the groove: it is told about a
 * note only when you may see it, which is while Pi plays it and once you have
 * locked it. Every swing is worked out from the beat's own time (`now`), so a
 * bell is at the top of its swing at the moment its note is heard, whatever the
 * screen has been doing.
 */
export type Why = 'early' | 'late' | 'empty' | 'bell'
type Kind = 'auto' | 'ring' | 'lock' | Why
export interface Strike { bell: number; at: number; kind: Kind; amp: number; /** The step it was planned for. */ key?: number; /** How far it had swung when you struck it. */ from: number }
export type Mood3 = 'asleep' | 'listen' | 'play' | 'full' | 'party' | 'done' | 'out'

/** How long a bell swings back before its note, in seconds. */
export const WIND = 0.27
/** How far it goes over, in radians: about 37 degrees, plus the bit you already look up at it. */
const OVER = 0.66
/** Pixels to a unit, for the bits. */
const U = 34
/** Seconds from your finger to the top of the swing. */
const SNAP = 0.045

/** After the strike it falls back and dies away: down to nothing by the next beat or two. */
const after = (t: number, amp: number) => OVER * amp * Math.exp(-t / 0.23) * Math.cos((t * Math.PI * 2) / 0.62)
/** Before the strike, `u` from 0 to 1: it leans back, then comes over faster and faster. */
const before = (u: number, amp: number) => OVER * amp * (u < 0.55 ? -0.3 * ease(u / 0.55) : lerp(-0.3, 1, ((u - 0.55) / 0.45) ** 1.8))

/** How far bell `b` is over at `T`, from its strikes alone (sorted by time). */
export function swingAt(strikes: readonly Strike[], b: number, T: number, calm = false): number {
  let last: Strike | null = null, next: Strike | null = null
  for (const s of strikes) { if (s.bell !== b) continue; if (s.at <= T) last = s; else if (!next && s.kind === 'auto') next = s }
  if (calm) {
    // Reduced motion: it leans over on the note, stays a moment, and goes back.
    if (!last || last.kind === 'early' || last.kind === 'late') return 0
    const t = T - last.at
    return t < 0.25 ? OVER * 0.8 * Math.min(1, 0.45 + t / 0.06, (0.25 - t) / 0.07) : 0
  }
  let phi = 0
  if (last) {
    const t = T - last.at
    if (last.kind === 'auto') phi = after(t, last.amp)
    else if (last.kind === 'ring' || last.kind === 'lock') {
      phi = t < SNAP ? lerp(last.from, OVER * last.amp, t / SNAP) : after(t - SNAP, last.amp)
      // A note that locked gets a nod.
      if (last.kind === 'lock' && t > 0.5 && t < 1.06) phi += 0.2 * Math.sin(((t - 0.5) / 0.28) * Math.PI) ** 2
    } else if (last.kind === 'early') phi = -0.3 * Math.min(1, t / 0.05) * Math.exp(-t / 0.5)
    else if (last.kind === 'late') phi = t < 0.5 ? 0.42 * ease(t / 0.5) : 0.42 * Math.exp(-(t - 0.5) / 0.35) * Math.cos((t - 0.5) * 4)
    else phi = 0.34 * Math.exp(-t / 0.12) * Math.cos(t * 16) * Math.min(1, t / 0.03)
  }
  if (next) {
    const wind = Math.min(WIND, last ? (next.at - last.at) * 0.72 : WIND), u = (T - (next.at - wind)) / wind
    if (u > 0) phi = lerp(phi, before(u, next.amp), Math.min(1, u * 3))
  }
  return phi
}

interface Bird { x: number; y: number; vx: number; vy: number; fly: boolean; flap: number; dir: number; col: number; hop: number; k: number; wait: number }
export interface Options { look: Look; sky: Sky; bells: number; now: () => number; calm?: boolean; make?: (w: number, h: number) => HTMLCanvasElement }

export class ChimeShow {
  readonly o: Options
  strikes: Strike[] = []
  pegs: Peg[] = []
  misses: Miss[] = []
  /** Where the hand is, in steps, or null at rest. */
  hand: number | null = null
  hub = '♪'
  mood: Mood3 = 'asleep'
  tilt: { x: number; y: number } | null = null
  readonly birds: Bird[]
  private t = 0
  private readonly bits: Bits
  private readonly dice = seeded(17)
  private art: { far: HTMLCanvasElement; front: HTMLCanvasElement; key: string } | null = null
  private cam = { x: 0, y: 0 }
  private lit = Array.from({ length: 8 }, () => 0)
  private rang = new Set<Strike>()
  private shake = 0
  private glow = 0
  private partyAt = -1
  private partyFor = 0
  private perfect = false
  private rings: { x: number; y: number; t: number; r: number; flat: number; bell: number; big: number }[] = []
  private sparks: { bell: number; x: number; y: number; tx: number; ty: number; t: number }[] = []
  private tags: { bell: number; s: string; col: string; t: number }[] = []
  private zeds: { x: number; y: number; t: number }[] = []
  private nextZed = 0.6
  private blink = 2

  constructor(o: Options) {
    this.o = o; this.bits = new Bits(this.dice); this.bits.calm = !!o.calm
    const y = o.look === 'tower' ? 19 : o.look === 'machine' ? 19 : 185, n = o.look === 'tower' ? 7 : 4
    this.birds = Array.from({ length: n }, (_, i) => ({ x: o.look === 'tower' ? 62 + i * 39 + this.dice() * 10 : o.look === 'machine' ? 40 + i * 92 + this.dice() * 14 : [42, 74, 288, 320][i], y, vx: 0, vy: 0, fly: false, flap: this.dice() * 6, dir: this.dice() < 0.5 ? -1 : 1, col: i % 3, hop: 0, k: 0.95 + this.dice() * 0.25, wait: 0 }))
  }
  setLook(sky: Sky, calm: boolean) { this.o.sky = sky; this.o.calm = calm; this.bits.calm = calm }
  get resting() { return !!this.o.calm && this.hand === null && !this.bits.busy && this.rings.length + this.tags.length + this.misses.length === 0 && this.strikes.every(s => this.o.now() - s.at > 1.5) }

  // ---------- where things are ----------

  private long(b: number) { return bellLong(this.o.look, b, this.o.bells) }
  private at(b: number) { return { x: bellX(b, this.o.bells), y: PLACE[this.o.look].beam + (this.o.look === 'ringers' ? 6 : 4) } }
  private get wheel() { return PLACE[this.o.look].wheel }
  /** Where the page puts its buttons, in percent of the canvas: each bell with the plate (or the ringer) under it. */
  static spots(look: Look, n: number) {
    const top = look === 'ringers' ? 196 : PLACE[look].beam - 16, bottom = look === 'ringers' ? H : PLACE[look].plate + 14, gap = bellX(1, n) - bellX(0, n)
    return Array.from({ length: n }, (_, i) => ({ left: `${((bellX(i, n) - gap / 2) / W) * 100}%`, width: `${(gap / W) * 100}%`, top: `${(top / H) * 100}%`, height: `${((bottom - top) / H) * 100}%` }))
  }
  /** Sends bits flying from a point on the picture. They are measured in units of 34 pixels, over a floor at the foot of the picture. */
  private spray(k: BitKind, count: number, x: number, y: number, speed: number, cols: readonly string[], r: number, life: number, wide = 0) { this.bits.spray(k, count, x / U, H / U, (H - y) / U, speed, cols, r, life, wide) }
  private readonly eye: Eye = { cos: 1, p: (x, y, z = 0) => ({ x: x * U, y: (y - z) * U, f: U }) }

  // ---------- what the page tells it ----------

  /** A groove starts: the bells wake up. */
  begin() { this.strikes = []; this.rang.clear(); this.pegs = []; this.misses = []; this.tags = []; this.mood = 'listen'; this.partyAt = -1; this.glow = 0; this.hub = '' }
  /** A note that may be seen is coming: its bell will be right over at `at`. Safe to say every frame. */
  plan(key: number, bell: number, at: number, amp = 1) {
    if (this.strikes.some(s => s.key === key)) return
    this.strikes.push({ bell, at, kind: 'auto', amp, key, from: 0 }); this.tidy()
  }
  /** You struck a bell, now. */
  strike(bell: number, kind: Exclude<Kind, 'auto'>) {
    const at = this.o.now(), from = swingAt(this.strikes, bell, at, this.o.calm)
    this.strikes.push({ bell, at, kind, amp: kind === 'lock' ? 1.12 : 0.9, from }); this.tidy()
    if (kind === 'lock' && !this.o.calm) this.shake = Math.max(this.shake, 0.25)
  }
  private tidy() { const old = this.o.now() - 4; this.strikes = this.strikes.filter(s => s.at > old).sort((a, b) => a.at - b.at); for (const s of this.rang) if (!this.strikes.includes(s)) this.rang.delete(s) }
  peg(step: number, bell: number, mine: boolean) {
    if (mine) this.pegs = this.pegs.filter(p => p.step !== step)
    const w = this.wheel, r = this.laneR(bell), a = -Math.PI / 2 + (this.o.look === 'machine' ? 0 : (step / 8) * Math.PI * 2), fly = mine && !this.o.calm && this.mood !== 'asleep' && this.o.now() > 0.5
    this.pegs.push({ step, bell, mine, born: this.t + (fly ? 0.2 : 0) })
    if (fly) { const p = this.mouth(bell); this.sparks.push({ bell, x: p.x, y: p.y, tx: w.x + Math.cos(a) * r, ty: w.y + Math.sin(a) * r, t: 0 }) }
  }
  private laneR(b: number) { return this.wheel.R * (0.43 + (b * 0.45) / Math.max(1, this.o.bells - 1)) }
  private mouth(b: number) { const p = this.at(b), L = this.long(b), q = onBell(0.95, 0, 0, swingAt(this.strikes, b, this.o.now(), this.o.calm)); return { x: p.x, y: p.y + q.y * L } }
  /** Where a slip fell on the wheel. */
  miss(at: number, bell: number, why: Why) {
    this.misses.push({ at: ((at % 8) + 8) % 8, bell, why, t: 0 })
    this.tags = this.tags.filter(g => g.bell !== bell)
    this.tags.push({ bell, t: 0, ...{ early: { s: 'too early', col: '#e8641b' }, late: { s: 'too late', col: '#2f6fd6' }, empty: { s: 'clunk', col: '#d23b46' }, bell: { s: 'not me!', col: '#d23b46' } }[why] })
    const p = this.mouth(bell); this.spray('puff', 7, p.x, p.y, 1.7, ['#ffffff', '#efe3d6'], 0.12, 0.5)
  }
  /** A beat of the clock: the birds on the roof bob to it, so the beat shows with the sound off. */
  beat(big: boolean) { for (const b of this.birds) if (!b.fly) b.hop = Math.max(b.hop, big ? 1 : 0.55) }
  /** The last note is in. */
  full() { this.mood = 'full'; this.glow = 0.5; this.bits.shout('All in!', 180 / U, (this.wheel.y - 10) / U, 0, 40, '#ffd84d', 1) }
  /** The whole groove once more, `secs` long: everything swings, the tower shakes and the birds go. */
  party(perfect: boolean, secs: number) {
    this.mood = 'party'; this.partyAt = this.t; this.partyFor = secs; this.perfect = perfect; this.glow = 1
    this.bits.clear(); this.birds.forEach((b, i) => { b.wait = 0.05 + i * 0.09 })
    if (perfect) this.bits.shout('PERFECT!', 180 / U, (this.o.look === 'ringers' ? 318 : 172) / U, 0, 46, '#ffd84d', 1.5)
    if (!this.o.calm) this.shake = 1
  }
  rest(perfect: boolean) {
    this.mood = 'done'; this.hub = '♪'
    // One last chord, all together.
    const at = this.o.now(); for (let b = 0; b < this.o.bells; b++) this.strikes.push({ bell: b, at: at + 0.02 * b, kind: 'ring', amp: 1.1, from: 0 }); this.tidy()
    for (let k = 0; k < (perfect ? 4 : 2); k++) this.spray('paper', 14, 60 + k * 80, 70, 2.6, TINT.map(x => x.face), 0.24, 1.8, 0.5)
  }
  /** Out of loops: they drop off again, one after another. */
  out() { this.mood = 'out'; this.hub = '♪' }

  // ---------- time ----------

  update(dt: number) {
    const T = this.o.now(), calm = !!this.o.calm
    this.t += dt
    this.shake = Math.max(0, this.shake - dt * 1.7)
    this.glow = Math.max(this.mood === 'party' ? 0.7 : 0, this.glow - dt * 0.7)
    const want = this.tilt && !calm ? this.tilt : { x: calm ? 0 : Math.sin(this.t * 0.33) * 0.25, y: calm ? 0 : Math.sin(this.t * 0.21) * 0.2 }
    this.cam.x += (want.x - this.cam.x) * Math.min(1, dt * 5); this.cam.y += (want.y - this.cam.y) * Math.min(1, dt * 5)
    // The moment a bell is right over: rings go out through the air from its mouth.
    for (const s of this.strikes) if (s.at <= T && !this.rang.has(s)) { this.rang.add(s); if (T - s.at < 0.12) this.struck(s) }
    if (this.hand !== null) { const k = Math.floor(this.hand) % 8; if (this.hand - Math.floor(this.hand) < 0.4) this.lit[k] = 1 }
    for (let k = 0; k < 8; k++) this.lit[k] = Math.max(0, this.lit[k] - dt * 3.4)
    for (const r of this.rings) r.t += dt
    this.rings = this.rings.filter(r => r.t < 0.62)
    for (const s of this.sparks) s.t += dt
    this.sparks = this.sparks.filter(s => s.t < 0.24)
    for (const g of this.tags) g.t += dt
    this.tags = this.tags.filter(g => g.t < 1.2)
    for (const m of this.misses) m.t += dt
    this.misses = this.misses.filter(m => m.t < 1.3)
    if (this.partyAt >= 0 && this.mood === 'party' && !calm) {
      const k = this.t - this.partyAt
      if (Math.floor(k / 0.16) !== Math.floor((k - dt) / 0.16)) this.spray(this.perfect ? 'star' : 'paper', this.perfect ? 3 : 2, 30 + this.dice() * 300, 60, 2, this.perfect ? ['#ffd84d', '#ffffff'] : TINT.map(x => x.face), 0.24, 1.3)
      if (this.partyFor && Math.floor((k / this.partyFor) * 4) !== Math.floor(((k - dt) / this.partyFor) * 4)) this.shake = Math.max(this.shake, 0.6)
    }
    this.flock(dt, calm)
    // Snores.
    this.nextZed -= dt
    if (this.nextZed < 0 && !calm) { this.nextZed = 0.7 + this.dice() * 0.9; if (this.mood === 'asleep' || this.mood === 'out') { const b = Math.floor(this.dice() * this.o.bells), p = this.o.look === 'ringers' ? { x: this.at(b).x + 16, y: 352 } : { x: this.at(b).x + this.long(b) * 0.3, y: this.at(b).y + this.long(b) * 0.4 }; this.zeds.push({ ...p, t: 0 }) } }
    for (const z of this.zeds) z.t += dt
    this.zeds = this.zeds.filter(z => z.t < 1.6)
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.4 + this.dice() * 2.5
    this.bits.update(dt)
  }
  private struck(s: Strike) {
    if (s.kind !== 'auto' && s.kind !== 'ring' && s.kind !== 'lock') return
    const L = this.long(s.bell), p = this.at(s.bell), m = onBell(1, 0, 0, OVER * s.amp), flat = 0.72
    if (this.o.calm) return
    this.rings.push({ x: p.x, y: p.y + m.y * L, t: 0, r: L * 0.6, flat, bell: s.bell, big: s.amp }, { x: p.x, y: p.y + m.y * L, t: -0.09, r: L * 0.6, flat, bell: s.bell, big: s.amp })
    if (s.kind === 'lock') this.spray('star', 8, p.x, p.y + m.y * L, 3, ['#ffffff', TINT[s.bell].hi, '#ffd84d'], 0.2, 0.6)
  }
  private flock(dt: number, calm: boolean) {
    for (const b of this.birds) {
      b.hop = Math.max(0, b.hop - dt * 5); b.flap += dt * (b.fly ? 26 : 2)
      if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0 && !calm) { b.fly = true; b.dir = b.x < 180 ? 1 : -1; if (this.dice() < 0.4) b.dir *= -1; b.vx = b.dir * (70 + this.dice() * 70); b.vy = this.o.look === 'ringers' ? -90 : 40 + this.dice() * 50 } }
      if (b.fly) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= (this.o.look === 'ringers' ? 20 : 130) * dt * (b.y > 60 ? 1.4 : 0.7) }
      else if (this.dice() < dt * 0.25) b.dir *= -1
    }
  }

  // ---------- painting ----------

  /** How a bell is held and how it feels, at this moment. */
  pose(b: number): BellPose {
    const T = this.o.now(), calm = !!this.o.calm, phi = swingAt(this.strikes, b, T, calm)
    let last: Strike | null = null, soon = 9
    for (const s of this.strikes) if (s.bell === b) { if (s.at <= T) last = s; else soon = Math.min(soon, s.at - T) }
    const t = last ? T - last.at : 99, k = last?.kind, slip = k === 'early' || k === 'late' || k === 'empty' || k === 'bell'
    const up = this.mood === 'listen' ? 0.62 : this.mood === 'asleep' ? 0 : this.mood === 'out' ? 0 : 0.8
    let open = up, face: Face = this.mood === 'asleep' || this.mood === 'out' ? 'sleep' : up < 0.7 ? 'doze' : 'up'
    const breath = calm ? 0 : Math.sin(this.t * 1.7 + b * 1.3)
    let roll = calm ? 0 : breath * 0.018, squash = face === 'sleep' ? breath * 0.12 : 0, lit = 0
    if (soon < WIND) open = Math.max(open, 1 - soon / WIND)
    if (last && !slip) {
      open = Math.max(open, 1 - clamp((t - 0.7) / 0.9, 0, 1)); lit = Math.max(0, 1 - t / 0.34)
      if (t < 0.55) face = 'sing'; else if (t < 1.1 && k === 'lock') face = 'glad'; else if (t < 1.4 && face === 'sleep') face = 'doze'
      if (!calm) squash += -0.5 * Math.exp(-t / 0.09) * Math.cos(t * 30)
    }
    if (soon < WIND * 0.4) face = 'sing'
    if (this.mood === 'party' || this.mood === 'done' || this.mood === 'full') { if (face !== 'sing') face = 'glad'; open = 1; if (this.mood === 'party' && !calm) roll += Math.sin((this.t - this.partyAt) * 6 + b) * 0.07 }
    if (slip && t < 1.25) {
      open = 1; const fade = clamp((1.25 - t) / 0.3, 0, 1)
      if (k === 'early') { face = 'early'; if (!calm) roll += (0.3 * Math.min(1, t / 0.05) * Math.exp(-t / 0.7) + Math.sin(t * 38) * 0.05 * Math.exp(-t / 0.3)) * 1 }
      if (k === 'late') { face = 'late'; open = 0.42; if (!calm) roll -= 0.3 * ease(clamp(t / 0.35, 0, 1)) * fade }
      if (k === 'empty') { face = 'shy'; if (!calm) roll += Math.sin(t * 20) * 0.08 * Math.exp(-t / 0.25) }
      if (k === 'bell') { face = 'no'; if (!calm) roll += Math.sin(t * 15) * 0.16 * Math.exp(-t / 0.4) }
    }
    if (this.blink < 0 && face === 'up') open = 0
    // Eyes follow the hand round the wheel, the same for everyone.
    const w = this.wheel, a = this.hand === null ? Math.PI / 2 : -Math.PI / 2 + (this.o.look === 'machine' ? 0 : (this.hand / 8) * Math.PI * 2), p = this.at(b)
    const lx = w.x + Math.cos(a) * w.R * 0.7 - p.x, ly = w.y + Math.sin(a) * w.R * 0.7 - (p.y + 40), d = Math.hypot(lx, ly) || 1
    const look = slip && t < 1.25 ? { x: k === 'late' ? 0.2 : Math.sin(t * 5) * 0.9, y: 0.5 } : face === 'sing' ? { x: 0, y: 0.1 } : { x: lx / d, y: ly / d }
    // The clapper lags behind the bell, meets the lip on the note, and drops back.
    let tongue = phi * 0.35
    if (last && !slip) tongue = phi * 0.35 + (OVER * 0.3 + 0.38) * Math.exp(-t / 0.1)
    if (soon < WIND) tongue = lerp(tongue, phi + 0.4 * ease(clamp(1 - soon / (WIND * 0.4), 0, 1)), ease(clamp(1 - soon / WIND, 0, 1)))
    return { phi, roll, tongue, face, open, look, lit, squash }
  }

  /** What never moves, painted once at the canvas's own size: `S` real pixels to one of ours. */
  private layers(S: number) {
    const { look, sky, bells } = this.o, key = `${look}${sky}${bells}:${S}`
    if (this.art?.key === key || !this.o.make) return this.art
    const P = PAINT[sky], far = this.o.make(Math.ceil((W + SPARE * 2) * S), Math.ceil((H + SPARE * 2) * S)), front = this.o.make(Math.ceil(W * S), Math.ceil(H * S))
    const a = far.getContext('2d')!, b = front.getContext('2d')!
    a.scale(S, S); a.translate(SPARE, SPARE); paintSky(a, P, sky, look === 'tower' ? 176 : look === 'machine' ? 158 : 150, look === 'ringers' ? 222 : 262, look === 'tower' ? 112 : look === 'machine' ? 84 : 72)
    b.scale(S, S); paintFront(b, look, P, sky)
    if (look === 'tower') drawDial(b, P, this.wheel.x, this.wheel.y, this.wheel.R)
    if (look === 'ringers') drawDialRing(b, P, this.wheel)
    return (this.art = { far, front, key })
  }

  draw(c: Ctx, w: number, h: number) {
    const { look, sky, bells: n } = this.o, P = PAINT[sky], m = c.getTransform(), S = Math.round(m.a * (w / W) * 1000) / 1000, art = this.layers(S), lean = this.cam
    c.save(); c.scale(w / W, h / H)
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip()
    if (art) { c.save(); c.setTransform(1, 0, 0, 1, m.e, m.f); c.drawImage(art.far, Math.round((-SPARE - lean.x * 9) * S), Math.round((-SPARE - lean.y * 5) * S)); c.restore() }
    for (let i = 0; i < 3; i++) drawCloud(c, P, ((i * 150 + this.t * (3 + i * 1.6) + 40) % 460) - 50 - lean.x * 12, (look === 'ringers' ? 62 : 84) + i * 17, 0.7 + i * 0.18)
    if (look === 'ringers') drawGlass(c, P, this.wheel, sky)
    const q = this.shake * this.shake, sx = Math.sin(this.t * 61) * q * 4, sy = Math.sin(this.t * 73) * q * 3
    // The last lap: the whole tower rocks on its foot.
    const rock = look === 'tower' && this.mood === 'party' && !this.o.calm ? Math.sin(((this.t - this.partyAt) / Math.max(0.1, this.partyFor)) * Math.PI * 8) * 0.016 : 0
    c.translate(180 + sx, H + sy); c.rotate(rock); c.translate(-180, -H)
    if (art) { c.save(); c.scale(1 / S, 1 / S); c.drawImage(art.front, 0, 0); c.restore() }
    if (this.glow > 0.01) { c.save(); c.globalAlpha = Math.min(1, this.glow) * 0.32; const p = look === 'ringers' ? this.wheel : { x: 180, y: 120 }; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + this.t * 0.3; c.fillStyle = '#fff3b8'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(a) * 420, p.y + Math.sin(a) * 420); c.lineTo(p.x + Math.cos(a + 0.2) * 420, p.y + Math.sin(a + 0.2) * 420); c.fill() } c.restore() }
    const poses = Array.from({ length: n }, (_, b) => this.pose(b))
    if (look === 'machine') this.machine(c, poses)
    drawWheel(c, P, this.wheel.x, this.wheel.y, this.wheel.R, { hand: this.hand, pegs: this.pegs, misses: this.misses, bells: n, hub: this.hub, lit: this.lit, turns: look === 'machine', t: this.t }, sky === 'blue')
    if (look === 'machine') this.reader(c)
    this.plates(c, poses)
    if (look === 'ringers') this.ringers(c, poses, false)
    // The shadows bells throw on what is behind them, then the bells, the nearest last.
    const order = poses.map((_, b) => b).sort((a, b) => poses[a].phi - poses[b].phi)
    for (const b of order) {
      const p = this.at(b), L = this.long(b), o = poses[b], lead = 1 + Math.max(0, o.phi) * 0.5
      const e = onBell(0.9, 0, 0, o.phi)
      c.globalAlpha = 0.16; ball(c, p.x + 9 * lead, p.y + e.y * L + 6 * lead, L * 0.5, L * 0.3, '#2a1230'); c.globalAlpha = 1
    }
    for (const b of order) {
      const p = this.at(b), L = this.long(b)
      c.save(); c.translate(p.x, p.y); drawBell(c, b, L, poses[b], this.t, look === 'ringers'); c.restore()
      // The block it turns with.
      const turn = poses[b].phi
      c.save(); c.translate(p.x, p.y - 4); beam(c, P, -L * 0.2, -7 - turn * 3, L * 0.4, 11); ball(c, -L * 0.13, -1 - turn * 5, 1.8, 1.8, P.rim); ball(c, L * 0.13, -1 - turn * 5, 1.8, 1.8, P.rim); c.restore()
    }
    if (look === 'ringers') this.ringers(c, poses, true)
    this.air(c)
    for (const b of this.birds) if (b.y > -30 && b.x > -30 && b.x < W + 30) { c.save(); c.translate(b.x, b.y - ease(b.hop) * 5); drawBird(c, P.bird[b.col], b.dir, b.fly ? 1 : 0, b.flap, !b.fly && this.mood === 'asleep', b.k); c.restore() }
    this.tagsOn(c)
    this.bits.draw(c, this.eye); this.bits.drawWords(c, this.eye, W, H)
    c.restore(); c.restore()
  }

  /** Rings going out from the mouths, sparks on their way to the wheel, and snores. */
  private air(c: Ctx) {
    for (const r of this.rings) if (r.t > 0) { const k = r.t / 0.62, R = r.r * (0.7 + out(k) * 1.05 * r.big); c.globalAlpha = (1 - k) ** 1.4 * 0.9; line(c, 5.5 * (1 - k) + 0.6, '#ffffff', () => c.ellipse(r.x, r.y, R, R * r.flat, 0, 0, 7)); line(c, 3 * (1 - k) + 0.4, TINT[r.bell].face, () => c.ellipse(r.x, r.y, R * 0.94, R * 0.94 * r.flat, 0, 0, 7)) }
    c.globalAlpha = 1
    for (const s of this.sparks) { const k = ease(clamp(s.t / 0.2, 0, 1)); for (let i = 0; i < 4; i++) { const q = clamp(k - i * 0.09, 0, 1); c.globalAlpha = 1 - i * 0.24; ball(c, lerp(s.x, s.tx, q) + Math.sin(q * 3.1) * 24, lerp(s.y, s.ty, q), 6 - i, 6 - i, i ? TINT[s.bell].face : '#ffffff') } }
    c.globalAlpha = 1
    for (const z of this.zeds) { const k = z.t / 1.6; c.globalAlpha = Math.sin(k * Math.PI); text(c, 'z', z.x + Math.sin(z.t * 4) * 4 + k * 8, z.y - k * 26, 11 + k * 6, this.o.sky === 'day' ? '#6b5fa3' : '#ffffff') } c.globalAlpha = 1
  }
  private tagsOn(c: Ctx) {
    for (const g of this.tags) {
      const p = this.at(g.bell), pop = this.o.calm ? 1 : g.t < 0.1 ? g.t / 0.1 : 1, y = (this.o.look === 'ringers' ? 322 : p.y + this.long(g.bell) * 1.12) - (this.o.calm ? 0 : Math.min(1, g.t * 4) * 5)
      c.save(); c.globalAlpha = g.t > 0.95 ? (1.2 - g.t) / 0.25 : 1; c.font = '700 14px Fredoka, sans-serif'; const w = c.measureText(g.s).width + 18
      c.translate(clamp(p.x, w / 2 + 4, W - w / 2 - 4), y); c.scale(pop, pop)
      c.fillStyle = g.col; c.beginPath(); c.roundRect(-w / 2, -12, w, 24, 12); c.fill(); text(c, g.s, 0, 1, 14, '#ffffff'); c.restore()
    }
  }
  /** The bells' numbers. */
  private plates(c: Ctx, poses: readonly BellPose[]) {
    const { look, sky, bells: n } = this.o, y = PLACE[look].plate
    if (look === 'ringers') return
    for (let b = 0; b < n; b++) {
      const x = bellX(b, n), lit = poses[b].lit
      ball(c, x, y + 2.5, 12, 12, TINT[b].deep); ball(c, x, y, 12, 12, lit > 0 ? '#ffffff' : TINT[b].face); if (lit > 0) { c.globalAlpha = 1 - lit; ball(c, x, y, 12, 12, TINT[b].face); c.globalAlpha = 1 }
      text(c, String(b + 1), x, y + 1, 14, TINT[b].in)
    }
    void sky
  }

  // ---------- the music machine ----------

  private machine(c: Ctx, poses: readonly BellPose[]) {
    const P = PAINT[this.o.sky], { x, y, R } = this.wheel, a = -((this.hand ?? 0) / 8) * Math.PI * 2, n = this.o.bells
    // Two small cogs it drives, so you see it is one machine.
    const cog = (cx: number, cy: number, r: number, teeth: number, turn: number, face: string, side: string) => {
      const ring = (col: string, dy: number) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < teeth * 4; i++) { const q = turn + (i / (teeth * 4)) * Math.PI * 2, rr = i % 4 < 2 ? r + 5 : r - 2; c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(q) * rr, cy + dy + Math.sin(q) * rr) } c.closePath(); c.fill() }
      ring(side, 5); ring(face, 0)
    }
    cog(58, 398, 25, 12, -a * 3.6 + 0.1, P.trim, P.trimLo); ball(c, 58, 398, 9, 9, P.trimHi)
    cog(302, 398, 25, 12, -a * 3.6 + 0.2, P.trim, P.trimLo); ball(c, 302, 398, 9, 9, P.trimHi)
    ball(c, x + 3, y + 12, R * 1.2, R * 1.2, '#00000026')
    cog(x, y, R * 1.15, 40, a, P.rim, P.rimLo)
    ball(c, x, y, R * 1.08, R * 1.08, P.faceLo); ball(c, x, y + 2, R * 1.06, R * 1.05, P.face)
    // Ropes: from the reader along the shelf, round a pulley, up to each clapper.
    for (let b = 0; b < n; b++) {
      const bx = bellX(b, n), o = poses[b], e = onBell(0.93, 0, 0, o.tongue), py = this.at(b).y + e.y * this.long(b), tug = clamp(o.lit + Math.max(0, o.phi) * 0.8, 0, 1)
      line(c, 2.2, this.o.sky === 'blue' ? '#cdbdf5' : '#8a6a4a', () => { c.moveTo(180 + (b - (n - 1) / 2) * 5, y - R * 1.24); c.lineTo(180 + (b - (n - 1) / 2) * 5, 200); c.lineTo(bx, 200); c.lineTo(bx + Math.sin(this.t * 40) * tug * 1.6, py + 6) })
      ball(c, bx, 199, 5.5, 5.5, P.trimLo); ball(c, bx, 198, 4, 4, P.trimHi)
    }
  }
  /** The fixed comb the pegs pass under: one small lever for each bell, which kicks as its bell rings. */
  private reader(c: Ctx) {
    const P = PAINT[this.o.sky], { x, y, R } = this.wheel, n = this.o.bells
    c.globalAlpha = 0.18; c.fillStyle = '#000000'; c.beginPath(); c.roundRect(x - 3, y - R * 1.2, 13, R * 0.96, 5); c.fill(); c.globalAlpha = 1
    c.fillStyle = P.handLo; c.beginPath(); c.roundRect(x - 5, y - R * 1.3, 10, R * 1.05, 5); c.fill(); c.fillStyle = P.hand; c.beginPath(); c.roundRect(x - 5, y - R * 1.3, 8, R * 1.04, 4); c.fill()
    for (let b = 0; b < n; b++) { const r = this.laneR(b), k = this.pose(b).lit; c.save(); c.translate(x, y - r); c.rotate(-k * 0.9); line(c, 4.5, TINT[b].deep, () => { c.moveTo(0, 0); c.lineTo(12, 0) }); ball(c, 13, 0, 3.6, 3.6, TINT[b].face); c.restore(); ball(c, x, y - r, 3, 3, '#ffffff') }
    ball(c, x, y - R * 1.3, 8, 8, P.handLo); ball(c, x, y - R * 1.31, 6.5, 6.5, P.hand)
  }

  // ---------- the ringers ----------

  private ringers(c: Ctx, poses: readonly BellPose[], front: boolean) {
    const n = this.o.bells, k = n > 4 ? 0.66 : 0.78, T = this.o.now()
    for (let b = 0; b < n; b++) {
      const o = poses[b], x = bellX(b, n), p = this.at(b)
      let last: Strike | null = null, soon = 9
      for (const s of this.strikes) if (s.bell === b) { if (s.at <= T) last = s; else if (s.kind === 'auto') soon = Math.min(soon, s.at - T) }
      const t = last ? T - last.at : 9, slip = last && (last.kind === 'early' || last.kind === 'late' || last.kind === 'empty' || last.kind === 'bell')
      // The rope drags the ringer down first, then up off the floor as the bell goes over.
      let up = 0
      if (!this.o.calm) { if (!slip && t < 0.52) up = Math.sin((t / 0.52) * Math.PI) * 44; if (slip && last!.kind === 'early' && t < 0.7) up = Math.sin((t / 0.7) * Math.PI) * 16; if (soon < WIND) up = lerp(up, -7, ease(clamp((WIND - soon) / WIND, 0, 1))) }
      const foot = 424 - Math.max(0, up), hand = foot - 62 * k + Math.min(0, up) * -1
      if (!front) {
        line(c, 3, this.o.sky === 'blue' ? '#cdbdf5' : '#8a6a4a', () => { c.moveTo(x + 12, p.y); c.lineTo(x + 12, hand - 6) })
        continue
      }
      line(c, 3, this.o.sky === 'blue' ? '#cdbdf5' : '#a8835c', () => { c.moveTo(x + 12, hand - 40); c.lineTo(x + 12, hand + 8) }); ball(c, x + 12, hand + 6, 4.4, 7, '#e8453c')
      c.globalAlpha = 0.25; ball(c, x, 425, 24 * k * (1 - Math.max(0, up) / 90), 6 * k, INK); c.globalAlpha = 1
      const mood: Mood = o.face === 'sleep' ? 'sleep' : o.face === 'early' ? 'shock' : o.face === 'late' ? 'dizzy' : o.face === 'shy' ? 'scared' : o.face === 'no' ? 'squished' : o.face === 'sing' || o.face === 'glad' ? 'happy' : 'ok'
      c.save(); c.translate(x - 4, foot); c.rotate(o.roll * 0.8); const sq = o.squash * 0.12 + (soon < WIND ? 0.12 * (1 - soon / WIND) : 0); c.scale(k * (1 + sq), k * (1 - sq))
      drawSweet(c, CAST[b], { mood, look: { ...o.look, shut: o.open < 0.12 }, t: this.t, kick: up > 4 ? Math.sin(this.t * 24) : 0, up: clamp(0.45 + up / 50, 0.45, 1) }); c.restore()
      c.fillStyle = TINT[b].in; c.beginPath(); c.roundRect(x - 9, 425, 18, 14, 5); c.fill(); text(c, String(b + 1), x, 432.5, 11, '#ffffff')
    }
  }
}
/** Which sweet rings which bell, by colour: marshmallow, cupcake, gumdrop, toffee, macaron. */
const CAST = [1, 5, 0, 2, 3]

/** Coloured glass round the window's edge, with the sky behind it. */
function drawGlass(c: Ctx, P: (typeof PAINT)[Sky], w: { x: number; y: number; R: number }, sky: Sky) {
  for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + ((k - 0.5) / 8) * Math.PI * 2; c.globalAlpha = sky === 'blue' ? 0.35 : 0.42; c.fillStyle = [P.face, P.glow][k % 2]; c.beginPath(); c.moveTo(w.x, w.y); c.arc(w.x, w.y, w.R * 1.1, a, a + Math.PI / 4); c.fill() }
  c.globalAlpha = 1
}
function drawDialRing(c: Ctx, P: (typeof PAINT)[Sky], w: { x: number; y: number; R: number }) {
  line(c, w.R * 0.13, P.trimLo, () => c.ellipse(w.x, w.y + 3, w.R * 1.13, w.R * 1.13, 0, 0, 7)); line(c, w.R * 0.13, P.trim, () => c.ellipse(w.x, w.y, w.R * 1.13, w.R * 1.13, 0, 0, 7))
  c.globalAlpha = 0.6; line(c, 2, P.trimHi, () => c.arc(w.x, w.y, w.R * 1.16, Math.PI * 1.05, Math.PI * 1.7)); c.globalAlpha = 1
  c.globalAlpha = 0.28; line(c, 2, P.trimLo, () => { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; c.moveTo(w.x, w.y); c.lineTo(w.x + Math.cos(a) * w.R * 1.06, w.y + Math.sin(a) * w.R * 1.06) } }); c.globalAlpha = 1
}
