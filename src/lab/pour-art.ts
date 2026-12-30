import { ball, drawPi, INK, line, star, type Ctx, type Mood } from '../components/chaserArt'
import { clamp, lerp, out } from '../components/show/clock'
import { surface, type P } from './pour-body'

/** Everything Pour's lab looks are drawn with: jugs, water, the wash-house, the cellar and the garden. Units are CSS pixels on a canvas 360 wide. */
export const W = 360
/** Height of the wash-house, and of what lies under it. */
export const K = 340, UNDER = 150
/** The line the jugs stand on, the height of the biggest jug, and how round a jug looks from here. */
export const FLOOR = 276, TALL = 146, RY = 7
/** Where the tap lets go of its water. */
export const NOZZLE = 46

export const WATER = { body: '#58cdea', deep: '#36b0d6', top: '#c6f3ff', foam: '#ffffff' }
/** Each jug has its own colour of rim and handle: face, side. */
export const RIMS = [['#9a85e6', '#7560c9'], ['#ff8f6b', '#d6653f'], ['#2fc49a', '#158a68']] as const
const poly = (c: Ctx, pts: readonly P[]) => { c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath() }
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string) => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y) }

// ---------- a jug ----------

export type Feel = 'sleepy' | 'calm' | 'full' | 'lifted' | 'pouring' | 'gulping' | 'oops' | 'won' | 'happy' | 'wet' | 'yawn'
export interface JugPose {
  /** Whose jug it is, for its colours and its face. */
  who: number
  w: number; h: number
  /** Where its lip is and which way it tips: 1 to the right, -1 to the left. */
  lx: number; ly: number; side: 1 | -1; tip: number
  /** How full, 0 to 1, how its water leans, and how it ripples. */
  f: number; lean: number; rip: number
  sq: number; t: number
  feel: Feel; look: P; blink: boolean; glow: number; held: boolean
  bubbles: readonly { x: number; y: number; r: number }[]
}
/** From the jug's own frame (its base in the middle, y down) onto the canvas. */
function into(c: Ctx, j: JugPose) { c.translate(j.lx, j.ly); c.rotate(j.side * j.tip); c.translate((-j.side * j.w) / 2, j.h); c.scale(1 + j.sq * 0.5, 1 - j.sq) }
const glass = (c: Ctx, w: number, h: number) => { c.beginPath(); c.moveTo(-w / 2, -h); c.lineTo(-w / 2, 0); c.ellipse(0, 0, w / 2, RY, 0, Math.PI, 0, true); c.lineTo(w / 2, -h); c.ellipse(0, -h, w / 2, RY, 0, 0, Math.PI, true); c.closePath() }
/** The water's surface in the jug's own frame, y up. */
export const level = (j: JugPose) => surface(j.w, j.h, j.f, j.side * j.tip + j.lean)

/** The back of a jug: its handle, the far side of the glass. What falls into it is drawn after this and before `jugFront`. */
export function jugBack(c: Ctx, j: JugPose, handle: 1 | -1) {
  const [rim, side] = RIMS[j.who % 3]
  c.save(); into(c, j)
  const y = -j.h * 0.52, r = Math.min(24, j.h * 0.3)
  for (const [w, col, d] of [[9, side, 1.5], [6, rim, 0]] as const) line(c, w, col, () => { c.moveTo((handle * j.w) / 2, y - r + d); c.bezierCurveTo(handle * (j.w / 2 + 19), y - r - 3 + d, handle * (j.w / 2 + 19), y + r + 3 + d, (handle * j.w) / 2, y + r + d) })
  glass(c, j.w, j.h); c.fillStyle = 'rgba(255,255,255,0.34)'; c.fill()
  c.strokeStyle = side; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -j.h, j.w / 2, RY, 0, Math.PI, 0); c.stroke()
  c.restore()
}
export function jugFront(c: Ctx, j: JugPose) {
  const [rim, side] = RIMS[j.who % 3], { w, h } = j
  c.save(); into(c, j)
  const s = level(j)
  if (s && j.f > 0.004) {
    const [p, q] = s, dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1, n = 10
    c.save(); glass(c, w, h); c.clip()
    c.beginPath(); c.moveTo(p.x, -p.y)
    for (let i = 1; i <= n; i++) { const k = i / n, a = j.rip * Math.sin(k * 9.4 - j.t * 17) * Math.sin(k * Math.PI); c.lineTo(p.x + dx * k - (dy / L) * a, -(p.y + dy * k + (dx / L) * a)) }
    // Far below along the way the water hangs; the glass cuts it off.
    const gx = (dy / L) * 500, gy = (dx / L) * 500
    c.lineTo(q.x + gx, -(q.y - gy)); c.lineTo(p.x + gx, -(p.y - gy)); c.closePath()
    c.globalAlpha = 0.9; c.fillStyle = WATER.body; c.fill(); c.clip()
    c.globalAlpha = 0.5; c.fillStyle = WATER.deep; c.fillRect(w * 0.22, -h - 9, w * 0.3, h + 20); c.fillRect(-w / 2, -6, w, 16)
    c.globalAlpha = 0.55; c.fillStyle = WATER.top; c.fillRect(-w * 0.36, -h - 9, w * 0.11, h + 20)
    c.globalAlpha = 0.8; for (const b of j.bubbles) { c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.beginPath(); c.arc(b.x * w, -b.y, b.r, 0, 7); c.stroke() }
    c.restore()
    c.save(); glass(c, w, h); c.clip(); c.translate((p.x + q.x) / 2, -(p.y + q.y) / 2); c.rotate(-Math.atan2(dy, dx))
    ball(c, 0, 0, L / 2, RY, WATER.top); c.strokeStyle = '#ffffff'; c.lineWidth = 1.4; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(0, 0, L / 2, RY, 0, 0.2, 2.2); c.stroke()
    if (j.rip > 0.3) for (const k of [0.35, 0.7]) { c.globalAlpha = Math.min(0.8, j.rip * 0.25); c.beginPath(); c.ellipse(0, 0, (L / 2) * ((k + j.t * 1.3) % 1), RY * ((k + j.t * 1.3) % 1), 0, 0, 7); c.stroke() }
    c.restore()
  }
  if (j.glow > 0) { glass(c, w, h); c.strokeStyle = '#ffc83d'; c.globalAlpha = j.glow * (0.7 + 0.3 * Math.sin(j.t * 9)); c.lineWidth = 11; c.stroke(); c.globalAlpha = 1 }
  // The front of the glass: its edge, a long shine, and the near half of the rim.
  c.strokeStyle = j.held ? '#7b61ff' : side; c.lineWidth = 3.6; c.lineJoin = 'round'
  c.beginPath(); c.moveTo(-w / 2, -h); c.lineTo(-w / 2, 0); c.ellipse(0, 0, w / 2, RY, 0, Math.PI, 0, true); c.lineTo(w / 2, -h); c.stroke()
  line(c, 5, 'rgba(255,255,255,0.62)', () => { c.moveTo(-w / 2 + 9, -h + 13); c.lineTo(-w / 2 + 9, -Math.max(8, h * 0.35)) })
  const near = (r: number, col: string, y: number) => { c.strokeStyle = col; c.lineWidth = r; c.beginPath(); c.ellipse(0, y, w / 2 + 0.6, RY, 0, 0, Math.PI); c.stroke() }
  near(7, side, -h + 1.4); near(4.6, j.held ? '#7b61ff' : rim, -h)
  const s2 = clamp((h * 0.8) / 60, 0.62, 1.12)
  c.translate(0, -h * 0.5 + 1); c.scale(s2, s2); jugFace(c, j); c.restore()
}

