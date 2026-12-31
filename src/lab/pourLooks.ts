import { PiBody, type Feel } from '../components/buddies/body'
import { between, castPainter, modelOf } from '../components/buddies/painter'
import { Eye, plate, W, type JugPose, type Lay } from '../components/pourArt'
import type { Pour, PourShow, Tell } from '../components/pourShow'
import type { Bits, Eye as FlatEye } from '../components/show/bits'
import { clamp, lerp, type Clock } from '../components/show/clock'
import { copyTo, mix, move, mul, put, rgb, size, turnY, type Brush, type Finish, type Lens, type Mat, type Mood, type Painter, type V3 } from '../components/show/solid3d'
import { surface } from '../lib/pourBody'

/**
 * Lab: Pour at a glowing pool, with models made in Blender
 * (src/lab/blender/pour.py). Elephants with glass tummies stand on stones in
 * a jungle at night, and the water is the lamp: wherever it goes, the light
 * goes too. Today's PourShow still runs everything: the moves, the water, the
 * timings and the sounds. This only paints what it says, so the amounts can't
 * be wrong.
 *
 * The camera is a shifted one, like today's: whatever stands at depth 0 is at
 * exactly the same place on the screen however far the eye moves. So the
 * buttons over the picture stay true. One unit is 70 pixels.
 */
const U = 70, { sin, cos, PI, hypot, abs, min, max } = Math
const TALL = [0.3, 0.4, 0.54, 0.72, 0.94, 1.2, 1.5, 1.85, 2.3]
const WET: V3 = rgb('#35dcd2'), TOP = '#d4fff2', WHITE = '#ffffff'
/** What PourShow knows and keeps to itself. */
interface Jug { cap: number; x: number; w: number; h: number; v: number; dx: number; dy: number; ang: number; side: 1 | -1; pop: number; falling: boolean; wait: number; twirl: number }
interface Job { how: Pour['k']; i: number; j: number; t: number; lead: number; flow: number; k: number; freed: boolean; slugs: { x: number; y: number; w: number }[] }
interface Inside {
  jugs: Jug[]; jobs: Job[]; tapX: number; tapOpen: number; wheel: number; sink: number; sel: number | null; t: number; idle: number
  spray: { x: number; y: number; z: number; r: number }[]; foam: { x: number; y: number; z: number; r: number }[]; end: { i: number; stars: number; cant: boolean; go: boolean; t: number } | null
  eye: Eye; clock: Clock; bits: Bits; gone: { pose: JugPose; v: number }[]; pose(j: Jug, i: number): JugPose
}
export const POOL_LAY: Lay = { H: 340, floor: 266, tall: 112 }
/** How high the eye is over the stones, in units: low, at the water's edge. */
const LOW = 2.05

export abstract class PourLook {
  readonly s: Inside; readonly show: PourShow; readonly F: number; readonly H: number
  readonly pi = new PiBody(); dark = false; night = -1; protected dt = 0; protected moods = 0
  private readonly paint2d: PourShow['draw']
  constructor(show: PourShow) {
    this.show = show; this.s = show as unknown as Inside; this.F = show.lay.floor; this.H = show.lay.H
    this.pi.led = true; this.pi.room = 0; this.paint2d = show.draw.bind(show)
    const run = show.update.bind(show)
    show.update = dt => { run(dt); this.dt = dt; this.step(dt) }
    show.draw = (c, w, h) => { if (!this.draw(c, w, h)) this.paint2d(c, w, h) }
  }
  /** Pi hears what happened. It is never told the amount wanted, so its face can't give anything away. */
  hear(e: Tell) {
    const f: Partial<Record<Tell['k'], Feel>> = { no: 'oops', brim: 'happy', deal: 'hello' }
    if (e.k === 'win') this.feel(this.s.end?.cant ? 'aha' : e.stars === 3 ? 'party' : 'happy', 5); else if (f[e.k]) this.feel(f[e.k]!, 0.9)
  }
  private feel(f: Feel, s: number) { this.pi.set(f); this.moods = s }
  protected step(dt: number) {
    const { s, pi } = this, calm = s.clock.calm, q = s.jobs[0], at = q ? s.jugs[q.j].x : s.sel !== null ? s.jugs[s.sel]?.x ?? 180 : null
    pi.calm = calm; this.moods -= dt; if (this.moods <= 0 && pi.feel !== 'wait') pi.set('wait')
    pi.look = at === null ? [sin(s.t * 0.7) * 0.6, 0] : [clamp((at - this.piX()) / 80, -1, 1), 0.1]
    pi.update(dt); const sky = +this.dark; this.night = this.night < 0 || calm ? sky : lerp(this.night, sky, 1 - Math.exp(-4 * dt))
  }

