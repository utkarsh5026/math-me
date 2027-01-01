import { DIRS, innerWalls, trace } from '../../lib/robots'
import { bubble, COLORS, type Face } from '../../components/robotArt'
import { RobotShow, type Options } from '../../components/robotShow'
import { between, castPainter, loadModels, modelOf } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import type { Cam } from '../../components/show/camera'
import { clamp, lerp } from '../../components/show/clock'
import { box, copyTo, I, Lens, mix, mul, put, rgb, sub, type Brush, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import bin from './robotWorlds.bin?url'

/**
 * Robots as wind-up toys of painted tin, in real 3D, in two worlds. What
 * happens, and when, is still robotShow.ts: this only draws it another way.
 * The models are robots.py and robotRooms.py. Nothing in here knows par, a
 * best move or the answer.
 */
export type World = 'playroom' | 'moon'
export const loadToys = () => loadModels(bin, true)
export const STAGE = { w: 1000, h: 970 }

const TIN: Finish = { shine: 2 }, FLAT: Finish = { shine: -1, glow: 1, shadow: false }, NOSH: Finish = { shadow: false }, INK = '#2c1f45', WHITE = '#ffffff'
const PI = Math.PI, sin = Math.sin, cos = Math.cos
/** Each toy's head: half width, height and depth, how square, and how high its middle is (the same as HEADS in robots.py). Then its top, its eyes and its mouth. */
const WHO = [
  { body: 'zipBody', r: [0.3, 0.33, 0.275], e: 2.5, y: 0.43, top: 0.74, eye: [0.36, 0.16, 0.088, 1.05], mouth: -0.17, lip: 0.062, cheek: 0.66 },
  { body: 'bopBody', r: [0.355, 0.24, 0.29], e: 3.8, y: 0.36, top: 0.585, eye: [0.5, 0.1, 0.064, 1.2], mouth: -0.12, lip: 0.05, cheek: 0.74 },
  { body: 'pipBody', r: [0.245, 0.3, 0.235], e: 2.1, y: 0.46, top: 0.745, eye: [0.44, 0.13, 0.056, 1.5], mouth: -0.14, lip: 0.04, cheek: 0.8 },
] as const
/** How much bigger a toy is drawn than it was sculpted. */
const SIZE = 1.1
const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))

/** The playroom: a low sun through a window by day, a mushroom lamp at night. The moon: one hard sun, hardly any sky. */
const LIGHT: Record<World, { day: Mood; night: Mood }> = {
  playroom: {
    day: { sun: [0.92, 0.7, 0.4], sky: [0.36, 0.34, 0.43], floor: [0.4, 0.31, 0.28], top: rgb('#b9744a'), low: rgb('#c98a5c'), light: [-0.72, 0.8, -0.42] },
    night: { sun: [0.16, 0.14, 0.24], sky: [0.27, 0.21, 0.29], floor: [0.28, 0.18, 0.17], top: rgb('#4a2a2c'), low: rgb('#5f3530'), light: [-0.72, 0.8, -0.42] },
  },
  moon: {
    day: { sun: [0.95, 0.84, 0.66], sky: [0.34, 0.33, 0.42], floor: [0.3, 0.27, 0.33], top: rgb('#eda98f'), low: rgb('#ffd6b4'), light: [-0.95, 0.66, 0.22] },
    night: { sun: [0.84, 0.72, 0.58], sky: [0.21, 0.19, 0.3], floor: [0.2, 0.16, 0.23], top: rgb('#24142e'), low: rgb('#5b2f4f'), light: [-0.95, 0.66, 0.22] },
  },
}
const CRAYONS = ['#f2705f', '#4fa9dc', '#f0b02f', '#56b98c', '#a87bd0', '#f08fb0']

interface Toy { /** How far its key has turned, and how fast. */ key: number; kv: number; /** Which way its wheels point, and its head. */ way: number; head: number; /** Its spring: Pip's tuft, Zip's antenna. */ bob: number; bv: number; rolled: number; lastX: number; lastY: number }

export class RobotToys extends RobotShow implements BuddyShow {
  readonly world: World
  private readonly lens = new Lens()
  private toys: Toy[]
  /** How far the slippers' ears are up, and the crayons' colours. */
  private ears = 0
  /** Tracks left in the dust: one for every stretch of a slide. */
  private tracks: { x1: number; y1: number; x2: number; y2: number; i: number; move: number }[] = []
  readonly pi: { calm: boolean }
  constructor(o: Options, world: World) {
    super(o); this.world = world
    this.toys = this.pos.map(() => ({ key: 0, kv: 0, way: 0, head: 0, bob: 0, bv: 0, rolled: 0, lastX: 0, lastY: 0 }))
    this.bots.forEach((b, i) => { this.toys[i].lastX = b.x; this.toys[i].lastY = b.y })
    const look = (calm: boolean) => this.setLook(this.dark, calm), calm = () => !!this.o.calm
    this.pi = { get calm() { return calm() }, set calm(v) { if (v !== calm()) look(v) } }
  }
  get dark() { return !!this.o.dark }
  set dark(v: boolean) { if (v !== this.dark) this.setLook(v, !!this.o.calm) }
  get quiet() { return !this.busy && !this.bits.busy && this.state === 'play' && this.awake < 0.6 }
  /** One square, in the scene's own units: a board is always six across. */
  private get K() { return 6 / this.n }
  private at(x: number, y: number, z = 0): V3 { const k = this.K; return [(x - this.n / 2) * k, z * k, (y - this.n / 2) * k] }

