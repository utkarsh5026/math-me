import { clamp, ease, lerp } from '../components/show/clock'
import { cut, I, mix, put, rgb, spun, type V3 } from '../components/show/solid3d'
import { ARM, SWEETS, WHITE, type Pen, type PiBody } from '../components/buddies/body'
import { ground, SPOT, type Scene } from '../components/buddies/scenes'

/**
 * Ten more idle scenes for Home's hill, as drafts in the lab (/lab/scenes).
 * They are the ideas under "Next" in docs/characters/README.md, each a list of
 * cues like the seven on Home, plus the few things it carries, drawn from the
 * models Home already ships and the painter's own round shapes, so none of them
 * costs a byte more to download. None of them is in Home's rotation: that waits
 * for Kirti's pick, and then the chosen ones move into SCENES in
 * src/components/buddies/scenes.ts.
 *
 * The rule they keep: the two know each other, and neither does anything the
 * other doesn't notice. Every scene starts and ends with Pi in its place and Ip
 * gone, and never starts with reduced motion (HomeShow sees to that).
 */

const [X, Z] = SPOT, OFF = 3.6, REST = 0.18
/** 0 before `a`, 1 after `a + d`, eased in between. */
const k01 = (t: number, a: number, d: number) => ease(clamp((t - a) / d, 0, 1))
const inside = (t: number, a: number, b: number) => t >= a && t < b
/** The same made-up number every time for the same question. */
const rnd = (i: number, j = 0) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
const mixV = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
/** From a to b, with a hop of `high` on the way. */
const arc = (a: V3, b: V3, k: number, high: number): V3 => { const p = mixV(a, b, k); return [p[0], p[1] + Math.sin(k * Math.PI) * high, p[2]] }
/** A pop into being: a little past full size, then back. */
const pop = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.sin(k * Math.PI * 0.75) / Math.sin(Math.PI * 0.75))

/** A point given from the middle of a body's head, turned the way it faces. */
const world = (b: PiBody, l: V3): V3 => { const [x, y, z] = b.at, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [x + l[0] * c + l[2] * s, y + l[1], z - l[0] * s + l[2] * c] }
/** Where a hand ends up when it reaches for `at`: an arm is only so long (body.ts). */
const reach = (side: 1 | -1, at: V3): V3 => { const root: V3 = [side * 0.19, -0.6, 0.04], d = [at[0] - root[0], at[1] - root[1], at[2] - root[2]], fit = Math.min(1, ARM / (Math.hypot(d[0], d[1], d[2]) || 1)); return [root[0] + d[0] * fit, root[1] + d[1] * fit, root[2] + d[2] * fit] }
/** Puts a hand on something, or takes it away. */
const hold = (b: PiBody, at: V3 | null, side: 1 | -1 = 1) => { b.grab = at ? { side, at, k: 0.28 } : null }
/** Where the hand that holds something is just now, or in front of it if nothing is held. */
const handOf = (b: PiBody): V3 => (b.grab ? world(b, reach(b.grab.side, b.grab.at)) : world(b, [0, -0.45, 0.45]))
/** The height of the middle of a head standing on the grass there. */
const stand = (x: number, z: number) => ground(x, z) + 1.04

// ---------- shapes of their own, made by the painter (solid3d.ts) ----------

/** A stick from -1 to 1 along y, 1 wide. */
const ROD = spun('lab-rod', [[0, -1], [1, -1], [1, 1], [0, 1]], true)
const LEAF = cut('lab-leaf', Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return [Math.cos(a) * 0.6, Math.sin(a) * 0.3 * (1 - Math.cos(a) * 0.25)] as const }), 0.025)
/** A paper dart, flat, nose up its own y. */
const DART = cut('lab-dart', [[0, 0.36], [0.23, -0.2], [0.05, -0.11], [0, -0.14], [-0.05, -0.11], [-0.23, -0.2]], 0.01)
const PLATE = spun('lab-cake', [[0, 0], [0.96, 0], [1, 0.08], [1, 0.9], [0.92, 1], [0, 1]])
/** A biscuit broken in two, not quite down the middle: each piece drawn round its own middle. */
const CRACK: readonly (readonly [number, number])[] = [[-0.05, 0.3], [-0.09, 0.16], [-0.03, 0.04], [-0.1, -0.1], [-0.05, -0.3]]
const halfOf = (big: boolean) => {
  const R = 0.3, edge: [number, number][] = [], n = 14, top = Math.atan2(CRACK[0][1], CRACK[0][0]), low = Math.atan2(CRACK[4][1], CRACK[4][0])
  // The big piece goes from the top of the crack round the right; the small one round the left.
  for (let i = 0; i <= n; i++) { const a = big ? lerp(top, low + (low < top ? 0 : -Math.PI * 2), i / n) : lerp(low, top + (top < low ? Math.PI * 2 : 0), i / n); edge.push([Math.cos(a) * R, Math.sin(a) * R]) }
  const pts = [...edge, ...(big ? [...CRACK].reverse() : CRACK).slice(1, -1)] as [number, number][], mid = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
  return { solid: cut(big ? 'lab-biscuit-big' : 'lab-biscuit-small', pts.map(p => [p[0] - mid[0], p[1] - mid[1]] as const), 0.035), mid }
}
const BIG = halfOf(true), SMALL = halfOf(false)

const dot = (P: Pen, p: V3, r: number, c: string, f?: Parameters<Pen['draw']>[3]) => P.draw('orb', put(I, p[0], p[1], p[2], 0, 0, 0, r), c, f)
/** A stick between two points. */
const rod = (P: Pen, a: V3, b: V3, r: number, c: string) => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1e-6
  P.draw(ROD, put(I, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.acos(clamp(d[1] / L, -1, 1)), Math.atan2(d[0], d[2]), 0, r, L / 2, r), c)
}
/** A string of little beads, sagging between two points. */
const string = (P: Pen, a: V3, b: V3, sag: number, c = '#fff6e8') => { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 22)); for (let i = 0; i <= n; i++) { const k = i / n, p = mixV(a, b, k); dot(P, [p[0], p[1] - Math.sin(k * Math.PI) * sag, p[2]], 0.014, c, { shadow: false }) } }
const FLY = { shadow: false, glow: 1 } as const

// ---------- 1. Kite ----------

