import { drawPi, line, type Ctx, type Mood as PiMood } from './chaserArt'
import { mix } from './rollArt'
import { Bits } from './show/bits'
import type { Vec } from './show/camera'
import { clamp, Clock, ease, lerp } from './show/clock'
import { fits, isDark, judge, nbrs, pairUp, squares, stuck, waveIndex, type Board, type Domino, type Verdict } from '../lib/dominoes'
import type { DominoesDemo } from '../lib/dominoesHowto'
import { seeded } from '../lib/rng'
import { bell, between, drawDomino, Eye, frameOf, plate, shadow, solid, sorted, type Coat, type Feel, type Mood, type Pose, type View } from './dominoArt'
import { Fall, T } from './dominoFall'

/**
 * Dominoes on a table: a tray with real holes, sleepy dominoes you stand up and
 * push over, and a line of every one laid today behind it. Cover the tray and
 * they join the line, which topples with the camera riding along. The rules
 * (src/lib/dominoes.ts) are asked first and this stages the answer; every
 * domino has its own movement, so laying two quickly has nothing to wait for.
 *
 * Nothing here touches the page, so dominoShow.test.ts can play whole boards
 * and hold every domino on screen against the rules.
 */
export type Tell =
  | { k: 'stand' } | { k: 'swing' } | { k: 'block' } | { k: 'hole' } | { k: 'drop' } | { k: 'lay'; n: number } | { k: 'lift' } | { k: 'stuck' } | { k: 'mark'; n: number } | { k: 'back' }
  | { k: 'covered' } | { k: 'wake' } | { k: 'up'; n: number } | { k: 'lean' } | { k: 'tip'; n: number; of: number } | { k: 'bell'; full: boolean } | { k: 'paint'; won: boolean } | { k: 'done' }
  | { k: 'count'; n: number; over: boolean } | { k: 'pair'; n: number } | { k: 'left' } | { k: 'verdict'; proves: boolean }

export const COATS: readonly Coat[] = [['#6fd3ff', '#2a9fd6'], ['#ff8fb8', '#d65a8a'], ['#a9e87a', '#6db53c'], ['#ffa76b', '#d6702e'], ['#c0acff', '#8a73de'], ['#3fd6a8', '#138a66'], ['#ffc83d', '#d99a00']].map(([face, side]) => ({ face, side }))
const PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ffa76b'], UP = Math.PI / 2
const DAY = { sky: '#ffe9d2', plank: '#f6d5b4', tray: '#d98e5a', edge: '#a8602f', cell: '#fff3dd', lip: '#e9c79c', pit: '#8a4b26', deep: '#6d3719' }
const NIGHT: typeof DAY = { sky: '#432b33', plank: '#372128', tray: '#a5643c', edge: '#6e3a1d', cell: '#e9d3b4', lip: '#b98f63', pit: '#5a2d17', deep: '#3d1c0e' }
/** 0 for a small tray, 1 for the biggest: the more squares, the more you look from above, so each stays big enough for a thumb. */
const crowd = (b: Board) => clamp((Math.max(b.w, b.h) - 4) / 3, 0, 1)
/** The most that stand in the line, so the ride stays short. */
export const LINE_MAX = 48
/** Pi stands behind a small tray. A big one fills the picture, so there Pi only waits by the bell. */
export const piBehind = (b: Board) => crowd(b) < 0.5
/** How tall the canvas should be for a width. */
export const showHeight = (w: number, b: Board) => Math.round(w * lerp(0.95, 1.07, crowd(b)))
/** Skipping waits this long, so a finger still busy laying doesn't cut the show short. */
const GRACE = 0.5

export interface Options {
  board: Board
  /** How many stand in the line from boards before. */
  line?: number
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** Whether covering it now is worth full marks, so the end can be as big as the play was good. */
  full?: () => boolean
  /** One moment held still: a covered tray, or a finished proof. */
  pose?: { laid?: readonly Domino[]; painted?: boolean; pending?: number | null; marked?: readonly number[]; proof?: Verdict | null }
}

interface Tile { who: number; coat: Coat; a: number; b: number; p: Pose; /** A hop, and how fast it goes. */ h: number; v: number; mood: Mood | null; moodFor: number; look: { x: number; y: number } | null; at: number; dur: number; from: Pose; to: Pose; high: number; ease: 'fall' | 'soft'; then?: () => void; }
const dirOf = (b: Board, from: number, to: number) => Math.atan2(Math.floor(to / b.w) - Math.floor(from / b.w), (to % b.w) - (from % b.w))
const turn = (a: number, b: number, whole = Math.PI * 2) => { let d = (b - a) % whole; if (d > whole / 2) d -= whole; if (d < -whole / 2) d += whole; return d }

export class DominoShow {
  readonly board: Board
  calm = false
  dark = false
  tiles: Tile[] = []
  /** What the page may do now. */
  state: 'play' | 'mark' | 'show' | 'done' = 'play'
  held: Tile | null = null
  marked = new Set<number>()
  private readonly o: Options
  private readonly full: () => boolean
  private readonly clock = new Clock()
  private readonly dice = seeded(5)
  private readonly bits = new Bits(this.dice)
  private ids = 0
  /** What the page shows about the board, as it is right now. */
  now() { return { state: this.state, laid: this.tiles.map((t): Domino => [t.a, t.b]), held: this.held?.a ?? null, marked: this.marked.size, stuck: this.stuckNow } }
  private press: { cell: number; x: number; y: number; fresh: boolean; moved: boolean; add: boolean } | null = null
  /** The way the held one is asked to lean, and whether it can go there. */
  private aim: { a: number; t: number; cell: number; ok: boolean } | null = null
  private lonely: number[] = []
  private lonelyAt = 0
  /** How far the chessboard colours have washed in. */
  private paint = 0
  private awake = 1
  private since = 0
  private lit: { many: Set<number>; few: Set<number> } | null = null
  private links: [number, number][] = []
  private left = new Set<number>()
  private cam = { k: 1, dur: 0.5, from: null as View | null, to: 'play' as 'play' | 'top' | 'ride' }
  private view: View | null = null
  private W = 360
  private H = 342
  private fall: { f: Fall; who: Tile[]; } | null = null
  private readonly bellAt: { x: number; y: number; swing: number; v: number }
  private pi: { mood: PiMood; up: number; hop: number } = { mood: 'ok', up: 0, hop: 0 }
  private idle = 2
  private blink = 0
  /** Those that stand on the table from boards before. */
  private line: Tile[] = []
  private readonly slots: { x: number; y: number; a: number }[] = []
  private readonly bellSpot: { x: number; y: number }

