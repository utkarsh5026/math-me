import type { Kind } from '../lib/chaser'

/**
 * Chaser's cast, drawn on a canvas: six sweets (one of them is you), Pi in its
 * bib, four more monsters (Gobb, Gumbo, Boing and Floss), and the stars and words that fly about. Everyone stands with their feet
 * at (0, 0), faces you, and is about 100 units tall. Nothing here knows the
 * rules; chaserShow.ts decides who wears which face and when.
 */
export type Ctx = CanvasRenderingContext2D
export const INK = '#2a1f5c'
const TAU = Math.PI * 2

export const ball = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); c.fill() }
export const line = (c: Ctx, w: number, col: string, go: () => void) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); go(); c.stroke() }

/** Fills the shape, with a dark lower side for depth, and a thin edge. */
function solid(c: Ctx, shape: () => void, face: string, side: string, top: number, bottom: number) {
  c.lineJoin = 'round'; c.lineCap = 'round'
  const g = c.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, face); g.addColorStop(0.62, face); g.addColorStop(1, side)
  c.fillStyle = g; c.beginPath(); shape(); c.fill()
  c.strokeStyle = side; c.lineWidth = 3; c.beginPath(); shape(); c.stroke()
}

// ---------- faces ----------

export type Mood = 'ok' | 'scared' | 'terror' | 'brave' | 'happy' | 'squished'
  | 'sleep' | 'sleepy'
  | 'hunt' | 'drool' | 'pounce' | 'splat' | 'dizzy' | 'cross' | 'gotcha' | 'shock'
/** Where the eyes look, -1 to 1 each way, and whether they are shut in a blink. */
export interface Look { x: number; y: number; shut?: boolean }

export function eye(c: Ctx, x: number, y: number, r: number, mood: Mood, look: Look, t: number, inner: number) {
  if (mood === 'splat' || mood === 'squished') { line(c, r * 0.45, INK, () => { c.moveTo(x - inner * r * 0.7, y - r * 0.6); c.lineTo(x + inner * r * 0.6, y); c.lineTo(x - inner * r * 0.7, y + r * 0.6) }); return }
  if (mood === 'happy' || mood === 'gotcha') { line(c, r * 0.5, INK, () => { c.moveTo(x - r * 0.8, y + r * 0.35); c.quadraticCurveTo(x, y - r, x + r * 0.8, y + r * 0.35) }); return }
  if (mood === 'brave' || mood === 'sleep' || look.shut) { line(c, r * 0.42, INK, () => { c.moveTo(x - r * 0.8, y); c.quadraticCurveTo(x, y + r * 0.6, x + r * 0.8, y) }); return }
  const big = mood === 'terror' || mood === 'shock' ? 1.35 : mood === 'pounce' ? 1.15 : 1
  ball(c, x, y, r * big + 1.6, r * big + 1.6, INK); ball(c, x, y, r * big, r * big, '#fff')
  if (mood === 'dizzy') {
    line(c, r * 0.24, INK, () => { for (let i = 0; i <= 26; i++) { const a = i * 0.5 + t * 9, q = (i / 26) * r * 0.8; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q) } })
    return
  }
  const p = mood === 'terror' || mood === 'shock' ? 0.32 : mood === 'drool' || mood === 'pounce' ? 0.66 : 0.54
  const px = x + look.x * r * 0.42, py = y + look.y * r * 0.42
  ball(c, px, py, r * p, r * p, INK); ball(c, px - r * 0.16, py - r * 0.2, r * p * 0.34, r * p * 0.34, '#fff')
  // Heavy lids.
  if (mood === 'sleepy') { c.save(); c.beginPath(); c.ellipse(x, y, r + 1, r + 1, 0, 0, TAU); c.clip(); c.fillStyle = '#e06a22'; c.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * (1.5 + Math.max(0, Math.sin(t * 2)) * 0.5)); c.restore() }
  if (mood === 'hunt' || mood === 'cross' || mood === 'pounce') line(c, r * 0.42, INK, () => { c.moveTo(x - inner * r * 1.25, y - r * 1.25); c.lineTo(x + inner * r * 0.9, y - r * (mood === 'hunt' ? 0.85 : 0.6)) })
  if (mood === 'scared' || mood === 'terror') line(c, r * 0.34, INK, () => { c.moveTo(x - inner * r * 1.1, y - r * 1.2 * big); c.lineTo(x + inner * r * 0.7, y - r * 1.75 * big) })
}

