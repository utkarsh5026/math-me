import { ball, line, type Ctx } from '../components/chaserArt'
import { NAMES } from '../lib/liars'

/**
 * Three places for the people of Liars, for the lab: a gallery whose portraits
 * are alive, a house with a neighbour at every window, and a class photo. A
 * place says where everybody is and draws what is behind and in front of them.
 * It is told who has been marked, and never who lies.
 */
export type Look = 'gallery' | 'house' | 'photo'
/** The drawing is this wide, whatever the canvas is. */
export const WIDE = 400
const COLS = 'ABCDE'

export interface Spot {
  /** The middle of the head at rest, and pixels to one unit of the cast. */ x: number; y: number; s: number
  /** The whole card, for taps. */ box: { x: number; y: number; w: number; h: number }
  /** The opening they look out of, and its lower edge, which hides what's below. */ in: { x: number; y: number; w: number; h: number }; sill: number
  /** Where the name goes. */ name: { x: number; y: number; w: number }
}
export interface Plan { look: Look; rows: number; cols: number; h: number; at: Spot[] }

export function plan(look: Look, rows: number, cols: number): Plan {
  const k = cols <= 3 ? 0 : cols === 4 ? 1 : 2, left = 20, right = 12
  const cw = (WIDE - left - right) / cols, ch = look === 'photo' ? [124, 102, 94][k] : [126, 103, 96][k], top = look === 'house' ? 50 : 26
  const at = Array.from({ length: rows * cols }, (_, i): Spot => {
    const c = i % cols, r = Math.floor(i / cols), x = left + (c + 0.5) * cw, y0 = top + r * ch
    if (look === 'photo') {
      const s = [1.62, 1.28, 1.08][k], y = y0 + ch * 0.44
      return { x, y, s, box: { x: x - cw / 2, y: y0, w: cw, h: ch }, in: { x: x - cw / 2, y: y0, w: cw, h: ch }, sill: r === rows - 1 ? y0 + ch + 20 : y0 + ch * 1.9, name: { x, y: y + 34 * s, w: Math.min(cw - 10, [66, 54, 46][k]) } }
    }
    const w = cw - (look === 'house' ? [38, 28, 20][k] : [16, 12, 9][k]), fy = y0 + 5, fh = ch - [30, 27, 25][k], sill = fy + fh, s = [1.55, 1.2, 1.02][k]
    return { x, y: sill - [31, 31, 30][k] * s, s, box: { x: x - cw / 2 + 2, y: y0, w: cw - 4, h: ch - 3 }, in: { x: x - w / 2, y: fy, w, h: fh }, sill, name: { x, y: sill + [10, 9, 8][k], w: Math.min(cw - 8, w + 4) } }
  })
  return { look, rows, cols, h: top + rows * ch + (look === 'house' ? 14 : look === 'photo' ? 16 : 8), at }
}

/** Shades for day and evening. Evening is warm and dim, never dark blue. */
const wall = {
  gallery: { day: { a: '#ffeeda', b: '#ffe5c8', trim: '#fff8ee', dado: '#f3c79b', text: '#8a5a3a', back: '#fffaf2' }, night: { a: '#5d3a4a', b: '#553444', trim: '#75495a', dado: '#46293a', text: '#ffdcc2', back: '#8a6070' } },
  house: { day: { a: '#ffc2a3', b: '#f9b08d', trim: '#fff6ec', dado: '#e2694f', text: '#8a3f2b', back: '#fff3d1' }, night: { a: '#8f5148', b: '#824840', trim: '#d9b59c', dado: '#5c2c33', text: '#ffe3cd', back: '#ffcf87' } },
  photo: { day: { a: '#ff9d8f', b: '#f58476', trim: '#ffe0a6', dado: '#e3aa6c', text: '#7a3327', back: '#fff' }, night: { a: '#8c3f4c', b: '#7a3442', trim: '#d9a45e', dado: '#8a5a3c', text: '#ffe3cd', back: '#fff' } },
} as const
const FRAMES = [['#ffc83d', '#c98a00'], ['#c98256', '#8f5531'], ['#7fd8c0', '#3f9f86'], ['#ff9fb8', '#cf6284'], ['#b9a4ff', '#7f66d6']] as const
const PAPER = ['#ffe3b8', '#ffd9d0', '#dff3d2', '#f3e0ff', '#ffeec2'] as const
const HOUSE_NIGHT = ['#ffcf87', '#ffc58f', '#f5d98f', '#ffcaa0', '#ffd77c'] as const
export const MARK = { honest: ['#bdf2dc', '#22c493'], liar: ['#ffcfca', '#ff6b6b'] } as const
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
const say = (c: Ctx, t: string, x: number, y: number, px: number, col: string, max?: number) => { c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y, max) }