  constructor(o: Options) {
    this.o = o; const board = this.board = o.board; this.full = o.full ?? (() => true)
    const before = clamp(o.line ?? 0, 0, LINE_MAX), own = squares(board).length >> 1, run = this.road(own + before)
    this.slots = run.slots; this.bellSpot = run.end; this.bellAt = { ...run.end, swing: 0, v: 0 }
    for (let i = 0; i < before; i++) this.line.push(this.make(i * 5 + 2, -1, -1, { ...this.slots[i], z: 0, t: 0, k: 1 }))
    this.setLook(!!o.dark, !!o.calm)
    const q = o.pose; if (!q) return
    for (const [a, b] of q.laid ?? []) this.tiles.push(this.make(this.ids, a, b, this.lying(a, b)))
    if (q.pending != null) this.held = this.make(this.ids, q.pending, -1, { ...this.mid(q.pending), z: 0, a: UP, t: 0, k: 1 })
    if (q.marked?.length) { this.state = 'mark'; this.marked = new Set(q.marked) }
    if (q.painted) { this.state = 'done'; this.paint = 1; for (const t of this.tiles) this.feel(t, 'happy', 99) }
    if (q.proof) { this.state = 'done'; this.reveal(q.proof) }
    if (q.painted || q.marked?.length || q.proof) this.cam.to = 'top'
  }
  /** The theme or the motion setting changed: carry on with the board as it stands. */
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.calm = this.clock.calm = this.bits.calm = calm; this.awake = 1 }
  /** With reduced motion there is nothing to repaint once everything has settled. */
  get resting() { return this.calm && this.awake <= 0 }
  private tell(e: Tell) { this.awake = 1; this.o.tell?.(e) }

  // ---------- small helpers ----------

  private make(coat: number, a: number, b: number, p: Pose): Tile { return { who: this.ids++, coat: COATS[coat % COATS.length], a, b, p, h: 0, v: 0, mood: null, moodFor: 0, look: null, at: 0, dur: 0, from: p, to: p, high: 0, ease: 'soft' } }
  private mid(i: number) { return { x: (i % this.board.w) + 0.5, y: Math.floor(i / this.board.w) + 0.5 } }
  open = (i: number) => i >= 0 && !this.board.hole[i] && !this.tiles.some(t => t.a === i || t.b === i)
  get covered() { return this.tiles.length * 2 }
  get stuckNow() { return this.lonely.length > 0 }
  private lying(a: number, b: number): Pose { const m = this.mid(a), h = dirOf(this.board, a, b); return { x: m.x - Math.cos(h) * (0.43 + T / 2), y: m.y - Math.sin(h) * (0.43 + T / 2), z: 0, a: h, t: UP, k: 1 } }
  private go(t: Tile, to: Pose, dur: number, high = 0, how: Tile['ease'] = 'soft', then?: () => void) {
    if (this.calm) dur = Math.min(dur, 0.09)
    Object.assign(t, { from: { ...t.p }, to, at: 0, dur, high: this.calm ? 0 : high, ease: how, then })
  }
  private feel(t: Tile, mood: Mood | null, secs: number, look: Tile['look'] = null) { t.mood = mood; t.moodFor = secs; t.look = look }
  private near(x: number, y: number, r: number, but?: Tile) { return this.tiles.filter(t => t !== but && t.a >= 0 && [t.a, t.b].some(i => { const m = this.mid(i); return Math.hypot(m.x - x, m.y - y) < r })) }

  /** The line runs away from the tray in lazy bends. */
  private road(n: number) {
    const pts: { x: number; y: number }[] = [], { w } = this.board
    let x = w * 0.5, y = -0.85
    for (let s = 0; s < n * 1.02 + 4; s += 0.05) { pts.push({ x, y }); const a = -UP + Math.min(1, s / 3) * 0.95 * Math.sin(s / 3.1); x += Math.cos(a) * 0.05; y += Math.sin(a) * 0.05 }
    return this.along(pts, n, 1.02)
  }
  private along(pts: { x: number; y: number }[], n: number, step: number) {
    const slots: { x: number; y: number; a: number }[] = [], at = (s: number) => {
      let left = s
      for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (left <= d) return { x: lerp(pts[i - 1].x, pts[i].x, left / d), y: lerp(pts[i - 1].y, pts[i].y, left / d) }; left -= d }
      const a = pts[pts.length - 1], b = pts[pts.length - 2], d = Math.hypot(a.x - b.x, a.y - b.y); return { x: a.x + ((a.x - b.x) / d) * left, y: a.y + ((a.y - b.y) / d) * left }
    }
    // Each one looks at the next, so it falls straight onto it.
    for (let i = 0; i < n; i++) { const p = at(i * step), q = at((i + 1) * step); slots.push({ ...p, a: Math.atan2(q.y - p.y, q.x - p.x) }) }
    const l = slots[n - 1]; return { slots, end: { x: l.x + Math.cos(l.a) * 0.95, y: l.y + Math.sin(l.a) * 0.95 } }
  }

  // ---------- fingers ----------

  /** Where a square's button goes, in percent of the canvas, seen from the side you play from or (`top`) from above. */
  static spot(board: Board, i: number, top: boolean) {
    const w = 1000, h = showHeight(w, board), eye = new Eye(DominoShow.frame(board, top ? 'top' : 'play', w, h), w, h), x = i % board.w, y = Math.floor(i / board.w), q = [eye.p(x, y), eye.p(x + 1, y), eye.p(x, y + 1), eye.p(x + 1, y + 1)]
    const l = Math.min(...q.map(p => p.x)), r = Math.max(...q.map(p => p.x))
    return { left: `${(l / w) * 100}%`, top: `${(q[0].y / h) * 100}%`, width: `${((r - l) / w) * 100}%`, height: `${((q[2].y - q[0].y) / h) * 100}%` }
  }
  private eye() { return new Eye(this.view ?? this.wanted(), this.W, this.H) }
  cellAt(px: number, py: number) { const p = this.eye().floor(px, py), c = Math.floor(p.x), r = Math.floor(p.y), { w, h } = this.board; return c < 0 || r < 0 || c >= w || r >= h ? -1 : r * w + c }

  down(px: number, py: number) {
    this.awake = 1
    if (this.state === 'show') { this.skip(); return }
    const i = this.cellAt(px, py)
    if (this.state === 'mark') { if (i >= 0 && !this.board.hole[i]) { this.press = { cell: i, x: px, y: py, fresh: true, moved: false, add: !this.marked.has(i) }; this.mark(i, this.press.add) } return }
    if (this.state !== 'play' || i < 0) return
    if (this.board.hole[i]) { this.empty(i); return }
    const on = this.tiles.find(t => t.a === i || t.b === i)
    if (on) { this.press = { cell: i, x: px, y: py, fresh: false, moved: false, add: false }; return }
    // The second tap: the one that waits falls onto this square.
    if (this.held && this.held.a !== i && fits(this.board, this.held.a, i, this.open)) { this.lay(this.held.a, i); return }
    const fresh = this.held?.a !== i
    if (fresh) this.stand(i)
    this.press = { cell: i, x: px, y: py, fresh, moved: false, add: false }
  }
  move(px: number, py: number) {
    const g = this.press
    if (!g) return
    if (this.state === 'mark') { const i = this.cellAt(px, py); if (i >= 0 && !this.board.hole[i]) this.mark(i, g.add); return }
    if (!this.held || this.held.a !== g.cell || this.state !== 'play') return
    const p = this.eye().floor(px, py), m = this.mid(g.cell), dx = p.x - m.x, dy = p.y - m.y, far = Math.max(Math.abs(dx), Math.abs(dy))
    if (far < 0.3) { this.aim = null; return }
    const { w, h } = this.board, sx = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, sy = sx ? 0 : Math.sign(dy), c = (g.cell % w) + sx, r = Math.floor(g.cell / w) + sy, cell = c < 0 || r < 0 || c >= w || r >= h ? -1 : r * w + c
    g.moved = true
    const ok = cell >= 0 && fits(this.board, g.cell, cell, this.open)
    if (ok && far > 0.62) { this.press = null; this.lay(g.cell, cell); return }
    if (this.aim?.cell !== cell || this.aim.ok !== ok) this.tell({ k: ok ? 'swing' : 'block' })
    if (!ok && this.aim?.cell !== cell) this.knockBack(cell)
    this.aim = { a: Math.atan2(sy, sx), t: ok ? clamp((far - 0.2) * 1.9, 0.1, 0.85) : 0.16, cell, ok }
  }
  private empty(i: number) { this.tell({ k: 'hole' }); const m = this.mid(i); this.bits.spray('puff', 5, m.x, m.y, 0, 0.7, ['#ffffff'], 0.07, 0.4) }
  /** A square picked from the keyboard: the same as a tap on it. */
  tap(i: number) {
    this.awake = 1
    if (this.state === 'show') { this.skip(); return }
    if (this.board.hole[i]) { if (this.state === 'play') this.empty(i); return }
    if (this.state === 'mark') { this.mark(i, !this.marked.has(i)); return }
    if (this.state !== 'play') return
    const on = this.tiles.find(t => t.a === i || t.b === i)
    if (on) this.lift(on)
    else if (this.held?.a === i) this.putAway()
    else if (this.held && fits(this.board, this.held.a, i, this.open)) this.lay(this.held.a, i)
    else this.stand(i)
  }
  /** The finger was taken away by the phone: nothing was asked for. */
  drop() { this.press = null; this.aim = null }
  up(px?: number, py?: number) {
    const g = this.press; this.press = null; this.aim = null
    if (!g || this.state !== 'play') return
    const on = this.tiles.find(t => t.a === g.cell || t.b === g.cell)
    // Let go somewhere else and it stays where it is.
    if (on) { const i = px === undefined || py === undefined ? g.cell : this.cellAt(px, py); if (i === on.a || i === on.b) this.lift(on); return }
    // A tap on the one that waits puts it away again.
    if (!g.fresh && !g.moved && this.held) this.putAway()
  }
  /** Who or what is in the way says so. */
  private knockBack(cell: number) {
    const t = this.tiles.find(x => x.a === cell || x.b === cell)
    if (t && this.held) { t.v = Math.max(t.v, 1.2); this.feel(t, 'cross', 0.7, this.towards(t, this.held.p)) }
  }
  private mark(i: number, on: boolean) { if (this.marked.has(i) === on) return; if (on) this.marked.add(i); else this.marked.delete(i); this.tell({ k: 'mark', n: this.marked.size }) }
  markAll() { this.marked = new Set(squares(this.board)); this.tell({ k: 'mark', n: 6 }) }

  // ---------- what the player does ----------

  stand(i: number) {
    const m = this.mid(i)
    if (this.held) this.putAway(true)
    // Until it is asked to lean it faces you.
    const a = UP
    this.held = this.make(this.ids, i, -1, { ...m, z: 0.5, a, t: 0.12, k: 0.6 })
    this.go(this.held, { ...m, z: 0, a, t: 0, k: 1 }, 0.1); this.feel(this.held, 'wow', 99)
    this.tell({ k: 'stand' }); if (!this.calm) this.idle = 3
  }
  private putAway(quiet = false) { const t = this.held; if (!t) return; this.held = null; this.fly(t); if (!quiet) this.tell({ k: 'lift' }) }
  private leaving: Tile[] = []
  private fly(t: Tile) { this.leaving.push(t); this.feel(t, 'wow', 9); this.go(t, { ...t.p, z: t.p.z + 0.9, t: t.p.t * 0.35, k: 0.25 }, 0.18, 0, 'soft', () => { this.leaving = this.leaving.filter(x => x !== t) }) }

  /** Lays one. The state is right at once; the domino falls after. */
  lay(a: number, b: number) {
    if (this.state !== 'play' || !fits(this.board, a, b, this.open)) return false
    const t = this.held?.a === a ? this.held : this.make(this.ids, a, b, { ...this.mid(a), z: 0, a: dirOf(this.board, a, b), t: 0.2, k: 1 })
    if (this.held && this.held !== t) this.putAway(true)
    this.held = null; this.aim = null; this.press = null
    t.b = b; this.tiles.push(t)
    const to = this.lying(a, b), n = this.tiles.length
    t.p.a = to.a - turn(t.p.a, to.a)
    this.go(t, to, 0.08 + 0.11 * (1 - t.p.t / UP), 0, 'fall', () => this.landed(t, n))
    this.feel(t, 'wow', 0.6)
    const was = this.lonely.length; this.look4lonely(); this.tell({ k: 'drop' })
    if (this.covered === squares(this.board).length) { this.state = 'show'; this.since = this.clock.t; this.win(); return true }
    if (!was && this.lonely.length) { this.lonelyAt = this.clock.t + 0.25; this.clock.at(0.25, () => { if (this.lonely.length) this.tell({ k: 'stuck' }) }) }
    return true
  }
  private landed(t: Tile, n: number) {
    this.tell({ k: 'lay', n })
    if (this.calm) return
    const ends = [t.a, t.b].map(i => this.mid(i)), x = (ends[0].x + ends[1].x) / 2, y = (ends[0].y + ends[1].y) / 2
    t.v = 0.9; this.clock.jolt(0.16)
    for (const e of ends) this.bits.spray('puff', 5, e.x, e.y, 0.03, 1.1, [this.dark ? '#f3dcc0' : '#ffffff'], 0.085, 0.42, 0.42)
    // The ones next to it hop, and open an eye to see who that was.
    for (const o of this.near(x, y, 1.7, t)) { o.v = Math.max(o.v, 1.5 + this.dice() * 0.6); if (!o.mood) this.feel(o, 'peek', 0.8, this.towards(o, t.p)) }
  }
  lift(t: Tile) {
    if (this.state !== 'play' || !this.tiles.includes(t)) return
    this.tiles = this.tiles.filter(x => x !== t); this.fly(t); this.look4lonely(); this.tell({ k: 'lift' })
  }
  clear() { if (this.state !== 'play') return; this.putAway(true); for (const t of this.tiles) this.fly(t); this.tiles = []; this.look4lonely(); this.tell({ k: 'lift' }) }
  private look4lonely() { this.lonely = stuck(this.board, i => this.open(i)) }
  private towards(t: Tile, p: { x: number; y: number }) { const m = t.a >= 0 && t.b >= 0 ? this.mid(t.a) : t.p, dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1; return { x: dx / d, y: dy / d } }

  // ---------- the win ----------

  private win() {
    const all = [...this.tiles], n = all.length
    this.tell({ k: 'covered' })
    if (this.calm) { this.clock.at(0.3, () => this.finish()); return }
    // A breath first: nothing moves and nothing sounds.
    const t0 = 0.34
    this.clock.at(t0, () => { this.tell({ k: 'wake' }); this.pi.mood = 'terror'; this.idle = 99; all.forEach(t => { this.feel(t, 'wow', 99); t.v = 1.6 }) })
    // The line moves up to make room for them.
    if (this.line.length) this.clock.act(t0 + 0.1, 0.6, k => this.line.forEach((q, i) => {
      const s = i + n * ease(k), j = Math.min(Math.floor(s), this.slots.length - 1), p = this.slots[j], r = this.slots[Math.min(j + 1, this.slots.length - 1)]
      Object.assign(q.p, { x: lerp(p.x, r.x, s - j), y: lerp(p.y, r.y, s - j), a: p.a + turn(p.a, r.a) * (s - j), z: Math.abs(Math.sin(k * Math.PI * 4 + i)) * 0.14 * (k < 1 ? 1 : 0) })
    }))
    // Nearest to the start goes first, each to a place of its own, so nobody crosses the tray twice.
    const rest = new Set(all), order: Tile[] = []
    for (const s of this.slots.slice(0, n)) { const best = [...rest].sort((p, q) => Math.hypot(p.p.x - s.x, p.p.y - s.y) - Math.hypot(q.p.x - s.x, q.p.y - s.y))[0]; rest.delete(best); order.push(best) }
    const gap = Math.min(0.06, 0.8 / n), from = t0 + 0.45
    order.forEach((t, i) => this.clock.at(from + i * gap, () => {
      const s = this.slots[i], up = { ...t.p, t: 0 }
      this.go(t, up, 0.16, 0, 'soft', () => { const a = t.p.a + turn(t.p.a, s.a, Math.PI); this.go(t, { x: s.x, y: s.y, z: 0, a, t: 0, k: 1 }, 0.26, 0.75, 'soft', () => { t.p.a = s.a; this.tell({ k: 'up', n: i }); this.bits.spray('puff', 3, s.x, s.y, 0.02, 0.7, ['#ffffff'], 0.07, 0.35) }) })
    }))
    const set = from + n * gap + 0.46
    this.clock.at(set + 0.05, () => {
      const who = [...order, ...this.line], gaps = who.slice(1).map((t, i) => Math.hypot(t.p.x - who[i].p.x, t.p.y - who[i].p.y))
      const f = new Fall(gaps, Math.atan((0.95 - T / 2) / 0.98), (i, by, hard) => this.knocked(i, by, hard))
      this.fall = { f, who }; f.push(); this.tell({ k: 'lean' }); this.feel(who[0], 'happy', 99)
      this.toView('ride', 0.9)
    })
  }
  /** One has been hit by the one before it. Told by the falling itself, never by a clock. */
  private knocked(i: number, by: number, hard: number) {
    const { who } = this.fall!, last = i === who.length
    this.feel(who[by], 'happy', 99)
    // The next few see it coming.
    for (const t of who.slice(i, i + 4)) if (!t.mood) this.feel(t, 'wow', 99)
    if (!last) { const t = who[i], s = who[by].p, x = t.p.x - Math.cos(s.a) * 0.15, y = t.p.y - Math.sin(s.a) * 0.15; this.tell({ k: 'tip', n: i, of: who.length }); this.bits.spray('star', 2, x, y, 1.35, 1, ['#ffffff', '#ffc83d'], 0.07, 0.3); return }
    const b = this.bellAt, full = this.full(); b.v = (full ? 9 : 5) + hard; this.tell({ k: 'bell', full }); this.clock.freeze(0.085); this.clock.jolt(full ? 0.8 : 0.4)
    this.bits.ring(b.x, b.y, 1.1, 0.9, '#ffc83d', 0.5); this.bits.spray('star', full ? 14 : 6, b.x, b.y, 1.3, 2, ['#ffc83d', '#fff2b8', '#ffffff'], 0.13, 0.9); if (full) { this.bits.ring(b.x, b.y, 1.1, 1.6, '#ffffff', 0.7); this.bits.spray('paper', 46, b.x, b.y, 1.4, 2.8, PAPER, 0.13, 1.9) }
    this.bits.shout(full ? 'PERFECT!' : 'DING!', b.x, b.y, 2.1, full ? 34 : 28, '#ffc83d', 1.1); this.pi.mood = 'happy'; this.clock.act(0, 1.2, k => { this.pi.up = 1; this.pi.hop = Math.abs(Math.sin(k * Math.PI * 4)) * 0.3 })
    this.clock.at(1.15, () => this.home())
  }
  /** Back into the tray, seen from above, where the colours say why it worked. */
  private home() {
    const { who } = this.fall!; this.fall = null; this.pi.up = 0
    this.toView('top', 0.6)
    who.filter(t => t.a >= 0).forEach((t, i) => { this.feel(t, null, 0); const to = this.lying(t.a, t.b); to.a = t.p.a + turn(t.p.a, to.a); this.clock.at(i * 0.018, () => this.go(t, to, 0.42, 1, 'soft', () => { t.p.a = this.lying(t.a, t.b).a; t.v = 0.8 })) })
    this.clock.at(0.75, () => this.finish())
  }
  private finish() {
    this.toView('top', 0.4); this.state = 'done'; this.tell({ k: 'paint', won: true })
    this.clock.act(0, this.calm ? 0.01 : 0.55, k => { this.paint = k })
    for (const t of this.tiles) this.feel(t, 'happy', 99)
    this.clock.at(this.calm ? 0.05 : 0.7, () => this.tell({ k: 'done' }))
  }
  /** A tap in the middle of a scene goes straight to its end. */
  skip() {
    if (this.state !== 'show' || this.clock.t - this.since < GRACE) return
    if (this.verdict) { const v = this.verdict; this.since = this.clock.t; this.clock.clear(); this.reveal(v); this.tell({ k: 'count', n: Math.max(v.many.length, v.few.length), over: false }); this.conclude(v, 0.6); return }
    this.clock.clear(); this.bits.clear(); this.fall = null; this.pi = { mood: 'happy', up: 0, hop: 0 }
    for (const t of this.tiles) { t.dur = 0; t.then = undefined; t.p = this.lying(t.a, t.b); t.h = t.v = 0 }
    this.finish()
  }

  // ---------- "Can't be done" ----------

  private verdict: Verdict | null = null
  /** The whole proof at once. */
  private reveal(v: Verdict) { const q = pairUp(this.board, v.many, v.few); this.paint = 1; this.lit = { many: new Set(v.many), few: new Set(v.few) }; this.links = q.pairs; this.left = new Set(q.left) }
  /** Up we go: now we count. */
  claim() { if (this.state !== 'play') return; this.putAway(true); this.state = 'mark'; this.marked = new Set(); this.toView('top', 0.5); this.awake = 1; this.tiles.forEach((t, i) => this.clock.at(i * 0.015, () => { if (this.state === 'mark') this.go(t, { ...t.p, z: 1.4, k: 0.001 }, 0.24) })) }
  back() {
    this.verdict = null; this.state = 'play'; this.marked = new Set(); this.lit = null; this.links = []; this.left = new Set(); this.paint = 0; this.toView('play', 0.45); this.tell({ k: 'back' })
    this.tiles.forEach((t, i) => { this.clock.at(i * 0.02, () => { if (this.tiles.includes(t)) this.go(t, this.lying(t.a, t.b), 0.2, 0, 'fall') }) })
  }
  /** Today's proof, in today's order: colours, the area, the count, partners, and who is left over. */
  prove(v: Verdict) {
    this.state = 'show'; this.since = this.clock.t; this.verdict = v; this.tell({ k: 'paint', won: false })
    const { calm, clock } = this, steps = Math.max(v.many.length, v.few.length), gap = calm ? 0.04 : clamp(2.4 / steps, 0.07, 0.16), t0 = calm ? 0.2 : 0.9
    clock.act(0, calm ? 0.01 : 0.55, k => { this.paint = k })
    clock.at(calm ? 0 : 0.6, () => { this.lit = { many: new Set(v.many), few: new Set(v.few) } })
    for (let k = 1; k <= steps; k++) clock.at(t0 + k * gap, () => this.tell({ k: 'count', n: k, over: k > v.few.length }))
    const at = t0 + steps * gap + 0.3, q = pairUp(this.board, v.many, v.few), link = calm ? 0 : clamp(1.4 / Math.max(1, q.pairs.length), 0.04, 0.11)
    q.pairs.forEach((_, k) => clock.at(at + k * link, () => { this.links = q.pairs.slice(0, k + 1); this.tell({ k: 'pair', n: k }) }))
    const end = at + q.pairs.length * link + 0.2
    if (q.left.length) clock.at(end, () => { this.left = new Set(q.left); this.lonelyAt = clock.t; this.tell({ k: 'left' }) })
    clock.at(end + (q.left.length ? 0.9 : 0.5), () => this.conclude(v, 0))
  }
  private conclude(v: Verdict, wait: number) {
    this.clock.at(wait, () => { this.verdict = null; this.state = v.proves ? 'done' : 'show'; this.tell({ k: 'verdict', proves: v.proves }); if (v.proves) { const { w, h } = this.board; this.bits.shout('PROVED!', w / 2, -0.1, 0, 30, '#ffc83d', 1.5); this.bits.spray('paper', 30, w / 2, h / 2, 0.5, 2.6, PAPER, 0.13, 1.6) } else this.back() })
  }

  /** How to play: does whatever turned one moment of its script into the next, as a player would. */
  follow(was: DominoesDemo, is: DominoesDemo) {
    const same = (p: Domino) => (q: Domino) => p[0] === q[0] && p[1] === q[1]
    for (const p of was.placed) if (!is.placed.some(same(p))) { const t = this.tiles.find(q => q.a === p[0] && q.b === p[1]); if (t) this.lift(t) }
    if (is.pending !== null && is.pending !== was.pending) this.stand(is.pending)
    for (const p of is.placed) if (!was.placed.some(same(p))) this.lay(p[0], p[1])
    if (is.marking && !was.marking) this.claim()
    if (is.marked.length && !was.marked.length) this.markAll()
    if (is.colours && !was.colours) { const v = judge(this.board, is.marked); if (v) this.prove(v) }
  }

  // ---------- the camera ----------

  private toView(to: 'play' | 'top' | 'ride', dur: number) { this.cam = { k: this.calm ? 1 : 0, dur, from: this.view ?? this.wanted(), to } }
  private static frame(board: Board, to: 'play' | 'top', W: number, H: number): View {
    const { w, h } = board, k = crowd(board), m = lerp(0.42, 0.33, k), flat: Vec[] = [[-m, -m, 0], [w + m, -m, 0], [-m, h + m, 0], [w + m, h + m, 0]], pad = W * lerp(0.96, 0.985, k), tall = H * lerp(0.95, 0.98, k), far = (Math.max(w, h) * 2.4 + 2) * lerp(1, 1.9, k)
    if (to === 'top') return Eye.fit(flat, 0, far, pad, tall)
    return Eye.fit([...flat, [w / 2, -0.9, lerp(1.35, 0.5, k)]], lerp(0.6, 0.24, k), far, pad, tall)
  }
  private wanted(): View {
    if (this.cam.to !== 'ride') return DominoShow.frame(this.board, this.cam.to, this.W, this.H)
    // Behind the falling, low, looking where it goes.
    const who = this.fall?.who ?? [], i = clamp((this.fall?.f.front ?? who.length) + 1.5, 0, who.length), a = i >= who.length ? this.bellSpot : this.slots[Math.floor(i)]
    return { x: a.x, y: a.y, z: 0.7, tilt: 1, dist: 9.5, px: this.W / 6.6, ox: 0, oy: this.H * 0.06 }
  }
  private aimAt(d: number) {
    const c = this.cam; c.k = Math.min(1, c.k + d / c.dur)
    const to = this.wanted()
    if (c.to === 'ride' && this.view) { this.view = between(this.view, to, 1 - Math.exp(-d * 7)); return }
    this.view = c.k < 1 && c.from ? between(c.from, to, ease(c.k)) : to
  }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt)
    this.bits.update(d); this.aimAt(dt)
    if (this.fall) {
      const { f, who } = this.fall; f.step(d); who.forEach((t, i) => { t.p.t = f.lean[i] })
    }
    for (const t of [...this.tiles, ...this.leaving, ...(this.held ? [this.held] : [])]) this.moveTile(t, d)
    this.lean(d)
    const b = this.bellAt; b.v += (-b.swing * 190 - b.v * 4) * d; b.swing += b.v * d
    this.life(dt)
    // Words are the last thing to go.
    this.awake = this.busy ? 1 : this.awake - dt
  }
  /** Something is on its way somewhere. */
  get busy() { return this.clock.busy || !!this.fall || this.bits.busy || this.cam.k < 1 || [...this.tiles, ...this.leaving, ...(this.held ? [this.held] : [])].some(t => t.dur > 0 || t.h > 0) }
  private moveTile(t: Tile, d: number) {
    if (t.dur > 0) {
      t.at += d; const k = clamp(t.at / t.dur, 0, 1), e = t.ease === 'fall' ? k * k : ease(k), { from: a, to: b } = t
      t.p = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e) + t.high * 4 * k * (1 - k), a: lerp(a.a, b.a, e), t: lerp(a.t, b.t, e), k: lerp(a.k, b.k, e) }
      // It slides back onto its square as it falls, so its foot starts in the middle and ends at the edge.
      if (k >= 1) { t.dur = 0; const then = t.then; t.then = undefined; then?.() }
    }
    if (t.h > 0 || t.v > 0) { t.v -= 16 * d; t.h += t.v * d; if (t.h <= 0) { t.h = 0; t.v = t.v < -1.2 ? -t.v * 0.35 : 0 } }
    if (t.moodFor > 0 && t.moodFor < 90) { t.moodFor -= d; if (t.moodFor <= 0) { t.mood = null; t.look = null } }
  }
  /** The one in your hand follows the finger. */
  private lean(d: number) {
    const t = this.held; if (!t || t.dur > 0) return
    const a = this.aim, k = Math.min(1, d * 22), sway = this.calm ? 0 : Math.sin(this.clock.t * 5) * 0.025
    if (a) t.p.a += turn(t.p.a, a.a) * (t.p.t > 0.3 && Math.abs(turn(t.p.a, a.a)) > 1 ? 0 : k)
    const want = a && Math.abs(turn(t.p.a, a.a)) < 0.6 ? (a.ok ? a.t : a.t * Math.abs(Math.cos(this.clock.t * 14))) : Math.max(0, sway)
    t.p.t += (want - t.p.t) * k
  }
  /** What they do while you think: one opens an eye, looks at the empty squares and dozes off again. */
  private life(d: number) {
    if (this.calm) { this.blink = 1; return }
    this.blink = this.blink > 3.4 ? 0 : this.blink + d
    if (this.state !== 'play') return
    this.idle -= d
    if (this.idle < 0 && this.tiles.length) { this.idle = 1.6 + this.dice() * 2.4; const t = this.tiles[Math.floor(this.dice() * this.tiles.length)]; if (!t.mood) this.feel(t, 'peek', 1.1, { x: this.dice() * 2 - 1, y: this.dice() * 2 - 1 }) }
  }
  private feelOf(t: Tile): Feel {
    const by = this.state === 'play' && t.a >= 0 && t !== this.held ? this.lonely.find(i => nbrs(this.board, i, j => !this.board.hole[j]).some(j => j === t.a || j === t.b)) : undefined
    if (by !== undefined && !t.mood) { const l = this.towards(t, this.mid(by)); return { mood: 'worry', lx: l.x, ly: l.y } }
    return { mood: t.mood ?? 'sleep', lx: t.look?.x ?? 0, ly: t.look?.y ?? 0 }
  }

  // ---------- painting ----------

  draw(c: Ctx, w: number, h: number) {
    if (this.W !== w || this.H !== h || !this.view) { this.W = w; this.H = h; this.view = this.wanted(); this.cam.k = 1 }
    const eye = this.eye(), col = this.dark ? NIGHT : DAY, q = this.clock.shake ** 2, s = this.clock.t * 60
    c.save(); c.fillStyle = col.sky; c.fillRect(0, 0, w, h); c.lineJoin = c.lineCap = 'round'; c.translate(Math.sin(s * 1.7) * q * w * 0.02, Math.cos(s * 2.3) * q * w * 0.02)
    this.table(c, eye, col); this.tray(c, eye, col)
    const every = [...this.tiles, ...this.line, ...this.leaving, ...(this.held ? [this.held] : [])].filter(t => t.p.k > 0.02 && this.shown(eye, t.p))
    const list = every.map(t => { const f = frameOf({ ...t.p, z: t.p.z + t.h }); return { t, f, s: solid(f) } })
    c.fillStyle = '#3a1626'; c.globalAlpha = this.dark ? 0.4 : 0.24; for (const i of list) shadow(c, eye, i.s); c.globalAlpha = 1
    // Pi stands behind the tray, or waits by the bell at the end of the run.
    if (this.cam.to !== 'top') this.drawPi(c, eye)
    const b = this.bellAt, ring = () => { if (this.shown(eye, { ...b, z: 0 })) bell(c, eye, b.x, b.y, 0.86, b.swing * 0.12) }
    const heading = this.slots[this.slots.length - 1]?.a ?? 0
    // The last one falls onto the bell, so the bell is behind it only when the chain runs away from you.
    const under = Math.sin(heading) < 0.3; if (under) ring()
    for (const { t, f } of sorted(list, eye)) {
      const dark = t.a >= 0 && t.b >= 0 ? (isDark(this.board, t.a) ? 0 : 1) : 0
      drawDomino(c, eye, f, t.coat, t.who, this.feelOf(t), this.clock.t, t.a >= 0 && this.state === 'done' ? { half: dark as 0 | 1, k: this.washed(t.a) } : undefined)
    }
    if (!under) ring()
    this.over(c, eye); this.bits.draw(c, eye); this.bits.drawWords(c, eye, w, h); c.restore()
  }
  private shown(eye: Eye, p: { x: number; y: number; z: number }) { if ((p.y - eye.v.y) * eye.sin + (p.z - eye.v.z) * eye.cos > eye.v.dist - 1.6) return false; const q = eye.p(p.x, p.y, p.z + 0.5), m = q.f * 2.6; return q.x > -m && q.x < this.W + m && q.y > -m && q.y < this.H + m }
  private washed(i: number) { return clamp(this.paint * 3.2 - (waveIndex(this.board, i) / (this.board.w + this.board.h)) * 2.2, 0, 1) }

  private table(c: Ctx, eye: Eye, col: typeof DAY) {
    const v = eye.v, x0 = Math.floor((v.x - 14) / 2.4), y1 = v.y + Math.min(7, v.dist * 0.55), y0 = v.y - 26
    line(c, v.px * 0.045, col.plank, () => {
      for (let i = x0; i < x0 + 13; i++) {
        const X = i * 2.4 + 1.2, a = eye.p(X, y0), b = eye.p(X, y1); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y)
        const o = (((i * 37) % 5) + 5) % 5; for (let y = Math.floor(y0 / 6) * 6 + o; y < y1; y += 6) { const p = eye.p(X, y), q = eye.p(X + 2.4, y); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) }
      }
    })
  }

  private tray(c: Ctx, eye: Eye, col: typeof DAY) {
    const { w, h, hole } = this.board, m = 0.3, z0 = -0.34
    if (!this.shown(eye, { x: w / 2, y: 0, z: 0 }) && eye.v.y < -6) return
    c.fillStyle = '#3a162638'; plate(c, eye, -m + 0.1, -m + 0.2, w + m + 0.28, h + m + 0.2, z0, 0.4); c.fill()
    c.fillStyle = col.edge; for (let z = z0; z < -0.01; z += 0.045) { plate(c, eye, -m, -m, w + m, h + m, z, 0.38); c.fill() }
    c.fillStyle = col.tray; plate(c, eye, -m, -m, w + m, h + m, 0, 0.38); c.fill()
    const beat = this.calm ? 0.8 : 0.65 + 0.35 * Math.sin(this.clock.t * 6), hints = new Set(this.held && this.state === 'play' ? nbrs(this.board, this.held.a, j => this.open(j)) : [])
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = Math.floor(i / w), g = 0.035
      if (hole[i]) {
        // A real hole: its back wall shows because you look in from the front.
        plate(c, eye, x + g, y + g, x + 1 - g, y + 1 - g, 0, 0.14); c.fillStyle = col.pit; c.fill(); c.save(); c.clip()
        plate(c, eye, x + g, y + g, x + 1 - g, y + 1 - g, -0.42, 0.14); c.fillStyle = col.deep; c.fill(); c.restore(); continue
      }
      const shake = (this.lonely.includes(i) && this.state === 'play') || this.left.has(i) ? this.shiver() : 0, X = x + shake
      const sunk = this.lit && !this.lit.many.has(i) && !this.lit.few.has(i)
      plate(c, eye, X + g, y + g, X + 1 - g, y + 1 - g, 0, 0.14); c.fillStyle = col.lip; c.fill()
      plate(c, eye, X + g, y + g + 0.055, X + 1 - g, y + 1 - g, 0, 0.14)
      const wash = this.paint > 0 ? this.washed(i) : 0, to = isDark(this.board, i) ? '#a48cff' : '#ffe28a'
      c.fillStyle = wash ? mix(col.cell, to, wash) : hints.has(i) ? mix(col.cell, '#b9a2ff', beat * 0.75) : col.cell; c.fill()
      if (sunk) { c.fillStyle = col.tray; c.globalAlpha = 0.62; c.fill(); c.globalAlpha = 1 }
      if (hints.has(i)) this.ringed(c, eye, X, y, '#7b61ff', 0.07, beat)
      if (this.state === 'mark' && this.marked.has(i)) { plate(c, eye, X + 0.1, y + 0.12, X + 0.9, y + 0.9, 0.003, 0.14); c.fillStyle = '#ff6b6b'; c.globalAlpha = 0.28; c.fill(); c.globalAlpha = 1; this.ringed(c, eye, X, y, '#e0403f', 0.075, 1, true) }
      if (this.lit?.many.has(i)) this.ringed(c, eye, X, y, '#f04747', 0.09)
      if (this.lit?.few.has(i)) this.ringed(c, eye, X, y, '#c98600', 0.08, 1, true)
      if (this.lonely.includes(i) && this.state === 'play' && this.clock.t > this.lonelyAt) this.sign(c, eye, X, y, '!')
      if (this.left.has(i)) this.sign(c, eye, X, y, '?')
    }
  }
  private shiver() { const t = this.clock.t - this.lonelyAt; return this.calm || t < 0 ? 0 : Math.sin(t * 46) * 0.05 * (Math.exp(-t * 3.4) + (t % 2.6 < 0.35 ? 0.45 : 0)) }
  private ringed(c: Ctx, eye: Eye, x: number, y: number, col: string, wide: number, a = 1, dash = false) { const f = eye.p(x, y).f; plate(c, eye, x + 0.09, y + 0.11, x + 0.91, y + 0.91, 0.004, 0.14); c.strokeStyle = col; c.lineWidth = f * wide; c.globalAlpha = a; if (dash) c.setLineDash([f * 0.13, f * 0.11]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1 }
  private sign(c: Ctx, eye: Eye, x: number, y: number, s: string) {
    const p = eye.p(x + 0.5, y + 0.53), f = p.f
    if (s === '?') { plate(c, eye, x + 0.09, y + 0.11, x + 0.91, y + 0.91, 0.005, 0.14); c.fillStyle = '#f04747'; c.fill() } else this.ringed(c, eye, x, y, '#f04747', 0.09)
    c.save(); c.translate(p.x, p.y); c.scale(1, lerp(1, eye.cos, 0.7)); c.font = `700 ${f * 0.62}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = s === '?' ? '#ffffff' : '#e03c3c'; c.fillText(s, 0, f * 0.03); c.restore()
  }
  /** Partners, each tied to a square of its own. */
  private over(c: Ctx, eye: Eye) {
    for (const [f, m] of this.links) { const a = this.mid(f), b = this.mid(m), p = eye.p(a.x, a.y, 0.01), q = eye.p(b.x, b.y, 0.01), u = p.f; line(c, u * 0.24, '#a86f00', () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) }); line(c, u * 0.15, '#ffc83d', () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) }); for (const z of [p, q]) { c.fillStyle = '#a86f00'; c.beginPath(); c.arc(z.x, z.y, u * 0.18, 0, 7); c.fill(); c.fillStyle = '#ffc83d'; c.beginPath(); c.arc(z.x, z.y, u * 0.13, 0, 7); c.fill() } }
  }
  private drawPi(c: Ctx, eye: Eye) {
    const { w } = this.board, away = this.cam.to === 'ride', x = away ? this.bellSpot.x + 1.25 : w - 0.75, y = away ? this.bellSpot.y - 0.2 : -0.95
    if ((!away && !piBehind(this.board)) || !this.shown(eye, { x, y, z: 0 })) return
    const p = eye.p(x, y, this.pi.hop), g = eye.p(x, y, 0), k = p.f * 0.0128, f = this.held?.p ?? this.tiles[this.tiles.length - 1]?.p
    c.fillStyle = '#3a162633'; c.beginPath(); c.ellipse(g.x, g.y, p.f * 0.42, p.f * 0.42 * Math.max(0.3, eye.cos * 0.6), 0, 0, 7); c.fill()
    c.save(); c.translate(p.x, p.y); c.scale(k, k * lerp(1, eye.sin, 0.25)); drawPi(c, { mood: this.lonely.length && this.state === 'play' ? 'scared' : this.pi.mood, look: f ? { x: clamp((f.x - x) / 3, -1, 1), y: 0.7, shut: this.blink < 0.12 } : { x: -0.4, y: 0.6, shut: this.blink < 0.12 }, t: this.clock.t, up: this.pi.up }); c.restore()
  }
}
