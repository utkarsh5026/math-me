import { ball, INK, line, star, type Ctx } from './chaserArt'
import { drawRider } from './checkoutArt'
import { drawPi, LOOKS, type Mood as PalMood } from './stampedeArt'
import { poly } from './show/solids'

/**
 * How everything on Digit span's toy table is drawn, on a canvas in real
 * perspective: the train, the rails, the tunnel, the mountains and the pals. x
 * goes right, y towards you and z up; a wagon is about one unit tall. No state
 * here; what moves and when is in trainShow.ts.
 */
type V = readonly [number, number, number]
export interface View { x: number; y: number; z: number; /** 0 looks straight down, a quarter turn from the side. */ tilt: number; dist: number; /** Pixels to one unit at the point it looks at. */ px: number }

/** A camera that looks at one point. */
export class Lens {
  readonly sin: number
  readonly cos: number
  readonly v: View
  readonly cx: number
  readonly cy: number
  constructor(v: View, w: number, h: number) { this.v = v; this.sin = Math.sin(v.tilt); this.cos = Math.cos(v.tilt); this.cx = w / 2; this.cy = h / 2 }
  p(x: number, y: number, z = 0) {
    const { v } = this, X = x - v.x, Y = y - v.y, Z = z - v.z, f = (v.dist / Math.max(0.4, v.dist - (Y * this.sin + Z * this.cos))) * v.px
    return { x: this.cx + X * f, y: this.cy + (Y * this.cos - Z * this.sin) * f, f }
  }
  sees(at: V, n: V) { const { v } = this; return n[0] * (v.x - at[0]) + n[1] * (v.y + v.dist * this.sin - at[1]) + n[2] * (v.z + v.dist * this.cos - at[2]) > 0 }
}

export type Pair = readonly [face: string, side: string]
/** By place in the row, the colours Digit span has always given its digits. */
export const COATS: readonly Pair[] = [['#8f79ff', '#5a3fd6'], ['#ff8fb8', '#d65a8a'], ['#35d3a2', '#138a66'], ['#ffa76b', '#d6702e'], ['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00']]
/** Chunks: a colour for each three. */
export const TRIOS: readonly Pair[] = [['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00'], ['#ff8fb8', '#d65a8a'], ['#b8f28c', '#7cc24a'], ['#ffa76b', '#d6702e'], ['#c9b8ff', '#9a85e6']]
const FONT = 'Fredoka, Nunito, ui-rounded, system-ui, sans-serif'

// ---------- solids on the rails ----------

