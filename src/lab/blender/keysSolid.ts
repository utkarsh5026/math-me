import { BOLTS, D, H, KeysShow, MID, W, type Options } from '../../components/keysShow'
import { LOOKS } from '../../components/KeysPieces'
import { PALETTE } from '../../components/ui'
import { box as plate, text } from '../../components/keysArt'
import type { Mood as Face } from '../../components/chaserArt'
import { near, PiBody, WHITE, type Feel, type Pen } from '../../components/buddies/body'
import { castPainter, loadModels, loadPicture } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { clamp, ease, lerp } from '../../components/show/clock'
import { box, copyTo, I, Lens, mix, move, mul, put, rgb, turnX, turnZ, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import deepBin from './keysDeep.bin?url'
import wallBin from './keysWall.bin?url'
import seaUrl from './keys-sea.webp?url'
import lidUrl from './keys-lid.webp?url'
import paperUrl from './keys-paper.webp?url'
import corkUrl from './keys-cork.webp?url'

/**
 * Keys in two places made in Blender (keys.py). Everything that happens comes
 * from the real show (keysShow.ts): this paints it in 3D, and adds the keys
 * you hold, hung on a panel under the door. A key has its picture on one side
 * and its number on the other, and two teeth: one goes with every use.
 *
 * The camera is the show's own, so a door's face stays exactly where the flat
 * one is, and the same buttons lie over its locks.
 */
/** Pixels of the show's picture in one unit here; the whole picture's height; and how far up the door's middle is moved. */
const U = 62.5, CY = 1.7, FLOOR = -122 / U, LEAN = 26, NEXT = 640 / U, R = 100 / U
export const TALL = 472
/** How wide each digit is when it is 1 tall, from keys.py. */
const WIDE = [0.594, 0.379, 0.603, 0.593, 0.573, 0.52, 0.545, 0.566, 0.567, 0.545]
const FEEL: Record<Face, Feel> = { ok: 'wait', happy: 'happy', shock: 'shock', scared: 'oops', dizzy: 'dizzy' } as Record<Face, Feel>
/** A key on the panel, as the page knows it. `value` is left out while it may not be seen. */
export interface Hung { value: number | null; uses: number; state: 'idle' | 'picked' | 'good' | 'bad' }
type Place = { x: number; y: number; z: number; s: number; a: number; roll: number; bend: number }

/** Where each key's button goes, and its middle on the picture. */
export function cells(n: number) {
  const cols = n > 4 ? 3 : 2, w = cols === 3 ? 118 : 150
  return Array.from({ length: n }, (_, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), x = W / 2 + ((i % cols) - (inRow - 1) / 2) * w, y = 336 + row * 86; return { x, y, w, left: `${((x - w / 2) / W) * 100}%`, top: `${((y - 43) / TALL) * 100}%`, width: `${(w / W) * 100}%`, height: `${(86 / TALL) * 100}%` } })
}
export const lockSpots = (n: number) => KeysShow.spots(n).map(s => ({ ...s, top: `${(parseFloat(s.top) * H) / TALL}%`, height: `${(parseFloat(s.height) * H) / TALL}%` }))

export abstract class KeysSolid extends KeysShow implements BuddyShow {
  readonly pi = new PiBody(); readonly ip = new PiBody()
  hung: readonly Hung[] = []
  private at: Place[] = []
  private teeth: number[] = []
  /** How far each lock has been filled by the keys tried on it: 1 is exactly right. */
  protected fill: number[]
  private tease = 0
  protected readonly lens = new Lens()
  /** Where the camera stands when nothing leans it, in the show's pixels off the door's middle. */
  protected abstract readonly stand: { x: number; y: number }
  protected abstract light(): Mood
  /** A room whose door is at the middle of `m`; `here` is the one you are in. */
  protected abstract room(P: Pen, m: Mat, here: boolean): void
  /** The door itself, its middle at `m`. The next one has no locks yet. */
  protected abstract leaf(P: Pen, m: Mat, next: boolean): void
  protected abstract beyond(P: Pen, m: Mat): void
  protected abstract panel(P: Pen, m: Mat): void
  protected abstract beam(P: Pen, m: Mat): void
  protected abstract cheeky(P: Pen, m: Mat, k: number): void
  /** How much the eye moves when the show leans, across and up. */
  protected readonly sway = { x: 0.6, y: 0.6 }
  /**
   * The panel stands on the floor as near as it has to, so its foot is at the
   * bottom of the picture even when the eye leans down. `wee` keeps it the
   * same size there, however near that is.
   */
  protected get near() { const low = this.stand.y + LEAN * this.sway.y, f = (TALL - 4 - MID.y - low) / (122 - low); return { z: (D * (1 - 1 / f)) / U, wee: 1.314 / f } }

