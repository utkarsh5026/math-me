import { ball, INK, line, type Ctx } from './chaserArt'
import { clamp, lerp } from './show/clock'
import { seeded } from '../lib/rng'

/**
 * Everything Chime's bell tower is drawn from: bells that are really round and
 * swing towards you, their five gentle faces, the wheel, the birds, the village
 * and the tower, in a light day and a warm evening. Nothing here knows the
 * rules or the time.
 */
const TAU = Math.PI * 2
export const W = 360, H = 440
export type Sky = 'evening' | 'day'

export interface Paint {
  sky: readonly string[]; sun: string; glow: string; cloud: string; far: string; mid: string; near: string
  wall: string; wallLo: string; wallHi: string; seam: string; trim: string; trimLo: string; trimHi: string
  wood: string; woodLo: string; woodHi: string; roof: string; roofLo: string; roofHi: string; inside: string
  face: string; faceLo: string; rim: string; rimLo: string; mark: string; hand: string; handLo: string; ink: string; bird: readonly string[]
}
export const PAINT: Record<Sky, Paint> = {
  evening: {
    sky: ['#c7689a', '#f58c86', '#ffb877', '#ffe2a6'], sun: '#fff0bd', glow: '#ffe7a8', cloud: '#ffd0b8', far: '#d9828f', mid: '#b9637c', near: '#8f4a68',
    wall: '#f0b98c', wallLo: '#d18f66', wallHi: '#ffd6ac', seam: '#c98560', trim: '#a85a3c', trimLo: '#7c3d29', trimHi: '#cc7a52',
    wood: '#9a5a35', woodLo: '#6d3a22', woodHi: '#c07a4a', roof: '#c9504f', roofLo: '#96343c', roofHi: '#e87965', inside: '#a5566a',
    face: '#fff1d6', faceLo: '#f3d4a6', rim: '#d98f3f', rimLo: '#a4632a', mark: '#6d3a22', hand: '#d8452f', handLo: '#9c2b1f', ink: '#5a2a1c', bird: ['#fff4dd', '#ffd36b', '#ff9d8a'],
  },
  day: {
    sky: ['#9fdcff', '#c9edff', '#eefaff', '#fffbe8'], sun: '#fff6c9', glow: '#ffffff', cloud: '#ffffff', far: '#b9e3d0', mid: '#8fd3a8', near: '#62b982',
    wall: '#fff8ea', wallLo: '#e6d8bd', wallHi: '#ffffff', seam: '#e0d0b0', trim: '#7cc4cf', trimLo: '#4d98a6', trimHi: '#a9e2ea',
    wood: '#d8a066', woodLo: '#a87241', woodHi: '#f0c48f', roof: '#ff8b7a', roofLo: '#d85f55', roofHi: '#ffb3a3', inside: '#dff3fb',
    face: '#ffffff', faceLo: '#eae6fb', rim: '#ffc83d', rimLo: '#d99a00', mark: '#4b3f80', hand: '#ff6b6b', handLo: '#cc4040', ink: '#3d3270', bird: ['#ffffff', '#ffd84d', '#8fd8ff'],
  },
}

/** A bell's colours, in the order of Chime's own tones: pink, sun, mint, sky, lilac. */
export const TINT = [
  { face: '#ff9cc0', side: '#e8749f', hi: '#ffdce9', deep: '#c65486', in: '#d9628f', ink: '#5e1a3a' },
  { face: '#ffd25a', side: '#eaae2c', hi: '#fff3c6', deep: '#c98a14', in: '#dd9d2a', ink: '#5c3a00' },
  { face: '#55d9b0', side: '#2fb48b', hi: '#c6f8e7', deep: '#1f8f6d', in: '#2ba27d', ink: '#073d2c' },
  { face: '#86daff', side: '#4fb4e4', hi: '#def5ff', deep: '#2f8fc0', in: '#46a3d3', ink: '#0c4361' },
  { face: '#d3c5ff', side: '#ac98ee', hi: '#f3eeff', deep: '#8570cc', in: '#9682dd', ink: '#3a2c74' },
] as const

