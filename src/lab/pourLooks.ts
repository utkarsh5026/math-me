import { PiBody, DARK, LIGHT, type Feel } from '../components/buddies/body'
import { between, castPainter, modelOf } from '../components/buddies/painter'
import { NOZZLE, plate, W, type Eye, type JugPose, type Lay } from '../components/pourArt'
import type { Pour, PourShow, Tell } from '../components/pourShow'
import type { Bits, Eye as FlatEye } from '../components/show/bits'
import { clamp, lerp, type Clock } from '../components/show/clock'
import { copyTo, mix, move, mul, put, rgb, size, turnY, type Brush, type Lens, type Mat, type Painter, type V3 } from '../components/show/solid3d'
import { surface, type P } from '../lib/pourBody'

/**
 * Lab: two ways Pour could look with models made in Blender
 * (src/lab/blender/pour.py). Today's PourShow still runs everything: the
 * moves, the water, the timings and the sounds. These only paint what it says,
 * so the amounts can't be wrong.
 *
 * The camera is a shifted one, like today's: whatever stands at depth 0 is at
 * exactly the same place on the screen however far the eye moves. So the
 * buttons over the picture stay true. One unit is 70 pixels.
 */
const U = 70, { sin, cos, PI, hypot, abs, min, max } = Math
const TALL = [0.3, 0.4, 0.54, 0.72, 0.94, 1.2, 1.5, 1.85, 2.3]
const WET: V3 = rgb('#4cc6ee'), TOP = '#a8ecff', WHITE = '#ffffff'
/** What PourShow knows and keeps to itself. */
interface Jug { cap: number; x: number; w: number; h: number; v: number; dx: number; dy: number; ang: number; side: 1 | -1; pop: number; falling: boolean; wait: number; twirl: number }
interface Job { how: Pour['k']; i: number; j: number; t: number; lead: number; flow: number; k: number; freed: boolean; slugs: { x: number; y: number; w: number }[] }
interface Inside {
  jugs: Jug[]; jobs: Job[]; tapX: number; tapOpen: number; wheel: number; sink: number; sel: number | null; t: number; idle: number
  spray: { x: number; y: number; z: number; r: number }[]; foam: { x: number; y: number; z: number; r: number }[]; end: { i: number; stars: number; cant: boolean; go: boolean; t: number } | null
  eye: Eye; clock: Clock; bits: Bits; gone: { pose: JugPose; v: number }[]; pose(j: Jug, i: number): JugPose
}
export type Look = 'glass' | 'elephants'
export const ELE_LAY: Lay = { H: 340, floor: 270, tall: 112 }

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
  /** Push in on a win, and shake: the part of the picture to show. */
  private frame() {
    const { s } = this, e = s.end?.go && !s.clock.calm ? s.end : null, sh = s.clock.shake, z = e && e.t < 2.4 ? 1 + 0.07 * sin(min(1, e.t / 2.4) * PI) : 1
    return { z, x: e && !e.cant ? s.jugs[e.i].x : 180, y: this.F - 60, sx: sin(s.t * 71) * sh * 5, sy: cos(s.t * 57) * sh * 4 }
  }
  private lens(): Lens {
    const f = this.frame(), { eye } = this.s, D = eye.d / U, E: V3 = [this.X(eye.x), this.Y(eye.y), D]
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
    P.draw(`water${i}`, m, WET, { shine: 0.85, glow: 0.25, alpha: 0.84, slice: { by: [N[0] * h, N[1] * h, N[2] * h, N[0] * of.mid[0] + N[1] * of.mid[1] + N[2] * of.mid[2]], from: -1e5, to: nx * p.x + ny * p.y, inside: rgb(TOP) } })
    // Bubbles rise along the near side.
    for (const b of o.bubbles) P.draw('orb', put(m, b.x, (b.y / o.h) * TALL[i], sqrt0(0.23 - b.x * b.x) + 0.02, 0, 0, 0, (b.r / o.w) * 1.1), '#e4fbff', { shine: 1, shadow: false })
  }
  /** Falling water, as one bent rod. */
  protected stream(P: Brush, all: readonly V3[], rr: readonly number[]) {
    const every = Math.ceil(all.length / 14), keep = (_: unknown, i: number) => i % every === 0 || i === all.length - 1, pts = all.filter(keep), r = rr.filter(keep)
    for (let i = 0; i < pts.length; i++) { P.draw('bead', put(ROOT, ...pts[i], 0, 0, 0, r[i]), WET, WETF); if (i) P.draw('trunkbit', between(ROOT, pts[i - 1], pts[i], ((r[i - 1] + r[i]) / 2) * 1.04), WET, WETF) }
  }
  protected drops(P: Brush) { for (const p of this.s.spray) P.draw('orb', put(ROOT, this.X(p.x), this.Y(p.y), p.z / U, 0, 0, 0, p.r / U), '#6fd8f6', { shine: 1, shadow: false }) }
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
    P.draw('disc', put(ROOT, x, y + 0.004, z, 0, 0, 0, 0.5 * k, 1, 0.4 * k), '#8a6a80', { alpha: 0.25, shadow: false })
    this.pi.draw({ draw: (s, m, c, f) => P.draw(s, m, c ?? WHITE, f) }, put(ROOT, x, y + 1.1 * k, z, 0, 0, 0, k))
  }
  /** How much higher the big word goes, to keep it off the winner's face. */
  protected readonly wordUp: number = 0
  protected abstract scene(P: Brush): void
  protected abstract sky(): { top: V3; low: V3 }

  draw(c: CanvasRenderingContext2D, w: number, h: number): boolean {
    const P = castPainter(); if (!P) return false
    this.scene(P)
    const m = (x: V3, y: V3) => mix(x, y, max(0, this.night)), W2 = c.canvas.width, H2 = c.canvas.height
    P.flush(this.lens(), W2, H2, { sun: m(LIGHT.sun, DARK.sun), sky: m(LIGHT.sky, DARK.sky), floor: m(LIGHT.floor, DARK.floor), ...this.sky(), light: LIGHT.light }); copyTo(c, P as unknown as Painter, W2, H2, w, h)
    // Numbers stay flat and sharp, on the same plates as today.
    const { s } = this, f = this.frame(), k = w / W; c.save(); c.scale(k, k); c.translate(f.x + f.sx, f.y + f.sy); c.scale(f.z, f.z); c.translate(-f.x, -f.y)
    s.jugs.forEach((j, i) => plate(c, s.eye, this.show.lay, j.x, min(76, j.w + 8), Math.round(j.v), j.cap, s.clock.calm ? 0 : j.pop, !!s.end?.go && s.end.i === i))
    const flat: FlatEye = { p: (x, y, z = 0) => ({ x, y: y - z, f: 1 }), cos: 0.42 }
    s.bits.draw(c, flat); c.translate(0, -this.wordUp); s.bits.drawWords(c, flat, W, this.H); c.restore()
    return true
  }
}
const ROOT = size(1), sqrt0 = (x: number) => Math.sqrt(max(0, x)), WETF = { shine: 0.9, glow: 0.15, shadow: false }

