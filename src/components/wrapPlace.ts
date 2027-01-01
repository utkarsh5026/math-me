import { Lens, type V3 } from './show/solid3d'
import type { Axis } from '../lib/wrap'

/**
 * Where things are in Wrap's oasis, apart from the drawing: the squares, the
 * burrows and the camera, and where a place is on the picture, so a real
 * button can lie at every burrow before anything has been fetched.
 */
export const PITCH = 1.1, YAW = -0.3
const FOV = 0.62, lerp = (a: number, b: number, k: number) => a + (b - a) * k
export interface Arrow { key: string; axis: Axis; index: number; k: 1 | -1; /** From 0 to 1 across and down. */ x: number; y: number; /** The way it points, in radians. */ turn: number }

export class Place {
  /** One square, half the board, and how far from the middle the burrows are. */
  readonly q: number; readonly half: number; readonly hole: number
  /** Where Pi floats. */
  readonly pi: V3
  readonly lens = new Lens(); private readonly views = new Map<string, { at: V3; far: number }>()
  constructor(readonly n: number) { this.q = [1.18, 0.98, 0.82][n - 3]; this.half = (n * this.q) / 2; this.hole = this.half + 0.36 * this.q; this.pi = [-0.25, 0, -this.half - 1.15] }
  /** The middle of a square, on the sand. */
  at(row: number, col: number): V3 { return [(col + 0.5) * this.q - this.half, 0, (row + 0.5) * this.q - this.half] }
  /** What has to be in the picture: every burrow, and Pi. */
  get must(): V3[] { const h = this.half, d = h + 0.6 * this.q, [x, , z] = this.pi; return [[-d, 0, h], [d, 0, h], [-d, 0, -h], [d, 0, -h], [-h, 0, d], [h, 0, d], [x - 0.5, 1.62, z], [x + 0.5, 1.62, z]] }
  /** Points the camera so that all of it just fits a picture this much wider than tall. */
  aim(a: number, shake = 0) {
    const k = a.toFixed(3); let v = this.views.get(k)
    if (!v) {
      const { must } = this, l = new Lens(), mid = (i: 0 | 2) => must.reduce((s, p) => s + p[i], 0) / must.length, at: [number, number, number] = [mid(0), 0, mid(2)], c = Math.cos(YAW), sn = Math.sin(YAW); let far = 12
      for (let i = 0; i < 60; i++) {
        l.look(at, YAW, PITCH, far, FOV, a); const s = must.map(p => l.see(p)), xs = s.map(p => p.x), ys = s.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), unit = l.see(at).s
        // The board sits a little below the middle.
        const dx = ((x0 + x1) / 2 - 0.5) * a / unit, dy = ((y0 + y1) / 2 - 0.5 - 0.015) / unit
        at[0] += (dx * c + dy * sn) * 0.7; at[2] += (dy * c - dx * sn) * 0.7; far *= lerp(1, Math.max((x1 - x0) / 0.97, (y1 - y0) / 0.97), 0.6)
      }
      v = { at, far }; this.views.set(k, v)
    }
    this.lens.look([v.at[0] + shake, v.at[1], v.at[2]], YAW, PITCH, v.far, FOV, a); return this.lens
  }
  /** What a finger points at, in squares from the board's corner. */
  spot(x: number, y: number) { const e = this.lens.eye, p = this.lens.under(x, y, [0, 0, 0]), k = (0.25 * this.q - e[1]) / (p[1] - e[1]); return { col: (e[0] + (p[0] - e[0]) * k + this.half) / this.q, row: (e[2] + (p[2] - e[2]) * k + this.half) / this.q } }
  /** Just over whoever stands in square `i`. */
  head(i: number) { const p = this.at(Math.floor(i / this.n), i % this.n); return this.lens.see([p[0], 0.8 * this.q, p[2]]) }
  /** An arrow at every burrow, for a picture this much wider than tall. */
  ends(a: number): Arrow[] {
    const l = this.aim(a)
    return (['row', 'col'] as const).flatMap(axis => Array.from({ length: this.n }, (_, index) => ([1, -1] as const).map(k => {
      const m = this.at(index, index), put = (d: number): V3 => (axis === 'row' ? [k * d, 0.02, m[2]] : [m[0], 0.02, k * d]), s = l.see(put(this.hole)), b = l.see(put(this.hole + 0.1))
      return { key: `${axis}${index}${k > 0 ? '+' : '-'}`, axis, index, k, x: s.x, y: s.y, turn: Math.atan2(b.y - s.y, (b.x - s.x) * a) }
    })).flat())
  }
}