const shape = (c: Ctx, col: string | CanvasGradient, go: () => void) => { c.fillStyle = col; c.beginPath(); go(); c.fill() }
export const text = (c: Ctx, s: string, x: number, y: number, px: number, col: string) => { c.font = `700 ${px}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y) }

// ---------- a bell ----------

/** The outline of a bell, from its crown (0) to its lip (1): how far down, how wide. In bell lengths. */
const RIB: readonly (readonly [number, number])[] = [[0.1, 0.14], [0.12, 0.23], [0.16, 0.305], [0.22, 0.35], [0.32, 0.372], [0.44, 0.382], [0.56, 0.392], [0.68, 0.41], [0.78, 0.436], [0.87, 0.472], [0.94, 0.508], [1, 0.525]]
const wide = (s: number) => { let i = 0; while (i < RIB.length - 2 && RIB[i + 1][0] < s) i++; const [a, b] = [RIB[i], RIB[i + 1]]; return lerp(a[1], b[1], clamp((s - a[0]) / (b[0] - a[0]), 0, 1)) }
/** You look up at the bells a little, so their mouths show even at rest. */
const UNDER = 0.13
/** The eye is this many bell lengths away. */
const FAR = 4.4

/** Where a point of a bell is: `s` down it, `r` out from its middle, `a` round it (0 faces you), with the bell swung `phi` towards you. */
export function onBell(s: number, r: number, a: number, phi: number) {
  const p = phi + UNDER, z = s * Math.sin(p) + r * Math.cos(a) * Math.cos(p), f = FAR / (FAR - z)
  return { x: r * Math.sin(a) * f, y: (s * Math.cos(p) - r * Math.cos(a) * Math.sin(p)) * f, f }
}
/** How a bell feels. Every one of them is gentle: a slip makes a bell surprised, drowsy or shy, never frightened. */
export type Face = 'sleep' | 'doze' | 'up' | 'sing' | 'glad' | 'early' | 'late' | 'shy' | 'no'
export interface BellPose {
  /** Swung towards you (+) or away (-), and tipped to the side. */
  phi: number; roll: number
  /** The clapper, on its own hinge. */
  tongue: number
  face: Face
  /** 0 shut to 1 wide awake. */
  open: number
  look: { x: number; y: number }
  /** 0 to 1: how brightly it was just struck. */
  lit: number
  squash: number
}

/** The hoop round a bell at `s`, as an ellipse on the screen. */
const hoop = (s: number, r: number, phi: number) => { const p = phi + UNDER, f = FAR / (FAR - s * Math.sin(p)); return { y: s * Math.cos(p) * f, rx: r * f, ry: r * Math.abs(Math.sin(p)) * f } }
const skins = new Map<number, CanvasGradient>()
/** Painted once for each bell: light from the left, dark towards the right, with a little of it coming back at the edge. */
function skin(c: Ctx, i: number) {
  let g = skins.get(i)
  if (!g) {
    const t = TINT[i]
    g = c.createLinearGradient(-0.62, 0, 0.62, 0)
    g.addColorStop(0, t.side); g.addColorStop(0.16, t.face); g.addColorStop(0.3, t.hi); g.addColorStop(0.42, t.face); g.addColorStop(0.7, t.face); g.addColorStop(0.93, t.side); g.addColorStop(1, t.face)
    skins.set(i, g)
  }
  return g
}

/** Draws a bell hanging from (0, 0), `L` long. `plain` leaves the face off. */
export function drawBell(c: Ctx, i: number, L: number, q: BellPose, t: number, plain = false) {
  const tint = TINT[i], { phi } = q
  c.save(); c.rotate(q.roll); c.scale(L * (1 + q.squash * 0.1), L * (1 - q.squash * 0.1))
  // The loop it hangs by.
  line(c, 0.075, tint.deep, () => { c.moveTo(-0.075, 0.14 * Math.cos(phi)); c.quadraticCurveTo(-0.09, -0.02, 0, -0.03); c.quadraticCurveTo(0.09, -0.02, 0.075, 0.14 * Math.cos(phi)) })
  const rings = RIB.map(([s, r]) => hoop(s, r, phi)), lip = rings[rings.length - 1], toward = phi + UNDER > 0
  // The shell: down one side and up the other, and the hoops that bulge past it.
  const shell = (grow: number) => {
    c.beginPath()
    for (const h of rings) c.lineTo(h.rx + grow, h.y)
    for (let k = rings.length - 1; k >= 0; k--) c.lineTo(-rings[k].rx - grow, rings[k].y)
    c.closePath()
    for (const k of [1, 3, 5, 8, 11]) { const h = rings[k]; c.moveTo(h.rx + grow, h.y); c.ellipse(0, h.y, h.rx + grow, h.ry + grow, 0, 0, TAU) }
  }
  shell(0.028); c.fillStyle = tint.deep; c.fill('nonzero')
  shell(0); c.fillStyle = skin(c, i); c.fill('nonzero')
  // Bands round it, on the side you see.
  const band = (s: number, w: number, col: string) => { const h = hoop(s, wide(s), phi); line(c, w, col, () => c.ellipse(0, h.y, h.rx * 0.985, Math.max(0.001, h.ry), 0, toward ? Math.PI : 0, toward ? TAU : Math.PI)) }
  if (Math.cos(phi + UNDER) > 0.2) { band(0.2, 0.022, tint.side); band(0.25, 0.012, tint.hi); band(0.845, 0.024, tint.side) }
  if (toward) {
    // Into its mouth: the thick lip, the dark inside with light low on the far wall, and the clapper.
    c.save(); c.beginPath(); c.ellipse(0, lip.y, lip.rx, lip.ry, 0, 0, TAU); c.fillStyle = tint.hi; c.fill()
    c.beginPath(); c.ellipse(0, lip.y, lip.rx * 0.9, lip.ry * 0.88, 0, 0, TAU); c.fillStyle = tint.in; c.fill(); c.clip()
    ball(c, 0, lip.y + lip.ry * 0.75, lip.rx * 0.8, lip.ry * 0.62, tint.deep)
    if (q.lit > 0.02) { c.globalAlpha = q.lit * 0.75; ball(c, 0, lip.y, lip.rx * (0.5 + 0.4 * q.lit), lip.ry * (0.5 + 0.4 * q.lit), '#fff6cf'); c.globalAlpha = 1 }
    c.restore()
    const top = onBell(0.35, 0, 0, q.tongue), end = onBell(0.93, 0, 0, q.tongue)
    c.save(); c.beginPath(); c.ellipse(0, lip.y, lip.rx, lip.ry, 0, 0, TAU); c.rect(-1, lip.y, 2, 1); c.clip()
    line(c, 0.05, '#8a7a92', () => { c.moveTo(top.x, top.y); c.lineTo(end.x, end.y) })
    ball(c, end.x, end.y + 0.012, 0.108 * end.f, 0.108 * end.f, '#6d5e78'); ball(c, end.x - 0.012, end.y - 0.006, 0.09 * end.f, 0.09 * end.f, '#b9acc4'); ball(c, end.x - 0.035, end.y - 0.035, 0.03 * end.f, 0.03 * end.f, '#ffffff')
    c.restore()
  } else {
    // Swung away: the tip of the clapper just shows under the lip.
    const end = onBell(0.98, 0, 0, q.tongue)
    if (end.y + 0.09 > lip.y + lip.ry) { c.save(); c.beginPath(); c.rect(-1, lip.y + lip.ry, 2, 1); c.clip(); ball(c, end.x, end.y, 0.1 * end.f, 0.1 * end.f, '#8a7a92'); c.restore() }
    line(c, 0.03, tint.hi, () => c.ellipse(0, lip.y, lip.rx, lip.ry, 0, 0.25, Math.PI - 0.25))
  }
  if (q.lit > 0.02) { c.globalAlpha = q.lit * 0.3; shell(0); c.fillStyle = '#ffffff'; c.fill('nonzero'); c.globalAlpha = 1 }
  if (!plain) drawFace(c, i, q, t)
  c.restore()
}

/** Just the face and the hat, over a picture of the bell. */
export function drawFaceOn(c: Ctx, i: number, L: number, q: BellPose, t: number) { c.save(); c.rotate(q.roll); c.scale(L * (1 + q.squash * 0.1), L * (1 - q.squash * 0.1)); drawFace(c, i, q, t); c.restore() }

/** Each bell's own face: how far apart and how tall its eyes are, and its blush. */
const WHO = [
  { eyes: 0.42, r: 0.062, tall: 1.18, cheek: '#ff6f9f', lash: true },
  { eyes: 0.46, r: 0.056, tall: 1.05, cheek: '#ff9b52', lash: false },
  { eyes: 0.43, r: 0.052, tall: 1.1, cheek: '#ff9aa5', lash: false },
  { eyes: 0.39, r: 0.056, tall: 1.3, cheek: '#ff9cc4', lash: false },
  { eyes: 0.47, r: 0.066, tall: 1.12, cheek: '#ff8dbb', lash: true },
] as const
/** Eyes and smiles are a soft plum, not black. */
const SOFT = '#4b3560'
/** A small face, low and wide apart, with dark round eyes that shine. No whites, no brows and no teeth: those are what made it look startled. */
function drawFace(c: Ctx, i: number, q: BellPose, t: number) {
  const w = WHO[i], flat = Math.cos(q.phi + UNDER), s0 = 0.56
  if (flat < 0.12) return
  /** Draws something on the bell at `s` down and `a` round, flattened as the bell turns. */
  const on = (s: number, a: number, go: () => void) => { const p = onBell(s, wide(s), a, q.phi); c.save(); c.translate(p.x, p.y); c.scale(p.f * Math.cos(a * 0.9), p.f * flat); go(); c.restore() }
  const f = q.face, bashful = f === 'shy' || f === 'early' || f === 'late' || f === 'no'
  for (const d of [-1, 1]) {
    on(s0 + 0.085, d * (w.eyes + 0.27), () => { c.globalAlpha = bashful ? 0.75 : 0.5; ball(c, 0, 0, bashful ? 0.085 : 0.072, bashful ? 0.05 : 0.042, w.cheek); c.globalAlpha = 1 })
    on(s0, d * w.eyes, () => {
      const r = w.r, h = r * w.tall
      // Glad: two little smiles. Asleep: two little bows, the other way up.
      if (f === 'glad' || f === 'no') { line(c, 0.03, SOFT, () => { c.moveTo(-r * 1.05, r * 0.4); c.quadraticCurveTo(0, -r * 1.1, r * 1.05, r * 0.4) }); return }
      if (q.open < 0.3 || f === 'late') { line(c, 0.028, SOFT, () => { c.moveTo(-r * 1.1, -r * 0.1); c.quadraticCurveTo(0, r * 1.05, r * 1.1, -r * 0.1) }); if (w.lash) line(c, 0.018, SOFT, () => { c.moveTo(d * r * 1.0, 0); c.lineTo(d * r * 1.5, r * 0.35) }); return }
      const o = clamp((q.open - 0.3) / 0.45, 0.72, 1), x = q.look.x * 0.022, y = q.look.y * 0.016
      ball(c, x, y, r, h * o, SOFT)
      c.save(); c.beginPath(); c.ellipse(x, y, r, h * o, 0, 0, TAU); c.clip()
      ball(c, x, y + h * 0.75, r * 0.8, h * 0.45, '#8a6aa8'); ball(c, x - r * 0.28, y - h * 0.34, r * 0.4, r * 0.42, '#ffffff'); ball(c, x + r * 0.36, y + h * 0.3, r * 0.2, r * 0.2, '#ffffff'); c.restore()
      if (w.lash) line(c, 0.018, SOFT, () => { c.moveTo(x + d * r * 0.95, y - h * 0.18); c.quadraticCurveTo(x + d * r * 1.3, y - h * 0.18, x + d * r * 1.5, y - h * 0.42) })
    })
  }
  // Thin round glasses on the green one, freckles on the yellow.
  if (i === 2) { for (const d of [-1, 1]) on(s0, d * w.eyes, () => line(c, 0.016, '#ffffff', () => c.ellipse(0, 0, 0.115, 0.115, 0, 0, TAU))); on(s0, 0, () => line(c, 0.016, '#ffffff', () => { c.moveTo(-0.045, 0); c.quadraticCurveTo(0, -0.025, 0.045, 0) })) }
  if (i === 1) for (const d of [-1, 1]) for (const [a, s] of [[0.6, 0.075], [0.72, 0.1], [0.66, 0.12]]) on(s0 + s, d * a, () => ball(c, 0, 0, 0.01, 0.01, TINT[1].deep))
  on(s0 + 0.075, 0, () => {
    const o = (rx: number, ry: number) => { ball(c, 0, 0.012, rx, ry, '#a83f68'); ball(c, 0, 0.012 + ry * 0.5, rx * 0.66, ry * 0.42, '#ff9db6') }
    const smile = (r: number, deep: number) => line(c, 0.024, SOFT, () => { c.moveTo(-r, 0); c.quadraticCurveTo(0, deep, r, 0) })
    if (f === 'sleep') ball(c, 0, 0.012, 0.02 + 0.006 * Math.sin(t * 1.8 + i), 0.018 + 0.007 * Math.sin(t * 1.8 + i), '#a83f68')
    else if (f === 'sing') o(0.044, 0.05)
    else if (f === 'glad') { c.save(); c.beginPath(); c.moveTo(-0.062, -0.012); c.quadraticCurveTo(0, 0.008, 0.062, -0.012); c.quadraticCurveTo(0.052, 0.072, 0, 0.072); c.quadraticCurveTo(-0.052, 0.072, -0.062, -0.012); c.fillStyle = '#a83f68'; c.fill(); c.clip(); ball(c, 0, 0.068, 0.04, 0.028, '#ff9db6'); c.restore() }
    else if (f === 'early') o(0.026, 0.028)
    else if (f === 'late') o(0.036, 0.044 + 0.008 * Math.sin(t * 5))
    else if (f === 'shy') line(c, 0.022, SOFT, () => { c.moveTo(-0.05, 0.004); c.quadraticCurveTo(-0.025, 0.03, 0, 0.006); c.quadraticCurveTo(0.025, 0.03, 0.05, 0.004) })
    else smile(f === 'doze' ? 0.036 : 0.046, f === 'doze' ? 0.035 : 0.05)
  })
  // Hats and bows, on the shoulder.
  const top = onBell(0.15, 0.24, i % 2 ? 0.7 : -0.7, q.phi)
  c.save(); c.translate(top.x, top.y); c.rotate(i % 2 ? 0.35 : -0.35)
  if (i === 0) for (const d of [-1, 1]) { shape(c, '#ffffff', () => { c.moveTo(0, 0); c.quadraticCurveTo(d * 0.12, -0.12, d * 0.17, -0.03); c.quadraticCurveTo(d * 0.13, 0.08, 0, 0) }); if (d > 0) ball(c, 0, 0, 0.035, 0.035, '#e0457f') }
  else if (i === 3) { shape(c, '#ff6b6b', () => { c.moveTo(-0.13, 0.03); c.quadraticCurveTo(-0.12, -0.14, 0, -0.15); c.quadraticCurveTo(0.12, -0.14, 0.13, 0.03); c.closePath() }); line(c, 0.05, '#ffffff', () => { c.moveTo(-0.13, 0.03); c.lineTo(0.13, 0.03) }); ball(c, 0, -0.16, 0.04, 0.04, '#ffffff') }
  else if (i === 4) { for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; ball(c, Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.04, 0.04, '#ffffff') } ball(c, 0, 0, 0.035, 0.035, '#ffc83d') }
  else if (i === 1) { line(c, 0.022, '#3b7a3b', () => { c.moveTo(0, 0.03); c.quadraticCurveTo(0.01, -0.08, 0.04, -0.12) }); shape(c, '#6cc24a', () => { c.moveTo(0.04, -0.12); c.quadraticCurveTo(0.15, -0.2, 0.19, -0.08); c.quadraticCurveTo(0.1, -0.05, 0.04, -0.12) }) }
  c.restore()
}

// ---------- the wheel ----------

export interface Peg { step: number; bell: number; mine: boolean; born: number }
export interface Miss { at: number; bell: number; why: 'early' | 'late' | 'empty' | 'bell'; t: number }
export interface WheelPose {
  /** Where the hand is, in steps, or null at rest. */
  hand: number | null
  pegs: readonly Peg[]; misses: readonly Miss[]; bells: number
  hub: string
  /** 0 to 1 for each step: how lately the hand passed it. */
  lit: readonly number[]
  /** Where the light falls from, as the view leans: the hand's shadow slides with it. */
  lean: number
  t: number
}
const STEPS = 8
/** A lane for each bell, as on today's dial. */
export const lane = (b: number, bells: number, R: number) => R * (0.43 + (b * 0.45) / Math.max(1, bells - 1))
/** Where step `k` is on a wheel, as an angle: 0 at the top, clockwise. */
const ang = (k: number) => -Math.PI / 2 + (k / STEPS) * TAU

/** The moving part of the wheel: the mark just passed, pegs, slips and the hand. The dial under it is in the backdrop. */
export function drawWheel(c: Ctx, P: Paint, x: number, y: number, R: number, w: WheelPose) {
  c.save(); c.translate(x, y)
  for (let k = 0; k < STEPS; k++) if (w.lit[k] > 0.02) { c.globalAlpha = Math.min(1, w.lit[k] * 1.4); mark(c, k, R, w.lit[k] * 3, P.hand); c.globalAlpha = 1 }
  const now = w.hand === null ? -1 : ((w.hand % STEPS) + STEPS) % STEPS
  for (const p of w.pegs) {
    const a = ang(p.step), r = lane(p.bell, w.bells, R), px = Math.cos(a) * r, py = Math.sin(a) * r, tint = TINT[p.bell], age = w.t - p.born
    const since = now < 0 ? 9 : (now - p.step + STEPS) % STEPS, pluck = since < 0.5 && age > 0.2 ? 1 - since / 0.5 : 0
    const pop = age < 0 ? 0 : age < 0.09 ? 0.4 + (age / 0.09) * 0.9 : 1.3 - Math.min(1, (age - 0.09) / 0.12) * 0.3, s = pop * (1 + pluck * 0.3), q = (p.mine ? 9.5 : 8.5) * (R / 100) * s
    c.save(); c.translate(px, py)
    if (pluck > 0) { c.globalAlpha = pluck * 0.6; ball(c, 0, 0, q * 1.9, q * 1.9, tint.hi); c.globalAlpha = 1 }
    c.globalAlpha = p.mine ? 1 : 0.8
    ball(c, 0, 2.6, q, q, tint.deep); ball(c, 0, 0, q, q, tint.face)
    if (p.mine) { line(c, 2.2, '#ffffff', () => c.ellipse(0, 0, q, q, 0, 0, TAU)); ball(c, -q * 0.3, -q * 0.35, q * 0.24, q * 0.2, '#ffffff') }
    c.restore()
  }
  // Where a tap fell when it slipped: how far off the mark, and which way.
  for (const m of w.misses) {
    const k = clamp(m.t / 1.3, 0, 1), near = Math.round(m.at), a = ang(m.at), r = lane(m.bell, w.bells, R), col = m.why === 'early' ? '#ff7a2f' : m.why === 'late' ? '#3b7be0' : '#e0454f'
    c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
    if (m.why === 'early' || m.why === 'late') {
      const b = ang(near), back = m.why === 'late', go = clamp(m.t / 0.35, 0, 1), to = lerp(a, b, go), rr = R * 1.0
      line(c, 7, col, () => c.arc(0, 0, rr, a, to, back))
      const tip = back ? -1 : 1, ax = Math.cos(to) * rr, ay = Math.sin(to) * rr
      c.save(); c.translate(ax, ay); c.rotate(to + Math.PI / 2); shape(c, col, () => { c.moveTo(tip * 9, 0); c.lineTo(-tip * 3, -8); c.lineTo(-tip * 3, 8); c.closePath() }); c.restore()
      line(c, 3, col, () => { c.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) })
    }
    c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); const q = 7 * (R / 100); line(c, 3.6, col, () => { c.moveTo(-q, -q); c.lineTo(q, q); c.moveTo(q, -q); c.lineTo(-q, q) }); c.restore()
    c.globalAlpha = 1
  }
  c.restore()
  c.save(); c.translate(x, y)
  {
    const turn = ((w.hand ?? 0) / STEPS) * TAU
    const arm = (col: string) => { shape(c, col, () => { c.moveTo(-4.4, 0); c.lineTo(-2.4, -R * 0.84); c.lineTo(2.4, -R * 0.84); c.lineTo(4.4, 0); c.closePath() }); shape(c, col, () => { c.moveTo(0, -R * 1.0); c.lineTo(8.5, -R * 0.8); c.lineTo(-8.5, -R * 0.8); c.closePath() }) }
    // Its shadow lies on the dial, a little to one side whichever way the hand points.
    c.globalAlpha = 0.2; c.save(); c.translate(3 + w.lean * 4, 5); c.rotate(turn); arm('#3a1a10'); c.restore(); c.globalAlpha = 1
    c.save(); c.rotate(turn); arm(P.hand); c.restore()
  }
  const h = R * 0.2
  ball(c, 0, 3, h, h, P.handLo); ball(c, 0, 0, h, h, P.hand); ball(c, 0, 0, h * 0.78, h * 0.78, '#fff3da')
  text(c, w.hub, 0, 1.5, h * 1.05, P.ink)
  c.restore()
}
/** One mark on the rim: long and dark on the two big beats. */
const mark = (c: Ctx, k: number, R: number, fat: number, col: string) => { const heavy = k % 4 === 0, a = ang(k), r0 = R * 0.94, r1 = R * (heavy ? 1.08 : 1.045); line(c, (heavy ? 5 : 2.4) + fat, col, () => { c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1) }) }
/** The dial: a thick round face, a dotted lane for each bell, and the eight marks. */
export function drawDial(c: Ctx, P: Paint, x: number, y: number, R: number, bells: number) {
  ball(c, x + 2, y + 9, R * 1.17, R * 1.17, '#00000022')
  ball(c, x, y + 5, R * 1.16, R * 1.16, P.rimLo); ball(c, x, y, R * 1.16, R * 1.16, P.rim)
  c.globalAlpha = 0.5; line(c, 2, '#ffffff', () => c.arc(x, y, R * 1.13, Math.PI * 1.08, Math.PI * 1.62)); c.globalAlpha = 1
  ball(c, x, y, R * 1.06, R * 1.06, P.faceLo); ball(c, x, y + 2.5, R * 1.05, R * 1.04, P.face)
  c.save(); c.translate(x, y)
  for (let b = 0; b < bells; b++) { c.globalAlpha = 0.7; c.setLineDash([2, 5]); line(c, 2, TINT[b].side, () => c.ellipse(0, 0, lane(b, bells, R), lane(b, bells, R), 0, 0, TAU)); c.setLineDash([]); c.globalAlpha = 1 }
  for (let k = 0; k < STEPS; k++) { c.globalAlpha = k % 4 ? 0.45 : 1; mark(c, k, R, 0, P.mark) } c.globalAlpha = 1
  c.restore()
}

// ---------- birds, notes ----------

/** A round little bird, feet at (0, 0). `fly` 0 sits, 1 flies; `flap` moves the wings. */
export function drawBird(c: Ctx, col: string, dir: number, fly: number, flap: number, shut: boolean, k = 1) {
  c.save(); c.scale(dir * k, k)
  if (fly < 0.5) line(c, 1.4, '#d9822b', () => { c.moveTo(-2, 0); c.lineTo(-2, -3); c.moveTo(2, 0); c.lineTo(2, -3) })
  shape(c, col, () => { c.moveTo(-6, -8); c.lineTo(-13, -10 - fly * 2); c.lineTo(-7, -5); c.closePath() })
  ball(c, 0, -8, 8, 7, INK + '33'); ball(c, 0, -8.6, 7.6, 6.8, col)
  const w = fly ? Math.sin(flap) : -0.15
  c.save(); c.translate(-1, -9); shape(c, '#00000022', () => { c.ellipse(-2, -w * 7, 5, 2.5 + Math.abs(w) * 5, -0.3, 0, TAU) }); c.restore()
  shape(c, '#ff9b3d', () => { c.moveTo(7, -10.5); c.lineTo(11.5, -8.6); c.lineTo(7, -7); c.closePath() })
  if (shut) line(c, 1.3, INK, () => { c.moveTo(2.4, -10); c.lineTo(5, -10) }); else ball(c, 3.7, -10.3, 1.35, 1.35, INK)
  c.restore()
}

// ---------- the places ----------

const down = (c: Ctx, y0: number, y1: number, cols: readonly string[]) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g }
const across = (c: Ctx, x0: number, x1: number, cols: readonly string[]) => { const g = c.createLinearGradient(x0, 0, x1, 0); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g }
/** Spare room round the far layer, for when the view leans. */
export const SPARE = 14

/** Where the land meets the sky. */
export const HORIZON = 176
/** The sky alone. The sun is drawn over it live, because it moves. */
export function paintSky(c: Ctx, P: Paint) { c.fillStyle = down(c, -SPARE, HORIZON, P.sky); c.fillRect(-SPARE, -SPARE, W + SPARE * 2, HORIZON + SPARE * 2 + 40) }
/** The sun with its glow, on a canvas of its own: 150 across each way from the middle. */
export function paintSun(c: Ctx, P: Paint) {
  const g = c.createRadialGradient(0, 0, 8, 0, 0, 75); g.addColorStop(0, P.glow + 'ee'); g.addColorStop(0.4, P.glow + '66'); g.addColorStop(1, P.glow + '00'); c.fillStyle = g; c.fillRect(-75, -75, 150, 150)
  ball(c, 0, 0, 22, 22, P.sun)
}
/** The houses down in the village, from left to right. A window lights in one for every note you lock. */
export const HOUSES = (() => { const r = seeded(3); return Array.from({ length: 9 }, (_, i) => ({ x: 24 + i * 39 + r() * 12, y: HORIZON + 12 + r() * 7, w: 14 + r() * 7, top: 6 + r() * 5 })) })()
/** The order they light in: from the middle out, so they never line up with the bells. */
export const LIGHTS = [4, 2, 6, 1, 7, 3, 5, 0, 8] as const
export function paintLand(c: Ctx, P: Paint) {
  const hill = (col: string, y: number, a: number, f: number, ph: number) => shape(c, col, () => { c.moveTo(-SPARE, 260); for (let x = -SPARE; x <= W + SPARE; x += 7) c.lineTo(x, y - Math.sin(x * f + ph) * a - Math.sin(x * f * 2.3 + ph) * a * 0.35); c.lineTo(W + SPARE, 260); c.closePath() })
  hill(P.far, HORIZON - 14, 14, 0.017, 1); hill(P.mid, HORIZON + 2, 10, 0.024, 3.4)
  for (const h of HOUSES) { shape(c, P.near, () => { c.rect(h.x - h.w / 2, h.y - 11, h.w, 30); c.moveTo(h.x - h.w / 2 - 3, h.y - 11); c.lineTo(h.x, h.y - 20 - h.top); c.lineTo(h.x + h.w / 2 + 3, h.y - 11) }); c.globalAlpha = 0.35; ball(c, h.x, h.y - 4, 2.4, 3, '#2a1230'); c.globalAlpha = 1 }
}
export function drawCloud(c: Ctx, P: Paint, x: number, y: number, k: number) { c.globalAlpha = 0.85; for (const [dx, dy, r] of [[-16, 2, 9], [-4, -4, 13], [11, -1, 10], [21, 4, 6]]) ball(c, x + dx * k, y + dy * k, r * k, r * k * 0.8, P.cloud); c.globalAlpha = 1 }

/** Bricks over a wall, a few of them a shade off. */
function bricks(c: Ctx, P: Paint, x: number, y: number, w: number, h: number, seed: number) {
  const r = seeded(seed)
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
  for (let row = 0; row * 17 < h; row++) for (let i = -1; i * 34 < w; i++) { const bx = x + i * 34 + (row % 2) * 17, by = y + row * 17, q = r(); if (q < 0.3) { c.globalAlpha = 0.5; shape(c, q < 0.15 ? P.wallHi : P.wallLo, () => c.roundRect(bx + 1.5, by + 1.5, 31, 14, 3)); c.globalAlpha = 1 } }
  c.globalAlpha = 0.55; line(c, 1.3, P.seam, () => { for (let row = 0; row * 17 < h; row++) { c.moveTo(x, y + row * 17); c.lineTo(x + w, y + row * 17); for (let i = 0; i * 34 < w + 17; i++) { const bx = x + i * 34 + (row % 2) * 17; c.moveTo(bx, y + row * 17); c.lineTo(bx, y + row * 17 + 17) } } }); c.globalAlpha = 1
  c.restore()
}
/** A beam of wood with a lit top, a grained front and dark ends. */
export function beam(c: Ctx, P: Paint, x: number, y: number, w: number, h: number) {
  shape(c, P.woodLo, () => c.roundRect(x, y, w, h + 4, 4)); shape(c, P.wood, () => c.roundRect(x, y, w, h, 4)); shape(c, P.woodHi, () => c.roundRect(x, y, w, h * 0.3, 4))
  c.globalAlpha = 0.5; line(c, 1.2, P.woodLo, () => { for (let k = 0; k < 3; k++) { const yy = y + h * (0.45 + k * 0.18); c.moveTo(x + 8, yy); for (let q = 1; q <= 8; q++) c.lineTo(x + 8 + ((w - 16) * q) / 8, yy + Math.sin(q * 2.1 + k) * 1.2) } }); c.globalAlpha = 1
}
const ivy = (c: Ctx, seed: number, x: number, y0: number, y1: number) => { const r = seeded(seed); line(c, 2, '#4b8a50', () => { c.moveTo(x, y0); for (let y = y0; y < y1; y += 9) c.lineTo(x + Math.sin(y * 0.09) * 6, y) }); for (let y = y0; y < y1; y += 5) { const dx = (r() - 0.5) * 24; c.save(); c.translate(x + dx, y); c.rotate(r() * 6); shape(c, r() < 0.5 ? '#6fb56a' : '#4f9a58', () => { c.moveTo(0, -5); c.quadraticCurveTo(6, -2, 0, 6); c.quadraticCurveTo(-6, -2, 0, -5) }); c.restore() } }

/** Where everything is: the beam's underside, the wheel, the bells' number plates. */
export const BEAM = 84, WHEEL = { x: 180, y: 326, R: 87 }, PLATE = 207
/** How long a bell is: the low ones are the big ones, and fewer bells are bigger. */
export const bellLong = (i: number, n: number) => ([0, 0, 0, 92, 84, 70][n]) * (1 - (i / Math.max(1, n - 1)) * 0.13)
export const bellX = (i: number, n: number) => lerp(n === 3 ? 74 : n === 4 ? 52 : 42, n === 3 ? 284 : n === 4 ? 310 : 322, i / (n - 1))

/** The tower: posts, the wall under the bells, the ledge and the roof over them, with a hole where you look through. */
export function paintTower(c: Ctx, P: Paint, sky: Sky) {
  const ledge = 196
  c.fillStyle = across(c, 10, W - 10, [P.wallLo, P.wall, P.wallHi, P.wall, P.wallLo]); c.fillRect(8, ledge, W - 16, H - ledge); bricks(c, P, 8, ledge + 14, W - 16, H - ledge - 14, 9)
  for (const x of [2, W - 24]) { c.fillStyle = across(c, x, x + 22, [P.wallHi, P.wall, P.wallLo]); c.fillRect(x, 50, 22, ledge - 40); c.globalAlpha = 0.5; line(c, 1.3, P.seam, () => { for (let y = 66; y < ledge; y += 17) { c.moveTo(x, y); c.lineTo(x + 22, y) } }); c.globalAlpha = 1 }
  // Shade under the roof.
  const g = down(c, 50, 104, ['#00000055', '#00000000']); c.fillStyle = g; c.fillRect(8, 50, W - 16, 54)
  beam(c, P, 10, BEAM - 22, W - 20, 20)
  // The ledge, with a lip that catches the light.
  shape(c, P.trimLo, () => c.roundRect(0, ledge + 4, W, 20, 6)); shape(c, P.trim, () => c.roundRect(0, ledge, W, 19, 6)); shape(c, P.trimHi, () => c.roundRect(0, ledge, W, 5, 4))
  // Roof: tiles in rows, ridge along the top.
  c.save(); c.beginPath(); c.moveTo(-6, 56); c.lineTo(40, 23); c.lineTo(W - 40, 23); c.lineTo(W + 6, 56); c.closePath(); c.fillStyle = down(c, 23, 56, [P.roofHi, P.roof, P.roofLo]); c.fill(); c.clip()
  for (let r = 0; r < 3; r++) for (let i = -1; i < 26; i++) { const x = i * 15 + (r % 2) * 7.5, y = 24 + r * 11; line(c, 1.6, P.roofLo, () => { c.moveTo(x, y); c.quadraticCurveTo(x + 7.5, y + 14, x + 15, y) }) }
  c.restore()
  shape(c, P.trimLo, () => c.roundRect(-8, 52, W + 16, 10, 4)); shape(c, P.trim, () => c.roundRect(-8, 50, W + 16, 8, 4)); shape(c, P.roofLo, () => c.roundRect(34, 20, W - 68, 7, 3)); shape(c, P.roofHi, () => c.roundRect(34, 18, W - 68, 5, 3))
  // Little lit windows, ivy up one side.
  for (const x of [34, W - 34]) for (const y of [262, 372]) { shape(c, P.trimLo, () => { c.roundRect(x - 13, y - 20, 26, 42, 12) }); shape(c, sky === 'day' ? '#bfe9f7' : '#ffd97a', () => c.roundRect(x - 9, y - 16, 18, 34, 9)); line(c, 2.4, P.trimLo, () => { c.moveTo(x, y - 16); c.lineTo(x, y + 18); c.moveTo(x - 9, y + 2); c.lineTo(x + 9, y + 2) }) }
  ivy(c, 4, 12, 216, 440); ivy(c, 8, W - 10, 300, 440)
}
