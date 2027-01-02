import { Clock, clamp, ease, lerp, out } from './show/clock'
import type { V3 } from './show/solid3d'
import { nbrs } from '../lib/mines'
import { DIG_MAX, FUSE, HUSH, LID, LID_FAST, partyAt, QUIET, ringOf, sweetGap, zip, type Seen, type SeenCell } from '../lib/minesDig'
import type { Tell } from '../lib/minesRound'
import { seeded } from '../lib/rng'

/**
 * The mole's garden, without any painting: what moves in Mines, and when.
 *
 * You tap, and the mole does the digging. It runs along under the turf and
 * pushes each sod up with its head, one after another like a zip. The garden is
 * told what the player can see (`Seen`) and what just happened (`Tell`), and
 * keeps when each thing started. Two pictures of it only paint: minesGarden.ts
 * in 3D and minesDrawn.ts flat. Neither ever learns where a bomb is before it
 * shows itself, so nothing can move, sound or glance differently near one.
 *
 * Nothing waits for it: a move made while sods are still flying starts its own,
 * and one made while a fuse burns hurries the fuse along.
 */

/** What is on the picture, in units: the board is always 7 wide, whatever its number of cells. */
export const VIEW = { left: -4.05, right: 4.05, top: 5.1, low: -5.35 } as const
export const BOARD = { x: 0, y: 1.05, half: 3.5 } as const
export const ASPECT = (VIEW.right - VIEW.left) / (VIEW.top - VIEW.low)
/** Where a board of w by h cells lies on the picture, in percent, for the buttons over it. Cells are always square. */
export function rectOf(w: number, h: number) {
  const W = VIEW.right - VIEW.left, H = VIEW.top - VIEW.low, tall = (BOARD.half * 2 * h) / w
  return { left: ((BOARD.x - BOARD.half - VIEW.left) / W) * 100, top: ((VIEW.top - BOARD.y - tall / 2) / H) * 100, width: ((BOARD.half * 2) / W) * 100, height: (tall / H) * 100 }
}
/** The mole's hill, and the basket the sweets are kept in. */
export const HILL: V3 = [-2.15, -4.35, 0.25], BASKET: V3 = [1.95, -4.05, 0.1]
const NEVER = Infinity
const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
/** What is heard, when it is heard. */
export type Heard =
  /** The n-th lid of several cracks. */
  | { k: 'crack'; n: number; of: number; ring: { note: number; size: number } | null }
  /** `done`: a number has all its bombs marked. `no`: a tap that does nothing. `drop`: a sweet lands in the basket. */
  | { k: 'done' | 'pop' | 'fuse' | 'hush' | 'boom' | 'flag' | 'unflag' | 'no' | 'quiet' | 'party' | 'lost' }
  | { k: 'sweet' | 'drop'; n: number }

export interface Tile {
  i: number; /** Its middle. */ x: number; y: number
  c: SeenCell
  /** When its lid goes, how long that takes, whether it only pops, and how big its crumbs are. */
  go: number; dur: number; plain: boolean; size: number
  /** When its flag was planted or pulled out, when it was dealt, done, refused, knocked, when it went off, woke up, and turned into a sweet. */
  flag: number; off: number; deal: number; done: number; no: number; knock: number; knockBy: readonly [number, number]; fuse: number; popped: boolean; wake: number; sweet: number; hop: number; party: number
  /** Pressed by a finger and lifted by the number beside it, 0 to 1, on springs. */
  press: number; pv: number; lift: number; lv: number
}
export interface Crumb { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; va: number; r: number; t: number; life: number; col: number }
export interface Piece { j: number; x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number }

/** What the mole is up to. It knows what has happened, and never what will. */
export type Look = 'wait' | 'dig' | 'glad' | 'proud' | 'nod' | 'huh' | 'scared' | 'dizzy' | 'party'

/** How long each of its looks lasts. */
const RESTS: Partial<Record<Look, number>> = { glad: 0.9, proud: 1.3, nod: 0.6, huh: 1.5, dizzy: 2.2 }