export function mouth(c: Ctx, x: number, y: number, w: number, mood: Mood, t: number) {
  const open = (h: number, tongue = true) => {
    c.save(); c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - w * 0.18, x + w, y); c.quadraticCurveTo(x + w * 0.9, y + h, x, y + h); c.quadraticCurveTo(x - w * 0.9, y + h, x - w, y); c.closePath()
    c.fillStyle = '#4a1230'; c.fill(); c.clip()
    if (tongue) ball(c, x, y + h * 0.95, w * 0.62, h * 0.42, '#ff6b8b')
    c.restore()
  }
  const wavy = () => line(c, w * 0.24, INK, () => { for (let i = 0; i <= 12; i++) c[i ? 'lineTo' : 'moveTo'](x - w * 0.8 + (i / 12) * w * 1.6, y + 3 + Math.sin(i * 1.3 + t * 14) * w * 0.14) })
  switch (mood) {
    case 'ok': line(c, w * 0.24, INK, () => { c.moveTo(x - w * 0.6, y); c.quadraticCurveTo(x, y + w * 0.6, x + w * 0.6, y) }); break
    case 'sleep': case 'sleepy': ball(c, x, y + w * 0.3, w * 0.34, w * (0.28 + 0.16 * Math.max(0, Math.sin(t * 2))), '#4a1230'); break
    case 'brave': line(c, w * 0.24, INK, () => { c.moveTo(x - w * 0.45, y + 2); c.lineTo(x + w * 0.45, y + 2) }); break
    case 'scared': case 'dizzy': wavy(); break
    case 'terror': case 'shock': ball(c, x, y + w * 0.5, w * 0.5, w * 0.75, '#4a1230'); ball(c, x, y + w * 0.9, w * 0.32, w * 0.3, '#ff6b8b'); break
    case 'happy': case 'gotcha': open(w * 1.1); break
    case 'squished': case 'splat': line(c, w * 0.24, INK, () => { c.moveTo(x - w * 0.7, y + w * 0.3); c.lineTo(x - w * 0.25, y - w * 0.05); c.lineTo(x + w * 0.2, y + w * 0.35); c.lineTo(x + w * 0.7, y) }); break
    case 'hunt': line(c, w * 0.24, INK, () => { c.moveTo(x - w * 0.7, y); c.quadraticCurveTo(x + w * 0.2, y + w * 0.75, x + w * 0.85, y - w * 0.2) }); break
    case 'cross': line(c, w * 0.24, INK, () => { c.moveTo(x - w * 0.65, y + w * 0.3); c.quadraticCurveTo(x, y - w * 0.3, x + w * 0.65, y + w * 0.3) }); break
    case 'drool': open(w * (0.8 + Math.sin(t * 9) * 0.08)); ball(c, x + w * 0.7, y + w * 0.7 + ((t * 0.9) % 1) * w * 0.6, w * 0.13, w * 0.24, '#6fd3ff'); break
    case 'pounce': open(w * 1.75); c.fillStyle = '#fff'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * w * 0.62, y - 1); c.lineTo(x + d * w * 0.2, y - 1); c.lineTo(x + d * w * 0.4, y + w * 0.5); c.closePath(); c.fill() } break
  }
}

/** A drop of sweat flying off, `k` 0 to 1. */
const sweat = (c: Ctx, x: number, y: number, k: number, d: number) => { c.save(); c.globalAlpha *= 1 - k; c.translate(x + d * k * 20, y - Math.sin(k * 3) * 18 + k * 6); c.rotate(d * 0.7); ball(c, 0, 0, 3.4, 5.4, '#6fd3ff'); c.restore() }

// ---------- the sweets ----------

