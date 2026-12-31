import { clamp, ease, lerp } from './show/clock'
import { BENDS, copyTo, Lens, mix, move, mul, put, rgb, size, turnX, turnY, turnZ, type Finish, type Mat, type Painter, type Solid, type V3 } from './show/solid3d'
import type { Cam, Vec } from './show/camera'
import type { Bit } from './show/bits'
import { outline, type Disc } from './pancakeArt'
import type { Body, PancakeShow } from './pancakeShow'
import { aim, BASE, G, PITCH, pointOn, rowOn, WIDE } from './pancakePlace'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from './buddies/body'
import { between, castPainter } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'

/**
 * Pancakes in 3D: a picnic on a hill, with Pi flying a winged spatula beside
 * the stack (models: src/lab/blender/cakes.py). PancakeShow still runs
 * everything: the rules, the physics, the timings and what is told. This only
 * paints what it says, so the two can never disagree about the stack.
 *
 * Places are in the show's own units: x right, y up, z towards you, 0 on the ground.
 */
const { sin, cos, PI } = Math
const ROOT = size(G), W = '#ffffff', CHOC = '#54290f', SYRUP: V3 = [1.12, 1.3, 1.2]
/** How much of the flat picture's hanging edge to show: here a deep one would hide the number under it. */
const HANG = 0.4
/** Pi's size on top of the stack, and how far above its feet its hat ends. */
const PK = 0.56, HAT = 1.42
/** Where Pi's cushion is when the blade is under the pancakes. */
const SEAT = 2.62
const FEEL: Record<string, Feel> = { terror: 'shock', scared: 'oops', squished: 'oops', brave: 'shy', sleepy: 'think', drool: 'star', happy: 'happy', ok: 'wait' }
/** Where syrup runs: which way round (0 is straight at you, where the numbers are), how far down, how thick, how late. */
const RUNS = [[-1.18, 0.62, 0.075, 0.12], [-0.62, 0.95, 0.095, 0], [0.52, 0.8, 0.09, 0.05], [1.0, 1, 0.08, 0.1], [1.45, 0.5, 0.07, 0.16]] as const

