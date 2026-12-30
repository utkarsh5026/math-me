import { busyAt, STATIONS, type Station } from '../../lib/kitchen'
import { KitchenScene, type Options } from '../../components/kitchenScene'
import { clamp, lerp } from '../../components/show/clock'
import { copyTo, I, mix, mul, put, rgb, turnX, turnY, type Finish, type Mat, type Mood, type Painter, type Solid, type V3 } from '../../components/show/solid3d'
import { between, castPainter, trianglesIn } from './paint'

/**
 * Lab only: Kitchen's scene with its cast sculpted in Blender. It is the same
 * KitchenScene, with the same rules, clock, throwing, camera and endings. Only
 * the three methods that draw the cooks, the guests and the world are swapped,
 * and they move everything with the same numbers.
 */
const SX = [-1.95, 0, 1.95] as const, INK = '#2a1f5c', TILT = 0.45, WHITE = '#ffffff'
/** The guests, as the scene picks them: bear, cat, frog, bunny. */
const WHO = ['bear', 'cat', 'frog', 'bun'] as const
const PAW = ['#d98a3a', '#9a7fec', '#56ba80', '#ece6fb'], SKIN = ['#f0a55a', '#b195ff', '#74d298', '#f7f3ff']

/** A brush that leaves a model's own colours alone unless it's told one. */
interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }

export type Close = 'table' | 'knife' | 'stove' | 'oven' | 'guests'
export const CLOSE: Record<Close, { at: V3; far: number; pitch: number }> = {
  table: { at: [0, 0.8, -0.45], far: 12.2, pitch: 0.45 }, knife: { at: [-1.95, 0.95, 0.2], far: 5.2, pitch: 0.22 }, stove: { at: [0, 0.6, 0.2], far: 4.8, pitch: 0.36 },
  oven: { at: [1.95, 1.15, 0], far: 6, pitch: 0.16 }, guests: { at: [0, 1.15, -2.5], far: 8.6, pitch: 0.24 },
}
/** Moves either kitchen's camera in for a closer look (or back out). */
export function comeClose(s: KitchenScene, c: Close) {
  if (s.flat) return
  if (c === 'table') { delete (s as unknown as { look?: unknown }).look; return }
  const { at, far, pitch } = CLOSE[c]
  s['look'] = (asp: number) => s['lens'].look(at, s['yaw'] + Math.sin(s['t'] * 0.5) * 0.06, pitch + s['pitch'], far, 0.52, asp)
}
/** The triangles a scene draws in one frame, and in how many goes. */
export function weigh(s: KitchenScene) { let tris = 0, goes = 0; s.solids({ draw: x => { tris += trianglesIn(x); goes++ } }); return { tris, goes } }