  constructor(o: Options) { super(o); this.fill = o.locks.map(() => 0); this.pi.led = this.ip.led = true; this.pi.room = this.ip.room = 0; this.ip.sly = true }
  protected get T() { return this.calm ? 1 : this.clock.t }
  protected get roomNo() { return this.o.room ?? 1 }
  override get resting() { return super.resting && this.pi.since > 1 }
  get quiet() { return !this.busy && !this.bits.busy }

  // ---------- the show, with what 3D adds ----------
  override good(lock: number, worn: readonly number[], left: number, stars = 0) {
    super.good(lock, worn, left, stars)
    this.clock.act(0.34, 0.2, k => { this.fill[lock] = ease(k) })
  }
  override bad(lock: number, sum: number, last = false) {
    super.bad(lock, sum, last)
    const to = clamp(sum / this.locks[lock], 0.06, 1.82)
    this.clock.act(0.2, 0.2, k => { this.fill[lock] = to * ease(k) })
    this.clock.act(0.4, 0.3, k => { this.fill[lock] = to + (this.calm ? 0 : Math.sin(k * 30) * 0.05 * (1 - k)) })
    this.clock.act(1.15, 0.35, k => { this.fill[lock] = to * (1 - ease(k)) })
    this.clock.at(0.45, () => { this.tease = 1.5; this.ip.set('tease') })
  }
  override stuck(trouble: readonly number[]) { super.stuck(trouble); this.clock.at(1.1, () => { this.tease = 2.2; this.ip.set('giggle') }) }
  protected override settle() { super.settle(); this.fill = this.open.map(Number) }

  override update(dt: number) {
    super.update(dt); this.tease = Math.max(0, this.tease - dt)
    const party = this.ending && this.walk > 0.2, want: Feel = party ? (this.walk < 1 ? 'party' : 'happy') : FEEL[this.mood] ?? 'wait'
    const { pi, ip } = this
    if (pi.feel !== want) pi.set(want)
    pi.look = this.sel >= 0 ? [clamp(this.look.x * 0.9, -1, 1), 0.5] : [0.3, 0.1]; pi.calm = ip.calm = this.calm; pi.yaw = party ? 0 : 0.35
    pi.update(dt); ip.update(dt)
    // Keys not in a lock glide home to their own pegs, where they turn over.
    this.hung.forEach((_, i) => { const to = this.place(i), now = this.at[i], held = this.held.some(h => h.i === i); if (!now || held || this.calm) { this.at[i] = to; return } for (const k of ['x', 'y', 'z', 's', 'a', 'roll', 'bend'] as const) now[k] = near(now[k], to[k], k === 'roll' ? 13 : 20, dt) })
    this.hung.forEach((h, i) => { this.teeth[i] = this.calm ? h.uses : near(this.teeth[i] ?? h.uses, h.uses, 9, dt) })
  }

