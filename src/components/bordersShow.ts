import { cellsOf, cutOff, groups, isWin, needOf, nextTo, partners, swap, tally, won } from '../lib/borders'
import { seeded } from '../lib/rng'
import { ALONE, drawBlock, drawCandle, drawCream, drawFruit, outline, seedOf, THICK, tumble, type Feel } from './bordersArt'
import { ball, word, type Ctx } from './chaserArt'
import { Bits } from './show/bits'
import { Cam, type Vec } from './show/camera'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import { hull, poly } from './show/solids'

/**
 * Borders on a real cake (docs/feel/games-1-rebuild.md, Borders): areas are
 * blocks of layer cake on a stand that turns, and the fruit stand on them. A
 * trade cuts two squares out; they fly past each other, tumbling, and the
 * icing closes over the cut. The rules (src/lib/borders.ts) decide every trade
 * first and this only stages it, so `map` is always right already.
 *
 * Nothing here touches the page, so bordersShow.test.ts can play whole cakes.
 * A move made while something still plays finishes that at once: nobody waits
 * for the show, and nothing is lost.
 */

export type Tell =
  | { k: 'arrive'; i: number } | { k: 'pick'; c: number } | { k: 'drop' }
  /** Two squares are in the air: the map has changed. */
  | { k: 'trade'; a: number; b: number }
  /** They have landed. `gain` is how many more areas berries have than before. */
  | { k: 'land'; gain: number }
  /** Not allowed: these squares would come loose. */
  | { k: 'no'; loose: readonly number[] }
  /** The count at the end: the k-th area berries won stands up. */
  | { k: 'stand'; i: number }
  /** All counted, and the cake starts to turn. */
  | { k: 'home' }
  /** Can't be done: a group of berries has lined up. */
  | { k: 'group'; i: number; full: boolean }
  | { k: 'done' } | { k: 'undo' }

export interface Options {
  votes: readonly boolean[]
  map: readonly number[]
  calm?: boolean
  dark?: boolean
  tell?: (e: Tell) => void
  /** A canvas to keep pictures on, so they are painted once. */
  make?: (w: number, h: number) => HTMLCanvasElement
  /** The areas drop onto the stand one by one. */
  enter?: boolean
  picked?: number | null
  /** One moment held still, for How to play with reduced motion. */
  pose?: 'won' | 'cant'
}
/** The hints: squares to look at, and the trade to make. */
export interface Aids { glow: readonly number[]; next: readonly [number, number] | null }

const TILT = 0.82, FAR = 2.5, EDGE = 0.5
/** Seconds: a trade in the air, and its undo. */
const FLY = 0.46, BACK = 0.24
const SCALE = 0.0117
const SKY = { day: ['#fff4e2', '#ffdcc0'], night: ['#51294a', '#2a1428'] }, CLOTH = { day: ['#ffd3e0', '#fff3f6'], night: ['#6b3d5e', '#532c48'] }
const PLATE = { day: ['#ffffff', '#d9b3c6', '#f6dbe6'], night: ['#e6d3e0', '#9c7f94', '#d3bccb'] }
const PAPER = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff', '#ff6b6b', '#ff8fb8']

/** How tall the canvas should be for a width. */
export const showHeight = (w: number) => Math.round(w * 0.79)
const camera = (n: number, w: number, h: number) => {
  const cam = new Cam(n, TILT, FAR), a = -EDGE - 0.12, b = n + EDGE + 0.12
  cam.fit(w, h * 0.97, [[a, b, -THICK - 0.16], [b, b, -THICK - 0.16], [0, 0.5, 0.8], [n, 0.5, 0.8], [a, a, -THICK], [b, a, -THICK]])
  return cam
}
/** Where a square's fruit is on the canvas, in percent, for buttons and the How to play hand. */
export function spotAt(n: number, cell: number) {
  const w = 1000, h = showHeight(w), cam = camera(n, w, h), q = cam.p((cell % n) + 0.5, Math.floor(cell / n) + 0.5, 0.2)
  return { left: (q.x / w) * 100, top: (q.y / h) * 100, width: (q.f / w) * 88 }
}

/** A square of cake: its height, who has iced it (0 blueberries, 1 berries), and when the new icing reaches it. */
interface Block { z: number; v: number; tint: number; to: number; wait: number; x: number }
/** A fruit: how high it is over its square, its squash, its spin, and where it is looking. `at` is where it stands. */
interface Guest { x: number; y: number; z: number; v: number; s: number; sv: number; spin: number; spinV: number; size: number; lx: number; ly: number; blink: number; feel: Feel | null; feelFor: number }
/** A square of cake in the air. */
interface Flyer { x: number; y: number; z: number; a: number; b: number; tint: number; seed: number }

