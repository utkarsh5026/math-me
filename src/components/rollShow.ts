import { seeded } from '../lib/rng'
import { atGoal, checks, DIRS, distance, far, isFree, mul, roll, STEP, top, TURN, type Board, type Dir, type Mat, type Pos } from '../lib/roll'
import { ball, drawSweet, line, type Ctx, type Mood } from './chaserArt'
import { drawDie, FRAME, GHOST, mix, on, partTurn, pips, shadow, SKINS, spinZ } from './rollArt'
import { Bits } from './show/bits'
import { Cam, type Vec } from './show/camera'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { box, poly, slab, type Coat } from './show/solids'

/**
 * Roll on a canvas: a heavy die in a deep box, one of Chaser's sweets who
 * pushes it, and a mirror on the back wall that shows the face pointing away.
 * The rules (src/lib/roll.ts) decide every roll first and this only stages it,
 * so the state is always right already. `go` rolls, `lean` answers a press,
 * `update` moves time on, `draw` paints a frame and `tell` reports each
 * moment, so the page can play its sound.
 *
 * Nothing here touches the page, so rollShow.test.ts can play whole boards and
 * hold the die on screen against the rules. A roll made while the last one is
 * still playing is kept and hurries it along.
 */
export type Tell =
  | { k: 'toss' } | { k: 'thud' } | { k: 'lean' } | { k: 'drop' } | { k: 'roll' } | { k: 'land' } | { k: 'blocked' }
  | { k: 'tick'; now: number } | { k: 'misfit' } | { k: 'leap' } | { k: 'home'; stars: number } | { k: 'nope' } | { k: 'chess' } | { k: 'turn'; nth: number } | { k: 'proved' }
  | { k: 'undo' } | { k: 'yawn' } | { k: 'patter' } | { k: 'pastime'; what: 'wool' | 'knit' | 'wave' } | { k: 'kick' } | { k: 'click' }

/** The hints, painted on the floor. */
export interface Aids {
  /** Colour the floor like a chessboard. */
  chess: boolean
  /** The squares the last roll can start from, with the number that must be on top there. */
  from?: readonly { x: number; y: number; top: number }[]
  /** The next roll. */
  dir: Dir | null
}

export interface Options {
  board: Board
  /** Which of the SKINS the die wears, and so who pushes it. */
  skin: number
  /** Skip the entrance: a board you have just seen, or a How to play that loops. */
  quick?: boolean
  /** Reduced motion: short plain slides, no shake, freeze or flying bits. */
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** How many stars this finish is worth, so the ending can be as big as the rolling was good. */
  stars: (rolls: number) => number
  /** A canvas to keep the backdrop on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement
  /** One moment held still, for How to play with reduced motion. */
  pose?: 'home' | 'cant'
}

/** How far the camera leans back (radians); half the die; how long a roll takes; how wide and tall the box's sides are; how deep the socket is. */
const TILT = 0.86, H = 0.43, TIME = 0.34, RIM = 0.24, SIDE = 0.42, NEAR = 0.05, BLOCK = 0.26, DEEP = 0.07
/** Where the sweet stands: this far from the die's middle. How tall it is drawn, in squares, is about 0.6. */
const REACH = H + 0.23, SWEET = 0.72
const BOX: Coat = { top: '#c9586a', front: '#8c2f48', side: '#a83e56' }, WOOD: Coat = { top: '#e8b98a', front: '#b5794a', side: '#cc9464' }
const TILES = ['#fff1d6', '#f7dcb0'], PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b']
const SKY = { day: ['#ffd9c2', '#f3a98f'], night: ['#51283a', '#2d1524'] }
/** The back wall grows with the board, so the mirror stays as big on the screen. */
const wallHeight = (n: number) => 0.405 * n

/** How tall the canvas should be for a width. */
export const showHeight = (w: number) => Math.round(w * 0.88)
const camera = (n: number, w: number, h: number) => {
  const cam = new Cam(n, TILT, 2), a = -RIM - 0.08, b = n + RIM + 0.08
  cam.fit(w, h, [[a, b, -0.4], [b, b, -0.4], [a, b, NEAR], [b, b, NEAR], [a, a, wallHeight(n) + 0.1]])
  return cam
}
/** Where the middle of a square is on the canvas, in percent, so the How to play hand can point at it. */
export function squareSpot(n: number, cell: number) {
  const w = 1000, h = showHeight(w), q = camera(n, w, h).p((cell % n) + 0.5, Math.floor(cell / n) + 0.5)
  return { left: `${(q.x / w) * 100}%`, top: `${(q.y / h) * 100}%` }
}

/** Small things the sweet does while you think. They never touch the die for real, so a roll can start in the middle of one. */
type Fidget = { k: 'glance' | 'hop' | 'nudge' | 'yawn' | 'wool' | 'knit' | 'wave'; t: number; dur: number; x: number }

export class RollShow {
  o: Options
  /** A second listener: the picture, whose Pi acts out what happens. */
  hear: ((e: Tell) => void) | null = null
  /** How high the box's sides, its near edge and a block stand, how close to the back wall and how close to the die the sweet may go, and where the big words go (towards you, and up). Each picture has its own. */
  stands = { side: SIDE, near: NEAR, block: BLOCK, back: 0.02, reach: REACH, word: [0, 1.85] }
  /** What else the one who pushes can do while it waits, if the picture can show it. */
  pastimes: readonly Fidget['k'][] = []
  /** Seconds since the player last did something. */
  private bored = 0
  /** The truth: where the die is, and the places before it. */
  pos: Pos
  hist: Pos[] = []
  state: 'play' | 'home' | 'cant' = 'play'
  aids: Aids | null = null
  readonly clock = new Clock()
  readonly bits: Bits
  private cam: Cam
  private dice = seeded(7)
  private queue: Dir[] = []
  // The die as it is drawn: the square it tips from, how it lies there, and how far over which edge it is.
  at: Pos
  d: Dir = 'E'
  deg = 0
  private degV = 0
  z = 0
  yaw = 0
  private air: Mat | null = null
  private slide: { d: Dir; k: number } | null = null
  sq = 0
  private sqv = 0
  hide = false
  private sunk = 0
  /** Where a press wants it to lean. */
  want: Dir | null = null
  tiles: { h: number; v: number; z: number; flip: number }[]
  blocks: Record<number, { x: number; v: number; z: number }> = {}
  /** The one who pushes: where it stands, and the hop it is in the middle of. */
  pal = { x: 0, y: 0, z: 0, key: '', k: 1, from: { x: 0, y: 0, z: 0 }, high: 0, dur: 0.16, still: 1 }
  jump = 0
  mood: Mood | null = null
  private blink = 1.6
  quiet = 0
  fid: Fidget | null = null
  warm: number
  glow = 0
  glass: number
  private awake = 1
  private W = 1
  private Hh = 1

