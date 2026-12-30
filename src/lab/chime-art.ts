import { ball, INK, line, type Ctx } from '../components/chaserArt'
import { clamp, lerp } from '../components/show/clock'
import { seeded } from '../lib/rng'

/**
 * Everything Chime's bell tower is drawn from: bells that are really round and
 * swing towards you, their five faces, the wheel, the birds and the places it
 * all hangs in, each in three lights. Nothing here knows the rules or the time.
 */
const TAU = Math.PI * 2
export const W = 360, H = 440
export type Look = 'tower' | 'machine' | 'ringers'
export type Sky = 'evening' | 'day' | 'blue'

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
  blue: {
    sky: ['#1b1442', '#2a1f5c', '#40327f', '#6a55b0'], sun: '#fff3cf', glow: '#b9a5ff', cloud: '#55459a', far: '#3a2d78', mid: '#2c215f', near: '#20174a',
    wall: '#4a3b8c', wallLo: '#33276b', wallHi: '#6552ad', seam: '#3a2d78', trim: '#7b61ff', trimLo: '#4a2fc4', trimHi: '#a08bff',
    wood: '#6b4f9c', woodLo: '#45306f', woodHi: '#8b6cc0', roof: '#5a46c9', roofLo: '#3a2b92', roofHi: '#806ce8', inside: '#251b55',
    face: '#352a6e', faceLo: '#2a1f5c', rim: '#4a3b8c', rimLo: '#1f1648', mark: '#ffffff', hand: '#ffc83d', handLo: '#d99a00', ink: '#ffffff', bird: ['#e9e2ff', '#ffd36b', '#ff9dc4'],
  },
}

