import { clamp, lerp } from '../show/clock'
import { mul, put, rgb, turnX, turnZ, type Finish, type Mat, type Mood, type Solid, type V3 } from '../show/solid3d'
import { between } from './painter'
import { MOVES } from './moves'

/** Pi in its cosy hood. Blender makes the pieces; every feeling is a row of numbers here, and springs carry Pi from one to the next. */
export interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }

export const LIGHT: Mood = { sun: [0.52, 0.47, 0.42], sky: [0.66, 0.64, 0.68], floor: [0.62, 0.52, 0.56], top: rgb('#cfeaff'), low: rgb('#fff0f4'), light: [-0.5, 1, 0.75] }
export const DARK: Mood = { sun: [0.5, 0.42, 0.42], sky: [0.54, 0.5, 0.58], floor: [0.48, 0.4, 0.46], top: rgb('#5a4470'), low: rgb('#a06f8c'), light: [-0.5, 1, 0.75] }
export const SWEETS = ['#ff9db5', '#ffd27a', '#a5e3b8', '#a9d8ff', '#cdb8ff'], WHITE = '#ffffff'
const INK = '#3b2857', LIP = '#7c3d62', FLAT: Finish = { shadow: false }, LIT: Finish = { shadow: false, glow: 0.35 }
export const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))

