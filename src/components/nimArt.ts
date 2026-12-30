import { ball, INK, line, type Ctx } from './chaserArt'
import { box } from './keysArt'
import { ease, lerp } from './show/clock'

/** The pieces of Nim's table: wrapped sweets with faces, Pi from the waist up, hands, bowls, and the room behind. A scene is W by H. */
export const W = 360, H = 440
export type Who = 'you' | 'pi'
export type PiFace = 'ok' | 'think' | 'frozen' | 'fret' | 'smug' | 'dizzy' | 'watch' | 'open' | 'chew'
/** A sweet: heap and place in it (0 is the bottom), where it is, its turn, size, squash and the speed of that, bites out of it, and how solid it is. */
export interface Sweet { h: number; i: number; x: number; y: number; rot: number; s: number; sq: number; sv: number; at: 'heap' | 'air' | 'bowl' | 'last' | 'gone'; who: Who; n: number; bare: boolean; bites: number; a: number; blink: number }

/** Face and side of each heap's sweets, as in PALETTE. */
export const COAT = [['#ff8fb8', '#d65a8a'], ['#ffa76b', '#d6702e'], ['#6fd3ff', '#2a9fd6'], ['#b8f28c', '#7cc24a']] as const
export const YOU = '#ffc83d', YOU_D = '#d99a00', PI = '#7b61ff', PINK = '#ff8fb8', PINK_D = '#e8628f'

export interface SweetLook { ring: string | null; mood: 'ok' | 'hug' | 'up' | 'whee' | 'nap' | 'last'; t: number; lx?: number; ly?: number }
/** A wrapped sweet with a face. No two in a heap look the same: stripes, dots, a swirl, and eyes near or far apart. */
export function drawSweet(c: Ctx, s: Sweet, x: number, y: number, size: number, o: SweetLook) {
  const [col, side] = COAT[s.h], r = 12, seed = s.i * 3 + s.h
  c.save(); c.globalAlpha = s.a; c.translate(x, y); c.rotate(s.rot); const k = (size / 24) * s.s; c.scale(k * (1 + s.sq * 0.7), k * (1 - s.sq))
  if (!s.bare) for (const d of [-1, 1]) {
    const f = o.mood === 'whee' ? Math.sin(o.t * 34 + d) * 2.4 : 0
    c.fillStyle = side; c.beginPath(); c.moveTo(d * 9, 0); c.lineTo(d * 18, -6 + f); c.lineTo(d * 16, f); c.lineTo(d * 18, 7 + f); c.closePath(); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(d * 9, -1); c.lineTo(d * 17.4, -6.5 + f); c.lineTo(d * 15.4, f - 0.6); c.lineTo(d * 17.4, 5 + f); c.closePath(); c.fill()
  }
  for (let i = 0; i < s.bites; i++) { const a = [-0.7, 0.5, 2.6][i]; c.beginPath(); c.rect(-30, -30, 60, 60); c.arc(Math.cos(a) * 11, Math.sin(a) * 11, 8, 0, 7); c.clip('evenodd') }
  if (o.ring) ball(c, 0, 0, r + 2.6, r + 2.6, o.ring)
  ball(c, 0, 0, r, r, side); ball(c, 0, -1.2, r - 0.2, r - 1.3, col)
  c.save(); c.globalAlpha *= 0.42
  if (seed % 4 === 1) line(c, 2.4, '#fff', () => { c.moveTo(-8, 5); c.quadraticCurveTo(0, 11, 8, 5) })
  else if (seed % 4 === 2) for (const [a, b] of [[-8, 4], [8, 4], [0, 8.5], [-5, -9], [6, -8.6]]) ball(c, a, b, 1.5, 1.5, '#fff')
  else if (seed % 4 === 3) line(c, 2, '#fff', () => c.arc(0, -1, 9.6, 0.4, 2.7))
  c.restore(); ball(c, -5, -7.4, 3, 1.8, '#ffffffc0')
  const e = 3.7 + (seed % 3) * 0.7, wide = o.mood === 'hug' || o.mood === 'last' ? 1.25 : 1, shut = s.blink < 0 && o.mood !== 'whee', R = 2.9 * wide
  if (o.mood === 'nap' || o.mood === 'whee') line(c, 1.5, INK, () => { for (const d of [-1, 1]) { c.moveTo(d * e - 2.2, 0.6); c.quadraticCurveTo(d * e, -2.6, d * e + 2.2, 0.6) } })
  else if (o.mood === 'hug' && seed % 2) line(c, 1.6, INK, () => { for (const d of [-1, 1]) { c.moveTo(d * (e + 2), -3); c.lineTo(d * (e - 1.4), -0.8); c.lineTo(d * (e + 2), 1.4) } })
  else for (const d of [-1, 1]) if (shut) line(c, 1.4, INK, () => { c.moveTo(d * e - 2, 0); c.lineTo(d * e + 2, 0) }); else { ball(c, d * e, -0.8, R, R, '#fff'); ball(c, d * e + (o.mood === 'up' ? 0 : o.lx ?? 0), -0.8 + (o.mood === 'up' ? -1.3 : o.ly ?? 0), 1.5, 1.5, INK) }
  if (o.mood === 'hug' || o.mood === 'whee' || o.mood === 'last') ball(c, 0, 5, 2, 2.3, INK)
  else line(c, 1.3, INK, () => { c.moveTo(-1.8, 4.2); c.quadraticCurveTo(0, 5.6 + (seed % 2), 1.8, 4.2) })
  c.restore()
}

