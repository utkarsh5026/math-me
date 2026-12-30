import { ball, drawPi, line, type Ctx, type Mood, type Pose } from '../components/chaserArt'
import type { Side } from '../lib/balance'

/**
 * Lab only: how three looks for Balance are drawn. The scene is 360 × 340 units
 * with (0, 0) at the top left. A look says where a seat is for a given lean and
 * paints what stands round the coins; balance-show.ts decides everything else.
 */
export const W = 360, H = 340, GROUND = 206, MID = W / 2
const TAU = Math.PI * 2

// ---------- the coins ----------

/** Every face is about something the player can see. Nobody here knows who Pi might pick. */
export type Face = 'wait' | 'held' | 'whee' | 'oof' | 'phew' | 'home' | 'proud' | 'sneak' | 'caught' | 'me' | 'gasp' | 'cheer'
export interface CoinPose {
  id: number; label: string; silver: boolean; face: Face; lx: number; ly: number; shut: boolean; t: number
  /** Arms: 0 down, 1 up. */
  up: number; ring?: string; mark?: string; pale: boolean
  /** Turned about its upright axis, in radians, and what the back shows. */
  spin: number; trick: 'lead' | 'hollow' | null
  step: number
}
const GOLD = { rim: '#c98a0c', face: '#ffd75e', in: '#ffe58f', ink: '#5c3d00', limb: '#a86f06' }
const SILVER = { rim: '#8d97aa', face: '#d9dee8', in: '#f2f5fa', ink: '#3a4150', limb: '#6f7a90' }
const LEAD = { rim: '#4a4d57', face: '#7d818e', in: '#8f94a2', ink: '#2b2d35', limb: '#4a4d57' }
const R = 16.5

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

