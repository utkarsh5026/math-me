import { clamp, ease, lerp } from './show/clock'
import { copyTo, I, mix, put, rgb, type Finish, type Mat, type Mood as Light, type Painter, type V3 } from './show/solid3d'
import { near, PiBody, type Feel, type Pen } from './buddies/body'
import { castPainter, putPicture, trianglesIn } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'
import { Place, YAW } from './wrapPlace'
import type { Mood } from './WrapPieces'
import { loops } from '../lib/wrap'
import { seat, type Heard, type WrapRun } from '../lib/wrapRun'

/**
 * Wrap's board: an oasis, where clay gumdrops sit in glazed dishes and there is
 * a burrow at the ends of every line. Whoever is pushed over the edge dives down
 * one, a bump runs back under everybody, and they pop up at the other end. It
 * shows a run (src/lib/wrapRun.ts) and decides nothing. The models are made in
 * Blender by src/lab/blender/wrap.py.
 */
const WHITE = '#ffffff', TAG = 0.36, SAND_DOTS = 256
/** Each family's clay. */
const CLAY = ['#3f9be0', '#e8527f', '#f2b01e', '#2fb37c', '#9a6fe0'], LOOPS = ['#e8364a', '#7046e8', '#0f9a68', '#d17a00', '#1683c4', '#c93d86']
interface Bit { at: V3; v: V3; t: number; live: number; c: V3; r: number; m: string }

/** Draws the two pictures the models wear: the sand, and every number from 1 to 25, dark on white in the app's own font. */
export async function prints() { await document.fonts.load('700 40px Fredoka', '0123456789').catch(() => []); tags(); grains() }
function tags() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 640; const c = cv.getContext('2d'); if (!c) return
  c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 640, 640); c.fillStyle = '#2a1f5c'; c.textAlign = 'center'; c.textBaseline = 'middle'
  // Something that faces you reads its picture with across and up swapped, so the sheet is drawn that way.
  c.setTransform(0, 1, 1, 0, 0, 0)
  for (let t = 0; t < 25; t++) { c.save(); c.translate((t % 5 + 0.5) * 128, (Math.floor(t / 5) + 0.5) * 128); c.scale(1, -1); c.font = `700 ${t < 9 ? 104 : 88}px Fredoka, Nunito, ui-rounded, system-ui, sans-serif`; c.fillText(String(t + 1), 0, 5); c.restore() }
  putPicture('wrapTags', cv)
}
/** Fine sand, drawn once: grains, and nothing that repeats enough to see. */
function grains() {
  const cv = document.createElement('canvas'); cv.width = cv.height = SAND_DOTS; const c = cv.getContext('2d'); if (!c) return
  const im = c.createImageData(SAND_DOTS, SAND_DOTS); let a = 11; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < im.data.length; i += 4) { const v = 232 + rnd() * 23 - (rnd() > 0.985 ? 46 : 0); im.data[i] = v; im.data[i + 1] = v - 2; im.data[i + 2] = v - 5; im.data[i + 3] = 255 }
  c.putImageData(im, 0, 0); putPicture('sand', cv)
}
const SANDY: Finish = { shine: 0.02, pic: { name: 'sand', size: 2.4, at: [0, 0], top: true } }


