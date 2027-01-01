import { BASKET, BOARD, HILL, MinesShow, VIEW, type Piece, type Tile } from './minesShow'
import { Bits, type Eye } from './show/bits'
import { clamp, ease, lerp, out } from './show/clock'
import { makeCanvas } from './show/stage'
import { seeded } from '../lib/rng'

/**
 * The mole's garden drawn flat, for where 3D can't be shown and while it is
 * still on its way. Everything minesShow.ts says happens here too, at the same
 * moment; thickness, shadows that come loose and pieces that turn do the work
 * of the depth.
 */
type C = CanvasRenderingContext2D
type P2 = readonly [number, number]
const TAU = Math.PI * 2, INK = '#3b2857'
const NUM = ['', '#1f86c2', '#138a66', '#d64545', '#5a3fd0', '#c8601f', '#c2457a', '#2a1f5c', '#6a6480']
const SWEETS = ['#8f74ff', '#ff7fae', '#35bd8f', '#ffa53a', '#4fb4f2']
/** Two shades of turf, laid like a chequerboard: its top, and the light on it. */
const GRASS = [{ top: '#86cf57', lit: '#a5e27a' }, { top: '#7dc64f', lit: '#9bdc70' }] as const
const CRUMBS = ['#8a5a3c', '#a87450', '#6e4630', '#8fcf5f', '#8a5a3c', '#b98a62']
const FLOWERS: readonly P2[] = [[-3.72, -3.15], [-3.45, -4.95], [-0.95, -5.0], [0.95, -3.15], [3.7, -3.15], [0.5, -4.9], [-0.9, -3.1]]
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
const egg = (c: C, x: number, y: number, rx: number, ry: number, col: string, a = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); c.fill() }

export class MinesDrawn extends MinesShow {
  private readonly bits = new Bits(seeded(3))
  private back: HTMLCanvasElement | null = null; private key = ''; private u = 1
  override get resting() { return super.resting && !this.bits.busy }
  protected override bang(q: Tile) { super.bang(q); this.bits.shout('POP!', q.x, q.y + 0.9 * this.s, 0, 34, '#ffc83d', 0.9) }
  override update(dt: number) { super.update(dt); this.bits.calm = this.calm; this.bits.update(this.clock.busy || this.bits.busy ? dt : 0) }
  private X(x: number) { return (x - VIEW.left) * this.u }
  private Y(y: number) { return (VIEW.top - y) * this.u }