/** Where something on the rails is: heading `a`, lifted by `hop`, nose up by `tip`. */
export interface Place { x: number; y: number; a: number; hop: number; tip: number }
type At = (f: number, s: number, z: number) => V
/** From the thing's own space (forward, to its right, up) to the world. */
const local = (o: Place): At => {
  const ux = Math.cos(o.a), uy = Math.sin(o.a), ct = Math.cos(o.tip), st = Math.sin(o.tip)
  return (f, s, z) => { const g = f * ct - z * st; return [o.x + ux * g - uy * s, o.y + uy * g + ux * s, z * ct + f * st + o.hop] }
}
interface Coat { face: string; side: string; top: string }
type Side = 'left' | 'right' | 'front' | 'back' | 'top'
/** A box in the thing's own space, only the faces you can see. Calls `on` with each side face just after it is painted. */
function block(c: Ctx, L: Lens, at: At, f1: number, f2: number, s1: number, s2: number, z1: number, z2: number, col: Coat, round = 0.05, on?: (k: Side) => void) {
  const o = at(0, 0, 0), dir = (f: number, s: number, z: number): V => { const q = at(f, s, z); return [q[0] - o[0], q[1] - o[1], q[2] - o[2]] }
  const F: [Side, V, string, V[]][] = [
    ['front', dir(1, 0, 0), col.side, [at(f2, s1, z1), at(f2, s2, z1), at(f2, s2, z2), at(f2, s1, z2)]], ['back', dir(-1, 0, 0), col.side, [at(f1, s1, z1), at(f1, s2, z1), at(f1, s2, z2), at(f1, s1, z2)]],
    ['top', dir(0, 0, 1), col.top, [at(f1, s1, z2), at(f2, s1, z2), at(f2, s2, z2), at(f1, s2, z2)]],
    ['right', dir(0, 1, 0), col.face, [at(f1, s2, z1), at(f2, s2, z1), at(f2, s2, z2), at(f1, s2, z2)]], ['left', dir(0, -1, 0), col.face, [at(f1, s1, z1), at(f2, s1, z1), at(f2, s1, z2), at(f1, s1, z2)]],
  ]
  for (const [k, n, fill, pts] of F) {
    if (!L.sees(pts[0], n)) continue
    const q = pts.map(p => L.p(...p)); poly(c, q); c.fillStyle = c.strokeStyle = fill; c.lineWidth = q[0].f * round; c.lineJoin = 'round'; c.fill(); c.stroke()
    on?.(k)
  }
}
/** Draws on a side of a box as if it were paper: (0, 0) at a point of it, 100 to one unit, x to the right as you read it and y down. */
function onSide(c: Ctx, L: Lens, at: At, k: 'left' | 'right', f: number, s: number, z: number, go: () => void) {
  const d = k === 'right' ? 1 : -1, e = 0.05, o = L.p(...at(f, s, z)), a = L.p(...at(f + d * e, s, z)), b = L.p(...at(f, s, z - e))
  c.save(); c.transform((a.x - o.x) / e / 100, (a.y - o.y) / e / 100, (b.x - o.x) / e / 100, (b.y - o.y) / e / 100, o.x, o.y); go(); c.restore()
}
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
function wheel(c: Ctx, x: number, y: number, r: number, turn: number, col: string) {
  ball(c, x, y, r, r, INK); ball(c, x, y, r * 0.74, r * 0.74, col)
  c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = INK; c.globalAlpha *= 0.55
  for (let i = 0; i < 2; i++) { c.rotate(Math.PI / 2); c.fillRect(-r * 0.66, -r * 0.09, r * 1.32, r * 0.18) }
  c.restore(); ball(c, x, y, r * 0.24, r * 0.24, INK)
}

// ---------- a wagon ----------

export const LONG = 0.74
export const WIDE = 0.56
/** The middle of a wagon's board, and how tall a digit on it is (its font size), in units. */
export const BOARD_Z = 0.64
export const DIGIT = 0.82
/** What a wagon's board shows. `open` is how far its blind is up, 0 to 1. */
export interface Face { digit: string; open: number; ink?: string; board?: string }
export interface Wagon { coat: Pair; face: Face | null; turn: number; /** What was typed, crossed out over the right digit. */ was?: string; rider?: { look: number; k: number; mood: PalMood } | null; }

export function drawWagon(c: Ctx, L: Lens, o: Place, w: Wagon) {
  const at = local(o), [face, side] = w.coat, H = LONG / 2, W = WIDE / 2
  block(c, L, at, -H + 0.05, H - 0.05, -W + 0.07, W - 0.07, 0.12, 0.24, { face: INK, side: INK, top: INK }, 0.02)
  // The inside shows over the rim, with whoever is riding in it.
  if (w.rider && w.rider.k > 0) {
    const q = L.p(...at(0, 0, 0.6 + 0.42 * w.rider.k)), s = q.f * 0.0088
    c.save(); c.translate(q.x, q.y); c.scale(s, s); drawPi(c, LOOKS[w.rider.look % LOOKS.length], w.rider.mood); c.restore()
  }
  block(c, L, at, -H, H, -W, W, 0.24, 1.06, { face, side, top: w.rider ? 'rgba(0,0,0,0)' : face }, 0.06, k => {
    if (k !== 'left' && k !== 'right') return
    onSide(c, L, at, k, 0, k === 'right' ? W : -W, BOARD_Z, () => {
      rr(c, -H * 100 - 2, 32, LONG * 100 + 4, 10, 3, side)
      c.globalAlpha *= 0.35; rr(c, -H * 100 + 2, -41, LONG * 100 - 4, 5, 2.5, '#ffffff'); c.globalAlpha /= 0.35
      board(c, w.face, side)
      for (const x of [-21, 21]) wheel(c, x, 50, 13.5, (k === 'right' ? 1 : -1) * w.turn, '#fff3d6')
    })
  })
  if (w.was !== undefined) {
    const q = L.p(...at(0, 0, 1.36)), r = Math.max(11, q.f * 0.21)
    c.save(); c.translate(q.x, q.y); rr(c, -r, -r, r * 2, r * 2, r * 0.6, INK); rr(c, -r + 2, -r + 2, r * 2 - 4, r * 2 - 4, r * 0.5, '#fff')
    c.fillStyle = '#8a7fb8'; c.font = `700 ${r * 1.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(w.was || '–', 0, r * 0.1)
    if (w.was) line(c, r * 0.2, '#ff5c5c', () => { c.moveTo(-r * 0.6, r * 0.5); c.lineTo(r * 0.6, -r * 0.5) })
    c.restore()
  }
}
/** The board, behind a striped blind when it has nothing to show. */
function board(c: Ctx, f: Face | null, side: string) {
  const w = 29, h = 32
  rr(c, -w - 2, -h - 2, w * 2 + 4, h * 2 + 4, 10, side)
  const open = f?.open ?? 0
  if (open > 0 && f) {
    rr(c, -w, -h, w * 2, h * 2, 8, f.board ?? '#fffaf0')
    c.fillStyle = f.ink ?? INK; c.font = `700 ${DIGIT * 100}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(f.digit, 0, DIGIT * 100 * 0.35)
  }
  if (open < 1) {
    c.save(); c.beginPath(); c.roundRect(-w, -h, w * 2, h * 2, 8); c.clip()
    const b = h * 2 * (1 - open)
    c.fillStyle = '#ffffff'; c.fillRect(-w, -h, w * 2, b)
    c.fillStyle = side; c.globalAlpha *= 0.4; for (let y = b; y > 0; y -= 13) c.fillRect(-w, -h + y - 6.5, w * 2, 6.5); c.globalAlpha /= 0.4
    c.fillStyle = side; c.fillRect(-w, -h + b - 4, w * 2, 4)
    c.restore()
  }
}

