import { ball, line, type Ctx } from '../components/chaserArt'
import { clamp, lerp } from '../components/show/clock'
import type { Look, Night } from './glow-art'

/**
 * Who lives on Glow's three night boards: lanterns, neighbours at their
 * windows, and water lilies. Everyone is drawn in a box of 100 round (0, 0).
 *
 * Awake and asleep differ in shape first and colour second, so they read in
 * grey and with every light switched off: a lantern sits up with its eyes open
 * or hangs its head under a nightcap, a neighbour stands at an open window or
 * is behind a half drawn blind, a lily is wide open or shut.
 */
export interface Face {
  /** 0 asleep, 1 awake: how it holds itself. Springs past both ends. */ up: number
  /** 0 to 1: how much light it gives. */ lit: number
  /** Squash from a spring: above 0 is flat and wide. */ sq: number
  /** Where it looks, -1 to 1. */ x: number; y: number
  /** 1 is shut for a blink. */ blink: number
  /** Eyes wider than usual, for one left awake. */ wide: number
  /** The "good job" face: one eye open, one winking, a grin. */ proud: number
  /** Leaning over, in radians. */ tip: number
  /** How far its cord is pulled, 0 to 1. */ cord: number
  /** Breath, -1 to 1. */ breath: number
  t: number
  /** Drawn in two passes: everything but the face (which can be kept as a picture while nobody moves), then the face. */ part?: 'body' | 'face'
}
const INK = '#2a1f55', TAU = Math.PI * 2
const blend = (a: string, b: string, k: number) => { const n = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16), q = clamp(k, 0, 1); return `rgb(${[1, 3, 5].map(i => Math.round(lerp(n(a, i), n(b, i), q))).join(',')})` }
const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, a = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU); c.fill() }

/** Eyes and mouth. `kind` gives everyone a face of their own; the state is always the same to read. */
function face(c: Ctx, kind: number, f: Face, s: number) {
  const gap = [10, 12, 9, 13, 11, 10, 12][kind % 7] * s, r = [4, 5.6, 4.6, 5, 6.2, 3.8, 4.8][kind % 7] * s, open = f.up > 0.5, dx = f.x * 4 * s, dy = f.y * 3.4 * s, proud = f.proud
  c.save(); c.translate(dx, dy)
  ball(c, -gap - 5 * s, 9 * s, 4.4 * s, 2.8 * s, '#ff5c8a55'); ball(c, gap + 5 * s, 9 * s, 4.4 * s, 2.8 * s, '#ff5c8a55')
  for (const e of [-1, 1]) {
    const x = e * gap
    if (proud > 0.5 && e > 0) { line(c, 3.4 * s, INK, () => { c.moveTo(x - 5.5 * s, 2 * s); c.quadraticCurveTo(x, -7 * s, x + 5.5 * s, 2 * s) }); continue }
    if (!open && proud <= 0.5 || f.blink > 0.5) { line(c, 3.2 * s, INK, () => { c.moveTo(x - 5.4 * s, 0); c.quadraticCurveTo(x, 5 * s, x + 5.4 * s, 0) }); if (kind % 7 === 3) line(c, 2 * s, INK, () => { c.moveTo(x + e * 5 * s, 1 * s); c.lineTo(x + e * 8 * s, 4 * s) }); continue }
    const q = r * (1 + f.wide * 0.35), white = kind % 7 === 1 || kind % 7 === 4 || f.wide > 0.3
    if (white) { ball(c, x, 0, q + 2.6 * s, q + 2.6 * s, INK); ball(c, x, 0, q + 1.2 * s, q + 1.2 * s, '#fff'); ball(c, x + f.x * 2 * s, f.y * 2 * s, q * 0.62, q * 0.62, INK) }
    else ball(c, x, 0, q, q * [1.15, 1, 1.5, 1.1, 1, 1, 1.3][kind % 7], INK)
    ball(c, x - q * 0.3 + (white ? f.x * 2 * s : 0), -q * 0.36, q * 0.26, q * 0.26, '#fff')
    if (kind % 7 === 3) line(c, 2 * s, INK, () => { c.moveTo(x + e * 4 * s, -4 * s); c.lineTo(x + e * 8 * s, -8 * s) })
    if (kind % 7 === 5) { c.strokeStyle = INK; c.lineWidth = 1.8 * s; c.beginPath(); c.arc(x, 0, 8 * s, 0, TAU); c.stroke() }
  }
  if (proud > 0.5) { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-8 * s, 8 * s); c.lineTo(8 * s, 8 * s); c.quadraticCurveTo(6 * s, 18 * s, 0, 18 * s); c.quadraticCurveTo(-6 * s, 18 * s, -8 * s, 8 * s); c.fill(); ball(c, 0, 15.5 * s, 4 * s, 2 * s, '#ff6b8b') }
  else if (!open) ball(c, 0, 10 * s, (2.2 + f.breath * 0.9) * s, (2.8 + f.breath * 1.3) * s, INK)
  else if (f.wide > 0.3) ball(c, 0, 11 * s, 3 * s, 3.6 * s, INK)
  else if (kind % 3 === 0) line(c, 3 * s, INK, () => { c.moveTo(-5 * s, 8 * s); c.quadraticCurveTo(0, 14 * s, 5 * s, 8 * s) })
  else if (kind % 3 === 1) { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-5.5 * s, 8 * s); c.lineTo(5.5 * s, 8 * s); c.quadraticCurveTo(4 * s, 15 * s, 0, 15 * s); c.quadraticCurveTo(-4 * s, 15 * s, -5.5 * s, 8 * s); c.fill() }
  else line(c, 3 * s, INK, () => { c.moveTo(-6 * s, 9 * s); c.quadraticCurveTo(-3 * s, 14 * s, 0, 9 * s); c.quadraticCurveTo(3 * s, 14 * s, 6 * s, 9 * s) })
  c.restore()
}

