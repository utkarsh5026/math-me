import { ball, INK, line, type Ctx } from '../components/chaserArt'

/**
 * Who lives in Pop's bubbles: ten kinds of small sea creature, in eight
 * colours, with their own eyes, mouth and something to wear. Each is about 48
 * wide and stands round (0, 0). Its body is a ball that can turn (`yaw`): eyes,
 * fins and tail are placed round it, so a creature that swims off really turns
 * its head. Nothing here knows the game's rules.
 */
const TAU = Math.PI * 2
export type Tone = readonly [face: string, side: string, pale: string]
export const TONES: readonly Tone[] = [
  ['#6fd3ff', '#2a8fc6', '#d8f5ff'], ['#ff9fc4', '#cf5486', '#ffe4ee'], ['#b0ea80', '#64a838', '#effbdc'], ['#c9b0ff', '#8464d8', '#f1eaff'],
  ['#55dfb4', '#16916c', '#d2f9ea'], ['#ffa76b', '#cf6426', '#ffe7d5'], ['#ff8a86', '#c84650', '#ffe0dc'],
]
/** Only golden bubbles hold a golden one, and the player can see that they are golden. */
export const GOLD: Tone = ['#ffd24d', '#cf9000', '#fff4c9']
export const KINDS = ['fish', 'crab', 'octopus', 'jelly', 'turtle', 'star', 'puffer', 'axolotl', 'narwhal', 'ray'] as const
export type Kind = (typeof KINDS)[number]
type Eyes = 'round' | 'big' | 'odd' | 'sleepy' | 'lashes' | 'dots' | 'specs'
type Mouth = 'smile' | 'kitty' | 'tooth' | 'tongue' | 'oh' | 'smirk' | 'grin'
type Wear = 'none' | 'bow' | 'freckles' | 'cap' | 'mask' | 'flower' | 'band'
const EYES: readonly Eyes[] = ['round', 'big', 'odd', 'sleepy', 'lashes', 'dots', 'specs'], MOUTHS: readonly Mouth[] = ['smile', 'kitty', 'tooth', 'tongue', 'oh', 'smirk', 'grin'], WEAR: readonly Wear[] = ['none', 'bow', 'freckles', 'none', 'cap', 'flower', 'mask', 'band']
export interface Mate { kind: Kind; tone: Tone; eyes: Eyes; mouth: Mouth; wear: Wear; crown?: boolean }
export type Mood = 'idle' | 'glad' | 'sulk' | 'press' | 'wow' | 'yawn' | 'sad'
export interface Pose {
  t: number; mood: Mood
  /** Which way it faces: 0 is you, 1.57 is off to the right. */
  yaw: number
  look: { x: number; y: number }; shut: boolean
  /** How hard it is swimming, 0 to 1. */
  swim: number
  /** Arms, fins or claws up, 0 to 1. */
  up: number
  /** It holds a number in front of itself, so its mouth and arms are behind that. */
  holds?: boolean
  /** Blown up round like a balloon, 0 to 1. */
  puff?: number
}

/** Deals creatures so that no two on the screen are the same kind until all ten have been dealt. Only these dice decide who it is. */
export function dealer(dice: () => number) {
  let kinds: Kind[] = [], tones: Tone[] = []
  const draw = <T,>(deck: T[]) => deck.splice(Math.floor(dice() * deck.length), 1)[0], any = <T,>(a: readonly T[]) => a[Math.floor(dice() * a.length)]
  return (golden: boolean): Mate => {
    if (!kinds.length) kinds = [...KINDS]
    if (!tones.length) tones = [...TONES]
    return { kind: draw(kinds), tone: golden ? GOLD : draw(tones), eyes: any(EYES), mouth: any(MOUTHS), wear: any(WEAR), crown: golden }
  }
}

/** Half the width and height of each body, where its eyes are and how far round the ball they sit. */
const SHAPE: Record<Kind, readonly [rx: number, ry: number, eye: number, gap: number]> = {
  fish: [22, 19, -8, 0.46], crab: [22, 15, -17, 0.4], octopus: [20, 20, -8, 0.42], jelly: [22, 18, -7, 0.44], turtle: [15, 13, -11, 0.5],
  star: [18, 17, -7, 0.4], puffer: [21, 20, -9, 0.52], axolotl: [23, 17, -8, 0.6], narwhal: [22, 19, -8, 0.5], ray: [19, 15, -8, 0.46],
}