const SKY: V3 = [0.15, 1.3, -0.5]
const kiteAt = (t: number, head: V3): V3 => {
  const fly: V3 = [SKY[0] + Math.sin(t * 0.9) * 0.28, SKY[1] + Math.sin(t * 1.7) * 0.1, SKY[2] + Math.cos(t * 0.7) * 0.12], away: V3 = [2.5, 2.35, -2.4]
  if (t < 8.8) return mixV(head, fly, k01(t, 0.7, 1.5))
  if (t < 10.8) return mixV(fly, away, k01(t, 8.8, 2))
  return mixV(away, head, k01(t, 10.8, 1.4))
}
const kite: Scene = {
  name: 'kite', label: 'Kite', secs: 14,
  pi: [[0, X, Z, 'wait', REST], [0.7, X, Z, 'aha', 0.3], [1.8, X, Z, 'happy', 0.5], [4.2, X, Z, 'wait', 0.8], [5.4, X, Z, 'think', 0.85], [6.1, X, Z, 'happy', 0.9], [9, X, Z, 'shock', 0.7], [10, X, Z, 'sad', 0.6], [11.3, X, Z, 'aha', 0.3], [12.3, X, Z, 'proud', 0.6], [13.3, X, Z, 'wait', REST], [14, X, Z]],
  ip: [[0, OFF, 0.3, 'plot'], [3.4, OFF, 0.3], [4.6, 0.35, 0.35, 'cheeky', -0.9], [5.3, 0.35, 0.35, 'shy', -0.9], [7, 0.35, 0.35, 'star', -0.3], [8.8, 0.35, 0.35, 'hello', -0.9], [9.3, 0.35, 0.35, 'oops', -0.6], [11.6, 0.35, 0.35, 'shy', -0.9], [12.6, 0.35, 0.35, 'cheeky', 0.5], [13.9, OFF, 0.3]],
  bare: t => t > 0.7 && t < 12.2,
  eye: t => (inside(t, 0.8, 12.3) ? kiteAt(t, [X, 0.98, Z]) : null),
  act(t, pi, ip) { hold(pi, inside(t, 0.8, 6.7) ? [0.3, -0.05, 0.38] : null); hold(ip, inside(t, 6.5, 8.8) ? [0.32, -0.05, 0.38] : null) },
  draw(P, t, pi, ip) {
    if (t < 0.7 || t > 12.2) return
    const head: V3 = add(pi.at, [0, 0.98, 0]), k = kiteAt(t, head), up = k01(t, 0.7, 1.5) * (1 - k01(t, 10.8, 1.4)), tail = add(k, [0, -0.3 * (1 + up), 0])
    P.draw('goldPi', put(I, k[0], k[1], k[2], 0, Math.sin(t * 1.3) * 0.4, Math.sin(t * 2.1) * 0.25, 1 + up * 0.8), WHITE, { shadow: false, glow: 0.45 })
    // Three bows on its tail, swinging.
    for (let i = 1; i <= 3; i++) dot(P, add(tail, [Math.sin(t * 3 - i) * 0.08 * i, -i * 0.16 * up, 0]), 0.045 * up, SWEETS[i], { shadow: false, glow: 0.3 })
    // The string: Pi's, then Ip's, then nobody's.
    const by = t < 6.5 ? handOf(pi) : t < 7 ? mixV(handOf(pi), handOf(ip), k01(t, 6.5, 0.5)) : t < 8.8 ? handOf(ip) : null
    if (by) string(P, by, tail, 0.18)
    else if (t < 11.6) string(P, tail, add(tail, [Math.sin(t * 2) * 0.25, -0.7, 0]), 0)
  },
}

// ---------- 2. Rain ----------

