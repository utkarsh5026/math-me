import { layout } from '../../lib/dollar'

/**
 * Where things are in the Dollar Game's village, apart from the drawing: the
 * plots, the camera, and where a plot is on the picture, so the page can lay a
 * real button over every villager before any model has arrived.
 */
export type P3 = readonly [number, number, number]
export const FOV = 0.4
/** How far the ring of plots is from the middle, and how much longer it is drawn away from you, to make up for the camera's slant. */
export const RING = 2
export interface Cam { at: P3; pitch: number; half: number; aspect: number; deep: number }
export const HILL_CAM: Cam = { at: [0, 0.2, 0.16], pitch: 0.86, half: 2.86, aspect: 0.94, deep: 1.1 }
export const BOOK_CAM: Cam = { at: [0, 0.2, 0.12], pitch: 0.79, half: 2.86, aspect: 0.94, deep: 1.2 }
/** The middle of each plot, on the ground. */
export const plots = (n: number, c: Cam): readonly (readonly [number, number])[] => layout(n).map(([x, y]) => [((x - 50) / 34) * RING, ((y - 49) / 34) * RING * c.deep] as const)
export const farOf = (c: Cam, aspect = c.aspect) => c.half / Math.min(aspect, c.aspect) / Math.tan(FOV / 2)
/** Where a point is on the picture, from 0 to 1 across and down, and how big one unit is there as a share of its height. */
export function see(c: Cam, [x, y, z]: P3, aspect = c.aspect) {
  const k = 1 / Math.tan(FOV / 2) / 2, s = Math.sin(c.pitch), q = Math.cos(c.pitch), dx = x - c.at[0], dy = y - c.at[1], dz = z - c.at[2], deep = farOf(c, aspect) - dy * s - dz * q
  return { x: 0.5 + (k * dx) / aspect / deep, y: 0.5 - (k * (dy * q - dz * s)) / deep, s: k / deep }
}
