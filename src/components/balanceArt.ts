import { ball, drawPi, line, type Ctx, type Mood } from './chaserArt'
import type { Side } from '../lib/balance'

/**
 * How Balance is drawn: the coins, each with its own face and hat, and Pi in a
 * tent with a tray in each hand. The scene is 360 × 340 units with (0, 0) at
 * the top left, seen through a small camera: whatever stands level with the
 * trays keeps still when the eye leans, and the rest slides by its depth.
 * Nothing here knows the rules or which coin could be the fake;
 * balanceShow.ts decides who wears which face and when.
 */
export const W = 360, H = 340, GROUND = 206, MID = W / 2
const TAU = Math.PI * 2

// ---------- the camera ----------

/** Where the eye is. Straight on, it looks down a little from the top of the picture. */
export interface Eye3 { x: number; y: number }
export const EYE: Eye3 = { x: MID, y: -10 }
/** How far the eye is from the trays, and the floor right under them. */
const DEPTH = 560, FLOOR = 214
/** Where a point `z` behind the trays (or in front, below 0) is seen, and how big. */
const see = (e: Eye3, x: number, y: number, z: number) => { const s = DEPTH / (DEPTH + z); return { x: e.x + (x - e.x) * s, y: e.y + (y - e.y) * s, s } }
/** How much nearer than the trays the floor is, where it is seen at height `y`. */
export const nearAt = (y: number) => (y - EYE.y) / (FLOOR - EYE.y) - 1

// ---------- the coins ----------

/** Every face is about something the player can see. Nobody here knows who Pi might pick. */
export type Face = 'wait' | 'held' | 'whee' | 'oof' | 'phew' | 'home' | 'proud' | 'sneak' | 'caught' | 'me' | 'gasp' | 'cheer'
export interface CoinPose {
  id: number; label: string; silver: boolean; face: Face; lx: number; ly: number; shut: boolean; t: number
  /** Arms: 0 down, 1 up. */
  up: number; ring?: string; mark?: string; pale: boolean
  /** Turned about its upright axis, in radians, and what the back shows. */
  spin: number; trick: 'lead' | 'hollow' | null
  /** Its numbered side, painted ahead. */
  disc?: HTMLCanvasElement
  /** Head over heels, in radians. */
  flip: number
  step: number
}
const GOLD = { rim: '#c98a0c', dark: '#8f5e05', low: '#f0b52e', face: '#ffd75e', in: '#fff0b8', ink: '#5c3d00', limb: '#a86f06' }
const SILVER = { rim: '#8d97aa', dark: '#5f697c', low: '#b9c1d0', face: '#d9dee8', in: '#f2f5fa', ink: '#3a4150', limb: '#6f7a90' }
const LEAD = { rim: '#4a4d57', dark: '#2f3139', low: '#686c79', face: '#7d818e', in: '#8f94a2', ink: '#2b2d35', limb: '#4a4d57' }
/** How big a coin is, and how thick. */
const R = 16.5, THICK = 8

