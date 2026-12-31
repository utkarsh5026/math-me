import { clamp, lerp } from '../../components/show/clock'
import { put, rgb, type Finish, type Mat, type Mood, type Solid, type V3 } from '../../components/show/solid3d'
import { between } from './paint'

/** Lab only: Pi the guide. Blender makes the shapes; this floats them, moves the hands and draws every feeling. */
export type Kind = 'round' | 'little' | 'hood'
export type Feel = 'wait' | 'think' | 'happy' | 'oops' | 'party' | 'sleep' | 'hello' | 'point'
export interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }

export const LIGHT: Mood = { sun: [0.52, 0.47, 0.42], sky: [0.66, 0.64, 0.68], floor: [0.62, 0.52, 0.56], top: rgb('#cfeaff'), low: rgb('#fff0f4'), light: [-0.5, 1, 0.75] }
export const DARK: Mood = { sun: [0.5, 0.42, 0.42], sky: [0.54, 0.5, 0.58], floor: [0.48, 0.4, 0.46], top: rgb('#5a4470'), low: rgb('#a06f8c'), light: [-0.5, 1, 0.75] }
export const SWEETS = ['#ff9db5', '#ffd27a', '#a5e3b8', '#a9d8ff', '#cdb8ff'], WHITE = '#ffffff'
const INK = '#3b2857', IRIS = '#8a63d8', LIP = '#8a4468', SKIN = '#ffc4da', FLAT: Finish = { shadow: false }
export const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))

interface Shape { r: V3; gap: number; y: number; eye: number; shoulder: V3; arm: number; hands: Record<Feel, readonly [V3, V3]> }
const R0: V3 = [0.74, 0.69, 0.68], R1: V3 = [0.657, 0.601, 0.589]
/** Where the two hands go for each feeling: its right one, then its left (across, up, out). */
const ROUND: Shape = { r: R0, gap: 0.27, y: -0.06, eye: 0.115, shoulder: [0.62, -0.2, 0.14], arm: 0.62, hands: {
  wait: [[-0.82, -0.34, 0.24], [0.82, -0.34, 0.24]], think: [[-0.8, -0.34, 0.26], [0.26, -0.44, 0.7]], happy: [[-0.9, 0.05, 0.25], [0.9, 0.05, 0.25]], oops: [[-0.4, -0.4, 0.68], [0.4, -0.4, 0.68]],
  party: [[-0.88, 0.45, 0.1], [0.88, 0.45, 0.1]], sleep: [[-0.62, -0.44, 0.42], [0.62, -0.44, 0.42]], hello: [[-0.82, -0.34, 0.24], [0.93, 0.36, 0.2]], point: [[-0.72, -0.4, 0.35], [1.08, 0.06, 0.02]] } }
const SMALL: Shape = { r: R1, gap: 0.245, y: -0.08, eye: 0.118, shoulder: [0.19, -0.6, 0.04], arm: 0.46, hands: {
  wait: [[-0.42, -0.78, 0.16], [0.42, -0.78, 0.16]], think: [[-0.4, -0.76, 0.18], [0.2, -0.5, 0.56]], happy: [[-0.52, -0.52, 0.22], [0.52, -0.52, 0.22]], oops: [[-0.3, -0.5, 0.5], [0.3, -0.5, 0.5]],
  party: [[-0.84, -0.12, 0.2], [0.84, -0.12, 0.2]], sleep: [[-0.14, -0.72, 0.36], [0.14, -0.72, 0.36]], hello: [[-0.42, -0.78, 0.16], [0.86, -0.18, 0.3]], point: [[-0.36, -0.76, 0.2], [0.76, -0.42, 0.1]] } }
const SHAPE: Record<Kind, Shape> = { round: ROUND, little: SMALL, hood: SMALL }