interface Sweet { name: string; face: string; side: string; pale: string; /** Height of the eyes above the feet. */ eyes: number; h: number }
/** One of these is you, a different one on every board. */
export const SWEETS: readonly Sweet[] = [
  { name: 'Gumdrop', face: '#3ddcab', side: '#16916c', pale: '#a8f5dc', eyes: 40, h: 72 },
  { name: 'Marshmallow', face: '#fff1f6', side: '#f0a9c6', pale: '#ffffff', eyes: 40, h: 68 },
  { name: 'Toffee', face: '#6fd3ff', side: '#2a86c4', pale: '#c9f0ff', eyes: 34, h: 66 },
  { name: 'Macaron', face: '#c9a7ff', side: '#8558d6', pale: '#eadcff', eyes: 47, h: 68 },
  { name: 'Jelly bean', face: '#ffa04d', side: '#d4601c', pale: '#ffd9ae', eyes: 46, h: 78 },
  { name: 'Cupcake', face: '#ffd84d', side: '#d99a00', pale: '#fff2b8', eyes: 50, h: 88 },
]

export interface Pose { mood: Mood; look: Look; t: number; /** Feet apart, for a step in the air. */ kick?: number; /** Arms up, 0 to 1. */ up?: number }

const feet = (c: Ctx, col: string, kick: number, wide: number) => { for (const d of [-1, 1]) { const y = -3 - Math.max(0, d * kick) * 7; ball(c, d * wide, y, 8.5, 5, col) } }

export function drawSweet(c: Ctx, kind: number, p: Pose) {
  const s = SWEETS[kind % SWEETS.length], { t } = p, up = p.up ?? 0
  feet(c, s.side, p.kick ?? 0, 13)
  const arm = (y: number, x: number) => { for (const d of [-1, 1]) { const go = () => { c.moveTo(d * x, y); c.quadraticCurveTo(d * (x + 10), y + 6 - up * 12, d * (x + 11), y + 12 - up * 34 + Math.sin(t * 16 + d) * up * 4) }; line(c, 7, s.side, go) } }
  if (kind % 6 === 0) {
    arm(-26, 30)
    solid(c, () => { c.moveTo(-34, -8); c.bezierCurveTo(-34, -48, -20, -74, 0, -74); c.bezierCurveTo(20, -74, 34, -48, 34, -8); c.quadraticCurveTo(0, 2, -34, -8); c.closePath() }, s.face, s.side, -74, -4)
    c.fillStyle = '#ffffffcc'; for (const [x, y] of [[-14, -60], [8, -64], [20, -44], [-24, -34], [-25, -18], [25, -22], [12, -14], [-8, -12], [2, -52]]) c.fillRect(x, y, 3.4, 3.4)
  } else if (kind % 6 === 1) {
    arm(-26, 31)
    solid(c, () => { c.roundRect(-33, -66, 66, 62, 20) }, s.face, s.side, -66, 0)
    ball(c, 0, -57, 26, 8, '#ffffff'); ball(c, 0, -56, 19, 5, '#ffe3ee')
  } else if (kind % 6 === 2) {
    for (const d of [-1, 1]) { c.save(); c.translate(d * 27, -34); c.rotate(d * (Math.sin(t * 7) * 0.12 - up * 0.5)); solid(c, () => { c.moveTo(0, 0); c.lineTo(d * 24, -17); c.quadraticCurveTo(d * 17, -8, d * 25, 0); c.quadraticCurveTo(d * 17, 8, d * 24, 17); c.closePath() }, s.pale, s.face, -17, 17); c.restore() }
    solid(c, () => { c.ellipse(0, -34, 33, 31, 0, 0, TAU) }, s.face, s.side, -65, -3)
    c.save(); c.beginPath(); c.ellipse(0, -34, 32, 30, 0, 0, TAU); c.clip(); line(c, 7, '#ffffff66', () => { c.moveTo(-34, -48); c.quadraticCurveTo(-6, -70, 34, -62); c.moveTo(-34, -14); c.quadraticCurveTo(0, 2, 34, -12) }); c.restore()
  } else if (kind % 6 === 3) {
    arm(-24, 32)
    solid(c, () => { c.roundRect(-35, -26, 70, 24, 12) }, s.face, s.side, -26, 0)
    solid(c, () => { c.moveTo(-32, -26); for (let i = 0; i <= 7; i++) c.quadraticCurveTo(-32 + i * 9.1 - 4.5, -20 - (i % 2) * 2, -32 + i * 9.1, -26); c.lineTo(32, -32); c.lineTo(-32, -32); c.closePath() }, '#fff6fb', '#ffb7d2', -34, -18)
    solid(c, () => { c.moveTo(-36, -30); c.bezierCurveTo(-36, -58, -20, -69, 0, -69); c.bezierCurveTo(20, -69, 36, -58, 36, -30); c.closePath() }, s.face, s.side, -69, -24)
  } else if (kind % 6 === 4) {
    arm(-30, 27)
    c.save(); c.rotate(0.06)
    solid(c, () => { c.moveTo(-27, -28); c.bezierCurveTo(-34, -62, -20, -80, 3, -79); c.bezierCurveTo(27, -78, 33, -58, 26, -42); c.bezierCurveTo(20, -28, 32, -18, 24, -8); c.bezierCurveTo(8, 2, -24, 2, -27, -28); c.closePath() }, s.face, s.side, -80, 0)
    c.restore()
  } else {
    arm(-28, 29)
    solid(c, () => { c.moveTo(-31, -34); c.lineTo(-24, -4); c.quadraticCurveTo(0, 3, 24, -4); c.lineTo(31, -34); c.closePath() }, '#ff8fb8', '#d65a8a', -34, 0)
    line(c, 2.5, '#d65a8a88', () => { for (const x of [-16, 0, 16]) { c.moveTo(x * 1.1, -30); c.lineTo(x * 0.85, -4) } })
    solid(c, () => { c.moveTo(-36, -34); c.bezierCurveTo(-42, -54, -26, -60, -22, -62); c.bezierCurveTo(-20, -78, -6, -84, 0, -84); c.bezierCurveTo(6, -84, 20, -78, 22, -62); c.bezierCurveTo(26, -60, 42, -54, 36, -34); c.closePath() }, s.face, s.side, -84, -30)
    ball(c, 1, -88, 8, 8, '#ff5c6b'); ball(c, -2, -91, 2.4, 2, '#ffffffcc')
  }
  // A wet shine on top, then the face.
  if (kind % 6 !== 1) { c.save(); c.translate(-15, -s.h + 14); c.rotate(-0.6); ball(c, 0, 0, 9, 4, '#ffffff99'); c.restore() }
  const y = -s.eyes, r = 8.2
  ball(c, -21, y + 12, 5, 3.4, '#ff5c8a66'); ball(c, 21, y + 12, 5, 3.4, '#ff5c8a66')
  eye(c, -11, y, r, p.mood, p.look, t, 1); eye(c, 11, y, r, p.mood, p.look, t, -1)
  mouth(c, 0, y + 14, 8, p.mood, t)
  if (p.mood === 'scared' || p.mood === 'terror') { sweat(c, -26, -s.h + 6, (t * 1.4) % 1, -1); sweat(c, 26, -s.h + 6, (t * 1.4 + 0.5) % 1, 1) }
}

