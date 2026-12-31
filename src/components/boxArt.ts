import { ball, line, star, type Ctx } from './chaserArt'
import { POTS } from './gardenArt'
import type { Op } from '../lib/problems'

/** What Review's room is made of. */
const TRICK = { pot: '#b58cf0', rim: '#d2b6ff', side: '#8a63cc', sign: '★' }
const look = (op: string) => POTS[op as Op] ?? TRICK

/** A question card about its middle, 14 by 19. `turn` is how far it has spun about its upright, in radians: its back has no sign. */
export function card(c: Ctx, op: string, turn: number, gold: boolean) {
  const p = look(op), f = Math.cos(turn), w = Math.max(0.12, Math.abs(f))
  c.save(); c.scale(w, 1)
  c.fillStyle = '#2a1f5c30'; c.beginPath(); c.roundRect(-7, -8.3, 14, 19, 2.6); c.fill()
  c.fillStyle = gold ? '#fff3c4' : '#ffffff'; c.beginPath(); c.roundRect(-7, -9.5, 14, 19, 2.6); c.fill()
  c.fillStyle = gold ? '#ffc83d' : p.pot; c.beginPath(); c.roundRect(-5.4, -7.9, 10.8, 15.8, 1.8); c.fill()
  if (f > 0) {
    if (gold) { c.translate(0, 0.2); star(c, 4.8, '#ffffff') } else { c.fillStyle = '#fff'; c.font = `700 ${p.sign.length > 1 ? 8 : 12}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.sign, 0, 0.8) }
  } else line(c, 1.2, '#ffffff88', () => { for (const y of [-4, 0, 4]) { c.moveTo(-3, y); c.lineTo(3, y) } })
  c.restore()
}

/** The cards still to come, as a stack on a stool. Its foot is at (0, 0), and it returns how high its top is. */
const STACK = ['#ff9a6b', '#6fbdf5', '#f57fae', '#f2b632', '#9a85e6', '#38bfa0'] as const
export function stack(c: Ctx, n: number, wob: number, dark: boolean) {
  const wood = dark ? '#8a6352' : '#d99b66', low = dark ? '#6d4b42' : '#b97a48'
  ball(c, 0, 0.5, 19, 3, '#2a1f5c26')
  line(c, 3.4, low, () => { c.moveTo(-10, -9); c.lineTo(-13, 0); c.moveTo(10, -9); c.lineTo(13, 0) })
  c.fillStyle = wood; c.beginPath(); c.roundRect(-17, -12, 34, 5, 2.5); c.fill()
  const each = Math.min(3, 26 / Math.max(1, n))
  for (let i = 0; i < n; i++) { const x = Math.sin(i * 2.7) * 1.6 + (wob * i) / Math.max(6, n), y = -12 - (i + 1) * each; c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(-12 + x, y, 24, each + 0.4, 1); c.fill(); c.fillStyle = STACK[(i * 5 + (i >> 2)) % 6]; c.fillRect(-12 + x, y + each * 0.35, 24, each * 0.5) }
  return 12 + n * each
}

export interface BoxFace { x: number; y: number; shut: boolean; mood: 'ok' | 'happy' | 'worried' | 'asleep'; /** How far its mouth is open, 0 to 1. */ gape: number }
export const BOX_W = 62, BOX_H = 27
/** The box, its foot at (0, 0). `lid` is 1 open to 0 shut, `peek` how many cards show over the edge. Two calls: behind the cards that fly in, and in front of them. */
export function boxBack(c: Ctx, lid: number, peek: number, dark: boolean) {
  const w = BOX_W / 2, open = 17 * lid
  ball(c, 0, 0.5, w + 6, 4, '#2a1f5c2b')
  if (lid > 0.12) { c.fillStyle = dark ? '#c76a34' : '#ff9a4d'; c.beginPath(); c.moveTo(-w + 1, -BOX_H); c.lineTo(-w - 2, -BOX_H - open); c.quadraticCurveTo(0, -BOX_H - open - 4, w + 2, -BOX_H - open); c.lineTo(w - 1, -BOX_H); c.closePath(); c.fill(); c.fillStyle = dark ? '#a4532a' : '#e67c33'; c.beginPath(); c.moveTo(-w + 5, -BOX_H); c.lineTo(-w + 3, -BOX_H - open + 3); c.lineTo(w - 3, -BOX_H - open + 3); c.lineTo(w - 5, -BOX_H); c.closePath(); c.fill() }
  c.fillStyle = '#6b3524'; c.fillRect(-w + 1, -BOX_H - 1, BOX_W - 2, 6)
  if (lid > 0.12) for (let i = 0; i < Math.min(9, peek); i++) { const x = ((i * 4) % 9) * 5.6 - 22; c.save(); c.translate(x, -BOX_H + 3 - Math.min(5, peek * 0.4) * lid); c.rotate(Math.sin(i * 5) * 0.35); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-5.5, -6, 11, 14, 2); c.fill(); c.fillStyle = STACK[(i * 5) % 6]; c.beginPath(); c.roundRect(-4, -4.6, 8, 12, 1.4); c.fill(); c.restore() }
}
export function boxFront(c: Ctx, lid: number, f: BoxFace, dark: boolean, clasp: number) {
  const w = BOX_W / 2, body = dark ? '#d97a3f' : '#ffb066', side = dark ? '#ad5a30' : '#ee8c43', trim = dark ? '#e0a845' : '#ffd36b'
  c.fillStyle = side; c.beginPath(); c.roundRect(-w, -BOX_H, BOX_W, BOX_H, 5); c.fill()
  c.fillStyle = body; c.beginPath(); c.roundRect(-w, -BOX_H, BOX_W, BOX_H - 3.5, 5); c.fill()
  c.fillStyle = trim; for (const d of [-1, 1]) { c.beginPath(); c.roundRect(d * (w - 5) - 4, -BOX_H, 8, BOX_H - 3.5, 2); c.fill() }
  const ink = '#4a2030'
  for (const d of [-1, 1]) {
    const x = d * 9, y = -17
    if (f.mood === 'happy') line(c, 1.9, ink, () => { c.moveTo(x - 3, y + 1.4); c.quadraticCurveTo(x, y - 3.4, x + 3, y + 1.4) })
    else if (f.mood === 'asleep' || f.shut) line(c, 1.7, ink, () => { c.moveTo(x - 3, y); c.quadraticCurveTo(x, y + 2.4, x + 3, y) })
    else { ball(c, x, y, 4, 4.2, '#fff'); ball(c, x + f.x * 1.6, y + f.y * 1.6, 2.2, 2.4, ink); if (f.mood === 'worried') line(c, 1.5, ink, () => { c.moveTo(x - 3.2, y - 5.4 - d); c.lineTo(x + 3.2, y - 5.4 + d) }) }
    ball(c, d * 16, -11, 2.8, 1.7, '#ff7f8f88')
  }
  if (f.gape > 0.05) { ball(c, 0, -9.5, 3 + f.gape * 2, 1 + f.gape * 3.6, ink); ball(c, 0, -8.2 + f.gape, 2 + f.gape, f.gape * 1.6, '#ff7f8f') }
  else line(c, 1.7, ink, () => { const up = f.mood === 'worried' ? -2 : 2.6; c.moveTo(-3.4, -10); c.quadraticCurveTo(0, -10 + up, 3.4, -10) })
  // Shut, the lid lies on top and hangs over the edge.
  if (lid < 1) { const k = 1 - lid, y = -BOX_H - 4 - lid * 15; c.globalAlpha = Math.min(1, k * 4); c.fillStyle = side; c.beginPath(); c.roundRect(-w - 3, y, BOX_W + 6, 8, 3.5); c.fill(); c.fillStyle = dark ? '#ea9355' : '#ffc488'; c.beginPath(); c.roundRect(-w - 3, y, BOX_W + 6, 5.4, 3); c.fill(); c.fillStyle = trim; for (const d of [-1, 1]) c.fillRect(d * (w - 5) - 4, y, 8, 8); c.globalAlpha = 1 }
  if (clasp > 0) { c.save(); c.translate(0, -BOX_H + 3); c.scale(clasp, clasp); c.fillStyle = '#ff4f6d'; c.beginPath(); c.moveTo(0, 5); c.bezierCurveTo(-9, -1, -4.5, -7, 0, -3); c.bezierCurveTo(4.5, -7, 9, -1, 0, 5); c.fill(); ball(c, -2.4, -2, 1.2, 0.9, '#ffffffbb'); c.restore() }
}

/** A cosy room: striped wallpaper, a window, bunting and a rug. `dim` 0 to 1 turns the light down. */
export function room(c: Ctx, w: number, h: number, floor: number, rug: number, dark: boolean, dim: number) {
  c.fillStyle = dark ? '#4a3149' : '#ffeedd'; c.fillRect(-4, -4, w + 8, h + 8)
  c.fillStyle = dark ? '#523752' : '#ffe5cf'; for (let x = 0; x < w; x += 26) c.fillRect(x, -4, 13, h)
  // The window, with whatever is out there.
  const x = w * 0.31, y = 41
  c.fillStyle = dark ? '#8a6352' : '#ffffff'; c.beginPath(); c.roundRect(x - 21, y - 17, 42, 34, 5); c.fill()
  c.fillStyle = dark ? '#33203a' : '#bfeaff'; c.beginPath(); c.roundRect(x - 18, y - 14, 36, 28, 3); c.fill()
  if (dark) { ball(c, x + 8, y - 5, 5, 5, '#f3e6c4'); ball(c, x + 10.5, y - 6.5, 4.2, 4.2, '#33203a'); for (const [a, b] of [[-11, -7], [-5, 3], [-13, 6], [3, 8]]) ball(c, x + a, y + b, 1, 1, '#ffe9b0') }
  else { ball(c, x - 7, y - 2, 8, 3.4, '#ffffff'); ball(c, x - 4, y - 4, 5, 3.6, '#ffffff'); c.fillStyle = '#9fdcae'; c.beginPath(); c.moveTo(x - 18, y + 14); c.quadraticCurveTo(x - 8, y + 9, x, y + 10); c.quadraticCurveTo(x + 10, y + 3, x + 18, y + 7); c.lineTo(x + 18, y + 14); c.closePath(); c.fill() }
  c.fillStyle = dark ? '#8a6352' : '#ffffff'; c.fillRect(x - 1.2, y - 14, 2.4, 28); c.fillRect(x - 18, y - 1.2, 36, 2.4)
  c.fillStyle = dark ? '#a4766a' : '#ffd0ae'; c.beginPath(); c.roundRect(x - 25, y + 15, 50, 4.5, 2); c.fill()
  // Bunting along the top.
  line(c, 1.3, dark ? '#a58aa6' : '#e2b79a', () => { for (let q = -10; q < w; q += 74) { c.moveTo(q, 2); c.quadraticCurveTo(q + 37, 17, q + 74, 2) } })
  for (let q = -10, i = 0; q < w; q += 74) for (const k of [0.2, 0.4, 0.6, 0.8]) { const fx = q + 74 * k, fy = 2 + 30 * k * (1 - k); c.fillStyle = STACK[i++ % 6]; c.beginPath(); c.moveTo(fx - 4.5, fy); c.lineTo(fx + 4.5, fy); c.lineTo(fx, fy + 8); c.closePath(); c.fill() }
  // Skirting, floor and rug.
  c.fillStyle = dark ? '#6d4b5c' : '#ffffff'; c.fillRect(-4, floor - 13, w + 8, 5)
  c.fillStyle = dark ? '#6b4640' : '#eebd8e'; c.fillRect(-4, floor - 8, w + 8, h)
  line(c, 1, dark ? '#5b3a37' : '#dda674', () => { c.moveTo(0, floor - 1.5); c.lineTo(w, floor - 1.5); for (let i = 0; i < 9; i++) { const q = i * 46 + 12; c.moveTo(q, floor - 8); c.lineTo(q - 3, floor - 1.5); c.moveTo(q + 22, floor - 1.5); c.lineTo(q + 20, h) } })
  ball(c, rug, floor + 1, 74, 6.5, dark ? '#93506b' : '#ff9fb8'); ball(c, rug, floor + 1, 62, 4.8, dark ? '#a9627c' : '#ffc0d0')
  if (dim > 0) { c.fillStyle = dark ? `rgba(60,28,58,${0.3 * dim})` : `rgba(150,70,100,${0.2 * dim})`; c.fillRect(-4, -4, w + 8, h + 8) }
}
/** Sleep, drifting up from (x, y). */
export function zzz(c: Ctx, x: number, y: number, t: number) {
  c.textAlign = 'center'; c.textBaseline = 'middle'
  for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; c.save(); c.globalAlpha = Math.sin(k * Math.PI); c.translate(x + k * 17 + Math.sin(k * 6) * 2, y - k * 15); c.font = `700 ${8 + k * 6}px Fredoka, sans-serif`; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#7b61ff'; c.strokeText('z', 0, 0); c.fillStyle = '#ffffff'; c.fillText('z', 0, 0); c.restore() }
}
