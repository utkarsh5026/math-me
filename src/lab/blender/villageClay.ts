import { CAST } from '../../components/DollarPieces'
import { clamp } from '../../components/show/clock'
import { I, put, type Mood, type V3 } from '../../components/show/solid3d'
import { HILL_CAM, type P3 } from './villagePlace'
import { between, FLAT, lerp, mix, NOSH, rgb, sin, SolidVillage, WHITE, type Pen } from './villageSolid'
import { ROOF_ORDER } from './villageShow'

/**
 * Candle houses of fired clay in a canyon, seen from above in the last
 * honey-coloured sun. A house out of debt has its candle lit: the window, the
 * doorstep and the smoke say so.
 */
/** Width, wall, depth and roof of each kind of house, as village.py makes them. */
const KIND = [{ w: 0.74, h: 0.4, d: 0.5, steep: 0.62, top: 0.598 }, { w: 0.6, h: 0.52, d: 0.46, steep: 0.7, top: 0.734 }, { w: 0.82, h: 0.34, d: 0.5, steep: 0.56, top: 0.517 }]
const OF = [0, 2, 1, 0, 2, 1, 0], S = 1.22, BACK = -0.26
const DAY: Mood = { sun: [0.98, 0.72, 0.4], sky: [0.44, 0.44, 0.5], floor: [0.5, 0.38, 0.28], top: rgb('#f2b98c'), low: rgb('#f3d7a2'), light: [-0.95, 0.82, 0.62] }
const EVE: Mood = { sun: [0.66, 0.36, 0.26], sky: [0.34, 0.29, 0.36], floor: [0.36, 0.24, 0.24], top: rgb('#a5617a'), low: rgb('#d99a78'), light: [-1, 0.6, 0.5] }
const NIGHT: Mood = { sun: [0.26, 0.17, 0.2], sky: [0.33, 0.25, 0.33], floor: [0.28, 0.18, 0.2], top: rgb('#54304f'), low: rgb('#8a4f58'), light: [0.6, 0.9, 0.3] }
const blend = (a: V3, b: V3, k: number) => mix(a, b, k)
const between2 = (a: Mood, b: Mood, k: number): Mood => ({ sun: blend(a.sun, b.sun, k), sky: blend(a.sky, b.sky, k), floor: blend(a.floor, b.floor, k), top: blend(a.top, b.top, k), low: blend(a.low, b.low, k), light: blend(a.light, b.light, k) })

