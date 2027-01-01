import { far, isFree, NORMAL, roll, STEP, top, type Dir, type Mat as Turn } from '../../lib/roll'
import type { Mood as Face } from '../../components/chaserArt'
import { FRAME, on, spots } from '../../components/rollArt'
import { RollShow, type Options } from '../../components/rollShow'
import { clamp, lerp } from '../../components/show/clock'
import { box, copyTo, I, Lens, mix, move, mul, put, rgb, size, type Finish, type Mat, type Mood, type Painter, type V3 } from '../../components/show/solid3d'
import { PiBody, type Feel, type Pen } from '../../components/buddies/body'
import { castPainter, loadModels, loadPicture } from '../../components/buddies/painter'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import basketBin from './rollBasket.bin?url'
import lampBin from './rollLamp.bin?url'
import feltUrl from './roll-felt.webp?url'
import plasterUrl from './roll-plaster.webp?url'

/**
 * Roll in two places made in Blender (rolls.py). Everything that happens comes
 * from the real show (rollShow.ts): this only paints it in 3D, with Pi where
 * the sweet was. Each place has its own answer to the one thing nobody can
 * see, the number that faces away: a mirror in the lid, and light on a wall.
 */
const W = '#ffffff', boxy = (x: number, y: number, z: number, r = 0.04) => box(x, y, z, r)
type Put = (x: number, y: number, z?: number, yaw?: number, s?: number) => Mat
/** Which feeling stands for each of the sweet's. */
const FEEL: Record<Face, Feel> = { ok: 'wait', happy: 'happy', brave: 'push', terror: 'shock', scared: 'oops', squished: 'dizzy', cross: 'fume', sleep: 'sleep' } as Record<Face, Feel>
/** How big Pi is, next to a square. */
const PI = 0.37
/** The rules have z up and y towards you; the picture has y up and z towards you. */
const AX = [0, 2, 1] as const
const solidTurn = (M: Turn): Mat => { const m = new Float32Array(16); m[15] = 1; for (const r of [0, 1, 2]) for (const c of [0, 1, 2]) m[c * 4 + r] = M[AX[r]][AX[c]]; return m }
const FACES = [1, 2, 3, 4, 5, 6] as const

export abstract class RollSolid extends RollShow implements BuddyShow {
  readonly pi = new PiBody()
  protected readonly lens = new Lens()
  private w = 1; private h = 1; private asleep = false
  private seen = { key: '', at: [0, 0, 0] as V3, far: 10 }
  /** Where the camera stands: how far round and how high, in radians. */
  protected abstract readonly round: number; protected abstract readonly pitch: number
  /** Everything that has to stay in the picture. */
  protected abstract must(): V3[]
  protected abstract scene(P: Pen): void
  protected abstract light(): Mood
  /** Whatever is drawn flat on top. */
  protected over(_c: CanvasRenderingContext2D, _w: number, _h: number) { /* nothing */ }
  protected constructor(o: Options) { super(o); this.pi.led = true; this.pi.room = 0; this.pi.hat = 0 }

  get dark() { return !!this.o.dark } set dark(v: boolean) { if (v !== !!this.o.dark) this.setLook(v, !!this.o.calm) }
  override get resting() { return !!this.o.calm && super.resting }
  doze(a: boolean) { this.asleep = a; this.awake = 1 }

  // ---------- time ----------
  override update(dt: number) {
    super.update(dt)
    const { pi, pal: p, at, n } = this, push = p.key.startsWith('push') && this.deg > 0.5, f = this.fid?.k, party = this.state === 'home' || (this.state === 'cant' && this.mood === 'happy')
    const want: Feel = this.asleep ? 'sleep' : party ? (this.state === 'home' && p.key === 'top' ? 'party' : 'happy') : this.mood ? FEEL[this.mood] : push || f === 'nudge' ? 'push' : f === 'yawn' ? 'sleep' : f === 'hop' ? 'giggle' : this.state === 'play' && this.warm === 2 ? 'aha' : 'wait'
    if (want !== pi.feel) pi.set(want)
    // It faces what it pushes; the rest of the time it faces you, turned a little towards the die.
    const [ux, uy] = STEP[this.d], side = Math.sign(at.x + 0.5 - p.x)
    pi.yaw = push ? Math.atan2(ux, uy) : f === 'nudge' ? side * 1.3 : p.key === 'top' || party ? 0 : side * 0.45 - this.round
    const g = this.o.board.goal, lx = clamp(g.x + 0.5 - p.x, -1, 1); pi.look = f === 'glance' ? [this.fid!.x, 0.2] : [lx * 0.8, g.y + 0.5 > p.y ? -0.5 : 0.2]
    pi.home = [(p.x - n / 2) / PI, (p.z + (p.key === 'top' ? this.z : 0) + this.jump) / PI + 1.1, (p.y - n / 2) / PI]
    pi.calm = !!this.o.calm; pi.update(dt)
  }

