import { seeded } from '../lib/rng'
import { DIRS, innerWalls, stops, trace, type Board, type Step } from '../lib/robots'
import type { Ctx } from './chaserArt'
import { BRICK, BRICK_SIDE, COLORS, drawBrick, drawBumper, drawDoor, drawPad, drawPortal, drawRobot, drawStar, doorArrow, DUST, outline, restPose, shade0, spotRing, THICK, tint, TOP, WALL, type Face, type Mood, type Pose, bubble } from './robotArt'
import { Bits } from './show/bits'
import { Cam } from './show/camera'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { slab } from './show/solids'

/**
 * Robots in a toy room you look down into (docs/feel/games-1-rebuild.md,
 * Robots): the robots are little boxes on wheels, the walls are low bricks,
 * and the four pieces are real things. The rules (src/lib/robots.ts) decide
 * every slide first and this only stages it, so the state is always right
 * already. `go` slides a robot, `pick` and `undo` do what they say, `update`
 * moves time on, `draw` paints a frame and `tell` reports each moment, so the
 * page can play its sound and say its lines.
 *
 * Nothing here touches the page, so robotShow.test.ts can play whole boards
 * and hold every robot on screen against the rules. A move made while the last
 * one is still playing waits its turn and hurries it along.
 */

export type Stop = 'wall' | 'robot' | 'door' | 'pad'
export type Tell =
  /** A slide starts: the state has changed. */
  | { k: 'go'; i: number; dir: number; cells: number }
  /** It can't move that way, and strains against what stops it. */
  | { k: 'strain'; i: number; dir: number; shut: boolean }
  /** It comes to a stop against something. `hit` is the robot it ran into, or -1. */
  | { k: 'stop'; i: number; on: Stop; hit: number; cells: number }
  /** A piece did its thing. */
  | { k: 'piece'; how: 'bump' | 'door' | 'warp' | 'pad' }
  | { k: 'pick'; i: number }
  /** Zip is on the star and jumps with it. */
  | { k: 'home' }
  /** Zip and a robot that helped high-five. */
  | { k: 'five'; i: number }
  | { k: 'undo' }

export interface Options {
  board: Board
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** A canvas to keep the backdrop on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement
  /** Start with these robots and this one picked (How to play). */
  at?: readonly number[]
  sel?: number
  /** One moment held still, for How to play with reduced motion. */
  pose?: 'home'
}

/** The hints, painted on the floor. */
export interface Aids {
  /** Squares lit yellow (the first two hints). */
  glow: readonly number[]
  /** The robot to move next and its way (the last hint). */
  next: { robot: number; dir: number } | null
}

/** How far the camera leans back from straight down, and how far away it is. Steeper than Roll's, so low walls hide less. */
const TILT = 0.9, FAR = 2.4
/** Seconds: the lean back before a slide. */
const WIND = 0.08
const TILES = { day: ['#fff4e4', '#f3dfc2'], night: ['#5a4152', '#4a3344'] }, SKY = { day: ['#ffe4d1', '#f7b9a0'], night: ['#4a2440', '#24122a'] }
const BASE = { day: { top: '#d8a57a', side: '#a8714a' }, night: { top: '#6b4058', side: '#45283a' } }
const PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b']
/** The back wall is a little taller than the rest: nothing stands behind it. */
const BACK = 0.3

/** How tall the canvas should be for a width. */
export const showHeight = (w: number) => Math.round(w * 0.74)
const camera = (n: number, w: number, h: number) => {
  const cam = new Cam(n, TILT, FAR), a = -THICK - 0.06, b = n + THICK + 0.06
  cam.fit(w, h, [[a, b, -0.12], [b, b, -0.12], [a, a, BACK + 0.02], [b, a, BACK + 0.02], [a + 0.6, 0.5, TOP + 0.4], [b - 0.6, 0.5, TOP + 0.4]])
  return cam
}
/** Where a point of the room is on the canvas, in percent: a square's middle at height z (0 is the floor). For bubbles and the How to play hand. */
export function spotAt(n: number, cell: number, z = 0) {
  const w = 1000, h = showHeight(w), q = camera(n, w, h).p((cell % n) + 0.5, Math.floor(cell / n) + 0.5, z)
  return { left: (q.x / w) * 100, top: (q.y / h) * 100 }
}
/** How long a speech bubble stays up, in seconds. */
const SAY = 1.5

/** A robot as the show moves it: its pose, the springs that wobble it, a face it pulls for a moment, and what it is saying. */
interface Bot extends Pose { pv: number; rv: number; vx: number; vy: number; vz: number; spinV: number; blinkIn: number; hop: number; hopT: number; moving: boolean; expr: Face | null; exprFor: number; say: { text: string; t: number } | null }
/** A run of bricks along one edge, and how it shakes. */
interface Wall { x1: number; y1: number; x2: number; y2: number; h: number; along: 'x' | 'y'; dx: number; dy: number; v: number; d: number; key: string }
interface Skid { x1: number; y1: number; x2: number; y2: number; t: number }

export class RobotShow {
  o: Options
  /** The truth: where every robot is, and the places before. */
  pos: number[]
  hist: number[][] = []
  sel: number
  state: 'play' | 'home' = 'play'
  protected aids: Aids = { glow: [], next: null }
  protected moods: (Mood | null)[] = []
  protected readonly clock = new Clock()
  protected readonly bits: Bits
  protected cam: Cam
  protected dice = seeded(11)
  protected queue: { i: number; d: number }[] = []
  protected bots: Bot[]
  protected walls: Wall[] = []
  /** Each piece's own springs: a bumper's twang, a door's swing and rattle, a portal's pulse, a pad's stretch. */
  protected fx: { a: number; v: number; b: number; sx: number; sy: number }[]
  protected skids: Skid[] = []
  protected star = { z: 0.3, up: 0, spin: 0, on: -1 }
  protected spots = 1
  /** The robot a scene is turning (Zip's spin at home), which doesn't turn back by itself. */
  protected driving = -1
  protected awake = 1
  protected waited = 0
  protected W = 1
  protected Hh = 1

