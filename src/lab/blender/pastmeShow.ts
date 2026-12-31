import { castPainter } from '../../components/buddies/painter'
import { near, PiBody, type Pen } from '../../components/buddies/body'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { copyTo, I, Lens, mix, mul, put, rgb, spotOf, turnY, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { clamp, ease, lerp } from '../../components/show/clock'
import type { Room } from '../../lib/pastme'

/**
 * Past Me in the lab: one cast that walks a room, holds its doors and goes
 * backwards, and two worlds that paint it (models: pastme.py). The page hands
 * over the whole scene each time something changes, and nothing here decides
 * anything. A square is 1 wide and the room's middle is at 0.
 */
export type Act = 'play' | 'rewind' | 'final' | 'out' | 'cant'
export interface PastScene {
  room: Room; act: Act
  /** Where each self has been, one square a turn, up to now. The last self is you. */
  trails: readonly (readonly number[])[]
  open: readonly boolean[]; turn: number
  /** "Can't be done": what is coloured so far, and the doors that never open. */
  rounds?: readonly (readonly number[])[]; stuck?: readonly number[]
  /** A step that didn't work: into the edge or a wall (no door), or a shut door. A new id shows it again. */
  bump?: { id: number; dir: number; gate: number }
}
export const SELF = ['#5fe0b5', '#ffd45e', '#ff9f5a'], GATE = ['#ff86b4', '#5fc4ff', '#a98bff'], ROUND = ['#3fdca8', '#6fd3ff', '#ffc83d', '#ff8fb8']
const SIZE = 0.45, FOOT = 1.1, STEP_S = 0.17, sin = Math.sin, cos = Math.cos, WHITE = '#ffffff', FLAT: Finish = { shine: -1, glow: 1, shadow: false }
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0]
interface Self { body: PiBody; from: [number, number]; to: [number, number]; k: number; yaw: number; hop: number; nod: number }

