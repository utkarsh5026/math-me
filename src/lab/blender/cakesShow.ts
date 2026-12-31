import { clamp, ease, lerp, type Clock } from '../../components/show/clock'
import { BENDS, box, copyTo, Lens, mix, move, mul, put, rgb, size, turnX, turnY, turnZ, type Finish, type Mat, type Painter, type Solid, type V3 } from '../../components/show/solid3d'
import type { Cam, Vec } from '../../components/show/camera'
import type { Bits } from '../../components/show/bits'
import { outline, type Disc } from '../../components/pancakeArt'
import { PancakeShow, type Aids, type Tell } from '../../components/pancakeShow'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { between, castPainter } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'

/**
 * Lab: Pancakes in 3D (models: cakes.py). The game's own show
 * (src/components/pancakeShow.ts) still runs everything: the rules, the
 * physics, the timings and the sounds. This paints what it says with Blender's
 * models instead of drawing it. Two looks:
 *
 *   toss   the show as it is: the whole lot goes over as one, Pi on top
 *   slip   Pi flies the spatula. The lot goes up and slips off the top one at a
 *          time, turning over as it falls in underneath, so you see why the
 *          order turns round
 *
 * Places are in the show's own units: x right, y up, z towards you, 0 on the table.
 */
export type CakeLook = 'toss' | 'slip'
interface Flight { t: number; dur: number; z: number; y: number; th: number; turn: number; high: number; mid: number; dip: number; quiet?: boolean; drop?: boolean; leap?: boolean; slip?: { i: number; zs: number | null; up: number; wide: number } }
interface Body { v: number; r: number; y: number; z: number; th: number; s: number; sv: number; f: number; fv: number; set: number; lag: number; fl: Flight | null; lit: number; sag: Float64Array }
interface Bit { k: string; x: number; y: number; z: number; t: number; life: number; r: number; col: string; a: number }
/** What the lab reads out of the running show. Building the real one would open these up properly. */
interface Guts {
  body: Map<number, Body>; T: number; want: number | null; spat: { k: number; out: number }; zoom: number; W: number; H: number; cam: Cam; cheer: boolean; dance: boolean; air: number; busy: boolean
  toss: { load: number; left: number; k: number; peak: number; lead: number }
  pi: { dip: number; z: number; spin: number; mood: string | null; look: number; lookY: number; up: number; fl: { t: number; dur: number } | null }
  fid: { k: string } | null; butter: { z: number; s: number; on: boolean; tip: number } | null; cherry: { z: number } | null; berries: { j: number; q: number; a: number; k: number }[]; run: number; glow: number
  bits: Bits; clock: Clock; hinting: Aids | null
  disc(b: Body, j: number): Disc; hints(c: CanvasRenderingContext2D, rows: readonly Disc[], a: Aids): void; wisps(c: CanvasRenderingContext2D): void
  size(v: number): number; settle(q: number): void; launch(moved: readonly number[], k: number, load: number, undoing: boolean): void; fly(b: Body, f: Flight, j: number, goal: number, d: number): void; land(b: Body, f: Flight, j: number): void; tell(e: Tell): void; face(m: string, s: number): void
}

const { sin, cos, PI } = Math
/** One of the show's units in the painter's, and where the pancakes start. */
const G = 0.7, BASE = 0.2, ROOT = size(G), W = '#ffffff', CHOC = '#54290f', SYRUP: V3 = [1.12, 1.3, 1.2], PITCH = 0.075, HANG = 0.4, FOV = 0.3
/** Pi's size, and how far above its feet its hat ends. */
const PK = 0.56, HAT = 1.42
const SIDES = { toss: [-2.36, 2.36], slip: [-2.32, 3.28] } as const
/** Where Pi's cushion is when the blade is under the pancakes. */
const SEAT = 2.62
/** In the slip: seconds to lift off, and one pancake's trip round to the bottom. */
const RISE = 0.13, TRIP = 0.28
/** Far enough apart that they don't fall through each other, and the biggest lot still takes just over a second. */
const gapFor = (n: number) => clamp(0.62 / n, 0.095, 0.17)
const thick = (n: number) => (n <= 5 ? 0.5 : n <= 7 ? 0.47 : 0.43)
const headroom = (look: CakeLook) => (look === 'toss' ? 1.62 : 1.05)
/** Height of the canvas for a width of 1. */
export const cakeShape = (look: CakeLook, n: number) => (BASE + n * thick(n) + headroom(look) + 0.62) / (SIDES[look][1] - SIDES[look][0])
const FEEL: Record<string, Feel> = { terror: 'shock', scared: 'oops', squished: 'oops', brave: 'shy', sleepy: 'think', drool: 'star', happy: 'happy', ok: 'wait' }
/** Where syrup runs: which way round (0 is straight at you, where the numbers are), how far down, how thick, how late. */
const RUNS = [[-1.18, 0.62, 0.075, 0.12], [-0.62, 0.95, 0.095, 0], [0.52, 0.8, 0.09, 0.05], [1.0, 1, 0.08, 0.1], [1.45, 0.5, 0.07, 0.16]] as const

