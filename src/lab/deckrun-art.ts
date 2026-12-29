import { ball, drawPi, INK, line, type Ctx, type Look, type Pose } from '../components/chaserArt'
import type { Cam, Vec } from '../components/show/camera'
import { poly } from '../components/show/solids'
import { GLYPH, type Op } from '../lib/deckrun'

/** Lab: the pieces of Deck Run's card table. Cards are flat things placed in space; everybody else stands up and faces you. */

const TAU = Math.PI * 2
/** Face, side and ink, as in PALETTE. */
type Coat = readonly [string, string, string]
const SUN: Coat = ['#ffc83d', '#d99a00', '#4a2c00'], LILAC: Coat = ['#c9b8ff', '#9a85e6', '#2a1f5c'], LIME: Coat = ['#b8f28c', '#7cc24a', '#244a08']
export const numCoat = (face: number): Coat => [SUN, LILAC, LIME][(face - 1) % 3]
export const OP_COAT: Record<Op, Coat> = { '+': ['#22c493', '#138a66', '#0b3d2e'], '-': ['#6fd3ff', '#2a9fd6', '#063a52'], '*': ['#ff8fb8', '#d65a8a', '#5c0f30'], '/': ['#ffa76b', '#d6702e', '#5c2400'] }
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string, align: CanvasTextAlign = 'center') => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.05) }
export const pill = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.fill() }

// ---------- a card in space ----------

/** How big a number card and an operator token are, in table units. */
export const CARD = { w: 1.3, h: 1.78, r: 0.24 }, TOKEN = 0.6, THICK = 0.2
/** Where a card is: its foot, how far it leans up off the table, its turn in its own plane, its turn about its own spine (π shows the back), its size and squash. */
export interface Place { x: number; y: number; z: number; lean: number; spin: number; flip: number; s: number; sq: number }
const add = (a: Vec, b: Vec, k: number): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
/** The card's middle, its right, its up and its face, in space. */
export function frame(cam: Cam, p: Place, h: number) {
  const up0: Vec = [0, -Math.cos(p.lean), Math.sin(p.lean)], n0: Vec = [0, Math.sin(p.lean), Math.cos(p.lean)], ch = h * p.s * (1 - p.sq)
  const mid = add(cam.world(p.x, p.y, p.z), up0, ch / 2), cs = Math.cos(p.spin), sn = Math.sin(p.spin), cf = Math.cos(p.flip), sf = Math.sin(p.flip)
  const r0: Vec = [cs, 0, 0], right = add(r0, up0, -sn), up = add([sn, 0, 0], up0, cs)
  const r: Vec = [right[0] * cf - n0[0] * sf, right[1] * cf - n0[1] * sf, right[2] * cf - n0[2] * sf], n: Vec = [right[0] * sf + n0[0] * cf, right[1] * sf + n0[1] * cf, right[2] * sf + n0[2] * cf]
  return { mid, r, up, n, w: p.s * (1 + p.sq * 0.6), h: p.s * (1 - p.sq) }
}
/** Draws on the card's plane, 100 to a table unit, y down, (0, 0) its middle. `off` is how far in front of the face. */
function onto(c: Ctx, cam: Cam, f: ReturnType<typeof frame>, off: number, go: () => void) {
  const m = add(f.mid, f.n, off), a = cam.px(add(m, f.r, -0.5)), b = cam.px(add(m, f.r, 0.5)), u = cam.px(add(m, f.up, 0.5)), v = cam.px(add(m, f.up, -0.5)), o = cam.px(m), k = f.w / 100, q = f.h / 100
  c.save(); c.transform((b.x - a.x) * k, (b.y - a.y) * k, (v.x - u.x) * q, (v.y - u.y) * q, o.x, o.y); go(); c.restore()
}
/** The shadow a card throws straight down, looser the higher it is. */
export function cardShadow(c: Ctx, cam: Cam, p: Place, w: number, h: number, alpha: number) {
  const f = frame(cam, p, h), lift = Math.max(0, p.z)
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const v = add(add(f.mid, f.r, (a * w * f.w) / 2), f.up, (b * h * f.h) / 2); return cam.px([v[0] + lift * 0.15, v[1] + 0.1, 0.02]) })
  poly(c, pts); c.globalAlpha = alpha / (1 + lift * 0.9); c.fillStyle = '#0a3a2c'; c.fill(); c.globalAlpha = 1
}

