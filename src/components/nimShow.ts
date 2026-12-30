import { ball, INK, line, type Ctx } from './chaserArt'
import { text } from './keysArt'
import { bowlBack, bowlFront, COAT, drawPi, drawSweet, H, hand, paintRoom, PI, PINK, PINK_D, W, YOU, YOU_D, type PiFace, type Sweet, type Who } from './nimArt'
import { Bits, type Eye } from './show/bits'
import { clamp, Clock, ease, lerp, out } from './show/clock'
import type { Show } from './show/stage'
import { heapOf, isCold, isEmpty, moundSpot, piMove } from '../lib/nim'
import { seeded, type Rng } from '../lib/rng'

/**
 * Nim on a canvas: you and Pi at the same table, the plates between you and a
 * bowl each. The rules (src/lib/nim.ts) answer every tap first and pick Pi's
 * reply at once; this only stages the answer.
 *
 * What Pi shows is always true and never early. Its worried face means the
 * heaps in front of it are lost (`isCold`), or that it had to leave you a win.
 * It never reacts to where your finger is, and it looks along every heap in
 * the same way before it picks: either would say something about a move
 * before it is made.
 *
 * `tap`, `hover`, `start` and `skip` are what a player can do, `update` moves
 * time on, `draw` paints a frame and `tell` reports each moment. Nothing here
 * touches the page, so nimShow.test.ts can play whole duels.
 */
export type Tell =
  /** Somebody took `n` from heap `h`, which leaves `left` on the plates. */
  | { k: 'took'; who: Who; h: number; n: number; left: readonly number[]; over: boolean }
  | { k: 'land'; who: Who; i: number }
  | { k: 'hug' | 'gulp' | 'reach' | 'quiet' | 'last' | 'pop' | 'bite' | 'flop' | 'wait' | 'bump' | 'yours' | 'done' }

export interface Options {
  heaps: readonly number[]
  /** Who starts. Null waits for `start`. */
  first: Who | null
  /** How often Pi slips, and the dice for it. */
  slip: number; rng?: Rng
  /** Skip the deal: a How to play that loops. */
  quick?: boolean
  /** Reduced motion: short plain slides, no shake, freeze, slow motion or flying bits. */
  calm?: boolean; dark?: boolean
  tell?: (e: Tell) => void
  /** A canvas to keep the room on, so it is painted once (the page passes the DOM's). */
  make?: (w: number, h: number) => HTMLCanvasElement
}
export type Stage = 'ask' | 'you' | 'think' | 'aim' | 'over'
type Spot = { h: number; i: number }

/** Where Pi's paws rest, and how high its face is. */
const PAW = { left: 134, right: 226, y: 166 }, PI_AT = { x: 180, y: 129, s: 1.3 }, PLATES_Y = 306
const BOWL = { you: { x: 122, y: 394, w: 142 }, pi: { x: 303, y: 180, w: 106 } } as const
const FLAT: Eye = { p: (x, y, z) => ({ x: x * 36, y: (y - (z ?? 0)) * 36, f: 36 }), cos: 0.45 }
/** Sweets in a bowl: rows that get one shorter as they go up. */
const inBowl = (n: number) => { let r = 0, w = 8; while (n >= w && w > 3) { n -= w; w--; r++ } return { r, i: n % w, w } }

export class NimShow implements Show {
  stage: Stage
  /** What is still on the plates. Right at once, before anything has moved. */
  left: number[]
  readonly sweets: Sweet[]
  won: Who | null = null
  private readonly clock = new Clock()
  private readonly dice = seeded(7)
  private readonly bits = new Bits(this.dice)
  private readonly o: Options
  private dark: boolean
  private got = { you: 0, pi: 0 }
  private hov: Spot | null = null
  /** The sweet Pi's coaching points at. */
  private coach: Spot | null = null
  private aim: Spot | null = null
  /** A tap made while Pi's paw was already on its way. */
  private kept: Spot | null = null
  private face: PiFace = 'ok'
  private look = { x: 0, y: 0.6 }
  private eye: { x: number; y: number } | null = null
  private paw = { x: PAW.right, y: PAW.y, grip: 0, shiver: 0 }
  /** Which paw is out: Pi reaches left with its left one, so an arm never crosses its face. */
  private home = PAW.right
  private gulps = 0
  /** Whose side the light is on: 0 Pi's, 1 yours. */
  private side = 1
  private quiet = 0
  private shake: number[]
  private scold = 0
  private crown = 0
  private flop = 0
  private ended = false
  /** Seconds left to keep painting after something changed: with reduced motion a still table is not painted again. */
  private awake = 1
  private art: { dark: boolean; w: number; cv: HTMLCanvasElement } | null = null