/** Everything that never moves. Painted once for each size, and copied. */
export function backdrop(c: Ctx, p: Plan, night: boolean) {
  const v = wall[p.look][night ? 'night' : 'day'], { h } = p
  if (p.look === 'gallery') {
    rr(c, 0, 0, WIDE, h, 0, v.a); c.fillStyle = v.b
    for (let x = 0; x < WIDE; x += 28) c.fillRect(x, 0, 14, h)
    for (let x = 7; x < WIDE; x += 28) for (let y = 14; y < h; y += 34) { ball(c, x, y, 1.8, 1.8, v.a); ball(c, x + 14, y + 17, 1.8, 1.8, v.b) }
    // A lamp over the wall: lighter in the middle, darker towards the edges.
    const g = c.createRadialGradient(WIDE / 2, h * 0.3, 60, WIDE / 2, h * 0.45, WIDE * 0.75)
    g.addColorStop(0, night ? '#ffd9a035' : '#ffffff70'); g.addColorStop(1, night ? '#1f0a1830' : '#d6935018'); c.fillStyle = g; c.fillRect(0, 0, WIDE, h)
  } else if (p.look === 'house') {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, night ? '#7c4560' : '#d9f2f7'); g.addColorStop(1, night ? '#c9705a' : '#fff3dc'); c.fillStyle = g; c.fillRect(0, 0, WIDE, h)
    rr(c, 292, 0, 26, 34, 3, night ? '#6d3a36' : '#d98a68'); rr(c, 288, 0, 34, 8, 2, v.trim)
    // The roof, with rows of tiles.
    c.fillStyle = v.dado; c.beginPath(); c.moveTo(26, 6); c.lineTo(374, 6); c.lineTo(399, 34); c.lineTo(1, 34); c.closePath(); c.fill()
    for (let r = 0; r < 3; r++) for (let x = 22 - r * 7; x < 382 + r * 7; x += 15) line(c, 1.6, night ? '#47202a' : '#c2523b', () => c.arc(x + (r % 2) * 7, 12 + r * 9, 7, 0.25, Math.PI - 0.25))
    rr(c, 6, 34, 388, h, 0, v.a); c.fillStyle = v.b
    for (let y = 44, r = 0; y < h; y += 11, r++) for (let x = (r % 2) * 13; x < 380; x += 53) if ((x * 7 + r * 13) % 5 < 2) { c.beginPath(); c.roundRect(12 + x, y, 20, 6, 2); c.fill() }
    rr(c, 0, 32, WIDE, 6, 3, v.trim)
  } else {
    // A school stage: a curtain in folds, a string of flags, and wooden steps.
    rr(c, 0, 0, WIDE, h, 0, v.a)
    for (let x = -10; x < WIDE; x += 40) { const g = c.createLinearGradient(x, 0, x + 40, 0); g.addColorStop(0, v.b); g.addColorStop(0.45, v.a); g.addColorStop(1, v.b); c.fillStyle = g; c.fillRect(x, 0, 40, h) }
  }
  // Rows and columns, as the clues name them.
  for (let i = 0; i < p.cols; i++) say(c, COLS[i], p.at[i].x, p.look === 'house' ? 45 : 13, 13, v.text)
  if (p.look !== 'photo') for (let r = 0; r < p.rows; r++) say(c, String(r + 1), p.look === 'house' ? 14 : 10, p.at[r * p.cols].in.y + p.at[r * p.cols].in.h / 2, 13, v.text)
}

