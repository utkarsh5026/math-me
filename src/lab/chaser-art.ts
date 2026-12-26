/**
 * Chaser's cast, drawn on a canvas. Everyone stands with their feet at (0, 0),
 * faces you, and is about 100 units tall, so the same drawing works tiny on
 * the board and huge in the close-up strip. Nothing here knows the rules.
 */
export type Ctx = CanvasRenderingContext2D
export const INK = '#2a1f5c'
const TAU = Math.PI * 2

export const ball = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); c.fill() }
export const line = (c: Ctx, w: number, col: string, go: () => void) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); go(); c.stroke() }

/** Fills the shape, with a dark lower side for depth, a top light, and an ink line round it. */
function solid(c: Ctx, shape: () => void, face: string, side: string, ink: number, top: number, bottom: number) {
  c.lineJoin = 'round'; c.lineCap = 'round'
  if (ink) { c.strokeStyle = INK; c.lineWidth = ink * 2; c.beginPath(); shape(); c.stroke() }
  const g = c.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, face); g.addColorStop(0.62, face); g.addColorStop(1, side)
  c.fillStyle = g; c.beginPath(); shape(); c.fill()
  if (!ink) { c.strokeStyle = side; c.lineWidth = 3; c.beginPath(); shape(); c.stroke() }
}

// ---------- faces ----------

export type Mood = 'ok' | 'scared' | 'terror' | 'brave' | 'happy' | 'squished'
  | 'hunt' | 'drool' | 'pounce' | 'splat' | 'dizzy' | 'cross' | 'gotcha' | 'shock'
/** Where the eyes look, -1 to 1 each way, and whether they are shut in a blink. */
export interface Look { x: number; y: number; shut?: boolean }

function eye(c: Ctx, x: number, y: number, r: number, mood: Mood, look: Look, t: number, inner: number) {
  if (mood === 'splat' || mood === 'squished') { line(c, r * 0.45, INK, () => { c.moveTo(x - inner * r * 0.7, y - r * 0.6); c.lineTo(x + inner * r * 0.6, y); c.lineTo(x - inner * r * 0.7, y + r * 0.6) }); return }
  if (mood === 'happy' || mood === 'gotcha') { line(c, r * 0.5, INK, () => { c.moveTo(x - r * 0.8, y + r * 0.35); c.quadraticCurveTo(x, y - r, x + r * 0.8, y + r * 0.35) }); return }
  if (mood === 'brave' || look.shut) { line(c, r * 0.42, INK, () => { c.moveTo(x - r * 0.8, y); c.quadraticCurveTo(x, y + r * 0.6, x + r * 0.8, y) }); return }
  const big = mood === 'terror' || mood === 'shock' ? 1.35 : mood === 'pounce' ? 1.15 : 1
  ball(c, x, y, r * big + 1.6, r * big + 1.6, INK); ball(c, x, y, r * big, r * big, '#fff')
  if (mood === 'dizzy') {
    line(c, r * 0.24, INK, () => { for (let i = 0; i <= 26; i++) { const a = i * 0.5 + t * 9, q = (i / 26) * r * 0.8; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q) } })
    return
  }
  const p = mood === 'terror' || mood === 'shock' ? 0.32 : mood === 'drool' || mood === 'pounce' ? 0.66 : 0.54
  const px = x + look.x * r * 0.42, py = y + look.y * r * 0.42
  ball(c, px, py, r * p, r * p, INK); ball(c, px - r * 0.16, py - r * 0.2, r * p * 0.34, r * p * 0.34, '#fff')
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

export interface Pose { mood: Mood; look: Look; t: number; /** Feet apart, for a step in the air. */ kick?: number; ink?: number; /** Arms up, 0 to 1. */ up?: number }

const feet = (c: Ctx, col: string, kick: number, wide: number, ink: number) => { for (const d of [-1, 1]) { const y = -3 - Math.max(0, d * kick) * 7; if (ink) ball(c, d * wide, y, 8.5 + ink, 5 + ink, INK); ball(c, d * wide, y, 8.5, 5, col) } }

