import { ball, type Ctx } from './chaserArt'
import { NORMAL, PIPS, type Dir, type Mat } from '../lib/roll'
import { dot, type Cam, type Vec } from './show/camera'
import { hull, lay, poly, upright } from './show/solids'

/**
 * Roll's die, drawn on a canvas: a shiny rounded block with plain round pips.
 * It has no face on purpose. The first lab version had its pips as eyes, and
 * the user found it scary, so the feelings belong to the sweet who pushes it.
 */

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
/** `k` of the way from one #rrggbb colour to another. */
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}` }

export interface Skin { name: string; face: string; light: string; dark: string; /** Which of Chaser's SWEETS pushes it, picked to stand out against it. */ sweet: number }
/** A different one on each board. */
export const SKINS: readonly Skin[] = [
  { name: 'tangerine', face: '#ff8a3d', light: '#ffae70', dark: '#bf5211', sweet: 2 },
  { name: 'grape', face: '#9b6bff', light: '#bb98ff', dark: '#5a2fc0', sweet: 5 },
  { name: 'lagoon', face: '#19b8c9', light: '#58dbe2', dark: '#0b7488', sweet: 4 },
  { name: 'cherry', face: '#ff5f6d', light: '#ff8c92', dark: '#b02a48', sweet: 1 },
  { name: 'clover', face: '#3dbb5c', light: '#74db86', dark: '#1c7a3a', sweet: 3 },
  { name: 'bubblegum', face: '#ff6fae', light: '#ff9fca', dark: '#bd3576', sweet: 0 },
]
/** The see-through die that shows where a roll would land. */
export const GHOST: Skin = { name: 'ghost', face: '#8f7bff', light: '#a896ff', dark: '#5b45d6', sweet: 0 }

/** A turn applied to a direction. */
export const on = (m: Mat, v: readonly number[]): Vec => [0, 1, 2].map(i => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) as unknown as Vec
/** Part of a roll: `deg` degrees over the leading bottom edge (90 is TURN[d] in src/lib/roll.ts). */
export function partTurn(d: Dir, deg: number): Mat {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), t = { E: 1, W: -1, S: -1, N: 1 }[d] * Math.sin(a)
  return d === 'E' || d === 'W' ? [[c, 0, t], [0, 1, 0], [-t, 0, c]] : [[1, 0, 0], [0, c, -t], [0, t, c]]
}
/** A turn on the spot, seen from above. */
export const spinZ = (a: number): Mat => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]] }

/** Which way each face's own picture lies: its right and its down, in the die's frame. */
export const FRAME: Record<number, readonly [Vec, Vec]> = {
  1: [[1, 0, 0], [0, 1, 0]], 6: [[-1, 0, 0], [0, 1, 0]], 2: [[1, 0, 0], [0, 0, -1]], 5: [[1, 0, 0], [0, 0, 1]], 3: [[0, 0, -1], [0, 1, 0]], 4: [[0, 0, 1], [0, 1, 0]],
}
/** Where a face's pips sit, -1 to 1 along its right and its down. */
export const spots = (f: number) => PIPS[f].map(i => [(i % 3) - 1, Math.floor(i / 3) - 1] as const)
/** The faces of a die turned by M that a camera sees when the die's middle is at `at` and it is `h` from middle to face. */
export const facesSeen = (cam: Cam, at: Vec, M: Mat, h: number) => [1, 2, 3, 4, 5, 6].filter(q => { const n = on(M, NORMAL[q]); return cam.sees(cam.world(at[0] + n[0] * h, at[1] + n[1] * h, at[2] + n[2] * h), n) })

/** Light from above, a little to the left and from your side. */
const SUN: Vec = [-0.34, 0.4, 0.85]

/** The die: `at` is its middle on the table, `M` which way it is turned, `h` half its size, `floor` the height it stands on and `sq` how squashed it is. */
export function drawDie(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number, floor: number, sq: number, k: Skin) {
  const put = (v: readonly number[]): Vec => { const q = on(M, v); return cam.world(at[0] + q[0] * (1 - sq * 0.45), at[1] + q[1] * (1 - sq * 0.45), floor + (at[2] + q[2] - floor) * (1 + sq)) }
  // The body: a block with its corners rounded off, a dark edge behind it.
  const ro = h * 0.24, inn = h - ro, ends: Vec[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) ends.push([x * inn, y * inn, z * inn])
  const rim = hull(ends.map(v => cam.px(put(v)))), f = cam.px(put([0, 0, 0])).f
  c.lineJoin = 'round'; poly(c, rim); c.strokeStyle = k.dark; c.lineWidth = (ro * 2 + 0.05) * f; c.stroke()
  poly(c, rim); c.fillStyle = c.strokeStyle = mix(k.face, k.dark, 0.32); c.lineWidth = ro * 2 * f; c.fill(); c.stroke()
  for (const q of facesSeen(cam, at, M, h)) {
    const [R, D] = FRAME[q], N = NORMAL[q], n = on(M, N), lit = dot(n, SUN), e = h * 0.93, r = h * 0.34
    const spot = (x: number, y: number) => put([0, 1, 2].map(j => R[j] * x + D[j] * y + N[j] * h)), flat = (x: number, y: number) => cam.px(spot(x, y)), pts: { x: number; y: number }[] = []
    const corner = (x: number, y: number, a: number) => { for (let i = 0; i <= 4; i++) { const u = a + (i / 4) * Math.PI * 0.5; pts.push(flat(x + Math.cos(u) * r, y + Math.sin(u) * r)) } }
    corner(e - r, e - r, 0); corner(-e + r, e - r, Math.PI / 2); corner(-e + r, -e + r, Math.PI); corner(e - r, -e + r, Math.PI * 1.5)
    poly(c, pts); c.fillStyle = lit > 0.42 ? mix(k.face, k.light, Math.min(1, (lit - 0.42) * 2.1)) : mix(k.face, k.dark, Math.min(0.5, (0.42 - lit) * 0.6)); c.fill()
    if (lit > 0.6) {
      // A shine along whichever of its edges is highest on the screen.
      const w = 0.72 * h, l = 0.4 * h, edge = [[-l, -w, l, -w], [-l, w, l, w], [-w, -l, -w, l], [w, -l, w, l]].map(([a, b, x, y]) => [flat(a, b), flat(x, y)]).sort((a, b) => a[0].y + a[1].y - b[0].y - b[1].y + (a[0].x + a[1].x - b[0].x - b[1].x) * 0.3)[0]
      c.strokeStyle = '#ffffffaa'; c.lineCap = 'round'; c.lineWidth = h * 0.09 * f; c.beginPath(); c.moveTo(edge[0].x, edge[0].y); c.lineTo(edge[1].x, edge[1].y); c.stroke()
    }
    const { right, down } = upright(cam.up, n), gap = h * 0.54, size = h * 0.2
    for (const [x, y] of spots(q)) lay(c, cam, spot(x * gap, y * gap), right, down, () => { ball(c, 0, 0, size * 1.12, size * 1.12, mix(k.face, k.dark, 0.45)); ball(c, 0, size * 0.1, size, size, '#ffffff') })
  }
}

/** The die's shadow on the floor: the outline of its corners, slipping away from the light as it goes up. */
export function shadow(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number, floor: number, alpha: number) {
  const ends: { x: number; y: number }[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const q = on(M, [x * h * 0.94, y * h * 0.94, z * h * 0.94]), up = Math.max(0, at[2] + q[2] - floor); ends.push(cam.p(at[0] + q[0] + up * 0.24, at[1] + q[1] - up * 0.1, floor)) }
  c.globalAlpha = alpha * Math.max(0.35, 1 - (at[2] - h - floor) * 0.3); poly(c, hull(ends)); c.fillStyle = '#2a1030'; c.fill(); c.globalAlpha = 1
}

/** A number's pips, painted flat: in the socket, on a sign. `right` and `down` in space, `size` half the picture. */
export function pips(c: Ctx, cam: Cam, n: number, at: Vec, right: Vec, down: Vec, size: number, col: string) {
  lay(c, cam, at, right, down, () => { for (const [x, y] of spots(n)) ball(c, x * size * 0.56, y * size * 0.56, size * 0.21, size * 0.21, col) })
}