// ---------- Pi and the other monsters ----------

const pi = (() => {
  let body: Path2D | null = null, folds: Path2D | null = null
  return () => {
    body ??= new Path2D('M-32 -26c-8-22 10-46 32-46s40 24 32 46c-4 14-16 24-32 24S-28 -12 -32 -26z')
    folds ??= new Path2D('M-14 -66c4 6 2 13-2 18M6 -71c-2 9 2 16 8 18M-26 -44c6-2 10 2 12 6M20 -48c-6 0-8 4-8 8')
    return { body, folds }
  }
})()

/** Pi, the pink brain, in its bib. `swing` moves its arms: -1 thrown back, 1 reaching out. `smooth` leaves out the folds, for when a hat covers most of them. */
export function drawPi(c: Ctx, p: Pose & { swing?: number; smooth?: boolean }) {
  const { body, folds } = pi(), { t } = p, up = p.up ?? 0, sw = p.swing ?? 0
  for (const d of [-1, 1]) {
    const y = -5 - Math.max(0, d * (p.kick ?? 0)) * 9
    const leg = () => { c.moveTo(d * 13, -14); c.lineTo(d * 14, y) }
    line(c, 9, '#e8628f', leg); ball(c, d * 16, y + 1, 11, 6, '#c9417a')
  }
  c.save(); c.translate(0, -10); c.scale(1.12, 1.12)
  for (const d of [-1, 1]) {
    const go = () => { c.moveTo(d * 28, -28); c.quadraticCurveTo(d * 42, -28 - up * 14, d * (41 + sw * 4), -18 - up * 40 - sw * 14 + Math.sin(t * 15 + d) * up * 3) }
    line(c, 9, '#ff8fb8', go); ball(c, d * (41 + sw * 4), -18 - up * 40 - sw * 14 + Math.sin(t * 15 + d) * up * 3, 6, 6, '#ff8fb8')
  }
  const g = c.createRadialGradient(-10, -56, 6, 0, -34, 48)
  g.addColorStop(0, '#ffc0d8'); g.addColorStop(0.45, '#ff8fb8'); g.addColorStop(1, '#e8628f')
  c.fillStyle = g; c.fill(body)
  if (!p.smooth) { c.strokeStyle = '#e0527f'; c.lineWidth = 3.4; c.lineCap = 'round'; c.stroke(folds) }
  // The bib, tied round the middle.
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-22, -16); c.quadraticCurveTo(0, -8, 22, -16); c.quadraticCurveTo(20, 3, 0, 4); c.quadraticCurveTo(-20, 3, -22, -16); c.closePath(); c.fill()
  c.strokeStyle = '#d65a8a'; c.lineWidth = 2; c.stroke()
  c.fillStyle = '#ff6b8b'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-11, -7, -5, -13, 0, -8); c.bezierCurveTo(5, -13, 11, -7, 0, 0); c.fill()
  ball(c, -23, -27, 5, 3.6, '#ff3d7455'); ball(c, 23, -27, 5, 3.6, '#ff3d7455')
  eye(c, -12, -40, 9, p.mood, p.look, t, 1); eye(c, 12, -40, 9, p.mood, p.look, t, -1)
  mouth(c, 0, -26, 9.5, p.mood, t)
  if (p.mood === 'cross') { line(c, 3, '#e0244f', () => { const b = Math.sin(t * 12) * 1.2; c.moveTo(18, -62 - b); c.lineTo(22, -57); c.lineTo(17, -54 + b); c.moveTo(30, -61 - b); c.lineTo(26, -57); c.lineTo(31, -53 + b) }) }
  c.restore()
}