// ---------- 1: blown glass ----------

const TINT = ['#8d6bff', '#ff7a55', '#17b98a'], RIM = ['#a48cff', '#ff9270', '#3fd0a6']
export class GlassLook extends PourLook {
  protected sky() { return { top: this.tint('#8fd0ff', '#27295c'), low: this.tint('#e9f7ff', '#5b4d8a') } }
  private jug(P: Brush, o: JugPose) {
    const g = this.glass(o.w, o.h), kx = 1 + o.sq * 0.5, ky = 1 - o.sq, w = o.w / U, m = put(ROOT, this.X(o.x), this.Y(o.y) + 0.005, o.z / U, 0, 0, -o.a, w * kx, w * ky * g.k, w * kx), T = TALL[g.i], who = o.who % 3
    this.water(P, m, o, o.a + o.lean, g.i)
    const lit = o.glow > 0 ? 0.35 + 0.3 * sin(o.t * 8) : o.held ? 0.3 : 0
    P.draw(`rim${g.i}`, m, o.glow > 0 ? '#ffc83d' : RIM[who], { shine: 1, glow: lit }); P.draw(`grip${g.i}`, mul(m, turnY(-o.grip)), RIM[who], { shine: 1, glow: lit })
    const k = clamp((o.h / o.w) * 0.95, 0.34, 0.86), up = mul(m, turnY(o.a ? o.spin * max(0.2, 1 - abs(o.a)) : o.spin))
    // The face keeps its shape however much its glass is stretched.
    this.face(P, put(up, 0, T * 0.5 + 0.06 * k, 0, 0, 0, 0, 1, 1 / g.k, 1), { ...o, look: { ...o.look, x: 0 } }, 0.505, 0, k)
    P.draw(`glass${g.i}`, m, TINT[who], { glass: 0.85, shadow: false })
  }
  protected scene(P: Brush) {
    const { s, F } = this, t = this.tint.bind(this), T = s.clock.calm ? 0 : s.t, dim = t(WHITE, '#a593cc'), z = -120 / U, far = { shadow: false }
    // Outside the window.
    P.draw('meadow', put(ROOT, 0, -4.6, -9), t('#a6df92', '#4e6a88'), far)
    for (const [x, d, k] of [[-1.7, -7, 1], [1.9, -8, 1.2]]) P.draw('tree', put(ROOT, x, -4.2, d, 0, x, sin(T * 0.8 + x) * 0.02, k * 2), dim, far)
    for (const [i, [x, y, d, k]] of ([[-0.9, 0.4, -7.5, 0.4], [1.1, -0.5, -9, 0.45]] as const).entries()) P.draw('cloud', put(ROOT, x + sin(T * 0.13 + i * 2) * 0.5, y, d, 0, 0, 0, k), t(WHITE, '#8a78b8'), { shadow: false, glow: 0.35 })
    P.draw(this.night > 0.5 ? 'moony' : 'sunny', put(ROOT, 0.95, 1.1, -10, 0, 0, T * 0.05 * +(this.night <= 0.5), 0.42), WHITE, { shadow: false, glow: 0.6 })
    // The room.
    P.draw('tiles', put(ROOT, 0, 0, z), t('#ffd9e6', '#7d6aa8'), { shine: 0.75 }); P.draw('window', put(ROOT, 0, 2.07, z + 0.06), t(WHITE, '#b3a0d6'))
    P.draw('bench', put(ROOT, 0, -0.6, 45 / U - 1.25), t(WHITE, '#b99ac0'), { pic: { name: 'planks', size: 2.6, at: [0.2, 0.31], top: true }, shine: 0.4 })
    P.draw('potted', put(ROOT, -2.35, 0, -1.2, 0, 0.4, 0, 1.15), dim); P.draw('soapbar', put(ROOT, 2.32, 0.09, -0.75, 0, -0.4), dim); P.draw('ducky', put(ROOT, 2.3, 0.02, -1.25, 0, -0.75 + sin(T * 0.8) * 0.15, 0, 1), dim)
    // Tap, rail and a towel over it.
    const rail = this.Y(17); P.draw('rail', put(ROOT, 0, rail, 0, 0, 0, 0, 3.4, 1, 1), dim, { shine: 2 })
    const x = this.X(s.tapX) + s.tapOpen * sin(T * 60) * 0.012, y = this.Y(NOZZLE); P.draw('faucet', put(ROOT, x, y, 0), dim, { shine: 2 }); P.draw('wheel', put(ROOT, x, rail, 0.36, PI / 2, s.wheel, 0, 1), dim)
    P.draw('towel', put(ROOT, 2.05, rail, 0, 0, 0, sin(T * 0.9) * 0.02, 0.85, 1, 1), dim)
    if (!s.tapOpen && T) { const k = (T * 0.45) % 1; if (k < 0.7) P.draw('orb', put(ROOT, x, y - 0.02, 0, 0, 0, 0, 0.032 * k, 0.045 * k, 0.032 * k), '#6fd8f6', WETF) }
    for (let i = 0; i < s.jugs.length - 1; i++) { const gx = this.X(this.gap(i)); P.draw('sinkhole', put(ROOT, gx, 0.012, 0), dim, { shine: 2 }); if (s.sink > 0 && s.jobs[0]?.how === 'empty') P.draw('disc', put(ROOT, gx, 0.03, 0, 0, T * 9, 0, 0.21), WET, { alpha: min(0.9, s.sink), shadow: false }) }
    this.drawPi(P, this.X(this.piX()), 0, -1.12, s.jugs.length > 2 ? 0.36 : 0.48)
    const q = s.jobs[0]
    for (const g of s.gone) this.jug(P, g.pose)
    s.jugs.forEach((j, i) => { if (!j.falling || j.wait <= 0) this.jug(P, s.pose(j, i)) })
    if (q && q.slugs.length) {
      const pts = q.slugs.map(g => [this.X(g.x), max(q.how === 'empty' ? 0.03 : -1, this.Y(g.y)), 0] as V3), r = q.slugs.map(g => max(0.02, (g.w / U) * 0.42))
      if (q.k < 1) { if (q.how === 'fill') pts.push([x, y, 0]); else { const j = s.jugs[q.i]; pts.push([this.X(j.x + (j.side * j.w) / 2 + j.dx), this.Y(F - j.h + j.dy), 0]) } r.push(r[r.length - 1]) }
      this.stream(P, pts, r)
    }
    this.drops(P)
    if (!s.clock.calm) for (const b of s.foam) P.draw('orb', put(ROOT, this.X(b.x), this.Y(b.y), b.z / U, 0, 0, 0, b.r / U), '#ff9fe0', { glass: 0.7, shadow: false })
  }
}