const cloudAt = (t: number): V3 => [lerp(-4.4, -0.45, k01(t, 0, 2)) + lerp(0, 4.8, k01(t, 10.2, 2.4)), 1.35, -0.3]
const PUDDLE: V3 = [0.1, ground(0.1, 0.65) + 0.01, 0.65]
const leafAt = (pi: PiBody): V3 => add(pi.at, [0.08, 0.95, 0.06])
const rain: Scene = {
  name: 'rain', label: 'Rain', secs: 13.6, when: 'day',
  pi: [[0, X, Z, 'wait', REST], [1, X, Z, 'think', 0.3], [2.2, X, Z, 'shock', 0.3], [2.8, X, Z, 'aha', 0.2], [3.4, X, Z, 'proud', 0.4], [5.2, X, Z, 'wait', 0.8], [6.8, X, Z, 'shock', 0.9], [7.4, X, Z, 'sulk', 0.7], [8.4, X, Z, 'giggle', 0.8], [10.6, X, Z, 'happy', 0.2], [12.4, X, Z, 'wait', REST], [13.4, X, Z]],
  ip: [[0, OFF, 0.5, 'plot'], [3.8, OFF, 0.5], [5, 0.6, 0.55, 'plot', -1.2], [6, 0.6, 0.55, 'party', -0.6], [6.6, 0.1, 0.65, 'giggle', -0.5], [7.6, 0.1, 0.65, 'giggle', -0.9], [9, 0.1, 0.65, 'happy', -0.6], [10.6, 0.1, 0.65, 'star', 0], [11.4, 0.1, 0.65, 'cheeky', 0.6], [12.8, OFF, 0.5]],
  eye: t => (t < 2.6 || inside(t, 10.2, 11.4) ? cloudAt(t) : inside(t, 5, 6) ? PUDDLE : null),
  act(t, pi, ip) {
    hold(pi, inside(t, 2.8, 8.6) ? [0.15, -0.1, 0.3] : null)
    // The jump into the puddle.
    if (inside(t, 6, 6.6)) ip.home = [ip.home[0], ip.home[1] + Math.sin(((t - 6) / 0.6) * Math.PI) * 0.55, ip.home[2]]
  },
  draw(P, t, pi, ip) {
    const c = cloudAt(t), wet = k01(t, 2, 0.6) * (1 - k01(t, 10.2, 0.4)), leafUp = k01(t, 2.8, 0.5) * (1 - k01(t, 8.6, 0.6)), L = leafAt(pi), H = handOf(pi)
    P.draw('cloud', put(I, c[0], c[1], c[2], 0, 0, 0, 0.72), mix(rgb('#ffffff'), rgb('#aab4cc'), wet), { shadow: false })
    // The rain, stopping on the leaf while Pi holds it up.
    if (wet > 0) for (let i = 0; i < 44; i++) {
      const x = c[0] + (rnd(i) - 0.5) * 2, z = c[2] + 0.3 + (rnd(i, 1) - 0.5) * 1.4, q = (t * 1.7 + rnd(i, 2)) % 1, y = lerp(c[1] - 0.2, ground(x, z), q)
      if (leafUp > 0.5 && Math.hypot(x - L[0], z - L[2]) < 0.55 && y < L[1]) continue
      if (rnd(i, 3) < wet) P.draw('egg', put(I, x, y, z, 0, 0, 0, 0.016, 0.065, 0.016), '#9fd3ff', { shadow: false, glow: 0.2 })
    }
    if (leafUp > 0) {
      const at = mixV(H, L, leafUp), fall = k01(t, 8.6, 0.6)
      P.draw(LEAF, put(I, at[0], at[1] - fall * 0.5, at[2], -Math.PI / 2 + 0.25, 0.3, Math.sin(t * 2) * 0.05, 0.75 + leafUp * 0.25), '#86d39a')
      rod(P, H, at, 0.02, '#5fae72')
    }
    const r = 0.42 * k01(t, 3, 2) * (1 - k01(t, 12, 1.4))
    if (r > 0) P.draw('orb', put(I, PUDDLE[0], PUDDLE[1], PUDDLE[2], 0, 0, 0, r, 0.012, r * 0.7), '#8fc8f0', { shine: 1, shadow: false })
    // The splash, most of it on Pi.
    if (inside(t, 6.6, 7.6)) for (let i = 0; i < 26; i++) {
      const k = (t - 6.6) / 0.9, a = rnd(i, 4) * Math.PI * 2, far = 0.4 + rnd(i, 5) * (i < 12 ? 1.4 : 0.6), way = i < 12 ? Math.PI : a
      if (k < 1) dot(P, [PUDDLE[0] + Math.cos(way) * far * k + Math.cos(a) * 0.1, PUDDLE[1] + Math.sin(k * Math.PI) * (0.5 + rnd(i, 6) * 0.5), PUDDLE[2] + Math.sin(a) * far * k * 0.5], 0.035 * (1 - k * 0.5), '#aee0ff', { shadow: false, glow: 0.25 })
    }
    // Soaked: drips from both of them until they've shaken it off.
    if (inside(t, 6.9, 12.4)) for (const b of [pi, ip]) for (let i = 0; i < 5; i++) {
      const q = (t * 1.3 + rnd(i, b === pi ? 7 : 8)) % 1, [x, y, z] = b.at, dx = (rnd(i, 9) - 0.5) * 0.8
      dot(P, [x + dx, lerp(y - 0.2 - Math.abs(dx) * 0.3, y - 1.05, q), z + 0.35], 0.022 * (1 - q * 0.5), '#aee0ff', { shadow: false, glow: 0.2 })
    }
  },
}

// ---------- 3. Hide and seek ----------

const SAPLING: V3 = [0.8, ground(0.8, -0.15), -0.15]
const hide: Scene = {
  name: 'hide', label: 'Hide and seek', secs: 14,
  pi: [[0, X, Z, 'wait', REST], [1.8, X, Z, 'happy', 0.8], [2.6, X, Z, 'wait', 3.1], [5.2, X, Z, 'think', 0.2], [5.9, X, Z, 'think', -0.7], [6.8, X, Z, 'think', 0.9], [7.4, X, Z, 'aha', 0.9], [7.9, X, Z, 'point', 0.9], [8.9, X, Z, 'giggle', 0.8], [11.2, X, Z, 'happy', 0.5], [12.6, X, Z, 'wait', REST], [13.6, X, Z]],
  ip: [[0, OFF, 0.4, 'plot'], [0.4, OFF, 0.4], [1.6, 0.2, 0.4, 'hello', -0.9], [2.8, 0.2, 0.4, 'plot', 0.9], [3.6, 0.8, -0.5, 'cheeky', 0], [5.4, 0.8, -0.5, 'shy', 0], [7.6, 0.8, -0.5, 'shock', -0.3], [8.2, 0.8, -0.5, 'oops', -0.4], [8.8, 0.9, -0.5, 'fume', -0.4], [9.8, 0.9, -0.5], [10.4, 0.3, 0.35, 'giggle', -0.8], [11.6, 0.3, 0.35, 'cheeky', -0.2], [12.8, OFF, 0.4]],
  draw(P, t, pi) {
    // A tree much too thin to hide anybody, which grows for the game and goes when it's over.
    const s = pop(clamp((t - 0.2) / 0.6, 0, 1)) * (1 - k01(t, 12.8, 0.5))
    if (s > 0) {
      const [x, y, z] = SAPLING, top: V3 = [x, y + 1.35 * s, z]
      rod(P, [x, y, z], top, 0.045 * s, '#b98a5e')
      dot(P, add(top, [0, 0.12 * s, 0]), 0.26 * s, '#9ad9a0'); dot(P, add(top, [-0.17 * s, -0.04 * s, 0.05]), 0.16 * s, '#aee6b3'); dot(P, add(top, [0.16 * s, 0.02 * s, 0.04]), 0.15 * s, '#8fd19a')
    }
    // Pi counts, one sparkle for each number.
    for (const [i, at] of [[0, 3], [1, 3.9], [2, 4.8]] as const) { const k = (t - at) / 0.8; if (k > 0 && k < 1) P.draw('glint', put(I, pi.at[0] - 0.3 + i * 0.3, pi.at[1] + 0.95 + k * 0.3, pi.at[2], 0, 0, t * 2, 0.16 * Math.sin(k * Math.PI)), '#fff0a8', FLY) }
  },
}

// ---------- 4. Snowballs ----------

