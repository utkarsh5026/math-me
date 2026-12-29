import { ball, INK, line, star, type Ctx } from './chaserArt'
import { mix } from './rollArt'
import { dot, type Cam, type Vec } from './show/camera'
import { hull, lay, poly, slab, upright, CIRCLE } from './show/solids'

/**
 * Robots' toy room, drawn on a canvas: Zip, Bop and Pip as little solid boxes
 * on wheels with their faces on the front, the brick walls, the floor and the
 * four pieces as real things. Nothing here knows the rules; robotShow.ts
 * decides where everyone is and what they feel.
 *
 * A robot is drawn in its own frame: x to its right, y the way it faces and z
 * up, then turned and leaned into the room. One unit is one square.
 */

/** Face and side colours: Zip red, Bop blue, Pip green. */
export const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']] as const
export type Mood = 'idle' | 'sleepy' | 'wow' | 'happy' | 'cross' | 'dizzy'
/** The page's moods, and three more only the show uses for a moment: bracing for a crash, the bump itself, and pushing hard. */
export type Face = Mood | 'scared' | 'ouch' | 'strain'
export const HATS = ['antenna', 'cap', 'tuft'] as const

/** Half a robot's width and depth, where its body starts above the floor, and how tall the body is. */
export const HW = 0.3, LIFT = 0.07, TALL = 0.47
/** The top of a robot, not counting its hat. Walls are a third of that. */
export const TOP = LIFT + TALL
export const WALL = 0.17
/** How thick a wall is, and its bricks: face, mortar and dust. */
export const THICK = 0.13
export const BRICK = '#ffa76b', BRICK_TOP = '#ffc199', BRICK_SIDE = '#e07f43', MORTAR = '#a8521c', DUST = '#d6c3a8'
const WHEEL = 0.085

/** Light from above, a little to the left and from your side. */
const SUN: Vec = [-0.34, 0.4, 0.85]
const unit = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const LIGHT = unit(SUN)

/** A robot as it is drawn. */
export interface Pose {
  i: number
  /** Its middle on the floor. */
  x: number; y: number
  /** Lifted off the floor (a jump), or below it (into a portal). */
  z: number
  /** Which way it faces: 0 is towards you, π/2 to the right. */
  yaw: number
  /** Leaning back on its wheels (positive) or forward. */
  pitch: number
  /** Rocking to its own right (positive) or left. */
  roll: number
  /** How much it is stretched across (x), towards you (y) and up (z): 1 is its own shape. Squashing keeps the side it leads with where it is. */
  sx: number; sy: number; sz: number
  /** The way it last moved, so a squash flattens against what it hit. */
  lx: number; ly: number
  /** How big it is: 1, or smaller while a portal swallows it. */
  size: number
  /** How far its wheels have turned. */
  spin: number
  mood: Face
  /** Rosy cheeks, 0 to 1. */
  blush: number
  /** Where it looks, in squares across and towards you. */
  look: readonly [number, number]
  /** 0 open, 1 shut. */
  lid: number
  /** One arm up (0 to 1), on its right (1) or left (-1). */
  arm: number
  armSide: number
  hero: boolean
  /** The hero's antenna glows. */
  t: number
}

export const restPose = (i: number, cell: number, n: number): Pose => ({
  i, x: (cell % n) + 0.5, y: Math.floor(cell / n) + 0.5, z: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1, lx: 0, ly: 0, size: 1, spin: 0,
  mood: 'idle', blush: 0, look: [0, 1], lid: 0, arm: 0, armSide: 1, hero: i === 0, t: 0,
})

