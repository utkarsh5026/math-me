import { clamp, ease, lerp } from '../../components/show/clock'
import { box, copyTo, I, Lens, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { near, PiBody, type Pen } from '../../components/buddies/body'
import { castPainter, loadModels, putPicture, trianglesIn } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { loops, type Axis } from '../../lib/wrap'
import wrapUrl from './wrap.bin?url'
import { seat, type Heard, type WrapRun } from './wrapRun'

/**
 * Wrap in two worlds. Both show one run (wrapRun.ts) and decide nothing. What
 * differs is how somebody who leaves one edge gets to the other: round a
 * roller and back under a glass table, or down a burrow and back under the sand.
 */
export const loadWrap = async () => { await Promise.all([loadModels(wrapUrl), document.fonts.load('700 40px Fredoka')]); tags() }

const WHITE = '#ffffff', TAG = 0.36
/** Every number from 1 to 25, printed once: dark on white, in the app's own font. A tag wears its own square of it. */
function tags() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 640; const c = cv.getContext('2d'); if (!c) return
  c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 640, 640); c.fillStyle = '#2a1f5c'; c.textAlign = 'center'; c.textBaseline = 'middle'
  // Something that faces you reads its picture with across and up swapped, so the sheet is drawn that way.
  c.setTransform(0, 1, 1, 0, 0, 0)
  for (let t = 0; t < 25; t++) { c.save(); c.translate((t % 5 + 0.5) * 128, (Math.floor(t / 5) + 0.5) * 128); c.scale(1, -1); c.font = `700 ${t < 9 ? 104 : 88}px Fredoka, sans-serif`; c.fillText(String(t + 1), 0, 5); c.restore() }
  putPicture('wrapTags', cv)
}
const LOOPS = ['#e8364a', '#7046e8', '#0f9a68', '#d17a00', '#1683c4', '#c93d86']
type Face = 'look' | 'happy' | 'wow' | 'sad' | 'cheer'
interface Bit { at: V3; v: V3; t: number; live: number; c: V3; r: number; m: string }
interface Arrow { key: string; axis: Axis; index: number; k: 1 | -1; x: number; y: number; turn: number }

export abstract class WrapShow implements BuddyShow {
  readonly pi = new PiBody(); dark = false
  protected t = 0; protected readonly lens = new Lens(); private readonly off: () => void; private views = new Map<string, { at: V3; far: number }>()
  /** How long ago each gumdrop began to hop (below 0: not yet), and how high. */
  protected readonly hop: { t: number; h: number }[]; private bits: Bit[] = []; private mood = 0; private worry = 0; private shake = 0; protected lean = 0; protected since = 0; protected arrows = 0
  /** How awake the moving line is, 0 to 1, and which it was. */
  protected on = 0; protected last: { axis: Axis; index: number } = { axis: 'row', index: 0 }
  /** One square, and half the board. */
  readonly q: number; readonly half: number
  /** How far below the middle the board sits. */
  protected readonly low: number = 0.035
  abstract readonly pitch: number; abstract readonly yaw: number; abstract readonly colours: readonly string[]; protected abstract readonly piAt: V3; protected abstract readonly body: string; protected abstract readonly skin: Finish
  constructor(readonly run: WrapRun) {
    const { n } = run; this.q = [0, 0, 0, 1.18, 0.98, 0.82][n]; this.half = (n * this.q) / 2; this.hop = Array.from({ length: n * n }, () => ({ t: 9, h: 0 }))
    this.pi.led = this.pi.floor = true; this.pi.room = 0; this.pi.home = [0, 1.02, 0]; this.pi.set('hello'); this.mood = 1.4; this.off = run.on(e => { this.hear(e) })
  }
  close() { this.off() }
  get resting() { return false }
  get quiet() { return !this.run.line && this.bits.length === 0 && this.run.end !== 'won' && this.hop.every(h => h.t > 0.6) && this.shake < 0.01 && this.on < 0.01 }