export interface MonsterPose extends Pose {
  kick: number; up: number
  /** Arms: -1 thrown back, 1 reaching out. */
  swing: number
  /** How far Gobb has turned, in radians. */
  spin: number
  /** Off the ground: legs stretch out. */
  air: number
}

export const LOOKS: Record<Kind, { name: string; size: number; face: string; side: string; pale: string; /** How hard it lands. */ weight: number; /** Height of the head, for the stars. */ top: number; cry: string }> = {
  pi: { name: 'Pi', size: 1.34, face: '#ff8fb8', side: '#e8628f', pale: '#ffc0d8', weight: 1, top: 96, cry: 'PI!' },
  gobb: { name: 'Gobb', size: 1.3, face: '#ff6b6b', side: '#b8324a', pale: '#fff4e8', weight: 1.35, top: 98, cry: 'GOBB!' },
  boing: { name: 'Boing', size: 1.36, face: '#a4e04a', side: '#5a9a14', pale: '#e4f9b0', weight: 0.7, top: 88, cry: 'BOING!' },
  floss: { name: 'Floss', size: 1.36, face: '#c9b0ff', side: '#8b6be0', pale: '#f0e6ff', weight: 0.1, top: 104, cry: 'FLOSS!' },
  gumbo: { name: 'Gumbo', size: 1.34, face: '#ff8a3d', side: '#cf4f14', pale: '#ffc48a', weight: 1.1, top: 104, cry: 'GUMBO!' },
}

const cheeks = (c: Ctx, x: number, y: number) => { for (const d of [-1, 1]) ball(c, d * x, y, 5.5, 3.6, '#ff3d7444') }
const shine = (c: Ctx, x: number, y: number, r: number) => { c.save(); c.translate(x, y); c.rotate(-0.6); ball(c, 0, 0, r, r * 0.45, '#ffffffaa'); c.restore() }

