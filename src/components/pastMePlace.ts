/**
 * Past Me's garden apart from the drawing: how the camera looks at it, so the
 * page knows which square is under a finger, and where to put a speech bubble
 * or the How to play hand, before any model has arrived. A square is 1 wide and
 * the room's middle is at 0. pastMeGarden.test.ts checks it against the lens.
 */

/** The shape of the picture (width over height), and how narrow the view is. */
export const ASPECT = 1.14, FOV = 0.4
export interface View { at: readonly [number, number, number]; pitch: number; far: number }
/** Where square c of an n by n room is, from its middle. */
export const across = (c: number, n: number) => (c % n) - (n - 1) / 2
export const along = (c: number, n: number) => Math.floor(c / n) - (n - 1) / 2
/** The camera for an n by n room. `near` goes from 0 to 1 as it comes down a little towards the way out. */
export function viewOf(n: number, exit = 0, near = 0, aspect = ASPECT): View {
  const half = n / 2 + 0.35, far = Math.max((half / aspect) * 1.04, half * 0.88) / Math.tan(FOV / 2)
  return { at: [across(exit, n) * 0.08 * near, 0.1, 0.02 + along(exit, n) * 0.08 * near], pitch: 0.98 - 0.12 * near, far }
}
/** Where a point is on the picture, from 0 to 1 across and down. */
export function see(v: View, x: number, y: number, z: number, aspect = ASPECT) {
  const k = 1 / Math.tan(FOV / 2) / 2, s = Math.sin(v.pitch), c = Math.cos(v.pitch), dx = x - v.at[0], dy = y - v.at[1], dz = z - v.at[2], deep = v.far - dy * s - dz * c
  return { x: 0.5 + (k * dx) / aspect / deep, y: 0.5 - (k * (dy * c - dz * s)) / deep }
}
/** Where a square is on the picture, `up` above its floor. */
export const seeCell = (cell: number, n: number, up = 0, v = viewOf(n)) => see(v, across(cell, n), up, along(cell, n))
/** The square under a finger, or null outside the room. */
export function cellUnder(x: number, y: number, n: number): number | null {
  const v = viewOf(n), t = Math.tan(FOV / 2), s = Math.sin(v.pitch), c = Math.cos(v.pitch), a = (x * 2 - 1) * t * ASPECT, b = (1 - y * 2) * t
  const down = b * c - s, d = -(v.at[1] + v.far * s) / down, col = Math.round(v.at[0] + a * d + (n - 1) / 2), row = Math.round(v.at[2] + v.far * c + (-b * s - c) * d + (n - 1) / 2)
  return col < 0 || row < 0 || col >= n || row >= n ? null : row * n + col + 0
}
