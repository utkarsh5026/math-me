import { CAST } from '../../components/DollarPieces'
import { clamp, ease } from '../../components/show/clock'
import { I, mul, put, type Mat, type Mood, type V3 } from '../../components/show/solid3d'
import { BOOK_CAM, type P3 } from './villagePlace'
import { FLAT, lerp, mix, NOSH, rgb, sin, SolidVillage, WHITE, type Pen } from './villageSolid'
import { ROOF_ORDER } from './villageShow'

/**
 * A pop-up book, open on a bed, read by a small lamp. A house out of debt
 * stands up straight with a light behind its paper windows. In debt it sinks
 * back into the page, the way a pop-up does when the book begins to close.
 */
const PH = 0.48, PD = 0.46, PT = 0.74, STEEP = Math.atan2(PT - PH, PD / 2), S = 1.1, BACK = -0.2
/** How far a house leans back when its owner is in debt (a quarter turn is flat). */
const SUNK = 1.1
const DAY: Mood = { sun: [0.5, 0.45, 0.36], sky: [0.62, 0.62, 0.62], floor: [0.8, 0.74, 0.66], top: rgb('#7db6ac'), low: rgb('#9fcabd'), light: [0.55, 1, 0.75] }
const EVE: Mood = { sun: [0.5, 0.36, 0.26], sky: [0.36, 0.34, 0.4], floor: [0.52, 0.42, 0.4], top: rgb('#5a6f77'), low: rgb('#7f8f8c'), light: [0.55, 1, 0.75] }
const NIGHT: Mood = { sun: [0.2, 0.14, 0.11], sky: [0.35, 0.26, 0.26], floor: [0.4, 0.27, 0.22], top: rgb('#4f3148'), low: rgb('#7d4c50'), light: [0.4, 1, 0.6] }
const between = (a: Mood, b: Mood, k: number): Mood => ({ sun: mix(a.sun, b.sun, k), sky: mix(a.sky, b.sky, k), floor: mix(a.floor, b.floor, k), top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), light: mix(a.light, b.light, k) })