  /** The middle of a square, from a place along its line. */
  protected at(row: number, col: number): V3 { return [(col + 0.5) * this.q - this.half, 0, (row + 0.5) * this.q - this.half] }
  private feel(f: PiBody['feel'], long: number) { this.pi.set(f); this.mood = long }
  private jump(t: number, wait: number, h: number) { this.hop[t] = { t: -wait, h } }
  protected burst(at: V3, n: number, speed: number, cs: readonly string[], m = 'star', r = 0.07, live = 0.9) {
    if (!this.pi.calm) for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.6 + ((i * 37) % 10) / 16; this.bits.push({ at, v: [Math.cos(a) * speed * k * 0.7, speed * (0.8 + k * 0.6), Math.sin(a) * speed * k * 0.7], t: 0, live, c: rgb(cs[i % cs.length]), r: r * (0.7 + k * 0.5), m }) }
  }
  private hear(e: Heard) {
    const { n, tiles } = this.run
    if (e.k === 'ride') this.pi.look = [0, -0.5]
    else if (e.k === 'claim') { if (e.right) { this.feel('aha', 3); this.arrows = 0.001 } else { this.worry = 1.3; this.shake = this.pi.calm ? 0 : 1; this.feel('oops', 1.1) } }
    else if (e.k === 'land') {
      for (const t of e.home) this.jump(t, 0, 0.28)
      for (const l of e.lines) { this.run.of(l.axis, l.index).forEach((t, i) => { this.jump(t, 0.1 + i * 0.07, 0.5) }); this.feel('happy', 0.9); const m = (n - 1) / 2, p = l.axis === 'row' ? this.at(l.index, m) : this.at(m, l.index); this.burst([p[0], 0.5, p[2]], 10, 2.2, this.colours) }
      if (e.won) { this.since = 0.001; const best = this.best; this.feel(best ? 'star' : 'happy', 99); tiles.forEach((t, i) => { this.jump(t, 0.1 + (Math.floor(i / n) + (i % n)) * 0.07, best ? 0.9 : 0.5) }) }
    }
  }
  /** Solved in par: everything is bigger. */
  protected get best() { return this.run.end === 'won' && this.run.deal.par !== null && this.run.moves <= this.run.deal.par && !this.run.claimed }
  update(dt: number) {
    const { run, pi } = this, { calm } = pi; this.t += dt; run.calm = calm
    const was = run.line?.off ?? 0, key = run.line; run.update(dt); const now = run.line === key && key ? key.off : was
    if (run.line) this.last = { axis: run.line.axis, index: run.line.index }
    this.on = calm ? +!!run.line : near(this.on, +!!run.line, run.line ? 30 : 9, dt)
    // They lean back against the pull, and forward when it stops.
    this.lean = near(this.lean, calm || !dt ? 0 : clamp((now - was) / dt * 0.05, -0.4, 0.4), 14, dt)
    for (const h of this.hop) h.t += dt
    if (this.since) { const s = this.since; this.since += dt; if (this.best) for (let i = 0; i < 7; i++) if (s < i * 0.28 + 0.2 && this.since >= i * 0.28 + 0.2) this.burst([((i * 2.3) % 3.4) - 1.7, 0.6, ((i * 1.7) % 2.6) - 1.3], 14, 4, this.colours, i % 2 ? 'ball' : 'star', 0.09, 1.3); if (this.since > 2.2 && !calm && this.since % 1.7 < dt) run.tiles.forEach((t, i) => { this.jump(t, (i % run.n) * 0.08, 0.28) }) }
    if (this.arrows) this.arrows += dt
    this.worry = Math.max(0, this.worry - dt); this.shake = near(this.shake, 0, 7, dt)
    for (const b of this.bits) { b.t += dt; b.v = [b.v[0] * (1 - dt), b.v[1] - 9 * dt, b.v[2] * (1 - dt)]; b.at = [b.at[0] + b.v[0] * dt, b.at[1] + b.v[1] * dt, b.at[2] + b.v[2] * dt] }
    this.bits = this.bits.filter(b => b.t < b.live)
    if (this.mood > 0 && (this.mood -= dt) <= 0) pi.set('wait')
    if (!run.line) pi.look = [0.1, -0.35]
    pi.update(dt)
  }

  // ---------- the camera, and a finger ----------
  protected abstract must(): V3[]
  aim(w: number, h: number) {
    const a = w / h, k = a.toFixed(3); let v = this.views.get(k)
    if (!v) {
      const must = this.must(), l = new Lens(), at: [number, number, number] = [0, 0, 0]; let far = 12
      const mid = [0, 2].map(i => must.reduce((s, p) => s + p[i], 0) / must.length); at[0] = mid[0]; at[2] = mid[1]
      for (let i = 0; i < 60; i++) {
        l.look(at, this.yaw, this.pitch, far, 0.62, a); const s = must.map(p => l.see(p)), xs = s.map(p => p.x), ys = s.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), unit = l.see(at).s
        const dx = ((x0 + x1) / 2 - 0.5) * a / unit, dy = ((y0 + y1) / 2 - 0.5 - this.low) / unit, c = Math.cos(this.yaw), sn = Math.sin(this.yaw)
        at[0] += (dx * c + dy * sn) * 0.7; at[2] += (dy * c - dx * sn) * 0.7; far *= lerp(1, Math.max((x1 - x0) / 0.97, (y1 - y0) / 0.97), 0.6)
      }
      v = { at, far }; this.views.set(k, v)
    }
    const s = this.pi.calm ? 0 : Math.sin(this.t * 46) * 0.06 * this.shake; this.lens.look([v.at[0] + s, v.at[1], v.at[2]], this.yaw, this.pitch, v.far, 0.62, a); return this.lens
  }
  /** What a finger points at on the board, in squares from its corner. */
  spot(x: number, y: number): { row: number; col: number } {
    const e = this.lens.eye, p = this.lens.under(x, y, [0, 0, 0]), up = 0.25 * this.q, k = (up - e[1]) / (p[1] - e[1]); return { col: (e[0] + (p[0] - e[0]) * k + this.half) / this.q, row: (e[2] + (p[2] - e[2]) * k + this.half) / this.q }
  }
  /** Where the top of a gumdrop is on the picture, from 0 to 1. */
  head(t: number) { const i = this.run.tiles.indexOf(t), p = this.at(Math.floor(i / this.run.n), i % this.run.n); return this.lens.see([p[0], 0.8 * this.q, p[2]]) }
  protected abstract readonly door: number
  /** The arrows at the ends of every line, for real buttons to sit on. */
  ends(w: number, h: number): Arrow[] {
    this.aim(w, h); const { n } = this.run, out: Arrow[] = []
    for (const axis of ['row', 'col'] as const) for (let index = 0; index < n; index++) for (const k of [1, -1] as const) { const m = this.at(index, index), d = k * (this.half + this.door * this.q), p: V3 = axis === 'row' ? [d, 0.02, m[2]] : [m[0], 0.02, d], s = this.lens.see(p), b = this.lens.see(axis === 'row' ? [d + k * 0.1, 0.02, m[2]] : [m[0], 0.02, d + k * 0.1]); out.push({ key: axis + index + k, axis, index, k, x: s.x, y: s.y, turn: Math.atan2((b.y - s.y) * h, (b.x - s.x) * w) }) }
    return out
  }

  // ---------- the picture ----------
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const W = c.canvas.width, H = c.canvas.height; this.aim(w, h); this.solids(P); P.flush(this.lens, W, H, this.light()); copyTo(c, P as unknown as Painter, W, H, w, h)
    if (this.run.end === 'cant') this.reveal(c, w, h)
  }
  weigh() { let tris = 0, goes = 0; this.solids({ draw: s => { tris += trianglesIn(s); goes++ } }); return { tris, goes } }
  protected abstract light(): Mood
  protected abstract place(P: Pen): void
  /** Where the one going round the back is, `f` from 0 to 1, along +x. Null hides them. */
  protected abstract back(f: number): { x: number; y: number; turn: number; size: number } | null
  /** Laid over everything, such as the glass. */
  protected over(_P: Pen) { /* nothing here */ }
  solids(P: Pen) {
    const { run, pi, q } = this, { n } = run, { calm } = pi
    this.place(P)
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
      const t = run.tiles[row * n + col], l = run.line, mine = l && (l.axis === 'row' ? l.index === row : l.index === col), home = t === row * n + col
      let p = this.at(row, col), rx = 0, rz = 0, size = 1, face: Face = run.end === 'won' ? 'cheer' : this.worry || run.end === 'cant' ? 'sad' : home ? 'happy' : 'look'
      if (mine) {
        const axis = l.axis, s = seat(axis === 'row' ? col : row, l.off, n), a = (s.at + 0.5) * q - this.half; face = 'wow'
        let x = a, y = 0, turn = 0
        if (s.back > 0) { const b = this.back(s.back); if (!b) continue; ({ x, y, turn, size } = b) } else y = this.step(s.at)
        p = axis === 'row' ? [x, y, p[2]] : [p[0], y, x]; if (axis === 'row') rz = -turn + this.lean; else rx = turn - this.lean
      }
      const h = this.hop[t], k = h.t / 0.42, up = calm || k < 0 || k > 1 ? 0 : Math.sin(k * Math.PI) * h.h, land = calm || k < 1 || k > 1.5 ? 0 : Math.sin((k - 1) * 2 * Math.PI) * 0.14
      const breath = calm ? 0 : Math.sin(this.t * 2.6 + t * 1.3) * 0.015, sq = land - breath - (up ? 0.06 : 0), lift = this.lift(p, l, mine ?? false)
      this.gum(P, put(I, p[0], p[1] + (up + lift) * q, p[2], rx, 0, rz, q * size * (1 + sq), q * size * (1 - sq), q * size * (1 + sq)), t, face, [(t % n) - col, Math.floor(t / n) - row])
    }
    pi.draw(P, put(I, ...this.piAt, -0.38, this.yaw, 0, 0.72))
    for (const b of this.bits) { const k = b.t / b.live; P.draw(b.m, put(I, ...b.at, b.t * 5, b.t * 4, 0, b.r * Math.min(1, (1 - k) * 4)), b.c, { shadow: false, glow: 0.5 }) }
    this.over(P)
  }
  protected step(_along: number) { return 0 }
  /** How far somebody is lifted by what goes on underneath. */
  protected lift(_p: V3, _l: WrapRun['line'], _mine: boolean) { return 0 }
  /** One gumdrop, its feet at the middle of `M`, leaning back so its face meets yours. */
  private gum(P: Pen, M0: Mat, t: number, face: Face, way: readonly [number, number]) {
    const fam = Math.floor(t / this.run.n), col = this.colours[fam], M = put(M0, 0, 0, 0, -0.46, this.yaw, 0, 0.93), T = this.t
    P.draw(this.body, M, col, this.skin); P.draw(`wHat${fam}`, put(M, 0, 0.62, -0.05, -0.25, 0, 0, 0.9), fam === 2 ? WHITE : mix(rgb(col), [1, 1, 1], 0.45), { shine: 0.3 })
    // Only its eyes say which way home is, as they always have.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), wx = way[0] * c - way[1] * s, wy = way[0] * s + way[1] * c, len = Math.hypot(wx, wy) || 1, dx = face === 'look' ? wx / len * 0.036 : 0, dy = face === 'look' ? -wy / len * 0.036 : 0
    const shut = !this.pi.calm && face !== 'wow' && (T + t * 1.37) % 4.3 < 0.13
    for (const o of [-1, 1]) {
      const E = put(M, o * 0.125, 0.5, 0.262, -0.5, o * 0.3)
      if (face === 'happy' || face === 'cheer' || shut) P.draw('wArc', put(E, 0, 0, 0.03, 0, 0, 0, 1.15), WHITE, { shadow: false })
      else { const b = face === 'wow' ? 1.15 : 1; P.draw('wEye', put(E, 0, 0, 0, 0, 0, 0, b), WHITE, { glow: 0.25, shadow: false }); P.draw('wPupil', put(E, dx, dy, 0.036, 0, 0, 0, b), WHITE, { shadow: false }) }
      if (face === 'sad') P.draw('wArc', put(E, 0, 0.12, 0.02, 0, 0, o * -0.4, 0.8, 0.5, 0.8), WHITE, { shadow: false })
    }
    const F = put(M, 0, 0.412, 0.34, -0.3)
    if (face === 'wow' || face === 'cheer') P.draw('wMouth', put(F, 0, 0, 0, 0, 0, 0, face === 'cheer' ? 1.25 : 0.9, face === 'cheer' ? 0.85 : 1, 1), WHITE, { shadow: false })
    else P.draw('wArc', put(F, 0, face === 'sad' ? -0.02 : 0.015, 0.012, 0, 0, face === 'sad' ? 0 : Math.PI, face === 'happy' ? 0.95 : 0.65, 0.8, 1), WHITE, { shadow: false })
    const B = put(M, 0, 0.215, 0.408, -0.2), wide = Math.hypot(B[0], B[1], B[2]) * TAG
    P.draw('wTag', B, WHITE, { glow: 0.4, shadow: false, pic: { name: 'wrapTags', size: wide * 5, at: [(Math.floor(t / 5) + 0.5) / 5, (t % 5 + 0.5) / 5] } })
  }
  /** Who wants whose place: an arrow from everybody who is not at home, a colour for each ring of them. */
  private reveal(c: CanvasRenderingContext2D, w: number, h: number) {
    const { n, tiles } = this.run; c.lineCap = c.lineJoin = 'round'
    loops(tiles).forEach((loop, li) => { loop.forEach((from, i) => {
      const k = this.pi.calm ? 1 : ease(clamp((this.arrows - 0.2 - li * 0.5 - i * 0.16) / 0.35, 0, 1)); if (k <= 0) return
      const a = this.at(Math.floor(from / n), from % n), b = this.at(Math.floor(tiles[from] / n), tiles[from] % n), far = Math.hypot(b[0] - a[0], b[2] - a[2]), side = [-(b[2] - a[2]) / far, (b[0] - a[0]) / far]
      const pts = Array.from({ length: 21 }, (_, j) => { const u = lerp(0.16, 0.86, (j / 20) * k), hump = Math.sin(u * Math.PI); const s = this.lens.see([lerp(a[0], b[0], u) + side[0] * hump * 0.16 * far, (0.5 + hump * 0.35) * this.q, lerp(a[2], b[2], u) + side[1] * hump * 0.16 * far]); return [s.x * w, s.y * h] })
      const [x1, y1] = pts[20], [x0, y0] = pts[17], g = Math.atan2(y1 - y0, x1 - x0), r = 9
      for (const [col, fat] of [['#fffaf0', 8], [LOOPS[li % LOOPS.length], 4.5]] as const) { c.strokeStyle = c.fillStyle = col; c.lineWidth = fat; c.beginPath(); pts.forEach(([x, y], j) => { if (j) c.lineTo(x, y); else c.moveTo(x, y) }); c.stroke(); c.lineWidth = fat - 3; c.beginPath(); c.moveTo(x1 + Math.cos(g) * r, y1 + Math.sin(g) * r); for (const o of [2.3, -2.3]) c.lineTo(x1 + Math.cos(g + o) * r, y1 + Math.sin(g + o) * r); c.closePath(); c.fill(); c.stroke() }
    }) })
  }
}