export class BordersShow {
  o: Options
  readonly n: number
  /** The truth: which area every square is in, and the maps before. */
  map: number[]
  hist: number[][] = []
  picked: number | null
  state: 'play' | 'won' | 'cant' = 'play'
  /** Where the player looks from, as the phone tilts or the mouse moves. */
  lean: { x: number; y: number } | null = null
  private aids: Aids = { glow: [], next: null }
  /** The squares the picked one may trade with, and every square that has a trade at all. */
  may: number[] = []
  free: number[] = []
  private readonly clock = new Clock()
  private readonly bits: Bits
  private readonly dice = seeded(23)
  private cam: Cam
  private blocks: Block[]
  private guests: Guest[]
  private air: Flyer[] = []
  /** Squares lifted out: nothing joins on to them. */
  private gone = new Set<number>()
  private warn = { cells: [] as readonly number[], t: 0 }
  /** Areas that stand up in the count, their candles, and the light going down. */
  private up = new Map<number, number>()
  private flames = new Map<number, number>()
  private dim = 0
  private spin = 0
  private sway = 0
  /** The stand, turned by hand: how far, how fast, and whether a finger is on it. */
  private twist = 0
  private twistV = 0
  private grip = false
  /** Can't be done: the icing goes plain and the groups light up. */
  private pale = 0
  private pads = 0
  private short = 0
  private held: { x: number; y: number } | null = null
  private quiet = 0
  private awake = 1.5
  private W = 1
  private H = 1

  constructor(o: Options) {
    this.o = o; this.n = Math.sqrt(o.votes.length); this.map = [...o.map]; this.picked = o.picked ?? null
    this.cam = camera(this.n, 1, 1); this.bits = new Bits(this.dice)
    const mine = won(o.votes, this.map)
    this.blocks = this.map.map(a => { const t = mine.includes(a) ? 1 : 0; return { z: 0, v: 0, tint: t, to: t, wait: 0, x: 0 } })
    this.guests = o.votes.map((_, c) => ({ ...this.home(c), z: 0, v: 0, s: 1, sv: 0, spin: 0, spinV: 0, size: 1, lx: 0, ly: 0, blink: 0.5 + this.dice() * 4, feel: null, feelFor: 0 }))
    const at = 0.24, k = this.n === 3 ? 4 : 6, L = this.n + at * 2
    for (let i = 0; i < k; i++) { const u = -at + (i / k) * L; this.swirls.push([u, -at], [this.n + at, u], [this.n - u, this.n + at], [-at, this.n - u]) }
    this.setLook(!!o.dark, !!o.calm)
    this.loosen()
    if (this.picked !== null) this.may = partners(this.map, this.picked)
    if (o.pose === 'won') { this.state = 'won'; mine.forEach(a => { this.up.set(a, 0.4); this.flames.set(a, 1) }) }
    else if (o.pose === 'cant') { this.state = 'cant'; this.line() }
    else if (o.enter && !o.calm) this.enter()
    this.blocks.forEach((b, c) => { if (o.calm || o.pose) b.z = this.rest(c) })
  }

  // ---------- small helpers ----------

  private loosen() { this.free = this.map.flatMap((_, c) => (partners(this.map, c).length ? [c] : [])) }
  get busy() { return this.clock.busy }
  /** With reduced motion there is nothing to repaint once everything has settled. */
  get resting() { return !!this.o.calm && this.awake <= 0 }
  private tell(e: Tell) { this.awake = 1.5; this.o.tell?.(e) }
  private home(c: number) { return { x: (c % this.n) + 0.5, y: Math.floor(c / this.n) + 0.56 } }
  setLook(dark: boolean, calm: boolean) { if (dark !== !!this.o.dark) this.back = null; this.o.dark = dark; this.o.calm = calm; this.clock.calm = calm; this.bits.calm = calm; this.awake = 1.5 }
  setAids(a: Aids) { this.aids = a; this.awake = 1.5 }
  /** How high a square rests: picked up, standing up in the count, or sunk a little beside those that do. */
  private rest(c: number) { return this.picked === c ? 0.36 : this.up.get(this.map[c]) ?? (this.state === 'won' && this.up.size ? -0.1 : 0) }
  private jump(c: number, v: number, spin = 0) { const g = this.guests[c]; if (this.o.calm) return; g.v = Math.max(g.v, v); if (spin && !g.spinV) g.spinV = spin }
  private pull(c: number, feel: Feel, s: number) { const g = this.guests[c]; g.feel = feel; g.feelFor = s }
  /** Plays out whatever is left of a scene at once, so the next move starts from a finished board. */
  private rush() { for (let i = 0; this.clock.busy && i < 2000; i++) { this.clock.hurry = true; this.clock.tick(0.05) } this.clock.hurry = false }

  // ---------- what the player does ----------

  /** The areas fall onto the stand one after another, and the stand swings round to face you. */
  private enter() {
    const areas = [...new Set(this.map)]
    this.clock.act(0, 0.95, k => { this.spin = -0.7 * (1 - out(k)) })
    this.blocks.forEach(b => { b.z = 5 })
    areas.forEach((a, i) => {
      const cs = cellsOf(this.map, a), at = 0.08 + i * 0.13
      this.clock.act(at, 0.26, k => cs.forEach(c => { this.blocks[c].z = 5 * (1 - k * k); this.blocks[c].v = 0 }))
      this.clock.at(at + 0.26, () => {
        cs.forEach(c => { this.blocks[c].v = -2.2; this.guests[c].s = 0.7; this.jump(c, 1.6 + this.dice()) })
        this.puff(cs, 3); this.clock.jolt(0.35); this.tell({ k: 'arrive', i })
      })
    })
  }