/** The robot's frame turned into the room: its right, its front and its up, and a function that puts a point of it in the room. */
export function frame(p: Pose) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cr = Math.cos(p.roll), sr = Math.sin(p.roll)
  // Turn about up (yaw), then lean about its right (pitch), then rock about its front (roll), in its own frame.
  const R: Vec = [cy, -sy, 0], F: Vec = [sy, cy, 0], U: Vec = [0, 0, 1]
  const lean = (v: Vec): Vec => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp]
  const rock = (v: Vec): Vec => [v[0] * cr + v[2] * sr, v[1], -v[0] * sr + v[2] * cr]
  const turn = (v: Vec): Vec => [R[0] * v[0] + F[0] * v[1], R[1] * v[0] + F[1] * v[1], v[2]]
  /** Leaning back pivots on the back wheels, leaning forward on the front ones. */
  const pivot = p.pitch > 0 ? -HW : HW
  const k = p.size
  const put = (v: Vec): Vec => {
    // Squash and stretch first, keeping the side it leads with in place, then size.
    let x = v[0] * p.sx + p.lx * HW * (1 - p.sx), y = v[1] * p.sy + p.ly * HW * (1 - p.sy), z = v[2] * p.sz
    x *= k; y *= k; z *= k
    const a = lean([x, y - pivot * k, z]), b = rock([a[0], a[1] + pivot * k, a[2]]), w = turn(b)
    return [p.x + w[0], p.y + w[1], Math.max(p.z + w[2], p.z < 0 ? -9 : 0) ] as Vec
  }
  const dir = (v: Vec): Vec => turn(rock(lean(v)))
  return { R: dir([1, 0, 0]), F: dir([0, 1, 0]), U: dir([0, 0, 1]), put, base: U }
}

/** Shading for a face of a solid: lighter when it looks at the light. */
const shade = (col: string, dark: string, n: Vec) => { const lit = dot(n, LIGHT); return lit > 0.5 ? mix(col, '#ffffff', Math.min(0.35, (lit - 0.5) * 0.9)) : mix(col, dark, Math.min(0.6, (0.5 - lit) * 0.9)) }

/** A solid made of a footprint and a height: only the faces turned to the camera. `see` says how see-through a face is, by its outward direction. */
export function prism(c: Ctx, cam: Cam, foot: readonly (readonly [number, number])[], z1: number, z2: number, col: string, dark: string, see?: (n: Vec) => number, round = 0.04) {
  const faces: { n: Vec; pts: Vec[] }[] = []
  for (let i = 0; i < foot.length; i++) {
    const a = foot[i], b = foot[(i + 1) % foot.length], n = unit([b[1] - a[1], -(b[0] - a[0]), 0])
    faces.push({ n, pts: [[a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z2], [a[0], a[1], z2]] })
  }
  faces.push({ n: [0, 0, 1], pts: foot.map(([x, y]) => [x, y, z2] as Vec) })
  for (const f of faces) {
    if (!cam.sees(cam.world(...f.pts[0]), f.n)) continue
    const q = f.pts.map(v => cam.p(...v)), a = see ? see(f.n) : 1
    if (a <= 0) continue
    c.globalAlpha = a; poly(c, q); c.fillStyle = c.strokeStyle = f.n[2] > 0.5 ? mix(col, '#ffffff', 0.18) : shade(col, dark, f.n); c.lineWidth = q[0].f * round; c.lineJoin = 'round'; c.fill(); c.stroke()
  }
  c.globalAlpha = 1
}

/** A soft round shadow on the floor, smaller and fainter as what casts it goes up. */
export function shade0(c: Ctx, cam: Cam, x: number, y: number, r: number, up: number, a = 0.24) {
  const k = Math.max(0.3, 1 - up * 0.5)
  c.globalAlpha = a * k; poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * r * k + up * 0.18, y + v * r * k * 0.9 - up * 0.06, 0.003))); c.fillStyle = '#2a1030'; c.fill(); c.globalAlpha = 1
}

// ---------- robots ----------

