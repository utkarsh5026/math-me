import { castPainter } from './buddies/painter'
import { CAST } from './DollarPieces'
import { BOOK_CAM, farOf, FOV, type P3 } from './dollarPlace'
import { ROLL_S, ROOF_ORDER, Village, type VillageScene } from './dollarVillage'
import { clamp, ease, lerp } from './show/clock'
import { copyTo, I, Lens, mix, mul, put, rgb, turnY, type Finish, type Mat, type Mood, type Painter, type Solid, type V3 } from './show/solid3d'

/**
 * The Dollar Game's village as a pop-up book, open on a bed and read by a small
 * lamp. Everything in it is cut from card and was made in Blender
 * (src/lab/blender/village.py). A house out of debt stands up straight with a
 * light behind its paper windows. In debt it sinks back into the page, the way
 * a pop-up does when the book begins to close. What happens, and when, is in
 * dollarVillage.ts.
 */
export interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }
const WHITE = '#ffffff', INK = '#33214f', FLAT: Finish = { shine: -1, glow: 1, shadow: false }, NOSH: Finish = { shadow: false }
const sin = Math.sin
const PH = 0.48, PD = 0.46, PT = 0.74, STEEP = Math.atan2(PT - PH, PD / 2), S = 1.1, BACK = -0.2
/** How far a house leans back when its owner is in debt (a quarter turn is flat). */
const SUNK = 1.1
const DAY: Mood = { sun: [0.5, 0.45, 0.36], sky: [0.62, 0.62, 0.62], floor: [0.8, 0.74, 0.66], top: rgb('#7db6ac'), low: rgb('#9fcabd'), light: [0.55, 1, 0.75] }
const EVE: Mood = { sun: [0.5, 0.36, 0.26], sky: [0.36, 0.34, 0.4], floor: [0.52, 0.42, 0.4], top: rgb('#5a6f77'), low: rgb('#7f8f8c'), light: [0.55, 1, 0.75] }
const NIGHT: Mood = { sun: [0.2, 0.14, 0.11], sky: [0.35, 0.26, 0.26], floor: [0.4, 0.27, 0.22], top: rgb('#4f3148'), low: rgb('#7d4c50'), light: [0.4, 1, 0.6] }

/** The blanket in the dark theme; then how much the villagers lean back, so their faces show from above, and how deep they are: they are cut from card. */
const EVENING = rgb('#9a6f72'), LAY = -0.2, THIN = 0.2, CLOTH = '#fff3c9'
/** Each villager: the middle of its face and how round it is there (half width, height, depth), its top, how far apart its eyes are, how big and how tall, and its mouth. */
const WHO: { y: number; r: V3; top: number; gap: number; eye: number; tall: number; lip: number }[] = [
  { y: 0.37, r: [0.3, 0.31, 0.27], top: 0.645, gap: 0.105, eye: 0.05, tall: 1.2, lip: 0.05 },
  { y: 0.38, r: [0.33, 0.33, 0.25], top: 0.6, gap: 0.125, eye: 0.042, tall: 1, lip: 0.062 },
  { y: 0.5, r: [0.235, 0.37, 0.22], top: 0.77, gap: 0.1, eye: 0.04, tall: 1.15, lip: 0.04 },
  { y: 0.45, r: [0.25, 0.24, 0.24], top: 0.64, gap: 0.095, eye: 0.052, tall: 1.35, lip: 0.045 },
  { y: 0.3, r: [0.33, 0.25, 0.28], top: 0.545, gap: 0.14, eye: 0.045, tall: 1.05, lip: 0.07 },
  { y: 0.44, r: [0.29, 0.26, 0.26], top: 0.68, gap: 0.115, eye: 0.054, tall: 1.3, lip: 0.04 },
  { y: 0.43, r: [0.28, 0.33, 0.25], top: 0.69, gap: 0.11, eye: 0.043, tall: 1.1, lip: 0.055 },
]
/** A place on the front of a round body, facing straight out. */
function onEgg(p: Mat, cy: number, [a, b, c]: V3, x: number, y: number, outBy = 0): Mat {
  const z = c * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)), n = [x / a ** 2, y / b ** 2, z / c ** 2], l = Math.hypot(...n)
  return put(p, x + (n[0] / l) * outBy, cy + y + (n[1] / l) * outBy, z + (n[2] / l) * outBy, -Math.asin(n[1] / l), Math.atan2(n[0], n[2]))
}
/** One light on its way to another. */
const fade = (a: Mood, b: Mood, k: number): Mood => ({ sun: mix(a.sun, b.sun, k), sky: mix(a.sky, b.sky, k), floor: mix(a.floor, b.floor, k), top: mix(a.top, b.top, k), low: mix(a.low, b.low, k), light: mix(a.light, b.light, k) })