  constructor(o: Options) {
    this.o = o; this.dark = !!o.dark; this.clock.calm = this.bits.calm = !!o.calm
    this.left = [...o.heaps]; this.shake = o.heaps.map(() => 0); this.stage = o.first === 'you' ? 'you' : 'ask'; this.side = o.first === 'pi' ? 0 : 1
    this.sweets = o.heaps.flatMap((n, h) => Array.from({ length: n }, (_, i): Sweet => ({ h, i, ...this.spot(h, i), rot: 0, s: 1, sq: 0, sv: 0, at: 'heap', who: 'you', n: 0, bare: false, bites: 0, a: 1, blink: 1 + this.dice() * 4 })))
    if (!o.calm && !o.quick) for (const s of this.sweets) {
      const y = s.y; s.y = -40
      this.clock.act(s.h * 0.07 + s.i * 0.03, 0.3, k => { if (s.at !== 'heap') return; s.y = lerp(-40, y, k * k); if (k >= 1) this.bonk(s, 5) })
    }
    if (o.first === 'pi') this.start('pi')
  }
  setLook(dark: boolean, calm: boolean) { this.dark = dark; this.clock.calm = this.bits.calm = calm; this.awake = 1 }
  private get calm() { return this.clock.calm }
  private tell(e: Tell) { this.o.tell?.(e) }

  // ---------- where things are ----------
  /** How wide a sweet is: four heaps get smaller ones, so the row still fits a phone. */
  private get size() { return this.left.length > 3 ? 28 : 30 }
  private plate(h: number) { const n = this.left.length; return { x: W / 2 + (h - (n - 1) / 2) * (n > 3 ? 86 : 108), y: PLATES_Y } }
  spot(h: number, i: number) { const { x, y } = this.plate(h), q = this.size, m = moundSpot(i); return { x: x + ((m.half - 2) * q) / 2, y: y - q * 0.5 - m.row * q * 0.8 } }
  /** Where the real button over a sweet goes, in percent. */
  button(h: number, i: number) { const p = this.spot(h, i), q = this.size; return { left: `${((p.x - q / 2) / W) * 100}%`, top: `${((p.y - q / 2) / H) * 100}%`, width: `${(q / W) * 100}%`, height: `${(q / H) * 100}%` } }
  private seat(who: Who, n: number) { const { r, i, w } = inBowl(n), q = who === 'you' ? 14 : 11, b = BOWL[who]; return { x: b.x + (i - (w - 1) / 2) * q, y: b.y - 1 - r * q * 0.7, s: ((who === 'you' ? 17.5 : 14) / this.size) } }

  // ---------- what a player can do ----------
  hover(h: number | null, i = 0) {
    if (h === null || this.stage !== 'you' || i >= this.left[h]) { if (this.hov) this.awake = 1; this.hov = null; return }
    if (this.hov?.h === h && this.hov.i === i) return
    this.hov = { h, i }; this.awake = 1; this.tell({ k: 'hug' })
  }
  /** You tap heap `h`'s sweet `i`, to take it and every one above it. */
  tap(h: number, i: number): 'took' | 'kept' | 'wait' | 'empty' | 'over' {
    this.awake = 1
    if (this.stage === 'over') { this.skip(); return 'over' }
    if (this.stage === 'ask') return 'wait'
    // Pi hasn't shown its move yet, so there is nothing to answer: a wagging paw, and it thinks faster.
    if (this.stage === 'think') { this.scold = 0.6; this.clock.hurry = true; this.tell({ k: 'wait' }); return 'wait' }
    if (this.stage === 'aim') { this.kept = { h, i }; this.clock.hurry = true; return 'kept' }
    if (i >= this.left[h]) { this.shake[h] = 0.35; this.tell({ k: 'bump' }); return 'empty' }
    this.hov = this.coach = null
    const t = this.take(h, i, 'you')
    if (!this.won) this.answer(t)
    return 'took'
  }
  /** Pi's coaching: this sweet glows until you move. */
  hint(h: number, i: number) { this.coach = { h, i }; this.awake = 1 }
  /** Who begins, when it was yours to say. */
  start(who: Who) { if (this.stage !== 'ask') return; this.awake = 1; if (who === 'you') this.stage = 'you'; else this.answer(0.25) }
  /** A tap beside the sweets hurries whatever is playing. */
  skip() { if (this.stage !== 'you' && this.stage !== 'ask') this.clock.hurry = true }