/** The robot, its wheels, its face on the front, its hat and an arm if it has one up. */
export function drawRobot(c: Ctx, cam: Cam, p: Pose, calm: boolean) {
  if (p.size < 0.04) return
  const [col, side] = COLORS[p.i], f = frame(p), z0 = LIFT, z1 = LIFT + TALL
  const wheels: { at: Vec; front: boolean }[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) wheels.push({ at: f.put([sx * (HW + 0.03), sy * (HW - 0.09), WHEEL]), front: sy > 0 })
  const mid = f.put([0, 0, (z0 + z1) / 2]), wheel = (w: { at: Vec }) => {
    const q = cam.p(...w.at), r = WHEEL * q.f * p.size
    ball(c, q.x, q.y, r * 0.55, r, INK)
    const a = p.spin; line(c, r * 0.22, '#8a7fb8', () => { c.moveTo(q.x - Math.cos(a) * r * 0.4, q.y - Math.sin(a) * r * 0.8); c.lineTo(q.x + Math.cos(a) * r * 0.4, q.y + Math.sin(a) * r * 0.8) })
  }
  // Wheels behind the body first.
  const behind = wheels.filter(w => w.at[1] < mid[1] - 0.01), before = wheels.filter(w => !behind.includes(w))
  behind.forEach(wheel)
  // The body: a box with soft corners.
  const corners: Vec[] = []
  for (const x of [-HW, HW]) for (const y of [-HW, HW]) for (const z of [z0, z1]) corners.push([x, y, z])
  const faces: { n: Vec; at: Vec[]; front?: boolean; back?: boolean }[] = [
    { n: f.R, at: [[HW, -HW, z0], [HW, HW, z0], [HW, HW, z1], [HW, -HW, z1]] },
    { n: [-f.R[0], -f.R[1], -f.R[2]], at: [[-HW, HW, z0], [-HW, -HW, z0], [-HW, -HW, z1], [-HW, HW, z1]] },
    { n: f.F, at: [[-HW, HW, z0], [HW, HW, z0], [HW, HW, z1], [-HW, HW, z1]], front: true },
    { n: [-f.F[0], -f.F[1], -f.F[2]], at: [[HW, -HW, z0], [-HW, -HW, z0], [-HW, -HW, z1], [HW, -HW, z1]], back: true },
    { n: f.U, at: [[-HW, -HW, z1], [HW, -HW, z1], [HW, HW, z1], [-HW, HW, z1]] },
  ]
  const rim = hull(corners.map(v => cam.p(...f.put(v)))), F0 = rim[0].f * p.size
  poly(c, rim); c.lineJoin = 'round'; c.strokeStyle = side; c.lineWidth = F0 * 0.07; c.stroke()
  let front: Vec[] | null = null, back: Vec[] | null = null
  for (const fc of faces) {
    const w = fc.at.map(v => f.put(v))
    if (!cam.sees(cam.world(...w[0]), fc.n)) continue
    const q = w.map(v => cam.p(...v))
    poly(c, q); c.fillStyle = c.strokeStyle = fc.n[2] > 0.7 ? mix(col, '#ffffff', 0.22) : shade(col, side, fc.n); c.lineWidth = F0 * 0.05; c.fill(); c.stroke()
    if (fc.front) front = w
    if (fc.back) back = w
  }
  // A darker band round its bottom, like a bumper.
  if (front) { const q = [f.put([-HW, HW, z0]), f.put([HW, HW, z0]), f.put([HW, HW, z0 + 0.07]), f.put([-HW, HW, z0 + 0.07])].map(v => cam.p(...v)); poly(c, q); c.fillStyle = side; c.fill() }
  if (back) { const q = [f.put([-0.13, -HW, z0 + 0.2]), f.put([0.13, -HW, z0 + 0.2]), f.put([0.13, -HW, z0 + 0.28]), f.put([-0.13, -HW, z0 + 0.28])].map(v => cam.p(...v)); poly(c, q); c.fillStyle = side; c.fill() }
  before.forEach(wheel)
  if (front) {
    const n = f.F, at = f.put([0, HW, z0 + 0.03 + TALL * 0.52]), { right, down } = upright(cam.up, n), k = (HW * 2 * p.size) / 40
    lay(c, cam, cam.world(...at), right, down, () => { c.scale(k * p.sx, k * p.sz); c.translate(-20, -20); face(c, p.mood, p.look, p.lid, col, p.blush) })
  }
  hat(c, cam, p, f, calm)
  if (p.arm > 0.02) arm(c, cam, p, f)
}