export abstract class MinesShow {
  dark = false
  /** The cell size, and the cells. */
  s: number; tiles: Tile[]; seen: Seen; now = 0
  crumbs: Crumb[] = []
  /** The cell somebody touched or opened last, for whoever watches. */ eye = -1
  protected readonly clock = new Clock()
  private readonly dice = seeded(5); private heard: (h: Heard) => void = () => {}
  private finger = -1; private over: readonly number[] = []; private burning = 0
  private still = 0; private last = 0
  /** The mole: what it is up to and since when, how far it is out of its hill, and where it looks. */
  look: Look = 'wait'; since = 0; up = 1; gaze: [number, number] = [0, 0.4]; private due = -9
  /** useBuddies hands the wish for less motion to `pi`. */
  readonly pi: { calm: boolean }
  abstract draw(c: CanvasRenderingContext2D, w: number, h: number): void

  constructor(seen: Seen) { this.seen = seen; this.s = 7 / seen.w; this.tiles = this.lay(seen); this.last = 0.7; const own = this; this.pi = { get calm() { return own.calm }, set calm(on) { own.calm = on } } }
  private lay(seen: Seen) {
    const s = 7 / seen.w
    return seen.cells.map((c, i): Tile => ({
      i, x: BOARD.x + ((i % seen.w) - (seen.w - 1) / 2) * s, y: BOARD.y - (Math.floor(i / seen.w) - (seen.h - 1) / 2) * s, c, go: c.s === 'open' ? -9 : NEVER, dur: LID, plain: false, size: 0, flag: c.s === 'flag' ? -9 : NEVER, off: NEVER,
      deal: this.now + ((i % seen.w) + Math.floor(i / seen.w)) * 0.03, done: c.done ? -9 : NEVER, no: -9, knock: -9, knockBy: [0, 0], fuse: c.s === 'boom' ? -9 : NEVER, popped: c.s === 'boom', wake: c.s === 'mine' ? -9 : NEVER, sweet: c.s === 'candy' ? -9 : NEVER, hop: NEVER, party: NEVER, press: 0, pv: 0, lift: 0, lv: 0,
    }))
  }
  get calm() { return this.clock.calm }
  set calm(on: boolean) { this.clock.calm = on }
  on(heard: (h: Heard) => void) { this.heard = heard }
  /** Everything that moves by itself has come to rest. */
  get busy() { return this.clock.busy || this.now < this.last }
  get resting() { return this.calm && !this.busy && this.still > 0.5 }
  get quiet() { return !this.busy && this.still > 1.5 }
  get shake() { return this.clock.shake }