/** Drawn over glass or water, so every line is dark ink on a white halo. Eyes 20 apart, middle at 0. */
function jugFace(c: Ctx, j: JugPose) {
  const { feel, look, t } = j, who = j.who % 3, eyeR = [6.2, 5.6, 7][who], gap = [11, 11.5, 11][who]
  const ink = (w: number, go: () => void) => { line(c, w + 2.4, 'rgba(255,255,255,0.85)', go); line(c, w, INK, go) }
  const spot = (x: number, y: number, rx: number, ry: number) => { ball(c, x, y, rx + 1.3, ry + 1.3, 'rgba(255,255,255,0.85)'); ball(c, x, y, rx, ry, '#4a1230') }
  const grin = (r: number, deep: number) => { c.beginPath(); c.moveTo(-r, 9); c.quadraticCurveTo(0, 7.6, r, 9); c.quadraticCurveTo(r * 0.8, 9 + deep, 0, 9 + deep); c.quadraticCurveTo(-r * 0.8, 9 + deep, -r, 9); c.closePath(); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = '#4a1230'; c.fill(); c.save(); c.clip(); ball(c, 0, 9 + deep, r * 0.6, deep * 0.45, '#ff6b8b'); if (who === 2) { c.fillStyle = '#fff'; c.fillRect(-3, 7.5, 6, 4) } c.restore() }
  const blush = (k = 1) => { for (const d of [-1, 1]) ball(c, d * (gap + 9), 6, 4.2 * k, 2.7 * k, '#ff6b8b88') }
  const open = (r: number, dx = look.x, dy = look.y, shine = true) => {
    for (const d of [-1, 1]) {
      const x = d * gap, k = r / eyeR
      if (j.blink) { ink(2.6, () => { c.moveTo(x - r * 0.8, 0); c.quadraticCurveTo(x, 3, x + r * 0.8, 0) }); continue }
      ball(c, x, 0, r + 1.7, r + 1.7, INK); ball(c, x, 0, r, r, '#fff'); const px = x + dx * r * 0.42, py = dy * r * 0.42
      ball(c, px, py, 3.2 * k, 3.2 * k, INK); if (shine) ball(c, px - 1, py - 1.2, 1.1, 1.1, '#fff')
      if (who === 0) line(c, 1.8, INK, () => { c.moveTo(x + d * r, -r * 0.6); c.lineTo(x + d * (r + 4), -r * 0.6 - 3); c.moveTo(x + d * r * 0.5, -r); c.lineTo(x + d * (r * 0.5 + 2.4), -r - 4) })
    }
    if (who === 1) for (const d of [-1, 1]) ink(3.4, () => { const y = -eyeR - 5 - (feel === 'lifted' || feel === 'gulping' ? 3 : 0); c.moveTo(d * (gap - 6), y + (feel === 'full' ? 2 : 0)); c.quadraticCurveTo(d * gap, y - 2.6, d * (gap + 6), y + 1) })
  }
  const arcs = (up: number) => { for (const d of [-1, 1]) ink(3, () => { c.moveTo(d * gap - 5.5, up > 0 ? 2 : -1); c.quadraticCurveTo(d * gap, up > 0 ? -5.5 : 4, d * gap + 5.5, up > 0 ? 2 : -1) }) }
  if (who === 2) for (const d of [-1, 1]) for (const [x, y] of [[8, 9], [12, 11], [10, 13]]) ball(c, d * (x + 5), y, 0.9, 0.9, '#b5562e')
  switch (feel) {
    case 'sleepy': arcs(-1); spot(0, 10, 2.2, 2 + 0.9 * Math.sin(t * 2)); for (const k of [0, 0.5]) { const z = (t * 0.35 + k) % 1; c.save(); c.globalAlpha = Math.sin(z * Math.PI); c.font = `700 ${7 + z * 5}px Fredoka, sans-serif`; c.textAlign = 'center'; c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.strokeText('z', 19 + z * 8, -5 - z * 15); c.fillStyle = INK; c.fillText('z', 19 + z * 8, -5 - z * 15); c.restore() } break
    case 'yawn': arcs(-1); spot(0, 11, 4.4, 5.4); break
    case 'calm': open(eyeR); ink(2.6, () => { c.moveTo(-5, 9.5); c.quadraticCurveTo(0, 14, 5, 9.5) }); break
    case 'full': open(eyeR + 0.4, look.x, Math.min(look.y, -0.5)); blush(1.4); ink(2.2, () => { c.moveTo(-5, 11); c.quadraticCurveTo(-2.5, 8.6, 0, 11); c.quadraticCurveTo(2.5, 13.4, 5, 11) }); break
    case 'lifted': open(eyeR + 1); grin(7, 7); break
    case 'pouring': arcs(1); blush(); grin(8, 9); break
    case 'gulping': open(eyeR + 0.8, look.x * 0.4, -0.8); spot(0, 11, 3.8, 1.8 + 2.6 * Math.abs(Math.sin(t * 13))); break
    case 'oops': for (const d of [-1, 1]) ink(2.8, () => { c.moveTo(d * (gap + 5), -4); c.lineTo(d * (gap - 4), 0); c.lineTo(d * (gap + 5), 4) }); ink(2.2, () => { for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](-7 + i * 1.75, 11 + (i % 2 ? -1.6 : 1.6)) }); break
    case 'wet': arcs(-1); spot(0, 11, 3, 2.2); break
    case 'won': for (const d of [-1, 1]) { c.save(); c.translate(d * gap, 0); c.rotate(Math.sin(t * 5) * 0.4); star(c, 9.4, INK); star(c, 7, '#ffc83d'); c.restore() } blush(1.2); grin(9, 11); break
    case 'happy': arcs(1); blush(); grin(7, 7); break
  }
}
/** A jug's shadow on the slats: it stays behind and shrinks as the jug goes up. */
export const jugShadow = (c: Ctx, x: number, w: number, up: number) => { const k = 1 / (1 + Math.max(0, up) * 0.012); c.globalAlpha = 0.24 * k; ball(c, x, FLOOR + 6, (w / 2 + 8) * k, 8 * k, '#3a1d14'); c.globalAlpha = 1 }