  // ---------- the camera, made to look like the flat one, so taps, hints and words still work ----------
  private W2 = 0
  override frame(w: number, h: number) {
    if (this.W2 === w && this.Hh === h) return
    this.W2 = this.W = w; this.Hh = h
    const { lens } = this, n = this.n
    this.aim(w / h)
    const p = (x: number, y: number, z = 0) => { const s = lens.see(this.at(x, y, z)); return { x: s.x * w, y: s.y * h, f: s.s * h * this.K } }
    const cellAt = (px: number, py: number) => {
      const e = lens.eye, d = sub(lens.under(px / w, py / h, [0, 0, 0]), e), k = -e[1] / d[1], x = Math.floor((e[0] + d[0] * k) / this.K + n / 2), y = Math.floor((e[2] + d[2] * k) / this.K + n / 2)
      return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x
    }
    this.cam = { n, p, cellAt, cos: this.world === 'moon' ? 0.72 : 0.84, sin: 0.55 } as unknown as Cam
  }
  private aim(aspect: number) {
    const shake = this.clock.shake ** 2 * 0.14, T = this.clock.t * 60, x = sin(T * 1.7) * shake, z = cos(T * 2.3) * shake
    if (this.world === 'moon') this.lens.look([x, 0, -0.95 + z], 0, 0.88, 16.7, 0.5, aspect)
    else this.lens.look([x, 0, -0.5 + z], 0, 1.06, 16.9, 0.465, aspect)
  }
  override robotAt(px: number, py: number) {
    let best = -1, by = -9
    this.bots.forEach((b, i) => { const a = this.cam.p(b.x, b.y, 0), t = this.cam.p(b.x, b.y, WHO[i].top + 0.1); if (Math.abs(px - a.x) < a.f * 0.38 && py > t.y && py < a.y + a.f * 0.2 && b.y > by) { best = i; by = b.y } })
    return best
  }
  /** The middle of a square on the picture, in percent. */
  spot(cell: number) { const w = STAGE.w, h = STAGE.h; this.aim(w / h); const q = this.lens.see(this.at((cell % this.n) + 0.5, Math.floor(cell / this.n) + 0.5)); return { left: q.x * 100, top: q.y * 100 } }

  // ---------- what only the 3D one shows ----------
  override pick(i: number) { super.pick(i); if (this.toys[i] && !this.o.calm) this.toys[i].kv = -26 }
  override undo() { const ok = super.undo(); if (ok) this.tracks = this.tracks.filter(t => t.move <= this.hist.length); return ok }
  override update(dt: number) {
    super.update(dt)
    const calm = !!this.o.calm, d = Math.min(dt, 0.05)
    this.ears = near(this.ears, this.state === 'home' ? 1 : this.clock.shake > 0.1 ? 0.55 : 0, this.state === 'home' ? 9 : 5, d)
    this.bots.forEach((b, i) => {
      const t = this.toys[i], dx = b.x - t.lastX, dy = b.y - t.lastY, far = Math.hypot(dx, dy)
      // Tracks follow what it really drove over, and never join the two ends of a portal.
      if (far > 0.001 && far < 0.75 && b.moving && b.size > 0.9) {
        const last = this.tracks[this.tracks.length - 1], move = this.hist.length
        if (last && last.i === i && last.move === move && Math.hypot(last.x2 - t.lastX, last.y2 - t.lastY) < 0.01 && Math.abs((last.x2 - last.x1) * dy - (last.y2 - last.y1) * dx) < 1e-6) { last.x2 = b.x; last.y2 = b.y } else this.tracks.push({ x1: t.lastX, y1: t.lastY, x2: b.x, y2: b.y, i, move })
        if (this.tracks.length > 60) this.tracks.shift()
      }
      t.rolled += far < 0.75 ? dx + dy : 0; t.lastX = b.x; t.lastY = b.y
      if (calm) { t.head = 0; t.way = 0; t.key = 0; t.bob = 0; return }
      // The key winds back when it is picked, races while it drives, and ticks round while you think. Bop's stops when it dozes.
      const idle = b.mood === 'sleepy' ? 0 : 0.9 + i * 0.25, want = b.moving ? 19 : this.state === 'home' ? 9 : idle
      t.kv = near(t.kv, want, b.moving ? 20 : 4.5, d); t.key += t.kv * d
      const a = Math.atan2(b.lx, b.ly), to = Math.abs(b.ly) > Math.abs(b.lx) ? 0 : a
      if (b.moving || b.expr === 'strain') t.way = near(t.way, to, 30, d)
      t.head = near(t.head, clamp(b.look[0] / (Math.hypot(...b.look) || 1), -1, 1) * 0.45, 12, d)
      const push = clamp((dx || dy) / Math.max(d, 0.001) * 0.02, -0.5, 0.5)
      t.bv += (-(t.bob + push) * 260 - t.bv * 7) * d; t.bob = clamp(t.bob + t.bv * d, -0.7, 0.7)
    })
  }

