import { between, castPainter } from '../../components/buddies/painter'
import { PiBody, type Feel as PiFeel, type Pen } from '../../components/buddies/body'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { Eye, frameOf, spot, type Feel, type Frame, type Mood as Face, type View } from '../../components/dominoArt'
import { L, T } from '../../components/dominoFall'
import { COATS, piBehind, type DominoShow, type Tile } from '../../components/dominoShow'
import { dot, type Vec } from '../../components/show/camera'
import { clamp, lerp } from '../../components/show/clock'
import { copyTo, mix, mul, move, put, rgb, size, spotOf, turnY, type Finish, type Lens, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { isDark, nbrs } from '../../lib/dominoes'

/**
 * Dominoes made in Blender (dominoes.py), in two worlds. DominoShow still runs
 * everything: the rules, the falling, the camera and what is told. This paints
 * what it says through the very same camera, so a square is always exactly
 * under the finger that presses it, and the two can never disagree.
 *
 * The show has x right, y towards you and z up; the painter has y up and z towards you.
 */
export type World = 'bed' | 'fig'
const { sin, cos, PI } = Math
/** The ground round the tray, under the tops of its squares. */
const G = -0.34, W = '#ffffff', NOSH: Finish = { shadow: false }, FLAT: Finish = { shadow: false, shine: 0.3, glow: 0.25 }
const swap = (v: Vec): V3 => [v[0], v[2], v[1]]

/** The show's own camera, turned round the spot it looks at. Nobody presses a square while it is turned. */
export class Turned extends Eye {
  readonly yaw: number
  constructor(v: View, w: number, h: number, yaw = 0) { super(v, w, h); this.yaw = yaw }
  /** Where it stands, turned or not. */
  get stand(): Vec { const d = this.v.dist * this.sin; return [this.v.x + sin(this.yaw) * d, this.v.y + cos(this.yaw) * d, this.v.z + this.v.dist * this.cos] }
  override p(x: number, y: number, z = 0) { const { v } = this, a = this.yaw ?? 0, dx = x - v.x, dy = y - v.y; return super.p(v.x + dx * cos(a) - dy * sin(a), v.y + dx * sin(a) + dy * cos(a), z) }
  /** The same camera for the painter, which works in squares times `s`, round the spot it looks at. */
  lens(s: number, w: number, h: number): Lens {
    const { v } = this, n = 1, f = 60, D = v.dist * s, K = v.dist * v.px, ax = (2 * (w / 2 + v.ox)) / w - 1, ay = 1 - (2 * (h / 2 + v.oy)) / h, lift = s * v.z
    // How far off a point is, as a row: then across, up and deep, each already times that.
    const far = [0, -this.cos, -this.sin, D + lift * this.cos], X = [(2 / w) * K, 0, 0, 0], Y = [0, (2 / h) * K * this.sin, (-2 / h) * K * this.cos, (-2 / h) * K * this.sin * lift], z = (f + n) / (f - n), m = new Float32Array(16)
    for (let c = 0; c < 4; c++) { m[c * 4] = X[c] + ax * far[c]; m[c * 4 + 1] = Y[c] + ay * far[c]; m[c * 4 + 2] = z * far[c] - (c === 3 ? (2 * f * n) / (f - n) : 0); m[c * 4 + 3] = far[c] }
    const e = this.stand
    return { vp: mul(m, turnY(-this.yaw)), eye: [(e[0] - v.x) * s, e[2] * s, (e[1] - v.y) * s] } as unknown as Lens
  }
}

interface Prop { s: string; x: number; y: number; z?: number; yaw?: number; k?: number; c?: string; f?: Finish; tip?: number }
interface Look {
  /** Colours for the seven coats, in the show's order, and for what each stands on. */
  coats: readonly string[]; steps: readonly string[]
  cell: string; pit: string; rim: string; dark: string; light: string
  sun: readonly [V3, V3]; sky: readonly [V3, V3]; floor: readonly [V3, V3]; low: readonly [string, string]; light3: V3
  gobo: { name: string; size: number; at: readonly [number, number] }; strong: number
  /** Riding along the line: how far round, how low and how near. */
  ride: { yaw: number; tilt: number; near: number }
  /** What is lying about round the tray, and what may stand beside the line. */
  round: (w: number, h: number) => Prop[]; beside: readonly Omit<Prop, 'x' | 'y'>[]
  lamp: V3
}
const LOOKS: Record<World, Look> = {
  bed: {
    coats: ['#8fd0ea', '#ffa3b0', '#bfe08c', '#ffb37a', '#c9b8f4', '#7fd6bb', '#ffd257'], steps: ['#e9806e', '#6fa9a0', '#f0b64a', '#8f9fd0', '#d98fa6'],
    cell: '#fff8ea', pit: '#7d4f33', rim: '#e2a468', dark: '#a68ce8', light: '#ffe08a',
    sun: [[0.95, 0.74, 0.44], [0.4, 0.44, 0.52]], sky: [[0.5, 0.5, 0.6], [0.3, 0.27, 0.38]], floor: [[0.52, 0.42, 0.36], [0.3, 0.22, 0.24]], low: ['#f6dcae', '#5d4658'], light3: [-0.8, 0.95, 0.5],
    gobo: { name: 'domino-window', size: 6.6, at: [0.24, 0.16] }, strong: 0.66, ride: { yaw: 0.34, tilt: 0.2, near: 0.96 }, lamp: [1.25, 0.8, 0.36],
    round: (w, h) => [{ s: 'pillow', x: -0.35, y: -1.75, z: -0.02, yaw: 0.14, k: 1.05, c: '#ffffff' }, { s: 'moonlamp', x: -0.9, y: h * 0.45, z: 0.1, yaw: 0.3, k: 0.8, c: '#ffe9a0', f: { glow: 0.3 } }, { s: 'cushion', x: w + 1.3, y: h * 0.72, yaw: 0.5, k: 1.1, c: '#f3a86a' }, { s: 'book', x: w + 1.1, y: 0.6, z: 0.34, yaw: 1.2, c: '#6fa9a0' }],
    beside: [{ s: 'pillow', k: 1, c: '#ffffff' }, { s: 'cushion', k: 1.1, c: '#f3a86a' }, { s: 'cushion', k: 1, c: '#9fc4ae' }, { s: 'pillow', k: 0.85, c: '#ffe2a8' }, { s: 'cushion', k: 1.2, c: '#f2c95c' }],
  },
  fig: {
    coats: ['#4f86c6', '#d8697e', '#93ad4b', '#dd7a48', '#8a6bb0', '#3f9c8c', '#e8ac35'], steps: ['#e9dcc4', '#dfcfb2', '#efe5d2'],
    cell: '#fbeed6', pit: '#6b4630', rim: '#d9774a', dark: '#7f9fe0', light: '#ffdd86',
    sun: [[0.86, 0.72, 0.5], [0.3, 0.32, 0.44]], sky: [[0.38, 0.46, 0.44], [0.25, 0.25, 0.34]], floor: [[0.36, 0.38, 0.28], [0.34, 0.24, 0.2]], low: ['#dfe3b8', '#4a4560'], light3: [0.45, 1.2, 0.35],
    gobo: { name: 'domino-leaves', size: 9, at: [0.2, 0.3] }, strong: 0.72, ride: { yaw: -1.15, tilt: 0.24, near: 0.92 }, lamp: [1.5, 0.9, 0.38],
    round: (w, h) => [{ s: 'bowl', x: 0.15, y: -1.25, k: 1.05 }, { s: 'lemon', x: 0.1, y: -1.25, z: 0.25, yaw: 0.4, tip: 1.3, k: 0.95 }, { s: 'lemon', x: 0.28, y: -1.05, z: 0.24, yaw: 2, tip: 1.4, k: 0.9 }, { s: 'fig', x: -0.85, y: h * 0.3, yaw: 1, k: 0.95 }, { s: 'fig', x: -0.95, y: h * 0.3 + 0.55, z: 0.16, yaw: 2.2, tip: 1.35, k: 0.9 }, { s: 'leaf', x: w + 0.95, y: h * 0.8, yaw: 0.7, k: 1.1, c: '#8fae54' }, { s: 'leaf', x: -0.9, y: h + 0.1, yaw: 2.6, k: 0.9, c: '#a8bd5e' }, { s: 'pot', x: w + 1.7, y: 0.9, k: 1.2 }],
    beside: [{ s: 'pot', k: 1.1 }, { s: 'leaf', k: 1.3, c: '#8fae54' }, { s: 'fig' }, { s: 'pot', k: 0.85 }, { s: 'leaf', k: 1.1, c: '#c2b45a' }, { s: 'lemon', z: 0.16, tip: 1.4 }],
  },
}
const PI_FEEL: Record<string, PiFeel> = { terror: 'shock', scared: 'oops', happy: 'party', ok: 'wait' }

export class DominoWorld implements BuddyShow {
  readonly pi = new PiBody()
  dark = false
  private e!: DominoShow
  private readonly look: Look
  private readonly kind: World
  /** How far it is turned for the ride, how low, and how dark it has got. */
  private ride = 0; private yaw = 0; private night = -1
  private root: Mat = size(1); private eye!: Turned; private w = 360; private h = 342; private still = 0
  /** What each face last did, so a new one pops. */
  private readonly was = new Map<number, { m: Face; t: number }>()
  private zed: { x: number; y: number; t: number } | null = null; private next = 2
  /** Beside the line, clear of it, all the way to the bell. */
  private props: Prop[] = []

  constructor(kind: World, e: DominoShow) { this.kind = kind; this.look = LOOKS[kind]; this.pi.led = true; this.pi.room = 0; this.take(e) }
  take(e: DominoShow) {
    if (this.e === e) return
    this.e = e; this.was.clear(); this.zed = null; this.still = 0
    const { w, h } = e.board, road = e.slots, clear = (x: number, y: number, r: number) => road.every(s => Math.hypot(s.x - x, s.y - y) > r) && Math.hypot(e.bellSpot.x - x, e.bellSpot.y - y) > r + 0.5
    this.props = [...this.look.round(w, h)]
    for (let i = 2; i < road.length + 3; i += 2) {
      const s = road[Math.min(i, road.length - 1)], side = (i >> 1) % 2 ? 1 : -1, out = 1.75 + ((i * 7) % 5) * 0.2, x = s.x - sin(s.a) * side * out, y = s.y + cos(s.a) * side * out
      if (y < -2.6 && clear(x, y, 1.45)) this.props.push({ ...this.look.beside[(i >> 1) % this.look.beside.length], x, y, yaw: i * 1.7 })
    }
  }

  get resting() { return this.pi.calm && this.e.resting && this.still > 0.8 }
  get quiet() { return !this.e.busy && this.still > 1.5 }

  update(dt: number) {
    const { e, pi } = this, calm = pi.calm; this.still += dt
    if (e.calm !== calm || e.dark !== this.dark) { e.setLook(this.dark, calm); this.still = 0 }
    const sky = +this.dark; if (this.night < 0) this.night = sky; else if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-4 * dt)) }
    e.update(dt); if (e.busy || e.held) this.still = 0
    const riding = e.cam.to === 'ride', k = calm ? 1 : 1 - Math.exp(-(riding ? 3.2 : 9) * dt); this.ride += ((riding ? 1 : 0) - this.ride) * k; if (!riding && this.ride < 0.004) this.ride = 0
    const i = clamp(Math.round((e.fall?.f.front ?? 0) + 1), 0, e.slots.length - 1); this.yaw += (this.look.ride.yaw - (riding ? (e.slots[i].a + PI / 2) * 0.45 : 0) - this.yaw) * (calm ? 1 : 1 - Math.exp(-2.2 * dt))
    const feel = PI_FEEL[e.lonely.length && e.state === 'play' ? 'scared' : e.pi.mood] ?? 'wait'; if (feel !== pi.feel) pi.set(feel)
    const at = e.held?.p ?? e.tiles[e.tiles.length - 1]?.p; pi.look = at && e.state === 'play' ? [clamp((at.x - e.board.w + 0.75) / 3, -1, 1), -0.6] : [0, 0]
    pi.update(dt)
    for (const q of this.was.values()) q.t += dt
    // Somebody who is fast asleep breathes out a z.
    if (this.zed && ((this.zed.t += dt) > 1.9 || e.lonely.length || e.state !== 'play')) this.zed = null
    if (!calm && e.state === 'play' && !e.lonely.length && (this.next -= dt) < 0) { this.next = 3 + ((e.clock.t * 7.3) % 2); const s = e.tiles.filter(t => !t.mood && t.dur <= 0); const t = s[Math.floor(e.clock.t * 13) % (s.length || 1)]; if (t) this.zed = { x: t.p.x + cos(t.p.a) * 0.9, y: t.p.y + sin(t.p.a) * 0.9 - 0.2, t: 0 } }
  }

  // ---------- where things are ----------
  /** Stands the camera: the show's own, and turned and lowered only for the ride. */
  frame(w: number, h: number) {
    const e = this.e, v = e.seat(w, h).v, r = this.ride, R = this.look.ride; this.w = w; this.h = h
    this.eye = new Turned(r ? { ...v, tilt: v.tilt + R.tilt * r, dist: v.dist * lerp(1, R.near, r), px: v.px * lerp(1, 1.06, r) } : v, w, h, this.yaw * r)
    const s = this.s; this.root = mul(size(s), move(-v.x, 0, -v.y)); return this.eye
  }
  /** One square in the painter's units: small enough that the tray, and its shadows, fit in the light. */
  private get s() { const { w, h } = this.e.board; return lerp(4.4 / (Math.max(w, h) + 0.6), 0.66, this.ride) }
  private at(x: number, y: number, z: number, ...more: number[]) { return put(this.root, x, z, y, ...(more as [])) }
  /** Anywhere near the picture? */
  private seen(x: number, y: number, r = 1.6) { const { eye } = this, v = eye.v, a = eye.yaw, Y = (x - v.x) * sin(a) + (y - v.y) * cos(a); if (Y * eye.sin > v.dist - 1.2) return false; const q = eye.p(x, y, 0.2), m = q.f * r; return q.x > -m && q.x < this.w + m && q.y > -m && q.y < this.h + m }
  private tone(a: string, b: string, k: number) { return mix(rgb(a), rgb(b), k) }

  // ---------- a domino ----------
  private tile(P: Pen, t: Tile) {
    const e = this.e, soft = this.kind === 'bed', calm = this.pi.calm, breath = calm || t.mood || t.p.t < 1 ? 0 : sin(e.clock.t * 1.9 + t.who * 1.7) * 0.035, fr = frameOf({ ...t.p, z: t.p.z + t.h }), o = swap(spot(fr, L / 2, 0, T / 2)), x = swap(fr.side), y = swap(fr.len), z = swap(fr.back), k = fr.k, d = k * (1 + breath)
    const m = mul(this.root, new Float32Array([x[0] * k, x[1] * k, x[2] * k, 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0] * d, z[1] * d, z[2] * d, 0, ...o, 1])), coat = this.look.coats[coatOf(t)], body = soft ? 'dSoft' : 'dClay', cream = '#fff6e4'
    const wash = e.state === 'done' && t.a >= 0 && t.b >= 0 ? e.washed(t.a) : 0
    if (wash > 0) {
      // The half on a dark square goes dark: one of each under every domino.
      const foot = isDark(e.board, t.a), night = (c: string, on: boolean) => on ? this.tone(c, '#4a3590', 0.55 * wash) : mix(rgb(c), [1, 1, 1], 0.25 * wash)
      P.draw(body + 'Half', m, night(coat, foot)); P.draw(body + 'Half', put(m, 0, 0, 0, 0, 0, PI), night(coat, !foot))
      if (!soft) { P.draw('dGlazeHalf', m, night(cream, foot), NOSH); P.draw('dGlazeHalf', put(m, 0, 0, 0, 0, 0, PI), night(cream, !foot), NOSH) }
    } else { P.draw(body, m, coat); if (!soft) P.draw('dGlaze', m, cream, NOSH) }
    P.draw('dPin', m, W, NOSH); this.faces(P, t, fr)
  }
  private faces(P: Pen, t: Tile, fr: Frame) {
    const e = this.e, { eye } = this, stand = eye.stand, feel = e.feelOf(t), up: Vec = [-sin(eye.yaw) * eye.cos, -cos(eye.yaw) * eye.cos, eye.sin], old = this.was.get(t.who), T0 = this.pi.calm ? 0 : e.clock.t
    if (!old || old.m !== feel.mood) this.was.set(t.who, { m: feel.mood, t: old ? 0 : 9 })
    const age = this.pi.calm ? 9 : this.was.get(t.who)!.t, pop = 1 + Math.exp(-age * 9) * sin(age * 22 + 0.8) * 0.28
    for (const b of [T, 0]) {
      const n: Vec = b ? fr.back : [-fr.back[0], -fr.back[1], -fr.back[2]], c = spot(fr, L / 2, 0, b); if (dot(n, [stand[0] - c[0], stand[1] - c[1], stand[2] - c[2]]) <= 0.02) continue
      // Faces stay the right way up in the picture however the domino lies.
      const k = dot(up, n), U: Vec = [up[0] - n[0] * k, up[1] - n[1] * k, up[2] - n[2] * k], l = Math.hypot(...U); if (l < 0.15) continue
      const Y = swap([U[0] / l, U[1] / l, U[2] / l]), Z = swap(n), X: V3 = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]], q = fr.k * 1.06
      for (const half of [0, 1]) {
        const lift = this.kind === 'bed' ? 0 : 0.008, [ox, oy, oz] = swap(spot(fr, L * (0.25 + half * 0.5), 0, b)), who = t.who * 2 + half, [eyes, mouth, big] = this.express(feel, who, T0)
        const m = mul(this.root, new Float32Array([X[0] * q, X[1] * q, X[2] * q, 0, Y[0] * q, Y[1] * q, Y[2] * q, 0, Z[0] * q, Z[1] * q, Z[2] * q, 0, ox + Z[0] * lift, oy + Z[1] * lift, oz + Z[2] * lift, 1]))
        P.draw(eyes, put(m, feel.lx * 0.022, -feel.ly * 0.02, 0, 0, 0, 0, pop), W, FLAT); P.draw(mouth, put(m, 0, -0.1 * (1 - big), 0, 0, 0, 0, big * pop), W, FLAT)
      }
    }
  }
  /** Which eyes, which mouth and how big a mouth. No two halves of a tray wear quite the same. */
  private express(f: Feel, who: number, t: number): [string, string, number] {
    const v = ((who * 7) >> 1) % 3, m = f.mood, hm = ['mSmile', 'mCat', 'mO'][who % 3]
    if (m === 'sleep') return [`eSleep${v}`, hm, hm === 'mO' ? 0.72 + sin(t * 1.9 + who) * 0.2 : 1]
    if (m === 'peek') return [`ePeek${who % 2 ? 'R' : 'L'}${v}`, hm === 'mO' ? 'mSmile' : hm, 1]
    if (m === 'happy') return [`eGlad${v}`, 'mGrin', 1]
    if (m === 'worry') return [`eWorry${v}`, 'mSad', 1]
    if (m === 'cross') return [`eCross${v}`, 'mSad', 0.9]
    return [`eWow${v}`, 'mO', 1.15]
  }

  // ---------- the tray ----------
  private tray(P: Pen) {
    const e = this.e, K = this.look, { w, h, hole } = e.board, s = this.kind === 'bed' ? 'bed' : 'kerb', cx = w / 2, cy = h / 2, g = 0.03, r = 0.07
    if (!this.seen(cx, cy, Math.max(w, h))) return
    const fin: Finish = this.kind === 'bed' ? { pic: { name: 'grain', size: 1.5, at: [0.2, 0.1] } } : {}
    P.draw('pit', this.at(cx, cy, G + 0.03, 0, 0, 0, w + 0.1, 1, h + 0.1), K.pit, NOSH)
    for (const [a, x, y, long] of [[0, cx, h + g, w], [PI / 2, w + g, cy, h], [PI, cx, -g, w], [-PI / 2, -g, cy, h]] as const) { P.draw(s + 'Side', this.at(x, y, 0, 0, a, 0, long + 2 * (g - r), 1, 1), K.rim, fin) }
    for (const [a, x, y] of [[0, w + g, h + g], [PI / 2, w + g, -g], [PI, -g, -g], [-PI / 2, -g, h + g]] as const) P.draw(s + 'Corner', this.at(x, y, 0, 0, a), K.rim, fin)
    const beat = this.pi.calm ? 0.8 : 0.65 + 0.35 * sin(e.clock.t * 6), hints = new Set(e.held && e.state === 'play' ? nbrs(e.board, e.held.a, j => e.open(j)) : []), cushion = this.kind === 'bed'
    const ring = (x: number, y: number, c: string, k = 1) => { P.draw('ring', this.at(x + 0.5, y + 0.5, 0, 0, 0, 0, 1, k, 1), c, { shadow: false, glow: 0.35 }) }
    for (let i = 0; i < w * h; i++) {
      if (hole[i]) continue
      const x0 = i % w, y = Math.floor(i / w), x = x0 + ((e.lonely.includes(i) && e.state === 'play') || e.left.has(i) ? e.shiver() : 0), wash = e.paint > 0 ? e.washed(i) : 0, many = !!e.lit?.many.has(i), few = !!e.lit?.few.has(i)
      let c = rgb(K.cell); if (wash) c = mix(c, rgb(isDark(e.board, i) ? K.dark : K.light), wash); else if (hints.has(i)) c = mix(c, rgb('#b9a2ff'), beat * 0.75)
      if (e.lit && !many && !few) c = mix(c, rgb(K.pit), 0.62)
      P.draw(cushion ? `puff${(i * 5) % 2}` : 'azul', this.at(x + 0.5, y + 0.5, 0, 0, (((i * 7) % 4) * PI) / 2), c, { pic: cushion ? { name: 'linen', size: 0.5, at: [0, 0] } : undefined, glow: wash * 0.12 })
      if (hints.has(i)) ring(x, y, '#7b61ff', beat)
      if (e.state === 'mark' && e.marked.has(i)) { P.draw('plate', this.at(x + 0.5, y + 0.5, 0), '#ff6b6b', { shadow: false, alpha: 0.4 }); ring(x, y, '#e0403f') }
      if (many) ring(x, y, '#f04747', 1.4)
      if (few) ring(x, y, '#c98600', 1.2)
      if (e.lonely.includes(i) && e.state === 'play' && e.clock.t > e.lonelyAt) { ring(x, y, '#f04747'); P.draw('bang', this.at(x + 0.5, y + 0.5, 0.06), '#e03c3c', FLAT) }
      if (e.left.has(i)) { P.draw('plate', this.at(x + 0.5, y + 0.5, 0.03), '#f04747', FLAT); P.draw('ask', this.at(x + 0.5, y + 0.5, 0.08), W, FLAT) }
    }
    // Partners, each tied to a square of its own.
    for (const [a, b] of e.links) { const p = e.mid(a), q = e.mid(b); P.draw('rope', between(this.root, [p.x, 0.07, p.y], [q.x, 0.07, q.y], 0.085), '#ffc83d', FLAT); for (const m of [p, q]) P.draw('knob', this.at(m.x, m.y, 0.07, 0, 0, 0, 0.15, 0.1, 0.15), '#ffc83d', FLAT) }
  }

  // ---------- the rest of the world ----------
  private ground(P: Pen) {
    const v = this.eye.v
    if (this.kind === 'bed') { for (let i = Math.floor((v.x - 8 + 6) / 12); i <= Math.floor((v.x + 8 + 6) / 12); i++) for (let j = Math.floor((v.y - 15 + 6) / 12); j <= Math.floor((v.y + 6 + 6) / 12); j++) P.draw('quilt', this.at(i * 12, j * 12, 0), W, { shadow: false, pic: { name: 'linen', size: 1.1, at: [0, 0] } }) }
    else P.draw('ground', this.at(0, -20, G, 0, 0, 0, 3, 1, 3), '#dccdae', { pic: { name: 'stone', size: 3.4, at: [0, 0] }, shadow: false })
    // After dark, little lanterns are lit round the table.
    if (this.kind === 'fig' && this.night > 0.05) for (const [x, y] of this.lanterns()) if (this.seen(x, y, 2)) { const k = this.night; P.draw('knob', this.at(x, y, G + 0.27, 0, 0, 0, 0.2 * k, 0.25 * k, 0.2 * k), '#ffd98a', { shadow: false, glow: 1 }); for (const z of [0.03, 0.5]) P.draw('knob', this.at(x, y, G + z, 0, 0, 0, 0.17 * k, 0.05 * k, 0.17 * k), '#5a4638', NOSH) }
    for (const q of this.props) if (this.seen(q.x, q.y, 2.4)) { const lamp = q.s === 'moonlamp', f: Finish = lamp ? { glow: lerp(0.15, 1, Math.max(0, this.night)) } : q.f ?? {}; P.draw(q.s, this.at(q.x, q.y, G + (q.z ?? 0) + (q.s === 'leaf' ? 0.06 : 0) + (q.s === 'book' ? 0.02 : 0), q.tip ?? 0, q.yaw ?? 0, 0, q.k ?? 1), q.c ?? W, f); if (q.s === 'book') P.draw('pages', this.at(q.x, q.y, G + (q.z ?? 0) + 0.02, 0, q.yaw ?? 0), W) }
  }
  private lanterns(): (readonly [number, number])[] { const e = this.e, { w, h } = e.board; return [[-0.85, h * 0.72], [w + 0.85, h * 0.45], [-0.5, -1.9], [w + 0.5, -2], this.beside, ...[6, 14, 22].filter(i => i < e.slots.length - 2).map(i => [e.slots[i].x + 1.3, e.slots[i].y] as const)].map(([x, y], i) => (i === 4 ? [x - 0.9, y + 0.9] : [x, y]) as readonly [number, number]) }
  private road(P: Pen) {
    const e = this.e, K = this.look, n = e.slots.length, last = e.slots[n - 1]
    const step = (x: number, y: number, a: number, i: number) => { if (!this.seen(x, y)) return; const m = this.at(x, y, 0, 0, -a); if (this.kind === 'bed') { P.draw('book', m, K.steps[(i * 3) % K.steps.length]); P.draw('pages', m, W) } else P.draw('flag', m, K.steps[i % K.steps.length], { pic: { name: 'stone', size: 1.7, at: [i * 0.37, i * 0.21] } }) }
    e.slots.forEach((s, i) => { step(s.x, s.y, s.a, i) }); if (!last) return
    const b = e.bellAt, sw = b.swing; step(b.x + cos(last.a) * 0.06, b.y + sin(last.a) * 0.06, last.a, n); step(b.x + cos(last.a) * 1.07, b.y + sin(last.a) * 1.07, last.a, n + 1); this.far(P, last.a)
    // A little past where the last one ends up, and taller than it, so it is seen over the whole line.
    const bx = b.x + cos(last.a) * 0.62, by = b.y + sin(last.a) * 0.62; if (!this.seen(bx, by, 2.5)) return
    if (this.kind === 'bed') {
      // The alarm clock: it jumps about on its feet and its hammer runs between the bells.
      const m = this.at(bx, by, Math.abs(sw) * 0.22, 0, -(last.a + PI / 2) * 0.5, sw * 0.16, 1.9); P.draw('clock', m, '#ff8f7a'); P.draw('gong', put(m, 0, 0.45, 0, 0, 0, sin(sw * 40) * Math.min(0.06, Math.abs(sw) * 0.2)), W); P.draw('hammer', put(m, 0, 0.8, 0, 0, 0, clamp(sin(e.clock.t * 60) * Math.abs(sw) * 1.4, -0.5, 0.5)), W)
    } else { const m = this.at(bx, by, 0, 0, Math.atan2(cos(last.a), sin(last.a)), 0, 1.45); P.draw('arch', m, W); P.draw('brass', put(m, 0, 1.12, 0, -sw * 1.1), W, { shine: 1.6 }) }
  }
  /** What the line runs towards: the head of the bed, or the houses across the square. */
  private far(P: Pen, a: number) {
    if (!this.ride) return
    const b = this.e.bellSpot, yaw = this.look.ride.yaw - (a + PI / 2) * 0.45, out = this.kind === 'bed' ? 6.5 : 10
    const x = b.x - sin(yaw) * out, y = b.y - cos(yaw) * out
    if (this.kind === 'bed') { P.draw('headboard', this.at(x, y, G - 0.1, 0, yaw, 0, 1.15), this.look.rim, { shadow: false }); for (const k of [-1, 1]) P.draw('pillow', this.at(x + cos(yaw) * k * 2.3 + sin(yaw) * 1.3, y - sin(yaw) * k * 2.3 + cos(yaw) * 1.3, G, 0.75, yaw + k * 0.06, 0, 2, 2, 2), k < 0 ? '#ffffff' : '#ffe2a8', { shadow: false }) }
    else P.draw('casas', this.at(x, y, G, 0, yaw, 0, 1.25), W, { shadow: false })
  }
  private guide(P: Pen) {
    const e = this.e, away = e.cam.to === 'ride'; if (e.cam.to === 'top' || (!away && !piBehind(e.board))) return
    const [x, y] = away ? this.beside : [e.board.w - 0.6, -1.05], k = 0.56, seat = this.kind === 'bed' ? 0.34 : 0.14; if (!this.seen(x, y)) return
    if (this.kind === 'bed') P.draw('cushion', this.at(x, y, G, 0, 0.3, 0, 1, 0.9, 1), '#f2c95c'); else P.draw('flag', this.at(x, y, G + 0.16, 0, 0.2, 0, 0.9, 0.8, 0.8), '#e9dcc4')
    // Seen from above it looks up, or you would only see its hood.
    this.pi.draw(P, put(this.at(x, y, G + seat + e.pi.hop, -(PI / 2 - this.eye.v.tilt) * 0.5, this.eye.yaw), 0, 1.1 * k, 0, 0, 0, 0, k))
  }
  /** Where Pi waits at the end: on the side you can see, by the clock or the bell. */
  private get beside(): readonly [number, number] { const e = this.e, a = e.slots[e.slots.length - 1].a, side = this.kind === 'bed' ? 1 : -1; return [e.bellSpot.x + cos(a) * 0.3 - sin(a) * 1.55 * side, e.bellSpot.y + sin(a) * 0.3 + cos(a) * 1.55 * side] }
  private flying(P: Pen) {
    const f: Finish = { shadow: false, glow: 0.3, shine: 0.3 }
    for (const b of this.e.bits.flying) {
      const k = b.t / b.life, end = Math.min(1, (1 - k) / 0.35)
      if (b.k === 'puff') P.draw('knob', this.at(b.x, b.y, b.z, 0, 0, 0, b.r * (0.9 + k * 1.3)), '#fff8ee', { shadow: false, glow: 0.4, shine: 0, alpha: 0.4 * (1 - k) })
      else if (b.k === 'star') P.draw('star', this.at(b.x, b.y, b.z, 0, b.a, b.a * 0.7, b.r * end), b.col, f)
      else if (b.k === 'paper') { const r = b.r * end * 0.6; P.draw('bead', this.at(b.x, b.y, b.z, b.a * 1.7, b.a, b.a * 0.5, r, r * 0.18, r * 1.5), b.col, f) }
    }
    const z = this.zed; if (z) { const k = z.t / 1.9; P.draw('zed', this.at(z.x + sin(k * 5) * 0.12 + k * 0.3, z.y - k * 0.5, 0.35 + k * 0.5, this.eye.v.tilt, 0, 0, sin(k * PI) * (0.3 + k * 0.35)), this.kind === 'bed' ? '#a68ce8' : '#4f86c6', FLAT) }
  }

  /** Every solid thing in the picture, for the painter or for a test. */
  solids(P: Pen) {
    const e = this.e; this.ground(P); this.road(P); this.tray(P)
    for (const t of [...e.tiles, ...e.line, ...e.leaving, ...(e.held ? [e.held] : [])]) if (t.p.k > 0.02 && this.seen(t.p.x, t.p.y, 2.2)) this.tile(P, t)
    this.guide(P); this.flying(P)
  }
  private mood(): Mood {
    const K = this.look, k = Math.max(0, this.night), e = this.e, v = this.eye.v, s = this.s, T0 = this.pi.calm ? 0 : e.clock.t, m = (a: readonly [V3, V3]) => mix(a[0], a[1], k), low = mix(rgb(K.low[0]), rgb(K.low[1]), k), counting = e.cam.to === 'top' ? 0.35 : 1
    const lamps = k < 0.02 ? [] : (this.kind === 'bed' ? [[-0.9, e.board.h * 0.45, 1.1, 1.5], [e.bellSpot.x, e.bellSpot.y + 0.9, 1.5, 1]] : this.lanterns().map(([x, y]) => [x, y, 0.5, 0.8])).slice(0, 8).map(([x, y, z, p]) => ({ at: spotOf(this.root, x, z, y), colour: K.lamp.map(c => c * p * k) as unknown as V3, reach: 5 * s }))
    const sway = this.kind === 'fig' ? [sin(T0 * 0.7) * 0.006, sin(T0 * 0.53 + 1) * 0.005] : [0, 0], z = K.gobo.size
    return { sun: m(K.sun), sky: m(K.sky), floor: m(K.floor), top: low, low, light: K.light3, lamps, haze: [v.dist * s * 1.3, v.dist * s * (this.kind === 'bed' ? 2.4 : 4.6)], gobo: { name: K.gobo.name, size: z * s, at: [v.x / z + K.gobo.at[0] + sway[0], v.y / z + K.gobo.at[1] + sway[1]], strong: K.strong * counting * (1 - k * 0.25) } }
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const eye = this.frame(w, h), e = this.e, A = c.canvas.width, B = c.canvas.height, q = e.clock.shake ** 2, T0 = e.clock.t * 60
    this.solids(P); P.flush(eye.lens(this.s, w, h), A, B, this.mood())
    c.save(); c.fillStyle = this.dark ? this.look.low[1] : this.look.low[0]; copyTo(c, P as unknown as Painter, A, B, w, h); c.restore()
    if (q > 0.001) { c.save(); c.setTransform(1, 0, 0, 1, sin(T0 * 1.7) * q * A * 0.02, cos(T0 * 2.3) * q * A * 0.02); c.drawImage(c.canvas, 0, 0); c.restore() }
    if (e.cam.to !== 'ride') e.bits.draw(c, eye, 'ring'); e.bits.drawWords(c, eye, w, h)
  }
}
/** Which of the seven coats a domino wears. */
const coatOf = (t: Tile) => Math.max(0, COATS.indexOf(t.coat))