/** A robot's face, in a 40 × 40 box: eyes follow `look`, the mood swaps eyes, brows and mouth, `lid` closes the eyes, `blush` pinks the cheeks. */
export function face(c: Ctx, mood: Face, look: readonly [number, number], lid: number, color: string, blush = 0) {
  const len = Math.hypot(look[0], look[1]) || 1, px = (look[0] / len) * 2.4, py = (look[1] / len) * 1.8 - 0.3
  const shut = Math.max(lid, mood === 'sleepy' ? 0.55 : 0)
  const ink = (go: () => void, w = 2.3) => line(c, w, INK, go)
  if (blush > 0.02 || mood === 'happy') { c.globalAlpha = Math.max(blush, mood === 'happy' ? 0.55 : 0) * 0.8; ball(c, 8, 24.5, 4, 2.4, '#ff8fb8'); ball(c, 32, 24.5, 4, 2.4, '#ff8fb8'); c.globalAlpha = 1 }
  if (mood === 'happy') ink(() => { c.moveTo(9, 18); c.quadraticCurveTo(13, 12, 17, 18); c.moveTo(23, 18); c.quadraticCurveTo(27, 12, 31, 18) }, 2.6)
  else if (mood === 'dizzy') ink(() => { for (const x of [10, 24]) { c.moveTo(x, 14); c.lineTo(x + 6, 20); c.moveTo(x + 6, 14); c.lineTo(x, 20) } })
  else if (mood === 'ouch') ink(() => { c.moveTo(9, 13); c.lineTo(16, 17); c.lineTo(9, 21); c.moveTo(31, 13); c.lineTo(24, 17); c.lineTo(31, 21) }, 2.6)
  else if (mood === 'strain') ink(() => { c.moveTo(9, 18); c.quadraticCurveTo(13, 21, 17, 17); c.moveTo(23, 17); c.quadraticCurveTo(27, 21, 31, 18) }, 2.6)
  else for (const x of [13, 27]) {
    const s = mood === 'wow' ? 1.15 : mood === 'scared' ? 1.25 : 1, pupil = mood === 'scared' ? 1.7 : 2.7
    ball(c, x, 17, 5.6 * s, 5.6 * s, '#ffffff'); ball(c, x + px * (mood === 'scared' ? 0.5 : 1), 17 + py, pupil * s, pupil * s, INK)
    if (mood !== 'scared') ball(c, x + px - 0.9, 16 + py - 0.9, 0.9, 0.9, '#ffffff')
    if (shut > 0.01) { c.fillStyle = color; c.fillRect(x - 6.3 * s, 11 - 0.6 * s, 12.6 * s, 12 * s * shut + 0.6) }
  }
  // Brows say most of it.
  if (mood === 'cross' || mood === 'strain') ink(() => { c.moveTo(8, 9); c.lineTo(17, 12.5); c.moveTo(32, 9); c.lineTo(23, 12.5) }, 2.6)
  else if (mood === 'scared') ink(() => { c.moveTo(8, 9.5); c.lineTo(16, 7); c.moveTo(32, 9.5); c.lineTo(24, 7) })
  else if (mood === 'wow') ink(() => { c.moveTo(9, 7.5); c.quadraticCurveTo(13, 5, 17, 7.5); c.moveTo(23, 7.5); c.quadraticCurveTo(27, 5, 31, 7.5) })
  if (mood === 'scared') { c.beginPath(); c.moveTo(34, 5); c.quadraticCurveTo(37.5, 10, 34, 11.5); c.quadraticCurveTo(30.5, 10, 34, 5); c.fillStyle = '#9fe3ff'; c.fill() }
  if (mood === 'wow') ball(c, 20, 28.5, 3, 3.6, INK)
  else if (mood === 'ouch') { ball(c, 20, 29, 4.6, 3.6, INK); ball(c, 20, 30.4, 2.6, 1.6, '#ff8f9a') }
  else if (mood === 'happy') { c.beginPath(); c.moveTo(12.5, 25); c.lineTo(27.5, 25); c.quadraticCurveTo(26.5, 33, 20, 33); c.quadraticCurveTo(13.5, 33, 12.5, 25); c.fillStyle = INK; c.fill(); ball(c, 20, 31, 3.4, 1.6, '#ff8f9a') }
  else if (mood === 'strain') { c.fillStyle = '#ffffff'; c.fillRect(13, 25.5, 14, 5); ink(() => { c.rect(13, 25.5, 14, 5); c.moveTo(13, 28); c.lineTo(27, 28); for (const x of [17.5, 22.5]) { c.moveTo(x, 25.5); c.lineTo(x, 30.5) } }, 1.6) }
  else ink(() => {
    if (mood === 'sleepy') { c.moveTo(16, 28); c.lineTo(24, 28) }
    else if (mood === 'cross') { c.moveTo(15, 30); c.quadraticCurveTo(20, 26, 25, 30) }
    else if (mood === 'scared') { c.moveTo(14, 29); c.quadraticCurveTo(15.5, 27, 17, 29); c.quadraticCurveTo(18.5, 31, 20, 29); c.quadraticCurveTo(21.5, 27, 23, 29); c.quadraticCurveTo(24.5, 31, 26, 29) }
    else if (mood === 'dizzy') { c.moveTo(13, 28); c.quadraticCurveTo(15, 26, 17, 28); c.quadraticCurveTo(19, 30, 21, 28); c.quadraticCurveTo(23, 26, 25, 28); c.quadraticCurveTo(27, 30, 29, 28) }
    else { c.moveTo(15, 27); c.quadraticCurveTo(20, 31, 25, 27) }
  })
}