  /** Taps a square: picks it up, puts it down, or trades with it. */
  tap(c: number) {
    if (this.state !== 'play') return
    if (this.picked === null || this.map[this.picked] === this.map[c]) this.pick(this.picked === c ? null : c)
    else this.trade(this.picked, c)
  }
  pick(c: number | null) {
    if (this.state !== 'play') return
    this.rush(); this.picked = c; this.held = null; this.quiet = 0
    this.may = c === null ? [] : partners(this.map, c)
    if (c === null) { this.tell({ k: 'drop' }); return }
    if (!this.o.calm) this.blocks[c].v = 3
    this.pull(c, 'scared', 0.35); this.tell({ k: 'pick', c })
  }
  /** The picked square leans after a finger. Null lets it go. */
  drag(px: number, py: number) { if (this.picked !== null && this.state === 'play') this.held = this.cam.floorAt(px, py) }

  /** Puts a dragged square back over its place, still picked. */
  letGo() { this.held = null }
  /** Turns the stand under a finger, by part of its width. Let go (null) and it swings back to face you. */
  turn(by: number | null) {
    if (by === null || this.o.calm) { this.grip = false; return }
    if (!this.grip) { this.grip = true; this.twist %= Math.PI * 2 }
    this.twist -= by * Math.PI; this.awake = 1.5
  }

  trade(a: number, b: number) {
    if (this.state !== 'play' || this.map[a] === this.map[b]) return
    this.rush()
    const loose = cutOff(this.map, a, b)
    this.picked = null; this.may = []; this.held = null; this.quiet = 0
    if (loose.length) { this.refuse(a, b, loose); return }
    const before = won(this.o.votes, this.map).length
    this.hist.push(this.map); this.map = swap(this.map, a, b); this.loosen()
    const gain = won(this.o.votes, this.map).length - before, win = isWin(this.o.votes, this.map)
    if (win) this.state = 'won'
    this.tell({ k: 'trade', a, b })
    this.fly(a, b, FLY, () => { this.tell({ k: 'land', gain }); if (win) this.finale() })
  }
  /** One trade back. False when there is nothing to undo. */
  undo() {
    if (this.state !== 'play' || !this.hist.length) return false
    this.rush()
    const was = this.hist.pop()!, [a, b] = this.map.flatMap((x, c) => (x !== was[c] ? [c] : []))
    this.picked = null; this.may = []; this.map = was; this.loosen()
    this.tell({ k: 'undo' }); this.fly(a, b, BACK, () => {})
    return true
  }

  // ---------- the scenes ----------

  /** Two squares change places: up, past each other, over once, and down into the gap the other left. */
  private fly(a: number, b: number, dur: number, land: () => void) {
    const A = this.home(a), B = this.home(b), ta = this.blocks[a].tint, tb = this.blocks[b].tint
    const down = () => { this.gone.clear(); this.air = []; this.blocks[a].tint = tb; this.blocks[b].tint = ta; this.ice([a, b]) }
    if (this.o.calm) { this.clock.at(0.08, () => { down(); this.settleDown(); land() }); return }
    this.gone = new Set([a, b])
    const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, z0 = this.blocks[a].z, turn = dur === FLY ? Math.PI * 2 : 0
    const go = (from: { x: number; y: number }, z: number, tint: number, seed: number): Flyer => ({ x: from.x, y: from.y - 0.06, z, a: 0, b: 0, tint, seed })
    const tall = this.n === 3 ? 0.6 : 1, one = go(A, z0, ta, a), two = go(B, 0, tb, b)
    this.air = [one, two]
    // The two fruit hop up out of the way, and look down at the hole.
    for (const c of [a, b]) { this.jump(c, dur === FLY ? 4.4 : 2.6); this.pull(c, 'scared', dur) }
    this.clock.act(0, dur, k => {
      const e = ease(k), side = Math.sin(k * Math.PI) * 0.42
      for (const [f, s, from, z, high] of [[one, 1, A, z0, 1.5], [two, -1, B, 0, 0.95]] as const) {
        f.x = from.x + s * dx * e - (dy / l) * side * s; f.y = from.y - 0.06 + s * dy * e + (dx / l) * side * s
        f.z = z * (1 - k) + 4 * k * (1 - k) * high * tall
        f.a = (-s * turn * e * dy) / l; f.b = (s * turn * e * dx) / l
      }
    })
    this.clock.at(dur, () => {
      down()
      for (const c of [a, b]) { this.blocks[c].z = 0; this.blocks[c].v = -2.4; this.puff([c], 5); this.crumbs(c, 6) }
      // The squares next door feel it.
      for (const c of new Set([a, b].flatMap(x => nextTo(x, this.n)))) { this.blocks[c].v -= 0.9; this.jump(c, 1.1) }
      if (dur === FLY) { this.clock.freeze(0.05); this.clock.jolt(0.3) }
      land()
    })
  }

  /** New icing runs out from these squares over any area that has changed hands, and everyone on it hears the news. */
  private ice(from: readonly number[]) {
    const per = tally(this.o.votes, this.map), n = this.n
    this.map.forEach((a, c) => {
      const b = this.blocks[c], to = per[a] * 2 > n ? 1 : 0
      const near = Math.min(...from.filter(f => this.map[f] === a).map(f => Math.abs((f % n) - (c % n)) + Math.abs(Math.floor(f / n) - Math.floor(c / n))), 9)
      b.wait = this.o.calm ? 0 : near < 9 ? near * 0.055 : 0
      if (b.to !== to && !this.o.calm) this.clock.at(b.wait, () => { this.blocks[c].v += 1.5; if ((this.o.votes[c] ? 1 : 0) === to) { this.jump(c, 2.6); this.pull(c, 'cheer', 0.7) } })
      b.to = to
    })
    for (const f of from) { const h = this.home(f); if (this.blocks[f].to !== this.blocks[f].tint) this.bits.ring(h.x, h.y, 0.1, 1.1, this.blocks[f].to ? '#ff6f9f' : '#4a94d6', 0.45) }
  }