  // ---------- places ----------
  protected X(px: number) { return (px - 180) / U }
  protected Y(py: number) { return (this.F - py) / U }
  protected tint(a: string, b: string) { return mix(rgb(a), rgb(b), max(0, this.night)) }
  protected gap(i: number) { const { jugs } = this.s, a = jugs[i], b = jugs[i + 1]; return (a.x + a.w / 2 + b.x - b.w / 2) / 2 }
  protected piX() { return this.gap(0) }
  /** Today's eye, brought down to the water: it still follows a tilted phone and whatever happens. */
  private view() { const { eye } = this.s, e = new Eye(this.F - LOW * U + (eye.y - this.F + 436) * 0.35, eye.d); e.x = eye.x; return e }
  /** Push in on a win, and shake: the part of the picture to show. */
  private frame() {
    const { s } = this, e = s.end?.go && !s.clock.calm ? s.end : null, sh = s.clock.shake, z = e && e.t < 2.4 ? 1 + 0.07 * sin(min(1, e.t / 2.4) * PI) : 1
    return { z, x: e && !e.cant ? s.jugs[e.i].x : 180, y: this.F - 60, sx: sin(s.t * 71) * sh * 5, sy: cos(s.t * 57) * sh * 4 }
  }
  private lens(): Lens {
    const f = this.frame(), eye = this.view(), D = eye.d / U, E: V3 = [this.X(eye.x), this.Y(eye.y), D]
    const cut = (p: number, mid: number, sh: number) => mid + (p - sh - mid) / f.z, l = this.X(cut(0, f.x, f.sx)) - E[0], r = this.X(cut(W, f.x, f.sx)) - E[0], t = this.Y(cut(0, f.y, f.sy)) - E[1], b = this.Y(cut(this.H, f.y, f.sy)) - E[1], n = 3, far = 45, k = n / D
    const proj = new Float32Array([(2 * n) / ((r - l) * k), 0, 0, 0, 0, (2 * n) / ((t - b) * k), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(far + n) / (far - n), -1, 0, 0, (-2 * far * n) / (far - n), 0])
    return { vp: mul(proj, move(-E[0], -E[1], -E[2])), eye: E } as unknown as Lens
  }