/** A place on the way round, from a list of [when, where], eased by nothing so a finger feels it evenly. */
const along = (f: number, ks: readonly (readonly [number, number])[]) => { let i = 0; while (i < ks.length - 2 && f > ks[i + 1][0]) i++; const [a, x] = ks[i], [b, y] = ks[i + 1]; return lerp(x, y, clamp((f - a) / (b - a), 0, 1)) }

/** A small sweet factory on the night shift. The only light comes up from the floor, through the table and everybody on it. */
export class JellyShow extends WrapShow {
  readonly pitch = 1.1; readonly yaw = 0; readonly colours = ['#4fb8ff', '#ff5d8f', '#ffc31f', '#45d98a', '#b58aff']; protected readonly body = 'wJelly'; protected readonly skin: Finish = { glass: true, shine: 1 }; protected readonly door = 0.3
  protected piAt: V3 = [0, 0, 0]; private static readonly SHELF = -1.62; private static readonly FLOOR = -2.3
  constructor(run: WrapRun) { super(run); this.piAt = [0, 0, -this.half + JellyShow.SHELF] }
  /** From a belt's middle to its skin. */
  private get thick() { return 0.25 * this.q }
  private get reach() { return this.half + 0.1 * this.q }
  protected must(): V3[] { const x = this.half + 0.66 * this.q, z = this.half + 0.42 * this.q, b = -this.half + JellyShow.SHELF; return [[-x, 0, z], [x, 0, z], [-x, 0, -z], [x, 0, -z], [-0.9, 1.25, b], [0.9, 1.25, b]] }
  protected back(f: number) {
    const { thick: r, reach: e, half, q } = this, g = f > 0.5 ? 1 - f : f, o = f > 0.5 ? -1 : 1, edge = half - 0.5 * q
    // Out to the roller, round it, and along underneath, upside down.
    const a = along(g, [[0, 0], [0.12, 0], [0.32, Math.PI], [0.5, Math.PI]]), x = along(g, [[0, edge], [0.12, e], [0.32, e], [0.5, 0]])
    return { x: o * (x + Math.sin(a) * r), y: -r + Math.cos(a) * r, turn: o * a, size: 1 - 0.14 * Math.sin(Math.min(1, g / 0.2) * Math.PI / 2) }
  }
  protected light(): Mood {
    const d = this.dark ? 0.8 : 1, glow = 1 + (this.since ? 0.25 * Math.min(1, this.since) : 0), s = (x: number, y: number, z: number): V3 => [x * d * glow, y * d * glow, z * d * glow]
    return { sun: s(1.55, 1.3, 0.95), sky: s(0.46, 0.5, 0.46), floor: s(0.85, 0.7, 0.46), top: rgb(this.dark ? '#0c2a22' : '#1c4a3c'), low: rgb(this.dark ? '#123a2e' : '#2a6650'), light: [0.16, -1, 0.3], lamps: [{ at: [0, 3.6, 3.4], colour: [0.5, 0.47, 0.42], reach: 11 }, { at: [0, 1.6, -this.half - 0.4], colour: [0.75, 0.55, 0.3], reach: 4 }] }
  }
  private belt(axis: Axis, index: number): Mat { const m = this.at(index, index); return axis === 'row' ? put(I, 0, 0, m[2]) : put(I, m[0], 0, 0, 0, -Math.PI / 2) }
  protected place(P: Pen) {
    const { run, q, half, thick: r, reach: e, pi: { calm } } = this, { n } = run, F = JellyShow.FLOOR, flat = { glow: 1, shadow: false } as const
    P.draw('wFloor', put(I, 0, F, -0.3), this.dark ? '#d8d0c0' : WHITE, flat)
    // The pipes are brightest while something is moving.
    for (const [x, z, t] of [[-3.1, -this.half - 2.9, 0], [3.1, -this.half - 2.9, Math.PI]] as const) P.draw('wPipe', put(I, x, F + 0.9, z, 0, t), WHITE, { shadow: false })
    const b = -half + JellyShow.SHELF; P.draw(box(3.4, 0.09, 0.62, 0.06), put(I, 0, -0.09, b), '#b9683c', { shine: 0.5, shadow: false }); for (const x of [-2.9, 2.9]) P.draw(box(0.09, 1.1, 0.09, 0.03), put(I, x, -1.2, b), '#8e4a2b', { shadow: false })
    for (const [x, k] of [[-1.65, 0], [1.65, 1]] as const) { const J = put(I, x, 0, b - 0.05, 0, x, 0, 0.78); P.draw(`wSweets${k}`, J, WHITE, { glass: true }); P.draw('wCork', J) }
    P.draw('wPot', put(I, 2.75, 0, b + 0.02, 0, 0, 0, 0.5)); P.draw('wPaddle', put(I, 2.75 + (calm ? 0 : Math.cos(this.t * 1.4) * 0.12), 0.26, b + (calm ? 0 : Math.sin(this.t * 1.4) * 0.12), 0.14, 0, -0.2, 0.62)); P.draw('wPot', put(I, -2.7, 0, b, 0, 0, 0, 0.42), '#ffd6c0')
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const c = half + 0.27 * q; P.draw('can', put(I, x * c, F, z * c, 0, 0, 0, 0.09, -F - 0.05, 0.09), '#c9743f', { shadow: false }); P.draw('ball', put(I, x * c, -0.04, z * c, 0, 0, 0, 0.13), '#ffb64a', { shadow: false, shine: 1 }) }
    for (const axis of ['row', 'col'] as const) for (let i = 0; i < n; i++) for (const o of [-1, 1]) { const mine = this.last.axis === axis && this.last.index === i, k = mine ? this.on : 0; P.draw('wRoller', put(this.belt(axis, i), o * e, -r, 0, 0, 0, -(run.rolled[axis][i] * q) / r, r * 0.97, r * 0.97, 0.74 * q), mix(rgb('#ffe9c6'), rgb('#d6ff6b'), k), { shadow: false, glow: 0.12 + 0.3 * k }) }
    for (let c = 0; c < n * n; c++) { const p = this.at(Math.floor(c / n), c % n), good = run.home(c) && !run.line; P.draw('wRing', put(I, p[0], 0.015, p[2], 0, 0, 0, q), good ? '#c6f24e' : '#fff3d8', { shadow: false, glow: good ? 0.9 : 0.35 }) }
    // The belt of the line that moves: treads that go all the way round, and sink again when it stops.
    if (this.on > 0.02) {
      const B = this.belt(this.last.axis, this.last.index), long = 4 * e + 2 * Math.PI * r, m = Math.round(long / (0.25 * q)), gone = run.rolled[this.last.axis][this.last.index] * q
      for (let i = 0; i < m; i++) {
        let s = ((((i / m) * long + gone) % long) + long) % long, x: number, y: number, a: number
        if (s < 2 * e) { x = -e + s; y = 0; a = 0 } else if ((s -= 2 * e) < Math.PI * r) { a = s / r; x = e + Math.sin(a) * r; y = -r + Math.cos(a) * r } else if ((s -= Math.PI * r) < 2 * e) { x = e - s; y = -2 * r; a = Math.PI } else { a = Math.PI + (s - 2 * e) / r; x = -e + Math.sin(a) * r; y = -r + Math.cos(a) * r }
        P.draw('wTread', put(B, x, y, 0, 0, 0, -a, q, q * this.on, q * 0.9 * this.on), '#a8d63a', { shadow: false, glow: 0.3, glass: true, alpha: y > -0.1 * q ? 0.5 : 0.28 })
      }
    }
  }
  protected override over(P: Pen) {
    const b = -this.half + JellyShow.SHELF; for (const x of [-1.65, 1.65]) P.draw('wJar', put(I, x, 0, b - 0.05, 0, 0, 0, 0.78), '#eafff2', { alpha: 0.2, glass: true, shadow: false })
    P.draw(box(this.half + 0.02, 0.05, this.half + 0.02, 0.05), put(I, 0, -0.06, 0), '#fff6e2', { alpha: 0.1, glass: true, shadow: false })
  }
}