export class CastScene extends KitchenScene {
  constructor(o: Options) {
    super(o)
    this['kitchen'] = P => this.cooks(P); this['guest'] = (P, d) => this.friend(P, d); this['world'] = P => this.island(P)
  }
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = this.flat ? null : castPainter()
    if (!P) { super.draw(c, w, h); return }
    // KitchenScene paints with the app's painter. This is its draw with the lab's painter in its place.
    const W = Math.round(c.canvas.width), H = Math.round(c.canvas.height), k = this['k'], time = clamp(this.now / k.time, 0, 1), late = this['late']
    this['look'](w / h); this.solids(P); P.flush(this['lens'], W, H, moodOf(time, late, this['dark'])); copyTo(c, P as unknown as Painter, W, H, w, h); this['signs'](c, w, h)
  }

  /** An eye with an iris, and a lid that closes over it. */
  private look3(P: Pen, at: Mat, r: number, lid: number, skin: V3 | string, lx: number, ly: number, o: { iris: string; big?: number; lash?: number } ) {
    const { iris, big = 0.62 } = o, f: Finish = { shine: 1, shadow: false }
    P.draw('egg', put(at, 0, 0, 0, 0, 0, 0, r, r * 1.08, r), WHITE, f)
    const g = mul(at, mul(turnY(lx * 0.55), turnX(-ly * 0.5)))
    P.draw('egg', put(g, 0, 0, r * 0.6, 0, 0, 0, r * big, r * big, r * 0.45), iris, f); P.draw('egg', put(g, 0, 0, r * 0.7, 0, 0, 0, r * big * 0.66, r * big * 0.66, r * 0.4), INK, f)
    P.draw('bead', put(g, -r * 0.2, r * 0.26, r * 1.02, 0, 0, 0, r * 0.17), WHITE, { glow: 1, shadow: false }); P.draw('bead', put(g, r * 0.2, -r * 0.16, r * 1.04, 0, 0, 0, r * 0.08), WHITE, { glow: 1, shadow: false })
    const L = put(at, 0, 0, 0, lerp(-1.3, 1.5, lid), 0, 0, r * 1.1, r * 1.16, r * 1.1)
    P.draw('lid', L, skin, { shine: 0.4, shadow: false })
    if (lid > 0.75) P.draw('shut', put(at, 0, 0, 0, 0, 0, 0, r * 1.1), WHITE, { shadow: false })
    if (o.lash) P.draw('lashes', put(L, o.lash * 0.35, 0.02, 0.96, Math.PI / 2 - 0.5, 0, 0, o.lash * 4.2, 4.2, 4.2), WHITE, { shadow: false })
  }

  private cooks(P: Pen) {
    const T = this['calm'] ? 0 : this['t'], calm = this['calm'], heads = this['heads'], log = this.state.log, on = STATIONS.map(m => !!busyAt(log, m, this.now)), run = this.moving, e = this['act'], yay = e && e.how !== 'late' && !calm, late = e?.how === 'late'
    const shake = (m: Station) => (calm ? 0 : Math.sin(heads[m].no * 34) * heads[m].no * 0.25), hop = (m: Station) => (yay ? Math.abs(Math.sin(T * 7 + m)) * 0.3 : Math.max(0, calm ? 0 : Math.sin(heads[m].poke * 12) * heads[m].poke * 0.25))
    const cross = (m: Station) => late || heads[m].no > 0
    const mouth = (at: Mat, m: Station, w = 1) => { const g = cross(m); P.draw('smile', put(at, 0, g ? -0.05 : 0.09, 0, 0, 0, g ? Math.PI : 0, 0.11 * w, 0.09 * w, 0.11), INK, { shadow: false }); if (on[m] && !g) P.draw('ball', put(at, 0, 0.0, -0.02, 0, 0, 0, 0.1 * w, 0.09 * w, 0.05), '#5c1a3a', { shadow: false }) }
    const red = (m: Station, col = WHITE) => mix(rgb(col), rgb('#ff4632'), clamp(heads[m].no * 1.2, 0, 0.6))
    const bubble = (at: Mat, m: Station) => { const r = Math.min(1.25, heads[m].bub) * 0.15; if (r > 0.015) P.draw('ball', put(at, 0, 0, 0, 0, 0, 0, r), '#dff4ff', { shine: 1, alpha: 0.6, shadow: false }) }

    // Chop, the cleaver: strict, with a hat and a moustache that twitches as he works.
    P.draw('board', put(I, SX[0], 0.15, 0.35), WHITE)
    const c0 = on[0] ? (run && !calm ? Math.abs(Math.sin(T * 10)) : 0.5) : 0, k0 = heads[0].up, C = put(I, SX[0] + shake(0) + (on[0] ? 0.05 : 0), 0.83 + k0 * 0.2 + c0 * 0.55 + hop(0), on[0] ? 0.42 : 0.1, lerp(-0.55, 0, k0), 0, on[0] ? 0.12 - c0 * 0.35 : lerp(0.1, 0, k0) + (yay ? Math.sin(T * 9) * 0.4 : 0))
    P.draw('cleaver', C, red(0))
    // The hat follows a moment late, and lifts off a little when he hops.
    P.draw('toque', put(C, -0.08, 0.33 + (calm ? 0 : hop(0) * 0.25 + (on[0] && run ? (1 - c0) * 0.06 : 0)), 0, 0, 0, 0.1 + (on[0] && run ? Math.cos(T * 10) * 0.07 : Math.sin(T * 1.6) * 0.02), 1.02))
    for (const k of [-1, 1]) {
      this.look3(P, put(C, -0.08 + k * 0.185, 0.1, 0.09), 0.135, heads[0].lid, '#a9b8da', heads[0].tx, heads[0].ty, { iris: '#3f8fd8' })
      P.draw('brow', put(C, -0.08 + k * 0.2, 0.262 + (k0 < 0.5 ? 0.02 : 0), 0.17, 0, 0, k * (cross(0) ? 0.5 : 0.2), k * 1.02, 1, 1))
    }
    P.draw('egg', put(C, -0.08, -0.015, 0.16, 0, 0, 0, 0.065, 0.055, 0.075), red(0, '#ffb7a8'), { shine: 0.6 })
    P.draw('moustache', put(C, -0.08, -0.08, 0.155, 0, 0, on[0] && run ? Math.sin(T * 20) * 0.08 : Math.sin(T * 2.1) * 0.03, 0.92))
    mouth(put(C, -0.08, -0.235, 0.115), 0, 0.8); bubble(put(C, 0.04, -0.06, 0.28), 0)

    // Sizzle, the stove: a gap-toothed kid who can't sit still.
    const S = put(I, SX[1] + shake(1), hop(1), 0.1)
    P.draw('stove', S, red(1))
    for (const s of [-1, 1]) P.draw('knob', put(S, s * 0.62, 0.42, 0.42, -0.2, s * 0.55, on[1] ? (run ? Math.sin(T * 9) * 0.4 : 0) - s * 0.9 : 0))
    P.draw('can', put(S, 0, 0.575, 0.04, 0, 0, 0, 0.4, 0.02, 0.4), on[1] ? '#ff6a3a' : '#54384a', { glow: on[1] ? 0.7 : 0, shadow: false })
    if (on[1]) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, f = 0.12 + (run ? Math.sin(T * 19 + i * 2) * 0.03 : 0); P.draw('flame', put(S, Math.cos(a) * 0.52, 0.58, 0.04 + Math.sin(a) * 0.52, 0, i, 0, 0.12, f, 0.12), WHITE, { glow: 1, shadow: false }) }
    const toss = on[1] && run && !calm ? Math.sin(T * 10.7) : 0, F = put(S, 0, 0.68 + Math.max(0, toss) * 0.06, 0.08, toss * 0.16)
    P.draw('pan', F)
    for (const k of [-1, 1]) this.look3(P, put(S, k * 0.235, 0.385, 0.49), 0.155, heads[1].lid, red(1, '#ff9a50'), heads[1].tx, heads[1].ty, { iris: '#7a4a2a', big: 0.7 })
    const M = put(S, 0, 0.215, 0.645, 0)
    mouth(M, 1, 1.25)
    if (!cross(1)) { P.draw('smile', put(M, 0, 0.09, 0.005, 0, 0, 0, 0.13, 0.095, 0.11), INK, { shadow: false }); P.draw('tooth', put(M, -0.034, 0.01, 0.03, 0, 0, 0, 0.62)) }
    bubble(put(S, 0.12, 0.26, 0.78), 1)

    // Rosie, the oven: grand and warm. Her mouth is the door.
    const h = heads[2], puff = on[2] && run && !calm ? Math.sin(T * 9) * 0.03 : 0, O = put(I, SX[2] + shake(2), hop(2), 0, 0, 0, 0, 1 + puff, 0.86 - puff, 1 + puff), w = on[2] ? 1 : 0.4 + (e ? 0.4 : 0)
    P.draw('oven', O, red(2)); const D = put(O, 0, 0.6, 0.5, 0, 0, 0, 0.98, w * 0.9, 1)
    P.draw('mouth', put(D, 0, 0, 0.02), on[2] ? '#ff9a3d' : '#5c1a3a', { glow: on[2] ? 0.85 : 0, shadow: false })
    P.draw('lips', put(D, 0, 0, 0.05), red(2)); if (w > 0.6) P.draw('teeth', put(D, 0, 0.27, 0.03, 0, 0, 0, 1, 0.9, 1))
    P.draw('bow', put(O, -0.42, 1.78, 0.1, -0.15, 0.1, 0.32 + Math.sin(T * 2.3) * 0.03 + (yay ? Math.sin(T * 14) * 0.12 : 0), 1.15))
    for (const k of [-1, 1]) {
      this.look3(P, put(O, k * 0.27, 1.33, 0.42), 0.195, h.lid, red(2, '#e874a4'), h.tx, h.ty, { iris: '#3f9c86', big: 0.6, lash: k })
      // Mitts: on her hips, clapping when she's pleased, up when it's too much.
      const up = cross(2), clap = yay ? Math.abs(Math.sin(T * 9)) : 0, wrist: V3 = yay ? [k * (0.12 + clap * 0.4), 0.95, 0.85] : up ? [k * 1.12, 1.35, 0.25] : [k * 0.98, 0.5 + (on[2] && run ? Math.sin(T * 9 + k) * 0.05 : Math.sin(T * 1.7) * 0.01), 0.42], from: V3 = [k * 0.8, 0.86, 0.05]
      P.draw('arm', between(O, from, wrist, 0.62), red(2, '#ff8fba'))
      P.draw('mitt', mul(put(O, wrist[0], wrist[1], wrist[2], yay ? -0.2 : up ? 0 : 0.5, yay ? k * -1.2 : 0, yay ? k * 0.15 : up ? k * -0.35 : k * 0.35, 1.05), put(I, 0, 0, 0, 0, 0, up || yay ? 0 : Math.PI, -k * (up || yay ? 1 : -1), 1, 1)))
    }
    bubble(put(O, 0.12, 1.08, 0.66), 2)

    this['bodies'].forEach((_, d) => this['guest'](P, d))
    // Lanterns on a string.
    const spot = (i: number): V3 => [(i - 3) * 1.5, 3.5 + ((i - 3) / 3) ** 2 * 0.8 + Math.sin(T * 1.3 + i) * 0.03, -3.6]
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = spot(i), sway = Math.sin(T * 1.1 + i) * 0.08
      P.draw('egg', put(I, x, y, z, 0, 0, sway, 0.2, 0.22, 0.2), ['#ffd23d', '#ff8fb0', '#8fe0a8', '#8fd0ff'][i % 4], { glow: this['dark'] ? 1 : 0.55, shadow: false }); for (const s of [-1, 1]) P.draw('can', put(I, x, y + s * 0.2 - 0.03, z, 0, 0, sway, 0.09, 0.06, 0.09), '#b5714a', { shadow: false })
      if (i < 6) { const b = spot(i + 1), m: V3 = [(x + b[0]) / 2, (y + b[1]) / 2 + 0.06, z]; P.draw('arm', between(I, [x, y + 0.24, z], m, 0.11), '#8a5a48', { shadow: false }); P.draw('arm', between(I, m, [b[0], b[1] + 0.24, z], 0.11), '#8a5a48', { shadow: false }) }
    }
  }

  private friend(P: Pen, d: number) {
    const calm = this['calm'], s = this['seat'](d), g = this['guests'][d], T = calm ? 0 : this['t'], e = this['act'], late = e?.how === 'late', kind = (d + this['k'].dishes[0].length) % 4, who = WHO[kind]
    const hot = mix(rgb(WHITE), rgb('#ff6a58'), late ? (kind === 2 ? 0.35 : 0.6) : 0), skin = mix(rgb(SKIN[kind]), rgb('#ff4b3e'), late ? (kind === 2 ? 0.25 : 0.45) : 0), ready = this['isReady'](d)
    const B = put(I, s[0], g.hop + 0.22, s[2], 0, Math.atan2(-s[0], 3.6 - s[2]) * 0.8, e && !late ? Math.sin(T * 7 + d) * 0.12 : 0)
    // They breathe.
    const br = Math.sin(T * 2 + d * 1.7) * 0.012
    P.draw(`${who}Body` as Solid, put(B, 0, 0, 0, 0, 0, 0, 1 + br, 1 + br, 1 + br), hot)
    const chew = ready && this['bodies'][d].k >= 1 && !calm ? Math.abs(Math.sin(T * 11)) * 0.05 : 0, H = put(B, 0, 1.2 + br, 0.05, g.ty * -0.12, g.tx * 0.45, Math.sin(T * 1.1 + d * 2) * 0.03, 1 + chew, 1 - chew, 1)
    P.draw(`${who}Head` as Solid, H, hot)
    for (const k of [-1, 1]) {
      if (kind === 3) { const f = Math.sin(T * 2 + d + k) * 0.08 + g.hop * 0.8; P.draw('bunEar', mul(put(H, k * 0.19, 0.38, 0, late ? 0.5 : -0.05, 0, -k * (0.14 + f) - (late ? k * 0.7 : 0)), put(I, 0, 0, 0, 0, 0, 0, k, 1, 1)), hot) }
      const frog = kind === 2, up = frog ? 0.42 : 0.1
      this.look3(P, put(H, k * (frog ? 0.32 : kind === 0 ? 0.24 : 0.25), up, frog ? 0.14 : kind === 1 ? 0.345 : 0.355), frog ? 0.195 : kind === 0 ? 0.12 : kind === 3 ? 0.145 : 0.155, g.lid, skin, g.tx, g.ty, { iris: ['#6b3f22', '#38b48a', '#d99a1e', '#6a4a9c'][kind], big: kind === 0 ? 0.8 : frog ? 0.58 : kind === 3 ? 0.88 : 0.7 })
      if (late) P.draw('brow', put(H, k * 0.26, up + (frog ? 0.25 : 0.2), frog ? 0.3 : 0.46, 0, 0, k * 0.5, k * 0.95))
      const hold = ready && !e, air = e && !late, hx = hold ? 0.38 : 0.66, hy = air ? 1.75 + Math.sin(T * 14 + k) * 0.12 : hold ? 0.86 : 0.26 + g.hop * 1.2, hz = hold ? 0.62 : air ? 0.1 : 0.55
      P.draw('arm', between(B, [k * 0.44, 0.55, 0.04], [k * hx, hy, hz], 0.95), mix(rgb(PAW[kind]), rgb('#ff4b3e'), late ? 0.45 : 0))
      P.draw('paw', put(B, k * hx, hy, hz, air ? -1.3 : hold ? -0.5 : 0, 0, 0, -k, 1, 1), mix(rgb(PAW[kind]), rgb('#ff4b3e'), late ? 0.45 : 0))
      if (!hold && k > 0) P.draw('fork', put(B, k * hx, hy + 0.12, hz + 0.09, 0.1, 0, 0, 1.1))
    }
    // A mouth of its own for each: a muzzle grin, a cat's w, a frog as wide as its face, two teeth.
    const j = g.joy * 0.05, flip = late ? Math.PI : 0, lip = (x: number, y: number, z: number, w: number, h: number) => P.draw('smile', put(H, x, late ? y - 0.14 : y, z, 0, 0, flip, w, h, 0.1), INK, { shadow: false })
    if (kind === 0) lip(0, -0.1, 0.535, 0.1 + j, 0.09 + j); else if (kind === 1) for (const k of [-1, 1]) lip(k * 0.075, -0.1, 0.475, 0.075 + j * 0.3, 0.07 + j); else if (kind === 2) P.draw('frogMouth', put(H, 0, late ? -0.12 : -0.1, 0, 0, 0, flip && Math.PI, 1, 1 + g.joy * 0.7, 1), WHITE, { shadow: false }); else for (const k of [-1, 1]) lip(k * 0.065, -0.09, 0.49, 0.066 + j * 0.3, 0.06 + j)
    if (g.joy > 0.5 && !late && kind !== 2) P.draw('bead', put(H, 0, kind === 0 ? -0.2 : -0.19, 0.46, 0, 0, 0, 0.06, 0.05 * g.joy, 0.06), '#e2506e', { shadow: false })
  }

  private island(P: Pen) {
    const T = this['calm'] ? 0 : this['t'], time = this.now / this['k'].time, dark = this['dark'], eye = 1 + 12 * Math.sin(TILT), drop = lerp(TILT - 0.15, TILT - 0.02, clamp(time, 0, 1)) + Math.max(0, time - 1) * 0.5
    const dim = dark ? '#dccfd6' : WHITE
    P.draw('ball', put(I, -4.6, eye - 28 * Math.tan(drop), -17, 0, 0, 0, 1.15), mix(rgb('#fff09a'), rgb('#ff8a4a'), clamp(time, 0, 1)), { glow: 1, shadow: false })
    for (const [x, a, z, k] of [[-7.5, 0.05, -14, 0.8], [2.5, 0.16, -18, 0.8], [6.4, 0.09, -13, 0.7], [-1, 0.03, -15, 0.5]]) P.draw('cloud', put(I, x + Math.sin(T * 0.2 + x) * 0.4, eye - (11 - z) * Math.tan(TILT - a), z, 0, 0, 0, k), WHITE, { glow: dark ? 0.05 : 0.4, shadow: false })
    const ground = (x: number, z: number) => -3.1 + 1.75 * Math.sqrt(Math.max(0, 1 - (x / 6.6) ** 2 - ((z + 0.6) / 6) ** 2))
    P.draw('island', put(I, 0, -3.1, -0.6), dim, { shine: 0 })
    for (const [x, z, k] of [[-5, -2.8, 1], [5.1, -2.4, 0.85], [-4.4, -4, 0.7], [4.2, -4.2, 1]]) { const w = Math.sin(T * 1.4 + x) * 0.03; P.draw('tree', put(I, x, ground(x, z) - 0.05, z, 0, x * 2, w, k * 1.15), dim) }
    for (const [x, z] of [[-3.9, 1.6], [-4.6, 0.4], [4.4, 1.2], [3.7, 2.2], [5.3, -0.4], [-5.6, -1.2], [-3.2, 2.7], [2.9, 3]]) P.draw('flower', put(I, x, ground(x, z), z, 0.1, x * 5, Math.sin(T * 1.9 + x * 3) * 0.08, 1.15), x > 0 ? '#ffc2d8' : dim)
    P.draw('table', I, dim); P.draw('leg', I, dim)
  }
}

