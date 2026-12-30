import { ball, INK, line, type Ctx } from './chaserArt'
import type { Pt, Vec } from './show/camera'
import { poly } from './show/solids'

/**
 * What Borders is made of: fruit with faces, and blocks of layer cake. The
 * fruit's outlines are shared with the flat ones on the page
 * (BordersPieces.tsx), so both are the same characters. Nothing here knows the
 * rules; bordersShow.ts decides who stands where and how they feel.
 */

export type Feel = 'calm' | 'glad' | 'hope' | 'sad' | 'cheer' | 'scared'
/** A fruit's outline, in units of about 1/56 of its height, round its own middle. Its feet are at FEET. */
export const BERRY = 'M0 27C-11 25-26 8-25-7-24-19-12-22 0-20 12-22 24-19 25-7 26 8 11 25 0 27Z'
export const LEAF = 'M0-28C-4-22-14-25-17-19-10-15-5-17 0-14 5-17 10-15 17-19 14-25 4-22 0-28Z'
export const CROWN = 'M-10-20-5-15 0-22 5-15 10-20 8-12Q0-9-8-12Z'
export const SEEDS = [[-17, -6], [17, -7], [-13, 11], [12, 12], [0, 20]] as const
export const FEET = 27
export const RED = ['#ff5277', '#c92b52'] as const, BLUE = ['#5b86f0', '#3558b8'] as const, GREEN = ['#4fbf5f', '#2f8f45'] as const
/** What makes a fruit itself, from its seed: eyes, mouth, and something to wear. */
export const traits = (seed: number) => ({ eye: seed % 3, mouth: Math.floor(seed / 2) % 3, wear: (seed * 5 + 2) % 7 })
/** Every square's fruit is somebody else. */
export const seedOf = (cell: number, berry: boolean) => cell * 11 + (berry ? 3 : 1)

// ---------- colours ----------

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const mixed = new Map<string, string>()
/** Between two colours, in 16 steps, so a frame never makes a new string. */
export function mix(a: string, b: string, k: number): string {
  const s = Math.round(Math.min(1, Math.max(0, k)) * 16)
  if (s === 0) return a
  if (s === 16) return b
  const key = a + b + s, had = mixed.get(key)
  if (had) return had
  const p = rgb(a), q = rgb(b), v = `#${p.map((x, i) => Math.round(x + ((q[i] - x) * s) / 16).toString(16).padStart(2, '0')).join('')}`
  mixed.set(key, v)
  return v
}
/** Icing for the winner of an area: its top, its edge, and its edge in the shade. */
export const ICING = { ours: ['#ffb4ce', '#ff82ae', '#e8618f'], theirs: ['#aedcff', '#6cb7f4', '#4a94d6'], plain: ['#fff1dc', '#f5dcb8', '#e2c294'] } as const
const SPONGE = ['#f9d692', '#dda45c'] as const, CREAM = ['#fffaf0', '#ead9c4'] as const, BASE = '#c98d4c'
/** Icing by who holds it (0 blueberries, 1 berries), washed towards plain by `pale`. */
export const icing = (tint: number, pale: number, i: 0 | 1 | 2) => mix(mix(ICING.theirs[i], ICING.ours[i], tint), ICING.plain[i], pale)

// ---------- cake ----------

/** How thick the cake is, in squares, and the gap left by a cut. */
export const THICK = 0.52
const GAP = 0.06, ROUND = 0.17
/** A corner of an outline, and whether the edge that starts here is a cut side. */
type Dot = readonly [x: number, y: number, wall: boolean]
const shapes = new Map<number, readonly Dot[]>()
/**
 * A square of cake from above, round its own middle. `open` says which sides
 * are cut (up, right, down, left) and `notch` which corners a neighbour is
 * missing from (up right, down right, down left, up left), so squares of one
 * area meet without a seam and the area gets round corners.
 */