// ---------- 2: elephants with glass tummies ----------

const FELT = ['#b9a5ff', '#ffab91', '#8fe0c4'], PINK = ['#ffc2dc', '#ffd9c7', '#d8fff0']
/** A trunk is a bent line of four points, seen from the middle of the face; each point is on a spring of its own. */
const REST: readonly V3[] = [[0, 0, 0], [0.14, -0.2, 0.2], [0.42, -0.24, 0.16], [0.52, -0.02, 0.14]]
interface Trunk { p: number[]; v: number[]; flap: number; tilt: number; home: number }
export class ElephantLook extends PourLook {
  private readonly trunks: Trunk[] = []
  protected sky() { return { top: this.tint('#8ed4ff', '#2b2d66'), low: this.tint('#fff1da', '#7a5f98') } }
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
  private mouth(j: Jug): V3 { const w = j.w / U; return [this.X(j.x), (this.leg + j.h) / U + w * 0.93, 0] }
  private head(o: JugPose) { const w = o.w / U, m = put(ROOT, this.X(o.x), this.Y(o.y), o.z / U, 0, 0, -o.a); return { w, m, at: put(m, 0, (o.h * (1 - o.sq)) / U, 0, 0, o.spin * 0.8) } }
  protected step(dt: number) {
    super.step(dt); const { s } = this; let left = min(dt, 0.05)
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
    const g = this.glass(o.w, o.h), kx = 1 + o.sq * 0.5, ky = 1 - o.sq, { w, m, at } = this.head(o), who = o.who % 3, col = FELT[who], jar = put(m, 0, 0, 0, 0, 0, 0, w * kx, w * ky * g.k, w * kx), lit = o.glow > 0 ? 0.3 + 0.25 * sin(o.t * 8) : o.held ? 0.18 : 0, f = { shine: 0.12, glow: lit }
    this.water(P, jar, o, o.a + o.lean, g.i)
    const lift = this.leg / U, swing = o.held ? sin(o.t * 9) * 0.35 : 0
    for (const [x, z, p] of [[-0.31, 0.27, 1], [0.31, 0.27, -1], [-0.31, -0.27, -1], [0.31, -0.27, 1]]) P.draw('eleFoot', put(m, x * w, -lift, z * w, swing * p, 0, 0, w, lift / 0.24, w), col, f)
    P.draw('tail', put(m, (o.who % 2 ? -1 : 1) * -0.46 * w, 0.12 * w, -0.2 * w, 0, o.who % 2 ? 0 : PI, sin(o.t * 3 + o.who) * 0.25, w), col, f)
    const hd = put(at, 0, 0, 0, 0, 0, 0, w); P.draw('eleHead', hd, col, f)
    for (const d of [-1, 1]) { const e = mul(put(hd, d * 0.3, 0.32, -0.04), turnY(d > 0 ? -0.35 - b.flap : PI + 0.35 + b.flap)); for (const [s, c] of [['eleEar', col], ['eleEarIn', PINK[who]]] as const) P.draw(s, d > 0 ? e : put(e, 0, 0, 0, 0, 0, 0, 1, 1, -1), c, f) }
    P.draw('funnel', put(hd, 0, 0.6, 0), '#ffd34d', { shine: 1, glow: lit })
    this.face(P, put(hd, 0, 0.36, -0.02), o, 0.362, 0, 0.5, false)
    // Its trunk.
    const pts = this.bendy(o, b), n = pts.length - 1, r = (i: number) => w * lerp(0.125, 0.066, i / n)
    for (let i = 0; i <= n; i++) { P.draw('orb', put(ROOT, ...pts[i], 0, 0, 0, r(i)), col, f); if (i) P.draw('trunkbit', between(ROOT, pts[i - 1], pts[i], r(i - 0.5)), col, f) }
    const e = pts[n], a = pts[n - 1], l = hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) || 1, way: V3 = [(e[0] - a[0]) / l, (e[1] - a[1]) / l, (e[2] - a[2]) / l]
    P.draw('orb', put(ROOT, e[0] + way[0] * r(n) * 0.45, e[1] + way[1] * r(n) * 0.45, e[2] + way[2] * r(n) * 0.45, 0, 0, 0, r(n) * 0.78), PINK[who], f)
    P.draw(`glass${g.i}`, jar, '#8fdcff', { glass: 0.75, shadow: false })
    return e
  }
  protected scene(P: Brush) {
    const { s } = this, t = this.tint.bind(this), T = s.clock.calm ? 0 : s.t, dim = t(WHITE, '#a593cc'), far = { shadow: false }
    P.draw('meadow', put(ROOT, 0, -0.01, -0.5), t('#a5e08c', '#55769a'), { shine: 0.02 })
    for (const [x, z, k] of [[-3, -5, 1.25], [3.3, -6, 1.4], [0.9, -8.5, 1.1]]) P.draw('tree', put(ROOT, x, -0.1, z, 0, x, sin(T * 0.8 + x) * 0.02, k), dim, far)
    for (const [x, z, k] of [[-2.55, -1.5, 1], [2.6, -1.3, 1.1], [-2.3, -2, 0.8]]) P.draw('reed', put(ROOT, x, 0, z, 0, x, sin(T * 1.2 + x * 3) * 0.05, k), dim)
    for (const [x, z] of [[-2.35, 0.2], [2.35, 0.25], [1.5, -1.9], [-1.2, -2.3], [2.1, -2.6]]) P.draw('flower', put(ROOT, x, 0, z, 0, x, sin(T * 1.3 + x * 3) * 0.08, 0.7), x > 0 ? '#ffd9ec' : dim)
    if (this.night > 0.5) { P.draw('moony', put(ROOT, -2.3, 2.9, -10, 0, 0, 0, 0.6), WHITE, { shadow: false, glow: 0.7 }); for (let i = 0; i < 12; i++) P.draw('star', put(ROOT, -4 + ((i * 2.73) % 8), 1.6 + ((i * 0.91) % 2.2), -11, 0, 0, i, 0.06), '#fff3c0', { shadow: false, glow: 1 }) } else P.draw('sunny', put(ROOT, -2.3, 2.9, -10, 0, 0, T * 0.05, 0.55), WHITE, { shadow: false, glow: 0.5 })
    // Puddles to empty into.
    for (let i = 0; i < s.jugs.length - 1; i++) { const x = this.X(this.gap(i)), r = min(0.36, (s.jugs[i + 1].x - s.jugs[i + 1].w / 2 - s.jugs[i].x - s.jugs[i].w / 2) / U / 2 - 0.02); P.draw('bank', put(ROOT, x, 0, 0.12, 0, 0, 0, r * 0.82, 0.32, r * 0.82), dim); P.draw('disc', put(ROOT, x, 0.035, 0.12, 0, 0, 0, r * 0.8), t('#62cdf0', '#3a7fb8'), { shine: 1 }); if (s.sink > 0 && T) for (const k of [0, 0.5]) { const u = (T * 1.6 + k) % 1; P.draw('disc', put(ROOT, x, 0.04 + u * 0.004, 0.12, 0, 0, 0, r * 0.75 * u), TOP, { alpha: s.sink * (1 - u) * 0.8, shadow: false }) } }
    this.drawPi(P, this.X(this.piX()), 0, -1.7, 0.42)
    // The cloud that fills them slides over and rains.
    const q = s.jobs[0], cx = this.X(s.tapX), cy = this.Y(30) + sin(T * 1.4) * 0.03, puff = 1 + s.tapOpen * 0.06 * sin(T * 20), cloud = put(ROOT, cx, cy, 0.05, 0, 0, 0, 0.42 * puff, 0.36 / puff, 0.4)
    P.draw('cloud', cloud, t(WHITE, '#c9bdf0'), { shine: 0.05, glow: 0.12 }); this.face(P, put(ROOT, cx, cy + 0.02, 0.1), { ...FACE, t: s.t, blink: T % 4.1 < 0.12, feel: s.tapOpen ? 'gulping' : 'calm' }, 0.4, 0, 0.42)
    s.jugs.forEach((j, i) => {
      if (j.falling && j.wait > 0) return
      const b = this.trunk(i), o = this.stand(j, i, b), tip = this.beast(P, o, b)
      if (!q || q.i !== i || q.how === 'fill' || s.clock.calm || q.t < q.lead) return
      // The jet: from the trunk's tip in a high arc into the other one's funnel, or down into the puddle.
      const to: V3 = q.how === 'pour' ? this.mouth(s.jugs[q.j]) : [this.X(this.gap(i === s.jugs.length - 1 ? i - 1 : i)), 0.05, 0.12], high = q.how === 'pour' ? 0.34 : 0.04, late = q.t - q.lead, a = q.k < 1 ? 0 : clamp((late - q.flow) / 0.1, 0, 1), z = clamp(late / 0.09, 0, 1), pts: V3[] = [], r: number[] = []
      for (let k = 0; k <= 14; k++) { const u = lerp(a, z, k / 14); pts.push([lerp(tip[0], to[0], u), lerp(tip[1], to[1], u) + high * 4 * u * (1 - u), lerp(tip[2], to[2], u)]); r.push((0.048 + 0.012 * sin(u * 14 - T * 40)) * (1 - 0.15 * u)) }
      if (z > a) this.stream(P, pts, r)
    })
    if (q?.how === 'fill' && q.slugs.length) {
      const j = s.jugs[q.j], end = this.mouth(j)[1] - 0.12, u = clamp((q.t - q.lead) / 0.08, 0, 1), y0 = cy - 0.12, stop = q.k < 1 ? y0 : lerp(y0, end, clamp((q.t - q.lead - q.flow) / 0.08, 0, 1))
      for (const d of [-0.05, 0, 0.05]) { const lo = lerp(y0, end, u); if (stop > lo) this.stream(P, [[cx + d, stop, 0.02 * abs(d)], [cx + d * 0.7, lo, 0]], [0.034, 0.03]) }
    }
    this.drops(P)
  }
}
const FACE: JugPose = { who: 0, w: 60, h: 60, x: 0, y: 0, z: 0, a: 0, f: 0, lean: 0, lz: 0, rip: 0, sq: 0, t: 0, spin: 0, grip: 0, feel: 'calm', look: { x: 0, y: 0 } satisfies P, blink: false, glow: 0, held: false, bubbles: [] }