/** A ribbon of falling water, thick at the top and thinner as it speeds up. */
export function ribbon(c: Ctx, pts: readonly { x: number; y: number; w: number }[], t: number) {
  if (pts.length < 2) return
  const side = (i: number, d: number) => { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = p.w / 2 + Math.sin(p.y * 0.16 - t * 34) * 0.7; return { x: p.x - ((b.y - a.y) / L) * w * d, y: p.y + ((b.x - a.x) / L) * w * d } }
  const all: P[] = []
  for (let i = 0; i < pts.length; i++) all.push(side(i, 1))
  for (let i = pts.length - 1; i >= 0; i--) all.push(side(i, -1))
  c.save(); c.lineJoin = 'round'; poly(c, all); c.fillStyle = WATER.body; c.strokeStyle = WATER.deep; c.lineWidth = 1.6; c.stroke(); c.fill()
  c.globalAlpha = 0.85; line(c, 2.4, WATER.top, () => { pts.forEach((_, i) => { const p = side(i, 0.35); c[i ? 'lineTo' : 'moveTo'](p.x, p.y) }) }); c.restore()
  const e = pts[pts.length - 1]; ball(c, e.x, e.y, e.w / 2 + 0.6, e.w / 2 + 0.6, WATER.body); ball(c, pts[0].x, pts[0].y, pts[0].w / 2, pts[0].w / 2, WATER.body)
}
export function drop(c: Ctx, x: number, y: number, r: number, vx: number, vy: number) { c.save(); c.translate(x, y); c.rotate(Math.atan2(vy, vx)); const s = Math.min(1.7, 1 + Math.hypot(vx, vy) / 500); ball(c, 0, 0, r * s, r / Math.sqrt(s), WATER.deep); ball(c, r * 0.1, 0, r * s * 0.72, (r * 0.72) / Math.sqrt(s), WATER.body); ball(c, r * 0.2, -r * 0.25, r * 0.3, r * 0.24, '#fff'); c.restore() }

// ---------- the wash-house ----------