/** What each twin wears. */
const PI = { hood: 'hood', ear: 'ear', coat: 'coat', cape: 'cape', cuff: '#ffffff', head: '#ffffff', skin: '#ffc4da', lid: '#ffb9d3', puff: '#ffbdd6', sleeve: '#ffe3f0', iris: '#8a63d8', coatTint: '#ffeef6', capeTint: '#f0eaff', cord: '#ffffff', gold: '#ffffff', cheek: '#ff8fb0', foot: '#ffffff', star: '#ffffff' }
const IP: typeof PI = { hood: 'hood2', ear: 'ear2', coat: 'coat2', cape: 'cape2', cuff: '#ffb0a0', head: '#dfe0ff', skin: '#dfb4e6', lid: '#cfa0dc', puff: '#dcaee3', sleeve: '#a580d0', iris: '#ff9d3c', coatTint: '#ffffff', capeTint: '#ffffff', cord: '#ff9d92', gold: '#ff8f9a', cheek: '#f0709f', foot: '#b58ad8', star: '#ffd9a0' }
type Pair = readonly [number, number]
type Look = 'open' | 'glad' | 'shut' | 'star' | 'heart' | 'swirl' | 'pinch'
type Lips = 'smile' | 'grin' | 'laugh' | 'smirk' | 'blep' | 'wavy' | 'o' | 'pout'
/** One feeling. Pairs are Pi's right side, then its left. */
interface Act {
  eyes?: Look | readonly [Look, Look]
  /** How far the lids are down, 0 to 1, and how much they and the brows slant: up is cheeky or cross, down is sad. */ lid?: Pair; slant?: number
  /** Cheeks pushing up under the eyes. */ low?: number
  size?: Pair
  /** Brows: how high each one is. Left out, there are none. */ brow?: Pair
  mouth: Lips; wide?: number; /** Slides the mouth to one side. */ aside?: number
  look?: Pair; blush?: number
  /** Ears: 0 up and round, 1 flat down, below 0 straight up. */ ears?: Pair; /** The hood pulled down over the eyes. */ hood?: number
  tilt?: number; nod?: number; turn?: number; up?: number; hands: readonly [V3, V3]
}
const DOWN: readonly [V3, V3] = [[-0.42, -0.78, 0.16], [0.42, -0.78, 0.16]], HIPS: readonly [V3, V3] = [[-0.36, -0.66, 0.2], [0.36, -0.66, 0.2]]
export const ACTS = {
  wait: { mouth: 'smile', hands: DOWN },
  hello: { mouth: 'grin', wide: 0.13, brow: [0.02, 0.05], ears: [0, -0.3], tilt: -0.12, hands: [DOWN[0], [0.86, -0.18, 0.3]] },
  point: { mouth: 'laugh', wide: 0.095, look: [0.8, 0.05], brow: [0.02, 0.05], ears: [-0.2, 0.1], tilt: -0.06, hands: [[-0.36, -0.76, 0.2], [0.76, -0.42, 0.1]] },
  think: { mouth: 'o', wide: 0.028, aside: 0.06, look: [0.8, 0.9], lid: [0.16, 0], brow: [-0.01, 0.08], ears: [0.35, -0.1], tilt: -0.12, hands: [[-0.4, -0.76, 0.18], [0.2, -0.5, 0.56]] },
  cheeky: { mouth: 'smirk', wide: 0.14, aside: 0.04, look: [0.75, 0.1], lid: [0.46, 0.34], slant: 0.16, low: 0.12, brow: [-0.03, 0.12], ears: [0.5, -0.15], tilt: 0.13, turn: -0.28, blush: 1.15, hands: HIPS },
  plot: { mouth: 'grin', wide: 0.15, lid: [0.4, 0.4], slant: 0.25, low: 0.2, brow: [-0.05, -0.05], ears: [0.3, 0.3], nod: 0.14, up: -0.06, hands: [[-0.09, -0.56, 0.56], [0.09, -0.52, 0.56]] },
  giggle: { eyes: 'glad', mouth: 'laugh', wide: 0.09, ears: [0.15, 0.15], nod: 0.1, tilt: 0.1, blush: 1.4, hands: [[-0.14, -0.72, 0.36], [0.13, -0.36, 0.64]] },
  tease: { eyes: ['open', 'glad'], mouth: 'blep', wide: 0.17, size: [1.08, 1], look: [0, 0.1], brow: [0.09, 0.02], ears: [-0.35, -0.35], tilt: 0.16, hands: [[-0.8, 0.02, 0.24], [0.8, 0.02, 0.24]] },
  happy: { eyes: 'glad', mouth: 'grin', wide: 0.16, ears: [-0.3, -0.3], blush: 1.3, hands: [[-0.74, -0.3, 0.24], [0.74, -0.3, 0.24]] },
  party: { eyes: 'glad', mouth: 'grin', wide: 0.19, ears: [-0.4, -0.4], blush: 1.4, hands: [[-0.84, -0.12, 0.2], [0.84, -0.12, 0.2]] },
  star: { eyes: 'star', mouth: 'laugh', wide: 0.14, brow: [0.12, 0.12], ears: [-0.5, -0.5], up: 0.08, blush: 1.5, hands: [[-0.42, -0.36, 0.54], [0.42, -0.36, 0.54]] },
  love: { eyes: 'heart', mouth: 'smile', wide: 0.09, ears: [0.2, 0.2], tilt: 0.12, blush: 1.7, hands: [[-0.1, -0.6, 0.46], [0.1, -0.6, 0.46]] },
  aha: { mouth: 'grin', wide: 0.15, size: [1.16, 1.16], look: [0, 0.6], brow: [0.12, 0.12], ears: [-0.6, -0.6], up: 0.12, hands: [HIPS[0], [0.72, 0.12, 0.34]] },
  proud: { eyes: 'glad', mouth: 'smirk', wide: 0.11, nod: -0.2, ears: [-0.2, -0.2], up: 0.04, hands: HIPS },
  shock: { mouth: 'o', wide: 0.085, size: [1.24, 1.24], brow: [0.16, 0.16], slant: -0.1, ears: [-0.8, -0.8], up: 0.14, blush: 0.6, hands: [[-0.7, -0.34, 0.34], [0.7, -0.34, 0.34]] },
  oops: { mouth: 'wavy', wide: 0.12, look: [-0.7, -0.2], brow: [0.05, 0.05], slant: -0.42, ears: [0.75, 0.75], up: -0.05, hands: [[-0.3, -0.5, 0.5], [0.3, -0.5, 0.5]] },
  sulk: { mouth: 'pout', wide: 0.06, aside: -0.05, look: [-0.8, 0], lid: [0.36, 0.36], slant: 0.3, brow: [-0.05, -0.05], ears: [0.8, 0.8], turn: 0.62, nod: 0.05, blush: 2.1, hands: [[0.15, -0.64, 0.36], [-0.15, -0.69, 0.38]] },
  /** Fed up with somebody: hands on hips, one brow up, tapping a foot. The eyes are free, to stare at whoever it is. */
  cross: { mouth: 'pout', wide: 0.07, aside: 0.03, lid: [0.3, 0.42], slant: 0.32, brow: [0.05, -0.06], ears: [0.75, 0.6], nod: 0.04, blush: 1.7, hands: HIPS },
  sad: { mouth: 'pout', wide: 0.06, look: [0, -0.5], lid: [0.24, 0.24], slant: -0.45, brow: [0.04, 0.04], ears: [1, 1], nod: 0.14, up: -0.08, blush: 0.7, hands: [[-0.14, -0.74, 0.34], [0.14, -0.74, 0.34]] },
  dizzy: { eyes: 'swirl', mouth: 'wavy', wide: 0.11, ears: [0.9, 0.1], hands: [[-0.55, -0.62, 0.2], [0.55, -0.62, 0.2]] },
  shy: { mouth: 'smile', wide: 0.06, look: [0.4, -0.4], hood: 1, brow: [0.02, 0.02], slant: -0.25, ears: [0.7, 0.7], nod: 0.08, tilt: 0.08, blush: 2, hands: [[-0.5, -0.02, 0.62], [0.5, -0.02, 0.62]] },
  /** Both hands flat on something heavy, and a good shove. */
  push: { mouth: 'wavy', wide: 0.09, lid: [0.12, 0.12], low: 0.2, brow: [-0.03, -0.03], slant: 0.12, ears: [0.5, 0.5], nod: 0.12, blush: 1.8, hands: [[-0.25, -0.46, 0.56], [0.25, -0.46, 0.56]] },
  /** Busy with something in its lap, and pleased with it. */
  knit: { mouth: 'blep', wide: 0.07, look: [0, -0.9], lid: [0.3, 0.3], low: 0.1, ears: [0.25, 0.1], nod: 0.16, blush: 1.2, hands: [[-0.2, -0.56, 0.5], [0.2, -0.56, 0.5]] },
  /** Winning, and letting everybody know. */
  gloat: { eyes: 'glad', mouth: 'grin', wide: 0.2, nod: -0.16, ears: [-0.35, -0.35], up: 0.05, brow: [0.04, 0.04], hands: HIPS },
  /** A very small tantrum. */
  fume: { eyes: 'pinch', mouth: 'wavy', wide: 0.15, slant: 0.35, brow: [-0.03, -0.03], ears: [0.9, 0.9], blush: 2.2, hands: [[-0.5, -0.42, 0.34], [0.5, -0.42, 0.34]] },
  sleep: { eyes: 'shut', mouth: 'o', wide: 0.03, ears: [0.75, 0.6], tilt: 0.14, nod: 0.16, up: -0.05, hands: [[-0.14, -0.72, 0.36], [0.14, -0.72, 0.36]] },
} as const satisfies Record<string, Act>
export type Feel = keyof typeof ACTS
/** The naughty twin's own way of doing the quiet ones. */
const SLY: Partial<Record<Feel, Act>> = {
  wait: { mouth: 'smirk', wide: 0.12, aside: 0.03, lid: [0.3, 0.3], slant: 0.2, brow: [-0.02, 0.07], tilt: 0.05, hands: HIPS },
  hello: { mouth: 'grin', wide: 0.16, lid: [0.26, 0.26], slant: 0.22, brow: [-0.02, 0.08], tilt: 0.1, ears: [0.2, -0.2], hands: ACTS.hello.hands },
  think: { mouth: 'pout', wide: 0.055, aside: 0.05, look: [0, -0.8], lid: [0.34, 0.08], slant: 0.14, brow: [-0.03, 0.1], ears: [0.35, -0.1], tilt: -0.1, hands: ACTS.think.hands },
}