/** A nightcap whose tail hangs to one side. `k` 0 to 1 is how far it is on. */
function nightcap(c: Ctx, y: number, w: number, k: number, col: string, side: number, sway: number) {
  if (k < 0.03) return
  c.save(); c.translate(0, y - (1 - k) * 26); c.scale(side * (0.5 + 0.5 * k), 0.4 + 0.6 * k); c.globalAlpha *= clamp(k * 2, 0, 1)
  c.fillStyle = col; c.beginPath(); c.moveTo(-w, 2); c.bezierCurveTo(-w * 0.9, -w * 0.9, w * 0.1, -w * 1.25, w * 0.75, -w * 0.74); c.bezierCurveTo(w * 1.35, -w * 0.3, w * 1.4, w * 0.3, w * (1.42 + sway * 0.1), w * 0.72); c.bezierCurveTo(w * 1.1, w * 0.3, w * 1.02, -w * 0.02, w, 2); c.closePath(); c.fill()
  line(c, 3, '#ffffff66', () => { c.moveTo(-w * 0.55, -w * 0.45); c.quadraticCurveTo(0, -w * 0.75, w * 0.5, -w * 0.5) })
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-w - 3, -3, w * 2 + 6, 9, 4.5); c.fill(); oval(c, w * (1.42 + sway * 0.1), w * 0.82, 6.4, 6.4); c.restore()
}