const egg = (c: Ctx, x: number, y: number, rx: number, ry: number, a: number, col: string) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU); c.fill() }
/** A flat part with a darker rim, given as a path. */
const part = (c: Ctx, col: string, rim: string, go: () => void, w = 1.6) => { c.beginPath(); go(); c.fillStyle = col; c.fill(); c.strokeStyle = rim; c.lineWidth = w; c.lineJoin = 'round'; c.stroke() }
/** A solid ball: dark rim, lit face, pale belly turned to the front, and a wet shine. */
function body(c: Ctx, rx: number, ry: number, [face, side, pale]: Tone, sx: number, front: number) {
  ball(c, 0, 0, rx, ry, side); ball(c, -0.3, -1.3, rx - 1.6, ry - 2.1, face)
  if (front > 0.05) { c.globalAlpha *= 0.85; ball(c, sx * rx * 0.42, ry * 0.4, rx * 0.6 * Math.min(1, front + 0.25), ry * 0.44, pale); c.globalAlpha /= 0.85 }
}
const shine = (c: Ctx, rx: number, ry: number) => egg(c, -rx * 0.46, -ry * 0.56, rx * 0.24, ry * 0.12, -0.6, '#ffffffb8')

function eyeAt(c: Ctx, m: Mate, p: Pose, d: number, x: number, y: number, flat: number) {
  const s = m.eyes, big = p.mood === 'wow' || p.mood === 'press' ? 1.25 : 1, r = (s === 'big' ? 6 : s === 'odd' ? (d < 0 ? 6.2 : 4.2) : s === 'dots' ? 2.9 : 5) * big, w = r * flat
  if (s === 'specs') { c.strokeStyle = INK; c.lineWidth = 1.5; c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(x, y, 7.4 * flat, 7.4, 0, 0, TAU); c.fill(); c.stroke() }
  if (p.mood === 'glad') { line(c, 2.3, INK, () => { c.moveTo(x - w, y + 1.6); c.quadraticCurveTo(x, y - r * 1.1, x + w, y + 1.6) }); return }
  if (p.shut || p.mood === 'yawn') { line(c, 2, INK, () => { c.moveTo(x - w, y); c.quadraticCurveTo(x, y + r * 0.7, x + w, y) }); return }
  if (s === 'dots') { egg(c, x + p.look.x, y + p.look.y, w, r, 0, INK); egg(c, x + p.look.x - 0.8, y + p.look.y - 1, 1, 1, 0, '#fff') }
  else {
    egg(c, x, y, w + 1.1, r + 1.1, 0, INK); egg(c, x, y, w, r, 0, '#fff')
    const q = r * 0.58, px = x + p.look.x * (w - q * flat) * 0.85, py = y + p.look.y * (r - q) * 0.85
    egg(c, px, py, q * flat, q, 0, INK); egg(c, px - q * 0.3, py - q * 0.38, q * 0.34, q * 0.34, 0, '#fff')
  }
  const lid = p.mood === 'sulk' ? 0.52 : p.mood === 'sad' ? 0.3 : s === 'sleepy' ? 0.36 : 0
  if (lid && s !== 'dots') { c.save(); c.beginPath(); c.ellipse(x, y, w + 1.2, r + 1.2, 0, 0, TAU); c.clip(); c.fillStyle = m.tone[1]; c.fillRect(x - r - 2, y - r - 2, r * 2 + 4, (r * 2 + 2) * lid); c.restore() }
  if (p.mood === 'sulk') line(c, 2.2, INK, () => { c.moveTo(x + d * r * 1.1, y - r - 2.6); c.lineTo(x - d * r * 0.9, y - r + 0.6) })
  if (p.mood === 'sad' || p.mood === 'wow') line(c, 1.7, INK, () => { c.moveTo(x + d * r, y - r - 0.6); c.lineTo(x - d * r * 0.7, y - r - 3) })
  if (s === 'lashes') line(c, 1.4, INK, () => { for (const k of [0, 1]) { c.moveTo(x + d * w * (0.75 + k * 0.2), y - r * (0.75 - k * 0.45)); c.lineTo(x + d * w * (1.25 + k * 0.25), y - r * (1.35 - k * 0.6)) } })
}
function mouthAt(c: Ctx, m: Mate, p: Pose, x: number, y: number, k: number) {
  const open = (w: number, h: number, tongue = true) => { c.fillStyle = '#5a1a35'; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - w * 0.15, x + w, y); c.quadraticCurveTo(x + w * 0.8, y + h, x, y + h); c.quadraticCurveTo(x - w * 0.8, y + h, x - w, y); c.fill(); if (tongue) egg(c, x, y + h * 0.72, w * 0.5, h * 0.24, 0, '#ff7d97') }
  const curve = (w: number, dy: number) => line(c, 1.9, INK, () => { c.moveTo(x - w, y); c.quadraticCurveTo(x, y + dy, x + w, y) })
  switch (p.mood) {
    case 'glad': open(6.4 * k, 7.4); return
    case 'yawn': open(4.4 * k, 8, false); return
    case 'wow': egg(c, x, y + 2, 2.8 * k, 3.6, 0, '#5a1a35'); return
    case 'sulk': curve(4.6 * k, -4.4); return
    case 'sad': curve(3.6 * k, -3); return
    case 'press': egg(c, x, y + 1, 7.4 * k, 4.4, 0, '#ff9db4'); line(c, 1.6, '#c84a70', () => { c.moveTo(x - 5 * k, y + 1); c.lineTo(x + 5 * k, y + 1) }); return
  }
  switch (m.mouth) {
    case 'smile': curve(4.6 * k, 4.6); break
    case 'kitty': line(c, 1.8, INK, () => { c.moveTo(x - 5 * k, y); c.quadraticCurveTo(x - 2.6 * k, y + 4, x, y); c.quadraticCurveTo(x + 2.6 * k, y + 4, x + 5 * k, y) }); break
    case 'tooth': curve(4.8 * k, 4.4); c.fillStyle = '#fff'; c.fillRect(x + 0.4, y + 1.8, 2.8 * k, 3); break
    case 'tongue': curve(4.4 * k, 4); egg(c, x + 1.4 * k, y + 3.6, 2 * k, 2.4, 0, '#ff7d97'); break
    case 'oh': egg(c, x, y + 1.4, 1.9 * k, 2.3, 0, '#5a1a35'); break
    case 'smirk': line(c, 1.9, INK, () => { c.moveTo(x - 3.6 * k, y + 1.4); c.quadraticCurveTo(x + 1.6 * k, y + 3.4, x + 4.8 * k, y - 1.2) }); break
    case 'grin': open(4.8 * k, 4.8); break
  }
}
function wearing(c: Ctx, m: Mate, sx: number, top: number, rx: number) {
  const x = sx * rx * 0.3
  if (m.crown) { part(c, '#fff0a8', '#b87800', () => { c.moveTo(x - 8, top + 3); c.lineTo(x - 9.4, top - 7); c.lineTo(x - 4, top - 2.6); c.lineTo(x, top - 9); c.lineTo(x + 4, top - 2.6); c.lineTo(x + 9.4, top - 7); c.lineTo(x + 8, top + 3); c.closePath() }); egg(c, x, top - 0.4, 1.7, 1.7, 0, '#ff6b8b'); return }
  if (m.wear === 'bow') { const bx = x + rx * 0.42, by = top + 4; for (const d of [-1, 1]) part(c, '#ff5f8f', '#b52d5c', () => { c.moveTo(bx, by); c.lineTo(bx + d * 7.6, by - 4.6); c.quadraticCurveTo(bx + d * 5.6, by, bx + d * 7.6, by + 4.6); c.closePath() }, 1.2); egg(c, bx, by, 2.1, 2.1, 0, '#ffb3cb') }
  else if (m.wear === 'cap') { part(c, '#ffc83d', '#b87800', () => { c.moveTo(x - 9, top + 4); c.quadraticCurveTo(x - 8, top - 7, x, top - 7); c.quadraticCurveTo(x + 8, top - 7, x + 9, top + 4); c.closePath() }, 1.3); line(c, 2.4, '#ff6b6b', () => { c.moveTo(x - 10.4, top + 4); c.lineTo(x + 10.4, top + 4) }); egg(c, x, top - 8, 2.4, 2.4, 0, '#ff6b6b') }
  else if (m.wear === 'flower') { const fx = x - rx * 0.5, fy = top + 5; for (let i = 0; i < 5; i++) egg(c, fx + Math.cos(i * 1.257) * 3.4, fy + Math.sin(i * 1.257) * 3.4, 2.5, 2.5, 0, '#fff'); egg(c, fx, fy, 2, 2, 0, '#ffc83d') }
  else if (m.wear === 'band') line(c, 3.2, '#ff6b6b', () => { c.moveTo(-rx * 0.72, top + 5.4); c.quadraticCurveTo(0, top - 1.4, rx * 0.72, top + 5.4) })
}