/** A coin standing with its feet at (0, 0), about 45 units tall: the number on its belly, its eyes on top like a frog's. */
export function drawCoin(c: Ctx, p: CoinPose) {
  const cos = Math.cos(p.spin), back = cos < 0, S = p.silver ? SILVER : back && p.trick ? LEAD : GOLD
  const cy = -4 - R, { face: f, t } = p
  c.save()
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
  c.translate(0, cy); c.scale(Math.max(0.12, Math.abs(cos)), 1); c.translate(0, -cy)
  if (p.ring) { c.strokeStyle = p.ring; c.lineWidth = 7; c.beginPath(); c.ellipse(0, cy, R + 1, R + 1, 0, 0, TAU); c.stroke() }
  // Thickness first, then the face.
  ball(c, 0, cy + 2.6, R, R, S.rim); ball(c, 0, cy, R, R, S.face)
  c.strokeStyle = S.rim; c.globalAlpha = 0.45; c.lineWidth = 1.4; c.beginPath(); c.arc(0, cy, R - 3, 0, TAU); c.stroke(); c.globalAlpha = 1
  c.fillStyle = S.in; c.beginPath(); c.ellipse(-7, cy - 8, 4.4, 2.6, -0.7, 0, TAU); c.fill()

  if (back) {
    if (p.trick === 'hollow') { ball(c, 0, cy, R - 4, R - 4, '#2e2233'); ball(c, 1.5, cy + 2, R - 6.5, R - 6.5, '#463550') }
    else { c.fillStyle = S.ink; c.font = '700 9px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LEAD', 0, cy + 1) }
    c.restore(); return
  }
  if (!p.silver) hat(c, p.id)
  const dx = 6.6 + (p.id % 3) * 0.7, er = 5.2 + ((p.id * 5) % 4) * 0.45, ey = cy - R + 0.5
  for (const d of [-1, 1]) {
    ball(c, d * dx, ey, er + 1.6, er + 1.6, S.rim); ball(c, d * dx, ey - 0.4, er + 1, er + 1, S.face)
    const closed = p.shut || f === 'home' || f === 'phew' || f === 'oof' || f === 'proud'
    if (closed) {
      line(c, 1.9, S.ink, () => {
        if (f === 'oof') { c.moveTo(d * (dx + 2.6), ey - 2.6); c.lineTo(d * (dx - 1.6), ey); c.lineTo(d * (dx + 2.6), ey + 2.6) }
        else { const b = f === 'proud' ? -3 : 2.6; c.moveTo(d * dx - 3.2, ey - b * 0.2); c.quadraticCurveTo(d * dx, ey + b, d * dx + 3.2, ey - b * 0.2) }
      })
    } else {
      const wide = f === 'held' || f === 'whee' || f === 'gasp' || f === 'caught'
      ball(c, d * dx, ey, er, er, '#fff'); ball(c, d * dx + p.lx * 2, ey + p.ly * 2, wide ? 1.9 : 2.9, wide ? 1.9 : 2.9, '#2a1f3c')
      if (f === 'sneak') { c.save(); c.beginPath(); c.ellipse(d * dx, ey, er + 0.3, er + 0.3, 0, 0, TAU); c.clip(); c.fillStyle = S.face; c.fillRect(d * dx - 8, ey - 8, 16, 7.4); c.restore() }
    }
  }
  c.fillStyle = S.ink; c.font = `700 ${p.label.length > 1 ? 15 : 17}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.label, 0, cy + 0.6)
  // The mouth, under the number.
  const my = cy + 11.2
  if (f === 'held') { ball(c, -8.5, my - 1, 4.6, 4, '#ffb45c'); ball(c, 8.5, my - 1, 4.6, 4, '#ffb45c'); line(c, 1.8, S.ink, () => { c.moveTo(-1.6, my); c.lineTo(1.6, my) }) }
  else if (f === 'whee' || f === 'cheer' || f === 'me') { c.fillStyle = '#7a1f3a'; c.beginPath(); c.arc(0, my - 1.4, 3.6, 0, Math.PI); c.fill() }
  else if (f === 'phew' || f === 'gasp' || f === 'caught') ball(c, 0, my, 2, f === 'phew' ? 1.7 : 2.6, '#7a1f3a')
  else if (f === 'oof') line(c, 1.7, S.ink, () => { c.moveTo(-3, my); c.quadraticCurveTo(-1.5, my - 2, 0, my); c.quadraticCurveTo(1.5, my + 2, 3, my) })
  else line(c, 1.7, S.ink, () => { c.moveTo(-3, my - 0.8); c.quadraticCurveTo(0, my + 2, 3, my - 0.8) })
  if (p.pale) { c.globalAlpha = 0.42; ball(c, 0, cy, R, R, '#fff'); c.globalAlpha = 1 }
  if (p.mark) { ball(c, 13, -7, 7.4, 7.4, '#fff'); ball(c, 13, -7, 6.2, 6.2, '#d6702e'); line(c, 2, '#fff', () => { const u = p.mark === '↑' ? 1 : -1; c.moveTo(13, -7 + 3 * u); c.lineTo(13, -7 - 3 * u); c.moveTo(10.5, -7 - 0.4 * u); c.lineTo(13, -7 - 3 * u); c.lineTo(15.5, -7 - 0.4 * u) }) }
  c.restore()
}

// ---------- the looks ----------

export interface PiPose { mood: Mood; lx: number; ly: number; shut: boolean; t: number; up: number; hop: number; shake: number; hand: boolean }
export interface LookArt {
  id: 'park' | 'arms' | 'pond'
  /** Where a seat's feet are and how it leans. `u` from the middle, `v` up, `a` is 1 with the left end right down. */
  spot(side: Side, u: number, v: number, a: number): { x: number; y: number; rot: number }
  /** How far out the middle of a row is, and how far apart coins sit. */
  mid: number; pitch: number
  back(c: Ctx, dark: boolean): void
  /** Behind the coins, then in front of those that ride. */
  behind(c: Ctx, a: number, pi: PiPose, n: Record<Side, number>, dark: boolean): void
  front(c: Ctx, a: number, pi: PiPose, dark: boolean): void
  /** What a cleared coin sits on. */
  seat(c: Ctx): void
  seatUp: number
  bits: { kind: 'chip' | 'puff'; cols: readonly string[] }
}
const pose = (p: PiPose): Pose & { swing?: number } => ({ mood: p.mood, look: { x: p.lx, y: p.ly, shut: p.shut }, t: p.t, up: p.up })
const grad = (c: Ctx, y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g }
const count = (c: Ctx, n: number, x: number, y: number) => { if (!n) return; c.fillStyle = '#fff6e4'; c.beginPath(); c.roundRect(x - 11, y - 8, 22, 16, 8); c.fill(); c.fillStyle = '#7a3c12'; c.font = '700 13px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${n}`, x, y + 0.8) }