/** Gobb, a jawbreaker: a striped ball on two stubby feet that tuck in when it rolls. The shine stays put while the ball turns. */
function drawGobb(c: Ctx, p: MonsterPose) {
  const R = 42, L = LOOKS.gobb, rolling = Math.abs(p.spin % TAU) > 0.02
  if (!rolling) for (const d of [-1, 1]) ball(c, d * 17, -4 - Math.max(0, d * p.kick) * 9, 13, 7, '#7d1f3a')
  c.save(); c.translate(0, -R - (rolling ? 0 : 5)); c.rotate(p.spin)
  c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip()
  ball(c, 0, 0, R, R, L.pale)
  const cols = [L.face, '#ffc83d', '#6fd3ff', L.face, '#ffc83d', '#6fd3ff']
  cols.forEach((col, i) => {
    const a = (i / 6) * TAU
    c.fillStyle = col; c.beginPath(); c.moveTo(0, 0)
    c.quadraticCurveTo(Math.cos(a + 0.5) * R * 0.6, Math.sin(a + 0.5) * R * 0.6, Math.cos(a) * R * 1.1, Math.sin(a) * R * 1.1)
    c.arc(0, 0, R * 1.1, a, a + TAU / 12)
    c.quadraticCurveTo(Math.cos(a + TAU / 12 + 0.5) * R * 0.6, Math.sin(a + TAU / 12 + 0.5) * R * 0.6, 0, 0); c.fill()
  })
  ball(c, 0, 3, 29, 25, L.pale)
  c.restore()
  line(c, 3.4, L.side, () => c.arc(0, 0, R, 0, TAU))
  eye(c, -12, -4, 9, p.mood, p.look, p.t, 1); eye(c, 12, -4, 9, p.mood, p.look, p.t, -1)
  // One heavy brow, and one big tooth that sticks up.
  if (p.mood === 'hunt' || p.mood === 'cross') line(c, 6, INK, () => { c.moveTo(-23, -17); c.quadraticCurveTo(0, -8, 23, -17) })
  mouth(c, 0, 13, 10, p.mood, p.t)
  if (p.mood === 'hunt' || p.mood === 'cross') { c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(1, 7, 8, 9, 2.5); c.fill(); c.stroke() }
  c.restore()
  const g = c.createRadialGradient(-14, -R - 22, 4, 0, -R, R + 4)
  g.addColorStop(0, '#ffffff66'); g.addColorStop(0.45, '#ffffff00'); g.addColorStop(1, '#7d1f3a55')
  c.fillStyle = g; c.beginPath(); c.arc(0, -R - (rolling ? 0 : 5), R, 0, TAU); c.fill()
  shine(c, -19, -R - 26, 10)
}

/** Boing, a jelly frog: folded up on the ground, long legs trailing in the air. */
function drawBoing(c: Ctx, p: MonsterPose) {
  const L = LOOKS.boing, a = p.air, wob = Math.sin(p.t * 6) * 1.2
  for (const d of [-1, 1]) {
    // Back legs: a fat folded knee, or stretched out below.
    line(c, 13, L.side, () => { c.moveTo(d * 22, -20); c.quadraticCurveTo(d * (48 - a * 14), -26 + a * 22, d * (36 - a * 4), -5 + a * 26) })
    for (const q of [-7, 0, 7]) line(c, 6, L.side, () => { c.moveTo(d * (36 - a * 4), -5 + a * 26); c.lineTo(d * (36 - a * 4) + q + d * 4, 0 + a * 32) })
  }
  solid(c, () => { c.moveTo(-36 - wob, -20); c.bezierCurveTo(-40, -52, -26, -66, 0, -66); c.bezierCurveTo(26, -66, 40, -52, 36 + wob, -20); c.bezierCurveTo(32, -2, -32, -2, -36 - wob, -20); c.closePath() }, L.face, L.side, -66, 0)
  c.globalAlpha *= 0.8; ball(c, 0, -17, 23, 12, L.pale); c.globalAlpha /= 0.8
  // Bubbles set in the jelly.
  for (const [x, y, r] of [[-26, -34, 2.6], [27, -30, 3.2], [-20, -16, 2], [22, -44, 2]]) ball(c, x, y, r, r, '#ffffff77')
  for (const d of [-1, 1]) {
    line(c, 9, L.side, () => { c.moveTo(d * 19, -18); c.quadraticCurveTo(d * (24 + p.up * 14), -12 - p.up * 22 - a * 10, d * (17 + p.up * 22), -4 - p.up * 44 - a * 16) })
    solid(c, () => { c.ellipse(d * 18, -66, 15, 14, 0, 0, TAU) }, L.face, L.side, -80, -50)
    eye(c, d * 18, -68, 10, p.mood, p.look, p.t, -d)
  }
  cheeks(c, 27, -42)
  if (p.mood === 'hunt' || p.mood === 'sleepy') line(c, 3.4, INK, () => { c.moveTo(-25, -42); c.quadraticCurveTo(0, -27, 25, -42) }); else mouth(c, 0, -42, 15, p.mood, p.t)
  shine(c, -10, -57, 7)
}

