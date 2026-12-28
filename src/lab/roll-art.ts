import { ball, INK, line, type Ctx } from '../components/chaserArt'
import { NORMAL, PIPS, type Mat } from '../lib/roll'
import { dot, hull, lay, on, poly, upright, type Cam, type Vec } from './roll-kit'

/**
 * Roll's die, drawn on a canvas: a rounded block whose pips are its eyes. One
 * pip is a cyclops, two is a face, six is a crowd. An eye that shuts keeps its
 * round lid, so every face still counts the same with its eyes closed.
 */

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
/** `k` of the way from one #rrggbb colour to another. */
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}` }

export interface Skin { name: string; face: string; light: string; dark: string; lid: string }
/** A different one on each board. */
export const SKINS: readonly Skin[] = [
  { name: 'Cherry', face: '#ff5f6d', light: '#ff8c92', dark: '#b02a48', lid: '#e2455c' },
  { name: 'Grape', face: '#9b6bff', light: '#bb98ff', dark: '#5a2fc0', lid: '#7f50e6' },
  { name: 'Lagoon', face: '#19b8c9', light: '#58dbe2', dark: '#0b7488', lid: '#0f9cb0' },
  { name: 'Tangerine', face: '#ff8a3d', light: '#ffae70', dark: '#bf5211', lid: '#ea7127' },
  { name: 'Clover', face: '#3dbb5c', light: '#74db86', dark: '#1c7a3a', lid: '#2ca24b' },
  { name: 'Bubblegum', face: '#ff6fae', light: '#ff9fca', dark: '#bd3576', lid: '#ea5297' },
]

export type EyeMood = 'ok' | 'squeeze' | 'happy' | 'dizzy' | 'wide'
export type Mouth = 'smile' | 'o' | 'grit' | 'grin' | 'flat' | 'yawn' | 'frown'

/** One eye of radius 1 at the origin. `up` is how far open it is, `x` and `y` where it looks. */
export function eye(c: Ctx, k: Skin, up: number, x: number, y: number, mood: EyeMood, t: number) {
  ball(c, 0, 0, 1.1, 1.1, k.dark)
  if (mood === 'happy' || mood === 'squeeze' || up < 0.12) {
    ball(c, 0, 0, 0.98, 0.98, k.lid)
    line(c, 0.3, INK, () => {
      if (mood === 'happy') { c.moveTo(-0.6, 0.28); c.quadraticCurveTo(0, -0.72, 0.6, 0.28) }
      else if (mood === 'squeeze') { c.moveTo(-0.55, -0.32); c.quadraticCurveTo(0, 0.5, 0.55, -0.32); c.moveTo(-0.5, 0.42); c.lineTo(0.5, 0.42) }
      else { c.moveTo(-0.62, 0.05); c.quadraticCurveTo(0, 0.6, 0.62, 0.05) }
    })
    return
  }
  ball(c, 0, 0, 0.98, 0.98, '#ffffff')
  if (mood === 'dizzy') { line(c, 0.2, INK, () => { for (let i = 0; i <= 22; i++) { const a = i * 0.55 + t * 9, q = (i / 22) * 0.74; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q) } }); return }
  const r = mood === 'wide' ? 0.36 : 0.54
  ball(c, x * 0.4, y * 0.4, r, r, INK); ball(c, x * 0.4 - r * 0.32, y * 0.4 - r * 0.36, r * 0.34, r * 0.34, '#ffffff')
  if (up < 0.98) {
    c.save(); c.beginPath(); c.arc(0, 0, 1, 0, 7); c.clip()
    const at = -1 + 2 * (1 - up); c.fillStyle = k.lid; c.fillRect(-1.1, -1.1, 2.2, at + 1.1); c.fillStyle = k.dark; c.fillRect(-1.1, at - 0.08, 2.2, 0.16); c.restore()
  }
}

/** The mouth, about 1 wide each way at the origin; `k` is how much of it shows. */
function mouth(c: Ctx, m: Mouth, k: number, t: number) {
  c.scale(k, k)
  const open = (w: number, h: number) => { c.save(); c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -h * 0.2, w, 0); c.quadraticCurveTo(w * 0.9, h, 0, h); c.quadraticCurveTo(-w * 0.9, h, -w, 0); c.closePath(); c.fillStyle = '#4a1230'; c.fill(); c.clip(); ball(c, 0, h, w * 0.6, h * 0.42, '#ff8fa8'); c.restore() }
  switch (m) {
    case 'smile': line(c, 0.28, INK, () => { c.moveTo(-0.7, -0.1); c.quadraticCurveTo(0, 0.7, 0.7, -0.1) }); break
    case 'flat': line(c, 0.28, INK, () => { c.moveTo(-0.5, 0.1); c.lineTo(0.5, 0.1) }); break
    case 'frown': line(c, 0.28, INK, () => { c.moveTo(-0.6, 0.4); c.quadraticCurveTo(0, -0.35, 0.6, 0.4) }); break
    case 'o': ball(c, 0, 0.1, 0.42, 0.5, '#4a1230'); ball(c, 0, 0.4, 0.26, 0.2, '#ff8fa8'); break
    case 'yawn': ball(c, 0, 0.1, 0.6, 0.72 + Math.sin(t * 5) * 0.08, '#4a1230'); ball(c, 0, 0.5, 0.4, 0.3, '#ff8fa8'); break
    case 'grit': c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(-0.72, -0.25, 1.44, 0.7, 0.2); c.fill(); line(c, 0.16, INK, () => { c.roundRect(-0.72, -0.25, 1.44, 0.7, 0.2); for (const x of [-0.3, 0.12, 0.46]) { c.moveTo(x, -0.2); c.lineTo(x, 0.4) } }); break
    case 'grin': open(0.95, 1); break
  }
}

/** Which way each face's own picture lies: its right and its down, in the die's frame. The same pips the old board drew. */
export const FRAME: Record<number, readonly [Vec, Vec]> = {
  1: [[1, 0, 0], [0, 1, 0]], 6: [[-1, 0, 0], [0, 1, 0]], 2: [[1, 0, 0], [0, 0, -1]], 5: [[1, 0, 0], [0, 0, 1]], 3: [[0, 0, -1], [0, 1, 0]], 4: [[0, 0, 1], [0, 1, 0]],
}
/** Where a face's pips sit, -1 to 1 along its right and its down. */
export const spots = (f: number) => PIPS[f].map(i => [(i % 3) - 1, Math.floor(i / 3) - 1] as const)

export interface Pose {
  /** How far open each pip's eye is, by face. */
  lids: Record<number, readonly number[]>
  /** The way it looks, in space. */
  gaze: Vec
  mood: EyeMood
  mouth: Mouth
  /** The face that wears the mouth, and how much of it shows. */
  mouthOn: number
  mouthK: number
  t: number
}

/** Light from above, a little to the left and from your side. */
const SUN: Vec = [-0.34, 0.4, 0.85]

/**
 * The die: `at` is its middle on the table, `M` which way it is turned, `h`
 * half its size, `floor` the height it stands on and `sq` how squashed it is.
 */
export function drawDie(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number, floor: number, sq: number, k: Skin, pose: Pose | null) {
  const put = (v: Vec): Vec => { const q = on(M, v); return cam.world(at[0] + q[0] * (1 - sq * 0.45), at[1] + q[1] * (1 - sq * 0.45), floor + (at[2] + q[2] - floor) * (1 + sq)) }
  // The body: a block with its corners rounded off, a dark edge behind it.
  const ro = h * 0.24, inn = h - ro, ends: Vec[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) ends.push([x * inn, y * inn, z * inn])
  const rim = hull(ends.map(v => cam.px(put(v)))), f = cam.px(put([0, 0, 0])).f
  c.lineJoin = 'round'; poly(c, rim); c.strokeStyle = k.dark; c.lineWidth = (ro * 2 + 0.05) * f; c.stroke()
  poly(c, rim); c.fillStyle = c.strokeStyle = mix(k.face, k.dark, 0.32); c.lineWidth = ro * 2 * f; c.fill(); c.stroke()
  const seen: { f: number; n: Vec; mid: Vec }[] = []
  for (const q of [1, 2, 3, 4, 5, 6]) {
    const n = cam.turn(on(M, NORMAL[q])), mid = put(NORMAL[q].map(v => v * h) as unknown as Vec)
    if (cam.sees(mid, n)) seen.push({ f: q, n, mid })
  }
  for (const { f: q, n } of seen) {
    const [R, D] = FRAME[q], N = NORMAL[q], e = h * 0.93, r = h * 0.34, pts: Vec[] = []
    const add = (x: number, y: number, a: number) => { for (let i = 0; i <= 4; i++) { const u = a + (i / 4) * Math.PI * 0.5, X = x + Math.cos(u) * r, Y = y + Math.sin(u) * r; pts.push([R[0] * X + D[0] * Y + N[0] * h, R[1] * X + D[1] * Y + N[1] * h, R[2] * X + D[2] * Y + N[2] * h]) } }
    add(e - r, e - r, 0); add(-e + r, e - r, Math.PI / 2); add(-e + r, -e + r, Math.PI); add(e - r, -e + r, Math.PI * 1.5)
    const lit = dot(n, SUN)
    poly(c, pts.map(v => cam.px(put(v)))); c.fillStyle = lit > 0.42 ? mix(k.face, k.light, Math.min(1, (lit - 0.42) * 2.1)) : mix(k.face, k.dark, Math.min(0.5, (0.42 - lit) * 0.6)); c.fill()
  }
  // The eyes, and a mouth on the face that is in front.
  const gap = h * 0.56, r = h * 0.245
  for (const { f: q, n, mid } of seen) {
    const [R, D] = FRAME[q], N = NORMAL[q], { right, down } = upright(cam.up, n)
    const lx = pose ? dot(pose.gaze, right) : 0, ly = pose ? dot(pose.gaze, down) : 0, far = Math.max(1, Math.hypot(lx, ly))
    spots(q).forEach(([gx, gy], i) => {
      const spot = put([0, 1, 2].map(j => (R[j] * gx + D[j] * gy) * gap + N[j] * h) as unknown as Vec)
      lay(c, cam, spot, right, down, () => { c.scale(r, r); if (pose) eye(c, k, pose.lids[q][i], lx / far, ly / far, pose.mood, pose.t); else ball(c, 0, 0, 1, 1, '#ffffff') })
    })
    if (pose && q === pose.mouthOn && pose.mouthK > 0.03) {
      // Below the pips, or between the two rows of a six that lies on its side.
      const flat = q === 6 && Math.abs(dot(cam.turn(on(M, D)), down)) < 0.7, low = flat ? 0 : h * (q === 1 ? 0.52 : q === 6 || q === 4 ? 0.5 : 0.62)
      lay(c, cam, [mid[0] + down[0] * low, mid[1] + down[1] * low, mid[2] + down[2] * low], right, down, () => { c.scale(h * 0.2, h * 0.2); mouth(c, pose.mouth, pose.mouthK, pose.t) })
    }
  }
}

/** The die's shadow on the floor: the outline of its corners, slipping away from the light as it goes up. */
export function shadow(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number, floor: number, alpha: number) {
  const ends: { x: number; y: number }[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const q = on(M, [x * h * 0.94, y * h * 0.94, z * h * 0.94]), up = Math.max(0, at[2] + q[2] - floor); ends.push(cam.p(at[0] + q[0] + up * 0.24, at[1] + q[1] - up * 0.1, floor)) }
  c.globalAlpha = alpha * Math.max(0.35, 1 - (at[2] - h - floor) * 0.3); poly(c, hull(ends)); c.fillStyle = '#2a1030'; c.fill(); c.globalAlpha = 1
}

/** A face's pips, painted flat: on the goal, or on a sign. `right` and `down` in space, `size` half the picture. */
export function pips(c: Ctx, cam: Cam, n: number, at: Vec, right: Vec, down: Vec, size: number, col: string) {
  lay(c, cam, at, right, down, () => { for (const [x, y] of spots(n)) ball(c, x * size * 0.56, y * size * 0.56, size * 0.21, size * 0.21, col) })
}