export abstract class PastShow implements BuddyShow {
  dark = false; protected s: PastScene; protected lens = new Lens(); protected t = 0; protected still = 0
  protected cast: Self[] = []; protected doors: { y: number; v: number; shake: number; thud: number }[] = []; protected pads: number[] = []
  /** The turn as it is shown, sliding to the real one; how much of a rewind and of a win is showing; and how long this act has run. */
  protected clock = 0; protected back = 0; protected win = 0; protected since = 0
  readonly pi = new PiBody()
  private shown = 0; private bumpId = 0; private push = { dir: 0, t: 9 }
  constructor(s: PastScene) { this.s = s; this.seat(s); this.clock = s.turn }
  protected get n() { return this.s.room.n }
  protected x(c: number) { return (c % this.n) - (this.n - 1) / 2 }
  protected z(c: number) { return Math.floor(c / this.n) - (this.n - 1) / 2 }
  get resting() { return this.pi.calm && this.still > 0.6 }
  get quiet() { return this.still > 2.5 && this.s.act === 'play' }
  private spots(s: PastScene) {
    const at = s.trails.map(w => w[w.length - 1])
    // Selves on one square stand a little apart, so each can be seen.
    return at.map((c, i) => { const mates = at.flatMap((x, j) => (x === c ? [j] : [])), k = mates.indexOf(i) - (mates.length - 1) / 2; return [this.x(c) + k * 0.4, this.z(c) + (mates.length > 1 ? Math.abs(k) * 0.06 : 0)] as [number, number] })
  }
  private seat(s: PastScene) {
    this.cast = this.spots(s).map((p, i, all) => { const body = i === all.length - 1 ? this.pi : new PiBody(); body.led = true; body.room = 0; body.home = [p[0] / SIZE, 0, p[1] / SIZE]; return { body, from: p, to: p, k: 1, yaw: 0, hop: 0, nod: 9 } })
    this.doors = s.room.gates.map((_, i) => ({ y: s.open[i] ? 1 : 0, v: 0, shake: 9, thud: 9 })); this.pads = s.room.gates.map((_, i) => (s.open[i] ? 1 : 0))
  }
  play(s: PastScene) {
    const was = this.s; this.s = s; this.still = 0
    if (s.act !== was.act) { this.since = 0; this.shown = 0 }
    if (s.room !== was.room || s.trails.length !== this.cast.length) { this.seat(s); if (s.room !== was.room) this.clock = s.turn; this.feel(); return }
    const spots = this.spots(s), you = this.cast.length - 1
    this.cast.forEach((a, i) => {
      const p = spots[i]; if (p[0] === a.to[0] && p[1] === a.to[1]) return
      const now = this.where(a), dx = p[0] - a.to[0], dz = p[1] - a.to[1]; a.from = now; a.to = p; a.k = 0
      if (Math.hypot(dx, dz) > 0.6) { a.yaw = Math.atan2(dx, dz) + (s.act === 'rewind' ? Math.PI : 0); a.hop = 0.12 }
    })
    // Going through a door, the one who holds it for you says hello.
    const me = s.trails[you], here = me[me.length - 1], g = s.room.gates.findIndex(q => q.door === here)
    if (s.act !== 'rewind' && s.turn > was.turn && g >= 0) this.cast.forEach((a, i) => { if (i !== you && s.trails[i][s.trails[i].length - 1] === s.room.gates[g].pad) { a.nod = 0; a.body.set('hello') } })
    if (s.bump && s.bump.id !== this.bumpId) { this.bumpId = s.bump.id; this.push = { dir: s.bump.dir, t: 0 }; this.cast[you].yaw = Math.atan2(DX[s.bump.dir], DZ[s.bump.dir]); if (s.bump.gate >= 0) { this.doors[s.bump.gate].shake = 0; this.pi.set('oops') } }
    if (s.act !== was.act) this.feel()
  }
  private feel() { const { act } = this.s; for (const a of this.cast) a.body.set(act === 'out' ? 'party' : 'wait') }
  private where(a: Self): [number, number] { const e = ease(clamp(a.k, 0, 1)); return [lerp(a.from[0], a.to[0], e), lerp(a.from[1], a.to[1], e)] }
  update(dt: number) {
    const calm = this.pi.calm, h = Math.min(dt, 1 / 30), { act, open } = this.s, k = calm ? 999 : 1
    this.t += dt; this.still += dt; this.since += dt; this.push.t += dt
    this.clock = near(this.clock, this.s.turn, 14 * k, dt); this.back = near(this.back, act === 'rewind' ? 1 : 0, 7 * k, dt); this.win = near(this.win, act === 'out' ? 1 : 0, 5 * k, dt)
    this.doors.forEach((d, i) => {
      const to = open[i] ? 1 : 0, was = d.y; d.shake += dt; d.thud += dt
      if (calm) d.y = to; else { d.v += ((to - d.y) * 300 - d.v * 22) * h; d.y += d.v * h }
      if (!to && was > 0.06 && d.y <= 0.06) d.thud = 0
      this.pads[i] = near(this.pads[i], to, 20 * k, dt)
    })
    this.cast.forEach((a, i) => {
      const { body } = a, me = i === this.cast.length - 1; a.k = calm ? 1 : Math.min(1, a.k + dt / (act === 'rewind' ? 0.05 : STEP_S)); a.nod += dt
      const [x, z] = this.where(a), hop = a.k < 1 && act !== 'rewind' ? sin(a.k * Math.PI) * a.hop : 0, p = me && !calm && this.push.t < 0.22 ? sin((this.push.t / 0.22) * Math.PI) * 0.17 : 0
      body.calm = calm; body.home = [(x + DX[this.push.dir] * p) / SIZE, hop / SIZE, (z + DZ[this.push.dir] * p) / SIZE]
      // Left standing, it turns to look at you.
      const idle = a.k >= 1 && this.still > 0.7, face = act === 'out' || idle || body.feel === 'hello' ? 0 : a.yaw; body.yaw = Math.atan2(sin(face), cos(face)) * 0.86
      if (body.feel === 'hello' && a.nod > 0.8) body.set(act === 'out' ? 'party' : 'wait')
      if (body.feel === 'oops' && body.since > 0.7) body.set('wait')
      body.update(dt)
    })
    // Colour spreads a square at a time.
    this.shown += dt
  }