  // ---------- where things are ----------
  /** A spot on the board, in the rules' own squares. */
  protected readonly spot: Put = (x, y, z = 0, yaw = 0, s = 1) => put(I, x - this.n / 2, z, y - this.n / 2, 0, yaw, 0, s)
  /** How much the die gives when it lands. */
  protected readonly give: number = 1
  protected dieAt(b = this.body()): Mat {
    const s = clamp(this.sq * this.give, -0.4, 0.25), a = 1 - s * 0.45, f = b.floor
    return mul(mul(move(b.at[0] - this.n / 2, f, b.at[1] - this.n / 2), size(a, 1 + s, a)), mul(move(0, b.at[2] - f, 0), solidTurn(b.M)))
  }
  /** The faces of a die turned by M that can be seen from the camera. */
  private facing(M: Turn, at: V3) { const e = this.lens.eye; return FACES.filter(q => { const k = on(M, NORMAL[q]); return k[0] * (e[0] - at[0]) + k[2] * (e[1] - at[1]) + k[1] * (e[2] - at[2]) > 0.43 }) }
  /** The pips of one number lying on the floor, as the goal's die would show them from above. */
  protected flatPips(P: Pen, num: number, x: number, y: number, z: number, gap: number, r: number, col: V3 | string, f?: Finish, R?: Turn) {
    const [a, b] = FRAME[num], u = R ? on(R, a) : [1, 0, 0], v = R ? on(R, b) : [0, 1, 0]
    for (const [i, j] of spots(num)) P.draw('rdDot', this.spot(x + (u[0] * i + v[0] * j) * gap, y + (u[1] * i + v[1] * j) * gap, z, 0, r), col, { shadow: false, ...f })
  }
  /** The see-through die where a press would take it. */
  protected ghosted(P: Pen, body: string, pips: string, tint: V3 | string, dots: string, glow = 0.2) {
    const to = this.want && !this.busy && roll(this.o.board, this.pos, this.want)
    if (!to) return
    const at: V3 = [to.x + 0.5 - this.n / 2, 0.43, to.y + 0.5 - this.n / 2], m = mul(move(...at), solidTurn(to.R))
    P.draw(body, m, tint, { alpha: 0.42, shadow: false, glow }); for (const q of this.facing(to.R, at)) P.draw(`${pips}${q}`, m, dots, { shadow: false, glow: 0.5 })
  }
  /** The hints, laid on the floor, and the squares you can roll to. */
  protected marks(P: Pen, z: number, open: V3 | string, help: string, glow: number) {
    if (this.state !== 'play' || this.busy) return
    const { board: b } = this.o, { x, y } = this.pos, flat: Finish = { shadow: false, glow }
    for (const d of ['N', 'E', 'S', 'W'] as Dir[]) { const [a, c] = STEP[d], X = x + a, Y = y + c; if (isFree(b, X, Y) && !(X === b.goal.x && Y === b.goal.y)) P.draw('rdFrame', this.spot(X + 0.5, Y + 0.5, z, 0, 0.86), open, flat) }
    for (const f of this.aids?.from ?? []) { P.draw('rdFrame', this.spot(f.x + 0.5, f.y + 0.5, z + 0.004), help, flat); if (!this.aids?.dir || f.x !== x || f.y !== y) this.flatPips(P, f.top, f.x + 0.5, f.y + 0.5, z, 0.2, 0.07, help, { glow }) }
    const d = this.aids?.dir; if (d) { const [a, c] = STEP[d], beat = this.o.calm ? 0 : Math.sin(this.clock.t * 5) * 0.05; P.draw('rdArrow', this.spot(x + 0.5 + a * (1 + beat), y + 0.5 + c * (1 + beat), z + 0.02, Math.atan2(-c, a)), help, flat) }
  }
  protected drawPi(P: Pen) { this.pi.draw(P, put(I, 0, 0, 0, 0, 0, 0, PI)) }