  // ---------- the duel ----------
  /** Pi's move: picked now, shown from `t` seconds on. */
  private answer(t: number) {
    const from = this.left, to = piMove(from, this.o.slip, this.o.rng)!, h = heapOf(from, to), i = to[h], lost = isCold(from), c = this.clock
    this.stage = 'think'
    if (lost) {
      const first = this.gulps++ === 0, hold = first ? 0.75 : 0.45
      c.at(t, () => { this.home = PAW.right; this.paw = { x: PAW.right, y: PAW.y, grip: 0, shiver: 0 }; this.face = 'frozen'; this.eye = { x: W / 2, y: H * 0.7 }; this.tell({ k: 'gulp' }) })
      this.reach(t, 0.1, 252, 104, 0); this.reach(t + hold, 0.3, PAW.right, PAW.y, 0)
      t += hold
      this.ponder(t, 'fret'); t += first ? 1.2 : 0.9
    } else { this.ponder(t, 'think'); t += 0.7 }
    const dur = lost ? 0.42 : 0.28, p = this.spot(h, Math.max(i, from[h] - 1)), home = p.x < W / 2 ? PAW.left : PAW.right
    c.at(t, () => {
      this.stage = 'aim'; c.hurry = false; this.aim = { h, i }; this.eye = this.spot(h, i)
      this.home = home; this.paw = { x: home, y: PAW.y, grip: 0, shiver: lost ? 1 : 0 }; this.tell({ k: 'reach' })
      this.reach(0, dur, p.x + 6, p.y - 25, 0)
      // It stays above what it wants, so you always see Pi's move.
      c.at(dur + 0.5, () => this.piTakes(h, i, !isCold(to)))
    })
  }
  private ponder(t: number, face: PiFace) {
    this.clock.at(t, () => { this.face = face; this.eye = null })
    this.left.forEach((_, j) => this.clock.at(t + j * 0.15, () => { this.eye = this.plate(j) }))
  }
  private piTakes(h: number, i: number, fret: boolean) {
    this.aim = null
    const t = this.take(h, i, 'pi')
    if (this.won) return
    this.clock.at(t, () => {
      this.stage = 'you'; this.face = fret ? 'fret' : 'ok'; this.eye = null; this.clock.hurry = false; this.tell({ k: 'yours' })
      const k = this.kept
      this.kept = null; if (k) this.tap(k.h, k.i)
    })
  }
  /** Plays a move that the rules have allowed. Says when the last of it has landed. */
  private take(h: number, from: number, who: Who): number {
    const list = this.sweets.filter(s => s.at === 'heap' && s.h === h && s.i >= from).sort((a, b) => b.i - a.i)
    this.left = this.left.map((n, j) => (j === h ? from : n))
    for (const s of list) { Object.assign(s, this.spot(s.h, s.i), { at: 'air', who, n: this.got[who]++ }) }
    for (const s of this.sweets) if (s.at === 'heap' && s.h === h) this.bonk(s, 4)
    const over = isEmpty(this.left)
    if (over) { this.won = who; this.stage = 'over' }
    this.tell({ k: 'took', who, h, n: list.length, left: this.left, over })
    if (!over) {
      const t = this.carry(list, who)
      if (this.left.filter(n => n > 0).length === 1) this.clock.at(t, () => this.tell({ k: 'quiet' }))
      return t
    }
    const last = list.pop()!, t = list.length ? this.carry(list, who) : 0.05
    this.clock.at(t, () => { last.at = 'last'; this.clock.hurry = false; this.eye = null; this.tell({ k: 'last' }); if (who === 'you') this.youEat(last); else this.piEats(last) })
    return t
  }
  private carry(list: Sweet[], who: Who): number {
    list.forEach((s, j) => this.fly(s, j * 0.06, 0.32, this.seat(who, s.n), who === 'you' ? 34 : 24, who === 'you' ? 1 : -1, () => this.land(s)))
    const t = (list.length - 1) * 0.06 + 0.32
    if (who === 'pi') { this.reach(0, 0.07, this.paw.x, this.paw.y + 12, 1); if (this.home === PAW.right) this.reach(0.1, 0.25, 284, 160, 1); else this.reach(0.1, 0.25, 112, 206, 0.4) /* the left paw tosses them over: carrying them would cross its face */; this.reach(Math.max(0.36, t), 0.2, this.home, PAW.y, 0); this.clock.at(t, () => { this.paw.shiver = 0 }) }
    return t
  }
  /** The last sweet comes up to you, out of its wrapper, and is gone in three bites. Pi watches it go. */
  private youEat(s: Sweet) {
    const c = this.clock, x = W / 2, y = 262, bits = (k: 'paper' | 'chip' | 'star', n: number, v: number, r: number, cols: readonly string[] = COAT[s.h]) => this.bits.spray(k, n, x / 36, y / 36, 0, v, cols, r, 0.8)
    this.face = 'watch'
    const gone = () => { s.at = 'gone'; this.face = 'dizzy'; this.ended = true }
    if (this.calm) { this.fly(s, 0, 0.5, { x, y, s: 3.4 }, 0, 0); c.act(0.7, 0.25, k => { s.a = 1 - k }); c.at(0.96, () => { this.tell({ k: 'bite' }); gone() }); this.end(1.2); return }
    c.slowdown(0.55, 0.9); this.fly(s, 0, 0.55, { x, y, s: 4.4 }, 30, 1)
    c.at(0.62, () => { s.bare = true; bits('paper', 14, 3, 0.2); this.tell({ k: 'pop' }) })
    ;[0.78, 0.96, 1.14].forEach((t, i) => c.at(t, () => { s.bites = i + 1; s.sv += 6; c.freeze(0.05); c.jolt(0.35); bits('chip', 9, 3, 0.16); this.tell({ k: 'bite' }) }))
    c.at(1.17, () => { gone(); bits('star', 12, 4, 0.2, [YOU, '#fff2b8', PINK]) })
    this.end(1.55)
  }
  /** Pi opens wide, and has all the time in the world. Your hand drops. */
  private piEats(s: Sweet) {
    const c = this.clock, m = { x: PI_AT.x, y: PI_AT.y + 17 * PI_AT.s }
    this.face = 'open'; c.slowdown(0.6, 0.9)
    this.fly(s, 0, 0.6, { ...m, s: 0.8 }, 14, 0); c.act(0, 0.6, () => { this.paw.x = s.x + 14; this.paw.y = s.y + 4; this.paw.grip = 1; this.paw.shiver = 0 })
    c.at(0.62, () => { s.at = 'gone'; this.face = 'chew'; this.tell({ k: 'bite' }); this.bits.spray('chip', 6, m.x / 36, m.y / 36, 0, 2, COAT[s.h], 0.12, 0.5) }); this.reach(0.68, 0.25, this.home, PAW.y, 0)
    c.at(0.86, () => this.tell({ k: 'bite' })); c.act(0.9, 0.3, k => { this.flop = out(k) }, () => this.tell({ k: 'flop' }))
    c.act(1.05, 0.25, k => { this.crown = k }, () => { this.face = 'smug'; this.ended = true })
    this.end(1.4)
  }
  private end(at: number) { this.clock.at(at, () => { this.clock.hurry = false; this.tell({ k: 'done' }) }) }

