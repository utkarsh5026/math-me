import { ball, line, type Ctx } from './chaserArt'
import { clamp, lerp } from './show/clock'
import { seeded } from '../lib/rng'

/**
 * Glow's paintings: the wall of windows, who lives behind them, and the place
 * the wall turns out to be part of. Nothing here knows the rules; glowShow.ts
 * decides who is awake.
 *
 * The wall is painted twice, by moonlight and by lamplight, and the show lets
 * the second one through round every lamp that is on. So a lamp doesn't lay
 * yellow over the picture, it shows what is there.
 *
 * Awake and asleep differ in shape first and colour second, so they read in
 * grey and with every light switched off: awake, somebody stands at an open
 * window; asleep, their head is down under a nightcap, behind a drawn blind.
 *
 * The board is the square from (0, 0) to (360, 360). At the end the camera
 * pulls back and the rest of the painting comes into view.
 */
export const SIZE = 360
/** How far the wall is painted past the board, so it can slide a little behind the windows. */
export const EDGE = 16
export const PLACES = ['town', 'tree', 'ship'] as const
export type Place = (typeof PLACES)[number]
/** What everyone is told goodnight as, once the place has been seen. */
export const PLACE_NAMES: Record<Place, string> = { town: 'old town', tree: 'hollow tree', ship: 'big ship' }

const TAU = Math.PI * 2, INK = '#2a1f55'
const rgb = (s: string) => (s[0] === '#' ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : s.slice(4, -1).split(',').map(Number))
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b), t = clamp(k, 0, 1); return `rgb(${p.map((v, i) => Math.round(lerp(v, q[i], t))).join(',')})` }

interface Paint { sky: [string, string]; far: string; mid: string; near: string; pale: string; wall: string; shade: string; water: [string, string]; leaf: string; leafDark: string }
/** Dusk: rose and plum. */
const DUSK: Paint = { sky: ['#5a3a6e', '#c4748a'], far: '#91577c', mid: '#6b3f66', near: '#452a4b', pale: '#f3c3cf', wall: '#96607f', shade: '#7d4b6c', water: ['#8a5a86', '#6a4270'], leaf: '#6f9a92', leafDark: '#4c6f74' }
/** The same wall by lamplight. */
const LAMP: Paint = { ...DUSK, pale: '#fffbe9', wall: '#ffd08a', shade: '#e9a75c' }
const CAPS = ['#ff8fa8', '#8fd8c8', '#ffd28a', '#b9a2f0', '#8ec5ee'] as const
const LIT = '#ffd98a', DOOR = '#b06a3c'