const PILE: V3 = [0.5, ground(0.5, 0.62), 0.62]
const ROWS: readonly V3[] = [[-0.16, 0.15, 0], [0, 0.15, 0.02], [0.16, 0.15, 0], [-0.08, 0.41, 0], [0.08, 0.41, 0], [0, 0.66, 0]]
const snow: Scene = {
  name: 'snow', label: 'Snowballs', secs: 15,
  pi: [[0, X, Z, 'wait', REST], [2, X, Z, 'cross', 0.9], [3.8, X, Z, 'think', 0.9], [5.2, X, Z, 'shock', 0.9], [6, X, Z, 'aha', 0.6], [6.8, X, Z, 'point', 0.9], [7.8, X, Z, 'giggle', 0.7], [9.4, X, Z, 'proud', 0.3], [11, X, Z, 'shock', 0.8], [11.8, X, Z, 'happy', 0.8], [13.4, X, Z, 'wait', REST], [14.4, X, Z]],
  ip: [[0, OFF, 0.35, 'plot'], [0.3, OFF, 0.35], [1.5, 1.1, 0.35, 'plot', -0.6], [5.5, 1.1, 0.35, 'gloat', -0.9], [7.7, 1.1, 0.35, 'shock', -0.9], [8.3, 1.1, 0.35, 'dizzy', -0.3], [9.8, 1.1, 0.35, 'sulk', -0.6], [10.9, 1.1, 0.35, 'fume', -0.9], [11.9, 1.1, 0.35, 'giggle', -0.8], [13, 1.1, 0.35, 'cheeky', 0.5], [14.4, OFF, 0.35]],
  eye: t => (inside(t, 6.9, 7.7) ? arc([X + 0.3, 0, Z + 0.3], add(PILE, ROWS[1]), (t - 6.9) / 0.7, 0.7) : null),
  act(t, pi, ip) { hold(ip, inside(t, 1.7, 5.3) ? [-0.25, -0.55, 0.4] : null, -1); hold(pi, inside(t, 6.1, 6.95) ? [0.32, -0.25, 0.42] : null) },
  draw(P, t, pi, ip) {
    const fade = k01(t, 0, 1) * (1 - k01(t, 13.6, 1.2))
    for (let i = 0; i < 36; i++) {
      const y = 2.3 - ((t * 0.32 + rnd(i, 1) * 3.6) % 3.6), x = -2.6 + rnd(i) * 5.2 + Math.sin(t * 0.6 + i) * 0.25, z = -1.5 + rnd(i, 2) * 2.5
      if (y > ground(x, z)) dot(P, [x, y, z], 0.024 * fade, WHITE, { shadow: false, glow: 0.35 })
    }
    const hit = 7.6, mound = ip.at
    ROWS.forEach((o, i) => {
      const grow = pop(clamp((t - 1.8 - i * 0.6) / 0.35, 0, 1)), at = add(PILE, o)
      if (t < hit) { if (grow > 0) dot(P, at, 0.15 * grow, WHITE, { shine: 0.2 }) }
      else if (t < hit + 0.4) dot(P, arc(at, add(mound, [(i - 2.5) * 0.08, -0.5, 0.2]), (t - hit) / 0.4, 0.35), 0.15, WHITE, { shine: 0.2 })
    })
    // Pi's one snowball.
    if (inside(t, 6.1, hit)) dot(P, t < 6.9 ? handOf(pi) : arc(handOf(pi), add(PILE, ROWS[1]), (t - 6.9) / 0.7, 0.7), 0.11, WHITE, { shine: 0.2 })
    // The whole pile on Ip, up to its chin, and the snowball that did it on top.
    const heap = pop(clamp((t - hit - 0.3) / 0.3, 0, 1)) * (1 - k01(t, 10.9, 0.25))
    if (heap > 0) { P.draw('orb', put(I, mound[0], mound[1] - 0.58, mound[2] + 0.05, 0, 0, 0, 0.68 * heap, 0.6 * heap, 0.58 * heap), WHITE, { shine: 0.2 }); dot(P, add(mound, [0.05, 0.62, 0]), 0.1 * heap, WHITE) }
    if (inside(t, 10.9, 11.8)) for (let i = 0; i < 14; i++) { const k = (t - 10.9) / 0.9, a = i * 0.45; dot(P, [mound[0] + Math.cos(a) * k * 0.9, mound[1] - 0.5 + Math.sin(k * Math.PI) * 0.6 + Math.sin(a) * 0.1, mound[2] + Math.sin(a) * k * 0.5], 0.07 * (1 - k), WHITE, { shadow: false }) }
  },
}

// ---------- 5. Paper plane ----------

const LOOP: V3 = [-0.2, 1.05, -0.4]
const planeAt = (t: number, hand: V3, top: V3): V3 => {
  const lap = (u: number): V3 => { const a = Math.PI * 0.85 - u * Math.PI * 4; return [LOOP[0] + Math.cos(a) * 1.5, LOOP[1] + Math.sin(u * Math.PI * 4) * 0.22 - u * 0.15, LOOP[2] + Math.sin(a) * 1.05] }
  if (t < 1.6) return hand
  if (t < 2.2) return mixV(hand, lap(0), k01(t, 1.6, 0.6))
  if (t < 7.6) return lap((t - 2.2) / 5.4)
  return mixV(lap(1), top, k01(t, 7.6, 0.6))
}
const plane: Scene = {
  name: 'plane', label: 'Paper plane', secs: 12.8,
  pi: [[0, X, Z, 'wait', REST], [0.5, X, Z, 'aha', 0.2], [1, X, Z, 'happy', 0.4], [1.6, X, Z, 'point', 0.7], [2.6, X, Z, 'star', 0.3], [5, X, Z, 'wait', 0.6], [8.2, X, Z, 'giggle', 0.8], [9.8, X, Z, 'happy', 0.8], [11.4, X, Z, 'wait', REST], [12.4, X, Z]],
  ip: [[0, OFF, 0.35, 'wait'], [3.6, OFF, 0.35], [4.8, 0.55, 0.35, 'think', -0.4], [6.2, 0.55, 0.35, 'star', -0.2], [8.2, 0.55, 0.35, 'shock', 0], [9, 0.55, 0.35, 'proud', -0.5], [10.2, 0.55, 0.35, 'cheeky', -0.9], [10.8, 0.55, 0.35], [12.2, OFF, 0.35]],
  eye: t => (inside(t, 1, 8.3) ? planeAt(t, [X + 0.3, 0, Z + 0.4], [0.55, 0.6, 0.35]) : null),
  act(t, pi) { hold(pi, inside(t, 0.8, 1.7) ? [0.3, 0, 0.4] : null) },
  draw(P, t, pi, ip) {
    if (t < 0.8) return
    const top = add(ip.at, [0.02, 0.62, 0]), p = planeAt(t, handOf(pi), top), q = planeAt(t + 0.03, handOf(pi), top), landed = t >= 8.2
    const yaw = landed ? 1.2 : Math.atan2(q[0] - p[0], q[2] - p[2]), climb = landed ? 0.15 : Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2]) || 1e-6)
    P.draw(DART, put(I, p[0], p[1], p[2], Math.PI / 2 - climb, yaw, 0, 0.9), '#f4f8ff', { shine: 0.1 })
  },
}