  constructor(o: Options) {
    this.o = o; const b = o.board
    this.pos = this.at = b.start; this.cam = camera(b.n, 1, 1); this.bits = new Bits(this.dice)
    this.tiles = Array.from({ length: b.n * b.n }, () => ({ h: 0, v: 0, z: 0, flip: 0 }))
    for (const w of b.walls) this.blocks[w] = { x: 0, v: 0, z: 0 }
    this.glass = this.beside(); this.warm = this.match(b.start)
    this.setLook(!!o.dark, !!o.calm)
    if (o.pose) { this.state = o.pose; this.mood = 'happy'; if (o.pose === 'home') { this.sunk = 1; this.glow = 1 } else this.tiles.forEach(q => { q.flip = 1 }) } else if (!o.quick && !o.calm) this.intro()
    this.follow(0)
  }

  // ---------- small helpers ----------

  get busy() { return this.clock.busy || this.queue.length > 0 }
  get n() { return this.o.board.n }
  /** With reduced motion there is nothing to repaint once everything has settled. */
  get resting() { return !!this.o.calm && this.awake <= 0 }
  tell(e: Tell) { this.awake = 1; this.o.tell?.(e); this.hear?.(e) }
  private match(p: Pos) { const c = checks(p, this.o.board.goal); return +c.square + +c.top + +c.far }