export class PiBody {
  feel: Feel = 'wait'; since = 9; t = 0; calm = false
  /** Where Pi looks, from -1 to 1 across and up. */
  look: readonly [number, number] = [0, 0]
  /** Which way it faces and how much it leans into its flight. */
  yaw = 0; lean = 0
  /** The golden pi shines when Pi has something to tell you. */
  bright = 0
  readonly kind: Kind
  private lx = 0; private ly = 0; private y = 0; private gold = 0; private hands: [V3, V3]
  constructor(kind: Kind) { this.kind = kind; this.hands = [...SHAPE[kind].hands.wait] }
  set(f: Feel) { this.feel = f; this.since = 0 }
  update(dt: number) {
    this.t += dt; this.since += dt
    const k = this.calm ? 40 : 11, to = SHAPE[this.kind].hands[this.feel], look = this.feel === 'think' ? [0.8, 0.9] : this.feel === 'point' ? [0.7, 0.05] : this.look
    this.hands = this.hands.map((h, i) => h.map((x, j) => near(x, to[i][j], k, dt)) as unknown as V3) as [V3, V3]
    this.lx = near(this.lx, clamp(look[0], -1, 1), 9, dt); this.ly = near(this.ly, clamp(look[1], -1, 1), 9, dt); this.y = near(this.y, this.yaw, 9, dt); this.gold = near(this.gold, this.bright, 7, dt)
  }
  /** Draws Pi floating with the middle of its head at the middle of `p`. */
  draw(P: Pen, p: Mat) {
    const { feel, calm, since: s, kind } = this, T = calm ? 0 : this.t, q = SHAPE[kind], round = kind === 'round', bounce = feel === 'party' ? Math.sin(T * 7) : 0
    const spin = feel === 'happy' && !calm && s < 0.6 ? (1 - (1 - s / 0.6) ** 2) * Math.PI * 2 : 0, hop = calm ? 0 : feel === 'happy' ? Math.sin(clamp(s / 0.6, 0, 1) * Math.PI) * 0.3 : bounce * 0.09
    const flinch = feel === 'oops' && !calm ? Math.exp(-s * 5) : 0, sq = Math.sin(T * (feel === 'sleep' ? 1.5 : 2.4)) * 0.012 - flinch * 0.08 + bounce * 0.02
    const tilt = feel === 'think' ? -0.12 : feel === 'party' ? Math.sin(T * 3.5) * 0.14 : feel === 'sleep' ? 0.14 : feel === 'hello' ? -0.1 : feel === 'point' ? -0.06 : Math.sin(T * 1.2) * 0.03
    const G = put(p, Math.sin(s * 45) * flinch * 0.05, Math.sin(T * 1.9) * 0.055 + hop - (feel === 'sleep' ? 0.05 : 0), 0, 0, this.y + spin, tilt - this.lean), kick = Math.sin(T * 1.9 - 0.8), H = put(G, 0, 0, 0, feel === 'sleep' ? 0.16 : 0, 0, 0, 1 - sq * 0.6, 1 + sq, 1 - sq * 0.6)
    if (round) {
      P.draw('roundPi', H); P.draw('tail', put(H, 0, -0.26, -0.68, 0, 0, Math.sin(T * 7) * (feel === 'happy' || feel === 'party' ? 0.4 : 0.05)))
      for (const k of [-1, 1]) P.draw('foot', put(G, k * 0.27, -0.69 + k * kick * 0.015, 0.1, 0.35 + kick * 0.12 * k, k * 0.2))
    } else {
      P.draw(kind === 'hood' ? 'hood' : 'head', H); if (kind === 'hood') P.draw('head', H)
      const B = put(G, 0, -0.6, 0, kick * 0.03); P.draw('coat', B, kind === 'hood' ? '#ffeef6' : WHITE); P.draw('cape', put(B, 0, 0, 0, 0.1 + kick * 0.06 + Math.abs(this.lean) * 0.5), kind === 'hood' ? '#f0eaff' : WHITE)
      P.draw('star', put(B, 0, -0.12, -0.44, -0.3, Math.PI, 0, 0.085))
      for (const k of [-1, 1]) P.draw('foot', put(G, k * 0.12, -1.02 + k * kick * 0.02, 0.05, 0.45 + kick * 0.15 * k, 0, 0, 0.62))
    }
    if (kind !== 'hood') P.draw('curl', put(H, 0, q.r[1] - 0.03, 0, 0, 0, Math.sin(T * 2.6) * 0.07 + (feel === 'sleep' ? 0.3 : 0) + bounce * 0.12, 1, feel === 'oops' ? 0.78 : 1, 1))
    const g = this.gold; P.draw('goldPi', put(G, 0, q.r[1] + (kind === 'hood' ? 0.32 : 0.5) + Math.sin(T * 1.9 - 0.7) * 0.03 - (feel === 'sleep' ? 0.05 : 0), 0, 0, Math.sin(T * 1.1) * 0.35 + (calm ? 0 : g * Math.sin(T * 5) * 0.3), Math.sin(T * 1.4) * 0.06, 0.92 + g * 0.3), WHITE, { shadow: false, glow: 0.12 + g * 0.5 })
    this.hands.forEach((h, i) => {
      const k = i ? 1 : -1, wave = feel === 'hello' && i ? Math.sin(T * 9) * 0.12 : feel === 'party' ? Math.sin(T * 13 + i) * 0.05 : feel === 'point' && i ? Math.max(0, Math.sin(T * 5)) * 0.05 : 0, to: V3 = [h[0] + wave, h[1] + Math.sin(T * 1.9 - 0.5) * 0.02, h[2]], [x, y, z] = q.shoulder
      P.draw('arm', between(G, [k * x, y, z], to, q.arm), kind === 'hood' ? '#ffe3f0' : round ? SKIN : '#fff4ea'); P.draw('paw', put(G, ...to, 0, 0, 0, round ? 0.76 : 0.56), round ? '#ffb4cf' : SKIN)
    })
    this.face(P, H, T, q)
    if (feel === 'think') for (const [i, x, y, r] of [[0, 0.68, 0.5, 0.045], [1, 0.82, 0.66, 0.07], [2, 1.0, 0.86, 0.11]]) P.draw('egg', put(G, x, y + Math.sin(T * 2.4 - i) * 0.025, 0.1, 0, 0, 0, r), WHITE, { shadow: false, glow: 0.35 })
    if (feel === 'oops') { const d = calm ? 0.4 : (this.t * 0.7) % 1; P.draw('egg', put(H, 0.46, 0.4 - d * 0.2, 0.42, 0, 0, 0.2, 0.036, 0.055 * Math.sin(d * Math.PI) + 0.012, 0.034), '#8fd8ff', { shadow: false, glow: 0.35 }) }
    if (feel === 'happy' && s < 1.4 && !calm) for (const k of [-1, 1]) { const d = s / 1.4; P.draw('heart', put(p, k * (0.75 + d * 0.2), 0.3 + d * 0.7, 0.2, 0, 0, k * -0.2, 0.13 * Math.sin(d * Math.PI)), WHITE, { shadow: false, glow: 0.35 }) }
    if (feel === 'party') for (let i = 0; i < 5; i++) { const a = T * 1.3 + (i / 5) * 6.283; P.draw('star', put(p, Math.cos(a) * 1.08, 0.1 + Math.sin(T * 3 + i * 2) * 0.15, Math.sin(a) * 0.95, 0, T * 2 + i, 0, 0.08), WHITE, { shadow: false, glow: 0.35 }) }
  }
  /** A place on the front of the head, facing straight out of it. */
  private on(p: Mat, [a, b, c]: V3, x: number, y: number): Mat {
    const z = c * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)), n = [x / a ** 2, y / b ** 2, z / c ** 2], l = Math.hypot(...n)
    return put(p, x, y, z, -Math.asin(n[1] / l), Math.atan2(n[0], n[2]))
  }
  private face(P: Pen, H: Mat, T: number, { r: R, gap, y, eye: r }: Shape) {
    const { feel } = this, blink = !this.calm && T % 3.6 < 0.12, glad = feel === 'happy' || feel === 'party' || (feel === 'hello' && T % 2.6 > 1.8), shut = feel === 'sleep' || blink, pinch = feel === 'oops' && this.since < 0.7
    for (const k of [-1, 1]) {
      const e = this.on(H, R, k * gap, y), spark: Finish = { glow: 1, shadow: false }
      if (pinch) for (const d of [-1, 1]) P.draw('arm', between(e, [k * 0.075, d * 0.065, 0.015], [-k * 0.06, 0, 0.03], 0.15), INK, FLAT)
      else if (shut || glad) P.draw('shut', put(e, 0, 0, 0.02, 0, 0, glad ? Math.PI : 0, r * 1.05), INK, FLAT)
      else {
        // Tall, dark and wet, with some violet light at the bottom.
        const g = put(e, this.lx * r * 0.28, this.ly * r * 0.22, 0)
        P.draw('egg', put(g, 0, 0, 0, 0, 0, 0, r, r * 1.38, r * 0.42), INK, FLAT); P.draw('egg', put(g, 0, -r * 0.55, r * 0.2, 0, 0, 0, r * 0.7, r * 0.6, r * 0.24), IRIS, { glow: 0.5, shadow: false })
        P.draw('bead', put(g, -r * 0.3, r * 0.55, r * 0.34, 0, 0, 0, r * 0.38, r * 0.42, r * 0.16), WHITE, spark); P.draw('bead', put(g, r * 0.34, -r * 0.5, r * 0.4, 0, 0, 0, r * 0.18, r * 0.18, r * 0.1), WHITE, spark)
      }
      P.draw('egg', put(this.on(H, R, k * (gap + 0.15), y - 0.2), 0, 0, 0, 0, 0, 0, 0.09, 0.055, 0.02), '#ff8fb0', { shine: 0, shadow: false })
      if ((feel === 'oops' && !pinch) || feel === 'think') P.draw('shut', put(this.on(H, R, k * gap, y + r * 1.4 + (feel === 'think' && k > 0 ? 0.11 : 0.07)), 0, 0, 0.012, 0, 0, Math.PI - (feel === 'oops' ? k * 0.4 : 0), 0.055), LIP, FLAT)
    }
    const m = this.on(H, R, 0, y - 0.18), w = 0.07
    if (feel === 'happy' || feel === 'party' || feel === 'hello' || feel === 'point') P.draw('laugh', put(m, 0, 0.035, 0, 0, 0, 0, feel === 'happy' || feel === 'party' ? 0.115 : 0.088), WHITE, FLAT)
    else if (feel === 'think') P.draw('egg', put(m, 0.05, 0.01, 0, 0, 0, 0, 0.026, 0.03, 0.015), LIP, FLAT)
    else if (feel === 'sleep') P.draw('egg', put(m, 0, 0.01, 0, 0, 0, 0, 0.03 + Math.sin(T * 1.5) * 0.008, 0.032 + Math.sin(T * 1.5) * 0.012, 0.015), LIP, FLAT)
    else if (feel === 'oops') P.draw('smile', put(m, 0, -0.03, 0.008, 0, 0, Math.PI, 0.045, 0.04, 0.05), LIP, FLAT)
    else P.draw('smile', put(m, 0, w * 0.65, 0.005, 0, 0, 0, w, w * 0.85, w), LIP, FLAT)
  }
}