/** Floss, a tuft of candyfloss with no feet: it has a paper cone for a tail and wisps for arms. */
function drawFloss(c: Ctx, p: MonsterPose) {
  const L = LOOKS.floss, w = (i: number, k = 1) => Math.sin(p.t * 2.6 + i * 1.7) * 2.4 * k
  const lean = -p.swing * 12
  c.save(); c.translate(lean, 0); c.rotate(w(3, 0.012))
  c.fillStyle = '#fff6fb'; c.beginPath(); c.moveTo(-15, -30); c.lineTo(15, -30); c.lineTo(lean * 0.6 + w(2), 4); c.closePath(); c.fill()
  c.save(); c.clip(); for (let i = 0; i < 4; i++) line(c, 4, '#ff8fb8', () => { c.moveTo(-18, -26 + i * 9); c.lineTo(18, -36 + i * 9) }); c.restore()
  c.restore()
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const k = i / 3; ball(c, d * (32 + k * 15 + p.swing * 5 * k), -44 - p.up * 32 * k + k * 8 + w(i + d, 1.4), 10 - k * 4, 9 - k * 3.6, i % 2 ? '#a9dcff' : L.face) }
  // The tuft: a ring of puffs, dark ones behind, light ones in front.
  const puffs = [[-26, -40, 17], [26, -40, 17], [-30, -58, 16], [30, -58, 16], [-19, -76, 16], [19, -76, 16], [0, -86, 16], [0, -34, 19], [-12, -32, 15], [13, -32, 15]]
  puffs.forEach(([x, y, r], i) => ball(c, x + w(i), y + 3 + w(i + 2), r + 2.5, r + 2.5, L.side))
  puffs.forEach(([x, y, r], i) => ball(c, x + w(i), y + w(i + 2), r, r, i % 3 === 1 ? '#a9dcff' : i % 3 ? '#ffc4e4' : L.face))
  ball(c, 0, -57, 30, 27, L.pale)
  // Spun threads.
  c.globalAlpha *= 0.55
  for (let i = 0; i < 4; i++) line(c, 2, i % 2 ? '#8fcaf5' : '#b795f5', () => c.ellipse(w(i), -58, 41 - i * 4, 30 - i * 6, 0.3 * i, p.t * 0.8 + i * 1.6, p.t * 0.8 + i * 1.6 + 1.5))
  c.globalAlpha /= 0.55
  line(c, 4, L.face, () => { c.moveTo(-2, -99); c.bezierCurveTo(-8, -112, 12 + w(5), -118, 8, -106) })
  cheeks(c, 21, -49)
  eye(c, -12, -60, 9.5, p.mood, p.look, p.t, 1); eye(c, 12, -60, 9.5, p.mood, p.look, p.t, -1)
  mouth(c, 0, -46, 8.5, p.mood, p.t)
}