const onPlank = (PY: number, A: number) => (side: Side, u: number, v: number, a: number) => {
  const th = -a * A, x = (side === 'L' ? -1 : 1) * u
  return { x: MID + x * Math.cos(th) + v * Math.sin(th), y: PY + x * Math.sin(th) - v * Math.cos(th), rot: th }
}
function plank(c: Ctx, PY: number, A: number, half: number, a: number, n: Record<Side, number>, col: readonly [string, string, string]) {
  c.save(); c.translate(MID, PY); c.rotate(-a * A)
  c.fillStyle = col[2]; c.beginPath(); c.roundRect(-half, 2, 2 * half, 17, 7); c.fill()
  c.fillStyle = col[1]; c.beginPath(); c.roundRect(-half, 0, 2 * half, 15, 7); c.fill()
  c.fillStyle = col[0]; c.beginPath(); c.roundRect(-half, -5, 2 * half, 9, 4.5); c.fill()
  for (const x of [-half * 0.55, half * 0.3, half * 0.75]) line(c, 1.3, col[2], () => { c.moveTo(x - 18, 10.5); c.quadraticCurveTo(x, 8.5, x + 16, 10.5) })
  for (const s of ['L', 'R'] as const) count(c, n[s], (s === 'L' ? -1 : 1) * (half - 17), 7)
  c.restore()
}
const WOOD = ['#ffc58f', '#f0914c', '#b75c22'] as const

const cloud = (c: Ctx, x: number, y: number, k: number, col: string) => { ball(c, x, y, 26 * k, 11 * k, col); ball(c, x - 12 * k, y - 6 * k, 13 * k, 11 * k, col); ball(c, x + 8 * k, y - 9 * k, 15 * k, 13 * k, col) }

const PARK_A = 0.262, PARK_Y = 156
export const park: LookArt = {
  id: 'park', mid: 90, pitch: 35, seatUp: 6, spot: onPlank(PARK_Y - 5, PARK_A), bits: { kind: 'chip', cols: ['#8fd65c', '#5fae3a', '#b8f28c'] },
  back(c, dark) {
    c.fillStyle = dark ? grad(c, 0, 200, '#5d3a5e', '#c9785f') : grad(c, 0, 200, '#bdeaff', '#fff4dd'); c.fillRect(0, 0, W, H)
    if (dark) ball(c, 306, 36, 15, 15, '#ffe9b0'); else ball(c, 306, 34, 18, 18, '#ffe27a')
    const cl = dark ? '#ffffff22' : '#ffffffd0'; cloud(c, 62, 40, 0.9, cl); cloud(c, 228, 26, 0.7, cl)
    ball(c, 70, 214, 150, 62, dark ? '#56603c' : '#c5eba0'); ball(c, 300, 216, 140, 74, dark ? '#4c5636' : '#b3e08a')
    for (const [x, k] of [[-4, 1.25], [366, 1.4]] as const) { c.fillStyle = dark ? '#5a3a2c' : '#a8734a'; c.fillRect(x - 4 * k, 130, 8 * k, 50); for (const [a, b, r] of [[0, 112, 24], [-14, 126, 16], [14, 126, 16]] as const) ball(c, x + a * k, b, r * k, r * k, dark ? '#4a6a3a' : '#7ccb5a') }
    c.fillStyle = dark ? grad(c, 176, H, '#5b7a3c', '#40592c') : grad(c, 176, H, '#a5e070', '#78c24a'); c.beginPath(); c.moveTo(0, 184); c.quadraticCurveTo(MID, 170, W, 184); c.lineTo(W, H); c.lineTo(0, H); c.fill()
    const g = dark ? '#4a6632' : '#69b33f'
    for (let i = 0; i < 26; i++) { const x = (i * 97) % W, y = 200 + ((i * 53) % 132); line(c, 2, g, () => { c.moveTo(x - 3, y - 5); c.lineTo(x, y); c.lineTo(x + 3, y - 6) }) }
    for (const x of [52, 308]) ball(c, x, GROUND + 2, 44, 7, dark ? '#3a5228' : '#69b33f')
  },
  behind(c, a, pi, n) {
    // Pi stands behind the log and looks over the plank.
    c.save(); c.translate(MID + pi.shake, 190 - pi.hop); drawPi(c, pose(pi)); c.restore()
    ball(c, MID, GROUND + 4, 40, 7, '#00000026')
    plank(c, PARK_Y, PARK_A, 164, a, n, WOOD)
    // The log, end on.
    ball(c, MID, 191, 27, 20, '#7a4420'); ball(c, MID, 189, 25, 18, '#c98650'); ball(c, MID, 189, 19, 13.5, '#e3a872'); c.strokeStyle = '#b87540'; c.lineWidth = 1.8
    for (const r of [13, 7]) { c.beginPath(); c.ellipse(MID, 189, r, r * 0.7, 0, 0, TAU); c.stroke() }
  },
  front(c, a, pi) {
    if (!pi.hand) return
    for (const d of [-1, 1]) { const y = PARK_Y - 6 - d * a * 6; line(c, 9, '#ff8fb8', () => { c.moveTo(MID + d * 25, y - 9); c.lineTo(MID + d * 20, y) }); ball(c, MID + d * 20, y + 1, 7.5, 6, '#ffa3c6') }
  },
  seat(c) { ball(c, 0, 1, 15, 5, '#00000022'); c.fillStyle = '#a8693a'; c.fillRect(-12, -6, 24, 7); ball(c, 0, 1, 12, 4, '#a8693a'); ball(c, 0, -6, 12, 4, '#ecc08d') },
}