  /** The garden, painted once for each size and theme. */
  private paint(w: number, h: number, d: number) {
    const cv = makeCanvas(Math.round(w * d), Math.round(h * d)), c = cv.getContext('2d')!; c.scale(d, d); const { u, dark } = this, r = seeded(9)
    c.fillStyle = dark ? '#62854a' : '#93d266'; c.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) egg(c, r() * w, r() * h, (0.4 + r() * 0.8) * u, (0.25 + r() * 0.4) * u, dark ? 'rgba(160,190,110,.12)' : 'rgba(190,236,130,.35)', r() * 3)
    c.strokeStyle = dark ? 'rgba(40,70,30,.35)' : 'rgba(70,140,50,.4)'; c.lineWidth = 0.035 * u; c.lineCap = 'round'
    for (let i = 0; i < 90; i++) { const x = r() * w, y = this.Y(-2.9) + r() * 2.6 * u; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 0.16 * u, y - (0.1 + r() * 0.12) * u); c.stroke() }
    // The bed: soil in a frame of planks, as tall as its board.
    const tall = (this.seen.h * this.s) / 2, L = this.X(-BOARD.half), T = this.Y(BOARD.y + tall), W = 7 * u, H = tall * 2 * u, e = 0.4 * u
    c.fillStyle = 'rgba(40,60,20,.25)'; box(c, L - e + 0.08 * u, T - e + 0.2 * u, W + 2 * e, H + 2 * e, 0.2 * u); c.fill()
    c.fillStyle = dark ? '#a9794f' : '#d79b64'; box(c, L - e, T - e, W + 2 * e, H + 2 * e, 0.18 * u); c.fill(); c.fillStyle = dark ? '#c08f63' : '#eebd88'; box(c, L - e, T - e, W + 2 * e, H + 2 * e - 0.1 * u, 0.18 * u); c.fill()
    c.fillStyle = dark ? '#5b3a28' : '#6e4630'; box(c, L - 0.06 * u, T - 0.06 * u, W + 0.12 * u, H + 0.12 * u, 0.1 * u); c.fill()
    for (const [x, y] of FLOWERS) this.daisy(c, this.X(x), this.Y(y), 0.17 * u)
    for (const [x, y, k] of [[0.05, -4.75, 0.32], [0.35, -3.6, 0.2], [-0.5, -3.95, 0.15]] as const) { egg(c, this.X(x) + 0.03 * u, this.Y(y) + 0.07 * u, k * u, k * 0.72 * u, 'rgba(40,60,20,.25)'); egg(c, this.X(x), this.Y(y), k * u, k * 0.72 * u, dark ? '#b9b0a2' : '#e9e0d2') }
    // The hill, with the hole the mole looks out of.
    const x = this.X(HILL[0]), y = this.Y(HILL[1]); egg(c, x, y + 0.5 * u, 1.35 * u, 0.55 * u, 'rgba(40,60,20,.25)'); c.fillStyle = dark ? '#8a5f42' : '#b57f55'
    c.beginPath(); c.moveTo(x - 1.28 * u, y + 0.5 * u); c.bezierCurveTo(x - 1.0 * u, y - 0.1 * u, x - 0.8 * u, y - 0.55 * u, x, y - 0.55 * u); c.bezierCurveTo(x + 0.8 * u, y - 0.55 * u, x + 1.0 * u, y - 0.1 * u, x + 1.28 * u, y + 0.5 * u); c.bezierCurveTo(x + 0.7 * u, y + 0.95 * u, x - 0.7 * u, y + 0.95 * u, x - 1.28 * u, y + 0.5 * u); c.fill()
    for (let i = 0; i < 14; i++) { const a = r() * TAU, k = 0.5 + r() * 0.45; egg(c, x + Math.cos(a) * k * u, y + (0.28 + Math.sin(a) * k * 0.5) * u, 0.07 * u, 0.05 * u, i % 2 ? '#8a5a3c' : '#cf9f74') }
    egg(c, x, y - 0.36 * u, 0.62 * u, 0.2 * u, '#4a2c20')
    // The basket, from the back: its handle and the inside.
    const bx = this.X(BASKET[0]), by = this.Y(BASKET[1]); egg(c, bx + 0.05 * u, by + 0.78 * u, 1.2 * u, 0.28 * u, 'rgba(40,60,20,.28)')
    c.strokeStyle = '#b97b45'; c.lineWidth = 0.16 * u; c.beginPath(); c.ellipse(bx, by - 0.1 * u, 0.98 * u, 0.95 * u, 0, Math.PI, TAU); c.stroke(); egg(c, bx, by - 0.08 * u, 1.14 * u, 0.42 * u, '#8f5a30')
    this.back = cv
  }
  private daisy(c: C, x: number, y: number, r: number) { for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; egg(c, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, r * 0.24, '#fff', a) } egg(c, x, y, r * 0.34, r * 0.34, '#ffc83d') }

  draw(c: C, w: number, h: number) {
    this.u = w / (VIEW.right - VIEW.left); const d = c.canvas.width / w || 1, key = `${w}|${h}|${d}|${this.dark}|${this.seen.w}|${this.seen.h}`
    if (key !== this.key) { this.key = key; this.paint(w, h, d) }
    const { u } = this, T = this.now * 60, j = this.shake, s = this.s * u
    c.save(); c.translate(Math.sin(T * 1.3) * j * 0.16 * u, Math.cos(T * 1.7) * j * 0.12 * u)
    c.drawImage(this.back!, 0, 0, w, h)
    for (const q of this.tiles) this.floor(c, q, s)
    for (const q of this.tiles) this.whole(c, q, s)
    // The mole on its hill, and the front of the basket, over whatever lies in it.
    const sink = 1 - this.up; c.save(); c.beginPath(); c.rect(0, 0, w, this.Y(HILL[1]) - 0.3 * u); c.clip(); if (sink < 0.96) this.pal(c, this.X(HILL[0]), this.Y(HILL[1] + 0.86 - sink * 1.75 + this.hop), 0.62 * u, this.look); c.restore()
    for (const q of this.tiles) this.sweet(c, q, s, true)
    this.basket(c)
    // Whatever is in the air goes over everything that lies.
    for (const q of this.tiles) this.flying(c, q, s)
    for (const k of this.crumbs) { const r = k.r * 1.15 * u * (1 - ease(clamp((k.t / k.life - 0.6) / 0.4, 0, 1))) * (1 + k.z * 0.07); c.save(); c.translate(this.X(k.x), this.Y(k.y + k.z * 0.25)); c.rotate(k.a); c.fillStyle = CRUMBS[k.col]; c.beginPath(); c.moveTo(-r, 0.3 * r); c.lineTo(-0.2 * r, -r); c.lineTo(r, -0.1 * r); c.lineTo(0.3 * r, 0.9 * r); c.fill(); c.restore() }
    c.restore()
    const eye: Eye = { p: (x, y, z = 0) => ({ x: this.X(x), y: this.Y(y + z), f: u }), cos: 1 }; this.bits.drawWords(c, eye, w, h)
  }
  private floor(c: C, q: Tile, s: number) {
    const gone = this.gone(q); if (this.lid(q) && !gone) return
    const t = this.now - q.knock, up = t > 0 && t < 0.3 && !this.calm ? Math.sin((t / 0.3) * Math.PI) * 0.1 * Math.hypot(...q.knockBy) * s : 0
    c.save(); c.translate(this.X(q.x), this.Y(q.y) - up)
    const v = q.c.n ?? 0; c.fillStyle = v ? '#fdeccb' : '#c08f63'; box(c, -0.46 * s, -0.46 * s, 0.92 * s, 0.92 * s, 0.09 * s); c.fill(); c.fillStyle = 'rgba(80,45,25,.18)'; box(c, -0.46 * s, -0.46 * s, 0.92 * s, 0.07 * s, 0.03 * s); c.fill()
    const n = this.num(q); if (v && n) { c.globalAlpha = q.c.done ? 0.5 : 1; c.fillStyle = NUM[v]; c.font = `700 ${0.6 * s * n}px Fredoka, Nunito, ui-rounded, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), 0, 0.045 * s); c.globalAlpha = 1 }
    if (q.c.chord && n) { c.strokeStyle = '#22c493'; c.globalAlpha = this.calm ? 0.9 : 0.65 + Math.sin(this.now * 5) * 0.35; c.lineWidth = 0.055 * s; box(c, -0.43 * s, -0.43 * s, 0.86 * s, 0.86 * s, 0.08 * s); c.stroke(); c.globalAlpha = 1 }
    if (q.c.s === 'boom' && q.popped) this.splat(c, s, q.i, this.calm ? 1 : clamp((this.now - q.fuse - 0.45) / 0.14, 0.3, 1))
    c.restore()
  }
  /** A whole sod and what is on it. Grass and daisies go by where it is, and by nothing else. */
  private whole(c: C, q: Tile, s: number) {
    const l = this.lid(q); if (l && l.s > 0.02) {
      const x = q.i % this.seen.w, y = Math.floor(q.i / this.seen.w), col = GRASS[(x + y) % 2], f = (1 + l.z * 0.09) * l.s, a = HALF * s, deep = (0.13 - q.press * 0.08) * s
      c.save(); c.translate(this.X(q.x) + l.x * s, this.Y(q.y) - l.y * s)
      c.fillStyle = 'rgba(40,25,10,.3)'; box(c, -a * l.s + l.z * 0.12 * s, -a * l.s + deep + 0.05 * s + l.z * 0.2 * s, 2 * a * l.s, 2 * a * l.s, 0.11 * s); c.fill()
      c.translate(0, -l.z * 0.3 * s); c.rotate(l.rz + l.ry * 0.25); c.scale(f * (1 + l.flat * 0.25), f * (1 - l.flat * 0.25) * (1 - Math.abs(l.rx) * 0.2))
      c.fillStyle = '#7b4e33'; box(c, -a, -a + deep * 0.5, 2 * a, 2 * a, 0.11 * s); c.fill(); c.fillStyle = col.top; box(c, -a, -a - deep * 0.4, 2 * a, 2 * a, 0.11 * s); c.fill()
      c.translate(0, -deep * 0.4); c.strokeStyle = col.lit; c.lineWidth = 0.045 * s; c.lineCap = 'round'
      for (let k = 0; k < 7; k++) { const gx = (((k * 37 + q.i * 13) % 17) / 17 - 0.47) * 0.8 * s, gy = (((k * 23 + q.i * 7) % 13) / 13 - 0.42) * 0.74 * s; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + 0.02 * s, gy - 0.1 * s); c.moveTo(gx + 0.06 * s, gy); c.lineTo(gx + 0.1 * s, gy - 0.07 * s); c.stroke() }
      if ((x + y * 2) % 5 === 1) this.daisy(c, 0.2 * s, -0.2 * s, 0.13 * s)
      c.restore()
    }
    const f = this.flagOf(q); if (f) this.pennant(c, this.X(q.x) + f.x * s, this.Y(q.y) + 0.3 * s - f.z * 0.55 * s, s * f.s, f.lean * 0.5 + f.tip * 0.3, f.flutter)
  }
  private flying(c: C, q: Tile, s: number) {
    const set = SHARDS[breakOf(q.i)]
    for (const p of this.pieces(q, set.map(o => o.m))) if (p.s > 0.02) this.piece(c, q, p, set[p.j].p, s)
    // The mole's head, where a lid is going.
    const up = this.digs(q); if (up > 0.05) { c.save(); box(c, this.X(q.x) - 0.46 * s, this.Y(q.y) - 1.2 * s, 0.92 * s, 1.66 * s, 0.09 * s); c.clip(); this.pal(c, this.X(q.x), this.Y(q.y) + (0.95 - up * 0.85) * s, 0.36 * s, 'dig'); c.restore() }
    const b = this.bombOf(q); if (b) { c.save(); c.translate(this.X(q.x) + b.x * s, this.Y(q.y) - b.z * 0.4 * s); this.bomb(c, s * b.s, b.mood); c.restore() }
    this.sweet(c, q, s, false)
  }
  /** One piece of a sod, turned in depth: once it has gone over, its soil shows. */
  private piece(c: C, q: Tile, p: Piece, shape: readonly P2[], s: number) {
    const cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz)
    const turn = (x: number, y: number, z: number): P2 => { const X = x * cz - y * sz, Y = x * sz + y * cz, y1 = Y * cx - z * sx, z1 = Y * sx + z * cx, x2 = X * cy + z1 * sy, z2 = -X * sy + z1 * cy, f = (1 + (p.z + z2) * 0.16) * p.s; return [x2 * f * s, -y1 * f * s] }
    const thick = 0.075, top = shape.map(([x, y]) => turn(x, y, thick)), low = shape.map(([x, y]) => turn(x, y, -thick)), face = cx * cy > 0, path = (o: readonly P2[]) => { c.beginPath(); o.forEach(([x, y], i) => { if (i) c.lineTo(x, y); else c.moveTo(x, y) }); c.closePath() }
    c.save(); c.translate(this.X(q.x) + p.x * s, this.Y(q.y) - p.y * s)
    c.save(); c.translate(p.z * 0.12 * s, p.z * 0.35 * s); c.fillStyle = 'rgba(40,30,10,.18)'; path(low); c.fill(); c.restore()
    c.translate(0, -p.z * 0.3 * s); c.lineJoin = 'round'; c.fillStyle = '#8a5a3c'
    top.forEach((a, i) => { const k = (i + 1) % top.length; path([a, top[k], low[k], low[i]]); c.fill() })
    c.fillStyle = face ? GRASS[q.i % 2].top : '#a87450'; path(face ? top : low); c.fill(); c.strokeStyle = face ? GRASS[0].lit : '#b98a62'; c.lineWidth = 0.022 * s; c.stroke()
    c.restore()
  }
  private pennant(c: C, x: number, y: number, s: number, lean: number, t: number) {
    c.save(); c.translate(x - 0.13 * s, y); c.fillStyle = 'rgba(40,60,20,.25)'; c.beginPath(); c.ellipse(0.03 * s, 0.01 * s, 0.14 * s, 0.05 * s, 0, 0, TAU); c.fill(); c.rotate(lean); c.lineCap = 'round'; c.strokeStyle = '#fff3dc'; c.lineWidth = 0.075 * s; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.66 * s); c.stroke()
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
    c.fillStyle = 'rgba(60,40,20,.2)'; c.beginPath(); c.ellipse(0.02 * s, 0.1 * s, 0.34 * s, 0.22 * s, 0, 0, TAU); c.fill()
    for (const k of [-1, 1]) { c.fillStyle = col; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(k * 0.18 * s, 0); c.lineTo(k * 0.44 * s, -0.19 * s); c.quadraticCurveTo(k * 0.37 * s, 0, k * 0.44 * s, 0.19 * s); c.closePath(); c.fill(); c.globalAlpha = 1; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.02 * s; c.beginPath(); c.moveTo(k * 0.22 * s, 0); c.lineTo(k * 0.4 * s, -0.07 * s); c.moveTo(k * 0.22 * s, 0); c.lineTo(k * 0.4 * s, 0.07 * s); c.stroke() }
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, 0.25 * s, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.05 * s; c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.beginPath(); for (let t = 0.15; t <= 1; t += 0.17) { const a = (k / 4) * TAU + t * 1.7, r = t * 0.22 * s; if (t < 0.2) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r) } c.stroke() }
    c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-0.09 * s, -0.13 * s, 0.07 * s, 0.035 * s, -0.5, 0, TAU); c.fill()
  }
  /** The mole, `r` half as wide as it is, from the middle of its face. */
  private pal(c: C, x: number, y: number, r: number, look: MinesDrawn['look']) {
    const T = this.calm ? 0 : this.now; c.save(); c.translate(x, y); c.rotate(look === 'huh' ? -0.14 : this.calm ? 0 : Math.sin(T * 1.6) * 0.03); c.lineCap = 'round'
    c.fillStyle = '#9d8bc4'; c.beginPath(); c.moveTo(-r, 2.6 * r); c.bezierCurveTo(-1.08 * r, -0.2 * r, -0.95 * r, -1.02 * r, 0, -1.02 * r); c.bezierCurveTo(0.95 * r, -1.02 * r, 1.08 * r, -0.2 * r, r, 2.6 * r); c.fill(); egg(c, -0.3 * r, -0.66 * r, 0.26 * r, 0.12 * r, 'rgba(255,255,255,.35)', -0.4)
    c.fillStyle = '#ffc83d'; box(c, -1.0 * r, 0.62 * r, 2 * r, 0.3 * r, 0.14 * r); c.fill()
    const gx = this.gaze[0] * 0.1 * r, gy = -(this.gaze[1] - 0.3) * 0.1 * r, open = look === 'wait' || look === 'scared' || look === 'huh' || look === 'nod', blink = !this.calm && T % 3.3 < 0.1
    for (const k of [-1, 1]) {
      const ex = k * 0.36 * r, ey = -0.2 * r; egg(c, k * 0.72 * r, 0.24 * r, 0.16 * r, 0.1 * r, '#ff9fc4')
      if (look === 'dizzy') { c.strokeStyle = INK; c.lineWidth = 0.06 * r; c.beginPath(); for (let a = 0.4; a < 9; a += 0.4) { const q = a * 0.022 * r, b = a - T * 5 * k; c.lineTo(ex + Math.cos(b) * q, ey + Math.sin(b) * q) } c.stroke() }
      else if (open && !blink) { const b = look === 'scared' ? 1.2 : 1; egg(c, ex, ey, 0.21 * r * b, 0.24 * r * b, '#fff'); egg(c, ex + gx, ey + gy, 0.14 * r, 0.17 * r, INK); egg(c, ex + gx - 0.05 * r, ey + gy - 0.06 * r, 0.05 * r, 0.05 * r, '#fff') }
      else { c.strokeStyle = INK; c.lineWidth = 0.08 * r; c.beginPath(); if (blink && open) c.arc(ex, ey - 0.08 * r, 0.16 * r, 0.35, Math.PI - 0.35); else c.arc(ex, ey + 0.08 * r, 0.16 * r, Math.PI + 0.35, TAU - 0.35); c.stroke() }
      c.strokeStyle = '#d9694a'; c.lineWidth = 0.07 * r; c.beginPath(); c.arc(ex, ey, 0.31 * r, 0, TAU); c.stroke()
    }
    c.beginPath(); c.moveTo(-0.06 * r, -0.2 * r); c.lineTo(0.06 * r, -0.2 * r); c.stroke(); egg(c, 0, 0.12 * r, 0.17 * r, 0.13 * r, '#ff8fa8'); egg(c, -0.05 * r, 0.08 * r, 0.05 * r, 0.03 * r, 'rgba(255,255,255,.8)')
    c.strokeStyle = '#7c3d62'; c.lineWidth = 0.06 * r
    if (look === 'scared') egg(c, 0, 0.42 * r, 0.09 * r, 0.11 * r, '#8f3a5c'); else if (look === 'dig' || look === 'party' || look === 'proud' || look === 'glad') { c.fillStyle = '#8f3a5c'; c.beginPath(); c.arc(0, 0.34 * r, 0.17 * r, 0, Math.PI); c.fill() } else { c.beginPath(); c.arc(0, 0.28 * r, 0.14 * r, 0.3, Math.PI - 0.3); c.stroke() }
    // Paws on the edge of the hill, or up.
    const up = look === 'dig' ? 1 : look === 'party' ? 0.75 + Math.sin(T * 14) * 0.25 : look === 'huh' ? 0.5 : 0
    for (const k of [-1, 1]) egg(c, k * lerp(0.86, look === 'dig' ? 0.62 : 1.0, up) * r, lerp(0.8, -0.5, up) * r, 0.2 * r, 0.16 * r, '#ffc9b8', k * 0.4)
    c.restore()
  }
  /** A sweet on the board or on its way, and (`kept`) in the basket. */
  private sweet(c: C, q: Tile, s: number, kept: boolean) {
    const w = this.sweetOf(q); if (!w || w.s < 0.02 || kept !== w.way >= 1) return
    const e = ease(w.way), to: P2 = [BASKET[0] - 0.66 + (w.n % 4) * 0.42 + (w.n % 8 > 3 ? 0.12 : 0), BASKET[1] + 0.05 + Math.floor(w.n / 4) * 0.24], x = lerp(q.x, to[0], e), y = lerp(q.y, to[1], out(w.way) * 0.15 + e * 0.85) + Math.sin(w.way * Math.PI) * 1.5
    c.save(); c.translate(this.X(x), this.Y(y)); c.rotate(w.spin + w.way * (1 - w.way) * 8 + e * (w.n * 1.3)); this.candy(c, lerp(s, 0.95 * this.u, e) * w.s * 0.95, SWEETS[w.n % 5]); c.restore()
  }
  /** The front of the basket the sweets you saved are kept in. */
  private basket(c: C) {
    const { u } = this, x = this.X(BASKET[0]), y = this.Y(BASKET[1]) - 0.02 * u
    c.fillStyle = '#d39a5c'; c.beginPath(); c.moveTo(x - 1.16 * u, y); c.quadraticCurveTo(x, y + 0.44 * u, x + 1.16 * u, y); c.lineTo(x + 0.92 * u, y + 0.72 * u); c.quadraticCurveTo(x, y + 1.06 * u, x - 0.92 * u, y + 0.72 * u); c.closePath(); c.fill()
    c.strokeStyle = 'rgba(150,95,45,.75)'; c.lineWidth = 0.055 * u; for (let k = 1; k < 4; k++) { const t = k / 4; c.beginPath(); c.moveTo(x - (1.16 - t * 0.24) * u, y + t * 0.72 * u); c.quadraticCurveTo(x, y + (0.44 + t * 0.62) * u, x + (1.16 - t * 0.24) * u, y + t * 0.72 * u); c.stroke() }
    for (let k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(x + k * 0.25 * u, y + (0.24 - k * k * 0.014) * u); c.lineTo(x + k * 0.2 * u, y + (0.9 - k * k * 0.011) * u); c.stroke() }
    c.strokeStyle = '#eec083'; c.lineWidth = 0.13 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 1.14 * u, y); c.quadraticCurveTo(x, y + 0.44 * u, x + 1.14 * u, y); c.stroke()
  }
}