/** A speech bubble with its tail pointing down at (x, y), popped to `pop` (1 is full size, over 1 while it springs in). */
export function bubble(c: Ctx, x: number, y: number, text: string, px: number, pop: number, alpha: number, dark: boolean, edge: string, w: number) {
  c.save(); c.font = `700 ${px}px Fredoka, "Nunito", sans-serif`
  const tw = c.measureText(text).width, bw = tw + px * 1.1, bh = px * 1.75, half = bw / 2, cx = Math.min(w - half - 4, Math.max(half + 4, x))
  c.globalAlpha = alpha; c.translate(x, y); c.scale(pop, pop); c.translate(cx - x, 0)
  const top = -bh - px * 0.55, r = px * 0.6, fill = dark ? '#3b2943' : '#ffffff', tail = Math.max(-half + r, Math.min(half - r, x - cx))
  const shape = () => {
    c.beginPath(); c.moveTo(-half + r, top); c.lineTo(half - r, top); c.quadraticCurveTo(half, top, half, top + r); c.lineTo(half, top + bh - r); c.quadraticCurveTo(half, top + bh, half - r, top + bh)
    c.lineTo(tail + px * 0.35, top + bh); c.lineTo(tail, 0); c.lineTo(tail - px * 0.35, top + bh); c.lineTo(-half + r, top + bh); c.quadraticCurveTo(-half, top + bh, -half, top + bh - r); c.lineTo(-half, top + r); c.quadraticCurveTo(-half, top, -half + r, top); c.closePath()
  }
  c.translate(0, px * 0.16); shape(); c.fillStyle = dark ? '#1a0e1e' : '#d9cdea'; c.fill(); c.translate(0, -px * 0.16)
  shape(); c.fillStyle = fill; c.fill(); c.lineWidth = px * 0.14; c.strokeStyle = edge; c.lineJoin = 'round'; c.stroke()
  c.fillStyle = dark ? '#ffffff' : INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, top + bh / 2 + px * 0.05)
  c.restore()
}