export class PaperVillage extends SolidVillage {
  constructor(edges: readonly (readonly [number, number])[], money: readonly number[]) { super(edges, money, BOOK_CAM); this.thin = 0.2; this.lay = -0.2; this.cloth = '#fff3c9'; this.fold = money.map(m => (m >= 0 ? 0 : 1)); this.speed = money.map(() => 0) }
  protected ink = { card: '#ffffff', text: '#3a2f4f', owe: '#c03a2b', oweCard: '#ffe4dc' }
  /** 0 standing, 1 sunk. It springs, so a house that stands up goes a little too far first. */
  private fold: number[]; private speed: number[]
  override update(dt: number) {
    super.update(dt); const h = Math.min(dt, 1 / 30)
    this.homes.forEach((q, v) => { const to = this.sum ? 0.6 : q.m >= 0 ? 0 : 1; if (this.pi.calm) { this.fold[v] = to; return } this.speed[v] += ((to - this.fold[v]) * 150 - this.speed[v] * 13) * h; this.fold[v] = clamp(this.fold[v] + this.speed[v] * h, -0.12, 1.08) })
  }
  private lean2(v: number) { const a = this.fold[v] * SUNK - this.homes[v].dip * 1.6; return [Math.cos(a), sin(a) * 0.3] }
  /** The house's own space: what is up in it leans back as it folds. */
  private space(v: number): Mat { const [x, z] = this.at[v], [c, s] = this.lean2(v), m = new Float32Array([1, 0, 0, 0, 0, c, -s, 0, 0, 0, 1, 0, 0, 0, 0, 1]); return mul(put(I, x, 0.02, z + BACK + this.fold[v] * 0.08, 0, this.fold[v] * (v % 2 ? 0.09 : -0.09), 0, S), m) }
  private inHouse(v: number, x: number, y: number, z: number): P3 { const m = this.space(v); return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] }
  override patch(v: number, k: number): P3 { const n = ROOF_ORDER[k % 9], u = 0.075 + Math.floor(n / 3) * 0.135, up = 0.03 + Math.floor(k / 9) * 0.02; return this.inHouse(v, ((n % 3) - 1) * 0.205 + 0.13, PT - u * sin(STEEP) + up * Math.cos(STEEP), u * Math.cos(STEEP) + up * sin(STEEP)) }
  override chimney(v: number): P3 { return this.inHouse(v, v % 2 ? -0.24 : 0.24, PT + 0.12, -0.08) }
  override coin(v: number, k: number): P3 { const p = super.coin(v, k); return [p[0] + 0.03, p[1] - 0.02, p[2] + 0.02] }
  override stand(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.44, 0.02, z + 0.53] }
  protected mood(): Mood {
    const k = this.dusk, m = k < 0.5 ? between(DAY, EVE, k * 2) : between(EVE, NIGHT, k * 2 - 1)
    return { ...m, lamps: this.homes.flatMap((h, v) => { const on = h.lit * lerp(0.25, 1.15, k) + h.glow * 0.4; if (on < 0.05) return []; const [x, z] = this.at[v]; return [{ at: [x + 0.2, 0.3, z + 0.34] as V3, colour: [1.4 * on, 0.95 * on, 0.5 * on] as V3, reach: 1.2 }] }) }
  }
  protected override person(P: Pen, v: number) {
    // Cut out of card: everyone has a white edge, and is printed on the back too, for the twirls of the dance.
    super.person({ draw: (s, m, c, f) => { if (/^vil|^mitt|^hat[0134567]/.test(s)) { const q = mul(m, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), k = s === 'mitt' ? 1.5 : 1.13, cy = s.startsWith('vil') ? 0.36 : 0; P.draw(s, mul(q, new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, 0.5, 0, 0, cy * (1 - k), -0.16, 1])), '#ffffff', { shine: 0.05 }); if (this.done) P.draw(s, mul(m, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 0, 0, -0.32, 1])), c, f) } P.draw(s, m, c, f) } }, v)
  }
  protected world(P: Pen) {
    const T = this.pi.calm ? 0 : this.t, night = clamp(this.dusk * 2 - 0.6, 0, 1), matt = { shine: 0.04 }
    P.draw('blanket', I, mix(rgb('#5fa39a'), rgb('#74465a'), this.dusk), { shine: 0 }); P.draw('cover', I, WHITE, { shine: 0.3 }); P.draw('leaves', I, WHITE, matt); P.draw('page', I, WHITE, matt)
    // The back of the page: hills, clouds and a sun that stand up by themselves.
    const sway = (i: number) => sin(T * 0.9 + i) * 0.02
    P.draw('pHills', put(I, 0, 0, -2.62, -0.1, 0, 0, 0.98, 1.1, 1), mix(rgb('#a8d5b5'), rgb('#6f7f93'), this.dusk), matt); P.draw('pHills', put(I, 0, 0, -2.44, -0.08, 0, 0, -0.98, 0.62, 1), mix(rgb('#c9e3a8'), rgb('#8a8f92'), this.dusk), matt)
    for (const [i, x, y, s] of [[0, -2.0, 0.55, 1.1], [1, 1.85, 0.66, 1.25]] as const) P.draw('pCloud', put(I, x + sway(i) * 3, y, -2.36, -0.1, 0, sway(i), s), mix(rgb('#ffffff'), rgb('#cdb6cc'), this.dusk), matt)
    for (const [a, b] of this.edges) { const [ax, az] = this.at[a], [bx, bz] = this.at[b], dx = bx - ax, dz = bz - az, long = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), m = put(I, (ax + bx) / 2, 0.004, (az + bz) / 2, 0, yaw); P.draw('strip', put(m, 0, 0, 0, 0, 0, 0, 0.4, 1, long - 1), '#f0c98f', { shine: 0.02, shadow: false }); const many = Math.round((long - 1.35) / 0.2); for (let k = 0; k < many; k++) P.draw('dash', put(m, 0, 0.008, (k - (many - 1) / 2) * 0.2), '#ffffff', { shine: 0, shadow: false }) }
    this.garden(P, night)
    this.at.forEach(([x, z], v) => { P.draw('spot', put(I, x, 0.008, z), mix(rgb('#fff4dc'), rgb(CAST[v].col), 0.3), matt); this.house(P, v); this.person(P, v); if (this.nudge === v) P.draw('hintRing', put(I, x, 0.04, z, 0, 0, 0, 1 + sin(T * 5) * 0.02), '#ffb300', { glow: 0.8, shadow: false }) })
    this.coins(P); if (this.done) this.lights(P)
  }
  private house(P: Pen, v: number) {
    const h = this.homes[v], M = this.space(v), T = this.pi.calm ? 0 : this.t, { lit } = h, col = CAST[v].col, side = CAST[v].side, matt = { shine: 0.04 }, dim = lerp(0.84, 1, lit)
    P.draw('pFront', M, [dim, dim * 0.985, dim * 0.95], matt); P.draw('pSide', M, [dim, dim, dim], matt)
    const roof = mix(mix(rgb(col), rgb('#a79aa6'), 0.62), rgb(col), lit)
    P.draw('pRoof', M, roof, matt); P.draw('pRows', M, mix(roof, rgb(side), 0.55), { shine: 0, shadow: false }); P.draw('pTrim', M, mix(rgb(side), rgb('#8d8490'), 1 - lit), matt)
    P.draw('pChim', put(M, v % 2 ? -0.24 : 0.24, PT - 0.02, -0.05), mix(rgb(side), rgb('#8d8490'), 1 - lit), matt)
    const fire = mix(rgb('#6a5f72'), rgb('#ffdc78'), lit * (0.95 + sin(T * 5 + v) * 0.04)), F = { shine: 0, glow: lit * 0.9, shadow: false }
    P.draw('pPane', M, fire, F)
    P.draw('pDoor', put(M, 0.24 - 0.085, 0, PD / 2 + 0.014, 0, -h.door * 2.1), mix(rgb(side), rgb('#8d8490'), (1 - lit) * 0.7), matt)
    if (lit > 0.05) P.draw('spill', put(I, this.at[v][0] + 0.24 * S, 0.026, this.at[v][1] + BACK + (PD / 2) * S + 0.02, 0, 0, 0, 1.1 + h.door * 0.5, 1, 0.7 + h.door * 0.5), '#ffe39a', { glow: 1, alpha: lit * lerp(0.2, 0.5, this.dusk) + h.glow * 0.2, shadow: false, shine: -1 })
    if (!this.sum) { const a0 = this.patch(v, 1), b0 = this.patch(v, 7), pitch = Math.atan2(a0[1] - b0[1], b0[2] - a0[2]); h.patches.forEach((born, i) => { const p = this.patch(v, i), a = this.age(born), slap = a < 0.16 ? lerp(2.1, 1, a / 0.16) : 1; P.draw('patch', put(I, p[0], p[1], p[2], pitch, 0, ((i * 37) % 7 - 3) * 0.03, 1.15 * slap), this.cloth, { shine: 0.02, glow: 0.1 }) }) }
    // The smoke is paper too: three little clouds on their way up.
    if (lit > 0.3) { const c = this.chimney(v); for (let i = 0; i < 3; i++) { const u = this.pi.calm ? 0.2 + i * 0.28 : (T * 0.28 + i / 3 + v * 0.17) % 1, k = Math.min(1, u * 5) * Math.min(1, (1 - u) * 4); P.draw('pCloud', put(I, c[0] + sin(u * 5 + v) * 0.05 + u * 0.1, c[1] - 0.02 + u * 0.55, c[2] + 0.02, this.lay, 0, sin(u * 6) * 0.15, (0.13 + u * 0.2) * k * lit), mix(rgb('#ffffff'), rgb('#e9cfd8'), this.dusk), NOSH) } }
  }
  private garden(P: Pen, night: number) {
    const cam = this.cam.deep, matt = { shine: 0.04 }, n = this.n - 1, green = ['#7cc39a', '#a3cf7f', '#5fb0a0']
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.22, x = clamp(Math.cos(a) * 3.1, -2.75, 2.75), z = clamp(sin(a) * 3.2 * cam, -2.3, 2.9); if (Math.abs(x) < 0.5 && z > 2) continue; if (this.at.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.95 || (Math.abs(px - x) < 0.8 && z > pz && z < pz + 1.5))) continue; P.draw('pTree', put(I, x, 0.01, z, -0.05, 0.5 + i, sin((this.pi.calm ? 0 : this.t) * 1.1 + i) * 0.03, 0.85 + (i % 3) * 0.12), mix(rgb(green[i % 3]), rgb('#77788c'), night * 0.5), matt) }
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a) * 1.06, z = sin(a) * 1.06 * cam; for (const k of [0, 1, 2]) P.draw('pFlower', put(I, x + (k - 1) * 0.15, 0.014, z + (k % 2) * 0.11, 0, k + i, 0, 0.9 + (k % 2) * 0.3), ['#ff9db5', '#ffffff', '#ffc98a'][(i + k) % 3], matt) }
  }
  private lights(P: Pen) {
    const e = this.done!, calm = this.pi.calm; let i = 0
    if (e.stars >= 2) for (const [a, b] of this.edges) { const [ax, az] = this.at[a], [bx, bz] = this.at[b], long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const u = 0.74 + ((long - 1.48) * k) / 3, q = calm ? 1 : clamp((e.t - 0.3 - i++ * 0.03) * 5, 0, 1); P.draw('pFlower', put(I, ax + ux * u - uz * 0.24 * s, 0.04, az + uz * u + ux * 0.24 * s, 0, k, 0, q * 0.9), mix(rgb('#ffe7a0'), rgb(CAST[(k + a) % 7].col), 0.3), FLAT) } }
    // Paper stars go up on threads, and stay.
    if (e.stars === 3) for (let k = 0; k < 16; k++) { const u = calm ? 1 : ease(clamp((e.t - 0.9 - k * 0.07) / 0.9, 0, 1)); if (!u) continue; const x = ((k * 0.377) % 1 - 0.5) * 5.4, z = -1.9 + ((k * 0.61) % 1) * 2.2, y = u * (1.15 + (k % 4) * 0.28); P.draw('spark4', put(I, x, y + sin(this.t * 2 + k) * 0.03, z, -0.3, 0, sin(this.t * 1.4 + k) * 0.25, 1.05), mix(rgb('#fff0a8'), rgb(CAST[k % 7].col), 0.25), FLAT) }
  }
}
