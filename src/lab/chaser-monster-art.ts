import { ball, drawPi, INK, line, type Ctx, type Look, type Mood as OldMood } from '../components/chaserArt'
import type { Kind } from './chaser-monsters'

/**
 * Chaser, prototype: the four new monsters, drawn the way Pi and the sweets
 * are (src/components/chaserArt.ts): feet at (0, 0), facing you, about 100
 * units tall. `solid`, `eye` and `mouth` are that file's own, copied because
 * a prototype leaves the real game's files alone; two sleepy faces are new.
 */
export type Mood = OldMood | 'sleep' | 'sleepy'
const TAU = Math.PI * 2

/** Fills the shape, with a dark lower side for depth, and a thin edge. */
function solid(c: Ctx, shape: () => void, face: string, side: string, top: number, bottom: number) {
  c.lineJoin = 'round'; c.lineCap = 'round'
  const g = c.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, face); g.addColorStop(0.62, face); g.addColorStop(1, side)
  c.fillStyle = g; c.beginPath(); shape(); c.fill()
  c.strokeStyle = side; c.lineWidth = 3; c.beginPath(); shape(); c.stroke()
}
function eye(c: Ctx, x: number, y: number, r: number, mood: Mood, look: Look, t: number, inner: number) {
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
function mouth(c: Ctx, x: number, y: number, w: number, mood: Mood, t: number) {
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

export interface MonsterPose {
  mood: Mood; look: Look; t: number
  /** Feet apart in the air, arms up (0 to 1), arms thrown back or reaching (-1 to 1). */
  kick: number; up: number; swing: number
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
  else drawPi(c, { ...p, mood: p.mood === 'sleep' || p.mood === 'sleepy' ? 'ok' : p.mood })
}