export class ClayVillage extends SolidVillage {
  constructor(edges: readonly (readonly [number, number])[], money: readonly number[]) { super(edges, money, HILL_CAM) }
  protected ink = { card: '#fffaf0', text: '#3a2340', owe: '#b3261e', oweCard: '#ffe1d8' }
  private side(v: number) { return v % 2 ? -1 : 1 }
  override patch(v: number, k: number): P3 { const [x, z] = this.at[v], q = KIND[OF[v]], n = ROOF_ORDER[k % 9], layer = Math.floor(k / 9), u = 0.09 + Math.floor(n / 3) * 0.135, up = 0.052 + layer * 0.02; return [x + (((n % 3) - 1) * 0.19 + 0.07) * S, 0.035 + (q.top - u * sin(q.steep) + up * Math.cos(q.steep)) * S, z + BACK + (u * Math.cos(q.steep) + up * sin(q.steep)) * S] }
  override chimney(v: number): P3 { const [x, z] = this.at[v], q = KIND[OF[v]]; return [x + this.side(v) * q.w * 0.28 * S, 0.035 + (q.top + 0.17) * S, z + BACK - 0.1 * S] }
  protected mood(): Mood {
    const k = this.dusk, m = k < 0.5 ? between2(DAY, EVE, k * 2) : between2(EVE, NIGHT, k * 2 - 1)
    const lamps = this.homes.flatMap((h, v) => { const on = h.lit * lerp(0.5, 1.25, k) + h.glow * 0.5; if (on < 0.05) return []; const [x, z] = this.at[v]; return [{ at: [x + 0.22, 0.34, z + 0.38] as V3, colour: [1.5 * on, 0.84 * on, 0.34 * on] as V3, reach: 1.15 + h.glow * 0.3 }] })
    return { ...m, lamps }
  }
  protected world(P: Pen) {
    const T = this.pi.calm ? 0 : this.t
    P.draw('canyon', I, WHITE, { shine: 0.05 })
    for (const [a, b] of this.edges) { const [ax, az] = this.at[a], [bx, bz] = this.at[b], dx = bx - ax, dz = bz - az, long = Math.hypot(dx, dz); P.draw('road', put(I, (ax + bx) / 2, -0.006, (az + bz) / 2, 0, Math.atan2(dx, dz), 0, 0.36, 1, long - 1.1), '#fbe6bd', { shine: 0.05 }) }
    this.trees(P)
    this.at.forEach(([x, z], v) => { P.draw('plot', put(I, x, 0, z, 0, v * 1.3), mix(rgb('#f0d6aa'), rgb(CAST[v].col), 0.16), { shine: 0.08 }); this.house(P, v); if (!this.sum || true) this.person(P, v); if (this.nudge === v) P.draw('hintRing', put(I, x, 0.045, z, 0, 0, 0, 1 + sin(T * 5) * 0.02), '#ffb300', { glow: 0.8, shadow: false }) })
    this.coins(P)
    if (this.done) this.lights(P)
  }
  private house(P: Pen, v: number) {
    const h = this.homes[v], k = OF[v], q = KIND[k], [x, z] = this.at[v], T = this.pi.calm ? 0 : this.t, { lit } = h, warm = lerp(0.72, 1, lit)
    const H = put(I, x, 0.035, z + BACK, 0, 0, 0, S * (1 - h.dip * 0.5), S * (1 + h.dip), S), front = q.d / 2, dx = q.w * 0.29, wx = -q.w * 0.05
    P.draw(`clay${k}`, H, [warm, warm * lerp(0.95, 1, lit), warm * lerp(1.02, 1, lit)], { shine: 0.2, glow: lit * 0.05 })
    // In debt the colour goes out of a roof as the fire goes out below it.
    P.draw(`clayRoof${k}`, H, mix(mix(rgb(CAST[v].side), rgb('#6d5f66'), 0.62), mix(rgb(CAST[v].col), rgb('#ffffff'), 0.08), lit), { shine: 0.35 })
    P.draw('chimney', put(H, this.side(v) * q.w * 0.28, q.top - 0.06, -0.1), [warm, warm, warm], { shine: 0.2 })
    const flick = lit * (0.92 + sin(T * 9 + v * 2) * 0.05 + sin(T * 23 + v) * 0.03), fire = mix(rgb('#4a3a4c'), rgb('#ffcf5c'), flick), F = { shine: 0.1, glow: lit * 0.95, shadow: false }
    P.draw('pane', put(H, wx, q.h * 0.56, front + 0.012), fire, F); P.draw('doorway', put(H, dx, 0, front + 0.006), fire, F)
    P.draw('door', put(H, dx - 0.082, 0, front + 0.016, 0, -h.door * 2), mix(rgb(CAST[v].side), rgb('#7b5a4a'), lit ? 0.1 : 0.5), { shine: 0.3 })
    if (lit > 0.05) P.draw('spill', put(H, dx, -0.012 + 0.016, front + 0.03, 0, 0, 0, 1.1 + h.door * 0.5, 1, 0.6 + h.door * 0.45), '#ffd985', { glow: 1, alpha: lit * lerp(0.28, 0.5, this.dusk) + h.glow * 0.2, shadow: false, shine: -1 })
    if (!this.sum) h.patches.forEach((born, i) => { const p = this.patch(v, i), a = this.age(born), slap = a < 0.16 ? lerp(2.1, 1, a / 0.16) : 1; P.draw('patch', put(I, p[0], p[1], p[2], q.steep, 0, ((i * 37) % 7 - 3) * 0.02, 1.2 * slap), this.cloth, { shine: 0.05, glow: 0.12 }) })
    // Smoke: a round puff every so often, for as long as the fire burns.
    if (lit > 0.3) { const c = this.chimney(v); for (let i = 0; i < 4; i++) { const u = this.pi.calm ? 0.2 + i * 0.2 : (T * 0.3 + i / 4 + v * 0.17) % 1; P.draw('puffy', put(I, c[0] + sin(u * 5 + v) * 0.05 + u * 0.16, c[1] + u * 0.62, c[2] - u * 0.1, 0, i, 0, 0.045 + u * 0.1), mix(rgb('#fffaf2'), rgb('#e9b9a6'), this.dusk * 0.7), { alpha: clamp(u * 6, 0, 1) * (1 - u) * 0.85 * lit, shadow: false, glow: 0.35 }) } }
  }
  private trees(P: Pen) {
    const cam = this.cam.deep
    // Layered rocks close the canyon at the back and the sides.
    for (const [x, z, s, tall] of [[-3.3, -3.5, 1.15, 1.5], [-1.5, -4.3, 1.3, 1.1], [0.9, -4.5, 1.5, 1.35], [3.1, -3.9, 1.35, 1.7], [-3.9, -1.1, 0.8, 0.8], [4.0, -0.9, 0.85, 1.0]] as const) P.draw('mesa', put(I, x, -0.1, z, 0, x * 2, 0, s, tall, s), WHITE, { shine: 0.05 })
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + 0.2, r = 2.78 + ((i * 53) % 10) * 0.07, x = Math.cos(a) * r * 1.08, z = sin(a) * r * cam; if (z > 2.3) continue
      const y = Math.max(0, -z - 2.7) * 0.2 - 0.05, s = 0.9 + ((i * 29) % 7) * 0.07
      if (i % 3 === 0) { P.draw('saguaro', put(I, x, y, z, 0, (i % 5) * 0.5 - 1, 0, s), '#7fae86', { shine: 0.15 }); P.draw('blossom', put(I, x, y + 0.92 * s, z), WHITE, { shine: 0.2 }) } else if (i % 3 === 1) this.cactus(P, x, y, z, s, i); else P.draw('rock', put(I, x, y, z, 0, i, 0, s * 1.2), WHITE, { shine: 0.05 })
    }
    // Small things in the gaps between the paths, never on one.
    const n = this.n - 1; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2, r = 1.04, x = Math.cos(a) * r, z = sin(a) * r * cam; if (i % 2) this.cactus(P, x, -0.04, z, 0.5, i); else { P.draw('tuft', put(I, x, 0, z, 0, i, 0, 1.2), '#8a9a5b', NOSH); P.draw('rock', put(I, x + 0.14, -0.02, z + 0.06, 0, i, 0, 0.45), WHITE, { shine: 0.05 }) } }
    this.at.forEach(([x, z], v) => { const k = KIND[OF[v]]; P.draw('pot', put(I, x + (k.w / 2 + 0.1) * S, 0.03, z + BACK + 0.1, 0, v, 0, 1.1), ['#ff9db5', '#ffe07a', '#ffffff'][v % 3], { shine: 0.2 }) })
  }
  private cactus(P: Pen, x: number, y: number, z: number, s: number, i: number) { P.draw('barrel', put(I, x, y, z, 0, i, 0, s), '#8fb877', { shine: 0.15 }); P.draw('blossom', put(I, x, y + 0.33 * s, z, 0, i, 0, Math.max(0.7, s)), ['#ffffff', '#ffe9c4'][i % 2], { shine: 0.2 }) }
  /** The lights: a bulb every step along each path, and for a perfect evening lanterns that float up. */
  private lights(P: Pen) {
    const e = this.done!, on = (i: number) => clamp((e.t - 0.3 - i * 0.03) * 5, 0, 1), calm = this.pi.calm
    let i = 0
    if (e.stars >= 2) for (const [a, b] of this.edges) { const [ax, az] = this.at[a], [bx, bz] = this.at[b], long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const u = 0.72 + ((long - 1.44) * k) / 3, q = calm ? 1 : on(i++); P.draw('bulb', put(I, ax + ux * u - uz * 0.22 * s, 0.06, az + uz * u + ux * 0.22 * s, 0, 0, 0, q * 1.25), mix(rgb('#ffe7a0'), rgb(CAST[(k + a) % 7].col), 0.3), FLAT) } }
    if (e.stars === 3) for (let k = 0; k < 14; k++) { const u = calm ? 0.4 + (k % 4) * 0.1 : clamp((e.t - 1.1 - k * 0.12) * 0.24, 0, 1); if (!u) continue; const a = k * 2.4, r = 0.7 + (k % 5) * 0.42, x = Math.cos(a) * r + sin(this.t + k) * 0.06, z = sin(a) * r * 1.1 - 0.3; P.draw('bulb', put(I, x, 0.5 + u * 2.6, z, 0, 0, 0, 2.1 * (1 - u * 0.5)), mix(rgb('#ffd27a'), rgb(CAST[k % 7].col), 0.35), { ...FLAT, alpha: clamp((1 - u) * 3, 0, 1) }) }
  }
}
void between