/** A tail at the back of the ball: it comes into view as the creature turns. */
const tail = (c: Ctx, sx: number, rx: number, y: number, len: number, tone: Tone, wag: number, forked: boolean) => {
  const d = sx > 0 ? -1 : 1, k = Math.min(1, Math.abs(sx) * 1.15), x = d * rx * 0.86 * k, L = len * k
  if (k < 0.12) return
  c.save(); c.translate(x, y); c.rotate(wag * 0.35 * d); part(c, tone[0], tone[1], () => { c.moveTo(-d * 4, -3); c.quadraticCurveTo(d * L * 0.6, -4, d * L, -11); c.quadraticCurveTo(d * L * (forked ? 0.62 : 1.05), 0, d * L, 11); c.quadraticCurveTo(d * L * 0.6, 4, -d * 4, 3); c.closePath() }); c.restore()
}
/** A pair of side fins, one each side of the ball; the far one goes behind. */
const fins = (c: Ctx, m: Mate, p: Pose, back: boolean, sx: number, front: number, rx: number, y: number, long: number, wide: number) => {
  for (const d of [-1, 1]) {
    // Where a point a quarter turn round the ball is.
    const x = d * front, z = -d * sx
    if (z > 0.15 === back) continue
    const flap = Math.sin(p.t * (4 + p.swim * 12) + d) * (0.22 + p.swim * 0.3) - p.up * 1.1
    c.save(); c.translate(x * rx * 0.92, y); c.rotate(d * (0.35 + flap)); part(c, m.tone[0], m.tone[1], () => c.ellipse(d * long * 0.5 * (0.5 + 0.5 * Math.abs(front)), 0, long * 0.62 * (0.55 + 0.45 * Math.abs(front)), wide, 0, 0, TAU)); c.restore()
  }
}