const ROOM = {
  day: { wall: '#ffedd2', tile: '#ffdfb6', shade: '#f7cf9e', sky: '#bfeefa', hill: '#a6e08c', frame: '#ffffff', wood: '#e8a96f', dark: '#b97543', slat: '#f5c48d', tub: '#fff8ee', tubSide: '#e9d2b6', edge: '#ff8f6b', beam: 'rgba(255,255,255,0.35)' },
  night: { wall: '#5d3b43', tile: '#6a454c', shade: '#4d3038', sky: '#c2687a', hill: '#5b3b55', frame: '#8d6470', wood: '#9a6249', dark: '#6a3f31', slat: '#b87a59', tub: '#7d5760', tubSide: '#5f3f48', edge: '#e0785a', beam: 'rgba(255,196,120,0.16)' },
}
const BRASS = ['#f2c14e', '#c08a1e', '#ffe6a0'] as const
export function paintRoom(c: Ctx, dark: boolean) {
  const r = dark ? ROOM.night : ROOM.day
  c.fillStyle = r.wall; c.fillRect(0, 0, W, K)
  for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) { c.fillStyle = (x * 7 + y * 3) % 5 ? r.tile : r.shade; c.globalAlpha = (x * 7 + y * 3) % 5 ? 0.55 : 0.4; c.beginPath(); c.roundRect(x * 44 + (y % 2) * 22 + 2, 66 + y * 27, 40, 23, 5); c.fill() }
  c.globalAlpha = 1
  // A round window with the weather in it.
  c.save(); c.beginPath(); c.arc(180, 142, 50, 0, 7); c.fillStyle = r.sky; c.fill(); c.clip(); ball(c, 206, 122, 13, 13, dark ? '#ffd9a0' : '#ffe27a'); ball(c, 150, 200, 46, 30, r.hill); ball(c, 214, 204, 50, 28, r.hill); if (!dark) { ball(c, 158, 128, 15, 6, '#fff'); ball(c, 169, 123, 11, 7, '#fff') } c.restore()
  line(c, 9, r.frame, () => c.arc(180, 142, 50, 0, 7)); line(c, 4, r.frame, () => { c.moveTo(180, 94); c.lineTo(180, 190); c.moveTo(131, 142); c.lineTo(229, 142) })
  c.fillStyle = r.beam; poly(c, [{ x: 132, y: 92 }, { x: 228, y: 92 }, { x: 330, y: FLOOR }, { x: 160, y: FLOOR }]); c.fill()
  // The brass pipe the tap runs along.
  box(c, -6, 17, W + 12, 13, 6, BRASS[1]); box(c, -6, 15, W + 12, 12, 6, BRASS[0]); box(c, 0, 17.5, W, 3, 1.5, BRASS[2])
  for (const x of [34, 326]) { box(c, x - 7, 9, 14, 25, 4, BRASS[1]); box(c, x - 7, 8, 14, 23, 4, BRASS[0]) }
  // The slats the jugs stand on, and the basin under them.
  c.fillStyle = r.shade; c.fillRect(0, FLOOR - 12, W, 6)
  box(c, -8, FLOOR - 8, W + 16, 26, 6, r.dark)
  for (let i = 0; i < 15; i++) box(c, i * 25 - 4, FLOOR - 8, 21, 19, 4, i % 2 ? r.slat : r.wood)
  c.fillStyle = r.tubSide; c.fillRect(0, FLOOR + 14, W, K - FLOOR); c.fillStyle = r.tub; c.fillRect(0, FLOOR + 14, W, K - FLOOR - 20)
  box(c, -6, FLOOR + 10, W + 12, 9, 4, r.edge)
}
/** The tap on its rail, `open` 0 to 1. */
export function tap(c: Ctx, x: number, open: number, t: number) {
  const j = open * Math.sin(t * 60) * 0.8
  c.save(); c.translate(x + j, 0); box(c, -13, 10, 26, 23, 7, BRASS[1]); box(c, -13, 9, 26, 21, 7, BRASS[0]); box(c, -8, 28, 16, 17, 4, BRASS[1]); box(c, -8, 27, 16, 14, 4, BRASS[0]); box(c, -6, 29, 4, 11, 2, BRASS[2])
  c.translate(0, 8); c.scale(Math.cos(open * 1.35), 1); box(c, -16, -6, 32, 8, 4, '#d64545'); box(c, -16, -7.500, 32, 7, 3.5, '#ff6b6b'); box(c, -5, -6, 10, 3, 1.5, '#ffc2c2'); c.restore()
}
/** The little brass plate under a jug: what it holds now and what fits. */
export function plate(c: Ctx, x: number, w: number, now: number, cap: number, pop: number, lit: boolean) {
  c.save(); c.translate(x, 313); c.scale(1 + pop * 0.14, 1 + pop * 0.14); box(c, -w / 2, -16, w, 37, 9, lit ? '#d99a00' : '#c9a36a'); box(c, -w / 2, -18, w, 36, 9, lit ? '#ffc83d' : '#ffeccb')
  text(c, `${now} L`, 0, -6, 21, INK); text(c, `holds ${cap}`, 0, 10.5, 11.5, '#6b4a2a'); c.restore()
}

// ---------- small things ----------

const DUCK = (c: Ctx) => { ball(c, 0, -5, 11, 7, '#ffc83d'); ball(c, 8, -14, 6.4, 6.2, '#ffd75e'); c.fillStyle = '#ff8f3d'; c.beginPath(); c.ellipse(15, -13, 4, 2.2, 0, 0, 7); c.fill(); ball(c, 9.5, -15.5, 1.3, 1.5, INK); ball(c, -2, -6, 5.5, 3.4, '#e6a800') }
const JAR = (c: Ctx, jam: string) => { box(c, -7, -17, 14, 17, 4, '#ffffffaa'); box(c, -6, -12, 12, 11, 3, jam); box(c, -8, -20, 16, 5, 2, '#ffe1ec'); box(c, -4.5, -9.5, 9, 5, 1.5, '#fff8e8') }
const BOOT = (c: Ctx) => { box(c, -7, -20, 10, 18, 3, '#7ac74f'); box(c, -7, -7, 18, 7, 4, '#7ac74f'); box(c, -7, -2, 18, 3, 1.5, '#4f8f2c'); box(c, -8, -21, 12, 4, 2, '#4f8f2c') }
const TUB = (c: Ctx) => { box(c, -13, -12, 26, 12, 5, '#c98a5a'); box(c, -13, -9, 26, 2.4, 1, '#8a5a35'); ball(c, 0, -12, 13, 3.4, '#e8b183') }
export const FLOATERS = [{ x: 128, go: DUCK }, { x: 262, go: (c: Ctx) => JAR(c, '#ff5c7a') }, { x: 292, go: BOOT }, { x: 24, go: TUB }, { x: 158, go: (c: Ctx) => JAR(c, '#8558d6') }] as const

// ---------- the cellar ----------