  // ---------- the camera ----------
  /** Stands as close as shows everything that matters, whatever the shape of the picture. */
  override frame(w: number, h: number) {
    this.w = w; this.h = h
    const key = `${(w / h).toFixed(3)}`, v = this.seen
    if (v.key !== key) {
      const must = this.must(), l = this.lens, at: [number, number, number] = [0, 0.3, 0]; let d = 12
      for (let i = 0; i < 60; i++) {
        l.look(at, this.round, this.pitch, d, 0.5, w / h); const q = must.map(p => l.see(p)), xs = q.map(p => p.x), ys = q.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = l.see(at).s
        at[0] += ((((x0 + x1) / 2 - 0.5) * w) / h / s) * 0.6 * Math.cos(this.round); at[2] += (((y0 + y1) / 2 - 0.5) / s / Math.sin(this.pitch)) * 0.6; d *= lerp(1, Math.max(x1 - x0, y1 - y0) / 0.985, 0.6)
      }
      v.key = key; v.at = at; v.far = d
    }
    const q = this.clock.shake ** 2, T = this.clock.t * 60
    this.lens.look([v.at[0] + Math.sin(T * 1.7) * q * 0.14, v.at[1] + Math.cos(T * 2.3) * q * 0.14, v.at[2]], this.round, this.pitch, v.far, 0.5, w / h)
  }
  /** Where a spot is on the canvas, for the words and bits that are drawn flat. */
  protected eye() { const l = this.lens, { w, h, n } = this; return { cos: Math.sin(this.pitch), p: (x: number, y: number, z = 0) => { const s = l.see([x - n / 2, z, y - n / 2]); return { x: s.x * w, y: s.y * h, f: s.s * h } } } }
  override cellAt(px: number, py: number) {
    const e = this.lens.eye, q = this.lens.under(px / this.w, py / this.h, [0, 0, 0]), k = e[1] / (e[1] - q[1] || 1e-6), x = Math.floor(e[0] + (q[0] - e[0]) * k + this.n / 2), y = Math.floor(e[2] + (q[2] - e[2]) * k + this.n / 2)
    return k <= 0 || x < 0 || y < 0 || x >= this.n || y >= this.n ? -1 : y * this.n + x
  }
  /** Everything the next frame would draw, for a test. */
  solids(P: Pen) { this.scene(P) }
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    this.frame(w, h); this.scene(P); P.flush(this.lens, c.canvas.width, c.canvas.height, this.light()); copyTo(c, P as unknown as Painter, c.canvas.width, c.canvas.height, w, h)
    c.save(); c.lineCap = c.lineJoin = 'round'; this.over(c, w, h); const e = this.eye(); this.bits.draw(c, e); this.bits.drawWords(c, e as never, w, h); c.restore()
  }
}

// ---------- the workbasket ----------

/** The felt the die is sewn from, and the two felts of the floor. */
const FELT = ['#e2553d', '#8a63c9', '#2f9fae', '#d8405a', '#3f9d5a', '#e0659c'], MOSS = rgb('#8fa35c'), OAT = rgb('#ecdcb6'), THREADS = ['#3f8f9e', '#e58a4e', '#b34d63', '#6f7f3b']
/** The window: its bars are never seen, only the shadow they throw across the basket. */
const SUN: V3 = [0.86, 0.95, 0.2]

export class BasketShow extends RollSolid {
  protected readonly round = -0.16; protected readonly pitch = 0.9; protected override readonly give = 1.7
  constructor(o: Options) { super(o) }
  protected override get stands() { return { side: 0.16, near: 0.16, block: 0.53, back: -0.42, reach: 0.72 } }
  private get hinge() { return -this.n / 2 - 0.62 }
  private get rise() { return 0.42 * this.n + 0.28 }
  protected must(): V3[] { const h = this.n / 2, b = this.hinge - 0.3, t = this.rise * 0.98; return [[-h - 0.3, 0, h + 0.3], [h + 0.3, 0, h + 0.3], [-h - 0.4, 0, -h], [h + 0.4, 0, -h], [-h * 0.9, t, b], [h * 0.9, t, b]] }
  protected light(): Mood {
    return this.dark ? { sun: [0.5, 0.62, 0.95], sky: [0.5, 0.42, 0.46], floor: [0.42, 0.32, 0.3], top: rgb('#6a5a55'), low: rgb('#7d6a5e'), light: SUN, lamps: [{ at: [-this.n * 0.5, 2.6, this.n * 0.3], colour: [0.9, 0.55, 0.26], reach: this.n * 1.7 }] }
      : { sun: [1.15, 0.98, 0.68], sky: [0.5, 0.52, 0.6], floor: [0.5, 0.42, 0.34], top: rgb('#e9dcc6'), low: rgb('#e9dcc6'), light: SUN }
  }
  private lid(): Mat { return put(I, 0, -0.06, this.hinge, -0.2, 0, 0) }
  /** The mirror's middle on the lid, and how big its glass is. */
  private hoop() { const k = this.n / 4; return { x: this.glass - this.n / 2, y: 0.98 * k, r: 0.6 * k } }

