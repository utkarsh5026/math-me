import { ball, line, type Ctx } from './chaserArt'
import type { Op } from '../lib/problems'

/**
 * Adaptive's garden: a pot with a face for every operation (its sign is the
 * mouth) and a plant of its own kind in each. A plant stands with its foot at
 * (0, 0). Everything about its size comes from one number, its level.
 */
export const POT_H = 22
const TAU = Math.PI * 2
const GREEN = '#3fae6f', LEAF = '#5cc587', DEEP = '#2f8f5b'

/** How tall a plant is at a level from 1 to 10, in pixels. The tallest still stops below the chips. */
export const tallAt = (level: number) => 9 + ((level - 1) / 9) * 23

export const POTS: Record<Op, { pot: string; rim: string; side: string; sign: string }> = {
  add: { pot: '#ff9a6b', rim: '#ffb48f', side: '#dd7443', sign: '+' },
  sub: { pot: '#6fbdf5', rim: '#95d3ff', side: '#3f8ecb', sign: '−' },
  mul: { pot: '#f57fae', rim: '#ff9fc4', side: '#cf5686', sign: '×' },
  div: { pot: '#f2b632', rim: '#ffd05e', side: '#c98d10', sign: '÷' },
  sq: { pot: '#9a85e6', rim: '#b9a8f5', side: '#7560c8', sign: 'x²' },
  pct: { pot: '#38bfa0', rim: '#66d9be', side: '#1f8f76', sign: '%' },
}