  /** Not allowed: the two squares strain to come out, the ones that would fall off shake, and crumbs fly. */
  private refuse(a: number, b: number, loose: readonly number[]) {
    this.warn = { cells: loose, t: 0.9 }
    this.tell({ k: 'no', loose })
    loose.forEach(c => this.pull(c, 'scared', 0.8))
    if (this.o.calm) return
    this.clock.act(0, 0.34, k => {
      const q = Math.sin(k * Math.PI)
      for (const c of [a, b]) { this.blocks[c].z = 0.2 * q; this.blocks[c].v = 0; this.blocks[c].x = Math.sin(k * 44) * 0.05 * q }
      loose.forEach((c, i) => { this.blocks[c].x = Math.sin(k * 38 + i) * 0.08 * q })
    })
    this.clock.at(0.34, () => { for (const c of [a, b, ...loose]) this.blocks[c].x = 0; for (const c of [a, b]) this.blocks[c].v = -1.6; this.clock.jolt(0.15) })
    loose.forEach(c => { this.crumbs(c, 4); this.jump(c, 1.2) })
  }

  /** Berries have won: their areas stand up one by one, each with a candle, and the whole cake turns for you. */
  private finale() {
    const mine = won(this.o.votes, this.map), count = this.o.votes.filter(Boolean).length, line = `${count} beat ${this.n ** 2 - count}!`, mid = this.n / 2
    if (this.o.calm) {
      mine.forEach((a, i) => { this.up.set(a, 0.4); this.flames.set(a, 1); this.tell({ k: 'stand', i }) })
      this.settleDown(); this.bits.shout(line, mid, mid, 1.2, 34, '#ffc83d', 1.6); this.tell({ k: 'home' }); this.clock.at(0.9, () => this.tell({ k: 'done' })); return
    }
    this.clock.slowdown(0.5, 0.25)
    this.clock.act(0.2, 0.5, k => { this.dim = k; this.cam.zoom = 1 - 0.15 * ease(k) })
    mine.forEach((a, i) => {
      const cs = cellsOf(this.map, a), at = 0.35 + i * 0.32
      this.clock.at(at, () => {
        this.up.set(a, 0.42); this.flames.set(a, 0)
        const h = this.home(this.wick(a))
        cs.forEach(c => { this.blocks[c].v = 4.5; if (this.o.votes[c]) { this.jump(c, this.n === 3 ? 3.8 : 5 + this.dice(), (this.dice() < 0.5 ? -1 : 1) * 14); this.pull(c, 'cheer', 9) } })
        this.puff(cs, 2); this.bits.ring(h.x, h.y, 0.4, 1.5, '#ffc83d', 0.5); this.bits.spray('star', 8, h.x, h.y, 0.9, 1.8, ['#ffc83d', '#fff2b8', '#ffffff'], 0.09, 0.8)
        this.clock.jolt(0.3); this.clock.freeze(0.05); this.tell({ k: 'stand', i })
      })
      this.clock.act(at + 0.1, 0.3, k => this.flames.set(a, 1 - (1 - k) ** 3 * Math.cos(k * 9)))
    })
    const T = 0.35 + mine.length * 0.32 + 0.12
    this.clock.act(T, 1.5, k => { this.spin = Math.PI * 2 * ease(k); this.cam.zoom = 0.85 - 0.06 * Math.sin(k * Math.PI) }, () => {
      this.tell({ k: 'home' }); this.bits.shout(line, mid, mid, 1.6, 40, '#ffc83d', 1.9)
      this.bits.spray('paper', 60, mid, mid, 1, 4.2, PAPER, 0.13, 2.4)
    })
    // A wave of berries goes round with it.
    for (let r = 0; r < 3; r++) this.o.votes.forEach((berry, c) => { if (berry) this.clock.at(T + 0.1 + r * 0.5 + (c % this.n) * 0.05, () => this.jump(c, 3.4)) })
    this.clock.at(T + 2.1, () => { this.spin = 0; this.tell({ k: 'done' }) })
  }
  /** The square of an area its candle stands on: a blueberry's if there is one, so no berry is hidden. */
  private wick(a: number) { const cs = cellsOf(this.map, a); return cs.find(c => !this.o.votes[c]) ?? cs[0] }