  // ---------- where things are on the picture ----------
  protected abstract camera(aspect: number): void
  /** The square under a finger, or null. */
  cellAt(x: number, y: number, aspect: number): number | null {
    this.camera(aspect); const { eye } = this.lens, p = this.lens.under(x, y, [0, 0, 0]), d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], t = -eye[1] / d[1]
    const c = Math.round(eye[0] + d[0] * t + (this.n - 1) / 2), r = Math.round(eye[2] + d[2] * t + (this.n - 1) / 2)
    return c < 0 || r < 0 || c >= this.n || r >= this.n ? null : r * this.n + c
  }
  /** Which of the four ways a swipe goes, as the room lies on the picture. */
  wayOf(dx: number, dy: number, aspect: number): number {
    this.camera(aspect); const o = this.lens.see([0, 0, 0]), v = [0, 1, 2, 3].map(d => { const q = this.lens.see([DX[d], 0, DZ[d]]), a = (q.x - o.x) * aspect, b = q.y - o.y; return (a * dx + b * dy) / Math.hypot(a, b) }); return v.indexOf(Math.max(...v))
  }

  // ---------- painting ----------
  /** How a past self is coloured, part by part. */
  protected readonly gloss: number = 1
  protected abstract dress(solid: string, i: number): V3 | null
  /** What a self carries, drawn from its coat. */
  protected abstract carry(P: Pen, coat: Mat, i: number, me: boolean): void
  protected people(P: Pen, lean: number) {
    this.cast.forEach((a, i) => {
      const me = i === this.cast.length - 1
      const pen: Pen = { draw: (s, m, c, f) => {
        const tint = me || this.s.act === 'out' ? null : this.dress(s, i)
        if (tint) { const q = typeof c === 'string' || c === undefined ? rgb(c ?? WHITE) : c; P.draw(s, m, [q[0] * tint[0], q[1] * tint[1], q[2] * tint[2]], { ...f, shine: f?.shine ?? this.gloss }) } else P.draw(s, m, c, f)
        if (s === 'coat') this.carry(P, m, i, me); else if (s === 'hood' && !me && this.s.act !== 'out') this.crest(P, m)
      } }
      a.body.bare = !me
      // They lean back a little, so you see their faces from up here.
      const [x, , z] = a.body.at, foot = put(I, x * SIZE, 0, z * SIZE, lean)
      // A body walks from its own middle, so the spot it's on is taken out again.
      a.body.draw(pen, put(put(foot, 0, FOOT * SIZE, 0, 0, 0, 0, SIZE), -x, 0, -z))
    })
  }
  /** What only an earlier self wears on its head. */
  protected crest(P: Pen, hood: Mat) { void P; void hood }
  protected tag(P: Pen, coat: Mat, i: number, z: number, y = -0.12) {
    const at = put(coat, 0, y, z, -0.1, 0, 0, 1.05); P.draw('tag', at, SELF[i], { shine: 0.3 }); P.draw(`tag${i + 1}`, at, WHITE, { shine: 0.1 })
  }
  /** Colour over the floor: everywhere anyone could stand. */
  protected flood(P: Pen, y: number) {
    const { rounds = [], act } = this.s; if (act !== 'cant') return
    rounds.forEach((cells, k) => cells.forEach((c, j) => { const q = this.pi.calm || k < rounds.length - 1 ? 1 : clamp((this.shown - j * 0.04) / 0.16, 0, 1); if (q > 0) P.draw('tilePaint', put(I, this.x(c), y, this.z(c), 0, 0, 0, q), ROUND[k % 4], { shine: 0.1, glow: 0.25, shadow: false }) }))
  }
  protected shakeOf(i: number) { const d = this.doors[i]; return this.pi.calm || d.shake > 0.3 ? 0 : sin(d.shake * 60) * 0.045 * (1 - d.shake / 0.3) }
  protected abstract mood(): Mood
  protected abstract solids(P: Pen): void
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.camera(w / h); this.solids(P); const W = c.canvas.width, H = c.canvas.height
    P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