export function outline(open: readonly boolean[], notch: readonly boolean[]): readonly Dot[] {
  const key = [...open, ...notch].reduce((s, x, i) => s | (x ? 1 << i : 0), 0), had = shapes.get(key)
  if (had) return had
  const out: Dot[] = [], e = 0.5 - GAP
  for (let k = 0; k < 4; k++) {
    // The up-right corner, turned a quarter for each of the others.
    const a = open[k], b = open[(k + 1) % 4]
    let pts: Dot[]
    if (a && b) pts = [0, 1, 2, 3].map(i => { const t = (i / 3) * Math.PI * 0.5; return [e - ROUND + Math.sin(t) * ROUND, -e + ROUND - Math.cos(t) * ROUND, true] as const })
    else if (a) pts = [[0.5, -e, false]]
    else if (b) pts = [[e, -0.5, true]]
    else pts = notch[k] ? [[e, -0.5, true], [e, -e, true], [0.5, -e, false]] : [[0.5, -0.5, false]]
    for (const [x, y, w] of pts) { let q: [number, number] = [x, y]; for (let i = 0; i < k; i++) q = [-q[1], q[0]]; out.push([q[0], q[1], w]) }
  }
  shapes.set(key, out)
  return out
}
export const ALONE = outline([true, true, true, true], [false, false, false, false])

/** The layers from the top down: where each ends, and its colour in the light and in the shade. Icing is painted by its winner. */
const LAYERS: readonly (readonly [number, readonly [string, string] | null])[] = [[-0.1, null], [-0.25, SPONGE], [-0.32, CREAM], [-THICK, SPONGE]]

/**
 * A block of layer cake. `at` says where a point of it goes on the canvas (x
 * and y across it, z from 0 at the top to -THICK), so it can lie, fly or
 * tumble. `light` is how bright a side facing (nx, ny) is, 0 to 1.
 */
export function drawBlock(c: Ctx, shape: readonly Dot[], at: (x: number, y: number, z: number) => Pt, tint: number, pale: number, light: (nx: number, ny: number) => number, seed: number) {
  const top = shape.map(([x, y]) => at(x, y, 0)), low = shape.map(([x, y]) => at(x, y, -THICK)), m = shape.length
  let turn = 0
  for (let i = 0; i < m; i++) { const p = top[i], q = top[(i + 1) % m]; turn += p.x * q.y - q.x * p.y }
  const up = turn > 0
  c.lineWidth = 0.8
  if (!up) { poly(c, low); c.fillStyle = c.strokeStyle = BASE; c.fill(); c.stroke() }
  for (let i = 0; i < m; i++) {
    if (!shape[i][2]) continue
    const j = (i + 1) % m, a = top[i], b = top[j], d = low[i]
    // Only a side that looks at you.
    if ((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) >= 0) continue
    const [x1, y1] = shape[i], [x2, y2] = shape[j], len = Math.hypot(x2 - x1, y2 - y1), dim = 1 - light((y2 - y1) / len, (x1 - x2) / len)
    let p = a, q = b
    for (const [z, col] of LAYERS) {
      const r = at(x2, y2, z), s = at(x1, y1, z)
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.lineTo(r.x, r.y); c.lineTo(s.x, s.y); c.closePath()
      c.fillStyle = c.strokeStyle = col ? mix(col[0], col[1], dim) : mix(icing(tint, pale, 1), icing(tint, pale, 2), dim); c.fill(); c.stroke()
      p = s; q = r
    }
    // Icing runs down the long sides.
    if (len > 0.4) {
      c.strokeStyle = mix(icing(tint, pale, 1), icing(tint, pale, 2), dim); c.lineCap = 'round'
      for (let k = 0; k < 3; k++) {
        const u = 0.2 + k * 0.3, x = x1 + (x2 - x1) * u, y = y1 + (y2 - y1) * u, g = at(x, y, -0.08), h = at(x, y, -0.13 - ((seed * 7 + i * 5 + k * 11) % 5) * 0.035)
        c.lineWidth = g.f * 0.085; c.beginPath(); c.moveTo(g.x, g.y); c.lineTo(h.x, h.y); c.stroke()
      }
      c.lineWidth = 0.8
    }
  }
  if (!up) return
  poly(c, top); c.fillStyle = c.strokeStyle = icing(tint, pale, 0); c.fill(); c.stroke()
  // A rope of cream piped just inside every cut, so an area reads as one piece at a glance.
  c.lineCap = c.lineJoin = 'round'
  for (const [wide, col] of [[0.095, icing(tint, pale, 1)], [0.055, '#ffffff']] as const) {
    c.strokeStyle = col; c.lineWidth = top[0].f * wide; c.beginPath()
    let pen = false
    for (let i = 0; i <= m; i++) {
      const [x, y] = shape[i % m], p = at(x === 0.5 || x === -0.5 ? x : x * 0.88, y === 0.5 || y === -0.5 ? y : y * 0.88, 0.004)
      if (pen) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y)
      pen = shape[i % m][2]
    }
    c.stroke()
  }
  for (let k = 0; k < 4; k++) {
    const r = seed * 13 + k * 29, a = (r % 7) * 0.9, x = (k % 2 ? 0.32 : -0.32) + ((r % 5) - 2) * 0.03, y = (k < 2 ? -0.26 : 0.3) + ((r % 3) - 1) * 0.04, p = at(x, y, 0), q = at(x + Math.cos(a) * 0.075, y + Math.sin(a) * 0.075, 0)
    c.lineWidth = p.f * 0.036; c.strokeStyle = SPRINKLE[r % SPRINKLE.length]; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke()
  }
}
const SPRINKLE = ['#ffffff', '#ffc83d', '#7b61ff', '#22c493', '#ff6b6b']