// ---------- 6. Fireflies ----------

const GLYPH: readonly (readonly [number, number])[] = [[-0.55, 0.32], [-0.33, 0.36], [-0.11, 0.37], [0.11, 0.37], [0.33, 0.36], [0.55, 0.4], [-0.27, 0.12], [-0.29, -0.12], [-0.33, -0.36], [0.24, 0.12], [0.25, -0.14], [0.34, -0.36]]
const PI_AT: V3 = [-0.35, 1.2, -0.3], CAUGHT = [1.8, 3.6, 5.4]
/** Where the nth firefly is, before Pi lets them go. The first three come to Pi's hands; the one Ip jumps at gets away. */
const wander = (i: number, t: number): V3 => {
  const s: V3 = i === 0 ? [-2.2, 0.6, 0] : i === 1 ? [0.2, 1.2, -0.6] : i === 2 ? [1.6, 0.25, 0.6] : [Math.cos(i * 2.4) * 2.6, 0.2 + rnd(i) * 1.6, -1 + rnd(i, 1) * 1.6]
  return [s[0] + Math.sin(t * 1.3 + i) * 0.3, s[1] + Math.sin(t * 2.1 + i * 2) * 0.15, s[2] + Math.cos(t * 1.1 + i) * 0.2]
}
const fireflyAt = (i: number, t: number, hands: V3): V3 => {
  const free = wander(i, t), home: V3 = [PI_AT[0] + GLYPH[i][0], PI_AT[1] + GLYPH[i][1], PI_AT[2]], cupped = add(hands, [Math.sin(t * 3 + i * 2) * 0.05, 0.05 + Math.sin(t * 4 + i) * 0.03, Math.cos(t * 3 + i * 2) * 0.04])
  let p = free
  if (i < 3) {
    const got = CAUGHT[i], near = i === 1 && t < got ? mixV(free, [0.55, 0.78, 0.5], k01(t, 2.2, 0.7)) : free
    p = t < got - 0.8 ? near : t < got ? mixV(near, cupped, k01(t, got - 0.8, 0.8)) : cupped
  }
  if (t > 6.8) p = mixV(p, home, k01(t, i < 3 ? 6.8 : 7.2, 1.8))
  if (t > 12) { const a = i * 0.52; p = add(p, [Math.cos(a) * k01(t, 12, 1.2) * 2.4, Math.sin(a) * k01(t, 12, 1.2) * 1.2, 0]) }
  return p
}
const HANDS = (pi: PiBody) => world(pi, reach(1, [0.12, -0.35, 0.45]))
const fireflies: Scene = {
  name: 'fireflies', label: 'Fireflies', secs: 14.4, when: 'night',
  pi: [[0, X, Z, 'wait', REST], [1.2, X, Z, 'love', 0.3], [2, X, Z, 'happy', 0.2], [3.4, X, Z, 'shock', 0.7], [3.8, X, Z, 'love', 0.2], [5.6, X, Z, 'happy', 0.3], [6.5, X, Z, 'hello', 0.8], [7.6, X, Z, 'star', 0.4], [9.2, X, Z, 'proud', 0.5], [10.4, X, Z, 'love', 0.6], [12.4, X, Z, 'wait', REST], [13.6, X, Z]],
  ip: [[0, OFF, 0.3, 'wait'], [0.8, OFF, 0.3], [2.2, 0.45, 0.35, 'plot', -0.5], [3, 0.45, 0.35, 'party', -0.3], [3.6, 0.45, 0.35, 'oops', -0.6], [4.3, 0.45, 0.35, 'sulk', -0.8], [7.6, 0.45, 0.35, 'shock', -0.3], [8.4, 0.45, 0.35, 'star', -0.3], [10.4, 0.45, 0.35, 'love', -0.5], [12.2, 0.45, 0.35, 'cheeky', 0.6], [13.6, OFF, 0.3]],
  eye: t => (t < 5.6 ? fireflyAt(t < 2 ? 0 : t < 3.8 ? 1 : 2, t, [X, -0.3, Z + 0.45]) : inside(t, 6.8, 12) ? PI_AT : null),
  act(t, pi, ip) {
    hold(pi, inside(t, 1.4, 6.6) ? [0.12, -0.35, 0.45] : null)
    if (inside(t, 2.9, 3.4)) ip.home = [ip.home[0], ip.home[1] + Math.sin(((t - 2.9) / 0.5) * Math.PI) * 0.35, ip.home[2]]
  },
  draw(P, t, pi) {
    const hands = HANDS(pi), on = k01(t, 0, 0.8) * (1 - k01(t, 12.6, 0.8))
    for (let i = 0; i < GLYPH.length; i++) {
      // The nine others join only when the first three are let go.
      const show = i < 3 ? on : k01(t, 6.9, 0.6) * on
      if (show <= 0) continue
      const p = fireflyAt(i, t, hands), glow = (0.75 + Math.abs(Math.sin(t * 2.3 + i * 1.7)) * 0.35) * show
      dot(P, p, 0.034 * glow, '#fff3a0', FLY); dot(P, p, 0.1 * glow, '#fff3a0', { shadow: false, glow: 1, alpha: 0.22 })
    }
    // A glow in Pi's cupped hands, brighter with each one.
    const held = CAUGHT.filter(c => t > c).length * (1 - k01(t, 6.6, 0.4))
    if (held > 0) dot(P, hands, 0.08 + held * 0.03, '#fff3a0', { shadow: false, glow: 1, alpha: 0.25 })
  },
}

// ---------- 7. Telescope ----------