export class PancakePicnic implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  private e!: PancakeShow; private readonly lens = new Lens(); private night = -1; private w = 1; private h = 1
  /** The numbers ease to where there is room for them, by pancake: how high on the edge, how big. */
  private readonly nums = new Map<number, { y: number; s: number }>()
  /** Seconds since the butter landed on the hat, since the syrup began and since it was served. */
  private melt = 0; private pour = 0; private won = 0
  /** Pi's flying spatula: how high, how far swung away behind (0 is in), and how fast it rises. */
  private ride = { y: 2, out: 1, v: 0 }
  private still = 0; private last = 0
  constructor(e: PancakeShow) { this.pi.led = true; this.pi.room = 0; this.pi.hat = 1; this.pi.set('wait'); this.take(e) }

  /** Shows this stack from now on, wherever its game has got to. */
  take(e: PancakeShow) {
    if (this.e === e) return
    this.e = e; this.nums.clear(); this.melt = this.pour = this.won = e.o.served ? 9 : 0; this.still = this.last = 0
    this.ride = { y: BASE + e.stack.length * 0.3, out: 1, v: 0 }; e.seat()
  }

  get resting() { return this.pi.calm && this.still > 0.8 && this.e.resting }
  get quiet() { const { e } = this; return !e.busy && !e.cheer && e.want === null && this.still > 2 }
  doze(asleep: boolean) { this.pi.set(asleep ? 'sleep' : 'wait') }

  update(real: number) {
    const { e, pi } = this, calm = pi.calm, sky = +this.dark; this.still += real
    if (!!e.o.calm !== calm || !!e.o.dark !== this.dark) { e.setLook(this.dark, calm); this.still = 0 }
    if (this.night < 0) this.night = sky; else if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-4 * real)) }
    e.update(real); if (e.busy || e.want !== null) this.still = 0
    if (e.butter?.on) this.melt += calm ? 9 : real
    if (e.run > 0) this.pour += real
    if (e.state === 'sorted' && e.cheer) this.won += calm ? 9 : real
    const feel: Feel = e.cheer ? (e.pi.fl ? 'shock' : e.dance ? 'party' : 'happy') : FEEL[e.pi.mood ?? e.fid?.k ?? ((e.want && e.want > e.stack.length * 0.6) ? 'scared' : 'ok')] ?? 'wait'
    if (feel !== pi.feel && pi.feel !== 'sleep') pi.set(feel); else if (pi.feel === 'sleep' && this.still < 1) pi.set('wait')
    pi.look = this.won ? [e.pi.look * 0.8, -0.1] : [-0.75, 0]
    pi.bare = !!e.butter
    this.steer(real)
    pi.update(real)
  }
  /** Pi's flight: in under the pancakes when you press, up with the lot as it empties, and hovering beside the stack otherwise. */
  private steer(d: number) {
    const { e } = this, r = this.ride, held = [...e.body.values()].filter(b => b.fl?.slip && b.fl.t < 0), under = e.want === null ? null : e.body.get(e.stack[e.want])
    const at = held.length ? Math.min(...held.map(b => b.z)) : under && e.spat.k === e.want ? under.z : null, to = at === null ? BASE + e.stack.length * e.T * 0.55 + (this.pi.calm ? 0 : sin(e.clock.t * 1.7) * 0.12) : at - 0.05
    const was = r.y; r.y += (to - r.y) * (this.pi.calm ? 1 : 1 - Math.exp(-(at === null ? 6 : 26) * d)); r.v = d ? lerp(r.v, (r.y - was) / d, 0.3) : 0
    r.out += ((held.length ? 0 : e.want !== null ? e.spat.out : 1) - r.out) * (this.pi.calm ? 1 : 1 - Math.exp(-20 * d))
  }

  // ---------- where things are ----------
  /** The show's flat camera, answered by the 3D one, so its hints, rings and words land in the right places. */
  private readonly cam = { n: 4, cos: sin(PITCH), sin: cos(PITCH), px: (v: Vec) => pointOn(this.lens, v, this.w, this.h), p: (x: number, y: number, z = 0) => pointOn(this.lens, [x - 2, y - 2, z], this.w, this.h) } as unknown as Cam
  private readonly rest = new Lens(); private restFor = ''
  /**
   * The place under a point of the canvas, or null when it is off the stack. It asks the stack and the camera as they are at
   * rest, so nothing moves under a finger while a flip is in the air and the camera has stepped back for it.
   */
  rowAt(px: number, py: number) {
    const { e, w, h } = this, n = e.stack.length, is = `${n} ${w} ${h}`
    if (is !== this.restFor) { aim(this.rest, n, w / h); this.restFor = is }
    return rowOn(this.rest, e.stack, px, py, w, h)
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
      const lid = over && over.r > d.r ? seen(over.r, over.z - over.t * 0.42 - over.sag(over.r)) : high, top = Math.min(high, lid), room = Math.max(0, top - foot)
      s = Math.min(s, room * 0.95); y = (top + foot) / 2 - (high + foot) / 2
    }
    const q = this.nums.get(b.v) ?? { y, s }, k = this.pi.calm ? 1 : 1 - Math.exp(-18 * d8); q.y = lerp(q.y, y, k); q.s = lerp(q.s, s, k); this.nums.set(b.v, q)
    if (q.s < d.t * 0.2) return
    for (const a of [d.th, d.th + PI]) if (cos(a) > 0.2) P.draw(`choc${d.v}`, put(this.middle(d, a), 0, q.y - d.sag(d.r) * cos(a) - d.lag * d.r, d.r * 0.995, 0, 0, 0, q.s), CHOC, { shine: 0.6, shadow: false })
    // Halfway over you see its round face, so the number is there too, in cream.
    const face = ease(clamp((Math.abs(sin(d.th)) - 0.45) / 0.35, 0, 1)); if (face > 0.02) { const up = sin(d.th) > 0 ? 1 : -1; P.draw(`choc${d.v}`, put(this.middle(d, d.th), 0, up * d.t * 0.5, 0, up * -PI / 2, 0, 0, d.r * 0.75 * face), '#fff0c4', { shine: 0.3, shadow: false }) }
  }
  /** Pi, feet at a point. Its hood wears the cook's hat. */
  private cook(P: Pen, x: number, y: number, z: number, k: number, yaw = 0, spin = 0) {
    const dip = clamp(this.e.pi.dip, -0.25, 0.5) * (this.won ? 1 : 0), pen: Pen = { draw: (s: Solid, m: Mat, c, f) => { P.draw(s, m, c, f); if (s === 'hood') P.draw('toque', put(m, 0, 0.5 - dip * 0.1, -0.08, -0.1, 0, 0.06, 0.92 * (1 + dip * 0.3), 0.92 * (1 - dip * 0.6), 0.92 * (1 + dip * 0.3)), W) } }
    const m = put(this.at(x, y + 0.55 * k, z, 0, yaw), 0, 0, 0, 0, 0, spin); this.pi.draw(pen, put(m, 0, (1.1 - dip * 0.55) * k - 0.55 * k, 0, 0, 0, 0, k * (1 + dip * 0.25), k * (1 - dip * 0.5), k * (1 + dip * 0.25)))
  }

  /** A picnic on a hill: a rug the wind has laid down, trees, and a sky to fly in. */
  private hill(P: Pen) {
    const A = this.at.bind(this), t = (a: string, b: string) => this.tint(a, b), far: Finish = { shadow: false }, T = this.pi.calm ? 0 : this.e.clock.t, dim = t(W, '#a99acb')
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
    const lean = this.pi.calm ? 0 : clamp(-r.v * 0.03, -0.18, 0.18), hinge = mul(this.at(SEAT + away * 3, r.y + away * 4, 0.35, 0, 0, lean), turnY(-ease(clamp(r.out, 0, 1)) * 1.75)), T = this.pi.calm ? 0 : this.e.clock.t
    if (away < 1) { P.draw('ride', put(hinge, -2.2, 0, 1), W, { shine: 1 }); for (const k of [-1, 1]) P.draw('feather', put(hinge, 0.18, 0, k * 0.42, sin(T * 13) * 0.5 * k, k > 0 ? -PI / 2 : PI / 2, 0, 1.25), W, { shadow: false }) }
    const top = this.e.pi.z, x = lerp(SEAT, 0, gone), y = lerp(r.y + 0.15, top, gone) + sin(gone * PI) * 0.9
    this.cook(P, x, y, 0.35 * (1 - gone), lerp(0.66, PK, gone), -0.55 * (1 - gone), this.won ? this.e.pi.spin : 0)
  }

  private topping(P: Pen, rows: readonly Disc[]) {
    const { e } = this, A = this.at.bind(this), top = rows[0], calm = this.pi.calm, z = top.z + top.t / 2
    if (e.run > 0) {
      const k = e.run, wide = top.r * 0.97 * Math.min(1, 0.25 + k * 1.6), sy = 0.9
      P.draw('pool', mul(mul(mul(mul(ROOT, move(top.x, z, top.y)), turnZ(top.roll)), turnY(0.4)), size(wide, sy, wide)), SYRUP, { shine: 1, shadow: false, bend: this.bend({ ...top, lag: 0, th: 0 }, 0, 0, sy * 0.99, wide / top.r) })
      for (const [a, long, w, late] of RUNS) this.trickle(P, rows, a, long * clamp((k - late) / (1 - late), 0, 1), w)
      // The bottle comes over, tips and pours, and goes away again.
      const on = ease(clamp(this.pour / 0.3, 0, 1)) * (1 - ease(clamp((this.pour - 1.25) / 0.5, 0, 1))), lip: V3 = [-0.62, z + 1.55, 0.3]
      if (!calm && on > 0.95) P.draw('run', between(ROOT, [lip[0], z, lip[2]], lip, 0.06), SYRUP, { shine: 1, shadow: false })
      if (!calm) this.bottle(P, on, lip)
    }
    e.berries.forEach((o, i) => { const d = rows[o.j]; if (!d) return; P.draw(i % 3 === 1 ? 'raspberry' : 'blueberry', A(d.x + cos(o.a) * o.q * d.r, d.z + d.t / 2 - d.sag(o.q * d.r) + 0.1 + 3.4 * (1 - o.k ** 2), sin(o.a) * o.q * d.r, 0.4 * sin(i * 2), i, 0.3 * cos(i * 3), 0.135), W) })
    const b = e.butter, hat = e.pi.z + HAT
    if (b) {
      // Onto the hat, a wobble, then off the front of it, and it settles down at Pi's feet to melt.
      const s = this.melt, u = clamp((s - 0.3) / 0.45, 0, 1), soft = clamp((s - 0.9) / 3, 0, 1), sq = b.s, y = lerp(hat + b.z, z + 0.05, u * u) + sin(u * PI) * 0.25, f = lerp(0.02, Math.min(0.56, top.r * 0.68), ease(u)), k = 0.82 + soft * 0.14, plump = 1 - soft * 0.45
      if (u >= 1) P.draw('puddle', A(top.x, z + 0.05, f, 0, 0.5, 0, 0.5 + soft * 0.75, 1, 0.45 + soft * 0.5), '#ffe27a', { shine: 1, shadow: false })
      P.draw('butter', A(top.x * u, y + 0.13 * plump, f, u < 1 ? u * 2 * PI : 0, 0.5, b.tip, k * (1 - sq * 0.5), k * plump * (1 + sq), k * (1 - sq * 0.5)), W, { shine: 0.8 })
    }
    if (e.cherry) P.draw('strawberry', A(0, hat + 0.16 + e.cherry.z, -0.05, PI * 0.06, 0.4, 0.12, 0.24), W)
  }
  private bottle(P: Pen, on: number, lip: V3) {
    if (!on) return
    const home: V3 = [-2.0, 1.35, -1.9], [x, y, z] = [0, 1, 2].map(i => lerp(home[i], lip[i], on) + (i === 1 ? sin(on * PI) * 0.6 : 0))
    P.draw('bottle', put(this.at(x, y, z, 0, 0, -2.05 * on, 0.9), 0, -1.5, 0), W, { shine: 1 })
  }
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

  /** Stands the camera for a canvas of this shape. */
  private frame(w: number, h: number) {
    // The show works out how far back to stand from the shape of the picture.
    const { e } = this; this.w = w; this.h = h; e.cam = this.cam; e.W = w; e.H = (h * WIDE) / 4.64
    const q = e.clock.shake ** 2, T = e.clock.t * 60; aim(this.lens, e.stack.length, w / h, e.zoom, [sin(T * 1.7) * q * 0.06, cos(T * 2.3) * q * 0.08])
  }
  /** Every solid thing in the scene. Gives back the pancakes as they lie, from the top. */
  private solids(P: Pen) {
    const { e } = this, now = e.clock.t, dt = Math.min(0.1, now - this.last); this.last = now
    this.hill(P)
    const rows = e.stack.map((v, j) => { const d = e.disc(e.body.get(v)!, j), sag = d.sag; return { ...d, sag: (x: number) => sag(x) * HANG } })
    e.stack.forEach((v, j) => { this.pancake(P, e.body.get(v)!, rows[j], j && !e.body.get(e.stack[j - 1])!.fl ? rows[j - 1] : null, dt) })
    this.flight(P); this.topping(P, rows); this.flying(P, e.bits.flying)
    return rows
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.frame(w, h); const { e } = this, rows = this.solids(P)
    const k = Math.max(0, this.night), m = (x: V3, y: V3) => mix(x, y, k), day = { top: '#a9dcff', low: '#e6f6ff' }, dusk = { top: '#2f2f66', low: '#6d5a93' }, W2 = c.canvas.width, H2 = c.canvas.height
    P.flush(this.lens, W2, H2, { sun: m(LIGHT.sun, DARK.sun), sky: m(LIGHT.sky, DARK.sky), floor: m(LIGHT.floor, DARK.floor), top: m(rgb(day.top), rgb(dusk.top)), low: m(rgb(day.low), rgb(dusk.low)), light: LIGHT.light }); copyTo(c, P as unknown as Painter, W2, H2, w, h)
    // Flat things on top: hints, steam, confetti and words.
    c.lineCap = c.lineJoin = 'round'; const a = e.hinting
    if (a) { rows.forEach((d, j) => { if (a.homes.has(j)) outline(c, this.cam, d, this.dark ? '#3fd9a6' : '#138a66', true); if (a.ring === j) outline(c, this.cam, d, this.dark ? '#b3a3ff' : '#7b61ff', false) }); e.hints(c, rows, a) }
    if (!e.busy && e.state === 'play' && !this.pi.calm) e.wisps(c)
    // Rings are the only bits still drawn flat.
    e.bits.draw(c, this.cam, 'ring'); e.bits.drawWords(c, this.cam, w, h)
  }
}