  protected die(P: Pen, m: Mat) {
    const felt: Finish = { pic: { name: 'rollFelt', size: 0.9, at: [0.1, 0.2] }, shine: 0.5 }
    P.draw('aDie', m, FELT[this.o.skin % FELT.length], felt); P.draw('aCord', m, W); for (const q of FACES) P.draw(`aPip${q}`, m, '#fff6e4', { glow: 0.12 })
  }
  protected scene(P: Pen) {
    const { n, spot, state } = this, { board, skin } = this.o, h = n / 2, g = board.goal, felt: Finish = { pic: { name: 'rollFelt', size: 1.3, at: [0, 0] } }
    // The window seat it stands on, and the window.
    P.draw(boxy(9, 0.3, 9), move(0, -1.2, 0), this.dark ? '#a88f7c' : '#e6cfae', { pic: { name: 'rollFelt', size: 3, at: [0.3, 0.1], top: true }, shine: 0 })
    const l = Math.hypot(...SUN), u = SUN.map(v => (v / l) * 5.4) as unknown as V3, pane = put(I, u[0] - 0.3, u[1], u[2] - 0.3, 0.2, 1.34, 0), hide: Finish = { alpha: 0 }
    for (const x of [-3.1, -1.05, 1.05, 3.1]) P.draw(boxy(0.1, 5, 0.08), mul(pane, move(x, 0, 0)), W, hide); for (const y of [-2.9, -0.7, 1.5]) P.draw(boxy(6, 0.1, 0.08), mul(pane, move(0, y, 0)), W, hide)
    // The basket.
    P.draw(boxy(h + 0.24, 0.3, h + 0.5), move(0, -0.46, -0.3), '#6f5136', { shine: 0 }); P.draw(`aRim${n}`, I, W); P.draw(`aWick${n}`, I, W)
    P.draw(boxy(h + 0.16, 0.06, 0.42), move(0, -0.07, -h - 0.41), '#d9a441', { ...felt, shine: 0 })
    const L = this.lid(), q = this.hoop(), calm = !!this.o.calm
    P.draw(`aLid${n}`, L, '#e3ae45', { ...felt, shine: 0.4 }); P.draw(`aEdge${n}`, L, W)
    P.draw('can', put(L, -h * 0.97, q.y + q.r * 1.34, 0.19, 0, 0, -Math.PI / 2, 0.035, n * 0.97, 0.035), '#8a5230'); P.draw('aHoop', put(L, q.x, q.y, 0.22, 0, 0, calm ? 0 : Math.sin(this.clock.t * 9) * clamp(Math.abs(this.beside() - this.glass), 0, 0.12), q.r), W)
    P.draw(boxy(1, 1, 0.01, 0.01), put(L, q.x, q.y, 0.2, 0, 0, 0, q.r * 0.7), '#dfeef0', { glow: 0.5, shadow: false })
    // The tag beside it: the number the mirror has to show.
    const want = far(g.R), hit = far(this.pos.R) === want, tx = q.x + (this.at.x + 0.5 > h ? -1 : 1) * q.r * 1.86, s = q.r * 0.82, tag = put(L, clamp(tx, -h + 0.1, h - 0.1), q.y - q.r * 0.1, 0.24, 0, 0, 0.06, s)
    P.draw('aTag', tag, hit ? '#4fc192' : '#ffc648', { ...felt, glow: 0.12 }); for (const [a, b] of spots(want)) P.draw('rdDot', put(tag, a * 0.27, -b * 0.27, 0.1, Math.PI / 2, 0, 0, 0.1), '#4a2b16', { shadow: false })
    // The floor: felt patches sewn on by hand.
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), t = this.tiles[i], z = t.z + t.h * 0.4
      if (t.z < -0.9 || (x === g.x && y === g.y)) continue
      const odd = (x + y) % 2, base = odd ? MOSS : OAT, c = t.flip > 0.01 ? mix(base, odd ? rgb('#4c6a3a') : rgb('#fffaf0'), t.flip) : base
      P.draw('aTile', spot(x + 0.5, y + 0.5, z), c, { pic: { name: 'rollFelt', size: 1.1, at: [x * 0.37, y * 0.61], top: true }, shadow: false }); P.draw('aStitch', spot(x + 0.5, y + 0.5, z), odd ? '#f4ecd2' : '#b98d54', { shadow: false })
    }
    // The nest it has to end up in.
    { const t = this.tiles[g.y * n + g.x], z = t.z + t.h * 0.4, beat = this.o.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.t * 3.4), lit = clamp(this.glow, 0, 1) * (0.22 + beat * 0.2); if (t.z > -0.9) { P.draw('aNest', spot(g.x + 0.5, g.y + 0.5, z), W, { glow: lit }); P.draw('aPad', spot(g.x + 0.5, g.y + 0.5, z), mix(rgb('#f2b632'), rgb('#ffe79a'), lit), { glow: lit, shadow: false }); this.flatPips(P, top(g.R), g.x + 0.5, g.y + 0.5, z - 0.08, 0.215, 0.085, '#5c3a00', undefined, g.R) } }
    this.marks(P, 0.006, '#ffffff', '#1f7a5c', 0.35)
    board.walls.forEach((w, k) => { const b = this.blocks[w], t = this.tiles[w], z = b.z + t.z + t.h * 0.4; if (b.z > 4 || t.z < -0.9) return; const m = spot((w % n) + 0.5 + b.x, Math.floor(w / n) + 0.5, z, k * 0.7); P.draw('aReel', m, W); P.draw('aThread', m, THREADS[(k + skin) % THREADS.length], { shine: 0.6 }) })
    // Wool left lying about.
    for (const [x, z, r, c, a] of [[-h - 0.95, h * 0.55, 0.6, '#d8405a', 0.4], [h + 0.95, h * 0.9, 0.52, '#3f8f9e', 1.9], [h + 1.1, -h * 0.4, 0.44, '#f0c04c', 2.6]] as const) P.draw('aWool', put(I, x, r - 0.9, z, a, a * 2, 0, r), c)
    if (!this.hide) this.die(P, this.dieAt()); this.ghosted(P, 'aDie', 'aPip', FELT[skin % FELT.length], '#ffffff'); this.drawPi(P)
    if (state === 'home' && this.glow > 0.9 && !this.o.calm) for (let i = 0; i < 8; i++) { const a = i * 0.785 + this.clock.t * 0.8, k = 0.5 + 0.5 * Math.sin(this.clock.t * 5 + i * 2); P.draw('glint', put(I, g.x + 0.5 - h + Math.cos(a) * 0.7, 0.3 + k * 0.5, g.y + 0.5 - h + Math.sin(a) * 0.7, 0, 0, a, 0.16 * k), '#fff3b8', { glow: 1, shadow: false }) }
  }

  private readonly behind = new Lens()
  /** What the mirror sees: the die from the other side, painted small by the same painter and laid in the hoop the wrong way round. */
  protected override over(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(), q = this.hoop(), L = this.lid(), rim: { x: number; y: number }[] = []
    if (!P) return
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, m = put(L, q.x + Math.cos(a) * q.r * 0.99, q.y + Math.sin(a) * q.r * 0.99, 0.24), s = this.lens.see([m[12], m[13], m[14]]); rim.push({ x: s.x * w, y: s.y * h }) }
    const x0 = Math.min(...rim.map(p => p.x)), x1 = Math.max(...rim.map(p => p.x)), y0 = Math.min(...rim.map(p => p.y)), y1 = Math.max(...rim.map(p => p.y)), dots = c.canvas.width / w, S = Math.max(8, Math.round((x1 - x0) * dots)), b = this.body()
    const at: V3 = [b.at[0] - this.n / 2, lerp(0.47, b.at[2], 0.5), b.at[1] - this.n / 2]
    this.behind.look(at, Math.PI, 0.16, 4.2, 0.345, 1)
    P.draw(boxy(6, 0.05, 3.4), move(at[0], -0.05, at[2] + 1), mix(MOSS, OAT, 0.55), { shine: 0 }); P.draw(boxy(6, 1.1, 0.2), move(at[0], 0.4, at[2] + 3.4), '#dca25c', { shine: 0 }); if (!this.hide && b.at[2] < 1.9) this.die(P, this.dieAt(b))
    P.flush(this.behind, S, S, { ...this.light(), light: [0.5, 1, -0.9], top: rgb('#e8f4f3'), low: rgb('#f4ead2') })
    c.save(); c.beginPath(); rim.forEach((p, i) => { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) }); c.closePath(); c.clip()
    c.translate((x0 + x1) / 2, 0); c.scale(-1, 1); c.drawImage(P.cv, 0, P.cv.height - S, S, S, -(x1 - x0) / 2, y0, x1 - x0, y1 - y0); c.restore()
    c.save(); c.beginPath(); rim.forEach((p, i) => { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) }); c.clip(); c.strokeStyle = '#ffffff66'; const r = (x1 - x0) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2
    for (const [k, o] of [[0.14, -0.62], [0.05, -0.36]]) { c.lineWidth = r * k; c.beginPath(); c.moveTo(mx + r * (o - 0.3), my + r * 0.5); c.lineTo(mx + r * (o + 0.3), my - r * 1); c.stroke() }
    c.restore()
  }
}