/** Turns a point round the x and y axes, for a block that tumbles as it flies. */
export function tumble([x, y, z]: Vec, a: number, b: number): Vec {
  const y1 = y * Math.cos(a) - z * Math.sin(a), z1 = y * Math.sin(a) + z * Math.cos(a)
  return [x * Math.cos(b) + z1 * Math.sin(b), y1, -x * Math.sin(b) + z1 * Math.cos(b)]
}

// ---------- fruit ----------

/** A canvas unit of a fruit's picture, in pixels. */
const DENSE = 4, HALF = 34
type Make = (w: number, h: number) => HTMLCanvasElement
function body(c: Ctx, berry: boolean) {
  const [face, side] = berry ? RED : BLUE, shape = new Path2D(berry ? BERRY : 'M24 2A24 24 0 1 1-24 2A24 24 0 1 1 24 2Z')
  // Round: bright where the light falls, dark underneath, and a rim of light bounced off the icing.
  const g = c.createRadialGradient(-9, -10, 3, 0, 2, 32)
  g.addColorStop(0, berry ? '#ff9ab0' : '#a8c2ff'); g.addColorStop(0.38, face); g.addColorStop(0.8, side); g.addColorStop(1, berry ? '#e24a70' : '#4f78dc')
  c.fillStyle = g; c.fill(shape); c.strokeStyle = berry ? '#a51f42' : '#2b489c'; c.lineWidth = 2; c.stroke(shape)
  if (berry) for (const [x, y] of SEEDS) { ball(c, x + 0.5, y + 0.8, 1.9, 2.8, '#a51f42'); ball(c, x, y, 1.5, 2.3, '#ffe0a8') }
  c.save(); c.rotate(-0.6); ball(c, -4, -18, 6, 3, '#ffffffa0'); c.restore(); ball(c, -17, -1, 1.7, 2.6, '#ffffff80')
  const top = new Path2D(berry ? LEAF : CROWN), t = c.createLinearGradient(0, -28, 0, -13)
  t.addColorStop(0, berry ? '#7be08a' : '#5f86e6'); t.addColorStop(1, berry ? GREEN[0] : BLUE[1]); c.fillStyle = t; c.fill(top); c.strokeStyle = berry ? GREEN[1] : '#2b489c'; c.lineWidth = 1.8; c.lineJoin = 'round'; c.stroke(top)
}
const pictures: (HTMLCanvasElement | undefined)[] = []
/** The body, painted once and copied after that. */
function bodyOf(c: Ctx, berry: boolean, make?: Make) {
  const i = berry ? 1 : 0
  if (!pictures[i] && make) {
    const cv = make(HALF * 2 * DENSE, HALF * 2 * DENSE), q = cv.getContext('2d')
    if (q) { q.scale(DENSE, DENSE); q.translate(HALF, HALF); body(q, berry); pictures[i] = cv }
  }
  if (pictures[i]) c.drawImage(pictures[i], -HALF, -HALF, HALF * 2, HALF * 2); else body(c, berry)
}