function hat(c: Ctx, k: number) {
  const y = -38
  switch (k % 7) {
    case 0: line(c, 2, '#3f9c4b', () => { c.moveTo(0, y + 1); c.lineTo(0, y - 6) }); ball(c, -3.4, y - 7, 3.8, 2.2, '#6fcf6a'); ball(c, 3.4, y - 8, 3.8, 2.2, '#8be07f'); break
    case 1: ball(c, -4, y, 4, 3, '#ff8fb8'); ball(c, 4, y, 4, 3, '#ff8fb8'); ball(c, 0, y, 2, 2, '#d65a8a'); break
    case 2: c.fillStyle = '#6fd3ff'; c.beginPath(); c.moveTo(-6, y + 1); c.lineTo(0, y - 13); c.lineTo(6, y + 1); c.fill(); ball(c, 0, y - 13, 2.4, 2.4, '#fff'); break
    case 3: for (const d of [-1, 0, 1]) line(c, 2.2, '#8a4b16', () => { c.moveTo(d * 2, y + 1); c.quadraticCurveTo(d * 3, y - 5, d * 6, y - 6 - (d ? 0 : 3)) }); break
    case 4: ball(c, 0, y, 9, 2.4, '#7b61ff'); c.fillStyle = '#7b61ff'; c.beginPath(); c.roundRect(-5, y - 9, 10, 9, 3); c.fill(); c.fillStyle = '#ffc83d'; c.fillRect(-5, y - 3.5, 10, 2); break
    case 5: line(c, 1.8, '#8a4b16', () => { c.moveTo(0, y + 1); c.quadraticCurveTo(-3, y - 6, 2, y - 9) }); ball(c, 2, y - 10, 3, 3, '#ff6b6b'); break
    default: c.fillStyle = '#ff8b4d'; c.beginPath(); c.arc(0, y + 2, 7, Math.PI, 0); c.fill(); c.beginPath(); c.roundRect(2, y, 10, 2.6, 1.3); c.fill()
  }
}