// ---------- the lamp house ----------

const METAL = ['#f0b050', '#e8a070', '#e6c06a', '#ee9466', '#d8b878', '#f0a884'], JADE = rgb('#4b9a80'), CLAY = rgb('#f0b795'), AMBER: V3 = [1, 0.74, 0.34]

export class LampShow extends RollSolid {
  protected readonly round = 0; protected readonly pitch = 0.74
  constructor(o: Options) { super(o) }
  protected override get stands() { return { side: 0.2, near: 0.04, block: 0.42, back: -0.34, reach: 0.72 } }
  private get wall() { return -this.n / 2 - 0.6 }
  /** How high on the wall the light lands, and how far apart its dots are. */
  private get up() { return 1.02 + 0.1 * this.n } private get wide() { return 0.14 * this.n }
  protected must(): V3[] { const h = this.n / 2; return [[-h - 0.36, 0, h + 0.2], [h + 0.36, 0, h + 0.2], [-h - 0.5, 0, -h], [h + 0.5, 0, -h], [0, 2.16, this.wall], [0, -0.1, h + 0.25]] }
  /** The lamp flares when it lands home. */
  private flare() { return 1 + (this.state === 'home' ? this.glow * 0.35 : 0) + (this.o.calm ? 0 : Math.sin(this.clock.t * 7.3) * 0.02 + Math.sin(this.clock.t * 11.9) * 0.015) }
  protected light(): Mood {
    const b = this.body(), { n, pal: p, o } = this, h = n / 2, k = this.hide ? 0.15 : this.flare(), g = o.board.goal, x = b.at[0] - h, z = b.at[1] - h
    return { sun: [0.12, 0.12, 0.2], sky: this.dark ? [0.2, 0.16, 0.22] : [0.29, 0.23, 0.28], floor: [0.26, 0.16, 0.15], top: rgb('#5a3440'), low: rgb('#6b3d3c'), light: [-0.3, 1, 0.5], lamps: [
      { at: [x, b.at[2] + 0.75, z], colour: [3.3 * k, 2.05 * k, 0.95 * k], reach: 4.1 }, { at: [x, this.up, this.wall + 0.9], colour: [1.5 * k, 0.95 * k, 0.45 * k], reach: 2.6 },
      { at: [g.x + 0.5 - h, 0.5, g.y + 0.5 - h], colour: [0.5 * this.glow + 0.35, 0.3 * this.glow + 0.22, 0.1], reach: 1.4 },
      // A little light of its own for Pi's face, whatever stands behind it.
      { at: [p.x - h, p.z + 0.75, p.y - h + 0.95], colour: [0.72, 0.5, 0.36], reach: 1.5 },
      { at: [-h - 0.3, 1.5, -h - 0.2], colour: [0.8, 0.42, 0.18], reach: 2.1 }, { at: [h + 0.3, 1.5, -h - 0.2], colour: [0.8, 0.42, 0.18], reach: 2.1 },
    ] }
  }
  /** Where the light through each pip lands on the back wall, worked out from how the die is turned, tip and all. */
  spill(M: Turn, x: number) {
    const out: { x: number; y: number; k: number }[] = []
    for (const q of FACES) for (const [i, j] of spots(q)) {
      const [R, D] = FRAME[q], v = on(M, NORMAL[q].map((c, a) => c + (R[a] * i + D[a] * j) * 0.54)), l = Math.hypot(...v), k = clamp((-v[1] / l - 0.58) / 0.16, 0, 1)
      if (k > 0) out.push({ x: x + (v[0] / -v[1]) * this.wide, y: this.up + (v[2] / -v[1]) * this.wide, k })
    }
    return out
  }
  protected scene(P: Pen) {
    const { n, spot, state } = this, { board, skin } = this.o, h = n / 2, g = board.goal, wz = this.wall, clay: Finish = { pic: { name: 'rollPlaster', size: 2.4, at: [0.2, 0.3] }, shine: 0.05 }, plaster = rgb('#eeb094'), b = this.body(), k = this.flare()
    // The room.
    P.draw(boxy(9, 0.1, 9), move(0, -0.25, 0), '#7c4a42', { shine: 0 }); P.draw(boxy(h + 0.05, 0.1, h + 0.35), move(0, -0.25, -0.3), '#8c5344', { shine: 0 })
    P.draw(`bWall${n}`, move(0, -0.1, wz), plaster, clay); P.draw(boxy(9, 3, 0.1), move(0, 1, wz - 0.7), '#6a3a3e', { shine: 0 }); P.draw(`bBand${n}`, move(0, 0, wz), W)
    for (const s of [-1, 1]) { P.draw(`bSide${n}`, move(s * (h + 0.25), 0, 0), plaster, clay); P.draw('bPost', put(I, s * (h + 0.26), 0.1, -h - 0.28, 0, 0, 0, 1.25), plaster, clay); P.draw('rdGlow', put(I, s * (h + 0.26), 1.5, -h - 0.02, Math.PI / 2, 0, 0, 0.3), AMBER, { shine: -1, glow: 1, alpha: 0.5, shadow: false }) }
    P.draw(`bStep${n}`, move(0, 0, h + 0.2), plaster, clay); P.draw(boxy(h + 0.1, 0.03, 0.26), move(0, -0.03, -h - 0.3), '#b0694f', { ...clay })
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n), t = this.tiles[i], z = t.z + t.h * 0.4
      if (t.z < -0.9) continue
      const odd = (x + y) % 2, c = odd ? JADE : CLAY, tint = t.flip > 0.01 ? mix(c, odd ? rgb('#2c4f47') : rgb('#ffe3c8'), t.flip) : c, glaze: Finish = { shine: 0.6, shadow: false }
      if (x === g.x && y === g.y) continue
      P.draw('bTile', spot(x + 0.5, y + 0.5, z), tint, glaze); P.draw('bStar', spot(x + 0.5, y + 0.5, z), mix(tint, odd ? [0.75, 0.9, 0.78] : [0.62, 0.3, 0.22], 0.28), glaze)
    }
    // The goal: a brass frame over a lit plate, and its wanted light on the wall above its own column.
    const t = this.tiles[g.y * n + g.x], z = t.z + t.h * 0.4, beat = this.o.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.t * 3.4), lit = clamp(this.glow, 0, 1)
    if (t.z > -0.9) { const m = spot(g.x + 0.5, g.y + 0.5, z); P.draw('bNest', m, W, { shine: 2, glow: 0.2 + lit * 0.3 }); P.draw(boxy(0.46, 0.02, 0.46, 0.02), mul(m, move(0, -0.09, 0)), '#6e3b1d', { shine: 0.1, shadow: false }); this.flatPips(P, top(g.R), g.x + 0.5, g.y + 0.5, z - 0.07, 0.232, 0.088, mix([1, 0.72, 0.28], [1, 0.93, 0.66], lit * beat), { glow: 1 }, g.R) }
    const need = this.spill(g.R, g.x + 0.5 - h), now = this.hide ? [] : this.spill(b.M, b.at[0] - h), r = 0.034 * n
    // Plain dents with no rim: a ring round a dot is an eye.
    for (const s of need) { const on_ = now.some(q => q.k > 0.9 && Math.hypot(q.x - s.x, q.y - s.y) < 0.03); P.draw('rdSpot', put(I, s.x, s.y, wz + 0.04, Math.PI / 2, 0, 0, r * (on_ ? 0.9 : 1.05)), on_ ? '#fff0c0' : '#5b2a26', { shine: -1, glow: on_ ? 0.9 : 0.5, shadow: false }) }
    // Washtubs, and the shadows the lamp throws behind them.
    for (const w of board.walls) {
      const q = this.blocks[w], f = this.tiles[w], x = (w % n) + 0.5 + q.x, y = Math.floor(w / n) + 0.5, Z = q.z + f.z + f.h * 0.4; if (q.z > 4 || f.z < -0.9) continue
      P.draw('bTub', spot(x, y, Z), W, { shine: 2 }); P.draw('bFoam', spot(x, y, Z, w), '#fff6ec')
      const dx = x - b.at[0], dy = y - b.at[1], d = Math.hypot(dx, dy); if (d < 3.6 && !this.hide && d > 0.3) P.draw('bShade', mul(spot(x, y, 0.012, Math.atan2(-dy, dx)), size(1.7, 1, 0.72)), '#2b1420', { shine: -1, glow: 1, alpha: 0.5 * (1 - d / 3.8), shadow: false })
    }
    this.marks(P, 0.014, '#ffd9a0', '#8ff0c4', 0.75)
    // The lamp. Its light goes out through the pips that face away.
    if (!this.hide) {
      const m = this.dieAt(b); P.draw('bDie', m, METAL[skin % METAL.length], { shine: 2 }); P.draw('bCore', m, '#ffb84a', { glow: 1, shadow: false }); for (const q of FACES) P.draw(`bPip${q}`, m, mix([1, 0.9, 0.62], [1, 1, 0.9], clamp(k - 1, 0, 1)), { glow: 1, shadow: false })
      P.draw('rdGlow', put(I, b.at[0] - h, Math.max(b.floor, 0) + 0.02, b.at[1] - h, 0, 0, 0, 1.15), AMBER, { shine: -1, glow: 1, alpha: 0.32 * clamp(1.4 - this.z, 0.2, 1), shadow: false })
    }
    for (const s of now) {
      const e = s.k * clamp(1.5 - this.z * 0.6, 0, 1)
      P.draw('rdGlow', put(I, s.x, s.y, wz + 0.05, Math.PI / 2, 0, 0, r * 2.3), AMBER, { shine: -1, glow: 1, alpha: 0.55 * e, shadow: false }); P.draw('rdSpot', put(I, s.x, s.y, wz + 0.06, Math.PI / 2, 0, 0, r * 0.98), '#fff3c4', { shine: -1, glow: 1, alpha: e, shadow: false })
    }
    this.beams(P, now, b.at[0] - h, b.at[2], b.at[1] - h, wz)
    this.ghosted(P, 'bCore', 'bPip', '#ffb84a', '#fffbe0', 1); this.drawPi(P)
    if (state === 'home' && !this.o.calm) for (let i = 0; i < 12; i++) { const a = i * 2.4, u = (this.clock.t * 0.35 + i * 0.083) % 1; P.draw('glint', put(I, g.x + 0.5 - h + Math.cos(a) * (0.5 + u), 0.2 + u * 1.9, g.y + 0.5 - h + Math.sin(a) * (0.4 + u * 0.6), 0, 0, a + u, 0.14 * Math.sin(u * Math.PI)), '#ffe9a8', { glow: 1, shadow: false }) }
  }
  private beams(P: Pen, now: { x: number; y: number; k: number }[], x: number, y: number, z: number, wz: number) {
    for (const s of now) {
      const a: V3 = [x + (s.x - x) * 0.3, y + (s.y - this.up) * 0.4, z - 0.4], d: V3 = [s.x - a[0], s.y - a[1], wz + 0.06 - a[2]], l = Math.hypot(...d), u: V3 = [d[0] / l, d[1] / l, d[2] / l], r = 0.032 * this.n
      // A thin cone: its own way is up, so it is laid along the beam.
      const sx = Math.hypot(u[1], u[2]) || 1, e: V3 = [sx, (-u[0] * u[1]) / sx, (-u[0] * u[2]) / sx], f: V3 = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]]
      P.draw('bBeam', new Float32Array([e[0] * r, e[1] * r, e[2] * r, 0, ...d, 0, f[0] * r, f[1] * r, f[2] * r, 0, ...a, 1]), AMBER, { shine: -1, glow: 1, alpha: 0.13 * s.k, shadow: false })
    }
  }
}

export const loadBasket = async () => { await Promise.all([loadModels(basketBin, true), loadPicture('rollFelt', feltUrl)]); return (o: Options): RollSolid => new BasketShow(o) }
export const loadLamp = async () => { await Promise.all([loadModels(lampBin, true), loadPicture('rollPlaster', plasterUrl)]); return (o: Options): RollSolid => new LampShow(o) }