const ARM_X = 113, ARM_Y = 150, ARM_D = 42
const tray = (side: Side, a: number) => ({ x: MID + (side === 'L' ? -1 : 1) * ARM_X, y: ARM_Y + (side === 'L' ? 1 : -1) * a * ARM_D, rot: -a * 0.07 })
export const arms: LookArt = {
  id: 'arms', mid: ARM_X, pitch: 32.5, seatUp: 9, bits: { kind: 'puff', cols: ['#ffe2b0', '#e9b978'] },
  spot(side, u, v, a) { const t = tray(side, a), x = (side === 'L' ? -1 : 1) * (u - ARM_X); return { x: t.x + x * Math.cos(t.rot) + v * Math.sin(t.rot), y: t.y - 4 + x * Math.sin(t.rot) - v * Math.cos(t.rot), rot: t.rot } },
  back(c, dark) {
    // The inside of a tent.
    const cols = dark ? ['#7a3148', '#5f2439'] : ['#ffe3d0', '#fff5e4']
    c.fillStyle = cols[1]; c.fillRect(0, 0, W, H)
    for (let i = 0; i < 40; i += 2) { c.fillStyle = cols[0]; c.beginPath(); c.moveTo(MID, -60); c.lineTo(MID + (i - 20) * 52.5, 230); c.lineTo(MID + (i - 19) * 52.5, 230); c.fill() }
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#ff8fb8' : '#ffc83d'; c.beginPath(); c.moveTo(i * 40, 0); c.lineTo(i * 40 + 40, 0); c.lineTo(i * 40 + 20, 22 + (i % 2) * 3); c.fill() }
    c.fillStyle = dark ? grad(c, 190, H, '#a5713f', '#7c5029') : grad(c, 190, H, '#f6d49a', '#e8b76c'); c.fillRect(0, 194, W, H)
    c.fillStyle = dark ? '#c94f63' : '#ff7d8d'; for (let i = 0; i < 18; i++) { c.beginPath(); c.roundRect(i * 21 - 6, 184, 17, 18, 5); c.fill() }
    ball(c, MID, 216, 150, 16, dark ? '#8c5c30' : '#e0ab5e')
  },
  behind(c, a, pi, n) {
    ball(c, MID, 214, 58, 8, '#00000022')
    c.save(); c.translate(MID + pi.shake, 214 - pi.hop); c.rotate(-a * 0.09); c.scale(1.36, 1.36); drawPi(c, { ...pose(pi), up: pi.up || 0.3 }); c.restore()
    for (const s of ['L', 'R'] as const) {
      const d = s === 'L' ? -1 : 1, t = tray(s, a), sx = MID + pi.shake + d * 40, sy = 154 - pi.hop - d * a * 4
      line(c, 14, '#e8628f', () => { c.moveTo(sx, sy + 1.5); c.quadraticCurveTo(MID + d * 74, Math.max(sy, t.y) + 24, t.x, t.y + 14) })
      line(c, 11, '#ff8fb8', () => { c.moveTo(sx, sy); c.quadraticCurveTo(MID + d * 74, Math.max(sy, t.y) + 22, t.x, t.y + 12) })
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot)
      ball(c, 0, 12, 11, 8, '#ffa3c6')
      c.fillStyle = '#3f86ad'; c.beginPath(); c.roundRect(-67, -1, 134, 10, 5); c.fill(); c.fillStyle = '#6fd3ff'; c.beginPath(); c.roundRect(-67, -5, 134, 9, 4.5); c.fill(); c.fillStyle = '#b9ecff'; c.beginPath(); c.roundRect(-60, -4, 120, 2.6, 1.3); c.fill()
      count(c, n[s], d * 48, 7); c.restore()
    }
  },
  front() {},
  seat(c) { ball(c, 0, 1, 16, 5, '#00000022'); c.fillStyle = '#ff6f86'; c.beginPath(); c.moveTo(-14, 1); c.lineTo(-11, -9); c.lineTo(11, -9); c.lineTo(14, 1); c.quadraticCurveTo(0, 6, -14, 1); c.fill(); ball(c, 0, -9, 11, 3.6, '#ffd75e') },
}