export interface Alive { mood: 'ok' | 'happy' | 'no' | 'wow'; look: Look; t: number; up: number; kick: number }
export interface CardLook { alive: Alive | null; /** How brightly it is lit, 0 to 1. */ lit: number; dim: number; /** What a wild 7 is played as. */ v?: number }

const back = (c: Ctx, shape: (k: number) => void) => {
  c.fillStyle = '#fffaf0'; shape(0); c.fill(); c.fillStyle = '#ff6b8b'; shape(9); c.fill()
  c.save(); shape(9); c.clip(); line(c, 7, '#ff8fa8', () => { for (let i = -8; i <= 8; i++) { c.moveTo(i * 26 - 90, -90); c.lineTo(i * 26 + 90, 90); c.moveTo(i * 26 + 90, -90); c.lineTo(i * 26 - 90, 90) } }); c.restore()
  ball(c, 0, 0, 23, 23, '#fffaf0'); line(c, 6, '#e8375f', () => { c.moveTo(-12, -8); c.quadraticCurveTo(-6, -11, 0, -9); c.lineTo(12, -10); c.moveTo(-5, -8); c.quadraticCurveTo(-4, 4, -9, 11); c.moveTo(5, -9); c.quadraticCurveTo(3, 6, 8, 11) })
}

/** A number card, thick, any way up. */
export function drawNum(c: Ctx, cam: Cam, p: Place, face: number, o: CardLook) {
  const f = frame(cam, p, CARD.h), W = CARD.w * 100, H = CARD.h * 100, R = CARD.r * 100, [bg, side, ink] = numCoat(face)
  const seen = cam.sees(f.mid, f.n), shape = (k: number) => { c.beginPath(); c.roundRect(-W / 2 + k, -H / 2 + k, W - k * 2, H - k * 2, R - k * 0.6) }
  if (o.alive) onto(c, cam, f, -THICK / 2, () => limbs(c, W, H, side, o.alive!))
  for (const k of seen ? [-1, -0.66, -0.33] : [0, -0.33, -0.66]) onto(c, cam, f, THICK * k, () => { c.fillStyle = side; shape(0); c.fill() })
  if (!seen) { onto(c, cam, f, -THICK, () => { c.scale(-1, 1); back(c, shape) }); return }
  onto(c, cam, f, 0, () => {
    c.fillStyle = '#fffaf0'; shape(0); c.fill(); c.fillStyle = bg; shape(8); c.fill()
    c.fillStyle = '#ffffff40'; c.beginPath(); c.roundRect(-W / 2 + 14, -H / 2 + 14, W - 28, 26, 13); c.fill()
    const s = `${o.v ?? face}`, a = o.alive
    text(c, s, 0, a ? 24 : 3, s.length > 1 ? 86 : 104, ink)
    if (o.v !== undefined && o.v !== face) { pill(c, W / 2 - 22, H / 2 - 22, 50, 32, 16, '#fffaf0'); text(c, '7★', W / 2 - 22, H / 2 - 22, 24, ink) }
    if (a) faceOf(c, face, a, -H / 2 + 8, W, ink, bg)
    if (o.dim > 0) { c.globalAlpha = o.dim; c.fillStyle = '#5b3a3a'; shape(0); c.fill(); c.globalAlpha = 1 }
    if (o.lit > 0) { c.globalAlpha = o.lit; c.strokeStyle = '#ffffff'; c.lineWidth = 12; shape(4); c.stroke(); c.fillStyle = '#ffffff30'; shape(0); c.fill(); c.globalAlpha = 1 }
  })
}
/** An operator token: a thick round chip. */
export function drawOp(c: Ctx, cam: Cam, p: Place, op: Op, o: CardLook) {
  const f = frame(cam, p, TOKEN * 2), R = TOKEN * 100, [bg, side, ink] = OP_COAT[op], seen = cam.sees(f.mid, f.n), disc = (k: number, col: string) => ball(c, 0, 0, R - k, R - k, col)
  if (o.alive) onto(c, cam, f, -THICK / 2, () => limbs(c, R * 1.7, R * 1.85, side, o.alive!))
  for (const k of seen ? [-1, -0.66, -0.33] : [0, -0.33, -0.66]) onto(c, cam, f, THICK * k, () => disc(0, side))
  onto(c, cam, f, seen ? 0 : -THICK, () => {
    disc(0, '#fffaf0')
    c.fillStyle = side; for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; c.beginPath(); c.arc(0, 0, R, a - 0.16, a + 0.16); c.arc(0, 0, R - 9, a + 0.16, a - 0.16, true); c.fill() }
    disc(9, seen ? bg : '#ff6b8b')
    if (!seen) return
    text(c, GLYPH[op], 0, o.alive ? 8 : 1, 84, ink)
    if (o.alive) faceOf(c, op === '-' ? 13 : op === '*' ? 14 : op === '/' ? 15 : 12, o.alive, -R + 6, R * 1.7, ink, bg)
    if (o.dim > 0) { c.globalAlpha = o.dim; disc(0, '#5b3a3a'); c.globalAlpha = 1 }
    if (o.lit > 0) { c.globalAlpha = o.lit * 0.3; disc(0, '#ffffff'); c.globalAlpha = 1 }
  })
}