/** Where the moon is once the sky is dark: HomeShow.orb at night. */
const MOON: V3 = [Math.cos(2.18) * 6, Math.sin(2.18) * 3.6 - 1.05, -6.6]
const SCOPE_AT: V3 = [0.35, stand(0.35, 0.3), 0.3], SCOPE_FACE = -1.1
const EYE: V3 = [SCOPE_AT[0] + Math.sin(SCOPE_FACE) * 0.5, SCOPE_AT[1] + 0.05, SCOPE_AT[2] + Math.cos(SCOPE_FACE) * 0.5]
const WAY: V3 = (() => { const d: V3 = [-0.95, 0.16, -0.25], l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l] })()
const LENS = add(EYE, [WAY[0] * 0.85, WAY[1] * 0.85, WAY[2] * 0.85])
/** Ip stands with its eye to the big end, looking back down the tube. */
const PEEK: V3 = [LENS[0] - Math.sin(1.1) * 0.5, 0, LENS[2] - Math.cos(1.1) * 0.5]
const telescope: Scene = {
  name: 'telescope', label: 'Telescope', secs: 15, when: 'night',
  pi: [[0, X, Z, 'wait', REST], [0.4, X, Z, 'aha', 0.9], [0.8, X, Z], [1.8, SCOPE_AT[0], SCOPE_AT[2], 'happy', -0.6], [2.4, SCOPE_AT[0], SCOPE_AT[2], 'think', SCOPE_FACE], [3.2, SCOPE_AT[0], SCOPE_AT[2], 'love', SCOPE_FACE], [5.8, SCOPE_AT[0], SCOPE_AT[2], 'shock', -0.7], [6.1, 0.7, 0.35], [6.6, 0.7, 0.35, 'cross', -0.9], [8.4, 0.7, 0.35, 'think', -0.5], [9.2, 0.7, 0.35, 'love', -0.5], [11.6, 0.7, 0.35, 'happy', -0.8], [12.4, 0.7, 0.35], [13.6, X, Z, 'wait', REST], [14.4, X, Z]],
  ip: [[0, -OFF, 0.1, 'plot'], [3, -OFF, 0.1, 'plot', 1.1], [4.8, PEEK[0], PEEK[2], 'plot', 1.1], [5.3, PEEK[0], PEEK[2], 'cheeky', 1.1], [6.2, PEEK[0], PEEK[2], 'giggle', 0.9], [7.4, PEEK[0], PEEK[2], 'tease', 0.9], [9, PEEK[0], PEEK[2], 'shy', 0.6], [9.6, PEEK[0], PEEK[2], 'love', 0.3], [11.6, PEEK[0], PEEK[2], 'cheeky', -0.5], [11.9, PEEK[0], PEEK[2]], [13.2, -OFF, 0.1]],
  eye: t => (inside(t, 2.4, 5.6) || inside(t, 9, 11.6) ? MOON : null),
  act(t, pi, ip) {
    hold(pi, inside(t, 2.2, 5.8) ? [0.05, -0.15, 0.45] : null)
    // On tiptoe, right up to the glass.
    if (inside(t, 4.9, 6.2)) { const k = k01(t, 4.9, 0.4) * (1 - k01(t, 5.9, 0.3)); ip.home = [ip.home[0] + Math.sin(1.1) * 0.06 * k, ip.home[1] + 0.08 * k, ip.home[2] + Math.cos(1.1) * 0.06 * k] }
  },
  draw(P, t) {
    const s = pop(clamp((t - 0.9) / 0.5, 0, 1)) * (1 - k01(t, 12.2, 0.5))
    if (s <= 0) return
    const g = ground(EYE[0], EYE[2]), mid = add(EYE, [WAY[0] * 0.35, WAY[1] * 0.35 - (1 - s) * 0.6, WAY[2] * 0.35]), far = mixV(mid, LENS, s), near = mixV(mid, EYE, s)
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; rod(P, add(mid, [0, -0.05, 0]), [mid[0] + Math.cos(a) * 0.32 * s, g, mid[2] + Math.sin(a) * 0.32 * s], 0.022, '#c7a27a') }
    rod(P, near, far, 0.075 * s, '#b48cff'); rod(P, mixV(near, far, 0.86), far, 0.1 * s, '#9a72e8'); rod(P, mixV(near, far, 0.45), mixV(near, far, 0.52), 0.085 * s, '#ffd27a')
    dot(P, far, 0.085 * s, '#cfe9ff', { glow: 0.5, shine: 1 }); dot(P, near, 0.045 * s, '#6a4596')
  },
}

// ---------- 8. Balance ----------

