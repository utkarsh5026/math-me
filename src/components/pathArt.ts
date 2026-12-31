import { ball, line, type Ctx } from './chaserArt'
import { POTS } from './gardenArt'
import type { Op } from '../lib/problems'

/** What the Daily Mix path is made of. A stone's top is at (0, 0). */
export type Stone = 'ahead' | 'right' | 'missed'

/** A stepping stone. It gets its operation's colour and sign once it has been answered. */
export function stone(c: Ctx, op: Op, state: Stone, dark: boolean, small: boolean) {
  const p = POTS[op], on = state === 'right', top = on ? p.rim : dark ? '#a894ab' : '#e6dfe8', side = on ? p.pot : dark ? '#7a667f' : '#c3b7c9', low = on ? p.side : dark ? '#5f4d66' : '#a698ae'
  ball(c, 0, 12, 27, 4.5, dark ? '#ffffff14' : '#ffffff66')
  c.fillStyle = low; c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(19, 11); c.quadraticCurveTo(0, 17, -19, 11); c.closePath(); c.fill()
  c.fillStyle = side; c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.lineTo(19.6, 9); c.quadraticCurveTo(0, 14.5, -19.6, 9); c.closePath(); c.fill()
  ball(c, 0, 0, 22, 4.6, top); ball(c, -5, -0.9, 12, 1.9, '#ffffff55')
  if (small) return
  if (state === 'missed') line(c, 1.4, low, () => { c.moveTo(-9, -2); c.lineTo(-4, 1); c.lineTo(-6, 5); c.lineTo(-1, 9) })
  if (state === 'ahead') return
  c.fillStyle = on ? '#ffffff' : '#ffffffb0'; c.font = `700 ${p.sign.length > 1 ? 9 : 12}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.sign, on ? 0 : 5, 8.2)
}

/** The far shore, where the path ends, with its flagpole at x = 13. */
export function island(c: Ctx, dark: boolean) {
  ball(c, 4, 13, 45, 6, dark ? '#ffffff1c' : '#ffffff88')
  c.fillStyle = dark ? '#a98a72' : '#ffe0a3'; c.beginPath(); c.moveTo(-34, 14); c.quadraticCurveTo(-30, -1, -10, -1); c.lineTo(22, -1); c.quadraticCurveTo(42, 0, 45, 14); c.closePath(); c.fill()
  c.fillStyle = dark ? '#4d8a69' : '#7fd49c'; c.beginPath(); c.moveTo(-27, 5); c.quadraticCurveTo(-24, -2.5, -8, -2.5); c.lineTo(21, -2.5); c.quadraticCurveTo(36, -2, 39, 6); for (let x = 39; x > -27; x -= 11) c.quadraticCurveTo(x - 5.5, 10, x - 11, 5); c.closePath(); c.fill()
}
/** A palm that leans over the island. */
export function palm(c: Ctx, sway: number) {
  line(c, 4, '#a5714a', () => { c.moveTo(0, 2); c.quadraticCurveTo(7, -12, 3 + sway, -27) })
  c.save(); c.translate(3 + sway, -27)
  for (const [a, l] of [[-0.25, 17], [0.5, 15], [3.4, 17], [2.6, 15], [-1.2, 13]]) { c.save(); c.rotate(a + sway * 0.02); c.fillStyle = a > 0.4 && a < 3 ? '#3fae6f' : '#5cc587'; c.beginPath(); c.moveTo(0, -1.5); c.quadraticCurveTo(l * 0.6, -6, l, 3); c.quadraticCurveTo(l * 0.5, 0, 0, 2); c.closePath(); c.fill(); c.restore() }
  ball(c, -2, 2, 2.4, 2.4, '#8a4a2c'); ball(c, 2.4, 2.4, 2.4, 2.4, '#a9623d'); c.restore()
}
/** A fish with its nose to the right, `flap` wagging its tail. */
export function fish(c: Ctx, col: string, side: string, flap: number) {
  c.fillStyle = side; c.beginPath(); c.moveTo(-6, 0); c.lineTo(-13, -5 + flap * 3); c.lineTo(-11, 0); c.lineTo(-13, 5 + flap * 3); c.closePath(); c.fill()
  ball(c, 0, 0, 8.5, 5.4, col); ball(c, 1, 2, 5.6, 2.6, '#ffffff66'); c.fillStyle = side; c.beginPath(); c.moveTo(-2, -4.6); c.lineTo(-4, -8); c.lineTo(3, -4.6); c.closePath(); c.fill()
  ball(c, 4.4, -1, 2, 2.1, '#fff'); ball(c, 4.9, -1, 1, 1.1, '#2a1f5c')
}
/** A paper boat, its water line at (0, 0). */
export function boat(c: Ctx, col: string) {
  c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-15, -7); c.lineTo(15, -7); c.lineTo(9, 1); c.lineTo(-9, 1); c.closePath(); c.fill()
  c.fillStyle = col; c.beginPath(); c.moveTo(-13, -4.4); c.lineTo(13, -4.4); c.lineTo(11.4, -2.2); c.lineTo(-11.4, -2.2); c.closePath(); c.fill()
}
/** A rainbow over a whole path with nothing missed, drawn from the left as `k` goes 0 to 1. */
export function rainbow(c: Ctx, x: number, y: number, rx: number, ry: number, k: number) {
  if (k <= 0) return
  ;['#ff6b6b', '#ffa04d', '#ffd36b', '#5fd39a', '#6fc6ff', '#b9a0ff'].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 3.1; c.lineCap = 'butt'; c.beginPath(); c.ellipse(x, y, rx - i * 3, ry - i * 3, 0, Math.PI, Math.PI * (1 + k)); c.stroke() })
}