// ---------- the ones that are alive ----------

function limbs(c: Ctx, W: number, H: number, col: string, a: Alive) {
  for (const d of [-1, 1]) {
    const y = H / 2 + 12 - Math.max(0, d * a.kick) * 9
    line(c, 13, col, () => { c.moveTo(d * W * 0.2, H / 2 - 10); c.lineTo(d * W * 0.2, y) }); ball(c, d * (W * 0.2 + 4), y + 2, 14, 8, col)
    const wave = Math.sin(a.t * 15 + d) * a.up * 5
    line(c, 12, col, () => { c.moveTo(d * (W / 2 - 4), 14); c.quadraticCurveTo(d * (W / 2 + 13), 16 - a.up * 24, d * (W / 2 + 15), 32 - a.up * 62 + wave) })
  }
}
/** Who has which eyes. No two of the ten are alike, and none of it says anything about how good a card is. */
function faceOf(c: Ctx, who: number, a: Alive, top: number, W: number, ink: string, bg: string) {
  // One big eye that shuts for joy looks like a frown, so those keep theirs open.
  const one = who === 1 || who === 15, shut = !!a.look.shut || (a.mood === 'happy' && !one), wide = a.mood === 'wow' ? 1.22 : 1
  const eye = (x: number, y: number, r: number, lid = 0) => {
    ball(c, x, y, r + 4, r + 4, ink)
    if (shut) { ball(c, x, y, r, r, bg); line(c, r * 0.36, ink, () => { const q = a.mood === 'happy' && !one ? -1 : 1; c.moveTo(x - r * 0.6, y - q * r * 0.1); c.quadraticCurveTo(x, y + q * r * 0.75, x + r * 0.6, y - q * r * 0.1) }); return }
    ball(c, x, y, r, r, '#ffffff'); const px = x + a.look.x * r * 0.4, py = y + a.look.y * r * 0.4, q = r * (a.mood === 'wow' ? 0.4 : 0.56)
    ball(c, px, py, q, q, INK); ball(c, px - q * 0.3, py - q * 0.35, q * 0.34, q * 0.34, '#ffffff')
    if (lid) { c.save(); c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.clip(); c.fillStyle = bg; c.fillRect(x - r * 2, y - r * 2, r * 4, r * (1 + lid)); c.restore(); line(c, 4, ink, () => { c.moveTo(x - r, y - r * (1 - lid)); c.lineTo(x + r, y - r * (1 - lid)) }) }
  }
  const g = W * 0.2, m = top + 27
  const tuft = (n: number, h: number) => line(c, 7, ink, () => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 9; c.moveTo(x * 0.6, top - 4); c.quadraticCurveTo(x, top - h * 0.7, x * 1.8, top - h) } })
  switch (who) {
    case 1: tuft(3, 38); eye(0, top + 2, 21 * wide); break
    case 2: eye(-g * 1.35, top, 16 * wide); eye(g * 1.35, top, 16 * wide); break
    case 3: eye(-g * 1.5, top + 4, 13 * wide); eye(g * 1.5, top + 4, 13 * wide); eye(0, top - 5, 15 * wide); break
    case 4: eye(-g, top, 14 * wide); eye(g, top, 14 * wide); for (const d of [-1, 1]) { c.strokeStyle = '#e8375f'; c.lineWidth = 6; c.beginPath(); c.roundRect(d * g - 20, top - 20, 40, 40, 9); c.stroke() } break
    case 5: eye(-g, top, 17 * wide, 0.75); eye(g, top, 17 * wide, 0.75); break
    case 6: eye(-g, top, 16 * wide); eye(g, top, 16 * wide); for (const d of [-1, 1]) line(c, 5, ink, () => { c.moveTo(d * (g + 13), top - 12); c.lineTo(d * (g + 23), top - 20); c.moveTo(d * (g + 17), top - 4); c.lineTo(d * (g + 28), top - 8) }); break
    case 7: line(c, 5, ink, () => { c.moveTo(0, top); c.lineTo(0, top - 34) }); ball(c, 0, top - 38, 9, 9, '#ff6b6b'); eye(-g, top, 15 * wide); eye(g, top, 15 * wide); break
    case 8: eye(-g * 1.02, top + 2, 22 * wide); eye(g * 1.02, top + 2, 22 * wide); break
    case 9: tuft(5, 26); eye(-g * 0.9, top + 2, 13 * wide); eye(g * 0.9, top + 2, 17 * wide); break
    case 10: c.fillStyle = '#ffc83d'; c.strokeStyle = '#d99a00'; c.lineWidth = 4; c.beginPath(); c.moveTo(-26, top - 14); c.lineTo(-30, top - 42); c.lineTo(-13, top - 28); c.lineTo(0, top - 48); c.lineTo(13, top - 28); c.lineTo(30, top - 42); c.lineTo(26, top - 14); c.closePath(); c.fill(); c.stroke(); eye(-g, top + 2, 15 * wide); eye(g, top + 2, 15 * wide); break
    case 13: eye(-g, top, 14 * wide, 0.5); eye(g, top, 14 * wide, 0.5); break
    case 14: eye(-g, top, 14 * wide); eye(g, top, 14 * wide); line(c, 6, ink, () => { for (const d of [-1, 1]) { c.moveTo(d * g - 11, top - 21); c.quadraticCurveTo(d * g, top - 31, d * g + 11, top - 21) } }); break
    case 15: eye(0, top, 19 * wide); break
    default: eye(-g, top, 14 * wide); eye(g, top, 14 * wide)
  }
  // The mouth sits between the eyes and the number, small, so the number stays the biggest thing on it.
  if (who > 10) return
  const y = m + (who === 8 || who === 1 ? 7 : 2), w = 10
  if (a.mood === 'happy' || a.mood === 'wow') { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-w, y - 3); c.quadraticCurveTo(0, y - 5, w, y - 3); c.quadraticCurveTo(w * 0.8, y + 11, 0, y + 11); c.quadraticCurveTo(-w * 0.8, y + 11, -w, y - 3); c.fill(); ball(c, 0, y + 8, 5, 3, '#ff6b8b') }
  else if (a.mood === 'no') line(c, 4.5, ink, () => { for (let i = 0; i <= 8; i++) c[i ? 'lineTo' : 'moveTo'](-w + (i / 8) * w * 2, y + Math.sin(i * 1.7) * 2.4) })
  else if (who === 9) { line(c, 8, ink, () => { c.moveTo(-17, y - 6); c.quadraticCurveTo(-9, y + 6, 0, y - 1); c.quadraticCurveTo(9, y + 6, 17, y - 6) }) }
  else if (who === 2) { line(c, 4.5, ink, () => { c.moveTo(-w, y - 2); c.quadraticCurveTo(0, y + 6, w, y - 2) }); c.fillStyle = '#ffffff'; c.fillRect(-5, y + 2, 10, 8) }
  else line(c, 4.5, ink, () => { c.moveTo(-w * 0.8, y - 2); c.quadraticCurveTo(who === 5 ? 6 : 0, y + (who === 6 ? 11 : 7), w * 0.8, y - 2) })
}