  // ---------- where things are ----------
  /** Where the eye is, in the show's pixels off the door's middle. */
  private get eye() { const e = this.lean; return { x: this.stand.x + e.x * this.sway.x, y: this.stand.y + e.y * this.sway.y } }
  /** The spot `z` in front of the door that is seen at (x, y) on the picture, however the eye leans. */
  protected seen(x: number, y: number, z: number): V3 { const e = this.eye, f = D / (D - z * U); return [((x - MID.x - e.x) / f + e.x) / U, CY - ((y - MID.y - e.y) / f + e.y) / U, z] }
  private aim() {
    const e = this.eye, far = D / U, l = this.lens, at: V3 = [e.x / U, CY - e.y / U, 0]
    l.look(at, 0, 0, far, 2 * Math.atan(TALL / 2 / D), W / TALL)
    // The picture slides the other way by as much as the eye moved, so the door's face stays put.
    const nx = ((MID.x + e.x - W / 2) * 2) / W, ny = (-(MID.y + e.y - TALL / 2) * 2) / TALL, v = new Float32Array(l.vp)
    for (const c of [0, 1, 2, 3]) { v[c * 4] += nx * v[c * 4 + 3]; v[c * 4 + 1] += ny * v[c * 4 + 3] }
    l.vp = v
  }
  private home(i: number): Place {
    const c = cells(this.hung.length)[i], h = this.hung[i], { z: at, wee } = this.near, big = c.w > 120 ? 1.62 : 1.4, half = (57 * big * 1.314) / 2, lift = h.state === 'picked' ? 0.14 : 0, worn = h.uses === 0, [x, y, z] = this.seen(c.x + half, c.y - 5 + (worn ? 4 : 0), at + (0.24 + lift) * wee)
    return { x, y, z, s: big * wee, a: worn ? -0.1 : 0, roll: h.value !== null ? Math.PI : 0, bend: worn ? 1 : 0 }
  }
  /** Where a key belongs just now: on its pegs, on its way, or in a lock. */
  private place(i: number): Place {
    const home = this.home(i), h = this.held.find(q => q.i === i)
    if (!h) return home
    const s = this.spot(h.lock), d = h.side ? 1 : -1, size = this.locks.length > 2 ? 0.82 : 1, off = (36 + 12 * (1 - h.inn) - 15 * h.inn) * d
    const lock: Place = { x: (s.x - MID.x + off) / U, y: CY - (s.y - MID.y) / U, z: 0.2, s: size, a: h.side ? Math.PI : 0, roll: h.turn, bend: h.bend }
    const blend = (k: number, up: number, spin = 0): Place => ({ x: lerp(home.x, lock.x, k), y: lerp(home.y, lock.y, k) + Math.sin(k * Math.PI) * up, z: lerp(home.z, lock.z, k) + Math.sin(k * Math.PI) * 0.5, s: lerp(home.s, lock.s, k), a: lerp(home.a, lock.a, k) + spin, roll: lerp(h.spit || h.turn ? home.roll : 0, lock.roll, k), bend: Math.max(home.bend, h.bend) })
    if (h.gone > 0) return blend(1 - ease(h.gone), h.spit ? 0.9 : 0.25, h.spit ? Math.sin(h.gone * Math.PI) * d * 2.2 : 0)
    const p = blend(h.fly, 0.3); p.a += h.jig * 0.12; return p
  }

