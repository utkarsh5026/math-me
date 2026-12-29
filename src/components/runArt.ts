import { ball, drawSweet, eye, line, mouth, star, type Ctx, type Look, type Mood } from './chaserArt'
import { makeCanvas } from './show/stage'

/**
 * What the drill strips are drawn with: Pi as a runner seen from the side a
 * little, with legs that bend and a headband that streams, the things it jumps
 * over, the crowd, and what grows beside the track. A runner stands with its
 * feet at (0, 0), runs to the right and is about 100 units tall.
 */

// ---------- limbs ----------
export type Stance = 'run' | 'leap' | 'star' | 'tuck' | 'sit' | 'stand'
/** Near foot, far foot, near hand, far hand: x and y of each. */
export type Limbs = number[]

/** Where hands and feet belong. `beat` is the stride in radians, `gait` how hard it runs (0 stands, 1 flat out). */
export function limbs(s: Stance, beat: number, gait: number): Limbs {
  switch (s) {
    case 'run': {
      const foot = (a: number) => [2 + Math.cos(a) * 21 * gait, -Math.max(0, -Math.sin(a)) * 17 * gait], sw = Math.cos(beat) * gait
      const [ax, ay] = foot(beat), [bx, by] = foot(beat + Math.PI)
      return [ax - 7 * (1 - gait), ay, bx + 7 * (1 - gait), by, -12 - sw * 19, -26 - Math.abs(sw) * 7, 27 + sw * 13, -27 - Math.max(0, sw) * 11]
    }
    case 'leap': return [-27, -13, 31, -17, -34, -44, 47, -56]
    case 'star': return [-22, -5, 24, -7, -37, -76, 47, -78]
    case 'tuck': return [6, -13, 17, -13, 6, -17, 26, -19]
    case 'sit': return [25, -1, 33, -3, -29, -10, 33, -20]
    case 'stand': return [-7, 0, 12, 0, -26, -24, 36, -26]
  }
}

/** Elbow or knee of a limb from a to b with two bones of `len`, bending to `side`. */
function joint(ax: number, ay: number, bx: number, by: number, len: number, side: number) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, out = Math.sqrt(Math.max(0, len * len - (d * d) / 4)) * side
  return [(ax + bx) / 2 + (dy / d) * out, (ay + by) / 2 - (dx / d) * out] as const
}
function limb(c: Ctx, w: number, col: string, ax: number, ay: number, bx: number, by: number, len: number, side: number) {
  const [x, y] = joint(ax, ay, bx, by, len, side)
  line(c, w, col, () => { c.moveTo(ax, ay); c.quadraticCurveTo(x * 1.5 - (ax + bx) / 4, y * 1.5 - (ay + by) / 4, bx, by) })
}

// ---------- the runner ----------
/** The headband by combo multiplier: it heats up. */
export const BAND = ['#ffffff', '#ffc83d', '#ff8a3d', '#ff4f6d'] as const

let body: Path2D | null = null, folds: Path2D | null = null
export interface RunnerPose { limbs: Limbs; mood: Mood; look: Look; t: number; /** Combo multiplier, 1 to 4. */ heat: number; /** How hard the band streams, 0 to 1, and how far it is blown up or down. */ wind: number; lift: number; sat?: number }

