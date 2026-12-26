import type { Gate } from '../lib/gateRunner'
import { label } from '../lib/gateRunner'
import { signOf, type Monster, type World } from '../lib/stampede'

/**
 * How everything in Stampede is drawn, on a plain 2D canvas: the Pis, the picky
 * monsters, the bosses, the gates, the bus and the worlds. No state here; the
 * running and the timing live in stampedeShow.ts.
 *
 * Everything is drawn around its feet at (0, 0), y going up the screen, one
 * unit = `u` pixels.
 */
export type Ctx = CanvasRenderingContext2D

export const INK = '#2a1f5c'
const FONT = 'Fredoka, Nunito, ui-rounded, system-ui, sans-serif'
type Pair = readonly [face: string, side: string]
export const CANDY: Record<string, Pair> = {
  pink: ['#ff8fb8', '#d65a8a'], sky: ['#6fd3ff', '#2a9fd6'], sun: ['#ffc83d', '#d99a00'], mint: ['#4fdcb0', '#138a66'], lime: ['#b8f28c', '#7cc24a'],
  orange: ['#ffa76b', '#d6702e'], lilac: ['#c9b8ff', '#9a85e6'], coral: ['#ff7f7f', '#d64545'], violet: ['#9b87ff', '#4a2fc4'], cream: ['#fff3d6', '#e0c48a'],
}
const GATE: Record<Gate[0], Pair> = { '+': CANDY.sky, x: CANDY.sun, '^': CANDY.pink, '-': CANDY.coral, '/': CANDY.orange }

// ---------- small helpers ----------

