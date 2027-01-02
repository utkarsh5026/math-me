import { clamp, lerp } from './show/clock'
import { Lens, type V3 } from './show/solid3d'

/**
 * Where everything stands in the 3D Roll (rollBasket.ts), apart from the
 * drawing, so the page knows the shape of the picture and where each square is
 * before any model has arrived. Scene places are x right, y up, z towards you,
 * with the middle of the board at 0 and one square 1 wide.
 */

/** Height of the picture for a width of 1. */
export const SHAPE = 0.96
/** How far round and how high the camera stands (radians), and how narrow its view is. */
export const ROUND = -0.16, PITCH = 0.9, FOV = 0.5
/** Where the lid is hinged, and how tall it stands. */
export const hinge = (n: number) => -n / 2 - 0.62, rise = (n: number) => 0.42 * n + 0.28
/** Everything that has to stay in the picture: the basket's front corners, its back ones and the top of the lid. */
export const mustSee = (n: number): V3[] => { const h = n / 2, b = hinge(n) - 0.3, t = rise(n) * 0.98; return [[-h - 0.3, 0, h + 0.3], [h + 0.3, 0, h + 0.3], [-h - 0.4, 0, -h], [h + 0.4, 0, -h], [-h * 0.9, t, b], [h * 0.9, t, b]] }

const stands = new Map<string, { at: V3; far: number }>()
/** Stands the camera as close as shows all of that, whatever the shape of the picture. `shake` moves what it looks at. */
export function aim(l: Lens, n: number, aspect: number, shake: readonly [number, number] = [0, 0]) {
  const key = `${n} ${aspect.toFixed(3)}`; let v = stands.get(key)
  if (!v) {
    const must = mustSee(n), at: [number, number, number] = [0, 0.3, 0]; let d = 12
    for (let i = 0; i < 60; i++) {
      l.look(at, ROUND, PITCH, d, FOV, aspect); const q = must.map(p => l.see(p)), xs = q.map(p => p.x), ys = q.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = l.see(at).s
      at[0] += ((((x0 + x1) / 2 - 0.5) * aspect) / s) * 0.6 * Math.cos(ROUND); at[2] += (((y0 + y1) / 2 - 0.5) / s / Math.sin(PITCH)) * 0.6; d *= lerp(1, Math.max(x1 - x0, y1 - y0) / 0.985, 0.6)
    }
    v = { at, far: d }; stands.set(key, v)
  }
  l.look([v.at[0] + shake[0], v.at[1] + shake[1], v.at[2]], ROUND, PITCH, v.far, FOV, aspect)
}
/** Where a place on the board (in squares, from its corner) is in the picture, from 0 to 1. */
export const spotOn = (l: Lens, n: number, x: number, y: number, z = 0) => l.see([x - n / 2, z, y - n / 2])
/** The square under a point of the picture (0 to 1), or -1. */
export function cellOn(l: Lens, n: number, px: number, py: number) {
  const e = l.eye, q = l.under(px, py, [0, 0, 0]), k = e[1] / (e[1] - q[1] || 1e-6), x = Math.floor(e[0] + (q[0] - e[0]) * k + n / 2), y = Math.floor(e[2] + (q[2] - e[2]) * k + n / 2)
  return k <= 0 || x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x
}
/** Where the middle of a square is, in percent, for the How to play hand. */
export function basketSpot(n: number, cell: number) { const l = new Lens(); aim(l, n, 1 / SHAPE); const p = spotOn(l, n, (cell % n) + 0.5, Math.floor(cell / n) + 0.5); return { left: `${p.x * 100}%`, top: `${p.y * 100}%` } }

export interface Rect { x0: number; y0: number; x1: number; y1: number }
/**
 * Where a speech bubble of w by h goes, in the same units as the rest: over
 * Pi's head or under its feet, a little to one side or the other, wherever it
 * hides least of what the player needs to read. It never leaves the picture.
 */
export function bubbleAt(head: { x: number; y: number }, feet: number, w: number, h: number, keep: readonly Rect[], W: number, H: number) {
  let best = { left: 0, top: 0, below: false }, least = Infinity
  for (const [i, below] of [false, true].entries()) for (const [j, k] of [0.5, 0.15, 0.85].entries()) {
    const left = clamp(head.x - w * k, 4, Math.max(4, W - w - 4)), top = clamp(below ? feet : head.y - h, 4, Math.max(4, H - h - 4))
    const over = (r: Rect) => Math.max(0, Math.min(left + w, r.x1) - Math.max(left, r.x0)) * Math.max(0, Math.min(top + h, r.y1) - Math.max(top, r.y0))
    const cost = keep.reduce((s, r) => s + over(r), 0) + (i * 0.02 + j * 0.01) * w * h
    if (cost < least) { least = cost; best = { left, top, below } }
  }
  return best
}