export function drawRunner(c: Ctx, p: RunnerPose) {
  body ??= new Path2D('M-32 -26c-8-22 10-46 32-46s40 24 32 46c-4 14-16 24-32 24S-28 -12 -32 -26z')
  folds ??= new Path2D('M-20 -66c4 6 2 12-3 16M-6 -71c-3 7 0 12 5 13M-29 -46c6-2 10 2 11 7M-24 -28c5-1 8 2 8 6')
  const [nx, ny, fx, fy, hx, hy, gx, gy] = p.limbs, down = (p.sat ?? 0) * 13 - 13
  const shoe = (x: number, y: number, col: string, side: string) => {
    c.save(); c.translate(x, y); c.rotate(y < -6 ? 0.5 : 0)
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-9, -4, 22, 5, 2.5); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(-9, -3); c.lineTo(-9, -12); c.quadraticCurveTo(-1, -14, 3, -9); c.quadraticCurveTo(13, -9, 13, -3); c.closePath(); c.fill()
    line(c, 2, side, () => { c.moveTo(0, -9); c.lineTo(4, -6) }); c.restore()
  }
  // The far arm and leg first, in shade.
  c.save(); c.translate(0, down)
  limb(c, 9, '#d65a8a', 20, -40, gx, gy, 15, -1); ball(c, gx, gy, 6.5, 6.5, '#d65a8a')
  c.restore()
  limb(c, 9, '#d65a8a', 9, -18 + down, fx, fy - 8, 15, 1); shoe(fx, fy, '#5a3fd6', '#c9b8ff')
  limb(c, 9.5, '#f0719d', -6, -18 + down, nx, ny - 8, 15, 1); shoe(nx, ny, '#7b61ff', '#ffffff')
  c.save(); c.translate(0, down)
  band(c, p)
  c.save(); c.translate(0, -10); c.scale(1.12, 1.12)
  c.fillStyle = '#ff8fb8'; c.fill(body)
  c.save(); c.clip(body); ball(c, 2, -2, 40, 15, '#ee6c99'); ball(c, 10, -56, 23, 14, '#ffb3cf'); c.restore()
  c.strokeStyle = '#e0527f'; c.lineWidth = 3.2; c.lineCap = 'round'; c.stroke(folds)
  c.save(); c.clip(body); line(c, 8.5, BAND[p.heat - 1], () => { c.moveTo(-38, -53); c.quadraticCurveTo(4, -68, 38, -55) }); line(c, 1.6, '#2a1f5c2e', () => { c.moveTo(-38, -48.5); c.quadraticCurveTo(4, -63.5, 38, -50.5) }); c.restore()
  c.restore()
  // Its number.
  c.save(); c.translate(9, -21); c.rotate(-0.05); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-13, -8, 26, 17, 3); c.fill()
  line(c, 3, '#7b61ff', () => { c.moveTo(-6, -3); c.lineTo(7, -4); c.moveTo(-2.5, -3); c.lineTo(-3.5, 4.5); c.moveTo(3.5, -3); c.quadraticCurveTo(3, 5, 6, 4) }); c.restore()
  ball(c, -6, -41, 5, 3.6, '#ff3d7455'); ball(c, 31, -41, 4.5, 3.6, '#ff3d7455')
  eye(c, 3, -53, 9.5, p.mood, p.look, p.t, 1); eye(c, 25, -53, 9, p.mood, p.look, p.t, -1)
  mouth(c, 15, -39, 8.5, p.mood, p.t)
  limb(c, 13, '#d65a8a', -17, -37, hx, hy, 15, -1); ball(c, hx, hy, 8.6, 8.6, '#d65a8a')
  limb(c, 9.5, '#ffa9ca', -17, -37, hx, hy, 15, -1); ball(c, hx, hy, 7, 7, '#ffa9ca')
  c.restore()
}

/** The two ends of the headband, streaming behind. At x4 they burn. */
function band(c: Ctx, p: RunnerPose) {
  const long = 9 + p.wind * 5 + p.heat * 1.5
  for (const k of [0, 1]) {
    const pts = Array.from({ length: 5 }, (_, i) => [
      -29 - i * long * (0.35 + 0.65 * p.wind),
      -68 + k * 5 + i * (1 - p.wind) * 8 + i * p.lift * 7 + Math.sin(p.t * (9 + p.wind * 9) - i * 1.1 + k) * i * 1.7 * (0.3 + p.wind),
    ])
    line(c, 7 - k * 1.5, k ? BAND[p.heat - 1] : p.heat > 3 ? '#ffc83d' : BAND[p.heat - 1], () => pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)))
    if (p.heat === 1) line(c, 1.5, '#c9b8ff', () => pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y + 3)))
  }
  ball(c, -29, -66, 6, 6, BAND[p.heat - 1])
}

/** Stars going round a dizzy head, `k` 0 to 1 how strongly. */
export function orbit(c: Ctx, x: number, y: number, t: number, k: number) {
  for (let i = 0; i < 3; i++) {
    const a = t * 7 + (i * Math.PI * 2) / 3
    c.save(); c.translate(x + Math.cos(a) * 17, y + Math.sin(a) * 4.5); c.globalAlpha = k * (Math.sin(a) > 0 ? 1 : 0.55); c.rotate(a); star(c, 4.4, i ? '#ffc83d' : '#6fd3ff'); c.restore()
  }
}

