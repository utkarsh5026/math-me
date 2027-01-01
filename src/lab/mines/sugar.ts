import { clamp, ease, lerp, out } from '../../components/show/clock'
import { Bits, type Eye } from '../../components/show/bits'
import { makeCanvas } from '../../components/show/stage'
import { seeded } from '../../lib/rng'
import { BOARD, DigShow, VIEW, type Piece, type Tile } from './show'

/**
 * Sugar glass: the flat one, closest to today's Mines. The lids are boiled
 * sweets on a marble counter, with the morning sun coming through the jars.
 * Nothing to download and no camera: thickness, shadows that come loose and
 * turning shards do the work.
 */
type C = CanvasRenderingContext2D
type P2 = readonly [number, number]
const TAU = Math.PI * 2, INK = '#3b2857'
const NUM = ['', '#1f86c2', '#138a66', '#d64545', '#5a3fd0', '#c8601f', '#c2457a', '#2a1f5c', '#6a6480']
const SWEETS = ['#8f74ff', '#ff7fae', '#35bd8f', '#ffa53a', '#4fb4f2']
/** Two shades of raspberry, laid like a chequerboard: top, side, and the light in them. */
const GLASS = [{ top: '#ff7ba6', side: '#d4487c', lit: '#ffc2d6' }, { top: '#ff8fb2', side: '#dc5888', lit: '#ffd0de' }] as const
const CRUMBS = ['#ff7ba6', '#ffc2d6', '#ff9dbd', '#ffffff', '#ff7ba6', '#ffb3cb']
const JAR = { x: 2.15, y: -4.9, w: 1.05, h: 1.75 } as const
const HALF = 0.465

/** The three ways a lid breaks, as flat shapes: each seed keeps what is nearest to it. */
const SEEDS: readonly (readonly P2[])[] = [[[-0.24, 0.2], [0.2, 0.24], [0.02, -0.22]], [[-0.25, -0.05], [0.14, 0.27], [0.22, -0.2]], [[0.24, 0.12], [-0.2, 0.25], [-0.16, -0.22], [0.25, -0.3]]]
function shard(seeds: readonly P2[], k: number): P2[] {
  let p: P2[] = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]]
  const [ax, ay] = seeds[k]
  seeds.forEach(([bx, by], j) => {
    if (j === k) return
    const side = ([x, y]: P2) => (x - (ax + bx) / 2) * (bx - ax) + (y - (ay + by) / 2) * (by - ay), cut: P2[] = []
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], s = side(a), t = side(b); if (s <= 0) cut.push(a); if (s < 0 !== t < 0) { const u = s / (s - t); cut.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]) } })
    p = cut
  })
  return p
}
const SHARDS = SEEDS.map(s => s.map((_, k) => { const p = shard(s, k), m: [number, number, number] = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length, 0.15]; return { p: p.map(([x, y]): P2 => [x - m[0], y - m[1]]), m } }))
const breakOf = (i: number) => (i * 5 + (i >> 2)) % 3
const box = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }

export class SugarGlass extends DigShow {
  protected readonly falls = 'down' as const
  private readonly bits = new Bits(seeded(3))
  private back: HTMLCanvasElement | null = null; private key = ''; private u = 1
  override get calm() { return super.calm }
  override set calm(on: boolean) { super.calm = on; if (this.bits) this.bits.calm = on }
  override get resting() { return super.resting && !this.bits.busy }
  protected override bang(q: Tile) { this.bits.shout('POP!', q.x, q.y + 0.9 * this.s, 0, 34, '#ffc83d', 0.9) }
  override update(dt: number) { super.update(dt); this.bits.update(dt) }
  private X(x: number) { return (x - VIEW.left) * this.u }
  private Y(y: number) { return (VIEW.top - y) * this.u }