const poly = (c: Ctx, col: string, ...p: number[]) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill() }
const box = (c: Ctx, col: string, x: number, y: number, w: number, h: number, r: number | number[] = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

// ---------- who lives here ----------

export interface Figure {
  /** 0 asleep, 1 awake: how they hold themselves. Springs past both ends. */ up: number
  /** 0 to 1: how much light their lamp gives. */ lit: number
  /** Squash: above 0 is flat and wide. */ sq: number
  /** Where they look, -1 to 1. */ x: number; y: number
  /** 1 is shut for a blink. */ blink: number
  /** Eyes wider than usual, for one left awake. */ wide: number
  /** Above a half: the "good job" face, one eye open, one winking, a grin. */ proud: number
  /** Leaning over, in radians. */ tip: number
  /** How far the cord of the blind is pulled, 0 to 1. */ cord: number
  /** A raised paw, 0 to 1. */ wave: number
  /** Breath, -1 to 1. */ breath: number
  /** How far they stand to one side in their room, because of where the player looks from. */ px: number; py: number
  t: number
}

type Ears = 'cat' | 'bear' | 'bunny' | 'owl' | 'frog' | 'fox' | 'mouse' | 'chick'
const PETS: readonly { fur: string; dark: string; ears: Ears }[] = [
  { fur: '#ffb27a', dark: '#d97f45', ears: 'cat' }, { fur: '#c99a78', dark: '#96694a', ears: 'bear' }, { fur: '#fff1ea', dark: '#e0b8b8', ears: 'bunny' }, { fur: '#b99bdc', dark: '#8a68b4', ears: 'owl' }, { fur: '#9ed47c', dark: '#6aa24c', ears: 'frog' }, { fur: '#ff9466', dark: '#cf6238', ears: 'fox' }, { fur: '#c4cad8', dark: '#8f97ac', ears: 'mouse' }, { fur: '#ffe07a', dark: '#d9ae34', ears: 'chick' },
  { fur: '#8f95b4', dark: '#626888', ears: 'cat' }, { fur: '#fbe6cb', dark: '#d1ab7e', ears: 'bear' }, { fur: '#e8b6cf', dark: '#b97f9d', ears: 'bunny' }, { fur: '#8fc7c2', dark: '#5b9691', ears: 'mouse' },
]
/** Who lives at window `i`: 12 animals and 7 sets of eyes, so no two on a board are the same. */
export const petOf = (i: number) => ({ pet: (i * 5) % PETS.length, eyes: (i * 3 + 1) % 7 })

/** Half the inside of a window, in a box of 100. */
const W = 37

/** The room: what is behind them. */
export function drawRoom(c: Ctx, f: Pick<Figure, 'up' | 'lit'>) {
  const q = clamp(f.up, 0, 1)
  c.fillStyle = mix(DUSK.mid, '#ffcf6a', f.lit); c.fillRect(-W - 1, -W - 1, W * 2 + 2, W * 2 + 2)
  c.fillStyle = mix(DUSK.near, '#e8a03c', f.lit); c.fillRect(-W, -W, 8, W * 2); c.fillRect(-W, -W, W * 2, 6)
  if (f.lit > 0.03) { c.save(); c.globalAlpha *= f.lit; ball(c, 17, -18, 19, 18, '#fff3b8aa'); c.restore() }
  if (q < 0.98) { c.save(); c.globalAlpha *= 1 - q; box(c, '#f9e4ea', -30, 20, 60, 22, 10); c.restore() }
}

/** Where their head is, and how it leans and squashes. */
function stand(c: Ctx, i: number, f: Figure, deep = 1) {
  const q = clamp(f.up, 0, 1)
  c.translate(f.px * deep, lerp(21, 9, clamp(f.up, -0.1, 1.25)) + f.py * deep); c.rotate(f.tip * 0.7 + (1 - q) * 0.16 * (i % 2 ? 1 : -1)); c.scale((1 + f.sq * 0.45) * 0.86, (1 - f.sq * 0.5 + f.breath * 0.015) * 0.86)
}

function ears(c: Ctx, k: Ears, fur: string, dark: string) {
  for (const s of [-1, 1]) {
    if (k === 'cat' || k === 'fox') { const h = k === 'fox' ? 46 : 40; poly(c, fur, s * 25, -10, s * 23, -h, s * 4, -23); poly(c, dark, s * 20, -16, s * 20, -h + 9, s * 10, -22) }
    else if (k === 'bear' || k === 'mouse') { const r = k === 'bear' ? 10 : 14; ball(c, s * 21, -22, r, r, fur); ball(c, s * 21, -22, r * 0.55, r * 0.55, dark) }
    else if (k === 'bunny') { c.save(); c.translate(s * 11, -22); c.rotate(s * 0.16); ball(c, 0, -15, 7.4, 20, fur); ball(c, 0, -14, 3.6, 13, dark); c.restore() }
    else if (k === 'owl') poly(c, dark, s * 26, -10, s * 27, -36, s * 8, -25)
    else if (k === 'frog') ball(c, s * 14, -24, 10, 10, fur)
  }
  if (k === 'chick') for (const a of [-0.5, 0, 0.5]) line(c, 5, fur, () => { c.moveTo(0, -22); c.lineTo(Math.sin(a) * 16, -38) })
}
/** A nightcap whose tail hangs to one side. `k` 0 to 1 is how far it is on. */
function nightcap(c: Ctx, y: number, w: number, k: number, col: string, side: number, sway: number) {
  if (k < 0.03) return
  c.save(); c.translate(0, y - (1 - k) * 26); c.scale(side * (0.5 + 0.5 * k), 0.4 + 0.6 * k); c.globalAlpha *= clamp(k * 2, 0, 1)
  c.fillStyle = col; c.beginPath(); c.moveTo(-w, 2); c.bezierCurveTo(-w * 0.9, -w * 0.9, w * 0.1, -w * 1.25, w * 0.75, -w * 0.74); c.bezierCurveTo(w * 1.35, -w * 0.3, w * 1.4, w * 0.3, w * (1.42 + sway * 0.1), w * 0.72); c.bezierCurveTo(w * 1.1, w * 0.3, w * 1.02, -w * 0.02, w, 2); c.closePath(); c.fill()
  line(c, 3, '#ffffff66', () => { c.moveTo(-w * 0.55, -w * 0.45); c.quadraticCurveTo(0, -w * 0.75, w * 0.5, -w * 0.5) })
  box(c, '#fff', -w - 3, -3, w * 2 + 6, 9, 4.5); ball(c, w * (1.42 + sway * 0.1), w * 0.82, 6.4, 6.4, '#fff'); c.restore()
}

/** Whoever lives here, without the face: up at the window, or down on the pillow. */
export function drawPet(c: Ctx, i: number, f: Figure) {
  const { fur, dark, ears: k } = PETS[petOf(i).pet], q = clamp(f.up, 0, 1)
  c.save(); c.beginPath(); c.rect(-W - 2, -W - 2, W * 2 + 4, W * 2 + 3); c.clip(); stand(c, i, f)
  ball(c, 0, 40, 30, 26, dark); ears(c, k, fur, dark); ball(c, 0, 2, 31, 27, dark); ball(c, 0, 0, 31, 26.4, fur)
  if (k === 'fox' || k === 'owl') ball(c, 0, 9, 18, 14, '#fff6ea')
  if (k === 'chick' || k === 'owl') poly(c, '#ff9d3c', -4, 3, 4, 3, 0, 9)
  if (q > 0.05) { ball(c, -22, 34 - q * 6, 7, 6, fur); const w = f.wave, x = 22 + w * 8, y = 34 - q * 6 - w * 36; if (w > 0.02) line(c, 9, fur, () => { c.moveTo(21, 24); c.quadraticCurveTo(33, 16, x + Math.sin(f.t * 15) * 3 * w, y) }); ball(c, x + Math.sin(f.t * 15) * 3 * w, y, 7, 6 + w, fur) }
  nightcap(c, -15, 22, 1 - q, CAPS[i % 5], i % 2 ? 1 : -1, f.breath)
  c.restore()
}

/** Eyes and mouth. Everyone has their own; awake and asleep are the same to read on all of them. */
export function drawFace(c: Ctx, i: number, f: Figure) {
  const { eyes: k, pet } = petOf(i), beak = PETS[pet].ears === 'chick' || PETS[pet].ears === 'owl'
  const gap = [10, 12, 9, 13, 11, 10, 12][k], r = [4, 5.6, 4.6, 5, 6.2, 3.8, 4.8][k], open = f.up > 0.5, proud = f.proud > 0.5, q = clamp(f.up, 0, 1)
  c.save(); stand(c, i, f, 1.35); c.translate(f.x * q * 4, f.y * q * 3.4 - 2)
  for (const e of [-1, 1]) ball(c, e * (gap + 5), 9, 4.4, 2.8, '#ff5c8a55')
  for (const e of [-1, 1]) {
    const x = e * gap
    if (proud && e > 0) { line(c, 3.4, INK, () => { c.moveTo(x - 5.5, 2); c.quadraticCurveTo(x, -7, x + 5.5, 2) }); continue }
    if ((!open && !proud) || f.blink > 0.5) { line(c, 3.2, INK, () => { c.moveTo(x - 5.4, 0); c.quadraticCurveTo(x, 5, x + 5.4, 0); if (k === 3) { c.moveTo(x + e * 5, 1); c.lineTo(x + e * 8, 4) } }); continue }
    const s = r * (1 + f.wide * 0.35), white = k === 1 || k === 4 || f.wide > 0.3, lx = white ? f.x * q * 2 : 0
    if (white) { ball(c, x, 0, s + 2.6, s + 2.6, INK); ball(c, x, 0, s + 1.2, s + 1.2, '#fff'); ball(c, x + lx, f.y * q * 2, s * 0.62, s * 0.62, INK) }
    else ball(c, x, 0, s, s * [1.15, 1, 1.5, 1.1, 1, 1, 1.3][k], INK)
    ball(c, x - s * 0.3 + lx, -s * 0.36, s * 0.26, s * 0.26, '#fff')
    if (k === 3) line(c, 2, INK, () => { c.moveTo(x + e * 4, -4); c.lineTo(x + e * 8, -8) })
    if (k === 5) { c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); c.arc(x, 0, 8, 0, TAU); c.stroke() }
  }
  if (beak && !proud) { c.restore(); return }
  const smile = (w: number, h: number) => { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-w, 8); c.lineTo(w, 8); c.quadraticCurveTo(w * 0.75, 8 + h, 0, 8 + h); c.quadraticCurveTo(-w * 0.75, 8 + h, -w, 8); c.fill() }
  if (proud) { smile(8, 10); ball(c, 0, 15.5, 4, 2, '#ff6b8b') }
  else if (!open) ball(c, 0, 10, 2.2 + f.breath * 0.9, 2.8 + f.breath * 1.3, INK)
  else if (f.wide > 0.3) ball(c, 0, 11, 3, 3.6, INK)
  else if (i % 3 === 0) line(c, 3, INK, () => { c.moveTo(-5, 8); c.quadraticCurveTo(0, 14, 5, 8) })
  else if (i % 3 === 1) smile(5.5, 7)
  else line(c, 3, INK, () => { c.moveTo(-6, 9); c.quadraticCurveTo(-3, 14, 0, 9); c.quadraticCurveTo(3, 14, 6, 9) })
  c.restore()
}