export interface PotFace { /** Where its eyes look, -1 to 1. */ x: number; y: number; shut: boolean; mood: 'ok' | 'happy' | 'worried' }
export function pot(c: Ctx, op: Op, f: PotFace, bend: number) {
  const p = POTS[op]
  ball(c, 0, 0.5, 15, 3.2, '#2a1f5c2b')
  c.save(); c.scale(1 - bend * 0.7, 1 + bend)
  c.fillStyle = p.pot; c.beginPath(); c.moveTo(-13, -17); c.lineTo(13, -17); c.lineTo(10, -2); c.quadraticCurveTo(9.5, 0, 7, 0); c.lineTo(-7, 0); c.quadraticCurveTo(-9.5, 0, -10, -2); c.closePath(); c.fill()
  c.fillStyle = p.side; c.beginPath(); c.moveTo(8.5, -17); c.lineTo(13, -17); c.lineTo(10, -2); c.quadraticCurveTo(9.5, 0, 7, 0); c.lineTo(5.5, 0); c.closePath(); c.fill()
  c.fillStyle = p.side; c.fillRect(-13, -17.5, 26, 2)
  ball(c, 0, -POT_H + 1, 13, 2.6, '#6b4533')
  c.fillStyle = p.rim; c.beginPath(); c.roundRect(-15, -POT_H, 30, 5.5, 2.5); c.fill()
  // The face: two eyes, and the sign for a mouth.
  for (const d of [-1, 1]) {
    const x = d * 4.6, y = -12
    if (f.mood === 'happy') line(c, 1.5, '#2a1f5c', () => { c.moveTo(x - 2.2, y + 1); c.quadraticCurveTo(x, y - 2.6, x + 2.2, y + 1) })
    else if (f.shut) line(c, 1.3, '#2a1f5c', () => { c.moveTo(x - 2, y); c.lineTo(x + 2, y) })
    else { ball(c, x, y, 2.9, 3, '#fff'); ball(c, x + f.x * 1.2, y + f.y * 1.1, 1.6, 1.7, '#2a1f5c'); if (f.mood === 'worried') line(c, 1.2, '#2a1f5c', () => { c.moveTo(x - 2.4, y - 4 - d * 0.8); c.lineTo(x + 2.4, y - 4 + d * 0.8) }) }
  }
  c.fillStyle = '#fff'; c.font = `700 ${p.sign.length > 1 ? 9 : 12}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.sign, 0, -4.2)
  c.restore()
}

/** Where a point of the stem is, `k` 0 at the soil to 1 at the tip, leaning by `lean` pixels at the top. */
export const stemAt = (h: number, lean: number, k: number) => ({ x: lean * k * k, y: -h * k })
const leaf = (c: Ctx, x: number, y: number, size: number, dir: number, col = LEAF) => {
  c.save(); c.translate(x, y); c.scale(dir * size, size); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(3, -6, 9, -4.5); c.quadraticCurveTo(7, 1.5, 0, 0); c.fill(); c.restore()
}
const stem = (c: Ctx, h: number, lean: number, w = 2.6, col = GREEN) => line(c, w, col, () => { c.moveTo(0, 2); c.quadraticCurveTo(0, -h * 0.5, lean, -h) })
/** Leaves up the stem: one for every level, the newest still small. */
function leaves(c: Ctx, h: number, lean: number, level: number, size = 0.85) {
  const n = Math.floor(level)
  for (let i = 0; i < n; i++) { const p = stemAt(h, lean, (i + 0.6) / (n + 1.4)); leaf(c, p.x, p.y, size * (i === n - 1 ? 0.45 + 0.55 * (level - n) : 1) * (1 - i * 0.03), i % 2 ? 1 : -1, i % 3 ? LEAF : GREEN) }
}

export function plant(c: Ctx, op: Op, level: number, h: number, lean: number, t: number) {
  const n = Math.floor(level + 1e-6), tip = stemAt(h, lean, 1)
  switch (op) {
    case 'add': { // a sunflower, which adds petals
      stem(c, h, lean, 2.8); leaves(c, h * 0.85, lean, level)
      const r = 3.4 + level * 0.45, m = 5 + n
      c.save(); c.translate(tip.x, tip.y); c.rotate(Math.sin(t) * 0.12)
      for (let i = 0; i < m; i++) { c.save(); c.rotate((i / m) * TAU); ball(c, r * 1.25, 0, r * 0.8, r * 0.42, i % 2 ? '#ffc83d' : '#ffd96b'); c.restore() }
      ball(c, 0, 0, r * 0.85, r * 0.85, '#8a4a2c'); ball(c, -r * 0.2, -r * 0.25, r * 0.4, r * 0.35, '#a9623d'); c.restore(); break
    }
    case 'sub': { // bluebells, hanging off a bowed stem
      line(c, 2.6, GREEN, () => { c.moveTo(0, 2); c.quadraticCurveTo(-2, -h * 0.8, tip.x + 3, tip.y); c.quadraticCurveTo(tip.x + 9, tip.y - 2, tip.x + 12, tip.y + 5) })
      leaf(c, 0, -1, 1.3, -1, GREEN); leaf(c, 0, -1, 1.1, 1)
      const bells = 1 + Math.floor(n / 2)
      for (let i = 0; i < bells; i++) {
        const k = i / Math.max(3, bells), x = tip.x + 11 - k * 13 + (i % 2 ? -4 : 0), y = tip.y + 5 + k * k * h * 0.7
        c.save(); c.translate(x, y); c.rotate(Math.sin(t * 2 + i) * 0.18); c.fillStyle = i % 2 ? '#8fb4ff' : '#6c8ff0'; c.beginPath(); c.moveTo(-1.5, 0); c.quadraticCurveTo(-3.6, 3, -4.4, 8); c.lineTo(-2.2, 6.6); c.lineTo(0, 8.4); c.lineTo(2.2, 6.6); c.lineTo(4.4, 8); c.quadraticCurveTo(3.6, 3, 1.5, 0); c.closePath(); c.fill(); ball(c, 0, 8, 1, 1.2, '#ffe08a'); c.restore()
      }
      break
    }
    case 'mul': { // a cherry tree: every level another pair of cherries
      const w = 6 + level * 0.95
      stem(c, h * 0.62, lean * 0.6, 3.6, '#a5714a'); line(c, 2.2, '#a5714a', () => { c.moveTo(lean * 0.2, -h * 0.4); c.lineTo(lean * 0.4 + w * 0.5, -h * 0.66) })
      c.save(); c.translate(lean, -h * 0.72)
      for (const [x, y, r] of [[-w * 0.55, 1, 0.72], [w * 0.55, 0, 0.76], [0, -w * 0.45, 0.85]]) ball(c, x, y, w * r, w * r * 0.88, DEEP)
      for (const [x, y, r] of [[-w * 0.6, -1.5, 0.52], [w * 0.45, -2, 0.56], [-1, -w * 0.62, 0.62]]) ball(c, x, y, w * r, w * r * 0.8, LEAF)
      for (let i = 0; i < n; i++) { const a = i * 2.4, r = w * 0.92 * Math.sqrt((i + 0.5) / 10); for (const d of [-1.6, 1.6]) ball(c, Math.cos(a) * r + d, Math.sin(a) * r * 0.72 - w * 0.12 + Math.abs(d) * 0.3, 1.9, 1.9, '#ff4f6d') }
      c.restore(); break
    }
    case 'div': { // peas, in pods that split in two
      line(c, 2, '#c99a6b', () => { c.moveTo(5, 2); c.lineTo(5 + lean * 0.5, -h - 3) })
      line(c, 2.2, GREEN, () => { c.moveTo(0, 2); for (let i = 1; i <= 12; i++) { const k = i / 12; c.lineTo(3 + lean * 0.7 * k + Math.sin(k * h * 0.28) * 4, -h * k) } })
      const pods = 1 + Math.floor(n / 2)
      for (let i = 0; i < pods; i++) {
        const k = (i + 0.7) / (pods + 0.3), d = i % 2 ? 1 : -1
        c.save(); c.translate(3 + lean * 0.7 * k + d * 3, -h * k); c.rotate(d * (0.7 + Math.sin(t * 1.6 + i) * 0.1)); c.scale(d, 1)
        ball(c, 6, 0, 7, 3.2, GREEN); ball(c, 6, 0.3, 5.6, 2.1, '#2f8f5b'); for (const q of [2.6, 6, 9.4]) ball(c, q, 0, 1.8, 1.8, '#b8f28c'); c.restore()
      }
      leaf(c, 3 + lean * 0.7, -h, 0.8, 1); leaf(c, 3 + lean * 0.7, -h, 0.8, -1); break
    }
    case 'sq': { // a cactus built of squares
      const size = 9.5 + level * 0.25, rows = h / size
      for (let i = 0; i < rows; i++) {
        const p = stemAt(h, lean, Math.min(1, i / rows)), k = Math.min(1, rows - i), col = i % 2 ? '#4fc08d' : '#38a878'
        c.save(); c.translate(p.x, p.y); c.fillStyle = col; c.beginPath(); c.roundRect(-size / 2, -size * k, size, size * k + 0.6, 2.2); c.fill()
        line(c, 1, '#ffffffaa', () => { for (const [x, y] of [[-2, -3], [2.2, -6]]) if (y > -size * k) { c.moveTo(x, y); c.lineTo(x + 1.4, y - 1.2) } }); c.restore()
        if (i % 2 === 1 && k === 1) { const d = i % 4 === 1 ? 1 : -1; c.fillStyle = col; c.beginPath(); c.roundRect(p.x + (d > 0 ? size / 2 - 0.5 : -size / 2 - 5), p.y - size + 2, 5.5, 5.5, 1.6); c.fill() }
      }
      c.save(); c.translate(tip.x, tip.y - 1); for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * TAU); ball(c, 2.6 + level * 0.12, 0, 2.2 + level * 0.1, 1.7, '#ff7fb0'); c.restore() } ball(c, 0, 0, 1.7, 1.7, '#ffd96b'); c.restore(); break
    }
    case 'pct': { // a flower like a pie: a tenth of it opens with every level
      stem(c, h, lean, 2.8); leaves(c, h * 0.85, lean, level)
      const r = 5.4 + level * 0.42
      c.save(); c.translate(tip.x, tip.y); c.rotate(Math.sin(t * 1.1) * 0.08); ball(c, 0, 0, r + 1.4, r + 1.4, '#e8863a'); ball(c, 0, 0, r, r, '#fff0d8')
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / 10) * TAU; c.fillStyle = '#ffa04d'; c.beginPath(); c.moveTo(Math.cos(a + 0.31) * 1.2, Math.sin(a + 0.31) * 1.2); c.arc(0, 0, r - 0.8, a + 0.07, a + TAU / 10 - 0.07); c.closePath(); c.fill() }
      c.restore()
    }
  }
}

/** The ladybird that sits on a stem at your level now. `walk` moves its feet, `dir` is up (1) or down (-1). */
export function ladybird(c: Ctx, x: number, y: number, walk: number, dir: number) {
  c.save(); c.translate(x, y); c.scale(1, dir)
  line(c, 0.9, '#2a1f5c', () => { for (const q of [-1.5, 0.6, 2.4]) { const s = Math.sin(walk + q) * 0.7; c.moveTo(-3.6, q + s); c.lineTo(3.6, q - s) } })
  ball(c, 0, -3, 2, 1.7, '#2a1f5c'); ball(c, 0, 0.4, 3.1, 3.5, '#f23f55'); line(c, 0.8, '#2a1f5c', () => { c.moveTo(0, -2.6); c.lineTo(0, 3.6) })
  for (const [a, b] of [[-1.5, -0.6], [1.5, -0.6], [-1.3, 1.9], [1.3, 1.9]]) ball(c, a, b, 0.65, 0.65, '#2a1f5c')
  c.restore()
}
export function butterfly(c: Ctx, x: number, y: number, flap: number, col: string) {
  c.save(); c.translate(x, y); c.rotate(0.25); const w = 0.35 + 0.65 * Math.abs(Math.cos(flap))
  for (const d of [-1, 1]) { ball(c, d * 3 * w, -1.6, 3.2 * w, 3, col); ball(c, d * 2.3 * w, 2, 2.2 * w, 2, '#ffffffcc') }
  line(c, 1.1, '#2a1f5c', () => { c.moveTo(0, -3); c.lineTo(0, 3) }); c.restore()
}

/** The watering can, in a runner's units, its handle at (0, 0). */
export function can(c: Ctx, tip: number) {
  c.save(); c.rotate(tip)
  line(c, 5, '#2a9fd6', () => { c.moveTo(18, 12); c.lineTo(36, -4) }); line(c, 9, '#bfeaff', () => { c.moveTo(33, -8); c.lineTo(40, 0) })
  line(c, 4.5, '#2a9fd6', () => { c.moveTo(-9, 14); c.quadraticCurveTo(-18, -8, 3, -3) })
  c.fillStyle = '#6fd3ff'; c.beginPath(); c.roundRect(-11, 0, 31, 25, 5); c.fill(); c.fillStyle = '#2a9fd6'; c.fillRect(-11, 17, 31, 4); c.restore()
}
export function strawHat(c: Ctx) {
  ball(c, 2, -91, 39, 8, '#e0ae4e'); c.fillStyle = '#ffd98a'; c.beginPath(); c.moveTo(-20, -92); c.quadraticCurveTo(-18, -118, 2, -118); c.quadraticCurveTo(22, -118, 24, -92); c.closePath(); c.fill()
  ball(c, 2, -92.5, 37, 6.5, '#ffd98a'); line(c, 5.5, '#ff6b8b', () => { c.moveTo(-19, -97); c.quadraticCurveTo(2, -92, 23, -97) })
}