  // ---------- drawing ----------
  protected number(P: Pen, n: number, m: Mat, tall: number, col: V3 | string, f: Finish = { shadow: false }) {
    const s = String(n).split('').map(Number), gap = 0.07, all = s.reduce((a, d) => a + WIDE[d], 0) + gap * (s.length - 1); let x = -all / 2
    for (const d of s) { P.draw(`kd${d}`, put(m, (x + WIDE[d] / 2) * tall, 0, 0, 0, 0, 0, tall), col, f); x += WIDE[d] + gap }
  }
  private key(P: Pen, i: number) {
    const k = this.at[i], h = this.hung[i]; if (!k || !h) return
    const atHome = !this.held.some(q => q.i === i), worn = h.uses === 0 && atHome, [face, , ink] = PALETTE[LOOKS[i].tone], a = k.a, px = k.s / U, M = mul(mul(put(I, k.x, k.y, k.z, 0, 0, a), turnX(k.roll)), put(I, 0, 0, 0, 0, 0, 0, k.s)), cos = Math.cos(k.roll), metal: Finish = { shine: worn ? 0.35 : 2 }, brass = worn ? '#9b958c' : WHITE, tone = worn ? mix(rgb(face), rgb('#a7a2ad'), 0.72) : rgb(face)
    P.draw('kBow', M, brass, metal); P.draw('kFace', M, (h.state === 'bad' && (atHome || this.label)) ? '#ff6b6b' : tone); P.draw('kRoot', M, brass, metal)
    const tip = put(M, -14 / U, 0, 0, 0, 0, -k.bend * 0.75); P.draw('kTip', tip, brass, metal)
    // A tooth for each use left. A spent one drops off.
    const left = this.teeth[i] ?? h.uses
    for (const t of [0, 1]) { const q = clamp(left - t, 0, 1); if (q > 0.02) P.draw('kTooth', put(tip, (3.2 + t * 8.4) / U, -(1 - q) * 0.5, 0, 0, 0, (1 - q) * 2, 0.35 + q * 0.75), '#ffffff', { glow: 0.35 }) }
    const bow = mul(M, move(-42 / U, 0, 0))
    if (cos > -0.1) P.draw(`kPic${i}`, put(mul(bow, turnZ(-a)), 0, 0, 3.7 / U), worn ? '#ddd8e0' : '#ffffff', { shadow: false, glow: 0.15 })
    if (cos < 0.1 && h.value !== null) this.number(P, h.value, put(mul(mul(bow, turnX(Math.PI)), turnZ(-a)), 0, 0, 3.7 / U), 19 / U, ink, { shadow: false })
    if (h.state === 'picked' && atHome) P.draw('kHalo', put(I, k.x - 42 * px, k.y, k.z, 0, 0, 0, (17.5 * px) / 0.53), '#fff2b0', { glow: 1, shadow: false })
  }
  protected solids(P: Pen) {
    const go = this.walk * NEXT, here = move(0, CY, go), walking = this.walk > 0 && this.walk < 1, bob = walking && !this.calm ? Math.abs(Math.sin(this.walk * 16)) * 0.06 : 0
    // What you have walked past is behind you, and would only throw its shadow over the keys.
    const passed = go > D / U
    if (!passed) this.room(P, here, true)
    if (this.door > 0) { const next = move(0, CY, go - NEXT); this.room(P, next, false); this.leaf(P, next, true); if (!passed) this.beyond(P, here); if (go < D / U) P.draw(['kCake', 'kDuck', 'kToad'][(this.o.prize ?? 0) % 3], put(here, 1.62, FLOOR + 0.5 + this.leap / U, -4.3, 0, -0.35 + Math.sin(this.T * 2) * 0.06, 0, 0.85), WHITE) }
    const L = mul(mul(mul(here, move(-R, 0, -0.16)), put(I, 0, 0, 0, 0, this.door * 1.7, 0)), move(R, 0, 0.16))
    if (!passed) this.leaf(P, L, false)
    if (this.bar > 0) this.beam(P, put(here, 0, lerp(182 / U, 0, this.bar), 0.62))
    if (this.tease > 0) this.cheeky(P, here, clamp(Math.min(this.tease, (this.calm ? 9 : this.ip.since)) * 5, 0, 1))
    // Pi walks beside you, and the panel comes along.
    const pz = 0.95, [px] = this.seen(46, 0, pz); this.pi.draw(P, put(I, px, CY + FLOOR + 0.62 + bob + this.hop / U, pz, 0, 0, 0, 0.56))
    const { z: pz2, wee } = this.near; this.panel(P, put(I, ...this.seen(W / 2, 380 + bob * 40, pz2), 0, 0, 0, wee)); this.hung.forEach((_, i) => this.key(P, i))
  }
  /** Everything the next frame would draw, for a test. */
  frame(P: Pen) { this.aim(); this.solids(P) }
  /** Where something is on the picture, in the show's pixels. */
  see(p: V3) { const s = this.lens.see(p); return { x: s.x * W, y: s.y * TALL } }
  override draw(c: CanvasRenderingContext2D, w: number, h = (w * TALL) / W) {
    const P = castPainter(); if (!P) return
    this.dirty = false; this.aim(); this.solids(P); P.flush(this.lens, c.canvas.width, c.canvas.height, this.light()); copyTo(c, P as unknown as Painter, c.canvas.width, c.canvas.height, w, h)
    const s = this.clock.shake * 5, t = this.clock.t; c.save(); c.scale(w / W, w / W); if (s > 0.05) c.translate(Math.sin(t * 71) * s, Math.cos(t * 59) * s)
    const eye = { cos: 1, p: (x: number, y: number, z = 0) => ({ x: x * 34, y: (y - z) * 34, f: 34 }) }
    this.bits.draw(c, eye)
    if (this.label) {
      const { lock, s: say } = this.label, p = this.spot(lock), lw = say.length * 8.6 + 18, x = clamp(p.x, lw / 2 + 4, W - lw / 2 - 4), y = Math.max(15, p.y - 47)
      plate(c, x - lw / 2, y - 12, lw, 28, 13, '#a82a40'); plate(c, x - lw / 2, y - 13, lw, 26, 13, '#d64545'); text(c, say, x, y, 16, '#fff')
    }
    this.sign(c, this.roomNo + +(this.walk === 1)); this.bits.drawWords(c, eye as never, W, H); c.restore()
  }
  protected sign(c: CanvasRenderingContext2D, n: number) { plate(c, 138, 4, 84, 23, 8, '#2a1f5c99'); text(c, `Room ${n}`, 180, 15, 14, '#fff') }

  /** What both kinds of lock do: land, light up, show their number and, once open, a tick. */
  protected eachLock(m: Mat, draw: (l: number, at: Mat, on: boolean, bad: boolean, chosen: boolean) => void) {
    this.locks.forEach((_, l) => {
      const s = this.spot(l), d = this.drop[l] ?? 1; if (d <= 0) return
      const on = this.open[l] && this.pull[l] > 0.3, chosen = l === this.sel && !on && !this.bar
      draw(l, put(m, (s.x - MID.x) / U, -(s.y - MID.y) / U, 0.02 + (1 - d) * 2.4, 0, 0, 0, chosen ? 1.1 : 1.02), on, this.trouble.includes(l) || this.label?.lock === l, chosen)
    })
  }
  protected bolts(m: Mat, draw: (l: number, at: Mat, k: number, still: Mat) => void) { BOLTS[this.locks.length].forEach((d, l) => { const k = this.pull[l], turned = put(m, 0, 0, 0, 0, 0, (-d * Math.PI) / 180); draw(l, put(turned, (85 - k * 24) / U, 0, 0), k, put(turned, 111 / U, 0, 0)) }) }
}