// ---------- lanterns ----------
const GLASS = ['#ffd257', '#ffc23a', '#ffdf86', '#ffb648', '#ffcf6b'], GLASS_SIDE = ['#d99a00', '#cf8600', '#d9a53c', '#cf7a1c', '#d08f1c']
function body(c: Ctx, k: number) {
  c.beginPath()
  if (k === 0) c.ellipse(0, 0, 34, 33, 0, 0, TAU)
  else if (k === 1) c.roundRect(-29, -34, 58, 68, 22)
  else if (k === 2) { for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU - Math.PI / 2, r = 33 + 5.5 * Math.cos(a * 5 + Math.PI / 2 * 5); c.lineTo(Math.cos(a) * r, Math.sin(a) * r + 1) } c.closePath() }
  else if (k === 3) { c.moveTo(0, -37); c.bezierCurveTo(10, -24, 34, -14, 34, 8); c.bezierCurveTo(34, 26, 18, 34, 0, 34); c.bezierCurveTo(-18, 34, -34, 26, -34, 8); c.bezierCurveTo(-34, -14, -10, -24, 0, -37); c.closePath() }
  else { c.moveTo(-17, -33); c.lineTo(17, -33); c.quadraticCurveTo(24, -12, 34, 18); c.quadraticCurveTo(34, 32, 18, 33); c.lineTo(-18, 33); c.quadraticCurveTo(-34, 32, -34, 18); c.quadraticCurveTo(-24, -12, -17, -33); c.closePath() }
}
function lantern(c: Ctx, id: number, f: Face, P: Night) {
  const k = [0, 3, 1, 2, 4, 1, 0, 4, 3, 2, 3, 0, 2, 4, 1][id % 15], up = clamp(f.up, -0.15, 1.2), g = id % 5, side = id % 2 ? 1 : -1, face1 = blend(P.sleep, GLASS[g], f.lit), dark = blend(P.sleepSide, GLASS_SIDE[g], f.lit)
  // It hangs from its thread by a hook, and its cord hangs from it.
  const all = f.part !== 'face', faces = f.part !== 'body'
  if (all) line(c, 2.4, dark, () => { c.moveTo(0, -46); c.lineTo(0, -34) })
  c.save(); c.translate(0, -40); c.rotate(f.tip + (1 - up) * 0.2 * side); c.translate(0, 40 + (1 - up) * 4)
  if (all) { const pull = 7 * f.cord; line(c, 2, dark, () => { c.moveTo(side * -13, 30); c.lineTo(side * -13, 41 + pull) }); ball(c, side * -13, 43 + pull, 4, 4, blend(P.sleepSide, '#fff1c4', f.lit)) }
  c.scale(1 + f.sq * 0.5 + f.breath * 0.012, (1 - f.sq * 0.6) * (0.9 + up * 0.1) + f.breath * 0.014)
  // Rays: short strokes, only when awake. They show the light with no colour at all.
  if (faces && f.lit > 0.05) { c.save(); c.globalAlpha *= f.lit; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, r = 41 + Math.sin(f.t * 3 + i * 2) * 1.2; line(c, 3, '#fff1b8', () => { c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a) * (r + 5 * f.lit), Math.sin(a) * (r + 5 * f.lit)) }) } c.restore() }
  if (all) {
  c.save(); c.translate(0, 5); c.fillStyle = dark; body(c, k); c.fill(); c.restore()
  c.fillStyle = face1; body(c, k); c.fill()
  c.save(); body(c, k); c.clip()
  if (f.lit > 0.02) { c.globalAlpha *= f.lit * 0.75; ball(c, 0, 6, 25, 24, '#fff0a8'); c.globalAlpha /= f.lit * 0.75 }
  if (k === 1) for (const y of [-24, -12, 24]) line(c, 1.8, dark, () => { c.moveTo(-30, y); c.quadraticCurveTo(0, y + 5, 30, y) })
  if (k === 4) line(c, 1.8, dark, () => { c.moveTo(-26, -17); c.quadraticCurveTo(0, -11, 26, -17) })
  c.restore()
  ball(c, 0, -35, 9, 3.6, dark)
  c.save(); c.translate(-15, -18); c.rotate(-0.6); ball(c, 0, 0, 7, 3.6, '#ffffff77'); c.restore()
  nightcap(c, -18, 25, 1 - clamp(up, 0, 1), P.cap[id % 5], side, f.breath)
  }
  if (faces) { c.save(); c.translate(0, 1 + (1 - clamp(up, 0, 1)) * 5); face(c, id, f, 1.02); c.restore() }
  c.restore()
}

