import { clamp, lerp } from '../../components/show/clock'
import { put, type Finish, type Mat, type V3 } from '../../components/show/solid3d'
import { between } from '../../components/buddies/painter'
import type { Pen } from '../../components/buddies/body'

/**
 * The band: a bear on drums, a frog on bass, a cat on horn and a bunny on
 * maracas. Every move is worked out from the beat itself, never from how long
 * a frame took, so nobody can drift off it. Bodies and heads are cast.py's.
 */
export interface Mood4 { /** The beat, with the part of the one we're in. */ beat: number; t: number; /** 0 not here, 1 in its place. */ here: number; /** Has lost the beat, 0 to 1. */ lost: number; /** Everybody's last chord, 0 to 1. */ yay: number; calm: boolean; /** Where it looks. */ look: number }
const WHO = ['bear', 'frog', 'cat', 'bun'] as const, SKIN = ['#e9b184', '#a5dba0', '#cdb9f2', '#fff0ea'], PAW = ['#f3c79d', '#bfe8b8', '#e0d2fa', '#ffffff'], INK = ['#5a3a34', '#3a4a48', '#46305e', '#5e3a56'], WHITE = '#ffffff', NO: Finish = { shadow: false }
const { sin, cos, PI } = Math, frac = (x: number) => x - Math.floor(x)
/** A stroke that lands on the beat: 0 at the bottom of the hit, up to 1 between two. `x` is 0 on the hit. */
const stroke = (x: number) => { const f = frac(x); return f < 0.7 ? sin((f / 0.7) * PI / 2) : cos(((f - 0.7) / 0.3) * PI / 2) }
/** Fades out right after a hit. */
export const after = (x: number, quick = 5) => Math.exp(-frac(x) * quick)

/** A place on the front of a head shaped like an egg, facing out of it. */
function face(H: Mat, [a, b, c]: V3, x: number, y: number): Mat {
  const z = c * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)), n = [x / a ** 2, y / b ** 2, z / c ** 2], l = Math.hypot(...n)
  return put(H, x, y, z, -Math.asin(n[1] / l), Math.atan2(n[0], n[2]))
}