export class WrapBurrows implements BuddyShow {
  readonly pi = new PiBody(); dark = false; readonly place: Place
  /** How everybody feels, where it isn't plain from the board. */
  moods: Readonly<Record<number, Mood>> = {}
  /** An arrow from everybody to their own place. */
  arrows = false
  private t = 0; private still = 0; private was = false; private readonly hop: { t: number; h: number }[]; private bits: Bit[] = []; private shake = 0; private lean = 0; private since = 0; private drawn = 0; private bloom = 0
  constructor(readonly run: WrapRun) {
    const { n } = run; this.place = new Place(n); this.hop = Array.from({ length: n * n }, () => ({ t: 9, h: 0 })); this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.home = [0, 1.02, 0]
  }
  /** Follows the run until the function it gives back is called. */
  listen() { return this.run.on(e => { this.hear(e) }) }
  /** What the page wants shown: faces, arrows, and how Pi feels. */
  set(moods: Readonly<Record<number, Mood>>, arrows: boolean, feel: Feel) { this.moods = moods; if (arrows !== this.arrows) { this.arrows = arrows; this.drawn = 0 } if (feel !== this.pi.feel) this.pi.set(feel); this.still = 0 }
  /** With reduced motion nothing is drawn again until something changes. */
  get resting() { return this.pi.calm && this.still > 0.5 }
  get quiet() { return !this.run.line && this.bits.length === 0 && this.run.end !== 'won' && this.hop.every(h => h.t > 0.6) && this.shake < 0.01 && !(this.arrows && this.drawn < 9) }