export interface Look { feel: Feel; /** Where the eyes look, -1 to 1. */ x: number; y: number; shut: boolean }
/** A fruit standing with its feet at (0, 0). `back` shows it from behind, for a spin in the air. */
export function drawFruit(c: Ctx, berry: boolean, seed: number, look: Look, back: boolean, make?: Make) {
  const { eye, mouth, wear } = traits(seed), { feel } = look
  c.save(); c.translate(0, -FEET); bodyOf(c, berry, make)
  if (!back) {
    const gap = 8 + eye * 1.5, r = 5.4 + (eye === 1 ? 1.2 : 0), wide = feel === 'scared' ? 1.25 : feel === 'hope' ? 1.12 : 1
    if (feel === 'cheer' || (feel === 'glad' && mouth === 1)) line(c, 3, INK, () => { for (const s of [-1, 1]) { c.moveTo(s * gap - 5, 1); c.quadraticCurveTo(s * gap, -6, s * gap + 5, 1) } })
    else if (look.shut) line(c, 2.6, INK, () => { for (const s of [-1, 1]) { c.moveTo(s * gap - 5, 0); c.quadraticCurveTo(s * gap, 3, s * gap + 5, 0) } })
    else for (const s of [-1, 1]) {
      const p = r * (feel === 'scared' ? 0.32 : 0.54), x = s * gap + look.x * 2.3, y = look.y * 2.3 + (feel === 'sad' ? 1.4 : 0)
      ball(c, s * gap, 0, r * wide, r * wide, '#fff'); ball(c, x, y, p, p, INK); ball(c, x - p * 0.35, y - p * 0.4, p * 0.36, p * 0.36, '#fff')
      if (feel === 'sad' || feel === 'scared') line(c, 3, berry ? '#a51f42' : '#2b489c', () => { c.moveTo(s * (gap - 5), -8.5); c.lineTo(s * (gap + 5), -5) })
    }
    if (feel === 'cheer' || (feel === 'glad' && mouth === 2)) { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-6.5, 8); c.quadraticCurveTo(0, 9, 6.5, 8); c.quadraticCurveTo(5, 18, 0, 18); c.quadraticCurveTo(-5, 18, -6.5, 8); c.fill(); ball(c, 0, 15.5, 3, 1.9, '#ff8fa8') }
    else if (feel === 'scared' || feel === 'hope') ball(c, 0, 12, feel === 'hope' ? 2.4 : 3.4, feel === 'hope' ? 2.8 : 4.4, '#4a1230')
    else line(c, 3, INK, () => {
      if (feel === 'glad') { c.moveTo(-6, 9); c.quadraticCurveTo(0, 15, 6, 9) } else if (feel === 'sad') { c.moveTo(-5, 13); c.quadraticCurveTo(0, 8, 5, 13) } else { c.moveTo(-4, 11); c.lineTo(4, 11) }
    })
    if (feel === 'glad' || feel === 'cheer') for (const s of [-1, 1]) ball(c, s * (gap + 6.5), 8, 3.2, 2, berry ? '#ffb3c4a0' : '#ffc0dca0')
    if (wear === 0) line(c, 2, INK, () => { for (const s of [-1, 1]) { c.moveTo(s * gap + 8, 0); c.arc(s * gap, 0, 8, 0, 7) } c.moveTo(8 - gap, 0); c.lineTo(gap - 8, 0) })
  }
  if (wear === 3) { c.fillStyle = '#ffc83d'; c.strokeStyle = '#d99a00'; c.lineWidth = 1.5; c.beginPath(); for (const s of [-1, 1]) { c.moveTo(12, -21); c.lineTo(12 + s * 9, -26); c.lineTo(12 + s * 9, -16); c.closePath() } c.fill(); c.stroke(); ball(c, 12, -21, 2.2, 2.2, '#d99a00') }
  if (wear === 5) { c.fillStyle = '#c9b8ff'; c.strokeStyle = '#9a85e6'; c.lineWidth = 2; c.beginPath(); c.moveTo(-9, -17); c.lineTo(0, -37); c.lineTo(9, -17); c.quadraticCurveTo(0, -13, -9, -17); c.fill(); c.stroke(); ball(c, 0, -37, 3, 3, '#ffc83d') }
  c.restore()
}