/** What is behind one person. `mark` is what has been proven, `lit` how much they are being pointed out, `sel` whether they're picked. */
export function behindOne(c: Ctx, p: Plan, i: number, mark: number, k: number, night: boolean, gone = 0) {
  const { in: b, x, y, s, box } = p.at[i], v = wall[p.look][night ? 'night' : 'day'], m = mark === 0 ? MARK.honest : mark === 1 ? MARK.liar : null, r = Math.floor(i / p.cols), col = i % p.cols
  if (p.look === 'photo') {
    if (col === 0) {
      rr(c, 0, y + 46 * s, WIDE, 12, 0, night ? '#b0794f' : '#f7cb98'); rr(c, 0, y + 46 * s + 12, WIDE, p.h, 0, v.dado)
      c.fillStyle = '#00000014'; c.fillRect(0, y + 46 * s + 12, WIDE, 5); for (let q = 30; q < WIDE; q += 68) c.fillRect(q + r * 23, y + 46 * s + 17, 1.5, p.h)
      say(c, String(r + 1), 10, y, 13, r ? (night ? '#ffe3cd' : '#6b3f1d') : v.text)
    }
    if (m && k > gone) { k -= gone; c.globalAlpha = 0.9; ball(c, x, y + 2, 30 * s * k, 30 * s * k, m[0]); c.globalAlpha = 1 }
    return
  }
  if (p.look === 'gallery') {
    const [face, side] = FRAMES[(r * 2 + col) % FRAMES.length], t = p.cols > 4 ? 3.6 : 4.6, arch = (r + col) % 2 ? [b.w / 2.3, b.w / 2.3, 7, 7] : 9
    // The nail and its string, the shadow on the wall, the frame.
    line(c, 1.4, night ? '#e8c9a8' : '#a97a50', () => { c.moveTo(x - 12, b.y); c.lineTo(x, b.y - 7); c.lineTo(x + 12, b.y) }); ball(c, x, b.y - 7, 2, 2, side)
    rr(c, b.x - t + 3, b.y - t + 7, b.w + t * 2, b.h + t * 2 + 10, arch, night ? '#2c121f55' : '#a8683a2e')
    rr(c, b.x - t, b.y - t + 3, b.w + t * 2, b.h + t * 2 + 10, arch, side); rr(c, b.x - t, b.y - t, b.w + t * 2, b.h + t * 2 + 10, arch, face)
    c.save(); c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, arch); c.fillStyle = v.back; c.fill(); c.clip()
    if (m) { c.globalAlpha = k; c.fillStyle = night ? (mark === 0 ? '#5fc7a3' : '#e58b88') : m[0]; c.fillRect(b.x, b.y, b.w, b.h); c.globalAlpha = 1 }
    c.fillStyle = '#ffffff40'; c.beginPath(); c.ellipse(x, b.y + b.h * 0.42, b.w * 0.42, b.h * 0.42, 0, 0, 7); c.fill()
    c.fillStyle = night ? '#1f0a1844' : '#8a5a3a26'; c.fillRect(b.x, b.y, b.w, 4); c.fillRect(b.x, b.y, 3.5, b.h)
    c.restore()
    return
  }
  const sh = (box.w - b.w) / 2 - 1
  for (const q of [-1, 1]) { const sx = q < 0 ? b.x - sh - 2 : b.x + b.w + 2; rr(c, sx, b.y - 1 + 2, sh, b.h + 2, 3, night ? '#1d6f58' : '#138a66'); rr(c, sx, b.y - 1, sh, b.h + 1, 3, night ? '#2b9a7a' : '#3ccfa3'); for (let z = b.y + 6; z < b.y + b.h - 4; z += 7) line(c, 1.5, night ? '#1d6f58' : '#22a884', () => { c.moveTo(sx + 2.5, z); c.lineTo(sx + sh - 2.5, z) }) }
  rr(c, b.x - 3, b.y - 3, b.w + 6, b.h + 5, [9, 9, 2, 2], v.trim)
  c.save(); c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, [7, 7, 0, 0]); c.fillStyle = (night ? HOUSE_NIGHT : PAPER)[(r * 2 + col) % 5]; c.fill(); c.clip()
  if (m) { c.globalAlpha = k; c.fillStyle = night ? (mark === 0 ? '#7fe0bd' : '#ff9d97') : m[0]; c.fillRect(b.x, b.y, b.w, b.h); c.globalAlpha = 1 }
  c.fillStyle = '#ffffff38'; for (let z = b.x - 20; z < b.x + b.w + 20; z += 12) c.fillRect(z, b.y, 5, b.h)
  c.fillStyle = '#7a3f2626'; c.fillRect(b.x, b.y, b.w, 4); c.fillRect(b.x, b.y, 3, b.h)
  c.restore()
}