/** How wide a side of a coin is when it is painted ahead. */
export const DISC = 2 * R + 2
/** One side of a coin about (0, 0): a raised rim that catches the light from the top left, a dished face in shade under it, and the number stamped in. */
function drawDisc(c: Ctx, S: typeof GOLD, label: string, pale: boolean) {
  ball(c, 0, 0, R, R, S.rim); ball(c, -0.5, -0.7, R - 0.9, R - 0.9, S.in); ball(c, 0.2, 0.2, R - 1.6, R - 1.6, S.face)
  ball(c, 0, 0, R - 3.4, R - 3.4, S.rim); ball(c, 0.5, 0.7, R - 4, R - 4, S.in); ball(c, 0.1, 0.2, R - 4.2, R - 4.2, S.low); ball(c, 0.9, 1.3, R - 5.2, R - 5.2, S.face)
  c.fillStyle = S.in; c.beginPath(); c.ellipse(-8.6, -8.8, 4.2, 1.5, -0.78, 0, TAU); c.fill()
  if (pale) { c.globalAlpha = 0.45; ball(c, 0, 0, R, R, '#fff'); c.globalAlpha = 1 }
  if (!label) return
  c.font = `700 ${label.length > 1 ? 15 : 17}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = S.in; c.fillText(label, 0.7, 1.5); c.fillStyle = S.ink; c.fillText(label, 0, 0.6)
}
/** The side with the number, for painting once and copying (about the middle of a `DISC` square). */
export const drawFace = (c: Ctx, label: string, silver: boolean, pale: boolean) => drawDisc(c, silver ? SILVER : GOLD, label, pale)

/** A thick coin standing with its feet at (0, 0), about 45 units tall: the number on its belly, its eyes on top like a frog's. It can turn (`spin`) and tumble (`flip`), and shows its edge as it does. */
export function drawCoin(c: Ctx, p: CoinPose) {
  const tip = Math.cos(p.flip), cos = Math.cos(p.spin), back = cos * tip < 0, S = p.silver ? SILVER : back && p.trick ? LEAD : GOLD
  const cy = -4 - R, { face: f, t } = p
  c.save()
  c.translate(0, cy); c.scale(1, Math.abs(tip) < 0.2 ? 0.2 * (tip < 0 ? -1 : 1) : tip); c.translate(0, -cy)
  // Legs and arms hang behind the body.
  const sit = f === 'home'
  for (const d of [-1, 1]) {
    const lift = Math.max(0, Math.sin(p.step * 9) * d) * (p.step ? 4 : 0)
    if (sit) line(c, 3.4, S.limb, () => { c.moveTo(d * 6, -5); c.lineTo(d * 9, -1) })
    else line(c, 3.4, S.limb, () => { c.moveTo(d * 6, -7); c.lineTo(d * 6.5, -1.5 - lift) })
    ball(c, d * (sit ? 10 : 7.5), -1.2 - lift, 3.8, 2.2, S.limb)
    const up = f === 'me' ? (d > 0 ? 1 : 0) : p.up, hx = d * (R + 6 - up), hy = cy + 7 - up * 25 + Math.sin(t * 15 + d) * up * 2
    line(c, 3.2, S.limb, () => { c.moveTo(d * (R - 2), cy + 2); c.quadraticCurveTo(d * (R + 7), cy + 5 - up * 9, hx, hy) })
    ball(c, hx, hy, 2.6, 2.6, S.limb)
  }
  c.restore(); c.save(); c.translate(0, cy)
  // The far side, the edge between the two sides, and then the side that faces us.
  const wide = Math.max(0.06, Math.abs(cos)), tall = Math.max(0.06, Math.abs(tip)), side = back ? -1 : 1
  const ox = side * Math.sin(p.spin) * THICK / 2, oy = p.flip ? side * Math.sin(p.flip) * THICK / 2 : 1.4, len = Math.hypot(ox, oy) || 1, ax = ox / len, ay = oy / len
  const reach = 1 / Math.hypot(ay / wide, ax / tall), ex = -ay * R * reach, ey0 = ax * R * reach
  if (p.ring) ball(c, 0, 0, R * wide + 5, R * tall + 5, p.ring)
  ball(c, -ox, -oy, R * wide, R * tall, S.dark)
  c.fillStyle = S.rim; c.beginPath(); c.moveTo(-ox + ex, -oy + ey0); c.lineTo(ox + ex, oy + ey0); c.lineTo(ox - ex, oy - ey0); c.lineTo(-ox - ex, -oy - ey0); c.fill()
  if (len > 2) {
    // The milled edge.
    c.strokeStyle = S.dark; c.globalAlpha = 0.55; c.lineWidth = 0.9; c.beginPath()
    const turn = Math.atan2(-ay / tall, -ax / wide)
    for (let i = -4; i <= 4; i++) { const q = turn + i * 0.33, x = Math.cos(q) * R * wide, y = Math.sin(q) * R * tall; c.moveTo(x - ox, y - oy); c.lineTo(x + ox, y + oy) }
    c.stroke(); c.globalAlpha = 1
  }
  c.translate(ox, oy); c.scale(wide, tall * (tip < 0 ? -1 : 1)); c.translate(0, -cy)
  const disc = !back && p.disc
  if (disc) c.drawImage(disc, -DISC / 2, cy - DISC / 2, DISC, DISC); else { c.translate(0, cy); drawDisc(c, S, back ? '' : p.label, p.pale && !back); c.translate(0, -cy) }

  if (back) {
    if (p.trick === 'hollow') { ball(c, 0, cy, R - 4, R - 4, '#2e2233'); ball(c, 1.5, cy + 2, R - 6.5, R - 6.5, '#463550') }
    else if (!p.trick) { for (const d of [-1, 1]) ball(c, d * 7, cy - R, 6, 6, S.rim); c.fillStyle = S.rim; c.font = '700 17px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('π', 0, cy + 1) }
    else { c.fillStyle = S.ink; c.font = '700 9px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LEAD', 0, cy + 1) }
    c.restore(); return
  }
  if (!p.silver) hat(c, p.id)
  const dx = 6.6 + (p.id % 3) * 0.7, er = 5.2 + ((p.id * 5) % 4) * 0.45, ey = cy - R + 0.5
  for (const d of [-1, 1]) {
    ball(c, d * dx, ey, er + 1.6, er + 1.6, S.rim); ball(c, d * dx, ey - 0.4, er + 1, er + 1, S.low); ball(c, d * dx - 0.5, ey - 0.9, er + 0.4, er + 0.4, S.face)
    const closed = p.shut || f === 'home' || f === 'phew' || f === 'oof' || f === 'proud'
    if (closed) {
      line(c, 1.9, S.ink, () => {
        if (f === 'oof') { c.moveTo(d * (dx + 2.6), ey - 2.6); c.lineTo(d * (dx - 1.6), ey); c.lineTo(d * (dx + 2.6), ey + 2.6) }
        else { const b = f === 'proud' ? -3 : 2.6; c.moveTo(d * dx - 3.2, ey - b * 0.2); c.quadraticCurveTo(d * dx, ey + b, d * dx + 3.2, ey - b * 0.2) }
      })
    } else {
      const tiny = f === 'held' || f === 'whee' || f === 'gasp' || f === 'caught'
      ball(c, d * dx, ey, er, er, '#fff'); ball(c, d * dx + p.lx * 2, ey + p.ly * 2, tiny ? 1.9 : 2.9, tiny ? 1.9 : 2.9, '#2a1f3c')
      ball(c, d * dx + p.lx * 2 - 1, ey + p.ly * 2 - 1.1, 0.9, 0.9, '#fff')
      if (f === 'sneak') { c.save(); c.beginPath(); c.ellipse(d * dx, ey, er + 0.3, er + 0.3, 0, 0, TAU); c.clip(); c.fillStyle = S.face; c.fillRect(d * dx - 8, ey - 8, 16, 7.4); c.restore() }
    }
  }
  // The mouth, under the number.
  const my = cy + 11.2
  if (f === 'held') { ball(c, -8.5, my - 1, 4.6, 4, '#ffb45c'); ball(c, 8.5, my - 1, 4.6, 4, '#ffb45c'); line(c, 1.8, S.ink, () => { c.moveTo(-1.6, my); c.lineTo(1.6, my) }) }
  else if (f === 'whee' || f === 'cheer' || f === 'me') { c.fillStyle = '#7a1f3a'; c.beginPath(); c.arc(0, my - 1.4, 3.6, 0, Math.PI); c.fill() }
  else if (f === 'phew' || f === 'gasp' || f === 'caught') ball(c, 0, my, 2, f === 'phew' ? 1.7 : 2.6, '#7a1f3a')
  else if (f === 'oof') line(c, 1.7, S.ink, () => { c.moveTo(-3, my); c.quadraticCurveTo(-1.5, my - 2, 0, my); c.quadraticCurveTo(1.5, my + 2, 3, my) })
  else line(c, 1.7, S.ink, () => { c.moveTo(-3, my - 0.8); c.quadraticCurveTo(0, my + 2, 3, my - 0.8) })
  if (p.mark) { ball(c, 13, -7, 7.4, 7.4, '#fff'); ball(c, 13, -7, 6.2, 6.2, '#d6702e'); line(c, 2, '#fff', () => { const u = p.mark === '↑' ? 1 : -1; c.moveTo(13, -7 + 3 * u); c.lineTo(13, -7 - 3 * u); c.moveTo(10.5, -7 - 0.4 * u); c.lineTo(13, -7 - 3 * u); c.lineTo(15.5, -7 - 0.4 * u) }) }
  c.restore()
}

// ---------- Pi, the trays and the tent ----------

export interface PiPose { mood: Mood; lx: number; ly: number; shut: boolean; t: number; up: number; hop: number; shake: number }
const grad = (c: Ctx, y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g }
/** How many coins ride, on the tray's front edge. */
const count = (c: Ctx, n: number, x: number, y: number) => { if (!n) return; c.fillStyle = '#fff6e4'; c.beginPath(); c.roundRect(x - 11, y - 8, 22, 16, 8); c.fill(); c.fillStyle = '#7a3c12'; c.font = '700 13px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${n}`, x, y + 0.8) }