/** A striped candle standing at (0, 0), one unit to a hundredth of a square. `grow` 0 to 1 pushes it up out of the cake; `t` flickers its flame. */
export function drawCandle(c: Ctx, grow: number, t: number, lit: boolean) {
  const h = 70 * grow
  c.save(); c.beginPath(); c.rect(-40, -h - 60, 80, h + 60); c.clip()
  c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(-6, -h, 12, h + 6, 4); c.fill()
  c.save(); c.beginPath(); c.roundRect(-6, -h, 12, h + 6, 4); c.clip(); line(c, 5, '#7b61ff', () => { for (let y = -h - 10; y < 14; y += 14) { c.moveTo(-9, y + 8); c.lineTo(9, y - 2) } }); c.fillStyle = '#2a1f5c22'; c.fillRect(2, -h, 5, h + 6); c.restore()
  line(c, 2, INK, () => { c.moveTo(0, -h); c.lineTo(0, -h - 6) })
  if (lit) {
    const w = Math.sin(t * 13) * 1.5 + Math.sin(t * 7.3) * 1.2
    ball(c, 0, -h - 15, 26, 26, '#ffc83d30'); ball(c, 0, -h - 15, 17, 17, '#ffe08a55')
    for (const [r, col] of [[1, '#ff9a3d'], [0.62, '#ffe27a']] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(w, -h - 6 - 24 * r); c.quadraticCurveTo(9 * r, -h - 12, 5 * r, -h - 7); c.quadraticCurveTo(0, -h - 3, -5 * r, -h - 7); c.quadraticCurveTo(-9 * r, -h - 12, w, -h - 6 - 24 * r); c.fill() }
  }
  c.restore()
}
/** A swirl of whipped cream, r pixels wide, some with a cherry. */
export function drawCream(c: Ctx, x: number, y: number, r: number, cherry: boolean, dark: boolean) {
  const lo = dark ? '#cdb8c4' : '#f0dcc6', hi = dark ? '#efe2e8' : '#fffdf8'
  ball(c, x, y + r * 0.12, r, r * 0.72, lo); ball(c, x, y - r * 0.1, r * 0.92, r * 0.62, hi); ball(c, x, y - r * 0.42, r * 0.62, r * 0.44, lo); ball(c, x, y - r * 0.52, r * 0.56, r * 0.4, hi)
  if (cherry) { ball(c, x, y - r * 1.05, r * 0.48, r * 0.48, '#d6284e'); ball(c, x - r * 0.15, y - r * 1.2, r * 0.13, r * 0.13, '#ffc0cc') } else ball(c, x, y - r * 0.86, r * 0.26, r * 0.24, hi)
}