/** Zip's glowing antenna, Bop's cap, Pip's tuft. */
function hat(c: Ctx, cam: Cam, p: Pose, f: ReturnType<typeof frame>, calm: boolean) {
  const side = COLORS[p.i][1], top = TOP, kind = HATS[p.i]
  if (kind === 'antenna') {
    const a = cam.p(...f.put([0, -0.04, top])), b = cam.p(...f.put([0, -0.04, top + 0.15])), r = b.f * 0.055 * p.size
    line(c, a.f * 0.03 * p.size, side, () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) })
    const glow = p.hero && !calm ? 0.5 + 0.5 * Math.sin(p.t * 5) : 0
    if (p.hero) { c.globalAlpha = 0.25 + glow * 0.3; ball(c, b.x, b.y, r * 2, r * 2, '#fff2b8'); c.globalAlpha = 1 }
    ball(c, b.x, b.y, r * 1.25, r * 1.25, p.hero ? '#d99a00' : side); ball(c, b.x, b.y, r, r, p.hero ? '#ffc83d' : mix(side, '#ffffff', 0.3))
  } else if (kind === 'cap') {
    const ring = (r: number, z: number, fy = 0, cut = false) => CIRCLE.filter(([, v]) => !cut || v > -0.2).map(([u, v]) => cam.p(...f.put([u * r, v * r + fy, z])))
    poly(c, ring(0.15, top + 0.012, 0.22, true)); c.fillStyle = mix(side, '#000000', 0.12); c.fill()
    poly(c, hull([...ring(0.19, top + 0.01), ...ring(0.15, top + 0.1)])); c.fillStyle = side; c.fill()
    poly(c, ring(0.15, top + 0.1)); c.fillStyle = mix(side, '#ffffff', 0.2); c.fill()
  } else {
    for (const x of [-0.08, 0, 0.08]) { const a = cam.p(...f.put([x, 0, top])), b = cam.p(...f.put([x * 1.3, 0.02, top + 0.11 + (x ? 0 : 0.03)])); line(c, a.f * 0.055 * p.size, side, () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) }) }
  }
}

/** One arm up for a high five: a stub out of its side with a round hand. */
function arm(c: Ctx, cam: Cam, p: Pose, f: ReturnType<typeof frame>) {
  const s = p.armSide, a = cam.p(...f.put([s * HW, 0, LIFT + TALL * 0.55])), b = cam.p(...f.put([s * (HW + 0.1 + 0.05 * p.arm), 0, LIFT + TALL * 0.55 + 0.3 * p.arm]))
  line(c, a.f * 0.07, COLORS[p.i][1], () => { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) })
  ball(c, b.x, b.y, b.f * 0.06, b.f * 0.06, COLORS[p.i][0])
}

/** The screen outline of a robot, for taps. */
export function outline(cam: Cam, p: Pose) {
  const f = frame(p), pts: Vec[] = []
  for (const x of [-HW - 0.04, HW + 0.04]) for (const y of [-HW, HW]) for (const z of [0, TOP + 0.12]) pts.push([x, y, z])
  return hull(pts.map(v => cam.p(...f.put(v))))
}

// ---------- the room ----------

/** The star Zip wants: gold, standing up and turning slowly, with a shadow on the floor. */
export function drawStar(c: Ctx, cam: Cam, x: number, y: number, z: number, spin: number, scale = 1) {
  const q = cam.p(x, y, z), r = q.f * 0.3 * scale, w = Math.max(0.45, Math.abs(Math.cos(spin)))
  c.save(); c.translate(q.x, q.y + r * 0.1); c.scale(w, 1); star(c, r * 1.08, '#d99a00'); c.restore()
  c.save(); c.translate(q.x, q.y); c.scale(w, 1); star(c, r, '#ffc83d'); c.scale(0.5, 0.5); c.translate(-r * 0.15, -r * 0.25); c.globalAlpha = 0.7; star(c, r * 0.6, '#fff2b8'); c.restore()
}

/** One brick of a wall: a little box, its front see-through when it faces you, so the floor behind shows. */
export function drawBrick(c: Ctx, cam: Cam, x1: number, y1: number, x2: number, y2: number, h: number, see: number) {
  prism(c, cam, [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], 0, h, BRICK, MORTAR, n => (n[1] > 0.5 ? see : 1), 0.03)
}