// ---------- things to jump over, about 11 pixels tall ----------
export const THINGS = 4
/** `up` 0 to 1 as it pops out of the ground, `wob` a wobble in radians, `hit` 0 to 1 once Pi ran into it. */
export function thing(c: Ctx, kind: number, up: number, wob: number, hit: number) {
  c.scale(1 + (1 - up) * 0.4, up)
  switch (kind % THINGS) {
    case 0: // a hurdle
      c.rotate(hit * 1.4 + wob * 0.4)
      line(c, 2.6, '#7b61ff', () => { c.moveTo(-5, 0); c.lineTo(-5, -9); c.moveTo(5, 0); c.lineTo(5, -9) })
      line(c, 4.4, '#fff', () => { c.moveTo(-7, -9); c.lineTo(7, -9) }); line(c, 4.4, '#ff6b6b', () => { c.moveTo(-1.5, -9); c.lineTo(1.5, -9) }); break
    case 1: { // a jelly
      const q = Math.sin(wob * 6) * 0.25 * (hit ? 1 : Math.abs(wob)) + hit * 0.45
      c.scale(1 + q, 1 - q); c.transform(1, 0, -wob * 0.5, 1, 0, 0)
      c.fillStyle = '#d99a00'; c.beginPath(); c.roundRect(-9, -2, 18, 3, 1.5); c.fill()
      c.fillStyle = '#22c493'; c.beginPath(); c.moveTo(-8, -1); c.quadraticCurveTo(-7, -11, 0, -11.5); c.quadraticCurveTo(7, -11, 8, -1); c.closePath(); c.fill()
      ball(c, -3, -8, 2, 1.4, '#ffffffbb'); ball(c, 0, -12, 2.2, 2.2, '#ff6b6b'); break
    }
    case 2: // a doughnut, which rolls off
      c.translate(hit * 26, -6); c.rotate(hit * 6 + wob)
      ball(c, 0, 0, 7, 7, '#d6904a'); ball(c, 0, 0, 5.8, 5.8, '#ff8fb8'); ball(c, 0, 0, 2.2, 2.2, '#8a4a3c')
      for (let i = 0; i < 6; i++) ball(c, Math.cos(i * 1.05) * 4, Math.sin(i * 1.05) * 4, 0.9, 0.9, ['#fff', '#6fd3ff', '#ffc83d'][i % 3]); break
    default: // a present
      c.rotate(hit * 1.5 + wob * 0.3)
      c.fillStyle = '#6fd3ff'; c.fillRect(-7, -9, 14, 9); c.fillStyle = '#2a9fd6'; c.fillRect(-7, -2.5, 14, 2.5); c.fillStyle = '#ffc83d'; c.fillRect(-1.5, -9, 3, 9)
      line(c, 2, '#ffc83d', () => { c.moveTo(0, -9); c.quadraticCurveTo(-6, -14, -4, -9); c.moveTo(0, -9); c.quadraticCurveTo(6, -14, 4, -9) })
  }
}

// ---------- the crowd ----------
const FACES = { ok: 0, happy: 1, terror: 2 } as const
export type Cheer = keyof typeof FACES
const sheet: (HTMLCanvasElement | undefined)[] = []
/** One sweet by the track, 17 pixels tall. Each face is painted once and copied after that. */
export function fan(c: Ctx, kind: number, face: Cheer, x: number, y: number, hop: number, lean: number) {
  const k = kind % 6, id = FACES[face] * 6 + k
  let cv = sheet[id]
  if (!cv) {
    cv = sheet[id] = makeCanvas(100, 116)
    const g = cv.getContext('2d')
    if (g) { g.translate(50, 112); g.scale(0.92, 0.92); drawSweet(g, k, { mood: face, look: { x: 0, y: 0.6 }, t: 0, up: face === 'ok' ? 0 : 1 }) }
  }
  ball(c, x, y, 6.5, 1.8, '#2a1f5c22')
  c.save(); c.translate(x, y - hop); c.rotate(lean); c.drawImage(cv, -10, -22.4, 20, 23.2); c.restore()
}