/** Shapes that never change, built once. */
const once = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }
const SHELL = once(() => { const p = new Path2D(); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52, X = Math.cos(a) * 11, Y = Math.sin(a) * 9.6; p.moveTo(X, Y); p.lineTo(Math.cos(a + 1.047) * 11, Math.sin(a + 1.047) * 9.6); p.moveTo(X, Y); p.lineTo(Math.cos(a) * 21, Math.sin(a) * 18) } return p })
const STAR = once(() => { const p = new Path2D(), r = 23; for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * (TAU / 5), b = a - TAU / 10; if (!i) p.moveTo(Math.cos(a) * r, Math.sin(a) * r); else p.quadraticCurveTo(Math.cos(b) * r * 0.42, Math.sin(b) * r * 0.42, Math.cos(a) * r, Math.sin(a) * r) } p.closePath(); return p })
/** The puffer's spikes, for a ball 1 across. */
const SPIKES = once(() => { const p = new Path2D(); for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU, d = 0.14; p.moveTo(Math.cos(a - d) * 0.98, Math.sin(a - d) * 0.98); p.lineTo(Math.cos(a) * 1.29, Math.sin(a) * 1.29); p.lineTo(Math.cos(a + d) * 0.98, Math.sin(a + d) * 0.98) } return p })

export function drawMate(c: Ctx, m: Mate, p: Pose) {
  const S = SHAPE[m.kind], air = p.puff ?? 0, rx = S[0] + (26 - S[0]) * air, ry = S[1] + (25 - S[1]) * air, eye = S[2] + ((m.kind === 'crab' ? -20 : -12) - S[2]) * air, gap = S[3], [face, side, pale] = m.tone, { t } = p, beat = Math.sin(t * (4 + p.swim * 10)), stiff = m.kind === 'crab' || m.kind === 'star' || m.kind === 'jelly' || m.kind === 'octopus' ? 0.5 : 1
  const yaw = p.yaw * (Math.abs(p.yaw) > 1.7 ? 1 : stiff), sx = Math.sin(yaw), front = Math.cos(yaw)
  c.lineCap = 'round'
  // What is behind the body.
  switch (m.kind) {
    case 'fish':
      tail(c, sx, rx, 0, 19, m.tone, beat, true); fins(c, m, p, true, sx, front, rx, 3, 13, 5.4)
      part(c, face, side, () => { const q = -sx * 5; c.moveTo(q - 11, -14); c.quadraticCurveTo(q - 9, -27, q + 1 - sx * 5, -27.5); c.quadraticCurveTo(q + 10, -24, q + 11, -14); c.closePath() }); break
    case 'crab':
      for (const d of [-1, 1]) {
        for (let i = 0; i < 3; i++) line(c, 3, side, () => { const w = Math.sin(t * (3 + p.swim * 16) + i * 2 + d) * 1.6; c.moveTo(d * 15, 7 + i * 2); c.quadraticCurveTo(d * (23 - i * 2), 7 + i * 4, d * (24 - i * 4), 14 + i * 4 + w) })
        const ay = -9 - p.up * 13 + Math.sin(t * 3 + d) * 1.2, ax = d * 25
        line(c, 4.4, side, () => { c.moveTo(d * 17, 0); c.quadraticCurveTo(d * 27, 2, ax, ay + 5) })
        c.save(); c.translate(ax, ay); c.rotate(d * 0.25); const snap = 0.24 + Math.max(0, Math.sin(t * 2.2 + d * 2)) * 0.3
        part(c, face, side, () => { c.moveTo(0, 2); c.arc(0, 0, 8, -Math.PI / 2 + snap, -Math.PI / 2 + TAU - snap); c.closePath() }); c.restore()
      }
      for (const d of [-1, 1]) line(c, 3.4, side, () => { c.moveTo(d * 8 + sx * 4, -9); c.lineTo(d * 8.6 + sx * 6, eye + 2) }); break
    case 'octopus':
      for (let i = 0; i < 5; i++) { const x = (i - 2) * 8, w = Math.sin(t * (2.6 + p.swim * 6) + i * 1.3) * 3 - sx * p.swim * 9, y = 24 + p.swim * 4; const leg = () => { c.moveTo(x * 0.8, 9); c.quadraticCurveTo(x * 1.2, 20, x * 1.12 + w, y) }; line(c, 8.6, side, leg); line(c, 5.6, face, leg) } break
    case 'jelly': {
      for (let i = 0; i < 4; i++) line(c, 2.7, i % 2 ? pale : face, () => { const x = -13.5 + i * 9, q = -sx * p.swim * 10; c.moveTo(x, 6); for (let k = 1; k <= 4; k++) c.lineTo(x + Math.sin(t * 3 + k * 1.3 + i) * 2.6 + (q * k) / 4, 6 + k * (4.6 + p.swim)) }); break
    }
    case 'turtle': {
      for (const [d, y, k] of [[-1, -2, 1], [1, -2, 1], [-1, 14, 0.7], [1, 14, 0.7]] as const) { c.save(); c.translate(d * 17 * (0.55 + 0.45 * Math.abs(front)), y); c.rotate(d * (0.5 + (k === 1 ? -p.up * 1.2 : 0) + beat * (0.12 + p.swim * 0.4))); part(c, face, side, () => c.ellipse(d * 7 * k, 0, 10.5 * k, 5 * k, 0, 0, TAU)); c.restore() }
      const q = -sx * 7, g = 1 + air * 0.24; c.save(); c.scale(g, g); ball(c, q, 3, 24, 21.5, '#7a4a1e'); ball(c, q, 1.6, 22.4, 19.4, '#d99a55'); c.strokeStyle = '#a86a2e'; c.lineWidth = 1.7; c.translate(q, 1.6); c.stroke(SHELL()); c.restore()
      break
    }
    case 'star': {
      c.save(); c.rotate(Math.sin(t * 2) * 0.05 + sx * 0.25)
      c.lineJoin = 'round'; c.strokeStyle = side; c.lineWidth = 10; c.stroke(STAR()); c.translate(0, -0.8); c.strokeStyle = face; c.lineWidth = 7; c.stroke(STAR()); c.fillStyle = face; c.fill(STAR()); c.restore(); break
    }
    case 'puffer':
      tail(c, sx, rx, 2, 14, m.tone, beat, false); fins(c, m, p, true, sx, front, rx, 3, 10, 4.6)
      c.save(); c.scale(rx, ry); c.rotate(yaw * 0.2); c.lineJoin = 'round'; c.fillStyle = pale; c.strokeStyle = side; c.lineWidth = 0.065; c.fill(SPIKES()); c.stroke(SPIKES()); c.restore(); break
    case 'axolotl':
      tail(c, sx, rx, 3, 21, m.tone, beat, false)
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const a = -0.75 + i * 0.5 - p.up * 0.25, x = d * (rx * 0.86 - sx * d * 5), w = Math.sin(t * 2.4 + i + d) * 0.09, X = x + d * Math.cos(a + w) * 13, Y = -4 + Math.sin(a + w) * 15; line(c, 6.4, '#c23a6a', () => { c.moveTo(x, -3 + i * 3); c.lineTo(X, Y) }); line(c, 3.6, '#ff7aa6', () => { c.moveTo(x, -3 + i * 3); c.lineTo(X, Y) }) } break
    case 'narwhal':
      tail(c, sx, rx, 4, 18, m.tone, beat, true); fins(c, m, p, true, sx, front, rx, 6, 11, 5)
      part(c, '#fff6df', '#c79a4a', () => { const x = sx * 9; c.moveTo(x - 4, -15); c.lineTo(x + sx * 7, -33); c.lineTo(x + 4, -15); c.closePath() }, 1.4); line(c, 1.3, '#c79a4a', () => { const x = sx * 9; for (const k of [0.25, 0.5, 0.75]) { c.moveTo(x - 3.4 * (1 - k) + sx * 7 * k, -16 - 17 * k); c.lineTo(x + 3.4 * (1 - k) + sx * 7 * k, -18 - 17 * k) } }); break
    case 'ray': {
      const f = Math.sin(t * (2.4 + p.swim * 7)) * (4 + p.swim * 4) - p.up * 10, q = 30 * (0.62 + 0.38 * Math.abs(front))
      line(c, 2.6, side, () => { c.moveTo(-sx * 6, 12); c.quadraticCurveTo(-sx * 20 + beat * 2, 22, -sx * 30 + beat * 4, 26) })
      part(c, face, side, () => { c.moveTo(0, -17); c.quadraticCurveTo(14, -13, q, -2 + f); c.quadraticCurveTo(17, 9, 0, 17); c.quadraticCurveTo(-17, 9, -q, -2 + f); c.quadraticCurveTo(-14, -13, 0, -17); c.closePath() }, 2.2); break
    }
  }
  // The body itself: a ball for anyone who is blown up.
  if (air > 0.5) { body(c, rx, ry, m.tone, sx, front); shine(c, rx, ry) }
  else if (m.kind === 'jelly') { part(c, face, side, () => { c.moveTo(-rx, 6); c.bezierCurveTo(-rx - 2, -26, rx + 2, -26, rx, 6); for (let i = 0; i < 5; i++) c.quadraticCurveTo(rx - (i + 0.5) * (rx / 2.5), 13 + Math.sin(t * 4 + i) * 1.4, rx - (i + 1) * (rx / 2.5), 6); c.closePath() }, 2); c.globalAlpha *= 0.5; ball(c, sx * 6, 1, 15, 6, pale); c.globalAlpha /= 0.5 }
  else if (m.kind === 'star') { c.globalAlpha *= 0.8; for (const [x, y] of [[-8, 11], [8, 11], [0, 14], [-15, -5], [15, -5], [0, -18]]) egg(c, x, y, 1.6, 1.6, 0, pale); c.globalAlpha /= 0.8 }
  else if (m.kind === 'turtle') { if (front > -0.2) { c.save(); c.translate(sx * 11, -8); body(c, rx, ry, m.tone, sx, front); shine(c, rx, ry); c.restore() } }
  else if (m.kind === 'ray') { if (front > 0) { c.globalAlpha *= 0.85; ball(c, sx * 5, 5, 11, 7, pale); c.globalAlpha /= 0.85 } }
  else body(c, rx, ry, m.tone, sx, front)
  if (m.kind === 'octopus') { c.globalAlpha *= 0.6; for (const [x, y, r] of [[-11, -14, 2.2], [10, -16, 1.7], [14, -9, 1.4]]) egg(c, x, y, r, r, 0, side); c.globalAlpha /= 0.6 }
  if (air <= 0.5 && m.kind !== 'turtle' && m.kind !== 'star') shine(c, m.kind === 'ray' ? 20 : rx, ry)
  if (m.kind === 'fish' || m.kind === 'puffer' || m.kind === 'narwhal') fins(c, m, p, false, sx, front, rx, m.kind === 'narwhal' ? 6 : 3, m.kind === 'fish' ? 13 : 10, 5)
  // What it wears goes on before its face, so a hat never covers an eye.
  wearing(c, m, sx, air > 0.5 ? -ry + 1 : m.kind === 'turtle' ? -21 : m.kind === 'crab' ? -14 : m.kind === 'star' ? -21 : m.kind === 'narwhal' ? -13 : -ry - (m.kind === 'fish' ? 5 : 0) + 1, rx)
  // The face, placed round the ball.
  const ex = m.kind === 'turtle' ? sx * 11 * (1 - air) : 0, my = eye + (m.kind === 'crab' ? 14 : 10)
  if (!p.holds && front > -0.1) { c.globalAlpha *= 0.55; for (const d of [-1, 1]) { const a = d * (gap + 0.34) + yaw; if (Math.cos(a) > 0.1) egg(c, ex + Math.sin(a) * rx, eye + 7.4, 3.2 * Math.cos(a), 2.1, 0, '#ff5c8a') } c.globalAlpha /= 0.55 }
  if (m.wear === 'freckles' && front > 0.2) for (const d of [-1, 1]) for (const k of [0, 1]) egg(c, ex + Math.sin(d * (gap + 0.16 + k * 0.2) + yaw) * rx, eye + 7 - k * 2, 0.9, 0.9, 0, side)
  for (const d of [-1, 1]) { const a = d * gap + yaw, z = Math.cos(a); if (z > 0.12) eyeAt(c, m, p, d, m.kind === 'crab' ? d * 8.6 + sx * 6 : ex + Math.sin(a) * rx, eye, Math.min(1, 0.28 + z * 0.8)) }
  if (m.eyes === 'specs' && Math.abs(yaw) < 0.8) line(c, 1.5, INK, () => { c.moveTo(ex + sx * rx - 2.6, eye); c.lineTo(ex + sx * rx + 2.6, eye) })
  if (!p.holds && front > 0) mouthAt(c, m, p, ex + sx * rx * 0.94, my, Math.max(0.4, front))
}

/** Two hands over the edges of whatever it holds up. */
export function hands(c: Ctx, m: Mate, half: number, y: number) {
  for (const d of [-1, 1]) { egg(c, d * half, y, 4.6, 5.8, d * 0.25, m.tone[1]); egg(c, d * half - 0.2, y - 0.7, 3.5, 4.6, d * 0.25, m.tone[0]) }
}
/** A cream plate with a dark number or a reason on it. The words are always upright and never stretched. */
export function plate(c: Ctx, s: string, y: number, px: number, w: number, h: number, rim = '#c9a877', ink = '#2a1f5c') {
  c.fillStyle = rim; c.beginPath(); c.roundRect(-w / 2 - 1.4, y - h / 2 - 0.6, w + 2.8, h + 3, h * 0.36); c.fill()
  c.fillStyle = '#fffdf6'; c.beginPath(); c.roundRect(-w / 2, y - h / 2, w, h, h * 0.32); c.fill()
  c.font = `700 ${px}px Fredoka, Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.fillText(s, 0, y + px * 0.05)
}