const R: V3 = [0.657, 0.601, 0.589], GAP = 0.235, EY = -0.07, RIGHT: Pair = [1, 1], NONE: Pair = [0, 0]
/** What the springs carry, in order. */
const goal = (a: Act, look: Pair) => [...(a.lid ?? NONE), a.slant ?? 0, a.low ?? 0, ...(a.size ?? RIGHT), ...(a.brow ?? NONE), a.brow ? 1 : 0, ...(a.look ?? look), a.blush ?? 1, ...(a.ears ?? NONE), a.hood ?? 0, a.tilt ?? 0, a.nod ?? 0, a.turn ?? 0, a.up ?? 0, ...a.hands[0], ...a.hands[1]]

/** How far a hand gets from its shoulder. */
export const ARM = 0.6
export class PiBody {
  feel: Feel = 'wait'; since = 9; t = 0; calm = false
  /** Where Pi looks, from -1 to 1 across and up, when its feeling leaves its eyes free. */
  look: Pair = [0, 0]
  /** Which way it faces and how much it leans into its flight. */
  yaw = 0; lean = 0
  /** The naughty twin instead. */
  sly = false
  /** The golden pi shines when Pi has something to tell you. */
  bright = 0
  /** How much bigger its left eye looks (through a magnifying glass). */
  lens = 0
  /** Lifts the golden pi out of the way of a hat. */
  hat = 0
  /** Saying something: the mouth moves and the head nods along. */
  talking = false
  /** Wearing the winner's crown. It drops in from above and stays on through everything. */
  crown = false; private worn = 0
  /** Dressed for the building site: a hard hat, and a saw in its hand. The crown takes the hat's place. */
  tools = false
  /** The saw: 0 resting on its shoulder, 1 held out to cut. */
  aim = 0; private out = 0
  /** Seconds of sawing left, and since its hat last hopped. */
  sawing = 0; hop = 9
  /** Somebody has pinched its golden pi. */
  bare = false
  private n = goal(ACTS.wait, NONE); private v = this.n.map(() => 0)
  /** Where Pi's own spot is, and how much room it has for its antics round it, 0 to 1. */
  home: readonly [number, number, number] = [0, 0, 0]; room = 0.35
  /** Someone else is walking it about: it keeps its jumps and tumbles but not its paths and turns. */
  led = false
  /** A hand on something: which side's (1 is its left, on the right as you look at it), where, seen from the middle of its head, and how firmly, 0 to 1. The arm goes as far as an arm goes and no further, so walk it there first. */
  grab: { side: 1 | -1; at: V3; k: number } | null = null
  /** There's a floor to kick dust from, this far under the middle of its head. */
  floor = false
  private gold = 0; private zoom = 0; private walk = 0; private dust = 9; private dustAt: V3 = [0, 0, 0]
  /** Now: across, up, out, round, over, to the side, stretch, kick. Then how fast each changes. */
  private m = [0, 0, 0, 0, 0, 0, 0, 0]; private mv = [0, 0, 0, 0, 0, 0, 0, 0]
  /** Loose things that swing after the body: cape, cords both ways, and the golden pi. */
  private loose = [0, 0, 0, 0, 0]; private lv = [0, 0, 0, 0, 0]
  /** Where its body is just now, for a camera or another actor. */
  get at(): V3 { return [this.m[0], this.m[1], this.m[2]] }
  private get act(): Act { return (this.sly && SLY[this.feel]) || ACTS[this.feel] }
  set(f: Feel) { this.feel = f; this.since = 0 }
  update(dt: number) {
    this.t += dt; this.since += dt
    const to = goal(this.act, this.look), h = Math.min(dt, 1 / 30)
    // Left to itself Pi glances about and twitches an ear.
    if (this.feel === 'wait' && !this.calm) { const a = this.t % 7; if (a > 4.4 && a < 5.6 && !this.look[0]) to[9] = a < 5 ? -0.9 : 0.9; if (a > 2 && a < 2.12) to[12] = 0.7; if (a > 6 && a < 6.12) to[13] = 0.7 }
    if (this.feel === 'plot' && !this.calm) to[9] = Math.sin(this.t * 2.6) > 0 ? 0.85 : -0.85
    // Ears blow back on the way up and stand up on the way down.
    if (!this.calm) { const e = clamp(this.mv[1] * 0.2, -0.45, 0.6); to[12] += e; to[13] += e }
    for (let i = 0; i < to.length; i++) { if (this.calm) { this.n[i] = to[i]; continue } const k = i >= 19 ? 150 : 230, c = i === 9 || i === 10 ? 26 : i >= 12 && i <= 13 ? 11 : 17; this.v[i] += ((to[i] - this.n[i]) * k - this.v[i] * c) * h; this.n[i] += this.v[i] * h }
    if (this.grab) { const { side, at, k } = this.grab, o = side > 0 ? 22 : 19, root = [side * 0.19, -0.6, 0.04], d = at.map((a, i) => a - root[i]), fit = Math.min(1, ARM / (Math.hypot(...d) || 1)); for (const i of [0, 1, 2]) this.n[o + i] = lerp(this.n[o + i], root[i] + d[i] * fit, k) }
    this.travel(dt, h); if (this.tools) this.tooled(dt)
    this.worn = this.crown ? (this.calm ? 1 : Math.min(1, this.worn + dt / 0.55)) : 0; this.gold = near(this.gold, this.feel === 'aha' ? 1.6 : this.bright, 7, dt); this.zoom = near(this.zoom, this.lens, 9, dt)
  }
  private tooled(dt: number) { this.out = this.calm ? this.aim : near(this.out, this.sawing > 0 ? 1 : this.aim, 12, dt); this.sawing = Math.max(0, this.sawing - dt); this.hop += dt }
  private travel(dt: number, h: number) {
    const { calm, m, mv, home, led } = this, a = calm ? {} : MOVES[this.feel](this.since), room = led ? 0 : this.room
    const to = [home[0] + (a.x ?? 0) * room, home[1] + (a.y ?? 0) * (0.45 + 0.55 * this.room), home[2] + (a.z ?? 0) * room, this.yaw + (led ? 0 : a.yaw ?? 0), a.pitch ?? 0, (a.roll ?? 0) - this.lean, a.sq ?? 0, a.kick ?? 0]
    const fast = [15, 42, 15, led ? 11 : 20, 24, 20, 30, 20], was = [...m]
    for (let i = 0; i < 8; i++) {
      // Turns take the short way round, so a dance that starts again doesn't unwind.
      let d = to[i] - m[i]; if (i >= 3 && i <= 5) d = Math.atan2(Math.sin(d), Math.cos(d))
      m[i] += d * (calm ? 1 : 1 - Math.exp(-fast[i] * dt)); mv[i] = lerp(mv[i], dt ? (m[i] - was[i]) / dt : 0, 0.5)
    }
    const [vx, vy, vz] = mv, speed = Math.hypot(vx, vz), c = Math.cos(m[3]), s = Math.sin(m[3]), ahead = vx * s + vz * c, aside = vx * c - vz * s
    this.walk += speed * 8.5 * dt
    // A landing: dust, and the squash that says how heavy Pi is.
    this.dust += dt; const low = this.home[1] + 0.05
    if (!calm && was[1] > low && m[1] <= low && vy < -1.2) { this.dust = 0; this.dustAt = [m[0], 0, m[2]]; this.lv[4] += vy * 1.15 }
    if (calm) { this.loose.fill(0); return }
    const pull = [clamp(ahead * 0.32 - vy * 0.26 + Math.abs(this.lean) * 0.5, -0.25, 1.15), clamp(-aside * 0.35, -0.8, 0.8), clamp(ahead * 0.3 - vy * 0.2, -0.7, 0.7), 0, 0], K = [70, 60, 60, 60, 260], C = [9, 5, 5, 8, 15]
    for (let i = 0; i < 5; i++) { this.lv[i] += ((pull[i] - this.loose[i]) * K[i] - this.lv[i] * C[i]) * h; this.loose[i] += this.lv[i] * h }
  }
  /** Draws Pi with the middle of its head at the middle of `p` when it stands on its spot. */
  draw(P: Pen, p: Mat) {
    const { feel, calm, since: s, n, m, loose } = this, T = calm ? 0 : this.t, go = (a: number) => (calm ? 0 : a), sin = Math.sin, D = this.sly ? IP : PI
    const earR = n[12], earL = n[13], pull = n[14], giggle = feel === 'giggle' || feel === 'gloat' ? go(sin(T * 22) * 0.02) : feel === 'plot' ? go(Math.abs(sin(T * 9)) * 0.025) : 0, speed = calm ? 0 : Math.hypot(this.mv[0], this.mv[2]), air = clamp((m[1] - this.home[1]) * 5, 0, 1), down = clamp(Math.abs(Math.sin(m[4])) + Math.abs(Math.sin(m[5])), 0, 1)
    const shake = calm ? 0 : feel === 'fume' || feel === 'star' ? sin(T * 36) * 0.01 : 0, pop = calm ? 0 : Math.exp(-s * 8) * sin(s * 26) * 0.08
    // Stretches with speed, squashes on landing.
    const sq = clamp(sin(T * (feel === 'sleep' ? 1.5 : 2.4)) * 0.012 + pop + m[6] + loose[4] * 0.42 + Math.min(0.14, Math.abs(this.mv[1]) * 0.035) + giggle, -0.32, 0.3), roll = n[15] + sin(T * 1.2) * 0.02, bob = sin(T * 1.9) * 0.035 * (1 - down) * (1 - clamp(speed, 0, 1))
    // Turns about its tummy, so a flip is a flip.
    const O = put(p, m[0] + shake, m[1] + bob + n[18] * (1 - down) + giggle, m[2]), C = put(put(O, 0, -0.42, 0, m[4], m[3] + n[17], m[5] + roll), 0, 0, 0, 0, 0, 0, 1 - sq * 0.55, 1 + sq, 1 - sq * 0.55), G = put(C, 0, 0.42, 0)
    const kick = sin(T * 1.9 - 0.8), H = put(G, 0, 0, 0, n[16] + (this.talking ? go(sin(T * 8.5) * 0.045) : 0) - loose[0] * 0.12 - n[10] * 0.07 - (feel === 'fume' ? m[7] * 1.2 : 0), n[9] * 0.13, loose[1] * 0.12)
    P.draw('head', H, D.head)
    const hood = put(H, 0, pull * 0.03, 0, pull * 0.3 - (feel === 'shock' ? 0.1 : 0))
    P.draw(D.hood, hood)
    for (const k of [-1, 1]) { const e = k < 0 ? earR : earL, wag = feel === 'tease' ? go(sin(T * 16 + k) * 0.18) : feel === 'party' || feel === 'star' ? go(sin(T * 14 + k) * 0.1) : 0; P.draw(D.ear, put(hood, k * (0.36 + Math.max(0, e) * 0.12), 0.45 - Math.max(0, e) * 0.13, -0.12, Math.max(0, e) * 0.25 - loose[2] * 0.5, k * 0.15, -k * (0.55 + e * (e > 0 ? 1.35 : 0.45)) + wag + loose[1] * 0.5, (this.sly ? k : 1) * (1 - Math.max(0, -e) * 0.12), 1 + Math.max(0, -e) * 0.45, 1)) }
    if (this.worn) {
      // Sits a little to one side, as a rascal would wear it, and bounces once as it lands.
      const w = this.worn, fall = w < 0.6 ? 1 - (w / 0.6) ** 2 : Math.sin(((w - 0.6) / 0.4) * Math.PI) * 0.12, K = put(hood, 0.03, 0.6 + fall * 1.3, -0.1, 0.06 - loose[2] * 0.15, 0.3, -0.13 + loose[1] * 0.2, 0.74)
      P.draw('crown', K, WHITE, { shine: 2 })
      if (!calm) for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.4, q = Math.max(0, sin(T * 2.3 + i * 2.1)) ** 5; if (q > 0.02) P.draw('glint', put(K, sin(a) * 0.5, i % 3 ? 0.58 : 0.12, Math.abs(Math.cos(a)) * 0.45 + 0.1, 0, 0, T * 0.5, 0.34 * q), '#fffdf0', { glow: 1, shadow: false }) }
    }
    if (this.tools && !this.worn) P.draw('hardhat', put(hood, 0, 0.53 + (this.hop < 0.45 && !calm ? sin((this.hop / 0.45) * Math.PI) * 0.45 : 0), -0.02, -0.1 - loose[2] * 0.1, 0, loose[1] * 0.15), WHITE)
    for (const k of [-1, 1]) P.draw('cord', put(H, k * 0.27, -0.53, 0.33, sin(T * 1.9) * 0.05 + loose[2], 0, loose[1] + k * 0.05, k, 1, 1), D.cord)
    const B = put(G, 0, -0.6, 0, kick * 0.03 - n[16] * 0.4, sin(this.walk) * 0.12 * Math.min(1, speed), loose[1] * 0.25, 1 + sq * 0.3, 1, 1 + sq * 0.3); P.draw(D.coat, B, D.coatTint)
    // The cape: lifted by speed, with a ripple that never quite stops.
    const lift = loose[0] + 0.1 + sin(T * 2.3) * 0.03 + Math.abs(loose[0]) * sin(T * 13) * 0.07; P.draw(D.cape, put(B, 0, 0, 0, lift, 0, loose[1] * 0.5, 1 + Math.abs(lift) * 0.12, 1 + Math.abs(loose[0]) * 0.12, 1), D.capeTint)
    for (const k of [-1, 1]) {
      const w = this.walk + (k > 0 ? Math.PI : 0), stepping = Math.min(1, speed * 1.6) * (1 - air), kicks = m[7] * sin(T * 17 + (k > 0 ? Math.PI : 0)), up = Math.max(0, sin(w)) * 0.13 * stepping + air * 0.09, out = Math.cos(w) * 0.15 * stepping + kicks * 0.13 + m[7] * 0.08, tap = (feel === 'sulk' || feel === 'cross') && k > 0 ? go(Math.max(0, sin(T * 9))) * 0.4 : 0
      P.draw('foot', put(G, k * (0.13 + air * 0.03), -1.03 + up + Math.max(0, kicks) * 0.06, 0.05 + out, 0.12 - Math.cos(w) * 0.5 * stepping + air * 0.55 - m[7] * 0.7 - tap + kicks * 0.3, k * 0.14, 0, 0.66), D.foot)
    }
    // The golden pi keeps its feet even when Pi doesn't, and lags a little behind.
    const g = this.gold, high = R[1] + 0.36 - 0.42 * (1 - Math.cos(m[4]) * Math.cos(m[5])), over = Math.sin(m[4]) * 0.42, trail = calm ? 0 : 0.07
    if (!this.bare) P.draw('goldPi', put(O, clamp(-this.mv[0] * trail, -0.3, 0.3) - Math.sin(m[5]) * 0.42 * Math.cos(m[3]) + over * Math.sin(m[3]), high + Math.max(this.hat, this.worn, this.tools ? 0.75 : 0) * 0.36 + sin(T * 1.9 - 0.7) * 0.03 - clamp(this.mv[1] * trail * 0.6, -0.12, 0.2) + (feel === 'aha' ? 0.06 : 0), clamp(-this.mv[2] * trail, -0.3, 0.3) + over * Math.cos(m[3]) + Math.sin(m[5]) * 0.42 * Math.sin(m[3]), 0, m[3] * 0.5 + sin(T * 1.1) * 0.35 + (feel === 'aha' ? go(Math.min(1, s / 0.9) * Math.PI * 4) : 0), (this.sly ? Math.PI : 0) + sin(T * 1.4) * 0.06 + (feel === 'sad' ? 0.3 : feel === 'dizzy' ? go(sin(T * 5) * 0.4) : 0), 0.92 + g * 0.25), feel === 'sad' ? '#e9dcc4' : D.gold, { shadow: false, glow: 0.12 + Math.min(1, g) * 0.5 })
    ;[-1, 1].forEach((k, i) => {
      const o = 19 + i * 3, d: V3 = [n[o], n[o + 1], n[o + 2]], swing = Math.cos(this.walk + (k > 0 ? 0 : Math.PI)) * 0.13 * Math.min(1, speed) * (1 - air), fly = clamp(-this.mv[1] * 0.07, -0.12, 0.26), w: V3 = feel === 'hello' && i ? [go(sin(T * 11) * 0.12), 0, 0] : feel === 'party' ? [0, go(k * sin(T * 7)) * 0.2, 0] : feel === 'fume' ? [0, go(sin(T * 24 + i * Math.PI) * 0.12), 0] : feel === 'plot' ? [go(sin(T * 10) * 0.045 * k), go(sin(T * 10) * 0.03 * k), 0] : feel === 'tease' ? [0, go(sin(T * 16 + i * 2) * 0.06), go(Math.cos(T * 16) * 0.05)] : feel === 'aha' && i ? [0, go(Math.max(0, sin(T * 7)) * 0.05), 0] : feel === 'point' && i ? [go(Math.max(0, sin(T * 5)) * 0.06), 0, 0] : [0, sin(T * 1.9 - 0.5) * 0.02, 0]
      const q = this.tools && i ? this.out : 0, push = this.sawing > 0 && !calm ? sin(this.sawing * 28) * 0.12 : 0
      const to: V3 = [lerp(d[0] + w[0] + k * Math.abs(fly) * 0.5, 0.58 + push, q), lerp(d[1] + w[1] + fly, -0.42, q), lerp(d[2] + w[2] + swing, 0.42, q)], from: V3 = [k * 0.19, -0.6, 0.04]
      // Two bones and an elbow that points down and out.
      const reach = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), bend = Math.sqrt(Math.max(0, 0.32 ** 2 - (reach / 2) ** 2)) * 0.75, elbow: V3 = [(from[0] + to[0]) / 2 + k * bend * 0.75, (from[1] + to[1]) / 2 - bend * 0.65, (from[2] + to[2]) / 2 - bend * 0.15]
      P.draw('arm', between(G, from, elbow, 0.5), D.sleeve); P.draw('arm', between(G, elbow, to, 0.5), D.sleeve); P.draw('orb', put(G, ...elbow, 0, 0, 0, 0.0625), D.sleeve, { shine: 0.1 })
      const near8: V3 = [lerp(elbow[0], to[0], 0.58), lerp(elbow[1], to[1], 0.58), lerp(elbow[2], to[2], 0.58)], past: V3 = [near8[0] + (to[0] - elbow[0]) / (Math.hypot(to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]) || 1), near8[1] + (to[1] - elbow[1]) / (Math.hypot(to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]) || 1), near8[2] + (to[2] - elbow[2]) / (Math.hypot(to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]) || 1)]
      P.draw('cuff', between(G, near8, past, 0.5), D.cuff); const mitt = between(G, to, [to[0] + past[0] - near8[0], to[1] + past[1] - near8[1], to[2] + past[2] - near8[2]], 0.66); P.draw('palm', put(mitt, 0, 0, 0, 0, 0, 0, k, 0.66, 1), D.skin)
      if (this.tools && i) P.draw('saw', put(G, to[0], to[1], to[2] + 0.1, 0, 0, lerp(1.05, 0.12, q), 0.8), WHITE)
    })
    this.face(P, H, T); this.extras(P, O, G, H, T)
    if (this.floor && this.dust < 0.5) for (let i = 0; i < 9; i++) { const a = i * 0.7, k = this.dust / 0.5; P.draw('egg', put(p, this.dustAt[0] + Math.cos(a) * (0.25 + k * 0.55), -1.1 + k * 0.12, this.dustAt[2] + Math.sin(a) * (0.2 + k * 0.5), 0, 0, 0, 0.11 * (1 - k) * (1 + (i % 3) * 0.3)), '#fff6ff', { shadow: false, glow: 0.3 }) }
  }
  /** A place on the front of the head, facing straight out of it. */
  private on(p: Mat, x: number, y: number): Mat {
    const [a, b, c] = R, z = c * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)), n = [x / a ** 2, y / b ** 2, z / c ** 2], l = Math.hypot(...n)
    return put(p, x, y, z, -Math.asin(n[1] / l), Math.atan2(n[0], n[2]))
  }
  private face(P: Pen, H: Mat, T: number) {
    const { feel, n, since: s, calm } = this, act = this.act, D = this.sly ? IP : PI, [lidR, lidL, slant, low, sizeR, sizeL, browR, browL, browOn, lx, ly, blush] = n, spark: Finish = { glow: 1, shadow: false }
    const blink = !calm && T % 3.7 < 0.11, pop = calm ? 1 : 1 + Math.exp(-s * 9) * Math.sin(s * 24 + 1) * 0.3
    for (const k of [-1, 1]) {
      const i = k < 0 ? 0 : 1, big = 1 + (k > 0 ? this.zoom * 0.75 : 0), r = 0.13 * (i ? sizeL : sizeR) * big, e = put(this.on(H, k * GAP, EY), 0, 0, this.zoom * (k > 0 ? 0.05 : 0)), of = act.eyes, own = Array.isArray(of) ? (of as readonly Look[])[i] : (of as Look | undefined) ?? 'open'
      const eye: Look = feel === 'oops' && s < 0.6 && !calm ? 'pinch' : feel === 'hello' && k > 0 && T % 2.6 > 1.9 ? 'glad' : own === 'open' && blink ? 'shut' : own
      if (eye === 'pinch') for (const d of [-1, 1]) P.draw('arm', between(e, [k * 0.085, d * 0.07, 0.015], [-k * 0.065, 0, 0.03], 0.17), INK, FLAT)
      else if (eye === 'shut' || eye === 'glad') P.draw('shut', put(e, 0, eye === 'glad' ? 0.01 : -0.02, 0.02, 0, 0, eye === 'glad' ? Math.PI : 0, 0.125, 0.14, 0.12), INK, FLAT)
      else if (eye === 'star' || eye === 'heart') { const b = 1 + (calm ? 0 : Math.sin(T * 9) * 0.08); P.draw(eye, put(e, 0, 0, 0.03, 0, 0, eye === 'star' ? T * 0.8 : 0, (eye === 'star' ? 0.165 : 0.135) * b * pop), WHITE, { shadow: false, glow: 0.3 }) }
      else if (eye === 'swirl') P.draw('swirl', put(e, 0, 0, 0.02, 0, 0, -T * 5 * k, 0.14), WHITE, FLAT)
      else this.eye(P, put(e, 0, 0, -0.02, 0, 0, 0, 1, 1, 0.62), k, r, lx, ly, spark, i ? lidL : lidR, slant, low)
      // Blush fades out at its edge: three thin layers, each smaller than the last.
      { const q = this.on(H, k * (GAP + 0.15), EY - 0.2), b = Math.sqrt(blush), puff = feel === 'sulk' ? 0.031 : 0, w = puff ? 0.62 : 1; if (puff) P.draw('orb', put(q, 0, 0, -0.01, 0, 0, 0, 0.13, 0.11, 0.045), D.puff, { shine: 0.12, shadow: false }); P.draw('blush', put(q, 0, 0, puff + 0.007, 0, 0, 0, 0.135 * b * w, 0.092 * b * w, 0.014 * w), D.cheek, { shine: -1, glow: 0.7, shadow: false, alpha: Math.min(1, 0.65 + blush * 0.2) }) }
      if (browOn > 0.05) P.draw('shut', put(this.on(H, k * GAP * 0.98, EY + 0.225 + (i ? browL : browR) - Math.max(0, slant) * 0.03), 0, 0, 0.02, 0, 0, Math.PI + k * slant * 1.05, 0.085 * browOn, 0.075 * browOn, 0.1), INK, FLAT)
    }
    const m = put(this.on(H, act.aside ?? 0, EY - 0.2), 0, 0, 0), w = (act.wide ?? 0.075) * pop, talk = calm ? 1 : 1 + Math.sin(T * 13) * (this.talking ? 0.3 : feel === 'point' && s < 1.6 ? 0.25 : feel === 'giggle' || feel === 'gloat' ? 0.14 : 0)
    if (this.talking && !calm && act.mouth !== 'grin' && act.mouth !== 'laugh' && Math.sin(T * 19) + Math.sin(T * 12.3) > -0.2) { P.draw('egg', put(m, 0, 0, 0, 0, 0, 0, 0.055, 0.04 + 0.022 * Math.abs(Math.sin(T * 15)), 0.018), '#8f3a5c', FLAT); return }
    if (act.mouth === 'smile') P.draw('smile', put(m, 0, w * 0.65, 0.005, 0, 0, 0, w, w * 0.85, w), LIP, FLAT)
    else if (act.mouth === 'pout') P.draw('smile', put(m, 0, -0.035, 0.01, 0, 0, Math.PI, w, w * 0.9, w), LIP, FLAT)
    else if (act.mouth === 'o') { const b = feel === 'sleep' ? 1 + Math.sin(T * 1.5) * 0.3 : 1; P.draw('egg', put(m, 0, 0, 0, 0, 0, 0, w * b, w * 1.2 * b, 0.018), feel === 'shock' ? '#8f3a5c' : LIP, FLAT) }
    else P.draw(act.mouth, put(m, 0, act.mouth === 'laugh' ? 0.035 : act.mouth === 'grin' ? 0.02 : 0, 0.005, 0, 0, 0, w, w * talk, Math.min(w, 0.1)), WHITE, FLAT)
  }
  /** An open eye with lids that close over it at a slant. */
  private eye(P: Pen, e: Mat, k: number, r: number, lx: number, ly: number, spark: Finish, lid: number, slant: number, low: number) {
    const { iris: IRIS, lid: LID } = this.sly ? IP : PI, h = r * 1.24, wide = r * 1.12, g = e
    P.draw('orb', put(e, 0, 0, 0, 0, 0, 0, wide, h, r * 0.4), WHITE, { shadow: false, shine: 0.2 })
    // A big pupil with two lights in it: small pupils in white eyes are what makes a face stare.
    const q = put(e, clamp(lx, -1, 1) * r * 0.34 - k * r * 0.06, clamp(ly, -1, 1) * r * 0.3 - r * 0.04, r * 0.2), a = r * 0.78
    P.draw('orb', put(q, 0, 0, 0, 0, 0, 0, a, a * 1.12, r * 0.28), INK, FLAT); P.draw('egg', put(q, 0, -a * 0.46, r * 0.12, 0, 0, 0, a * 0.7, a * 0.56, r * 0.17), IRIS, { glow: 0.5, shadow: false })
    P.draw('bead', put(q, -a * 0.3, a * 0.44, r * 0.22, 0, 0, 0, a * 0.36, a * 0.38, r * 0.1), WHITE, spark); P.draw('bead', put(q, a * 0.34, -a * 0.34, r * 0.24, 0, 0, 0, a * 0.17, a * 0.17, r * 0.08), WHITE, spark)
    const half = (by: V3, from: number, to: number, s: number, c: string) => P.draw('orb', put(g, 0, 0, 0, 0, 0, 0, wide * s, h * s, r * 0.62 * s), c, { shadow: false, shine: 0.1, slice: { by: [...by, 0], from, to, inside: rgb(c) } })
    if (lid < 0.1) P.draw('liner', put(e, 0, 0, r * 0.16, 0, 0, 0, wide * 0.95 * k, h * 0.95, r), INK, FLAT)
    if (lid > 0.03) {
      const tip = k * slant, c = 1 - lid * 1.7, wideAt = Math.sqrt(Math.max(0.02, 1 - c * c)); half([-Math.sin(tip), Math.cos(tip), 0], c, 3, 1.08, LID)
      // The lash line, a real roll along the edge of the lid.
      P.draw('lash', put(put(g, 0, 0, 0, 0, 0, 0, wide * 1.06, h * 1.06, r * 0.66), -Math.sin(tip) * c, Math.cos(tip) * c, 0, 0, 0, tip, wideAt, 1, wideAt), INK, FLAT)
    }
    if (low > 0.03) half([k * 0.1, -1, 0], 1 - low * 2, 3, 1.07, LID)
  }
  /** Things in the air round Pi. */
  private extras(P: Pen, p: Mat, G: Mat, H: Mat, T: number) {
    const { feel, calm, since: s } = this
    if (feel === 'think') for (const [i, x, y, r] of [[0, 0.76, 0.5, 0.045], [1, 0.88, 0.66, 0.07], [2, 1.02, 0.86, 0.11]]) P.draw('egg', put(G, x, y + Math.sin(T * 2.4 - i) * 0.025, 0.1, 0, 0, 0, r), WHITE, LIT)
    if (feel === 'oops' || feel === 'sad') { const d = calm ? 0.4 : (this.t * (feel === 'sad' ? 0.45 : 0.7)) % 1, tear = feel === 'sad', a = tear ? this.on(H, 0.27, EY - 0.16 - d * 0.18) : put(H, 0.5, 0.5 - d * 0.2, 0.46); P.draw('egg', put(a, 0, 0, tear ? 0.02 : 0, 0, 0, 0, 0.036, 0.055 * Math.sin(d * Math.PI) + 0.012, 0.03), '#8fd8ff', LIT) }
    if ((feel === 'happy' || feel === 'love') && !calm) for (const i of [0, 1, 2, 3]) { const d = feel === 'love' ? (T * 0.5 + i / 4) % 1 : s / 1.4 - i * 0.08, k = i % 2 ? 1 : -1; if (d > 0 && d < 1) P.draw('heart', put(p, k * (0.72 + d * 0.25 + i * 0.03), d * 0.95, 0.2, 0, 0, k * -0.2, (0.08 + (i % 3) * 0.03) * Math.sin(d * Math.PI)), WHITE, LIT) }
    if (feel === 'party' || feel === 'star' || feel === 'dizzy') for (let i = 0; i < 5; i++) { const a = T * (feel === 'dizzy' ? 3 : 1.3) + (i / 5) * 6.283, d = feel === 'dizzy'; P.draw('star', put(d ? H : p, Math.cos(a) * (d ? 0.62 : 1.08), d ? 0.72 : 0.1 + Math.sin(T * 3 + i * 2) * 0.15, Math.sin(a) * (d ? 0.5 : 0.95), 0, T * 2 + i, 0, d ? 0.06 : 0.085), WHITE, LIT) }
    if (feel === 'party' && !calm) for (let i = 0; i < 20; i++) { const k = (T * 0.4 + i * 0.137) % 1, a = put(p, Math.sin(i * 12.9) * 1.35 + Math.sin(T * 2 + i) * 0.08, 1.3 - k * 2.5, Math.cos(i * 7.3) * 0.7); P.draw('bead', mul(mul(a, turnX(T * 4 + i)), mul(turnZ(i), put(I4, 0, 0, 0, 0, 0, 0, 0.05, 0.03, 0.012))), SWEETS[i % 5], FLAT) }
    if (feel === 'shock' && s < 0.9) for (const k of [-1, 0, 1]) P.draw('arm', between(put(G, 0, 0.5, 0), [k * 0.42, 0.42 + (k ? 0 : 0.14), 0.2], [k * 0.56, 0.62 + (k ? 0 : 0.16), 0.2], 0.22), '#ffcf52', LIT)
    if (feel === 'sulk' || feel === 'fume' || (feel === 'cross' && s % 2.6 > 1.7)) { const d = calm ? 0.4 : (T * 0.8) % 1; for (const k of [-1, 1]) P.draw('egg', put(G, k * (0.72 + d * 0.22), 0.12 + d * 0.16, 0.1, 0, 0, 0, 0.075 * Math.sin(d * Math.PI)), WHITE, LIT) }
  }
}
const I4: Mat = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