  // ---------- what the page says ----------
  /** A new board, or another moment of one. */
  reset(seen: Seen) { this.clock.clear(); this.clock.hurry = false; this.clock.shake = 0; this.burning = 0; this.crumbs = []; this.seen = seen; this.s = 7 / seen.w; this.tiles = this.lay(seen); this.eye = -1; this.finger = -1; this.over = []; this.last = this.now + 0.7; this.still = 0; this.set('wait'); this.up = 1; this.due = -9 }
  /** A finger is down on a cell. */
  touch(i: number) { this.finger = i; if (i >= 0) this.eye = i; this.still = 0 }
  /** Somebody points at a cell. An open number lifts the lids around it. */
  point(i: number) { this.over = i >= 0 && this.seen.cells[i].n ? nbrs(this.seen.w, this.seen.h)[i].filter(j => this.seen.cells[j].s === 'closed' || this.seen.cells[j].s === 'flag') : []; if (i >= 0) this.eye = i; this.still = 0 }
  /** The rules have moved on: this is what there is to see now, and what happened. */
  play(seen: Seen, t: Tell) {
    const was = this.seen, { now, clock } = this; this.seen = seen; this.still = 0; this.eye = 'i' in t ? t.i : t.from; this.finger = -1; this.over = []
    if (this.burning) clock.hurry = true
    let end = now, done = false
    if (t.k === 'open') {
      const row = zip(seen.w, t.from, t.cells), ring = ringOf(t.streak, t.lucky)
      row.forEach((d, n) => {
        const q = this.tiles[d.i]; q.go = now + d.at; q.dur = d.dur; q.plain = t.lucky; q.size = ring?.size ?? 0; end = Math.max(end, q.go + d.dur)
        clock.at(d.at, () => { this.heard(t.lucky ? { k: 'pop' } : { k: 'crack', n, of: row.length, ring }); if (!t.lucky) this.spray(q, Math.max(2, Math.round((3 + 6 * q.size) * (row.length > 6 ? 0.6 : 1))), 0.5 + q.size * 0.9, DIG_MAX - 0.03 - d.at) })
      })
    } else if (t.k === 'boom') { end = now + FUSE + 0.6; this.light(t.i, t.lost) }
    else if (t.k === 'flag') { const q = this.tiles[t.i]; q.flag = now; q.off = NEVER; end = now + 0.5; clock.at(0.11, () => { this.heard({ k: 'flag' }); this.spray(q, 5, 0.35, 0.3) }) }
    else if (t.k === 'unflag') { const q = this.tiles[t.i]; q.off = now; end = now + 0.3; clock.at(0, () => { this.heard({ k: 'unflag' }) }) }
    else { this.tiles[t.i].no = now; end = now + 0.35; clock.at(0, () => { this.heard({ k: 'no' }) }) }
    seen.cells.forEach((c, i) => {
      const q = this.tiles[i], w = was.cells[i]; q.c = c
      if (c.done && !w.done) { q.done = Math.max(now, end - 0.1); done = true } else if (!c.done) q.done = NEVER
    })
    if (t.k === 'open' && t.won) end = this.sweeten(end, now + partyAt(zip(seen.w, t.from, t.cells), seen.cells.filter(c => c.s === 'candy').length, this.calm))
    else if (done) clock.at(Math.max(0, end - 0.1 - now), () => { this.heard({ k: 'done' }) })
    this.last = Math.max(this.last, end); this.told(t)
  }
  /** A bomb: the fuse runs, everything holds its breath, and it goes off. */
  private light(i: number, lost: boolean) {
    const { clock, now } = this, q = this.tiles[i], run = this.calm ? 0.05 : FUSE; q.fuse = now; this.burning++
    clock.at(0, () => { this.heard({ k: 'fuse' }) })
    clock.at(run, () => { this.heard({ k: 'hush' }); clock.freeze(HUSH) })
    clock.at(run + 0.002, () => {
      q.popped = true; q.go = -9; this.heard({ k: 'boom' }); clock.jolt(0.9); this.spray(q, 26, 1.1, 0.9, 1.9)
      for (const o of this.tiles) { const dx = o.x - q.x, dy = o.y - q.y, far = Math.max(Math.abs(dx), Math.abs(dy)) / this.s; if (o !== q && far < 2.5) { const l = Math.hypot(dx, dy), k = far < 1.5 ? 1 : 0.45; o.knock = this.now; o.knockBy = [(dx / l) * k, (dy / l) * k] } }
      if (!--this.burning) clock.hurry = false
      this.bang(q)
      if (lost) { let n = 0; for (const o of this.tiles) if (o.c.s === 'mine') o.wake = this.now + 0.3 + n++ * 0.08; this.last = Math.max(this.last, this.now + 0.7 + n * 0.08); clock.at(0.4, () => { this.heard({ k: 'lost' }) }) }
    })
  }
  /** The board is done. Half a beat of quiet, then every bomb turns into a sweet, and they all hop off to be kept. */
  private sweeten(end: number, party: number) {
    const { clock, now } = this, all = this.tiles.filter(q => q.c.s === 'candy'), first = end + QUIET, gap = sweetGap(all.length, this.calm)
    clock.at(end - now, () => { this.heard({ k: 'quiet' }) })
    all.forEach((q, n) => { q.sweet = first + n * gap; q.go = q.sweet; q.dur = LID_FAST; q.size = 0.6; q.off = q.flag < NEVER ? q.sweet : NEVER; clock.at(q.sweet - now, () => { this.heard({ k: 'sweet', n }); this.spray(q, 6, 0.8, 0.5) }) })
    all.forEach((q, n) => { q.hop = party + 0.15 + n * 0.07; clock.at(q.hop + 0.5 - now, () => { this.heard({ k: 'drop', n }) }) })
    for (const q of this.tiles) if (q.c.s === 'open') q.party = party + Math.hypot(q.x, q.y - BOARD.y + 3.5) * 0.045
    clock.at(party - now, () => { this.heard({ k: 'party' }); this.set('party') })
    return party + 0.15 + all.length * 0.07 + 0.9
  }
  /** Throws crumbs out of a cell. They live no longer than `life`. */
  protected spray(q: Tile, count: number, size: number, life: number, speed = 1) {
    if (this.calm) return
    const s = this.s, d = this.dice
    for (let n = 0; n < count; n++) { const a = d() * 6.283, v = (1.2 + d() * 2.2) * speed * s; this.crumbs.push({ x: q.x + Math.cos(a) * 0.25 * s, y: q.y + Math.sin(a) * 0.25 * s, z: 0.3 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.2 * s, vz: (2 + d() * 3) * s * Math.sqrt(speed), a: d() * 6, va: (d() - 0.5) * 22, r: (0.055 + d() * 0.05) * (0.6 + size) * s, t: 0, life: Math.min(life, 0.3 + d() * 0.5), col: Math.floor(d() * 6) }) }
    if (this.crumbs.length > 110) this.crumbs.splice(0, this.crumbs.length - 110)
  }