  /** Where the i-th berry stands in the line-up that shows a cake can't be done. */
  private spotIn(i: number) { const need = needOf(this.n), w = this.n / need, g = Math.floor(i / need); return { x: this.n * 0.1 + (0.5 + (i % need)) * w * 0.8, y: (g + 0.62) * w } }
  /** The line-up, already there. */
  private line() { this.pale = 1; this.pads = needOf(this.n); this.short = 1; let i = 0; this.guests.forEach((g, c) => { if (this.o.votes[c]) Object.assign(g, this.spotIn(i++)); else g.size = 0 }) }
  /** "Can't be done", shown: blueberries sink away and berries line up, one group for each area they need. The last group is short. */
  claim() {
    if (this.state !== 'play') return
    this.rush(); this.state = 'cant'; this.picked = null; this.may = []
    const need = needOf(this.n), gs = groups(this.o.votes)
    if (this.o.calm) { this.line(); gs.forEach((g, i) => this.tell({ k: 'group', i, full: g.length === need })); this.clock.at(0.6, () => this.tell({ k: 'done' })); return }
    this.clock.act(0, 0.45, k => { this.pale = ease(k); this.guests.forEach((g, c) => { if (!this.o.votes[c]) g.size = 1 - ease(k) }) })
    let i = 0, at = 0.35
    gs.forEach((group, g) => {
      for (const c of group) {
        const from = { x: this.guests[c].x, y: this.guests[c].y }, to = this.spotIn(i++), p = this.guests[c]
        this.clock.act(at, 0.34, k => { p.x = lerp(from.x, to.x, ease(k)); p.y = lerp(from.y, to.y, ease(k)); p.z = 4 * k * (1 - k) * 1.1; p.v = 0 })
        this.clock.at(at + 0.34, () => { p.z = 0; p.s = 0.7; this.bits.spray('puff', 3, p.x, p.y, 0.03, 0.6, ['#ffffff'], 0.07, 0.35, 0.2) })
        at += 0.13
      }
      const full = group.length === need, y = this.spotIn(g * need).y
      this.clock.at(at + 0.26, () => {
        this.pads = g + 1; this.tell({ k: 'group', i: g, full })
        if (full) group.forEach(c => { this.jump(c, 2.6); this.pull(c, 'glad', 99) })
        else { this.short = 1; group.forEach(c => this.pull(c, 'sad', 99)); this.bits.shout('One short!', this.n / 2, y + 0.75, 0.1, 32, '#ff6b6b', 2); this.clock.jolt(0.4) }
      })
      at += 0.3
    })
    this.clock.at(at + 0.9, () => this.tell({ k: 'done' }))
  }

  private puff(cs: readonly number[], k: number) { for (const c of cs) { const h = this.home(c); this.bits.spray('puff', k, h.x, h.y, 0.02, 0.9, ['#ffffff', '#fff0dc'], 0.09, 0.45, 0.4) } }
  private crumbs(c: number, k: number) { const h = this.home(c); this.bits.spray('chip', k, h.x, h.y, 0.1, 1.7, ['#f9d692', '#dda45c', '#fffaf0'], 0.08, 0.6, 0.35) }
  /** Everything where it belongs, with nothing on the way there. */
  private settleDown() { this.blocks.forEach((b, c) => { b.z = this.rest(c); b.v = 0; b.x = 0; b.tint = b.to; b.wait = 0 }) }

  // ---------- time ----------

  update(dt: number) {
    const d = this.clock.tick(dt), calm = !!this.o.calm
    for (let left = d; left > 0; left -= 0.012) this.springs(Math.min(left, 0.012))
    this.bits.update(d); this.live(dt, d)
    if (calm) this.settleDown()
    const moving = this.clock.busy || this.bits.busy || this.warn.t > 0 || this.guests.some(g => g.feelFor > 0 && g.feelFor < 5)
    this.awake = moving ? 1.5 : this.awake - dt
  }
  private springs(d: number) {
    const dropping = this.o.enter && this.clock.busy
    this.blocks.forEach((b, c) => {
      if (!(dropping && b.z > 0.6)) { b.v += (-(b.z - this.rest(c)) * 380 - b.v * 17) * d; b.z += b.v * d }
      if (b.wait > 0) b.wait -= d; else b.tint += clamp(b.to - b.tint, -d * 6, d * 6)
    })
    for (const g of this.guests) {
      if (g.z > 0 || g.v > 0) { g.v -= 17 * d; g.z += g.v * d; if (g.z <= 0) { g.s = clamp(1 + g.v * 0.09, 0.6, 1); g.sv = 0; g.z = g.v = 0; g.spin = 0; g.spinV = 0 } }
      g.sv += (-(g.s - (g.z > 0 ? 1 + clamp(Math.abs(g.v) * 0.03, 0, 0.14) : 1)) * 420 - g.sv * 13) * d; g.s = clamp(g.s + g.sv * d, 0.55, 1.4)
      g.spin += g.spinV * d
    }
  }
  /** Blinks, glances, and somebody always up to something while you think. */
  private live(dt: number, d: number) {
    const calm = !!this.o.calm, idle = !this.busy && this.state === 'play'
    this.warn.t = Math.max(0, this.warn.t - dt); this.quiet = idle ? this.quiet + dt : 0
    this.sway += (clamp(this.lean?.x ?? 0, -1, 1) * 0.17 - this.sway) * Math.min(1, dt * 6)
    if (this.grip) this.twistV = 0
    else {
      const face = Math.round(this.twist / (Math.PI * 2)) * Math.PI * 2, step = Math.min(dt, 0.033)
      this.twistV += (-(this.twist - face) * 60 - this.twistV * 9) * step; this.twist += this.twistV * step
      if (Math.abs(this.twist - face) < 0.002 && Math.abs(this.twistV) < 0.01) this.twist = this.twistV = 0
    }
    this.cam.yaw = calm ? 0 : this.spin + this.sway + this.twist
    const eye = this.picked ?? this.warn.cells[0] ?? null, to = eye !== null && (this.picked !== null || this.warn.t > 0) ? this.home(eye) : null
    this.guests.forEach(g => {
      g.blink -= dt; if (g.blink < -0.12) g.blink = 1.8 + this.dice() * 4
      if (g.feelFor > 0) { g.feelFor -= d; if (g.feelFor <= 0) g.feel = null }
      const dx = to ? to.x - g.x : 0, dy = to ? to.y - g.y : 0.3, l = Math.hypot(dx, dy) || 1, k = calm ? 1 : Math.min(1, dt * 10)
      // Now and then a glance at somebody.
      if (to || this.dice() < dt * 0.4) { g.lx += (dx / l - g.lx) * k; g.ly += (dy / l - g.ly) * k }
      if (!to && !calm && this.dice() < dt * 0.25) { g.lx = this.dice() * 2 - 1; g.ly = this.dice() - 0.4 }
    })
    // Every couple of seconds a winning side does a little wave, or one fruit can't sit still.
    if (idle && !calm && this.quiet > 2.4) {
      this.quiet = 0
      const c = Math.floor(this.dice() * this.map.length), mates = cellsOf(this.map, this.map[c]).filter(x => this.feel(x) === 'glad')
      if (this.dice() < 0.5 && mates.length > 2) mates.forEach((x, i) => { this.guests[x].v = 0; this.later.push({ t: i * 0.09, go: () => this.jump(x, 1.9) }) }); else this.jump(c, 1.7)
    }
    for (const w of this.later) { w.t -= dt; if (w.t <= 0) w.go() }
    this.later = this.later.filter(w => w.t > 0)
  }
  /** Little things that happen by themselves, kept off the clock so they never hold up a move. */
  private later: { t: number; go: () => void }[] = []