interface PiLook { face: PiFace; lx: number; ly: number; t: number; crown: number; calm: boolean }
/** Pi from the waist up: the same body as Mascot.tsx, with faces for sitting across a table. */
export function drawPi(c: Ctx, x: number, y: number, k: number, o: PiLook) {
  const bob = o.calm ? 0 : Math.sin(o.t * (o.face === 'fret' ? 5 : 2)) * 1.2, sag = o.face === 'fret' ? 3 : o.face === 'dizzy' ? 5 : 0, jaw = o.face === 'chew' && !o.calm ? Math.abs(Math.sin(o.t * 13)) * 2 : 0
  c.save(); c.translate(x, y + bob * k + sag); c.scale(k, k); if (o.face === 'dizzy' && !o.calm) c.rotate(Math.sin(o.t * 3) * 0.07)
  if (o.face === 'frozen' && !o.calm) c.translate(Math.sin(o.t * 60) * 0.5, -2)
  c.translate(-52, -52)
  const body = () => { c.beginPath(); c.moveTo(20, 54); c.bezierCurveTo(12, 32, 30, 12, 52, 12); c.bezierCurveTo(74, 12, 92, 32, 84, 54); c.bezierCurveTo(80, 68, 68, 78, 52, 78); c.bezierCurveTo(36, 78, 24, 68, 20, 54); c.closePath() }
  c.save(); c.translate(0, 3); body(); c.fillStyle = PINK_D; c.fill(); c.restore(); body(); c.fillStyle = PINK; c.fill()
  line(c, 3, PINK_D, () => { c.moveTo(38, 22); c.bezierCurveTo(42, 28, 40, 34, 36, 38); c.moveTo(58, 16); c.bezierCurveTo(56, 24, 60, 30, 66, 32); c.moveTo(27, 40); c.quadraticCurveTo(33, 37, 37, 41); c.moveTo(72, 40); c.quadraticCurveTo(66, 38, 63, 42) })
  ball(c, 29, 67, 4, 4, '#ff6b8b90'); ball(c, 75, 67, 4, 4, '#ff6b8b90')
  const big = o.face === 'frozen' || o.face === 'watch' ? 11 : 9, pr = o.face === 'frozen' ? 2.6 : 4.5
  for (const ex of [40, 64]) {
    if (o.face === 'chew' || o.face === 'open') { line(c, 4, INK, () => { c.moveTo(ex - 7, 57); c.quadraticCurveTo(ex, 49, ex + 7, 57) }); continue }
    ball(c, ex, 56, big, big, '#fff')
    if (o.face === 'dizzy') { line(c, 2, INK, () => { for (let i = 0; i <= 26; i++) { const a = i * 0.5 + (o.calm ? 0 : o.t * 5), r = i * 0.3; c[i ? 'lineTo' : 'moveTo'](ex + Math.cos(a) * r, 56 + Math.sin(a) * r) } }); continue }
    ball(c, ex + o.lx * 4, 56 + o.ly * 4, pr, pr, INK); ball(c, ex + o.lx * 4 - 1.5, 54 + o.ly * 4, 1.4, 1.4, '#fff')
    if (o.face === 'smug') { c.fillStyle = PINK; c.fillRect(ex - 11, 45, 22, 9); line(c, 2.5, INK, () => { c.moveTo(ex - 9, 54); c.lineTo(ex + 9, 54) }) }
  }
  const L = (w: number, go: () => void) => line(c, w, INK, go)
  if (o.face === 'fret' || o.face === 'watch' || o.face === 'frozen') L(3, () => { c.moveTo(30, 45); c.lineTo(43, 40); c.moveTo(74, 45); c.lineTo(61, 40) })
  if (o.face === 'think') L(3, () => { c.moveTo(33, 43); c.lineTo(46, 45); c.moveTo(57, 42); c.quadraticCurveTo(64, 38, 71, 42) })
  if (o.face === 'ok') L(3.4, () => { c.moveTo(44, 69); c.quadraticCurveTo(52, 76, 60, 69) })
  else if (o.face === 'think') ball(c, 57, 71, 2.6, 2.8, INK)
  else if (o.face === 'frozen') ball(c, 52, 72, 3.4, 4, INK)
  else if (o.face === 'watch') ball(c, 52, 72, 6, 6, INK)
  else if (o.face === 'open') { ball(c, 52, 70, 10, 8.5, INK); ball(c, 52, 74, 6, 4, '#ff6b8b') }
  else if (o.face === 'chew') { ball(c, 66, 69 + jaw, 6, 5, PINK_D); L(3.4, () => { c.moveTo(45, 70 + jaw); c.quadraticCurveTo(52, 73 + jaw, 58, 70 - jaw) }) }
  else if (o.face === 'smug') L(3.4, () => { c.moveTo(45, 70); c.quadraticCurveTo(54, 75, 61, 66) })
  else L(3, () => { c.moveTo(42, 71); for (let i = 0; i < 4; i++) c.quadraticCurveTo(44.5 + i * 5, i % 2 ? 74 : 67, 47 + i * 5, 71) })
  if (o.face === 'fret' || o.face === 'frozen') { const d = o.calm ? 0 : (o.t * 14) % 14; c.fillStyle = '#6fd3ff'; c.beginPath(); c.moveTo(84, 28 + d); c.quadraticCurveTo(78, 38 + d, 84, 40 + d); c.quadraticCurveTo(90, 38 + d, 84, 28 + d); c.fill() }
  if (o.face === 'dizzy') { line(c, 3, '#9a85e6', () => { c.moveTo(88, 76); c.lineTo(96, 26) }); const f = o.calm ? 0 : Math.sin(o.t * 7) * 3; c.fillStyle = '#fff'; c.strokeStyle = '#9a85e6'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(96, 26); c.quadraticCurveTo(106, 20 + f, 118, 28 + f); c.lineTo(115, 43 + f); c.quadraticCurveTo(104, 38 - f, 94, 42); c.closePath(); c.fill(); c.stroke() }
  if (o.crown > 0) { c.save(); c.translate(52, lerp(-40, 14, ease(o.crown))); c.fillStyle = YOU; c.strokeStyle = YOU_D; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-14, 3); c.lineTo(-18, -14); c.lineTo(-8, -6); c.lineTo(0, -18); c.lineTo(8, -6); c.lineTo(18, -14); c.lineTo(14, 3); c.closePath(); c.fill(); c.stroke(); ball(c, 0, -3, 2.5, 2.5, '#ff6b6b'); c.restore() }
  c.restore()
}
/** Three round fingers and a thumb. `grip` closes it, `turn` turns it. */
export function hand(c: Ctx, x: number, y: number, k: number, turn: number, grip: number, col: string, side: string) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(k, k)
  for (const [a, b] of [[side, 2.5], [col, 0]] as const) { for (const i of [-1, 0, 1]) ball(c, i * 9, 12 + b - grip * 5 - Math.abs(i) * 2, 6.4, 9, a); ball(c, -16 + grip * 3, 1 + b, 6, 8, a); ball(c, 0, b, 16, 14, a) }
  line(c, 1.8, side, () => { for (const d of [-4.5, 4.5]) { c.moveTo(d, 8 - grip * 4); c.lineTo(d, 14 - grip * 4) } }); c.restore()
}
export const bowlBack = (c: Ctx, x: number, y: number, w: number, on: number, col: string, dark: boolean) => { ball(c, x, y + 30, w * 0.42, 5, '#3a123030'); if (on > 0.05) { c.globalAlpha = on; ball(c, x, y, w / 2 + 5, 14, col); c.globalAlpha = 1 } ball(c, x, y, w / 2, 9.5, dark ? '#c7b3dd' : '#d8cbf2'); ball(c, x, y + 1.5, w / 2 - 5, 7, '#6b4f8f') }
export const bowlFront = (c: Ctx, x: number, y: number, w: number, col: string, side: string) => { c.fillStyle = side; c.beginPath(); c.moveTo(x - w / 2, y); c.bezierCurveTo(x - w * 0.44, y + 32, x - w * 0.2, y + 31, x, y + 31); c.bezierCurveTo(x + w * 0.2, y + 31, x + w * 0.44, y + 32, x + w / 2, y); c.ellipse(x, y, w / 2, 9.5, 0, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2, y); c.bezierCurveTo(x - w * 0.43, y + 27, x - w * 0.2, y + 27, x, y + 27); c.bezierCurveTo(x + w * 0.2, y + 27, x + w * 0.43, y + 27, x + w / 2, y); c.ellipse(x, y, w / 2, 9.5, 0, 0, Math.PI); c.closePath(); c.fill(); ball(c, x - w * 0.26, y + 15, w * 0.09, 3, '#ffffff70') }

/** The kitchen: wallpaper, a shelf of jars and a round of light behind Pi. It never moves, so it is painted once. */
export function paintRoom(c: Ctx, d: boolean) {
  box(c, 0, 0, W, H, 0, d ? '#5a3346' : '#ffe6d1'); for (let i = 0; i < 9; i++) box(c, i * 44 + 4, 0, 18, 170, 0, d ? '#643b4f' : '#ffdcc0')
  // A shelf of jars.
  box(c, 14, 74, 76, 8, 4, d ? '#7d4a38' : '#d98a58'); [['#ff8fb8', 22, 26], ['#6fd3ff', 48, 34], ['#ffc83d', 72, 22]].forEach(([col, x, h]) => { box(c, x as number - 4, 74 - (h as number), 20, h as number, 6, d ? '#ffffff25' : '#ffffffb0'); box(c, x as number - 2, 74 - (h as number) * 0.6, 16, (h as number) * 0.6 - 2, 4, col as string); box(c, x as number - 3, 72 - (h as number) - 2, 18, 6, 3, '#9c5230') })
  ball(c, 180, 100, 112, 84, d ? '#ffd9a018' : '#ffffff60')
}