export function ball(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill()
}
function stroke(c: Ctx, w: number, path: () => void, col = INK) {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); path(); c.stroke()
}
export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill()
}
export function text(c: Ctx, s: string, x: number, y: number, px: number, fill: string, edge?: string) {
  c.font = `700 ${px}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'
  if (edge) { c.strokeStyle = edge; c.lineWidth = px * 0.28; c.lineJoin = 'round'; c.strokeText(s, x, y) }
  c.fillStyle = fill; c.fillText(s, x, y)
}
/** A number or a word in a white pill with a coloured side, centred on (x, y). */
export function pill(c: Ctx, s: string, x: number, y: number, px: number, face = '#fff', col = INK, side = '#00000026') {
  c.font = `700 ${px}px ${FONT}`
  const w = c.measureText(s).width + px * 0.9, h = px * 1.35
  rrect(c, x - w / 2, y - h / 2 + px * 0.16, w, h, h / 2, side)
  rrect(c, x - w / 2, y - h / 2, w, h, h / 2, face)
  text(c, s, x, y + px * 0.05, px, col)
}

/** One eye. `look` moves the pupil; `mood` shuts, widens or narrows it. */
function eye(c: Ctx, x: number, y: number, r: number, mood: Mood, look = 0) {
  if (mood === 'yay') { stroke(c, r * 0.5, () => { c.arc(x, y + r * 0.35, r * 0.75, Math.PI * 1.1, Math.PI * 1.9) }); return }
  if (mood === 'sleep') { stroke(c, r * 0.42, () => { c.arc(x, y - r * 0.2, r * 0.75, Math.PI * 0.1, Math.PI * 0.9) }); return }
  if (mood === 'dizzy') { stroke(c, r * 0.42, () => { c.moveTo(x - r * 0.6, y - r * 0.6); c.lineTo(x + r * 0.6, y + r * 0.6); c.moveTo(x + r * 0.6, y - r * 0.6); c.lineTo(x - r * 0.6, y + r * 0.6) }); return }
  const big = mood === 'scared' ? 1.2 : 1
  ball(c, x, y, r * big, r * big, '#fff')
  const p = mood === 'scared' ? 0.38 : 0.56
  ball(c, x + look * r * 0.35, y + r * 0.08, r * p, r * p, INK)
  ball(c, x + look * r * 0.35 + r * 0.18, y - r * 0.12, r * 0.17, r * 0.17, '#fff')
  if (mood === 'cross') stroke(c, r * 0.42, () => { c.moveTo(x - r, y - r * (look > 0 ? 1.25 : 0.7)); c.lineTo(x + r, y - r * (look > 0 ? 0.7 : 1.25)) })
}

export type Mood = 'run' | 'scared' | 'yay' | 'dizzy' | 'sleep' | 'cross'

function mouth(c: Ctx, x: number, y: number, w: number, mood: Mood, kind = 0) {
  if (mood === 'yay') { c.fillStyle = INK; c.beginPath(); c.arc(x, y - w * 0.1, w * 0.62, 0, Math.PI); c.fill(); ball(c, x, y + w * 0.3, w * 0.32, w * 0.18, '#ff6b8b'); return }
  if (mood === 'scared') { ball(c, x, y + w * 0.15, w * 0.3, w * 0.38, INK); return }
  if (mood === 'dizzy' || mood === 'cross') { stroke(c, w * 0.22, () => { c.moveTo(x - w * 0.5, y + w * 0.2); c.quadraticCurveTo(x - w * 0.2, y - w * 0.2, x, y + w * 0.1); c.quadraticCurveTo(x + w * 0.2, y + w * 0.35, x + w * 0.5, y) }); return }
  if (mood === 'sleep') { ball(c, x, y + w * 0.1, w * 0.2, w * 0.16, INK); return }
  if (kind === 1) { c.fillStyle = INK; c.beginPath(); c.arc(x, y - w * 0.1, w * 0.45, 0, Math.PI); c.fill(); return }
  if (kind === 2) { stroke(c, w * 0.2, () => { c.moveTo(x - w * 0.5, y); c.quadraticCurveTo(x - w * 0.25, y + w * 0.4, x, y); c.quadraticCurveTo(x + w * 0.25, y + w * 0.4, x + w * 0.5, y) }); return }
  if (kind === 3) { stroke(c, w * 0.2, () => { c.moveTo(x - w * 0.4, y + w * 0.1); c.quadraticCurveTo(x + w * 0.2, y + w * 0.35, x + w * 0.5, y - w * 0.15) }); return }
  stroke(c, w * 0.2, () => { c.arc(x, y - w * 0.25, w * 0.5, Math.PI * 0.15, Math.PI * 0.85) })
}

// ---------- the Pis ----------

/** No two of these look alike: a colour, a shape, something on top, eyes and a mouth. */
export interface Look { col: Pair; shape: number; top: number; eyes: number; mouth: number }
const COLS = [CANDY.pink, CANDY.sky, CANDY.sun, CANDY.mint, CANDY.lilac, CANDY.orange, CANDY.lime, CANDY.coral]
export const LOOKS: readonly Look[] = Array.from({ length: 40 }, (_, i) => ({ col: COLS[i % 8], shape: (i * 3 + Math.floor(i / 8)) % 4, top: (i * 5 + Math.floor(i / 8) * 3) % 10, eyes: (i + Math.floor(i / 8)) % 5, mouth: (i * 7 + Math.floor(i / 8)) % 4 }))

function body(c: Ctx, shape: number, fill: string) {
  c.fillStyle = fill; c.beginPath()
  if (shape === 0) c.ellipse(0, -30, 30, 29, 0, 0, Math.PI * 2)
  else if (shape === 1) { c.moveTo(-28, -8); c.quadraticCurveTo(-28, -62, 0, -62); c.quadraticCurveTo(28, -62, 28, -8); c.quadraticCurveTo(28, 0, 18, 0); c.lineTo(-18, 0); c.quadraticCurveTo(-28, 0, -28, -8) }
  else if (shape === 2) c.roundRect(-27, -56, 54, 56, 17)
  else c.ellipse(0, -33, 25, 33, 0, 0, Math.PI * 2)
  c.fill()
}

function topper(c: Ctx, top: number, y: number, [face, side]: Pair) {
  const tri = (x: number, w: number, h: number, col: string, lean = 0) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y + 6); c.lineTo(x + lean, y - h); c.lineTo(x + w, y + 6); c.closePath(); c.fill() }
  if (top === 1) { tri(-17, 10, 13, side, -4); tri(17, 10, 13, side, 4) }
  if (top === 2) { ball(c, -19, y + 3, 9, 9, side); ball(c, 19, y + 3, 9, 9, side); ball(c, -19, y + 4, 4.5, 4.5, face); ball(c, 19, y + 4, 4.5, 4.5, face) }
  if (top === 3) { ball(c, -10, y - 9, 6, 16, side); ball(c, 10, y - 9, 6, 16, side); ball(c, -10, y - 7, 2.8, 10, '#ffd9e8'); ball(c, 10, y - 7, 2.8, 10, '#ffd9e8') }
  if (top === 4) { tri(0, 13, 25, '#7b61ff'); ball(c, 0, y - 25, 5, 5, '#ffc83d'); stroke(c, 3, () => { c.moveTo(-8, y - 3); c.lineTo(5, y - 10) }, '#ffc83d') }
  if (top === 5) { c.fillStyle = '#ffc83d'; c.beginPath(); c.moveTo(-15, y + 5); c.lineTo(-17, y - 14); c.lineTo(-7, y - 5); c.lineTo(0, y - 18); c.lineTo(7, y - 5); c.lineTo(17, y - 14); c.lineTo(15, y + 5); c.closePath(); c.fill() }
  if (top === 6) { stroke(c, 4, () => { c.moveTo(0, y + 4); c.quadraticCurveTo(1, y - 6, 4, y - 10) }, '#138a66'); c.save(); c.translate(11, y - 13); c.rotate(-0.4); ball(c, 0, 0, 10, 6, '#22c493'); c.restore() }
  if (top === 7) { stroke(c, 3.5, () => { c.moveTo(0, y + 4); c.lineTo(0, y - 13) }); ball(c, 0, y - 16, 6, 6, '#ff6b6b') }
  if (top === 8) { c.fillStyle = '#ff6b6b'; c.beginPath(); c.arc(0, y + 7, 21, Math.PI, 0); c.fill(); rrect(c, 2, y + 3, 29, 7, 3.5, '#d64545') }
  if (top === 9) { c.fillStyle = '#ff5c9a'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(0, y); c.lineTo(d * 16, y - 10); c.lineTo(d * 16, y + 9); c.closePath(); c.fill() } ball(c, 0, y, 5, 5, '#c93a73') }
}

/** A Pi's body and face, without its feet, about 60 wide around (0, 0). */
export function drawPi(c: Ctx, l: Look, mood: Mood) {
  const [face, side] = l.col, top = [-59, -62, -56, -66][l.shape]
  if (l.top === 3 || l.top === 1) topper(c, l.top, top, l.col)
  c.save(); c.translate(0, 4); body(c, l.shape, side); c.restore()
  body(c, l.shape, face)
  ball(c, -12, top + 13, 8, 4.5, '#ffffff66')
  if (l.top !== 3 && l.top !== 1) topper(c, l.top, top, l.col)
  const y = -35
  if (l.eyes === 1) eye(c, 0, y, 12, mood)
  else if (l.eyes === 4) { eye(c, -15, y + 1, 6.5, mood, 1); eye(c, 0, y - 6, 6.5, mood); eye(c, 15, y + 1, 6.5, mood, -1) }
  else { const r = l.eyes === 2 ? 10 : 8; eye(c, -11, y, r, mood, l.eyes === 3 ? 1 : 0.4); eye(c, 11, y, l.eyes === 3 ? r * 1.25 : r, mood, l.eyes === 3 ? 1 : -0.4) }
  ball(c, -20, y + 13, 4.5, 3, '#ff5c8a55'); ball(c, 20, y + 13, 4.5, 3, '#ff5c8a55')
  mouth(c, 0, y + 17, 15, mood, l.mouth)
}

// ---------- the monsters ----------

/** Feet at (0, 0), about 1 unit tall. `t` keeps it breathing; `hop` 0..1 stretches it. */
export function drawMonster(c: Ctx, m: Monster, u: number, mood: Mood, t: number, sign: boolean, full = 0) {
  c.save(); c.scale(u / 100, u / 100)
  const breathe = 1 + Math.sin(t * 3) * 0.025
  if (sign) {
    rrect(c, 54, -118, 7, 118, 3, '#a8713f')
    const s = signOf(m), w = s.length > 3 ? 92 : 74
    rrect(c, 57 - w / 2, -156, w, 48, 13, '#00000030'); rrect(c, 57 - w / 2, -161, w, 48, 13, '#fff')
    c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.roundRect(57 - w / 2, -161, w, 48, 13); c.stroke()
    text(c, s, 57, -136, s.length > 3 ? 31 : 35, INK)
  }
  c.scale(1 / breathe + full * 0.25, breathe)
  const say = mood === 'run' ? 'run' : mood
  if (m.taste === 'even') {
    // Twosie: two heads on one body.
    const [f, s] = CANDY.lilac
    ball(c, 0, -28, 48, 30, s); ball(c, 0, -32, 48, 30, f)
    for (const d of [-1, 1]) {
      c.save(); c.translate(d * 24, -62); c.rotate(d * (0.12 + Math.sin(t * 4 + d) * 0.06))
      ball(c, 0, 0, 27, 27, s); ball(c, 0, -4, 27, 27, f)
      stroke(c, 5, () => { c.moveTo(0, -28); c.lineTo(d * 5, -42) }, s); ball(c, d * 5, -44, 6, 6, CANDY.sun[0])
      eye(c, -9, -8, 8, say, d * -0.6); eye(c, 9, -8, 8, say, d * -0.6); mouth(c, 0, 8, 15, say, 1); c.restore()
    }
  } else if (m.taste === 'fives') {
    // Star: five arms.
    const [f, s] = CANDY.orange
    const star = (y: number, col: string) => { c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 18; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(t * 4) * 0.04, r = i % 2 ? 27 : 52; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, y + Math.sin(a) * r) } c.closePath(); c.fill(); c.stroke() }
    star(-47, s); star(-52, f)
    eye(c, -12, -57, 10, say, 0.5); eye(c, 12, -57, 10, say, -0.5); mouth(c, 0, -37, 19, say, 1)
    ball(c, 0, -92, 5, 5, '#ffffff88')
  } else if (m.taste === 'threes') {
    // Trio: three sides, three eyes.
    const [f, s] = CANDY.mint
    const tri = (y: number, col: string) => { c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 22; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, y - 82); c.lineTo(43, y - 8); c.lineTo(-43, y - 8); c.closePath(); c.fill(); c.stroke() }
    tri(0, s); tri(-5, f)
    eye(c, 0, -63, 10, say); eye(c, -16, -40, 10, say, 0.4); eye(c, 16, -40, 10, say, -0.4); mouth(c, 0, -21, 18, say, 1)
  } else {
    // Dozy: asleep until too many go by.
    const [f, s] = CANDY.sky
    for (const d of [-1, 1]) { ball(c, d * 34, -82, 15, 15, s); ball(c, d * 34, -82, 8, 8, '#ffd9e8') }
    ball(c, 0, -44, 56, 46, s); ball(c, 0, -49, 56, 46, f); ball(c, 0, -30, 34, 24, '#d9f3ff')
    const zz = mood === 'run' ? 'sleep' : mood
    eye(c, -18, -62, 10, zz, 0.6); eye(c, 18, -62, 10, zz, -0.6); ball(c, 0, -51, 7, 5, INK); mouth(c, 0, -40, 18, zz)
    if (zz === 'sleep') for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - k; text(c, 'z', -48 - k * 26, -92 - k * 46, 16 + k * 16, INK); c.globalAlpha = 1 }
  }
  c.restore()
}

// ---------- the bosses ----------

export interface BossLook { col: Pair; shape: number; eyes: number; top: number; teeth: number; belly: boolean }
const BCOLS = [CANDY.violet, CANDY.coral, CANDY.mint, CANDY.orange, CANDY.pink, CANDY.sky, CANDY.lime]
/** Every boss on a road looks different: none of these repeat for 35 bosses. */
export const bossLook = (no: number): BossLook => ({ col: BCOLS[(no - 1) % 7], shape: (no - 1) % 5, eyes: [2, 1, 3, 2, 1, 4][(no * 5) % 6], top: (no - 1) % 6, teeth: (no * 2) % 3, belly: no % 2 === 0 })

/** Feet at (0, 0), about 2 units tall. `wob` squashes it as it's hit. */
export function drawBoss(c: Ctx, b: BossLook, u: number, mood: 'grin' | 'worried' | 'puff' | 'win', t: number, wob: number) {
  c.save(); c.scale(u / 100, u / 100); c.scale(1 + wob * 0.16 + Math.sin(t * 2.4) * 0.012, 1 - wob * 0.14 + Math.sin(t * 2.4) * 0.02)
  const [f, s] = b.col
  const shape = (dy: number, col: string) => {
    c.fillStyle = col; c.beginPath()
    if (b.shape === 0) { c.moveTo(-92, dy); c.quadraticCurveTo(-104, dy - 178, 0, dy - 182); c.quadraticCurveTo(104, dy - 178, 92, dy); c.closePath() }
    else if (b.shape === 1) c.roundRect(-88, dy - 172, 176, 172, 40)
    else if (b.shape === 2) c.ellipse(0, dy - 92, 100, 92, 0, 0, Math.PI * 2)
    else if (b.shape === 3) { c.moveTo(-68, dy); c.quadraticCurveTo(-124, dy - 62, -76, dy - 112); c.quadraticCurveTo(-82, dy - 192, 0, dy - 192); c.quadraticCurveTo(82, dy - 192, 76, dy - 112); c.quadraticCurveTo(124, dy - 62, 68, dy); c.closePath() }
    else { for (let i = 0; i <= 12; i++) { const a = Math.PI - (i * Math.PI) / 12, r = i % 2 ? 100 : 88; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, dy - 84 - Math.sin(a) * r) } c.lineTo(90, dy); c.lineTo(-90, dy); c.closePath() }
    c.fill()
  }
  const horn = (d: number, h: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(d * 34, -160); c.quadraticCurveTo(d * 66, -186, d * 62, -160 - h); c.quadraticCurveTo(d * 92, -176, d * 74, -136); c.closePath(); c.fill() }
  if (b.top === 0) { horn(-1, 66, '#fff3d6'); horn(1, 66, '#fff3d6') }
  if (b.top === 1) for (const d of [-1, 0, 1]) { stroke(c, 7, () => { c.moveTo(d * 22, -168); c.quadraticCurveTo(d * 30, -196, d * 46 + Math.sin(t * 5 + d) * 6, -212) }, s); ball(c, d * 46 + Math.sin(t * 5 + d) * 6, -214, 11, 11, CANDY.sun[0]) }
  if (b.top === 3) for (const d of [-1, 1]) { ball(c, d * 66, -166, 30, 30, s); ball(c, d * 66, -166, 16, 16, '#ffd9e8') }
  shape(6, s); shape(0, f)
  if (b.belly) ball(c, 0, -44, 58, 38, '#ffffff44')
  ball(c, -46, -142, 24, 12, '#ffffff55')
  if (b.top === 2) { c.fillStyle = CANDY.sun[0]; c.beginPath(); c.moveTo(-44, -166); c.lineTo(-52, -220); c.lineTo(-22, -192); c.lineTo(0, -232); c.lineTo(22, -192); c.lineTo(52, -220); c.lineTo(44, -166); c.closePath(); c.fill(); ball(c, 0, -184, 8, 8, CANDY.coral[0]) }
  if (b.top === 4) { c.fillStyle = INK; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 15 - 12, -170); c.lineTo(i * 20 + Math.sin(t * 6 + i) * 4, -214 + Math.abs(i) * 7); c.lineTo(i * 15 + 12, -170); c.closePath(); c.fill() } }
  if (b.top === 5) { rrect(c, -62, -186, 124, 18, 9, INK); rrect(c, -40, -238, 80, 58, 8, INK); rrect(c, -40, -200, 80, 13, 0, CANDY.coral[0]) }
  const em: Mood = mood === 'worried' ? 'scared' : mood === 'puff' ? 'dizzy' : mood === 'win' ? 'yay' : 'cross', y = -112
  if (b.eyes === 1) eye(c, 0, y, 30, em)
  else if (b.eyes === 2) { eye(c, -31, y, 21, em, 1); eye(c, 31, y, 21, em, -1) }
  else if (b.eyes === 3) { eye(c, -42, y + 5, 16, em, 1); eye(c, 0, y - 10, 19, em); eye(c, 42, y + 5, 16, em, -1) }
  else { eye(c, -48, y, 13, em, 1); eye(c, -17, y - 9, 15, em, 1); eye(c, 17, y - 9, 15, em, -1); eye(c, 48, y, 13, em, -1) }
  if (mood === 'puff') ball(c, 0, -54, 15, 19, INK)
  else if (mood === 'worried') { c.fillStyle = INK; c.beginPath(); c.ellipse(0, -48, 34, 18, 0, Math.PI, 0); c.fill() }
  else {
    c.fillStyle = INK; c.beginPath(); c.moveTo(-46, -70); c.quadraticCurveTo(0, -58, 46, -70); c.quadraticCurveTo(40, -20, 0, -20); c.quadraticCurveTo(-40, -20, -46, -70); c.fill()
    ball(c, 0, -31, 21, 9, '#ff6b8b')
    c.fillStyle = '#fff'
    for (const x of b.teeth === 0 ? [-24, 24] : b.teeth === 1 ? [-30, -10, 10, 30] : [0]) { c.beginPath(); c.moveTo(x - 9, -67 + Math.abs(x) * -0.05); c.lineTo(x, -48); c.lineTo(x + 9, -67 + Math.abs(x) * -0.05); c.closePath(); c.fill() }
  }
  c.restore()
}

// ---------- the gates ----------

export type GateLook = 'far' | 'open' | 'aim' | 'shut' | 'gone'
/** An arch `w` units wide around x = 0, feet at 0. `kick` 0..1 is the bounce as the crowd goes through. */
export function drawGate(c: Ctx, g: Gate, u: number, look: GateLook, kick: number, t: number) {
  const [f, s] = GATE[g[0]], w = u * 0.92, h = u * 0.92, k = Math.sin(kick * Math.PI * 3) * (1 - kick) * 0.22
  c.save()
  c.globalAlpha = look === 'shut' ? 0.32 : look === 'gone' ? Math.max(0, 1 - kick * 1.4) : 1
  c.scale(1 + k, 1 - k + (look === 'aim' ? Math.sin(t * 9) * 0.02 : 0))
  if (look === 'aim') { c.shadowColor = f; c.shadowBlur = u * 0.22 }
  c.fillStyle = s; c.beginPath(); c.roundRect(-w / 2, -h + u * 0.05, w, h, [w * 0.42, w * 0.42, w * 0.08, w * 0.08]); c.fill()
  c.shadowBlur = 0
  c.fillStyle = f; c.beginPath(); c.roundRect(-w / 2, -h, w, h - u * 0.02, [w * 0.42, w * 0.42, w * 0.08, w * 0.08]); c.fill()
  c.fillStyle = '#ffffff40'; c.beginPath(); c.roundRect(-w * 0.38, -h * 0.86, w * 0.76, h * 0.84, [w * 0.32, w * 0.32, 0, 0]); c.fill()
  if (look === 'aim') { c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, u * 0.05); c.beginPath(); c.roundRect(-w / 2, -h, w, h - u * 0.02, [w * 0.42, w * 0.42, w * 0.08, w * 0.08]); c.stroke() }
  const s2 = label(g)
  text(c, s2, 0, -h * 0.44, Math.max(10, u * (s2.length > 2 ? 0.4 : 0.47)), INK)
  c.restore()
}

// ---------- the bus ----------

export const BUS_SEATS = 8
/** The bus, feet at 0, about 1.25 units wide. Heads in the windows show how full it is. */
export function drawBus(c: Ctx, u: number, riders: number, seats: number, t: number, bounce: number) {
  c.save(); c.scale(u / 100, u / 100); c.translate(0, -Math.abs(Math.sin(t * 7)) * 2 - bounce * 9)
  rrect(c, -64, -80, 128, 72, 18, CANDY.sun[1]); rrect(c, -64, -86, 128, 72, 18, CANDY.sun[0])
  rrect(c, -64, -36, 128, 8, 0, '#fff')
  const heads = Math.ceil((riders / seats) * BUS_SEATS)
  for (let i = 0; i < 4; i++) {
    const x = -55 + i * 28
    rrect(c, x, -78, 25, 27, 7, '#4a3d8f')
    c.save(); c.beginPath(); c.roundRect(x, -78, 25, 27, 7); c.clip()
    for (let k = 0; k < 2; k++) if (i * 2 + k < heads) { const l = LOOKS[(i * 2 + k) * 5 % 40]; const hx = x + 7 + k * 11, hy = -58 - Math.abs(Math.sin(t * 6 + i + k * 2)) * 3; ball(c, hx, hy, 8, 9, l.col[0]); ball(c, hx - 3, hy - 1, 1.7, 1.7, INK); ball(c, hx + 3, hy - 1, 1.7, 1.7, INK) }
    c.restore()
  }
  for (const x of [-36, 36]) { ball(c, x, -9, 14, 14, INK); ball(c, x, -9, 6, 6, '#c9b8ff') }
  c.restore()
}

// ---------- the worlds ----------

export interface Scene { sky: readonly [string, string]; hills: readonly [string, string]; land: readonly [string, string]; road: readonly [string, string]; edge: string; line: string }
export const SCENES: Record<World, Scene> = {
  meadow: { sky: ['#7fd6ff', '#e4f8ff'], hills: ['#8fdf9a', '#6fcf86'], land: ['#a9e87f', '#9bdf70'], road: ['#fdeccb', '#f8e0b4'], edge: '#e6c48b', line: '#ffffff' },
  beach: { sky: ['#ffb68a', '#fff0d1'], hills: ['#5cc6e8', '#46b3da'], land: ['#ffe2a1', '#fbd68a'], road: ['#fff5e2', '#fbe8c9'], edge: '#e8b877', line: '#ffb68a' },
  candy: { sky: ['#ffa9d2', '#ffe9f5'], hills: ['#d7b6ff', '#c49bff'], land: ['#ffd0e6', '#ffc0dc'], road: ['#fff4fb', '#fbe0f0'], edge: '#ff8fb8', line: '#ff8fb8' },
  night: { sky: ['#1c1650', '#5a47b8'], hills: ['#3a2f86', '#2d2470'], land: ['#4a3fa0', '#423792'], road: ['#8d80dd', '#8174d2'], edge: '#ffc83d', line: '#ffe9a8' },
}

/** One thing by the side of the road; `k` picks which. Feet at 0. */
export function drawProp(c: Ctx, w: World, k: number, u: number, t: number) {
  c.save(); c.scale(u / 100, u / 100)
  const sway = Math.sin(t * 1.6 + k) * 0.05
  if (w === 'meadow') {
    if (k % 3 === 0) { rrect(c, -8, -50, 16, 50, 6, '#a8713f'); c.rotate(sway); ball(c, 0, -88, 44, 46, '#3fae6a'); ball(c, 0, -94, 42, 42, '#5bcb83'); ball(c, -14, -108, 12, 9, '#ffffff44') }
    else if (k % 3 === 1) for (const [x, col] of [[-22, '#ff8fb8'], [4, '#ffc83d'], [26, '#fff']] as const) { stroke(c, 5, () => { c.moveTo(x, 0); c.lineTo(x + sway * 60, -26) }, '#3fae6a'); for (let i = 0; i < 5; i++) ball(c, x + sway * 60 + Math.cos(i * 1.257) * 8, -31 + Math.sin(i * 1.257) * 8, 6, 6, col); ball(c, x + sway * 60, -31, 5, 5, '#ff9d2e') }
    else { ball(c, 0, -14, 34, 20, '#4dbb74'); ball(c, 16, -22, 22, 20, '#6bd48f') }
  } else if (w === 'beach') {
    if (k % 3 === 0) { stroke(c, 13, () => { c.moveTo(0, 0); c.quadraticCurveTo(16, -60, 4, -112) }, '#b98046'); c.translate(4, -112); for (let i = 0; i < 6; i++) { c.save(); c.rotate(i * 1.05 + sway * 2); ball(c, 26, 0, 30, 9, i % 2 ? '#3fbf85' : '#2fa873'); c.restore() } }
    else if (k % 3 === 1) { rrect(c, -4, -92, 8, 92, 3, '#fff'); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff6b6b'; c.beginPath(); c.moveTo(0, -92); c.arc(0, -92, 52, Math.PI + (i * Math.PI) / 4, Math.PI + ((i + 1) * Math.PI) / 4); c.closePath(); c.fill() } }
    else { ball(c, 0, -16, 18, 18, '#ff8fb8'); ball(c, 0, -20, 17, 16, '#ffb3d0'); stroke(c, 3, () => { for (const a of [-0.5, 0, 0.5]) { c.moveTo(0, -4); c.lineTo(a * 26, -34) } }, '#e0709c') }
  } else if (w === 'candy') {
    if (k % 3 === 0) { rrect(c, -5, -78, 10, 78, 4, '#fff'); c.translate(0, -96); c.rotate(t * 0.6 + k); ball(c, 0, 0, 33, 33, '#ff6fae'); for (let i = 0; i < 3; i++) stroke(c, 7, () => { c.arc(0, 0, 8 + i * 9, i, i + 3.6) }, '#fff') }
    else if (k % 3 === 1) { stroke(c, 14, () => { c.moveTo(0, 0); c.lineTo(0, -62); c.arc(18, -62, 18, Math.PI, 0) }, '#fff'); c.setLineDash([9, 13]); stroke(c, 14, () => { c.moveTo(0, 0); c.lineTo(0, -62); c.arc(18, -62, 18, Math.PI, 0) }, '#ff6b6b'); c.setLineDash([]) }
    else { ball(c, -13, -14, 17, 15, '#8fe3ff'); ball(c, 15, -14, 17, 15, '#ffd66b'); ball(c, 0, -32, 17, 15, '#c9b8ff') }
  } else if (k % 3 === 0) { rrect(c, -5, -96, 10, 96, 4, '#2a2266'); ball(c, 0, -106, 42, 42, '#ffe08a22'); ball(c, 0, -106, 25, 25, '#ffe08a55'); ball(c, 0, -106, 15, 15, '#fff0b8') }
  else if (k % 3 === 1) { rrect(c, -9, -30, 18, 30, 8, '#efe6ff'); ball(c, 0, -34, 34, 22, '#ff6fae'); for (const x of [-15, 4, 18]) ball(c, x, -40 + Math.abs(x) * 0.2, 5, 5, '#ffe0f0') }
  else for (let i = 0; i < 3; i++) { const a = t * 1.4 + k + i * 2; ball(c, Math.cos(a) * 30, -46 - Math.sin(a * 1.3) * 26, 9, 9, '#fff6b044'); ball(c, Math.cos(a) * 30, -46 - Math.sin(a * 1.3) * 26, 4, 4, '#fff6b0') }
  c.restore()
}