export class DollarBook extends Village {
  constructor(s: VillageScene) { super(s, BOOK_CAM) }
  private readonly lens = new Lens()
  /** 0 standing, 1 sunk. It springs, so a house that stands up goes a little too far first. */
  private readonly fold: number[] = []; private readonly speed: number[] = []
  private folded(v: number) { return this.fold?.[v] ?? (this.homes[v].m >= 0 ? 0 : 1) }
  override update(dt: number) {
    super.update(dt); const h = Math.min(dt, 1 / 30)
    this.homes.forEach((q, v) => { const to = this.sum ? 0.6 : q.m >= 0 ? 0 : 1; if (this.pi.calm) { this.fold[v] = to; this.speed[v] = 0; return } const f = this.folded(v), s = (this.speed[v] ?? 0) + ((to - f) * 150 - (this.speed[v] ?? 0) * 13) * h; this.speed[v] = s; this.fold[v] = clamp(f + s * h, -0.12, 1.08) })
  }
  private lean2(v: number) { const a = this.folded(v) * SUNK - this.homes[v].dip * 1.6; return [Math.cos(a), sin(a) * 0.3] }
  /** The house's own space: what is up in it leans back as it folds. */
  private space(v: number): Mat { const [x, z] = this.at[v], [c, s] = this.lean2(v), m = new Float32Array([1, 0, 0, 0, 0, c, -s, 0, 0, 0, 1, 0, 0, 0, 0, 1]); return mul(put(I, x, 0.02, z + BACK + this.folded(v) * 0.08, 0, this.folded(v) * (v % 2 ? 0.09 : -0.09), 0, S), m) }
  private inHouse(v: number, x: number, y: number, z: number): P3 { const m = this.space(v); return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] }
  override patch(v: number, k: number): P3 { const n = ROOF_ORDER[k % 9], u = 0.075 + Math.floor(n / 3) * 0.135, up = 0.03 + Math.floor(k / 9) * 0.02; return this.inHouse(v, ((n % 3) - 1) * 0.205 + 0.13, PT - u * sin(STEEP) + up * Math.cos(STEEP), u * Math.cos(STEEP) + up * sin(STEEP)) }
  override chimney(v: number): P3 { return this.inHouse(v, v % 2 ? -0.24 : 0.24, PT + 0.12, -0.08) }
  override coin(v: number, k: number): P3 { const p = super.coin(v, k); return [p[0] + 0.03, p[1] - 0.02, p[2] + 0.02] }
  override stand(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.44, 0.02, z + 0.53] }
  private mood(): Mood {
    const k = this.dusk, m = k < 0.5 ? fade(DAY, EVE, k * 2) : fade(EVE, NIGHT, k * 2 - 1)
    return { ...m, lamps: this.homes.flatMap((h, v) => { const on = h.lit * lerp(0.25, 1.15, k) + h.glow * 0.4; if (on < 0.05) return []; const [x, z] = this.at[v]; return [{ at: [x + 0.2, 0.3, z + 0.34] as V3, colour: [1.4 * on, 0.95 * on, 0.5 * on] as V3, reach: 1.2 }] }) }
  }
  private person(P: Pen, v: number) {
    // Cut out of card: everyone has a white edge, and is printed on the back too, for the twirls of the dance.
    this.body({ draw: (s, m, c, f) => { if (/^vil|^mitt|^hat[0134567]/.test(s)) { const q = mul(m, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), k = s === 'mitt' ? 1.5 : 1.13, cy = s.startsWith('vil') ? 0.36 : 0; P.draw(s, mul(q, new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, 0.5, 0, 0, cy * (1 - k), -0.16, 1])), '#ffffff', { shine: 0.05 }); if (this.done) P.draw(s, mul(m, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 0, 0, -0.32, 1])), c, f) } P.draw(s, m, c, f) } }, v)
  }
  private world(P: Pen) {
    const T = this.pi.calm ? 0 : this.t, night = clamp(this.dusk * 2 - 0.6, 0, 1), matt = { shine: 0.04 }
    P.draw('blanket', I, this.dusk < 0.5 ? mix(rgb('#5fa39a'), EVENING, this.dusk * 2) : mix(EVENING, rgb('#74465a'), this.dusk * 2 - 1), { shine: 0 }); P.draw('cover', I, WHITE, { shine: 0.3 }); P.draw('leaves', I, WHITE, matt); P.draw('page', I, WHITE, matt)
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
    if (!this.sum) { const a0 = this.patch(v, 1), b0 = this.patch(v, 7), pitch = Math.atan2(a0[1] - b0[1], b0[2] - a0[2]); h.patches.forEach((born, i) => { const p = this.patch(v, i), a = this.age(born), slap = a < 0.16 ? lerp(2.1, 1, a / 0.16) : 1; P.draw('patch', put(I, p[0], p[1], p[2], pitch, 0, ((i * 37) % 7 - 3) * 0.03, 1.15 * slap), CLOTH, { shine: 0.02, glow: 0.1 }) }) }
    // The smoke is paper too: three little clouds on their way up.
    if (lit > 0.3) { const c = this.chimney(v); for (let i = 0; i < 3; i++) { const u = this.pi.calm ? 0.2 + i * 0.28 : (T * 0.28 + i / 3 + v * 0.17) % 1, k = Math.min(1, u * 5) * Math.min(1, (1 - u) * 4); P.draw('pCloud', put(I, c[0] + sin(u * 5 + v) * 0.05 + u * 0.1, c[1] - 0.02 + u * 0.55, c[2] + 0.02, LAY, 0, sin(u * 6) * 0.15, (0.13 + u * 0.2) * k * lit), mix(rgb('#ffffff'), rgb('#e9cfd8'), this.dusk), NOSH) } }
  }
  private garden(P: Pen, night: number) {
    const cam = this.cam.deep, matt = { shine: 0.04 }, n = this.n - 1, green = ['#7cc39a', '#a3cf7f', '#5fb0a0']
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.22, x = clamp(Math.cos(a) * 3.1, -2.75, 2.75), z = clamp(sin(a) * 3.2 * cam, -2.3, 2.9); if (Math.abs(x) < 0.5 && z > 2) continue; if (this.at.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.95 || (Math.abs(px - x) < 0.8 && z > pz && z < pz + 1.5))) continue; P.draw('pTree', put(I, x, 0.01, z, -0.05, 0.5 + i, sin((this.pi.calm ? 0 : this.t) * 1.1 + i) * 0.03, 0.85 + (i % 3) * 0.12), mix(rgb(green[i % 3]), rgb('#77788c'), night * 0.5), matt) }
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a) * 1.06, z = sin(a) * 1.06 * cam; for (const k of [0, 1, 2]) P.draw('pFlower', put(I, x + (k - 1) * 0.15, 0.014, z + (k % 2) * 0.11, 0, k + i, 0, 0.9 + (k % 2) * 0.3), ['#ff9db5', '#ffffff', '#ffc98a'][(i + k) % 3], matt) }
  }
  private lights(P: Pen) {
    const e = this.done!, calm = this.pi.calm; let i = 0
    if (e.stars >= 2) for (const [a, b] of this.edges) { const [ax, az] = this.at[a], [bx, bz] = this.at[b], long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const u = 0.78 + ((long - 1.56) * k) / 2, q = calm ? 1 : clamp((e.t - 0.3 - i++ * 0.03) * 5, 0, 1); P.draw('pFlower', put(I, ax + ux * u - uz * 0.24 * s, 0.04, az + uz * u + ux * 0.24 * s, 0, k, 0, q * 0.9), mix(rgb('#ffe7a0'), rgb(CAST[(k + a) % 7].col), 0.3), FLAT) } }
    // Paper stars go up on threads, and stay.
    if (e.stars === 3) for (let k = 0; k < 16; k++) { const u = calm ? 1 : ease(clamp((e.t - 0.9 - k * 0.07) / 0.9, 0, 1)); if (!u) continue; const x = ((k * 0.377) % 1 - 0.5) * 5.4, z = -1.9 + ((k * 0.61) % 1) * 2.2, y = u * (1.15 + (k % 4) * 0.28); P.draw('spark4', put(I, x, y + sin(this.t * 2 + k) * 0.03, z, -0.3, 0, sin(this.t * 1.4 + k) * 0.25, 1.05), mix(rgb('#fff0a8'), rgb(CAST[k % 7].col), 0.25), FLAT) }
  }

  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const q = this.cam, aspect = w / h, near = this.done?.stars === 3 && !this.pi.calm ? ease(clamp((this.done.t - 1) / 1.6, 0, 1)) : 0
    // Room in front for the sum.
    const room = this.sum ? (this.pi.calm ? 1 : ease(clamp(this.sum.t / 0.5, 0, 1))) : 0
    this.lens.look([q.at[0], q.at[1], q.at[2] + room * 0.42], -this.lean[0] * 0.3, q.pitch - this.lean[1] * 0.16 + near * 0.12, farOf(q, aspect) * (1 - near * 0.08 + room * 0.08), FOV, aspect)
    this.world(P); const W = c.canvas.width, H = c.canvas.height; P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
    this.signs(c, w, h, { card: '#ffffff', text: '#3a2f4f', owe: '#c03a2b', oweCard: '#ffe4dc' }, p => { const s = this.lens.see(p); return [s.x * w, s.y * h] })
  }
  // ---------- villagers ----------
  private body(P: Pen, v: number) {
    // Card has no side: they only half turn to look, and their eyes do the rest. A whole turn is for the dance.
    const f = this.folk[v], yaw = this.done ? f.yaw : clamp(f.yaw, -0.5, 0.5), K = WHO[v], { t } = this, calm = this.pi.calm, T = calm ? 0 : t, face = this.feels(v), up = this.rise(v), sad = face === 'worried' || face === 'cry', sq = f.sq + (up > 0.02 ? 0.06 : 0) + sin(T * 2.1 + v) * 0.008, col = CAST[v].col, glad = face === 'rich' || face === 'free' || face === 'win'
    const shiver = face === 'cry' && !calm ? sin(T * 34) * 0.006 * +((T + v) % 1.5 < 0.5) : 0, droop = sad ? 0.05 : 0, faded = this.rests === v ? 0.3 : 1, tint = mix(rgb(col), [0.72, 0.68, 0.72], 1 - faded)
    const B = put(put(I, f.x + shiver, 0.035 + up, f.z, LAY * (1 - 0.35 * droop)), 0, 0, 0, droop, yaw, f.roll + (face === 'rich' && !calm ? sin(T * 2.6) * 0.05 : 0), 1 - sq * 0.6, 1 + sq, THIN)
    P.draw(`vil${v}`, B, tint, { shine: 0.3, glow: this.dusk * 0.3 })
    const at = (x: number, y: number, o = 0) => onEgg(B, K.y, K.r, x, y, o), eye = K.eye * (face === 'got' ? 1.18 : 1)
    for (const s of [-1, 1]) {
      const e = at(s * K.gap, 0.03 - droop * 0.3, 0.004)
      if (glad || face === 'yawn' || face === 'give' || this.blinking(v)) P.draw('shut', put(e, 0, 0, 0.006, 0, 0, glad ? Math.PI : 0, eye * 1.15), INK, NOSH)
      else {
        const q = put(e, f.lx * eye * 0.4, f.ly * eye * 0.34, 0)
        P.draw('egg', put(q, 0, 0, 0, 0, 0, 0, eye, eye * K.tall, eye * 0.42), INK, NOSH)
        P.draw('bead', put(q, -eye * 0.3, eye * 0.46, eye * 0.34, 0, 0, 0, eye * 0.38, eye * 0.4, eye * 0.16), WHITE, FLAT); P.draw('bead', put(q, eye * 0.34, -eye * 0.48, eye * 0.32, 0, 0, 0, eye * 0.18), WHITE, FLAT)
      }
      if (sad) P.draw('egg', put(at(s * K.gap, 0.03 + eye * K.tall + 0.032, 0.006), 0, 0, 0, 0, 0, -s * 0.5, 0.034, 0.0095, 0.008), INK, NOSH)
      P.draw('egg', put(at(s * (K.gap + K.eye * 1.55), -0.035, 0.001), 0, 0, 0, 0, 0, 0, 0.04, 0.025, 0.006), glad || face === 'got' ? '#ff7f9f' : '#ff9cb0', { shine: 0, shadow: false })
    }
    const lip = at(0, -0.05 - droop * 0.2, 0.004), W = K.lip
    if (glad) P.draw('laugh', put(lip, 0, 0.012, 0, 0, 0, 0, W * 1.25), WHITE, NOSH)
    else if (face === 'got' || face === 'yawn') P.draw('egg', put(lip, 0, -0.01, 0, 0, 0, 0, W * (face === 'yawn' ? 0.62 : 0.5), W * (face === 'yawn' ? 0.8 : 0.62), 0.012), '#7a2f4c', NOSH)
    else P.draw('smile', put(lip, 0, sad ? -W * 0.62 : W * 0.6, 0, 0, 0, sad ? Math.PI : 0, W * (sad ? 0.72 : face === 'calm' ? 0.7 : 1), W * (face === 'calm' ? 0.5 : 0.8), W), INK, NOSH)
    // One tear, never more.
    if (face === 'cry') { const k = calm ? 0.3 : (T * 0.6 + v * 0.3) % 1; P.draw('egg', put(at(K.gap + 0.01, -0.03 - k * 0.09, 0.012), 0, 0, 0, 0, 0, 0, 0.017 * (1 - k * 0.4), 0.025 * (1 - k * 0.4), 0.012), '#8fe0ff', { shine: 1, shadow: false }) }
    const a = f.arms, wave = f.arms > 0.5 && !calm ? sin(T * 15 + v) * 0.04 : 0
    for (const s of [-1, 1]) P.draw('mitt', put(B, s * (K.r[0] + lerp(-0.01, 0.07, a)), lerp(K.y - 0.17, K.y + 0.16, a) + wave * s, lerp(0.1, 0.06, a) + (face === 'give' ? 0.12 : 0)), tint, { shine: 0.3 })
    this.hat(P, B, v, tint)
  }
  private hat(P: Pen, B: Mat, v: number, tint: V3) {
    const K = WHO[v], side = mix(rgb(CAST[v].side), tint, 0.12), late = this.pi.calm ? 0 : clamp(this.folk[v].sv * 0.02, -0.12, 0.12), top = (x = 0, z = 0, y = 0) => put(B, x, K.top + y + late * 0.4, z, -late, 0, 0, 1)
    if (v === 0) P.draw('hat0', put(top(0, 0.03), 0, 0, 0, 0.1, 0, 0.06), '#ff7fa8', { shine: 0.3 })
    else if (v === 1) P.draw('hat1', put(top(), 0, 0, 0, -0.06, 0, 0, 1.08), side, { shine: 0.3 })
    else if (v === 2) P.draw('hat2', onEgg(B, K.y, K.r, 0, 0.03, 0.026), '#3c3f6e', { shine: 0.9 })
    else if (v === 3) P.draw('hat3', put(top(0.1, 0.06, -0.045), 0, 0, 0, 0.15, 0.2, -0.35, 1.2), '#fff3f8', { shine: 0.2 })
    else if (v === 4) P.draw('hat4', put(top(0, 0, -0.02), 0, 0, 0, -0.06, 0, 0, 1.0), side, { shine: 0.1 })
    else if (v === 5) P.draw('hat5', put(top(0, 0.01), 0, 0, 0, 0, 0, 0, 1.15), side, { shine: 0.35 })
    else { const m = put(top(0.05, 0, -0.01), 0, 0, 0, -0.06, 0, -0.16, 0.92); P.draw('hat6', m, '#57486f', { shine: 0.4 }); P.draw('band6', m, '#ffb13d', { shine: 0.3 }) }
  }
  // ---------- money ----------
  private age(born: number) { return this.pi.calm ? 9 : this.t - born }
  private coins(P: Pen) {
    if (this.sum) this.addUp(P); else this.homes.forEach((h, v) => h.coins.forEach((born, k) => { const a = this.age(born), p = this.coin(v, k), b = a < 0.25 ? sin((a / 0.25) * Math.PI) * 0.06 : 0; P.draw('coin', put(I, p[0], p[1] + b, p[2], 0.12, ((k * 29) % 5 - 2) * 0.1, 0, 1.18), WHITE, { shine: 1 }) }))
    for (const r of this.rollers) { if (!r.left) continue; const { p, yaw, turn, flat } = this.way(r, clamp((this.t - r.at) / ROLL_S, 0, 1)), m = put(I, p[0], p[1], p[2], 0, yaw, lerp(Math.PI / 2, 0, flat), lerp(1.35, 1, flat)); P.draw('coin', mul(m, turnY(-turn)), WHITE, { shine: 1, glow: 0.12 }) }
    for (const q of this.loose) {
      const k = q.t / q.life
      if (q.k === 'patch') P.draw('patch', put(I, q.at[0], q.at[1], q.at[2], 0.7 + q.t * 5, q.spin, q.t * 3, 1.25 * (1 - k * k)), CLOTH, { shine: 0.05 })
      else if (q.k === 'dust') P.draw('puffy', put(I, q.at[0], q.at[1], q.at[2], 0, q.spin, 0, 0.05 + k * 0.09), mix(rgb('#fff6e6'), rgb('#a08a94'), 0.2), { alpha: 0.6 * (1 - k), shadow: false })
      else P.draw('star', put(I, q.at[0], q.at[1], q.at[2], 0, 0, k * 4, 0.055 * (1 - k * k)), mix(rgb('#ffe58a'), rgb(CAST[q.who].col), 0.35), FLAT)
    }
  }
  private addUp(P: Pen) {
    const s = this.sum!, pulse = this.pi.calm ? 1 : 1 + sin(this.t * 5) * 0.06
    s.coins.forEach((_, k) => { const q = this.inSum(0, k); if (!q.gone) P.draw('coin', put(I, q.p[0], q.p[1], q.p[2], 0.55, 0, 0, 1.1), WHITE, { shine: 1, glow: q.left ? 0.2 : 0 }) })
    s.patches.forEach((_, k) => { const q = this.inSum(1, k); if (!q.gone) P.draw('patch', put(I, q.p[0], q.p[1], q.p[2], 0.55, 0, 0, q.left ? 1.9 * pulse : 1.3), q.left ? '#ff8f86' : CLOTH, { shine: 0.05, glow: q.left ? 0.35 : 0 }) })
  }
}