/** A snowy garden at dusk. Your earlier selves are made of snow, and everybody leaves footprints. */
export class Footprints extends PastShow {
  private hands: V3[] = []
  protected camera(aspect: number) { const half = this.n / 2 + 0.35, t = Math.tan(0.2), far = Math.max(half / aspect * 1.04, half * 0.88) / t; this.lens.look([0, 0.1, 0.02], 0, 0.98, far, 0.4, aspect) }
  protected mood(): Mood {
    const { win, back } = this, night = this.dark ? 1 : 0, half = this.n / 2, e = this.s.room.exit
    const lamps = [{ at: [this.x(e), 0.35, this.z(e) + 0.25] as V3, colour: times([1.5, 0.85, 0.35], 0.8 + win * 0.7), reach: 1.5 + win * 1.5 }, ...this.hands.map((at, i) => ({ at, colour: times(mix([1.4, 0.8, 0.36], rgb(SELF[i]), 0.3), i === this.hands.length - 1 ? 1.25 : 0.8), reach: 1.9 }))]
    return { sun: mix(mix([0.74, 0.4, 0.42], [0.26, 0.28, 0.6], night), [0.6, 0.7, 1.05], back * 0.7), sky: mix(mix([0.31, 0.28, 0.54], [0.18, 0.17, 0.4], night), [0.32, 0.4, 0.8], back * 0.5), floor: mix([0.36, 0.28, 0.46], [0.18, 0.15, 0.34], night), top: rgb('#a48fd0'), low: rgb(night ? '#4c437f' : '#c99ac0'), light: [-0.75, 0.62, -0.35 - half * 0.02], lamps: lamps.slice(0, 4) }
  }
  /** Snow, whatever it was before: each part is turned white by what it lacks. */
  protected dress(s: string): V3 | null {
    if (s === 'head' || s === 'palm') return [0.98, 1.3, 1.22]
    if (s === 'hood' || s === 'ear') return [1.18, 1.22, 1.0]
    if (s === 'cape') return [1.7, 1.9, 1.15]
    if (s === 'blush') return [0.86, 1.2, 1.3]
    return null
  }
  protected carry(P: Pen, coat: Mat, i: number, me: boolean) {
    this.tag(P, coat, i, 0.36)
    const at = spotOf(coat, 0.5, -0.02, 0.32); this.hands[i] = [at[0], at[1] + 0.05, at[2] + 0.05]
    const m = put(I, at[0], at[1] - 0.12, at[2], 0, 0, this.pi.calm ? 0 : sin(this.t * 3 + i) * 0.1, 0.8); P.draw('lantern', m, WHITE); P.draw('flame', put(m, 0, 0.12, 0), mix(rgb('#fff0c0'), rgb(SELF[i]), me ? 0.25 : 0.45), FLAT)
  }
  protected solids(P: Pen) {
    const { room, trails, stuck = [], open } = this.s, half = room.n / 2, calm = this.pi.calm, T = calm ? 0 : this.t
    P.draw('snowField', I, WHITE, { shine: 0.06 })
    const wall = new Set(room.walls)
    for (let c = 0; c < room.n ** 2; c++) { const odd = ((c % room.n) + Math.floor(c / room.n)) % 2; P.draw('snowTile', put(I, this.x(c), -0.07, this.z(c)), odd ? '#dcd4f6' : '#f6f2ff', { shine: 0.06 }); if (wall.has(c)) { const k = (c * 7 + room.start) % 5, kind = k < 2 ? 'pine' : k < 4 ? 'bush' : 'logs'; P.draw(kind, put(I, this.x(c), 0, this.z(c), 0, kind === 'logs' ? 0 : c * 1.7), WHITE, { shine: 0.2 }) } }
    // The garden's edge: taller trees at the back and sides, only low bushes in front.
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + 0.1, q = half + 0.95 + ((i * 37) % 10) / 16, x = clamp(cos(a) * 1.45, -1, 1) * q, z = clamp(sin(a) * 1.45, -1, 1) * q, front = z > half * 0.8; P.draw(front ? 'bush' : i % 3 ? 'pine' : 'bush', put(I, x, -0.1, z, 0, i * 2.1, 0, front ? 0.8 : 1.1 + ((i * 13) % 5) * 0.09), WHITE, { shine: 0.2 }) }
    this.flood(P, 0.012)
    // Where everybody has walked: a left foot and a right foot for each step, the freshest darkest.
    trails.forEach((w, i) => { for (let k = 1; k < w.length; k++) { const a = w[k - 1], b = w[k]; if (a === b) continue; const dx = this.x(b) - this.x(a), dz = this.z(b) - this.z(a), yaw = Math.atan2(dx, dz), side = (i - (trails.length - 1) / 2) * 0.17
      for (let f = 0; f < 3; f++) { const u = 0.2 + f * 0.3, s = (f + k) % 2 ? 0.075 : -0.075; P.draw('print', put(I, this.x(a) + dx * u + cos(yaw) * (s + side), 0.004, this.z(a) + dz * u - sin(yaw) * (s + side), 0, yaw, 0, 0.72), mix(rgb('#6a5cb0'), rgb(SELF[i]), 0.3), { shine: 0, shadow: false }) } } })
    room.gates.forEach((g, i) => {
      const hot = stuck.includes(i), c = GATE[i], x = this.x(g.pad), z = this.z(g.pad), down = this.pads[i]
      P.draw('stone', put(I, x, -0.02 - down * 0.055, z), mix(rgb(c), rgb(WHITE), down * 0.25), { shine: 0.25, glow: down * 0.45 }); P.draw('mark' + i, put(I, x, 0.095 - down * 0.055, z), WHITE, { glow: 0.55, shadow: false })
      if (hot) P.draw('ringUp', put(I, x, 0.03, z), '#ff5a5a', { glow: 0.8, shadow: false })
      const d = this.doors[i], dx = this.x(g.door) + this.shakeOf(i), dz = this.z(g.door), sunk = -0.64 * d.y
      // An open door is a patch of coloured ice in the floor.
      P.draw('tilePaint', put(I, this.x(g.door), 0.006, dz, 0, 0, 0, 0.97), mix(rgb(c), rgb(WHITE), 0.35), { shine: 0.9, shadow: false })
      if (d.y < 0.97) { P.draw('iceDoor', put(I, dx, sunk, dz, 0, 0, 0, 1, 0.74 + (d.thud < 0.2 && !calm ? -sin((d.thud / 0.2) * Math.PI) * 0.12 : 0), 1), mix(rgb(c), rgb(WHITE), 0.12), { shine: 0.95, glow: 0.08 }); P.draw('mark' + i, put(I, dx, 0.495 + sunk, dz, 0, 0, 0, 1.15), WHITE, { glow: 0.5, shadow: false }) } else P.draw('mark' + i, put(I, dx, 0.03, dz, 0, 0, 0, 1), WHITE, { glow: 0.3, alpha: 0.6, shadow: false })
      if (hot) P.draw('ringUp', put(I, dx, 0.52, dz), '#ff5a5a', { glow: 0.8, shadow: false })
      // Little lights run from a held pad to its door.
      if (open[i] && this.s.act !== 'cant') this.wire(P, g.pad, g.door, c)
    })
    const ex = this.x(room.exit), ez = this.z(room.exit); P.draw('snowArch', put(I, ex, 0, ez - 0.16), WHITE, { shine: 0.06 }); P.draw('doorGlow', put(I, ex, 0.02, ez - 0.42), mix(rgb('#ffbf5e'), rgb('#fff3c4'), 0.5 + 0.5 * sin(T * 2)), FLAT)
    if (this.s.act !== 'cant') this.people(P, -0.42)
    // Snow falls. When time runs backwards, it goes back up.
    if (!calm) { this.fall += (1 - this.back * 9) * 0.0035; for (let i = 0; i < 46; i++) { const f = (((i * 0.618 + this.fall * (1 + (i % 3) * 0.3)) % 1) + 1) % 1; P.draw('bead', put(I, (((i * 0.377) % 1) * 2 - 1) * (half + 1) + sin(T + i) * 0.12, (1 - f) * 3.4, (((i * 0.731) % 1) * 2 - 1) * (half + 0.8), 0, 0, 0, 0.022 + (i % 4) * 0.006), WHITE, FLAT) } }
  }
  private fall = 0
  private wire(P: Pen, a: number, b: number, c: string) { const ax = this.x(a), az = this.z(a), bx = this.x(b), bz = this.z(b), long = Math.hypot(bx - ax, bz - az), many = Math.max(3, Math.round(long * 4)); for (let i = 0; i < many; i++) { const f = (i + (this.pi.calm ? 0.5 : (this.t * 2.2) % 1)) / many; P.draw('bead', put(I, lerp(ax, bx, f), 0.1 + sin(f * Math.PI) * 0.28, lerp(az, bz, f), 0, 0, 0, 0.034), mix(rgb(c), rgb(WHITE), 0.3), FLAT) } }
}