/** How far out a tray is, how high when level, and how far it drops. */
export const ARM_X = 113
const ARM_Y = 150, ARM_D = 42
const tray = (side: Side, a: number) => ({ x: MID + (side === 'L' ? -1 : 1) * ARM_X, y: ARM_Y + (side === 'L' ? 1 : -1) * a * ARM_D, rot: -a * 0.07 })
/** Coins sit this far apart on a tray, and a cleared one this high on its tub. */
export const PITCH = 32.5, TUB = 9
/** Where a seat's feet are and how it leans: `u` from the middle, `v` up, and `a` is 1 with the left tray right down. */
export function seatAt(side: Side, u: number, v: number, a: number) {
  const t = tray(side, a), x = (side === 'L' ? -1 : 1) * (u - ARM_X)
  return { x: t.x + x * Math.cos(t.rot) + v * Math.sin(t.rot), y: t.y + 1 + x * Math.sin(t.rot) - v * Math.cos(t.rot), rot: t.rot }
}
/** How far back the tent's wall is, and how much of its lean the wall keeps. */
const WALL = 210
export const WALL_SLIDE = 1 - DEPTH / (DEPTH + WALL)
/** The tent's wall and floor. They only ever slide, so they are painted once, with room to spare on every side. */
export function drawTent(c: Ctx, dark: boolean, room: number) {
  const edge = see(EYE, 0, FLOOR, WALL).y, l = -room, w = W + 2 * room
  const [a, b, fold] = dark ? ['#7a3148', '#5f2439', '#3f1428'] : ['#ffd9c2', '#fff5e4', '#e9a98c']
  c.fillStyle = b; c.fillRect(l, l, w, H + 2 * room)
  for (let i = 0; i < 40; i++) {
    const x0 = MID + (i - 20) * 42, x1 = x0 + 42
    if (i % 2 === 0) { c.fillStyle = a; c.beginPath(); c.moveTo(MID, -90); c.lineTo(x0, edge); c.lineTo(x1, edge); c.fill() }
    // Cloth hangs in folds: each stripe falls into shade along one side.
    c.globalAlpha = 0.16; c.fillStyle = fold; c.beginPath(); c.moveTo(MID, -90); c.lineTo(x1 - 13, edge); c.lineTo(x1, edge); c.fill(); c.globalAlpha = 1
  }
  // The wall goes round: darker toward the sides and up in the roof.
  const g = c.createRadialGradient(MID, 130, 60, MID, 130, 250); g.addColorStop(0, dark ? '#2a0d1c00' : '#c0603a00'); g.addColorStop(1, dark ? '#2a0d1ccc' : '#c0603a66'); c.fillStyle = g; c.fillRect(l, l, w, edge + room)
  c.fillStyle = dark ? grad(c, edge, H, '#6d4526', '#a26c3b') : grad(c, edge, H, '#dda45c', '#f7d596'); c.fillRect(l, edge, w, H + room - edge)
  c.fillStyle = grad(c, edge, edge + 14, '#00000038', '#00000000'); c.fillRect(l, edge, w, 14)
}
const quad = (c: Ctx, col: string, ...p: { x: number; y: number }[]) => { c.fillStyle = col; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.fill() }
const FLAGS = ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493']
/** A string of flags hung `z` deep, its lowest point at `y`. */
function flags(c: Ctx, e: Eye3, z: number, y: number, n: number, big: number, t: number, dim: number) {
  const at = (i: number) => { const u = (i / n) * 2 - 1; return see(e, MID + u * 250, y - u * u * 26, z) }
  for (let i = 0; i < n; i++) {
    const p = at(i + 0.08), q = at(i + 0.92), sway = Math.sin(t * 1.6 + i) * 2, tip = { x: (p.x + q.x) / 2 + sway, y: (p.y + q.y) / 2 + big * p.s }
    quad(c, FLAGS[i % 4], p, q, tip); c.globalAlpha = 0.2 + dim; quad(c, '#5a1730', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, q, tip); c.globalAlpha = 1
  }
  line(c, 1.6, '#fff6e4', () => { for (let i = 0; i <= n; i++) { const p = at(i); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y) } })
}
const RING = 17
/** What stands in the tent, each thing at its own depth: poles, flags, the ring's padded wall and the light on the floor. */
export function drawRing(c: Ctx, e: Eye3, dark: boolean, t: number) {
  flags(c, e, 190, 52, 13, 20, t, 0.12)
  for (const d of [-1, 1]) {
    const lo = see(e, MID + d * 176, FLOOR, 175), hi = see(e, MID + d * 176, -120, 175), w = 11 * lo.s
    ball(c, lo.x, lo.y, w * 1.1, w * 0.4, '#00000030')
    for (const [k, col, x] of [[1, '#b8324a', 0], [0.66, '#ff6f86', -0.12], [0.2, '#ffc0ca', -0.26]] as const) { c.lineCap = 'butt'; c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(lo.x + x * w, lo.y); c.lineTo(hi.x + x * w, hi.y); c.stroke() }
  }
  // The padded wall, furthest first. It comes round past the sides of the picture.
  const at = (i: number, r: number, up: number) => { const a = (i / RING) * Math.PI; return see(e, MID - Math.cos(a) * 214 * r, FLOOR - up, Math.sin(a) * 150 * r) }
  for (const i of Array.from({ length: RING }, (_, k) => k).sort((p, q) => Math.abs(q - 8) * -1 + Math.abs(p - 8))) {
    const red = i % 2 === 0, p = at(i + 0.04, 1, 0), q = at(i + 0.96, 1, 0), P = at(i + 0.04, 1, 17), Q = at(i + 0.96, 1, 17), pb = at(i + 0.04, 1.09, 17), qb = at(i + 0.96, 1.09, 17)
    quad(c, red ? (dark ? '#a83550' : '#ee5f78') : (dark ? '#c9a27e' : '#ffe9cf'), p, q, Q, P)
    quad(c, red ? (dark ? '#d65a70' : '#ff96a4') : (dark ? '#e6c7a4' : '#fffaf0'), P, Q, qb, pb)
  }
  const pool = see(e, MID, FLOOR, -20)
  c.globalAlpha = dark ? 0.2 : 0.4; ball(c, pool.x, pool.y, 168, 46, '#fff2c4'); ball(c, pool.x, pool.y, 126, 33, '#fff2c4'); c.globalAlpha = 1
  // Two spotlights cross on Pi.
  for (const d of [-1, 1]) { const top = see(e, MID + d * 150, -60, 60); c.globalAlpha = dark ? 0.1 : 0.2; quad(c, '#fff6cf', { x: top.x - 8, y: top.y }, { x: top.x + 8, y: top.y }, { x: pool.x + 74, y: pool.y + 4 }, { x: pool.x - 74, y: pool.y + 4 }); c.globalAlpha = 1 }
}
/** Flags right by the eye, over everything but the words. */
export const drawFront = (c: Ctx, e: Eye3, t: number) => flags(c, e, -90, 1, 9, 17, t, 0)

