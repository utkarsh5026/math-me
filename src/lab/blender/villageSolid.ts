import { between, castPainter } from '../../components/buddies/painter'
import { CAST, fmt } from '../../components/DollarPieces'
import { clamp, ease, lerp } from '../../components/show/clock'
import { copyTo, I, Lens, mix, mul, put, rgb, turnY, type Finish, type Mat, type Mood, type Painter, type Solid, type V3 } from '../../components/show/solid3d'
import { farOf, FOV, type Cam } from './villagePlace'
import { TAG, Village } from './villageShow'

/** What the two villages made in Blender share: the villagers, the money, the camera and the signs. */
export interface Pen { draw(s: Solid, m: Mat, c?: V3 | string, f?: Finish): void }
export const WHITE = '#ffffff', INK = '#33214f', FLAT: Finish = { shine: -1, glow: 1, shadow: false }, NOSH: Finish = { shadow: false }
const sin = Math.sin, cos = Math.cos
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
export const shade = (c: string, k: number): V3 => { const q = rgb(c); return k < 1 ? [q[0] * k, q[1] * k, q[2] * k] : mix(q, [1, 1, 1], k - 1) }

export abstract class SolidVillage extends Village {
  protected readonly lens = new Lens()
  /** How much the villagers lean back, so their faces show from above, how big they are, and how deep (paper ones are thin). */
  protected lay = -0.3; protected big = 1; protected thin = 1
  protected abstract world(P: Pen): void
  protected abstract mood(): Mood
  /** The colours of a name tag. */
  protected abstract ink: { card: string; text: string; owe: string; oweCard: string }
  override draw(c: CanvasRenderingContext2D, w: number, h: number) {
    const P = castPainter(); if (!P) return
    const q: Cam = this.cam, aspect = w / h, near = this.done?.stars === 3 && !this.pi.calm ? ease(clamp((this.done.t - 1) / 1.6, 0, 1)) : 0
    // Room in front for the sum.
    const room = this.sum ? (this.pi.calm ? 1 : ease(clamp(this.sum.t / 0.5, 0, 1))) : 0
    this.lens.look([q.at[0], q.at[1], q.at[2] + room * 0.42], -this.lean[0] * 0.3, q.pitch - this.lean[1] * 0.16 + near * 0.12, farOf(q, aspect) * (1 - near * 0.08 + room * 0.08), FOV, aspect)
    this.world(P); const W = c.canvas.width, H = c.canvas.height; P.flush(this.lens, W, H, this.mood()); copyTo(c, P as unknown as Painter, W, H, w, h)
    this.signs(c, w, h)
  }
  // ---------- villagers ----------
  protected person(P: Pen, v: number) {
    const f = this.folk[v], K = WHO[v], { t } = this, calm = this.pi.calm, T = calm ? 0 : t, face = this.feels(v), up = this.rise(v), sad = face === 'worried' || face === 'cry', sq = f.sq + (up > 0.02 ? 0.06 : 0) + sin(T * 2.1 + v) * 0.008, col = CAST[v].col, glad = face === 'rich' || face === 'free' || face === 'win'
    const shiver = face === 'cry' && !calm ? sin(T * 34) * 0.006 * +((T + v) % 1.5 < 0.5) : 0, droop = sad ? 0.05 : 0, faded = this.rests === v ? 0.55 : 1, tint = mix(rgb(col), [0.72, 0.68, 0.72], 1 - faded)
    const B = put(put(I, f.x + shiver, 0.035 + up, f.z, this.lay * (1 - 0.35 * droop)), 0, 0, 0, droop, f.yaw, f.roll + (face === 'rich' && !calm ? sin(T * 2.6) * 0.05 : 0), this.big * (1 - sq * 0.6), this.big * (1 + sq), this.big * this.thin)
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
  protected age(born: number) { return this.pi.calm ? 9 : this.t - born }
  protected coins(P: Pen) {
    if (this.sum) { this.addUp(P); return }
    this.homes.forEach((h, v) => h.coins.forEach((born, k) => { const a = this.age(born), p = this.coin(v, k), b = a < 0.25 ? sin((a / 0.25) * Math.PI) * 0.06 : 0; P.draw('coin', put(I, p[0], p[1] + b, p[2], 0.12, ((k * 29) % 5 - 2) * 0.1, 0, 1.18), WHITE, { shine: 1 }) }))
    for (const r of this.rollers) { if (!r.left) continue; const { p, yaw, turn, flat } = this.way(r, clamp((this.t - r.at) / 0.42, 0, 1)), m = put(I, p[0], p[1], p[2], 0, yaw, lerp(Math.PI / 2, 0, flat), lerp(1.35, 1, flat)); P.draw('coin', mul(m, turnY(-turn)), WHITE, { shine: 1, glow: 0.12 }) }
    for (const q of this.loose) {
      const k = q.t / q.life
      if (q.k === 'patch') P.draw('patch', put(I, q.at[0], q.at[1], q.at[2], 0.7 + q.t * 5, q.spin, q.t * 3, 1.25 * (1 - k * k)), this.cloth, { shine: 0.05 })
      else if (q.k === 'dust') P.draw('puffy', put(I, q.at[0], q.at[1], q.at[2], 0, q.spin, 0, 0.05 + k * 0.09), mix(rgb('#fff6e6'), rgb('#a08a94'), 0.2), { alpha: 0.6 * (1 - k), shadow: false })
      else P.draw('star', put(I, q.at[0], q.at[1], q.at[2], 0, 0, k * 4, 0.055 * (1 - k * k)), mix(rgb('#ffe58a'), rgb(CAST[q.who].col), 0.35), FLAT)
    }
  }
  protected cloth = '#fff0d2'
  private addUp(P: Pen) {
    const s = this.sum!, pulse = this.pi.calm ? 1 : 1 + sin(this.t * 5) * 0.06
    s.coins.forEach((_, k) => { const q = this.inSum(0, k); if (!q.gone) P.draw('coin', put(I, q.p[0], q.p[1], q.p[2], 0.55, 0, 0, 1.1), WHITE, { shine: 1, glow: q.left ? 0.2 : 0 }) })
    s.patches.forEach((_, k) => { const q = this.inSum(1, k); if (!q.gone) P.draw('patch', put(I, q.p[0], q.p[1], q.p[2], 0.55, 0, 0, q.left ? 1.9 * pulse : 1.3), q.left ? '#ff8f86' : this.cloth, { shine: 0.05, glow: q.left ? 0.35 : 0 }) })
  }
  // ---------- signs ----------
  /** Drawn flat over the picture, so they are always sharp: who it is and, if wanted, how much. */
  protected signs(c: CanvasRenderingContext2D, w: number, h: number) {
    const px = Math.max(12, w * 0.034), fade = this.done ? clamp(1 - (this.done.t - 0.5) * 2, 0, 1) : this.sum ? clamp(1 - this.sum.t * 2, 0, 1) : 1; if (fade <= 0) return
    c.save(); c.textBaseline = 'middle'; c.globalAlpha = fade
    this.homes.forEach((q, v) => {
      const s = this.lens.see(this.tag(v)), owes = q.m < 0, name = CAST[v].name, sum = this.figures ? fmt(q.m) : ''
      c.font = `600 ${px * 0.86}px Fredoka, sans-serif`; const a = c.measureText(name).width; c.font = `700 ${px * 1.12}px Fredoka, sans-serif`; const b = sum ? c.measureText(sum).width + px * 0.34 : 0, W = a + b + px * 0.95, H = Math.max(17, w * TAG), X = clamp(s.x * w - W / 2, 3, w - W - 3), Y = Math.min(s.y * h - H / 2, h - H - 3)
      c.fillStyle = owes && sum ? this.ink.oweCard : this.ink.card; c.beginPath(); c.roundRect(X, Y, W, H, H / 2); c.fill()
      if (this.nudge === v) { c.strokeStyle = '#ffb300'; c.lineWidth = 3; c.stroke() }
      c.fillStyle = owes && sum ? this.ink.owe : this.ink.text; c.textAlign = 'left'; c.font = `600 ${px * 0.86}px Fredoka, sans-serif`; c.fillText(name, X + px * 0.47, Y + H * 0.53)
      if (sum) { c.font = `700 ${px * 1.12}px Fredoka, sans-serif`; c.fillText(sum, X + px * 0.47 + a + px * 0.34, Y + H * 0.53) }
    })
    c.restore()
  }
}
export { between, lerp, mix, rgb, sin, cos }