  /** The counter, painted once for each size and theme. */
  private paint(w: number, h: number, d: number) {
    const cv = makeCanvas(Math.round(w * d), Math.round(h * d)), c = cv.getContext('2d')!; c.scale(d, d); const { u, dark } = this, r = seeded(9)
    c.fillStyle = dark ? '#8d7f86' : '#f8f1ec'; c.fillRect(0, 0, w, h)
    // Veins in the marble.
    c.lineCap = 'round'
    for (let i = 0; i < 11; i++) { let x = r() * w, y = r() * h, a = 0.6 + r() * 0.5; c.strokeStyle = dark ? 'rgba(255,240,240,.13)' : 'rgba(150,120,140,.16)'; for (let k = 0; k < 16; k++) { c.lineWidth = (0.02 + r() * 0.06) * u; c.beginPath(); c.moveTo(x, y); a += (r() - 0.5) * 0.9; x += Math.cos(a) * u * 0.5; y += Math.sin(a) * u * 0.5; c.lineTo(x, y); c.stroke() } }
    // The sun through the window, and the colours it picks up in the jars on the sill.
    c.save(); c.transform(1, 0, -0.45, 1, w * 0.3, 0); c.fillStyle = dark ? 'rgba(255,190,120,.16)' : 'rgba(255,226,150,.42)'
    for (const k of [0, 1]) for (const j of [0, 1, 2]) c.fillRect((0.6 + k * 2.5) * u, (-0.4 + j * 3.9) * u, 2.25 * u, 3.6 * u)
    c.restore()
    const B = this.X(BOARD.x - BOARD.half) - 0.16 * u, T = this.Y(BOARD.y + BOARD.half) - 0.16 * u, S = 7.32 * u
    c.fillStyle = 'rgba(90,50,70,.18)'; box(c, B + 0.1 * u, T + 0.22 * u, S, S, 0.42 * u); c.fill()
    c.fillStyle = dark ? '#c9a06c' : '#e9c48f'; box(c, B, T + 0.1 * u, S, S, 0.42 * u); c.fill(); c.fillStyle = dark ? '#dcb683' : '#fbdfb2'; box(c, B, T, S, S, 0.42 * u); c.fill()
    c.fillStyle = dark ? '#b88d5d' : '#ecc593'; box(c, B + 0.1 * u, T + 0.1 * u, S - 0.2 * u, S - 0.2 * u, 0.34 * u); c.fill()
    // A scoop and a few sweets that got away.
    c.save(); c.translate(this.X(-2.3), this.Y(-4.1)); c.rotate(-0.22)
    c.fillStyle = 'rgba(90,50,70,.16)'; box(c, -1.2 * u, -0.34 * u, 1.9 * u, 0.9 * u, 0.4 * u); c.fill(); box(c, 0.55 * u, -0.03 * u, 1.5 * u, 0.28 * u, 0.14 * u); c.fill()
    c.fillStyle = '#c9d6e2'; box(c, 0.5 * u, -0.14 * u, 1.5 * u, 0.27 * u, 0.13 * u); c.fill(); c.fillStyle = '#dfe9f2'; box(c, -1.25 * u, -0.46 * u, 1.85 * u, 0.9 * u, 0.4 * u); c.fill(); c.fillStyle = '#b5c6d6'; box(c, -1.12 * u, -0.33 * u, 1.55 * u, 0.64 * u, 0.3 * u); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; box(c, -1.0 * u, -0.4 * u, 1.1 * u, 0.07 * u, 0.04 * u); c.fill()
    c.restore()
    for (const [x, y, k, a] of [[-2.55, -3.95, 1, 0.5], [-2.95, -4.1, 3, -0.4], [-0.5, -4.85, 2, 0.9], [0.55, -3.5, 4, -0.7]]) { c.save(); c.translate(this.X(x), this.Y(y)); c.rotate(a); this.candy(c, 0.62 * u, SWEETS[k]); c.restore() }
    this.back = cv
  }
  draw(c: C, w: number, h: number) {
    this.u = w / (VIEW.right - VIEW.left); const d = c.canvas.width / w || 1, key = `${w}|${h}|${d}|${this.dark}`
    if (key !== this.key) { this.key = key; this.paint(w, h, d) }
    const { u } = this, T = this.calm ? 0 : this.now, j = this.shake
    c.save(); c.translate(Math.sin(T * 78) * j * 0.16 * u, Math.cos(T * 102) * j * 0.12 * u)
    c.drawImage(this.back!, 0, 0, w, h)
    // Coloured light from the jars, drifting over the marble.
    for (const [x, y, r, col] of [[-3.3, -3.4, 0.55, '255,110,160'], [0.35, -4.4, 0.5, '80,200,160'], [1.0, -3.1, 0.36, '255,190,60'], [-1.1, -3.05, 0.4, '120,150,255']] as const) { c.fillStyle = `rgba(${col},.17)`; c.beginPath(); c.ellipse(this.X(x + Math.sin(T * 0.4 + x) * 0.12), this.Y(y + Math.cos(T * 0.33 + y) * 0.08), r * u, r * 0.6 * u, -0.5, 0, TAU); c.fill() }
    const s = this.s * u
    for (const q of this.tiles) this.floor(c, q, s)
    for (const q of this.tiles) this.whole(c, q, s)
    // Whatever is in the air goes over everything that lies.
    for (const q of this.tiles) this.flying(c, q, s)
    for (const k of this.crumbs) { const r = k.r * 1.15 * u * (1 - ease(clamp((k.t / k.life - 0.6) / 0.4, 0, 1))) * (1 + k.z * 0.07); c.save(); c.translate(this.X(k.x), this.Y(k.y + k.z * 0.25)); c.rotate(k.a); c.fillStyle = CRUMBS[k.col]; c.beginPath(); c.moveTo(-r, 0.3 * r); c.lineTo(-0.2 * r, -r); c.lineTo(r, -0.1 * r); c.lineTo(0.3 * r, 0.9 * r); c.fill(); c.restore() }
    this.jar(c)
    for (const q of this.tiles) this.sweet(c, q, s, true)
    c.restore()
    const eye: Eye = { p: (x, y, z = 0) => ({ x: this.X(x), y: this.Y(y + z), f: u }), cos: 1 }; this.bits.drawWords(c, eye, w, h)
  }
  private floor(c: C, q: Tile, s: number) {
    const gone = this.gone(q); if (this.lid(q) && !gone) return
    const t = this.now - q.knock, up = t > 0 && t < 0.3 && !this.calm ? Math.sin((t / 0.3) * Math.PI) * 0.1 * Math.hypot(...q.knockBy) * s : 0
    c.save(); c.translate(this.X(q.x), this.Y(q.y) - up)
    const v = q.c.n ?? 0; c.fillStyle = v ? '#fffaf0' : '#f6dcb4'; box(c, -0.46 * s, -0.46 * s, 0.92 * s, 0.92 * s, 0.16 * s); c.fill(); c.fillStyle = 'rgba(120,70,40,.16)'; box(c, -0.46 * s, -0.46 * s, 0.92 * s, 0.07 * s, [0.16 * s, 0.16 * s, 0, 0] as never); c.fill()
    const n = this.num(q); if (v && n) { c.globalAlpha = q.c.done ? 0.5 : 1; c.fillStyle = NUM[v]; c.font = `700 ${0.6 * s * n}px Fredoka, Nunito, ui-rounded, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), 0, 0.045 * s); c.globalAlpha = 1 }
    if (q.c.chord && n) { c.strokeStyle = '#22c493'; c.globalAlpha = this.calm ? 0.9 : 0.65 + Math.sin(this.now * 5) * 0.35; c.lineWidth = 0.055 * s; box(c, -0.43 * s, -0.43 * s, 0.86 * s, 0.86 * s, 0.13 * s); c.stroke(); c.globalAlpha = 1 }
    if (q.c.s === 'boom' && q.popped) this.splat(c, s, q.i, this.calm ? 1 : clamp((this.now - q.fuse - 0.45) / 0.14, 0.3, 1))
    c.restore()
  }
  private whole(c: C, q: Tile, s: number) {
    const l = this.lid(q); if (l && l.s > 0.02) {
      const col = GLASS[(q.i % this.seen.w + Math.floor(q.i / this.seen.w)) % 2], f = (1 + l.z * 0.09) * l.s, a = HALF * s, deep = (0.13 - q.press * 0.08) * s
      c.save(); c.translate(this.X(q.x) + l.x * s, this.Y(q.y) - l.y * s)
      // Its shadow is pink where the light comes through it, and comes loose when it jumps.
      c.fillStyle = 'rgba(190,60,110,.3)'; box(c, -a * l.s + l.z * 0.12 * s, -a * l.s + deep + 0.05 * s + l.z * 0.2 * s, 2 * a * l.s, 2 * a * l.s, 0.17 * s); c.fill()
      c.translate(0, -l.z * 0.3 * s); c.rotate(l.rz + l.ry * 0.25); c.scale(f * (1 + l.flat * 0.25), f * (1 - l.flat * 0.25) * (1 - Math.abs(l.rx) * 0.2))
      c.fillStyle = col.side; box(c, -a, -a + deep * 0.5, 2 * a, 2 * a, 0.17 * s); c.fill(); c.fillStyle = col.top; box(c, -a, -a - deep * 0.4, 2 * a, 2 * a, 0.17 * s); c.fill(); this.gleam(c, s, deep, col.lit, q.i)
      c.restore()
    }
    const f = this.flagOf(q); if (f) this.pennant(c, this.X(q.x) + f.x * s, this.Y(q.y) + 0.3 * s - f.z * 0.55 * s, s * f.s, f.lean * 0.5 + f.tip * 0.3, f.flutter)
  }
  /** What makes it look like boiled sugar: a bright heart low down, a shine on top, and two bubbles. */
  private gleam(c: C, s: number, deep: number, lit: string, i: number) {
    c.save(); c.translate(0, -deep * 0.4); c.fillStyle = lit; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(0.06 * s, 0.14 * s, 0.3 * s, 0.24 * s, 0, 0, TAU); c.fill(); c.globalAlpha = 0.85; c.fillStyle = '#fff'; box(c, -0.36 * s, -0.37 * s, 0.34 * s, 0.1 * s, 0.05 * s); c.fill(); c.beginPath(); c.arc(0.06 * s, -0.32 * s, 0.045 * s, 0, TAU); c.fill()
    c.globalAlpha = 0.5; c.beginPath(); c.arc((0.1 + (i % 3) * 0.08) * s, (0.05 + (i % 4) * 0.06) * s, 0.035 * s, 0, TAU); c.arc((-0.16 + (i % 5) * 0.04) * s, 0.24 * s, 0.025 * s, 0, TAU); c.fill(); c.restore()
  }
  private flying(c: C, q: Tile, s: number) {
    const v = breakOf(q.i), set = SHARDS[v], col = GLASS[(q.i % this.seen.w + Math.floor(q.i / this.seen.w)) % 2]
    for (const p of this.pieces(q, set.map(o => o.m))) if (p.s > 0.02) this.piece(c, q, p, set[p.j].p, col, s)
    const b = this.bombOf(q); if (b) { c.save(); c.translate(this.X(q.x) + b.x * s, this.Y(q.y) - b.z * 0.4 * s); this.bomb(c, s * b.s, b.mood); c.restore() }
    this.sweet(c, q, s, false)
  }
  /** One shard, turned in depth: what was its back shows lighter once it has gone over. */
  private piece(c: C, q: Tile, p: Piece, shape: readonly P2[], col: (typeof GLASS)[number], s: number) {
    const cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz)
    const turn = (x: number, y: number, z: number): P2 => { const X = x * cz - y * sz, Y = x * sz + y * cz, y1 = Y * cx - z * sx, z1 = Y * sx + z * cx, x2 = X * cy + z1 * sy, z2 = -X * sy + z1 * cy, f = (1 + (p.z + z2) * 0.16) * p.s; return [x2 * f * s, -y1 * f * s] }
    const thick = 0.075, top = shape.map(([x, y]) => turn(x, y, thick)), low = shape.map(([x, y]) => turn(x, y, -thick)), face = cx * cy > 0, path = (o: readonly P2[]) => { c.beginPath(); o.forEach(([x, y], i) => { if (i) c.lineTo(x, y); else c.moveTo(x, y) }); c.closePath() }
    c.save(); c.translate(this.X(q.x) + p.x * s, this.Y(q.y) - p.y * s)
    c.save(); c.translate(p.z * 0.12 * s, p.z * 0.35 * s); c.fillStyle = 'rgba(190,60,110,.16)'; path(low); c.fill(); c.restore()
    c.translate(0, -p.z * 0.3 * s); c.lineJoin = 'round'; c.fillStyle = col.side
    top.forEach((a, i) => { const k = (i + 1) % top.length; path([a, top[k], low[k], low[i]]); c.fill() })
    c.fillStyle = face ? col.top : col.lit; path(face ? top : low); c.fill(); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 0.022 * s; c.stroke()
    c.restore()
  }
  private pennant(c: C, x: number, y: number, s: number, lean: number, t: number) {
    c.save(); c.translate(x - 0.13 * s, y); c.fillStyle = 'rgba(120,40,80,.25)'; c.beginPath(); c.ellipse(0.03 * s, 0.01 * s, 0.14 * s, 0.05 * s, 0, 0, TAU); c.fill(); c.rotate(lean); c.lineCap = 'round'; c.strokeStyle = '#fff3dc'; c.lineWidth = 0.075 * s; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.66 * s); c.stroke()
    const wave = (k: number) => Math.sin(k * 5.5 - t * TAU) * 0.05 * k * s; c.fillStyle = '#ff5f63'; c.beginPath(); c.moveTo(0, -0.66 * s); for (let k = 0; k <= 1.001; k += 0.1) c.lineTo(k * 0.48 * s, (-0.66 + 0.16 * k) * s + wave(k)); for (let k = 1; k >= -0.001; k -= 0.1) c.lineTo(k * 0.48 * s, (-0.34 - 0.16 * k) * s + wave(k)); c.fill()
    c.fillStyle = '#ffc83d'; c.beginPath(); c.arc(0, -0.69 * s, 0.065 * s, 0, TAU); c.fill(); c.restore()
  }
  private bomb(c: C, s: number, mood: 'wide' | 'dizzy' | 'sleep') {
    const r = 0.36 * s; c.fillStyle = 'rgba(80,40,90,.25)'; c.beginPath(); c.ellipse(0.04 * s, 0.34 * s, 0.32 * s, 0.1 * s, 0, 0, TAU); c.fill()
    c.strokeStyle = '#e9b25a'; c.lineWidth = 0.06 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(0.1 * s, -0.36 * s); c.quadraticCurveTo(0.14 * s, -0.54 * s, 0.28 * s, -0.5 * s); c.stroke(); c.fillStyle = '#ffc4dc'; c.save(); c.rotate(0.25); box(c, -0.1 * s, -0.43 * s, 0.22 * s, 0.13 * s, 0.05 * s); c.fill(); c.restore()
    c.fillStyle = '#7f5fb5'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = '#a98be0'; c.beginPath(); c.ellipse(-0.13 * s, -0.17 * s, 0.13 * s, 0.085 * s, -0.6, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-0.17 * s, -0.2 * s, 0.05 * s, 0.03 * s, -0.6, 0, TAU); c.fill()
    for (const k of [-1, 1]) {
      const x = k * 0.125 * s, y = 0.02 * s
      if (mood === 'wide') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, 0.09 * s, 0.11 * s, 0, 0, TAU); c.fill(); c.fillStyle = INK; c.beginPath(); c.ellipse(x, y + 0.01 * s, 0.05 * s, 0.065 * s, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 0.016 * s, y - 0.02 * s, 0.018 * s, 0, TAU); c.fill() }
      else { c.strokeStyle = '#fff'; c.lineWidth = 0.035 * s; c.beginPath(); if (mood === 'sleep') c.arc(x, y - 0.03 * s, 0.065 * s, 0.3, Math.PI - 0.3); else for (let a = 0; a < 9; a += 0.4) { const q = a * 0.009 * s, b = a + (this.calm ? 0 : -this.now * 5 * k); if (a) c.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); else c.moveTo(x, y) } c.stroke() }
      c.fillStyle = 'rgba(255,159,198,.8)'; c.beginPath(); c.ellipse(k * 0.235 * s, 0.12 * s, 0.05 * s, 0.032 * s, 0, 0, TAU); c.fill()
    }
    if (mood === 'wide') { c.fillStyle = '#ffb3cf'; c.beginPath(); c.ellipse(0, 0.17 * s, 0.035 * s, 0.045 * s, 0, 0, TAU); c.fill(); const g = (this.calm ? 0.1 : 0.09 + Math.abs(Math.sin(this.now * 31)) * 0.06) * s; c.save(); c.translate(0.28 * s, -0.5 * s); c.rotate(this.now * 9); c.fillStyle = '#ffc83d'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, q = i % 2 ? g * 0.45 : g * 1.3; c.lineTo(Math.cos(a) * q, Math.sin(a) * q) } c.fill(); c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(0, 0, g * 0.4, 0, TAU); c.fill(); c.restore() }
    else { c.strokeStyle = '#ffb3cf'; c.lineWidth = 0.03 * s; c.beginPath(); c.arc(0, 0.12 * s, 0.05 * s, 0.3, Math.PI - 0.3); c.stroke() }
  }
  private splat(c: C, s: number, i: number, k: number) {
    c.save(); c.rotate(i); c.scale(k, k); c.fillStyle = '#ffb6d2'; c.beginPath(); for (let n = 0; n <= 70; n++) { const a = (n / 70) * TAU, r = (0.33 + 0.07 * Math.cos(a * 7) + 0.03 * Math.sin(a * 3)) * s; c.lineTo(Math.cos(a) * r, Math.sin(a) * r) } c.fill()
    ;[[0.2, 0.14, 0.5, '#ffc83d'], [-0.2, 0.16, -0.7, '#35bd8f'], [0.1, -0.24, 0.2, '#4fb4f2'], [-0.23, -0.1, 1.2, '#8f74ff'], [0.26, -0.06, -1, '#fff']].forEach(([x, y, a, col]) => { c.save(); c.translate((x as number) * s, (y as number) * s); c.rotate(a as number); c.fillStyle = col as string; box(c, -0.045 * s, -0.016 * s, 0.09 * s, 0.032 * s, 0.016 * s); c.fill(); c.restore() }); c.restore()
  }
  private candy(c: C, s: number, col: string) {
    c.fillStyle = 'rgba(90,50,70,.18)'; c.beginPath(); c.ellipse(0.02 * s, 0.1 * s, 0.34 * s, 0.22 * s, 0, 0, TAU); c.fill()
    for (const k of [-1, 1]) { c.fillStyle = col; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(k * 0.18 * s, 0); c.lineTo(k * 0.44 * s, -0.19 * s); c.quadraticCurveTo(k * 0.37 * s, 0, k * 0.44 * s, 0.19 * s); c.closePath(); c.fill(); c.globalAlpha = 1; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.02 * s; c.beginPath(); c.moveTo(k * 0.22 * s, 0); c.lineTo(k * 0.4 * s, -0.07 * s); c.moveTo(k * 0.22 * s, 0); c.lineTo(k * 0.4 * s, 0.07 * s); c.stroke() }
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, 0.25 * s, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.05 * s; c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.beginPath(); for (let t = 0.15; t <= 1; t += 0.17) { const a = (k / 4) * TAU + t * 1.7, r = t * 0.22 * s; if (t < 0.2) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r) } c.stroke() }
    c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-0.09 * s, -0.13 * s, 0.07 * s, 0.035 * s, -0.5, 0, TAU); c.fill()
  }
  /** A sweet on the board or on its way, and (`kept`) in the jar. */
  private sweet(c: C, q: Tile, s: number, kept: boolean) {
    const w = this.sweetOf(q); if (!w || w.s < 0.02 || kept !== w.way >= 1) return
    const e = ease(w.way), to: P2 = [JAR.x - 0.55 + (w.n % 4) * 0.37 + (w.n % 8 > 3 ? 0.14 : 0), JAR.y + 0.3 + Math.floor(w.n / 4) * 0.33], x = lerp(q.x, to[0], e), y = lerp(q.y, to[1], out(w.way) * 0.15 + e * 0.85) + Math.sin(w.way * Math.PI) * 1.5
    c.save(); c.translate(this.X(x), this.Y(y)); c.rotate(w.spin + w.way * (1 - w.way) * 8 + e * (w.n * 1.3)); this.candy(c, lerp(s, 0.95 * this.u, e) * w.s * 0.95, SWEETS[w.n % 5]); c.restore()
    if (kept) this.glass(c)
  }
  /** The jar the sweets you saved are kept in. */
  private jar(c: C) {
    const { u } = this, x = this.X(JAR.x), b = this.Y(JAR.y), w = JAR.w * u, h = JAR.h * u
    c.fillStyle = 'rgba(90,50,70,.16)'; c.beginPath(); c.ellipse(x + 0.12 * u, b + 0.02 * u, w * 1.1, 0.2 * u, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(235,248,255,.62)'; box(c, x - w, b - h, 2 * w, h + 0.06 * u, 0.3 * u); c.fill(); this.glass(c)
    c.fillStyle = '#ffb04a'; c.save(); c.translate(x + 1.35 * u, b - 0.24 * u); c.rotate(1.15); box(c, -0.75 * u, -0.12 * u, 1.5 * u, 0.26 * u, 0.12 * u); c.fill(); c.fillStyle = '#ffd08a'; box(c, -0.7 * u, -0.1 * u, 1.3 * u, 0.08 * u, 0.04 * u); c.fill(); c.restore()
  }
  private glass(c: C) {
    const { u } = this, x = this.X(JAR.x), b = this.Y(JAR.y), w = JAR.w * u, h = JAR.h * u
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 0.05 * u; box(c, x - w, b - h, 2 * w, h + 0.06 * u, 0.3 * u); c.stroke(); c.strokeStyle = 'rgba(150,190,215,.8)'; c.lineWidth = 0.1 * u; c.beginPath(); c.moveTo(x - w * 0.86, b - h); c.lineTo(x + w * 0.86, b - h); c.stroke(); c.fillStyle = 'rgba(255,255,255,.55)'; box(c, x - w * 0.84, b - h * 0.84, 0.12 * u, h * 0.6, 0.06 * u); c.fill()
  }
}