/** Gumbo, a gummy bear in a nightcap. */
function drawGumbo(c: Ctx, p: MonsterPose) {
  const L = LOOKS.gumbo, asleep = p.mood === 'sleep', nod = asleep ? Math.sin(p.t * 2.2) * 2.5 + 4 : p.mood === 'sleepy' ? Math.max(0, Math.sin(p.t * 2)) * 4 : 0
  for (const d of [-1, 1]) { const y = -8 - Math.max(0, d * p.kick) * 9; solid(c, () => { c.ellipse(d * 19, y, 14, 10, d * 0.2, 0, TAU) }, L.face, L.side, y - 10, y + 10); ball(c, d * 20, y + 1, 6, 4, L.pale) }
  solid(c, () => { c.ellipse(0, -30, 31, 27 + (asleep ? Math.sin(p.t * 2.2) * 1.8 : 0), 0, 0, TAU) }, L.face, L.side, -58, -4)
  ball(c, 0, -26, 18, 15, '#ffc48a88')
  for (const d of [-1, 1]) line(c, 14, L.side, () => { c.moveTo(d * 25, -38); c.quadraticCurveTo(d * 36, -36 - p.up * 12, d * (34 + p.swing * 5), -26 - p.up * 40 - p.swing * 10) })
  for (const d of [-1, 1]) line(c, 9, L.face, () => { c.moveTo(d * 25, -38); c.quadraticCurveTo(d * 36, -36 - p.up * 12, d * (34 + p.swing * 5), -26 - p.up * 40 - p.swing * 10) })
  c.save(); c.translate(0, nod)
  for (const d of [-1, 1]) { solid(c, () => { c.ellipse(d * 25, -85, 11, 11, 0, 0, TAU) }, L.face, L.side, -96, -74); ball(c, d * 25, -84, 5.5, 5.5, L.pale) }
  solid(c, () => { c.ellipse(0, -65, 33, 27, 0, 0, TAU) }, L.face, L.side, -92, -40)
  ball(c, 0, -54, 15, 11, L.pale); ball(c, 0, -60, 5, 3.6, INK)
  shine(c, -18, -80, 8)
  cheeks(c, 24, -56)
  eye(c, -13, -69, 8.6, p.mood, p.look, p.t, 1); eye(c, 13, -69, 8.6, p.mood, p.look, p.t, -1)
  mouth(c, 0, -52, 8, p.mood, p.t)
  // The nightcap, its tip swinging behind the rest of it.
  const s = Math.sin(p.t * 3) * 3 - p.swing * 8
  solid(c, () => { c.moveTo(-24, -83); c.bezierCurveTo(-18, -112, 12, -116, 40 + s, -94); c.bezierCurveTo(28, -98, 24, -94, 24, -83); c.closePath() }, '#6fd3ff', '#2a86c4', -112, -80)
  solid(c, () => { c.roundRect(-28, -89, 56, 10, 5) }, '#ffffff', '#c9dff0', -89, -78)
  ball(c, 42 + s, -91, 7.5, 7.5, '#c9dff0'); ball(c, 41 + s, -92, 6.5, 6.5, '#ffffff')
  if (asleep) {
    const k = 0.5 + 0.5 * Math.sin(p.t * 2.2), r = 4 + k * 8
    c.globalAlpha *= 0.8; ball(c, 6 + r * 0.7, -57 + r * 0.4, r, r, '#d6f3ff'); line(c, 1.6, '#6fb9de', () => c.arc(6 + r * 0.7, -57 + r * 0.4, r, 0, TAU)); ball(c, 4 + r * 0.6, -59 + r * 0.2, r * 0.25, r * 0.2, '#fff'); c.globalAlpha /= 0.8
  }
  c.restore()
}

export function drawMonster(c: Ctx, kind: Kind, p: MonsterPose) {
  if (kind === 'gobb') drawGobb(c, p)
  else if (kind === 'boing') drawBoing(c, p)
  else if (kind === 'floss') drawFloss(c, p)
  else if (kind === 'gumbo') drawGumbo(c, p)
  else drawPi(c, p)
}

/** Little stars going round a sore head, `y` above the feet; the back ones first when `back`. */
export function drawStars(c: Ctx, t: number, y: number, w: number, back: boolean) {
  for (let i = 0; i < 4; i++) {
    const a = t * 5 + (i * TAU) / 4
    if (Math.sin(a) < 0 !== back) continue
    c.save(); c.translate(Math.cos(a) * w, y + Math.sin(a) * w * 0.28); c.rotate(t * 3 + i); star(c, 7.5, i % 2 ? '#fff2b8' : '#ffc83d'); c.restore()
  }
}
export function star(c: Ctx, r: number, col: string) {
  c.beginPath()
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) }
  c.closePath(); c.fillStyle = col; c.fill()
}

/** A fat cartoon word, outlined twice so it reads on anything. */
export function word(c: Ctx, s: string, px: number, col: string) {
  c.font = `700 ${px}px Fredoka, "Nunito", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  c.strokeStyle = '#fff'; c.lineWidth = px * 0.42; c.strokeText(s, 0, 0)
  c.strokeStyle = INK; c.lineWidth = px * 0.24; c.strokeText(s, 0, 0)
  c.fillStyle = col; c.fillText(s, 0, 0)
}