  constructor(o: Options) {
    this.o = o
    const b = o.board, n = b.n
    this.pos = [...(o.at ?? b.robots)]; this.sel = o.sel ?? 0
    this.cam = camera(n, 1, 1); this.bits = new Bits(this.dice)
    this.bots = this.pos.map((c, i) => ({ ...restPose(i, c, n), pv: 0, rv: 0, vx: 0, vy: 0, vz: 0, spinV: 0, blinkIn: 1 + i * 0.7, hop: 0, hopT: 0, moving: false, expr: null, exprFor: 0, say: null }))
    this.fx = b.pieces.map(() => ({ a: 0, v: 0, b: 0, sx: 1, sy: 1 }))
    this.build()
    this.setLook(!!o.dark, !!o.calm)
    if (o.pose === 'home') { this.state = 'home'; this.star.on = 0 }
  }

  /** Bricks along every wall: the border and the inner ones, two to a square. */
  protected build() {
    const b = this.o.board, n = b.n, half = THICK / 2, add = (along: 'x' | 'y', at: number, from: number, h: number, key: string) => {
      for (let k = 0; k < 2; k++) {
        const s = from + k * 0.5 + 0.015, e = from + k * 0.5 + 0.485
        if (along === 'x') this.walls.push({ x1: s, x2: e, y1: at - half, y2: at + half, h, along, dx: 0, dy: 0, v: 0, d: 0, key })
        else this.walls.push({ x1: at - half, x2: at + half, y1: s, y2: e, h, along, dx: 0, dy: 0, v: 0, d: 0, key })
      }
    }
    for (let k = 0; k < n; k++) {
      add('x', -half, k, BACK, `b0:${k}`); add('x', n + half, k, WALL, `b2:${k}`)
      add('y', -half, k, WALL, `b3:${k}`); add('y', n + half, k, WALL, `b1:${k}`)
    }
    // The four corners, so the border meets.
    for (const [x, y, h] of [[-half, -half, BACK], [n + half, -half, BACK], [-half, n + half, WALL], [n + half, n + half, WALL]] as const) this.walls.push({ x1: x - half, x2: x + half, y1: y - half, y2: y + half, h, along: 'x', dx: 0, dy: 0, v: 0, d: 0, key: 'corner' })
    for (const w of innerWalls(n, b.walls)) {
      const r = Math.floor(w.cell / n), c = w.cell % n
      if (w.side === 'r') add('y', c + 1, r, WALL, `${w.cell}r`); else add('x', r + 1, c, WALL, `${w.cell}d`)
    }
  }

  // ---------- small helpers ----------

  get busy() { return this.clock.busy || this.queue.length > 0 }
  get n() { return this.o.board.n }
  /** With reduced motion there is nothing to repaint once everything has settled. */
  get resting() { return !!this.o.calm && this.awake <= 0 }
  protected tell(e: Tell) { this.awake = 1; this.o.tell?.(e) }
  protected xy(c: number) { return [(c % this.n) + 0.5, Math.floor(c / this.n) + 0.5] as const }