// ---------- Pi and what stands on the table ----------

export function drawHat(c: Ctx) {
  ball(c, 0, 1, 34, 8, '#3b2a8f'); c.fillStyle = '#5b45d6'; c.beginPath(); c.moveTo(-20, 0); c.lineTo(-23, -34); c.quadraticCurveTo(0, -40, 23, -34); c.lineTo(20, 0); c.quadraticCurveTo(0, 6, -20, 0); c.fill()
  ball(c, 0, -35, 23, 5, '#7b61ff'); c.fillStyle = '#ffc83d'; c.beginPath(); c.moveTo(-20.6, -3); c.lineTo(-21.6, -13); c.quadraticCurveTo(0, -8, 21.6, -13); c.lineTo(20.6, -3); c.quadraticCurveTo(0, 3, -20.6, -3); c.fill()
}
/** Pi the dealer: a bow tie, and a top hat until it throws it. */
export function drawDealer(c: Ctx, p: Pose & { swing: number }, hat: boolean) {
  drawPi(c, { ...p, smooth: hat })
  c.save(); c.translate(0, -26)
  c.fillStyle = '#5b45d6'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(d * 15, -8); c.quadraticCurveTo(d * 18, 0, d * 15, 8); c.closePath(); c.fill() } ball(c, 0, 0, 4.5, 5, '#ffc83d'); c.restore()
  if (hat) { c.save(); c.translate(3, -83); c.rotate(0.1 + Math.sin(p.t * 1.7) * 0.03); drawHat(c); c.restore() }
}
/** A chip lying flat; `r` is its radius on the screen. */
export function chip(c: Ctx, x: number, y: number, r: number, cos: number, h: number, col: string, side: string) {
  ball(c, x, y, r, r * cos, side); c.fillStyle = side; c.fillRect(x - r, y - h, r * 2, h)
  c.fillStyle = '#fffaf0'; for (const k of [-0.62, 0, 0.62]) c.fillRect(x + r * k - r * 0.13, y - h + r * cos * Math.sqrt(1 - k * k) * 0.94, r * 0.26, h)
  ball(c, x, y - h, r, r * cos, col); ball(c, x, y - h, r * 0.62, r * cos * 0.62, '#fffaf0'); ball(c, x, y - h, r * 0.5, r * cos * 0.5, col)
}
/** A board on two legs with a number on it: the one to land on, and what your line is worth. */
export function sign(c: Ctx, name: string, n: number, glow: number, dark: boolean, pop = 0) {
  for (const d of [-1, 1]) { c.fillStyle = '#9c5230'; c.fillRect(d * 30 - 4, -26, 8, 28) }
  pill(c, 0, -62, 116, 86, 18, '#9c5230'); pill(c, 0, -66, 116, 86, 18, '#c9774a'); pill(c, 0, -66, 102, 72, 12, dark ? '#fff0dc' : '#fffaf0')
  if (glow > 0) { c.globalAlpha = glow; pill(c, 0, -66, 102, 72, 12, '#ffe08a'); c.globalAlpha = 1 }
  text(c, name, 0, -91, 13, '#9c5230'); text(c, `${n}`, 0, -59, (n > 99 ? 42 : 50) + pop * 9, INK)
}
/** The bell at par, seen from the front; `ring` swings it. */
export function bell(c: Ctx, ring: number, lit: boolean) {
  c.save(); c.rotate(ring); ball(c, 0, 3, 5, 5, '#9c5230')
  c.fillStyle = '#d99a00'; c.beginPath(); c.moveTo(-25, 36); c.quadraticCurveTo(-17, 28, -16, 16); c.bezierCurveTo(-15, -2, 15, -2, 16, 16); c.quadraticCurveTo(17, 28, 25, 36); c.closePath(); c.fill()
  c.fillStyle = lit ? '#fff2b8' : '#ffc83d'; c.beginPath(); c.moveTo(-22, 33); c.quadraticCurveTo(-14, 26, -13, 16); c.bezierCurveTo(-12, 0, 11, 0, 12, 16); c.quadraticCurveTo(13, 26, 20, 33); c.closePath(); c.fill()
  ball(c, ring * -20, 38, 6, 6, '#9c5230'); c.restore()
}

