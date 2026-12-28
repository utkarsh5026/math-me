import { ball, INK, line, type Ctx } from '../components/chaserArt'
import { NORMAL, PIPS, type Mat } from '../lib/roll'
import { dot, hull, lay, on, poly, upright, type Cam, type Vec } from './roll-kit'

/**
 * Roll's dice, drawn on a canvas: a rounded block with plain round pips, in
 * three kinds. Nothing on them looks like a pip but the pips. (The first try
 * had the pips as eyes, and a crowd of them staring was scary.)
 */

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
/** `k` of the way from one #rrggbb colour to another. */
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}` }

/** The three dice: one pushed about by a friend, one that is a pet, one that is only a lovely thing to roll. */
export type Kind = 'friend' | 'pet' | 'plain'
export type Stuff = 'gloss' | 'wood' | 'jelly' | 'fur'
export type Ears = 'bunny' | 'cat' | 'bear' | 'frog' | 'chick' | 'mouse'
export interface Skin { name: string; face: string; light: string; dark: string; pip: string; stuff: Stuff; ears?: Ears; /** Inside of the ears. */ inner?: string }
const gloss = (name: string, face: string, light: string, dark: string): Skin => ({ name, face, light, dark, pip: '#ffffff', stuff: 'gloss' })
/** A different one on each board. */
export const SKINS: Record<Kind, readonly Skin[]> = {
  friend: [
    gloss('cherry', '#ff5f6d', '#ff8c92', '#b02a48'), gloss('grape', '#9b6bff', '#bb98ff', '#5a2fc0'), gloss('lagoon', '#19b8c9', '#58dbe2', '#0b7488'),
    gloss('tangerine', '#ff8a3d', '#ffae70', '#bf5211'), gloss('clover', '#3dbb5c', '#74db86', '#1c7a3a'), gloss('bubblegum', '#ff6fae', '#ff9fca', '#bd3576'),
  ],
  pet: [
    { name: 'bunny', face: '#fff3ee', light: '#ffffff', dark: '#d9a9a4', pip: '#ff8fab', stuff: 'fur', ears: 'bunny', inner: '#ffb9c8' },
    { name: 'cat', face: '#ffb25e', light: '#ffcb8c', dark: '#c9702a', pip: '#fff6e6', stuff: 'fur', ears: 'cat', inner: '#ffdcc0' },
    { name: 'bear', face: '#b98058', light: '#d29f78', dark: '#7a4a2a', pip: '#ffe9cf', stuff: 'fur', ears: 'bear', inner: '#e8bd94' },
    { name: 'frog', face: '#7fd069', light: '#a5e58f', dark: '#3f8a37', pip: '#f4ffe2', stuff: 'fur', ears: 'frog', inner: '#c9f5b4' },
    { name: 'chick', face: '#ffd84d', light: '#ffe887', dark: '#d99a00', pip: '#f0722a', stuff: 'fur', ears: 'chick', inner: '#ff8a3d' },
    { name: 'mouse', face: '#b9b4d9', light: '#d5d1ee', dark: '#746ea6', pip: '#ffffff', stuff: 'fur', ears: 'mouse', inner: '#ffc4d6' },
  ],
  plain: [
    { name: 'wooden', face: '#e2a765', light: '#f2c48b', dark: '#93592a', pip: '#5c3216', stuff: 'wood' },
    { name: 'raspberry jelly', face: '#ff5f8f', light: '#ff94b4', dark: '#c22f63', pip: '#ffffff', stuff: 'jelly' },
    { name: 'ivory', face: '#f6ecd9', light: '#fffaf0', dark: '#b9a27c', pip: '#d1394f', stuff: 'gloss' },
    { name: 'lime jelly', face: '#58cf6b', light: '#8fe996', dark: '#23893c', pip: '#ffffff', stuff: 'jelly' },
    { name: 'walnut', face: '#a86b42', light: '#c48a5f', dark: '#5f3518', pip: '#ffe9c4', stuff: 'wood' },
    { name: 'blueberry', face: '#5b7cfa', light: '#8ba3ff', dark: '#2f48b8', pip: '#ffffff', stuff: 'gloss' },
  ],
}

export type Eyes = 'ok' | 'squeeze' | 'happy' | 'wide' | 'sleepy'
export type Mouth = 'smile' | 'o' | 'grit' | 'grin' | 'flat' | 'yawn' | 'frown'

/** A pet's face, small and low on its front: two dots, a mouth and warm cheeks. About 1 wide each way. */
function smallFace(c: Ctx, eyes: Eyes, shut: boolean, m: Mouth, x: number, k: number) {
  c.scale(k, k)
  for (const d of [-1, 1]) {
    ball(c, d * 1.12, 0.3, 0.26, 0.17, '#ff5c8a66')
    const X = d * 0.68 + x * 0.12, arc = (up: number) => line(c, 0.15, INK, () => { c.moveTo(X - 0.2, up * 0.08); c.quadraticCurveTo(X, -up * 0.22, X + 0.2, up * 0.08) })
    if (eyes === 'happy') arc(1)
    else if (eyes === 'squeeze') line(c, 0.15, INK, () => { c.moveTo(X + d * 0.16, -0.16); c.lineTo(X - d * 0.14, 0); c.lineTo(X + d * 0.16, 0.16) })
    else if (shut || eyes === 'sleepy') arc(-1)
    else { const r = eyes === 'wide' ? 0.24 : 0.19; ball(c, X, 0, r, r * 1.15, INK); ball(c, X - r * 0.3, -r * 0.45, r * 0.36, r * 0.36, '#ffffff') }
  }
  const y = 0.26
  if (m === 'smile' || m === 'grit') line(c, 0.12, INK, () => { c.moveTo(-0.26, y); c.quadraticCurveTo(-0.13, y + 0.2, 0, y); c.quadraticCurveTo(0.13, y + 0.2, 0.26, y) })
  else if (m === 'grin') { c.fillStyle = '#8a2a48'; c.beginPath(); c.moveTo(-0.3, y - 0.04); c.lineTo(0.3, y - 0.04); c.quadraticCurveTo(0.26, y + 0.4, 0, y + 0.4); c.quadraticCurveTo(-0.26, y + 0.4, -0.3, y - 0.04); c.fill(); ball(c, 0, y + 0.29, 0.15, 0.1, '#ff8fa8') }
  else if (m === 'o' || m === 'yawn') { const r = m === 'o' ? 0.12 : 0.2; ball(c, 0, y + 0.12, r, r * 1.2, '#8a2a48') }
  else line(c, 0.12, INK, () => { c.moveTo(-0.2, y + 0.12); c.quadraticCurveTo(0, y + (m === 'flat' ? 0.12 : -0.08), 0.2, y + 0.12) })
}

/** Ears on the far top edge. They pop up when the pet stands still and tuck in to roll. `x` and `y` are where the edge is, `f` pixels to a square. */
export function ears(c: Ctx, k: Skin, spots: readonly { x: number; y: number; f: number }[], up: number, wag: number) {
  if (!k.ears || up < 0.05) return
  spots.forEach((p, i) => {
    const d = i ? 1 : -1, u = p.f / 100
    c.save(); c.translate(p.x, p.y); c.rotate(d * (k.ears === 'bunny' ? 0.14 : 0.06) + wag * d); c.scale(u, u * up); c.lineJoin = 'round'
    const shape = (go: () => void, col: string, w = 0) => { c.beginPath(); go(); c.fillStyle = col; c.fill(); if (w) { c.strokeStyle = k.dark; c.lineWidth = w; c.stroke() } }
    if (k.ears === 'bunny') { shape(() => c.ellipse(0, -20, 9, 26, 0, 0, 7), k.face, 3); shape(() => c.ellipse(0, -18, 4.4, 17, 0, 0, 7), k.inner!) }
    else if (k.ears === 'cat') { shape(() => { c.moveTo(-13, 6); c.quadraticCurveTo(-8, -20, d * 4, -23); c.quadraticCurveTo(13, -12, 13, 6); c.closePath() }, k.face, 3); shape(() => { c.moveTo(-6, 4); c.quadraticCurveTo(-3, -11, d * 3, -14); c.quadraticCurveTo(7, -7, 7, 4); c.closePath() }, k.inner!) }
    else if (k.ears === 'bear') { shape(() => c.arc(0, -4, 11.5, 0, 7), k.face, 3); shape(() => c.arc(0, -3, 5.6, 0, 7), k.inner!) }
    else if (k.ears === 'mouse') { shape(() => c.arc(d * 3, -8, 16, 0, 7), k.face, 3); shape(() => c.arc(d * 3, -7, 9.5, 0, 7), k.inner!) }
    else if (k.ears === 'frog') { shape(() => c.arc(0, -3, 11, 0, 7), k.face, 3); shape(() => c.arc(0, -4, 5, 0, 7), k.inner!) }
    else if (!i) { const mid = ((spots[1].x - p.x) / u) / 2; for (const q of [-1, 0, 1]) { c.save(); c.translate(mid, 3); c.rotate(q * 0.5); shape(() => c.ellipse(0, -9, 4.2, 10 - Math.abs(q) * 2, 0, 0, 7), k.face, 2.6); c.restore() } shape(() => c.ellipse(mid, 0, 7, 4, 0, 0, 7), k.face) }
    c.restore()
  })
}

/** Which way each face's own picture lies: its right and its down, in the die's frame. The same pips the old board drew. */
export const FRAME: Record<number, readonly [Vec, Vec]> = {
  1: [[1, 0, 0], [0, 1, 0]], 6: [[-1, 0, 0], [0, 1, 0]], 2: [[1, 0, 0], [0, 0, -1]], 5: [[1, 0, 0], [0, 0, 1]], 3: [[0, 0, -1], [0, 1, 0]], 4: [[0, 0, 1], [0, 1, 0]],
}
/** Where a face's pips sit, -1 to 1 along its right and its down. */
export const spots = (f: number) => PIPS[f].map(i => [(i % 3) - 1, Math.floor(i / 3) - 1] as const)

/** A pet's face, and how much of it shows. The other dice have none. */
export interface Pose { eyes: Eyes; shut: boolean; mouth: Mouth; /** The die's face that wears it. */ on: number; k: number; look: number }

/** Light from above, a little to the left and from your side. */
const SUN: Vec = [-0.34, 0.4, 0.85]

/**
 * The die: `at` is its middle on the table, `M` which way it is turned, `h`
 * half its size, `floor` the height it stands on and `sq` how squashed it is.
 */
export function drawDie(c: Ctx, cam: Cam, at: Vec, M: Mat, h: number, floor: number, sq: number, k: Skin, pose: Pose | null) {
  const put = (v: Vec): Vec => { const q = on(M, v); return cam.world(at[0] + q[0] * (1 - sq * 0.45), at[1] + q[1] * (1 - sq * 0.45), floor + (at[2] + q[2] - floor) * (1 + sq)) }
  // The body: a block with its corners rounded off, a dark edge behind it.
  const ro = h * 0.24, inn = h - ro, ends: Vec[] = [], jelly = k.stuff === 'jelly'
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) ends.push([x * inn, y * inn, z * inn])
  const rim = hull(ends.map(v => cam.px(put(v)))), f = cam.px(put([0, 0, 0])).f
  c.save(); if (jelly) c.globalAlpha *= 0.88
  c.lineJoin = 'round'; poly(c, rim); c.strokeStyle = k.dark; c.lineWidth = (ro * 2 + 0.05) * f; c.stroke()
  poly(c, rim); c.fillStyle = c.strokeStyle = mix(k.face, k.dark, k.stuff === 'fur' ? 0.16 : 0.32); c.lineWidth = ro * 2 * f; c.fill(); c.stroke()
  const seen: { q: number; n: Vec; lit: number }[] = []
  for (const q of [1, 2, 3, 4, 5, 6]) {
    const n = cam.turn(on(M, NORMAL[q])), mid = put(NORMAL[q].map(v => v * h) as unknown as Vec)
    if (cam.sees(mid, n)) seen.push({ q, n, lit: dot(n, SUN) })
  }
  for (const { q, lit } of seen) {
    const [R, D] = FRAME[q], N = NORMAL[q], e = h * 0.93, r = h * 0.34, pts: Vec[] = [], flat = (X: number, Y: number) => cam.px(put([R[0] * X + D[0] * Y + N[0] * h, R[1] * X + D[1] * Y + N[1] * h, R[2] * X + D[2] * Y + N[2] * h]))
    const add = (x: number, y: number, a: number) => { for (let i = 0; i <= 4; i++) { const u = a + (i / 4) * Math.PI * 0.5; pts.push([x + Math.cos(u) * r, y + Math.sin(u) * r, 0]) } }
    add(e - r, e - r, 0); add(-e + r, e - r, Math.PI / 2); add(-e + r, -e + r, Math.PI); add(e - r, -e + r, Math.PI * 1.5)
    poly(c, pts.map(v => flat(v[0], v[1]))); c.fillStyle = lit > 0.42 ? mix(k.face, k.light, Math.min(1, (lit - 0.42) * 2.1)) : mix(k.face, k.dark, Math.min(0.5, (0.42 - lit) * 0.6)); c.fill()
    if (k.stuff === 'wood') {
      // Grain: a few long lines, bent round a knot.
      c.save(); c.clip(); c.globalAlpha *= 0.3
      line(c, h * 0.035 * f, k.dark, () => { for (let i = -3; i <= 3; i++) for (let j = 0; j <= 6; j++) { const u = -1 + j / 3, bend = Math.sin(u * 2 + q) * 0.12 + (0.2 * Math.sign(i || 1)) / (1 + 8 * (u - 0.3) ** 2), p = flat(u * h, (i * 0.28 + bend * 0.6) * h); c[j ? 'lineTo' : 'moveTo'](p.x, p.y) } })
      c.restore()
    }
    if (jelly) { const a = flat(-0.62 * h, -0.05 * h), b = flat(0.5 * h, 0.3 * h), z = flat(0.1 * h, -0.42 * h); for (const [p, w] of [[a, 0.05], [b, 0.07], [z, 0.04]] as const) ball(c, p.x, p.y, w * h * f * 1.6, w * h * f * 1.6, '#ffffff55') }
    // A shine along the edge nearest the light.
    if (lit > 0.6 && k.stuff !== 'fur' && k.stuff !== 'wood') { const m = seenTop(cam, flat, h); line(c, h * 0.09 * f, '#ffffffaa', () => { c.moveTo(m[0].x, m[0].y); c.lineTo(m[1].x, m[1].y) }) }
  }
  c.restore()
  // The pips. On a pet's front they move up a little to make room for its face.
  const gap = h * 0.54, r = h * 0.2
  for (const { q, n } of seen) {
    const [R, D] = FRAME[q], N = NORMAL[q], { right, down } = upright(cam.up, n), k2 = pose && q === pose.on ? clamp01(pose.k) : 0, mid = put([N[0] * h, N[1] * h, N[2] * h])
    for (const [gx, gy] of spots(q)) {
      let at3 = put([0, 1, 2].map(j => (R[j] * gx + D[j] * gy) * gap + N[j] * h) as unknown as Vec)
      if (k2) { const o: Vec = [at3[0] - mid[0], at3[1] - mid[1], at3[2] - mid[2]], v = dot(o, down), to = v * 0.66 - h * 0.27, s = (to - v) * k2; at3 = [at3[0] + down[0] * s, at3[1] + down[1] * s, at3[2] + down[2] * s] }
      const size = r * (1 - k2 * 0.22)
      lay(c, cam, at3, right, down, () => { ball(c, 0, 0, size * 1.12, size * 1.12, mix(k.face, k.dark, 0.45)); ball(c, 0, size * 0.1, size, size, k.pip) })
    }
    if (pose && k2 > 0.03) lay(c, cam, [mid[0] + down[0] * h * 0.56, mid[1] + down[1] * h * 0.56, mid[2] + down[2] * h * 0.56], right, down, () => { c.scale(h * 0.52, h * 0.52); smallFace(c, pose.eyes, pose.shut, pose.mouth, pose.look, k2) })
  }
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
/** Two points along whichever edge of a face is highest and farthest left on the screen. */
function seenTop(_cam: Cam, flat: (x: number, y: number) => { x: number; y: number }, h: number) {
  const e = 0.72 * h, l = 0.4 * h, list = [[[-l, -e], [l, -e]], [[-l, e], [l, e]], [[-e, -l], [-e, l]], [[e, -l], [e, l]]].map(pair => pair.map(([x, y]) => flat(x, y)))
  return list.sort((a, b) => a[0].y + a[1].y - (b[0].y + b[1].y) + (a[0].x + a[1].x - b[0].x - b[1].x) * 0.3)[0]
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