/** What is in front of them: the shade of a dark room, the blind, the frame, the sill and the cord. */
export function drawFrame(c: Ctx, i: number, f: Pick<Figure, 'up' | 'lit' | 'cord'>) {
  const down = lerp(33, 5, clamp(f.up, -0.1, 1.25))
  if (f.lit < 0.98) { c.save(); c.globalAlpha *= (1 - f.lit) * 0.2; c.fillStyle = DUSK.mid; c.fillRect(-W, -W, W * 2, W * 2); c.restore() }
  c.fillStyle = mix(DUSK.pale, CAPS[(i + 2) % 5], 0.45); c.fillRect(-W, -W, W * 2, down); c.fillStyle = '#00000014'; for (let y = 7; y < down - 3; y += 7) c.fillRect(-W, -W + y, W * 2, 2)
  c.fillStyle = '#613d43'; c.fillRect(-W, -W + down - 3, W * 2, 4)
  c.fillStyle = DUSK.near; c.beginPath(); c.roundRect(-W - 6, -W - 6, W * 2 + 12, W * 2 + 14, 13); c.roundRect(-W, -W, W * 2, W * 2, 8); c.fill('evenodd')
  box(c, DUSK.near, -W - 10, W - 1, W * 2 + 20, 11, 5); box(c, mix(DUSK.wall, '#ffe2a8', f.lit), -W - 10, W - 3, W * 2 + 20, 8, 4)
  const y = -W + down + 6 + f.cord * 9; line(c, 2, '#fff8e6', () => { c.moveTo(27, -W + down); c.lineTo(27, y) }); ball(c, 27, y + 3, 3.8, 3.8, '#fff8e6')
}