/** What is in front of one person: the lower rail or sill, and the name. */
export function frontOne(c: Ctx, p: Plan, i: number, mark: number, sel: number, night: boolean, gone = 0) {
  const { in: b, name: n, sill, box } = p.at[i], v = wall[p.look][night ? 'night' : 'day'], r = Math.floor(i / p.cols), col = i % p.cols
  const [plate, ink] = mark === 0 ? ['#22c493', '#0b3d2e'] : mark === 1 ? ['#ff8a86', '#5a1420'] : ['#fffaf2', '#2a1f5c'], px = p.cols <= 3 ? 16 : p.cols === 4 ? 14.5 : 13.5
  if (p.look === 'gallery') { const [face, side] = FRAMES[(r * 2 + col) % FRAMES.length]; const t = p.cols > 4 ? 3.6 : 4.6; rr(c, b.x - t, sill, b.w + t * 2, 16, [0, 0, 8, 8], side); rr(c, b.x - t, sill, b.w + t * 2, 13, [0, 0, 8, 8], face); line(c, 1.5, '#ffffff70', () => { c.moveTo(b.x + 2, sill + 1.5); c.lineTo(b.x + b.w - 2, sill + 1.5) }) }
  if (p.look === 'house') {
    if (gone > 0) { const w = b.w, d = b.h * gone; rr(c, b.x, b.y, w, d, [7, 7, 0, 0], night ? '#e8c39c' : '#fff'); for (let z = b.y + 7; z < b.y + d - 2; z += 7) line(c, 1.2, night ? '#c99a72' : '#e6d5c2', () => { c.moveTo(b.x + 1, z); c.lineTo(b.x + w - 1, z) }); if (d > 6) { rr(c, b.x, b.y + d - 3, w, 4, 2, night ? '#c99a72' : '#d9c3aa'); ball(c, b.x + w / 2, b.y + d + 3, 2, 2, night ? '#c99a72' : '#d9c3aa') } }
    rr(c, box.x + 1, sill, box.w - 2, 17, 5, night ? '#a57f68' : '#dcc3ae'); rr(c, box.x + 1, sill, box.w - 2, 13.500, 5, v.trim)
  }
  const h = px + 4, y = n.y - h / 2
  rr(c, n.x - n.w / 2, y + 1.5, n.w, h, 6, '#00000022'); rr(c, n.x - n.w / 2, y, n.w, h, 6, plate)
  if (sel > 0) { c.globalAlpha = sel; c.strokeStyle = '#7b61ff'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(n.x - n.w / 2, y, n.w, h, 6); c.stroke(); c.globalAlpha = 1 }
  say(c, NAMES[i], n.x, n.y + 0.8, px, ink, n.w - 6)
}

/** The ring of light round somebody who is meant or picked. */
export function ringOne(c: Ctx, p: Plan, i: number, k: number, col: string, w = 3.5) {
  if (k <= 0.02) return
  const { in: b, box, x, y, s } = p.at[i]
  c.save(); c.globalAlpha = k; c.strokeStyle = col; c.lineWidth = w; c.beginPath()
  if (p.look === 'photo') c.ellipse(x, y, 31 * s, 31 * s, 0, 0, 7)
  else if (p.look === 'gallery') { const arch = (Math.floor(i / p.cols) + (i % p.cols)) % 2 ? [b.w / 2.3, b.w / 2.3, 8, 8] : 11; c.roundRect(b.x - 6, b.y - 6, b.w + 12, b.h + 22, arch) }
  else c.roundRect(box.x, b.y - 5, box.w, b.h + 23, 10)
  c.stroke(); c.restore()
}

/** The frame of a camera over the class photo: corners, and a red light that blinks. */
export function finder(c: Ctx, p: Plan, t: number, k: number) {
  if (p.look !== 'photo' || k <= 0) return
  c.save(); c.globalAlpha = 0.85 * k; const w = WIDE, h = p.h, m = 6, l = 16
  for (const [x, y, a, b] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) line(c, 3, '#fff', () => { c.moveTo(x + a * l, y); c.lineTo(x, y); c.lineTo(x, y + b * l) })
  if (Math.sin(t * 4) > -0.2) ball(c, w - 26, 13, 4, 4, '#ff4d4d')
  c.restore()
}