  // ---------- where things are ----------

  /** How a fruit feels about the area it is in, as anyone can see from the cake: it never knows more than the player. */
  feel(c: number): Feel {
    if (this.guests[c].feel) return this.guests[c].feel
    if (this.state === 'won') return this.o.votes[c] ? 'cheer' : this.blocks[c].to ? 'sad' : 'glad'
    if (this.state === 'cant') return 'calm'
    const b = tally(this.o.votes, this.map)[this.map[c]], mine = this.o.votes[c] ? b : this.n - b
    return mine * 2 > this.n ? 'glad' : mine === needOf(this.n) - 1 ? 'hope' : 'sad'
  }
  /** Where a square and its fruit are, for tests. */
  pose(c: number) { const b = this.blocks[c], g = this.guests[c]; return { z: b.z, x: b.x, tint: b.tint, fruit: { x: g.x, y: g.y, z: g.z, size: g.size }, gone: this.gone.has(c) } }
  frame(w: number, h: number) { if (this.W !== w || this.H !== h) { const { yaw, zoom } = this.cam; this.W = w; this.H = h; this.cam = camera(this.n, w, h); this.cam.yaw = yaw; this.cam.zoom = zoom; this.back = null } }
  /** The square a tap means: the fruit under it if there is one, or else the cake. -1 is off the cake. */
  cellAt(px: number, py: number) {
    let best = -1, near = -1e9
    this.guests.forEach((g, c) => {
      const q = this.cam.p(g.x, g.y, this.blocks[c].z + 0.32), k = this.cam.near(g.x, g.y)
      if (g.size > 0.5 && k > near && Math.hypot(px - q.x, py - q.y) < q.f * 0.3) { best = c; near = k }
    })
    return best >= 0 ? best : this.cam.cellAt(px, py)
  }

  // ---------- painting ----------

  /** Whether two squares are one piece of cake. */
  private joined(c: number, d: number) { return this.map[c] === this.map[d] && c !== this.picked && d !== this.picked && !this.gone.has(c) && !this.gone.has(d) }
  private shape(c: number) {
    const n = this.n, x = c % n, y = Math.floor(c / n), to = (dx: number, dy: number) => (x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= n ? false : this.joined(c, c + dy * n + dx))
    const s = [to(0, -1), to(1, 0), to(0, 1), to(-1, 0)]
    return outline(s.map(j => !j), [!to(1, -1), !to(1, 1), !to(-1, 1), !to(-1, -1)])
  }
  private readonly light = (nx: number, ny: number) => { const s = Math.sin(this.cam.yaw), c = Math.cos(this.cam.yaw), x = nx * c - ny * s, y = nx * s + ny * c; return clamp(0.42 + y * 0.45 - x * 0.35, 0, 1) }

