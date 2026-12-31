import { clamp, ease, lerp } from './show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type V3 } from './show/solid3d'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from './buddies/body'
import { castPainter } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'
import { doneRows, dragCommits, dragDistance, isSolved, lineToGap, type Dir, type Size } from '../lib/slide'

/**
 * Slide's wooden toy tray in 3D (models: src/lab/blender/slide.py). The page
 * owns the game; this shows the board it is given and says what a finger
 * asked for. A push is physics: the block at the front shoots off and the rest
 * follow and knock into it one after another, or into each other when you drag.
 * Pi lives in the gap.
 */
/** What the page may want to play a sound for. `tone` is the block's own, 0 to 1, and `k` how hard, 0 to 1. */
export type SlideNoise = 'scrape' | 'knock' | 'land' | 'home' | 'hop' | 'duck' | 'peep'
/** The game as the page has it. */
export interface SlideView {
  /** Another number for another shuffle. */
  id: number; n: Size; board: readonly number[]; moves: number
  /** Whether a block may show that it's home. Not in Maths mode while the values are hidden: it would give one away. */
  tells: boolean
  /** Maths mode: the picture of each block's sum, by block, painted by the page. */
  sums: boolean
  newBest: boolean
}
/** Seconds between two blocks of a pushed row setting off. */
const GAP = 0.045, WIDE = 4.2, TOP = 0.45
/** Colours go by the row a block belongs in, as on the flat board. */
const PAINT = ['#6fd3ff', '#ff8fb8', '#ffc83d', '#4fd6a8', '#c9b8ff']
export const INK = ['#0b4a68', '#7a1744', '#6b3f00', '#0d5240', '#3a2a7c']
const DAY: Mood = { ...LIGHT, top: rgb('#d5f3e8'), low: rgb('#bfe9dc') }, NIGHT: Mood = { ...DARK, top: rgb('#57407a'), low: rgb('#6b5591') }

interface Block {
  v: number; tone: number
  /** Where it is, how fast it goes, how high, and how long until it's dropped in. */
  x: number; z: number; vx: number; vz: number; y: number; vy: number; wait: number
  /** Which way it was last knocked, and how it tips and squashes from it. */
  ax: 0 | 1; tip: number; tv: number; sq: number; sv: number
  /** Seconds since its hop, since it got home and since it shook its head. Below 0 they're still to come. */
  hop: number; home: number; shake: number
  /** When it last made a sound. */
  rang: number
}
interface Push { ids: number[]; way: readonly [number, number]; t: number }
interface Finger { at: V3; pos: number | null; line: ReturnType<typeof lineToGap>; moved: boolean; far: number; v: number; t: number; x: number; y: number }
interface Bit { at: V3; v: V3; t: number; s: string; c: string; k: number; long: number }