// ---------- neighbours ----------
interface Pet { fur: string; dark: string; ears: 'cat' | 'bear' | 'bunny' | 'owl' | 'frog' | 'fox' | 'mouse' | 'chick' }
const PETS: readonly Pet[] = [
  { fur: '#ffb27a', dark: '#d97f45', ears: 'cat' }, { fur: '#c99a78', dark: '#96694a', ears: 'bear' }, { fur: '#fff1ea', dark: '#e0b8b8', ears: 'bunny' }, { fur: '#b99bdc', dark: '#8a68b4', ears: 'owl' }, { fur: '#9ed47c', dark: '#6aa24c', ears: 'frog' }, { fur: '#ff9466', dark: '#cf6238', ears: 'fox' }, { fur: '#c4cad8', dark: '#8f97ac', ears: 'mouse' }, { fur: '#ffe07a', dark: '#d9ae34', ears: 'chick' },
  { fur: '#8f95b4', dark: '#626888', ears: 'cat' }, { fur: '#fbe6cb', dark: '#d1ab7e', ears: 'bear' }, { fur: '#e8b6cf', dark: '#b97f9d', ears: 'bunny' }, { fur: '#8fc7c2', dark: '#5b9691', ears: 'mouse' },
]
function ears(c: Ctx, p: Pet) {
  c.fillStyle = p.dark
  for (const s of [-1, 1]) {
    if (p.ears === 'cat' || p.ears === 'fox') { const h = p.ears === 'fox' ? 46 : 40; c.fillStyle = p.fur; c.beginPath(); c.moveTo(s * 25, -10); c.lineTo(s * 23, -h); c.lineTo(s * 4, -23); c.fill(); c.fillStyle = p.dark; c.beginPath(); c.moveTo(s * 20, -16); c.lineTo(s * 20, -h + 9); c.lineTo(s * 10, -22); c.fill() }
    else if (p.ears === 'bear' || p.ears === 'mouse') { const r = p.ears === 'bear' ? 10 : 14; ball(c, s * 21, -22, r, r, p.fur); ball(c, s * 21, -22, r * 0.55, r * 0.55, p.dark) }
    else if (p.ears === 'bunny') { c.save(); c.translate(s * 11, -22); c.rotate(s * 0.16); ball(c, 0, -15, 7.4, 20, p.fur); ball(c, 0, -14, 3.6, 13, p.dark); c.restore() }
    else if (p.ears === 'owl') { c.beginPath(); c.moveTo(s * 26, -10); c.lineTo(s * 27, -36); c.lineTo(s * 8, -25); c.fill() }
    else if (p.ears === 'frog') { ball(c, s * 14, -24, 10, 10, p.fur) }
  }
  if (p.ears === 'chick') for (const a of [-0.5, 0, 0.5]) line(c, 5, p.fur, () => { c.moveTo(0, -22); c.lineTo(Math.sin(a) * 16, -38) })
}
function neighbour(c: Ctx, id: number, f: Face, P: Night) {
  const p = PETS[(id * 5 + (id >> 3)) % PETS.length], up = clamp(f.up, -0.1, 1.25), q = clamp(up, 0, 1), W = 37, wood = P.near
  const place = () => { c.translate(0, lerp(21, 9, up)); c.rotate(f.tip * 0.7 + (1 - q) * 0.16 * (id % 2 ? 1 : -1)); c.scale((1 + f.sq * 0.45) * 0.86, (1 - f.sq * 0.5 + f.breath * 0.015) * 0.86) }
  if (f.part !== 'face') {
  // The wall is thick, so the window is a hole with a side to it.
  c.fillStyle = wood; c.beginPath(); c.roundRect(-W - 6, -W - 6, W * 2 + 12, W * 2 + 14, 13); c.fill()
  c.save(); c.beginPath(); c.roundRect(-W, -W, W * 2, W * 2, 8); c.clip()
  c.fillStyle = blend(P.mid, '#ffcf6a', f.lit); c.fillRect(-W, -W, W * 2, W * 2)
  c.fillStyle = blend(P.near, '#e8a03c', f.lit); c.fillRect(-W, -W, 7, W * 2); c.fillRect(-W, -W, W * 2, 6)
  if (f.lit > 0.03) { c.globalAlpha *= f.lit; ball(c, 17, -20, 26, 24, '#fff3b8aa'); c.globalAlpha /= f.lit }
  // Whoever lives here: up at the window, or down on the pillow.
  if (q < 0.98) { c.save(); c.globalAlpha *= 1 - q; c.fillStyle = blend(P.pale, '#ffffff', 0.4); c.beginPath(); c.roundRect(-30, 20, 60, 22, 10); c.fill(); c.restore() }
  c.save(); place()
  const shade = 1 - f.lit
  ball(c, 0, 40, 30, 26, p.dark); ears(c, p); ball(c, 0, 2, 31, 27, p.dark); ball(c, 0, 0, 31, 26.4, p.fur)
  if (p.ears === 'fox' || p.ears === 'owl') { ball(c, 0, 9, 18, 14, '#fff6ea') }
  if (p.ears === 'chick' || p.ears === 'owl') { c.fillStyle = '#ff9d3c'; c.beginPath(); c.moveTo(-4, 3); c.lineTo(4, 3); c.lineTo(0, 9); c.fill() }
  if (q > 0.05) for (const s of [-1, 1]) ball(c, s * 22, 34 - q * 6, 7, 6, p.fur)
  nightcap(c, -15, 22, 1 - q, P.cap[id % 5], id % 2 ? 1 : -1, f.breath)
  c.restore()
  // Its own shadow side once the lamp is off.
  if (shade > 0.02) { c.globalAlpha *= shade * 0.2; c.fillStyle = P.mid; c.fillRect(-W, -W, W * 2, W * 2); c.globalAlpha /= shade * 0.2 }
  // The blind: pulled down over the top when they sleep.
  const down = lerp(33, 5, up)
  c.fillStyle = blend(P.pale, P.cap[(id + 2) % 5], 0.45); c.fillRect(-W, -W, W * 2, down); for (let y = 7; y < down - 3; y += 7) { c.fillStyle = '#00000014'; c.fillRect(-W, -W + y, W * 2, 2) }
  c.fillStyle = blend(P.near, '#8a5a34', 0.4); c.fillRect(-W, -W + down - 3, W * 2, 4)
  c.restore()
  // Sill and cord.
  c.fillStyle = P.near; c.beginPath(); c.roundRect(-W - 10, W - 1, W * 2 + 20, 11, 5); c.fill(); c.fillStyle = blend(P.wall, '#ffe2a8', f.lit); c.beginPath(); c.roundRect(-W - 10, W - 3, W * 2 + 20, 8, 4); c.fill()
  const y = -W + down + 6 + f.cord * 9; line(c, 2, '#fff8e6', () => { c.moveTo(27, -W + down); c.lineTo(27, y) }); ball(c, 27, y + 3, 3.8, 3.8, '#fff8e6')
  }
  if (f.part !== 'body') { c.save(); place(); c.translate(0, -2); face(c, id * 3 + 1, f, 0.98); c.restore() }
}