/** The top of a giant clock. Your earlier selves are wind-up toys, and one hand counts the turns. */
export class Clockwork extends PastShow {
  private readonly tilt = 0.3
  protected camera(aspect: number) { const half = this.n / 2 * 1.26 + 0.3, t = Math.tan(0.19), far = Math.max(half / aspect, half * 0.86) / t; this.lens.look([0.02, 0.05, 0.22], this.tilt, 0.94, far, 0.38, aspect) }
  /** The dial fits round the room, whatever its size. */
  private get k() { return (this.n / 2) * Math.SQRT2 / 3.95 }
  protected mood(): Mood {
    const night = this.dark ? 1 : 0, { win, back } = this, e = this.s.room.exit
    return { sun: mix(mix([1.5, 0.98, 0.5], [0.5, 0.5, 0.72], night), [1.0, 0.7, 0.9], back * 0.5), sky: mix([0.36, 0.44, 0.5], [0.24, 0.27, 0.42], night), floor: mix([0.4, 0.26, 0.17], [0.3, 0.2, 0.16], night), top: rgb(night ? '#0f2f38' : '#1b5058'), low: rgb(night ? '#0b2229' : '#123e45'), light: [-1.25, 0.62, 0.35],
      lamps: [{ at: [this.x(e), 0.5, this.z(e) + 0.4], colour: times([1.5, 0.8, 0.3], 0.6 + win * 0.8), reach: 1.3 + win * 2 }, { at: [0.5, 4, 4.5], colour: times([1, 0.86, 0.7], 0.45 + night * 0.35), reach: 9 }] }
  }
  /** A key that turns as it walks, and winds up again on the way back. */
  protected crest(P: Pen, hood: Mat) { P.draw('windKey', mul(put(hood, 0, 0.5, -0.08, 1.35, 0, 0, 1.5), turnZ(this.clock * 1.6)), WHITE, { shine: 2 }) }
  /** Brass and tin, all over. */
  protected dress(s: string): V3 | null {
    if (s === 'head' || s === 'palm') return [0.95, 0.98, 0.62]
    if (s === 'hood' || s === 'ear') return [1.08, 0.98, 0.4]
    if (s === 'coat') return [0.8, 0.5, 0.3]
    if (s === 'cape' || s === 'cuff' || s === 'foot') return [1.15, 0.7, 0.25]
    if (s === 'arm' || s === 'orb') return null
    return null
  }
  protected carry(P: Pen, coat: Mat, i: number, me: boolean) {
    void me; this.tag(P, coat, i, 0.36)
  }
  protected solids(P: Pen) {
    const { room, stuck = [], open, act } = this.s, calm = this.pi.calm, k = this.k, spin = this.clock * 0.5236, T = calm ? 0 : this.t
    const D = put(I, 0, -0.32, 0, 0, 0, 0, k, 1, k); P.draw('dial', D, WHITE, { shine: 0.35 }); P.draw('dialRim', D, WHITE, { shine: 2 })
    // The hand ticks on a turn at a time: it swings a little past and settles.
    const tick = calm || act === 'rewind' ? 0 : Math.exp(-this.still * 9) * sin(this.still * 38) * 0.06
    P.draw('hand', mul(put(I, 0, -0.24, 0, 0, 0, 0, k * 1.04, 1, k * 1.04), turnY(-spin - tick)), WHITE, { shine: 0.6 })
    ;[[-1, -1, 1.1, 1, '#e8a94a'], [1, -1, 1.5, -0.73, '#d9824e'], [-1, 1, 1.45, -0.75, '#d9824e'], [1, 1, 1.05, 1.04, '#e8a94a']].forEach(([sx, sz, s, r, c]) => { const e = k * 5.2 + (s as number) * 0.75; P.draw('bigGear', put(I, (sx as number) * e * 0.86, -0.62, (sz as number) * e * 0.86, 0, spin * (r as number), 0, s as number), c as string, { shine: 2 }) })
    // The room is a tray of enamel, standing on the dial.
    P.draw('enamel', put(I, 0, -0.17, 0, 0, 0, 0, room.n * 1.09, 1.6, room.n * 1.09), '#f0b84a', { shine: 1.8 })
    const wall = new Set(room.walls)
    for (let c = 0; c < room.n ** 2; c++) {
      const odd = ((c % room.n) + Math.floor(c / room.n)) % 2, x = this.x(c), z = this.z(c); P.draw('enamel', put(I, x, -0.05, z), odd ? '#2f8c8c' : '#f7e6c0', { shine: 0.55 })
      if (wall.has(c)) { const way = odd ? 1 : -1; for (const i of [0, 1, 2]) P.draw(`cog${i}`, put(I, x, 0, z, 0, spin * [0.5, -0.8, 1.2][i] * way + c), WHITE, { shine: 2 }); P.draw('axle', put(I, x, 0, z), WHITE, { shine: 0.7 }) }
    }
    this.flood(P, 0.012)
    room.gates.forEach((g, i) => {
      const hot = stuck.includes(i), c = GATE[i], x = this.x(g.pad), z = this.z(g.pad), down = this.pads[i]
      P.draw('buttonRim', put(I, x, 0.03, z), WHITE, { shine: 2 }); P.draw('button', put(I, x, 0.03 - down * 0.07, z), c, { shine: 0.6, glow: down * 0.4 }); P.draw('mark' + i, put(I, x, 0.16 - down * 0.07, z), '#fff8e6', { glow: 0.4, shadow: false })
      if (hot) P.draw('ringUp', put(I, x, 0.09, z), '#ff4a4a', { glow: 0.8, shadow: false })
      const d = this.doors[i], dx = this.x(g.door) + this.shakeOf(i), dz = this.z(g.door), sunk = -0.6 * d.y
      P.draw('tilePaint', put(I, this.x(g.door), 0.004, dz, 0, 0, 0, 0.94), mix(rgb(c), rgb('#123e45'), 0.45), { shine: 0.5, shadow: false })
      if (d.y < 0.97) { const m = put(I, dx, sunk, dz, 0, 0, 0, 1, 0.78 + (d.thud < 0.2 && !calm ? -sin((d.thud / 0.2) * Math.PI) * 0.1 : 0), 1); P.draw('shutter', m, c, { shine: 0.55 }); P.draw('shutterRim', m, WHITE, { shine: 2 }); P.draw('mark' + i, put(I, dx, 0.475 + sunk, dz, 0, 0, 0, 1.15), '#fff8e6', { glow: 0.4, shadow: false }) } else P.draw('mark' + i, put(I, dx, 0.03, dz), '#fff8e6', { glow: 0.2, alpha: 0.7, shadow: false })
      if (hot) P.draw('ringUp', put(I, dx, 0.51, dz), '#ff4a4a', { glow: 0.8, shadow: false })
      if (open[i] && act !== 'cant') { const ax = x, az = z, bx = this.x(g.door), bz = dz, many = Math.max(3, Math.round(Math.hypot(bx - ax, bz - az) * 4)); for (let q = 0; q < many; q++) { const f = (q + (calm ? 0.5 : (T * 2.2) % 1)) / many; P.draw('bead', put(I, lerp(ax, bx, f), 0.1 + sin(f * Math.PI) * 0.28, lerp(az, bz, f), 0, 0, 0, 0.034), mix(rgb(c), rgb(WHITE), 0.35), FLAT) } }
    })
    const ex = this.x(room.exit), ez = this.z(room.exit), pop = this.win; P.draw('cuckoo', put(I, ex, 0, ez - 0.14, 0, 0, 0, 1, 1 + sin(pop * Math.PI) * 0.1, 1), WHITE, { shine: 0.4 }); P.draw('doorGlow', put(I, ex, 0.02, ez - 0.285, 0, 0, 0, 0.92), mix(rgb('#ffb84a'), rgb('#fff0b8'), 0.5 + 0.5 * sin(T * 2)), FLAT)
    if (act !== 'cant') this.people(P, -0.4)
  }
}
const turnZ = (a: number): Mat => { const s = sin(a), c = cos(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }
