import { ball, drawSweet, line, type Ctx, type Mood } from '../components/chaserArt'
import { seeded } from '../lib/rng'
import { atGoal, checks, DIRS, distance, far, faceAt, isFree, mul, roll, SIDE, starsFor, STEP, top, TURN, type Board, type Dir, type Mat, type Pos } from '../lib/roll'
import { drawDie, ears, FRAME, mix, pips, shadow, SKINS, type Eyes, type Kind, type Mouth, type Pose, type Skin } from './roll-art'
import { Bits, box, Cam, clamp, Clock, ease, lay, lerp, on, out, partTurn, poly, slab, spinZ, type Coat, type Vec } from './roll-kit'

/**
 * Roll on a canvas: three trays and three dice over one engine. The dice are
 * in roll-art.ts: one a friend pushes about, one that is a pet, one plain.
 *
 * - Toy: a low open tray, the clearest view of the board.
 * - Tilt: you hold the tray. Drag and it leans, the die teeters on its edge
 *   under your finger, and loose beads run to the low side.
 * - Mirror: a deep box, a big heavy die, and a mirror on the back wall that
 *   shows the face pointing away from you.
 *
 * The rules (src/lib/roll.ts) decide every roll first; this only stages it, so
 * the state is always right already and undo or a second roll never meets a
 * half-finished one.
 */
export type Look = 'toy' | 'tilt' | 'mirror'
export type Tell =
  | { k: 'toss' } | { k: 'thud' } | { k: 'lean' } | { k: 'drop' } | { k: 'roll'; heavy: boolean } | { k: 'land'; heavy: boolean } | { k: 'blocked' }
  | { k: 'tick'; now: number } | { k: 'misfit' } | { k: 'leap' } | { k: 'home'; stars: number } | { k: 'nope' } | { k: 'chess' } | { k: 'turn'; nth: number } | { k: 'proved' }
  | { k: 'undo' } | { k: 'yawn' } | { k: 'shuffle' } | { k: 'bead' }

export interface Options {
  board: Board; look: Look; kind: Kind; skin: number
  /** Skip the entrance. */
  quick?: boolean
  calm?: boolean; dark?: boolean
  tell?: (e: Tell) => void
  /** How many stars this finish is worth, so the ending can be as big as the roll was good. */
  stars?: (rolls: number) => number
  make?: (w: number, h: number) => HTMLCanvasElement
}

interface Style {
  tilt: number; high: number; h: number; time: number; weight: number; rim: number; back: number; /** How high the near rim is: low, so it never hides the first row. */ near: number
  sky: [string, string]; night: [string, string]; tray: Coat; under: string; tiles: [string, string]; lip: string; wall: Coat; gap: number
}
const LOOKS: Record<Look, Style> = {
  toy: {
    tilt: 0.76, high: 0.86, h: 0.4, time: 0.27, weight: 0.8, rim: 0.2, back: 0.2, near: 0.05, gap: 0.03,
    sky: ['#ffe9c7', '#ffc9b0'], night: ['#4a2b46', '#2b1730'],
    tray: { top: '#ffb35c', front: '#d97a2b', side: '#e8903d' }, under: '#a85518', tiles: ['#dff5c8', '#c4eaa8'], lip: '#8fc46a', wall: { top: '#ffd98a', front: '#e0a040', side: '#eeb75c' },
  },
  tilt: {
    tilt: 0.7, high: 0.92, h: 0.4, time: 0.27, weight: 1, rim: 0.32, back: 0.32, near: 0.08, gap: 0.015,
    sky: ['#d9f6ee', '#a8e6da'], night: ['#1f4a45', '#12302f'],
    tray: { top: '#fff8ee', front: '#d9c3a8', side: '#eadbc6' }, under: '#a88f74', tiles: ['#ffe3ea', '#ffd0dc'], lip: '#e6a0b4', wall: { top: '#ffffff', front: '#dccbb8', side: '#ece0d2' },
  },
  mirror: {
    tilt: 0.86, high: 1.02, h: 0.43, time: 0.36, weight: 1.6, rim: 0.42, back: 1.62, near: 0.05, gap: 0.02,
    sky: ['#ffd9c2', '#f3a98f'], night: ['#51283a', '#2d1524'],
    tray: { top: '#c9586a', front: '#8c2f48', side: '#a83e56' }, under: '#5c1a30', tiles: ['#fff1d6', '#f7dcb0'], lip: '#cfa468', wall: { top: '#e8b98a', front: '#b5794a', side: '#cc9464' },
  },
}
const RIM = 0.24, BEADS = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b']
export const showHeight = (look: Look, w: number) => Math.round(w * LOOKS[look].high)

/** Small things it does while you think. They never move the die for real, so a roll can start in the middle of one. */
type Fidget = { k: 'glance' | 'wave' | 'shuffle' | 'yawn' | 'peek' | 'hop'; t: number; dur: number; x: number; y: number; d: Dir; told?: boolean }
interface Bead { x: number; y: number; vx: number; vy: number; col: string }

export class RollShow {
  o: Options
  pos: Pos
  hist: Pos[] = []
  state: 'play' | 'home' | 'cant' = 'play'
  /** The floor is coloured like a chessboard. */
  chess = false
  readonly clock = new Clock()
  readonly cam: Cam
  readonly bits: Bits
  private s: Style
  /** The mirror's wall grows with the board, so the mirror stays as big on the screen. */
  private big: number
  private dice = seeded(7)
  private queue: Dir[] = []
  // The die as it is drawn: the square it tips from, how it lies there, and how far over which edge it is.
  private at: Pos
  private d: Dir = 'E'
  private deg = 0
  private degV = 0
  private z = 0
  private yaw = 0
  private air: Mat | null = null
  private sq = 0
  private sqv = 0
  private hide = false
  private sunk = 0
  // Where a press or a drag wants it to lean.
  private want: Dir | null = null
  private wantDeg = 0
  private held = false
  private tiles: { h: number; v: number; z: number; flip: number }[]
  private blocks: Record<number, { x: number; v: number; z: number }> = {}
  private beads: Bead[] = []
  private mood: Eyes | null = null
  private say: Mouth | null = null
  private lookX = 0
  /** The one who pushes: where it stands, and the hop it is in the middle of. */
  private pal = { x: 0, y: 0, z: 0, key: '', k: 1, from: { x: 0, y: 0, z: 0 }, high: 0, dur: 0.16, still: 0 }
  private mouthOn: number
  private mouthK = 1
  private feet = 0
  private blink = 1.6
  private wave = -1
  private quiet = 0
  private fid: Fidget | null = null
  private warm = 0
  private glow = 0
  private sag = { x: 0, y: 0, vx: 0, vy: 0 }
  private glass: number
  private W = 1
  private H = 1