  // ---------- painting ----------
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.frame(w, h); this.aim(w / h)
    if (this.world === 'moon') this.moon(P); else this.room(P)
    this.board(P); this.floorMarks(P); this.bots.forEach((_, i) => this.toy(P, i)); this.star3(P); this.loose(P)
    const W = c.canvas.width, H = c.canvas.height; P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
    c.save(); c.lineCap = c.lineJoin = 'round'
    // The spots again, faint, over everything: what stands in front never hides where a robot can go.
    this.marks(c, true); this.bits.draw(c, this.cam, 'ring'); this.bits.drawWords(c, { ...this.cam, p: (x: number, y: number, z = 0) => this.cam.p(x, y, z + 0.75) }, w, h); this.say3(c, w); c.restore()
  }
  private mood(): Mood {
    const m = LIGHT[this.world][this.dark ? 'night' : 'day'], lamps: { at: V3; colour: V3; reach: number }[] = [], { target } = this.o.board
    if (this.world === 'playroom' && this.dark) lamps.push({ at: [-3.1, 2.6, -3.9], colour: [2.5, 1.5, 0.72], reach: 10.5 }, { at: [3.4, 3.2, 3.2], colour: [0.5, 0.3, 0.34], reach: 8 })
    // The star is a little lamp of its own.
    if (target >= 0) { const p = this.starAt3(), k = this.dark || this.world === 'moon' ? 1 : 0.45; lamps.push({ at: [p[0], p[1] + 0.3, p[2] + 0.2], colour: [0.95 * k, 0.66 * k, 0.16 * k], reach: 1.7 * this.K }) }
    const z = this.bots[0]; lamps.push({ at: this.at(z.x, z.y + 0.1, 1 + z.z), colour: [0.3, 0.22, 0.08], reach: 1 * this.K })
    return { ...m, lamps }
  }
  /** What goes round the mat: the floor, big things at its far side, and a window the sun has to come through. */
  private room(P: Brush) {
    const T = this.o.calm ? 0 : this.clock.t, { dark } = this
    P.draw('boards', I, WHITE, { shine: 0.5 }); P.draw('matBase', I, WHITE, { shine: 0 }); P.draw('matRim', I, WHITE, { shine: 0.5 })
    for (const s of [-1, 1]) {
      const m = put(I, -0.35 + s * 0.78, -0.15, -4.85, 0, s * 0.1, 0, 0.94)
      P.draw('slipper', m, WHITE, { shine: 0 })
      // They prick up their ears when something crashes, and when Zip is home.
      const twitch = T % 5.3 < 0.25 && s > 0 ? sin((T % 5.3) * 50) * 0.08 : 0
      for (const q of [-1, 1]) P.draw('bunnyEar', put(m, q * 0.24, 0.74, 0.05, lerp(-1.15, -0.12, this.ears) + twitch, 0, -q * lerp(0.5, 0.18, this.ears)), WHITE, { shine: 0 })
      for (const q of [-1, 1]) { const e = put(m, q * 0.26, 0.6, 0.82, -0.5, q * 0.25); if (this.state === 'home') P.draw('smile', put(e, 0, -0.06, 0.05, 0, 0, PI, 0.085), INK, NOSH); else { P.draw('ball', put(e, 0, 0, 0, 0, 0, 0, 0.062, 0.08, 0.04), INK, { shine: 1, shadow: false }); P.draw('ball', put(e, -0.018, 0.03, 0.036, 0, 0, 0, 0.022), WHITE, FLAT) } }
    }
    P.draw('ringTower', put(I, 2.75, -0.15, -4.55), WHITE, { shine: 1 }); P.draw('beachBall', put(I, 4.15, -0.15, -3.5, 0.4, 0.6, 0.3), WHITE, { shine: 1 })
    for (const [x, z, a, col] of [[4.35, 1.4, 0.3, '#8cc7f2'], [4.5, 2.5, -0.2, '#ffc35a'], [4.55, -5.35, 0.25, '#a9d98a'], [5.35, -4.75, -0.3, '#f5a0b6'], [-4.5, 2.2, 0.5, '#8fd9b6']] as const) P.draw('block', put(I, x, -0.15, z, 0, a), col, { shine: 1 })
    const L = put(I, -3.25, -0.15, -4.35, 0, 0, 0, 1.05); P.draw('lampStem', L, WHITE, { shine: 1 })
    P.draw('lampCap', L, dark ? '#ff8a5c' : '#f2705f', dark ? { glow: 0.75, shadow: false, shine: 0.3 } : { shine: 1 })
    for (const [a, v] of [[0.2, 0.55], [1.25, 0.75], [-0.9, 0.7], [0.5, 1.15], [2.4, 0.6], [-2, 0.7]]) P.draw('lampSpot', put(L, sin(a) * 0.6 * cos(v), 0.86 + sin(v) * 0.53, cos(a) * 0.6 * cos(v), 0.9 * cos(a), a), dark ? '#fff1d0' : '#fff6e6', dark ? { glow: 0.9, shadow: false } : NOSH)
    for (const [x, z, a, k] of [[-4.1, -1.2, 1.2, 4], [-4.35, -0.5, 1.75, 0]] as const) P.draw('crayon', put(I, x, -0.15, z, 0, a, 0, 1.3), CRAYONS[k], { shine: 1 })
    // The window: never in the picture, but the sun comes through its panes.
    if (!dark) {
      const l = LIGHT.playroom.day.light, k = Math.hypot(...l), n = l.map(q => q / k) as unknown as V3, rl = Math.hypot(n[2], n[0]), r: V3 = [n[2] / rl, 0, -n[0] / rl], u: V3 = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]], o: V3 = [n[0] * 11, n[1] * 11, n[2] * 11]
      const M: Mat = new Float32Array([...r, 0, ...u, 0, ...n, 0, ...o, 1]), bar = (x: number, y: number, hx: number, hy: number) => { P.draw(box(1, 1, 1, 0.01), put(M, x, y, 0, 0, 0, 0, hx, hy, 0.03), WHITE) }
      bar(-6.1, 0, 1.9, 6); bar(6.1, 0, 1.9, 6); bar(0, 4.9, 4.2, 1.9); bar(0, -5.1, 4.2, 1.9); bar(-0.75, 0, 0.2, 3.2); bar(0, 0.25, 4.2, 0.2)
    }
  }
  private moon(P: Brush) {
    const T = this.o.calm ? 0 : this.clock.t, { dark } = this
    P.draw('moonGround', I, dark ? '#efe2e6' : WHITE, { shine: 0 }); P.draw('rockRing', I, WHITE, { shine: 0 })
    P.draw('earth', put(I, 2.5, -2.5, -11, 0.3, T * 0.05 + 1, 0.3, 1.9), WHITE, { shine: 0.5, glow: 0.35, shadow: false })
    for (let i = 0; i < 34; i++) { const a = (i * 0.618) % 1, b = (i * 0.377) % 1; P.draw('ball', put(I, (a - 0.5) * 17, -7.2 + b * 4.4, -14, 0, 0, 0, (0.02 + (i % 4) * 0.011) * (0.8 + 0.3 * sin(T * 2 + i * 2))), dark ? '#ffe9c8' : '#fff8ec', FLAT) }
    P.draw('lander', put(I, -3.1, -0.16, -4.75, 0, 0.35, 0, 1.15), WHITE, TIN); P.draw('flagT', put(I, -1.5, -0.1, -4.3, 0, 0.15 + sin(T * 1.1) * 0.08, 0, 1), WHITE, { shine: 1 })
    // Every move so far, pressed into the dust.
    const k = this.K
    for (const t of this.tracks) {
      const [ax, , az] = this.at(t.x1, t.y1), [bx, , bz] = this.at(t.x2, t.y2), long = Math.hypot(bx - ax, bz - az), many = Math.floor(long / (0.1 * k)), yaw = Math.atan2(bx - ax, bz - az), wide = t.i === 2 ? 0.1 : 0.22
      for (let j = 0; j < many; j++) { const u = (j + 0.5) / many; for (const s of [-1, 1]) { if (t.i === 2 && (j + (s > 0 ? 1 : 0)) % 2) continue; P.draw('track', put(put(I, lerp(ax, bx, u), 0.004, lerp(az, bz, u), 0, yaw, 0, k), s * wide, 0, 0, 0, 0, 0, t.i === 2 ? 1.3 : 1.5, 1, t.i === 2 ? 4 : 2), mix(rgb('#b39ea4'), rgb(COLORS[t.i][1]), 0.3), { shine: 0, shadow: false }) } }
    }
  }
  private board(P: Brush) {
    const { n, K: k } = this, b = this.o.board, moon = this.world === 'moon', T = this.o.calm ? 0 : this.clock.t, { dark } = this
    for (let i = 0; i < n * n; i++) {
      const [x, , z] = this.at((i % n) + 0.5, Math.floor(i / n) + 0.5), odd = (i % n + Math.floor(i / n)) % 2
      P.draw(moon ? 'dustTile' : 'quilt', put(I, x, 0, z, 0, 0, 0, k), moon ? (odd ? '#f4e9df' : '#d9c8c2') : odd ? '#fbf0da' : dark ? '#e0b184' : '#edc797', { shine: 0, shadow: false })
    }
    innerWalls(n, b.walls).forEach((w, j) => {
      const r = Math.floor(w.cell / n), c = w.cell % n, key = `${w.cell}${w.side}`, mine = this.walls.filter(q => q.key === key), dx = (mine[0].dx + mine[1].dx) * 0.7, dy = (mine[0].dy + mine[1].dy) * 0.7, side = w.side === 'r', [x, , z] = side ? this.at(c + 1 + dx, r + 0.5) : this.at(c + 0.5, r + 1 + dy), pick = (w.cell * 7 + j * 3) % 6
      if (moon) P.draw(`ridge${pick % 2}`, put(I, x, 0, z, 0, side ? PI / 2 : 0, 0, k * 1.03, k * 1.25, k * 1.1), pick % 2 ? '#c98f86' : '#b98596', { shine: 0 })
      else P.draw('crayon', put(I, x, 0, z, (dx + dy) * 2, (side ? PI / 2 : 0) + (pick % 2 ? PI : 0), 0, k * 1.0, k * 1.12, k * 1.12), CRAYONS[pick], { shine: 1 })
    })
    b.pieces.forEach((p, j) => {
      const f = this.fx[j]
      if (p.kind === 'portal') for (const [q, cell] of [[0, p.a], [1, p.b]] as const) {
        const [x, , z] = this.at((cell % n) + 0.5, Math.floor(cell / n) + 0.5), M = put(I, x, 0.004, z, 0, 0, 0, k * (1 + f.b * 0.14), k)
        if (moon) P.draw('portalRing', M, '#ffd9c2', { shine: 0.2 }); else P.draw('portalRing', M, WHITE, { shine: 1 })
        P.draw('portalHole', M, WHITE, { shine: 0, shadow: false }); P.draw('swirlT', put(M, 0, 0, 0, 0, -T * (1.6 + f.b * 6) + q * 2), WHITE, { shine: 0.3, glow: 0.5, shadow: false })
      } else {
        const [x, , z] = this.at((p.cell % n) + 0.5, Math.floor(p.cell / n) + 0.5), C = put(I, x, 0, z, 0, 0, 0, k)
        if (p.kind === 'pad') P.draw('goo', put(C, 0, 0, 0, 0, 0, 0, f.sx * (1 + sin(T * 2) * 0.012), 1, f.sy * (1 - sin(T * 2) * 0.012)), WHITE, { shine: 1 })
        else if (p.kind === 'bumper') {
          const B = put(C, 0, 0, 0, 0, p.slant === '/' ? PI / 4 : -PI / 4)
          for (const s of [-1, 1]) P.draw('bumpSpring', put(B, s * 0.3, 0, 0, 0, 0, 0, 1, 1 + Math.abs(f.a) * 0.4, 1), WHITE, TIN)
          P.draw('bumpRoll', put(B, 0, 0.02 + Math.abs(f.a) * 0.06, f.a * 0.16, f.a * 1.4, 0, f.a * 0.12, 1, 1, 1 - Math.abs(f.a) * 0.3), WHITE, { shine: 1 })
        } else {
          const D = DIRS[p.dir], [ex, , ez] = this.at((p.cell % n) + 0.5 + D.dc * 0.5, Math.floor(p.cell / n) + 0.5 + D.dr * 0.5), E = put(I, ex, 0, ez, 0, -p.dir * PI / 2, 0, k)
          P.draw('doorPosts', E, WHITE, { shine: 1 }); P.draw('doorFlap', put(E, f.b * sin(this.clock.t * 60) * 0.02, 0.3, 0, f.a * 1.25), WHITE, { shine: 1 })
          for (const s of [0.2, 0.78]) P.draw('chev', put(E, 0, 0.012, 0.5 - s + (s > 0.5 ? -0.06 : 0), 0, 0, 0, 1.3), '#7a62d6', { shine: 0.1, glow: 0.35, shadow: false })
        }
      }
    })
  }
  /** Trails, spots, the ring round the picked toy and the hints, lying on the floor. */
  private floorMarks(P: Brush) {
    const a = this.spots, k = this.K, b = this.o.board, beat = this.o.calm ? 0 : sin(this.clock.t * 5), col = COLORS[this.sel][0], lie = { shine: 0.1, glow: 0.55, shadow: false }
    if (this.state !== 'play' || a < 0.02) return
    for (const g of this.aids.glow) { const [x, , z] = this.at((g % this.n) + 0.5, Math.floor(g / this.n) + 0.5); P.draw('strip', put(I, x, 0.014, z, 0, 0, 0, k * 0.9), '#ffc83d', { ...lie, alpha: 0.7 * a }) }
    for (const s of this.reach) {
      const path = trace(this.n, b.walls, this.pos, this.sel, s.dir, b.pieces).path
      path.forEach((st, j) => { if (!j || st.event === 'warp-out') return; const p = this.at((path[j - 1].cell % this.n) + 0.5, Math.floor(path[j - 1].cell / this.n) + 0.5), q = this.at((st.cell % this.n) + 0.5, Math.floor(st.cell / this.n) + 0.5), dx = q[0] - p[0], dz = q[2] - p[2]; P.draw('strip', put(I, (p[0] + q[0]) / 2, 0.012, (p[2] + q[2]) / 2, 0, 0, 0, Math.abs(dx) || k * 0.12, 1, Math.abs(dz) || k * 0.12), col, { ...lie, alpha: 0.42 * a }) })
      const [x, , z] = this.at((s.to % this.n) + 0.5, Math.floor(s.to / this.n) + 0.5), m = put(I, x, 0.02, z, 0, 0, 0, k * (1 + beat * 0.06) * a)
      P.draw('disc', put(m, 0, 0, 0, 0, 0, 0, 0.195, 1, 0.195), WHITE, { ...lie, alpha: 0.55 }); P.draw('spotRing', m, col, { ...lie, glow: 0.8 })
    }
    const bt = this.bots[this.sel], [x, , z] = this.at(bt.x, bt.y); P.draw('pickRing', put(I, x, 0.014, z, 0, 0, 0, k * 0.96 * a), this.dark || this.world === 'moon' ? '#fff6e0' : '#4a3367', lie)
  }
  private starAt3(): V3 {
    const t = Math.max(0, this.o.board.target), z = this.bots[0], bob = this.o.calm ? 0 : sin(this.clock.t * 2.2) * 0.03
    return this.star.on === 0 && this.state === 'home' ? this.at(z.x, z.y, z.z + z.hop + WHO[0].top + 0.5) : this.at((t % this.n) + 0.5, Math.floor(t / this.n) + 0.5, 0.36 + bob)
  }
  private star3(P: Brush) {
    if (this.o.board.target < 0) return
    const [x, y, z] = this.starAt3(), won = this.state === 'home' && this.star.on === 0
    P.draw('starT', put(I, x, y, z, -0.5, this.o.calm ? 0 : sin(this.star.spin * (won ? 3 : 1)) * 0.7, 0, this.K * (won ? 1.25 : 1.1)), WHITE, { shine: 1, glow: 0.3 })
  }
  /** Dust, chips, stars and paper, as things in the room. */
  private loose(P: Brush) {
    for (const q of this.bits.flying) {
      const k = q.t / q.life, fade = k > 0.6 ? (1 - k) / 0.4 : 1, [x, y, z] = this.at(q.x, q.y, q.z + 0.02), s = this.K * q.r
      if (q.k === 'puff') P.draw('ball', put(I, x, y + s * 0.4, z, 0, 0, 0, s * (0.5 + k * 0.8) * fade), this.world === 'moon' ? '#e6d6cc' : '#fff8ec', { shine: 0, shadow: false })
      else if (q.k === 'star') P.draw('starT', put(I, x, y, z, -0.5, q.a, q.a, s * 4 * fade), q.col, { glow: 0.5, shadow: false })
      else if (q.k === 'paper') P.draw('strip', put(I, x, y, z, q.a, q.a * 0.7, 0, s, 1, s * 1.5), q.col, { glow: 0.2, shadow: false })
      else if (q.k === 'chip') P.draw('ball', put(I, x, y, z, 0, 0, 0, s * 0.6), this.world === 'moon' ? '#cdbcb6' : '#f0b02f', NOSH)
    }
  }
  private say3(c: CanvasRenderingContext2D, w: number) {
    const calm = !!this.o.calm, px = clamp((w / 358) * 13, 10, 16)
    this.bots.forEach((b, i) => {
      if (!b.say) return
      const t = b.say.t, q = this.cam.p(b.x, b.y, (WHO[i].top + 0.3) * b.size * b.sz + b.z + b.hop + (this.state === 'home' && i === 0 ? 0.55 : 0))
      bubble(c, q.x, Math.max(q.y, px * 2.6), b.say.text, px, calm ? 1 : Math.max(0.05, t < 0.5 ? 1 - Math.exp(-t * 11) * cos(t * 26) : 1), clamp((1.5 - t) / 0.25, 0, 1), this.dark, COLORS[i][1], w)
    })
  }

  // ---------- a toy ----------
  private toy(P: Brush, i: number) {
    const b = this.bots[i], t = this.toys[i], W = WHO[i], calm = !!this.o.calm, T = calm ? 0 : b.t
    if (b.size < 0.04) return
    const big = this.K * b.size * SIZE, breath = calm || b.moving ? 0 : sin(T * 2.2 + i * 2) * 0.014, [x, y, z] = this.at(b.x + b.lx * 0.3 * (1 - b.sx), b.y + b.ly * 0.3 * (1 - b.sy), b.z + b.hop)
    // Squashed along the way it goes, then leaned: back on its wheels, or rocked.
    const M = put(put(I, x, y + 0.006, z, 0, 0, 0, big * b.sx * (1 - breath * 0.5), big * b.sz * (1 + breath), big * b.sy), 0, 0, 0, -b.pitch, 0, -b.roll)
    const waddle = i === 2 && b.moving ? sin(t.rolled * 9) : 0, G = put(M, 0, 0, 0, 0, t.way), roll = t.rolled / 0.125 + (b.expr === 'strain' ? b.spin * 0.4 : 0)
    if (i === 0) { for (const s of [-1, 1]) { P.draw('wheel', put(G, s * 0.28, 0.125, -0.07, roll, 0, 0, s, 1, 1), WHITE, TIN); P.draw('wheelS', put(G, s * 0.19, 0.075, 0.19, roll * 1.7, 0, 0, s, 1, 1), WHITE, TIN) } }
    else if (i === 1) for (const s of [-1, 1]) { P.draw('tread', put(G, s * 0.25, 0, 0, 0, 0, 0, s, 1, 1), WHITE, TIN); for (let q = 0; q < 3; q++) { const u = (((t.rolled + q * 0.11) % 0.33) + 0.33) % 0.33 - 0.165; P.draw('pad3', put(G, s * 0.25, 0.174, u), WHITE, NOSH) } }
    else for (const s of [-1, 1]) { const lift = b.moving ? Math.max(0, waddle * s) : 0; P.draw('duckFoot', put(put(M, 0, 0, 0, 0, clamp(t.way, -0.9, 0.9)), s * 0.11, lift * 0.08, 0.02 + (b.moving ? waddle * s * 0.08 : 0), -lift * 0.5, s * 0.25), WHITE, TIN) }
    // The head leans back a little and turns to what it looks at, over wheels that point where it drives.
    const H = put(put(M, 0, W.y * 0.6, 0, -0.2, t.head + b.yaw, waddle * 0.12 + (b.mood === 'dizzy' && !calm ? sin(T * 9) * 0.07 : 0)), 0, -W.y * 0.6, 0)
    P.draw(W.body, H, WHITE, TIN)
    P.draw('windKey', put(H, 0, W.y + W.r[1] * 0.42, -W.r[2] * 0.8, -0.75, PI, t.key, 1.12), WHITE, TIN)
    this.hat(P, H, i, t, T); this.face3(P, H, i)
    if (b.arm > 0.02) { const s = b.armSide, A: V3 = [s * W.r[0] * 0.92, W.y - 0.06, 0.03], B: V3 = [s * (W.r[0] + 0.1 + 0.05 * b.arm), W.y - 0.05 + 0.34 * b.arm, 0.06]; P.draw('armT', between(H, A, B), WHITE, TIN); P.draw('mittT', put(H, ...B), COLORS[i][0], { shine: 1 }) }
    // On the moon everybody wears a glass helmet.
    if (this.world === 'moon') P.draw('ball', put(H, 0, W.y + 0.03, 0, 0, 0, 0, W.r[0] * 1.2, W.r[1] * 1.3, W.r[2] * 1.28), '#dff1ff', { alpha: 0.2, shine: 1, glow: 0.1, shadow: false })
  }
  private hat(P: Brush, H: Mat, i: number, t: Toy, T: number) {
    const top = WHO[i].top
    if (i === 0) { const A = put(H, 0, top + 0.01, -0.02, 0, 0, -t.bob * 0.5); P.draw('zipHat', A, WHITE, TIN); P.draw('bulb', put(A, 0, 0.17, 0), '#ffd24a', { glow: 0.55 + 0.35 * sin(T * 5), shine: 1 }) }
    else if (i === 1) P.draw('bopHat', put(H, 0.03, top + 0.02, -0.02, this.bots[1].mood === 'sleepy' ? 0.22 : 0, 0, -0.07 - t.bob * 0.12), WHITE, { shine: 1 })
    else { const A = put(H, 0, top - 0.015, 0, 0, 0, -t.bob * 0.9); P.draw('pipSpring', put(A, 0, 0, 0, 0, 0, 0, 1, 1 + t.bv * 0.02, 1), WHITE, TIN); P.draw('pipTuft', put(A, -t.bob * 0.06, 0.135 * (1 + t.bv * 0.02), 0, 0, 0, -t.bob * 0.5), WHITE, { shine: 1 }) }
  }
  /** A place on the front of a round box, facing straight out: `u` across and `v` up, in radians. */
  private on(H: Mat, i: number, u: number, v: number, lift = 0): Mat {
    const { r, e, y } = WHO[i], d = [sin(u) * cos(v), sin(v), cos(u) * cos(v)], k = 1 / d.reduce((s, q, j) => s + Math.abs(q / r[j]) ** e, 0) ** (1 / e), p = d.map(q => q * k), g = p.map((q, j) => Math.sign(q) * Math.abs(q / r[j]) ** (e - 1) / r[j]), l = Math.hypot(...g), n = g.map(q => q / l)
    return put(H, p[0] + n[0] * lift, y + p[1] + n[1] * lift, p[2] + n[2] * lift, -Math.asin(n[1]), Math.atan2(n[0], n[2]))
  }
  private face3(P: Brush, H: Mat, i: number) {
    const b = this.bots[i], W = WHO[i], mood: Face = b.mood, [gap, up, R, tall] = W.eye, len = Math.hypot(...b.look) || 1, lx = b.look[0] / len, ly = -b.look[1] / len
    const shut = mood === 'happy' || mood === 'ouch' || mood === 'strain' || mood === 'dizzy' || b.lid > 0.5, big = mood === 'wow' ? 1.18 : mood === 'scared' ? 1.12 : 1, rod = (m: Mat, x: number, y: number, a: number, l: number, th = 0.016) => P.draw('ball', put(m, x, y, 0.004, 0, 0, a, l, th, th), INK, NOSH)
    for (const s of [-1, 1]) {
      const E = this.on(H, i, s * gap, up, 0.002)
      if (mood === 'happy') P.draw('smile', put(E, 0, -R * 0.75, 0.006, 0, 0, PI, R * 1.05), INK, NOSH)
      else if (mood === 'ouch' || mood === 'strain') { rod(E, 0, R * 0.33, -s * 0.5, R * 0.85); rod(E, 0, -R * 0.33, s * 0.5, R * 0.85) }
      else if (mood === 'dizzy') { const q = modelOf('swirlT'); if (q) P.draw('swirlT', mul(put(E, 0, 0, 0.0, PI / 2, 0, 0, (R * 1.2) / q.half), put(I, 0, 0, 0, 0, this.clock.t * 7 * s)), INK, { shine: 0, glow: 0, shadow: false }) }
      else if (shut) P.draw('smile', put(E, 0, R * 0.55, 0.006, 0, 0, 0, R * 0.95), INK, NOSH)
      else {
        const sleepy = mood === 'sleepy' ? 0.5 : 1
        if (i === 0) {
          // Zip's are china plates with a big dark middle; the other two have buttons.
          P.draw('ball', put(E, 0, 0, 0, 0, 0, 0, R * big, R * tall * big * sleepy, R * 0.32), '#fffaf0', { shine: 1, shadow: false })
          const q = put(E, lx * R * 0.26, ly * R * 0.2, R * 0.16); P.draw('ball', put(q, 0, 0, 0, 0, 0, 0, R * 0.66, R * 0.74 * sleepy, R * 0.24), INK, { shine: 1, shadow: false })
          P.draw('ball', put(q, -R * 0.2, R * 0.28 * sleepy, R * 0.2, 0, 0, 0, R * 0.23, R * 0.23 * sleepy, R * 0.1), WHITE, FLAT); P.draw('ball', put(q, R * 0.24, -R * 0.24 * sleepy, R * 0.2, 0, 0, 0, R * 0.11), WHITE, FLAT)
        } else {
          const q = put(E, lx * R * 0.42, ly * R * 0.3, 0); P.draw('ball', put(q, 0, 0, 0, 0, 0, 0, R * big, R * tall * big * sleepy, R * 0.4), INK, { shine: 1, shadow: false })
          P.draw('ball', put(q, -R * 0.28, R * 0.45 * tall * sleepy, R * 0.34, 0, 0, 0, R * 0.34, R * 0.36 * sleepy, R * 0.14), WHITE, FLAT); P.draw('ball', put(q, R * 0.34, -R * 0.45 * sleepy, R * 0.32, 0, 0, 0, R * 0.16), WHITE, FLAT)
        }
        if (sleepy < 1) rod(E, 0, R * tall * 0.5, 0, R * 1.1, 0.014)
      }
      const B = this.on(H, i, s * gap, up + (R * tall * big) / W.r[1] + 0.16, 0.002)
      if (mood === 'cross' || mood === 'strain') rod(B, 0, -0.01, s * 0.42, 0.048, 0.013); else if (mood === 'scared') rod(B, 0, 0.005, -s * 0.45, 0.042, 0.012); else if (mood === 'wow') P.draw('smile', put(B, 0, -0.03, 0.004, 0, 0, PI, 0.05), INK, NOSH)
      P.draw('ball', put(this.on(H, i, s * W.cheek, up - 0.3, 0), 0, 0, 0, 0, 0, 0, 0.046, 0.03, 0.007), i === 0 ? '#ff5f78' : '#ff9ab5', { shine: 0, shadow: false, alpha: 0.55 + 0.45 * clamp(b.blush + (mood === 'happy' ? 0.5 : 0), 0, 1) })
    }
    const L = this.on(H, i, 0, W.mouth, 0.003), q = W.lip
    if (mood === 'happy') { P.draw('lid', put(L, 0, 0.012, 0, 0, 0, PI, q * 1.15, q * 1.15, q * 0.28), '#5a1f3a', NOSH); P.draw('ball', put(L, 0, -q * 0.62, q * 0.14, 0, 0, 0, q * 0.55, q * 0.32, q * 0.16), '#ff8fa3', NOSH) }
    else if (mood === 'wow') P.draw('ball', put(L, 0, -0.01, 0, 0, 0, 0, q * 0.6, q * 0.78, q * 0.24), '#5a1f3a', NOSH)
    else if (mood === 'ouch') { P.draw('ball', put(L, 0, -0.008, 0, 0, 0, 0, q * 0.85, q * 0.62, q * 0.24), '#5a1f3a', NOSH); P.draw('ball', put(L, 0, -q * 0.3, q * 0.14, 0, 0, 0, q * 0.5, q * 0.24, q * 0.16), '#ff8fa3', NOSH) }
    else if (mood === 'sleepy') P.draw('ball', put(L, 0, 0, 0, 0, 0, 0, q * 0.3, q * 0.34, q * 0.2), '#5a1f3a', NOSH)
    else if (mood === 'cross' || mood === 'scared' || mood === 'dizzy') P.draw('smile', put(L, 0, -q * 0.75, 0, 0, 0, PI, q * 0.72), INK, NOSH)
    else if (mood === 'strain') for (const s of [-1, 0, 1]) rod(L, s * q * 0.5, 0, s ? 0.5 * s : 0, q * 0.36, 0.013)
    else P.draw('smile', put(L, 0, q * 0.62, 0, 0, 0, 0, q * 0.85), INK, NOSH)
  }
}

/** Today's room, in the same frame, to compare. */
export class TodayShow extends RobotShow implements BuddyShow {
  readonly pi: { calm: boolean }
  constructor(o: Options) { super(o); const look = (v: boolean) => this.setLook(this.dark, v), calm = () => !!this.o.calm; this.pi = { get calm() { return calm() }, set calm(v) { if (v !== calm()) look(v) } } }
  get dark() { return !!this.o.dark }
  set dark(v: boolean) { if (v !== this.dark) this.setLook(v, !!this.o.calm) }
}
