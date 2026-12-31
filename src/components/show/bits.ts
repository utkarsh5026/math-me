import { ball, star, word, type Ctx } from '../chaserArt'
import type { Cam } from './camera'
import { clamp, out } from './clock'

/** All a bit asks of a camera: where a point is, and how flat a ring lies. A flat scene can give its own. */
export type Eye = Pick<Cam, 'p' | 'cos'>

/** What flies about when something happens: dust, chips, stars, paper, rings and fat cartoon words (K5 in docs/feel/kit.md). At most 120 at once. */

export type BitKind = 'chip' | 'puff' | 'star' | 'ring' | 'paper'
export interface Bit { k: BitKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; r: number; col: string; a: number; va: number }
interface Word { s: string; x: number; y: number; z: number; t: number; life: number; px: number; col: string; rot: number }

export class Bits {
  calm = false
  private bits: Bit[] = []
  private words: Word[] = []
  private readonly dice: () => number
  constructor(dice: () => number) { this.dice = dice }
  /** Something still flies or is still said. */
  get busy() { return this.bits.length + this.words.length > 0 }
  /** For a 3D scene, which draws them as things of its own. */
  get flying(): readonly Bit[] { return this.bits }
  clear() { this.words = [] }
  spray(k: BitKind, count: number, x: number, y: number, z: number, speed: number, cols: readonly string[], r = 0.06, life = 0.7, wide = 0) {
    if (this.calm) return
    for (let i = 0; i < count; i++) {
      const a = (i / count + this.dice() * 0.2) * Math.PI * 2, v = speed * (0.5 + this.dice() * 0.7)
      this.bits.push({ k, x: x + Math.cos(a) * wide, y: y + Math.sin(a) * wide, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: k === 'puff' ? 0.3 * this.dice() : speed * (0.7 + this.dice()), t: 0, life: life * (0.7 + this.dice() * 0.6), r: r * (0.7 + this.dice() * 0.7), col: cols[i % cols.length], a: a * 2, va: (this.dice() - 0.5) * 16 })
    }
    if (this.bits.length > 120) this.bits.splice(0, this.bits.length - 120)
  }
  ring(x: number, y: number, z: number, r: number, col: string, life = 0.4) { if (!this.calm) this.bits.push({ k: 'ring', x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life, r, col, a: 0, va: 0 }) }
  shout(s: string, x: number, y: number, z: number, px: number, col: string, life = 0.9) { this.words.push({ s, x, y, z, t: 0, life, px, col, rot: (this.dice() - 0.5) * 0.2 }) }
  update(d: number) {
    for (const b of this.bits) {
      b.t += d; if (b.k === 'ring') continue
      const drag = b.k === 'puff' ? 4 : b.k === 'paper' ? 2 : 0.6, g = b.k === 'puff' ? -0.5 : b.k === 'paper' ? 3.2 : 11
      b.vx -= b.vx * drag * d; b.vy -= b.vy * drag * d; b.vz -= g * d; b.x += b.vx * d; b.y += b.vy * d; b.z += b.vz * d; b.a += b.va * d
      if (b.z < 0 && b.k !== 'puff') { b.z = 0; b.vz *= -0.4; b.vx *= 0.6; b.vy *= 0.6 }
    }
    this.bits = this.bits.filter(b => b.t < b.life)
    for (const w of this.words) w.t += d
    this.words = this.words.filter(w => w.t < w.life)
  }
  /** `only` leaves out the other kinds. */
  draw(c: Ctx, cam: Eye, only?: BitKind) {
    for (const b of this.bits) {
      if (only && b.k !== only) continue
      const p = cam.p(b.x, b.y, b.z), k = b.t / b.life, r = b.r * p.f
      c.save(); c.translate(p.x, p.y); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1
      if (b.k === 'ring') { const q = p.f * b.r * (0.4 + out(k) * 0.9); c.globalAlpha = 1 - k; c.strokeStyle = b.col; c.lineWidth = p.f * 0.09 * (1 - k); c.beginPath(); c.ellipse(0, 0, q, q * cam.cos, 0, 0, 7); c.stroke() }
      else if (b.k === 'puff') { c.globalAlpha *= 0.8; ball(c, 0, 0, r * (0.7 + k), r * (0.7 + k), b.col) }
      else if (b.k === 'star') { c.rotate(b.a); star(c, r, b.col) }
      else { c.rotate(b.a); if (b.k === 'paper') c.scale(1, Math.cos(b.a * 2)); c.fillStyle = b.col; c.fillRect(-r / 2, -r / 2, r, b.k === 'paper' ? r * 1.6 : r) }
      c.restore()
    }
  }
  /** Words stay on the canvas. `top` is where its upper edge is when the scene is drawn smaller than the canvas. */
  drawWords(c: Ctx, cam: Eye, w: number, h: number, top = 0) {
    for (const o of this.words) {
      const p = cam.p(o.x, o.y, o.z + o.t * 0.25), px = (o.px * w) / 360, k = o.t / o.life, half = o.s.length * px * 0.41
      const pop = this.calm ? 1 : o.t < 0.1 ? 0.3 + (o.t / 0.1) * 1.1 : o.t < 0.2 ? 1.4 - ((o.t - 0.1) / 0.1) * 0.4 : 1
      c.save(); c.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1; c.translate(clamp(p.x, Math.min(half, w / 2), Math.max(w - half, w / 2)), clamp(p.y, top + px * 0.8, h - px * 0.8)); c.rotate(o.rot); c.scale(pop, pop); word(c, o.s, px, o.col); c.restore()
    }
  }
}