// ---------- the wall ----------

function wall(c: Ctx, P: Paint, place: Place, x0: number, y0: number, x1: number, y1: number) {
  const d = seeded(41)
  c.fillStyle = P.wall; c.fillRect(x0, y0, x1 - x0, y1 - y0)
  if (place === 'town') {
    for (let r = 0, y = y0; y < y1; r++, y += 15) for (let x = x0 - (r % 2) * 17; x < x1; x += 34) { const k = d(); if (k < 0.55) box(c, k < 0.18 ? P.shade : mix(P.wall, P.shade, 0.3 + k * 0.6), x + 1.5, y + 1.5, 31, 12, 3); else if (k > 0.86) box(c, mix(P.wall, P.pale, 0.3), x + 1.5, y + 1.5, 31, 12, 3) }
  } else if (place === 'ship') {
    for (let y = y0; y < y1; y += 24) { c.fillStyle = mix(P.wall, P.shade, d() * 0.6); c.fillRect(x0, y, x1 - x0, 24); c.fillStyle = P.shade; c.fillRect(x0, y + 22, x1 - x0, 2.4); for (let k = 0; k < 6; k++) ball(c, x0 + d() * (x1 - x0), y + 11, 1.6, 1.6, P.shade) }
  } else {
    for (let k = 0; k < 90; k++) { const x = x0 + d() * (x1 - x0), y = y0 + d() * (y1 - y0), h = 26 + d() * 60; line(c, 2 + d() * 3, d() < 0.6 ? P.shade : mix(P.wall, P.pale, 0.2), () => { c.moveTo(x, y); c.bezierCurveTo(x + 7, y + h * 0.3, x - 7, y + h * 0.6, x + 3, y + h) }) }
  }
}
/** The wall behind the windows, a little wider than the board. */
export const paintWall = (c: Ctx, place: Place, lamp: boolean) => wall(c, lamp ? LAMP : DUSK, place, -EDGE, -EDGE, SIZE + EDGE, SIZE + EDGE)