/** Draws one player standing at `at`, its instrument with it. */
export function player(P: Pen, i: number, at: Mat, m: Mood4) {
  if (m.here <= 0) return
  const who = WHO[i], frog = i === 1, calm = m.calm, B = calm ? 0 : m.beat, T = calm ? 0 : m.t, lost = m.lost, on = calm ? 0 : 1 - lost, bob = calm ? 0 : (1 - stroke(m.beat)) * 0.07 * on, h = clamp(m.here, 0, 1)
  // It comes on with a leap, and lands with a squash.
  const jump = calm ? 0 : sin(h * PI) * 1.5, land = calm ? 0 : clamp((h - 0.85) / 0.15, 0, 1) * (1 - clamp(m.here - 1, 0, 1)) * 0.2, cheer = calm ? 0 : Math.abs(sin(T * 7 + i)) * 0.26 * m.yay
  const sway = sin(B * PI / 2 + i * 0.8) * 0.07 * on, O = put(at, 0, jump + cheer + lerp(-0.4, 0, h), lerp(-0.9, 0, h)), G = put(O, 0, 0.42 - bob, 0, 0, 0, sway + (calm ? 0 : sin(T * 7 + i) * 0.08 * m.yay), 1 + land + bob * 0.4, 1 - land - bob * 0.5)
  const glad = m.yay > 0.4 && !frog, blink = !calm && (T * 0.9 + i * 1.3) % 4 < 0.12
  P.draw(`${who}Body`, G); for (const k of [-1, 1]) P.draw('paw', put(O, k * 0.2, 0.09, 0.3, 0, 0, 0, 1.05, 0.75, 1.3), PAW[i])
  const nod = i === 2 ? -0.14 * on - 0.25 * m.yay : (1 - stroke(m.beat)) * 0.1 * on, H = put(G, 0, 1.12, 0.05, nod, m.look * 0.3 * on + sin(T * 3) * 0.35 * lost, sin(B * PI / 2 + i) * 0.06 * on + lost * 0.16), R: V3 = frog ? [0.76, 0.52, 0.56] : [0.74, 0.6, 0.56]
  P.draw(`${who}Head`, H)
  if (i === 3) { const f = sin(B * PI * 2) * 0.09 * on; P.draw('bunEar', put(H, -0.24, 0.5, 0, 0, 0, 0.14 + f + lost * 0.7)); P.draw('bunFlop', put(H, 0.24, 0.5, 0, 0, 0, -0.1 - f)) }
  const r = [0.082, 0.1, 0.085, 0.1][i], gap = [0.27, 0.38, 0.29, 0.27][i]
  for (const k of [-1, 1]) {
    const e = frog ? put(H, k * 0.38, 0.42, 0.325, -0.05, k * 0.12) : face(H, R, k * gap, -0.05), lx = lost ? sin(T * 3) : m.look
    if (glad || blink) P.draw('shut', put(e, 0, 0, r * 0.2, 0, 0, glad ? PI : 0, r * 1.05), INK[i], NO)
    else {
      const g = put(e, lx * r * 0.3, 0, 0); P.draw('egg', put(g, 0, 0, 0, 0, 0, 0, r, r * 1.25, r * 0.5), INK[i], NO)
      P.draw('bead', put(g, -r * 0.3, r * 0.45, r * 0.4, 0, 0, 0, r * 0.36, r * 0.38, r * 0.16), WHITE, { glow: 1, shadow: false })
    }
    P.draw('egg', put(face(H, R, k * (frog ? 0.46 : gap + 0.17), frog ? -0.05 : -0.2), 0, 0, 0, 0, 0, 0, 0.09, 0.056, 0.015), i ? '#ffa8bd' : '#ff9f8e', { shine: 0, shadow: false })
    if (lost > 0.3) P.draw('shut', put(frog ? put(H, k * 0.38, 0.62, 0.3) : face(H, R, k * gap, 0.14), 0, 0, 0.01, 0, 0, PI + k * -0.35, 0.065), INK[i], NO)
  }
  if (lost > 0.3) P.draw('egg', put(face(H, R, 0, frog ? -0.1 : -0.24), 0, 0, i ? 0.01 : 0.07, 0, 0, 0, 0.035, 0.045, 0.015), '#6b4260', NO)
  else if (m.yay > 0.3 && i !== 2) P.draw('laugh', put(face(H, R, 0, frog ? -0.08 : -0.21), 0, 0, i ? 0.01 : 0.07, 0, 0, 0, frog ? 0.15 : 0.085), WHITE, NO)
  else if (frog) P.draw('smile', put(face(H, R, 0, -0.02), 0, 0, 0.005, 0, 0, 0, 0.14, 0.09, 0.09), '#6b4260', NO)
  else if (i !== 2 || !on) for (const k of [-1, 1]) P.draw('smile', put(face(H, R, 0, -0.17), k * 0.045, 0, i ? 0.012 : 0.095, 0, 0, 0, 0.055, 0.05, 0.055), '#6b4260', NO)

  // Paws are where the instrument is; one that has lost the beat scratches its head.
  const paw = (k: number, q: V3) => {
    const scratch: V3 = [k * 0.62, 1.42 + sin(T * 16) * 0.05, 0.28], a = k > 0 ? lost : 0, p: V3 = [lerp(q[0], scratch[0], a), lerp(q[1], scratch[1], a), lerp(q[2], scratch[2], a)]
    P.draw('arm', between(G, [k * 0.32, 0.45, 0.06], p, 0.85), SKIN[i]); P.draw('paw', put(G, ...p), PAW[i]); return p
  }
  const up = m.yay
  if (i === 0) {
    const hit = after(B, 6) * on, ch = after(B * 2, 5) * on
    P.draw('kick', put(O, 0, 0.5, 0.98, 0, 0, 0, 1 + hit * 0.05)); P.draw('snare', put(O, -0.72, 0.78, 0.72, 0.15, 0, 0.1, 0.95)); P.draw('stand', put(O, 0.8, 0, 0.66, 0, 0, 0, 1, 1.05, 1)); P.draw('cymbal', put(O, 0.8, 1.06, 0.66, 0.12 + ch * 0.1 * sin(T * 40), 0, -0.12 + ch * 0.12 * cos(T * 37), 0.95), WHITE, { shine: 2 })
    for (const k of [-1, 1]) {
      // Right on 2 and 4, left on every half beat.
      const s = k < 0 ? stroke((B - 1) / 2) : stroke(B * 2) * 0.6, p = paw(k, [k * lerp(0.62, 0.7, up), lerp(0.5 + s * 0.3 * on, 1.35, up), lerp(0.42, 0.3, up)])
      P.draw('stick', put(G, ...p, lerp(1.45 - s * 0.7 * on, 0.1 + sin(T * 12) * 0.3, up), 0, k * 0.1), WHITE)
    }
  } else if (i === 1) {
    const pluck = after(B) * on, L = put(O, 0.44, 0.02, 0.42, 0, -0.22, -0.1 + sway * 0.8 + up * sin(T * 7) * 0.15, 1); P.draw('bass', L)
    paw(1, [0.5, 1.02 + sin(Math.floor(B) * 2.1) * 0.12 * on, 0.44]); paw(-1, [lerp(0.2 + pluck * 0.12, -0.7, up), lerp(0.36 + pluck * 0.05, 1.3, up), lerp(0.62, 0.3, up)])
  } else if (i === 2) {
    // A stab on 1 and 3; the horn lifts with it.
    const blow = after(B / 2, 3) * on, lift = 0.08 + blow * 0.3 + up * 0.5, M = put(G, 0, 0.95 - lost * 0.35, 0.62, -lift + lost * 0.9, 0, 0, 1 + blow * 0.1); P.draw('horn', M, WHITE, { shine: 2 })
    paw(-1, [-0.13, 0.82 - lost * 0.35 + lift * 0.25, 0.86]); paw(1, [0.13, 0.86 - lost * 0.3 + lift * 0.2, 0.84])
  } else for (const k of [-1, 1]) {
    const s = stroke(B * 2 + (k > 0 ? 0.5 : 0)), p = paw(k, [k * 0.62, lerp(0.62 + s * 0.24 * on, 1.4, up), 0.42]); P.draw('maraca', put(G, ...p, 0.5 - s * 0.3 * on, 0, k * -0.35 + sin(T * 14) * 0.3 * up), k < 0 ? '#ff9db5' : '#8fd6b4')
  }
}
