import { far, isFree, NORMAL, roll, STEP, top, type Dir, type Mat as Turn } from '../lib/roll'
import { FRAME, on, spots } from './rollArt'
import { aim, cellOn, hinge, PITCH, spotOn, type Rect } from './rollPlace'
import type { RollShow } from './rollShow'
import { RollPi } from './rollPi'
import { clamp, lerp } from './show/clock'
import type { Vec } from './show/camera'
import { box, copyTo, I, Lens, mix, move, mul, put, rgb, size, type Finish, type Mat, type Mood, type Painter, type V3 } from './show/solid3d'
import type { Pen } from './buddies/body'
import { castPainter } from './buddies/painter'
import type { BuddyShow } from './buddies/useBuddies'

/**
 * Roll in 3D: a stuffed felt die in an open sewing basket, pushed by Pi
 * (models: src/lab/blender/rolls.py). RollShow still runs everything: the
 * rules, the timings and what is told. This only paints what it says, so the
 * two can never disagree about the die.
 *
 * The mirror in the lid is a real second picture of the die, and of Pi, from behind.
 */
const W = '#ffffff', slab = (x: number, y: number, z: number, r = 0.04) => box(x, y, z, r)
/** The rules have z up and y towards you; the picture has y up and z towards you. */
const AX = [0, 2, 1] as const
export const solidTurn = (M: Turn): Mat => { const m = new Float32Array(16); m[15] = 1; for (const r of [0, 1, 2]) for (const c of [0, 1, 2]) m[c * 4 + r] = M[AX[r]][AX[c]]; return m }
const FACES = [1, 2, 3, 4, 5, 6] as const
/** The felt the die is sewn from, the two felts of the floor, and the threads. */
const FELT = ['#e2553d', '#8a63c9', '#2f9fae', '#d8405a', '#3f9d5a', '#e0659c'], MOSS = rgb('#8fa35c'), OAT = rgb('#ecdcb6'), THREADS = ['#3f8f9e', '#e58a4e', '#b34d63', '#6f7f3b']
/** Where the sun is. The bars of the window are never seen, only the shadow they throw across the basket. */
const SUN: V3 = [0.86, 0.95, 0.2]
/** How much the die gives when it lands. */
const GIVE = 1.7
/** Where Pi may stand here: the basket's sides are low, its reels tall, and there is room in front of the lid. Big words go under the die, so they never cover Pi's dance on top of it. */
const STANDS = { side: 0.16, near: 0.16, block: 0.53, back: -0.4, reach: 0.77, word: [1.15, 0.1] }

export class RollBasket implements BuddyShow {
  dark = false
  readonly who: RollPi
  private e!: RollShow; private readonly lens = new Lens(); private readonly behind = new Lens()
  private w = 1; private h = 1; private night = -1; private since = 0; private wool = 0
  /** Called after every picture, so what the page lays over it can keep up. */
  onFrame: (() => void) | null = null
  constructor(e: RollShow) { this.who = new RollPi(e); this.take(e) }
  get pi() { return this.who.body }

  /** Shows this game from now on, wherever it has got to. */
  take(e: RollShow) {
    if (this.e === e) return
    if (this.e) this.e.hear = null
    this.e = e; e.stands = STANDS; e.pastimes = ['wool', 'knit', 'wave', 'wool', 'knit']; e.hear = k => { this.who.hear(k); this.since = 0 }; this.since = 0; this.who.take(e)
  }
  get resting() { return this.pi.calm && this.since > 0.8 && this.e.resting }
  get quiet() { const { e } = this; return !e.busy && !e.want && !e.fid && e.state === 'play' && this.since > 2.5 && this.who.still }
  doze(asleep: boolean) { this.who.asleep = asleep; this.since = 0 }
  /** Pi says something, or has finished. */
  say(feel: RollPi['says']) { this.who.says = feel; this.since = 0 }

  update(dt: number) {
    const { e } = this, calm = this.pi.calm, sky = +this.dark; this.since += dt
    if (!!e.o.calm !== calm || !!e.o.dark !== this.dark) { e.setLook(this.dark, calm); this.since = 0 }
    if (this.night < 0) this.night = sky; else if (Math.abs(this.night - sky) > 0.002) { this.since = 0; this.night = lerp(this.night, sky, calm ? 1 : 1 - Math.exp(-4 * dt)) }
    e.update(dt); if (e.want) this.since = 0
    this.who.update(dt)
    // The balls of wool roll a little whenever something heavy lands.
    this.wool += dt * e.clock.shake * 3
  }