/** The chain between two things on the rails. */
export function coupler(c: Ctx, L: Lens, a: Place, b: Place, back: number, front: number) {
  const p = L.p(...local(a)(-back, 0, 0.2)), q = L.p(...local(b)(front, 0, 0.2))
  line(c, p.f * 0.07, INK, () => { c.moveTo(p.x, p.y); c.lineTo(q.x, q.y) })
}

// ---------- the engine ----------

export const ENGINE = { back: 0.52, front: 0.62 }
export interface Engine { turn: number; t: number; mood: 'ok' | 'happy' | 'shock' | 'cross'; up: number; look: number; /** How far its flag is up: it has one from your first new best on. */ flagUp: number; toot: number; dark: boolean; /** No blinking. */ still: boolean }
export function drawEngine(c: Ctx, L: Lens, o: Place, e: Engine) {
  const at = local(o), red: Coat = { face: '#ff6b6b', side: '#c93f55', top: '#ff9b9b' }, ink: Coat = { face: '#3a2d72', side: INK, top: '#4c3d8c' }, sun: Coat = { face: '#ffc83d', side: '#d99a00', top: '#ffdf85' }
  // Far parts first: seen from its left or its right, and from the front or the back.
  const nose = L.sees(at(0.6, 0, 0.5), [Math.cos(o.a), Math.sin(o.a), 0])
  const boiler = () => {
    block(c, L, at, -0.1, 0.5, -0.19, 0.19, 0.28, 0.72, red, 0.12)
    block(c, L, at, 0.48, 0.56, -0.17, 0.17, 0.3, 0.7, ink, 0.1)
    const lamp = L.p(...at(0.58, 0, 0.52)); if (nose) { ball(c, lamp.x, lamp.y, lamp.f * 0.085, lamp.f * 0.085, INK); ball(c, lamp.x, lamp.y, lamp.f * 0.062, lamp.f * 0.062, '#fff3b0') }
    const dome = L.p(...at(0.08, 0, 0.78)); ball(c, dome.x, dome.y, dome.f * 0.1, dome.f * 0.1, '#d99a00'); ball(c, dome.x - dome.f * 0.015, dome.y - dome.f * 0.02, dome.f * 0.08, dome.f * 0.08, '#ffc83d')
    const g = 1 + e.toot * 0.25
    block(c, L, at, 0.29, 0.42, -0.065, 0.065, 0.74, 0.98 * g, ink, 0.04); block(c, L, at, 0.25, 0.46, -0.11, 0.11, 0.98 * g, 1.07 * g, sun, 0.05)
  }
  const cab = () => {
    block(c, L, at, -0.5, -0.1, -0.27, 0.27, 0.28, 1.04, red, 0.05, k => {
      if (k !== 'left' && k !== 'right') return
      onSide(c, L, at, k, -0.3, k === 'right' ? 0.27 : -0.27, 0.72, () => {
        rr(c, -18, -28, 36, 47, 8, '#c93f55'); c.save(); c.beginPath(); c.roundRect(-16, -26, 32, 43, 7); c.clip(); c.fillStyle = e.dark ? '#ffd98a' : '#cfeeff'; c.fillRect(-20, -30, 40, 60)
        c.translate(0, 47); c.scale(0.62, 0.62); drawRider(c, { mood: e.mood, look: { x: e.look, y: 0.1, shut: !e.still && e.t % 3.7 < 0.13 }, t: e.t, up: e.up, swing: 0, kick: 0, lift: 0 }); c.restore()
      })
    })
    block(c, L, at, -0.58, -0.02, -0.33, 0.33, 1.05, 1.13, sun, 0.05)
    if (e.flagUp > 0) flag(c, L.p(...at(-0.46, 0, 1.13)), e)
  }
  block(c, L, at, -0.52, 0.54, -0.23, 0.23, 0.14, 0.3, ink, 0.04)
  if (nose) { cab(); boiler() } else { boiler(); cab() }
  // The cowcatcher, and the wheels on the side you see.
  block(c, L, at, 0.52, 0.66, -0.2, 0.2, 0.08, 0.2, sun, 0.04)
  for (const k of ['left', 'right'] as const) {
    const s = k === 'right' ? 0.25 : -0.25, d = k === 'right' ? 1 : -1, n = at(0, d, 0), z = at(0, 0, 0)
    if (!L.sees(at(0, s, 0.2), [n[0] - z[0], n[1] - z[1], 0])) continue
    onSide(c, L, at, k, 0, s, 0.17, () => {
      const xs = [-0.3, 0.06, 0.38].map(f => f * d * 100)
      wheel(c, xs[0], -1, 17, d * e.turn, '#ffc83d'); wheel(c, xs[1], 3, 13, d * e.turn * 1.3, '#ffc83d'); wheel(c, xs[2], 3, 13, d * e.turn * 1.3, '#ffc83d')
      const a = d * e.turn, y = Math.sin(a) * 6
      line(c, 5, '#fff3d6', () => { c.moveTo(xs[0] + Math.cos(a) * 6, y); c.lineTo(xs[1] + Math.cos(a) * 6, y + 2) })
    })
  }
}
function flag(c: Ctx, p: { x: number; y: number; f: number }, e: Engine) {
  const u = p.f * 0.01, h = 74 * e.flagUp
  c.save(); c.translate(p.x, p.y); c.scale(u, u)
  line(c, 5, INK, () => { c.moveTo(0, 0); c.lineTo(0, -h) }); ball(c, 0, -h, 5, 5, '#ffc83d')
  const wave = (x: number) => Math.sin(e.t * 5 - x * 0.09) * 3.4 * (x / 46)
  c.beginPath(); for (let x = 0; x <= 48; x += 8) c.lineTo(x, -h + 4 + wave(x)); for (let x = 48; x >= 0; x -= 8) c.lineTo(x, -h + 38 + wave(x)); c.closePath()
  c.fillStyle = '#ffc83d'; c.strokeStyle = INK; c.lineWidth = 3.5; c.lineJoin = 'round'; c.stroke(); c.fill()
  // A star and never the number: a digit up there would be one more to keep out of your head.
  c.translate(24, -h + 21 + wave(24)); star(c, 14, '#ffffff')
  c.restore()
}