/** A soft round light, `r` across its middle. */
export function paintPool(c: Ctx, r: number, col: string, hard: number) {
  const g = c.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(hard, `rgba(${col},.86)`); g.addColorStop((1 + hard) / 2, `rgba(${col},.34)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2)
}

// ---------- the places ----------

/** Where the camera ends up: the middle of the picture, and how much smaller everything is. */
export const WIDE = { x: 180, y: 222, z: 0.45 }

function pane(c: Ctx, x: number, y: number, w: number, h: number) { box(c, '#ffb84d55', x - 2, y - 2, w + 4, h + 4, 3); box(c, LIT, x, y, w, h, 2); c.fillStyle = '#c4803a'; c.fillRect(x + w / 2 - 0.7, y, 1.4, h); c.fillRect(x, y + h / 2 - 0.7, w, 1.4) }
function cottage(c: Ctx, x: number, y: number, w: number, h: number, body: string, roof: string, seed: number) {
  const d = seeded(seed), top = y - h, peak = w * (0.42 + d() * 0.2)
  box(c, roof, x + w * (d() < 0.5 ? 0.16 : 0.7), top - peak * 0.9, w * 0.13, peak * 0.8); box(c, body, x, top, w, h + 400)
  poly(c, roof, x - 7, top + 3, x + w / 2, top - peak, x + w + 7, top + 3); line(c, 2.4, mix(DUSK.mid, DUSK.pale, 0.4), () => { c.moveTo(x - 7, top + 2); c.lineTo(x + w / 2, top - peak) })
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if (d() < 0.45) pane(c, x + w * (0.2 + i * 0.38), top + 12 + j * 27, w * 0.2, 15)
}
function fir(c: Ctx, x: number, y: number, h: number, col: string, edge: string) {
  box(c, col, x - h * 0.03, y - h * 0.2, h * 0.06, h * 0.4)
  for (let k = 0; k < 4; k++) { const t = y - h + k * h * 0.2, w = h * (0.13 + k * 0.075); poly(c, col, x, t - h * 0.06, x + w, t + h * 0.26, x - w, t + h * 0.26); line(c, 1.6, edge, () => { c.moveTo(x, t - h * 0.06); c.lineTo(x - w * 0.8, t + h * 0.2) }) }
}
function boat(c: Ctx, x: number, y: number, s: number) {
  const sail = mix(DUSK.far, DUSK.pale, 0.35)
  c.save(); c.translate(x, y); c.scale(s, s); line(c, 3, DUSK.mid, () => { c.moveTo(0, -6); c.lineTo(0, -86) }); poly(c, sail, 4, -82, 44, -16, 4, -16); poly(c, mix(sail, DUSK.mid, 0.25), -4, -74, -32, -16, -4, -16)
  c.fillStyle = DUSK.mid; c.beginPath(); c.moveTo(-46, -10); c.lineTo(50, -10); c.quadraticCurveTo(42, 16, 22, 16); c.lineTo(-26, 16); c.quadraticCurveTo(-42, 12, -46, -10); c.fill(); ball(c, 40, -20, 9, 9, '#ffb84d44'); ball(c, 40, -20, 4, 4, LIT); c.restore()
}
function lamppost(c: Ctx, x: number, y: number, h: number) {
  ball(c, x, y + 1, 44, 8, '#ffb84d3a'); line(c, 5, DUSK.near, () => { c.moveTo(x, y); c.lineTo(x, y - h) }); box(c, DUSK.near, x - 7, y - 5, 14, 8, 3)
  ball(c, x, y - h - 10, 34, 34, '#ffb84d22'); ball(c, x, y - h - 10, 20, 20, '#ffb84d3a'); poly(c, LIT, x - 7, y - h - 20, x + 7, y - h - 20, x + 5, y - h, x - 5, y - h); poly(c, DUSK.near, x - 10, y - h - 19, x, y - h - 29, x + 10, y - h - 19)
}
const tuft = (c: Ctx, x: number, y: number, s: number, col: string) => { for (const k of [-1, -0.4, 0.3, 1]) line(c, 3, col, () => { c.moveTo(x, y); c.quadraticCurveTo(x + k * 4 * s, y - 9 * s, x + k * 9 * s, y - 13 * s) }) }

/** The whole place, wall and all, as the camera sees it at the end. What moves in it is drawn by `drawLife`. */
export function paintWide(c: Ctx, place: Place) {
  const P = DUSK, edge = mix(P.mid, P.pale, 0.35), g = c.createLinearGradient(0, -130, 0, 480), d = seeded(12)
  g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(-500, -500, 1400, 1600)
  if (place === 'town') {
    for (const [y, k, body, roof, s] of [[456, 0.8, P.far, mix(P.far, P.mid, 0.5), 5], [524, 1, P.mid, mix(P.mid, P.near, 0.45), 9]] as const) { const e = seeded(s); for (let x = -260 - s * 6; x < 640;) { const w = (58 + e() * 34) * k; if (x + w < -46 || x > 406) cottage(c, x, y + 30, w, (62 + e() * 46) * k, body, roof, Math.round(x) + 900); x += w + 5 + e() * 10 } }
    box(c, P.near, -34, -26, 428, 560, 4); c.save(); c.beginPath(); c.rect(-26, -20, 412, 500); c.clip(); wall(c, P, place, -26, -20, 386, 484); c.restore()
    // Ivy up one side.
    for (let k = 0; k < 46; k++) { const y = 478 - k * 7, x = -26 + d() * (54 - k * 0.8); ball(c, x, y + 2, 9, 8, P.leafDark); ball(c, x - 1, y, 8, 7, k % 3 ? P.leaf : mix(P.leaf, P.pale, 0.25)) }
    poly(c, P.near, -64, -10, 180, -150, 424, -10); poly(c, mix(P.mid, P.near, 0.3), -44, -20, 180, -140, 404, -20); line(c, 4, edge, () => { c.moveTo(-60, -13); c.lineTo(180, -150); c.lineTo(420, -13) })
    box(c, P.near, 280, -156, 36, 76, 3); box(c, P.near, 274, -164, 48, 13, 3); ball(c, 180, -70, 17, 17, P.near); ball(c, 180, -70, 12, 12, LIT)
    box(c, P.near, 146, 392, 68, 100, [34, 34, 0, 0]); box(c, DOOR, 152, 399, 56, 93, [28, 28, 0, 0]); ball(c, 198, 450, 3.4, 3.4, LIT); pane(c, 44, 412, 46, 40); pane(c, 270, 412, 46, 40)
    c.fillStyle = P.near; c.fillRect(-500, 484, 1400, 400); c.fillStyle = mix(P.near, P.mid, 0.55); c.fillRect(-500, 484, 1400, 18)
    for (let r = 0; r < 6; r++) for (let x = -300 - (r % 2) * 22; x < 660; x += 44) box(c, mix(P.near, P.mid, 0.2 + d() * 0.3), x, 508 + r * 17, 40, 13, 6)
    for (const x of [-92, 452]) lamppost(c, x, 500, 130)
  } else if (place === 'tree') {
    for (const [y, h, col, s] of [[460, 150, P.far, 21], [530, 200, P.mid, 25]] as const) { const e = seeded(s); c.fillStyle = col; c.fillRect(-400, y - 12, 1200, 500); for (let x = -260; x < 640; x += 34 + e() * 30) if (x < -90 || x > 450) fir(c, x, y + 10, h * (0.7 + e() * 0.5), col, h < 160 ? mix(col, P.pale, 0.22) : col) }
    const trunk = (m: number) => { c.beginPath(); c.moveTo(-20 - m, -60); c.bezierCurveTo(-14 - m, 260, -30 - m, 420, -110 - m * 2, 530 + m); c.lineTo(470 + m * 2, 530 + m); c.bezierCurveTo(390 + m, 420, 374 + m, 260, 380 + m, -60) }
    c.fillStyle = P.near; trunk(10); c.fill(); c.save(); trunk(0); c.clip(); wall(c, P, place, -130, -60, 490, 540); c.restore()
    for (const [x, y, r] of [[-120, -30, 88], [480, -40, 92], [-20, -76, 84], [380, -84, 86], [90, -104, 82], [270, -110, 84], [180, -128, 80]]) { ball(c, x, y + 8, r, r * 0.68, P.leafDark); ball(c, x - 6, y, r * 0.93, r * 0.6, P.leaf); ball(c, x - r * 0.3, y - r * 0.24, r * 0.4, r * 0.2, mix(P.leaf, P.pale, 0.24)) }
    // The branch the owl sits on.
    line(c, 15, P.near, () => { c.moveTo(378, 250); c.quadraticCurveTo(440, 262, 492, 236) }); for (const [x, y] of [[470, 236], [492, 232], [446, 262]]) { ball(c, x, y + 3, 17, 11, P.leafDark); ball(c, x - 2, y, 15, 9, P.leaf) }
    box(c, P.near, 148, 400, 64, 110, 32); box(c, DOOR, 154, 407, 52, 110, 26); ball(c, 196, 458, 3.4, 3.4, LIT); ball(c, 60, 446, 19, 19, P.near); ball(c, 60, 446, 14, 14, LIT); ball(c, 300, 452, 17, 17, P.near); ball(c, 300, 452, 12, 12, LIT)
    c.fillStyle = P.near; c.beginPath(); c.moveTo(-500, 520); for (let x = -500; x < 900; x += 90) c.quadraticCurveTo(x + 45, 494 + (x % 180 ? 8 : 0), x + 90, 512); c.lineTo(900, 1000); c.lineTo(-500, 1000); c.fill()
    for (let k = 0; k < 8; k++) ball(c, 180 + Math.sin(k * 1.1) * 16, 528 + k * 15, 24 + k * 3, 6 + k * 0.7, mix(P.near, P.wall, 0.45))
    for (let k = 0; k < 34; k++) tuft(c, -220 + d() * 800, 530 + d() * 90, 0.8 + d() * 0.7, mix(P.near, P.leafDark, 0.75))
    for (const [x, y, s] of [[-52, 534, 1], [-22, 542, 0.7], [410, 536, 1.1], [372, 548, 0.7]]) { box(c, '#f6dfe0', x - 5 * s, y - 16 * s, 10 * s, 18 * s, 4 * s); c.fillStyle = '#e0607c'; c.beginPath(); c.ellipse(x, y - 15 * s, 17 * s, 13 * s, 0, Math.PI, TAU); c.fill(); for (const e of [-8, 1, 9]) ball(c, x + e * s, y - 19 * s, 2.2 * s, 1.8 * s, '#fff') }
  } else {
    for (let k = 0; k < 14; k++) ball(c, -260 + k * 66 + d() * 20, 436, 60, 12 + d() * 34, P.far)
    const w = c.createLinearGradient(0, 430, 0, 690); w.addColorStop(0, mix(P.water[0], P.pale, 0.25)); w.addColorStop(1, P.water[1]); c.fillStyle = w; c.fillRect(-500, 430, 1400, 600)
    for (let k = 0; k < 90; k++) { const q = d(), y = 436 + q * q * 230, x = -260 + d() * 900, l = 8 + q * 26; line(c, 1 + q * 2.4, mix(P.water[0], P.pale, 0.5), () => { c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 3 * q, x + l, y) }) }
    boat(c, 506, 456, 0.7); boat(c, -154, 466, 0.8)
  }
}
/** The ship rides the waves, so it is painted by itself, over the sea. */
export function paintShip(c: Ctx) {
  const P = DUSK, hull = (m: number) => { c.beginPath(); c.moveTo(-34 - m, -22 - m); c.quadraticCurveTo(180, 6 - m, 394 + m, -22 - m); c.bezierCurveTo(398 + m, 260, 370 + m, 424, 294 + m, 490 + m); c.lineTo(66 - m, 490 + m); c.bezierCurveTo(-10 - m, 424, -38 - m, 260, -34 - m, -22 - m) }
  for (const x of [60, 300]) { line(c, 9, P.near, () => { c.moveTo(x, -10); c.lineTo(x, -190) }); for (const y of [-64, -140]) { line(c, 6, P.near, () => { c.moveTo(x - 72, y); c.lineTo(x + 72, y) }); box(c, mix(P.far, P.pale, 0.45), x - 62, y + 3, 124, 15, 8) } }
  line(c, 2, P.near, () => { c.moveTo(-40, -30); c.lineTo(60, -190); c.lineTo(300, -190); c.lineTo(400, -30) })
  c.fillStyle = P.near; hull(12); c.fill(); c.save(); hull(0); c.clip(); wall(c, P, 'ship', -60, -40, 420, 520); c.restore()
  line(c, 6, '#e0a95a', () => { c.moveTo(-42, -28); c.quadraticCurveTo(180, 2, 402, -28); c.moveTo(4, 398); c.quadraticCurveTo(180, 412, 356, 398) })
  for (const x of [-42, 402]) { ball(c, x, -46, 20, 20, '#ffb84d44'); ball(c, x, -46, 10, 12, LIT) }
}

/** What lives in the place, drawn every frame over it: a cat on the roof, an owl on its branch, waves against the ship. `k` is how far the place has come into view. */
export function drawLife(c: Ctx, place: Place, t: number, k: number) {
  const P = DUSK
  if (place === 'town') {
    // The cat sits on the slope of the roof, and its tail hangs down.
    c.save(); c.translate(86, -98); const sway = Math.sin(t * 1.3), ear = Math.sin(t * 0.9) > 0.94 ? 3 : 0
    line(c, 6, INK, () => { c.moveTo(14, 4); c.bezierCurveTo(30, 6, 30 + sway * 5, 26, 22 + sway * 9, 36) }); ball(c, 2, -6, 15, 15, INK); ball(c, -8, -24, 11, 10, INK); poly(c, INK, -18, -26, -18, -39 + ear, -8, -32); poly(c, INK, 0, -26, 1, -39, -9, -32)
    if (Math.sin(t * 0.7) > -0.9) for (const x of [-12, -4]) ball(c, x, -25, 1.9, 2.4, '#ffe27a'); c.restore()
    for (let i = 0; i < 3; i++) { const q = (t * 0.22 + i / 3) % 1; c.save(); c.globalAlpha *= Math.sin(q * Math.PI) * 0.5 * k; ball(c, 298 + Math.sin(q * 5 + i) * 9 + q * 16, -172 - q * 62, 9 + q * 13, 8 + q * 10, P.pale); c.restore() }
  } else if (place === 'tree') {
    c.save(); c.translate(424, 246); const turn = Math.sin(t * 0.6) > 0 ? 1 : -1, shut = Math.sin(t * 1.7) > 0.96
    ball(c, 0, -20, 19, 23, '#6b4a72'); ball(c, 0, -13, 12, 15, '#d9b3bd'); for (const s of [-1, 1]) { poly(c, '#6b4a72', s * 17, -36, s * 17, -52, s * 4, -42); ball(c, s * 8, -32, 8.4, 8.4, '#fff'); if (shut) line(c, 2.4, INK, () => { c.moveTo(s * 8 - 5, -32); c.lineTo(s * 8 + 5, -32) }); else ball(c, s * 8 + turn * 2.6, -32, 4.4, 4.4, INK) } poly(c, '#ff9d3c', -3, -28, 3, -28, 0, -21); c.restore()
    for (let i = 0; i < 14; i++) { const x = ((i * 137) % 760) - 200 + Math.sin(t * 0.7 + i) * 16, y = 380 + ((i * 61) % 170) + Math.cos(t * 0.6 + i * 2) * 14, b = Math.max(0, Math.sin(t * 1.6 + i * 1.9)); if (b > 0.02) { c.save(); c.globalAlpha *= b * k; ball(c, x, y, 11, 11, '#f4ff9a44'); ball(c, x, y, 3.6, 3.6, '#faffc4'); c.restore() } }
  } else {
    for (const [y, col, a, s] of [[474, P.water[0], 7, 0.8], [492, mix(P.water[0], P.water[1], 0.6), 9, -1.1]] as const) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-500, 1000); for (let x = -500; x <= 860; x += 20) c.lineTo(x, y + Math.sin(x * 0.035 + t * s) * a * 0.5 + Math.sin(x * 0.011 - t * s * 0.7) * a * 0.5); c.lineTo(860, 1000); c.fill()
      for (let i = 0; i < 9; i++) { const x = ((i * 119 + t * 9 * s) % 900 + 900) % 900 - 250, yy = y + 14 + (i % 3) * 13; line(c, 2.4, mix(P.water[0], P.pale, 0.45), () => { c.moveTo(x, yy); c.quadraticCurveTo(x + 13, yy - 4, x + 26, yy) }) }
    }
  }
}
/** The moon, asleep too. For a board in par it wears a nightcap. */
export function drawMoon(c: Ctx, x: number, y: number, capped: boolean) {
  c.save(); c.translate(x, y); ball(c, 0, 0, 60, 60, '#fff3c81e'); ball(c, 0, 0, 40, 40, '#fff3c8'); ball(c, 11, -12, 7, 6, '#f0dca0'); ball(c, -20, 14, 5, 4, '#f0dca0')
  line(c, 3, '#8a6a3c', () => { for (const e of [-1, 1]) { c.moveTo(e * 13 - 6, 2); c.quadraticCurveTo(e * 13, 8, e * 13 + 6, 2) } c.moveTo(-6, 15); c.quadraticCurveTo(0, 20, 6, 15) })
  if (capped) { c.fillStyle = CAPS[0]; c.beginPath(); c.moveTo(-32, -24); c.quadraticCurveTo(-4, -74, 40, -46); c.quadraticCurveTo(58, -30, 54, -4); c.quadraticCurveTo(44, -26, 32, -24); c.fill(); box(c, '#fff', -37, -29, 74, 11, 6); ball(c, 54, 2, 8, 8, '#fff') }
  c.restore()
}
/** A moth, which only shows where there is light. */
export function drawMoth(c: Ctx, x: number, y: number, a: number, t: number) {
  const f = Math.abs(Math.sin(t * 17)); c.save(); c.translate(x, y); c.rotate(Math.sin(a) * 0.5)
  for (const s of [-1, 1]) { c.save(); c.scale(s * (0.35 + f * 0.65), 1); ball(c, 6, -3, 7, 5.4, '#c9713a'); ball(c, 5, 4, 5, 4, '#e59a58'); ball(c, 7, -3, 2.4, 2, '#fff3cf'); c.restore() }
  ball(c, 0, 0, 1.8, 6, '#7a4224'); c.restore()
}
/** What joins two windows. */
export const PIPE = { edge: DUSK.near, face: DUSK.pale, hot: '#ffc83d' }