  draw(c: Ctx, w: number, h: number) {
    this.frame(w, h); c.save(); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round'
    const { cam, n } = this, t = this.clock.t, dark = !!this.o.dark, calm = !!this.o.calm, q = this.clock.shake ** 2
    this.backdrop(c)
    if (this.dim > 0) { c.fillStyle = `rgba(62,20,84,${0.4 * this.dim})`; c.fillRect(0, 0, w, h) }
    if (q > 0.0001) c.translate(Math.sin(t * 102) * q * w * 0.02, Math.cos(t * 138) * q * w * 0.02)
    this.stand(c)
    const cos = Math.cos(cam.yaw), sin = Math.sin(cam.yaw), jobs: { k: number; go: () => void }[] = []
    // From the back to the front, and from the sides in towards the middle, so a side is never painted over by what is behind it.
    const depth = (x: number, y: number) => cam.near(x, y) - 0.001 * Math.abs((x - n / 2) * cos - (y - n / 2) * sin)
    for (const [i, s] of this.swirls.entries()) jobs.push({ k: depth(s[0], s[1]), go: () => { const p = cam.p(s[0], s[1], -THICK + 0.07); drawCream(c, p.x, p.y, p.f * 0.17, i % 8 === 2 || i % 8 === 7, dark) } })
    this.blocks.forEach((b, i) => {
      if (this.gone.has(i)) return
      const x0 = (i % n) + 0.5, y0 = Math.floor(i / n) + 0.5, own = i === this.picked, pull = own && this.held
      const x = x0 + b.x + (pull ? clamp(pull.x - x0, -0.35, 0.35) : 0), y = y0 + (pull ? clamp(pull.y - y0, -0.35, 0.35) : 0), z = b.z + (own && !calm ? Math.sin(t * 4) * 0.025 : 0)
      jobs.push({ k: depth(x0, y0), go: () => {
        const shape = this.shape(i), at = (u: number, v: number, d: number) => cam.p(x + u, y + v, z + d)
        drawBlock(c, shape, at, b.tint, this.pale, this.light, i)
        const ring = (col: string, wide: number, a: number) => { poly(c, shape.map(([u, v]) => at(u * 0.94, v * 0.94, 0.005))); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = cam.p(x, y, z).f * wide; c.stroke(); c.globalAlpha = 1 }
        const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 5)
        if (this.state === 'play') {
          if (this.aids.glow.includes(i)) { poly(c, shape.map(([u, v]) => at(u, v, 0.004))); c.globalAlpha = 0.7 + 0.15 * beat; c.fillStyle = '#ffdc6e'; c.fill(); c.globalAlpha = 1 }
          if (this.aids.next?.includes(i)) ring('#ffb300', 0.09, 0.65 + 0.35 * beat)
          if (own) ring('#ffc83d', 0.08, 1)
          if (this.warn.t > 0 && this.warn.cells.includes(i)) ring('#ff4d5e', 0.08, Math.min(1, this.warn.t * 3))
        }
        const grow = this.flames.get(this.map[i])
        if (grow !== undefined && i === this.wick(this.map[i])) { const p = at(-0.27, -0.24, 0); c.save(); c.translate(p.x, p.y); c.scale(p.f * 0.01, p.f * 0.01); drawCandle(c, grow, calm ? 0 : t + i, grow > 0.7); c.restore() }
        if (this.state !== 'cant') this.fruit(c, i, x - x0, y - y0, z)
      } })
    })
    jobs.sort((a, b) => a.k - b.k).forEach(j => j.go())
    // A small pearl marks every square that has a trade, and a gold one every partner of the picked square. On top of everything, so none is hidden.
    const gold = this.picked !== null
    if (this.state === 'play' && !this.air.length) for (const i of gold ? this.may : this.free) {
      if (this.blocks[i].z > 0.6) continue
      const x = (i % n) + 0.87, y = Math.floor(i / n) + 0.76, p = cam.p(x, y, 0.1 + (calm ? 0 : 0.035 * Math.sin(t * 4 + i))), r = p.f * (gold ? 0.1 : 0.075), g = cam.p(x, y, 0)
      ball(c, g.x, g.y, r, r * 0.55, '#2a1f5c38'); ball(c, p.x, p.y, r, r, gold ? '#a86a00' : '#6a4fd8'); ball(c, p.x, p.y - r * 0.08, r * 0.84, r * 0.84, gold ? '#ffc83d' : '#d9ccff'); ball(c, p.x - r * 0.28, p.y - r * 0.36, r * 0.28, r * 0.24, gold ? '#fff8dc' : '#ffffff')
    }
    if (this.state === 'cant') this.lineUp(c)
    // Fruit whose square is in the air hang over the gap, and the two squares pass in front of them.
    for (const i of this.gone) this.fruit(c, i, 0, 0, 0)
    for (const f of [...this.air].sort((a, b) => cam.near(a.x, a.y) - cam.near(b.x, b.y))) {
      const s = cam.p(f.x, f.y, 0.01); c.globalAlpha = 0.16; ball(c, s.x, s.y, s.f * 0.42, s.f * 0.42 * cam.cos, '#2a1f5c'); c.globalAlpha = 1
      drawBlock(c, ALONE, (u, v, d) => { const [X, Y, Z] = tumble([u, v, d + THICK / 2] as Vec, f.a, f.b); return cam.p(f.x + X, f.y + Y, f.z + Z - THICK / 2) }, f.tint, 0, this.light, f.seed)
    }
    this.bits.draw(c, cam); this.bits.drawWords(c, cam, w, h)
    c.restore()
  }

  private fruit(c: Ctx, i: number, dx: number, dy: number, floor: number) {
    const g = this.guests[i]
    if (g.size < 0.02) return
    const { cam } = this, s = cam.p(g.x + dx, g.y + dy, floor), p = cam.p(g.x + dx, g.y + dy, floor + g.z), high = 1 / (1 + g.z * 0.8), breath = this.o.calm ? 0 : Math.sin(this.clock.t * 2.1 + i * 1.7) * 0.014
    c.globalAlpha = 0.2 * high; ball(c, s.x, s.y, s.f * 0.25 * high * g.size, s.f * 0.12 * high * g.size, '#2a1f5c'); c.globalAlpha = 1
    const k = p.f * SCALE * g.size, wide = 1 / Math.sqrt(g.s), turn = Math.cos(g.spin)
    c.save(); c.translate(p.x, p.y); c.scale(k * wide * (Math.abs(turn) < 0.12 ? 0.12 * Math.sign(turn || 1) : turn), k * (g.s + breath))
    drawFruit(c, this.o.votes[i], seedOf(i, this.o.votes[i]), { feel: this.feel(i), x: g.lx, y: g.ly, shut: g.blink < 0 && !this.o.calm }, turn < 0, this.o.make)
    c.restore()
  }

  /** Can't be done: a pink place for every group, the berries on them, and a gap where the last one should be. */
  private lineUp(c: Ctx) {
    const { cam } = this, need = needOf(this.n), count = this.o.votes.filter(Boolean).length, w = this.n / need
    for (let g = 0; g < this.pads; g++) {
      const a = this.spotIn(g * need), b = this.spotIn(g * need + need - 1), full = (g + 1) * need <= count, r = w * 0.34, pts: { x: number; y: number }[] = []
      for (let i = 0; i <= 16; i++) { const t = (i / 16) * Math.PI * 2, right = Math.cos(t) > 0; pts.push(cam.p((right ? b.x : a.x) + Math.cos(t) * r * 1.15, a.y - 0.06 + Math.sin(t) * r, 0.01)) }
      poly(c, hull(pts)); c.fillStyle = full ? '#ff9dbd' : '#ffe0e0'; c.fill(); c.strokeStyle = full ? '#ff6f9f' : '#ff4d5e'; c.lineWidth = cam.p(0, 0).f * 0.05; c.stroke()
    }
    if (this.short) for (let i = count; i < need * need; i++) {
      const s = this.spotIn(i), p = cam.p(s.x, s.y, 0.32), r = p.f * 0.26
      c.setLineDash([r * 0.42, r * 0.32]); c.strokeStyle = '#ff4d5e'; c.lineWidth = r * 0.17; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke(); c.setLineDash([])
      c.save(); c.translate(p.x, p.y); word(c, '?', r * 1.05, '#ff6b6b'); c.restore()
    }
    this.guests.map((g, i) => ({ g, i })).sort((a, b) => a.g.y - b.g.y).forEach(({ i }) => this.fruit(c, i, 0, 0, 0))
  }

  /** The cake stand: a thick china plate with rounded corners. */
  private stand(c: Ctx) {
    const { cam, n } = this, [top, side, inner] = PLATE[this.o.dark ? 'night' : 'day']
    const ring = (e: number, z: number, r: number) => { const pts: { x: number; y: number }[] = []; for (const [sx, sy, a] of [[1, 1, 0], [0, 1, 0.5], [0, 0, 1], [1, 0, 1.5]] as const) for (let i = 0; i <= 4; i++) { const t = (a + i / 8) * Math.PI; pts.push(cam.p((sx ? n + e - r : -e + r) + Math.cos(t) * r, (sy ? n + e - r : -e + r) + Math.sin(t) * r, z)) } return pts }
    const hi = ring(EDGE, -THICK, 0.7), lo = ring(EDGE - 0.08, -THICK - 0.14, 0.7)
    poly(c, hull([...hi, ...lo])); c.fillStyle = side; c.fill()
    poly(c, hi); c.fillStyle = top; c.fill()
    poly(c, ring(EDGE - 0.09, -THICK, 0.64)); c.strokeStyle = inner; c.lineWidth = cam.p(0, 0).f * 0.045; c.stroke()
    // The cake's own shade on the plate.
    poly(c, ring(0.08, -THICK + 0.002, 0.3)); c.fillStyle = '#2a103024'; c.fill()
  }

  /** Whipped cream round the cake, on the stand. */
  private readonly swirls: (readonly [number, number])[] = []
  private back: HTMLCanvasElement | null = null
  /** The table: painted once. */
  private backdrop(c: Ctx) {
    const { W: w, H: h } = this, d = this.o.dark ? 'night' : 'day'
    const paint = (q: Ctx) => {
      const g = q.createLinearGradient(0, 0, 0, h); g.addColorStop(0, SKY[d][0]); g.addColorStop(1, SKY[d][1]); q.fillStyle = g; q.fillRect(0, 0, w, h)
      // A lace cloth under the stand.
      const cx = w / 2, cy = h * 0.56, R = w * 0.53, Y = 0.74
      for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2; ball(q, cx + Math.cos(a) * R, cy + Math.sin(a) * R * Y, w * 0.052, w * 0.04, CLOTH[d][0]); ball(q, cx + Math.cos(a) * R, cy + Math.sin(a) * R * Y, w * 0.017, w * 0.013, CLOTH[d][1]) }
      ball(q, cx, cy, R, R * Y, CLOTH[d][0]); q.strokeStyle = CLOTH[d][1]; q.lineWidth = w * 0.006; q.setLineDash([w * 0.012, w * 0.014]); q.beginPath(); q.ellipse(cx, cy, R * 0.95, R * 0.95 * Y, 0, 0, 7); q.stroke(); q.setLineDash([])
      // The stand's shadow, soft at the edge.
      for (let i = 0; i < 6; i++) { q.globalAlpha = 0.045; const x = w * (0.055 + i * 0.012); q.fillStyle = '#4a1a30'; q.beginPath(); q.roundRect(x, h * 0.5, w - x * 2, h * (0.47 - i * 0.016), w * 0.09); q.fill() }
      q.globalAlpha = 1
    }
    if (!this.o.make) { paint(c); return }
    if (!this.back) { const cv = this.o.make(Math.ceil(w * 2), Math.ceil(h * 2)), q = cv.getContext('2d'); if (!q) return; q.scale(2, 2); paint(q); this.back = cv }
    c.drawImage(this.back, 0, 0, w, h)
  }
}