// ---------- the room ----------

const DAY = { wall: ['#fff0dc', '#ffd5b0'], spot: '#ffffff55', rim: ['#d98a58', '#9c5230'], felt: '#2fc497', feltEdge: '#22a57d', print: '#ffffff30', rail: ['#f0ae7a', '#d98a58', '#b5683f'], flags: ['#ff8fb8', '#ffc83d', '#7b61ff', '#6fd3ff', '#ff6b6b'] }
const NIGHT = { wall: ['#5a3346', '#331a2a'], spot: '#ffd9a020', rim: ['#7d4a38', '#4a2a24'], felt: '#1f8467', feltEdge: '#176a52', print: '#ffffff20', rail: ['#8a5644', '#744436', '#50302a'], flags: ['#c9608a', '#c9952a', '#5b45d6', '#3f8fb5', '#b8485a'] }
export type Room = typeof DAY
export const room = (dark: boolean): Room => (dark ? NIGHT : DAY)

export function wall(c: Ctx, w: number, h: number, R: Room) {
  const g = c.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, R.wall[0]); g.addColorStop(1, R.wall[1]); c.fillStyle = g; c.fillRect(0, 0, w, h)
  ball(c, w / 2, h * 0.16, w * 0.42, h * 0.22, R.spot)
  const n = 9, sag = (k: number) => h * 0.012 + Math.sin(k * Math.PI) * h * 0.05
  line(c, 2, R.rim[1], () => { for (let i = 0; i <= 20; i++) c[i ? 'lineTo' : 'moveTo']((i / 20) * w, sag(i / 20)) })
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * w, y = sag((i + 0.5) / n), q = w * 0.03; c.fillStyle = R.flags[i % 5]; c.beginPath(); c.moveTo(x - q, y); c.lineTo(x + q, y); c.lineTo(x, y + q * 1.9); c.closePath(); c.fill() }
}
/** The long rounded place on the felt where your cards lie. */
export function strip(c: Ctx, cam: Cam, lineY: number, e: number) {
  const r = 0.95 + e, pts: { x: number; y: number }[] = []
  for (const [x, a0] of [[0.55, Math.PI / 2], [7.45, -Math.PI / 2]]) for (let i = 0; i <= 12; i++) { const a = a0 + (i / 12) * Math.PI; pts.push(cam.p(x + Math.cos(a) * r, lineY + Math.sin(a) * r)) }
  poly(c, pts)
}
/** The felt with its wooden rim, a printed line your cards lie along, and the rail your hand stands on. */
export function table(c: Ctx, cam: Cam, R: Room, lineY: number, railY: number) {
  const top = (e: number, z = 0) => {
    const pts: { x: number; y: number }[] = [], r = 3.2 + e, x1 = -1 - e, x2 = 9 + e, y1 = 0.7 - e
    pts.push(cam.p(x1, 13, z)); for (let i = 0; i <= 10; i++) { const a = Math.PI + (i / 20) * Math.PI; pts.push(cam.p(x1 + r + Math.cos(a) * r, y1 + r + Math.sin(a) * r, z)) }
    for (let i = 0; i <= 10; i++) { const a = Math.PI * 1.5 + (i / 20) * Math.PI; pts.push(cam.p(x2 - r + Math.cos(a) * r, y1 + r + Math.sin(a) * r, z)) } pts.push(cam.p(x2, 13, z))
    return pts
  }
  poly(c, top(0.5, 0)); c.fillStyle = R.rim[1]; c.fill(); poly(c, top(0.5, 0.18)); c.fillStyle = R.rim[0]; c.fill()
  poly(c, top(0.1, 0.18)); c.fillStyle = R.rim[1]; c.fill(); poly(c, top(0)); c.fillStyle = R.feltEdge; c.fill(); poly(c, top(-0.35)); c.fillStyle = R.felt; c.fill()
  strip(c, cam, lineY, 0); c.strokeStyle = R.print; c.lineWidth = cam.p(4, lineY).f * 0.07; c.stroke(); c.fillStyle = '#0000000c'; c.fill()
  // The rail in front of you.
  const band = (y1: number, z1: number, y2: number, z2: number, col: string) => { poly(c, [cam.p(-3, y1, z1), cam.p(11, y1, z1), cam.p(11, y2, z2), cam.p(-3, y2, z2)]); c.fillStyle = col; c.fill() }
  band(railY - 0.12, 0, railY + 0.6, 0, '#00000022'); band(railY, 0.32, 14, 0.32, R.rail[1]); band(railY, 0.32, railY + 0.22, 0.32, R.rail[0])
}
export function groove(c: Ctx, cam: Cam, R: Room, y: number, x1: number, x2: number) { const a = cam.p(x1, y, 0.32), b = cam.p(x2, y, 0.32); line(c, a.f * 0.2, R.rail[2], () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }) }