// ---------- rails and tunnels ----------

/** Rails along a path from s1 to s2. */
export function rails(c: Ctx, L: Lens, path: (s: number) => { x: number; y: number; a: number }, s1: number, s2: number, dark: boolean) {
  const n = Math.max(2, Math.ceil((s2 - s1) / 0.24)), across = (s: number, o: number) => { const p = path(s); return L.p(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, 0) }
  const bed: { x: number; y: number }[] = []; for (let i = 0; i <= n; i++) bed.push(across(s1 + ((s2 - s1) * i) / n, 0.42)); for (let i = n; i >= 0; i--) bed.push(across(s1 + ((s2 - s1) * i) / n, -0.42))
  poly(c, bed); c.fillStyle = dark ? '#6b5a55' : '#d9c7a8'; c.fill()
  for (let i = 0; i <= n; i++) { const s = s1 + ((s2 - s1) * i) / n, a = across(s, 0.36), b = across(s, -0.36); line(c, a.f * 0.09, dark ? '#3e2f2c' : '#a5764c', () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }) }
  for (const o of [-0.22, 0.22]) line(c, L.p(0, 0).f * 0.05, dark ? '#b9b0c8' : '#7d7596', () => { for (let i = 0; i <= n; i++) { const p = across(s1 + ((s2 - s1) * i) / n, o); c[i ? 'lineTo' : 'moveTo'](p.x, p.y) } })
}