  private jump(t: number, wait: number, h: number) { this.hop[t] = { t: -wait, h } }
  private burst(at: V3, n: number, speed: number, m = 'star', r = 0.07, live = 0.9, cs: readonly string[] = CLAY) {
    if (!this.pi.calm) for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.6 + ((i * 37) % 10) / 16; this.bits.push({ at, v: [Math.cos(a) * speed * k * 0.7, speed * (0.8 + k * 0.6), Math.sin(a) * speed * k * 0.7], t: 0, live, c: rgb(cs[i % cs.length]), r: r * (0.7 + k * 0.5), m }) }
  }
  private hear(e: Heard) {
    const { n, tiles } = this.run, { place } = this; this.still = 0
    if (e.k === 'ride') this.pi.look = [0, -0.5]
    else if (e.k === 'claim' && !e.right) this.shake = this.pi.calm ? 0 : 1
    else if (e.k === 'again') { this.bits = []; this.since = this.drawn = 0; for (const h of this.hop) h.t = 9 }
    else if (e.k === 'land') {
      for (const t of e.home) this.jump(t, 0, 0.28)
      for (const l of e.lines) { this.run.of(l.axis, l.index).forEach((t, i) => { this.jump(t, 0.1 + i * 0.07, 0.5) }); const m = (n - 1) / 2, p = l.axis === 'row' ? place.at(l.index, m) : place.at(m, l.index); if (!e.won) this.burst([p[0], 0.5, p[2]], 10, 2.2) }
      if (e.won) { this.since = 0.001; tiles.forEach((t, i) => { this.jump(t, 0.1 + (Math.floor(i / n) + (i % n)) * 0.07, this.best ? 0.9 : 0.5) }) }
    }
  }
  /** Solved for three stars: everything is bigger. */
  private get best() { return this.run.end === 'won' && this.run.stars === 3 }
  update(dt: number) {
    const { run, pi } = this, { calm } = pi; this.t += dt; this.still += dt; if (this.was !== this.dark) { this.was = this.dark; this.still = 0 }
    // They lean back against the pull, and forward when it stops.
    this.lean = near(this.lean, calm || !run.line || run.line.held ? 0 : clamp(run.speed * 0.05, -0.4, 0.4), 14, dt)
    for (const h of this.hop) h.t += dt
    if (this.since) {
      const s = this.since; this.since += dt
      if (this.best) for (let i = 0; i < 7; i++) if (s < i * 0.28 + 0.2 && this.since >= i * 0.28 + 0.2) this.burst([((i * 2.3) % 3.4) - 1.7, 0.6, ((i * 1.7) % 2.6) - 1.3], 14, 4, i % 2 ? 'ball' : 'star', 0.09, 1.3)
      if (this.since > 2.2 && !calm && this.since % 1.7 < dt) run.tiles.forEach((t, i) => { this.jump(t, (i % run.n) * 0.08, 0.28) })
    }
    if (this.arrows) this.drawn += dt
    this.shake = near(this.shake, 0, 7, dt); this.bloom = calm ? +(run.end === 'won') : near(this.bloom, +(run.end === 'won' && !run.line), 3, dt)
    for (const b of this.bits) { b.t += dt; b.v = [b.v[0] * (1 - dt), b.v[1] - 9 * dt, b.v[2] * (1 - dt)]; b.at = [b.at[0] + b.v[0] * dt, b.at[1] + b.v[1] * dt, b.at[2] + b.v[2] * dt] }
    this.bits = this.bits.filter(b => b.t < b.live)
    if (!run.line) pi.look = [0.1, -0.35]
    pi.update(dt)
  }

  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height, lens = this.place.aim(w / h, this.pi.calm ? 0 : Math.sin(this.t * 46) * 0.06 * this.shake)
    this.solids(P); P.flush(lens, W, H, this.light()); copyTo(c, P as unknown as Painter, W, H, w, h)
    if (this.arrows && !this.run.line) this.reveal(c, w, h)
  }
  weigh() { let tris = 0, goes = 0; this.solids({ draw: s => { tris += trianglesIn(s); goes++ } }); return { tris, goes } }
  private face(t: number, home: boolean, rides: boolean): Mood {
    const m = this.moods[t]; if (rides) return m === undefined || m === 'idle' || m === 'home' ? 'wow' : m
    return m ?? (this.run.end === 'won' && !this.run.line ? 'cheer' : this.run.end === 'cant' ? 'worried' : home ? 'home' : 'idle')
  }
  /** Everybody, each at their own spot, for the picture and for tests. Whoever is deep in a burrow is left out. */
  stand() {
    const { run, place } = this, { n, line: l } = run, { q, half } = place, { calm } = this.pi, out: { t: number; row: number; col: number; p: V3; rx: number; rz: number; size: number; face: Mood }[] = []
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
      const t = run.tiles[row * n + col], mine = !!l && (l.axis === 'row' ? l.index === row : l.index === col), s = mine ? seat(l.axis === 'row' ? col : row, l.off, n) : null; let p = place.at(row, col), rx = 0, rz = 0, size = 1
      if (l && s) {
        let x = (s.at + 0.5) * q - half, y = 0, turn = 0
        if (s.back > 0) { const b = this.dive(s.back); if (!b) continue; ({ x, y, turn, size } = b) } else if (!calm) y = Math.abs(Math.sin(s.at * Math.PI)) * 0.13 * q
        p = l.axis === 'row' ? [x, y, p[2]] : [p[0], y, x]; if (l.axis === 'row') rz = -turn + this.lean; else rx = turn - this.lean
      }
      out.push({ t, row, col, p, rx, rz, size, face: this.face(t, t === row * n + col, mine) })
    }
    return out
  }
  solids(P: Pen) {
    const { pi, place: { n, q } } = this, { calm } = pi; this.oasis(P)
    for (const { t, row, col, p, rx, rz, size, face } of this.stand()) {
      const h = this.hop[t], k = h.t / 0.42, up = calm || k < 0 || k > 1 ? 0 : Math.sin(k * Math.PI) * h.h, land = calm || k < 1 || k > 1.5 ? 0 : Math.sin((k - 1) * 2 * Math.PI) * 0.14
      const breath = calm ? 0 : Math.sin(this.t * 2.6 + t * 1.3) * 0.015, sq = land - breath - (up ? 0.06 : 0)
      this.gum(P, put(I, p[0], p[1] + (up + this.lift(p)) * q, p[2], rx, 0, rz, q * size * (1 + sq), q * size * (1 - sq), q * size * (1 + sq)), t, face, [(t % n) - col, Math.floor(t / n) - row])
    }
    pi.draw(P, put(I, ...this.place.pi, -0.38, YAW, 0, 0.72))
    for (const b of this.bits) { const k = b.t / b.live; P.draw(b.m, put(I, ...b.at, b.t * 5, b.t * 4, 0, b.r * Math.min(1, (1 - k) * 4)), b.c, { shadow: false, glow: 0.5 }) }
  }
  /** One gumdrop, its feet at the middle of `M`, leaning back so its face meets yours. */
  private gum(P: Pen, M0: Mat, t: number, face: Mood, way: readonly [number, number]) {
    const fam = Math.floor(t / this.run.n), col = CLAY[fam], M = put(M0, 0, 0, 0, -0.46, YAW, 0, 0.93), T = this.t
    P.draw('wClay', M, col, { shine: 0.5 }); P.draw(`wHat${fam}`, put(M, 0, 0.62, -0.05, -0.25, 0, 0, 0.9), fam === 2 ? WHITE : mix(rgb(col), [1, 1, 1], 0.45), { shine: 0.3 })
    // Only its eyes say which way home is, as they always have.
    const c = Math.cos(YAW), s = Math.sin(YAW), wx = way[0] * c - way[1] * s, wy = way[0] * s + way[1] * c, len = Math.hypot(wx, wy) || 1, calm = this.pi.calm, roll = face === 'dizzy' ? (calm ? 0.8 : T * 11) : null
    const dx = face === 'idle' ? wx / len * 0.036 : roll !== null ? Math.cos(roll) * 0.036 : 0, dy = face === 'idle' ? -wy / len * 0.036 : roll !== null ? Math.sin(roll) * 0.036 : 0
    const glad = face === 'home' || face === 'cheer', shut = face === 'sleepy' || (!calm && face !== 'wow' && face !== 'dizzy' && (T + t * 1.37) % 4.3 < 0.13)
    for (const o of [-1, 1]) {
      const E = put(M, o * 0.125, 0.5, 0.262, -0.5, o * 0.3)
      if (glad || shut) P.draw('wArc', put(E, 0, 0, 0.03, 0, 0, face === 'sleepy' ? Math.PI : 0, 1.15), WHITE, { shadow: false })
      else { const b = face === 'wow' ? 1.15 : 1; P.draw('wEye', put(E, 0, 0, 0, 0, 0, 0, b), WHITE, { glow: 0.25, shadow: false }); P.draw('wPupil', put(E, dx * (roll === null ? 1 : o), dy, 0.036, 0, 0, 0, b), WHITE, { shadow: false }) }
      if (face === 'worried') P.draw('wArc', put(E, 0, 0.12, 0.02, 0, 0, o * -0.4, 0.8, 0.5, 0.8), WHITE, { shadow: false })
    }
    const F = put(M, 0, 0.412, 0.34, -0.3)
    if (face === 'wow' || face === 'cheer' || face === 'dizzy' || face === 'sleepy') { const [x, y] = { wow: [0.9, 1], cheer: [1.25, 0.85], dizzy: [0.75, 0.5], sleepy: [0.5, 0.5] }[face]; P.draw('wMouth', put(F, 0, 0, 0, 0, 0, 0, x, y, 1), WHITE, { shadow: false }) }
    else P.draw('wArc', put(F, 0, face === 'worried' ? -0.02 : 0.015, 0.012, 0, 0, face === 'worried' ? 0 : Math.PI, face === 'home' ? 0.95 : 0.65, 0.8, 1), WHITE, { shadow: false })
    const B = put(M, 0, 0.215, 0.408, -0.2), wide = Math.hypot(B[0], B[1], B[2]) * TAG
    P.draw('wTag', B, WHITE, { glow: 0.4, shadow: false, pic: { name: 'wrapTags', size: wide * 5, at: [(Math.floor(t / 5) + 0.5) / 5, (t % 5 + 0.5) / 5] } })
  }
  /** Who wants whose place: an arrow from everybody who is not at home, a colour for each ring of them. */
  private reveal(c: CanvasRenderingContext2D, w: number, h: number) {
    const { n, tiles } = this.run, { place } = this; c.lineCap = c.lineJoin = 'round'
    loops(tiles).forEach((loop, li) => { loop.forEach((from, i) => {
      const k = this.pi.calm ? 1 : ease(clamp((this.drawn - 0.2 - li * 0.5 - i * 0.16) / 0.35, 0, 1)); if (k <= 0) return
      const a = place.at(Math.floor(from / n), from % n), b = place.at(Math.floor(tiles[from] / n), tiles[from] % n), far = Math.hypot(b[0] - a[0], b[2] - a[2]), side = [-(b[2] - a[2]) / far, (b[0] - a[0]) / far]
      const pts = Array.from({ length: 21 }, (_, j) => { const u = lerp(0.16, 0.86, (j / 20) * k), hump = Math.sin(u * Math.PI); const s = place.lens.see([lerp(a[0], b[0], u) + side[0] * hump * 0.16 * far, (0.5 + hump * 0.35) * place.q, lerp(a[2], b[2], u) + side[1] * hump * 0.16 * far]); return [s.x * w, s.y * h] })
      const [x1, y1] = pts[20], [x0, y0] = pts[17], g = Math.atan2(y1 - y0, x1 - x0), r = 9
      for (const [col, fat] of [['#fffaf0', 8], [LOOPS[li % LOOPS.length], 4.5]] as const) { c.strokeStyle = c.fillStyle = col; c.lineWidth = fat; c.beginPath(); pts.forEach(([x, y], j) => { if (j) c.lineTo(x, y); else c.moveTo(x, y) }); c.stroke(); c.lineWidth = fat - 3; c.beginPath(); c.moveTo(x1 + Math.cos(g) * r, y1 + Math.sin(g) * r); for (const o of [2.3, -2.3]) c.lineTo(x1 + Math.cos(g + o) * r, y1 + Math.sin(g + o) * r); c.closePath(); c.fill(); c.stroke() }
    }) })
  }

  /** On the way round, `f` from 0 to 1, along +x. Null is out of sight. */
  private dive(f: number): { x: number; y: number; turn: number; size: number } | null {
    const g = f > 0.5 ? 1 - f : f, o = f > 0.5 ? -1 : 1, { q, half, hole } = this.place; if (g > 0.24) return null
    // A hop into the burrow, head over heels, and the same backwards out of the other one.
    const k = g / 0.24, x = lerp(half - 0.5 * q, hole, Math.min(1, k * 1.5)), y = k < 0.66 ? Math.sin((k / 0.66) * Math.PI) * 0.42 * q : -((k - 0.66) / 0.34) * 0.75 * q
    return { x: o * x, y, turn: o * k * 0.9, size: 1 - 0.38 * k }
  }
  /** How far along the bump under the sand is, or null when nobody is down there. */
  get under() {
    const l = this.run.line, { hole } = this.place; if (!l) return null
    for (let i = 0; i < this.run.n; i++) { const { back: f } = seat(i, l.off, this.run.n); if (f > 0.2 && f < 0.8) { const m = this.place.at(l.index, l.index), x = lerp(hole, -hole, (f - 0.2) / 0.6), up = clamp(Math.min(f - 0.2, 0.8 - f) / 0.07, 0, 1); return { p: (l.axis === 'row' ? [x, 0, m[2]] : [m[0], 0, x]) as V3, up } } }
    return null
  }
  private lift(p: V3) { const u = this.under, { q } = this.place; return u ? u.up * 0.26 * Math.exp(-(((p[0] - u.p[0]) ** 2 + (p[2] - u.p[2]) ** 2) / (0.2 * q * q))) : 0 }
  private light(): Light {
    // Noon: high and hard, with the sand throwing light back up. In the dark theme it is the last gold hour.
    return this.dark ? { sun: [1.25, 0.72, 0.36], sky: [0.34, 0.3, 0.4], floor: [0.42, 0.26, 0.2], top: rgb('#5d3a4a'), low: rgb('#b8654a'), light: [-0.95, 0.85, 0.15] }
      : { sun: [1.02, 0.94, 0.8], sky: [0.42, 0.5, 0.58], floor: [0.6, 0.44, 0.3], top: rgb('#7fd6e0'), low: rgb('#ffe3b8'), light: [0.28, 1, -0.16] }
  }
  private oasis(P: Pen) {
    const { run, place, pi: { calm } } = this, { n, q, half, hole } = place, T = calm ? 0 : this.t, u = this.under
    P.draw('wDesert', I, WHITE, SANDY)
    for (let c = 0; c < n * n; c++) { const p = place.at(Math.floor(c / n), c % n), good = run.home(c) && !run.line, up = this.lift(p) * q; P.draw('wDish', put(I, p[0], up * 0.8, p[2], 0, 0, 0, q), good ? WHITE : '#f0e2d2', { shine: 0.6 }); if (good) P.draw('wBloom', put(I, p[0] - 0.36 * q, 0.03, p[2] - 0.36 * q, 0.2, c, 0, q * 0.9), CLAY[Math.floor(c / n)]) }
    for (const axis of ['row', 'col'] as const) for (let i = 0; i < n; i++) for (const o of [-1, 1]) { const m = place.at(i, i), d = o * hole; P.draw('wHole', put(I, axis === 'row' ? d : m[0], 0, axis === 'row' ? m[2] : d, 0, i * 2, 0, q * 1.05), WHITE, SANDY) }
    if (u) { P.draw('wMound', put(I, ...u.p, 0, T * 3, 0, q * 0.95, q * 1.15 * u.up, q * 0.95), WHITE, SANDY); for (let i = 0; i < 5; i++) { const a = i * 1.3 + T * 9, k = (T * 2.4 + i * 0.2) % 1; P.draw('ball', put(I, u.p[0] + Math.cos(a) * q * (0.2 + k * 0.3), (0.3 + Math.sin(k * Math.PI) * 0.25) * q * u.up, u.p[2] + Math.sin(a) * q * (0.2 + k * 0.3), 0, 0, 0, 0.035 * q * (1 - k)), '#e9b27c', { shadow: false }) } }
    // The oasis round the edge. Everything flowers when they are all home.
    const e = half + 0.9, grow = (x: number, y: number, z: number, c: string, s = 1) => { const k = this.bloom * s; if (k > 0.02) P.draw('wBloom', put(I, x, y, z, 0.3, x * 3, 0, 1.5 * k), c) }
    const cactus = (x: number, z: number, s: number, t: number) => { P.draw('wCactus', put(I, x, 0, z, 0, t, calm ? 0 : Math.sin(T * 1.1 + x) * 0.02, s)); grow(x, 1.7 * s, z, '#ff7aa8', s) }
    cactus(-e - 0.5, -e - 0.5, 0.85, 0.3); cactus(e + 0.3, -e - 0.2, 0.7, 0.8); cactus(-e - 1.9, -e - 2.6, 1.1, 1.1)
    for (const [x, z, s] of [[-e - 0.75, -e + 0.35, 0.85], [e - 0.35, -e - 0.3, 0.7], [e + 0.05, e - 0.1, 0.8]] as const) { P.draw('wBall', put(I, x, 0, z, 0, x, 0, s)); grow(x, 0.62 * s, z, '#ffd23f', s) }
    P.draw('wPool', put(I, 1.5, 0, -e - 1.5, 0, 0.4, 0, 1, 1, 0.75)); P.draw('wPalm', put(I, 2.5, 0, -e - 1.9, 0, 3.0 + Math.sin(T * 0.7) * 0.03, Math.sin(T * 0.9) * 0.015, 1)); P.draw('wVase', put(I, -1.55, 0, -e - 0.2, 0, 0, 0, 0.72)); P.draw('wVase', put(I, -2, 0, -e + 0.2, 0, 1, 0, 0.5), '#ffe6d0')
    for (const [x, z, s] of [[-e - 0.5, half + 0.25, 0.7], [-half - 1.05, e + 0.35, 0.45], [e + 1.6, -e - 1.2, 1.2], [-e - 3.2, -e - 0.6, 1.5]] as const) P.draw('wRock', put(I, x, -0.04, z, 0, x * 2, 0, s))
  }
}
