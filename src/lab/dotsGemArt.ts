import { ball, INK, line, type Ctx } from '../components/chaserArt'
import { clamp, lerp } from '../components/show/clock'
import { DOT_COLOURS } from '../components/Prism'

/**
 * Lab: everything Dots' three gems are drawn with (docs/feel, Dots). A colour
 * always has the same place (its wedge, as on the cards) and the same shape,
 * so it can be read without seeing the colour. Nothing here knows the rules.
 */
export type Look = 'cut' | 'face' | 'bugs'
export type V3 = readonly [number, number, number]
type RGB = readonly [number, number, number]
export const TAU = Math.PI * 2
export const rgb = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as unknown as RGB
const mix = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
const css = (a: RGB, o = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${o})`
const WHITE: RGB = [255, 255, 255]
export const HUE = DOT_COLOURS.map(c => ({ face: rgb(c.face), side: rgb(c.side), pale: mix(rgb(c.face), WHITE, 0.62), hex: c.face, dark: c.side }))

// ---------- a shape for every colour ----------

export const SHAPES = ['heart', 'triangle', 'star', 'square', 'drop', 'moon'] as const
/** The outline of colour i's shape round (0, 0), about r each way. */
export function shape(c: Ctx, i: number, r: number) {
  c.beginPath()
  if (i === 0) { c.moveTo(0, r * 0.92); c.bezierCurveTo(-r * 1.5, -r * 0.05, -r * 0.85, -r * 1.2, 0, -r * 0.42); c.bezierCurveTo(r * 0.85, -r * 1.2, r * 1.5, -r * 0.05, 0, r * 0.92) }
  else if (i === 1) { c.moveTo(0, -r); c.lineTo(r * 1.02, r * 0.78); c.lineTo(-r * 1.02, r * 0.78) }
  else if (i === 2) for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 5, q = j % 2 ? r * 0.52 : r * 1.12; c[j ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) }
  else if (i === 3) c.rect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64)
  else if (i === 4) { c.moveTo(0, -r * 1.15); c.bezierCurveTo(r * 0.35, -r * 0.5, r * 0.85, -r * 0.1, r * 0.85, r * 0.3); c.arc(0, r * 0.3, r * 0.85, 0, Math.PI); c.bezierCurveTo(-r * 0.85, -r * 0.1, -r * 0.35, -r * 0.5, 0, -r * 1.15) }
  else { c.arc(-r * 0.1, 0, r, -0.95, 0.95, true); c.quadraticCurveTo(r * -0.25, 0, r * 0.48, -r * 0.81) }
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
export function drawCard(c: Ctx, k: number, mask: number, R: number, spent: boolean, shapes: boolean, dark: boolean) {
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
    if (shapes) { const [x, y] = middle(k, i, R * seat(k)); c.save(); c.translate(x, y); mark(c, i, R * 0.135, spent ? css(h.face, 0.75) : '#fff', spent ? css(mix(h.face, WHITE, 0.72)) : css(h.side, 0.75), R * 0.07); c.restore() }
  }
}

// ---------- the solid gem ----------

export interface Facet { pts: V3[]; n: V3; at: V3; /** Whose light shows in it, or -1. */ c: number; part: 'table' | 'crown' | 'back' | 'side' }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** A flat face of a solid that has (0, 0, -8) inside it, its normal pointing out. */
function facet(pts: V3[], c: number, part: Facet['part'], lean?: V3): Facet {
  const at = pts.reduce<V3>((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0])
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])))
  if (dot(n, sub(at, [0, 0, -8])) < 0) n = [-n[0], -n[1], -n[2]]
  return { pts, n: lean ? unit([n[0] + lean[0], n[1] + lean[1], n[2] + lean[2]]) : n, at, c, part }
}
/** A brilliant cut with k sides. Its flat top, `top` radii wide, looks at you, and wedge i is where colour i is on the cards. */
export function cutGem(k: number, R: number, top: number, rise: number, deep: number): Facet[] {
  const out: Facet[] = [], z = rise * R, cos = Math.cos(Math.PI / k), v3 = (p: [number, number], h: number): V3 => [p[0], p[1], h]
  for (let i = 0; i < k; i++) {
    const T = v3(corner(k, i, top * R), z), U = v3(corner(k, i + 1, top * R), z), C = v3(corner(k, i, R), 0), D = v3(corner(k, i + 1, R), 0)
    const M = v3(middle(k, i, R * cos * ((top + 1) / 2 + 0.05)), z * 0.62), E = v3(middle(k, i, R * cos * 1.03), 0), O: V3 = [0, 0, z], tip: V3 = [0, 0, -deep * R], H = v3(middle(k, i, top * R * cos), z)
    const a = middle(k, i, 1), t = corner(k, i, 1), u = corner(k, i + 1, 1)
    // The flat top is one plane, but you look through it at the facets below, so each part catches the light its own way.
    out.push(facet([O, T, H], i, 'table', [t[0] * 0.5 - a[0] * 0.3, t[1] * 0.5 - a[1] * 0.3, 0]), facet([O, H, U], i, 'table', [u[0] * 0.5 - a[0] * 0.3, u[1] * 0.5 - a[1] * 0.3, 0]))
    out.push(facet([T, M, U], i, 'crown'), facet([U, D, M], i, 'crown'), facet([D, E, M], i, 'crown'), facet([E, C, M], i, 'crown'), facet([C, T, M], i, 'crown'))
    out.push(facet([C, E, tip], i, 'back'), facet([E, D, tip], i, 'back'))
  }
  return out
}
/** A lantern with k rooms: glass front and back, and metal sides. */
export function lantern(k: number, R: number, deep: number): Facet[] {
  const out: Facet[] = [], z = deep * R, v3 = (p: [number, number], h: number): V3 => [p[0], p[1], h]
  for (let i = 0; i < k; i++) {
    const C = corner(k, i, R), D = corner(k, i + 1, R)
    out.push(facet([[0, 0, z], v3(C, z), v3(D, z)], i, 'table'), facet([v3(C, z), v3(D, z), v3(D, -z), v3(C, -z)], i, 'side'), facet([[0, 0, -z], v3(C, -z), v3(D, -z)], i, 'back'))
  }
  return out
}

/** How the gem is turned, where it hangs and how big it is drawn. */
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
  /** Draws flat on the gem's own plane at height z, with (0, 0) at a spot of it. */
  on(c: Ctx, x: number, y: number, z: number, go: () => void) {
    const o = this.p([x, y, z]), a = this.p([x + 1, y, z]), b = this.p([x, y + 1, z])
    c.save(); c.transform(a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y, o.x, o.y); go(); c.restore()
  }
}

const SUN = unit([-0.45, -0.75, 0.6]), HALF = unit([-0.24, -0.4, 0.95])
/** Clear glass, from its shaded facets to its bright ones, in each place. */
const GLASS: Record<Look, { light: [RGB, RGB]; dark: [RGB, RGB] }> = {
  cut: { light: [rgb('#c59aa6'), rgb('#ffffff')], dark: [rgb('#8d6672'), rgb('#f1dfe4')] },
  face: { light: [rgb('#b4d0cb'), rgb('#ffffff')], dark: [rgb('#8fb0aa'), rgb('#e6f3f0')] },
  bugs: { light: [rgb('#f7e6c4'), rgb('#fffbee')], dark: [rgb('#7d6a66'), rgb('#cbb8a4')] },
}
/** How lit each colour is and how white it flashes, 0 to 1 each. */
export interface Lights { lit: readonly number[]; flash: readonly number[]; /** White light in the whole gem. */ all: number }

/** Paints the faces of the solid that look at you. The far ones show through as thin lines. */
export function drawSolid(c: Ctx, fs: readonly Facet[], pose: Pose3, look: Look, dark: boolean, l: Lights, lightTable = true) {
  const [lo, hi] = GLASS[look][dark ? 'dark' : 'light'], metal: [RGB, RGB] = [rgb('#a8672a'), rgb('#ffd98a')]
  c.lineJoin = 'round'
  for (const f of fs) {
    if (!pose.sees(f)) continue
    const n = pose.turn(f.n), s = clamp(f.part === 'side' ? 0.42 + 0.62 * dot(n, SUN) : 0.3 + 0.86 * dot(n, SUN), 0, 1), glint = clamp((dot(n, HALF) - 0.955) / 0.045, 0, 1)
    let col = f.part === 'side' ? mix(metal[0], metal[1], s) : mix(lo, hi, s)
    if (f.c >= 0 && f.part !== 'side' && (lightTable || f.part !== 'table')) {
      const h = HUE[f.c], on = l.lit[f.c] ?? 0
      if (on > 0) col = mix(col, s < 0.45 ? mix(h.side, h.face, 0.45 + s * 1.22) : mix(h.face, h.pale, (s - 0.45) * 1.1), Math.min(1, on))
      col = mix(col, WHITE, Math.min(1, l.flash[f.c] ?? 0))
    }
    col = mix(col, WHITE, Math.min(1, Math.max(glint * 0.8, f.part === 'side' ? 0 : l.all)))
    poly(c, f.pts.map(p => { const q = pose.p(p); return [q.x, q.y] as const })); c.fillStyle = c.strokeStyle = css(col, f.part === 'back' ? 0.85 : 1); c.lineWidth = 0.9; c.fill(); c.stroke()
    if (f.part !== 'side') { c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = f.part === 'crown' ? 0.9 : 0.6; c.stroke() }
  }
}

// ---------- the light folk ----------

export interface BugPose { t: number; /** Wings: how fast they beat. */ fly?: number; mood?: 'sit' | 'fly' | 'love' | 'alone' | 'wave'; lx?: number; ly?: number; shut?: boolean }
/** A firefly whose body is its colour's shape, about 26 across, round (0, 0). Every kind has its own face. */
export function drawBug(c: Ctx, i: number, p: BugPose) {
  const h = HUE[i], r = 12.5, beat = p.fly ? Math.sin(p.t * 46) : Math.sin(p.t * 2 + i) * 0.12, m = p.mood ?? 'sit'
  for (const d of [-1, 1]) {
    c.save(); c.translate(d * 6, -4); c.rotate(d * (p.fly ? 0.5 + beat * 0.55 : 0.95 + beat)); c.fillStyle = 'rgba(255,255,255,0.86)'; c.strokeStyle = css(h.side, 0.4); c.lineWidth = 0.8
    c.beginPath(); c.ellipse(0, -11, 5.6, 11, d * 0.2, 0, TAU); c.fill(); c.stroke(); c.restore()
    line(c, 1.7, h.dark, () => { c.moveTo(d * 3, -10); c.quadraticCurveTo(d * 4, -17, d * 8, -18 + Math.sin(p.t * 5 + d) * 0.8) }); ball(c, d * 8, -18 + Math.sin(p.t * 5 + d) * 0.8, 2, 2, h.dark)
    if (!p.fly) line(c, 2.4, h.dark, () => { c.moveTo(d * 4, 8); c.lineTo(d * 4.6 + Math.sin(p.t * 6 + d * 2 + i) * 1.2, 14.5) })
    if (m === 'wave' || m === 'love') line(c, 2.4, h.dark, () => { c.moveTo(d * 9, 1); c.lineTo(d * 15, -4 + Math.sin(p.t * 13 + d) * (m === 'wave' ? 4 : 1)) })
  }
  mark(c, i, r, h.hex, h.dark, 3.4); c.save(); shape(c, i, r); c.clip(); ball(c, -4, -7, 7, 5, 'rgba(255,255,255,0.32)'); c.restore()
  // Faces: big round eyes, sleepy ones, one tooth, freckles, lashes and a sideways grin.
  const y = [-2, 2, 0, -1, 2.5, 0][i], x0 = i === 5 ? -5 : 0, e = [2.9, 2.5, 2.9, 3.1, 3, 2.5][i], gap = i === 5 ? 3.4 : 4, lx = (p.lx ?? 0) * 1.1, ly = (p.ly ?? 0) * 1.1
  for (const d of [-1, 1]) {
    const x = x0 + d * gap
    if (p.shut || m === 'love') { line(c, 1.5, INK, () => { const q = m === 'love' ? -2 : 1.6; c.moveTo(x - 2.3, y); c.quadraticCurveTo(x, y + q, x + 2.3, y) }); continue }
    ball(c, x, y, e, e, '#fff'); ball(c, x + lx, y + ly, e * 0.6, e * 0.6, INK); ball(c, x + lx - 0.6, y + ly - 0.7, 0.7, 0.7, '#fff')
    if (i === 4) line(c, 1, INK, () => { c.moveTo(x + d * 1.8, y - 2.4); c.lineTo(x + d * 3.6, y - 4) })
    if (i === 1) { c.fillStyle = h.hex; c.fillRect(x - 3.4, y - 3.4, 6.8, 2.6) }
  }
  const my = y + 4.4
  if (m === 'alone') ball(c, x0, my + 0.6, 1.5, 1.7, INK)
  else line(c, 1.5, INK, () => { c.moveTo(x0 - 2.2, my - 0.4); c.quadraticCurveTo(x0 + (i === 5 ? 1 : 0), my + 2.4, x0 + 2.2, my - 0.4) })
  if (i === 3 && m !== 'alone') { c.fillStyle = '#fff'; c.fillRect(-1, my + 0.4, 2, 1.8) }
  if (i === 0 || i === 2) for (const d of [-1, 1]) ball(c, d * 7, my - 1, 1.6, 1, 'rgba(255,255,255,0.45)')
}

// ---------- a gem with a face ----------

export type Mood = 'ok' | 'sleepy' | 'full' | 'queasy' | 'hold' | 'giggle' | 'oof' | 'joy' | 'sad' | 'burp'
/** The gem's own face, about 84 across, drawn flat on its top facet. */
export function drawFace(c: Ctx, mood: Mood, lx: number, ly: number, shut: boolean, puff: number, t: number) {
  const smile = mood === 'joy' || mood === 'giggle', wide = mood === 'oof' || mood === 'burp' ? 1.18 : mood === 'hold' ? 1.1 : 1
  for (const d of [-1, 1]) {
    const x = d * 14.5, y = -5
    ball(c, d * (25 + puff * 2), 9, 6.5 + puff * 3.2, 4.6 + puff * 3, `rgba(255,120,150,${0.34 + puff * 0.3})`)
    if (smile) { line(c, 4, INK, () => { c.moveTo(x - 8, y + 3); c.quadraticCurveTo(x, y - 10, x + 8, y + 3) }); continue }
    if (shut || mood === 'sleepy') { line(c, 3.4, INK, () => { c.moveTo(x - 7.5, y); c.quadraticCurveTo(x, y + 6, x + 7.5, y) }); continue }
    ball(c, x, y, 9.6 * wide + 1.5, 11 * wide + 1.5, INK); ball(c, x, y, 9.6 * wide, 11 * wide, '#fff')
    ball(c, x + lx * 4.4, y + ly * 5, 6, 6.6, INK); ball(c, x + lx * 4.4 - 2, y + ly * 5 - 2.4, 2.1, 2.1, '#fff'); ball(c, x + lx * 4.4 + 2, y + ly * 5 + 2.2, 1.1, 1.1, 'rgba(255,255,255,0.7)')
    if (mood === 'sad' || mood === 'queasy') line(c, 3, INK, () => { c.moveTo(x - d * 6, y - 18); c.lineTo(x + d * 6, y - 13.5) })
  }
  const y = 13
  if (mood === 'joy' || mood === 'giggle') { const h = mood === 'joy' ? 15 : 9; c.fillStyle = '#5a1838'; c.beginPath(); c.moveTo(-11, y - 2); c.quadraticCurveTo(0, y - 4.5, 11, y - 2); c.quadraticCurveTo(9, y + h, 0, y + h); c.quadraticCurveTo(-9, y + h, -11, y - 2); c.fill(); ball(c, 0, y + h - 3, 5.4, 3, '#ff7a98') }
  else if (mood === 'oof' || mood === 'burp') ball(c, 0, y + 3, 4.4, 5, '#5a1838')
  else if (mood === 'hold') line(c, 3.2, INK, () => { for (let i = 0; i <= 10; i++) c[i ? 'lineTo' : 'moveTo'](-7 + i * 1.4, y + 3 + Math.sin(i * 1.9 + t * 30) * 1.1) })
  else if (mood === 'queasy') line(c, 3.2, INK, () => { for (let i = 0; i <= 12; i++) c[i ? 'lineTo' : 'moveTo'](-9 + i * 1.5, y + 3 + Math.sin(i * 1.15 + t * 4) * 2) })
  else if (mood === 'full') line(c, 3.2, INK, () => { c.moveTo(-5, y + 3); c.lineTo(5, y + 3) })
  else if (mood === 'sad') line(c, 3.2, INK, () => { c.moveTo(-7, y + 5); c.quadraticCurveTo(0, y - 2, 7, y + 5) })
  else if (mood === 'sleepy') ball(c, 1, y + 3, 3 + Math.sin(t * 1.8), 3.4 + Math.sin(t * 1.8), '#5a1838')
  else line(c, 3.2, INK, () => { c.moveTo(-8, y); c.quadraticCurveTo(0, y + 8, 8, y) })
}

// ---------- where it hangs ----------

const down = (c: Ctx, y0: number, y1: number, stops: readonly string[]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g }
const spot = (c: Ctx, x: number, y: number, r: number, col: string, off: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, off); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
const some = (seed: number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }

/** What is behind the gem, painted once, a little wider than the stage because it slides as you look round. */
export function paintWall(c: Ctx, look: Look, dark: boolean, W: number, table: number) {
  const x0 = -24, w = W + 48, r = some(7)
  if (look === 'cut') {
    c.fillStyle = down(c, 0, table, dark ? ['#4a2742', '#6d3a5c'] : ['#e79bb8', '#fbd3df']); c.fillRect(x0, -24, w, table + 40)
    // Heavy curtains, drawn aside for the gem.
    for (const d of [-1, 1]) for (let i = 0; i < 6; i++) {
      const top = 180 + d * (62 + i * 24), low = 180 + d * (112 + i * 17), g = c.createLinearGradient(low - 14, 0, low + 14, 0), [a, b] = dark ? ['#5d2349', '#8c3a6a'] : ['#c2517f', '#e98aac']
      g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, a); c.fillStyle = g
      c.beginPath(); c.moveTo(top - 15, -24); c.lineTo(top + 15, -24); c.quadraticCurveTo(low + 16 + d * 6, 90, low + 15, table + 6); c.lineTo(low - 15, table + 6); c.quadraticCurveTo(low - 16 + d * 6, 90, top - 15, -24); c.fill()
    }
    spot(c, 180, 70, 150, dark ? 'rgba(255,205,225,0.28)' : 'rgba(255,255,255,0.75)', 'rgba(255,230,240,0)')
  } else if (look === 'face') {
    c.fillStyle = down(c, 0, table, dark ? ['#234b43', '#336359'] : ['#a5e3cf', '#d6f6ea']); c.fillRect(x0, -24, w, table + 40)
    c.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.42)'; for (let i = 0; i < 12; i++) c.fillRect(x0 + i * 36, -24, 17, table + 40)
    // A round window with the sun in it, and a shelf of small finds.
    ball(c, 62, 62, 41, 41, dark ? '#6b4a34' : '#c98a4e'); ball(c, 62, 60, 35, 35, dark ? '#a86a5c' : '#ffe9b8'); c.save(); c.beginPath(); c.arc(62, 60, 35, 0, TAU); c.clip()
    ball(c, 72, 48, 12, 12, dark ? '#ffd9a0' : '#ffc83d'); ball(c, 44, 96, 36, 24, dark ? '#4f7a4c' : '#8fd07a'); ball(c, 88, 100, 32, 22, dark ? '#416a48' : '#79bf6e'); c.restore()
    line(c, 4, dark ? '#6b4a34' : '#c98a4e', () => { c.moveTo(62, 26); c.lineTo(62, 95); c.moveTo(28, 60); c.lineTo(96, 60) })
    c.fillStyle = dark ? '#7a5235' : '#d79a5c'; c.beginPath(); c.roundRect(272, 92, 96, 9, 3); c.fill()
    for (const [x, i, q] of [[290, 4, 8], [313, 2, 8.5], [337, 0, 8]] as const) { c.save(); c.translate(x, 92 - q * 0.95); mark(c, i, q, HUE[i].hex, HUE[i].dark, 2.6); c.restore() }
  } else {
    c.fillStyle = down(c, 0, table, dark ? ['#4b3350', '#8a4f5e', '#c47a5c'] : ['#ffd1c0', '#ffe3b4', '#fff3cf']); c.fillRect(x0, -24, w, table + 40)
    spot(c, 262, 138, 120, dark ? 'rgba(255,190,120,0.55)' : 'rgba(255,255,240,0.95)', 'rgba(255,220,160,0)'); ball(c, 262, 140, 19, 19, dark ? '#ffcf8a' : '#fffbe6')
    for (const [y, h, col] of [[166, 34, dark ? '#6d5a58' : '#d3dfa0'], [184, 30, dark ? '#55564c' : '#b4d489']] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(x0, table + 14); for (let x = x0; x <= x0 + w; x += 8) c.lineTo(x, y - h * 0.5 * (Math.sin(x / 62 + y) + 0.4)); c.lineTo(x0 + w, table + 14); c.fill() }
    for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,0.5)'; const s = r() * 1.6; c.fillRect(x0 + r() * w, r() * 120, s, s) }
  }
}
/** The table the cards lie on, painted once. */
export function paintTable(c: Ctx, look: Look, dark: boolean, W: number, H: number, y: number) {
  const r = some(23)
  if (look === 'cut') {
    c.fillStyle = down(c, y, H, dark ? ['#7a3560', '#57254a'] : ['#b8528a', '#8f3a72']); c.fillRect(0, y, W, H - y)
    c.save(); c.beginPath(); c.rect(0, y, W, H - y); c.clip(); spot(c, W / 2, y + 90, 230, 'rgba(255,190,225,0.26)', 'rgba(255,190,225,0)')
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1.2; for (let i = -14; i < 26; i++) { c.beginPath(); c.moveTo(i * 26, y); c.lineTo(i * 26 + 270, H); c.moveTo(i * 26, y); c.lineTo(i * 26 - 270, H); c.stroke() }
    c.restore(); c.fillStyle = '#d99a3c'; c.fillRect(0, y - 3, W, 6); c.fillStyle = '#ffe0a0'; c.fillRect(0, y - 3, W, 2.4)
  } else if (look === 'face') {
    c.fillStyle = down(c, y, H, dark ? ['#8a5c3c', '#6b442c'] : ['#f0bd84', '#dc9d60']); c.fillRect(0, y, W, H - y)
    c.save(); c.beginPath(); c.rect(0, y, W, H - y); c.clip(); c.strokeStyle = dark ? 'rgba(40,20,10,0.35)' : 'rgba(150,90,40,0.32)'; c.lineWidth = 1.6
    for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo(180 + i * 44, y); c.lineTo(180 + i * 78, H); c.stroke() }
    c.lineWidth = 0.9; c.strokeStyle = dark ? 'rgba(40,20,10,0.22)' : 'rgba(150,90,40,0.18)'; for (let i = 0; i < 60; i++) { const x = r() * W, a = y + 8 + r() * (H - y), k = (x - 180) / 180; c.beginPath(); c.moveTo(x, a); c.lineTo(x + k * 9, a + 14 + r() * 16); c.stroke() }
    c.restore(); c.fillStyle = dark ? '#a87450' : '#ffdcae'; c.fillRect(0, y - 3, W, 4); c.fillStyle = dark ? '#5a3a26' : '#c98a4e'; c.fillRect(0, y + 1, W, 2)
  } else {
    c.fillStyle = down(c, y, H, dark ? ['#4f6a45', '#36503a'] : ['#8fc46c', '#5f9d55']); c.beginPath(); c.moveTo(0, H); c.lineTo(0, y + 5); c.quadraticCurveTo(W / 2, y - 8, W, y + 5); c.lineTo(W, H); c.fill()
    for (let i = 0; i < 90; i++) { const x = r() * W, a = y + 4 + r() * (H - y), k = 0.6 + ((a - y) / (H - y)) * 0.8; line(c, 1.5 * k, dark ? 'rgba(150,190,120,0.3)' : 'rgba(60,120,60,0.26)', () => { c.moveTo(x - 3 * k, a); c.lineTo(x - 1.4 * k, a - 6 * k); c.moveTo(x + 2 * k, a); c.lineTo(x + 2.6 * k, a - 7 * k) }) }
    for (const [x, a] of [[14, y + 22], [342, y + 30], [22, H - 24], [336, H - 18], [350, H - 120], [9, H - 140]]) { for (let j = 0; j < 5; j++) ball(c, x + Math.cos(j * 1.257) * 3.4, a + Math.sin(j * 1.257) * 3.4, 2.4, 2.4, dark ? '#e6cfe0' : '#fff'); ball(c, x, a, 2, 2, '#ffc83d') }
  }
}
/** The branch the lantern hangs from, in front of the sky. */
export function paintBranch(c: Ctx, dark: boolean) {
  c.translate(0, 15)
  const bark = dark ? '#5d4236' : '#9a6b46', edge = dark ? '#432e27' : '#7a5233', leaf = dark ? ['#5f7f4c', '#4d6b42'] : ['#8ccf63', '#6ab14e']
  c.lineCap = 'round'; for (const [w, col, dy] of [[15, edge, 2], [13, bark, 0]] as const) line(c, w, col, () => { c.moveTo(-30, 8 + dy); c.quadraticCurveTo(140, 22 + dy, 262, 10 + dy) })
  line(c, 7, bark, () => { c.moveTo(250, 11); c.quadraticCurveTo(300, 8, 330, -14) }); line(c, 5, bark, () => { c.moveTo(60, 14); c.quadraticCurveTo(80, 34, 74, 44) })
  for (const [x, y, a, s] of [[74, 44, 1.2, 1], [66, 40, 2.4, 0.9], [262, 14, 0.5, 1.1], [276, 6, -0.4, 1], [300, 2, 0.6, 1], [18, 4, -0.8, 1.1], [30, 16, 1.3, 1], [2, 14, 1.9, 1.2], [318, -4, 1, 1.1], [334, 4, 0.7, 1]]) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.fillStyle = leaf[0]; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(11, -9, 24, 0); c.quadraticCurveTo(11, 9, 0, 0); c.fill(); line(c, 1.2, leaf[1], () => { c.moveTo(2, 0); c.lineTo(20, 0) }); c.restore() }
}