const STONE: Coat = { face: '#d8cbe8', side: '#a997c4', top: '#efe6fa' }
const STONE_D: Coat = { face: '#8d7f9e', side: '#665a78', top: '#a396b5' }
/** The opening of a tunnel in a rock face at (x, y), as points on the canvas. */
export const arch = (L: Lens, x: number, y: number) => [[-0.5, 0], [-0.5, 1.1], [-0.3, 1.34], [0.3, 1.34], [0.5, 1.1], [0.5, 0]].map(([a, z]) => L.p(x + a, y, z))
/** The dark way in. */
export function tunnel(c: Ctx, L: Lens, x: number, y: number) { poly(c, arch(L, x, y)); c.fillStyle = '#2b1f3d'; c.fill() }
/** The stone gate round it, with a lamp that is lit while the train is near. */
export function gate(c: Ctx, L: Lens, x: number, y: number, dark: boolean, lit: boolean) {
  const at = local({ x, y, a: Math.PI / 2, hop: 0, tip: 0 }), S = dark ? STONE_D : STONE
  for (const d of [-1, 1]) block(c, L, at, -0.13, 0.13, d * 0.6 - 0.12, d * 0.6 + 0.12, 0, 1.36, S, 0.04)
  block(c, L, at, -0.17, 0.17, -0.78, 0.78, 1.36, 1.62, S, 0.05)
  const l = L.p(x, y + 0.18, 1.49); ball(c, l.x, l.y, l.f * 0.1, l.f * 0.1, INK); ball(c, l.x, l.y, l.f * 0.075, l.f * 0.075, lit ? '#ffe27a' : '#8f79ff')
}

// ---------- scenery ----------

