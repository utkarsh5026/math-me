import { busyAt, STATIONS, type Station } from '../../lib/kitchen'
import { KitchenScene, type Options } from '../../components/kitchenScene'
import { clamp, lerp } from '../../components/show/clock'
import { copyTo, I, mix, put, rgb, type Finish, type Mat, type Mood, type Painter, type Solid, type V3 } from '../../components/show/solid3d'
import { between, castPainter, trianglesIn } from '../../components/buddies/painter'

/**
 * Lab only: Kitchen's scene with its cast sculpted in Blender. It is the same
 * KitchenScene, with the same rules, clock, throwing, camera and endings. Only
 * the three methods that draw the cooks, the guests and the world are swapped,
 * and they move everything with the same numbers.
 */
const SX = [-1.95, 0, 1.95] as const, TILT = 0.45, WHITE = '#ffffff'
/** The guests, as the scene picks them: bear, cat, frog, bunny. */
const WHO = ['bear', 'cat', 'frog', 'bun'] as const
const PAW = ['#fff0d9', '#f5efff', '#c9f3cd', '#ffe6ea'], SKIN = ['#f7c893', '#cdbaff', '#aee8b8', '#fff4f1']

/** A brush that leaves a model's own colours alone unless it's told one. */
interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }

/** A place on the front of an egg (its middle and radii), facing straight out from it. */
function onEgg(p: Mat, [cx, cy, cz]: V3, [a, b, c]: V3, x: number, y: number): Mat {
  const z = c * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)), n = [x / a ** 2, y / b ** 2, z / c ** 2], l = Math.hypot(...n)
  return put(p, cx + x, cy + y, cz + z, -Math.asin(n[1] / l), Math.atan2(n[0], n[2]))
}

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
    // Dinner is set down in front of a guest, so it never hides a face.
    const place = this['place'].bind(this)
    this['place'] = (d, at) => { const p = place(d, at); return at === null && this['isReady'](d) ? [p[0], 0.3, p[2] + 0.1] : p }
  }
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = this.flat ? null : castPainter()
    if (!P) { super.draw(c, w, h); return }
    // KitchenScene paints with the app's painter. This is its draw with the lab's painter in its place.
    const W = Math.round(c.canvas.width), H = Math.round(c.canvas.height), k = this['k'], time = clamp(this.now / k.time, 0, 1), late = this['late']
    this['look'](w / h); this.solids(P); P.flush(this['lens'], W, H, moodOf(time, late, this['dark'])); copyTo(c, P as unknown as Painter, W, H, w, h); this['signs'](c, w, h)
  }

  /**
   * A dot of an eye: dark, wet and full of light. It has no white, so it never
   * stares. It looks round by sliding a little, and shuts to a small curve.
   */
  private dot(P: Pen, at: Mat, r: number, lid: number, lx: number, ly: number, o: { tall?: number; glad?: boolean; ink?: string } = {}) {
    const { tall = 1.25, glad, ink = '#46305e' } = o, f: Finish = { shadow: false }
    if (glad || lid > 0.7) { P.draw('shut', put(at, 0, 0, r * 0.2, 0, 0, glad ? Math.PI : 0, r * 1.05), ink, f); return }
    const open = 1 - clamp(lid, 0, 1) * 0.9, g = put(at, lx * r * 0.32, ly * r * 0.28, 0)
    P.draw('egg', put(g, 0, 0, 0, 0, 0, 0, r, r * tall * open, r * 0.5), ink, f)
    P.draw('bead', put(g, -r * 0.3, r * 0.45 * open, r * 0.4, 0, 0, 0, r * 0.36, r * 0.38 * open, r * 0.16), WHITE, { glow: 1, shadow: false }); P.draw('bead', put(g, r * 0.34, -r * 0.48 * open, r * 0.38, 0, 0, 0, r * 0.18, r * 0.18 * open, r * 0.12), WHITE, { glow: 1, shadow: false })
  }
  private blush(P: Pen, at: Mat, r: number, c = '#ffa3b4') { P.draw('egg', put(at, 0, 0, 0, 0, 0, 0, r, r * 0.62, r * 0.16), c, { shine: 0, shadow: false }) }

  private cooks(P: Pen) {
    const T = this['calm'] ? 0 : this['t'], calm = this['calm'], heads = this['heads'], log = this.state.log, on = STATIONS.map(m => !!busyAt(log, m, this.now)), run = this.moving, e = this['act'], yay = e && e.how !== 'late' && !calm, late = e?.how === 'late'
    const shake = (m: Station) => (calm ? 0 : Math.sin(heads[m].no * 34) * heads[m].no * 0.25), hop = (m: Station) => (yay ? Math.abs(Math.sin(T * 7 + m)) * 0.3 : Math.max(0, calm ? 0 : Math.sin(heads[m].poke * 12) * heads[m].poke * 0.25))
    // Before the first dish everyone is up to say hello. After that, a cook with nothing to do naps.
    const hello = !log.length, nap = (m: Station) => (hello ? 0 : heads[m].lid)
    const fed = (m: Station) => heads[m].no > 0
    // Asked for too much at once, a cook goes pink and screws up its eyes.
    const red = (m: Station, col = WHITE) => mix(rgb(col), rgb('#ff8f86'), clamp(heads[m].no * 1.2, 0, 0.45))
    const bubble = (at: Mat, m: Station) => { const r = Math.min(1.25, heads[m].bub) * 0.12; if (r > 0.015) P.draw('ball', put(at, 0, 0, 0, 0, 0, 0, r), '#dff4ff', { shine: 1, alpha: 0.6, shadow: false }) }
    /** The face of a cook: at(x, y) is a place on its front. */
    const face = (at: (x: number, y: number) => Mat, m: Station, o: { gap: number; r: number; tall?: number; lip: number; w: number; cheek: number }) => {
      const h = heads[m], glad = !!yay || h.poke > 0.3, tight = fed(m)
      for (const k of [-1, 1]) { this.dot(P, at(k * o.gap, 0), o.r, tight ? 1 : nap(m) < 0.5 ? (!calm && (T * 0.8 + m * 1.1) % 3.4 < 0.12 ? 1 : 0) : nap(m), h.tx, h.ty, { tall: o.tall, glad }); this.blush(P, at(k * (o.gap + o.r * 1.75), -o.r * 1.35), o.cheek) }
      const q = at(0, o.lip), sad = late || tight
      if ((on[m] || yay || glad || (hello && m === 1)) && !sad) P.draw('laugh', put(q, 0, 0.02, 0, 0, 0, 0, o.w * 0.95), WHITE, { shadow: false })
      else P.draw('smile', put(q, 0, sad ? -o.w * 0.6 : o.w * 0.6, 0, 0, 0, sad ? Math.PI : 0, o.w * (sad ? 0.8 : 1), o.w * 0.8, o.w), '#6b4260', { shadow: false })
    }

    // Chop, the cleaver: a proud little chef whose hat is too big for him.
    P.draw('board', put(I, SX[0], 0.15, 0.35))
    const c0 = on[0] ? (run && !calm ? Math.abs(Math.sin(T * 10)) : 0.5) : 0, k0 = hello ? 1 : heads[0].up, C = put(I, SX[0] + shake(0) + (on[0] ? 0.05 : 0), 0.85 + k0 * 0.18 + c0 * 0.55 + hop(0) + Math.sin(T * 1.8) * 0.015, on[0] ? 0.42 : 0.15, lerp(-0.25, 0, k0), 0, on[0] ? 0.12 - c0 * 0.35 : lerp(0.07, 0, k0) + (yay ? Math.sin(T * 9) * 0.3 : 0))
    P.draw('cleaver', C, red(0))
    P.draw('toque', put(C, -0.08, 0.35 + (calm ? 0 : hop(0) * 0.25 + (on[0] && run ? (1 - c0) * 0.06 : 0)), 0, 0, 0, 0.1 + (on[0] && run ? Math.cos(T * 10) * 0.07 : Math.sin(T * 1.6) * 0.02), 1.05))
    face((x, y) => put(C, -0.08 + x, 0.03 + y, 0.185), 0, { gap: 0.2, r: 0.075, lip: -0.085, w: 0.062, cheek: 0.075 }); bubble(put(C, 0.03, -0.05, 0.28), 0)

    // Sizzle, the stove: round as a bun, always about to giggle.
    const S = put(I, SX[1] + shake(1), hop(1), 0.1, 0, 0, 0, 1, 1 + Math.sin(T * 2.2) * 0.012, 1)
    P.draw('stove', S, red(1)); P.draw('can', put(S, 0, 0.6, 0.02, 0, 0, 0, 0.38, 0.02, 0.38), on[1] ? '#ffa06a' : '#a8748c', { glow: on[1] ? 0.7 : 0, shadow: false })
    if (on[1]) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, f = 0.11 + (run ? Math.sin(T * 19 + i * 2) * 0.03 : 0); P.draw('flame', put(S, Math.cos(a) * 0.5, 0.62, 0.02 + Math.sin(a) * 0.5, 0, i, 0, 0.12, f, 0.12), WHITE, { glow: 1, shadow: false }) }
    const toss = on[1] && run && !calm ? Math.sin(T * 10.7) : 0
    P.draw('pan', put(S, 0, 0.7 + Math.max(0, toss) * 0.06, 0.08, toss * 0.16))
    face((x, y) => onEgg(S, [0, 0.31, 0], [0.78, 0.37, 0.62], x, 0.05 + y), 1, { gap: 0.25, r: 0.08, tall: 1.15, lip: -0.05, w: 0.075, cheek: 0.085 }); bubble(put(S, 0.12, 0.3, 0.72), 1)

    // Rosie, the oven: her window is a warm tummy, and dinner glows in it.
    const puff = on[2] && run && !calm ? Math.sin(T * 9) * 0.025 : Math.sin(T * 1.9) * 0.006, O = put(I, SX[2] + shake(2), hop(2), 0, 0, 0, 0, 1 + puff, 0.86 - puff, 1 + puff)
    P.draw('oven', O, red(2)); P.draw('window', put(O, 0, 0.6, 0.49), on[2] ? '#ffc46a' : '#b9839f', { glow: on[2] ? 0.85 : 0, shadow: false })
    if (!on[2]) for (const [x, l] of [[-0.24, 0.13], [-0.12, 0.08]]) P.draw('egg', put(O, x, 0.68, 0.53, 0, 0, -0.5, 0.025, l, 0.008), '#e6bfd2', { shadow: false })
    P.draw('bow', put(O, -0.4, 1.75, 0.12, -0.15, 0.1, 0.3 + Math.sin(T * 2.3) * 0.03 + (yay ? Math.sin(T * 14) * 0.12 : 0), 0.95))
    face((x, y) => put(O, x, 1.33 + y, 0.5, 0, 0, 0, 1, 1.16, 1), 2, { gap: 0.29, r: 0.09, tall: 1.3, lip: -0.07, w: 0.07, cheek: 0.1 })
    for (const k of [-1, 1]) {
      const up = fed(2), clap = yay ? Math.abs(Math.sin(T * 9)) : 0, wrist: V3 = yay ? [k * (0.14 + clap * 0.35), 1.0, 0.8] : up ? [k * 1.02, 1.2, 0.3] : hello && k > 0 && !calm ? [1.08, 1.25 + Math.sin(T * 6) * 0.05, 0.3] : [k * 0.9, 0.62 + (on[2] && run ? Math.sin(T * 9 + k) * 0.05 : Math.sin(T * 1.7) * 0.01), 0.36]
      P.draw('arm', between(O, [k * 0.72, 0.86, 0.1], wrist, 0.62), red(2, '#ffb8d2'))
      P.draw('mitt', put(O, wrist[0], wrist[1], wrist[2], yay ? -0.2 : 0.3, 0, yay ? 0 : up || (hello && k > 0 && !calm) ? k * -0.35 + (up ? 0 : Math.sin(T * 6) * 0.3) : Math.PI + k * -0.2, k * (up || yay || (hello && k > 0 && !calm) ? 0.95 : -0.95), 0.95, 0.95))
    }
    bubble(put(O, 0.12, 1.2, 0.62), 2)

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
    const ready = this['isReady'](d), eating = ready && this['bodies'][d].k >= 1 && !e, party = !!e && !late, bed = calm ? 0 : Math.sin(T * 2 + d * 1.7)
    const B = put(I, s[0], g.hop + 0.16, s[2] + 0.1, 0, Math.atan2(-s[0], 3.6 - s[2]) * 0.8, party ? Math.sin(T * 7 + d) * 0.1 : 0)
    P.draw(`${who}Body`, put(B, 0, 0, 0, 0, 0, 0, 1 + bed * 0.012))
    const chew = eating && !calm ? Math.abs(Math.sin(T * 11)) * 0.045 : 0, H = put(B, 0, 1.12 + bed * 0.01, 0.05, g.ty * -0.08 + (late ? 0.12 : 0), g.tx * 0.32, Math.sin(T * 1.1 + d * 2) * 0.04, 1 + chew, 1 - chew, 1)
    P.draw(`${who}Head`, H)
    const frog = kind === 2, R: V3 = frog ? [0.76, 0.52, 0.56] : [0.74, 0.6, 0.56], face = (x: number, y: number) => onEgg(H, [0, 0, 0], R, x, y)
    if (kind === 3) { const f = Math.sin(T * 2 + d) * 0.06 + g.hop * 0.6; P.draw('bunEar', put(H, -0.24, 0.5, 0, late ? 0.4 : 0, 0, 0.14 + f + (late ? 0.7 : 0))); P.draw('bunFlop', put(H, 0.24, 0.5, 0, 0, 0, -0.1 - f * 0.7)) }
    // Each has its own eyes: a bear's small and round, a cat's tall, a frog's up on top, a bunny's biggest.
    const r = [0.082, 0.085, 0.1, 0.1][kind], gap = [0.27, 0.29, 0.38, 0.27][kind], glad = eating || (party && !frog) || (party && Math.sin(T * 3 + d) > 0)
    for (const k of [-1, 1]) {
      this.dot(P, frog ? put(H, k * 0.38, 0.42, 0.325, -0.05, k * 0.12) : face(k * gap, -0.05), r, late ? 0.25 : (T * 0.9 + d * 1.3) % 4 < 0.13 ? 1 : 0, g.tx, g.ty, { tall: [1.1, 1.4, 1.1, 1.25][kind], glad, ink: ['#5a3a34', '#46305e', '#3a4a48', '#5e3a56'][kind] })
      this.blush(P, face(k * (frog ? 0.46 : gap + 0.17), frog ? -0.05 : -0.2), frog ? 0.1 : 0.09, kind === 0 ? '#ff9f8e' : '#ffa8bd')
      // Dinner is late: worried little brows and a tear, never anger.
      if (late) { P.draw('shut', put(frog ? put(H, k * 0.38, 0.6, 0.3) : face(k * gap, 0.13), 0, 0, 0.01, 0, 0, Math.PI + k * -0.35, 0.065), '#8a6a7a', { shadow: false }); if (k > 0) { const q = calm ? 0.3 : (T * 0.8 + d * 0.3) % 1; P.draw('bead', put(face(k * (gap + 0.02), frog ? 0.12 - q * 0.2 : -0.17 - q * 0.16), 0, 0, 0.02, 0, 0, 0, 0.032, 0.045, 0.025), '#a8e0ff', { shadow: false, glow: 0.3 }) } }
      // Paws on the edge of the table, round dinner, or waving.
      // One guest after another waves hello before the first dish goes.
      const wave = !this.state.log.length && !calm && !e && k > 0 && Math.floor(T / 1.6) % this['k'].dishes.length === d ? Math.sin(((T % 1.6) / 1.6) * Math.PI) : 0
      const hx = eating ? 0.34 : party ? 0.72 : 0.36, hy = party ? 1.1 + Math.sin(T * 14 + k) * 0.12 : eating ? 0.42 : 0.12, hz = eating ? 0.62 : party ? 0.2 : 0.56, tone = SKIN[kind]
      const paw = [k * lerp(hx, 0.86 + Math.sin(T * 12) * 0.08, wave), lerp(hy, 0.95, wave), lerp(hz, 0.3, wave)] as const
      P.draw('arm', between(B, [k * 0.32, 0.45, 0.06], paw, 0.85), tone); P.draw('paw', put(B, ...paw), PAW[kind])
    }
    const lip = '#6b4260', w = 0.05 + g.joy * 0.012
    if (late) P.draw('smile', put(face(0, frog ? -0.1 : -0.27), 0, -0.03, kind ? 0.01 : 0.07, 0, 0, Math.PI, 0.055, 0.045, 0.06), lip, { shadow: false })
    else if (party || (eating && chew > 0.025)) P.draw('laugh', put(face(0, frog ? -0.08 : -0.21), 0, 0, kind ? 0.01 : 0.07, 0, 0, 0, frog ? 0.15 : 0.085), WHITE, { shadow: false })
    else if (frog) P.draw('smile', put(face(0, -0.02), 0, 0, 0.005, 0, 0, 0, 0.14, 0.09, 0.09), lip, { shadow: false })
    else for (const k of [-1, 1]) P.draw('smile', put(face(0, -0.17), k * w * 0.85, 0, kind ? 0.012 : 0.095, 0, 0, 0, w, w * 0.9, w), lip, { shadow: false })
    // Happy eaters send up a heart.
    if (eating && !calm) { const q = (T * 0.55 + d * 0.4) % 1; P.draw('heart', put(B, 0.62 + Math.sin(q * 6) * 0.06, 1.5 + q * 0.7, 0.2, 0, 0, Math.sin(q * 5) * 0.2, 0.13 * Math.sin(q * Math.PI)), WHITE, { glow: 0.3, shadow: false }) }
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
  const m: Mood = late > 0.01 ? blend(EVE, LATE, late * 0.45) : blend(DAY, EVE, time * time)
  // More light from all round and less from the sun: soft toys, not plastic.
  m.sun = v(m, 'sun', 0.74); m.sky = v(m, 'sky', 1.22); m.floor = v(m, 'floor', 1.42)
  return dark ? { ...m, sun: v(m, 'sun', 0.8), sky: v(m, 'sky', 0.78), floor: v(m, 'floor', 0.75), top: mix(m.top, rgb('#5a3558'), 0.9), low: mix(m.low, rgb('#a86a7c'), 0.62) } : m
}
