import type { Food } from '../lib/kitchen'
import { ball, INK, line, type Ctx } from './chaserArt'

/**
 * Kitchen's drawings, all flat shapes on a canvas: a face for the knife, the
 * pan and the oven, and every dish before and after each thing that can be
 * done to it. Nothing here knows the rules; kitchenShow.ts decides.
 */

export interface Mug { eye?: 0 | 1 | 2; mouth: 'smile' | 'grin' | 'o' | 'flat' | 'sleep' | 'worry'; lx?: number; ly?: number; shut?: boolean; brow?: number; cheek?: string }
/** A face round (0, 0), about 40 units wide. */
export function mug(c: Ctx, f: Mug, gap = 13) {
  const { eye = 0, lx = 0, ly = 0 } = f
  if (f.cheek) for (const s of [-1, 1]) ball(c, s * (gap + 9), 9, 6, 4, f.cheek)
  for (const s of [-1, 1]) {
    const x = s * gap
    if (f.shut || f.mouth === 'sleep') { line(c, 3, INK, () => { c.moveTo(x - 6, 0); c.quadraticCurveTo(x, 5, x + 6, 0) }); continue }
    if (eye === 1) { ball(c, x, 0, 9.5, 10.5, INK); ball(c, x, 0, 8, 9, '#fff'); ball(c, x + lx * 3.4, ly * 3.4, 4.6, 5, INK); ball(c, x + lx * 3.4 - 1.5, ly * 3.4 - 2, 1.6, 1.6, '#fff') }
    else if (eye === 2) { ball(c, x, 0, 8, 8, '#fff'); ball(c, x + lx * 3, ly * 3, 5, 5, INK); line(c, 4, INK, () => { c.moveTo(x - 9, -5); c.lineTo(x + 9, -5) }) }
    else { ball(c, x + lx * 2, ly * 2, 4.6, 5.6, INK); ball(c, x + lx * 2 - 1.4, ly * 2 - 2, 1.6, 1.8, '#fff') }
    if (f.brow) line(c, 3, INK, () => { c.moveTo(x - 7, -13 + s * f.brow! * -4); c.lineTo(x + 7, -13 + s * f.brow! * 4) })
  }
  const m = f.mouth
  if (m === 'smile') line(c, 3, INK, () => { c.moveTo(-6, 11); c.quadraticCurveTo(0, 18, 6, 11) })
  else if (m === 'flat') line(c, 3, INK, () => { c.moveTo(-5, 14); c.lineTo(5, 14) })
  else if (m === 'worry') line(c, 3, INK, () => { c.moveTo(-8, 15); c.quadraticCurveTo(-4, 10, 0, 14); c.quadraticCurveTo(4, 18, 8, 13) })
  else if (m === 'grin') { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-10, 9); c.quadraticCurveTo(0, 11, 10, 9); c.quadraticCurveTo(8, 23, 0, 23); c.quadraticCurveTo(-8, 23, -10, 9); c.fill(); ball(c, 0, 20, 5, 2.6, '#ff6b8b') }
  else ball(c, 0, 14, m === 'o' ? 4 : 3, m === 'o' ? 5 : 3, '#4a1230')
}

/** What has been done to a dish: the knife, the pan, the oven. */
export type Did = readonly [boolean, boolean, boolean]
const TAN = ['#c9772f', '#8f4a18']