  constructor(o: Options) {
    this.o = o; const b = o.board, n = b.n, s = (this.s = { ...LOOKS[o.look] }); this.big = n / 4; if (o.look === 'mirror') s.back *= this.big
    this.pos = this.at = b.start; this.cam = new Cam(n, s.tilt, o.look === 'mirror' ? 2 : 2.4); this.bits = new Bits(this.dice)
    this.tiles = Array.from({ length: n * n }, () => ({ h: 0, v: 0, z: 0, flip: 0 }))
    for (const w of b.walls) this.blocks[w] = { x: 0, v: 0, z: 0 }
    this.mouthOn = this.front(b.start.R); this.glass = this.beside(); this.warm = this.match(b.start)
    if (o.look === 'tilt') for (let i = 0; i < 6; i++) { let x = 0, y = 0; do { x = 0.3 + this.dice() * (n - 0.6); y = 0.3 + this.dice() * (n - 0.6) } while (!isFree(b, Math.floor(x), Math.floor(y)) || Math.hypot(x - b.start.x - 0.5, y - b.start.y - 0.5) < 0.85); this.beads.push({ x, y, vx: 0, vy: 0, col: BEADS[i] }) }
    this.setLook(!!o.dark, !!o.calm)
    if (!o.quick && !o.calm) this.intro()
  }

  // ---------- small helpers ----------