const NAP: V3 = [-0.75, 0, Z], APPLE = '#ff6f6f'
const ON_TREE: readonly V3[] = [[-2.5, -0.35, -0.45], [-2.78, -0.5, -0.4], [-2.3, -0.58, -0.38], [-2.62, -0.18, -0.5]]
const SPILL: readonly V3[] = [[-1.45, 0, 0.75], [-0.2, 0, 0.9], [0.05, 0, 0.4]]
const appleAt = (i: number, t: number, pi: PiBody, ip: PiBody): V3 => {
  const drop = 3.1 + i * 0.3, put_ = 6 + i, fall = 10.35, arms = add(handOf(ip), [(i % 2 ? 0.08 : -0.08), i * 0.08, 0]), wob = Math.sin(t * 3 + i) * 0.012 * i * i, onHead = add(pi.at, [wob, 0.66 + i * 0.23, 0])
  if (t < drop) return ON_TREE[i]
  if (t < drop + 0.35) return mixV(ON_TREE[i], arms, k01(t, drop, 0.35))
  if (t < put_) return arms
  if (t < put_ + 0.5) return arc(arms, onHead, (t - put_) / 0.5, 0.25)
  if (t < fall) return onHead
  // Pi wakes, and down they come: the top one into Pi's hand, the rest on the grass.
  if (i === 3) return t < fall + 0.6 ? arc(onHead, handOf(pi), (t - fall) / 0.6, 0.35) : handOf(pi)
  const to = SPILL[i], g: V3 = [to[0], ground(to[0], to[2]) + 0.15, to[2]], k = clamp((t - fall) / 0.7, 0, 1)
  return k < 1 ? arc(onHead, g, k, 0.5) : g
}
const balance: Scene = {
  name: 'balance', label: 'Balance', secs: 15.6,
  pi: [[0, X, Z, 'wait', REST], [0.8, NAP[0], Z, 'sleep', 0.1], [10.2, NAP[0], Z, 'shock', 0.5], [11, NAP[0], Z, 'aha', 0.6], [11.8, NAP[0], Z, 'happy', 0.6], [13.2, NAP[0], Z, 'giggle', 0.8], [14, NAP[0], Z, 'wait', REST], [15, X, Z]],
  ip: [[0, -OFF, -0.3, 'plot'], [1.2, -OFF, -0.3], [2.8, -2.05, -0.35, 'plot', -0.6], [4.4, -2.05, -0.35, 'cheeky', 0.6], [5, -0.75, -0.6], [5.8, -0.1, 0.3, 'shy', -1], [6.2, -0.1, 0.3, 'cheeky', -1], [7.2, -0.1, 0.3, 'shy', -1], [8.2, -0.1, 0.3, 'plot', -1], [9.5, -0.1, 0.3, 'gloat', -0.6], [10.5, -0.1, 0.3, 'oops', -0.9], [11.6, -0.1, 0.3, 'shy', -0.8], [12.8, -0.1, 0.3, 'cheeky', 0.8], [13, -0.1, 0.3], [14.4, OFF, 0.3]],
  bare: t => inside(t, 6, 10.6),
  act(t, pi, ip) { hold(ip, inside(t, 3.2, 9.4) ? [0.1, -0.4, 0.45] : null); hold(pi, inside(t, 10.5, 13.6) ? [0.25, -0.3, 0.42] : null) },
  draw(P, t, pi, ip) {
    const gone = 1 - k01(t, 14.8, 0.6), grow = pop(clamp(t / 0.5, 0, 1))
    let top = 0
    for (let i = 0; i < 4; i++) {
      const p = appleAt(i, t, pi, ip)
      // Pi eats the one it caught, in three bites.
      const bites = i === 3 ? 1 - Math.min(3, Math.floor(clamp((t - 11.8) / 0.55, 0, 3.99))) / 3 : gone, r = 0.12 * grow * bites
      if (r <= 0.001) continue
      dot(P, p, r, APPLE, { shine: 0.5 }); P.draw('egg', put(I, p[0] + 0.03, p[1] + r * 0.95, p[2], 0, 0, -0.6, 0.02, 0.045, 0.02), '#6cc07a')
      if (inside(t, 6 + i + 0.5, 10.35)) top = Math.max(top, i + 1)
    }
    // The golden pi rides on top of the pile, higher with every apple.
    if (inside(t, 6, 10.6)) { const y = pi.at[1] + Math.max(0.98, 0.66 + top * 0.23 + 0.02) + (t > 10.35 ? -k01(t, 10.35, 0.25) * 0.3 : 0), w = Math.sin(t * 3 + top) * 0.012 * top * top; P.draw('goldPi', put(I, pi.at[0] + w, y, pi.at[2], 0, Math.sin(t * 1.1) * 0.35, w * 3, 0.8), '#ffd86b', { shadow: false, glow: 0.12 }) }
  },
}

// ---------- 9. Truce ----------

const truce: Scene = {
  name: 'truce', label: 'Truce', secs: 14,
  pi: [[0, X, Z, 'wait', REST], [1.2, X, Z, 'cross', 0.9], [2.8, X, Z, 'shock', 0.8], [3.4, X, Z, 'think', 0.8], [4.3, X, Z, 'sad', 0.6], [5.2, X, Z, 'sulk', 0.5], [8.1, X, Z, 'love', 0.8], [9, X, Z, 'happy', 0.6], [12.2, X, Z, 'wait', REST], [13.6, X, Z]],
  ip: [[0, OFF, 0.4, 'shy'], [0.5, OFF, 0.4], [2, -0.05, 0.45, 'shy', -0.9], [2.6, -0.05, 0.45, 'plot', -0.5], [3.4, -0.05, 0.45, 'cheeky', -0.9], [4.6, -0.05, 0.45, 'tease', -0.6], [5.8, -0.05, 0.45, 'think', -0.9], [6.8, -0.05, 0.45, 'shy', -0.9], [8.6, -0.05, 0.45, 'happy', -0.7], [11.6, -0.05, 0.45, 'cheeky', 0.6], [11.9, -0.05, 0.45], [13.2, OFF, 0.4]],
  act(t, pi, ip) { hold(ip, t < 11.6 ? [0.18, -0.25, 0.42] : null); hold(pi, inside(t, 3.3, 11.6) ? [0.2, -0.25, 0.42] : null) },
  draw(P, t, pi, ip) {
    if (t > 11.6) return
    const a = handOf(ip), b = handOf(pi), split = k01(t, 2.6, 0.3), swap = k01(t, 7.2, 0.8)
    // Who has which: Ip keeps the big half at first, then thinks better of it.
    const smallTo = t < 3.4 ? a : t < 4 ? arc(a, b, (t - 3.4) / 0.6, 0.15) : mixV(b, a, swap), bigTo = t < 7.2 ? a : arc(a, b, swap, 0.25)
    const bites = (at: number) => 1 - Math.min(5, Math.floor(clamp((t - at) / 0.5, 0, 5.99))) / 5
    for (const [half, at, at0] of [[BIG, bigTo, 9.2], [SMALL, smallTo, 9.4]] as const) {
      const k = bites(at0); if (k <= 0) continue
      const shift = t < 2.6 ? 1 : 1 + split * 0.6, p = t < 3.4 ? add(at, [half.mid[0] * shift, half.mid[1], 0.02]) : at
      P.draw(half.solid, put(I, p[0], p[1], p[2], 0, Math.sin(t * 0.8) * 0.2, half === BIG ? -split * 0.15 : split * 0.15, k), '#e8b86a', { shine: 0.1 })
      for (let i = 0; i < 4; i++) { const c = [[0.1, 0.08], [-0.02, -0.12], [0.12, -0.08], [-0.1, 0.1]][i]; if (i < 4 * k) dot(P, add(p, [c[0] * k * (half === BIG ? 1 : 0.7), c[1] * k, 0.04]), 0.028, '#7a4a2a') }
    }
    // Crumbs when it snaps, and with every bite.
    for (const [at0, p] of [[2.6, a], [9.2, t < 7.2 ? a : b], [9.4, t < 7.2 ? b : a]] as const) for (let j = 0; j < (at0 === 2.6 ? 1 : 5); j++) {
      const k = (t - at0 - j * 0.5) / 0.5; if (k <= 0 || k >= 1) continue
      for (let i = 0; i < 5; i++) dot(P, [p[0] + (rnd(i, j) - 0.5) * 0.4 * k, p[1] - k * 0.6 + Math.sin(k * Math.PI) * 0.1, p[2] + 0.1], 0.02 * (1 - k * 0.5), '#d9a152', { shadow: false })
    }
  },
}