// ---------- the deep sea station ----------
const boxy = (x: number, y: number, z: number, r = 0.04) => box(x, y, z, r)
const PX = 139 / U, PY = 104 / U

export class DeepShow extends KeysSolid {
  protected readonly stand = { x: 0, y: 6 }
  /** 0 just under the waves, 1 where no light comes: a little lower in every room. */
  private get deep() { return clamp((this.roomNo - 1 + this.walk) / 5, 0, 1) }
  private water(k = 1): V3 { const d = this.deep, c = mix(mix([0.47, 0.9, 0.9], [0.12, 0.5, 0.75], clamp(d * 2, 0, 1)), [0.07, 0.13, 0.36], clamp(d * 2 - 1, 0, 1)); return this.dark ? mix(c, [0.05, 0.12, 0.3], 0.35).map(v => v * k) as unknown as V3 : c.map(v => v * k) as unknown as V3 }
  protected light(): Mood {
    const w = this.water(), d = this.deep, k = (this.dark ? 0.66 : 1) * (1 - d * 0.36), lit = this.pull.map(p => clamp(p, 0, 1)), go = this.walk * NEXT
    return { sun: [0.58 * k, 0.56 * k, 0.48 * k], sky: mix([0.5 * k, 0.54 * k, 0.54 * k], w, 0.16 + d * 0.2), floor: mix([0.3, 0.42, 0.44], w, 0.5), top: rgb('#16424d'), low: this.dark ? rgb('#1d4450') : rgb('#4a8c95'), light: [0.3, 1, 1.15], lamps: [
      { at: [-PX, CY + PY, 0.7 + go], colour: [w[0] * 0.8, w[1] * 0.8, w[2] * 0.9], reach: 2.3 }, { at: [PX, CY + PY, 0.7 + go], colour: [w[0] * 0.8, w[1] * 0.8, w[2] * 0.9], reach: 2.3 },
      // A warm lamp over your shoulder, so faces and brass never go cold.
      { at: [0.4, CY - 0.6, 4.6], colour: [0.55, 0.42, 0.26], reach: 5.5 }, { at: [1.2, CY + 1, go - NEXT + 3.5], colour: [0.9 * this.door, 0.72 * this.door, 0.42 * this.door], reach: 5 },
      ...lit.map((v, l) => { const [x, y] = this.bulb(l); return { at: [x * 0.9, CY + y, 0.9 + go] as V3, colour: [0.3 * v, 0.95 * v, 0.62 * v] as V3, reach: 1.7 } }),
    ] }
  }
  /** A lamp for each lock, on the wall either side. */
  private bulb(l: number): readonly [number, number] { return [l % 2 ? 2.42 : -2.42, l > 1 ? -0.28 : 0.52] }
  protected room(P: Pen, m: Mat, here: boolean) {
    const T = this.T, sea: Finish = { pic: { name: 'keysSea', size: 2.2, at: [T * 0.021, T * 0.013] }, shadow: false }, w = this.water(1)
    P.draw('ksRoom', m, WHITE, sea); P.draw('ksWall', m, WHITE, { ...sea, pic: { ...sea.pic!, size: 3.1 } }); P.draw('ksRim', m, WHITE, { shine: 2, shadow: false })
    for (let i = 0; i < 2; i++) P.draw('ksDeck', put(m, 0, FLOOR + 0.02, i * 3.48), WHITE, { ...sea, pic: { ...sea.pic!, size: 2.6 } })
    for (const s of [-1, 1]) P.draw('ksPort', put(m, s * PX, PY, 0), WHITE, { shine: 2, shadow: false })
    this.locks.forEach((_, l) => { const [x, y] = this.bulb(l), on = here ? clamp(this.pull[l], 0, 1) : 0, q = put(m, x, y, 0.0, Math.PI / 2); P.draw('ksBulb', q, mix(rgb('#b9655c'), [0.45, 1, 0.72], on), { glow: on * 0.95 + 0.06, shadow: false }); P.draw('ksLamp', q, WHITE) })
    // Outside: the sea, and whoever swims by from one window to the other.
    for (const s of [-1, 1]) { P.draw(boxy(1.3, 1.1, 0.02), put(m, s * 3.25, PY, -1.5), w, { glow: 1, shadow: false, pic: { name: 'keysSea', size: 1.5, at: [T * 0.03, -T * 0.02] } }) }
    const jelly = this.deep > 0.55
    for (let i = 0; i < 3; i++) {
      const way = i % 2 ? -1 : 1, x = (((T * (0.26 + i * 0.07) + i * 2.3) % 7) - 3.5) * way, y = PY + [0.1, -0.14, 0.2][i] + Math.sin(T * 1.3 + i) * 0.06, z = -0.55 - i * 0.24
      if (Math.abs(x) < 1.4) continue
      if (jelly) P.draw('ksJelly', put(m, x, y + 0.12, z, 0, T * 0.3, 0, 0.42, 0.42 + Math.sin(T * 2.4 + i) * 0.05, 0.42), ['#ff9de0', '#8fe9ff', '#c9a6ff'][i], { glow: 0.85, shadow: false })
      else P.draw('ksFish', put(m, x, y, z, 0, (way < 0 ? Math.PI : 0) + Math.sin(T * 7 + i) * 0.18, 0, 0.62), ['#ff8a4a', '#ffd23f', '#ff7fa8'][i], { shadow: false, glow: 0.25 })
    }
    for (let i = 0; i < 6; i++) { const k = (T * 0.22 + i * 0.17) % 1; P.draw('bead', put(m, (i % 2 ? 1 : -1) * (PX + Math.sin(i * 5) * 0.26), PY - 0.5 + k, -0.4, 0, 0, 0, 0.035 + (i % 3) * 0.01), '#eaffff', { glow: 0.7, shadow: false }) }
    P.draw('ksCrate', put(m, 2.36, FLOOR + 0.04, 0.6, 0, -0.35, 0, 0.58), '#ffffff')
  }
  protected beyond(P: Pen, m: Mat) { P.draw('ksTube', put(m, 0, 0, -3.42), WHITE, { shadow: false }); P.draw('ksDeck', put(m, 0, FLOOR + 0.02, -3.46), WHITE); P.draw('ksCrate', put(m, 1.62, FLOOR + 0.04, -4.3, 0, -0.35), '#ffffff') }
  protected leaf(P: Pen, m: Mat, next: boolean) {
    P.draw('ksHatch', m, WHITE); P.draw('ksAxle', m, WHITE, { shine: 2 }); P.draw('ksWheel', put(m, 0, 0, 0.44, 0, 0, next ? 0 : -this.wheel), WHITE)
    if (next) return
    this.bolts(m, (_, at, k, still) => { P.draw('ksBolt', put(at, 0, 0, 0.05), WHITE, { shine: 1, glow: k > 0.5 ? 0.12 : 0 }); P.draw('ksGuide', put(still, 0, 0, 0), WHITE) })
    this.eachLock(m, (l, at, on, bad, chosen) => {
      P.draw('ksDial', at, on ? '#8ff0c2' : bad ? '#ff9c92' : WHITE, { glow: on ? 0.12 : 0 })
      if (on) P.draw('kTick', put(at, 0, 0, 0.26, 0, 0, 0, 0.36), '#0b6b4b', { shadow: false }); else this.number(P, this.locks[l], put(at, 0, -0.005, 0.25), 0.41, '#21364a')
      if (chosen) P.draw('kHalo', put(at, 0, 0, 0.13, 0, 0, 0, 0.96), '#fff3a6', { glow: 1, shadow: false })
      // The pressure the two keys make climbs round the dial to the notch at the top, stops short of it or runs past.
      P.draw('ksNotch', put(at, 0, 0.345, 0.25, 0, 0, 0, 1.25), on ? '#0b6b4b' : '#e2483d', { shadow: false })
      const f = this.fill[l], N = Math.floor(f * 14 + 1e-6)
      if (f > 0.02 && !on) for (let i = 0; i <= N; i++) { const a = (i === N ? f : i / 14) * Math.PI; P.draw('bead', put(at, -Math.sin(a) * 0.325, -Math.cos(a) * 0.325, 0.26, 0, 0, 0, i === N ? 0.055 : 0.032), f > 1.01 ? '#e2483d' : '#1f9ec4', { glow: 0.5, shadow: false }) }
    })
  }
  protected beam(P: Pen, m: Mat) { P.draw('ksBar', m, WHITE); for (const s of [-1, 1]) P.draw('ksHook', put(m, s * 2.0, 0, -0.14), WHITE, { shine: 2 }) }
  protected panel(P: Pen, m: Mat) {
    P.draw('ksPanel', m, WHITE); this.pegs(P, '#ffe9b8')
  }
  protected pegs(P: Pen, col: string) { for (const c of cells(this.hung.length)) for (const d of [0.06, 0.24]) P.draw('kPeg', put(I, ...this.seen(c.x + c.w * d, c.y - 11, this.near.z + 0.07 * this.near.wee), 0, 0, 0, this.near.wee), col, { shadow: false }) }
  protected cheeky(P: Pen, m: Mat, k: number) { this.ip.yaw = -0.2; this.ip.draw(P, put(m, PX, PY - 0.06 - (1 - k) * 0.9, -0.62, 0, 0, 0, 0.42)) }
  protected override sign(c: CanvasRenderingContext2D, n: number) { plate(c, 138, 5, 84, 23, 11, '#123f4a'); plate(c, 138, 3, 84, 23, 11, '#ffc62e'); text(c, `Room ${n}`, 180, 15, 14, '#123f4a') }
}