export function drawSweet(c: Ctx, kind: number, p: Pose) {
  const s = SWEETS[kind % SWEETS.length], ink = p.ink ?? 0, { t } = p, up = p.up ?? 0
  feet(c, s.side, p.kick ?? 0, 13, ink)
  const arm = (y: number, x: number) => { for (const d of [-1, 1]) { const go = () => { c.moveTo(d * x, y); c.quadraticCurveTo(d * (x + 10), y + 6 - up * 12, d * (x + 11), y + 12 - up * 34 + Math.sin(t * 16 + d) * up * 4) }; if (ink) line(c, 7 + ink * 2, INK, go); line(c, 7, s.side, go) } }
  if (kind % 6 === 0) {
    arm(-26, 30)
    solid(c, () => { c.moveTo(-34, -8); c.bezierCurveTo(-34, -48, -20, -74, 0, -74); c.bezierCurveTo(20, -74, 34, -48, 34, -8); c.quadraticCurveTo(0, 2, -34, -8); c.closePath() }, s.face, s.side, ink, -74, -4)
    c.fillStyle = '#ffffffcc'; for (const [x, y] of [[-14, -60], [8, -64], [20, -44], [-24, -34], [-25, -18], [25, -22], [12, -14], [-8, -12], [2, -52]]) c.fillRect(x, y, 3.4, 3.4)
  } else if (kind % 6 === 1) {
    arm(-26, 31)
    solid(c, () => { c.roundRect(-33, -66, 66, 62, 20) }, s.face, s.side, ink, -66, 0)
    ball(c, 0, -57, 26, 8, '#ffffff'); ball(c, 0, -56, 19, 5, '#ffe3ee')
  } else if (kind % 6 === 2) {
    for (const d of [-1, 1]) { c.save(); c.translate(d * 27, -34); c.rotate(d * (Math.sin(t * 7) * 0.12 - up * 0.5)); solid(c, () => { c.moveTo(0, 0); c.lineTo(d * 24, -17); c.quadraticCurveTo(d * 17, -8, d * 25, 0); c.quadraticCurveTo(d * 17, 8, d * 24, 17); c.closePath() }, s.pale, s.face, ink, -17, 17); c.restore() }
    solid(c, () => { c.ellipse(0, -34, 33, 31, 0, 0, TAU) }, s.face, s.side, ink, -65, -3)
    c.save(); c.beginPath(); c.ellipse(0, -34, 32, 30, 0, 0, TAU); c.clip(); line(c, 7, '#ffffff66', () => { c.moveTo(-34, -48); c.quadraticCurveTo(-6, -70, 34, -62); c.moveTo(-34, -14); c.quadraticCurveTo(0, 2, 34, -12) }); c.restore()
  } else if (kind % 6 === 3) {
    arm(-24, 32)
    solid(c, () => { c.roundRect(-35, -26, 70, 24, 12) }, s.face, s.side, ink, -26, 0)
    solid(c, () => { c.moveTo(-32, -26); for (let i = 0; i <= 7; i++) c.quadraticCurveTo(-32 + i * 9.1 - 4.5, -20 - (i % 2) * 2, -32 + i * 9.1, -26); c.lineTo(32, -32); c.lineTo(-32, -32); c.closePath() }, '#fff6fb', '#ffb7d2', ink, -34, -18)
    solid(c, () => { c.moveTo(-36, -30); c.bezierCurveTo(-36, -58, -20, -69, 0, -69); c.bezierCurveTo(20, -69, 36, -58, 36, -30); c.closePath() }, s.face, s.side, ink, -69, -24)
  } else if (kind % 6 === 4) {
    arm(-30, 27)
    c.save(); c.rotate(0.06)
    solid(c, () => { c.moveTo(-27, -28); c.bezierCurveTo(-34, -62, -20, -80, 3, -79); c.bezierCurveTo(27, -78, 33, -58, 26, -42); c.bezierCurveTo(20, -28, 32, -18, 24, -8); c.bezierCurveTo(8, 2, -24, 2, -27, -28); c.closePath() }, s.face, s.side, ink, -80, 0)
    c.restore()
  } else {
    arm(-28, 29)
    solid(c, () => { c.moveTo(-31, -34); c.lineTo(-24, -4); c.quadraticCurveTo(0, 3, 24, -4); c.lineTo(31, -34); c.closePath() }, '#ff8fb8', '#d65a8a', ink, -34, 0)
    line(c, 2.5, '#d65a8a88', () => { for (const x of [-16, 0, 16]) { c.moveTo(x * 1.1, -30); c.lineTo(x * 0.85, -4) } })
    solid(c, () => { c.moveTo(-36, -34); c.bezierCurveTo(-42, -54, -26, -60, -22, -62); c.bezierCurveTo(-20, -78, -6, -84, 0, -84); c.bezierCurveTo(6, -84, 20, -78, 22, -62); c.bezierCurveTo(26, -60, 42, -54, 36, -34); c.closePath() }, s.face, s.side, ink, -84, -30)
    if (ink) ball(c, 1, -88, 8 + ink, 8 + ink, INK); ball(c, 1, -88, 8, 8, '#ff5c6b'); ball(c, -2, -91, 2.4, 2, '#ffffffcc')
  }
  // A wet shine on top, then the face.
  if (kind % 6 !== 1) { c.save(); c.translate(-15, -s.h + 14); c.rotate(-0.6); ball(c, 0, 0, 9, 4, '#ffffff99'); c.restore() }
  const y = -s.eyes, r = 8.2
  ball(c, -21, y + 12, 5, 3.4, '#ff5c8a66'); ball(c, 21, y + 12, 5, 3.4, '#ff5c8a66')
  eye(c, -11, y, r, p.mood, p.look, t, 1); eye(c, 11, y, r, p.mood, p.look, t, -1)
  mouth(c, 0, y + 14, 8, p.mood, t)
  if (p.mood === 'scared' || p.mood === 'terror') { sweat(c, -26, -s.h + 6, (t * 1.4) % 1, -1); sweat(c, 26, -s.h + 6, (t * 1.4 + 0.5) % 1, 1) }
}