const POND_A = 0.29, POND_Y = 150, WATER = 180
export const pond: LookArt = {
  id: 'pond', mid: 96, pitch: 34.5, seatUp: 5, spot: onPlank(POND_Y - 5, POND_A), bits: { kind: 'chip', cols: ['#d6f6ff', '#8fdcf2', '#ffffff'] },
  back(c, dark) {
    c.fillStyle = dark ? grad(c, 0, 150, '#7a4058', '#e09468') : grad(c, 0, 150, '#ffe0c2', '#fff6e2'); c.fillRect(0, 0, W, H)
    ball(c, 92, 46, 20, 20, dark ? '#ffd9a0' : '#ffd06a'); cloud(c, 262, 34, 0.9, dark ? '#ffffff22' : '#ffffffd0')
    ball(c, 60, 142, 120, 34, dark ? '#5a6a40' : '#a9dd84'); ball(c, 290, 142, 130, 42, dark ? '#4e5c38' : '#93cf70')
    c.fillStyle = dark ? grad(c, 138, 230, '#5fa39a', '#377a78') : grad(c, 138, 230, '#a6ecf2', '#5cc8d8'); c.fillRect(0, 138, W, 92); c.fillStyle = dark ? '#a98358' : '#ffe6b0'; c.fillRect(0, 222, W, H - 222)
    for (const x of [-3, 352]) { line(c, 3, dark ? '#4a6a38' : '#5fae4a', () => { c.moveTo(x, 176); c.quadraticCurveTo(x + 2, 140, x + 5, 118) }); c.fillStyle = '#9a5b2c'; c.beginPath(); c.roundRect(x + 2, 106, 6, 18, 3); c.fill() }
  },
  behind(c, a, pi, n) {
    ball(c, MID, 206, 46, 28, '#6d6678'); ball(c, MID - 3, 198, 36, 26, '#948ca3'); ball(c, MID - 1, 181, 19, 18, '#aea6bd')
    // Pi rides on the middle and works its arms to stay up.
    plank(c, POND_Y, POND_A, 172, a, n, ['#ffd0e0', '#ff9dbf', '#c9608a'])
    c.save(); c.translate(MID + pi.shake, POND_Y - 3 - pi.hop); c.rotate(-a * 0.12); c.scale(0.78, 0.78); drawPi(c, pose(pi)); c.restore()
  },
  front(c, a, pi, dark) {
    const t = pi.t, wave = (y: number, k: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= W; x += 12) c.lineTo(x, y + Math.sin(x * 0.045 + t * k) * (2 + Math.abs(a) * 0.8)); c.lineTo(W, 232); c.lineTo(0, 232); c.fill() }
    wave(WATER, 1.6, dark ? '#4f9692aa' : '#7ad8e6a6'); wave(WATER + 17, -1.3, dark ? '#3f8684c8' : '#58c5d7c8')
    // The beach.
    c.fillStyle = dark ? '#a98358' : '#ffe6b0'; c.beginPath(); c.moveTo(0, 214); c.quadraticCurveTo(MID, 226, W, 212); c.lineTo(W, H); c.lineTo(0, H); c.fill()
    line(c, 4, dark ? '#d9c8ae' : '#ffffff', () => { c.moveTo(0, 214); c.quadraticCurveTo(MID, 226, W, 212) })
    c.fillStyle = dark ? '#94704a' : '#f3d08c'; for (let i = 0; i < 24; i++) c.fillRect((i * 83) % W, 236 + ((i * 47) % 98), 3, 2)
  },
  seat(c) { ball(c, 0, 1, 18, 6, '#00000022'); ball(c, 0, -2, 18, 6.6, '#ff6b6b'); for (const d of [-1, 1]) ball(c, d * 12, -2, 4, 5.4, '#fff'); ball(c, 0, -4, 10, 3, '#c94848') },
}
export const LOOKS = { park, arms, pond }