export class SlideShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  on?: (what: SlideNoise, tone: number, k: number) => void
  /** A finger asked for the block at `pos` to be pushed. */
  onTry?: (pos: number) => void
  /** A tap once it's all over. */
  onOver?: () => void
  private n: Size = 3; private id = -1; private board: readonly number[] = []; private solved = false; private tells = true; private sums = false; private best = false
  private blocks: Block[] = []; private push: Push | null = null; private bits: Bit[] = []; private cheered: number[] = []; private finger: Finger | null = null
  private t = 0; private night = -1; private still = 0; private since = 0; private gap = 0
  /** Pi in its hole: how far up it is, which hole, and how long it stays down. */
  private up = 0; private uv = 0; private hole = 0; private down = 0
  /** Seconds since the last move of a solve, or 0. */
  private dance = 0
  private readonly lens = new Lens(); private ratio = 1; private high = 400
  constructor(view: SlideView, private readonly rng: () => number = Math.random) { this.pi.led = true; this.pi.room = 0; this.show(view) }

  // ---------- the game, as the page tells it ----------
  /** Shows this game. One move on from the last picture is pushed; anything else is laid out new. */
  show(g: SlideView) {
    if (this.tells !== g.tells || this.sums !== g.sums) { this.still = 0; this.tells = g.tells; this.sums = g.sums }
    this.best = g.newBest
    if (g.id !== this.id || g.n !== this.n) { this.id = g.id; this.lay(g, g.moves === 0 && !this.pi.calm); return }
    if (g.board.every((v, i) => v === this.board[i])) return
    // The gap goes to wherever the push began.
    const p = g.board.indexOf(0), line = lineToGap([...this.board], this.n, p)
    if (!line) { this.lay(g, false); return }
    const ids = line.cells.map(q => this.board[q]).reverse(), was = this.board, dragged = this.push?.ids[0] === ids[0] && this.finger === null && this.of(ids[0]).away > this.size * 0.12
    this.board = g.board; this.gap = p; this.still = 0
    if (!dragged) { this.of(ids[0]).b.sv -= 1.6; this.on?.('scrape', this.of(ids[0]).b.tone, ids.length / 4) }
    this.shove(ids, line.dir)
    // Pi ducks before the first block gets there, and comes up where the last one was.
    if (this.down <= 0) this.on?.('duck', 0, 1); this.down = Math.max(this.down, 0.2 + ids.length * 0.03)
    const rows = doneRows([...g.board], this.n), fresh = rows.filter(q => !this.cheered.includes(q)); this.cheered.push(...fresh)
    for (const b of this.blocks) {
      const at = g.board.indexOf(b.v)
      if (at === b.v - 1 && was[at] !== b.v) b.home = -0.16
      if (fresh.includes(Math.floor(at / this.n))) b.hop = -0.22 - (at % this.n) * 0.07
    }
    if (isSolved([...g.board])) { this.solved = true; this.dance = 1e-6; this.wave(0.3, 0.07) } else if (fresh.length) this.feel('star')
  }
  private lay(g: SlideView, drop: boolean) {
    this.n = g.n; this.board = g.board; this.push = this.finger = null; this.bits = []; this.cheered = doneRows([...g.board], g.n); this.solved = isSolved([...g.board]); this.dance = this.solved ? 9 : 0; this.since = this.still = 0; this.pi.crown = this.solved
    this.gap = this.hole = g.board.indexOf(0); this.up = this.uv = 0; this.down = drop ? 0.75 : 0
    this.blocks = g.board.flatMap((v, p) => {
      if (!v) return []
      const [x, z] = this.cell(p)
      return [{ v, tone: this.rng(), x, z, vx: 0, vz: 0, y: drop ? 3.4 : 0, vy: 0, wait: drop ? ((p % g.n) + Math.floor(p / g.n)) * 0.045 + this.rng() * 0.05 : 0, ax: 0 as const, tip: 0, tv: 0, sq: 0, sv: 0, hop: 9, home: 9, shake: 9, rang: -1 }]
    })
    this.feel(this.solved ? 'proud' : 'happy')
  }
  /** Something about the picture changed: draw it again even if everybody rests. */
  wake() { this.still = 0 }
  /** That one can't move. */
  refuse(v: number) { const b = this.blocks.find(q => q.v === v); if (b) { b.shake = 0; this.still = 0; if (!this.solved) this.feel('oops') } }
  /** Every block hops in turn, corner to corner. */
  private wave(first: number, gap: number) { for (const b of this.blocks) { const p = b.v - 1; b.hop = -first - (Math.floor(p / this.n) + (p % this.n)) * gap } }
  private get size() { return WIDE / this.n }
  private cell(p: number): readonly [number, number] { const c = this.size, m = (this.n - 1) / 2; return [((p % this.n) - m) * c, (Math.floor(p / this.n) - m) * c] }
  private of(v: number) { const b = this.blocks.find(q => q.v === v)!, [x, z] = this.cell(this.board.indexOf(v)); return { b, away: Math.hypot(b.x - x, b.z - z) } }
  private feel(f: Feel) { this.pi.set(f); this.since = 0 }
  private shove(ids: number[], dir: Dir) { this.push = { ids, way: ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const)[dir], t: 0 } }

  // ---------- fingers. x and y go from 0 to 1 across the picture ----------
  private under(x: number, y: number): V3 { const e = this.lens.eye, q = this.lens.under(x, y, [0, 0, 0]), k = (TOP * this.size - e[1]) / (q[1] - e[1]); return [e[0] + (q[0] - e[0]) * k, TOP * this.size, e[2] + (q[2] - e[2]) * k] }
  /** The cell under a point of the picture. */
  cellAt(x: number, y: number): number | null { const p = this.under(x, y), c = Math.floor((p[0] + WIDE / 2) / this.size), r = Math.floor((p[2] + WIDE / 2) / this.size); return c < 0 || r < 0 || c >= this.n || r >= this.n ? null : r * this.n + c }
  /** Where a cell's top is in the picture, for a button to lie over it: left, top, right, bottom. */
  boxOf(p: number, aspect = this.ratio) {
    this.aim(aspect); const [x, z] = this.cell(p), h = this.size / 2, all = [[-h, -h], [h, -h], [-h, h], [h, h]].map(([a, b]) => this.lens.see([x + a, TOP * this.size, z + b]))
    return [Math.min(...all.map(q => q.x)), Math.min(...all.map(q => q.y)), Math.max(...all.map(q => q.x)), Math.max(...all.map(q => q.y))] as const
  }
  press(x: number, y: number, t: number) {
    this.still = 0; if (this.finger) return
    if (this.solved) { this.onOver?.(); return }
    const at = this.under(x, y), pos = this.cellAt(x, y), line = pos === null ? null : lineToGap([...this.board], this.n, pos)
    if (pos === this.gap) { this.feel('giggle'); this.on?.('peep', 0, 1); this.uv += 3 }
    this.finger = { at, pos, line, moved: false, far: 0, v: 0, t, x, y }
  }
  drag(x: number, y: number, t: number) {
    const f = this.finger; if (!f) return
    this.still = 0
    if (!f.moved && Math.hypot((x - f.x) * this.ratio, y - f.y) * this.high > 6) { f.moved = true; if (f.line) this.shove(f.line.cells.map(q => this.board[q]).reverse(), f.line.dir) }
    if (!f.moved || !f.line || !this.push) return
    const p = this.under(x, y), w = this.push.way, far = dragDistance((p[0] - f.at[0]) * w[0] + (p[2] - f.at[2]) * w[1], this.size), dt = Math.max(1, t - f.t)
    f.v = f.v * 0.4 + ((far - f.far) / dt) * 0.6; f.far = far; f.t = t
    if (far > this.size * 0.1) { if (this.down <= 0) this.on?.('duck', 0, 1); this.down = Math.max(this.down, 0.12) }
  }
  /** Lets go. Answers with the way a swipe went, when it wasn't on a block that can move. */
  drop(x: number, y: number): Dir | null {
    const f = this.finger; this.finger = null; this.still = 0
    if (!f) return null
    if (!f.moved) { if (f.pos !== null && f.pos !== this.gap) this.onTry?.(f.pos); return null }
    const px = this.lens.see([0, 0, 0]).s * this.high
    if (f.line) { if (f.pos !== null && dragCommits(f.far * px, this.size * px, f.v * px)) this.onTry?.(f.pos); else this.push = null; return null }
    const dx = (x - f.x) * this.ratio * this.high, dy = (y - f.y) * this.high
    return Math.max(Math.abs(dx), Math.abs(dy)) < 24 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
  }
  cancel() { this.finger = this.push = null }

  // ---------- time ----------
  get resting() { return this.pi.calm && this.still > 0.8 }
  get quiet() { return !this.solved && this.still > 2.5 }
  doze(asleep: boolean) { this.still = 0; if (!this.solved) this.feel(asleep ? 'sleep' : 'wait') }
  update(real: number) {
    const { pi } = this, calm = pi.calm; this.t += real; this.still += real; this.since += real
    const sky = +this.dark; if (this.night < 0) this.night = sky; if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-3 * real)) }
    if (calm) this.place(real); else { const steps = Math.max(1, Math.ceil(real * 240)); for (let i = 0; i < steps; i++) this.step(real / steps) }
    for (const b of this.bits) { b.t += real; b.v = [b.v[0], b.v[1] - 6 * real, b.v[2]]; b.at = [b.at[0] + b.v[0] * real, b.at[1] + b.v[1] * real, b.at[2] + b.v[2] * real] }
    this.bits = this.bits.filter(b => b.t < b.long)
    if (this.since > 1.5 && !this.solved && pi.feel !== 'wait' && pi.feel !== 'sleep') this.feel('wait')
    // Pi goes down in one hole and comes up in the other.
    this.down -= real; const shown = this.down <= 0 && !(this.finger?.moved && this.finger.far > this.size * 0.1)
    if (this.hole !== this.gap && (this.up < 0.12 || calm) && !this.solved && this.down < 0.05) { this.hole = this.gap; this.on?.('peep', 0, 0.6) }
    const to = shown && this.hole === this.gap ? 1 : 0, h = Math.min(real, 1 / 60) / 2
    if (calm) this.up = to; else for (let i = 0; i < 2; i++) { this.uv += ((to - this.up) * (to ? 300 : 3600) - this.uv * (to ? 17 : 110)) * h; this.up += this.uv * h }
    if (this.dance) this.end(real)
    const front = this.push && this.push.t < 0.5 ? this.of(this.push.ids[0]).b : null
    pi.look = front ? [clamp(front.x - this.cell(this.hole)[0], -1, 1), 0] : [Math.sin(this.t * 0.7) * 0.5, 0.35]
    pi.update(real)
  }
  /** Solved: a wave of hops, the missing block drops in, and Pi, out of holes, climbs on top. A new best runs the wave again, faster. */
  private end(real: number) {
    const was = this.dance, at = (s: number) => was < s && this.dance >= s; this.dance += real
    if (at(0.75) && !this.pi.calm) this.on?.('hop', 0.5, 1)
    if (at(0.95)) { this.feel('party'); this.pi.crown = true; if (!this.pi.calm) this.burst() }
    if (at(1.4) && this.best && !this.pi.calm) this.wave(0.01, 0.035)
    if (at(6)) this.feel('proud')
  }
  /** Reduced motion: everything is where it belongs, or where your finger has it. */
  private place(real: number) {
    const f = this.finger, p = this.push
    for (const b of this.blocks) {
      const [x, z] = this.cell(this.board.indexOf(b.v)), far = f?.moved && p?.ids.includes(b.v) ? f.far : 0
      Object.assign(b, { x: x + (p?.way[0] ?? 0) * far, z: z + (p?.way[1] ?? 0) * far, vx: 0, vz: 0, y: 0, vy: 0, wait: 0, tip: 0, sq: 0, hop: 9 })
      if (b.home < 0 && this.tells) this.on?.('home', this.done, 1); b.home = 9; b.shake += real
    }
    if (!f) this.push = null
  }
  /** How much of the board is together, 0 to 1. */
  private get done() { return this.board.filter((v, i) => v === i + 1).length / (this.board.length - 1) }
  private step(h: number) {
    const c = this.size, f = this.finger?.moved && this.finger.line ? this.finger : null, p = this.push
    if (p) p.t += h
    for (const b of this.blocks) {
      const [tx, tz] = this.cell(this.board.indexOf(b.v)), i = p ? p.ids.indexOf(b.v) : -1
      if (p && !i && f) { const x = tx + p.way[0] * f.far, z = tz + p.way[1] * f.far; b.vx = clamp((x - b.x) / h, -30, 30); b.vz = clamp((z - b.z) / h, -30, 30); b.x += b.vx * h; b.z += b.vz * h }
      else {
        // A push runs through a row of touching blocks at once, so the front one shoots off first and the rest follow and knock into it in turn.
        const own = !p || i < 0 || (!f && p.t >= (p.ids.length - 1 - i) * GAP), k = own ? 760 : 0, d = own ? (i < 0 ? 40 : 20) : 7
        b.vx += ((tx - b.x) * k - b.vx * d) * h; b.vz += ((tz - b.z) * k - b.vz * d) * h; b.x += b.vx * h; b.z += b.vz * h
      }
      if (b.wait > 0) b.wait -= h
      else if (b.y > 0 || b.vy) { b.vy -= 34 * h; b.y += b.vy * h; if (b.y <= 0) { const v = -b.vy; b.y = 0; b.vy = v > 2.2 ? v * 0.24 : 0; if (v > 3) { this.on?.('land', b.tone, clamp(v / 14, 0, 1)); b.sv -= v * 0.45 } } }
      b.tv += (-b.tip * 700 - b.tv * 22) * h; b.tip += b.tv * h; b.sv += (-b.sq * 900 - b.sv * 34) * h; b.sq = clamp(b.sq + b.sv * h, -0.22, 0.22); b.shake += h
      if (b.hop < 0 && b.hop + h >= 0) this.on?.('hop', b.tone, 1)
      if (b.home < 0 && b.home + h >= 0 && this.tells) this.on?.('home', this.done, 1)
      b.hop += h; b.home += h
    }
    if (p) this.knock(p, f, c)
  }
  /** The blocks of a push against each other, and the front one against the tray or whoever is already there. */
  private knock(p: Push, f: Finger | null, c: number) {
    const [wx, wz] = p.way, near = c * 0.972, along = (b: Block) => b.x * wx + b.z * wz, speed = (b: Block) => b.vx * wx + b.vz * wz
    const set = (b: Block, s: number, v: number) => { if (wx) { b.x = s * wx; b.vx = v * wx } else { b.z = s * wz; b.vz = v * wz } }
    const bang = (b: Block, v: number, by = b) => { b.ax = wx ? 1 : 0; b.sv -= v * 0.16; b.tv += v * 0.32 * (wx || wz); if (v > 2.4 && this.t - by.rang > 0.15) { by.rang = this.t; this.on?.('knock', by.tone, clamp(v / 12, 0.08, 1)) } }
    p.ids.forEach((v, i) => {
      const { b } = this.of(v), next = i + 1 < p.ids.length ? this.of(p.ids[i + 1]).b : null
      if (next) {
        const lap = near - (along(next) - along(b)); if (lap <= 0) return
        const a = speed(b), q = speed(next), hold = !i && f
        if (a > q) { const m = (a + q) / 2, r = (a - q) * 0.225; if (!hold) set(b, along(b), m - r); set(next, along(next), hold ? a : m + r); if (a - q > 0.7) bang(next, a - q, hold ? next : b) }
        if (hold) set(next, along(next) + lap, speed(next)); else { set(b, along(b) - lap / 2, speed(b)); set(next, along(next) + lap / 2, speed(next)) }
      } else {
        const [tx, tz] = this.cell(this.board.indexOf(v)), stop = tx * wx + tz * wz + (f ? c : 0) + c * 0.014
        if (along(b) > stop) { const s = speed(b); set(b, stop, s > 0 ? -s * 0.28 : s); if (s > 0.7) bang(b, s) }
      }
    })
  }
  private burst() { const [x, z] = this.cell(this.n * this.n - 1); for (let i = 0; i < 46; i++) { const a = this.rng() * 6.28, v = 0.8 + this.rng() * 2.6; this.bits.push({ at: [x, 0.8, z], v: [Math.cos(a) * v - 1.1, 3.4 + this.rng() * 3, Math.sin(a) * v - 1], t: 0, s: i % 4 ? 'pearl' : 'star', c: [...PAINT, '#ffffff'][i % 6], k: i % 4 ? 0.05 : 0.1, long: 1.2 + this.rng() * 0.8 }) } }

  // ---------- the picture ----------
  private tint(a: string, b: string) { return mix(rgb(a), rgb(b), Math.max(0, this.night)) }
  private block(P: Pen, v: number, m: Mat) {
    const row = Math.floor((v - 1) / this.n), last = v === this.n * this.n, at = [((v * 0.37) % 1) * 2, ((v * 0.61) % 1) * 2] as const, dim = this.tint('#ffffff', '#d9cbea')
    const paint = mix(rgb(PAINT[row]), [0.55, 0.45, 0.75], Math.max(0, this.night) * 0.22), shine: Finish = { shine: 0.55 }
    P.draw('core', m, last ? mix(rgb('#ffcf70'), dim, 0.15) : dim, { shine: 0.3, pic: { name: 'wood', size: 1.7, at } })
    if (last) P.draw('star', put(m, 0, 0.47, 0, -Math.PI / 2, 0, 0, 0.32), '#ffcf5c', { shine: 0.8 })
    else if (this.sums) P.draw('face', m, paint, { ...shine, pic: { name: `sum${v}`, size: this.size, at: [0.5, 0.5], top: true } })
    else { P.draw('ink', put(m, 0, 0.402, 0), INK[row], { shine: 0.05, shadow: false }); P.draw(`cut${v}`, m, paint, { ...shine, pic: { name: 'grain', size: 2.2, at } }) }
  }
  private solids(P: Pen) {
    const c = this.size, T = this.pi.calm ? 0 : this.t, W = '#ffffff', tint = (a: string, b: string) => this.tint(a, b), end = this.n * this.n - 1, grain = { name: 'wood', size: 3.2, at: [0.2, 0.4] as const }
    P.draw('table', put(I, 0, -0.23, 0), tint('#a9e2cf', '#7d9fb0'), { shine: 0.1, shadow: false }); P.draw('tray', I, tint('#ffd9a8', '#d8b0a8'), { shine: 0.35, pic: grain }); P.draw('bed', I, tint('#fff1dc', '#cbb5d2'), { shine: 0.1, pic: { ...grain, size: 4.6 } })
    P.draw('rings', put(I, -1.75, -0.22, -3.35, 0, 0.3, 0, 0.95), W); P.draw('car', put(I, 1.65 + Math.sin(T * 0.4) * 0.05, -0.22, -3.2, 0, -0.45, 0, 1.1), W)
    ;['#ff8fb8', '#ffc83d', '#7b8cff'].forEach((q, i) => { P.draw('peg', put(I, -1.9 + i * 0.36, -0.13, 3.05 + (i % 2) * 0.12, 0, 0.3 - i * 0.35, Math.PI / 2, 0.95), q, { shine: 0.5 }) })
    if (!this.solved) { const [x, z] = this.cell(this.hole); P.draw('hole', put(I, x, 0.002, z, 0, 0, 0, c * 0.98), tint('#e9b983', '#b98f9c')) }
    for (const b of this.blocks) {
      const hop = b.hop > 0 && b.hop < 0.4 ? Math.sin((b.hop / 0.4) * Math.PI) * 0.34 : 0, sh = b.shake < 0.35 && !this.pi.calm ? Math.sin(b.shake * 54) * (0.35 - b.shake) * 0.22 : 0
      // A block that's home sits a hair lower, flush with the others.
      const low = this.tells && this.board.indexOf(b.v) === b.v - 1 && b.home > 0 ? -0.045 * c * Math.min(1, b.home / 0.12) : 0, held = this.finger && this.finger.pos === this.board.indexOf(b.v) ? -0.03 : 0
      const flat = b.y > 0.01 ? 0 : b.sq, a = 1 + flat, e = 1 - flat * 0.5
      this.block(P, b.v, put(I, b.x + sh, b.y + hop + low + held, b.z, b.ax ? 0 : b.tip * 0.5, 0, b.ax ? -b.tip * 0.5 : 0, c * (b.ax ? a : e), c * (1 - flat * 0.5), c * (b.ax ? e : a)))
    }
    const [ex, ez] = this.cell(end), u = this.pi.calm && this.dance ? 1 : clamp((this.dance - 0.35) / 0.4, 0, 1), fall = 1 - ease(u)
    if (u > 0) this.block(P, end + 1, put(I, ex, fall * fall * 3.2, ez, 0, fall * 2, 0, c))
    for (const b of this.bits) { const k = b.k * Math.min(1, (b.long - b.t) * 4); P.draw(b.s === 'pearl' ? 'ball' : b.s, put(I, ...b.at, 0, b.t * 5, b.t * 7, k), b.c, { shine: 0.5, shadow: false, glow: 0.15 }) }
    // Pi, in its hole or on top of the last block.
    const v = !this.dance ? 0 : this.pi.calm ? 1 : ease(clamp((this.dance - 0.6) / 0.45, 0, 1)), k0 = c * 0.45, k1 = clamp(c * 0.46, 0.42, 0.6), [hx, hz] = this.cell(this.hole)
    if (!this.dance && this.up < 0.04) return
    const at = mix([hx, -c * 0.5 + this.up * c * 1.02, hz + c * 0.02], [ex, 0.44 * c + 1.17 * k1, ez], v)
    this.pi.draw(P, put(I, at[0], at[1] + Math.sin(v * Math.PI) * 1.1, at[2], lerp(-0.62, -0.42, v), 0, 0, lerp(k0, k1, v)))
  }
  /** What the picture must never cut off: the tray and Pi, wherever it stands. The toys may run off the edge. */
  static readonly MUST: readonly V3[] = [[-2.62, 0.3, -2.4], [2.62, 0.3, -2.4], [-2.6, 0, 2.6], [2.6, 0, 2.6], [0, 1.5, -2.6], [0, 0, 3]]
  /** Stands the camera as far back as this shape of picture needs (as in nimShow.ts). */
  private aim(aspect: number) {
    const PITCH = 1.02, FOV = 0.46, sp = Math.sin(PITCH), cp = Math.cos(PITCH), back: V3 = [0, sp, cp], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], t = Math.tan(FOV / 2)
    const sides: [V3, number][] = [[[1, 0, 0], t * aspect * 0.985], [[0, cp, -sp], t * 0.98]]
    const edge = ([w, q]: [V3, number], k: 1 | -1) => Math.max(...SlideShow.MUST.map(p => k * dot(p, w) + q * dot(p, back))), far = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1])))
    const at: [number, number, number] = [0, 0, 0]; for (const q of sides) { const mid = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * mid }
    this.lens.look(at, 0, PITCH, far, FOV, aspect)
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.ratio = w / h; this.high = h; this.aim(w / h); this.solids(P)
    const k = Math.max(0, this.night), m = (x: V3, y: V3) => mix(x, y, k), W = c.canvas.width, H = c.canvas.height
    P.flush(this.lens, W, H, { sun: m(DAY.sun, NIGHT.sun), sky: m(DAY.sky, NIGHT.sky), floor: m(DAY.floor, NIGHT.floor), top: m(DAY.top, NIGHT.top), low: m(DAY.low, NIGHT.low), light: DAY.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}