  /** The theme or the motion setting changed: carry on with the board as it stands. */
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.back = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.awake = 1 }
  setAids(a: Aids) { this.aids = a; this.awake = 1 }
  /** The page's feelings for each robot. Null is its own resting face. */
  setMoods(m: readonly (Mood | null)[]) { this.moods = [...m]; this.awake = 1 }
  /** The squares the picked robot can stop on. */
  get reach() { return this.state === 'play' ? stops(this.n, this.o.board.walls, this.pos, this.sel, this.o.board.pieces) : [] }

  // ---------- what the player does ----------

  /** Picks a robot: its spots light up and it gives a little hop. */
  pick(i: number) {
    if (this.state !== 'play' || i < 0 || i >= this.pos.length) return
    this.sel = i; this.awake = 1; this.waited = 0
    // A little hop that keeps out of the clock, so it never holds up a move.
    if (!this.o.calm && !this.busy) this.bots[i].hopT = 0.24
    this.tell({ k: 'pick', i })
  }

  /** Sends robot i sliding in direction d. One made while the last is still playing waits, and hurries it along. */
  go(i: number, d: number) {
    if (this.state !== 'play') return
    if (this.clock.busy) { if (this.queue.length < 2) this.queue.push({ i, d }); this.clock.hurry = true; return }
    this.play(i, d)
  }

  /** One move back. False when there is nothing to undo. */
  undo() {
    if (this.state !== 'play' || !this.hist.length) return false
    // Whatever was still playing is dropped: the state already counts it, so go back from there.
    this.still(); this.pos = this.hist.pop()!; this.place()
    this.tell({ k: 'undo' })
    return true
  }

  /** Drops every scene and puts each robot down where it stands. */
  protected still() {
    this.clock.clear(); this.queue = []; this.clock.hurry = false; this.bits.clear(); this.skids = []; this.driving = -1
    this.fx.forEach(f => { f.a = f.v = f.b = 0; f.sx = f.sy = 1 })
    for (const w of this.walls) w.dx = w.dy = w.v = 0
    if (this.state === 'play') { this.star.up = 0; this.star.on = -1 }
  }
  protected place() {
    this.bots.forEach((b, i) => { const [x, y] = this.xy(this.pos[i]); Object.assign(b, { x, y, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1, size: 1, pv: 0, rv: 0, vx: 0, vy: 0, vz: 0, hop: 0, hopT: 0, arm: 0, spinV: 0, moving: false, expr: null, exprFor: 0 }) })
  }

  /** A robot says something: a bubble that springs up over its head and rides along with it. */
  say(i: number, text: string) {
    const b = this.bots[i]
    if (!b) return
    b.say = { text, t: 0 }; this.awake = 1
  }

  /** A face for a moment, over whatever the page has chosen. */
  protected pull(b: Bot, f: Face, s: number) { b.expr = f; b.exprFor = s }
  /** A squash along the way it is going (dc, dr): flatter that way, fatter the others. `k` above 0 squashes, below 0 stretches. */
  protected squash(b: Bot, dc: number, dr: number, k: number) {
    const fat = 1 + k * 0.55
    b.lx = dc; b.ly = dr
    if (dc) { b.sx = 1 - k; b.sy = fat; b.sz = fat } else if (dr) { b.sy = 1 - k; b.sx = fat; b.sz = fat } else { b.sz = 1 - k; b.sx = b.sy = fat }
    b.vx = b.vy = b.vz = 0
  }

  // ---------- the scenes ----------

  /** Works out a slide with the rules, then stages it. */
  protected play(i: number, d: number) {
    const b = this.o.board, n = this.n, from = this.pos.slice(), t = trace(n, b.walls, from, i, d, b.pieces), bot = this.bots[i]
    this.waited = 0
    if (t.to === from[i]) { this.strain(i, d, !!t.path[0].shut, t.path[0].door); return }
    const np = from.slice(); np[i] = t.to
    this.hist.push(from); this.pos = np; this.sel = i
    const home = i === 0 && t.to === b.target, D = DIRS[t.dir], cells = t.path.filter(s => s.event !== 'warp-out').length - 1
    // What stopped it: the robot ahead, a shut door, a pad, or else a wall.
    const ahead = t.to + D.dr * n + D.dc, hit = b.walls[t.to] & D.bit ? -1 : np.findIndex((p, j) => j !== i && p === ahead), end = t.path[t.path.length - 1]
    const on: Stop = hit >= 0 ? 'robot' : end.shut ? 'door' : end.event === 'pad' ? 'pad' : 'wall'
    if (home) { this.state = 'home'; this.queue = [] }
    if (!this.o.calm) this.spots = 0
    this.tell({ k: 'go', i, dir: d, cells })
    if (this.o.calm) {
      this.clock.act(0, 0.1, k => { const p = this.along(t.path, k * (t.path.length - 1)); bot.x = p[0]; bot.y = p[1] })
      this.clock.at(0.1, () => {
        // Each piece still says what it did, so it can be heard.
        for (const st of t.path) {
          if (st.door != null && !st.shut) this.tell({ k: 'piece', how: 'door' })
          if (st.event === 'bump' || st.event === 'pad') this.tell({ k: 'piece', how: st.event })
          if (st.event === 'warp-in') this.tell({ k: 'piece', how: 'warp' })
        }
        this.land(i, t.dir, on, hit, cells, end); if (home) this.home()
      })
      return
    }
    // It leans back into the start, a little squashed, wheels already spinning.
    const D0 = DIRS[d]
    bot.spinV = 45; bot.moving = true; bot.lx = D0.dc; bot.ly = D0.dr; bot.expr = null
    this.clock.act(0, WIND, k => { const e = ease(k); bot.pitch = 0.2 * D0.dr * e; bot.roll = -0.2 * D0.dc * e; this.squash(bot, D0.dc, D0.dr, 0.12 * e) })
    this.skid(bot.x, bot.y, d)
    // The slide is one smooth run along the path: it speeds up over the first quarter, then keeps going. A portal is a stretch of path spent shrinking into one hole and popping out of the other.
    const steps = t.path, at = [0]
    for (let k = 1; k < steps.length; k++) at.push(at[k - 1] + (steps[k].event === 'warp-out' ? 1.6 : 1))
    const L = at[at.length - 1], T = 0.1 + 0.05 * L
    const share = (k: number) => (k < 0.25 ? (2 * k * k) / 0.875 : (k - 0.125) / 0.875), when = (s: number) => { const u = s / L; return T * (u < 0.125 / 0.875 ? Math.sqrt((u * 0.875) / 2) : u * 0.875 + 0.125) }
    const wall = on === 'wall' || on === 'door'
    this.clock.act(WIND, T, k => {
      const s = share(k) * L, j = Math.max(1, at.findIndex(v => v >= s - 1e-9)), u = clamp((s - at[j - 1]) / (at[j] - at[j - 1]), 0, 1)
      const st = steps[j], prev = steps[j - 1], speed = clamp(k / 0.25, 0, 1)
      if (st.event === 'warp-out') {
        const inn = u < 0.5, c = inn ? prev.cell : st.cell, [x, y] = this.xy(c), q = inn ? 1 - u * 2 : u * 2 - 1
        bot.x = x; bot.y = y; bot.size = 0.1 + 0.9 * (inn ? ease(q) : out(q)); bot.z = inn ? -0.25 * (1 - q) : Math.sin(q * Math.PI) * 0.3
      } else {
        const [x0, y0] = this.xy(prev.cell), [x1, y1] = this.xy(st.cell), dc = Math.sign(x1 - x0), dr = Math.sign(y1 - y0)
        bot.x = lerp(x0, x1, u); bot.y = lerp(y0, y1, u); bot.size = 1; bot.z = 0
        // Stretched the way it goes, the more so the faster; leaning back less as it gets going.
        this.squash(bot, dc, dr, -0.2 * speed); bot.pitch = 0.2 * dr * (1 - speed) - 0.05 * dr * speed; bot.roll = -0.2 * dc * (1 - speed) + 0.05 * dc * speed
      }
      // A long run into a wall: it sees it coming.
      if (wall && cells >= 3 && k > 0.6) this.pull(bot, 'scared', 0.2)
    })
    steps.forEach((st, k) => {
      const tt = WIND + when(at[k]), p = st.piece != null ? b.pieces[st.piece] : null
      if (st.door != null && !st.shut) this.clock.at(tt + 0.02, () => { this.fx[st.door!].v += 9; this.tell({ k: 'piece', how: 'door' }) })
      if (!p) return
      if (st.event === 'bump') this.clock.at(tt, () => {
        this.fx[st.piece!].v += 14; this.tell({ k: 'piece', how: 'bump' })
        const [x, y] = this.xy(st.cell); this.bits.ring(x, y, 0.12, 0.5, '#ffc83d', 0.3)
        bot.rv += 3; this.pull(bot, 'wow', 0.3)
      })
      if (st.event === 'warp-in') this.clock.at(tt, () => { this.fx[st.piece!].b = 1; this.tell({ k: 'piece', how: 'warp' }); this.pull(bot, 'wow', 0.4) })
      if (st.event === 'warp-out') this.clock.at(tt - 0.05, () => { this.fx[st.piece!].b = 1 })
      if (st.event === 'pad') this.clock.at(tt, () => { const f = this.fx[st.piece!]; f.sx = 1 + Math.abs(D.dc) * 0.35; f.sy = 1 + Math.abs(D.dr) * 0.35; this.tell({ k: 'piece', how: 'pad' }) })
    })
    this.clock.at(WIND + T, () => { this.land(i, t.dir, on, hit, cells, end); if (home) this.home() })
  }

  /** A point along a path, `s` steps in. */
  protected along(path: Step[], s: number) {
    const k = Math.min(path.length - 1, Math.floor(s)), u = s - k, a = this.xy(path[k].cell), b = this.xy(path[Math.min(path.length - 1, k + 1)].cell)
    return path[Math.min(path.length - 1, k + 1)].event === 'warp-out' ? (u < 0.5 ? a : b) : [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]
  }

  /** Two dark marks where its wheels bit the floor. */
  protected skid(x: number, y: number, d: number) {
    if (this.o.calm) return
    const D = DIRS[d], ox = -D.dr * 0.3, oy = D.dc * 0.3
    for (const s of [-1, 1]) this.skids.push({ x1: x + ox * s - D.dc * 0.3, y1: y + oy * s - D.dr * 0.3, x2: x + ox * s + D.dc * 0.1, y2: y + oy * s + D.dr * 0.1, t: 0 })
    if (this.skids.length > 12) this.skids.splice(0, this.skids.length - 12)
    this.bits.spray('puff', 3, x - D.dc * 0.35, y - D.dr * 0.35, 0.05, 0.5, ['#ffffff'], 0.07, 0.35, 0.1)
  }

  /** The slide is over: what it ran into feels it. */
  protected land(i: number, d: number, on: Stop, hit: number, cells: number, end: Step) {
    const bot = this.bots[i], D = DIRS[d], [x, y] = this.xy(this.pos[i])
    bot.x = x; bot.y = y; bot.z = 0; bot.size = 1; bot.spinV = 0; bot.moving = false
    this.tell({ k: 'stop', i, on, hit, cells })
    if (this.o.calm) return
    const big = clamp(0.5 + cells * 0.15, 0.6, 1.3)
    // It keeps going in its top half for a moment: the lean forward springs back past upright.
    bot.pitch = 0; bot.roll = 0; bot.pv = -3.2 * big * D.dr; bot.rv = 3.2 * big * D.dc
    if (on === 'pad') { this.squash(bot, 0, 0, 0.28); return }
    // Flat against whatever stopped it, a short freeze, then it wobbles back like jelly.
    this.squash(bot, D.dc, D.dr, 0.3 * big)
    this.clock.freeze(0.06)
    if (on === 'robot') {
      const o = this.bots[hit]
      // Both rock and squash; the one that was hit jumps and winces.
      this.squash(o, D.dc, D.dr, 0.22 * big); o.rv += 3.5 * D.dc * big; o.pv -= 3.5 * D.dr * big; o.hopT = 0.24
      this.pull(o, 'ouch', 0.35); this.pull(bot, 'ouch', 0.3)
      this.bits.spray('star', 5, x + D.dc * 0.5, y + D.dr * 0.5, 0.4, 1.2, ['#ffc83d', '#ffffff'], 0.07, 0.45)
      this.bits.ring(x + D.dc * 0.5, y + D.dr * 0.5, 0.35, 0.35, '#ffffff', 0.25)
      return
    }
    if (on === 'door' && end.door != null) { this.fx[end.door].b = 1; this.fx[end.door].a = 0.12 }
    else this.jolt(this.pos[i], d, big)
    if (cells >= 2) this.pull(bot, 'ouch', 0.35)
    const X = x + D.dc * 0.5, Y = y + D.dr * 0.5
    this.bits.spray('puff', Math.round(3 + 3 * big), X, Y, 0.12, 0.8 * big, [DUST, '#ffffff'], 0.08, 0.45, 0.2)
    this.bits.spray('chip', Math.round(2 + 2 * big), X, Y, 0.15, 1.2 * big, [BRICK, BRICK_SIDE], 0.045, 0.5)
  }

  /** The bricks of the wall on side d of a cell jolt one after another. */
  protected jolt(cell: number, d: number, big: number) {
    const n = this.n, r = Math.floor(cell / n), c = cell % n, D = DIRS[d]
    // The border stands still (it is painted once); only the walls inside the room shake.
    if (r + D.dr < 0 || r + D.dr >= n || c + D.dc < 0 || c + D.dc >= n) { this.clock.jolt(0.08 * big); return }
    const key = d === 1 ? `${cell}r` : d === 2 ? `${cell}d` : d === 3 ? `${cell - 1}r` : `${cell - n}d`
    this.walls.filter(w => w.key === key).forEach((w, k) => { w.d = k * 0.05; w.v += 1.3 * big * (D.dc || D.dr) })
    this.clock.jolt(0.12 * big)
  }

  /** It can't move: it pushes at what stops it, face screwed up, wheels spinning. */
  protected strain(i: number, d: number, shut: boolean, door?: number) {
    const bot = this.bots[i], D = DIRS[d]
    this.tell({ k: 'strain', i, dir: d, shut })
    if (this.o.calm) return
    bot.spinV = 60; this.pull(bot, 'strain', 0.5)
    if (shut && door != null) { this.fx[door].b = 1; this.fx[door].a = 0.12 }
    this.clock.act(0, 0.36, k => {
      const push = Math.sin(Math.min(1, k * 3) * Math.PI * 0.5) * (1 - Math.max(0, k - 0.75) * 4)
      bot.pitch = -0.14 * D.dr * push + Math.sin(k * 70) * 0.012; bot.roll = 0.14 * D.dc * push + Math.sin(k * 63) * 0.012
      this.squash(bot, D.dc, D.dr, 0.1 * push)
    }, () => { this.bits.spray('puff', 4, bot.x - D.dc * 0.35, bot.y - D.dr * 0.35, 0.05, 0.6, ['#ffffff', DUST], 0.06, 0.35, 0.12) })
    this.clock.at(0.36, () => { bot.roll = 0; bot.pitch = 0; bot.pv = 1.6 * D.dr; bot.rv = -1.6 * D.dc; bot.spinV = 0; bot.vx = bot.vy = bot.vz = 0 })
  }

  /** Zip on the star: it jumps, the star goes up with it, and whoever helped gets a high five. */
  protected home() {
    const z = this.bots[0], helpers = this.helpers()
    this.star.on = 0
    if (this.o.calm) { this.tell({ k: 'home' }); helpers.forEach(i => this.tell({ k: 'five', i })); return }
    this.driving = 0
    // Down into a crouch, up stretched tall, a full turn in the air, and down into a jelly squash.
    this.clock.act(0.12, 0.1, k => { this.squash(z, 0, 0, 0.25 * ease(k)) }, () => { this.pull(z, 'happy', 9) })
    this.clock.act(0.22, 0.62, k => {
      z.z = 1.05 * 4 * k * (1 - k); z.yaw = Math.PI * 2 * ease(k); this.star.up = z.z
      this.squash(z, 0, 0, k < 0.5 ? -0.18 * (1 - k * 2) : 0)
    }, () => this.tell({ k: 'home' }))
    this.clock.at(0.5, () => {
      const [x, y] = this.xy(this.pos[0])
      this.bits.ring(x, y, 1.1, 0.9, '#ffc83d', 0.5); this.bits.spray('star', 12, x, y, 1.2, 2, ['#ffc83d', '#fff2b8', '#ffffff'], 0.09, 0.9)
      this.bits.shout('Home!', x, y, 1.9, 30, '#ffc83d', 1.4)
    })
    this.clock.at(0.84, () => { z.z = 0; z.yaw = 0; this.driving = -1; this.star.up = 0; this.squash(z, 0, 0, 0.32); this.clock.freeze(0.06); this.land0(z) })
    helpers.forEach((h, k) => {
      const o = this.bots[h], at = 1.05 + k * 0.45, [zx] = this.xy(this.pos[0]), [hx] = this.xy(this.pos[h]), side = hx < zx ? 1 : -1
      this.clock.act(at, 0.42, q => {
        o.hop = Math.sin(q * Math.PI) * 0.32; o.arm = Math.sin(Math.min(1, q * 1.6) * Math.PI * 0.5); o.armSide = side; o.blush = Math.sin(q * Math.PI)
        z.arm = o.arm; z.armSide = -side; z.blush = o.blush
        this.squash(o, 0, 0, q < 0.5 ? -0.15 : 0)
      }, () => this.pull(o, 'happy', 9))
      this.clock.at(at + 0.21, () => {
        const [x, y] = this.xy(this.pos[h]); this.bits.spray('star', 7, x + side * 0.3, y, 0.95, 1.4, ['#ffc83d', '#ffffff'], 0.07, 0.6); this.bits.ring(x + side * 0.3, y, 0.9, 0.35, '#ffffff', 0.3)
        this.bits.shout('High five!', x, y, 1.6, 20, COLORS[h][0], 1); this.tell({ k: 'five', i: h })
      })
      this.clock.at(at + 0.42, () => { o.hop = 0; o.arm = 0; z.arm = 0; o.blush = z.blush = 0; this.squash(o, 0, 0, 0.25); this.land0(o) })
    })
    this.clock.at(1.05 + helpers.length * 0.45, () => { this.bits.spray('paper', 26, this.bots[0].x, this.bots[0].y, 0.8, 2.4, PAPER, 0.1, 1.6) })
  }
  /** A puff where something lands from a hop. */
  protected land0(b: Bot) { this.bits.spray('puff', 4, b.x, b.y + 0.2, 0.03, 0.6, ['#ffffff'], 0.07, 0.35, 0.3) }

  /** Every robot but Zip that moved on this board. */
  helpers() {
    const all = [...this.hist, this.pos], start = all[0]
    return this.pos.map((_, j) => j).filter(j => j > 0 && all.some(p => p[j] !== start[j]))
  }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    if (!this.clock.busy) { const q = this.queue.shift(); this.clock.hurry = this.queue.length > 0; if (q && this.state === 'play') this.play(q.i, q.d) }
    for (let left = d; left > 0; left -= 0.012) this.springs(Math.min(left, 0.012))
    this.bits.update(d); this.live(dt, d)
    this.awake = this.busy || this.bots.some(b => b.say) ? 1.5 : this.awake - dt
  }

  protected springs(d: number) {
    const sp = (x: number, v: number, k: number, c: number) => v + (-x * k - v * c) * d
    for (const b of this.bots) {
      b.pv = sp(b.pitch, b.pv, 300, 11); b.pitch = clamp(b.pitch + b.pv * d, -0.45, 0.45)
      b.rv = sp(b.roll, b.rv, 300, 11); b.roll = clamp(b.roll + b.rv * d, -0.45, 0.45)
      // Jelly: soft and springy, so a squash wobbles two or three times before it settles.
      b.vx = sp(b.sx - 1, b.vx, 420, 9); b.sx = clamp(b.sx + b.vx * d, 0.55, 1.5)
      b.vy = sp(b.sy - 1, b.vy, 420, 9); b.sy = clamp(b.sy + b.vy * d, 0.55, 1.5)
      b.vz = sp(b.sz - 1, b.vz, 420, 9); b.sz = clamp(b.sz + b.vz * d, 0.55, 1.5)
      b.spin += b.spinV * d
    }
    for (const f of this.fx) { f.v = sp(f.a, f.v, 260, 6); f.a += f.v * d; f.b = Math.max(0, f.b - d * 3); f.sx += (1 - f.sx) * Math.min(1, d * 5); f.sy += (1 - f.sy) * Math.min(1, d * 5) }
    for (const w of this.walls) {
      if (w.d > 0) { w.d -= d; continue }
      const o = w.along === 'x' ? 'dy' : 'dx', other = w.along === 'x' ? 'dx' : 'dy'
      w.v = sp(w[o], w.v, 700, 12); w[o] = clamp(w[o] + w.v * d, -0.06, 0.06); w[other] = 0
    }
  }

  /** Blinks, faces, eyes, fidgets while you think, speech bubbles, and the skid marks fading. */
  protected live(dt: number, d: number) {
    const calm = !!this.o.calm, rest = !this.busy && this.state === 'play'
    this.waited = rest ? this.waited + dt : 0
    this.spots += ((rest ? 1 : 0) - this.spots) * (calm ? 1 : Math.min(1, dt * 14))
    this.star.spin += calm ? 0 : dt * 1.6
    this.bots.forEach((b, i) => {
      b.t += dt
      if (b.hopT > 0) { b.hopT = Math.max(0, b.hopT - dt); const q = 1 - b.hopT / 0.24; b.hop = Math.sin(q * Math.PI) * 0.12; if (!b.hopT) { b.hop = 0; if (!calm) this.squash(b, 0, 0, 0.16) } }
      b.blinkIn -= dt; b.lid = b.blinkIn < 0 && !calm ? 1 : 0; if (b.blinkIn < -0.12) b.blinkIn = 1.6 + this.dice() * 3
      if (b.exprFor > 0) { b.exprFor -= d; if (b.exprFor <= 0) b.expr = null }
      b.mood = b.expr ?? this.moods[i] ?? (this.state === 'home' ? 'happy' : 'idle')
      // Eyes: where it is going while it moves; otherwise Zip on the star, the others on the picked robot, or on Zip.
      const [x, y] = this.xy(this.pos[i]), to = this.state === 'home' ? [x, y + 1] : i === 0 && this.o.board.target >= 0 ? this.xy(this.o.board.target) : this.xy(this.pos[this.sel !== i ? this.sel : 0])
      b.look = b.moving ? [b.lx, b.ly] : this.state === 'home' ? [0, 1] : [to[0] - x, to[1] - y]
      if (this.driving !== i) b.yaw += (0 - b.yaw) * (calm ? 1 : Math.min(1, d * 10))
      if (!b.moving) b.spinV *= Math.max(0, 1 - dt * 6)
      if (b.say) { b.say.t += dt; if (b.say.t > SAY) b.say = null }
      // Pip fidgets with a wobble; Bop sways as it dozes.
      if (!calm && rest && i === 2 && this.dice() < dt * 0.3) { b.vx += 2.2; b.vz -= 1.6 }
      if (!calm && rest && b.mood === 'sleepy') b.roll = Math.sin(b.t * 1.4) * 0.05
    })
    this.skids.forEach(s => { s.t += d }); this.skids = this.skids.filter(s => s.t < 1.4)
    if (!this.busy && this.state === 'play') { this.star.up = 0; this.star.on = -1 }
  }

  // ---------- where things are ----------

  /** A robot's pose as it is painted, for tests and the page. */
  pose(i: number): Readonly<Pose> { return this.bots[i] }
  /** The robot under a point of the canvas, nearest first, or -1. */
  robotAt(px: number, py: number) {
    const order = this.bots.map((_, i) => i).sort((a, b) => this.bots[b].y - this.bots[a].y)
    for (const i of order) { const h = outline(this.cam, this.bots[i]); if (inside(h, px, py)) return i }
    return -1
  }
  cellAt(px: number, py: number) { return this.cam.cellAt(px, py) }
  /** Fits the scene to a canvas. `draw` calls it too. */
  frame(w: number, h: number) { if (this.W !== w || this.Hh !== h) { this.W = w; this.Hh = h; this.cam = camera(this.n, w, h) } }

  // ---------- painting ----------

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    this.backdrop(c)
    // A jolt shakes the whole room, floor included.
    const q = this.clock.shake ** 2, T = this.clock.t * 60
    if (q > 0.0001) { c.translate(Math.sin(T * 1.7) * q * w * 0.02, Math.cos(T * 2.3) * q * w * 0.02); this.backdrop(c) }
    const { cam, n } = this, b = this.o.board, t = this.clock.t, calm = !!this.o.calm, dark = !!this.o.dark
    // Things lying on the floor.
    b.pieces.forEach((p, k) => {
      if (p.kind === 'portal') { drawPortal(c, cam, p.a, n, t, this.fx[k].b, calm); drawPortal(c, cam, p.b, n, t + 1.3, this.fx[k].b, calm) }
      else if (p.kind === 'pad') drawPad(c, cam, p.cell, n, this.fx[k].sx, this.fx[k].sy, calm ? 0 : t)
      else if (p.kind === 'door') doorArrow(c, cam, p.cell, n, p.dir)
    })
    for (const s of this.skids) { const a = cam.p(s.x1, s.y1, 0.004), e = cam.p(s.x2, s.y2, 0.004); c.globalAlpha = 0.35 * (1 - s.t / 1.4); c.strokeStyle = dark ? '#1a0a14' : '#5a3a2a'; c.lineWidth = a.f * 0.06; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(e.x, e.y); c.stroke() }
    c.globalAlpha = 1
    this.marks(c, false)
    for (const bt of this.bots) shade0(c, cam, bt.x, bt.y, 0.34 * bt.size, bt.z + bt.hop)
    const [sx, sy] = this.xy(Math.max(0, b.target)), star = b.target >= 0 && this.star.on < 0
    if (star) shade0(c, cam, sx, sy, 0.16, this.star.z, 0.18)
    // Everything that stands, from the back to the front.
    const jobs: { y: number; go: () => void }[] = []
    for (const wl of this.walls) if (!still(wl)) jobs.push({ y: wl.along === 'x' ? (wl.y1 + wl.y2) / 2 : wl.y2 - 0.25, go: () => this.brick(c, wl) })
    b.pieces.forEach((p, k) => {
      if (p.kind === 'bumper') jobs.push({ y: Math.floor(p.cell / n) + 0.5, go: () => drawBumper(c, cam, p.cell, n, p.slant, this.fx[k].a) })
      if (p.kind === 'door') { const D = DIRS[p.dir], y = Math.floor(p.cell / n) + 0.5 + D.dr * 0.5; jobs.push({ y: y + 0.01, go: () => drawDoor(c, cam, p.cell, n, p.dir, this.fx[k].a, this.fx[k].b * Math.sin(t * 60), 0.9) }) }
    })
    this.bots.forEach((bt, i) => jobs.push({ y: bt.y + 0.02, go: () => {
      // A slow breath, so nobody is ever quite still.
      const breath = calm || bt.moving ? 0 : Math.sin(bt.t * 2.2 + i * 2) * 0.018
      drawRobot(c, cam, { ...bt, z: bt.z + bt.hop, sz: bt.sz * (1 + breath), sx: bt.sx * (1 - breath * 0.5) }, calm); if (this.state === 'home' && i === 0) this.starAt(c)
    } }))
    if (star) jobs.push({ y: sy + 0.01, go: () => drawStar(c, cam, sx, sy, this.star.z + (calm ? 0 : Math.sin(t * 2.2) * 0.03), this.star.spin) })
    jobs.sort((a, e) => a.y - e.y).forEach(j => j.go())
    // The spots and hints again, on top, faint: what stands in front never hides where a robot can go.
    this.marks(c, true)
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    this.bubbles(c, w)
    c.restore()
  }

  /** What the robots are saying, over their heads, springing in and fading out. */
  protected bubbles(c: Ctx, w: number) {
    const calm = !!this.o.calm, px = clamp((w / 358) * 13, 10, 16)
    for (const [i, b] of this.bots.entries()) {
      if (!b.say) continue
      const t = b.say.t, q = this.cam.p(b.x, b.y, (TOP + 0.24) * b.size * b.sz + b.z + b.hop + (this.state === 'home' && i === 0 ? 0.45 : 0))
      const pop = calm ? 1 : t < 0.5 ? 1 - Math.exp(-t * 11) * Math.cos(t * 26) : 1, fade = clamp((SAY - t) / 0.25, 0, 1)
      bubble(c, q.x, q.y, b.say.text, px, Math.max(0.05, pop), fade, !!this.o.dark, COLORS[i][1], w)
    }
  }

  protected brick(c: Ctx, wl: Wall) { drawBrick(c, this.cam, wl.x1 + wl.dx, wl.y1 + wl.dy, wl.x2 + wl.dx, wl.y2 + wl.dy, wl.h, wl.y1 > this.n ? 0.4 : 0.55) }

  /** The star riding on Zip's head. */
  protected starAt(c: Ctx) {
    const z = this.bots[0]
    drawStar(c, this.cam, z.x, z.y, z.z + z.hop + TOP + 0.32, this.star.spin * 2, 1.15)
  }

  /** Hint squares, the trails and the spots where the picked robot can stop, the ring round it, and the arrow of the last hint. */
  protected marks(c: Ctx, over: boolean) {
    if (this.state !== 'play') return
    const { cam, n } = this, b = this.o.board, a = this.spots, beat = this.o.calm ? 0 : Math.sin(this.clock.t * 5), col = COLORS[this.sel][0], k = over ? 0.55 : 1
    if (a < 0.02) return
    for (const g of this.aids.glow) tint(c, cam, g, n, '#ffc83d', 0.55 * a * k)
    if (!over) {
      // Faint trails, bending through bumpers and jumping through portals.
      c.globalAlpha = 0.3 * a; c.strokeStyle = col
      for (const s of this.reach) {
        const path = trace(n, b.walls, this.pos, this.sel, s.dir, b.pieces).path
        c.lineWidth = cam.p(0, 0).f * 0.12; c.beginPath()
        path.forEach((st, j) => { const [x, y] = this.xy(st.cell), p = cam.p(x, y, 0.01); if (j === 0 || st.event === 'warp-out') c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y) })
        c.stroke()
      }
      c.globalAlpha = 1
      const { x, y } = this.bots[this.sel], f = cam.p(x, y).f
      slab(c, cam, x - 0.44, y - 0.44, x + 0.44, y + 0.44, 0.012, 0.2); c.strokeStyle = this.o.dark ? '#ffffff' : '#2a1f5c'; c.lineWidth = f * 0.05; c.globalAlpha = a; c.stroke(); c.globalAlpha = 1
    }
    for (const s of this.reach) spotRing(c, cam, s.to, n, col, beat, a * k)
    const nx = this.aids.next
    if (nx && nx.robot < this.pos.length) {
      const [x, y] = this.xy(this.pos[nx.robot]), D = DIRS[nx.dir], P = (u: number, v: number) => cam.p(x + D.dc * u - D.dr * v, y + D.dr * u + D.dc * v, 0.015), f = cam.p(x, y).f
      c.globalAlpha = (0.75 + 0.25 * beat) * a * (over ? 0.7 : 1)
      slab(c, cam, x - 0.46, y - 0.46, x + 0.46, y + 0.46, 0.014, 0.2); c.strokeStyle = '#ffc83d'; c.lineWidth = f * 0.06; c.setLineDash([f * 0.08, f * 0.06]); c.stroke(); c.setLineDash([])
      c.fillStyle = '#ffc83d'; c.beginPath(); const p1 = P(0.58, 0), p2 = P(0.92, 0), l = P(0.7, -0.16), r = P(0.7, 0.16)
      c.moveTo(p2.x, p2.y); c.lineTo(l.x, l.y); c.lineTo(r.x, r.y); c.closePath(); c.fill()
      c.strokeStyle = '#ffc83d'; c.lineWidth = f * 0.08; c.beginPath(); c.moveTo(P(0.5, 0).x, P(0.5, 0).y); c.lineTo(p1.x, p1.y); c.stroke()
      c.globalAlpha = 1
    }
  }

  protected back: { w: number; h: number; cv: HTMLCanvasElement; cam: Cam } | null = null
  protected backdrop(c: Ctx) {
    const { W: w, Hh: h } = this, { make } = this.o, paint = (q: Ctx) => {
      const [a, b] = SKY[this.o.dark ? 'night' : 'day'], g = q.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, a); g.addColorStop(1, b); q.fillStyle = g; q.fillRect(0, 0, w, h)
      // What never moves is painted once: the floor, and the back and side walls, which stand behind everything.
      q.lineCap = q.lineJoin = 'round'; this.floor(q)
      for (const wl of this.walls) if (still(wl)) this.brick(q, wl)
    }
    if (!make) { paint(c); return }
    if (this.back && this.back.cam !== this.cam) this.back = null
    if (this.back?.w !== w || this.back.h !== h) { const cv = make(Math.ceil(w), Math.ceil(h)), q = cv.getContext('2d'); if (!q) return; paint(q); this.back = { w, h, cv, cam: this.cam } }
    c.drawImage(this.back.cv, 0, 0, w, h)
  }

  /** The room's floor: a thick base under polished tiles. */
  protected floor(c: Ctx) {
    const { n, cam } = this, dark = !!this.o.dark, base = BASE[dark ? 'night' : 'day'], tiles = TILES[dark ? 'night' : 'day'], e = THICK + 0.06
    // The base's front edge, under the front wall.
    const fr = [cam.p(-e, n + e, 0), cam.p(n + e, n + e, 0), cam.p(n + e, n + e, -0.12), cam.p(-e, n + e, -0.12)]
    c.beginPath(); fr.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = base.side; c.fill()
    slab(c, cam, -e, -e, n + e, n + e, 0, 0.1); c.fillStyle = base.top; c.fill()
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), odd = (x + y) % 2, g = 0.015
      slab(c, cam, x + g, y + g, x + 1 - g, y + 1 - g, 0.002, 0.08); c.fillStyle = tiles[odd]; c.fill()
      // The polish: a soft light along each tile's far edge.
      slab(c, cam, x + 0.12, y + 0.1, x + 0.88, y + 0.15, 0.003, 0.025); c.fillStyle = '#ffffff'; c.globalAlpha = dark ? 0.07 : 0.5; c.fill(); c.globalAlpha = 1
    }
    // Where the inner walls stand: a darker line of mortar.
    for (const w of this.walls) if (w.key !== 'corner' && !w.key.startsWith('b')) { slab(c, cam, w.x1 - 0.01, w.y1 + 0.02, w.x2 + 0.01, w.y2 + 0.05, 0.003, 0.03); c.fillStyle = '#2a103033'; c.fill() }
  }
}

/** The back and side walls and their corners never move, and nothing ever stands in front of them. */
const still = (w: Wall) => w.key.startsWith('b0') || w.key.startsWith('b1') || w.key.startsWith('b3') || (w.key === 'corner' && w.h === BACK)

/** Whether a point is inside a convex outline. */
function inside(h: readonly { x: number; y: number }[], x: number, y: number) {
  let s = 0
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], k = Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x))
    if (k === 0) continue
    if (s === 0) s = k; else if (k !== s) return false
  }
  return true
}