/** How far a dish's rim is seen open, looking down into it from the eye. */
const open = (y: number, e: Eye3) => (DISH * (y - e.y)) / DEPTH
const DISH = 66
/** A tube: a dark under side, the colour, and a light along the top. */
function tube(c: Ctx, go: (dy: number) => void) { line(c, 14, '#c9417a', () => go(2)); line(c, 11.5, '#ff8fb8', () => go(0)); line(c, 3, '#ffc6dc', () => go(-3)) }
/** Pi with its arms out, leaning toward the tray that is down, and the two dishes it holds. The coins go in next, then `drawLips`. */
export function drawScales(c: Ctx, a: number, pi: PiPose, e: Eye3) {
  ball(c, MID, 214, 58, 11, '#00000030')
  // A dish's shadow on the floor closes in as it comes down: that is how high it is.
  for (const s of ['L', 'R'] as const) { const t = tray(s, a), up = (FLOOR - t.y) / 106; c.globalAlpha = 0.34 - 0.24 * up; ball(c, t.x, FLOOR + 6, DISH * (0.92 + up * 0.2), 17 + up * 3, '#3a1400'); c.globalAlpha = 1 }
  c.save(); c.translate(MID + pi.shake, 214 - pi.hop); c.rotate(-a * 0.09); c.scale(1.36, 1.36); drawPi(c, { mood: pi.mood, look: { x: pi.lx, y: pi.ly, shut: pi.shut }, t: pi.t, up: pi.up || 0.3 })
  ball(c, -17, -74, 7, 3.6, '#ffffff66'); c.restore()
  for (const s of ['L', 'R'] as const) {
    const d = s === 'L' ? -1 : 1, t = tray(s, a), sx = MID + pi.shake + d * 40, sy = 156 - pi.hop - d * a * 4, ry = open(t.y, e)
    tube(c, dy => { c.moveTo(sx, sy + dy); c.quadraticCurveTo(MID + d * 70, Math.max(sy, t.y) + 34 + dy, t.x, t.y + 24 + dy) })
    c.save(); c.translate(t.x, t.y); c.rotate(t.rot)
    ball(c, 0, 25, 13, 7, '#e8628f'); ball(c, 0, 23, 12, 6, '#ffa3c6')
    // The bowl: a rounded side down to a smaller foot, a band of light on it, then the hollow inside.
    const bowl = (k: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(-DISH * k, 0); c.bezierCurveTo(-DISH * k, ry + 9, -34 * k, ry + 13, 0, ry + 13); c.bezierCurveTo(34 * k, ry + 13, DISH * k, ry + 9, DISH * k, 0); c.fill() }
    bowl(1, '#2f6f96'); c.save(); c.translate(-7, -2.5); bowl(0.88, '#4596c0'); c.restore()
    ball(c, 0, 0, DISH, ry, '#b9ecff'); ball(c, 0, 0.8, DISH - 3.5, ry - 2, '#3a86b0'); ball(c, 0, 3, DISH - 6, ry - 4, '#6cc6ee'); ball(c, -10, 4, DISH - 26, ry - 9, '#9adcf8')
    c.restore()
  }
}
/** A dish's near rim, in front of the feet in it, with how many ride. */
export function drawLips(c: Ctx, a: number, n: Record<Side, number>, e: Eye3) {
  for (const s of ['L', 'R'] as const) {
    const t = tray(s, a), ry = open(t.y, e), rim = (dy: number) => () => c.ellipse(0, dy, DISH - 1.5, ry - 1, 0, 0.06, Math.PI - 0.06)
    c.save(); c.translate(t.x, t.y); c.rotate(t.rot); line(c, 5, '#3f8fb8', rim(1.5)); line(c, 3.6, '#7fd8ff', rim(0)); line(c, 1.4, '#e6f9ff', rim(-0.8)); count(c, n[s], 0, ry + 5); c.restore()
  }
}
/** The tub a cleared coin sits on: round, with a striped side and a soft top. */
export function drawTub(c: Ctx) {
  ball(c, 0, 2, 19, 6, '#00000026')
  c.fillStyle = '#d94a64'; c.beginPath(); c.moveTo(-15, 0); c.lineTo(-12.5, -9); c.lineTo(12.5, -9); c.lineTo(15, 0); c.bezierCurveTo(11, 6.4, -11, 6.4, -15, 0); c.fill()
  for (const [x0, x1, y0, y1] of [[-11, -5, 3, -5.6], [0, 6, 4.8, -4.8]] as const) quad(c, '#ff8c9d', { x: x0 * 0.85, y: y1 }, { x: x1 * 0.85, y: y1 }, { x: x1, y: y0 }, { x: x0, y: y0 })
  ball(c, 0, -9, 12.5, 4.6, '#e9a820'); ball(c, 0, -9.8, 11.6, 3.9, '#ffd75e')
}