function shape(c: Ctx, kind: Food, did: Did) {
  const [cut, fried, baked] = did, tan = (raw: string, k = 0) => (baked || fried ? (k ? TAN[1] : baked ? '#e0a04a' : TAN[0]) : raw)
  const fill = (col: string, edge: string, go: () => void) => { c.beginPath(); go(); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = edge; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke() }
  if (kind === 'pizza') {
    fill(baked ? '#e39a3b' : '#f7e3b8', baked ? '#a8621c' : '#d3b577', () => c.ellipse(0, -39, 39, 37, 0, 0, 7))
    ball(c, 0, -40, 31, 29, baked ? '#ffb52e' : '#f26a4b')
    if (cut || baked) for (const [x, y] of [[-15, -54], [13, -58], [19, -30], [-20, -29], [0, -20]]) { ball(c, x, y, 7, 6.5, baked ? '#c23a2b' : '#e64a3a'); ball(c, x - 1.5, y - 2, 2.4, 1.8, '#ffffff66') }
    for (const [x, y] of [[-4, -63], [24, -46], [-26, -44], [10, -16]]) ball(c, x, y, 4, 2.6, '#3fa34d')
  } else if (kind === 'carrot') {
    line(c, 7, '#3fa34d', () => { for (const a of [-13, 0, 13]) { c.moveTo(0, -70); c.quadraticCurveTo(a * 0.6, -84, a, -92) } })
    fill(fried ? '#e0751f' : '#ff9238', fried ? '#9c4a0c' : '#d2661a', () => { c.moveTo(-26, -62); c.quadraticCurveTo(0, -82, 26, -62); c.quadraticCurveTo(24, -28, 6, -4); c.quadraticCurveTo(0, 2, -6, -4); c.quadraticCurveTo(-24, -28, -26, -62) })
    line(c, 3, fried ? '#9c4a0c' : '#d2661a', () => { c.moveTo(-23, -50); c.lineTo(-13, -48); c.moveTo(21, -40); c.lineTo(12, -38); c.moveTo(-14, -24); c.lineTo(-7, -23) })
  } else if (kind === 'pie') {
    if (baked) {
      fill('#c9d3e6', '#8f9cb8', () => { c.moveTo(-41, -28); c.lineTo(41, -28); c.lineTo(31, -3); c.lineTo(-31, -3) })
      fill('#eeb055', '#a8621c', () => { c.moveTo(-43, -28); c.quadraticCurveTo(-34, -66, 0, -68); c.quadraticCurveTo(34, -66, 43, -28); for (let i = 0; i < 7; i++) c.quadraticCurveTo(37 - i * 12.3, -20, 31 - i * 12.3, -28) })
      line(c, 4, '#a8621c', () => { for (const x of [-12, 0, 12]) { c.moveTo(x, -62); c.lineTo(x * 1.2, -54) } })
    } else {
      line(c, 5, '#7a4a22', () => { c.moveTo(0, -66); c.quadraticCurveTo(2, -78, 8, -84) }); c.save(); c.translate(14, -80); c.rotate(-0.4); ball(c, 0, 0, 11, 5, '#4fbf5f'); c.restore()
      fill(fried ? '#d98a35' : '#f0485a', fried ? '#94530f' : '#ad2438', () => { c.moveTo(0, -64); c.bezierCurveTo(-18, -76, -40, -62, -37, -34); c.bezierCurveTo(-34, -8, -14, 4, 0, -4); c.bezierCurveTo(14, 4, 34, -8, 37, -34); c.bezierCurveTo(40, -62, 18, -76, 0, -64) })
      ball(c, -20, -52, 6, 9, '#ffffff66')
    }
  } else if (kind === 'bread') {
    fill(baked ? '#dc9440' : '#f8e8c4', baked ? '#99591a' : '#d3b577', () => { c.moveTo(-40, -6); c.lineTo(-40, -36); c.bezierCurveTo(-52, -72, -16, -78, 0, -72); c.bezierCurveTo(16, -78, 52, -72, 40, -36); c.lineTo(40, -6); c.quadraticCurveTo(0, 2, -40, -6) })
    line(c, 5, baked ? '#ffd99a' : '#e6cf9c', () => { for (const x of [-20, 0, 20]) { c.moveTo(x - 6, -66); c.lineTo(x + 5, -56) } })
  } else if (kind === 'steak') {
    fill(fried || baked ? '#9a5230' : '#f4677c', fried || baked ? '#5e2c14' : '#b93350', () => { c.moveTo(-38, -30); c.bezierCurveTo(-44, -68, -4, -76, 18, -64); c.bezierCurveTo(46, -54, 44, -18, 20, -8); c.bezierCurveTo(-2, 2, -34, 0, -38, -30) })
    line(c, 5, fried || baked ? '#e6b98a' : '#ffe1e1', () => { c.moveTo(-31, -46); c.bezierCurveTo(-20, -68, 6, -68, 20, -58) })
    ball(c, -14, -34, 9, 8, fried || baked ? '#5e2c14' : '#b93350'); ball(c, -14, -34, 6.5, 5.5, '#fff4e0')
    if (fried) line(c, 4, '#5e2c14', () => { for (const k of [-24, 26]) { c.moveTo(k - 5, -20); c.lineTo(k + 5, -32) } })
  } else if (kind === 'potato') {
    fill(tan('#e7c489'), tan('#ab8245', 1), () => { c.moveTo(-34, -32); c.bezierCurveTo(-38, -66, -14, -80, 6, -74); c.bezierCurveTo(36, -70, 42, -38, 32, -18); c.bezierCurveTo(20, 2, -26, 4, -34, -32) })
    for (const [x, y] of [[-20, -56], [24, -48], [-22, -18], [18, -14]]) ball(c, x, y, 2.6, 2, tan('#ab8245', 1))
    if (fried) { ball(c, 2, -70, 19, 9, '#fff6d8'); for (const x of [-8, 0, 9]) ball(c, x, -73, 2.4, 1.6, '#3fa34d') }
  } else {
    const a = fried ? '#e2a04c' : '#78c6ef', e = fried ? '#96561a' : '#2f86ba'
    fill(a, e, () => { c.moveTo(26, -38); c.lineTo(48, -58); c.lineTo(46, -36); c.lineTo(48, -14) })
    fill(a, e, () => c.ellipse(-4, -36, 37, 30, 0, 0, 7))
    line(c, 3, e, () => { for (const [x, y] of [[16, -48], [22, -34], [15, -22]]) { c.moveTo(x, y - 5); c.quadraticCurveTo(x + 6, y, x, y + 5) } })
  }
}

/** A dish with its feet at (0, 0), about 90 units tall. Once it has been under the knife it is in slices, pulled a little apart. */
export function drawFood(c: Ctx, kind: Food, did: Did) {
  if (!did[0] || (kind === 'pie' && did[2])) { shape(c, kind, did); return }
  for (const i of [-1, 0, 1]) { c.save(); c.translate(i * 6, 0); c.beginPath(); c.rect(i < 0 ? -70 : i ? 13 : -13, -110, i ? 57 : 26, 120); c.clip(); shape(c, kind, did); c.restore() }
}