/** Fine sand, drawn once: grains, and nothing that repeats enough to see. */
function grains() {
  if (typeof document === 'undefined') return
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); if (!c) return
  const im = c.createImageData(256, 256); let a = 11; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < im.data.length; i += 4) { const v = 232 + rnd() * 23 - (rnd() > 0.985 ? 46 : 0); im.data[i] = v; im.data[i + 1] = v - 2; im.data[i + 2] = v - 5; im.data[i + 3] = 255 }
  c.putImageData(im, 0, 0); putPicture('sand', cv)
}
const SANDY: Finish = { shine: 0.02, pic: { name: 'sand', size: 2.4, at: [0, 0], top: true } }

/** An oasis at noon. Clay gumdrops sit in glazed dishes, and the sand shows who is walking underneath. */
export class BurrowShow extends WrapShow {
  readonly pitch = 1.1; readonly yaw = -0.3; readonly colours = ['#3f9be0', '#e8527f', '#f2b01e', '#2fb37c', '#9a6fe0']; protected readonly body = 'wClay'; protected readonly skin: Finish = { shine: 0.5 }; protected readonly door = 0.36
  protected piAt: V3 = [0, 0, 0]; private bloom = 0
  constructor(run: WrapRun) { super(run); grains(); this.piAt = [-0.25, 0, -this.half - 1.15] }
  protected must(): V3[] { const h = this.half, d = h + 0.6 * this.q; return [[-d, 0, h], [d, 0, h], [-d, 0, -h], [d, 0, -h], [-h, 0, d], [h, 0, d], [this.piAt[0] - 0.5, 1.35, this.piAt[2]], [this.piAt[0] + 0.5, 1.35, this.piAt[2]]] }
  override update(dt: number) { super.update(dt); this.bloom = this.pi.calm ? +(this.run.end === 'won') : near(this.bloom, +(this.run.end === 'won'), 3, dt) }
  private get hole() { return this.half + 0.36 * this.q }
  protected back(f: number) {
    const g = f > 0.5 ? 1 - f : f, o = f > 0.5 ? -1 : 1, { q } = this; if (g > 0.24) return null
    // A hop into the burrow, head over heels, and the same backwards out of the other one.
    const k = g / 0.24, x = lerp(this.half - 0.5 * q, this.hole, Math.min(1, k * 1.5)), y = k < 0.66 ? Math.sin((k / 0.66) * Math.PI) * 0.42 * q : -((k - 0.66) / 0.34) * 0.75 * q
    return { x: o * x, y, turn: o * k * 0.9, size: 1 - 0.38 * k }
  }
  /** How far along the bump under the sand is, or null when nobody is down there. */
  private get under() {
    const l = this.run.line; if (!l) return null
    for (let i = 0; i < this.run.n; i++) { const { back: f } = seat(i, l.off, this.run.n); if (f > 0.2 && f < 0.8) { const m = this.at(l.index, l.index), x = lerp(this.hole, -this.hole, (f - 0.2) / 0.6), up = clamp(Math.min(f - 0.2, 0.8 - f) / 0.07, 0, 1); return { p: (l.axis === 'row' ? [x, 0, m[2]] : [m[0], 0, x]) as V3, up } } }
    return null
  }
  protected override step(at: number) { return this.pi.calm ? 0 : Math.abs(Math.sin(at * Math.PI)) * 0.13 * this.q }
  protected override lift(p: V3) { const u = this.under; return u ? u.up * 0.26 * Math.exp(-(((p[0] - u.p[0]) ** 2 + (p[2] - u.p[2]) ** 2) / (0.2 * this.q * this.q))) : 0 }
  protected light(): Mood {
    // Noon: high and hard, with the sand throwing light back up. In the dark theme it is the last gold hour.
    return this.dark ? { sun: [1.25, 0.72, 0.36], sky: [0.34, 0.3, 0.4], floor: [0.42, 0.26, 0.2], top: rgb('#5d3a4a'), low: rgb('#b8654a'), light: [-0.95, 0.85, 0.15] }
      : { sun: [1.02, 0.94, 0.8], sky: [0.42, 0.5, 0.58], floor: [0.6, 0.44, 0.3], top: rgb('#7fd6e0'), low: rgb('#ffe3b8'), light: [0.28, 1, -0.16] }
  }
  protected place(P: Pen) {
    const { run, q, half, pi: { calm } } = this, { n } = run, T = calm ? 0 : this.t, u = this.under
    P.draw('wDesert', I, WHITE, SANDY)
    for (let c = 0; c < n * n; c++) { const p = this.at(Math.floor(c / n), c % n), good = run.home(c) && !run.line, up = this.lift(p) * q; P.draw('wDish', put(I, p[0], up * 0.8, p[2], 0, 0, 0, q), good ? WHITE : '#f0e2d2', { shine: 0.6 }); if (good) P.draw('wBloom', put(I, p[0] - 0.36 * q, 0.03, p[2] - 0.36 * q, 0.2, c, 0, q * 0.9), this.colours[Math.floor(c / n)]) }
    for (const axis of ['row', 'col'] as const) for (let i = 0; i < n; i++) for (const o of [-1, 1]) { const m = this.at(i, i), d = o * this.hole; P.draw('wHole', put(I, axis === 'row' ? d : m[0], 0, axis === 'row' ? m[2] : d, 0, i * 2, 0, q * 1.05), WHITE, SANDY) }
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
export const WORLDS = { jelly: JellyShow, burrow: BurrowShow } as const
export type World = keyof typeof WORLDS
