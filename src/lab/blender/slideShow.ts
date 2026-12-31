import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, Lens, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { DARK, LIGHT, PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { castPainter } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { doneRows, dragCommits, dragDistance, isSolved, lineToGap, shuffle, slide, solvedBoard, tileFor, type Dir, type Size } from '../../lib/slide'

/**
 * Lab: Slide in 3D, three looks over one game. The rules are the real ones
 * (src/lib/slide.ts). A push is physics: only the block under your finger is
 * driven, and it moves the others by knocking into them, one after another.
 * Models and pictures come from slide.py.
 */
export type Look = 'wood' | 'bake' | 'music'
/** What the page may want to play a sound for. `v` is the tile, `k` how hard, 0 to 1. */
/** `hop` is a block's turn in a finished row or in the last wave. */
export type Noise = 'knock' | 'hop' | 'slide' | 'home' | 'row' | 'no' | 'duck' | 'pop' | 'solved' | 'drop'
/** Seconds between two blocks of a pushed row setting off. */
const GAP = 0.045, WIDE = 4.2, TOP = 0.45
const PAINT = ['#6fd3ff', '#ff8fb8', '#ffc83d', '#4fd6a8', '#c9b8ff'], INK = ['#0b4a68', '#7a1744', '#6b3f00', '#0d5240', '#3a2a7c'], GOLD = '#ffcf5c', BRASS = '#ffbb55'
interface Block { v: number; x: number; z: number; vx: number; vz: number; y: number; vy: number; wait: number; tip: number; tv: number; ax: 0 | 1; sq: number; sv: number; hop: number; home: number; done: number; shake: number; /** When it last made a sound. */ rang: number }
interface Push { ids: number[]; way: readonly [number, number]; t: number }
interface Bit { at: V3; v: V3; t: number; s: string; c: string; k: number; long: number }

const MOODS: Record<Look, readonly [Mood, Mood]> = {
  wood: [{ ...LIGHT, top: rgb('#d5f3e8'), low: rgb('#bfe9dc') }, { ...DARK, top: rgb('#57407a'), low: rgb('#6b5591') }],
  bake: [{ ...LIGHT, top: rgb('#fff1dc'), low: rgb('#ffe3d6') }, { ...DARK, top: rgb('#5b3f70'), low: rgb('#8a5d80') }],
  music: [{ ...LIGHT, top: rgb('#ffe6f1'), low: rgb('#e9dcff') }, { ...DARK, top: rgb('#4d3770'), low: rgb('#7d5a96') }],
}

export class SlideShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  on?: (what: Noise, v: number, k: number) => void
  board: number[] = []; moves = 0; solved = false
  private blocks: Block[] = []; private push: Push | null = null; private bits: Bit[] = []; private cheered: number[] = []
  private t = 0; private night = -1; private still = 0; private since = 0; private gap = 0
  /** Pi in its hole: how far up it is, where, and how long it stays down. */
  private up = 0; private uv = 0; private hole = 0; private down = 0.7
  private turn = 0; private spin = 0; private dance = 0
  private finger: { at: V3; pos: number | null; line: ReturnType<typeof lineToGap>; moved: boolean; far: number; v: number; t: number; x: number; y: number } | null = null
  private readonly lens = new Lens(); private ratio = 0.76; private high = 470
  constructor(readonly look: Look, public n: Size, private readonly rng: () => number = Math.random) { this.pi.led = true; this.pi.room = 0; this.deal() }

  // ---------- the game ----------
  deal(n = this.n, board = shuffle(this.rng, n)) {
    this.n = n; this.board = board; this.moves = 0; this.solved = false; this.cheered = doneRows(board, n); this.push = null; this.finger = null; this.bits = []; this.dance = 0; this.since = 0; this.still = 0; this.pi.crown = false; this.pi.yaw = 0
    this.gap = this.hole = board.indexOf(0); this.up = 0; this.uv = 0; this.down = this.pi.calm ? 0 : 0.75
    this.blocks = board.flatMap((v, p) => { if (!v) return []; const [x, z] = this.cell(p), drop = !this.pi.calm; return [{ v, x, z, vx: 0, vz: 0, y: drop ? 3.4 : 0, vy: 0, wait: drop ? (p % n + Math.floor(p / n)) * 0.045 + this.rng() * 0.05 : 0, tip: 0, tv: 0, ax: 0 as const, sq: 0, sv: 0, hop: 9, home: 9, done: this.cheered.includes(Math.floor(p / n)) ? 9 : -1, shake: 9, rang: -1 }] })
    this.feel('happy')
  }
  /** A board this many moves from the end, for trying the last moments. */
  nearly(rows = false) {
    let b = solvedBoard(this.n); const n = this.n, go: Dir[] = rows ? ['down', 'down', 'right', 'up', 'right', 'down'] : ['right', 'down', 'right']
    for (const d of go) { const p = tileFor(b, n, d); if (p !== null) b = slide(b, n, p)!.board }
    this.deal(n, b)
  }
  private get size() { return WIDE / this.n }
  private cell(p: number): readonly [number, number] { const c = this.size, m = (this.n - 1) / 2; return [(p % this.n - m) * c, (Math.floor(p / this.n) - m) * c] }
  private of(v: number) { return this.blocks.find(b => b.v === v)! }
  private feel(f: Feel) { this.pi.set(f); this.since = 0 }
  go(d: Dir) { this.tap(tileFor(this.board, this.n, d)) }
  /** Plays a move. The rules answer at once; the blocks catch up. */
  tap(p: number | null) {
    if (p === null || this.solved) return
    const line = lineToGap(this.board, this.n, p), r = slide(this.board, this.n, p); this.still = 0
    if (!line || !r) { const v = this.board[p]; if (v) { this.of(v).shake = 0; this.on?.('no', v, 1); this.feel('oops') } return }
    const ids = line.cells.map(q => this.board[q]).reverse(), was = new Set(this.board.flatMap((v, i) => (v === i + 1 ? [v] : [])))
    this.board = r.board; this.moves += r.moved; this.gap = r.board.indexOf(0)
    this.shove(ids, line.dir); this.on?.('slide', ids[0], ids.length)
    // Pi ducks before the first block gets there, and comes up where the last one was.
    this.down = Math.max(this.down, 0.2 + ids.length * 0.03); if (this.look === 'wood') this.on?.('duck', 0, 1)
    const rows = doneRows(r.board, this.n), fresh = rows.filter(q => !this.cheered.includes(q))
    this.cheered.push(...fresh)
    for (const b of this.blocks) { const at = r.board.indexOf(b.v), done = rows.includes(Math.floor(at / this.n)); if (at === b.v - 1 && !was.has(b.v)) b.home = -0.16; if (!done) b.done = -1; else if (b.done === -1) { const w = 0.22 + (at % this.n) * (this.look === 'music' ? 0.17 : 0.07); b.done = -w; if (fresh.includes(Math.floor(at / this.n))) b.hop = -w } }
    if (isSolved(r.board)) this.finish(); else if (fresh.length) { this.on?.('row', fresh[0], 1); this.feel('star') } else if (this.look !== 'wood') this.feel(this.moves % 5 ? 'wait' : 'happy')
  }
  private shove(ids: number[], dir: Dir) { const way = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const)[dir]; this.push = { ids, way, t: 0 }; this.of(ids[0]).sv -= 1.6 }
  /** When each place has its turn in the last wave: corner to corner, or in the order of the tune. */
  private wave(p: number) { return this.look === 'music' ? p * Math.min(0.2, 3.2 / this.n ** 2) : (Math.floor(p / this.n) + (p % this.n)) * 0.07 }
  private finish() { this.solved = true; this.dance = 1e-6; this.on?.('solved', 0, this.pi.calm ? 0 : 1); this.blocks.forEach(b => { const w = this.wave(b.v - 1) + 0.3; b.hop = -w; if (b.done < 0) b.done = -Math.min(0.99, w) }) }

  // ---------- fingers ----------
  private under(x: number, y: number): V3 { const e = this.lens.eye, q = this.lens.under(x, y, [0, 0, 0]), k = (TOP * this.size - e[1]) / (q[1] - e[1]); return [e[0] + (q[0] - e[0]) * k, TOP * this.size, e[2] + (q[2] - e[2]) * k] }
  private pos(p: V3): number | null { const c = Math.floor((p[0] + WIDE / 2) / this.size), r = Math.floor((p[2] + WIDE / 2) / this.size); return c < 0 || r < 0 || c >= this.n || r >= this.n ? null : r * this.n + c }
  /** Where the middle of a cell is in the picture, for a script or a pointing hand. */
  spot(p: number) { const [x, z] = this.cell(p); return this.lens.see([x, TOP * this.size, z]) }
  /** Presses at a point of the picture, 0 to 1 each way. */
  press(x: number, y: number, t: number) {
    this.still = 0; if (this.solved) { this.feel('giggle'); return }
    const at = this.under(x, y), pos = this.pos(at), line = pos === null ? null : lineToGap(this.board, this.n, pos)
    if (pos === this.gap && this.look === 'wood') { this.feel('giggle'); this.on?.('pop', 0, 1); this.uv += 3 }
    this.finger = { at, pos, line, moved: false, far: 0, v: 0, t, x, y }
    if (line) { this.shove(line.cells.map(q => this.board[q]).reverse(), line.dir) }
  }
  drag(x: number, y: number, t: number) {
    const f = this.finger; if (!f) return
    this.still = 0; if (Math.hypot((x - f.x) * this.ratio, y - f.y) * this.high > 6) f.moved = true
    if (!f.moved || !f.line || !this.push) return
    const p = this.under(x, y), w = this.push.way, far = dragDistance((p[0] - f.at[0]) * w[0] + (p[2] - f.at[2]) * w[1], this.size), dt = Math.max(1, t - f.t)
    f.v = f.v * 0.4 + ((far - f.far) / dt) * 0.6; f.far = far; f.t = t
    if (far > this.size * 0.1 && this.look === 'wood') { if (this.down <= 0) this.on?.('duck', 0, 1); this.down = Math.max(this.down, 0.12) }
  }
  drop(x: number, y: number) {
    const f = this.finger; this.finger = null; if (!f) return
    if (!f.moved) { this.tap(f.pos); return }
    const px = this.lens.see([0, 0, 0]).s * this.high
    if (f.line) { if (dragCommits(f.far * px, this.size * px, f.v * px)) this.tap(f.pos); else this.push = null; return }
    const dx = (x - f.x) * this.ratio * this.high, dy = (y - f.y) * this.high; if (Math.max(Math.abs(dx), Math.abs(dy)) >= 24) this.go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
  }
  cancel() { this.finger = null; this.push = null }

  // ---------- time ----------
  get resting() { return this.pi.calm && this.still > 0.8 }
  get quiet() { return !this.solved && this.still > 2.5 }
  doze(asleep: boolean) { this.still = 0; if (!this.solved) this.feel(asleep ? 'sleep' : 'wait') }
  update(real: number) {
    const { pi } = this, calm = pi.calm; this.t += real; this.still += real; this.since += real
    const sky = +this.dark; if (this.night < 0) this.night = sky; if (Math.abs(this.night - sky) > 0.002) { this.still = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-3 * real)) }
    if (calm) this.place(real); else { const steps = Math.max(1, Math.ceil(real * 240)); for (let i = 0; i < steps; i++) this.step(real / steps) }
    for (const b of this.bits) { b.t += real; b.v = [b.v[0], b.v[1] - (b.s === 'note' ? -0.2 : 6) * real, b.v[2]]; b.at = [b.at[0] + b.v[0] * real, b.at[1] + b.v[1] * real, b.at[2] + b.v[2] * real] }
    this.bits = this.bits.filter(b => b.t < b.long)
    // Pi.
    if (this.since > 1.5 && !this.solved && pi.feel !== 'wait' && pi.feel !== 'sleep') this.feel('wait')
    this.down -= real; const show = this.down <= 0 && !(this.finger?.moved && this.finger.far > this.size * 0.1)
    if (this.hole !== this.gap && (this.up < 0.12 || calm) && !this.solved && this.down < 0.05) { this.hole = this.gap; if (this.look === 'wood') { this.on?.('pop', 0, 0.6) } }
    const to = show && (this.hole === this.gap) ? 1 : 0
    if (calm) this.up = to; else for (let i = 0; i < 2; i++) { this.uv += ((to - this.up) * (to ? 300 : 3600) - this.uv * (to ? 17 : 110)) * Math.min(real, 1 / 60) / 2; this.up += (this.uv * Math.min(real, 1 / 60)) / 2 }
    this.spin *= Math.exp(-2.2 * real); this.turn += (this.spin + (this.solved && this.look === 'music' && !calm ? 1.6 : 0)) * real
    if (this.dance) { const was = this.dance; this.dance += real; const end = this.look === 'music' ? this.wave(this.n ** 2 - 1) + 0.3 : 0.75; if (was < end && this.dance >= end && !calm) this.on?.('hop', this.n ** 2, 1); if (was < 0.95 && this.dance >= 0.95) { this.feel('party'); pi.crown = true; if (!calm) this.burst() } if (this.dance > 6 && this.since > 4) this.feel('proud') }
    const look = this.push && this.push.t < 0.5 ? this.of(this.push.ids[0]) : null
    pi.look = this.look === 'wood' ? (look ? [clamp(look.x - this.cell(this.hole)[0], -1, 1), 0] : [Math.sin(this.t * 0.7) * 0.5, 0.35]) : look ? [clamp(look.x * 0.5, -1, 1), -0.9] : [0, -0.55]
    pi.update(real)
  }
  /** Reduced motion: everything is where it belongs. */
  private place(real: number) { for (const b of this.blocks) { const [x, z] = this.cell(this.board.indexOf(b.v)); Object.assign(b, { x, z, y: 0, wait: 0 }); if (b.home < 0) this.on?.('home', b.v, 1); b.home = 9; b.hop = 9; b.shake += real; if (b.done > -1) b.done = 9 } this.push = null }
  private step(h: number) {
    const c = this.size, f = this.finger, p = this.push
    if (p) p.t += h
    for (const b of this.blocks) {
      const [tx, tz] = this.cell(this.board.indexOf(b.v)), i = p ? p.ids.indexOf(b.v) : -1
      if (i === 0 && f?.moved && f.line) { const x = tx + p!.way[0] * f.far, z = tz + p!.way[1] * f.far; b.vx = clamp((x - b.x) / h, -30, 30); b.vz = clamp((z - b.z) / h, -30, 30); b.x += b.vx * h; b.z += b.vz * h }
      else {
        // A push runs through a row of touching blocks at once, so the front one shoots off first and the rest follow and knock into it in turn.
        const own = i < 0 || (!(f?.moved && f.line) && p!.t >= (p!.ids.length - 1 - i) * GAP), k = own ? 760 : 0, d = own ? (i < 0 ? 40 : 20) : 7
        b.vx += ((tx - b.x) * k - b.vx * d) * h; b.vz += ((tz - b.z) * k - b.vz * d) * h; b.x += b.vx * h; b.z += b.vz * h
      }
      if (b.wait > 0) b.wait -= h; else if (b.y > 0 || b.vy) { b.vy -= 34 * h; b.y += b.vy * h; if (b.y <= 0) { const v = -b.vy; b.y = 0; b.vy = v > 2.2 ? v * 0.24 : 0; if (v > 3) { this.on?.('drop', b.v, clamp(v / 14, 0, 1)); b.sv -= v * 0.45 } } }
      b.tv += (-b.tip * 700 - b.tv * 22) * h; b.tip += b.tv * h; b.sv += (-b.sq * (this.look === 'bake' ? 420 : 900) - b.sv * (this.look === 'bake' ? 13 : 34)) * h; b.sq = clamp(b.sq + b.sv * h, -0.22, 0.22)
      b.shake += h; if (b.hop < 0 && b.hop + h >= 0) this.on?.('hop', b.v, 1); b.hop += h; const was = b.home; b.home += h; if (was < 0 && b.home >= 0) { this.on?.('home', b.v, 1); if (this.look !== 'wood') this.sparkle(b) }
      if (b.done > -1) b.done += h
    }
    if (!p) return
    const [wx, wz] = p.way, along = (b: Block) => b.x * wx + b.z * wz, speed = (b: Block) => b.vx * wx + b.vz * wz, set = (b: Block, s: number, v: number) => { if (wx) { b.x = s * wx; b.vx = v * wx } else { b.z = s * wz; b.vz = v * wz } }
    const soft = this.look === 'bake', near = c * 0.972, bang = (b: Block, v: number, by = b) => { b.ax = wx ? 1 : 0; b.sv -= v * (soft ? 0.5 : 0.16); if (!soft) b.tv += v * 0.32 * (wx || wz); if (v > 2.4 && this.t - by.rang > 0.15) { by.rang = this.t; this.on?.('knock', by.v, clamp(v / 12, 0.08, 1)); this.spin += v * 0.12 } }
    for (let i = 0; i < p.ids.length; i++) {
      const b = this.of(p.ids[i]), next = i + 1 < p.ids.length ? this.of(p.ids[i + 1]) : null
      if (next) {
        const lap = near - (along(next) - along(b)); if (lap <= 0) continue
        const a = speed(b), q = speed(next), hold = !i && f?.moved
        if (a > q) { const e = soft ? 0.1 : 0.45, m = (a + q) / 2, r = ((a - q) * e) / 2; if (!hold) set(b, along(b), m - r); set(next, along(next), hold ? a : m + r); if (a - q > 0.7) bang(next, a - q, hold ? next : b) }
        if (hold) set(next, along(next) + lap, speed(next)); else { set(b, along(b) - lap / 2, speed(b)); set(next, along(next) + lap / 2, speed(next)) }
      } else {
        // The one in front stops against the tray, or against whoever is already there.
        const [tx, tz] = this.cell(this.board.indexOf(b.v)), stop = tx * wx + tz * wz + (f ? c : 0) + c * 0.014
        if (along(b) > stop) { const v = speed(b); set(b, stop, v > 0 ? -v * (soft ? 0.12 : 0.28) : v); if (v > 0.7) bang(b, v) }
      }
    }
  }
  private sparkle(b: Block) {
    if (this.look === 'music') this.bits.push({ at: [b.x, 0.5, b.z], v: [(this.rng() - 0.5) * 0.5, 1.5, 0.1], t: 0, s: 'note', c: PAINT[Math.floor((b.v - 1) / this.n)], k: 0.9, long: 1.3 })
    else for (let i = 0; i < 7; i++) { const a = i * 0.9; this.bits.push({ at: [b.x, 0.5, b.z], v: [Math.cos(a) * 1.4, 2.4, Math.sin(a) * 1.4], t: 0, s: 'pearl', c: ['#ffffff', '#ffd3e0', '#fff0a8'][i % 3], k: 1.3, long: 0.6 }) }
  }
  private burst() { const [x, z] = this.cell(this.n * this.n - 1); for (let i = 0; i < 46; i++) { const a = this.rng() * 6.28, v = 0.8 + this.rng() * 2.6; this.bits.push({ at: [x, 0.8, z], v: [Math.cos(a) * v - 1.1, 3.4 + this.rng() * 3, Math.sin(a) * v - 1], t: 0, s: this.look === 'music' && i % 3 === 0 ? 'note' : i % 4 ? 'pearl' : 'star', c: [...PAINT, '#ffffff'][i % 6], k: i % 4 ? 1.5 : 0.1, long: 1.2 + this.rng() * 0.8 }) } }

  // ---------- the picture ----------
  private tint(a: string, b: string) { return mix(rgb(a), rgb(b), Math.max(0, this.night)) }
  private block(P: Pen, b: { v: number; done: number }, m: Mat, i: number) {
    const row = Math.floor((b.v - 1) / this.n), last = b.v === this.n * this.n, at = [((b.v * 0.37) % 1) * 2, ((b.v * 0.61) % 1) * 2] as const, dim = this.tint('#ffffff', '#d9cbea')
    const paint = mix(mix(rgb(PAINT[row]), [1, 1, 1], 0), [0.55, 0.45, 0.75], Math.max(0, this.night) * 0.22), star = (y: number, c: string, f: Finish) => P.draw('star', put(m, 0, y, 0, -Math.PI / 2, 0, 0, 0.32), c, f)
    if (this.look === 'wood') {
      P.draw('core', m, last ? mix(rgb('#ffcf70'), dim, 0.15) : dim, { shine: 0.3, pic: { name: 'wood', size: 1.7, at } })
      if (last) star(0.47, GOLD, { shine: 0.8 }); else { P.draw('ink', put(m, 0, 0.402, 0), INK[row], { shine: 0.05, shadow: false }); P.draw(`cut${b.v}`, m, paint, { shine: 0.55, pic: { name: 'grain', size: 2.2, at } }) }
    } else if (this.look === 'bake') {
      P.draw('cake', m, mix(rgb('#ffd590'), dim, 0.12), { shine: 0.05, pic: { name: 'sponge', size: 1.1, at } }); P.draw('glaze', put(m, 0, 0, 0, 0, (b.v % 4) * Math.PI / 2), paint, { shine: 0.8 })
      if (last) star(0.42, '#fff8ec', { shine: 0.7 }); else P.draw(`num${b.v}`, put(m, 0, 0.395, 0), INK[row], { shine: 0.75 })
      // A finished row gets its icing: a ring of pearls, then the cherry in a corner.
      if (b.done > 0) { const g = Math.min(1, b.done / 0.35); for (let j = 0; j < 12; j++) { const q = clamp(g * 14 - j, 0, 1); if (!q) continue; const a = (j / 12) * 6.283, r = 0.43 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 0.94; P.draw('pearl', put(m, clamp(Math.cos(a) * r, -0.4, 0.4), 0.41 + (1 - q) * 0.3, clamp(Math.sin(a) * r, -0.4, 0.4), 0, 0, 0, q * 0.95), '#fffaf2', { shine: 0.8, shadow: false }) } const u = clamp((b.done - 0.35) / 0.25, 0, 1); if (u) P.draw('cherry', put(m, 0.31, 0.4 + (1 - u * u) * 1.2, -0.31, 0, i, 0, 0.86), '#ffffff', { shine: 0.95 }) }
    } else {
      const lit = b.done > 0 ? Math.max(0.1, 0.55 * Math.exp(-b.done * 2)) : 0
      P.draw('tile', m, paint, { shine: 0.9, glow: lit }); P.draw('wire', put(m, 0, 0.362, 0), BRASS, { shine: 2 })
      if (last) star(0.4, BRASS, { shine: 2 }); else P.draw(`num${b.v}`, put(m, 0, 0.35, 0), mix(rgb(INK[row]), [0, 0, 0], 0.1), { shine: 0.6 })
    }
  }
  private solids(P: Pen) {
    const { look, n } = this, c = this.size, T = this.pi.calm ? 0 : this.t, W = '#ffffff', tint = (a: string, b: string) => this.tint(a, b), end = n * n - 1, grain = { name: 'wood', size: 3.2, at: [0.2, 0.4] as const }
    if (look === 'wood') {
      P.draw('table', put(I, 0, -0.23, 0), tint('#a9e2cf', '#7d9fb0'), { shine: 0.1, shadow: false }); P.draw('tray', I, tint('#ffd9a8', '#d8b0a8'), { shine: 0.35, pic: grain }); P.draw('bed', I, tint('#fff1dc', '#cbb5d2'), { shine: 0.1, pic: { ...grain, size: 4.6 } })
      P.draw('rings', put(I, -1.75, -0.22, -3.35, 0, 0.3, 0, 0.95), W); P.draw('car', put(I, 1.65 + Math.sin(T * 0.4) * 0.05, -0.22, -3.2, 0, -0.45, 0, 1.1), W)
      ;['#ff8fb8', '#ffc83d', '#7b8cff'].forEach((q, i) => P.draw('peg', put(I, -1.9 + i * 0.36, -0.13, 3.05 + (i % 2) * 0.12, 0, 0.3 - i * 0.35, Math.PI / 2, 0.95), q, { shine: 0.5 }))
    } else if (look === 'bake') {
      P.draw('drape', put(I, 0, -0.235, 0), tint(W, '#cdb4dc'), { shine: 0.05, pic: { name: 'gingham', size: 3.1, at: [0, 0] } }); P.draw('tray', I, tint('#fff6ff', '#d8c8ec'), { shine: 0.8 }); P.draw('bed', I, tint('#ffe9d9', '#c6a9c4'), { shine: 0.4 })
      P.draw('buns', put(I, -1.75, -0.2, -3.2, 0, 0.4, 0, 0.82), W); P.draw('jug', put(I, 1.75, -0.2, -3.2, 0, 0.5, 0, 0.95), W)
    } else {
      P.draw('table', put(I, 0, -0.23, 0), tint('#ffd0e2', '#7f5a92'), { shine: 0.3, shadow: false }); P.draw('chest', I, tint('#8a63d2', '#7a58bb'), { shine: 0.95 }); P.draw('trim', I, BRASS, { shine: 2 }); P.draw('bed', I, tint('#6b469f', '#573a86'), { shine: 0.3 })
      const l = put(I, 0, 0.28, -2.62, -0.3, 0, 0, 1, 0.82, 1); P.draw('lid', l, tint('#8a63d2', '#7a58bb'), { shine: 0.95 }); P.draw('cushion', put(l, 0, 0, 0.15), tint('#ffb3cd', '#d98db4'), { shine: 0.1 })
      P.draw('key', put(put(I, 1.5, 0.08, 2.55, 0, -Math.PI / 2, 0, 0.7), 0, 0, 0, this.turn * 0.8), BRASS, { shine: 2 })
    }
    // The gap.
    if (!this.solved || look === 'music') {
      const [x, z] = this.cell(this.solved ? end : this.hole), g = put(I, x, 0.002, z, 0, 0, 0, c * 0.98)
      if (look === 'wood') P.draw('hole', g, tint('#e9b983', '#b98f9c')); else if (look === 'bake') { const [gx, gz] = this.cell(this.gap); P.draw('paper', put(I, gx, 0.004, gz, 0, 0.2, 0, c), tint(W, '#dccdec')) }
      else { const [gx, gz] = this.cell(this.solved ? end : this.gap), k = c * 0.3; P.draw('gear', put(I, gx - k * 0.52, 0.05, gz - k * 0.45, 0, this.turn, 0, k), BRASS, { shine: 2 }); P.draw('gear', put(I, gx + k * 0.72, 0.09, gz + k * 0.72, 0, -this.turn * 1.4 + 0.2, 0, k * 0.72), '#ffb38a', { shine: 2 }) }
    }
    this.blocks.forEach((b, i) => {
      const hop = b.hop > 0 && b.hop < 0.4 ? Math.sin((b.hop / 0.4) * Math.PI) * 0.34 : 0, sh = b.shake < 0.35 ? Math.sin(b.shake * 54) * (0.35 - b.shake) * 0.22 : 0, home = this.board.indexOf(b.v) === b.v - 1 && b.home > 0, low = look === 'wood' && home ? -0.045 * c * Math.min(1, b.home / 0.12) : 0
      const held = this.finger && this.push?.ids[0] === b.v ? -0.02 : 0, flat = b.y > 0.01 ? 0 : b.sq, a = 1 + flat, e = 1 - flat * 0.5, s = [b.ax ? a : e, 1 - (b.y > 0.01 ? 0 : b.sq < 0 && !b.vx && !b.vz ? -b.sq : flat * 0.5), b.ax ? e : a]
      this.block(P, b, put(I, b.x + sh, b.y + hop + low + held, b.z, b.ax ? 0 : b.tip * 0.5, 0, b.ax ? -b.tip * 0.5 : 0, c * s[0], c * s[1], c * s[2]), i)
    })
    // The piece that was missing drops into the last corner, and Pi has the top of it (or the music box's little stage).
    const [ex, ez] = this.cell(end), u = this.pi.calm ? 1 : clamp((this.dance - 0.35) / 0.4, 0, 1), fall = 1 - ease(u), stage = look === 'music'
    if (this.dance && u > 0) { if (stage) P.draw('disc', put(I, ex, -0.25 + ease(u) * 0.5, ez, 0, this.turn, 0, c), BRASS, { shine: 2 }); else this.block(P, { v: n * n, done: this.dance - 1 }, put(I, ex, fall * fall * 3.2, ez, 0, fall * 2, 0, c), 0) }
    for (const b of this.bits) { const k = b.k * Math.min(1, (b.long - b.t) * 4); P.draw(b.s, put(I, ...b.at, 0, b.t * 5, b.s === 'note' ? Math.sin(b.t * 6) * 0.3 : b.t * 7, k), b.c, { shine: 0.5, shadow: false, glow: b.s === 'note' ? 0.4 : 0.15 }) }
    this.friend(P, c, ex, ez)
  }
  /** Pi: in the hole, at the back of the bakery, or conducting; and on top of the last piece at the end. */
  private friend(P: Pen, c: number, ex: number, ez: number) {
    const v = this.pi.calm ? 1 : ease(clamp((this.dance - 0.6) / 0.45, 0, 1)), wood = this.look === 'wood', k0 = wood ? c * 0.45 : 0.56, k1 = Math.min(0.6, Math.max(0.42, c * 0.46))
    const [hx, hz] = this.cell(this.hole), seat: V3 = wood ? [hx, -c * 0.5 + this.up * c * 1.02, hz + c * 0.02] : [this.look === 'bake' ? 0 : -0.02, this.look === 'bake' ? 0.66 : 0.72, this.look === 'bake' ? -2.98 : -2.36], stand: V3 = [ex, (this.look === 'music' ? 0.3 : 0.44 * c) + 1.17 * k1, ez]
    const on = this.dance ? v : 0, at = mix(seat, stand, on), jump = this.dance ? Math.sin(on * Math.PI) * 1.1 : 0, k = lerp(k0, k1, on), twirl = this.look === 'music' && this.dance > 1.1 && !this.pi.calm ? this.turn * 1.5 : 0
    if (wood && !this.dance && this.up < 0.04) return
    const m = put(I, at[0], at[1] + jump, at[2], wood ? lerp(-0.62, -0.42, on) : -0.42, 0, 0, k), body = twirl ? put(m, 0, 0, 0, 0, twirl) : m
    this.pi.hat = this.look === 'bake' ? 1 : 0; this.pi.draw(P, body)
    if (this.look === 'bake' && !this.pi.crown) { const [px, py, pz] = this.pi.at; P.draw('toque', put(body, px, py + 0.66, pz - 0.05, -0.12, 0, Math.sin(this.t * 1.2) * 0.02, 0.92), this.tint('#ffffff', '#e2d4f0')) }
  }
  /** The camera stands as far back as this shape of picture needs (as in nimShow.ts). */
  aim(aspect: number) {
    const PITCH = 1.02, FOV = 0.46, sp = Math.sin(PITCH), cp = Math.cos(PITCH), back: V3 = [0, sp, cp], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], t = Math.tan(FOV / 2)
    const must: V3[] = [[-2.62, 0.3, -2.4], [2.62, 0.3, -2.4], [-2.6, 0, 2.6], [2.6, 0, 2.6], this.look === 'wood' ? [0, 1.5, -2.6] : this.look === 'bake' ? [0, 1.95, -3.2] : [0, 1.95, -3.1], [0, 0, 3]], sides: [V3, number][] = [[[1, 0, 0], t * aspect * 0.985], [[0, cp, -sp], t * 0.98]]
    const edge = ([w, q]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, w) + q * dot(p, back))), far = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1])))
    const at: [number, number, number] = [0, 0, 0]; for (const q of sides) { const mid = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * mid }
    this.lens.look(at, 0, PITCH, far, FOV, aspect)
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.ratio = w / h; this.high = h; this.aim(w / h); this.solids(P)
    const [a, b] = MOODS[this.look], k = Math.max(0, this.night), m = (x: V3, y: V3) => mix(x, y, k), W = c.canvas.width, H = c.canvas.height
    P.flush(this.lens, W, H, { sun: m(a.sun, b.sun), sky: m(a.sky, b.sky), floor: m(a.floor, b.floor), top: m(a.top, b.top), low: m(a.low, b.low), light: a.light }); copyTo(c, P as unknown as Painter, W, H, w, h)
  }
}