/** A bumper: a sprung wedge across the square, '/' or '\'. `twang` bends it. */
export function drawBumper(c: Ctx, cam: Cam, cell: number, n: number, slant: '/' | '\\', twang: number) {
  const x = cell % n, y = Math.floor(cell / n), m = 0.16, a = slant === '/' ? [x + m, y + 1 - m] : [x + m, y + m], b = slant === '/' ? [x + 1 - m, y + m] : [x + 1 - m, y + 1 - m]
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, t = 0.085, bend = twang * 0.12
  // Springs at both ends, then the bar, bent in the middle.
  for (const e of [a, b]) { const q = cam.p(e[0], e[1], 0.02), r = cam.p(e[0], e[1], 0.2); line(c, q.f * 0.035, '#8a7fb8', () => { for (let k = 0; k <= 6; k++) { const s = k / 6, zz = lerp(q.y, r.y, s); c[k ? 'lineTo' : 'moveTo'](q.x + (k % 2 ? 1 : -1) * q.f * 0.04, zz) } }) }
  const mx = (a[0] + b[0]) / 2 + nx * bend, my = (a[1] + b[1]) / 2 + ny * bend
  for (const [p0, p1] of [[a, [mx, my]], [[mx, my], b]] as const) {
    prism(c, cam, [[p0[0] + nx * t, p0[1] + ny * t], [p1[0] + nx * t, p1[1] + ny * t], [p1[0] - nx * t, p1[1] - ny * t], [p0[0] - nx * t, p0[1] - ny * t]], 0.05, 0.25, '#ffc83d', '#d99a00', undefined, 0.03)
  }
  for (const e of [a, b]) { const q = cam.p(e[0], e[1], 0.26); ball(c, q.x, q.y, q.f * 0.05, q.f * 0.04, '#fff6c9') }
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** A one-way door on the edge between `cell` and the next square in `dir`: two posts, a flap hung from a bar that swings the way you may pass, and an arrow on the floor. */
export function drawDoor(c: Ctx, cam: Cam, cell: number, n: number, dir: number, swing: number, rattle: number, see: number) {
  const x = cell % n, y = Math.floor(cell / n), dc = [0, 1, 0, -1][dir], dr = [-1, 0, 1, 0][dir]
  // The edge's middle, and the way along it.
  const ex = x + 0.5 + dc * 0.5, ey = y + 0.5 + dr * 0.5, ax = Math.abs(dr), ay = Math.abs(dc), H = 0.24, lift = 0.03
  const end = (s: number) => [ex + ax * s * 0.45, ey + ay * s * 0.45] as const
  // The flap's bottom edge swings out the way robots pass.
  const sw = swing * 1.2, shake = rattle * 0.03
  const flap: Vec[] = [[end(-1)[0] - ax * 0.02 + shake, end(-1)[1] - ay * 0.02, H], [end(1)[0] + ax * 0.02 + shake, end(1)[1] + ay * 0.02, H]]
  const low = (p: Vec): Vec => [p[0] + dc * Math.sin(sw) * (H - lift), p[1] + dr * Math.sin(sw) * (H - lift), H - Math.cos(sw) * (H - lift)]
  for (const s of [-1, 1]) { const e = end(s); prism(c, cam, [[e[0] - 0.035, e[1] - 0.035], [e[0] + 0.035, e[1] - 0.035], [e[0] + 0.035, e[1] + 0.035], [e[0] - 0.035, e[1] + 0.035]], 0, H + 0.03, '#9a85e6', '#6a52c4') }
  const q = [cam.p(...flap[0]), cam.p(...flap[1]), cam.p(...low(flap[1])), cam.p(...low(flap[0]))]
  c.globalAlpha = see; poly(c, q); c.fillStyle = '#c9b8ff'; c.fill(); c.strokeStyle = '#9a85e6'; c.lineWidth = q[0].f * 0.025; c.stroke(); c.globalAlpha = 1
  // The arrow on the flap, so it reads even edge on.
  const mid = (u: number, v: number) => { const top = [ex + ax * u * 0.45, ey + ay * u * 0.45, H] as Vec; return cam.p(...low([top[0], top[1], top[2]]).map((w, i) => lerp(top[i], w, v)) as unknown as Vec) }
  line(c, q[0].f * 0.035, INK, () => { const a = mid(-0.35, 0.5), b = mid(0.35, 0.5); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) })
  const bar = [cam.p(...flap[0]), cam.p(...flap[1])]
  line(c, bar[0].f * 0.04, '#6a52c4', () => { c.moveTo(bar[0].x, bar[0].y); c.lineTo(bar[1].x, bar[1].y) })
}

