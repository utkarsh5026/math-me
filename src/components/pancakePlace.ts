import type { Vec } from './show/camera'
import { Lens, type V3 } from './show/solid3d'

/**
 * Where everything stands in the 3D Pancakes (pancakePicnic.ts), apart from the
 * drawing, so the page knows the shape of the picture and where each pancake is
 * before any model has arrived. Places are x right, y towards you, z up, as in
 * pancakeShow.ts, with the ground at 0 and the middle of the stack in the middle.
 */

/** One of the show's units in the painter's, where the pancakes start, how far the camera looks down, and how narrow its view is. */
export const G = 0.7, BASE = 0.2, PITCH = 0.075
const FOV = 0.3
/** What must fit, left and right: the board under the stack on one side, Pi on its spatula on the other. */
const LEFT = -2.32, RIGHT = 3.28
export const WIDE = RIGHT - LEFT
/** Room over the stack for the lot held up, and for Pi's hat when it lifts only the top two. */
const HEAD = 1.35
/** Seen in perspective a very wide pancake hides the number of a very small one under it, so here the small ones are a little wider than in the flat picture and all a little thicker. */
export const thickOn = (n: number) => (n <= 5 ? 0.5 : n <= 7 ? 0.47 : 0.43)
export const wideOn = (v: number, n: number) => 2 * (0.47 + (0.53 * v) / n)
/** Height of the picture for a width of 1. */
export const picnicShape = (n: number) => (BASE + n * thickOn(n) + HEAD + 0.62) / WIDE

/** Stands the camera so that the board, the stack and Pi all fit, in any shape of picture. `zoom` below 1 steps back, and `shake` is 0 to 1. */
export function aim(lens: Lens, n: number, aspect: number, zoom = 1, shake: readonly [number, number] = [0, 0]) {
  const z = 1 / zoom, top = BASE + n * thickOn(n) + HEAD, mid = (LEFT + RIGHT) / 2, must: V3[] = []
  for (const [x, y, d] of [[LEFT, 0, 1], [RIGHT, 0, 1], [LEFT, top / 2, 0], [RIGHT, top / 2, 0], [mid, top, 0], [mid, -0.5, 1.6]]) must.push([(mid + (x - mid) * z) * G, (y < 0 ? y : (y + 0.5) * z - 0.5) * G, d * G])
  const sp = Math.sin(PITCH), cp = Math.cos(PITCH), back: V3 = [0, sp, cp], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], t = Math.tan(FOV / 2), sides: [V3, number][] = [[[1, 0, 0], t * aspect], [[0, cp, -sp], t]]
  const edge = ([a, q]: [V3, number], k: 1 | -1) => Math.max(...must.map(p => k * dot(p, a) + q * dot(p, back))), far = Math.max(...sides.map(q => (edge(q, 1) + edge(q, -1)) / (2 * q[1])))
  const at: [number, number, number] = [shake[0], shake[1], 0]
  for (const q of sides) { const m = (edge(q, 1) - edge(q, -1)) / 2; for (const i of [0, 1, 2]) at[i] += q[0][i] * m }
  lens.look(at, 0, PITCH, far, FOV, aspect)
}

/** Where a place is on a canvas of w by h, and how many pixels one unit is there. */
export function pointOn(lens: Lens, [x, y, z]: Vec, w: number, h: number) { const p = lens.see([x * G, z * G, y * G]); return { x: p.x * w, y: p.y * h, f: p.s * h * G } }

/** How far down the canvas place j ends, by the stack at rest: the foot of its front edge. With j -1, where the top one begins. */
function foot(lens: Lens, stack: readonly number[], j: number, w: number, h: number) {
  const n = stack.length, r = wideOn(stack[Math.max(0, j)], n)
  return pointOn(lens, [0, (r + 1.4) / 2, BASE + (n - 1 - j) * thickOn(n)], w, h).y
}

/**
 * The place under a point of the canvas, or null when it is off the stack.
 * From the top down, the first one whose foot is below the press. Its own top
 * edge isn't asked: a narrow one's foot is further back, so between it and a
 * wide one under it there is a strip of the wide one's top, which must count too.
 */
export function rowOn(lens: Lens, stack: readonly number[], px: number, py: number, w: number, h: number): number | null {
  const n = stack.length, mid = pointOn(lens, [0, 1.4, 1], w, h), side = Math.abs(px - mid.x) / mid.f
  if (py <= foot(lens, stack, -1, w, h) - 14) return null
  const j = stack.findIndex((_, i) => py <= foot(lens, stack, i, w, h) + (i === n - 1 ? 16 : 0))
  return j >= 0 && side <= Math.max(wideOn(stack[j], n) + 0.3, 1.2) ? j : null
}

/** The part of the picture that place j takes up at rest, in percent, for the button that lies over it. */
export function boxOn(stack: readonly number[], j: number) {
  const lens = new Lens(), n = stack.length, r = wideOn(stack[j], n), h = picnicShape(n), at = (x: number) => pointOn(lens, [x, 0.3, 1], 1, h).x * 100
  aim(lens, n, 1 / h)
  const top = (foot(lens, stack, j - 1, 1, h) / h) * 100
  return { left: at(-r), top, width: at(r) - at(-r), height: (foot(lens, stack, j, 1, h) / h) * 100 - top }
}