// ---------- beside the track ----------
export type Prop = 'tree' | 'palm' | 'lolly' | 'cactus' | 'shroom'
/** One of them with its foot at (0, 0), about 26 pixels tall, swaying by `sway`. */
export function prop(c: Ctx, what: Prop, col: string, dark: string, sway: number, i: number) {
  c.transform(1, 0, -sway, 1, 0, 0)
  switch (what) {
    case 'tree': line(c, 3, '#b57a4e', () => { c.moveTo(0, 0); c.lineTo(0, -10) }); ball(c, 0, -15, 9, 10, dark); ball(c, -1.5, -17, 7, 7.5, col); break
    case 'palm':
      line(c, 3, '#c08a55', () => { c.moveTo(0, 0); c.quadraticCurveTo(-3, -12, 3, -21) })
      for (const a of [-2.7, -2.1, -1, -0.4, 0.2]) line(c, 3.2, a < -1.5 ? dark : col, () => { c.moveTo(3, -21); c.quadraticCurveTo(3 + Math.cos(a) * 8, -23 + Math.sin(a) * 6, 3 + Math.cos(a) * 13, -18 + Math.sin(a) * 4) }); break
    case 'lolly': {
      line(c, 2.4, '#ffffff', () => { c.moveTo(0, 0); c.lineTo(0, -14) }); ball(c, 0, -18, 8, 8, dark)
      line(c, 2, '#ffffffcc', () => { for (let k = 0; k <= 18; k++) { const a = k * 0.6 + i, r = k * 0.36; c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -18 + Math.sin(a) * r) } }); break
    }
    case 'cactus': line(c, 6.5, dark, () => { c.moveTo(0, 0); c.lineTo(0, -19) }); line(c, 4.5, dark, () => { c.moveTo(0, -8); c.lineTo(-7, -9); c.lineTo(-7, -14); c.moveTo(0, -6); c.lineTo(7, -7); c.lineTo(7, -16) }); ball(c, 0, -23, 2.6, 2.4, '#ff8fb8'); break
    case 'shroom': line(c, 5, '#fff6e8', () => { c.moveTo(0, -1); c.lineTo(0, -10) }); c.fillStyle = dark; c.beginPath(); c.ellipse(0, -10, 11, 10, 0, Math.PI, 0); c.fill(); ball(c, -4, -14, 2, 1.7, '#ffffffcc'); ball(c, 3, -16, 1.7, 1.4, '#ffffffcc'); ball(c, 6, -12, 1.4, 1.2, '#ffffffcc')
  }
}

/** The arch of a new level stands over the track: the far leg behind the runners, the near leg in front of them. */
export function archFar(c: Ctx, x: number, top: number, n: number, turn: number, wave: number) {
  pole(c, x + 9, top, top - 38)
  const y = top - 42
  line(c, 2, '#ffffff', () => { c.moveTo(x + 9, y + 4); c.quadraticCurveTo(x, y + 8, x - 10, y + 6) })
  c.save(); c.translate(x, y + 5); c.rotate(Math.sin(wave) * 0.12); c.scale(Math.cos(turn), 1)
  ball(c, 0, 1.5, 12, 12, '#5a3fd6'); ball(c, 0, 0, 12, 12, '#7b61ff'); ball(c, 0, 0, 9.6, 9.6, '#fff')
  c.fillStyle = '#5a3fd6'; c.font = '700 13px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
  if (Math.cos(turn) < 0) c.scale(-1, 1)
  c.fillText(String(n), 0, 0.8); c.restore()
}
export const archNear = (c: Ctx, x: number, bottom: number, top: number) => pole(c, x - 10, bottom, top - 36)
function pole(c: Ctx, x: number, y0: number, y1: number) {
  line(c, 5, '#fff', () => { c.moveTo(x, y0); c.lineTo(x, y1) })
  c.save(); c.setLineDash([5, 9]); c.lineCap = 'butt'; c.strokeStyle = '#ff6b8b'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y0 - 2); c.lineTo(x, y1); c.stroke(); c.restore()
}

/** Rays turning behind somebody who just did something big, `k` 1 down to 0. */
export function rays(c: Ctx, x: number, y: number, t: number, k: number, col: string) {
  c.save(); c.translate(x, y); c.rotate(t * 0.9); c.globalAlpha = Math.min(1, k * 2) * 0.6; c.fillStyle = col; c.beginPath()
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.moveTo(0, 0); c.lineTo(Math.cos(a) * 300, Math.sin(a) * 300); c.lineTo(Math.cos(a + 0.24) * 300, Math.sin(a + 0.24) * 300) }
  c.fill(); c.restore()
}
const RAINBOW = ['#ff6b6b', '#ffa76b', '#ffc83d', '#22c493', '#6fd3ff'] as const
/** The ribbon behind a hot streak: one warm stripe at x3, a rainbow at x4. Points run from old to new. */
export function ribbon(c: Ctx, pts: readonly (readonly [number, number])[], heat: number) {
  const cols = heat > 3 ? RAINBOW : ['#ffc83d', '#ffa76b']
  if (pts.length < 3) return
  c.save(); c.lineCap = 'butt'; c.lineJoin = 'round'; c.lineWidth = 4
  // In short pieces, fainter the older they are, so the tail fades away.
  const n = Math.ceil((pts.length - 1) / 3)
  for (let q = 0; q < n; q++) {
    const part = pts.slice(q * 3, q * 3 + 4)
    c.globalAlpha = 0.9 * ((q + 1) / n) ** 1.3
    cols.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); part.forEach(([x, y], j) => c[j ? 'lineTo' : 'moveTo'](x, y + (i - (cols.length - 1) / 2) * 3.6)); c.stroke() })
  }
  c.restore()
}