  // ---------- the mole ----------
  private set(l: Look) { this.look = l; this.since = 0 }
  private told(t: Tell) {
    if (t.k === 'open') { if (t.lucky) this.set('huh'); else { this.due = Math.max(...t.cells.map(i => this.tiles[i].go + this.tiles[i].dur)) + 0.06; this.set('dig') } }
    else if (t.k === 'boom') this.set('scared')
    else if (t.k === 'flag') this.set('nod')
  }
  /** A bomb has gone off in this cell. */
  protected bang(_: Tile) { this.set('dizzy') }
  private mole(d: number) {
    this.since += d
    // Down in the tunnel while it digs, and back up on its hill once the last lid is gone.
    const under = this.look === 'dig' && this.now < this.due
    this.up = this.calm ? 1 : near(this.up, under ? 0 : 1, under ? 34 : 15, d)
    if (this.look === 'dig' && !under && this.since > 0.2) this.set(Math.max(...this.tiles.map(q => (this.now - q.go < 0.8 ? q.size : 0))) > 0.5 ? 'proud' : 'glad')
    if (this.since > (RESTS[this.look] ?? 99)) this.set('wait')
    // It looks at the cell you touched last, and about when there is none.
    const q = this.tiles[this.eye], to = q ? [clamp((q.x - HILL[0]) / 4, -1, 1), clamp((q.y - HILL[1]) / 6, 0.1, 1)] : [this.calm ? 0.2 : Math.sin(this.now * 0.5) * 0.7, 0.45]
    for (const i of [0, 1] as const) this.gaze[i] = near(this.gaze[i], to[i], 9, d)
  }
  /** Where the mole is just now, in its own height: how far it is down in its hill, and how high it jumps. */
  protected get hop() { return this.calm ? 0 : this.look === 'party' ? Math.abs(Math.sin(this.since * 7)) * 0.5 : this.look === 'glad' ? Math.abs(Math.sin(this.since * 8)) * 0.22 * Math.exp(-this.since * 2) : 0 }
  /** How far its head is up through the cell whose lid it pushes: 0 under the board, 1 highest. It comes up only after the crack, where a lid is going anyway, and is gone before the number shows. */
  digs(q: Tile) { const a = (this.now - q.go) / q.dur; return this.calm || q.plain || q.c.s !== 'open' || a < 0.14 || a >= 0.58 ? 0 : a < 0.34 ? out((a - 0.14) / 0.2) : 1 - ease((a - 0.34) / 0.24) }

  update(dt: number) {
    const d = this.clock.tick(dt); this.now += d; this.still += dt
    const h = Math.min(d, 1 / 30)
    for (const q of this.tiles) {
      const p = q.i === this.finger && (q.c.s === 'closed' || q.c.s === 'flag') ? 1 : 0, l = this.over.includes(q.i) ? 1 : 0
      if (this.calm) { q.press = p; q.lift = l; continue }
      if (q.press !== p || q.pv) { q.pv += ((p - q.press) * 900 - q.pv * 38) * h; q.press += q.pv * h; if (Math.abs(q.press - p) + Math.abs(q.pv) < 1e-3) { q.press = p; q.pv = 0 } }
      if (q.lift !== l || q.lv) { q.lv += ((l - q.lift) * 420 - q.lv * 24) * h; q.lift += q.lv * h; if (Math.abs(q.lift - l) + Math.abs(q.lv) < 1e-3) { q.lift = l; q.lv = 0 } }
    }
    for (const c of this.crumbs) { c.t += d; c.x += c.vx * d; c.y += c.vy * d; c.z = Math.max(0.05, c.z + c.vz * d); c.a += c.va * d; c.vz -= 20 * d; c.vx *= 1 - 2 * d; c.vy *= 1 - 2 * d }
    this.crumbs = this.crumbs.filter(c => c.t < c.life); this.mole(d)
  }