// ---------- behind the skirting board ----------
/** Each room's tin, and the fairy lights. */
const TINS = ['#5b8fe0', '#e8706a', '#4fb596', '#9a7fe0', '#eba43c'], FAIRY: V3[] = [[1, 0.42, 0.42], [1, 0.83, 0.35], [0.45, 0.9, 0.6], [0.5, 0.75, 1]], BULBS = [-1.95, -0.65, 0.65, 1.95]

export class WallShow extends DeepShow {
  protected override readonly stand = { x: 0, y: 52 }; protected override readonly sway = { x: 0.6, y: 0.3 }
  /** How lit each bulb is. Every lock that opens lights its share. */
  private lit(i: number) { const n = this.locks.length, l = Math.floor((i * n) / 4); return clamp(this.pull[l], 0, 1) }
  protected override light(): Mood {
    const k = this.dark ? 0.5 : 1, go = this.walk * NEXT
    return { sun: [0.72 * k, 0.56 * k, 0.38 * k], sky: [0.5 * k + 0.05, 0.43 * k + 0.05, 0.45 * k + 0.1], floor: [0.4 * k, 0.28 * k, 0.24 * k], top: rgb('#3a2436'), low: this.dark ? rgb('#3c2838') : rgb('#7b5548'), light: [-0.9, 0.75, 1.1], lamps: [
      { at: [0.6, CY - 0.9, 4.4], colour: [0.42, 0.32, 0.22], reach: 5.5 }, { at: [1.2, CY + 1, go - NEXT + 3.5], colour: [0.95 * this.door, 0.7 * this.door, 0.4 * this.door], reach: 5 },
      ...BULBS.map((x, i) => { const v = 0.1 + this.lit(i) * 1.5; return { at: [x, CY + 1.55, 0.95 + go] as V3, colour: FAIRY[i].map(c => c * v) as unknown as V3, reach: 2.9 } }),
    ] }
  }
  protected override room(P: Pen, m: Mat, here: boolean) {
    const paper: Finish = { pic: { name: 'keysPaper', size: 2.6, at: [0.1, 0.5] }, shadow: false }
    P.draw('kmWall', m, WHITE, paper); for (const s of [-1, 1]) P.draw(boxy(0.1, 2.5, 3.5), put(m, s * 3.5, 0.3, 3.5), '#e9cfa0', { ...paper, shine: 0 })
    P.draw(boxy(3.5, 0.1, 3.5), put(m, 0, 2.95, 3.5), '#6b4636', { shadow: false, shine: 0 })
    for (let i = 0; i < 2; i++) P.draw('kmFloor', put(m, 0, FLOOR, i * 3.5), WHITE, { shadow: false })
    P.draw(boxy(3.4, 0.13, 0.05), put(m, 0, FLOOR + 0.13, -0.02), '#b57a4c', { shadow: false, shine: 0.1 }); P.draw('kmTwine', m, WHITE)
    for (const s of [-1, 1]) P.draw('kmPost', put(m, s * 2.62, FLOOR, 0.5, 0, 0.3), s < 0 ? '#f2b630' : '#46a886')
    P.draw('kmWire', put(m, 0, 0.1, 0), WHITE); BULBS.forEach((x, i) => { const on = here ? this.lit(i) : 0, sway = this.calm ? 0 : Math.sin(this.T * 1.4 + i * 2) * 0.09, q = put(m, x, 1.79, 0.42, 0, 0, sway); P.draw('kmSocket', q, WHITE); P.draw('kmFairy', q, mix(FAIRY[i].map(c => c * 0.62) as unknown as V3, mix(FAIRY[i], [1, 1, 1], 0.25), on), { glow: 0.1 + on * 0.9, shadow: false }) })
    P.draw('kmBox', put(m, 2.25, FLOOR, 0.62, 0, -0.25, 0, 0.85), WHITE); P.draw('kmBox', put(m, 2.32, FLOOR + 0.34, 0.6, 0, 0.2, 0, 0.72), '#cfe6ff')
  }
  protected override beyond(P: Pen, m: Mat) {
    for (const s of [-1, 1]) P.draw(boxy(0.1, 2.2, 1.75), put(m, s * 1.95, 0, -1.75), '#b98a66', { shadow: false, shine: 0 })
    P.draw(boxy(2, 0.1, 1.75), put(m, 0, 2.1, -1.75), '#8d6148', { shadow: false, shine: 0 }); P.draw('kmFloor', put(m, 0, FLOOR, -3.5), WHITE, { shadow: false }); P.draw('kmReel', put(m, 1.62, FLOOR, -4.3), WHITE)
  }
  protected override leaf(P: Pen, m: Mat, next: boolean) {
    const tin = TINS[(this.roomNo - 1 + +next) % TINS.length]
    P.draw('kmLid', m, '#f0cf86', { shine: 2 }); P.draw('kmTop', m, tin, { pic: { name: 'keysLid', size: 2.64, at: [0.5, 0.5] }, shine: 0.9, shadow: false }); P.draw('kmBack', m, WHITE, { shine: 2 })
    P.draw('kmButton', put(m, 0, 0, 0.1, 0, 0, next ? 0 : -this.wheel), WHITE)
    if (next) return
    this.bolts(m, (l, at, k, still) => { P.draw('kmStub', put(at, 0.1 * (1 - k), 0, 0, 0, 0, 0, 0.84, 0.95, 0.95), ['#e2574c', '#3f9f7c', '#f2b630', '#7b61ff'][l], { glow: k > 0.5 ? 0.15 : 0 }); P.draw('kmStaple', put(still, 0, 0, 0.02, 0, 0, 0, 1, 0.8, 1), WHITE, { shine: 2 }) })
    this.eachLock(m, (l, at, on, bad, chosen) => {
      P.draw('kmCap', at, on ? '#58cf9f' : bad ? '#ef5350' : '#d9564a', { shine: 1 }); P.draw('kmLabel', at, on ? '#d9ffe9' : bad ? '#ffd9d2' : '#fff8e6', { shadow: false })
      if (on) P.draw('kTick', put(at, 0, 0, 0.21, 0, 0, 0, 0.42), '#0b6b4b', { shadow: false }); else this.number(P, this.locks[l], put(at, 0, 0, 0.17), 0.45, '#4a2b28')
      if (chosen) P.draw('kHalo', put(at, 0, 0, 0.1, 0, 0, 0, 0.98), '#fff3a6', { glow: 1, shadow: false })
    })
  }
  protected override beam(P: Pen, m: Mat) { P.draw('kmRuler', m, WHITE); for (const s of [-1, 1]) P.draw('kmPin', put(m, s * 2.05, 0, 0.04, 0, 0, 0, 1.2), '#e2483d') }
  protected override panel(P: Pen, m: Mat) { P.draw('kmCork', m, WHITE, { pic: { name: 'keysCork', size: 2.1, at: [0.2, 0.1] } }); P.draw('kmEdge', m, WHITE); this.pegs(P, '#e2574c') }
  protected override cheeky(P: Pen, m: Mat, k: number) { this.ip.yaw = -0.5; this.ip.draw(P, put(m, 2.35, FLOOR + 1.1 - (1 - k) * 0.9, 0.25, 0, 0, 0, 0.5)) }
  protected override sign(c: CanvasRenderingContext2D, n: number) { plate(c, 138, 5, 84, 23, 4, '#5a3626'); plate(c, 138, 3, 84, 23, 4, '#f7e7c4'); text(c, `Room ${n}`, 180, 15, 14, '#5a3626') }
}

// The same functions every time, so useBuddies doesn't start over.
export const loadDeep = () => Promise.all([loadModels(deepBin, true), loadPicture('keysSea', seaUrl)]).then(() => undefined)
export const loadWall = () => Promise.all([loadModels(wallBin, true), loadPicture('keysLid', lidUrl), loadPicture('keysPaper', paperUrl), loadPicture('keysCork', corkUrl)]).then(() => undefined)
