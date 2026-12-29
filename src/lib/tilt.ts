/**
 * Looking round a scene by tilting the phone. A phone says how it is held as
 * two angles (`beta` and `gamma`, in degrees) that jump about when it stands
 * upright, so these work from which way is up instead, which never jumps.
 */
export interface Held { side: number; nod: number }

const near = (n: number) => Math.max(-1, Math.min(1, n))
/** How far the phone leans to its right and how far its top is lifted, in radians, as its screen is turned (`angle`, 90 or 270 on its side). */
export function heldAs(beta: number, gamma: number, angle = 0): Held {
  const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180, a = (angle * Math.PI) / 180
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g)
  return { side: Math.asin(near(uy * Math.sin(a) - ux * Math.cos(a))), nod: Math.atan2(ux * Math.sin(a) + uy * Math.cos(a), uz) }
}

/** How far to turn it, in radians, to look all the way round (about 18°). */
export const FULL = 0.32
/** How much of a new way of holding the phone is taken as straight on, with each reading. */
const FOLLOW = 0.004

/** Turns readings into where the player looks from, -1 to 1 each way. How the phone is held first is straight on. */
export function lookFrom() {
  let rest: Held | null = null, was = 0
  return (beta: number, gamma: number, angle = 0) => {
    const at = heldAs(beta, gamma, angle), turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
    if (!rest || angle !== was) { rest = at; was = angle }
    rest = { side: rest.side + (at.side - rest.side) * FOLLOW, nod: rest.nod + turn(rest.nod, at.nod) * FOLLOW }
    // Its right side goes back, so the eye is now to the left of it.
    return { x: near(-(at.side - rest.side) / FULL) + 0, y: near(-turn(rest.nod, at.nod) / FULL) + 0 }
  }
}