// ---------- Pi ----------

const pi = (() => {
  let body: Path2D | null = null, folds: Path2D | null = null
  return () => {
    body ??= new Path2D('M-32 -26c-8-22 10-46 32-46s40 24 32 46c-4 14-16 24-32 24S-28 -12 -32 -26z')
    folds ??= new Path2D('M-14 -66c4 6 2 13-2 18M6 -71c-2 9 2 16 8 18M-26 -44c6-2 10 2 12 6M20 -48c-6 0-8 4-8 8')
    return { body, folds }
  }
})()

/** Pi, the pink brain, in its bib. `swing` moves its arms: -1 thrown back, 1 reaching out. */
export function drawPi(c: Ctx, p: Pose & { swing?: number }) {
  const { body, folds } = pi(), ink = p.ink ?? 0, { t } = p, up = p.up ?? 0, sw = p.swing ?? 0
  for (const d of [-1, 1]) {
    const y = -5 - Math.max(0, d * (p.kick ?? 0)) * 9
    const leg = () => { c.moveTo(d * 13, -14); c.lineTo(d * 14, y) }
    if (ink) { line(c, 9 + ink * 2, INK, leg); ball(c, d * 16, y + 1, 11 + ink, 6 + ink, INK) }
    line(c, 9, '#e8628f', leg); ball(c, d * 16, y + 1, 11, 6, '#c9417a')
  }
  c.save(); c.translate(0, -10); c.scale(1.12, 1.12)
  for (const d of [-1, 1]) {
    const go = () => { c.moveTo(d * 28, -28); c.quadraticCurveTo(d * 42, -28 - up * 14, d * (41 + sw * 4), -18 - up * 40 - sw * 14 + Math.sin(t * 15 + d) * up * 3) }
    if (ink) line(c, 9 + ink * 2, INK, go)
    line(c, 9, '#ff8fb8', go); ball(c, d * (41 + sw * 4), -18 - up * 40 - sw * 14 + Math.sin(t * 15 + d) * up * 3, 6, 6, '#ff8fb8')
  }
  if (ink) { c.strokeStyle = INK; c.lineWidth = ink * 2; c.lineJoin = 'round'; c.stroke(body) }
  const g = c.createRadialGradient(-10, -56, 6, 0, -34, 48)
  g.addColorStop(0, '#ffc0d8'); g.addColorStop(0.45, '#ff8fb8'); g.addColorStop(1, '#e8628f')
  c.fillStyle = g; c.fill(body)
  c.strokeStyle = '#e0527f'; c.lineWidth = 3.4; c.lineCap = 'round'; c.stroke(folds)
  // The bib, tied round the middle.
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-22, -16); c.quadraticCurveTo(0, -8, 22, -16); c.quadraticCurveTo(20, 3, 0, 4); c.quadraticCurveTo(-20, 3, -22, -16); c.closePath(); c.fill()
  c.strokeStyle = ink ? INK : '#d65a8a'; c.lineWidth = ink || 2; c.stroke()
  c.fillStyle = '#ff6b8b'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-11, -7, -5, -13, 0, -8); c.bezierCurveTo(5, -13, 11, -7, 0, 0); c.fill()
  ball(c, -23, -27, 5, 3.6, '#ff3d7455'); ball(c, 23, -27, 5, 3.6, '#ff3d7455')
  eye(c, -12, -40, 9, p.mood, p.look, t, 1); eye(c, 12, -40, 9, p.mood, p.look, t, -1)
  mouth(c, 0, -26, 9.5, p.mood, t)
  if (p.mood === 'cross') { line(c, 3, '#e0244f', () => { const b = Math.sin(t * 12) * 1.2; c.moveTo(18, -62 - b); c.lineTo(22, -57); c.lineTo(17, -54 + b); c.moveTo(30, -61 - b); c.lineTo(26, -57); c.lineTo(31, -53 + b) }) }
  c.restore()
}