/** A bell's colours, in the order of Chime's own tones: pink, sun, mint, sky, lilac. */
export const TINT = [
  { face: '#ff8fb8', side: '#d65a8a', hi: '#ffd0e2', deep: '#8c2c56', in: '#5e1a3a' },
  { face: '#ffc83d', side: '#d99a00', hi: '#fff0b8', deep: '#8f5c00', in: '#5c3a00' },
  { face: '#35cf9f', side: '#138a66', hi: '#b4f5df', deep: '#0b5c43', in: '#073d2c' },
  { face: '#6fd3ff', side: '#2a9fd6', hi: '#d6f3ff', deep: '#16678f', in: '#0c4361' },
  { face: '#c9b8ff', side: '#9a85e6', hi: '#f0eaff', deep: '#5e4aa8', in: '#3a2c74' },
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
/** Forget the painted skins (another canvas can't always use them). */
export const freshSkins = () => skins.clear()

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

/** Each bell's own eyes, brows, mouth and hat. Everything is placed on the round of the bell, so it turns with it. */
const WHO = [
  { eyes: 0.4, r: 0.088, brow: 0, cheek: '#e0457f', lash: true },
  { eyes: 0.37, r: 0.075, brow: 1, cheek: '#ff8a3d', lash: false },
  { eyes: 0.42, r: 0.082, brow: 0, cheek: '#ff8f9c', lash: false },
  { eyes: 0.36, r: 0.07, brow: 2, cheek: '#ff8fb8', lash: false },
  { eyes: 0.43, r: 0.096, brow: 0, cheek: '#ff7fb0', lash: true },
] as const
function drawFace(c: Ctx, i: number, q: BellPose, t: number) {
  const w = WHO[i], flat = Math.cos(q.phi + UNDER), s0 = 0.5
  if (flat < 0.12) return
  /** Draws something on the bell at `s` down and `a` round, flattened as the bell turns. */
  const on = (s: number, a: number, go: () => void) => { const p = onBell(s, wide(s), a, q.phi); c.save(); c.translate(p.x, p.y); c.scale(p.f * Math.cos(a * 0.9), p.f * flat); go(); c.restore() }
  const f = q.face, wink = f === 'glad' || f === 'sing'
  for (const d of [-1, 1]) {
    on(s0 + 0.16, d * (w.eyes + 0.3), () => { c.globalAlpha = f === 'shy' || f === 'early' || f === 'late' || f === 'no' ? 0.95 : 0.55; ball(c, 0, 0, 0.066, 0.045, w.cheek); c.globalAlpha = 1 })
    on(s0, d * w.eyes, () => {
      const r = w.r * (f === 'early' ? 1.28 : 1), shut = q.open < 0.12
      if (f === 'glad') { line(c, 0.034, INK, () => { c.moveTo(-r * 0.9, r * 0.35); c.quadraticCurveTo(0, -r, r * 0.9, r * 0.35) }); return }
      if (shut) { line(c, 0.03, INK, () => { c.moveTo(-r * 0.9, 0); c.quadraticCurveTo(0, r * 0.75, r * 0.9, 0) }); if (w.lash) line(c, 0.018, INK, () => { c.moveTo(d * r * 0.9, 0.0); c.lineTo(d * r * 1.35, r * 0.25) }); return }
      ball(c, 0, 0, r + 0.016, r + 0.016, INK); ball(c, 0, 0, r, r, '#ffffff')
      const k = f === 'early' ? 0.36 : 0.56, px = q.look.x * r * 0.42, py = q.look.y * r * 0.42
      ball(c, px, py, r * k, r * k, INK); ball(c, px - r * 0.18, py - r * 0.2, r * k * 0.36, r * k * 0.36, '#ffffff')
      // The lid comes down as it drops off.
      const lid = clamp(1 - q.open, 0, 1) * (f === 'late' ? 1.05 : 1)
      if (lid > 0.04) { c.save(); c.beginPath(); c.ellipse(0, 0, r + 0.018, r + 0.018, 0, 0, TAU); c.clip(); shape(c, TINT[i].side, () => c.rect(-r * 2, -r * 2, r * 4, r + r * 2 * lid)); line(c, 0.022, INK, () => { c.moveTo(-r * 1.2, -r + r * 2 * lid); c.lineTo(r * 1.2, -r + r * 2 * lid) }); c.restore() }
      if (w.lash) line(c, 0.02, INK, () => { c.moveTo(d * r * 0.8, -r * 0.7); c.lineTo(d * r * 1.35, -r * 1.05) })
    })
    if (w.brow || f === 'early' || f === 'no') on(s0 - 0.15, d * w.eyes * 0.98, () => { const up = f === 'early' ? 0.03 : f === 'late' ? -0.02 : 0, tilt = f === 'no' ? d * 0.03 : f === 'late' || f === 'shy' ? -d * 0.03 : 0; line(c, w.brow === 1 ? 0.045 : 0.03, w.brow === 1 ? TINT[i].deep : INK, () => { c.moveTo(-0.055, -up - tilt); c.quadraticCurveTo(0, -up - 0.045, 0.055, -up + tilt) }) })
  }
  // Glasses on the green one, freckles on the yellow, a cowlick of a leaf on none: small things that make five somebodies.
  if (i === 2) { for (const d of [-1, 1]) on(s0, d * w.eyes, () => line(c, 0.026, '#0b5c43', () => c.ellipse(0, 0, w.r + 0.045, w.r + 0.045, 0, 0, TAU))); on(s0, 0, () => line(c, 0.026, '#0b5c43', () => { c.moveTo(-0.055, 0); c.quadraticCurveTo(0, -0.03, 0.055, 0) })) }
  if (i === 1) for (const [a, s] of [[-0.12, 0.62], [0, 0.6], [0.12, 0.62]]) on(s, a, () => ball(c, 0, 0, 0.013, 0.013, TINT[1].side))
  on(s0 + 0.19, 0, () => {
    const o = (rx: number, ry: number) => { ball(c, 0, 0.01, rx, ry, '#4a1230'); ball(c, 0, 0.01 + ry * 0.55, rx * 0.62, ry * 0.4, '#ff6b8b') }
    if (f === 'sleep') ball(c, 0, 0.005, 0.03 + 0.012 * Math.sin(t * 1.8 + i), 0.03 + 0.012 * Math.sin(t * 1.8 + i), '#4a1230')
    else if (f === 'late') o(0.07, 0.085)
    else if (wink) { c.save(); c.beginPath(); c.moveTo(-0.1, -0.02); c.quadraticCurveTo(0, -0.05, 0.1, -0.02); c.quadraticCurveTo(0.08, 0.1, 0, 0.1); c.quadraticCurveTo(-0.08, 0.1, -0.1, -0.02); c.fillStyle = '#4a1230'; c.fill(); c.clip(); ball(c, 0, 0.09, 0.06, 0.04, '#ff6b8b'); c.restore(); if (i === 1 || i === 3) shape(c, '#ffffff', () => c.rect(-0.022, -0.036, 0.044, 0.036)) }
    else if (f === 'early') { shape(c, INK, () => c.roundRect(-0.085, -0.03, 0.17, 0.075, 0.03)); shape(c, '#ffffff', () => { for (let k = 0; k < 4; k++) c.rect(-0.07 + k * 0.036, -0.018, 0.03, 0.05) }) }
    else if (f === 'shy') line(c, 0.026, INK, () => { for (let k = 0; k <= 10; k++) c[k ? 'lineTo' : 'moveTo'](-0.07 + k * 0.014, Math.sin(k * 1.4 + t * 9) * 0.014) })
    else if (f === 'no') line(c, 0.026, INK, () => { c.moveTo(-0.055, 0.02); c.quadraticCurveTo(0, -0.03, 0.055, 0.02) })
    else line(c, 0.026, INK, () => { c.moveTo(-0.055, 0); c.quadraticCurveTo(0, f === 'doze' ? 0.05 : 0.06, 0.055, 0) })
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
  /** The wheel turns under a fixed reader instead of a hand going round. */
  turns?: boolean
  t: number
}
const STEPS = 8
/** A lane for each bell, as on today's dial. */
export const lane = (b: number, bells: number, R: number) => R * (0.43 + (b * 0.45) / Math.max(1, bells - 1))
/** Where step `k` is on a wheel, as an angle: 0 at the top, clockwise. */
const ang = (k: number) => -Math.PI / 2 + (k / STEPS) * TAU

/** The moving part of the wheel: marks, pegs, slips and the hand. The dial itself is in the backdrop, or drawn first by the machine. */
export function drawWheel(c: Ctx, P: Paint, x: number, y: number, R: number, w: WheelPose, blue: boolean) {
  const turn = w.turns ? -((w.hand ?? 0) / STEPS) * TAU : 0
  c.save(); c.translate(x, y); c.rotate(turn)
  for (let b = 0; b < w.bells; b++) { c.globalAlpha = blue ? 0.35 : 0.6; c.setLineDash([2, 5]); line(c, 2, blue ? TINT[b].face : TINT[b].side, () => c.ellipse(0, 0, lane(b, w.bells, R), lane(b, w.bells, R), 0, 0, TAU)); c.setLineDash([]); c.globalAlpha = 1 }
  for (let k = 0; k < STEPS; k++) {
    const heavy = k % 4 === 0, a = ang(k), lit = w.lit[k] ?? 0, r0 = R * 0.94, r1 = R * (heavy ? 1.08 : 1.045)
    c.globalAlpha = heavy ? 1 : 0.45 + lit * 0.5
    line(c, (heavy ? 5 : 2.4) + lit * 3, lit > 0.5 ? P.hand : P.mark, () => { c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1) }); c.globalAlpha = 1
  }
  const now = w.hand === null ? -1 : ((w.hand % STEPS) + STEPS) % STEPS
  for (const p of w.pegs) {
    const a = ang(p.step), r = lane(p.bell, w.bells, R), px = Math.cos(a) * r, py = Math.sin(a) * r, tint = TINT[p.bell], age = w.t - p.born
    const since = now < 0 ? 9 : (now - p.step + STEPS) % STEPS, pluck = since < 0.5 && age > 0.2 ? 1 - since / 0.5 : 0
    const pop = age < 0 ? 0 : age < 0.09 ? 0.4 + (age / 0.09) * 0.9 : 1.3 - Math.min(1, (age - 0.09) / 0.12) * 0.3, s = pop * (1 + pluck * 0.3), q = (p.mine ? 9.5 : 8.5) * (R / 100) * s
    c.save(); c.translate(px, py); c.rotate(-turn)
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
    c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); c.rotate(-turn); const q = 7 * (R / 100); line(c, 3.6, col, () => { c.moveTo(-q, -q); c.lineTo(q, q); c.moveTo(q, -q); c.lineTo(-q, q) }); c.restore()
    c.globalAlpha = 1
  }
  c.restore()
  c.save(); c.translate(x, y)
  if (!w.turns) {
    c.save(); c.rotate(((w.hand ?? 0) / STEPS) * TAU)
    const arm = (col: string) => { shape(c, col, () => { c.moveTo(-4.4, 0); c.lineTo(-2.4, -R * 0.84); c.lineTo(2.4, -R * 0.84); c.lineTo(4.4, 0); c.closePath() }); shape(c, col, () => { c.moveTo(0, -R * 1.0); c.lineTo(8.5, -R * 0.8); c.lineTo(-8.5, -R * 0.8); c.closePath() }) }
    c.globalAlpha = 0.22; c.save(); c.translate(3, 4); arm('#000000'); c.restore(); c.globalAlpha = 1
    arm(P.hand); c.restore()
  }
  const h = R * 0.2
  ball(c, 0, 3, h, h, P.handLo); ball(c, 0, 0, h, h, P.hand); ball(c, 0, 0, h * 0.78, h * 0.78, blue ? '#ffd76b' : '#fff3da')
  text(c, w.hub, 0, 1.5, h * 1.05, blue ? '#4a2c00' : P.ink)
  c.restore()
}
/** The dial: a thick round face. */
export function drawDial(c: Ctx, P: Paint, x: number, y: number, R: number) {
  ball(c, x + 2, y + 9, R * 1.17, R * 1.17, '#00000022')
  ball(c, x, y + 5, R * 1.16, R * 1.16, P.rimLo); ball(c, x, y, R * 1.16, R * 1.16, P.rim)
  c.globalAlpha = 0.5; line(c, 2, '#ffffff', () => c.arc(x, y, R * 1.13, Math.PI * 1.08, Math.PI * 1.62)); c.globalAlpha = 1
  ball(c, x, y, R * 1.06, R * 1.06, P.faceLo); ball(c, x, y + 2.5, R * 1.05, R * 1.04, P.face)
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

/** The sky, the sun and the hills. Painted with SPARE to spare on every side. */
export function paintSky(c: Ctx, P: Paint, sky: Sky, horizon: number, sunX: number, sunY: number) {
  c.fillStyle = down(c, -SPARE, horizon, P.sky); c.fillRect(-SPARE, -SPARE, W + SPARE * 2, H + SPARE * 2)
  const g = c.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130); g.addColorStop(0, P.glow + 'dd'); g.addColorStop(0.35, P.glow + '66'); g.addColorStop(1, P.glow + '00'); c.fillStyle = g; c.fillRect(-SPARE, -SPARE, W + SPARE * 2, horizon + 60)
  ball(c, sunX, sunY, sky === 'blue' ? 17 : 25, sky === 'blue' ? 17 : 25, P.sun)
  if (sky === 'blue') { const r = seeded(5); for (let i = 0; i < 40; i++) { c.globalAlpha = 0.3 + r() * 0.6; ball(c, r() * W, r() * horizon * 0.8, 0.8 + r(), 0.8 + r(), '#ffffff') } c.globalAlpha = 1 }
  const hill = (col: string, y: number, a: number, f: number, ph: number) => shape(c, col, () => { c.moveTo(-20, H + 20); for (let x = -20; x <= W + 20; x += 8) c.lineTo(x, y - Math.sin(x * f + ph) * a - Math.sin(x * f * 2.3 + ph) * a * 0.35); c.lineTo(W + 20, H + 20); c.closePath() })
  hill(P.far, horizon - 8, 15, 0.017, 1); hill(P.mid, horizon + 8, 11, 0.024, 3.4)
  // A few roofs down there.
  const r = seeded(3); for (let i = 0; i < 9; i++) { const x = 24 + i * 38 + r() * 14, y = horizon + 14 + r() * 8, w = 12 + r() * 7; shape(c, P.near, () => { c.rect(x - w / 2, y - 9, w, 26); c.moveTo(x - w / 2 - 3, y - 9); c.lineTo(x, y - 19 - r() * 5); c.lineTo(x + w / 2 + 3, y - 9) }); ball(c, x, y - 2, 1.7, 2.2, P.glow) }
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

/** Where everything is in each look. */
export const PLACE = {
  tower: { beam: 84, wheel: { x: 180, y: 326, R: 87 }, plate: 207 },
  machine: { beam: 44, wheel: { x: 180, y: 318, R: 94 }, plate: 172 },
  ringers: { beam: 204, wheel: { x: 180, y: 96, R: 70 }, plate: 424 },
} as const
/** How long a bell is: the low ones are the big ones, and fewer bells are bigger. */
export const bellLong = (look: Look, i: number, n: number) => (look === 'ringers' ? [0, 0, 0, 86, 78, 66][n] : [0, 0, 0, 92, 84, 70][n]) * (1 - (i / Math.max(1, n - 1)) * 0.13)
export const bellX = (i: number, n: number) => (n === 1 ? 180 : lerp(n === 3 ? 74 : n === 4 ? 52 : 42, n === 3 ? 284 : n === 4 ? 310 : 322, i / (n - 1)))

/** The front of the place, with a hole where you look through. */
export function paintFront(c: Ctx, look: Look, P: Paint, sky: Sky) {
  const at = PLACE[look]
  if (look === 'tower') {
    // The tower: posts, the wall under the bells, the ledge, the roof over them.
    const ledge = 196
    c.fillStyle = across(c, 10, W - 10, [P.wallLo, P.wall, P.wallHi, P.wall, P.wallLo]); c.fillRect(8, ledge, W - 16, H - ledge); bricks(c, P, 8, ledge + 14, W - 16, H - ledge - 14, 9)
    for (const x of [2, W - 24]) { c.fillStyle = across(c, x, x + 22, [P.wallHi, P.wall, P.wallLo]); c.fillRect(x, 50, 22, ledge - 40); c.globalAlpha = 0.5; line(c, 1.3, P.seam, () => { for (let y = 66; y < ledge; y += 17) { c.moveTo(x, y); c.lineTo(x + 22, y) } }); c.globalAlpha = 1 }
    // Shade under the roof.
    const g = down(c, 50, 104, ['#00000055', '#00000000']); c.fillStyle = g; c.fillRect(8, 50, W - 16, 54)
    beam(c, P, 10, at.beam - 22, W - 20, 20)
    // The ledge, with a lip that catches the light.
    shape(c, P.trimLo, () => c.roundRect(0, ledge + 4, W, 20, 6)); shape(c, P.trim, () => c.roundRect(0, ledge, W, 19, 6)); shape(c, P.trimHi, () => c.roundRect(0, ledge, W, 5, 4))
    // Roof: tiles in rows, ridge along the top.
    c.save(); c.beginPath(); c.moveTo(-6, 56); c.lineTo(40, 23); c.lineTo(W - 40, 23); c.lineTo(W + 6, 56); c.closePath(); c.fillStyle = down(c, 23, 56, [P.roofHi, P.roof, P.roofLo]); c.fill(); c.clip()
    for (let r = 0; r < 3; r++) for (let i = -1; i < 26; i++) { const x = i * 15 + (r % 2) * 7.5, y = 24 + r * 11; line(c, 1.6, P.roofLo, () => { c.moveTo(x, y); c.quadraticCurveTo(x + 7.5, y + 14, x + 15, y) }) }
    c.restore()
    shape(c, P.trimLo, () => c.roundRect(-8, 52, W + 16, 10, 4)); shape(c, P.trim, () => c.roundRect(-8, 50, W + 16, 8, 4)); shape(c, P.roofLo, () => c.roundRect(34, 20, W - 68, 7, 3)); shape(c, P.roofHi, () => c.roundRect(34, 18, W - 68, 5, 3))
    // Little lit windows, ivy up one side.
    for (const x of [34, W - 34]) for (const y of [262, 372]) { shape(c, P.trimLo, () => { c.roundRect(x - 13, y - 20, 26, 42, 12) }); shape(c, sky === 'day' ? '#bfe9f7' : '#ffd97a', () => c.roundRect(x - 9, y - 16, 18, 34, 9)); line(c, 2.4, P.trimLo, () => { c.moveTo(x, y - 16); c.lineTo(x, y + 18); c.moveTo(x - 9, y + 2); c.lineTo(x + 9, y + 2) }) }
    if (sky !== 'blue') { ivy(c, 4, 12, 216, 440); ivy(c, 8, W - 10, 300, 440) }
  } else if (look === 'machine') {
    // A workshop: a tall window behind the bells, boards on the wall, the frame the wheel turns in.
    c.fillStyle = down(c, 0, H, [P.wallHi, P.wall, P.wallLo]); c.beginPath(); c.rect(0, 0, W, H); c.roundRect(26, 34, W - 52, 142, 18); c.fill('evenodd')
    c.globalAlpha = 0.6; line(c, 1.6, P.seam, () => { for (let x = 24; x < W; x += 39) { c.moveTo(x, 186); c.lineTo(x, H) } }); c.globalAlpha = 1
    line(c, 9, P.trim, () => c.roundRect(26, 34, W - 52, 142, 18)); line(c, 3, P.trimHi, () => c.roundRect(23, 31, W - 46, 148, 20))
    c.globalAlpha = 0.85; line(c, 4, P.trim, () => { for (const x of [120, 240]) { c.moveTo(x, 34); c.lineTo(x, 176) } c.moveTo(26, 118); c.lineTo(W - 26, 118) }); c.globalAlpha = 1
    beam(c, P, 6, at.beam - 26, W - 12, 24)
    shape(c, P.trimLo, () => c.roundRect(10, 178, W - 20, 13, 5)); shape(c, P.trimHi, () => c.roundRect(10, 176, W - 20, 6, 4))
    for (const x of [22, W - 22]) { shape(c, P.woodLo, () => c.roundRect(x - 13, 196, 30, 250, 5)); shape(c, P.wood, () => c.roundRect(x - 15, 194, 30, 250, 5)); shape(c, P.woodHi, () => c.roundRect(x - 15, 194, 8, 250, 4)); for (const y of [214, 408]) { ball(c, x, y + 1.5, 5.5, 5.5, P.woodLo); ball(c, x, y, 5, 5, P.rim) } }
  } else {
    // Inside the tower: warm stone, a round window over the ringers, light falling through it.
    c.fillStyle = down(c, 0, H, [P.wallLo, P.wall, P.wallHi]); c.beginPath(); c.rect(0, 0, W, H); c.arc(at.wheel.x, at.wheel.y, at.wheel.R * 1.06, 0, TAU); c.fill('evenodd')
    c.save(); c.beginPath(); c.rect(0, 0, W, 392); c.arc(at.wheel.x, at.wheel.y, at.wheel.R * 1.2, 0, TAU); c.clip('evenodd'); bricks(c, P, 0, 0, W, 392, 21); c.restore()
    // Pillars.
    for (const x of [0, W - 24]) { c.fillStyle = across(c, x, x + 24, [P.wallHi, P.wall, P.wallLo]); c.fillRect(x, 0, 24, 392); shape(c, P.trim, () => c.roundRect(x - 5, 186, 34, 9, 3)) }
    c.save(); c.globalAlpha = sky === 'blue' ? 0.1 : 0.24; c.fillStyle = down(c, 100, 410, [P.glow, P.glow + '00']); c.beginPath(); c.moveTo(120, 140); c.lineTo(240, 140); c.lineTo(340, 420); c.lineTo(20, 420); c.closePath(); c.fill(); c.restore()
    beam(c, P, 8, at.beam - 20, W - 16, 20)
    // The floor, boards running away from you.
    c.fillStyle = down(c, 388, H, [P.woodLo, P.wood, P.woodHi]); c.fillRect(0, 388, W, H - 388); c.globalAlpha = 0.55; line(c, 1.6, P.woodLo, () => { for (let i = -7; i <= 7; i++) { c.moveTo(180 + i * 26, 388); c.lineTo(180 + i * 40, H) } }); c.globalAlpha = 1
    shape(c, P.trimLo, () => c.rect(0, 384, W, 6))
  }
}
