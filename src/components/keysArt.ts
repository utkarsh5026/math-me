import { ball, line, star, type Ctx } from './chaserArt'
import { LOOKS } from './KeysPieces'
import { PALETTE } from './ui'

/** What Keys' show is drawn with: keys, the wheel, a round door that turns on its hinge, and what is kept behind it. */
export const TAU = Math.PI * 2, INK = '#2a1f5c'

export const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
export const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], col: string | CanvasGradient) => { rr(c, x, y, w, h, r); c.fillStyle = col; c.fill() }
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string) => { c.font = `700 ${px}px Fredoka, "Nunito", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.06) }
export const tick = (c: Ctx, x: number, y: number, s: number, col: string) => line(c, s * 0.32, col, () => { c.moveTo(x - s * 0.6, y); c.lineTo(x - s * 0.15, y + s * 0.45); c.lineTo(x + s * 0.65, y - s * 0.45) })

const SHAPES: Record<string, string> = {
  star: 'M12 2.8 14.7 8.6 21 9.3 16.3 13.6 17.6 19.9 12 16.7 6.4 19.9 7.7 13.6 3 9.3 9.3 8.6z',
  heart: 'M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z',
  moon: 'M15.5 3.2a8.8 8.8 0 1 0 5.3 13.5A7.2 7.2 0 0 1 15.5 3.2z',
  drop: 'M12 2.8c4.3 5.2 6.5 8.6 6.5 11.7a6.5 6.5 0 0 1-13 0c0-3.1 2.2-6.5 6.5-11.7z',
  diamond: 'M12 2.5 20.5 12 12 21.5 3.5 12z', triangle: 'M12 3.5 21 19.5 3 19.5z', circle: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z',
}
const paths = new Map<string, Path2D>()
const shape = (n: string) => { let p = paths.get(n); if (!p) paths.set(n, p = new Path2D(SHAPES[n])); return p }

/** A key with its tip at (0, 0) and its bow at the left, turned about its own shaft and bent. */
export function drawKey(c: Ctx, i: number, turn: number, bend: number, a: number) {
  const { shape: s, tone } = LOOKS[i % LOOKS.length], [face, side] = PALETTE[tone], k = Math.cos(turn)
  c.save(); c.scale(1, Math.sign(k || 1) * Math.max(0.2, Math.abs(k)))
  const shaft = (dy: number, w: number, col: string) => line(c, w, col, () => { c.moveTo(-34, dy); c.quadraticCurveTo(-14, dy, -2, dy + bend * 16) })
  shaft(2.5, 8, side); shaft(0, 7, face)
  c.save(); c.translate(-2, bend * 16); c.rotate(bend * 0.9); box(c, -7, 2, 5, 9, 1.5, side); box(c, -15, 2, 5, 7, 1.5, side); c.restore()
  ball(c, -42, 3, 15, 15, side); ball(c, -42, 0, 15, 15, face)
  // The picture stays the right way up, whichever way the key points.
  c.translate(-42, 0); c.rotate(-a); c.scale(0.86, 0.86); c.translate(-12, -12)
  c.fillStyle = '#fff'; c.fill(shape(s)); c.strokeStyle = 'rgb(42 31 92 / .35)'; c.lineWidth = 1.2; c.stroke(shape(s))
  c.restore()
}

/** What can be waiting in the next room. */
export const PRIZES = ['a heap of gold', 'a giant cake', 'a sleepy dragon', 'a rubber duck', 'a toadstool', 'a gumball machine'] as const
const heap = (c: Ctx, w: number, h: number) => {
  for (let r = 0; r < 4; r++) for (let i = 0, n = 7 - r * 2; i < n; i++) {
    const x = ((i - (n - 1) / 2) / 3.4) * w * 0.5 + (r % 2) * 2, y = -r * h * 0.25 - 5
    ball(c, x, y + 3, 9, 6, '#c98a00'); ball(c, x, y, 9, 6, '#ffc83d'); ball(c, x - 2, y - 1, 4, 2.2, '#fff0b0')
  }
}
/** What was locked away, standing at (0, 0), about 90 units tall. */
export function drawPrize(c: Ctx, kind: number, t: number) {
  ball(c, 0, 2, 52, 9, 'rgb(60 20 40 / .25)')
  if (kind === 0) {
    heap(c, 90, 62)
    const gem = (x: number, y: number, s: number, a: string, b: string) => { c.fillStyle = b; c.beginPath(); c.moveTo(x - s, y - s * 0.3); c.lineTo(x, y + s); c.lineTo(x + s, y - s * 0.3); c.lineTo(x + s * 0.5, y - s * 0.9); c.lineTo(x - s * 0.5, y - s * 0.9); c.closePath(); c.fill(); c.fillStyle = a; c.beginPath(); c.moveTo(x - s * 0.5, y - s * 0.3); c.lineTo(x, y + s); c.lineTo(x + s * 0.5, y - s * 0.3); c.closePath(); c.fill() }
    gem(0, -66, 15, '#ffb3cf', '#ff6b9d'); gem(-31, -26, 9, '#bdf0ff', '#2a9fd6'); gem(30, -24, 9, '#c9f7e5', '#22c493')
    c.save(); c.translate(18, -74 + Math.sin(t * 3) * 2); c.rotate(t); star(c, 6 + Math.sin(t * 6) * 2, '#fff'); c.restore()
  } else if (kind === 1) {
    const tier = (w: number, y: number, h: number, a: string, b: string) => { box(c, -w, y - h, w * 2, h, 7, b); box(c, -w, y - h, w * 2, h - 5, 7, a); c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const x = -w + (i + 0.5) * (w / 2.5); rr(c, x - w / 5, y - h - 2, w / 2.5, 10 + (i % 2) * 5, 5); c.fill() } }
    tier(48, 0, 32, '#ff8fb8', '#d65a8a'); tier(34, -30, 28, '#ffc83d', '#d99a00'); tier(20, -56, 22, '#6fd3ff', '#2a9fd6')
    for (const x of [-11, 0, 11]) { box(c, x - 2, -94, 4, 15, 2, '#7b61ff'); ball(c, x, -99 + Math.sin(t * 9 + x), 3.4, 6, '#ffa03d'); ball(c, x, -98, 1.7, 3, '#fff2b8') }
  } else if (kind === 2) {
    const b = Math.sin(t * 2) * 1.5
    line(c, 13, '#138a66', () => { c.moveTo(20, -10); c.quadraticCurveTo(62, -2, 54, -32) }); ball(c, 54, -36, 7, 9, '#ffc83d')
    ball(c, 8, -25, 37, 25 + b, '#138a66'); ball(c, 8, -28, 36, 24 + b, '#22c493')
    for (let i = 0; i < 4; i++) { c.fillStyle = '#ffc83d'; c.beginPath(); c.moveTo(-8 + i * 13, -47 - b); c.lineTo(0 + i * 13, -62 - b + Math.abs(i - 1) * 3); c.lineTo(6 + i * 13, -45 - b); c.closePath(); c.fill() }
    ball(c, -30, -24, 25, 20, '#138a66'); ball(c, -30, -27, 25, 20, '#22c493'); ball(c, -41, -18, 13, 9, '#7ee8c4')
    for (const x of [-45, -37]) ball(c, x, -20, 1.8, 2.2, INK)
    for (const x of [-38, -20]) line(c, 3, INK, () => { c.moveTo(x - 5, -33); c.quadraticCurveTo(x, -28, x + 5, -33) })
    for (const d of [0, 0.5]) { const k = (t * 0.4 + d) % 1; c.globalAlpha = 1 - k; text(c, 'z', -54 - k * 16, -40 - k * 34, 13 + k * 9, '#fff'); c.globalAlpha = 1 }
  } else if (kind === 3) {
    c.save(); c.translate(0, Math.sin(t * 3) * 2); c.rotate(Math.sin(t * 2.2) * 0.04)
    ball(c, 6, -22, 46, 25, '#d99a00'); ball(c, 6, -26, 46, 25, '#ffd84d'); c.fillStyle = '#ffd84d'; c.beginPath(); c.moveTo(36, -40); c.lineTo(63, -56); c.lineTo(50, -22); c.closePath(); c.fill()
    ball(c, -16, -66, 26, 25, '#ffd84d'); ball(c, 14, -28, 22, 13, '#f0b90b')
    ball(c, -41, -61, 13, 6, '#ff8a3d'); ball(c, -40, -57, 11, 4, '#d6602e'); ball(c, -23, -72, 5.5, 6.5, INK); ball(c, -25, -74, 2, 2.4, '#fff')
    c.restore()
  } else if (kind === 4) {
    // A toadstool with somebody in it.
    box(c, -19, -46, 38, 46, 14, '#d9c3a0'); box(c, -19, -48, 38, 45, 14, '#fff4dc')
    c.fillStyle = '#d64545'; c.beginPath(); c.ellipse(0, -42, 52, 46, 0, Math.PI, 0); c.closePath(); c.fill(); c.fillStyle = '#ff6b6b'; c.beginPath(); c.ellipse(0, -46, 52, 44, 0, Math.PI, 0); c.closePath(); c.fill()
    for (const [x, y, r] of [[-28, -58, 8], [2, -74, 10], [30, -56, 7]]) ball(c, x, y, r, r * 0.8, '#fff')
    const shut = t % 4 < 0.15; for (const d of [-1, 1]) ball(c, d * 7, -26, 3, shut ? 0.8 : 4, INK); line(c, 2.6, INK, () => { c.moveTo(-5, -16); c.quadraticCurveTo(0, -11, 5, -16) })
  } else {
    // A gumball machine.
    box(c, -26, -30, 52, 32, 8, '#a8283f'); box(c, -26, -32, 52, 31, 8, '#ff6b6b'); ball(c, 0, -17, 8, 8, '#ffc83d'); line(c, 3, '#8a5c00', () => { c.moveTo(-4, -17); c.lineTo(4, -17) })
    ball(c, 0, -62, 34, 34, '#bfeaff'); const cols = ['#ff8fb8', '#ffc83d', '#7b61ff', '#22c493', '#ffa76b']
    for (let r = 0, k = 0; r < 4; r++) for (let i = 0; i < 5 - (r % 2); i++, k++) ball(c, (i - (4 - (r % 2)) / 2) * 11.5, -40 - r * 10 - Math.max(0, Math.sin(t * 3 + k)) * 1.5, 6, 6, cols[k % 5])
    ball(c, -13, -76, 8, 5, '#ffffffbb'); box(c, -20, -101, 40, 10, 5, '#ff6b6b')
  }
}

export type Pt3 = (x: number, y: number, z: number) => { x: number; y: number; f: number }
/** A thick round door, hinged at its left, turned by `th` (towards you when positive). Its two faces are pictures, pasted on in strips, which is exact for a turn about an upright hinge. */
export function swingDoor(c: Ctx, cam: Pt3, eyeAt: { x: number; y: number; z: number }, R: number, T: number, th: number, front: HTMLCanvasElement, rear: HTMLCanvasElement, rim: string, rim2: string) {
  const cs = Math.cos(th), sn = Math.sin(th), at = (u: number, v: number, h: number) => cam(-R + u * cs - h * sn, v, u * sn + h * cs)
  const N = 48
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, m = (a + b) / 2, u = R + R * Math.cos(m), v = R * Math.sin(m)
    if (Math.cos(m) * (cs * (eyeAt.x + R - u * cs) + sn * (eyeAt.z - u * sn)) + Math.sin(m) * (eyeAt.y - v) <= 0) continue
    const q = [at(R + R * Math.cos(a), R * Math.sin(a), 0), at(R + R * Math.cos(b), R * Math.sin(b), 0), at(R + R * Math.cos(b), R * Math.sin(b), -T), at(R + R * Math.cos(a), R * Math.sin(a), -T)]
    if (q.some(p => p.f <= 0)) continue
    c.beginPath(); q.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = c.strokeStyle = i % 4 < 2 ? rim : rim2; c.lineWidth = 1; c.fill(); c.stroke()
  }
  const showsFront = -sn * (eyeAt.x + R) + cs * eyeAt.z > 0, pic = showsFront ? front : rear, h = showsFront ? 0 : -T, S = 150, sw = pic.width / S
  const loop = Array.from({ length: 72 }, (_, i) => at(R + (R - 0.6) * Math.cos((i / 72) * TAU), (R - 0.6) * Math.sin((i / 72) * TAU), h))
  if (loop.some(p => p.f <= 0)) return
  c.save(); c.beginPath(); loop.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = rim2; c.fill(); c.clip()
  for (let i = 0; i < S; i++) {
    const p = at((i / S) * 2 * R, 0, h), q = at(((i + 1) / S) * 2 * R, 0, h), f = (p.f + q.f) / 2
    if (p.f <= 0 || q.f <= 0) continue
    c.drawImage(pic, i * sw, 0, sw, pic.height, Math.min(p.x, q.x) - 0.4, (p.y + q.y) / 2 - R * f, Math.abs(q.x - p.x) + 0.8, 2 * R * f)
  }
  c.restore()
}
export function wheelArt(c: Ctx, r: number, a: number, face: string, side: string) {
  c.save(); c.translate(0, 3); c.rotate(a)
  const spokes = (col: string) => { for (let i = 0; i < 4; i++) { c.save(); c.rotate((i * TAU) / 4); line(c, 7, col, () => { c.moveTo(0, 0); c.lineTo(r + 5, 0) }); ball(c, r + 6, 0, 5.5, 5.5, col); c.restore() } ; c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, r * 0.72, 0, TAU); c.stroke() }
  spokes(side); c.rotate(-a); c.translate(0, -3); c.rotate(a); spokes(face); ball(c, 0, 0, 9, 9, side); ball(c, 0, -1, 7, 7, '#fff2c4'); c.restore()
}