/** Little stars going round a sore head, `y` above the feet; the back ones first when `back`. */
export function drawStars(c: Ctx, t: number, y: number, w: number, back: boolean, ink = 0) {
  for (let i = 0; i < 4; i++) {
    const a = t * 5 + (i * TAU) / 4
    if (Math.sin(a) < 0 !== back) continue
    c.save(); c.translate(Math.cos(a) * w, y + Math.sin(a) * w * 0.28); c.rotate(t * 3 + i); star(c, 7.5, i % 2 ? '#fff2b8' : '#ffc83d', ink); c.restore()
  }
}
export function star(c: Ctx, r: number, col: string, ink = 0, points = 5, deep = 0.45) {
  c.beginPath()
  for (let i = 0; i < points * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / points, q = i % 2 ? r * deep : r; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) }
  c.closePath(); c.lineJoin = 'round'
  if (ink) { c.strokeStyle = INK; c.lineWidth = ink * 2; c.stroke() }
  c.fillStyle = col; c.fill()
}

/** A fat cartoon word, outlined twice so it reads on anything. */
export function word(c: Ctx, s: string, px: number, col: string) {
  c.font = `700 ${px}px Fredoka, "Nunito", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  c.strokeStyle = '#fff'; c.lineWidth = px * 0.42; c.strokeText(s, 0, 0)
  c.strokeStyle = INK; c.lineWidth = px * 0.24; c.strokeText(s, 0, 0)
  c.fillStyle = col; c.fillText(s, 0, 0)
}
