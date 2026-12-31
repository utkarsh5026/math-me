import { ball, line, type Ctx } from './chaserArt'
import { NAMES } from '../lib/liars'

/**
 * The gallery the people of Liars hang in: where everybody is, and what is
 * behind and in front of them. A portrait is painted in two halves, so that
 * somebody can lean out past the frame and still stand behind its lower rail.
 * It is told who has been marked, and never who lies.
 */
/** The drawing is this wide, whatever the canvas is. */
export const WIDE = 400
const COLS = 'ABCDE'

export interface Spot {
  /** The middle of the head at rest, and pixels to one unit of the cast. */ x: number; y: number; s: number
  /** The whole portrait, for taps. */ box: { x: number; y: number; w: number; h: number }
  /** The opening they look out of, and its lower edge, which hides what's below. */ in: { x: number; y: number; w: number; h: number }; sill: number
  /** Where the name goes. */ name: { x: number; y: number; w: number }
}
export interface Plan { rows: number; cols: number; h: number; at: Spot[] }

/** Bigger portraits when there are fewer to a row. A single row (How to play) has no numbers or letters, since no clue names them. */
export function plan(rows: number, cols: number): Plan {
  const k = cols <= 3 ? 0 : cols === 4 ? 1 : 2, named = rows > 1, left = named ? 20 : 12, right = 12
  const cw = (WIDE - left - right) / cols, ch = [126, 103, 96][k], top = named ? 26 : 34
  const at = Array.from({ length: rows * cols }, (_, i): Spot => {
    const c = i % cols, r = Math.floor(i / cols), x = left + (c + 0.5) * cw, y0 = top + r * ch
    const w = cw - [16, 12, 9][k], fy = y0 + 5, fh = ch - [30, 27, 25][k], sill = fy + fh, s = [1.55, 1.2, 1.02][k]
    return { x, y: sill - [31, 31, 30][k] * s, s, box: { x: x - cw / 2 + 2, y: y0, w: cw - 4, h: ch - 3 }, in: { x: x - w / 2, y: fy, w, h: fh }, sill, name: { x, y: sill + [10, 9, 8][k], w: Math.min(cw - 8, w + 4) } }
  })
  return { rows, cols, h: top + rows * ch + 8, at }
}

/** Shades for day and evening. Evening is warm and dim, never dark blue. */
const WALL = {
  day: { a: '#ffeeda', b: '#ffe5c8', text: '#8a5a3a', back: '#fffaf2' },
  night: { a: '#5d3a4a', b: '#553444', text: '#ffdcc2', back: '#8a6070' },
} as const
const FRAMES = [['#ffc83d', '#c98a00'], ['#c98256', '#8f5531'], ['#7fd8c0', '#3f9f86'], ['#ff9fb8', '#cf6284'], ['#b9a4ff', '#7f66d6']] as const
/** Behind somebody proven: honest, or a liar. */
const PROVEN = { day: ['#bdf2dc', '#ffcfca'], night: ['#5fc7a3', '#e58b88'] } as const
const rr = (c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
const say = (c: Ctx, t: string, x: number, y: number, px: number, col: string, max?: number) => { c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, x, y, max) }

/** Where somebody hangs: their frame's colours, how thick it is, and whether it has a round top. */
const frameOf = (p: Plan, i: number) => { const r = Math.floor(i / p.cols), c = i % p.cols; return { paint: FRAMES[(r * 2 + c) % FRAMES.length], t: p.cols > 4 ? 3.6 : 4.6, round: (r + c) % 2 === 1 } }

/** The wall, with rows and columns as the clues name them. */
export function wall(c: Ctx, p: Plan, night: boolean) {
  const v = WALL[night ? 'night' : 'day'], { h } = p
  rr(c, 0, 0, WIDE, h, 0, v.a); c.fillStyle = v.b
  for (let x = 0; x < WIDE; x += 28) c.fillRect(x, 0, 14, h)
  for (let x = 7; x < WIDE; x += 28) for (let y = 14; y < h; y += 34) { ball(c, x, y, 1.8, 1.8, v.a); ball(c, x + 14, y + 17, 1.8, 1.8, v.b) }
  // A lamp over the wall: lighter in the middle, darker towards the edges.
  const g = c.createRadialGradient(WIDE / 2, h * 0.3, 60, WIDE / 2, h * 0.45, WIDE * 0.75)
  g.addColorStop(0, night ? '#ffd9a035' : '#ffffff70'); g.addColorStop(1, night ? '#1f0a1830' : '#d6935018'); c.fillStyle = g; c.fillRect(0, 0, WIDE, h)
  if (p.rows === 1) return
  for (let i = 0; i < p.cols; i++) say(c, COLS[i], p.at[i].x, 13, 13, v.text)
  for (let r = 0; r < p.rows; r++) { const { in: b } = p.at[r * p.cols]; say(c, String(r + 1), 10, b.y + b.h / 2, 13, v.text) }
}