  // ---------- shared things ----------
  /** Which glass is nearest this tall, and how much to stretch it. */
  protected glass(w: number, h: number) { const r = h / w; let i = 0; TALL.forEach((t, k) => { if (abs(Math.log(t / r)) < abs(Math.log(TALL[i] / r))) i = k }); return { i, k: r / TALL[i] } }
  /** The water: the jug's inside, cut off flat at its exact level. `m` is a jug 1 wide. */
  protected water(P: Brush, m: Mat, o: JugPose, lean: number, i: number) {
    const s = surface(o.w, o.h, o.f, lean), of = modelOf(`water${i}`); if (!s || o.f <= 0.004 || !of) return
    const [p, q] = s, l = hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / l, ny = (q.x - p.x) / l, N: V3 = [nx * o.w, (ny * o.h) / TALL[i], -o.lz * o.w], h = of.half
    P.draw(`water${i}`, m, WET, { shine: 0.85, glow: 0.62, alpha: 0.86, slice: { by: [N[0] * h, N[1] * h, N[2] * h, N[0] * of.mid[0] + N[1] * of.mid[1] + N[2] * of.mid[2]], from: -1e5, to: nx * p.x + ny * p.y, inside: rgb(TOP) } })
    // Brightest in its heart, and never past its edge, so the level stays exact.
    const deep = (min(o.f, 1) * o.h) / o.w, r = min(0.46, deep * 0.48); P.draw('haloUp', put(m, 0, (o.f * TALL[i]) / 2, 0.505, 0, 0, 0, r * 0.95, r * 0.95 * (TALL[i] * o.w) / o.h * max(1, min(1.6, deep / 0.96)), 1), '#eafff8', { shine: -1, glow: 1, shadow: false, alpha: 0.55 })
    // Bubbles rise along the near side.
    for (const b of o.bubbles) P.draw('orb', put(m, b.x, (b.y / o.h) * TALL[i], sqrt0(0.23 - b.x * b.x) + 0.02, 0, 0, 0, (b.r / o.w) * 1.1), '#e4fbff', { shine: 1, shadow: false })
  }
  /** Falling water, as one bent rod. */
  protected stream(P: Brush, all: readonly V3[], rr: readonly number[]) {
    const every = Math.ceil(all.length / 14), keep = (_: unknown, i: number) => i % every === 0 || i === all.length - 1, pts = all.filter(keep), r = rr.filter(keep)
    for (let i = 0; i < pts.length; i++) { P.draw('bead', put(ROOT, ...pts[i], 0, 0, 0, r[i]), WET, WETF); if (i) P.draw('trunkbit', between(ROOT, pts[i - 1], pts[i], ((r[i - 1] + r[i]) / 2) * 1.04), WET, WETF) }
  }
  protected drops(P: Brush) { for (const p of this.s.spray) P.draw('orb', put(ROOT, this.X(p.x), this.Y(p.y), p.z / U, 0, 0, 0, p.r / U), '#7ff5e4', { shine: 1, glow: 0.8, shadow: false }) }
  /** A face on something round, `r` from its middle: two glossy eyes, a mouth and rosy cheeks. Sizes are shares of `k`. */
  protected face(P: Brush, m: Mat, o: JugPose, r: number, y: number, k: number, mouth = true) {
    const f = o.feel, lx = o.look.x * 0.045, ly = -o.look.y * 0.045, glad = f === 'won' || f === 'happy' || f === 'full', shut = f === 'sleepy' || f === 'yawn' || (o.blink && !glad), wide = f === 'lifted' || f === 'oops' ? 1.2 : f === 'gulping' ? 1.1 : 1
    const on = (a: number, up: number, out = 0): Mat => mul(put(m, sin(a) * (r + out), y + up, cos(a) * (r + out)), turnY(a)), flat = { shadow: false }
    for (const d of [-1, 1]) {
      const a = d * 0.36 * min(1, 0.5 / r) * (k / 0.5) + lx
      if (glad || shut) P.draw('arc', put(on(a, shut ? 0 : -0.02 * k), 0, 0, 0.005, 0, 0, glad ? PI : 0, 0.34 * k), WHITE, flat)
      else P.draw('pupil', put(on(a, ly), 0, 0, 0, 0, 0, 0, 0.4 * k * wide, 0.46 * k * wide, 0.4 * k), WHITE, flat)
      P.draw('orb', put(on(a * 1.8, -0.25 * k), 0, 0, 0, 0, 0, 0, 0.12 * k, 0.08 * k, 0.03 * k), f === 'full' ? '#ff7fa6' : '#ff9dbb', flat)
    }
    if (!mouth) return
    const at = on(lx * 0.6, -0.24 * k), open = f === 'yawn' ? 0.15 : f === 'gulping' ? 0.1 + 0.03 * sin(o.t * 22) : f === 'oops' || f === 'pouring' || f === 'wet' ? 0.08 : f === 'won' || f === 'happy' ? 0.17 : 0
    if (open) { P.draw('orb', put(at, 0, 0, 0, 0, 0, 0, open * k, open * k * (f === 'won' || f === 'happy' ? 0.8 : 1), 0.04 * k), '#7c2d55', flat); P.draw('orb', put(at, 0, -open * k * 0.4, 0.012, 0, 0, 0, open * k * 0.6, open * k * 0.42, 0.036 * k), '#ff8fb0', flat) }
    else P.draw('arc', put(at, 0, 0.03 * k, 0, 0, 0, f === 'sleepy' ? 0.1 : 0, f === 'sleepy' ? 0.16 * k : 0.26 * k), WHITE, flat)
  }
  protected drawPi(P: Brush, x: number, y: number, z: number, k: number) {
    // Its face has a light of its own, or the pool would turn it grey.
    this.pi.draw({ draw: (s, m, c, f) => P.draw(s, m, c ?? WHITE, { ...f, glow: max(f?.glow ?? 0, 0.38) }) }, put(ROOT, x, y + 1.1 * k, z, 0, 0, 0, k))
  }
  /** How much higher the big word goes, to keep it off the winner's face. */
  protected readonly wordUp: number = 0
  protected abstract scene(P: Brush): void
  protected abstract mood(): Mood