  // ---------- moving ----------
  private bonk(s: Sweet, v: number) { if (!this.calm) s.sv += v }
  private reach(at: number, dur: number, x: number, y: number, grip: number) { const p = this.paw; let a = { ...p }; this.clock.act(at, dur, k => { const e = ease(k), q = this.paw; q.x = lerp(a.x, x, e); q.y = lerp(a.y, y, e); q.grip = lerp(a.grip, grip, e) }, () => { a = { ...this.paw } }) }
  private fly(s: Sweet, at: number, dur: number, to: { x: number; y: number; s: number }, high: number, turns: number, land?: () => void) {
    let a = { x: 0, y: 0, s: 1 }
    this.clock.act(at, dur, k => {
      const e = this.calm ? ease(k) : k
      s.x = lerp(a.x, to.x, e); s.s = lerp(a.s, to.s, e); s.y = lerp(a.y, to.y, e) - (this.calm ? 0 : Math.sin(k * Math.PI) * high); s.rot = this.calm ? 0 : turns * Math.PI * 2 * k
      if (k >= 1) land?.()
    }, () => { a = { x: s.x, y: s.y, s: s.s } })
  }
  private land(s: Sweet) {
    s.at = 'bowl'; s.rot = (((s.i * 37 + s.h * 53) % 9) - 4) * 0.11; this.bonk(s, 7)
    for (const o of this.sweets) if (o !== s && o.at === 'bowl' && o.who === s.who && Math.hypot(o.x - s.x, o.y - s.y) < 24) this.bonk(o, 3)
    this.tell({ k: 'land', who: s.who, i: s.n })
  }
  get resting() { return this.calm && this.awake <= 0 && !this.clock.busy && !this.bits.busy }
  update(dt: number) {
    const d = this.clock.tick(dt), k = 1 - Math.exp(-dt * 9)
    this.bits.update(d); this.awake = this.clock.busy ? 1 : this.awake - dt
    const side = (this.won ?? this.stage) === 'you' || this.stage === 'ask' ? 1 : 0, dim = this.won ? (this.ended ? 0 : 0.8) : this.left.filter(n => n > 0).length === 1 ? 1 : 0
    this.side = this.calm ? side : lerp(this.side, side, k); this.quiet = this.calm ? dim : lerp(this.quiet, dim, 1 - Math.exp(-dt * 5))
    const e = this.sweets.find(s => s.at === 'last') ?? this.eye ?? { x: W / 2, y: H * 1.1 }
    this.look.x = lerp(this.look.x, clamp((e.x - PI_AT.x) / 110, -1, 1), k); this.look.y = lerp(this.look.y, clamp((e.y - PI_AT.y) / 140, -1, 1), k)
    this.scold = Math.max(0, this.scold - dt); this.shake = this.shake.map(v => Math.max(0, v - dt))
    const q = Math.min(dt, 0.02)
    for (const s of this.sweets) {
      s.sv += (-340 * s.sq - 13 * s.sv) * q; s.sq = clamp(s.sq + s.sv * q, -0.35, 0.35)
      s.blink -= dt; if (s.blink < (this.calm ? 0 : -0.12)) s.blink = 2 + this.dice() * 5
    }
  }