export class CakesShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  private readonly g: Guts; private readonly lens = new Lens(); private night = -1; private w = 1; private h = 1
  /** The numbers ease to where there is room for them, by pancake: how high on the edge, how big. */
  private readonly nums = new Map<number, { y: number; s: number }>()
  /** Seconds since the butter landed on the hat, since the syrup began and since it was served. */
  private melt = 0; private pour = 0; private won = 0
  /** Pi's flying spatula: how high, how far swung away behind (0 is in), and how fast it rises. */
  private ride = { y: 2, out: 1, v: 0 }
  private still = 0
  constructor(readonly look: CakeLook, readonly e: PancakeShow) {
    this.g = e as unknown as Guts; this.pi.led = true; this.pi.room = 0
    // Seen in perspective, a very wide one hides the number of a very small one under it. So the small ones are a little bigger here, and all a little thicker.
    const n = e.stack.length; this.g.T = thick(n); this.g.size = v => 2 * (0.47 + (0.53 * v) / n); for (const b of this.g.body.values()) b.r = this.g.size(b.v); this.g.settle(1); if (!this.g.pi.fl) this.g.pi.z = BASE + n * this.g.T
    this.pi.hat = 1; this.pi.set('wait')
    if (look === 'slip') this.teach()
    if (e.o.served) { this.melt = this.won = 9; this.pour = 9 }
  }

  /** The slip's own way to flip, put in place of the show's. Everything about the rules stays where it was. */
  private teach() {
    const g = this.g, launch = g.launch.bind(g), fly = g.fly.bind(g)
    g.launch = (moved, k, load, undoing) => {
      const bodies = moved.map(v => g.body.get(v)!), n = moved.length
      // Reduced motion, or a flip made while they are still falling: the show knows how to catch those.
      if (this.pi.calm || bodies.some(b => b.fl)) { launch(moved, k, load, undoing); g.pi.fl = null; return }
      const wide = Math.max(...bodies.map(b => b.r)), low = Math.min(...bodies.map(b => b.z)), quick = undoing ? 0.75 : 1
      g.toss = { load, left: n, k, peak: low + (n + 2) * g.T + 0.9, lead: moved[0] }; g.air = 1
      bodies.forEach((b, i) => { b.fl = { t: -(RISE + i * gapFor(n)) * quick, dur: TRIP * quick, z: b.z, y: 0, th: 0, turn: 1, high: 0, mid: 0, dip: 0, slip: { i, zs: null, up: 0, wide } }; b.set = 0; b.fv += 4 * load })
      g.face('happy', 0.9)
    }
    g.fly = (b, f, j, goal, d) => {
      const s = f.slip
      if (!s) { fly(b, f, j, goal, d); return }
      f.t += d
      const landed = g.toss.k + 1 - g.toss.left
      if (f.t < 0) {
        // Held up on the spatula, and rising just enough for what has gone in underneath.
        s.up += (0.5 + g.T * (landed + 1.1) - s.up) * Math.min(1, d * 13); b.z = f.z + s.up; for (let m = 0; m < b.sag.length; m++) { const x = (m / (b.sag.length - 1)) * 2.4; b.sag[m] = Math.max(0, x - 1) ** 2 * 0.2 * b.f }
        return
      }
      s.zs ??= b.z
      const k = clamp(f.t / f.dur, 0, 1), a = ease(k) * PI, over = (1 - cos(a)) / 2
      b.th = a; b.y = sin(a) * (s.wide * 0.98 + 0.25); b.z = lerp(s.zs, goal, over) + sin(Math.min(1, k * 2) * PI) * 0.42 * b.r * 0.5; b.lag = 0.34 * sin(a) * (0.5 + b.r / 4)
      for (let m = 0; m < b.sag.length; m++) { const x = (m / (b.sag.length - 1)) * 2.4; b.sag[m] = 0.05 * x * x * (1 - k * 0.6) }
      if (k >= 1) { g.land(b, f, j); g.tell({ k: 'bop', i: s.i }) }
    }
  }

  get resting() { return this.pi.calm && this.still > 0.8 && this.e.resting }
  get quiet() { return !this.g.busy && !this.g.cheer && this.g.want === null && this.still > 2 }
  doze(asleep: boolean) { this.pi.set(asleep ? 'sleep' : 'wait') }
  poke() { this.still = 0 }

  update(real: number) {
    const { e, g, pi } = this, calm = pi.calm, sky = +this.dark; this.still += real
    if (!!e.o.calm !== calm || !!e.o.dark !== this.dark) { e.setLook(this.dark, calm); this.still = 0 }
    if (this.night < 0) this.night = sky; else if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-4 * real)) }
    e.update(real); if (g.busy || g.want !== null) this.still = 0
    if (g.butter?.on) this.melt += calm ? 9 : real
    if (g.run > 0) this.pour += real
    if (e.state === 'sorted' && g.cheer) this.won += calm ? 9 : real
    const feel: Feel = g.cheer ? (g.pi.fl ? 'shock' : g.dance ? 'party' : 'happy') : g.pi.fl && this.look === 'toss' ? 'shock' : FEEL[g.pi.mood ?? g.fid?.k ?? ((g.want && g.want > e.stack.length * 0.6) ? 'scared' : 'ok')] ?? 'wait'
    if (feel !== pi.feel && pi.feel !== 'sleep') pi.set(feel); else if (pi.feel === 'sleep' && this.still < 1) pi.set('wait')
    // Eyes on where the spatula is.
    const deep = g.want ? clamp((g.want / e.stack.length) * 1.4, 0.2, 1) : 0
    pi.look = this.look === 'toss' || this.won ? [g.pi.look * 0.8, g.want ? -deep : -0.1] : [-0.75, 0]
    pi.bare = !!g.butter
    if (this.look === 'slip') this.steer(real)
    pi.update(real)
  }
  /** Pi's flight: in under the pancakes when you press, up with the lot as it empties, and hovering beside the stack otherwise. */
  private steer(d: number) {
    const { g, e } = this, r = this.ride, held = [...g.body.values()].filter(b => b.fl?.slip && b.fl.t < 0), under = g.want === null ? null : g.body.get(e.stack[g.want])
    const at = held.length ? Math.min(...held.map(b => b.z)) : under && g.spat.k === g.want ? under.z : null, to = at === null ? BASE + e.stack.length * g.T * 0.55 + (this.pi.calm ? 0 : sin(g.clock.t * 1.7) * 0.12) : at - 0.05
    const was = r.y; r.y += (to - r.y) * (this.pi.calm ? 1 : 1 - Math.exp(-(at === null ? 6 : 26) * d)); r.v = d ? lerp(r.v, (r.y - was) / d, 0.3) : 0
    r.out += ((held.length ? 0 : g.want !== null ? g.spat.out : 1) - r.out) * (this.pi.calm ? 1 : 1 - Math.exp(-20 * d))
  }

  // ---------- where things are ----------
  /** Stands the camera so that the plate, the stack and Pi all fit, in any shape of picture. */
  private aim(w: number, h: number) {
    const { g } = this; this.w = w; this.h = h
    // The show works out how far back to stand from the height it has.
    const [l, r] = SIDES[this.look]; g.W = w; g.H = h * ((r - l) / 4.64)
    const z = 1 / g.zoom, top = BASE + this.e.stack.length * g.T + headroom(this.look), mid = (l + r) / 2, must: V3[] = []
    for (const [x, y, d] of [[l, 0, 1], [r, 0, 1], [l, top / 2, 0], [r, top / 2, 0], [mid, top, 0], [mid, -0.5, 1.6]]) must.push([(mid + (x - mid) * z) * G, (y < 0 ? y : (y + 0.5) * z - 0.5) * G, d * G])
    const sp = sin(PITCH), cp = cos(PITCH), back: V3 = [0, sp, cp], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], t = Math.tan(FOV / 2), sides: [V3, number][] = [[[1, 0, 0], (t * w) / h], [[0, cp, -sp], t]]
    const edge = ([a, q]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, a) + q * dot(p, back))), far = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1])))
    const at: [number, number, number] = [0, 0, 0]; for (const q of sides) { const m = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * m }
    const q = g.clock.shake ** 2, T = g.clock.t * 60; at[0] += sin(T * 1.7) * q * 0.06; at[1] += cos(T * 2.3) * q * 0.08
    this.lens.look(at, 0, PITCH, far, FOV, w / h)
  }
  /** The show's flat camera, answered by the 3D one, so its hints, confetti and words land in the right places. */
  private spot([x, y, z]: Vec) { const p = this.lens.see([x * G, z * G, y * G]); return { x: p.x * this.w, y: p.y * this.h, f: p.s * this.h * G } }
  private readonly cam = { n: 4, cos: sin(PITCH), sin: cos(PITCH), px: (v: Vec) => this.spot(v), p: (x: number, y: number, z = 0) => this.spot([x - 2, y - 2, z]) } as unknown as Cam
  /** The place under a point of the canvas, by the stack at rest, or null when it is off the stack. */
  rowAt(px: number, py: number): number | null {
    const { g, e } = this, n = e.stack.length, f = this.cam.px([0, 1.4, 1]).f, side = Math.abs(px - this.cam.px([0, 1.4, 1]).x) / f
    // From the top down, the first one whose foot is below the press. Its own top edge isn't asked: a narrow one's foot is
    // further back, so between it and a wide one under it there is a strip of the wide one's top, and that must count too.
    for (let j = 0; j < n; j++) {
      const z = BASE + (n - 1 - j) * g.T, r = g.body.get(e.stack[j])!.r, y = (r + 1.4) / 2
      if (j === 0 && py <= this.cam.px([0, y, z + g.T]).y - 14) return null
      if (py <= this.cam.px([0, y, z]).y + (j === n - 1 ? 16 : 0)) return side <= Math.max(r + 0.3, 1.2) ? j : null
    }
    return null
  }

  // ---------- the picture ----------
  private tint(a: string, b: string) { return mix(rgb(a), rgb(b), Math.max(0, this.night)) }
  private at(x: number, y: number, z: number, ...more: number[]) { return put(ROOT, x, y, z, ...(more as [])) }
  /** The middle of a pancake, turned over as far as `th`. */
  private middle(d: Disc, th: number) { return mul(mul(mul(ROOT, move(d.x, d.z, d.y)), turnZ(d.roll)), turnX(th)) }
  private bend(d: Disc, th: number, spin: number, t: number, wide = 1): Finish['bend'] { const c = cos(th), hang = new Float32Array(BENDS + 1); for (let i = 0; i <= BENDS; i++) hang[i] = (d.sag((i / (BENDS - 1)) * d.r * wide) * c) / t; return { hang, trail: [-sin(spin), cos(spin), (d.lag * d.r) / t] } }
  private pancake(P: Pen, b: Body, d: Disc, over: Disc | null, d8: number) {
    const th = d.th + (d.side % 2 ? PI : 0), spin = d.v * 2.1, m = mul(mul(this.middle(d, th), turnY(spin)), size(d.r, d.t, d.r))
    P.draw('cake', m, W, { shine: 0.3, glow: Math.min(0.45, b.lit * 0.5), pic: { name: 'crumb', size: d.r * 2 * G, at: [0.5, 0.5], top: true }, bend: this.bend(d, th, spin, d.t) })
    // Its number, on the part of the edge that a wider one above leaves free. There is one on its back too, for when that comes round.
    let y = 0, s = d.t * 0.72
    if (!b.fl) {
      const e = this.lens.eye, ey = e[1] / G, ez = e[2] / G, foot = d.z - d.t / 2 - d.sag(d.r), high = foot + d.t, seen = (r: number, z: number) => z - ((ey - z) / (ez - r)) * (r - d.r)
      // The plate's rim stands in front of the lowest one's foot.
      const lid = over && over.r > d.r ? seen(over.r, over.z - over.t * 0.42 - over.sag(over.r)) : high, top = Math.min(high, lid), low = this.look === 'toss' ? Math.max(foot, seen(2.26, BASE + 0.15)) : foot, room = Math.max(0, top - low)
      s = Math.min(s, room * 0.95); y = (top + low) / 2 - (high + foot) / 2
    }
    const q = this.nums.get(b.v) ?? { y, s }, k = this.pi.calm ? 1 : 1 - Math.exp(-18 * d8); q.y = lerp(q.y, y, k); q.s = lerp(q.s, s, k); this.nums.set(b.v, q)
    if (q.s < d.t * 0.2) return
    for (const a of [d.th, d.th + PI]) if (cos(a) > 0.2) P.draw(`choc${d.v}`, put(this.middle(d, a), 0, q.y - d.sag(d.r) * cos(a) - d.lag * d.r, d.r * 0.995, 0, 0, 0, q.s), CHOC, { shine: 0.6, shadow: false })
    // Halfway over you see its round face, so the number is there too, in cream.
    const face = ease(clamp((Math.abs(sin(d.th)) - 0.45) / 0.35, 0, 1)); if (face > 0.02) { const up = sin(d.th) > 0 ? 1 : -1; P.draw(`choc${d.v}`, put(this.middle(d, d.th), 0, up * d.t * 0.5, 0, up * -PI / 2, 0, 0, d.r * 0.75 * face), '#fff0c4', { shine: 0.3, shadow: false }) }
  }
  /** Pi, feet at a point. Its hood wears the cook's hat. */
  private cook(P: Pen, x: number, y: number, z: number, k: number, yaw = 0, spin = 0) {
    const dip = clamp(this.g.pi.dip, -0.25, 0.5) * (this.look === 'toss' || this.won ? 1 : 0), pen: Pen = { draw: (s: Solid, m: Mat, c, f) => { P.draw(s, m, c, f); if (s === 'hood') P.draw('toque', put(m, 0, 0.5 - dip * 0.1, -0.08, -0.1, 0, 0.06, 0.92 * (1 + dip * 0.3), 0.92 * (1 - dip * 0.6), 0.92 * (1 + dip * 0.3)), W) } }
    const m = put(this.at(x, y + 0.55 * k, z, 0, yaw), 0, 0, 0, 0, 0, spin); this.pi.draw(pen, put(m, 0, (1.1 - dip * 0.55) * k - 0.55 * k, 0, 0, 0, 0, k * (1 + dip * 0.25), k * (1 - dip * 0.5), k * (1 + dip * 0.25)))
  }

  /** Breakfast at home: a cloth over a round table, and a window. */
  private home(P: Pen) {
    const A = this.at.bind(this), t = (a: string, b: string) => this.tint(a, b)
    P.draw('drape', A(0, 0.2, 0, 0, 0.35), t('#ffa9bd', '#a5628f'), { shine: 0.05, pic: { name: 'gingham', size: 1.15, at: [0, 0] } }); P.draw('china', A(0, BASE, 0), t(W, '#d5c8ea'), { shine: 0.8 })
    P.draw('jug', A(1.95, 0, -2.15, 0, -0.5, 0, 0.95), t(W, '#c9b9e0')); P.draw('glass', A(-1.35, 0, -2.75, 0, 0.6, 0, 0.95), t(W, '#cdbde2'))
    // The window, with a sky in it and the sun or the moon.
    const y = 4.15, z = -6.5, f = t('#ffffff', '#c3aedb'), far: Finish = { shadow: false }
    P.draw(box(2.25, 1.75, 0.02, 0.02), A(0, y, z - 0.1), t('#a6dcff', '#33336b'), { shadow: false, glow: 0.75 })
    for (const [x, q, w, h] of [[-2.25, 0, 0.13, 1.9], [2.25, 0, 0.13, 1.9], [0, 0, 0.08, 1.8], [0, 1.78, 2.38, 0.13], [0, 0.1, 2.2, 0.08], [0, -1.85, 2.6, 0.16]]) P.draw(box(w, h, 0.12, 0.06), A(x, y + q, z), f, far)
    if (this.night > 0.5) { P.draw('moony', A(1.25, y + 0.95, z, 0, 0, 0, 0.5), W, { shadow: false, glow: 0.7 }); for (const [x, q] of [[-1.5, 1.1], [-0.6, 0.5], [0.5, 1.4], [-1.1, -0.9]]) P.draw('star', A(x, y + q, z, 0, 0, 0.3, 0.09), '#fff3c0', { shadow: false, glow: 1 }) }
    else { P.draw('sunny', A(1.25, y + 0.95, z, 0, 0, 0, 0.5), W, { shadow: false, glow: 0.5 }); P.draw('cloud', A(-1.2, y + 0.7, z, 0, 0, 0, 0.5), W, { shadow: false, glow: 0.5 }) }
  }
  /** A picnic on a hill: a rug the wind has laid down, trees, and a sky to fly in. */
  private hill(P: Pen) {
    const A = this.at.bind(this), t = (a: string, b: string) => this.tint(a, b), far: Finish = { shadow: false }, T = this.pi.calm ? 0 : this.g.clock.t, dim = t(W, '#a99acb')
    P.draw('hill', A(0, 0.12, 0), t('#9fd98a', '#58708f'), { shine: 0.02 }); P.draw('rug', A(0, 0.13, 0, 0, 0.5), t('#ff9fb2', '#a3628d'), { shine: 0.03, pic: { name: 'gingham', size: 1.3, at: [0, 0] } }); P.draw('slate', A(0, BASE, 0), t(W, '#c0a9cc'))
    P.draw('basket', A(-1.75, -0.2, -3.1, 0, 0.5, 0, 1.15), dim)
    for (const [x, z, k] of [[-3.5, -7.2, 1.5], [4.7, -7.8, 1.7], [1.3, -9.6, 1.2]]) P.draw('tree', A(x, -1.5, z, 0, x, sin(T * 0.8 + x) * 0.02, k), dim, far)
    for (const [x, z] of [[-2.55, 1.6], [2.75, 1.5], [3.3, -1.6], [-3, -2.4], [1.9, -3.5]]) P.draw('flower', A(x, 0.02 - 0.028 * (x * x + z * z), z, 0, x, sin(T * 1.3 + x * 3) * 0.08, 0.6), dim)
    for (const [i, [x, y, z, k]] of ([[-2.9, 4.9, -8, 0.9], [2.4, 5.9, -9, 1.1], [-3.6, 2.6, -10, 0.7]] as const).entries()) P.draw('cloud', A(x + sin(T * 0.12 + i * 2) * 0.5, y, z, 0, 0, 0, k), t(W, '#7c6ba6'), { shadow: false, glow: 0.35 })
    if (this.night > 0.5) { P.draw('moony', A(-1.9, 6.2, -9, 0, 0, 0, 0.8), W, { shadow: false, glow: 0.7 }); for (let i = 0; i < 12; i++) P.draw('star', A(-4 + ((i * 2.73) % 8), 2.8 + ((i * 1.91) % 5), -10, 0, 0, i, 0.07), '#fff3c0', { shadow: false, glow: 1 }) } else P.draw('sunny', A(-1.9, 6.2, -9, 0, 0, T * 0.05, 0.8), W, { shadow: false, glow: 0.5 })
  }
  private flight(P: Pen) {
    const r = this.ride, gone = this.won ? ease(clamp(this.won / 0.5, 0, 1)) : 0, away = this.won ? clamp((this.won - 0.4) / 0.9, 0, 1) ** 2 : 0
    // It swings in from behind like a door, with Pi at the hinge.
    const lean = this.pi.calm ? 0 : clamp(-r.v * 0.03, -0.18, 0.18), hinge = mul(this.at(SEAT + away * 3, r.y + away * 4, 0.35, 0, 0, lean), turnY(-ease(clamp(r.out, 0, 1)) * 1.75)), T = this.pi.calm ? 0 : this.g.clock.t
    if (away < 1) { P.draw('ride', put(hinge, -2.2, 0, 1), W, { shine: 1 }); for (const k of [-1, 1]) P.draw('feather', put(hinge, 0.18, 0, k * 0.42, sin(T * 13) * 0.5 * k, k > 0 ? -PI / 2 : PI / 2, 0, 1.25), W, { shadow: false }) }
    const top = this.g.pi.z, x = lerp(SEAT, 0, gone), y = lerp(r.y + 0.15, top, gone) + sin(gone * PI) * 0.9
    this.cook(P, x, y, 0.35 * (1 - gone), lerp(0.66, PK, gone), -0.55 * (1 - gone), this.won ? this.g.pi.spin : 0)
  }

  private topping(P: Pen, rows: readonly Disc[]) {
    const { g } = this, A = this.at.bind(this), top = rows[0], calm = this.pi.calm, z = top.z + top.t / 2
    if (g.run > 0) {
      const k = g.run, wide = top.r * 0.97 * Math.min(1, 0.25 + k * 1.6), sy = 0.9
      P.draw('pool', mul(mul(mul(mul(ROOT, move(top.x, z, top.y)), turnZ(top.roll)), turnY(0.4)), size(wide, sy, wide)), SYRUP, { shine: 1, shadow: false, bend: this.bend({ ...top, lag: 0, th: 0 }, 0, 0, sy * 0.99, wide / top.r) })
      for (const [a, long, w, late] of RUNS) this.trickle(P, rows, a, long * clamp((k - late) / (1 - late), 0, 1), w)
      // The bottle comes over, tips and pours, and goes back to its place on the table.
      const on = ease(clamp(this.pour / 0.3, 0, 1)) * (1 - ease(clamp((this.pour - 1.25) / 0.5, 0, 1))), lip: V3 = [-0.62, z + 1.55, 0.3]
      if (!calm && on > 0.95) P.draw('run', between(ROOT, [lip[0], z, lip[2]], lip, 0.06), SYRUP, { shine: 1, shadow: false })
      if (!calm) this.bottle(P, on, lip); else this.bottle(P, 0, lip)
    } else this.bottle(P, 0, [0, 0, 0])
    g.berries.forEach((o, i) => { const d = rows[o.j]; if (!d) return; P.draw(i % 3 === 1 ? 'raspberry' : 'blueberry', A(d.x + cos(o.a) * o.q * d.r, d.z + d.t / 2 - d.sag(o.q * d.r) + 0.1 + 3.4 * (1 - o.k ** 2), sin(o.a) * o.q * d.r, 0.4 * sin(i * 2), i, 0.3 * cos(i * 3), 0.135), W) })
    const b = g.butter, hat = g.pi.z + HAT
    if (b) {
      // Onto the hat, a wobble, then off the front of it, and it settles down at Pi's feet to melt.
      const s = this.melt, u = clamp((s - 0.3) / 0.45, 0, 1), soft = clamp((s - 0.9) / 3, 0, 1), sq = b.s, y = lerp(hat + b.z, z + 0.05, u * u) + sin(u * PI) * 0.25, f = lerp(0.02, Math.min(0.56, top.r * 0.68), ease(u)), k = 0.82 + soft * 0.14, plump = 1 - soft * 0.45
      if (u >= 1) P.draw('puddle', A(top.x, z + 0.05, f, 0, 0.5, 0, 0.5 + soft * 0.75, 1, 0.45 + soft * 0.5), '#ffe27a', { shine: 1, shadow: false })
      P.draw('butter', A(top.x * u, y + 0.13 * plump, f, u < 1 ? u * 2 * PI : 0, 0.5, b.tip, k * (1 - sq * 0.5), k * plump * (1 + sq), k * (1 - sq * 0.5)), W, { shine: 0.8 })
    }
    if (g.cherry) P.draw('strawberry', A(0, hat + 0.16 + g.cherry.z, -0.05, PI * 0.06, 0.4, 0.12, 0.24), W)
  }
  private bottle(P: Pen, on: number, lip: V3) { if (this.look === 'slip' && !on) return; const home: V3 = [-2.0, 1.5 * 0.9, -1.9], at = [0, 1, 2].map(i => lerp(home[i], lip[i], on) + (i === 1 ? sin(on * PI) * 0.6 : 0)); P.draw('bottle', put(this.at(at[0], at[1], at[2], 0, 0, -2.05 * on, 0.9), 0, -1.5, 0), W, { shine: 1 }) }
  /** One trickle: over the edge, down the side, out along the next ledge and over that, as far as it has got. */
  private trickle(P: Pen, rows: readonly Disc[], a: number, share: number, w: number) {
    const pts: V3[] = [], put3 = (d: Disc, r: number, up: number) => { const q = r * d.r; pts.push([d.x + sin(a) * q, d.z + up * d.t - d.sag(Math.min(q, d.r)), cos(a) * q]) }
    let last = 0
    for (const d of rows) { if (d.r < last - 0.02) break; last = d.r; if (!pts.length) put3(d, 0.8, 0.52); else put3(d, 0.95, 0.52); put3(d, 0.985, 0.42); put3(d, 1.015, 0.15); put3(d, 1.012, -0.2); put3(d, 0.995, -0.44) }
    let left = share * pts.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]), 0), end = pts[0]; const wet: Finish = { shine: 1, shadow: false }
    for (let i = 1; i < pts.length && left > 0; i++) { const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), k = Math.min(1, left / l); end = [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)]; P.draw('run', between(ROOT, p, end, w), SYRUP, wet); P.draw('drip', this.at(...end, 0, 0, 0, w * 0.99), SYRUP, { shine: 0.3, shadow: false }); left -= l }
    if (share > 0.02) P.draw('drip', this.at(end[0], end[1] - w * 0.2, end[2], 0, 0, 0, w * 1.35, w * 1.6, w * 1.3), SYRUP, wet)
  }

  /** Dust, stars and confetti, as things in the scene. */
  private flying(P: Pen, bits: readonly Bit[]) {
    const f: Finish = { shadow: false, glow: 0.2, shine: 0.4 }
    for (const b of bits) {
      const k = b.t / b.life, end = Math.min(1, (1 - k) / 0.35), A = (rx: number, ry: number, rz: number, ...q: number[]) => this.at(b.x - 2, b.z, b.y - 2, rx, ry, rz, ...q)
      if (b.k === 'puff') P.draw('orb', A(0, 0, 0, b.r * (0.5 + k * 0.6) * end), '#fff8f2', { shadow: false, glow: 0.35, shine: 0 })
      else if (b.k === 'star') P.draw('star', A(0, b.a, b.a * 0.7, b.r * end), b.col, f)
      else if (b.k === 'paper') { const r = b.r * end * 0.62; P.draw('bead', A(b.a * 1.7, b.a, b.a * 0.5, r, r * 0.18, r * 1.5), b.col, f) }
    }
  }

  private last = 0
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const { g, e } = this, now = g.clock.t, dt = Math.min(0.1, now - this.last); this.last = now
    g.cam = this.cam; this.aim(w, h)
    if (this.look === 'toss') this.home(P); else this.hill(P)
    // Hung a little less than in the drawing: here a deep edge would hide the number under it.
    const rows = e.stack.map((v, j) => { const d = g.disc(g.body.get(v)!, j), sag = d.sag; return { ...d, sag: (x: number) => sag(x) * HANG } })
    e.stack.forEach((v, j) => { this.pancake(P, g.body.get(v)!, rows[j], j && !g.body.get(e.stack[j - 1])!.fl ? rows[j - 1] : null, dt) })
    if (this.look === 'toss') {
      const s = g.spat, b = g.body.get(e.stack[s.k]); if (s.out < 1 && b && !b.fl) P.draw('turner', this.at(s.out * 4.6, b.z - 0.05, 1.45), W, { shine: 1 })
      this.cook(P, rows[0].x * (g.pi.fl ? 0 : 1), g.pi.z, 0, PK, 0, g.pi.spin)
    } else this.flight(P)
    this.topping(P, rows); this.flying(P, (g.bits as unknown as { bits: Bit[] }).bits)
    const k = Math.max(0, this.night), m = (x: V3, y: V3) => mix(x, y, k), day = this.look === 'toss' ? { top: '#ffe9c9', low: '#ffd9c2' } : { top: '#a9dcff', low: '#e6f6ff' }, dusk = this.look === 'toss' ? { top: '#5b3f63', low: '#7a4f6e' } : { top: '#2f2f66', low: '#6d5a93' }, W2 = c.canvas.width, H2 = c.canvas.height
    P.flush(this.lens, W2, H2, { sun: m(LIGHT.sun, DARK.sun), sky: m(LIGHT.sky, DARK.sky), floor: m(LIGHT.floor, DARK.floor), top: m(rgb(day.top), rgb(dusk.top)), low: m(rgb(day.low), rgb(dusk.low)), light: LIGHT.light }); copyTo(c, P as unknown as Painter, W2, H2, w, h)
    // Flat things on top: hints, steam, confetti and words.
    c.lineCap = c.lineJoin = 'round'; const a = g.hinting
    if (a) { rows.forEach((d, j) => { if (a.homes.has(j)) outline(c, this.cam, d, this.dark ? '#3fd9a6' : '#138a66', true); if (a.ring === j) outline(c, this.cam, d, this.dark ? '#b3a3ff' : '#7b61ff', false) }); g.hints(c, rows, a) }
    if (!g.busy && e.state === 'play' && !this.pi.calm) g.wisps(c)
    // Rings are the only bits still drawn flat.
    const bits = g.bits as unknown as { bits: Bit[] }, all = bits.bits; bits.bits = all.filter(q => q.k === 'ring'); g.bits.draw(c, this.cam); bits.bits = all; g.bits.drawWords(c, this.cam, w, h, 0)
  }
}