  // ---------- where things are ----------
  /** A spot on the board, in the rules' own squares. */
  private spot(x: number, y: number, z = 0, yaw = 0, s = 1) { return put(I, x - this.e.n / 2, z, y - this.e.n / 2, 0, yaw, 0, s) }
  private dieAt(b: { at: Vec; floor: number; M: Turn }): Mat {
    const { n } = this.e, s = clamp(this.e.sq * GIVE, -0.4, 0.25), a = 1 - s * 0.45, f = b.floor
    return mul(mul(move(b.at[0] - n / 2, f, b.at[1] - n / 2), size(a, 1 + s, a)), mul(move(0, b.at[2] - f, 0), solidTurn(b.M)))
  }
  private lid(): Mat { const q = this.e.clock.shake ** 2; return put(I, 0, -0.06, hinge(this.e.n), -0.2 + Math.sin(this.e.clock.t * 46) * q * 0.05, 0, 0) }
  /** The mirror's middle on the lid, and how big its glass is. */
  private hoop() { const { e } = this, k = e.n / 4; return { x: e.glass - e.n / 2, y: 0.98 * k, r: 0.6 * k } }
  private tagX() { const q = this.hoop(), h = this.e.n / 2; return clamp(q.x + (this.e.at.x + 0.5 > h ? -1 : 1) * q.r * 1.86, -h + 0.1, h - 0.1) }
  private frame(w: number, h: number, shake = 0) { this.w = w; this.h = h; const T = this.e.clock.t * 60; aim(this.lens, this.e.n, w / h, [Math.sin(T * 1.7) * shake * 0.14, Math.cos(T * 2.3) * shake * 0.14]) }
  private px(p: V3) { const s = this.lens.see(p); return { x: s.x * this.w, y: s.y * this.h } }
  /** The show's flat camera, answered by this one, so its words, rings and bits land in the right places. */
  private readonly cam = { cos: Math.sin(PITCH), p: (x: number, y: number, z = 0) => { const s = spotOn(this.lens, this.e.n, x, y, z); return { x: s.x * this.w, y: s.y * this.h, f: s.s * this.h } } }
  /** Which way a tap at a point of the canvas would roll. */
  dirAt(px: number, py: number): Dir | null { return this.e.dirTo(cellOn(this.lens, this.e.n, px / this.w, py / this.h)) }
  /** Where Pi's head and feet are on the canvas, and what a speech bubble should keep clear of: the die, the gold square, the mirror and its tag. */
  bubble(): { head: { x: number; y: number }; feet: number; keep: Rect[] } {
    const { e } = this, { n } = e, g = e.o.board.goal, L = this.lid(), q = this.hoop(), b = e.body()
    const round = (ps: V3[]): Rect => { const s = ps.map(p => this.px(p)), x = s.map(p => p.x), y = s.map(p => p.y); return { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) } }
    const cube = (x: number, y: number, z0: number, z1: number, r: number) => round([-r, r].flatMap(i => [-r, r].flatMap(j => [z0, z1].map((z): V3 => [x - n / 2 + i, z, y - n / 2 + j])))), onLid = (x: number, y: number, r: number) => round([-r, r].flatMap(i => [-r, r].map((j): V3 => { const m = put(L, x + i, y + j, 0.24); return [m[12], m[13], m[14]] })))
    return { head: this.px(this.who.head), feet: this.px(this.who.feet).y + 4, keep: [cube(b.at[0], b.at[1], b.at[2] - 0.43, b.at[2] + 0.43, 0.43), cube(g.x + 0.5, g.y + 0.5, 0, 0, 0.5), onLid(q.x, q.y, q.r), onLid(this.tagX(), q.y, q.r * 0.45)] }
  }

  // ---------- the picture ----------
  private tint(a: string, b: string) { return mix(rgb(a), rgb(b), Math.max(0, this.night)) }
  private light(): Mood {
    const k = Math.max(0, this.night), { n } = this.e, l = (a: V3, b: V3) => a.map((v, i) => lerp(v, b[i], k)) as unknown as V3, low = this.tint('#e9dcc6', '#6a5a55')
    return { sun: l([1.15, 0.98, 0.68], [0.5, 0.62, 0.95]), sky: l([0.5, 0.52, 0.6], [0.5, 0.42, 0.46]), floor: l([0.5, 0.42, 0.34], [0.42, 0.32, 0.3]), top: low, low: this.tint('#e9dcc6', '#7d6a5e'), light: SUN, lamps: k > 0.01 ? [{ at: [-n * 0.5, 2.6, n * 0.3], colour: [0.9 * k, 0.55 * k, 0.26 * k], reach: n * 1.7 }] : [] }
  }
  /** The faces of a die turned by M that can be seen from the camera. */
  private facing(M: Turn, at: V3) { const e = this.lens.eye; return FACES.filter(q => { const k = on(M, NORMAL[q]); return k[0] * (e[0] - at[0]) + k[2] * (e[1] - at[1]) + k[1] * (e[2] - at[2]) > 0.43 }) }
  /** The pips of one number lying on the floor, as the goal's die would show them from above. */
  private flatPips(P: Pen, num: number, x: number, y: number, z: number, gap: number, r: number, col: V3 | string, f?: Finish, R?: Turn) {
    const [a, b] = FRAME[num], u = R ? on(R, a) : [1, 0, 0], v = R ? on(R, b) : [0, 1, 0]
    for (const [i, j] of spots(num)) P.draw('rdDot', this.spot(x + (u[0] * i + v[0] * j) * gap, y + (u[1] * i + v[1] * j) * gap, z, 0, r), col, { shadow: false, ...f })
  }
  /** The see-through die where a press would take it. */
  private ghost(P: Pen) {
    const { e } = this, to = e.want && !e.busy && roll(e.o.board, e.pos, e.want)
    if (!to) return
    const at: V3 = [to.x + 0.5 - e.n / 2, 0.43, to.y + 0.5 - e.n / 2], m = mul(move(...at), solidTurn(to.R))
    P.draw('aDie', m, FELT[e.o.skin % FELT.length], { alpha: 0.42, shadow: false, glow: 0.2 }); for (const q of this.facing(to.R, at)) P.draw(`aPip${q}`, m, W, { shadow: false, glow: 0.5 })
  }
  /** The hints, laid on the floor, and the squares you can roll to. */
  private marks(P: Pen) {
    const { e } = this, { aids } = e, z = 0.006, help = '#1f7a5c', flat: Finish = { shadow: false, glow: 0.35 }
    if (e.state !== 'play' || e.busy) return
    const { board: b } = e.o, { x, y } = e.pos
    for (const d of ['N', 'E', 'S', 'W'] as Dir[]) { const [a, c] = STEP[d], X = x + a, Y = y + c; if (isFree(b, X, Y) && !(X === b.goal.x && Y === b.goal.y)) P.draw('rdFrame', this.spot(X + 0.5, Y + 0.5, z, 0, 0.86), W, flat) }
    for (const f of aids?.from ?? []) { P.draw('rdFrame', this.spot(f.x + 0.5, f.y + 0.5, z + 0.004), help, flat); if (!aids?.dir || f.x !== x || f.y !== y) this.flatPips(P, f.top, f.x + 0.5, f.y + 0.5, z, 0.2, 0.07, help, { glow: 0.35 }) }
    const d = aids?.dir; if (d) { const [a, c] = STEP[d], beat = e.o.calm ? 0 : Math.sin(e.clock.t * 5) * 0.05; P.draw('rdArrow', this.spot(x + 0.5 + a * (1 + beat), y + 0.5 + c * (1 + beat), z + 0.02, Math.atan2(-c, a)), help, flat) }
  }
  private die(P: Pen, m: Mat) {
    P.draw('aDie', m, FELT[this.e.o.skin % FELT.length], { pic: { name: 'rollFelt', size: 0.9, at: [0.1, 0.2] }, shine: 0.5 }); P.draw('aCord', m, W); for (const q of FACES) P.draw(`aPip${q}`, m, '#fff6e4', { glow: 0.12 })
  }
  private scene(P: Pen) {
    const { e } = this, { n, tiles } = e, { board, skin } = e.o, h = n / 2, g = board.goal, calm = !!e.o.calm, t = e.clock.t, felt: Finish = { pic: { name: 'rollFelt', size: 1.3, at: [0, 0] } }
    // The window seat it stands on, and the window.
    P.draw(slab(9, 0.3, 9), move(0, -1.2, 0), this.tint('#e6cfae', '#a88f7c'), { pic: { name: 'rollFelt', size: 3, at: [0.3, 0.1], top: true }, shine: 0 })
    const l = Math.hypot(...SUN), u = SUN.map(v => (v / l) * 5.4) as unknown as V3, pane = put(I, u[0] - 0.3, u[1], u[2] - 0.3, 0.2, 1.34, 0), hide: Finish = { alpha: 0 }
    for (const x of [-3.1, -1.05, 1.05, 3.1]) P.draw(slab(0.1, 5, 0.08), mul(pane, move(x, 0, 0)), W, hide); for (const y of [-2.9, -0.7, 1.5]) P.draw(slab(6, 0.1, 0.08), mul(pane, move(0, y, 0)), W, hide)
    // The basket.
    P.draw(slab(h + 0.24, 0.3, h + 0.5), move(0, -0.46, -0.3), '#6f5136', { shine: 0 }); P.draw(`aRim${n}`, I, W); P.draw(`aWick${n}`, I, W)
    P.draw(slab(h + 0.16, 0.06, 0.42), move(0, -0.07, -h - 0.41), '#d9a441', { ...felt, shine: 0 })
    const L = this.lid(), q = this.hoop(), swing = calm ? 0 : Math.sin(t * 9) * clamp(Math.abs(e.beside() - e.glass), 0, 0.12)
    P.draw(`aLid${n}`, L, '#e3ae45', { ...felt, shine: 0.4 }); P.draw(`aEdge${n}`, L, W)
    P.draw('can', put(L, -h * 0.97, q.y + q.r * 1.34, 0.19, 0, 0, -Math.PI / 2, 0.035, n * 0.97, 0.035), '#8a5230'); P.draw('aHoop', put(L, q.x, q.y, 0.22, 0, 0, swing, q.r), W)
    P.draw(slab(1, 1, 0.01, 0.01), put(L, q.x, q.y, 0.2, 0, 0, 0, q.r * 0.7), '#dfeef0', { glow: 0.5, shadow: false })
    // The tag beside it: the number the mirror has to show. It turns green when it does.
    const want = far(g.R), hit = far(e.pos.R) === want, tag = put(L, this.tagX(), q.y - q.r * 0.1, 0.24, 0, 0, 0.06 + swing * 0.6, q.r * 0.82)
    P.draw('aTag', tag, hit ? '#4fc192' : '#ffc648', { ...felt, glow: 0.12 }); for (const [a, b] of spots(want)) P.draw('rdDot', put(tag, a * 0.27, -b * 0.27, 0.1, Math.PI / 2, 0, 0, 0.1), '#4a2b16', { shadow: false })
    // The floor: felt patches sewn on by hand.
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), c = tiles[i], z = c.z + c.h * 0.4
      if (c.z < -0.9 || (x === g.x && y === g.y)) continue
      const odd = (x + y) % 2, base = odd ? MOSS : OAT, tint = c.flip > 0.01 ? mix(base, odd ? rgb('#4c6a3a') : rgb('#fffaf0'), c.flip) : base
      P.draw('aTile', this.spot(x + 0.5, y + 0.5, z), tint, { pic: { name: 'rollFelt', size: 1.1, at: [x * 0.37, y * 0.61], top: true }, shadow: false }); P.draw('aStitch', this.spot(x + 0.5, y + 0.5, z), odd ? '#f4ecd2' : '#b98d54', { shadow: false })
    }
    // The nest it has to end up in. It warms as more of the goal matches.
    { const c = tiles[g.y * n + g.x], z = c.z + c.h * 0.4, beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3.4), lit = clamp(e.glow, 0, 1) * (0.22 + beat * 0.2); if (c.z > -0.9) { const m = this.spot(g.x + 0.5, g.y + 0.5, z); P.draw('aNest', m, W, { glow: lit }); P.draw('aPad', m, mix(rgb('#f2b632'), rgb('#ffe79a'), lit), { glow: lit, shadow: false }); this.flatPips(P, top(g.R), g.x + 0.5, g.y + 0.5, z - 0.08, 0.215, 0.085, '#5c3a00', undefined, g.R) } }
    this.marks(P)
    board.walls.forEach((w, k) => { const b = e.blocks[w], c = tiles[w], z = b.z + c.z + c.h * 0.4; if (b.z > 4 || c.z < -0.9) return; const m = mul(this.spot((w % n) + 0.5 + b.x, Math.floor(w / n) + 0.5, z, k * 0.7), put(I, 0, 0, 0, 0, 0, -b.x * 0.7)); P.draw('aReel', m, W); P.draw('aThread', m, THREADS[(k + skin) % THREADS.length], { shine: 0.6 }) })
    // Wool left lying about.
    for (const [x, z, r, c, a] of [[-h - 0.95, h * 0.55, 0.6, '#d8405a', 0.4], [h + 0.95, h * 0.9, 0.52, '#3f8f9e', 1.9], [h + 1.1, -h * 0.4, 0.44, '#f0c04c', 2.6]] as const) { const o = Math.sin(this.wool * 2 + a) * 0.07; P.draw('aWool', put(I, x + o, r - 0.9, z, a, a * 2, -o / r, r), c) }
    if (!e.hide) this.die(P, this.dieAt(e.body())); this.ghost(P); this.who.draw(P)
    if (e.state === 'home' && e.glow > 0.9 && !calm) for (let i = 0; i < 8; i++) { const a = i * 0.785 + t * 0.8, k = 0.5 + 0.5 * Math.sin(t * 5 + i * 2); P.draw('glint', put(I, g.x + 0.5 - h + Math.cos(a) * 0.7, 0.3 + k * 0.5, g.y + 0.5 - h + Math.sin(a) * 0.7, 0, 0, a, 0.16 * k), '#fff3b8', { glow: 1, shadow: false }) }
  }

  /** What the mirror sees: the die from the other side, painted small by the same painter and laid in the hoop the wrong way round. */
  private mirror(P: Pen & { flush: Painter['flush']; cv: HTMLCanvasElement }, c: CanvasRenderingContext2D, w: number) {
    const { e } = this, { n } = e, q = this.hoop(), L = this.lid(), rim: { x: number; y: number }[] = []
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, m = put(L, q.x + Math.cos(a) * q.r * 0.99, q.y + Math.sin(a) * q.r * 0.99, 0.24); rim.push(this.px([m[12], m[13], m[14]])) }
    const x0 = Math.min(...rim.map(p => p.x)), x1 = Math.max(...rim.map(p => p.x)), y0 = Math.min(...rim.map(p => p.y)), y1 = Math.max(...rim.map(p => p.y)), S = Math.max(8, Math.round((x1 - x0) * (c.canvas.width / w))), b = e.body()
    const at: V3 = [b.at[0] - n / 2, lerp(0.47, b.at[2], 0.5), b.at[1] - n / 2], path = () => { c.beginPath(); rim.forEach((p, i) => { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) }); c.closePath() }
    this.behind.look(at, Math.PI, 0.16, 4.2, 0.345, 1)
    P.draw(slab(6, 0.05, 3.4), move(at[0], -0.05, at[2] + 1), mix(MOSS, OAT, 0.55), { shine: 0 }); P.draw(slab(6, 1.1, 0.2), move(at[0], 0.4, at[2] + 3.4), '#dca25c', { shine: 0 })
    if (!e.hide && b.at[2] < 1.9) { this.die(P, this.dieAt(b)); if (this.inMirror()) this.who.draw(P) }
    P.flush(this.behind, S, S, { ...this.light(), light: [0.5, 1, -0.9], top: rgb('#e8f4f3'), low: rgb('#f4ead2') })
    c.save(); path(); c.clip(); c.save(); c.translate((x0 + x1) / 2, 0); c.scale(-1, 1); c.drawImage(P.cv, 0, P.cv.height - S, S, S, -(x1 - x0) / 2, y0, x1 - x0, y1 - y0); c.restore()
    c.strokeStyle = '#ffffff66'; const r = (x1 - x0) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2
    for (const [k, o] of [[0.14, -0.62], [0.05, -0.36]]) { c.lineWidth = r * k; c.beginPath(); c.moveTo(mx + r * (o - 0.3), my + r * 0.5); c.lineTo(mx + r * (o + 0.3), my - r); c.stroke() }
    c.restore()
  }
  /** Pi shows in the mirror too, unless it stands on the far side of the die, where it would be in front of the number. */
  private inMirror() { const { e } = this; return e.pal.y > e.body().at[1] - 0.3 }

  /** Everything the next picture draws, for a test. */
  solids(P: Pen) { this.scene(P) }
  draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const { e } = this, C = c.canvas; this.frame(w, h, e.clock.shake ** 2); this.scene(P); P.flush(this.lens, C.width, C.height, this.light()); copyTo(c, P as unknown as Painter, C.width, C.height, w, h)
    c.save(); c.lineCap = c.lineJoin = 'round'; this.mirror(P as never, c, w); e.bits.draw(c, this.cam as never); e.bits.drawWords(c, this.cam as never, w, h); c.restore(); this.onFrame?.()
  }
}