// ---------- lilies ----------
const PETAL = ['#ffe6f0', '#ffd6a0', '#fff6d8', '#ffc9d8', '#e9dcff'], EDGE = ['#e89ab8', '#e0a050', '#dcc070', '#e08aa0', '#b39ad8']
const petal = (c: Ctx, len: number, w: number, col: string, edge: string) => { c.fillStyle = col; c.strokeStyle = edge; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w, -len * 0.35, w * 0.8, -len * 0.8, 0, -len); c.bezierCurveTo(-w * 0.8, -len * 0.8, -w, -len * 0.35, 0, 0); c.fill(); c.stroke() }
function lily(c: Ctx, id: number, f: Face, P: Night) {
  const up = clamp(f.up, 0, 1.2), q = clamp(up, 0, 1), g = id % 5, a0 = (id * 1.7) % TAU, col = blend(P.sleep, PETAL[g], f.lit), edge = blend(P.sleepSide, EDGE[g], f.lit)
  if (f.part !== 'face') {
  // Its leaf, which dips when it is tapped.
  c.save(); c.rotate(a0 + f.tip * 0.4); c.scale(1 - f.cord * 0.07, 1 - f.cord * 0.07)
  for (const [dy, col] of [[4, blend(P.leafDark, P.near, 0.35)], [0, blend(P.leaf, '#7fc75f', f.lit * 0.8)]] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(0, dy); c.arc(0, dy, 45, 0.22, TAU - 0.22); c.closePath(); c.fill() }
  for (let i = 1; i < 8; i++) line(c, 1.6, blend(P.leafDark, '#4f9a4a', f.lit * 0.6), () => { const a = 0.22 + (i / 8) * (TAU - 0.44); c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); c.lineTo(Math.cos(a) * 40, Math.sin(a) * 40) })
  c.restore()
  }
  c.save(); c.scale(1 + f.sq * 0.4 + f.breath * 0.012, 1 - f.sq * 0.4 + f.breath * 0.012); c.rotate(f.tip)
  if (q > 0.04 && f.part !== 'face') {
    for (const [n, len, w, off] of [[10, 43, 12, 0], [8, 34, 12, 0.35]]) for (let i = 0; i < n; i++) { c.save(); c.rotate(a0 + off + (i / n) * TAU); petal(c, len * lerp(0.42, 1, up) * (1 + Math.sin(f.t * 1.4 + i) * 0.012), w * lerp(0.8, 1, q), n === 10 ? col : blend(P.sleep, '#ffffff', f.lit * 0.75), edge); c.restore() }
    c.save(); c.globalAlpha *= clamp(q * 1.6 - 0.3, 0, 1); ball(c, 0, 1.6, 22, 21, blend(P.sleepSide, '#d99a00', f.lit)); ball(c, 0, 0, 22, 20.6, blend(P.sleep, '#ffd257', f.lit)); for (let i = 0; i < 14; i++) ball(c, Math.cos(i * 0.449) * 21, Math.sin(i * 0.449) * 20, 2.4, 2.4, blend(P.sleepSide, '#ffb020', f.lit)); c.restore()
  }
  const shut = clamp(1.25 - q * 1.7, 0, 1)
  if (shut > 0.02 && f.part !== 'face') {
    // Shut: a bud, its petals folded over its head.
    c.save(); c.globalAlpha *= shut; const s = 1 + q * 0.3; c.scale(s, s)
    for (const [r, len, w, k] of [[-0.62, 42, 17, 0.32], [0.62, 42, 17, 0.32], [0, 47, 19, 0.12]]) { c.save(); c.translate(0, 21); c.rotate(r); petal(c, len, w * 1.25, blend(P.sleep, P.sleepSide, k), P.sleepSide); c.restore() }
    c.fillStyle = blend(P.sleep, '#ffffff', 0.12); c.strokeStyle = P.sleepSide; c.lineWidth = 2; c.beginPath(); c.moveTo(-26, 3); c.quadraticCurveTo(0, -11, 26, 3); c.quadraticCurveTo(24, 27, 0, 28); c.quadraticCurveTo(-24, 27, -26, 3); c.fill(); c.stroke()
    c.restore()
  }
  if (f.part !== 'body') { c.save(); c.translate(0, lerp(9, -3, q)); face(c, id * 3 + 2, f, 0.95); c.restore() }
  c.restore()
}

export const CAST: Record<Look, (c: Ctx, id: number, f: Face, P: Night) => void> = { lanterns: lantern, windows: neighbour, pond: lily }