export function tree(c: Ctx, L: Lens, x: number, y: number, k: number, dark: boolean, size = 1) {
  const p = L.p(x, y, 0), u = p.f * 0.01 * size, g = dark ? ['#3f7a5c', '#2f5f49'] : ['#5fd08a', '#3aa868']
  c.save(); c.translate(p.x, p.y); c.scale(u, u); ball(c, 0, 0, 26, 8, '#00000022')
  rr(c, -5, -26, 10, 27, 4, dark ? '#5a4038' : '#a5764c')
  if (k % 2) for (let i = 0; i < 3; i++) { const y0 = -20 - i * 24, w = 32 - i * 7; c.beginPath(); c.moveTo(-w, y0); c.quadraticCurveTo(0, y0 + 9, w, y0); c.lineTo(0, y0 - 42); c.closePath(); c.fillStyle = i % 2 ? g[0] : g[1]; c.fill() }
  else { ball(c, 0, -52, 32, 32, g[1]); ball(c, -3, -56, 27, 26, g[0]); ball(c, -11, -66, 8, 6, '#ffffff44') }
  c.restore()
}
export function pal(c: Ctx, L: Lens, x: number, y: number, z: number, look: number, mood: PalMood, hop: number, size = 0.95, turn = 0) {
  const p = L.p(x, y, z), g = L.p(x, y, z + hop), u = p.f * 0.01 * size
  ball(c, p.x, p.y, u * 26 * (1 - Math.min(0.5, hop)), u * 7, '#00000026')
  c.save(); c.translate(g.x, g.y); c.scale(u, u); c.rotate(turn)
  for (const d of [-1, 1]) ball(c, d * 11, -2, 8, 5, LOOKS[look % LOOKS.length].col[1])
  c.translate(0, -3); drawPi(c, LOOKS[look % LOOKS.length], mood); c.restore()
}
/** A range of rock with its foot on the ground at depth y, from x1 to x2: at least `cliff` tall everywhere, with peaks up to `top`, and snow on the high ones. */
export function mountain(c: Ctx, L: Lens, x1: number, x2: number, y: number, top: number, cliff: number, col: Pair, snow: string, seed = 0) {
  const wide = x2 - x1, peaks = Math.max(1, Math.round(wide / 2.6)), pts: { x: number; y: number }[] = []
  const hi = (k: number) => { const u = k * peaks + seed * 0.13, i = Math.floor(u), f = Math.abs(u - i - 0.5) * 2, tall = 0.62 + 0.38 * Math.abs(Math.sin(i * 2.3 + seed)); return cliff + (top - cliff) * tall * (1 - f ** 1.5) * Math.min(1, k * 9, (1 - k) * 9) }
  const N = peaks * 10; for (let i = 0; i <= N; i++) pts.push(L.p(x1 + wide * (i / N), y, hi(i / N)))
  const a = L.p(x1, y, 0), b = L.p(x2, y, 0), shape = () => { c.beginPath(); c.moveTo(a.x, a.y); pts.forEach(p => c.lineTo(p.x, p.y)); c.lineTo(b.x, b.y); c.closePath() }
  c.lineJoin = 'round'; shape(); c.fillStyle = c.strokeStyle = col[1]; c.lineWidth = a.f * 0.14; c.stroke(); c.fill(); c.save(); shape(); c.clip()
  c.save(); c.translate(-a.f * 0.16, a.f * 0.12); shape(); c.fillStyle = col[0]; c.fill(); c.restore()
  // Snow lies above a jagged line, and a few cracks give the rock a grain.
  const line0 = cliff + (top - cliff) * 0.5, M = peaks * 8
  c.beginPath(); c.moveTo(a.x - 20, -999); for (let i = 0; i <= M; i++) { const p = L.p(x1 + wide * (i / M), y, line0 + (i % 2 ? -0.13 : 0.1)); c.lineTo(p.x, p.y) } c.lineTo(b.x + 20, -999); c.closePath(); c.fillStyle = snow; c.fill()
  for (let i = 1; i < peaks * 3; i++) { const p = L.p(x1 + (wide * i) / (peaks * 3), y, 0.35 + ((i * 7) % 5) * 0.2); c.globalAlpha = 0.5; c.fillStyle = col[1]; c.beginPath(); c.roundRect(p.x, p.y, p.f * 0.34, p.f * 0.07, p.f * 0.035); c.fill(); c.globalAlpha = 1 }
  c.restore()
}

/** The train you are remembering, small, at the top: a wagon for each digit, bright once it has passed. `fresh` is the newest wagon, still landing (0 to 1). */
export function strip(c: Ctx, w: number, coats: readonly Pair[], gaps: readonly number[], passed: number, fresh: number, dark: boolean) {
  const n = coats.length, size = Math.min(17, (w - 60) / (n + 1.6)), step = size + 3, wide = (n + 1) * step + gaps[n - 1], x0 = (w - wide) / 2, y = 13
  c.save(); c.fillStyle = dark ? '#2a1f5c66' : '#ffffffb8'; c.beginPath(); c.roundRect(x0 - 11, y - 6, wide + 20, size + 13, 12); c.fill()
  const car = (x: number, up: number, face: string, side: string) => { c.fillStyle = side; c.beginPath(); c.roundRect(x, y + up, size, size, 4.5); c.fill(); c.fillStyle = face; c.beginPath(); c.roundRect(x, y + up, size, size * 0.8, 4); c.fill() }
  car(x0, 0, '#ff6b6b', '#c93f55'); c.fillStyle = '#ffc83d'; c.fillRect(x0 + size * 0.2, y - size * 0.24, size * 0.26, size * 0.28)
  coats.forEach(([face, side], i) => {
    const last = i === n - 1 ? fresh : 1, up = -(1 - last) * 26 + (last > 0.75 && last < 1 ? Math.sin((last - 0.75) * 12.6) * -3 : 0)
    c.globalAlpha = last < 0.2 ? last * 5 : 1
    if (i < passed) car(x0 + (i + 1) * step + gaps[i], up, face, side); else car(x0 + (i + 1) * step + gaps[i], up, dark ? '#8d82b8' : '#ddd3f5', dark ? '#6a5f94' : '#bfb2e2')
  })
  c.restore()
}