/** The back half of a portrait: nail, frame and backing. `mark` is what has been proven, and `k` how far its colour has come. */
export function backOf(c: Ctx, p: Plan, i: number, mark: number, k: number, night: boolean) {
  const { in: b, x } = p.at[i], { paint: [face, side], t, round } = frameOf(p, i), arch = round ? [b.w / 2.3, b.w / 2.3, 7, 7] : 9
  line(c, 1.4, night ? '#e8c9a8' : '#a97a50', () => { c.moveTo(x - 12, b.y); c.lineTo(x, b.y - 7); c.lineTo(x + 12, b.y) }); ball(c, x, b.y - 7, 2, 2, side)
  rr(c, b.x - t + 3, b.y - t + 7, b.w + t * 2, b.h + t * 2 + 10, arch, night ? '#2c121f55' : '#a8683a2e')
  rr(c, b.x - t, b.y - t + 3, b.w + t * 2, b.h + t * 2 + 10, arch, side); rr(c, b.x - t, b.y - t, b.w + t * 2, b.h + t * 2 + 10, arch, face)
  c.save(); c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, arch); c.fillStyle = WALL[night ? 'night' : 'day'].back; c.fill(); c.clip()
  if (mark !== -1) { c.globalAlpha = k; c.fillStyle = PROVEN[night ? 'night' : 'day'][mark]; c.fillRect(b.x, b.y, b.w, b.h); c.globalAlpha = 1 }
  c.fillStyle = '#ffffff40'; c.beginPath(); c.ellipse(x, b.y + b.h * 0.42, b.w * 0.42, b.h * 0.42, 0, 0, 7); c.fill()
  c.fillStyle = night ? '#1f0a1844' : '#8a5a3a26'; c.fillRect(b.x, b.y, b.w, 4); c.fillRect(b.x, b.y, 3.5, b.h)
  c.restore()
}

/** The front half: the lower rail and the name. `sel` is whether they're picked. */
export function frontOf(c: Ctx, p: Plan, i: number, mark: number, sel = false) {
  const { in: b, name: n, sill } = p.at[i], { paint: [face, side], t } = frameOf(p, i)
  const [plate, ink] = mark === 0 ? ['#22c493', '#0b3d2e'] : mark === 1 ? ['#ff8a86', '#5a1420'] : ['#fffaf2', '#2a1f5c'], px = p.cols <= 3 ? 16 : p.cols === 4 ? 14.5 : 13.5
  rr(c, b.x - t, sill, b.w + t * 2, 16, [0, 0, 8, 8], side); rr(c, b.x - t, sill, b.w + t * 2, 13, [0, 0, 8, 8], face)
  const h = px + 4, y = n.y - h / 2
  rr(c, n.x - n.w / 2, y + 1.5, n.w, h, 6, '#00000022'); rr(c, n.x - n.w / 2, y, n.w, h, 6, plate)
  if (sel) { c.strokeStyle = '#7b61ff'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(n.x - n.w / 2, y, n.w, h, 6); c.stroke() }
  say(c, NAMES[i], n.x, n.y + 0.8, px, ink, n.w - 6)
}

/** The ring of light round somebody who is meant or picked. */
export function ringOf(c: Ctx, p: Plan, i: number, k: number, w: number) {
  if (k <= 0.02) return
  const { in: b } = p.at[i]
  c.save(); c.globalAlpha = k; c.strokeStyle = '#7b61ff'; c.lineWidth = w; c.beginPath()
  c.roundRect(b.x - 6, b.y - 6, b.w + 12, b.h + 22, frameOf(p, i).round ? [b.w / 2.3, b.w / 2.3, 8, 8] : 11)
  c.stroke(); c.restore()
}

/** What somebody said, on a card held up in both hands. (0, 0) is the middle of the card. */
export function cardOf(c: Ctx, p: Plan, i: number, text: string) {
  const { box, s } = p.at[i], w = Math.min(box.w - 4, 62 * s), h = 21 * Math.min(1.25, s)
  rr(c, -w / 2, -h / 2 + 2, w, h, 5, '#138a66'); rr(c, -w / 2, -h / 2, w, h, 5, '#fff')
  say(c, text, 0, 1, 11.5 * Math.min(1.3, s), '#2a1f5c', w - 8)
}