// ---------- 10. Birthday ----------

const CAKE: V3 = [-0.35, ground(-0.35, 0.7), 0.7], CANDLES = 7
const cakeAt = (t: number, ip: PiBody): V3 => { const held = add(handOf(ip), [0, -0.3, 0.05]); return t < 3.4 ? held : t < 3.9 ? arc(held, CAKE, (t - 3.4) / 0.5, 0.1) : CAKE }
const birthday: Scene = {
  name: 'birthday', label: 'Birthday', secs: 15,
  pi: [[0, X, Z, 'wait', REST], [1.6, X, Z, 'shock', 0.8], [2.6, X, Z, 'star', 0.6], [4.4, X, Z, 'love', 0.8], [5.6, X, Z, 'aha', 0.5], [6.2, X, Z, 'think', 0.5], [7.4, X, Z, 'party', 0.3], [9, X, Z, 'love', 0.9], [10.4, X, Z, 'cheeky', 0.8], [10.8, X, Z, 'happy', 0.6], [11.2, -0.85, 0.45, 'happy', 0.6], [12.6, -0.85, 0.45, 'wait', 0.4], [13.6, X, Z, 'wait', REST], [14.4, X, Z]],
  ip: [[0, OFF, 0.45, 'shy'], [0.6, OFF, 0.45], [3, 0.25, 0.45, 'shy', -0.7], [3.9, 0.25, 0.45, 'cross', 0.7], [7.8, 0.25, 0.45, 'giggle', -0.3], [8.8, 0.25, 0.45, 'shy', -0.8], [9.8, 0.25, 0.45, 'cross', 0.8], [10.6, 0.25, 0.45, 'happy', -0.6], [11.2, 0.15, 0.55, 'happy', -0.8], [12.4, 0.15, 0.55, 'cheeky', 0.6], [12.7, 0.15, 0.55], [14, OFF, 0.45]],
  eye: t => (inside(t, 1.4, 3.9) ? [0.25, 0, 0.9] : inside(t, 5.6, 7.2) ? add(CAKE, [0, 0.45, 0]) : null),
  act(t, _pi, ip) { hold(ip, t < 3.5 ? [0.08, -0.42, 0.45] : null) },
  draw(P, t, _pi, ip) {
    // Eaten in four bites, from 11.4 on.
    const left = 1 - Math.min(4, Math.floor(clamp((t - 11.4) / 0.35, 0, 4.99))) / 4
    if (left <= 0) return
    const c = cakeAt(t, ip), s = left, R = 0.34 * s
    P.draw(PLATE, put(I, c[0], c[1], c[2], 0, 0.3, 0, R, 0.2 * s, R), '#ffc1d6', { shine: 0.2 }); P.draw(PLATE, put(I, c[0], c[1] + 0.2 * s, c[2], 0, 0.3, 0, R * 0.68, 0.16 * s, R * 0.68), '#fff1f6', { shine: 0.2 })
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; dot(P, [c[0] + Math.cos(a) * R, c[1] + 0.2 * s, c[2] + Math.sin(a) * R], 0.035 * s, i % 2 ? WHITE : '#ff9db5') }
    const top = c[1] + 0.36 * s
    for (let i = 0; i < CANDLES; i++) {
      const a = (i / CANDLES) * Math.PI * 2 + 0.2, at: V3 = [c[0] + Math.cos(a) * R * 0.45, top, c[2] + Math.sin(a) * R * 0.45], tip = add(at, [0, 0.14 * s, 0]), out = 6.6 + i * 0.06
      rod(P, at, tip, 0.016, SWEETS[i % SWEETS.length])
      if (t < out) P.draw('egg', put(I, tip[0] + Math.sin(t * 17 + i) * 0.006, tip[1] + 0.045, tip[2], 0, 0, 0, 0.022, 0.045 + Math.sin(t * 23 + i) * 0.008, 0.022), '#ffd45c', FLY)
      else if (t < out + 1.4) { const k = (t - out) / 1.4; dot(P, add(tip, [Math.sin(k * 6 + i) * 0.05, 0.08 + k * 0.6, 0]), 0.03 + k * 0.04, '#d8d0e6', { shadow: false, alpha: 0.6 * (1 - k) }) }
    }
    // Confetti, once the candles are out.
    if (inside(t, 7.2, 10.6)) for (let i = 0; i < 30; i++) {
      const k = t - 7.2, v = 1.4 + rnd(i) * 1.2, a = rnd(i, 1) * Math.PI * 2, y = top + v * k - 1.1 * k * k
      if (y < ground(c[0], c[2])) continue
      P.draw('egg', put(I, c[0] + Math.cos(a) * k * 0.55, y, c[2] + Math.sin(a) * k * 0.35, t * 4 + i, t * 3, i, 0.035, 0.01, 0.025), SWEETS[i % SWEETS.length], { shadow: false, glow: 0.3 })
    }
  },
}

/** The ten, in the order of the list in docs/characters/README.md. */
export const MORE: readonly Scene[] = [kite, rain, hide, snow, plane, fireflies, telescope, balance, truce, birthday]
/** One line on each, for the lab's buttons. */
export const WHAT: Readonly<Record<string, string>> = {
  kite: 'Pi flies its golden π on a string. Ip asks for a turn and lets go; the π finds its own way home.',
  rain: 'Pi holds up a leaf. Ip jumps in the puddle, and both get soaked.',
  hide: 'Pi counts to three. Ip hides behind a tree much too thin to hide anybody.',
  snow: 'Ip builds a pile of snowballs. Pi throws one, and the pile lands on Ip.',
  plane: 'Pi’s paper plane goes round the sky twice and lands on Ip’s head. Ip wears it.',
  fireflies: 'Night. Pi catches three fireflies (Ip misses one) and lets them go as a π in the sky.',
  telescope: 'Night. Pi looks at the moon, and Ip’s eye looks back down the telescope.',
  balance: 'Pi naps. Ip stacks apples on its head, one too many, and Pi catches the last one.',
  truce: 'Ip breaks a biscuit, keeps the bigger half, then swaps.',
  birthday: 'For a streak of 7, 30 or 100: Ip brings the cake and says it wasn’t its idea.',
}