export const GROUND = K + UNDER - 13, CRATE = 17
const PI_S = 1.22
export const PI_X = 210
/** Pi's nose: the line the water must not reach. */
export const NOSE_Y = GROUND - CRATE - 46
export const waterY = (level: number, nose: number) => lerp(GROUND + 1, NOSE_Y, level / nose)
export function paintCellar(c: Ctx, dark: boolean) {
  const [brick, mortar, floor, beam, beam2] = dark ? ['#6b4543', '#5a3838', '#4a2e30', '#80523c', '#5f3a2b'] : ['#f0c49b', '#e4b085', '#cf9868', '#b97543', '#935a30']
  c.fillStyle = mortar; c.fillRect(0, K, W, UNDER)
  for (let y = 0; y < 9; y++) for (let x = -1; x < 9; x++) { c.globalAlpha = 0.65 + (((x * 5 + y * 11) % 7 + 7) % 7) * 0.05; box(c, x * 46 + (y % 2) * 23 + 1.5, K + 8 + y * 16, 43, 13, 3, brick) }
  c.globalAlpha = 1; c.fillStyle = floor; c.fillRect(0, GROUND, W, 20)
  c.fillStyle = beam2; c.fillRect(0, K, W, 13); c.fillStyle = beam; c.fillRect(0, K, W, 9)
  // A way out, up a short ladder: daylight behind a round door.
  c.save(); c.translate(326, K + 47); ball(c, 0, 0, 24, 24, beam2); ball(c, 0, 0, 20, 20, dark ? '#ffcf8a' : '#d8f6ff'); ball(c, -3, 9, 14, 7, '#a6e08c'); c.restore()
  line(c, 4, beam, () => { for (const x of [316, 336]) { c.moveTo(x, K + 72); c.lineTo(x, GROUND) } for (let y = K + 80; y < GROUND; y += 13) { c.moveTo(316, y); c.lineTo(336, y) } })
  // A shelf of jam.
  box(c, 238, K + 48, 52, 5, 2, beam2); box(c, 238, K + 46, 52, 5, 2, beam); for (const [x, col] of [[248, '#ff9f43'], [264, '#ff5c7a'], [280, '#8558d6']] as const) { c.save(); c.translate(x, K + 46); c.scale(0.85, 0.85); JAR(c, col); c.restore() }
}
/** How far up the wall Pi's nose is: a tick for every step, and a dotted line at the nose. */
export function ruler(c: Ctx, nose: number, level: number, t: number) {
  const x = 172
  for (let i = 1; i <= nose; i++) { const y = waterY(i, nose), last = i === nose; line(c, last ? 3 : 2.2, last ? '#ff4d6d' : i <= level ? '#ffffff' : '#8a5a35', () => { c.moveTo(x - (last ? 7 : 4), y); c.lineTo(x + 4, y) }) }
  c.save(); c.setLineDash([4, 5]); c.lineDashOffset = -t * 6; line(c, 2.4, '#ff4d6d', () => { c.moveTo(x + 6, NOSE_Y); c.lineTo(PI_X + 46, NOSE_Y) }); c.restore()
}
/** Pi on a crate, looking up at the jugs. */
export function cellarPi(c: Ctx, o: { mood: Mood; look: P; shut: boolean; t: number; up: number; hop: number; x: number; y: number; ring: number; rot: number }) {
  if (o.ring < 1) { const y = GROUND; box(c, PI_X - 25, y - CRATE, 50, CRATE, 3, '#a9683a'); box(c, PI_X - 25, y - CRATE, 50, 5, 2, '#d08a55'); box(c, PI_X - 25, y - 8, 50, 3, 1, '#d08a55') }
  c.save(); c.translate(o.x, o.y - o.hop); c.rotate(o.rot); c.scale(PI_S, PI_S)
  if (o.ring > 0) { c.save(); c.translate(0, -20); c.scale(o.ring, o.ring); line(c, 13, '#d64545', () => c.ellipse(0, 0, 36, 10, 0, Math.PI, 0)); c.restore() }
  drawPi(c, { mood: o.mood, look: { x: o.look.x, y: o.look.y, shut: o.shut }, t: o.t, up: o.up })
  if (o.ring > 0) { c.save(); c.translate(0, -20); c.scale(o.ring, o.ring); line(c, 14, '#d64545', () => c.ellipse(0, 1.5, 36, 10, 0, 0, Math.PI)); line(c, 12, '#ff6b6b', () => c.ellipse(0, 0, 36, 10, 0, 0, Math.PI)); c.setLineDash([11, 15]); line(c, 11, '#fff', () => c.ellipse(0, 0, 36, 10, 0, 0.1, Math.PI)); c.restore() }
  c.restore()
}
/** The cellar's water. The back half goes behind Pi, the front half over its feet. */
export function flood(c: Ctx, y: number, chop: number, t: number, front: boolean) {
  if (y > GROUND) return
  const wave = (x: number) => y + (front ? 1.6 : -2.4) + Math.sin(x * 0.045 + t * (front ? 2.3 : -1.8)) * (1.5 + chop) + Math.sin(x * 0.11 - t * 3.1) * (0.5 + chop * 0.6)
  c.save(); c.beginPath(); c.moveTo(0, wave(0)); for (let x = 12; x <= W; x += 12) c.lineTo(x, wave(x)); c.lineTo(W, K + UNDER); c.lineTo(0, K + UNDER); c.closePath()
  c.globalAlpha = front ? 0.5 : 0.62; c.fillStyle = front ? '#4fd0cf' : '#38b3bd'; c.fill()
  c.globalAlpha = front ? 0.95 : 0.6; line(c, front ? 2.6 : 2, '#eafffd', () => { c.moveTo(0, wave(0)); for (let x = 12; x <= W; x += 12) c.lineTo(x, wave(x)) }); c.restore()
}
export const BUCKET = { x: 76, y: K + 45, w: 60, h: 46 }
/** The bucket under the drain. Its number is how many more moves it can take. */
export function bucket(c: Ctx, f: number, left: number, swing: number, t: number) {
  const { x, y, w, h } = BUCKET, t2 = w / 2, b2 = w / 2 - 7
  c.save(); c.translate(x, K + 8); c.rotate(swing); c.translate(0, y - K - 8)
  line(c, 2.6, '#8a5a35', () => { c.moveTo(0, -36); c.lineTo(-t2, 0); c.moveTo(0, -36); c.lineTo(t2, 0) })
  const shape = () => { c.beginPath(); c.moveTo(-t2, 0); c.lineTo(-b2, h); c.ellipse(0, h, b2, 5, 0, Math.PI, 0, true); c.lineTo(t2, 0); c.ellipse(0, 0, t2, 6.5, 0, 0, Math.PI, true); c.closePath() }
  shape(); c.fillStyle = '#ffffff8c'; c.fill()
  if (f > 0) { const ly = h * (1 - f), r = lerp(b2, t2, f); c.save(); shape(); c.clip(); c.fillStyle = WATER.body; c.globalAlpha = 0.92; c.fillRect(-t2, ly, w, h + 10); c.globalAlpha = 1; ball(c, 0, ly, r, 5.5, WATER.top); c.restore() }
  shape(); c.strokeStyle = '#8c94a8'; c.lineWidth = 3.4; c.stroke()
  for (const k of [0.2, 0.82]) { const r = lerp(t2, b2, k); line(c, 3.4, '#b9c1d3', () => c.ellipse(0, h * k, r, 5.4, 0, 0, Math.PI)) }
  c.strokeStyle = '#b9c1d3'; c.lineWidth = 4.4; c.beginPath(); c.ellipse(0, 0, t2, 6.5, 0, 0, Math.PI); c.stroke()
  const full = left <= 0, s = full ? 1 + Math.sin(t * 9) * 0.05 : 1
  c.translate(0, h * 0.56); c.scale(s, s); box(c, -19, -13, 38, 28, 8, full ? '#c23a4e' : '#d99a00'); box(c, -19, -15, 38, 28, 8, full ? '#ff6b6b' : '#ffc83d'); text(c, full ? 'FULL' : `${left}`, 0, 0, full ? 14 : 23, full ? '#fff' : INK)
  c.restore()
}
export function lantern(c: Ctx, swing: number, dark: boolean) {
  c.save(); c.translate(142, K + 10); c.rotate(swing); line(c, 2.4, '#6a3f31', () => { c.moveTo(0, 0); c.lineTo(0, 18) })
  c.globalAlpha = dark ? 0.3 : 0.24; ball(c, 0, 30, 44, 40, '#ffd98a'); c.globalAlpha = 1; box(c, -8, 18, 16, 5, 2, '#6a3f31'); box(c, -7, 22, 14, 16, 3, '#ffe9a8'); ball(c, 0, 31, 3.6, 5.4, '#ff9f43'); box(c, -8, 37, 16, 4, 2, '#6a3f31'); c.restore()
}