  draw(c: CanvasRenderingContext2D, w: number, h: number): boolean {
    const P = castPainter(); if (!P) return false
    this.scene(P)
    const W2 = c.canvas.width, H2 = c.canvas.height
    P.flush(this.lens(), W2, H2, this.mood()); copyTo(c, P as unknown as Painter, W2, H2, w, h)
    // Numbers stay flat and sharp, on the same plates as today.
    const { s } = this, f = this.frame(), view = this.view(), k = w / W; c.save(); c.scale(k, k); c.translate(f.x + f.sx, f.y + f.sy); c.scale(f.z, f.z); c.translate(-f.x, -f.y)
    s.jugs.forEach((j, i) => plate(c, view, this.show.lay, j.x, min(76, j.w + 8), Math.round(j.v), j.cap, s.clock.calm ? 0 : j.pop, !!s.end?.go && s.end.i === i))
    const flat: FlatEye = { p: (x, y, z = 0) => ({ x, y: y - z, f: 1 }), cos: 0.42 }
    s.bits.draw(c, flat); c.translate(0, -this.wordUp); s.bits.drawWords(c, flat, W, this.H); c.restore()
    return true
  }
}
const ROOT = size(1), sqrt0 = (x: number) => Math.sqrt(max(0, x)), WETF = { shine: 0.9, glow: 0.8, shadow: false }

// ---------- elephants with glass tummies ----------