  get busy() { return this.clock.busy || this.queue.length > 0 }
  get n() { return this.o.board.n }
  private get calm() { return !!this.o.calm }
  private tell(e: Tell) { this.o.tell?.(e) }
  /** The face towards you, which wears the mouth. */
  private front(R: Mat) { return faceAt(R, SIDE.S) }
  private match(p: Pos) { const c = checks(p, this.o.board.goal); return +c.square + +c.top + +c.far }
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.back = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm }

  /** Something heavy lands: the floor dips, the dip rolls outwards, blocks rattle and beads jump away. */
  private land(x: number, y: number, w: number) {
    if (this.calm) return
    const c = clamp(Math.floor(x), 0, this.n - 1), r = clamp(Math.floor(y), 0, this.n - 1)
    this.tiles[r * this.n + c].v -= 11 * w
    for (const [i, b] of Object.entries(this.blocks)) { const d = Math.hypot((+i % this.n) + 0.5 - x, Math.floor(+i / this.n) + 0.5 - y); if (d < 2.2) b.v += (this.dice() - 0.5) * 3 * w * (2.2 - d) }
    for (const b of this.beads) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1; if (d < 1.8) { b.vx += (dx / d) * (1.8 - d) * 2.4 * w; b.vy += (dy / d) * (1.8 - d) * 2.4 * w } }
    this.clock.jolt(0.3 * w); this.bits.ring(x, y, 0.03, 0.5 + 0.2 * w, '#ffffff', 0.3)
    this.bits.spray('puff', Math.round(4 + 4 * w), x, y, 0.04, 0.9 * w, ['#ffffff'], 0.08, 0.42, 0.42)
  }

  // ---------- what the player does ----------

  /** A press beside the die: it leans that way and looks. Null lets go. */
  lean(d: Dir | null) { if (this.state !== 'play') return; if (d && d !== this.want) { this.tell({ k: 'lean' }); this.fid = null; this.quiet = 0 } this.want = d; this.wantDeg = d ? 11 : 0; this.held = false }
  /** Tilt: the finger has pulled this far (0 to 1) towards `d`. */
  pull(d: Dir, k: number) { if (this.state !== 'play' || this.clock.busy) return; this.fid = null; this.quiet = 0; this.want = d; this.held = true; this.wantDeg = (roll(this.o.board, this.pos, d) ? 46 : 15) * out(clamp(k, 0, 1)) }

  go(d: Dir) {
    if (this.state !== 'play') return
    this.want = null; this.held = false; this.wantDeg = 0
    if (this.clock.busy) { if (this.queue.length < 2) this.queue.push(d); this.clock.hurry = true; return }
    this.play(d)
  }

  undo() {
    if (this.state !== 'play' || !this.hist.length) return false
    // Whatever was still playing is dropped: the rolls already counted, so go back from where it truly is.
    const was = this.pos, p = this.hist.pop()!, d = DIRS.find(k => p.x + STEP[k][0] === was.x && p.y + STEP[k][1] === was.y)!
    this.still(); this.pos = p; this.state = 'play'; this.at = p; this.warm = this.match(p)
    this.tell({ k: 'undo' })
    if (this.calm) return true
    this.d = d; this.deg = 90
    this.clock.act(0, 0.17, k => { this.deg = 90 * (1 - ease(k)); this.mouthOn = this.front(k < 0.5 ? was.R : p.R); this.mouthK = Math.abs(1 - 2 * k) })
    this.clock.at(0.17, () => { this.deg = 0; this.sqv = -3; this.mouthK = 1 })
    return true
  }

  /** "Can't be done" was wrong: it shakes its head. */
  nope() {
    if (this.state !== 'play') return
    this.tell({ k: 'nope' })
    if (this.calm) return
    this.clock.act(0, 0.6, k => { this.yaw = Math.sin(k * Math.PI * 5) * 0.28 * (1 - k); this.say = 'flat'; this.fid = null })
    this.clock.at(0.6, () => { this.yaw = 0; this.say = null })
  }

  /** "Can't be done" was right: the floor turns into a chessboard and the die counts its quarter turns above it. */
  prove() {
    if (this.state !== 'play') return
    this.still(); this.state = 'cant'; this.at = this.pos
    const { n } = this, p = this.at, R = p.R
    this.tell({ k: 'chess' }); this.chess = true
    if (this.calm) { this.tiles.forEach(q => { q.flip = 1 }); this.tell({ k: 'proved' }); return }
    this.tiles.forEach((q, i) => { const at = distance({ x: i % n, y: Math.floor(i / n) }, p) * 0.06; this.clock.act(at, 0.24, k => { q.flip = k; q.z = Math.sin(k * Math.PI) * 0.14 }); this.clock.at(at + 0.24, () => { q.flip = 1; q.z = 0 }) })
    this.clock.act(0.3, 0.25, k => { this.z = 1.05 * out(k); this.say = 'o' })
    for (let i = 0; i < 4; i++) {
      this.clock.act(0.55 + i * 0.24, 0.2, k => { const e = ease(k); this.air = [...Array(i)].reduce<Mat>(m => mul(TURN.E, m), partTurn('E', 90 * e)) })
      this.clock.at(0.75 + i * 0.24, () => { this.bits.shout(`${i + 1}`, p.x + 0.5, p.y + 0.5, 1.9, 30, i % 2 ? '#ffc83d' : '#ffffff', 0.34); this.tell({ k: 'turn', nth: i }) })
    }
    this.clock.act(1.6, 0.18, k => { this.air = null; this.at = { ...p, R }; this.z = 1.05 * (1 - k * k) })
    this.clock.at(1.78, () => { this.z = 0; this.sqv = -8; this.mood = 'happy'; this.say = 'grin'; this.land(p.x + 0.5, p.y + 0.5, this.s.weight); this.bits.shout('NO WAY!', p.x + 0.5, p.y + 0.5, 1.4, 30, '#ffc83d', 1.2); this.tell({ k: 'proved' }) })
  }

  /** Drops every scene and puts the die down where it stands. */
  private still() {
    this.clock.clear(); this.queue = []; this.clock.hurry = false; this.bits.clear(); this.want = null; this.held = false; this.wantDeg = 0; this.fid = null; this.quiet = 0
    this.deg = this.degV = 0; this.z = this.yaw = 0; this.air = null; this.slide = null; this.mood = null; this.say = null; this.hide = false; this.mouthK = 1; this.sunk = 0; this.mouthOn = this.front(this.pos.R)
    this.tiles.forEach(q => { q.z = 0 }); for (const b of Object.values(this.blocks)) b.z = 0
  }

  // ---------- the scenes ----------

  /** Tiles pop up, blocks drop in, and the die is tossed onto its square. */
  private intro() {
    const { n } = this, p = this.at, x = p.x + 0.5, y = p.y + 0.5, from = this.dice() < 0.5 ? -1 : 1
    this.tiles.forEach((q, i) => { q.z = -1; this.clock.act(((i % n) + Math.floor(i / n)) * 0.03, 0.22, k => { q.z = -(1 - out(k)) + Math.sin(k * Math.PI) * 0.12 }); this.clock.at(((i % n) + Math.floor(i / n)) * 0.03 + 0.22, () => { q.z = 0 }) })
    Object.values(this.blocks).forEach((b, i) => { b.z = 5; this.clock.act(0.25 + i * 0.07, 0.18, k => { b.z = 2.4 * (1 - k * k) }); this.clock.at(0.43 + i * 0.07, () => { b.z = 0; b.v = 3 }) })
    this.hide = true
    this.clock.at(0.3, () => { this.hide = false; this.tell({ k: 'toss' }); this.mood = 'wide'; this.say = 'o' })
    this.clock.act(0.3, 0.42, k => { this.z = 2.6 * (1 - k * k); this.air = mul(partTurn(from > 0 ? 'E' : 'W', 360 * (k - 1)), partTurn('S', 180 * (1 - k))) })
    this.clock.at(0.72, () => { this.z = 0; this.air = null; this.sqv = -9; this.land(x, y, 1.1 * this.s.weight); this.tell({ k: 'thud' }) })
    this.clock.act(0.72, 0.16, k => { this.z = Math.sin(k * Math.PI) * 0.16 })
    this.clock.at(0.88, () => { this.z = 0; this.sqv = -3; this.mood = null; this.say = null; this.wave = 0 })
  }

  /** Works out a roll with the rules, then stages it. */
  private play(d: Dir) {
    const b = this.o.board, from = this.pos, to = roll(b, from, d), s = this.s, heavy = this.o.look === 'mirror'
    this.fid = null; this.quiet = 0
    const deg0 = this.d === d ? this.deg : 0
    this.d = d; this.degV = 0
    if (!to) { this.bump(d, deg0); return }
    const before = this.match(from), now = this.match(to)
    this.hist.push(from); this.pos = to
    const home = atGoal(to, b.goal), was = this.front(from.R), will = this.front(to.R)
    if (home) { this.state = 'home'; this.queue = [] }
    this.tell({ k: 'roll', heavy })
    const x = to.x + 0.5, y = to.y + 0.5, square = to.x === b.goal.x && to.y === b.goal.y
    const done = () => { this.at = to; this.deg = 0; this.mouthOn = will; this.mouthK = 1; this.mood = null; this.say = null }
    if (this.calm) { this.clock.act(0, 0.09, k => { this.slide = { d, k } }); this.clock.at(0.09, () => { this.slide = null; done(); this.after(to, before, now, square, home) }); return }
    // Slowly up onto the edge, then it falls: the shape of a real tipping block.
    const T = s.time * (1 - (deg0 / 90) * 0.4), up = 0.56
    this.clock.act(0, T, k => {
      const top0 = 47
      this.deg = k < up ? lerp(Math.min(deg0, top0), top0, 1 - (1 - k / up) ** 1.7) : lerp(top0, 90, ((k - up) / (1 - up)) ** 1.9)
      this.say = k < up ? 'grit' : 'o'; this.mouthOn = k < 0.6 ? was : will; this.mouthK = was === will ? 1 : clamp(Math.abs(k - 0.6) * 4, 0, 1)
    })
    this.clock.at(T, () => {
      done(); this.sqv = -5.5 * s.weight; this.land(x, y, s.weight); this.tell({ k: 'land', heavy })
      if (heavy) this.clock.freeze(0.035)
      this.kick(d, s.weight)
    })
    // A heavy one rocks back once before it settles.
    if (heavy && !home) { this.clock.act(T, 0.13, k => { this.d = d; this.deg = 5.5 * Math.sin(k * Math.PI) }); this.clock.at(T + 0.13, () => { this.deg = 0; this.sqv = -2 }) }
    this.clock.at(T + (heavy && !home ? 0.13 : 0), () => this.after(to, before, now, square, home))
  }
  private slide: { d: Dir; k: number } | null = null

  /** What the new square makes of it. */
  private after(p: Pos, before: number, now: number, square: boolean, home: boolean) {
    this.warm = now
    if (now > before) { this.tell({ k: 'tick', now }); if (!home) { const g = this.o.board.goal; this.bits.spray('star', 3 * now, g.x + 0.5, g.y + 0.5, 0.1, 1.2, ['#ffc83d', '#fff2b8'], 0.08, 0.5, 0.3) } }
    if (home) this.home(p)
    else if (square) this.misfit(p)
  }

  /** Right square, wrong way up: it won't drop in. */
  private misfit(p: Pos) {
    this.tell({ k: 'misfit' })
    if (this.calm) return
    this.bits.shout('Clack!', p.x + 0.5, p.y + 0.5, 1.6, 20, '#ffffff', 0.6)
    this.clock.act(0, 0.42, k => { this.yaw = Math.sin(k * Math.PI * 4) * 0.2 * (1 - k); this.z = Math.abs(Math.sin(k * Math.PI * 2)) * 0.07 * (1 - k); this.say = 'frown' })
    this.clock.at(0.42, () => { this.yaw = 0; this.z = 0; this.say = null })
  }

  /** Tips a little, meets the wall or the rim, and falls back. */
  private bump(d: Dir, deg0: number) {
    const { x, y } = this.pos, [ux, uy] = STEP[d], hit = (y + uy) * this.n + x + ux, block = x + ux >= 0 && y + uy >= 0 && x + ux < this.n && y + uy < this.n ? this.blocks[hit] : undefined
    this.tell({ k: 'blocked' })
    if (this.calm) { this.deg = 0; return }
    this.clock.act(0, 0.09, k => { this.deg = lerp(deg0, 17, k * k) })
    this.clock.at(0.09, () => {
      this.clock.jolt(0.3); this.kick(d, 0.8); if (block) block.v += 7
      this.mood = 'squeeze'; this.say = 'grit'
      const X = x + 0.5 + ux * 0.5, Y = y + 0.5 + uy * 0.5
      this.bits.spray('star', 4, X, Y, 0.7, 1.5, ['#ffc83d', '#ffffff'], 0.08, 0.4); this.bits.spray('puff', 4, X, Y, 0.2, 0.7, ['#ffffff'], 0.08, 0.35)
    })
    this.clock.act(0.09, 0.15, k => { this.deg = 17 * (1 - k * k) })
    this.clock.at(0.24, () => { this.deg = 0; this.sqv = -5; this.land(x + 0.5, y + 0.5, 0.35) })
    this.clock.at(0.42, () => { this.mood = null; this.say = null; this.wave = 0 })
  }

  /** On gold with both numbers right. Three stars get the leap and the spin; fewer get less. */
  private home(p: Pos) {
    const x = p.x + 0.5, y = p.y + 0.5, stars = this.o.stars?.(this.hist.length) ?? starsFor(this.hist.length, this.o.board.par, false), w = this.s.weight
    if (this.calm) { this.sunk = 1; this.mood = 'happy'; this.say = 'grin'; this.tell({ k: 'home', stars }); this.bits.shout('Home!', x, y, 1.3, 28, '#ffc83d', 1.2); return }
    const high = [0, 0.35, 0.75, 1.15][stars], fly = [0, 0.2, 0.32, 0.5][stars], turns = [0, 0, 1, 2][stars]
    this.clock.act(0.04, 0.08, k => { this.sq = -0.2 * Math.sin(k * Math.PI * 0.5); this.sqv = 0; this.mood = 'wide' })
    this.clock.act(0.12, fly, k => { this.z = high * 4 * k * (1 - k) + 0.02; this.yaw = turns * Math.PI * 2 * ease(k); this.say = 'grin'; this.mood = stars > 1 ? 'happy' : 'wide' }, () => { this.tell({ k: 'leap' }); if (stars === 3) this.clock.slowdown(0.62, 0.32) })
    this.clock.act(0.12 + fly, 0.05, k => { this.z = 0; this.sunk = k })
    this.clock.at(0.17 + fly, () => {
      this.yaw = 0; this.sunk = 1; this.sqv = -9; this.mood = 'happy'; this.say = 'grin'; this.glow = 1
      this.clock.freeze(0.085); this.land(x, y, (0.7 + stars * 0.4) * Math.max(1, w * 0.8)); this.clock.jolt(0.25 + stars * 0.25)
      this.bits.ring(x, y, 0.05, 0.7 + stars * 0.4, '#ffc83d', 0.5); this.bits.spray('star', 3 + stars * 4, x, y, 0.4, 1.6 + stars * 0.5, ['#ffc83d', '#fff2b8', '#ffffff'], 0.11, 0.9)
      if (stars === 3) this.bits.spray('paper', 34, x, y, 0.7, 2.7, BEADS, 0.11, 1.7)
      this.bits.shout(stars === 3 ? 'PERFECT!' : stars === 2 ? 'Home!' : 'Phew!', x, y, 1.85, stars === 3 ? 34 : 28, '#ffc83d', 1.3); this.tell({ k: 'home', stars })
    })
    if (stars > 1) this.clock.act(0.45 + fly, 0.7, k => { this.yaw = Math.sin(k * Math.PI * 4) * 0.12 * (1 - k); this.sq = Math.sin(k * Math.PI * 6) * 0.05 * (1 - k); this.sqv = 0 })
    this.clock.at(1.2 + fly, () => { this.yaw = 0 })
  }

  /** Tilt: the tray feels a hit. */
  private kick(d: Dir, w: number) { const [x, y] = STEP[d]; if (this.o.look === 'tilt' && !this.calm) { this.sag.vx += x * 1.6 * w; this.sag.vy += y * 1.6 * w } }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    if (!this.clock.busy) { const q = this.queue.shift(); this.clock.hurry = this.queue.length > 0; if (q && this.state === 'play') this.play(q) }
    for (let left = d; left > 0; left -= 0.012) this.springs(Math.min(left, 0.012))
    this.bits.update(d); this.live(dt)
  }

  private springs(d: number) {
    this.sqv += (-this.sq * 380 - this.sqv * 15) * d; this.sq = clamp(this.sq + this.sqv * d, -0.32, 0.22)
    const { n, tiles } = this
    const pull = tiles.map((q, i) => { const c = i % n, r = Math.floor(i / n); let sum = 0, k = 0; for (const j of [c ? i - 1 : -1, c < n - 1 ? i + 1 : -1, r ? i - n : -1, r < n - 1 ? i + n : -1]) if (j >= 0) { sum += tiles[j].h; k++ } return sum / k - q.h })
    tiles.forEach((q, i) => { q.v += (-q.h * 95 + pull[i] * 420 - q.v * 8) * d; q.h += q.v * d })
    for (const b of Object.values(this.blocks)) { b.v += (-b.x * 700 - b.v * 10) * d; b.x = clamp(b.x + b.v * d, -0.2, 0.2) }
    // The lean under a press or a finger. It has to come back flat before it can go another way.
    if (!this.clock.busy && this.state === 'play') {
      const to = this.calm ? 0 : this.want === this.d ? this.wantDeg : 0
      if (this.want && this.want !== this.d && this.deg < 0.6) { this.d = this.want; this.deg = this.degV = 0 }
      const was = this.deg
      this.degV += ((to - this.deg) * (this.held ? 700 : 330) - this.degV * (this.held ? 44 : 24)) * d; this.deg += this.degV * d
      if (this.deg <= 0) { if (this.degV < -45 && was > 0) { this.sqv -= Math.min(6, -this.degV * 0.03); this.tell({ k: 'drop' }); this.land(this.at.x + 0.5, this.at.y + 0.5, Math.min(0.6, -this.degV / 260)) } this.deg = 0; this.degV = 0 }
    }
    if (this.o.look === 'tilt') this.tilting(d)
  }

  /** The tray leans with the die, and the beads run downhill. */
  private tilting(d: number) {
    const [ux, uy] = STEP[this.d], k = this.calm ? 0 : Math.min(1, this.deg / 44) * (this.deg > 60 ? clamp((90 - this.deg) / 30, 0, 1) : 1) * 0.26, a = this.sag
    a.vx += ((ux * k - a.x) * 190 - a.vx * 13) * d; a.vy += ((uy * k - a.y) * 190 - a.vy * 13) * d; a.x += a.vx * d; a.y += a.vy * d
    this.cam.ay = a.x; this.cam.ax = -a.y
    const { n } = this, r = 0.1, b = this.o.board, dx = this.at.x + 0.5, dy = this.at.y + 0.5, hh = this.s.h + r
    for (const q of this.beads) {
      q.vx += (Math.sin(a.x) * 26 - q.vx * 1.1) * d; q.vy += (Math.sin(a.y) * 26 - q.vy * 1.1) * d
      if (Math.abs(q.vx) + Math.abs(q.vy) < 0.05) q.vx = q.vy = 0
      const px = q.x, py = q.y
      q.x += q.vx * d; q.y += q.vy * d
      const hit = (x: boolean) => { const v = x ? q.vx : q.vy; if (Math.abs(v) > 1.4) this.tell({ k: 'bead' }); if (x) { q.vx *= -0.45; q.x = px } else { q.vy *= -0.45; q.y = py } }
      if (q.x < r || q.x > n - r || !isFree(b, Math.floor(q.x + Math.sign(q.vx) * r), Math.floor(py))) hit(true)
      if (q.y < r || q.y > n - r || !isFree(b, Math.floor(q.x), Math.floor(q.y + Math.sign(q.vy) * r))) hit(false)
      const ox = q.x - dx, oy = q.y - dy
      if (this.z < 0.3 && Math.abs(ox) < hh && Math.abs(oy) < hh) { if (Math.abs(ox) > Math.abs(oy)) { q.x = dx + Math.sign(ox) * hh; q.vx = Math.abs(q.vx) * 0.4 * Math.sign(ox) } else { q.y = dy + Math.sign(oy || 1) * hh; q.vy = Math.abs(q.vy) * 0.4 * Math.sign(oy || 1) } }
      q.x = clamp(q.x, r, n - r); q.y = clamp(q.y, r, n - r)
    }
  }

  /** Eyes, feet, glow and the small things it does while it waits. */
  private live(d: number) {
    const { board } = this.o, rest = !this.busy && this.state === 'play' && !this.want, calm = this.calm
    const matched = this.state === 'home' ? 3 : this.warm
    this.glow += (matched / 3 - this.glow) * Math.min(1, d * 6)
    this.feet += ((this.o.kind === 'pet' && rest && this.deg < 0.5 && !calm ? 1 : 0) - this.feet) * Math.min(1, d * (rest ? 9 : 30))
    this.quiet = rest ? this.quiet + d : 0
    if (rest && !calm && !this.fid && this.quiet > 2.6) this.fidget()
    if (this.fid) { this.fid.t += d; if (this.fid.t > this.fid.dur || !rest) { this.fid = null; this.quiet = Math.min(this.quiet, 1.2 - this.dice()) } }
    // Where it looks: the way it is about to go, or the gold.
    const g = board.goal, f = this.fid
    const lx = this.want ? STEP[this.want][0] : f?.k === 'glance' ? Math.sign(f.x - this.at.x - 0.5) : this.state !== 'play' ? 0 : clamp(g.x - this.at.x, -1, 1)
    this.lookX += (lx - this.lookX) * (calm ? 1 : Math.min(1, d * 12))
    this.blink -= d; if (this.blink < 0 && !calm) { this.wave = 0; this.blink = 2 + this.dice() * 2.8 }
    if (this.wave >= 0) { this.wave += d; if (this.wave > 0.13) this.wave = -1 }
    if (this.o.kind === 'friend') this.push(d)
    this.glass += (this.beside() - this.glass) * Math.min(1, d * 7)
  }

  /** The mirror hangs beside the die, on the side with more room, so the die never stands in front of what it shows. */
  private beside() { const x = this.at.x + 0.5; return clamp(x + (x > this.n / 2 ? -1.12 : 1.12) * this.big, 0.85 * this.big, this.n - 0.85 * this.big) }

  private fidget() {
    const n = this.n, r = this.dice(), g = this.o.board.goal, at = this.at, sleepy = this.quiet > 11
    const k: Fidget['k'] = sleepy && r < 0.5 ? 'yawn' : r < 0.3 ? 'glance' : r < 0.45 ? 'wave' : r < 0.65 ? 'shuffle' : r < 0.85 ? 'peek' : 'hop'
    this.act(k, k === 'glance' ? this.dice() * n : g.x, k === 'glance' ? this.dice() * n : g.y, Math.abs(g.x - at.x) > Math.abs(g.y - at.y) ? (g.x > at.x ? 'E' : 'W') : g.y > at.y ? 'S' : 'N')
  }
  /** Starts one small scene (the lab's buttons do too). */
  act(k: Fidget['k'], x = 0, y = 0, d: Dir = 'E') {
    this.fid = { k, t: 0, dur: { glance: 0.9, wave: 0.8, shuffle: 0.7, yawn: 1.5, peek: 0.9, hop: 0.5 }[k], x, y, d }
    if (k === 'wave') this.wave = 0
    if (k === 'yawn') this.tell({ k: 'yawn' })
    if (k === 'shuffle' || k === 'hop') this.tell({ k: 'shuffle' })
  }

  // ---------- where the die is drawn ----------

  /** The die's turn with everything on top of it: a tip, a spin, a scene in the air. */
  private turned(): Mat {
    const f = this.fid, k = f ? f.t / f.dur : 0, yaw = this.yaw + (f?.k === 'shuffle' ? Math.sin(k * Math.PI * 4) * 0.1 * (1 - k) : 0)
    const { d, deg } = this.tip(); let M = deg ? mul(partTurn(d, deg), this.at.R) : this.at.R
    if (this.air) M = mul(this.air, M)
    return yaw ? mul(spinZ(yaw), M) : M
  }
  private tip() { const f = this.fid; return f?.k === 'peek' && !this.deg ? { d: f.d, deg: 9 * Math.sin((f.t / f.dur) * Math.PI) } : { d: this.d, deg: this.deg } }
  private body() {
    const h = this.s.h, { x, y } = this.at, { d, deg } = this.tip(), a = (deg * Math.PI) / 180, [ux, uy] = STEP[d], f = this.fid, k = f ? f.t / f.dur : 0
    const along = h - h * Math.cos(a) + h * Math.sin(a) + (1 - 2 * h) * (deg / 90), tile = this.tiles[clamp(Math.round(y + (uy * deg) / 90), 0, this.n - 1) * this.n + clamp(Math.round(x + (ux * deg) / 90), 0, this.n - 1)]
    const hop = f?.k === 'hop' ? Math.abs(Math.sin(k * Math.PI * 2)) * 0.12 : f?.k === 'shuffle' ? Math.abs(Math.sin(k * Math.PI * 4)) * 0.04 : 0
    const floor = tile.h * 0.4 + tile.z - this.sunk * 0.07, slide = this.slide
    const lift = this.z + hop + this.feet * 0.07
    return { at: [x + 0.5 + ux * along + (slide ? STEP[slide.d][0] * slide.k : 0), y + 0.5 + uy * along + (slide ? STEP[slide.d][1] * slide.k : 0), floor + lift + h * (Math.sin(a) + Math.cos(a))] as unknown as Vec, floor, base: floor + lift, M: this.turned(), sq: this.sq + (this.calm || this.busy ? 0 : Math.sin(this.clock.t * 2.6) * 0.012) }
  }
  private get skin(): Skin { const l = SKINS[this.o.kind]; return l[this.o.skin % l.length] }
  /** Only a pet has a face. */
  private face(): Pose | null {
    if (this.o.kind !== 'pet') return null
    const f = this.fid, near = this.state === 'play' && this.warm === 2, yawn = f?.k === 'yawn'
    return { eyes: this.mood ?? (yawn ? 'sleepy' : 'ok'), shut: this.wave >= 0 && !this.calm, mouth: this.say ?? (yawn ? 'yawn' : this.want ? 'o' : near ? 'grin' : 'smile'), on: this.mouthOn, k: this.mouthK, look: this.lookX }
  }

  // ---------- the friend ----------

  /** Where the friend should stand now: behind the die while it pushes, beside it while you think, on top of it once it is home. */
  private post(): { key: string; x: number; y: number; z: number } {
    const { x, y } = this.at, h = this.s.h, b = this.o.board, X = x + 0.5, Y = y + 0.5, reach = h + 0.23
    if (this.state === 'home' && this.sunk) return { key: 'top', x: X, y: Y, z: h * 2 - 0.07 * this.sunk + this.z }
    const pushing = this.clock.busy ? this.deg > 0 : this.want === this.d && this.deg > 0.5, [ux, uy] = STEP[this.d]
    const spot = (px: number, py: number) => { const cx = Math.floor(px), cy = Math.floor(py), free = isFree(b, cx, cy); return { x: px, y: Math.max(py, 0.02), z: free ? 0 : cx < 0 || cx >= this.n ? this.s.rim : cy < 0 ? 0 : cy >= this.n ? this.s.near : 0.3 } }
    if (pushing || (this.pal.still < 0.12 && this.pal.key.startsWith('push'))) return { key: `push${this.d}`, ...spot(X + ux * (this.deg / 90 - reach), Y + uy * (this.deg / 90 - reach)) }
    // Beside it, on the side it last pushed from if that is left or right.
    const last = this.hist.at(-1), from = last && last.x !== x ? Math.sign(last.x - x) : 0, side = from || (isFree(b, x - 1, y) ? -1 : 1)
    return { key: `rest${x},${y},${side}`, ...spot(X + side * reach, Y + 0.12) }
  }
  private push(d: number) {
    const p = this.pal; p.still = this.busy || this.deg > 0.5 ? 0 : p.still + d
    const to = this.post()
    if (!p.key || this.calm) { Object.assign(p, to, { k: 1 }); return }
    if (to.key !== p.key) {
      const far = Math.hypot(to.x - p.x, to.y - p.y)
      // It runs a short way and jumps right over the die when it is on the wrong side.
      p.from = { x: p.x, y: p.y, z: p.z }; p.k = 0; p.high = to.key === 'top' ? 0.7 : far > 1 ? 1.05 : 0.16; p.dur = to.key.startsWith('push') ? 0.11 : to.key === 'top' ? 0.3 : 0.2; p.key = to.key
    }
    p.k = Math.min(1, p.k + (d * (this.clock.hurry ? 2.6 : 1)) / p.dur)
    const e = ease(p.k); p.x = lerp(p.from.x, to.x, e); p.y = lerp(p.from.y, to.y, e); p.z = lerp(p.from.z, to.z, e) + p.high * 4 * p.k * (1 - p.k)
  }
  private drawPal(c: Ctx) {
    const p = this.pal, { cam } = this, q = cam.p(p.x, p.y, p.z), g = cam.p(p.x, p.y, p.key === 'top' ? p.z : 0.02), f = this.fid, t = this.calm ? 0 : this.clock.t
    const pushing = p.key.startsWith('push') && this.deg > 0.5, home = this.state !== 'play'
    const mood: Mood = this.mood === 'squeeze' ? 'squished' : home ? 'happy' : this.say === 'frown' || this.say === 'flat' ? 'scared' : pushing ? (this.deg < 48 ? 'brave' : 'happy') : f?.k === 'yawn' ? 'sleep' : this.mood === 'wide' ? 'terror' : 'ok'
    const strain = pushing && this.deg < 48, size = 0.72, hop = f && (f.k === 'hop' || f.k === 'shuffle') ? Math.abs(Math.sin((f.t / f.dur) * Math.PI * 3)) * 9 : home && !this.calm ? Math.abs(Math.sin(t * 6)) * 7 : 0
    if (p.key !== 'top') { c.globalAlpha = 0.25; ball(c, g.x, g.y, g.f * 0.17, g.f * 0.08, '#2a1030'); c.globalAlpha = 1 }
    c.save(); c.translate(q.x, q.y); c.scale((q.f / 100) * size, (q.f / 100) * size); c.translate(0, -hop)
    // It leans its whole weight into a push.
    c.rotate(strain ? STEP[this.d][0] * 0.32 : 0); if (strain) c.scale(1.08, 0.92 + Math.sin(t * 40) * 0.015); else if (!this.calm) c.scale(1 - Math.sin(t * 3) * 0.015, 1 + Math.sin(t * 3) * 0.02)
    drawSweet(c, this.o.skin, { mood, look: { x: p.x < this.at.x + 0.5 ? 0.8 : -0.8, y: this.want ? 0 : -0.1, shut: this.wave >= 0 && !this.calm }, t, kick: p.k < 1 || strain ? Math.sin(t * 26) : 0, up: home || p.high > 0.6 && p.k < 1 ? 1 : strain ? 0.45 : 0 })
    c.restore()
  }

  cellAt(px: number, py: number) { return this.cam.cellAt(px, py) }
  /** Which way a tap on the canvas would roll, or null. */
  dirAt(px: number, py: number): Dir | null { const i = this.cellAt(px, py); return i < 0 ? null : DIRS.find(d => this.pos.x + STEP[d][0] === i % this.n && this.pos.y + STEP[d][1] === Math.floor(i / this.n)) ?? null }

  // ---------- painting ----------

  /** Fits the scene to a canvas. `draw` calls it too. */
  frame(w: number, h: number) {
    this.W = w; this.H = h
    const { n } = this, a = -RIM - 0.12, b = n + RIM + 0.12, s = this.s, tilt = this.o.look === 'tilt' ? 0.22 : 0
    this.cam.fit(w, h, [[a - tilt, b, -0.4], [b + tilt, b, -0.4], [a - tilt, b, s.near], [b + tilt, b, s.near], [a, a, s.back + 0.12], [b, b + tilt, -0.45], [a, a, s.h * 2 + 0.25]])
  }

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    this.backdrop(c)
    const q = this.clock.shake ** 2, T = this.clock.t * 60
    c.translate(Math.sin(T * 1.7) * q * w * 0.03, Math.cos(T * 2.3) * q * w * 0.03)
    const { n, cam, s } = this, g = this.o.board.goal, b = this.body(), k = this.skin, jobs: { y: number; go: () => void }[] = []
    this.trayUnder(c)
    if (this.o.look === 'mirror') this.wall(c, b)
    this.floor(c)
    if (!this.hide) shadow(c, cam, b.at, b.M, s.h, Math.max(b.floor, -0.02) + 0.01, 0.3)
    for (const q of this.beads) jobs.push({ y: q.y, go: () => this.bead(c, q) })
    for (const i of this.o.board.walls) jobs.push({ y: Math.floor(i / n) + 0.5, go: () => this.block(c, i) })
    jobs.push({ y: g.y + 0.04, go: () => this.sign(c) })
    if (this.want && !this.busy) this.ghost(c)
    if (!this.hide) jobs.push({ y: b.at[1], go: () => { this.drawEars(c, b); this.drawFeet(c, b); drawDie(c, cam, b.at, b.M, s.h, b.base, b.sq, k, this.face()); this.lip(c) } })
    if (this.o.kind === 'friend') jobs.push({ y: this.pal.key === 'top' ? b.at[1] + 0.01 : this.pal.y, go: () => this.drawPal(c) })
    jobs.sort((x, y) => x.y - y.y).forEach(j => j.go())
    this.trayFront(c)
    if (this.state === 'home') this.rays(c)
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    c.restore()
  }

  private back: { w: number; h: number; cv: HTMLCanvasElement } | null = null
  private backdrop(c: Ctx) {
    const { W: w, H: h } = this, { make } = this.o, paint = (c: Ctx) => {
      const [a, b] = this.o.dark ? this.s.night : this.s.sky, g = c.createLinearGradient(0, 0, 0, h), r = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.7)
      g.addColorStop(0, a); g.addColorStop(1, b); r.addColorStop(0, this.o.dark ? '#ffffff22' : '#ffffff88'); r.addColorStop(1, '#ffffff00')
      c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = r; c.fillRect(0, 0, w, h)
    }
    if (!make) { paint(c); return }
    if (this.back?.w !== w || this.back.h !== h) { const cv = make(Math.ceil(w), Math.ceil(h)), q = cv.getContext('2d'); if (!q) return; paint(q); this.back = { w, h, cv } }
    c.drawImage(this.back.cv, 0, 0, w, h)
  }

  private trayUnder(c: Ctx) {
    const { n, cam, s } = this, a = -RIM, b = n + RIM
    c.fillStyle = '#2a103022'; slab(c, cam, a - 0.1, a + 0.1, b + 0.25, b + 0.32, -0.42, 0.4); c.fill()
    box(c, cam, a, a, b, b, -0.32, -0.06, { top: s.under, front: mix(s.tray.front, '#2a1030', 0.2), side: s.tray.side }, 0.1)
    // The far rim and the two sides stand behind everything on the floor.
    box(c, cam, a, a, b, 0, -0.06, s.back, s.tray, 0.06)
    if (cam.world(0, 0, 0)[0] < 0) { box(c, cam, a, 0, 0, b, -0.06, s.rim, s.tray, 0.06); box(c, cam, n, 0, b, b, -0.06, s.rim, s.tray, 0.06) }
  }
  private trayFront(c: Ctx) { const { n, cam, s } = this; box(c, cam, -RIM, n + 0.02, n + RIM, n + RIM, -0.06, s.near, s.tray, 0.06) }

  private floor(c: Ctx) {
    const { n, cam, tiles, s } = this, { goal } = this.o.board
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), q = tiles[i], z = q.z + q.h * 0.4, g = s.gap
      if (q.z < -0.9) continue
      if (z > 0.015) { slab(c, cam, x + g, y + g, x + 1 - g, y + 1 - g, z - 0.1); c.fillStyle = s.lip; c.fill() }
      const odd = (x + y) % 2, plain = s.tiles[odd], to = odd ? '#b9a2ff' : '#ffffff'
      slab(c, cam, x + g, y + g, x + 1 - g, y + 1 - g, z); c.fillStyle = this.chess ? mix(plain, to, clamp(q.flip * 2 - 0.5, 0, 1)) : plain; c.fill()
      if (z < -0.01) { c.globalAlpha = Math.min(0.3, -z * 1.4); c.fillStyle = '#5a2040'; c.fill(); c.globalAlpha = 1 }
      if (x === goal.x && y === goal.y) this.socket(c, x, y, z)
      else if (this.state === 'play' && !this.busy && isFree(this.o.board, x, y) && distance({ x, y }, this.pos) === 1) {
        slab(c, cam, x + 0.1, y + 0.1, x + 0.9, y + 0.9, z + 0.004, 0.16); c.strokeStyle = '#ffffff'; c.globalAlpha = 0.75; c.lineWidth = cam.p(x, y).f * 0.035; c.stroke(); c.globalAlpha = 1
      }
    }
  }

  /** The gold square: a hole just the die's size, with the number that has to be on top painted in it. It warms as more of the goal matches. */
  private socket(c: Ctx, x: number, y: number, z: number) {
    const { cam } = this, h = this.s.h + 0.035, X = x + 0.5, Y = y + 0.5, R = this.o.board.goal.R, t = top(R), beat = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.t * 3.4)
    slab(c, cam, x + 0.01, y + 0.01, x + 0.99, y + 0.99, z + 0.006, 0.14); c.fillStyle = '#ffc83d'; c.fill()
    slab(c, cam, X - h, Y - h, X + h, Y + h, z + 0.006, 0.12); c.fillStyle = '#a86f00'; c.fill(); c.save(); c.clip()
    slab(c, cam, X - h, Y - h, X + h, Y + h, z - 0.12, 0.12); c.fillStyle = mix('#e8a917', '#fff0a8', this.glow * (0.55 + beat * 0.4)); c.fill(); c.restore()
    const [r, d] = FRAME[t], at = cam.world(X, Y, z - 0.12)
    pips(c, cam, t, at, cam.turn(on(R, r)), cam.turn(on(R, d)), h * 0.86, '#5c3a00')
    if (this.glow > 0.2) { slab(c, cam, x + 0.01, y + 0.01, x + 0.99, y + 0.99, z + 0.008, 0.14); c.strokeStyle = '#fff6c9'; c.globalAlpha = this.glow * (0.4 + beat * 0.5); c.lineWidth = cam.p(X, Y).f * 0.06; c.stroke(); c.globalAlpha = 1 }
  }

  /** The socket's near edge, in front of a die that has dropped in. */
  private lip(c: Ctx) {
    if (!this.sunk || this.z > 0.1) return
    const { cam } = this, g = this.o.board.goal, q = this.tiles[g.y * this.n + g.x], z = q.z + q.h * 0.4 + 0.006, y = g.y + 0.5 + this.s.h + 0.02
    poly(c, [cam.p(g.x + 0.05, y, z), cam.p(g.x + 0.95, y, z), cam.p(g.x + 0.95, g.y + 0.99, z), cam.p(g.x + 0.05, g.y + 0.99, z)]); c.fillStyle = '#ffc83d'; c.fill()
  }

  /** A gold board at the socket's far edge, with the number that has to be behind the die. */
  private sign(c: Ctx) {
    const { cam } = this, g = this.o.board.goal, q = this.tiles[g.y * this.n + g.x], z = q.z + q.h * 0.4, H = this.o.look === 'mirror' ? 0.3 : 0.5, x = g.x + 0.5, y = g.y + 0.03
    if (q.z < -0.5) return
    box(c, cam, x - 0.27, y - 0.06, x + 0.27, y, z, z + H, { top: '#fff0a8', front: '#ffc83d', side: '#d99a00' }, 0.05)
    pips(c, cam, far(g.R), cam.world(x, y, z + H / 2), cam.turn([1, 0, 0]), cam.turn([0, 0, -1]), Math.min(0.25, H * 0.5), '#5c3a00')
  }

  private block(c: Ctx, i: number) {
    const { cam, s } = this, b = this.blocks[i], x = i % this.n, y = Math.floor(i / this.n), q = this.tiles[i], z = b.z + q.z + q.h * 0.4, m = 0.07, top = this.o.look === 'mirror' ? 0.26 : 0.34
    if (b.z > 4 || q.z < -0.9) return
    box(c, cam, x + m + b.x, y + m, x + 1 - m + b.x, y + 1 - m, z, z + top, s.wall, 0.09)
    slab(c, cam, x + 0.22 + b.x, y + 0.22, x + 0.78 + b.x, y + 0.78, z + top, 0.1); c.strokeStyle = s.wall.front; c.lineWidth = cam.p(x, y).f * 0.05; c.stroke()
  }

  private bead(c: Ctx, q: Bead) { const { cam } = this, p = cam.p(q.x, q.y, 0.1), s = cam.p(q.x + 0.03, q.y + 0.02, 0); c.globalAlpha = 0.25; ball(c, s.x, s.y, s.f * 0.1, s.f * 0.07, '#2a1030'); c.globalAlpha = 1; ball(c, p.x, p.y, p.f * 0.1, p.f * 0.1, mix(q.col, '#2a1f5c', 0.3)); ball(c, p.x - p.f * 0.008, p.y - p.f * 0.01, p.f * 0.085, p.f * 0.085, q.col); ball(c, p.x - p.f * 0.035, p.y - p.f * 0.04, p.f * 0.026, p.f * 0.02, '#ffffffcc') }

  private drawFeet(c: Ctx, b: { at: Vec; floor: number }) {
    if (this.feet < 0.05) return
    const { cam } = this, k = this.skin, f = this.fid, step = f && (f.k === 'shuffle' || f.k === 'hop') ? Math.sin((f.t / f.dur) * Math.PI * 4) : 0
    for (const d of [-1, 1]) { const p = cam.p(b.at[0] + d * 0.17, b.at[1] + this.s.h * 0.95, b.floor + 0.02 + Math.max(0, d * step) * 0.07); ball(c, p.x, p.y, p.f * 0.115, p.f * 0.07 * this.feet, k.dark); ball(c, p.x, p.y - p.f * 0.012, p.f * 0.09, p.f * 0.045 * this.feet, k.face) }
  }

  /** A pet's ears stand on the far top edge, behind the number, and wag when it is up to something. */
  private drawEars(c: Ctx, b: { at: Vec }) {
    const h = this.s.h, z = b.at[2] + h * 0.94, t = this.clock.t, wag = this.calm ? 0 : Math.sin(t * 2.2) * 0.04 + (this.fid ? Math.sin(t * 18) * 0.12 : 0), up = this.calm ? 1 : this.state === 'home' && this.sunk ? 1 : this.feet
    ears(c, this.skin, [-1, 1].map(d => this.cam.p(b.at[0] + d * h * 0.56, b.at[1] - h * 0.86, z)), up, wag)
  }

  /** Where the die would land, and the numbers it would show. */
  private ghost(c: Ctx) {
    const to = this.want && roll(this.o.board, this.pos, this.want)
    if (!to) return
    const h = this.s.h, z = this.o.look === 'tilt' && this.held ? clamp((this.deg - 20) / 20, 0, 1) * 0.5 : 0.5
    c.save(); c.globalAlpha = z; drawDieFlat(c, this.cam, [to.x + 0.5, to.y + 0.5, h], to.R, h); c.restore()
  }

  /** Light standing up out of the socket's edges. */
  private rays(c: Ctx) {
    if (this.sunk < 1 || this.calm) return
    const { cam } = this, g = this.o.board.goal, x = g.x + 0.5, y = g.y + 0.5
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + this.clock.t * 0.5, p = cam.p(x + Math.cos(a) * 0.52, y + Math.sin(a) * 0.52, 0), q = cam.p(x + Math.cos(a) * 0.75, y + Math.sin(a) * 0.75, 0.5 + 0.2 * Math.sin(this.clock.t * 5 + i * 2))
      c.globalAlpha = 0.5; line(c, p.f * 0.05, '#fff2b8', () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) })
    }
    c.globalAlpha = 1
  }

  /** The back wall, with the mirror that slides along with the die and the number it has to show. */
  private wall(c: Ctx, b: { at: Vec; M: Mat }) {
    const { cam, n, s } = this, y = 0.001, goal = this.o.board.goal, k = this.skin, want = far(goal.R)
    // Panels on the wall.
    for (let i = 0; i < n; i++) { const q = [[i + 0.08, 0.2], [i + 0.92, 0.2], [i + 0.92, s.back - 0.14], [i + 0.08, s.back - 0.14]].map(([x, z]) => cam.p(x, y, z)); poly(c, q); c.fillStyle = s.tray.side; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1 }
    const mx = this.glass, mid = cam.p(mx, y, 0.86 * this.big), R = mid.f * 0.68 * this.big
    line(c, mid.f * 0.07, '#e8a917', () => { const p = cam.p(0, y, s.back - 0.04), q = cam.p(n, y, s.back - 0.04); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) })
    ball(c, mid.x + 2, mid.y + 4, R * 1.15, R * 1.09, '#5c1a3055'); ball(c, mid.x, mid.y, R * 1.14, R * 1.08, '#e8a917'); ball(c, mid.x, mid.y - R * 0.02, R * 1.07, R * 1.01, '#ffd968')
    c.save(); c.beginPath(); c.ellipse(mid.x, mid.y, R, R * 0.94, 0, 0, 7); c.clip()
    const g = c.createLinearGradient(0, mid.y - R, 0, mid.y + R); g.addColorStop(0, '#eafaff'); g.addColorStop(0.62, '#bfe6f2'); g.addColorStop(0.63, '#f3dfb8'); g.addColorStop(1, '#e8c98e'); c.fillStyle = g; c.fillRect(mid.x - R, mid.y - R, R * 2, R * 2)
    if (!this.hide && b.at[2] < 1.8) {
      // Seen from behind: swap near and far, as a mirror does, and look at it almost straight on.
      const F: Mat = [[1, 0, 0], [0, -1, 0], [0, 0, 1]], eye = new Cam(1, 1.25, 7)
      eye.fit(R * 1.5, R * 1.5, [[0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]])
      c.save(); c.translate(mid.x - R * 0.75, mid.y - R * 0.68)
      drawDie(c, eye, [0.5 + (b.at[0] - this.at.x - 0.5) * 0.5, 0.5, 0.42 + (b.at[2] - s.h) * 0.6], mul(F, b.M), 0.42, 0, this.sq, k, null)
      c.restore()
    }
    c.globalAlpha = 0.4; c.strokeStyle = '#ffffff'; c.lineWidth = R * 0.12; c.beginPath(); c.moveTo(mid.x - R * 0.8, mid.y + R * 0.1); c.lineTo(mid.x - R * 0.2, mid.y - R * 0.86); c.stroke(); c.lineWidth = R * 0.05; c.beginPath(); c.moveTo(mid.x - R * 0.6, mid.y + R * 0.2); c.lineTo(mid.x + R * 0.02, mid.y - R * 0.84); c.stroke(); c.restore()
    // What the mirror has to show, on a gold tag that turns green when it does.
    const hit = far(this.pos.R) === want, tx = mid.x + (this.at.x + 0.5 > n / 2 ? -1 : 1) * R * 1.42, ty = mid.y + R * 0.2, u = R * 0.36
    c.fillStyle = hit ? '#138a66' : '#a86f00'; c.beginPath(); c.roundRect(tx - u, ty - u + u * 0.16, u * 2, u * 2, u * 0.4); c.fill()
    c.fillStyle = hit ? '#5fe0b4' : '#ffc83d'; c.beginPath(); c.roundRect(tx - u, ty - u, u * 2, u * 2, u * 0.4); c.fill()
    lay(c, flat, [tx, ty, 0], [1, 0, 0], [0, 1, 0], () => { for (const [px, py] of FLAT[want]) ball(c, px * u * 0.54, py * u * 0.54, u * 0.2, u * 0.2, '#2a1f5c') })
  }
}

/** A camera that changes nothing, for drawing pips straight onto the picture. */
const flat = { px: (v: Vec) => ({ x: v[0], y: v[1], f: 1 }) } as unknown as Cam
const FLAT: Record<number, readonly (readonly [number, number])[]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }

/** The die as a pale block with plain pips: a promise, not a person. */
function drawDieFlat(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number) { drawDie(c, cam, at, M, h, 0, 0, { name: '', face: '#8f7bff', light: '#a896ff', dark: '#5b45d6', pip: '#ffffff', stuff: 'fur' }, null) }