  // ---------- painting ----------
  draw(c: Ctx, w: number, h: number) {
    const k = w / W, dpr = c.getTransform().a, W2 = Math.ceil(w * dpr)
    if (this.o.make && (!this.art || this.art.dark !== this.dark || this.art.w !== W2)) {
      const cv = this.o.make(W2, Math.ceil(h * dpr)), b = cv.getContext('2d')!
      b.scale(k * dpr, k * dpr); paintRoom(b, this.dark); this.art = { dark: this.dark, w: W2, cv }
    }
    c.save(); if (this.art) c.drawImage(this.art.cv, 0, 0, w, h)
    c.scale(k, k); if (!this.art) paintRoom(c, this.dark)
    const t = this.clock.t, z = this.clock.shake; if (z > 0) c.translate(Math.sin(t * 70) * z * 4, Math.cos(t * 60) * z * 3)
    this.scene(c); this.bits.draw(c, FLAT); c.restore()
  }
  private scene(c: Ctx) {
    const t = this.clock.t
    drawPi(c, PI_AT.x, PI_AT.y, PI_AT.s, { face: this.face, lx: this.look.x, ly: this.look.y, t, crown: this.crown, calm: this.calm })
    this.cloth(c); this.bowl(c, 'pi', '#c9b8ff', '#9a85e6')
    this.left.forEach((n, h) => this.dish(c, h, n)); this.left.forEach((_, h) => this.heap(c, h))
    this.bowl(c, 'you', '#6fd3ff', '#2a9fd6')
    const f = this.flop, up = this.side * (1 - f), wag = this.calm ? 0 : Math.sin(t * 3) * 0.08 * up
    line(c, 26, PI, () => { c.moveTo(300, H + 30); c.lineTo(292, 440 - up * 14 + f * 6) }); hand(c, 292, 424 - up * 18 + f * 8, 1.15, Math.PI + wag + f * 0.5, this.won === 'you' ? 0 : 0.15, YOU, YOU_D)
    const lone = this.left.findIndex(n => n > 0)
    if (this.won) this.hush(c, W / 2, this.won === 'pi' ? 118 : 250, 96, 84); else if (lone >= 0) this.hush(c, this.plate(lone).x, PLATES_Y - 26, 62, 58)
    this.paws(c)
    for (const s of this.sweets) if (s.at === 'air' || s.at === 'last') drawSweet(c, s, s.x, s.y, this.size, { ring: null, mood: s.at === 'air' ? 'whee' : 'last', t })
  }
  /** The cloth hangs over an edge that is nearer to you, so the table has a near and a far. The light on it is on whoever's turn it is. */
  private cloth(c: Ctx) {
    const d = this.dark, T = (y: number) => 26 - (y - 166) * 0.2, x = (k: number, y: number) => lerp(T(y), W - T(y), k)
    const quad = (a: number, b: number, y1: number, y2: number) => { c.beginPath(); c.moveTo(x(a, y1), y1); c.lineTo(x(b, y1), y1); c.lineTo(x(b, y2), y2); c.lineTo(x(a, y2), y2); c.closePath() }
    c.fillStyle = d ? '#6d3a4e' : '#e88a9f'; quad(0, 1, 166, H + 20); c.fill()
    c.save(); quad(0, 1, 166, 426); c.fillStyle = d ? '#9b5a70' : '#fff4ef'; c.fill(); c.clip()
    c.fillStyle = d ? '#8b4c62' : '#ffd3dc'; c.globalAlpha = 0.6
    for (let i = 0; i < 8; i++) { quad((i + 0.15) / 8, (i + 0.65) / 8, 166, 426); c.fill() }
    for (let i = 0, y = 170; i < 7; i++) { const h = 14 + i * 3.4; c.fillRect(0, y, W, h); y += h * 1.95 }
    c.globalAlpha = d ? 0.24 : 0.6; ball(c, W / 2, lerp(176, 404, this.side), lerp(150, 190, this.side), lerp(28, 46, this.side), d ? '#ffe3a0' : '#ffe08a'); c.restore()
  }
  private bowl(c: Ctx, who: Who, col: string, side: string) {
    const b = BOWL[who]
    bowlBack(c, b.x, b.y, b.w, who === 'you' ? this.side : 1 - this.side, who === 'you' ? YOU : PI, this.dark)
    for (const s of this.sweets.filter(o => o.at === 'bowl' && o.who === who).sort((p, q) => p.y - q.y || p.x - q.x)) drawSweet(c, s, s.x, s.y, this.size, { ring: null, mood: 'nap', t: this.clock.t })
    bowlFront(c, b.x, b.y, b.w, col, side)
  }
  private jiggle(h: number) { return this.shake[h] > 0 && !this.calm ? Math.sin(this.shake[h] * 60) * 3 : 0 }
  private dish(c: Ctx, h: number, n: number) {
    const p = this.plate(h), q = this.size, d = this.dark, x = p.x + this.jiggle(h)
    ball(c, p.x, p.y + 5, q * 1.72, 9, '#3a123026'); ball(c, x, p.y + 1, q * 1.66, 9, d ? '#a892c4' : '#c9b8ff'); ball(c, x, p.y - 2, q * 1.66, 9, d ? '#e8dcf5' : '#ffffff'); ball(c, x, p.y - 2, q * 1.25, 6, d ? '#d3c2e8' : '#efe8ff')
    if (!this.won) text(c, `${n}`, p.x, p.y + 24, 19, d ? '#fff3e6' : INK)
  }
  private heap(c: Ctx, h: number) {
    const lit = this.hov ?? this.aim, col = this.hov ? YOU : PI, q = this.size, x0 = this.plate(h).x, sh = this.jiggle(h), t = this.clock.t, yours = this.stage === 'you'
    const on = (s: Sweet) => lit?.h === h && s.i >= lit.i, mine = this.sweets.filter(s => s.at === 'heap' && s.h === h), pull = (s: Sweet) => s.x + sh + (x0 - s.x) * 0.1
    // The one Pi's coaching points at goes on top, so no neighbour hides its glow.
    const hinted = (s: Sweet) => (this.coach?.h === h && this.coach.i === s.i ? 1 : 0)
    for (const s of [...mine].sort((a, b) => hinted(a) - hinted(b))) {
      const hug = on(s), glow = hinted(s) > 0, x = hug ? pull(s) + (this.calm ? 0 : Math.sin(t * 46 + s.i * 2) * 0.7) : s.x + sh, y = s.y - (hug ? 6 : 0) - (glow && !this.calm ? Math.abs(Math.sin(t * 4)) * 4 : 0)
      // The ones you'd take hold hands.
      if (hug) for (const o of mine) if (o.i < s.i && on(o) && Math.hypot(o.x - s.x, o.y - s.y) < q * 1.1) line(c, 3, COAT[h][1], () => { c.moveTo(x, y); c.lineTo(pull(o), o.y - 6) })
      if (glow) { c.fillStyle = YOU; c.globalAlpha = this.calm ? 0.6 : 0.5 + Math.sin(t * 5) * 0.2; c.beginPath(); c.arc(x, y, q * 0.85, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1 }
      drawSweet(c, s, x, y, q, { ring: hug ? col : glow ? YOU : null, mood: hug ? 'hug' : lit?.h === h ? 'up' : 'ok', t, lx: yours ? 0 : 0.2, ly: yours ? 0.6 : -0.8 })
    }
  }
  /** Puts the light out everywhere but round one spot. */
  private hush(c: Ctx, x: number, y: number, rx: number, ry: number) {
    if (this.quiet < 0.02) return
    c.fillStyle = '#3a1230'; c.globalAlpha = this.quiet * (this.dark ? 0.26 : 0.2)
    for (const g of [1, 1.16, 1.34]) { c.beginPath(); c.rect(-20, -20, W + 40, H + 40); c.ellipse(x, y, rx * g, ry * g, 0, 0, 7); c.fill('evenodd') }
    c.globalAlpha = 1
  }
  private paws(c: Ctx) {
    const p = this.paw, t = this.clock.t, right = this.home === PAW.right, side = right ? 1 : -1, sx = W / 2 + side * 50
    const sh = !this.calm && p.shiver ? Math.sin(t * 40) * 1.6 : 0, no = this.scold > 0 && !this.calm ? Math.sin(t * 22) * 0.4 : 0
    hand(c, right ? PAW.left : PAW.right, 168 - (this.face === 'think' && !this.calm ? Math.abs(Math.sin(t * 7)) * 4 : 0), 0.9, 0, 0, PINK, PINK_D)
    const at = this.scold > 0 ? { x: W / 2 + side * 72, y: 118 } : p
    if (Math.hypot(at.x - this.home, at.y - PAW.y) > 8) for (const [w, col] of [[19, PINK_D], [15, PINK]] as const) line(c, w, col, () => { c.moveTo(sx, 154); c.quadraticCurveTo(lerp(sx, at.x, 0.55) + side * 20, lerp(154, at.y, 0.3), at.x + sh, at.y - 4) })
    hand(c, at.x + sh, at.y, 0.9, at.y < 130 ? Math.PI + no : 0, p.grip, PINK, PINK_D)
  }
}