/** Wet clay: apricot, amber and coral, with their pale insides. */
const CLAY = ['#ff9258', '#ffc04e', '#ff7f86'], PALE = ['#ffd9b8', '#fff0c0', '#ffd0c8']
/** A trunk is a bent line of four points, seen from the middle of the face; each point is on a spring of its own. */
const REST: readonly V3[] = [[0, 0, 0], [0.14, -0.2, 0.2], [0.42, -0.24, 0.16], [0.52, -0.02, 0.14]]
interface Trunk { p: number[]; v: number[]; flap: number; tilt: number; home: number }
export class PoolLook extends PourLook {
  private readonly trunks: Trunk[] = []
  /** How much each one's water shines, 0 to 1, how much is in the air, and a flash for a solve. */
  private readonly lit: number[] = []; private jet = 0; private jetAt: V3 = [0, 1.5, 0.4]; private open = 0
  /** Night, with a little moon from behind. The pool lights everything from below, and the water in the jugs does the rest. */
  protected mood(): Mood {
    const n = (a: string, b: string) => this.tint(a, b), { s } = this, won = s.end?.go ? 1 + 0.35 * max(0, 1 - s.end.t / 2) * (s.clock.calm ? 0 : 1 + sin(s.t * 14)) : 1
    const lamps = [{ at: [0, 1.5, 2.7] as V3, colour: [0.85, 0.52, 0.34] as V3, reach: 6 }]
    if (this.jet > 0.02) lamps.push({ at: this.jetAt, colour: this.shade(this.jet * 1.3), reach: 3 })
    s.jugs.forEach((j, i) => { const k = this.lit[i] ?? 0; if (k > 0.02) lamps.push({ at: [this.X(j.x), (this.leg + (j.v / j.cap) * j.h * 0.75) / U, 0.7], colour: this.shade(k * won * 1.7), reach: 3 }) })
    return { sun: [0.42, 0.4, 0.62], sky: this.night > 0.5 ? [0.27, 0.27, 0.46] : [0.36, 0.33, 0.55], floor: [0.2, 0.46, 0.5], top: n('#3b3580', '#1f1d52'), low: n('#2a8f9c', '#17606f'), light: [-0.6, 1, -0.35], lamps }
  }
  private shade(k: number): V3 { return [0.3 * k, 0.95 * k, 0.86 * k] }
  private trunk(i: number) { return this.trunks[i] ??= { p: REST.flat().map(x => x), v: REST.flat().map(() => 0), flap: 0, tilt: 0, home: 1 } }
  protected readonly wordUp = 64
  private readonly leg = 14
  /** Where an elephant's jar stands. Pouring, it stays on its feet: only its trunk goes over. */
  private stand(j: Jug, i: number, b: Trunk) {
    const o = this.s.pose(j, i), q = this.s.jobs[0], src = !!q && q.how !== 'fill' && q.i === i && !q.freed
    if (src) b.home = 0; else if (abs(j.dx) + abs(j.dy) < 1 && abs(j.ang) < 0.02) b.home = 1
    if (this.s.sel === i || j.falling) b.home = 1
    const free = b.home ? 1 : 0, u = q && src ? clamp((q.t - q.lead) / q.flow, 0, 1) : 0
    return { ...o, x: j.x + j.dx * free, y: this.F - this.leg + j.dy * free, a: j.ang * free, lean: b.home ? o.lean : 0, sq: o.sq + (src ? -0.09 * sin(u * PI) : 0) }
  }
  /** The top of an elephant's funnel, where water goes in. */
  private mouth(j: Jug): V3 { const w = j.w / U; return [this.X(j.x), (this.leg + j.h) / U + w * 0.9, 0] }
  private head(o: JugPose) { const w = o.w / U, m = put(ROOT, this.X(o.x), this.Y(o.y), o.z / U, 0, 0, -o.a); return { w, m, at: put(m, 0, (o.h * (1 - o.sq)) / U, 0, 0, o.spin * 0.8) } }
  protected step(dt: number) {
    super.step(dt); const { s } = this, job = s.jobs[0], ease1 = s.clock.calm ? 1 : 1 - Math.exp(-dt * 9)
    s.jugs.forEach((j, i) => { this.lit[i] = lerp(this.lit[i] ?? 0, j.v > 0 ? 0.35 + 0.65 * clamp((j.v / j.cap) * (j.h / this.show.lay.tall), 0, 1) : 0, ease1) })
    this.jet = lerp(this.jet, job && job.t > job.lead && !s.clock.calm ? 1 : 0, ease1); this.open = lerp(this.open, s.tapOpen || job?.how === 'fill' ? 1 : 0, ease1)
    let left = min(dt, 0.05)
    while (left > 1e-6) {
      const d = min(left, 1 / 120); left -= d
      s.jugs.forEach((j, i) => {
        const b = this.trunk(i), q = s.jobs[0], src = q && q.how !== 'fill' && q.i === i && q.k < 1 ? q : null, side = src ? (src.how === 'pour' ? Math.sign(s.jugs[src.j].x - j.x) : i === s.jugs.length - 1 ? -1 : 1) : i === s.jugs.length - 1 ? -1 : 1
        const T = s.t, won = s.end?.go && !s.end.cant && s.end.i === i, up = s.sel === i || won, calm = s.clock.calm
        // Down and round to the side, so it never hangs in front of the water; up and over to pour; low to empty.
        const to: V3[] = src?.how === 'pour' ? [[0, 0, 0], [0.3 * side, 0.1, 0.32], [0.55 * side, 0.55, 0.22], [0.78 * side, 0.62, 0.06]] : src ? [[0, 0, 0], [0.22 * side, 0.12, 0.3], [0.56 * side, 0.14, 0.24], [0.68 * side, -0.16, 0.14]] : up ? [[0, 0, 0], [0.12 * side, 0.02, 0.36], [0.4 * side, 0.3, 0.34], [0.34 * side + sin(T * 5) * 0.06, 0.62, 0.3]] : REST.map(([x, y, z], k) => [x * side + (calm ? 0 : sin(T * 1.5 + i * 2 - k * 0.6) * 0.03 * k), y + (calm ? 0 : sin(T * 1.1 + i - k * 0.5) * 0.02 * k), z] as V3)
        to.flat().forEach((x, k) => { const e = Math.floor(k / 3), st = src ? 1500 : 260 - e * 40; if (calm) { b.p[k] = x; return } b.v[k] += ((x - b.p[k]) * st - b.v[k] * (src ? 62 : 17)) * d; b.p[k] += b.v[k] * d })
        const gulp = q && q.i !== i && q.j === i && q.k > 0, flap = gulp || won ? 0.45 * sin(T * 16) : 0.12 * sin(T * 1.6 + i * 2)
        b.flap = calm ? 0 : lerp(b.flap, flap, 1 - Math.exp(-14 * d))
      })
    }
  }
  /** Where a trunk ends and which way it points. */
  private bendy(o: JugPose, b: Trunk) {
    const h = this.head(o), g = put(h.at, 0, h.w * 0.27, h.w * 0.36, 0, 0, 0, h.w), P3 = [0, 1, 2, 3].map(k => [b.p[k * 3], b.p[k * 3 + 1], b.p[k * 3 + 2]] as V3), pts: V3[] = []
    for (let i = 0; i <= 16; i++) { const u = i / 16, v = 1 - u, c = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u], q = [0, 1, 2].map(n => P3.reduce((a, p, k) => a + p[n] * c[k], 0)); pts.push([g[0] * q[0] + g[4] * q[1] + g[8] * q[2] + g[12], g[1] * q[0] + g[5] * q[1] + g[9] * q[2] + g[13], g[2] * q[0] + g[6] * q[1] + g[10] * q[2] + g[14]]) }
    return pts
  }
  private beast(P: Brush, o: JugPose, b: Trunk) {
    const g = this.glass(o.w, o.h), kx = 1 + o.sq * 0.5, ky = 1 - o.sq, { w, m, at } = this.head(o), who = o.who % 3, col = CLAY[who], jar = put(m, 0, 0, 0, 0, 0, 0, w * kx, w * ky * g.k, w * kx), lit = o.glow > 0 ? 0.3 + 0.25 * sin(o.t * 8) : o.held ? 0.18 : 0, f = { shine: 0.62, glow: 0.16 + lit }
    this.water(P, jar, o, o.a + o.lean, g.i)
    const lift = this.leg / U, swing = o.held ? sin(o.t * 9) * 0.35 : 0
    for (const [x, z, p] of [[-0.31, 0.27, 1], [0.31, 0.27, -1], [-0.31, -0.27, -1], [0.31, -0.27, 1]]) P.draw('eleFoot', put(m, x * w, -lift, z * w, swing * p, 0, 0, w, lift / 0.24, w), col, f)
    P.draw('tail', put(m, (o.who % 2 ? -1 : 1) * -0.46 * w, 0.12 * w, -0.2 * w, 0, o.who % 2 ? 0 : PI, sin(o.t * 3 + o.who) * 0.25, w), col, f)
    const hd = put(at, 0, 0, 0, 0, 0, 0, w); P.draw('eleHead', hd, col, f)
    for (const d of [-1, 1]) { const e = mul(put(hd, d * 0.3, 0.32, -0.04), turnY(d > 0 ? -0.35 - b.flap : PI + 0.35 + b.flap)); for (const [s, c] of [['eleEar', col], ['eleEarIn', PALE[who]]] as const) P.draw(s, d > 0 ? e : put(e, 0, 0, 0, 0, 0, 0, 1, 1, -1), c, f) }
    P.draw('cup', put(hd, 0, 0.58, 0, 0.3), '#fff2cf', { shine: 0.5, glow: 0.12 + lit })
    this.face(P, put(hd, 0, 0.36, -0.02), o, 0.362, 0, 0.5, false)
    // Its trunk.
    const pts = this.bendy(o, b), n = pts.length - 1, r = (i: number) => w * lerp(0.125, 0.066, i / n)
    for (let i = 0; i <= n; i++) { P.draw('knob', put(ROOT, ...pts[i], 0, 0, 0, r(i)), col, f); if (i) P.draw('trunkbit', between(ROOT, pts[i - 1], pts[i], r(i - 0.5)), col, f) }
    const e = pts[n], a = pts[n - 1], l = hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) || 1, way: V3 = [(e[0] - a[0]) / l, (e[1] - a[1]) / l, (e[2] - a[2]) / l]
    P.draw('orb', put(ROOT, e[0] + way[0] * r(n) * 0.45, e[1] + way[1] * r(n) * 0.45, e[2] + way[2] * r(n) * 0.45, 0, 0, 0, r(n) * 0.78), PALE[who], f)
    P.draw(`glass${g.i}`, jar, '#b8fff4', { glass: 0.7, shadow: false })
    return e
  }
  private halo(P: Brush, x: number, y: number, z: number, r: number, c: V3 | string, a: number, up = false) { if (a > 0.01) P.draw(up ? 'haloUp' : 'halo', put(ROOT, x, y, z, 0, 0, 0, r), c, { shine: -1, glow: 1, shadow: false, alpha: min(1, a) }) }
  protected scene(P: Brush) {
    const { s } = this, t = this.tint.bind(this), T = s.clock.calm ? 0 : s.t, WATER = -0.16, wet: Finish = { shine: 0.75 }
    // The pool: a bright net of ripples on its bed, and a second one sliding the other way over it.
    P.draw('pool', put(ROOT, 0, WATER, -3, 0, 0, 0, 13), t('#2fb9bd', '#1f98a3'), { shine: 0.5, glow: 0.42, pic: { name: 'ripples', size: 2.9, at: [T * 0.021, T * 0.013], top: true } })
    P.draw('pool', put(ROOT, 0, WATER + 0.02, -3, 0, 0.7, 0, 13), '#58e6d8', { shine: 0.5, glow: 0.7, alpha: 0.24, shadow: false, pic: { name: 'ripples', size: 3.7, at: [-T * 0.017, T * 0.024], top: true } })
    // The jungle behind, in three rows, each deeper in the mist.
    for (const [z, y, dim, row] of [[-8.5, -0.5, 0.5, [[-3.8, 1.9], [-2.2, 2.3], [-0.7, 1.7], [0.8, 2.1], [2.3, 1.8], [3.9, 2.4]]], [-5.6, -0.4, 0.75, [[-3.7, 1.7], [-2.6, 1.25], [2.7, 1.3], [3.8, 1.75]]], [-3.0, -0.3, 1, [[-3.15, 1.75], [-2.6, 1.05], [2.7, 1.1], [3.25, 1.8]]]] as const)
      for (const [i, [x, k]] of row.entries()) for (const d of [-1, 0, 1]) P.draw(dim === 1 && (i + d) % 2 ? 'split' : 'broad', put(ROOT, x + d * 0.12, y, z, 0, d * 0.7 - x * 0.12, -d * 0.42 + sin(T * 0.7 + x * 2 + d) * 0.025, k), mix(rgb(dim < 1 ? '#1d6f86' : '#2cb894'), t('#4a55a8', '#2b3478'), (1 - dim) * 1.3), { shine: 0.55, shadow: false })
    for (const [x, y, z, r, a] of [[-2.6, 0.5, -7.4, 3.2, 0.5], [0.4, 0.6, -7.2, 3.6, 0.6], [3, 0.5, -7.3, 3.1, 0.5], [-1.2, 0, -4.6, 2, 0.3], [1.5, 0, -4.5, 2.2, 0.3]]) this.halo(P, x, y, z, r, t('#5fdcd8', '#2f9fae'), a, true)
    this.halo(P, 3.1, 4.3, -11, 2.4, '#cfe0ff', 0.45, true); P.draw('orb', put(ROOT, 3.1, 4.3, -10.9, 0, 0, 0, 0.55), '#fff6dc', { shadow: false, glow: 1, shine: 0 })
    for (const [x, z, k, turn] of [[-2.35, -1.6, 0.42, 0.5], [2.45, -1.9, 0.5, 2], [2.35, 0.75, 0.3, 4], [-2.4, 0.7, 0.26, 1]]) P.draw('lilypad', put(ROOT, x, WATER + 0.03 + sin(T * 1.1 + x) * 0.01, z, 0, turn, 0, k), '#2fb59a', wet)
    P.draw('lotus', put(ROOT, -2.3, WATER + 0.1, -1.6, 0, T * 0.05, 0, 0.62), WHITE, { shine: 0.3, glow: 0.25 }); P.draw('lotus', put(ROOT, 2.4, WATER + 0.1, -1.9, 0, 1, 0, 0.7), WHITE, { shine: 0.3, glow: 0.25 })
    // Pi, on a pad of its own between them.
    const px = this.X(this.piX()), py = WATER + 0.03 + sin(T * 1.3) * 0.02; P.draw('lilypad', put(ROOT, px, py, -1.35, 0, 0.6, sin(T * 1.1) * 0.03, 0.5), '#35c0a0', wet); this.drawPi(P, px, py + 0.05, -1.35, s.jugs.length > 2 ? 0.36 : 0.45)
    // Their stones, and the light their water throws on the pool.
    s.jugs.forEach((j, i) => { const x = this.X(j.x), w = j.w / U; P.draw('stone', put(ROOT, x, -0.004, 0, 0, i * 2, 0, w * 0.86, 0.8, w * 0.7), t('#8f8fd8', '#6f72bd'), wet); this.halo(P, x, WATER + 0.05, 0.1, w * 1.5, '#a8fff2', 0.12 + (this.lit[i] ?? 0) * 0.75) })
    // Emptied water runs back into the pool in rings.
    if (s.sink > 0 && T && s.jobs[0]?.how === 'empty') { const i = s.jobs[0].i, x = this.X(this.gap(i === s.jugs.length - 1 ? i - 1 : i)); for (const k of [0, 0.33, 0.66]) { const u = (T * 1.5 + k) % 1; this.halo(P, x, WATER + 0.06, 0.25, 0.12 + u * 0.5, '#e6fffa', s.sink * (1 - u) * 0.9) } }
    // The blossom slides along its branch and pours light.
    const q = s.jobs[0], cx = this.X(s.tapX), cy = this.Y(52), o = this.open, sway = sin(T * 1.2) * 0.04, bell = put(ROOT, cx, cy, 0.05, 0, 0, sway, 0.72 * (1 + o * 0.12), 0.68 * (1 - o * 0.06 * sin(T * 22)), 0.72 * (1 + o * 0.12))
    P.draw('branch', put(ROOT, 0, this.Y(6), 0), t('#c9a3c4', '#9a80b0'), wet); P.draw('bloom', bell, WHITE, { shine: 0.55, glow: 0.12 + o * 0.25 }); P.draw('stamen', bell, WHITE, { glow: 0.5, shadow: false }); this.halo(P, cx, cy + 0.05, 0.5, 0.55, '#ffe2a0', 0.16 + o * 0.3, true)
    if (T && !q) { const k = (T * 0.45) % 1; if (k < 0.7) P.draw('orb', put(ROOT, cx, cy - 0.02, 0.05, 0, 0, 0, 0.034 * k, 0.05 * k, 0.034 * k), '#7ff5e4', WETF) }
    // Fireflies.
    for (let i = 0; i < 9; i++) { const a = T * (0.23 + i * 0.021) + i * 2.1, x = sin(a * 1.3 + i) * 2.4, y = 1.3 + sin(a * 1.9 + i * 3) * 0.9 + (i % 3) * 0.3, z = -1.4 - (i % 4) * 0.7, on = 0.45 + 0.55 * sin(T * 2.2 + i * 1.7) ** 2; P.draw('knob', put(ROOT, x, y, z, 0, 0, 0, 0.022), '#fff2b0', { glow: 1, shadow: false }); this.halo(P, x, y, z, 0.17, '#ffe58a', on * 0.7, true) }
    s.jugs.forEach((j, i) => {
      if (j.falling && j.wait > 0) return
      const b = this.trunk(i), o = this.stand(j, i, b); this.halo(P, this.X(o.x), this.Y(o.y - o.h * o.f * 0.5), -1.95, (0.6 + o.f * 0.5) * (o.h / U) * 1.05 + 0.75, '#5ff2e2', (this.lit[i] ?? 0) * 0.75, true); const tip = this.beast(P, o, b)
      if (!q || q.i !== i || q.how === 'fill' || s.clock.calm || q.t < q.lead) return
      // The jet: from the trunk's tip in a high arc into the other one's funnel, or down into the puddle.
      const to: V3 = q.how === 'pour' ? this.mouth(s.jugs[q.j]) : [this.X(this.gap(i === s.jugs.length - 1 ? i - 1 : i)), -0.12, 0.25], high = q.how === 'pour' ? 0.34 : 0.04, late = q.t - q.lead, a = q.k < 1 ? 0 : clamp((late - q.flow) / 0.1, 0, 1), z = clamp(late / 0.09, 0, 1), pts: V3[] = [], r: number[] = []
      for (let k = 0; k <= 14; k++) { const u = lerp(a, z, k / 14); pts.push([lerp(tip[0], to[0], u), lerp(tip[1], to[1], u) + high * 4 * u * (1 - u), lerp(tip[2], to[2], u)]); r.push((0.048 + 0.012 * sin(u * 14 - T * 40)) * (1 - 0.15 * u)) }
      if (z > a) { this.stream(P, pts, r); const c = pts[7]; this.jetAt = [c[0], c[1], 0.7]; this.halo(P, c[0], c[1], -0.3, 0.75, '#6ff5e6', 0.35, true) }
    })
    if (q?.how === 'fill' && q.slugs.length) {
      const j = s.jugs[q.j], end = this.mouth(j)[1] - 0.12, u = clamp((q.t - q.lead) / 0.08, 0, 1), y0 = cy + 0.05, stop = q.k < 1 ? y0 : lerp(y0, end, clamp((q.t - q.lead - q.flow) / 0.08, 0, 1))
      for (const d of [-0.05, 0, 0.05]) { const lo = lerp(y0, end, u); if (stop > lo) this.stream(P, [[cx + d, stop, 0.02 * abs(d)], [cx + d * 0.7, lo, 0]], [0.034, 0.03]) }
      this.jetAt = [cx, cy - 0.35, 0.7]
    }
    this.drops(P)
  }
}