/** The floor arrow by a door, pointing the way it lets robots through. */
export function doorArrow(c: Ctx, cam: Cam, cell: number, n: number, dir: number) {
  const x = cell % n + 0.5, y = Math.floor(cell / n) + 0.5, dc = [0, 1, 0, -1][dir], dr = [-1, 0, 1, 0][dir]
  const P = (u: number, v: number) => cam.p(x + dc * u - dr * v, y + dr * u + dc * v, 0.006)
  c.globalAlpha = 0.85
  line(c, cam.p(x, y).f * 0.07, '#9a85e6', () => { for (const s of [0.18, 0.78]) { const a = P(s - 0.1, -0.13), b = P(s + 0.04, 0), d = P(s - 0.1, 0.13); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y) } })
  c.globalAlpha = 1
}

/** A portal: a round hole in the floor with a pink rim that swirls. `pulse` grows it when it swallows or spits. */
export function drawPortal(c: Ctx, cam: Cam, cell: number, n: number, t: number, pulse: number, calm: boolean) {
  const x = cell % n + 0.5, y = Math.floor(cell / n) + 0.5, r = 0.36 * (1 + pulse * 0.25)
  poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * (r + 0.05), y + v * (r + 0.05), 0.008))); c.fillStyle = '#d65a8a'; c.fill()
  poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * r, y + v * r, 0.009))); c.fillStyle = '#3a1030'; c.fill()
  poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * r * 0.7, y + v * r * 0.7 + r * 0.12, 0.009))); c.fillStyle = '#5c1a48'; c.fill()
  const a0 = calm ? 0 : t * 2.4, f = cam.p(x, y).f
  for (let k = 0; k < 3; k++) {
    line(c, f * 0.04, '#ff8fb8', () => { for (let s = 0; s <= 8; s++) { const a = a0 + (k * Math.PI * 2) / 3 + s * 0.12, rr = r * (0.85 - s * 0.05), p = cam.p(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 0.01); c[s ? 'lineTo' : 'moveTo'](p.x, p.y) } })
  }
}

/** A sticky pad: a lime puddle, stretched along a way (`sx` across, `sy` towards you) when a robot lands in it. */
export function drawPad(c: Ctx, cam: Cam, cell: number, n: number, sx: number, sy: number, t: number) {
  const x = cell % n + 0.5, y = Math.floor(cell / n) + 0.5, wob = (u: number, v: number) => 1 + 0.08 * Math.sin(u * 3 + v * 5 + 1) + 0.05 * Math.sin(t * 2 + u * 4)
  poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * 0.4 * sx * wob(u, v), y + v * 0.38 * sy * wob(u, v) + 0.02, 0.004))); c.fillStyle = '#7cc24a'; c.fill()
  poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * 0.37 * sx * wob(u, v), y + v * 0.35 * sy * wob(u, v), 0.008))); c.fillStyle = '#b8f28c'; c.fill()
  for (const [u, v, r] of [[-0.12, -0.1, 0.05], [0.13, 0.06, 0.035]] as const) { const q = cam.p(x + u * sx, y + v * sy, 0.01); c.globalAlpha = 0.6; ball(c, q.x, q.y, q.f * r, q.f * r * 0.7, '#ffffff'); c.globalAlpha = 1 }
}

/** A ring on the floor round a square: where the picked robot can stop. */
export function spotRing(c: Ctx, cam: Cam, cell: number, n: number, col: string, beat: number, alpha: number) {
  const x = cell % n + 0.5, y = Math.floor(cell / n) + 0.5, r = 0.2 + 0.02 * beat, f = cam.p(x, y).f
  c.globalAlpha = alpha * 0.25; poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * r, y + v * r, 0.012))); c.fillStyle = col; c.fill()
  c.globalAlpha = alpha; poly(c, CIRCLE.map(([u, v]) => cam.p(x + u * r, y + v * r, 0.012))); c.strokeStyle = col; c.lineWidth = f * 0.045; c.setLineDash([f * 0.07, f * 0.05]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1
}

/** A square painted on the floor, for the hints. */
export function tint(c: Ctx, cam: Cam, cell: number, n: number, col: string, alpha: number) {
  const x = cell % n, y = Math.floor(cell / n)
  c.globalAlpha = alpha; slab(c, cam, x + 0.04, y + 0.04, x + 0.96, y + 0.96, 0.01, 0.12); c.fillStyle = col; c.fill(); c.globalAlpha = 1
}
