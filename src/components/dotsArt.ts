import { ball, INK, line, type Ctx } from './chaserArt'
import { clamp, lerp } from './show/clock'
import { DOT_COLOURS, SHAPES } from './Prism'

/**
 * Dots' lantern and everything round it, drawn on a canvas: the glass lantern
 * with a room for every colour, the fireflies, the cards and the meadow. A
 * colour always has the same place (its wedge, on a card and in the lantern)
 * and the same shape, so it can be read without seeing the colour. Nothing
 * here knows the rules; dotsShow.ts decides who is where.
 */
export type V3 = readonly [number, number, number]
type RGB = readonly [number, number, number]
export const TAU = Math.PI * 2
export const rgb = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as unknown as RGB
const mix = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
const css = (a: RGB, o = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${o})`
const WHITE: RGB = [255, 255, 255], GOLD: RGB = [255, 222, 130]
export const HUE = DOT_COLOURS.map(c => ({ face: rgb(c.face), side: rgb(c.side), pale: mix(rgb(c.face), WHITE, 0.62), hex: c.face, dark: c.side }))

// ---------- a shape for every colour ----------

/** The outline of colour i's shape round (0, 0), about r each way (its lines are in Prism.tsx, which draws it as SVG). */
export function shape(c: Ctx, i: number, r: number) {
  c.beginPath()
  for (const [op, ...n] of SHAPES[i].lines) { const v = n.map(x => x * r); if (op === 'M') c.moveTo(v[0], v[1]); else if (op === 'L') c.lineTo(v[0], v[1]); else c.bezierCurveTo(v[0], v[1], v[2], v[3], v[4], v[5]) }
  c.closePath()
}
/** The shape filled, with a soft-cornered edge. */
export function mark(c: Ctx, i: number, r: number, fill: string, edge: string, w = r * 0.42) {
  c.lineJoin = 'round'; shape(c, i, r); c.strokeStyle = edge; c.lineWidth = w; c.stroke(); c.fillStyle = fill; c.fill()
}

// ---------- places ----------

/** Corner i of a k-sided tile, and a spot in the middle of colour i's wedge, `out` radii from the centre. */
export const corner = (k: number, i: number, r: number): [number, number] => { const a = -Math.PI / 2 + (TAU * i) / k; return [Math.cos(a) * r, Math.sin(a) * r] }
export const middle = (k: number, i: number, r: number): [number, number] => { const a = -Math.PI / 2 + (TAU * (i + 0.5)) / k; return [Math.cos(a) * r, Math.sin(a) * r] }
/** How far out a wedge's shape sits: narrower wedges need theirs nearer the edge. */
export const seat = (k: number) => 0.62 * Math.cos(Math.PI / k) + 0.05

// ---------- cards ----------

const poly = (c: Ctx, pts: readonly (readonly [number, number])[], dy = 0) => { c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y + dy)); c.closePath() }
/** A card, flat to you, R across. `spent` is one whose light has gone up: its colours stay as a tint, to take back. */
export function drawCard(c: Ctx, k: number, mask: number, R: number, spent: boolean, dark: boolean) {
  const v = Array.from({ length: k }, (_, i) => corner(k, i, R)), frame = dark ? '#efe9ff' : '#ffffff'
  c.lineJoin = 'round'
  poly(c, v, R * 0.17); c.fillStyle = c.strokeStyle = dark ? '#8f7fb8' : '#b9a3d6'; c.lineWidth = R * 0.22; c.fill(); c.stroke()
  poly(c, v); c.fillStyle = c.strokeStyle = frame; c.lineWidth = R * 0.2; c.fill(); c.stroke()
  for (let i = 0; i < k; i++) {
    const on = (mask >> i) & 1, h = HUE[i], a = v[i], b = v[(i + 1) % k], in3 = (p: readonly [number, number]): [number, number] => { const m = middle(k, i, R * 0.5); return [m[0] + (p[0] - m[0]) * 0.93, m[1] + (p[1] - m[1]) * 0.93] }
    const O = in3([0, 0]), A = in3(a), B = in3(b)
    poly(c, [O, A, B]); c.fillStyle = !on ? (dark ? '#d8cfec' : '#f0eafa') : spent ? css(mix(h.face, WHITE, 0.72)) : h.hex; c.fill()
    if (!on) continue
    // A cut edge: the rim side catches the light, the other half is a shade deeper.
    if (!spent) {
      const M: [number, number] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]
      poly(c, [O, M, B]); c.fillStyle = css(h.side, 0.2); c.fill()
      poly(c, [A, B, [lerp(B[0], O[0], 0.17), lerp(B[1], O[1], 0.17)], [lerp(A[0], O[0], 0.17), lerp(A[1], O[1], 0.17)]]); c.fillStyle = 'rgba(255,255,255,0.34)'; c.fill()
    }
    const [x, y] = middle(k, i, R * seat(k)); c.save(); c.translate(x, y); mark(c, i, R * 0.135, spent ? css(h.face, 0.75) : '#fff', spent ? css(mix(h.face, WHITE, 0.72)) : css(h.side, 0.75), R * 0.07); c.restore()
  }
}

/** The shadow a card throws on the grass. */
export function drawShade(c: Ctx, k: number, x: number, y: number, R: number, dark = 0.3) {
  poly(c, Array.from({ length: k }, (_, i) => { const [a, b] = corner(k, i, R * 1.24); return [x + a, y + b] as const })); c.fillStyle = '#3a1238'
  c.save(); c.globalAlpha *= dark; c.fill(); c.restore()
}

// ---------- the lantern ----------

export interface Facet { pts: V3[]; n: V3; at: V3; /** Whose light shows in it, or -1. */ c: number; part: 'front' | 'back' | 'side' }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** A flat face of a solid that has (0, 0, -8) inside it, its normal pointing out. */
function facet(pts: V3[], c: number, part: Facet['part']): Facet {
  const at = pts.reduce<V3>((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0])
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])))
  if (dot(n, sub(at, [0, 0, -8])) < 0) n = [-n[0], -n[1], -n[2]]
  return { pts, n, at, c, part }
}
/** A lantern with k rooms: glass front and back, and metal sides. */
export function lantern(k: number, R: number, deep: number): Facet[] {
  const out: Facet[] = [], z = deep * R, v3 = (p: [number, number], h: number): V3 => [p[0], p[1], h]
  for (let i = 0; i < k; i++) {
    const C = corner(k, i, R), D = corner(k, i + 1, R)
    out.push(facet([[0, 0, z], v3(C, z), v3(D, z)], i, 'front'), facet([v3(C, z), v3(D, z), v3(D, -z), v3(C, -z)], i, 'side'), facet([[0, 0, -z], v3(C, -z), v3(D, -z)], i, 'back'))
  }
  return out
}

/** How the lantern is turned, where it hangs and how big it is drawn. */
export class Pose3 {
  x = 0; y = 0; yaw = 0; nod = 0; roll = 0; size = 1
  private static readonly D = 460
  turn(v: V3): V3 {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cx = Math.cos(this.nod), sx = Math.sin(this.nod), cz = Math.cos(this.roll), sz = Math.sin(this.roll)
    const x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy, y = v[1] * cx - z * sx, w = v[1] * sx + z * cx
    return [x * cz - y * sz, x * sz + y * cz, w]
  }
  p(v: V3) { const q = this.turn(v), f = (Pose3.D / (Pose3.D - q[2])) * this.size; return { x: this.x + q[0] * f, y: this.y + q[1] * f, f } }
  sees(f: Facet) { return dot(this.turn(f.n), sub([0, 0, Pose3.D], this.turn(f.at))) > 0 }
  /** Draws flat on the lantern's own plane at height z, with (0, 0) at a spot of it. */
  on(c: Ctx, x: number, y: number, z: number, go: () => void) {
    const o = this.p([x, y, z]), a = this.p([x + 1, y, z]), b = this.p([x, y + 1, z])
    c.save(); c.transform(a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y, o.x, o.y); go(); c.restore()
  }
}

const SUN = unit([-0.45, -0.75, 0.6]), HALF = unit([-0.24, -0.4, 0.95])
/** Glass with nobody behind it, from its shaded side to its bright one, and the metal round it. */
const GLASS = { light: [rgb('#f7e6c4'), rgb('#fffbee')], dark: [rgb('#7d6a66'), rgb('#cbb8a4')] } as const, METAL = [rgb('#a8672a'), rgb('#ffd98a')] as const
/** How lit each room is and how white it flashes, 0 to 1 each. */
export interface Lights { lit: readonly number[]; flash: readonly number[]; /** White light in the whole lantern. */ all: number; /** Everybody is out and it glows by itself. */ warm: number }

/** Paints the faces of the lantern that look at you. */
export function drawLantern(c: Ctx, fs: readonly Facet[], pose: Pose3, dark: boolean, l: Lights) {
  const [lo, hi] = GLASS[dark ? 'dark' : 'light']
  c.lineJoin = 'round'
  for (const f of fs) {
    if (!pose.sees(f)) continue
    const n = pose.turn(f.n), side = f.part === 'side', s = clamp(side ? 0.42 + 0.62 * dot(n, SUN) : 0.3 + 0.86 * dot(n, SUN), 0, 1), glint = clamp((dot(n, HALF) - 0.955) / 0.045, 0, 1)
    let col = side ? mix(METAL[0], METAL[1], s) : mix(lo, hi, s)
    if (!side) {
      const h = HUE[f.c], on = l.lit[f.c] ?? 0
      if (on > 0) col = mix(col, s < 0.45 ? mix(h.side, h.face, 0.45 + s * 1.22) : mix(h.face, h.pale, (s - 0.45) * 1.1), Math.min(1, on))
      col = mix(mix(col, GOLD, l.warm), WHITE, Math.min(1, Math.max(l.flash[f.c] ?? 0, l.all)))
    }
    col = mix(col, WHITE, glint * (side ? 0.8 : 0.35))
    poly(c, f.pts.map(p => { const q = pose.p(p); return [q.x, q.y] as const })); c.fillStyle = c.strokeStyle = css(col, f.part === 'back' ? 0.85 : 1); c.lineWidth = 0.9; c.fill(); c.stroke()
  }
}

// ---------- the fireflies ----------

export interface BugPose { t: number; /** Wings: how fast they beat. */ fly?: number; mood?: 'sit' | 'fly' | 'love' | 'alone' | 'wave'; lx?: number; ly?: number; shut?: boolean }
/** A firefly whose body is its colour's shape, about 26 across, round (0, 0). Every kind has its own face. */
export function drawBug(c: Ctx, i: number, p: BugPose) {
  const h = HUE[i], r = 12.5, beat = p.fly ? Math.sin(p.t * 46) : Math.sin(p.t * 2 + i) * 0.12, m = p.mood ?? 'sit', ax = i === 5 ? -5 : 0
  for (const d of [-1, 1]) {
    c.save(); c.translate(d * 6, -4); c.rotate(d * (p.fly ? 0.5 + beat * 0.55 : 0.95 + beat)); c.fillStyle = 'rgba(255,255,255,0.86)'; c.strokeStyle = css(h.side, 0.4); c.lineWidth = 0.8
    c.beginPath(); c.ellipse(0, -11, 5.6, 11, d * 0.2, 0, TAU); c.fill(); c.stroke(); c.restore()
    line(c, 1.7, h.dark, () => { c.moveTo(d * 3, -10); c.quadraticCurveTo(d * 4, -17, d * 8, -18 + Math.sin(p.t * 5 + d) * 0.8) }); ball(c, d * 8, -18 + Math.sin(p.t * 5 + d) * 0.8, 2, 2, h.dark)
    if (!p.fly) line(c, 2.4, h.dark, () => { c.moveTo(d * 4, 8); c.lineTo(d * 4.6 + Math.sin(p.t * 6 + d * 2 + i) * 1.2, 14.5) })
    if (m === 'wave' || m === 'love') line(c, 2.4, h.dark, () => { c.moveTo(ax + d * 9, 1); c.lineTo(ax + d * 15, -4 + Math.sin(p.t * 13 + d) * (m === 'wave' ? 4 : 1)) })
  }
  mark(c, i, r, h.hex, h.dark, 3.4); c.save(); shape(c, i, r); c.clip(); ball(c, -4, -7, 7, 5, 'rgba(255,255,255,0.32)'); c.restore()
  // Faces: rosy cheeks, a tongue, freckles, one tooth, lashes and a sideways grin. Nobody frowns or sulks, however small they are drawn.
  const y = [-2, 2, 0, -1, 2.5, 0][i], x0 = i === 5 ? -5 : 0, e = [2.9, 2.6, 2.9, 3.1, 3, 2.5][i], gap = i === 5 ? 3.4 : 4, lx = (p.lx ?? 0) * 1.1, ly = (p.ly ?? 0) * 1.1
  for (const d of [-1, 1]) {
    const x = x0 + d * gap
    if (p.shut || m === 'love') { line(c, 1.5, INK, () => { const q = m === 'love' ? -2 : 1.6; c.moveTo(x - 2.3, y); c.quadraticCurveTo(x, y + q, x + 2.3, y) }); continue }
    ball(c, x, y, e, e, '#fff'); ball(c, x + lx, y + ly, e * 0.6, e * 0.6, INK); ball(c, x + lx - 0.6, y + ly - 0.7, 0.7, 0.7, '#fff')
    if (i === 4) line(c, 0.9, INK, () => { for (const a of [-0.15, 0.4]) { c.moveTo(x + d * 2.9 * Math.cos(a), y - 2.9 * Math.sin(a)); c.quadraticCurveTo(x + d * 4, y - 3.2 * Math.sin(a), x + d * 4.5, y - 4 * Math.sin(a) - 1) } })
  }
  const my = y + 4.4
  if (m === 'alone') ball(c, x0, my + 0.6, 1.5, 1.7, INK)
  else if (i === 1) { c.beginPath(); c.moveTo(-2.6, my - 0.8); c.lineTo(2.6, my - 0.8); c.quadraticCurveTo(2.2, my + 2.9, 0, my + 2.9); c.quadraticCurveTo(-2.2, my + 2.9, -2.6, my - 0.8); c.fillStyle = INK; c.fill(); ball(c, 0, my + 1.8, 1.4, 0.9, '#ff8fa3') }
  else line(c, 1.5, INK, () => { c.moveTo(x0 - 2.2, my - 0.4); c.quadraticCurveTo(x0 + (i === 5 ? 1 : 0), my + 2.4, x0 + 2.2, my - 0.4) })
  if (i === 3 && m !== 'alone') { c.fillStyle = '#fff'; c.fillRect(-1, my + 0.4, 2, 1.8) }
  if (i === 0 || i === 2) for (const d of [-1, 1]) ball(c, d * 7, my - 1, 1.6, 1, 'rgba(255,255,255,0.45)')
}

// ---------- where it hangs ----------

const down = (c: Ctx, y0: number, y1: number, stops: readonly string[]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g }
const spot = (c: Ctx, x: number, y: number, r: number, col: string, off: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, off); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
const some = (seed: number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }

/** The evening behind the lantern, painted once, a little wider than the stage because it slides as you look round. */
export function paintSky(c: Ctx, dark: boolean, W: number, table: number) {
  const x0 = -24, w = W + 48, r = some(7)
  c.fillStyle = down(c, 0, table, dark ? ['#4b3350', '#8a4f5e', '#c47a5c'] : ['#ffd1c0', '#ffe3b4', '#fff3cf']); c.fillRect(x0, -24, w, table + 40)
  spot(c, 262, 138, 120, dark ? 'rgba(255,190,120,0.55)' : 'rgba(255,255,240,0.95)', 'rgba(255,220,160,0)'); ball(c, 262, 140, 19, 19, dark ? '#ffcf8a' : '#fffbe6')
  for (const [x, y, k] of [[52, 74, 1], [318, 82, 0.8]] as const) for (const [a, b, q] of [[-15, 2, 9], [0, -3, 13], [15, 2, 10], [28, 4, 6]]) ball(c, x + a * k, y + b * k, q * k * 1.25, q * k * 0.72, dark ? 'rgba(255,200,180,0.2)' : 'rgba(255,255,255,0.7)')
  for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,0.5)'; const s = r() * 1.6; c.fillRect(x0 + r() * w, r() * 120, s, s) }
  spot(c, 180, 110, 150, dark ? 'rgba(255,246,214,0.24)' : 'rgba(255,246,214,0.4)', 'rgba(255,246,214,0)')
}
/** Two rows of hills, each on its own sheet so the near one slides past the far one. */
export function paintHill(c: Ctx, near: boolean, dark: boolean, W: number, table: number) {
  const [y, h, col] = near ? [184, 30, dark ? '#55564c' : '#b4d489'] as const : [166, 34, dark ? '#6d5a58' : '#d3dfa0'] as const, x0 = -40
  const top = (x: number) => y - h * 0.5 * (Math.sin(x / 62 + y) + 0.4)
  if (!near) for (const x of [28, 44, 300, 322, 338]) { const q = 5 + (x % 7) * 0.6; line(c, 2, dark ? '#4c3f40' : '#a98d5c', () => { c.moveTo(x, top(x) + 2); c.lineTo(x, top(x) - q) }); ball(c, x, top(x) - q - 3, q * 0.8, q, dark ? '#5b5a4a' : '#b7cf7c') }
  c.fillStyle = col; c.beginPath(); c.moveTo(x0, table + 14); for (let x = x0; x <= W + 40; x += 8) c.lineTo(x, top(x)); c.lineTo(W + 40, table + 14); c.fill()
}
/** The meadow the cards lie on, painted once. */
export function paintMeadow(c: Ctx, dark: boolean, W: number, H: number, y: number) {
  const r = some(23)
  c.fillStyle = down(c, y, H, dark ? ['#4f6a45', '#36503a'] : ['#8fc46c', '#5f9d55']); c.beginPath(); c.moveTo(0, H); c.lineTo(0, y + 5); c.quadraticCurveTo(W / 2, y - 8, W, y + 5); c.lineTo(W, H); c.fill()
  for (let i = 0; i < 90; i++) { const x = r() * W, a = y + 4 + r() * (H - y), k = 0.6 + ((a - y) / (H - y)) * 0.8; line(c, 1.5 * k, dark ? 'rgba(150,190,120,0.3)' : 'rgba(60,120,60,0.26)', () => { c.moveTo(x - 3 * k, a); c.lineTo(x - 1.4 * k, a - 6 * k); c.moveTo(x + 2 * k, a); c.lineTo(x + 2.6 * k, a - 7 * k) }) }
  for (const [x, a] of [[14, y + 22], [342, y + 30], [22, H - 24], [336, H - 18], [350, H - 120], [9, H - 140]]) { for (let j = 0; j < 5; j++) ball(c, x + Math.cos(j * 1.257) * 3.4, a + Math.sin(j * 1.257) * 3.4, 2.4, 2.4, dark ? '#e6cfe0' : '#fff'); ball(c, x, a, 2, 2, '#ffc83d') }
}
/** The branch the lantern hangs from, in front of the sky. */
export function paintBranch(c: Ctx, dark: boolean) {
  c.translate(0, 15)
  const bark = dark ? '#5d4236' : '#9a6b46', edge = dark ? '#432e27' : '#7a5233', leaf = dark ? ['#5f7f4c', '#4d6b42'] : ['#8ccf63', '#6ab14e']
  c.lineCap = 'round'; for (const [w, col, dy] of [[15, edge, 2], [13, bark, 0]] as const) line(c, w, col, () => { c.moveTo(-30, 8 + dy); c.quadraticCurveTo(140, 22 + dy, 262, 10 + dy) })
  line(c, 7, bark, () => { c.moveTo(250, 11); c.quadraticCurveTo(300, 8, 330, -14) }); line(c, 5, bark, () => { c.moveTo(60, 14); c.quadraticCurveTo(80, 34, 74, 44) })
  for (const [x, y, a, s] of [[74, 44, 1.2, 1], [66, 40, 2.4, 0.9], [262, 14, 0.5, 1.1], [276, 6, -0.4, 1], [300, 2, 0.6, 1], [18, 4, -0.8, 1.1], [30, 16, 1.3, 1], [2, 14, 1.9, 1.2], [318, -4, 1, 1.1], [334, 4, 0.7, 1]]) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.fillStyle = leaf[0]; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(11, -9, 24, 0); c.quadraticCurveTo(11, 9, 0, 0); c.fill(); line(c, 1.2, leaf[1], () => { c.moveTo(2, 0); c.lineTo(20, 0) }); c.restore() }
}