  /** The theme or the motion setting changed: carry on with the board as it stands. */
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.back = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.awake = 1 }
  setAids(a: Aids | null) { this.aids = a; this.awake = 1 }

  /** Something heavy lands: the floor dips, the dip rolls outwards and blocks rattle. */
  private land(x: number, y: number, w: number) {
    if (this.o.calm) return
    const c = clamp(Math.floor(x), 0, this.n - 1), r = clamp(Math.floor(y), 0, this.n - 1)
    this.tiles[r * this.n + c].v -= 11 * w
    for (const [i, b] of Object.entries(this.blocks)) { const d = Math.hypot((+i % this.n) + 0.5 - x, Math.floor(+i / this.n) + 0.5 - y); if (d < 2.2) b.v += (this.dice() - 0.5) * 3 * w * (2.2 - d) }
    this.clock.jolt(0.3 * w); this.bits.ring(x, y, 0.03, 0.5 + 0.2 * w, '#ffffff', 0.3)
    this.bits.spray('puff', Math.round(4 + 4 * w), x, y, 0.04, 0.9 * w, ['#ffffff'], 0.08, 0.42, 0.42)
  }

  // ---------- what the player does ----------

  /** A press beside the die: the sweet runs round and leans on it. Null lets go. */
  lean(d: Dir | null) {
    if (this.state !== 'play') return
    if (d && d !== this.want) { this.tell({ k: 'lean' }); this.fid = null; this.quiet = 0 }
    this.want = d; this.awake = 1; this.bored = 0
  }

  go(d: Dir) {
    if (this.state !== 'play') return
    this.want = null; this.bored = 0
    if (this.clock.busy) { if (this.queue.length < 2) this.queue.push(d); this.clock.hurry = true; return }
    this.play(d)
  }

  /** One roll back. False when there is nothing to undo. */
  undo() {
    if (this.state !== 'play' || !this.hist.length) return false
    // Whatever was still playing is dropped: the state already counts it, so go back from there.
    const was = this.pos, p = this.hist.pop()!, d = DIRS.find(k => p.x + STEP[k][0] === was.x && p.y + STEP[k][1] === was.y)!
    this.bored = 0; this.still(); this.pos = this.at = p; this.warm = this.match(p)
    this.tell({ k: 'undo' })
    if (this.o.calm) return true
    this.d = d; this.deg = 90
    this.clock.act(0, 0.17, k => { this.deg = 90 * (1 - ease(k)) })
    this.clock.at(0.17, () => { this.deg = 0; this.sqv = -3 })
    return true
  }

  /** "Can't be done" was wrong: the sweet stamps its feet. */
  nope() {
    if (this.state !== 'play') return
    this.tell({ k: 'nope' }); this.mood = 'cross'; this.fid = null
    this.clock.act(0, 0.7, k => { this.jump = this.o.calm ? 0 : Math.abs(Math.sin(k * Math.PI * 4)) * 0.13 })
    this.clock.at(0.7, () => { this.jump = 0; this.mood = null })
  }

  /** "Can't be done" was right: the floor turns into a chessboard and the die counts its quarter turns above it. */
  prove() {
    if (this.state !== 'play') return
    this.still(); this.state = 'cant'; this.at = this.pos
    const { n } = this, p = this.at, x = p.x + 0.5, y = p.y + 0.5
    this.tell({ k: 'chess' })
    if (this.o.calm) { this.tiles.forEach(q => { q.flip = 1 }); this.mood = 'happy'; this.tell({ k: 'proved' }); return }
    this.tiles.forEach((q, i) => { const at = distance({ x: i % n, y: Math.floor(i / n) }, p) * 0.06, from = q.flip; this.clock.act(at, 0.24, k => { q.flip = lerp(from, 1, k); q.z = Math.sin(k * Math.PI) * 0.14 }); this.clock.at(at + 0.24, () => { q.flip = 1; q.z = 0 }) })
    this.clock.act(0.3, 0.25, k => { this.z = 1.05 * out(k); this.mood = 'brave' })
    for (let i = 0; i < 4; i++) {
      this.clock.act(0.55 + i * 0.24, 0.2, k => { this.air = [...Array(i)].reduce<Mat>(m => mul(TURN.E, m), partTurn('E', 90 * ease(k))) })
      this.clock.at(0.75 + i * 0.24, () => { this.bits.shout(`${i + 1}`, x, y, 1.9, 30, i % 2 ? '#ffc83d' : '#ffffff', 0.34); this.tell({ k: 'turn', nth: i }) })
    }
    this.clock.act(1.6, 0.18, k => { this.air = null; this.z = 1.05 * (1 - k * k) })
    this.clock.at(1.78, () => { this.z = 0; this.sqv = -8; this.mood = 'happy'; this.land(x, y, 1.6); this.bits.shout('NO WAY!', x, y + this.stands.word[0], Math.min(1.4, this.stands.word[1]), 30, '#ffc83d', 1.2); this.tell({ k: 'proved' }) })
  }

  /** Drops every scene and puts the die down where it stands. */
  private still() {
    this.clock.clear(); this.queue = []; this.clock.hurry = false; this.bits.clear(); this.want = null; this.fid = null; this.quiet = 0
    this.deg = this.degV = this.z = this.yaw = this.jump = this.sunk = 0; this.air = null; this.slide = null; this.mood = null; this.hide = false
    this.tiles.forEach(q => { q.z = 0 }); for (const b of Object.values(this.blocks)) b.z = 0
  }

  // ---------- the scenes ----------

  /** Tiles pop up, blocks drop in, and the die is tossed onto its square while the sweet looks on. */
  private intro() {
    const { n } = this, p = this.at, x = p.x + 0.5, y = p.y + 0.5, side: Dir = this.dice() < 0.5 ? 'E' : 'W'
    this.tiles.forEach((q, i) => { q.z = -1; const at = ((i % n) + Math.floor(i / n)) * 0.03; this.clock.act(at, 0.22, k => { q.z = -(1 - out(k)) + Math.sin(k * Math.PI) * 0.12 }); this.clock.at(at + 0.22, () => { q.z = 0 }) })
    Object.values(this.blocks).forEach((b, i) => { b.z = 5; this.clock.act(0.25 + i * 0.07, 0.18, k => { b.z = 2.4 * (1 - k * k) }); this.clock.at(0.43 + i * 0.07, () => { b.z = 0; b.v = 3 }) })
    this.hide = true
    this.clock.at(0.3, () => { this.hide = false; this.tell({ k: 'toss' }); this.mood = 'terror' })
    this.clock.act(0.3, 0.42, k => { this.z = 2.6 * (1 - k * k); this.air = mul(partTurn(side, 360 * (k - 1)), partTurn('S', 180 * (1 - k))) })
    this.clock.at(0.72, () => { this.z = 0; this.air = null; this.sqv = -9; this.land(x, y, 1.7); this.tell({ k: 'thud' }) })
    this.clock.act(0.72, 0.18, k => { this.z = Math.sin(k * Math.PI) * 0.16; this.jump = Math.sin(k * Math.PI) * 0.4 })
    this.clock.at(0.9, () => { this.z = this.jump = 0; this.sqv = -3; this.mood = null })
  }

  /** Works out a roll with the rules, then stages it. */
  private play(d: Dir) {
    const b = this.o.board, from = this.pos, to = roll(b, from, d), deg0 = this.d === d ? this.deg : 0
    this.fid = null; this.quiet = 0; this.mood = null; this.d = d; this.degV = 0
    if (!to) { this.bump(d, deg0); return }
    const before = this.match(from), home = atGoal(to, b.goal), x = to.x + 0.5, y = to.y + 0.5
    this.hist.push(from); this.pos = to
    if (home) { this.state = 'home'; this.queue = [] }
    this.tell({ k: 'roll' })
    const down = () => { this.at = to; this.deg = 0; this.slide = null }
    if (this.o.calm) { this.clock.act(0, 0.09, k => { this.slide = { d, k } }); this.clock.at(0.09, () => { down(); this.after(before, home) }); return }
    // Slowly up onto the edge, then it falls: the shape of a real tipping block. A die already leaning has less to climb.
    const T = TIME * (1 - (deg0 / 90) * 0.4), up = 0.56, edge = 47
    this.clock.act(0, T, k => { this.deg = k < up ? lerp(deg0, edge, 1 - (1 - k / up) ** 1.7) : lerp(edge, 90, ((k - up) / (1 - up)) ** 1.9) })
    this.clock.at(T, () => { down(); this.sqv = -8; this.land(x, y, 1.6); this.tell({ k: 'land' }); this.clock.freeze(0.035) })
    // It rocks back once before it settles.
    if (!home) { this.clock.act(T, 0.13, k => { this.d = d; this.deg = 5.5 * Math.sin(k * Math.PI) }); this.clock.at(T + 0.13, () => { this.deg = 0; this.sqv = -2 }) }
    this.clock.at(T + (home ? 0 : 0.13), () => this.after(before, home))
  }

  /** What the new square makes of it. */
  private after(before: number, home: boolean) {
    const p = this.pos, g = this.o.board.goal, now = this.match(p)
    this.warm = now
    if (now > before) { this.tell({ k: 'tick', now }); if (!home) this.bits.spray('star', 3 * now, g.x + 0.5, g.y + 0.5, 0.1, 1.2, ['#ffc83d', '#fff2b8'], 0.08, 0.5, 0.3) }
    if (home) this.home()
    else if (p.x === g.x && p.y === g.y) this.misfit()
  }

  /** Right square, wrong way up: it won't drop in. */
  private misfit() {
    const { x, y } = this.pos
    this.tell({ k: 'misfit' })
    if (this.o.calm) return
    this.bits.shout('Clack!', x + 0.5, y + 0.5, 1.6, 20, '#ffffff', 0.6); this.mood = 'scared'
    this.clock.act(0, 0.42, k => { this.yaw = Math.sin(k * Math.PI * 4) * 0.2 * (1 - k); this.z = Math.abs(Math.sin(k * Math.PI * 2)) * 0.07 * (1 - k) })
    this.clock.at(0.42, () => { this.yaw = 0; this.z = 0; this.mood = null })
  }

  /** Tips a little, meets a block or the side of the box, and falls back. */
  private bump(d: Dir, deg0: number) {
    const { x, y } = this.pos, [ux, uy] = STEP[d], inside = x + ux >= 0 && y + uy >= 0 && x + ux < this.n && y + uy < this.n, block = inside ? this.blocks[(y + uy) * this.n + x + ux] : undefined
    this.tell({ k: 'blocked' })
    if (this.o.calm) { this.deg = 0; return }
    this.clock.act(0, 0.09, k => { this.deg = lerp(deg0, 17, k * k) })
    this.clock.at(0.09, () => {
      this.clock.jolt(0.3); if (block) block.v += 7
      this.mood = 'squished'
      const X = x + 0.5 + ux * 0.5, Y = y + 0.5 + uy * 0.5
      this.bits.spray('star', 4, X, Y, 0.7, 1.5, ['#ffc83d', '#ffffff'], 0.08, 0.4); this.bits.spray('puff', 4, X, Y, 0.2, 0.7, ['#ffffff'], 0.08, 0.35)
    })
    this.clock.act(0.09, 0.15, k => { this.deg = 17 * (1 - k * k) })
    this.clock.at(0.24, () => { this.deg = 0; this.sqv = -5; this.land(x + 0.5, y + 0.5, 0.35) })
    this.clock.at(0.42, () => { this.mood = null })
  }

  /** On gold with both numbers right. Three stars get the leap and the spin; fewer get less. */
  private home() {
    const x = this.pos.x + 0.5, y = this.pos.y + 0.5, stars = clamp(this.o.stars(this.hist.length), 1, 3)
    if (this.o.calm) { this.sunk = 1; this.mood = 'happy'; this.tell({ k: 'home', stars }); this.bits.shout('Home!', x, y + this.stands.word[0], this.stands.word[1], 28, '#ffc83d', 1.2); return }
    const high = [0.35, 0.75, 1.15][stars - 1], fly = [0.2, 0.32, 0.5][stars - 1], turns = stars - 1
    this.clock.act(0.04, 0.08, k => { this.sq = -0.2 * Math.sin(k * Math.PI * 0.5); this.sqv = 0 }, () => { this.mood = 'happy' })
    this.clock.act(0.12, fly, k => { this.z = high * 4 * k * (1 - k) + 0.02; this.yaw = turns * Math.PI * 2 * ease(k) }, () => { this.tell({ k: 'leap' }); if (stars === 3) this.clock.slowdown(0.62, 0.32) })
    this.clock.act(0.12 + fly, 0.05, k => { this.z = 0; this.sunk = k })
    this.clock.at(0.17 + fly, () => {
      this.yaw = 0; this.sunk = 1; this.sqv = -9; this.glow = 1
      this.clock.freeze(0.085); this.land(x, y, 0.9 + stars * 0.45); this.clock.jolt(0.25 + stars * 0.25)
      this.bits.ring(x, y, 0.05, 0.7 + stars * 0.4, '#ffc83d', 0.5); this.bits.spray('star', 3 + stars * 4, x, y, 0.4, 1.6 + stars * 0.5, ['#ffc83d', '#fff2b8', '#ffffff'], 0.11, 0.9)
      if (stars === 3) this.bits.spray('paper', 34, x, y, 0.7, 2.7, PAPER, 0.11, 1.7)
      this.bits.shout(stars === 3 ? 'PERFECT!' : stars === 2 ? 'Home!' : 'Phew!', x, y + this.stands.word[0], this.stands.word[1], stars === 3 ? 34 : 28, '#ffc83d', 1.3); this.tell({ k: 'home', stars })
    })
  }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    if (!this.clock.busy) { const q = this.queue.shift(); this.clock.hurry = this.queue.length > 0; if (q && this.state === 'play') this.play(q) }
    for (let left = d; left > 0; left -= 0.012) this.springs(Math.min(left, 0.012))
    this.bits.update(d); this.live(dt); this.follow(dt)
    // Words are the last thing to go, a second or so after the last scene.
    this.awake = this.busy ? 1.5 : this.awake - dt
  }

  private springs(d: number) {
    this.sqv += (-this.sq * 380 - this.sqv * 15) * d; this.sq = clamp(this.sq + this.sqv * d, -0.32, 0.22)
    const { n, tiles } = this
    const pull = tiles.map((q, i) => { const c = i % n, r = Math.floor(i / n); let sum = 0, k = 0; for (const j of [c ? i - 1 : -1, c < n - 1 ? i + 1 : -1, r ? i - n : -1, r < n - 1 ? i + n : -1]) if (j >= 0) { sum += tiles[j].h; k++ } return sum / k - q.h })
    tiles.forEach((q, i) => { q.v += (-q.h * 95 + pull[i] * 420 - q.v * 8) * d; q.h += q.v * d })
    for (const b of Object.values(this.blocks)) { b.v += (-b.x * 700 - b.v * 10) * d; b.x = clamp(b.x + b.v * d, -0.2, 0.2) }
    // The lean under a press. It has to come back flat before it can go another way.
    if (this.clock.busy || this.state !== 'play') return
    if (this.want && this.want !== this.d && this.deg < 0.6) { this.d = this.want; this.deg = this.degV = 0 }
    const to = this.want === this.d && !this.o.calm ? 11 : 0
    this.degV += ((to - this.deg) * 330 - this.degV * 24) * d; this.deg += this.degV * d
    if (this.deg <= 0) { if (this.degV < -45) { this.sqv -= 2; this.tell({ k: 'drop' }) } this.deg = this.degV = 0 }
  }

  /** The glow, the blinks, the mirror, and what the sweet gets up to. */
  private live(d: number) {
    const rest = !this.busy && this.state === 'play' && !this.want, { calm } = this.o
    this.glow += ((this.state === 'home' ? 3 : this.warm) / 3 - this.glow) * (calm ? 1 : Math.min(1, d * 6))
    this.quiet = rest ? this.quiet + d : 0; this.bored += d
    if (rest && !calm && !this.fid && this.quiet > 2.6) this.fidget()
    if (this.fid) { this.fid.t += d; if (this.fid.t > this.fid.dur || !rest) { this.fid = null; this.quiet = Math.min(this.quiet, 1.2 - this.dice()) } }
    this.blink -= d; if (this.blink < -0.12) this.blink = 1.8 + this.dice() * 2.8
    const chess = this.aids?.chess ? 1 : 0
    if (this.state === 'play') for (const q of this.tiles) q.flip += (chess - q.flip) * (calm ? 1 : Math.min(1, d * 7))
    this.glass += (this.beside() - this.glass) * (calm ? 1 : Math.min(1, d * 7))
  }

  /** The mirror hangs beside the die, on the side with more room, so the die never stands in front of what it shows. */
  beside() { const x = this.at.x + 0.5, k = this.n / 4; return clamp(x + (x > this.n / 2 ? -1.12 : 1.12) * k, 0.85 * k, this.n - 0.85 * k) }

  private fidget() {
    const r = this.dice(), own = this.pastimes, k: Fidget['k'] = this.bored > 22 && r < 0.4 ? 'yawn' : this.bored > 6 && own.length && r > 0.45 ? own[Math.floor(this.dice() * own.length)] : r < 0.35 ? 'glance' : r < 0.7 ? 'nudge' : 'hop'
    this.fid = { k, t: 0, dur: { glance: 1, hop: 0.55, nudge: 1, yawn: 2.4, wool: 4.2, knit: 5.2, wave: 2.4 }[k], x: this.dice() * 2 - 1 }
    if (k === 'yawn') this.tell({ k: 'yawn' }); else if (k === 'hop') this.tell({ k: 'patter' }); else if (k === 'wool' || k === 'knit' || k === 'wave') this.tell({ k: 'pastime', what: k })
  }

  // ---------- the sweet ----------

  /** Where the sweet should stand now: behind the die while it pushes, beside it while you think, on top once it is home. */
  private post(): { key: string; x: number; y: number; z: number } {
    const { x, y } = this.at, up = this.stands, { reach } = up, b = this.o.board, g = b.goal, X = x + 0.5, Y = y + 0.5, [ux, uy] = STEP[this.d]
    if (this.state === 'home' && this.sunk) return { key: 'top', x: X, y: Y, z: H * 2 - DEEP * this.sunk }
    // On a block or on the side of the box, it stands up on it.
    const spot = (px: number, py: number) => { const cx = Math.floor(px), cy = Math.floor(py); return { x: px, y: Math.max(py, up.back), z: isFree(b, cx, cy) || cy < 0 ? 0 : cx < 0 || cx >= this.n ? up.side : cy >= this.n ? up.near : up.block } }
    if (this.deg > 0.5 || (this.pal.still < 0.12 && this.pal.key.startsWith('push'))) return { key: `push${this.d}`, ...spot(X + ux * (this.deg / 90 - reach), Y + uy * (this.deg / 90 - reach)) }
    // Beside it: where it last pushed from if that is left or right, but never on the gold square's number or the hint's arrow.
    const last = this.hist.at(-1), h = this.aids?.dir, ok = (s: number) => isFree(b, x + s, y) && !(g.x === x + s && g.y === y) && !(h && STEP[h][0] === s), first = last && last.x !== x ? last.x - x : -1, side = ok(first) ? first : ok(-first) ? -first : first
    return { key: `rest${x},${y},${side}`, ...spot(X + side * reach, Y + 0.12) }
  }
  private follow(d: number) {
    const p = this.pal; p.still = this.busy || this.deg > 0.5 ? 0 : p.still + d
    const to = this.post()
    if (!p.key || this.o.calm) { Object.assign(p, to, { k: 1 }); return }
    if (to.key !== p.key) {
      // A short way it runs; from the wrong side it jumps right over the die.
      const over = Math.hypot(to.x - p.x, to.y - p.y) > 1
      p.from = { x: p.x, y: p.y, z: p.z }; p.k = 0; p.high = to.key === 'top' ? 0.7 : over ? 1.05 : 0.16; p.dur = to.key.startsWith('push') ? 0.11 : to.key === 'top' ? 0.3 : 0.2; p.key = to.key
    }
    p.k = Math.min(1, p.k + (d * (this.clock.hurry ? 2.6 : 1)) / p.dur)
    const e = ease(p.k); p.x = lerp(p.from.x, to.x, e); p.y = lerp(p.from.y, to.y, e); p.z = lerp(p.from.z, to.z, e) + p.high * 4 * p.k * (1 - p.k)
  }

  // ---------- where the die is drawn ----------

  /** The die with everything on top of it: a tip, a spin, a scene in the air, a nudge from the sweet. */
  body() {
    const { x, y } = this.at, f = this.fid?.k === 'nudge' && !this.deg ? this.fid : null
    const d: Dir = f ? (this.pal.x < x + 0.5 ? 'E' : 'W') : this.d, deg = f ? 6 * Math.max(0, Math.sin((f.t / f.dur) * Math.PI * 3)) : this.deg
    let M = deg ? mul(partTurn(d, deg), this.at.R) : this.at.R
    if (this.air) M = mul(this.air, M)
    if (this.yaw) M = mul(spinZ(this.yaw), M)
    const a = (deg * Math.PI) / 180, [ux, uy] = STEP[d], along = H - H * Math.cos(a) + H * Math.sin(a) + (1 - 2 * H) * (deg / 90) + (this.slide?.k ?? 0)
    const tile = this.tiles[clamp(Math.round(y + (uy * deg) / 90), 0, this.n - 1) * this.n + clamp(Math.round(x + (ux * deg) / 90), 0, this.n - 1)], floor = tile.h * 0.4 + tile.z - this.sunk * DEEP
    return { at: [x + 0.5 + ux * along, y + 0.5 + uy * along, floor + this.z + H * (Math.sin(a) + Math.cos(a))] as Vec, floor, M }
  }

  cellAt(px: number, py: number) { return this.cam.cellAt(px, py) }
  /** Which way a tap on the canvas would roll, or null when it isn't beside the die. */
  dirAt(px: number, py: number) { return this.dirTo(this.cellAt(px, py)) }
  /** Which way a tap on a square would roll. */
  dirTo(i: number): Dir | null { return i < 0 ? null : DIRS.find(d => this.pos.x + STEP[d][0] === i % this.n && this.pos.y + STEP[d][1] === Math.floor(i / this.n)) ?? null }

  // ---------- painting ----------

  /** Fits the scene to a canvas. `draw` calls it too. */
  frame(w: number, h: number) { if (this.W !== w || this.Hh !== h) { this.W = w; this.Hh = h; this.cam = camera(this.n, w, h) } }

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    this.backdrop(c)
    const q = this.clock.shake ** 2, T = this.clock.t * 60
    c.translate(Math.sin(T * 1.7) * q * w * 0.03, Math.cos(T * 2.3) * q * w * 0.03)
    const { n, cam } = this, g = this.o.board.goal, b = this.body(), k = SKINS[this.o.skin % SKINS.length], jobs: { y: number; go: () => void }[] = []
    this.boxBack(c); this.mirror(c, b); this.floor(c)
    if (!this.hide) shadow(c, cam, b.at, b.M, H, Math.max(b.floor, -0.02) + 0.01, 0.3)
    for (const i of this.o.board.walls) jobs.push({ y: Math.floor(i / n) + 0.5, go: () => this.block(c, i) })
    jobs.push({ y: g.y + 0.04, go: () => this.sign(c) })
    if (this.want && !this.busy) this.ghost(c)
    if (!this.hide) jobs.push({ y: b.at[1], go: () => { drawDie(c, cam, b.at, b.M, H, b.floor + this.z, this.sq, k); this.lip(c) } })
    jobs.push({ y: this.pal.key === 'top' ? b.at[1] + 0.01 : this.pal.y, go: () => this.drawPal(c) })
    jobs.sort((x, y) => x.y - y.y).forEach(j => j.go())
    box(c, cam, -RIM, n + 0.02, n + RIM, n + RIM, -0.06, NEAR, BOX, 0.06)
    if (this.state === 'home') this.rays(c)
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    c.restore()
  }

  private back: { w: number; h: number; cv: HTMLCanvasElement } | null = null
  private backdrop(c: Ctx) {
    const { W: w, Hh: h } = this, { make } = this.o, paint = (c: Ctx) => {
      const [a, b] = SKY[this.o.dark ? 'night' : 'day'], g = c.createLinearGradient(0, 0, 0, h), r = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.7)
      g.addColorStop(0, a); g.addColorStop(1, b); r.addColorStop(0, this.o.dark ? '#ffffff22' : '#ffffff88'); r.addColorStop(1, '#ffffff00')
      c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = r; c.fillRect(0, 0, w, h)
    }
    if (!make) { paint(c); return }
    if (this.back?.w !== w || this.back.h !== h) { const cv = make(Math.ceil(w), Math.ceil(h)), q = cv.getContext('2d'); if (!q) return; paint(q); this.back = { w, h, cv } }
    c.drawImage(this.back.cv, 0, 0, w, h)
  }

  /** The box's bottom, its back wall and its two sides, which stand behind everything on the floor. */
  private boxBack(c: Ctx) {
    const { n, cam } = this, a = -RIM, b = n + RIM
    c.fillStyle = '#2a103022'; slab(c, cam, a - 0.1, a + 0.1, b + 0.25, b + 0.3, -0.4, 0.4); c.fill()
    box(c, cam, a, a, b, b, -0.32, -0.06, { top: '#5c1a30', front: mix(BOX.front, '#2a1030', 0.2), side: BOX.side }, 0.1)
    box(c, cam, a, a, b, 0, -0.06, wallHeight(n), BOX, 0.06)
    box(c, cam, a, 0, 0, b, -0.06, SIDE, BOX, 0.06); box(c, cam, n, 0, b, b, -0.06, SIDE, BOX, 0.06)
  }

  private floor(c: Ctx) {
    const { n, cam, tiles } = this, { goal } = this.o.board, aids = this.state === 'play' && !this.busy ? this.aids : null, beat = this.o.calm ? 0.85 : 0.7 + 0.3 * Math.sin(this.clock.t * 4)
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), q = tiles[i], z = q.z + q.h * 0.4, g = 0.02, odd = (x + y) % 2
      if (q.z < -0.9) continue
      if (z > 0.015) { slab(c, cam, x + g, y + g, x + 1 - g, y + 1 - g, z - 0.1); c.fillStyle = '#cfa468'; c.fill() }
      slab(c, cam, x + g, y + g, x + 1 - g, y + 1 - g, z); c.fillStyle = q.flip > 0.01 ? mix(TILES[odd], odd ? '#b9a2ff' : '#ffffff', clamp(q.flip * 2 - 0.5, 0, 1)) : TILES[odd]; c.fill()
      if (z < -0.01) { c.globalAlpha = Math.min(0.3, -z * 1.4); c.fillStyle = '#5a2040'; c.fill(); c.globalAlpha = 1 }
      if (x === goal.x && y === goal.y) this.socket(c, x, y, z)
      else if (this.state === 'play' && !this.busy && isFree(this.o.board, x, y) && distance({ x, y }, this.pos) === 1) { slab(c, cam, x + 0.1, y + 0.1, x + 0.9, y + 0.9, z + 0.004, 0.16); c.strokeStyle = '#ffffff'; c.globalAlpha = 0.75; c.lineWidth = cam.p(x, y).f * 0.035; c.stroke(); c.globalAlpha = 1 }
      const need = aids?.from?.find(f => f.x === x && f.y === y)
      if (need) {
        const f = cam.p(x, y).f
        slab(c, cam, x + 0.07, y + 0.07, x + 0.93, y + 0.93, z + 0.006, 0.16); c.strokeStyle = '#138a66'; c.lineWidth = f * 0.06; c.setLineDash([f * 0.02, f * 0.11]); c.stroke(); c.setLineDash([])
        pips(c, cam, need.top, cam.world(x + 0.5, y + 0.5, z), [1, 0, 0], [0, 1, 0], 0.36, '#138a66')
      }
      if (aids?.dir && x === this.pos.x + STEP[aids.dir][0] && y === this.pos.y + STEP[aids.dir][1]) {
        const [ux, uy] = STEP[aids.dir], P = (u: number, v: number) => cam.p(x + 0.5 + ux * u - uy * v, y + 0.5 + uy * u + ux * v, z + 0.01)
        c.globalAlpha = beat; line(c, cam.p(x, y).f * 0.1, '#4a2fc4', () => { for (const [p, q2] of [[P(-0.26, 0), P(0.26, 0)], [P(0.04, -0.2), P(0.26, 0)], [P(0.04, 0.2), P(0.26, 0)]]) { c.moveTo(p.x, p.y); c.lineTo(q2.x, q2.y) } }); c.globalAlpha = 1
      }
    }
  }

  /** The gold square: a hole just the die's size, with the number that has to be on top painted in it. It warms as more of the goal matches. */
  private socket(c: Ctx, x: number, y: number, z: number) {
    const { cam } = this, h = H + 0.035, X = x + 0.5, Y = y + 0.5, R = this.o.board.goal.R, t = top(R), beat = this.o.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.t * 3.4), [r, d] = FRAME[t]
    slab(c, cam, x + 0.01, y + 0.01, x + 0.99, y + 0.99, z + 0.006, 0.14); c.fillStyle = '#ffc83d'; c.fill()
    slab(c, cam, X - h, Y - h, X + h, Y + h, z + 0.006, 0.12); c.fillStyle = '#a86f00'; c.fill(); c.save(); c.clip()
    slab(c, cam, X - h, Y - h, X + h, Y + h, z - 0.12, 0.12); c.fillStyle = mix('#e8a917', '#fff0a8', clamp(this.glow, 0, 1) * (0.55 + beat * 0.4)); c.fill(); c.restore()
    pips(c, cam, t, cam.world(X, Y, z - 0.12), on(R, r), on(R, d), h * 0.86, '#5c3a00')
    if (this.glow > 0.2) { slab(c, cam, x + 0.01, y + 0.01, x + 0.99, y + 0.99, z + 0.008, 0.14); c.strokeStyle = '#fff6c9'; c.globalAlpha = clamp(this.glow * (0.4 + beat * 0.5), 0, 1); c.lineWidth = cam.p(X, Y).f * 0.06; c.stroke(); c.globalAlpha = 1 }
  }
  /** The socket's near edge, in front of a die that has dropped in. */
  private lip(c: Ctx) {
    if (!this.sunk || this.z > 0.1) return
    const { cam } = this, g = this.o.board.goal, q = this.tiles[g.y * this.n + g.x], z = q.z + q.h * 0.4 + 0.006, y = g.y + 0.5 + H + 0.02
    poly(c, [cam.p(g.x + 0.05, y, z), cam.p(g.x + 0.95, y, z), cam.p(g.x + 0.95, g.y + 0.99, z), cam.p(g.x + 0.05, g.y + 0.99, z)]); c.fillStyle = '#ffc83d'; c.fill()
  }
  /** A small gold board at the socket's far edge, with the number that has to be behind the die. */
  private sign(c: Ctx) {
    const { cam } = this, g = this.o.board.goal, q = this.tiles[g.y * this.n + g.x], z = q.z + q.h * 0.4, x = g.x + 0.5, y = g.y + 0.03
    if (q.z < -0.5) return
    box(c, cam, x - 0.27, y - 0.06, x + 0.27, y, z, z + 0.3, { top: '#fff0a8', front: '#ffc83d', side: '#d99a00' }, 0.05)
    pips(c, cam, far(g.R), cam.world(x, y, z + 0.15), [1, 0, 0], [0, 0, -1], 0.15, '#5c3a00')
  }

  private block(c: Ctx, i: number) {
    const { cam } = this, b = this.blocks[i], x = (i % this.n) + b.x, y = Math.floor(i / this.n), q = this.tiles[i], z = b.z + q.z + q.h * 0.4, m = 0.07
    if (b.z > 4 || q.z < -0.9) return
    box(c, cam, x + m, y + m, x + 1 - m, y + 1 - m, z, z + BLOCK, WOOD, 0.09)
    slab(c, cam, x + 0.22, y + 0.22, x + 0.78, y + 0.78, z + BLOCK, 0.1); c.strokeStyle = WOOD.front; c.lineWidth = cam.p(x, y).f * 0.05; c.stroke()
  }

  private drawPal(c: Ctx) {
    const p = this.pal, { cam } = this, { calm } = this.o, g = this.o.board.goal, f = this.fid, t = calm ? 0 : this.clock.t, z = p.z + (p.key === 'top' ? this.z : 0) + this.jump, q = cam.p(p.x, p.y, z), s = cam.p(p.x, p.y, 0.02)
    const push = p.key.startsWith('push') && this.deg > 0.5, strain = push && this.deg < 48, party = this.state === 'home' || (this.state === 'cant' && this.mood === 'happy')
    const mood: Mood = this.mood ?? (push ? (strain ? 'brave' : 'happy') : f?.k === 'yawn' ? 'sleep' : f?.k === 'nudge' ? 'brave' : this.state === 'play' && this.warm === 2 ? 'happy' : 'ok')
    const hop = f?.k === 'hop' ? Math.abs(Math.sin((f.t / f.dur) * Math.PI * 3)) * 9 : party && !calm ? Math.abs(Math.sin(t * 6)) * 7 : 0, busy = strain || f?.k === 'nudge'
    // It watches the die come down, then the gold, or whatever caught its eye.
    const lx = f?.k === 'glance' ? f.x : g.x + 0.5 - p.x, ly = f?.k === 'glance' ? -0.2 : this.mood === 'terror' ? -4 : g.y + 0.5 - p.y, l = Math.max(1, Math.hypot(lx, ly))
    if (p.key !== 'top' && p.z < 0.2) { c.globalAlpha = 0.25; ball(c, s.x, s.y, s.f * 0.17, s.f * 0.08, '#2a1030'); c.globalAlpha = 1 }
    const u = (q.f / 100) * SWEET, side = busy ? (push ? STEP[this.d][0] : Math.sign(this.at.x + 0.5 - p.x)) : 0
    c.save(); c.translate(q.x, q.y); c.scale(u, u); c.translate(0, -hop); c.rotate(side * 0.3)
    if (busy) c.scale(1.08, 0.92 + Math.sin(t * 40) * 0.015); else if (!calm) c.scale(1 - Math.sin(t * 3) * 0.015, 1 + Math.sin(t * 3) * 0.02)
    drawSweet(c, SKINS[this.o.skin % SKINS.length].sweet, { mood, look: { x: lx / l, y: ly / l, shut: this.blink < 0 && !calm }, t, kick: !calm && (p.k < 1 || busy) ? Math.sin(t * 26) : 0, up: party || (p.high > 0.6 && p.k < 1) ? 1 : busy ? 0.45 : 0 })
    c.restore()
  }

  /** Where the die would land, and the numbers it would show. */
  private ghost(c: Ctx) {
    const to = this.want && roll(this.o.board, this.pos, this.want)
    if (!to) return
    c.save(); c.globalAlpha = 0.5; drawDie(c, this.cam, [to.x + 0.5, to.y + 0.5, H], to.R, H, 0, 0, GHOST); c.restore()
  }

  /** Light standing up out of the socket's edges. */
  private rays(c: Ctx) {
    if (this.sunk < 1 || this.o.calm) return
    const { cam } = this, g = this.o.board.goal, x = g.x + 0.5, y = g.y + 0.5
    c.globalAlpha = 0.5
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + this.clock.t * 0.5, p = cam.p(x + Math.cos(a) * 0.52, y + Math.sin(a) * 0.52, 0), q = cam.p(x + Math.cos(a) * 0.75, y + Math.sin(a) * 0.75, 0.5 + 0.2 * Math.sin(this.clock.t * 5 + i * 2)); line(c, p.f * 0.05, '#fff2b8', () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) }) }
    c.globalAlpha = 1
  }

  /** The mirror on the back wall. It slides along beside the die and shows it from behind, with a tag of the number it has to show. */
  private mirror(c: Ctx, b: { at: Vec; M: Mat }) {
    const { cam, n } = this, y = 0.001, k = n / 4, H2 = wallHeight(n), want = far(this.o.board.goal.R)
    for (let i = 0; i < n; i++) { poly(c, ([[i + 0.08, 0.2], [i + 0.92, 0.2], [i + 0.92, H2 - 0.14], [i + 0.08, H2 - 0.14]] as const).map(([x, z]) => cam.p(x, y, z))); c.fillStyle = BOX.side; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1 }
    const mid = cam.p(this.glass, y, 0.86 * k), R = mid.f * 0.68 * k
    line(c, mid.f * 0.07, '#e8a917', () => { const p = cam.p(0, y, H2 - 0.04), q = cam.p(n, y, H2 - 0.04); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) })
    ball(c, mid.x + 2, mid.y + 4, R * 1.15, R * 1.09, '#5c1a3055'); ball(c, mid.x, mid.y, R * 1.14, R * 1.08, '#e8a917'); ball(c, mid.x, mid.y - R * 0.02, R * 1.07, R * 1.01, '#ffd968')
    c.save(); c.beginPath(); c.ellipse(mid.x, mid.y, R, R * 0.94, 0, 0, 7); c.clip()
    c.fillStyle = '#d3f0f8'; c.fillRect(mid.x - R, mid.y - R, R * 2, R * 2); c.fillStyle = '#efd8a9'; c.fillRect(mid.x - R, mid.y + R * 0.26, R * 2, R)
    if (!this.hide && b.at[2] < 1.8) {
      // Swap near and far, as a mirror does, and look at the die almost straight on.
      const F: Mat = [[1, 0, 0], [0, -1, 0], [0, 0, 1]]
      c.save(); c.translate(mid.x - R * 0.75, mid.y - R * 0.68); LOOKING.fit(R * 1.5, R * 1.5, [[0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]])
      drawDie(c, LOOKING, [0.5 + (b.at[0] - this.at.x - 0.5) * 0.5, 0.5, 0.42 + (b.at[2] - H) * 0.6], mul(F, b.M), 0.42, 0, this.sq, SKINS[this.o.skin % SKINS.length])
      c.restore()
    }
    c.globalAlpha = 0.4; line(c, R * 0.12, '#ffffff', () => { c.moveTo(mid.x - R * 0.8, mid.y + R * 0.1); c.lineTo(mid.x - R * 0.2, mid.y - R * 0.86) }); line(c, R * 0.05, '#ffffff', () => { c.moveTo(mid.x - R * 0.6, mid.y + R * 0.2); c.lineTo(mid.x + R * 0.02, mid.y - R * 0.84) }); c.restore()
    // The tag turns green when the mirror shows its number.
    const hit = far(this.pos.R) === want, u = R * 0.36, tx = mid.x + (this.at.x + 0.5 > n / 2 ? -1 : 1) * R * 1.42, ty = mid.y + R * 0.2
    c.fillStyle = hit ? '#138a66' : '#a86f00'; c.beginPath(); c.roundRect(tx - u, ty - u * 0.84, u * 2, u * 2, u * 0.4); c.fill()
    c.fillStyle = hit ? '#5fe0b4' : '#ffc83d'; c.beginPath(); c.roundRect(tx - u, ty - u, u * 2, u * 2, u * 0.4); c.fill()
    for (const [px, py] of TAG[want]) ball(c, tx + px * u * 0.54, ty + py * u * 0.54, u * 0.2, u * 0.2, '#2a1f5c')
  }
}
/** The mirror's own camera: near and nearly level. */
const LOOKING = new Cam(1, 1.25, 7)
/** The tag's pips as a die shows them in a mirror, upright. */
const TAG: Record<number, readonly (readonly [number, number])[]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }
