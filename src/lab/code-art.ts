import { ball, line, star, type Ctx } from '../components/chaserArt'
import { DIAL_TONE, OWLS } from '../components/CodePieces'

/** Lab: what Code's stage is drawn with. Everything is in a space 360 wide; the show scales it to the canvas. */

const INK = '#2a1f5c', TAU = Math.PI * 2
export type Look = 'padlock' | 'door' | 'swing'
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string, align: CanvasTextAlign = 'center') => { c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y + px * 0.05) }
export const pill = (c: Ctx, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

/** ✓ or ✗ as strokes, so it never depends on what a phone's font has. */
export const tick = (c: Ctx, yes: boolean, x: number, y: number, r: number, col: string) => line(c, r * 0.5, col, () => { if (yes) { c.moveTo(x - r * 0.9, y); c.lineTo(x - r * 0.2, y + r * 0.7); c.lineTo(x + r, y - r * 0.8) } else { c.moveTo(x - r * 0.75, y - r * 0.75); c.lineTo(x + r * 0.75, y + r * 0.75); c.moveTo(x + r * 0.75, y - r * 0.75); c.lineTo(x - r * 0.75, y + r * 0.75) } })

// ---------- the owls ----------

/** How each owl is built, so no two share a face. In the units of the owls on the cards today: about 60 wide, feet at 0. */
interface Build { s: number; bw: number; bh: number; hw: number; hh: number; eye: number; gap: number; pupil: number; lid: number; tuft: 'point' | 'horn' | 'none' | 'floppy' | 'odd' | 'wisp'; belly: 'scale' | 'bars' | 'spots' | 'heart' | 'fluff' | 'stripe'; mask: string }
const BUILD: readonly Build[] = [
  { s: 1, bw: 14.5, bh: 15, hw: 16.5, hh: 14.5, eye: 6.6, gap: 7.2, pupil: 3.1, lid: 0.12, tuft: 'point', belly: 'scale', mask: '#efe8ff' },
  { s: 1.06, bw: 18, bh: 14.5, hw: 19, hh: 12.5, eye: 6, gap: 7.8, pupil: 2.6, lid: 0.26, tuft: 'horn', belly: 'bars', mask: '#e3f6ff' },
  { s: 0.88, bw: 15.5, bh: 13, hw: 18, hh: 15.5, eye: 8, gap: 7.6, pupil: 5, lid: 0, tuft: 'none', belly: 'spots', mask: '#d8fbec' },
  { s: 1.02, bw: 13, bh: 16, hw: 15.5, hh: 14, eye: 7, gap: 6.8, pupil: 3.6, lid: 0, tuft: 'floppy', belly: 'heart', mask: '#fff0dc' },
  { s: 0.84, bw: 14, bh: 12.5, hw: 17.5, hh: 16, eye: 8.6, gap: 8.2, pupil: 3.4, lid: 0, tuft: 'odd', belly: 'fluff', mask: '#ffe3f4' },
  { s: 1, bw: 17, bh: 14.5, hw: 17, hh: 13.5, eye: 6.4, gap: 7.2, pupil: 2.8, lid: 0.42, tuft: 'wisp', belly: 'stripe', mask: '#f3fbdc' },
]
export interface Pose {
  /** The head: moved, tipped, and turned round the neck (radians: 0 looks at you, half a turn shows the back). */
  hx: number; hy: number; tip: number; turn: number
  lx: number; ly: number; lid: number; wide: number; glad: number; cross: number; beak: number
  /** Wings folded at the sides, lifted by so much, or spread to fly (0 to 1) with the beat's angle. */
  wl: number; wr: number; fly: number; beat: number
  /** Squash (positive is flatter), puffed up, leaning. */
  sq: number; puff: number; lean: number; feet: number
}
export const STILL: Pose = { hx: 0, hy: 0, tip: 0, turn: 0, lx: 0, ly: 0, lid: 0, wide: 0, glad: 0, cross: 0, beak: 0, wl: 0, wr: 0, fly: 0, beat: 0, sq: 0, puff: 0, lean: 0, feet: 0 }
/** How tall an owl stands, for what floats over it. */
export const tall = (j: number) => (BUILD[j].bh * 1.5 + BUILD[j].hh * 1.75) * BUILD[j].s + 6

function wing(c: Ctx, side: 1 | -1, p: Pose, b: Build, col: string, dark: string) {
  const up = side < 0 ? p.wl : p.wr
  if (p.fly < 1) {
    c.save(); c.globalAlpha = 1 - p.fly; c.translate(side * (b.bw - 2.5), -b.bh * 1.45); c.rotate(-side * up * 1.9); c.scale(side, 1)
    c.fillStyle = dark; c.beginPath(); c.moveTo(-1.5, -1.5); c.bezierCurveTo(7, 1, 7.5, 13, 1, b.bh * 1.3); c.bezierCurveTo(-1.5, 12, -3.5, 6, -1.5, -1.5); c.fill()
    line(c, 0.9, col, () => { c.moveTo(2.4, 5); c.lineTo(3, 11); c.moveTo(0.4, 7); c.lineTo(0.8, 13.5) })
    c.restore()
  }
  if (p.fly > 0) {
    c.save(); c.translate(side * (b.bw - 4), -b.bh * 1.35); c.rotate(-side * p.beat); c.scale(side * (0.4 + 0.6 * p.fly), 0.4 + 0.6 * p.fly)
    c.fillStyle = dark; c.beginPath(); c.moveTo(-2, -4); c.quadraticCurveTo(14, -13, 30, -5)
    c.quadraticCurveTo(29, 1, 24, 2); c.quadraticCurveTo(23, 7, 17, 6.5); c.quadraticCurveTo(15, 11, 9, 9); c.quadraticCurveTo(4, 12, -2, 7); c.closePath(); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(-2, -3); c.quadraticCurveTo(12, -10, 24, -5); c.quadraticCurveTo(14, 2, -2, 3); c.closePath(); c.fill()
    c.restore()
  }
}

/** An owl standing at 0, 0. Its colours, names and extras are the ones it has on the cards today. */
export function drawOwl(c: Ctx, j: number, p: Pose) {
  const b = BUILD[j], O = OWLS[j], col = O.col, dark = O.side, plump = 1 + p.puff * 0.2
  c.save(); c.scale(b.s * (1 + p.sq * 0.5) * plump, b.s * (1 - p.sq) * (1 + p.puff * 0.08)); c.rotate(p.lean)
  // Feet: they hold on when it stands and trail when it flies.
  for (const s of [-1, 1]) line(c, 2.4, '#ff9f43', () => { const x = s * 5.5, y = p.fly * 4 + (p.feet && s === Math.sign(p.feet) ? -Math.abs(p.feet) * 4 : 0); c.moveTo(x, y - 5); c.lineTo(x, y - 1); for (const q of [-3, 0, 3]) { c.moveTo(x, y - 1.5); c.lineTo(x + q, y + 0.6) } })
  c.save(); c.translate(0, -3)
  if (p.fly > 0) { wing(c, -1, p, b, col, dark); wing(c, 1, p, b, col, dark) }
  // Tail, body and belly.
  c.fillStyle = dark; c.beginPath(); c.moveTo(-6, -6); c.lineTo(-3.5, 6); c.lineTo(3.5, 6); c.lineTo(6, -6); c.fill()
  ball(c, 0, -b.bh, b.bw, b.bh, col)
  c.save(); c.beginPath(); c.ellipse(0, -b.bh, b.bw, b.bh, 0, 0, TAU); c.clip()
  ball(c, 0, -b.bh * 0.1, b.bw * 1.1, b.bh * 0.42, `${dark}55`); c.restore()
  ball(c, 0, -b.bh * 0.8, b.bw * 0.66, b.bh * 0.68, '#ffffff70')
  const y = -b.bh
  if (b.belly === 'scale') line(c, 1.1, dark, () => { for (const [x, d] of [[-5, 0], [0, 0], [-7.5, 5], [-2.5, 5], [2.5, 5]]) { c.moveTo(x, y + d + 1); c.quadraticCurveTo(x + 2.5, y + d + 4, x + 5, y + d + 1) } })
  else if (b.belly === 'bars') line(c, 1.5, dark, () => { for (const d of [-2, 2.5, 7]) { c.moveTo(-7, y + d); c.quadraticCurveTo(0, y + d + 2.5, 7, y + d) } })
  else if (b.belly === 'spots') for (const [x, d] of [[-4, 0], [3.5, -1], [0, 4.5], [-6, 6], [6, 5]]) ball(c, x, y + d + 1, 1.3, 1.5, dark)
  else if (b.belly === 'heart') { c.save(); c.translate(0, y + 2); c.fillStyle = dark; c.beginPath(); c.moveTo(0, 5); c.bezierCurveTo(-8, -1, -4, -6, 0, -2.5); c.bezierCurveTo(4, -6, 8, -1, 0, 5); c.fill(); c.restore() }
  else if (b.belly === 'fluff') line(c, 1.1, '#ffffff', () => { for (const [x, d] of [[-5, 1], [0, 3], [5, 1], [-3, 7], [3, 7]]) { c.moveTo(x - 1.6, y + d); c.lineTo(x, y + d + 2.4); c.lineTo(x + 1.6, y + d) } })
  else line(c, 1.3, dark, () => { for (const x of [-6, -2, 2, 6]) { c.moveTo(x, y - 2); c.lineTo(x * 0.85, y + 7) } })
  if (p.fly < 1) { wing(c, -1, p, b, col, dark); wing(c, 1, p, b, col, dark) }

  // ----- the head, on a neck that turns all the way round -----
  c.translate(p.hx, -b.bh * 1.72 + p.hy); c.rotate(p.tip)
  const hy = -b.hh * 0.72, sway = Math.sin(p.turn), front = Math.cos(p.turn)
  c.fillStyle = dark
  const tuft = (s: number, w: number, h: number, out: number) => { c.beginPath(); c.moveTo(s * b.hw * 0.95, hy - b.hh * 0.25); c.quadraticCurveTo(s * (b.hw * 0.9 + out), hy - b.hh * 0.9, s * (b.hw * 0.72 + out), hy - b.hh - h); c.quadraticCurveTo(s * (b.hw * 0.5), hy - b.hh * 1.02, s * (b.hw * 0.72 - w), hy - b.hh * 0.8); c.fill() }
  if (b.tuft === 'point') { tuft(-1, 9, 6, 0); tuft(1, 9, 6, 0) }
  else if (b.tuft === 'horn') { tuft(-1, 8, 3, 6); tuft(1, 8, 3, 6) }
  else if (b.tuft === 'odd') { tuft(-1, 7, 7, 1); tuft(1, 7, 1, 4) }
  else if (b.tuft === 'floppy') { tuft(-1, 8, -1, 5); tuft(1, 8, -1, 5) }
  else if (b.tuft === 'wisp') line(c, 2, '#ffffff', () => { for (const s of [-1, 1]) for (const k of [0, 1]) { c.moveTo(s * b.hw * 0.85, hy + 1 + k * 3); c.quadraticCurveTo(s * (b.hw + 2), hy + 2 + k * 3, s * (b.hw + 4.5), hy + 5 + k * 3.5) } })
  if (O.extra === 'tuft') { c.beginPath(); c.moveTo(-3, hy - b.hh + 2); c.quadraticCurveTo(-2, hy - b.hh - 9, 5, hy - b.hh - 7); c.quadraticCurveTo(1, hy - b.hh - 5, 3, hy - b.hh + 2); c.fill() }
  ball(c, 0, hy, b.hw, b.hh, col)
  ball(c, -b.hw * 0.4, hy - b.hh * 0.62, b.hw * 0.28, b.hh * 0.14, '#ffffff66')
  if (front > 0.05) {
    c.save(); c.beginPath(); c.ellipse(0, hy, b.hw, b.hh, 0, 0, TAU); c.clip(); c.translate(sway * b.hw * 0.85, 0); c.scale(0.25 + 0.75 * front, 1)
    const e = b.eye * (1 + p.wide * 0.1), ey = hy + 0.5, lid = Math.min(1, Math.max(b.lid, p.lid) * (p.wide > 0.3 && p.lid < 0.9 ? 0 : 1))
    for (const s of [-1, 1]) ball(c, s * b.gap, ey, e + 1.8, e + 1.8, b.mask)
    for (const s of [-1, 1]) {
      const x = s * b.gap
      if (p.glad > 0.5) line(c, 1.9, INK, () => { c.moveTo(x - e * 0.62, ey + 1.5); c.quadraticCurveTo(x, ey - e * 0.75, x + e * 0.62, ey + 1.5) })
      else {
        ball(c, x, ey, e, e, '#ffffff')
        const r = b.pupil * (1 - p.wide * 0.28), room = e - r - 0.3, px = x + p.lx * room, py = ey + p.ly * room
        ball(c, px, py, r, r, INK); ball(c, px + r * 0.34, py - r * 0.38, r * 0.32, r * 0.32, '#ffffff')
        if (lid > 0.02) { c.save(); c.beginPath(); c.ellipse(x, ey, e + 0.4, e + 0.4, 0, 0, TAU); c.clip(); c.fillStyle = col; c.fillRect(x - e - 1, ey - e - 1, e * 2 + 2, (e * 2 + 1) * lid + 0.6); c.restore(); if (lid > 0.85) line(c, 1.5, INK, () => { c.moveTo(x - e * 0.6, ey + e * 0.45); c.quadraticCurveTo(x, ey + e * 0.85, x + e * 0.6, ey + e * 0.45) }); else line(c, 1.1, dark, () => { c.moveTo(x - e * 0.9, ey - e - 0.4 + (e * 2 + 1) * lid); c.lineTo(x + e * 0.9, ey - e - 0.4 + (e * 2 + 1) * lid) }) }
      }
      if (O.extra === 'glasses') line(c, 1.2, INK, () => { c.moveTo(x + e + 1.2, ey); c.arc(x, ey, e + 1.2, 0, TAU) })
      if (j === 3 && p.glad < 0.5) line(c, 1.1, INK, () => { for (const q of [0.2, 0.6]) { c.moveTo(x + s * e * Math.cos(q), ey - e * Math.sin(q)); c.lineTo(x + s * (e + 2.6) * Math.cos(q), ey - (e + 2.6) * Math.sin(q)) } })
      const br = Math.max(p.cross, O.extra === 'brows' ? 0.55 : 0)
      if (br > 0.1 && p.glad < 0.5) line(c, O.extra === 'brows' ? 3.2 : 2.2, INK, () => { c.moveTo(x + s * e, ey - e * 0.95 - br * 1.6); c.lineTo(x - s * e * 0.7, ey - e * 0.95 + br * 2.4) })
      if (j === 5) line(c, 2.6, '#ffffff', () => { c.moveTo(x - s * 3, ey - e - 0.6); c.quadraticCurveTo(x + s * 3, ey - e - 3, x + s * 7, ey - e + 1.4) })
    }
    if (O.extra === 'glasses') line(c, 1.2, INK, () => { c.moveTo(-b.gap + e + 1.2, ey - 0.6); c.lineTo(b.gap - e - 1.2, ey - 0.6) })
    if (O.extra === 'blush' || p.glad > 0.5) for (const s of [-1, 1]) ball(c, s * (b.gap + e * 0.72), ey + e * 0.95, 2.7, 1.6, '#ff7faecc')
    // The beak: two halves, so it can hoot, tut and yawn.
    const by = ey + e * 0.55, o = p.beak * 3.4
    if (o > 0.4) { c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-2.6, by + 1); c.lineTo(2.6, by + 1); c.lineTo(0, by + 4 + o); c.fill(); c.fillStyle = '#d9761a'; c.beginPath(); c.moveTo(-2.2, by + 1.6 + o * 0.6); c.quadraticCurveTo(0, by + 6.5 + o, 2.2, by + 1.6 + o * 0.6); c.fill() }
    c.fillStyle = '#ffa53d'; c.strokeStyle = '#d9761a'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-3.2, by); c.quadraticCurveTo(0, by - 2, 3.2, by); c.quadraticCurveTo(1.4, by + 3, 0, by + 5.4 - o * 0.4); c.quadraticCurveTo(-1.4, by + 3, -3.2, by); c.fill(); c.stroke()
    c.restore()
  }
  if (O.extra === 'nightcap') { c.fillStyle = '#7b61ff'; c.beginPath(); c.moveTo(-b.hw * 0.86, hy - b.hh * 0.45); c.quadraticCurveTo(-2, hy - b.hh * 2.1, b.hw * 1.05, hy - b.hh * 0.95); c.quadraticCurveTo(b.hw * 0.8, hy - b.hh * 0.75, b.hw * 0.86, hy - b.hh * 0.45); c.quadraticCurveTo(0, hy - b.hh * 0.95, -b.hw * 0.86, hy - b.hh * 0.45); c.fill(); line(c, 3, '#ffffff', () => { c.moveTo(-b.hw * 0.84, hy - b.hh * 0.45); c.quadraticCurveTo(0, hy - b.hh * 0.98, b.hw * 0.84, hy - b.hh * 0.45) }); ball(c, b.hw * 1.1, hy - b.hh * 0.85, 3, 3, '#ffffff') }
  if (O.extra === 'flower') { c.save(); c.translate(-b.hw * 0.68, hy - b.hh * 0.72); for (let k = 0; k < 5; k++) { c.rotate(TAU / 5); ball(c, 0, -3.2, 2.1, 3, '#ffffff') } ball(c, 0, 0, 2, 2, '#ffc83d'); c.restore() }
  c.restore(); c.restore()
}

/** What hangs about an owl: a z when it sleeps, dots when it thinks, a mark when it gasps. */
export function drawAir(c: Ctx, k: 'zzz' | 'think' | 'gasp', j: number, t: number, ink: string) {
  const y = -tall(j)
  if (k === 'zzz') for (const n of [0, 1]) { const q = (t * 0.5 + n * 0.5) % 1; c.globalAlpha = Math.sin(q * Math.PI); text(c, 'z', 15 + q * 8, y - q * 16 + 6, 9 + q * 5, ink) }
  else if (k === 'think') for (const n of [0, 1, 2]) { c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 6 - n * 0.7)); ball(c, 17 + n * 5, y + 8 - n * 4, 1.6 + n * 0.5, 1.6 + n * 0.5, ink) }
  else text(c, '!', 18, y + 2, 15, '#ff5a5a')
  c.globalAlpha = 1
}

// ---------- barrels ----------

/** A barrel: this wide, its window this high either way, its radius, and how far round one digit is. */
export const BAR = { w: 56, hh: 45, R: 49, step: 0.85 }
/** How far a finger goes for one digit. */
export const CELL = BAR.R * BAR.step
const SS = 3
/** The barrel's skin, unrolled: five digits, a groove between each two and a grip along both rims. */
export function barrelSkin(make: (w: number, h: number) => HTMLCanvasElement, i: number): HTMLCanvasElement {
  const cv = make(Math.ceil(BAR.w * SS), Math.ceil(CELL * 5 * SS)), c = cv.getContext('2d')!, [face, side] = DIAL_TONE[i]
  c.scale(SS, SS); c.fillStyle = face; c.fillRect(0, 0, BAR.w, CELL * 5)
  for (let d = 0; d < 5; d++) {
    const y = d * CELL
    for (const s of [0, 1]) for (let k = 0; k < 5; k++) pill(c, s ? BAR.w - 5 : 0, y + (k + 0.2) * (CELL / 5), 5, CELL / 5 - 3.4, 1.6, side)
    // Half of each groove is at the top of one digit and half at the bottom of the last, so the ends join up.
    c.fillStyle = side; c.fillRect(6, y, BAR.w - 12, 1.3); c.fillRect(6, y + CELL - 1.3, BAR.w - 12, 1.3); c.fillStyle = '#ffffff80'; c.fillRect(6, y + 1.3, BAR.w - 12, 1.2)
    text(c, `${d + 1}`, BAR.w / 2, y + CELL / 2 + 0.5, 41, INK)
  }
  return cv
}
/** The light on a barrel, painted once: dark where it turns away, a shine above the middle. */
export function barrelLight(make: (w: number, h: number) => HTMLCanvasElement): HTMLCanvasElement {
  const cv = make(BAR.w * 2, BAR.hh * 4), c = cv.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, BAR.hh * 4)
  for (const [at, col] of [[0, 'rgba(30,14,50,.82)'], [0.13, 'rgba(30,14,50,.46)'], [0.3, 'rgba(30,14,50,.06)'], [0.36, 'rgba(255,255,255,.3)'], [0.42, 'rgba(255,255,255,.05)'], [0.68, 'rgba(30,14,50,.03)'], [0.86, 'rgba(30,14,50,.42)'], [1, 'rgba(30,14,50,.86)']] as const) g.addColorStop(at, col)
  c.fillStyle = g; c.fillRect(0, 0, BAR.w * 2, BAR.hh * 4); return cv
}
/** A barrel in its window, its middle at x, y. `rot` is the digit in front, counted from 0, and may be between two. */
export function drawBarrel(c: Ctx, x: number, y: number, rot: number, skin: HTMLCanvasElement, light: HTMLCanvasElement, slot: string, glow?: { col: string; a: number }) {
  const { w, hh, R } = BAR, total = CELL * 5
  if (glow && glow.a > 0.01) { c.globalAlpha = glow.a; pill(c, x - w / 2 - 7, y - hh - 7, w + 14, hh * 2 + 14, 14, glow.col); c.globalAlpha = 1 }
  pill(c, x - w / 2 - 3.5, y - hh - 3.5, w + 7, hh * 2 + 7, 11, slot)
  c.save(); c.beginPath(); c.roundRect(x - w / 2, y - hh, w, hh * 2, 8); c.clip()
  const n = 30, h = (hh * 2) / n
  for (let k = 0; k < n; k++) {
    // Each strip of the window shows the bit of skin that the barrel has turned there.
    const y0 = -hh + k * h, a0 = Math.asin(y0 / R), a1 = Math.asin(Math.min(1, (y0 + h) / R)), v = (((a0 * R + (rot + 0.5) * CELL) % total) + total) % total, len = (a1 - a0) * R
    const near = 0.93 + 0.07 * Math.cos((a0 + a1) / 2), sw = w * near
    const cut = Math.min(len, total - v)
    c.drawImage(skin, 0, v * SS, w * SS, cut * SS, x - sw / 2, y + y0, sw, h * (cut / len) + 0.5)
    if (cut < len - 0.001) c.drawImage(skin, 0, 0, w * SS, (len - cut) * SS, x - sw / 2, y + y0 + h * (cut / len), sw, h * (1 - cut / len) + 0.5)
  }
  c.drawImage(light, x - w / 2, y - hh, w, hh * 2); c.restore()
  // Which way it turns.
  for (const s of [-1, 1]) line(c, 2.4, '#ffffffe6', () => { const q = y + s * (hh - 3.5); c.moveTo(x - 5.5, q - s * 3); c.lineTo(x, q); c.lineTo(x + 5.5, q - s * 3) })
}
/** ▲ ■ ● as shapes, drawn on a small plate so every dial has its sign. */
export function sign(c: Ctx, i: number, x: number, y: number) {
  ball(c, x, y, 9, 9, '#fff8e8'); c.fillStyle = DIAL_TONE[i][1]
  c.beginPath(); if (i === 0) { c.moveTo(x, y - 5.6); c.lineTo(x + 5.6, y + 4.2); c.lineTo(x - 5.6, y + 4.2) } else if (i === 1) c.roundRect(x - 4.4, y - 4.4, 8.8, 8.8, 1.5); else c.arc(x, y, 5.2, 0, TAU)
  c.closePath(); c.fill()
}

// ---------- places ----------

export interface Paint { sky: [string, string]; far: string; mid: string; ground: string; bark: string; barkLit: string; barkDark: string; leaf: string; leaf2: string; ink: string; tag: string; tagInk: string; bubble: string; dark: boolean }
/** Never a dark blue: the evenings are plum, moss and rose. */
export const paintOf = (look: Look, dark: boolean): Paint => {
  const wood = dark ? { bark: '#8a5a44', barkLit: '#ab7657', barkDark: '#5c3a30' } : { bark: '#a86f4a', barkLit: '#cb9468', barkDark: '#7a4c33' }
  const same = { ...wood, ink: dark ? '#fff1dc' : INK, tag: dark ? '#f3dcb4' : '#fff6e2', tagInk: '#4a2f22', bubble: '#ffffff', dark }
  if (look === 'padlock') return { ...same, sky: dark ? ['#4a2b4d', '#c26a5c'] : ['#ffe9c7', '#ffd0b0'], far: dark ? '#7d4456' : '#ffc199', mid: dark ? '#5d3548' : '#f7a985', ground: dark ? '#43283a' : '#e88f6c', leaf: dark ? '#6f8f4a' : '#8fc65a', leaf2: dark ? '#55743c' : '#6fae48' }
  if (look === 'door') return { ...same, sky: dark ? ['#26382c', '#56704a'] : ['#e9f8d8', '#c5ebc0'], far: dark ? '#33503a' : '#a9dca6', mid: dark ? '#2b4431' : '#8ccc90', ground: dark ? '#223628' : '#6fb878', leaf: dark ? '#7aa352' : '#7cc25a', leaf2: dark ? '#5c8542' : '#5da948' }
  return { ...same, sky: dark ? ['#4d2f55', '#a65f86'] : ['#ffe4f1', '#e3f4ff'], far: dark ? '#6d4170' : '#ffffff', mid: dark ? '#5a3560' : '#fff4fa', ground: dark ? '#8a5078' : '#ffd3e6', leaf: dark ? '#d67fae' : '#ff9ecb', leaf2: dark ? '#b8608f' : '#ff83ba' }
}
const leaf = (c: Ctx, x: number, y: number, r: number, a: number, col: string, vein: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.5, -r * 0.55, r, 0); c.quadraticCurveTo(r * 0.5, r * 0.55, 0, 0); c.fill(); line(c, 0.9, vein, () => { c.moveTo(r * 0.15, 0); c.lineTo(r * 0.8, 0) }); c.restore() }

/** The view behind everything, painted once. */
export function backdrop(c: Ctx, look: Look, P: Paint, W: number, H: number) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H)
  const hill = (y: number, a: number, f: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 6) c.lineTo(x, y + Math.sin(x * f + a) * 11); c.lineTo(W, H); c.fill() }
  if (look === 'padlock') {
    ball(c, 282, 66, 34, 34, P.dark ? '#ffcf8a' : '#fff6d8'); ball(c, 282, 66, 46, 46, P.dark ? '#ffcf8a22' : '#fff6d866')
    hill(210, 0.4, 0.021, P.far); hill(262, 2.2, 0.026, P.mid); hill(326, 1, 0.012, P.ground)
    for (const [x, y, s] of [[34, 250, 1], [66, 262, 0.7], [326, 252, 0.9]] as const) { c.fillStyle = P.barkDark; c.fillRect(x - 2 * s, y, 4 * s, 22 * s); ball(c, x, y - 6 * s, 15 * s, 19 * s, P.dark ? '#4d5a35' : '#a3cf6b') }
  } else if (look === 'door') {
    for (const [x, w] of [[22, 18], [58, 11], [304, 13], [340, 20]] as const) { c.fillStyle = P.far; c.fillRect(x - w / 2, 0, w, H) }
    for (let k = 0; k < 9; k++) ball(c, k * 46 - 4, 14 + (k % 3) * 9, 40, 30, P.mid)
    hill(318, 0, 0.02, P.ground)
    for (const x of [18, 40, 322, 344]) line(c, 2.4, P.leaf2, () => { for (const a of [-0.6, -0.2, 0.2, 0.6]) { c.moveTo(x, H); c.quadraticCurveTo(x + a * 10, H - 22, x + a * 30, H - 34 + Math.abs(a) * 12) } })
    for (const [x, y] of [[44, 330], [318, 336]]) { c.fillStyle = '#fff3e0'; c.fillRect(x - 3, y - 8, 6, 14); c.fillStyle = '#ff7d6b'; c.beginPath(); c.ellipse(x, y - 8, 11, 8, 0, Math.PI, 0); c.fill(); ball(c, x - 4, y - 12, 1.8, 1.6, '#ffffff'); ball(c, x + 4, y - 11, 1.5, 1.3, '#ffffff') }
  } else {
    const cloud = (x: number, y: number, s: number, col: string) => { for (const [dx, dy, r] of [[-22, 4, 15], [-6, -5, 20], [14, -1, 17], [30, 6, 11]]) ball(c, x + dx * s, y + dy * s, r * s, r * s * 0.8, col) }
    cloud(70, 190, 1, P.far); cloud(300, 150, 0.8, P.far); cloud(40, 320, 1.6, P.mid); cloud(180, 346, 2, P.mid); cloud(320, 322, 1.7, P.mid)
    if (P.dark) for (const [x, y] of [[30, 34], [90, 18], [150, 40], [230, 22], [300, 44], [338, 20]]) { c.save(); c.translate(x, y); star(c, 3, '#ffe3a8'); c.restore() }
  }
}

/** The branch: thick at its root, bent as `at` says, with leaves that swing a little behind it. */
export function drawBranch(c: Ctx, look: Look, P: Paint, at: (x: number) => number, t: number) {
  // How thick it is along its length.
  const thick = (x: number) => (look === 'padlock' ? 11 - x * 0.021 : look === 'door' ? 5 + 8 * Math.exp(-(((x - 180) / 120) ** 2)) : 7 + Math.abs(x - 180) * 0.022)
  const x0 = look === 'door' ? 8 : -6, x1 = look === 'swing' ? 366 : look === 'door' ? 352 : 350, step = 8
  const edge = (s: number, from: number, to: number) => { for (let x = from; s > 0 ? x <= to : x >= to; x += step * s) c.lineTo(x, at(x) + (s > 0 ? -thick(x) * 0.5 : thick(x) * 0.62) + 5) }
  const spots: [number, number, number][] = look === 'padlock' ? [[338, 2.6, 0.4], [346, 0.2, 0], [350, -0.7, 0.2], [66, 1.9, 0.5], [148, 1.2, 0.3], [222, 1.9, 0.6]] : look === 'door' ? [[12, 3.4, 0.2], [10, 2.5, 0.5], [70, 1.9, 0.4], [350, -0.2, 0.1], [350, 0.8, 0.5], [292, 1.2, 0.3]] : [[24, 1.9, 0.2], [70, 1.2, 0.4], [146, 1.9, 0.1], [214, 1.2, 0.5], [296, 1.8, 0.3], [338, 1.1, 0.2]]
  for (const [x, a, q] of spots) for (const k of [-0.42, 0, 0.42]) leaf(c, x, at(x) + 6, 17 - Math.abs(k) * 7, a + k * 1.5 + Math.sin(t * 1.4 + q * 9) * 0.07 + (at(x) - at(Math.max(0, x - 30))) * 0.01, k ? P.leaf : P.leaf2, P.leaf2)
  c.fillStyle = P.bark; c.beginPath(); c.moveTo(x0, at(x0)); edge(1, x0, x1); edge(-1, x1, x0); c.closePath(); c.fill()
  line(c, 2.6, P.barkLit, () => { for (let x = x0 + 6; x <= x1 - 8; x += step) c[x === x0 + 6 ? 'moveTo' : 'lineTo'](x, at(x) + 7 - thick(x) * 0.42) })
  line(c, 1.5, P.barkDark, () => { for (const x of [40, 96, 170, 232, 300]) { c.moveTo(x, at(x) + 6); c.lineTo(x + 15, at(x + 15) + 6.6) } })
}

// ---------- the locks ----------

/** Where the middles of the three barrels are, how high the lock's top is, and what you pull. */
export const PLACE: Record<Look, { xs: [number, number, number]; y: number; top: number; handle: [number, number]; perch: [number, number] }> = {
  padlock: { xs: [104, 170, 236], y: 252, top: 184, handle: [296, 248], perch: [307, 226] },
  door: { xs: [97, 163, 229], y: 262, top: 174, handle: [285, 262], perch: [285, 244] },
  swing: { xs: [114, 180, 246], y: 246, top: 191, handle: [322, 262], perch: [312, 238] },
}
const BRASS = { face: '#f5b042', lit: '#ffd98a', side: '#bd7420', deep: '#8a4f17' }, SLOT = '#4a2536'
const screw = (c: Ctx, x: number, y: number) => { ball(c, x, y, 3.6, 3.6, BRASS.side); ball(c, x - 0.5, y - 0.6, 2.7, 2.7, BRASS.lit); line(c, 1, BRASS.deep, () => { c.moveTo(x - 2, y - 2); c.lineTo(x + 1.4, y + 1) }) }

/** The padlock's bow, over the branch: popped up by `up`, then swung round its left leg by `turn`. */
export function drawBow(c: Ctx, up: number, turn: number) {
  const { top } = PLACE.padlock, x = 122, w = 96 * Math.cos(turn), y = top + 8 - up, high = 100
  const go = () => { c.moveTo(x, y + up); c.lineTo(x, y - high + 40); c.bezierCurveTo(x, y - high - 10, x + w, y - high - 10, x + w, y - high + 40); c.lineTo(x + w, y) }
  line(c, 15, '#8d7f96', go); line(c, 11, '#c9bfd2', go)
  c.save(); c.translate(-2.4, -1); line(c, 3, '#f3eef8', go); c.restore()
}
export function drawPadlock(c: Ctx, pull: number, hit: number) {
  const x = 56, y = PLACE.padlock.top, w = 228, h = 142
  drawLever(c, pull, hit)
  pill(c, x, y + 7, w, h, 30, BRASS.deep); pill(c, x, y, w, h, 30, BRASS.side); pill(c, x, y - 4, w, h - 3, 30, BRASS.face)
  pill(c, x + 18, y + 1, w - 60, 6, 3, BRASS.lit); pill(c, x + 10, y + 22, 5, 54, 2.5, '#ffffff66')
  pill(c, 112, y - 9, 20, 9, 4, BRASS.side); pill(c, 208, y - 9, 20, 9, 4, BRASS.side)
  screw(c, x + 16, y + h - 19); screw(c, x + w - 16, y + h - 19); screw(c, x + w - 16, y + 14)
}
/** The lever at the padlock's side. */
function drawLever(c: Ctx, pull: number, hit: number) {
  const [x, y] = PLACE.padlock.handle, a = -1.05 + pull * 1.75 + hit
  pill(c, 270, y - 15, 24, 30, 8, BRASS.deep)
  c.save(); c.translate(x - 8, y); c.rotate(a); line(c, 11, '#8d7f96', () => { c.moveTo(0, 0); c.lineTo(30, 0) }); line(c, 7, '#ded6e6', () => { c.moveTo(0, -1); c.lineTo(30, -1) }); ball(c, 34, 0, 11, 11, '#c23b4b'); ball(c, 33, -1.6, 10, 9.6, '#ff6b6b'); ball(c, 29.5, -5, 3, 2.4, '#ffffffb0'); c.restore()
  ball(c, x - 8, y, 9, 9, BRASS.side); ball(c, x - 9, y - 1, 7, 7, BRASS.lit)
}

/** The trunk the door is in, painted once. */
export function drawTrunk(c: Ctx, P: Paint, H: number) {
  c.fillStyle = P.bark; c.beginPath(); c.moveTo(66, 92); c.bezierCurveTo(48, 170, 44, 260, 12, H + 4); c.lineTo(348, H + 4); c.bezierCurveTo(316, 260, 312, 170, 294, 92); c.quadraticCurveTo(180, 74, 66, 92); c.fill()
  c.fillStyle = P.barkDark; c.beginPath(); c.moveTo(294, 92); c.bezierCurveTo(312, 170, 316, 260, 348, H + 4); c.lineTo(322, H + 4); c.bezierCurveTo(302, 260, 298, 170, 280, 91); c.fill()
  line(c, 3, P.barkLit, () => { c.moveTo(74, 124); c.bezierCurveTo(62, 200, 58, 270, 38, 336) })
  line(c, 2, P.barkDark, () => { c.moveTo(86, 112); c.quadraticCurveTo(120, 122, 118, 142); c.moveTo(262, 112); c.quadraticCurveTo(244, 128, 250, 144); c.moveTo(50, 262); c.lineTo(44, 306) })
}
const arch = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + w * 0.24, y); c.lineTo(x + w * 0.76, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h); c.closePath() }
export const DOOR = { x: 50, y: 176, w: 260, h: 180 }
/** The hole in the trunk: a frame, a warm room, and whoever lives there. `up` is how far the owlet has come up. */
export function drawHollow(c: Ctx, P: Paint, up: number, t: number, glad: number) {
  const { x, y, w, h } = DOOR
  c.fillStyle = P.barkDark; arch(c, x - 9, y - 7, w + 18, h + 20, 46); c.fill(); c.fillStyle = P.barkLit; arch(c, x - 6, y - 5, w + 12, h + 20, 44); c.fill()
  if (up <= 0) return
  c.fillStyle = '#ffb35c'; arch(c, x, y, w, h, 40); c.fill(); ball(c, 180, 290, 104, 82, '#ffd27a'); ball(c, 180, 296, 70, 58, '#ffe9ae')
  // A shelf of books, a lamp, and the nest.
  for (const [bx, bh, col] of [[74, 34, '#ff6b6b'], [84, 40, '#7b61ff'], [95, 30, '#22c493'], [104, 37, '#ffffff'], [262, 38, '#6fd3ff'], [273, 31, '#ff8fb8'], [283, 36, '#7b61ff']] as const) pill(c, bx, 246 - bh, 9, bh, 2, col)
  pill(c, 68, 246, 52, 5, 2, '#a86f4a'); pill(c, 254, 246, 46, 5, 2, '#a86f4a')
  const by = 326 - up * 32
  c.save(); c.translate(180, by); c.scale(1.5, 1.5); owlet(c, t, glad); c.restore()
  c.fillStyle = '#c98a4b'; c.beginPath(); c.ellipse(180, 334, 66, 24, 0, 0, TAU); c.fill(); line(c, 3, '#8a5a34', () => { for (let k = -5; k <= 5; k++) { c.moveTo(180 + k * 11 - 12, 330 + (k % 2) * 4); c.quadraticCurveTo(180 + k * 11, 338, 180 + k * 11 + 14, 328 - (k % 2) * 3) } })
}
/** A newly hatched owl with half its egg for a hat. */
function owlet(c: Ctx, t: number, glad: number) {
  const f = Math.sin(t * 16) * glad
  for (const s of [-1, 1]) { c.save(); c.translate(s * 15, -10); c.rotate(-s * (0.5 + f * 0.8 + glad * 0.5)); ball(c, s * 5, 2, 8, 4, '#e6d3f5'); c.restore() }
  ball(c, 0, -8, 17, 16, '#f7ecff'); ball(c, 0, -3, 10, 9, '#ffffff'); ball(c, 0, -22, 16, 14, '#f7ecff')
  for (const s of [-1, 1]) { ball(c, s * 6.6, -21, 6.8, 6.8, '#ffffff'); if (glad > 0.6) line(c, 1.8, INK, () => { c.moveTo(s * 6.6 - 4, -19.5); c.quadraticCurveTo(s * 6.6, -25, s * 6.6 + 4, -19.5) }); else { ball(c, s * 6.6, -21, 4.6, 4.6, INK); ball(c, s * 6.6 + 1.6, -23, 1.6, 1.6, '#ffffff') } ball(c, s * 12, -15, 2.8, 1.7, '#ff8fb8cc') }
  c.fillStyle = '#ffa53d'; c.beginPath(); c.moveTo(-2.8, -18); c.lineTo(2.8, -18); c.lineTo(0, -13 - glad); c.fill()
  c.fillStyle = '#fff6e2'; c.beginPath(); c.moveTo(-14, -30); c.bezierCurveTo(-13, -46, 13, -46, 14, -30); c.lineTo(9, -34); c.lineTo(5, -29); c.lineTo(0, -34); c.lineTo(-5, -29); c.lineTo(-9, -34); c.closePath(); c.fill()
  ball(c, 4, -39, 1.7, 1.7, '#c9b8ff'); ball(c, -5, -37, 1.4, 1.4, '#c9b8ff')
}
/** The door itself, shut: planks, iron, a plate for the barrels and a ring to pull. */
export function drawDoor(c: Ctx, dark: boolean, pull: number, hit: number) {
  const { x, y, w, h } = DOOR
  c.fillStyle = '#8d3f2f'; arch(c, x, y, w, h, 40); c.fill(); c.save(); c.clip(); c.fillStyle = dark ? '#c25a44' : '#e0705a'; c.fillRect(x, y, w, h)
  line(c, 2, '#8d3f2f', () => { for (let k = 1; k < 6; k++) { c.moveTo(x + (k * w) / 6, y); c.lineTo(x + (k * w) / 6, y + h) } }); c.fillStyle = '#ffffff2e'; c.fillRect(x, y, w, 5); c.fillRect(x, y, 5, h)
  c.restore()
  for (const q of [236, 334]) { pill(c, x - 4, q - 6, 26, 13, 5, '#5d4a63'); pill(c, x - 4, q - 7, 26, 11, 5, '#8d7f96') }
  pill(c, 58, 204, 210, 118, 20, BRASS.side); pill(c, 58, 200, 210, 118, 20, BRASS.face); pill(c, 72, 204, 150, 4, 2, BRASS.lit)
  const [rx, ry] = PLACE.door.handle
  c.save(); c.translate(rx, ry - 12); ball(c, 0, 1, 9, 9, '#5d4a63'); ball(c, 0, -1, 8, 8, '#c9bfd2'); c.rotate(pull * -1.5 + hit); line(c, 7, '#5d4a63', () => c.arc(0, 15, 13, 0, TAU)); line(c, 4, '#ded6e6', () => c.arc(0, 14.4, 13, 0, TAU)); c.restore()
}

/** The swing: a long round lock between two caps, on two ropes. `gap` pulls the caps apart. Its middle is at 0, 0. */
export function drawTube(c: Ctx, gap: number, P: Paint) {
  const cap = (s: 1 | -1) => { c.save(); c.translate(s * (108 + gap), 0); c.scale(s, 1); pill(c, -14, -54, 34, 112, 13, BRASS.deep); pill(c, -14, -56, 34, 108, 13, BRASS.side); pill(c, -14, -56, 28, 104, 13, BRASS.face); pill(c, -9, -46, 5, 70, 2.5, BRASS.lit); ball(c, 22, 0, 8, 22, BRASS.side); ball(c, 20, -1, 7, 20, BRASS.face); c.restore() }
  // The rod inside, seen when the caps come away.
  pill(c, -112 - gap, -9, 224 + gap * 2, 18, 8, P.barkDark); pill(c, -112 - gap, -8, 224 + gap * 2, 6, 3, P.barkLit)
  pill(c, -100, -51, 200, 104, 14, BRASS.deep); pill(c, -100, -53, 200, 102, 14, BRASS.side); pill(c, -100, -53, 200, 12, 8, BRASS.face)
  cap(-1); cap(1)
}
/** The cord with an acorn on it, that you pull. */
export function drawCord(c: Ctx, x: number, y: number, pull: number, hit: number) {
  const q = y + 24 + pull * 26 + hit * 30
  line(c, 3, '#8a5a34', () => { c.moveTo(x, y); c.lineTo(x, q) }); ball(c, x, q + 13, 10, 13, '#b8743a'); ball(c, x - 3, q + 11, 3, 6, '#e0a566'); c.fillStyle = '#6d4426'; c.beginPath(); c.ellipse(x, q + 6, 12, 8, 0, Math.PI, 0); c.fill()
}
export { SLOT }