// ---------- the garden ----------

export const BED = K + UNDER - 22, ROW = 84
const HUE = [['#ff8fb8', '#d65a8a'], ['#ffc83d', '#d99a00'], ['#c9a7ff', '#8558d6'], ['#ff6b6b', '#c23a4e'], ['#ffa04d', '#d4601c']] as const
/** Sky, hills and fence. `low` is how far down the garden goes on. */
export function paintGarden(c: Ctx, dark: boolean, low: number) {
  const g = c.createLinearGradient(0, K, 0, K + 110)
  g.addColorStop(0, dark ? '#7a4a6e' : '#c9f1ff'); g.addColorStop(1, dark ? '#f0907a' : '#fff6dc'); c.fillStyle = g; c.fillRect(0, K, W, UNDER)
  const [far, near, grass, soil, soil2, fence, fence2] = dark ? ['#7d6a72', '#5f7a52', '#4c6e45', '#5e3a30', '#744a3b', '#d9b9b0', '#a98580'] : ['#c4ecb0', '#9edb84', '#7ecb62', '#a8693f', '#c08351', '#ffffff', '#e2d5c4']
  ball(c, 70, K + 118, 120, 54, far); ball(c, 290, K + 124, 140, 66, far); ball(c, 180, K + 146, 230, 60, near)
  for (let i = 0; i < 13; i++) { const x = i * 29 + 3; c.fillStyle = fence2; c.fillRect(x + 11, K + 80, 3, 40); c.fillStyle = fence; poly(c, [{ x, y: K + 120 }, { x, y: K + 82 }, { x: x + 5.5, y: K + 75 }, { x: x + 11, y: K + 82 }, { x: x + 11, y: K + 120 }]); c.fill() }
  for (const y of [90, 106]) { c.fillStyle = fence2; c.fillRect(0, K + y + 5, W, 2.4); c.fillStyle = fence; c.fillRect(0, K + y, W, 5) }
  c.fillStyle = grass; c.fillRect(0, K + 116, W, low - K - 116)
  for (let y = BED; y < low; y += ROW) { box(c, -10, y - 7, W + 20, 21, 10, soil); box(c, -10, y - 9, W + 20, 16, 8, soil2); for (let i = 0; i < 18; i++) ball(c, i * 21 + ((i * 7) % 11), y - 3 + (i % 3) * 3, 2.2, 1.4, soil); c.fillStyle = grass; c.fillRect(0, y + 12, W, 6) }
}
const FACE = (c: Ctx, s: number, look: P, shut: boolean, joy: boolean) => {
  for (const d of [-1, 1]) { if (shut || joy) line(c, 1.9 * s, INK, () => { c.moveTo((d * 4.6 - 2.4) * s, joy ? 0.8 * s : -0.6 * s); c.quadraticCurveTo(d * 4.6 * s, (joy ? -3 : 2) * s, (d * 4.6 + 2.4) * s, joy ? 0.8 * s : -0.6 * s) }); else { ball(c, d * 4.6 * s, -0.6 * s, 2.9 * s, 3.1 * s, '#fff'); ball(c, (d * 4.6 + look.x) * s, (-0.6 + look.y) * s, 1.7 * s, 1.9 * s, INK) } ball(c, d * 8 * s, 3.4 * s, 1.8 * s, 1.1 * s, '#ff5c8a77') }
  line(c, 1.7 * s, INK, () => { c.moveTo(-2.6 * s, 3.6 * s); c.quadraticCurveTo(0, (joy ? 8 : 6) * s, 2.6 * s, 3.6 * s) })
}
export interface Bloom { kind: 'daisy' | 'tulip' | 'sunflower' | 'tree' | 'bells' | 'gnome'; hue: number; stars: number }
const GREEN = '#3fae5a', LEAF = '#62cf74'
const TALLNESS: Record<Bloom['kind'], number> = { daisy: 52, tulip: 48, sunflower: 76, tree: 40, bells: 68, gnome: 20 }
/** One plant with its foot at (0, 0). `g` is how far it has grown, 0 (a sprout) to 1. */
export function plant(c: Ctx, p: Bloom, g: number, sway: number, look: P, shut: boolean, joy: boolean) {
  const [face, side] = HUE[p.hue % HUE.length], q = clamp((g - 0.45) / 0.55, 0, 1), open = out(q) * (p.stars === 3 ? 1 : p.stars === 2 ? 0.62 : 0.3)
  ball(c, 0, 1, 15, 5, '#7a472a'); ball(c, 0, -0.6, 13, 4, '#955a37')
  if (p.kind === 'gnome' && g > 0) {
    const k = out(clamp(g * 1.4, 0, 1)); c.save(); c.translate(0, (1 - k) * 34); c.beginPath(); c.rect(-30, -80, 60, 80 - (1 - k) * 34); c.clip()
    box(c, -11, -22, 22, 22, 8, '#4a90d9'); ball(c, 0, -20, 12, 14, '#fff5e4'); ball(c, 0, -28, 10, 8, '#ffd3b0'); ball(c, 0, -25, 3.4, 2.8, '#ff9c8a'); for (const d of [-1, 1]) ball(c, d * 4.6, -30, 1.5, 1.8, INK); c.fillStyle = '#ff6b6b'; poly(c, [{ x: -13, y: -32 }, { x: 13, y: -32 }, { x: 4, y: -60 }]); c.fill(); ball(c, 0, -32, 13, 3, '#d64545'); line(c, 1.8, INK, () => { c.moveTo(-2.6, -20); c.quadraticCurveTo(0, -17.500, 2.6, -20) }); c.restore(); return
  }
  const h = lerp(13, TALLNESS[p.kind] * (p.stars === 1 ? 0.62 : p.stars === 2 ? 0.86 : 1), out(clamp(g / 0.6, 0, 1))), tx = sway * h * 0.16
  if (p.kind === 'tree' && g > 0.05) {
    line(c, 7 + g * 3, '#8a5a35', () => { c.moveTo(0, 0); c.quadraticCurveTo(0, -h * 0.6, tx, -h) }); const r = lerp(6, 25, open)
    c.save(); c.translate(tx, -h - r * 0.4); for (const [x, y, k] of [[-0.72, 0.15, 0.7], [0.74, 0.12, 0.72], [0, -0.52, 0.86], [0, 0.2, 0.9]]) ball(c, x * r, y * r + 2, r * k, r * k * 0.9, side); for (const [x, y, k] of [[-0.72, 0.1, 0.68], [0.74, 0.06, 0.7], [0, -0.6, 0.84], [0, 0.12, 0.9]]) ball(c, x * r, y * r, r * k, r * k * 0.88, face)
    if (p.stars === 3) for (let i = 0; i < 9; i++) ball(c, Math.cos(i * 2.4) * r * 0.95, Math.sin(i * 2.4) * r * 0.7 - 2, 2.4, 2.4, '#fff8'); if (open > 0.2) FACE(c, 0.6 + open * 0.55, look, shut, joy); c.restore(); return
  }
  line(c, 4.4, GREEN, () => { c.moveTo(0, 0); c.quadraticCurveTo(-tx * 0.4, -h * 0.55, tx, -h) })
  for (const d of [-1, 1]) { const y = g < 0.1 ? -h : -h * 0.36 + d * 5; c.save(); c.translate(tx * (g < 0.1 ? 1 : 0.2), y); c.rotate(d * (0.5 + sway * 0.25)); ball(c, d * 8, 0, 8.5, 4, GREEN); ball(c, d * 8, -0.8, 7.4, 3, LEAF); c.restore() }
  if (g < 0.3) return
  c.save(); c.translate(tx, -h); c.rotate(sway * 0.16)
  if (p.kind === 'bells') { for (const [i, x] of [[0, -17], [1, 17], [2, 0]] as const) { const y = i === 2 ? -9 : 5; line(c, 3, GREEN, () => { c.moveTo(0, 4); c.quadraticCurveTo(x * 0.6, y - 12, x, y - 3) }); c.save(); c.translate(x, y + 1); c.rotate(sway * 0.4); const s = 0.45 + open * 0.6; c.scale(s, s); c.fillStyle = side; c.beginPath(); c.moveTo(-12, 13); c.bezierCurveTo(-12, -9, 12, -9, 12, 13); c.quadraticCurveTo(0, 19, -12, 13); c.fill(); c.fillStyle = HUE[(p.hue + i) % 5][0]; c.beginPath(); c.moveTo(-11, 11); c.bezierCurveTo(-11, -9, 11, -9, 11, 11); c.quadraticCurveTo(0, 16, -11, 11); c.fill(); if (open > 0.4) { c.translate(0, 4); FACE(c, 0.75, look, shut, joy) } c.restore() } c.restore(); return }
  if (p.kind === 'tulip') { const s = 0.5 + open * 0.75; c.scale(s, s); const cup = (col: string, w: number, y: number) => { c.fillStyle = col; c.beginPath(); c.moveTo(-w, -9 + y); c.quadraticCurveTo(-w - 1, 9 + y, 0, 9 + y); c.quadraticCurveTo(w + 1, 9 + y, w, -9 + y); c.lineTo(w * 0.5, -3 + y - (1 - open) * 8); c.lineTo(0, -13 + y); c.lineTo(-w * 0.5, -3 + y - (1 - open) * 8); c.closePath(); c.fill() }; cup(side, 14, -6); cup(face, 13, -8); if (open > 0.4) { c.translate(0, -5); FACE(c, 0.95, look, shut, joy) } c.restore(); return }
  const sun = p.kind === 'sunflower', n = sun ? 13 : 9, R = (sun ? 13 : 9.5) * (0.55 + open * 0.6), L = (sun ? 15 : 14) * open
  for (const [col, d] of [[side, 1.8], [face, 0]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (d ? Math.PI / n : 0); c.save(); c.translate(0, d); c.rotate(a); ball(c, R + L * 0.36, 0, L * 0.72 + 2, sun ? 3.8 : 4.8, col); c.restore() }
  ball(c, 0, 1.2, R + 1, R + 1, sun ? '#7a472a' : '#d99a00'); ball(c, 0, 0, R, R, open < 0.4 ? GREEN : sun ? '#c9824c' : '#ffe07a'); if (open > 0.4) FACE(c, sun ? 1.05 : 0.85, look, shut, joy); c.restore()
}
/** What a thirsty sprout asks for. */
export function wish(c: Ctx, s: string, bob: number) { c.save(); c.translate(0, -45 + bob); box(c, -29, -13, 58, 28, 13, '#d9c9ff'); box(c, -29, -15, 58, 28, 13, '#fff'); poly(c, [{ x: -6, y: 11 }, { x: 6, y: 11 }, { x: 0, y: 20 }]); c.fillStyle = '#fff'; c.fill(); text(c, s, 0, 0, 18, INK); c.restore() }
export function gardener(c: Ctx, o: { mood: Mood; look: P; shut: boolean; t: number; up: number; hop: number }) {
  c.save(); c.translate(322, BED + 4 - o.hop); c.scale(0.9, 0.9); drawPi(c, { mood: o.mood, look: { ...o.look, shut: o.shut }, t: o.t, up: o.up, smooth: true })
  c.translate(0, -78); c.rotate(-0.08); ball(c, 0, 3, 38, 9, '#d99a3a'); ball(c, 0, 0, 38, 8.4, '#ffd37a'); c.fillStyle = '#ffd37a'; c.beginPath(); c.moveTo(-20, 1); c.bezierCurveTo(-19, -24, 19, -24, 20, 1); c.closePath(); c.fill(); line(c, 5, '#ff6b6b', () => { c.moveTo(-20, -1.500); c.quadraticCurveTo(0, 5, 20, -1.500) }); c.restore()
}
export function bee(c: Ctx, t: number) { for (const d of [-1, 1]) { c.save(); c.translate(d * 2, -6); c.rotate(d * (0.5 + Math.sin(t * 50) * 0.5)); ball(c, d * 4, -3, 5, 3, '#ffffffcc'); c.restore() } ball(c, 0, 0, 8.4, 6.2, '#ffc83d'); c.save(); c.beginPath(); c.ellipse(0, 0, 8.4, 6.2, 0, 0, 7); c.clip(); c.fillStyle = INK; c.fillRect(-3.500, -8, 2.8, 16); c.fillRect(1.6, -8, 2.8, 16); c.restore(); ball(c, -5.400, -1, 1.2, 1.5, INK) }
export function snail(c: Ctx, t: number) { const s = 1 + Math.sin(t * 3) * 0.08; c.save(); c.scale(s, 1); line(c, 5.500, '#ffd3a0', () => { c.moveTo(-11, -2); c.lineTo(9, -2); c.quadraticCurveTo(13, -4, 13, -10) }); line(c, 1.8, '#d99a6a', () => { c.moveTo(12, -11); c.lineTo(10, -17); c.moveTo(14, -11); c.lineTo(17, -17) }); ball(c, 10, -17, 1.8, 1.8, INK); ball(c, 17, -17, 1.8, 1.8, INK); ball(c, -2, -10, 9.4, 9.4, '#8558d6'); ball(c, -2, -10.600, 8.6, 8.6, '#c9a7ff'); line(c, 2, '#8558d6', () => { for (let i = 0; i <= 20; i++) { const a = i * 0.5, r = 6.600 - i * 0.29; c[i ? 'lineTo' : 'moveTo'](-2 + Math.cos(a) * r, -10.600 + Math.sin(a) * r) } }); c.restore() }
export function bird(c: Ctx, t: number) { const nod = Math.sin(t * 1.7) > 0.6 ? 2 : 0; ball(c, 0, -8, 9, 8, '#4aa8e8'); ball(c, 2, -6, 6, 5.500, '#ffe9c9'); c.fillStyle = '#2f86c4'; poly(c, [{ x: -7, y: -9 }, { x: -18, y: -5 }, { x: -8, y: -3 }]); c.fill(); ball(c, 5, -16 + nod, 6.200, 6, '#5cb8f2'); c.fillStyle = '#ffa04d'; poly(c, [{ x: 10, y: -17 + nod }, { x: 16, y: -14.500 + nod }, { x: 10, y: -13 + nod }]); c.fill(); ball(c, 6.500, -17 + nod, 1.3, 1.6, INK) }
export function frog(c: Ctx, t: number) { ball(c, 0, 3, 31, 8, '#38b3bd'); ball(c, 0, 1.500, 29, 6.500, '#7fe3e3'); ball(c, 3, 2, 13, 4, '#3fae5a'); const p = Math.max(0, Math.sin(t * 2.4)); ball(c, 3, -5, 10, 8, '#6fcf5a'); for (const d of [-1, 1]) { ball(c, 3 + d * 5.500, -13, 4, 4, '#6fcf5a'); ball(c, 3 + d * 5.500, -13.500, 2.4, 2.6, '#fff'); ball(c, 3 + d * 5.500, -13.300, 1.3, 1.6, INK) } ball(c, 3, -1, 6 * p, 4 * p, '#d9f7b0'); line(c, 1.8, INK, () => { c.moveTo(-2, -6); c.quadraticCurveTo(3, -3.500, 8, -6) }) }

/** A rainbow over the jugs, `k` 0 to 1 as it draws itself. */
export function rainbow(c: Ctx, k: number, a: number) { c.save(); c.globalAlpha = a * 0.75; ['#ff6b6b', '#ffa04d', '#ffd84d', '#6fd96f', '#6fd3ff', '#c9a7ff'].forEach((col, i) => line(c, 8.500, col, () => c.arc(180, FLOOR - 6, 164 - i * 8.200, Math.PI, Math.PI + Math.PI * k))); c.restore() }