const v = (m: Mood, k: 'sun' | 'sky' | 'floor', by: number) => m[k].map(x => x * by) as unknown as V3
/** The same times of day as kitchenScene.ts, which keeps its own to itself. */
const DAY: Mood = { sun: [0.86, 0.78, 0.64], sky: [0.44, 0.48, 0.56], floor: [0.32, 0.26, 0.28], top: rgb('#5fc4ff'), low: rgb('#d8f3ff'), light: [-0.5, 1, 0.62] }
const EVE: Mood = { sun: [0.98, 0.64, 0.4], sky: [0.44, 0.37, 0.5], floor: [0.38, 0.24, 0.3], top: rgb('#ff9a76'), low: rgb('#ffe0a0'), light: [-0.95, 0.72, 0.5] }
const LATE: Mood = { sun: [0.62, 0.48, 0.66], sky: [0.4, 0.32, 0.52], floor: [0.24, 0.17, 0.28], top: rgb('#5d4580'), low: rgb('#f08c86'), light: [-0.95, 0.72, 0.5] }
const blend = (a: Mood, b: Mood, k: number): Mood => ({ sun: mix(a.sun, b.sun, k), sky: mix(a.sky, b.sky, k), floor: mix(a.floor, b.floor, k), top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), light: mix(a.light, b.light, k) })
function moodOf(time: number, late: number, dark: boolean): Mood {
  const m = late > 0.01 ? blend(EVE, LATE, late) : blend(DAY, EVE, time * time)
  return dark ? { ...m, sun: v(m, 'sun', 0.8), sky: v(m, 'sky', 0.78), floor: v(m, 'floor', 0.75), top: mix(m.top, rgb('#5a3558'), 0.9), low: mix(m.low, rgb('#a86a7c'), 0.62) } : m
}