  // ---------- where things are just now. Lengths are in cells. ----------
  /** How far a lid has gone: 0 untouched, 1 gone. */
  gone(q: Tile) { return q.go === NEVER ? 0 : clamp((this.now - q.go) / q.dur, 0, 1) }
  /** The whole lid, or null once it is in pieces. */
  lid(q: Tile): { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number; flat: number } | null {
    if (q.c.s === 'boom' && (q.popped || this.now > q.fuse + 0.06)) return null
    const a = this.gone(q); if (a >= 1 || (a > 0 && !q.plain && !this.calm)) return null
    const t = this.now - q.deal, drop = this.calm ? 1 : clamp(t / 0.3, 0, 1), land = this.calm || t < 0.2 || t > 0.9 ? 0 : Math.sin((t - 0.2) * 30) * Math.exp(-(t - 0.2) * 9) * 0.1
    const k = this.knock(q), no = this.now - q.no, wob = no < 0.35 && !this.calm ? Math.sin(no * 45) * (1 - no / 0.35) * 0.12 : 0, f = this.planted(q), pop = q.plain ? 1 + Math.sin(a * Math.PI) * 0.18 : 1
    return { x: k.x, y: k.y, z: (1 - ease(drop)) * 2.4 + k.z + q.lift * 0.12 - q.press * 0.1, rx: k.rx, ry: k.ry, rz: wob + k.rz, s: drop > 0.02 ? (q.plain || this.calm ? pop * (1 - ease(clamp((a - 0.25) / 0.6, 0, 1))) : 1) * Math.min(1, 0.5 + drop) : 0, flat: q.press * 0.16 + land + f }
  }
  /** The squash a flag gives its lid as it goes in. */
  private planted(q: Tile) { const t = this.now - q.flag - 0.11; return this.calm || t < 0 || t > 0.5 ? 0 : Math.exp(-t * 11) * Math.cos(t * 34) * 0.3 }
  private knock(q: Tile) { const t = this.now - q.knock; if (this.calm || t > 0.6 || t < 0) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; const [x, y] = q.knockBy, k = Math.hypot(x, y), u = clamp(t / 0.34, 0, 1), up = Math.sin(u * Math.PI) * 0.55 * k, w = Math.exp(-t * 7) * Math.cos(t * 16) * (t < 0.34 ? 1 : 0.5), away = Math.sin(u * Math.PI) * 0.16; return { x: x * away, y: y * away, z: up, rx: -y * w * 0.5, ry: x * w * 0.5, rz: 0 } }
  /** A cracked lid's pieces. `mids` says where each piece's middle is in its cell. */
  pieces(q: Tile, mids: readonly (readonly [number, number, number])[]): Piece[] {
    const a = this.gone(q); if (a <= 0 || a >= 1 || q.plain || this.calm) return []
    const open = clamp(a / 0.2, 0, 1), u = clamp((a - 0.2) / 0.8, 0, 1), big = 1 + q.size * 0.35
    return mids.map(([x, y, z], j) => {
      const l = Math.hypot(x, y) || 1, ax = x / l, ay = y / l, w = ((q.i * 7 + j * 5) % 5) / 5, slit = out(open) * 0.035
      // Up first, hinged on its outer edge, then over and away.
      const turn = out(u) * (2.6 + w * 1.6), far = u * (0.75 + w * 0.35)
      return { j, x: x + ax * (slit + far * big), y: y + ay * (slit + far * big * 0.7), z: z + open * 0.04 + Math.sin(u * Math.PI * 0.86) * 1.15 * big, rx: -ay * turn, ry: ax * turn, rz: (w - 0.5) * 2.4 * u, s: 1 - ease(clamp((u - 0.58) / 0.42, 0, 1)) }
    })
  }
  /** How big an open cell's number is: nothing under its lid, a hop as it shows, 1 at rest. */
  num(q: Tile) {
    if (q.c.s !== 'open') return 0
    const a = this.gone(q); if (a < 0.45) return 0
    if (this.calm) return 1
    const u = clamp((a - 0.45) / 0.48, 0, 1), d = this.now - q.done, p = this.now - q.party
    return (u < 0.55 ? lerp(0.3, 1.22, out(u / 0.55)) : lerp(1.22, 1, ease((u - 0.55) / 0.45))) * (d > 0 && d < 0.4 ? 1 + Math.sin((d / 0.4) * Math.PI) * 0.18 : 1) * (p > 0 && p < 0.4 ? 1 + Math.sin((p / 0.4) * Math.PI) * 0.2 : 1)
  }
  /** A flag: how high above its lid, how it leans, and its size. Null where there is none. */
  flagOf(q: Tile): { z: number; x: number; lean: number; tip: number; s: number; flutter: number } | null {
    if (q.flag === NEVER) return null
    const t = this.now - q.flag, off = this.now - q.off; if (t < 0 || off > 0.28) return null
    if (this.calm) return off >= 0 ? null : { z: 0, x: 0, lean: 0, tip: 0, s: 1, flutter: 0 }
    const in_ = clamp(t / 0.11, 0, 1), sway = t > 0.11 ? Math.exp(-(t - 0.11) * 6) * Math.sin((t - 0.11) * 38) * 0.35 : 0, l = this.lid(q), u = off > 0 ? off / 0.28 : 0
    return { z: (1 - in_ * in_) * 2.2 + u * 1.9 + (l?.z ?? 0), x: u * 0.9, lean: sway + u * 2.4 + Math.sin(this.now * 1.7 + q.i) * 0.04, tip: u * -1.2, s: (1 - u * u) * (0.6 + 0.4 * in_), flutter: this.now * (1.6 + Math.exp(-t) * 2) + q.i * 0.37 }
  }
  /** The bomb in a cell that has gone off: swelling and shaking, then small and dizzy. */
  bombOf(q: Tile): { s: number; x: number; z: number; mood: 'wide' | 'dizzy' | 'sleep' } | null {
    if (q.c.s === 'boom') {
      if (q.popped) return { s: 0.62, x: 0, z: 0, mood: 'dizzy' }
      const t = this.now - q.fuse; if (t < 0) return null
      const u = clamp(t / FUSE, 0, 1); return { s: t < 0.1 ? out(t / 0.1) : 1 + u * u * 0.42, x: Math.sin(t * 70) * 0.05 * u, z: out(clamp(t / 0.1, 0, 1)) * 0.25 * u, mood: 'wide' }
    }
    if (q.c.s === 'mine' && this.now > q.wake) { const u = clamp((this.now - q.wake) / 0.3, 0, 1); return { s: this.calm ? 0.8 : (u < 0.6 ? lerp(0, 1.2, out(u / 0.6)) : lerp(1.2, 1, (u - 0.6) / 0.4)) * 0.8, x: 0, z: 0, mood: 'sleep' } }
    return null
  }
  /** A bomb that became a sweet: how big, how far round, and how far on its way to where sweets are kept. */
  sweetOf(q: Tile): { s: number; spin: number; way: number; n: number } | null {
    if (q.c.s !== 'candy' || this.now < q.sweet) return null
    const t = this.now - q.sweet, n = this.tiles.filter(o => o.c.s === 'candy' && o.i < q.i).length
    if (this.calm) return { s: 1, spin: 0, way: q.hop === NEVER ? 0 : clamp((this.now - q.hop) / 0.01, 0, 1), n }
    return { s: t < 0.2 ? lerp(0, 1.35, out(t / 0.2)) : t < 0.34 ? lerp(1.35, 1, (t - 0.2) / 0.14) : 1, spin: (1 - out(clamp(t / 0.45, 0, 1))) * -7, way: q.hop === NEVER ? 0 : clamp((this.now - q.hop) / 0.5, 0, 1), n }
  }
  /** Every open number is at full size, with nothing left of any lid over it. */
  get clear() { return this.tiles.every(q => q.c.s !== 'open' || (this.gone(q) >= 1 && Math.abs(this.num(q) - 1) < 0.25)) && !this.crumbs.length }
}
