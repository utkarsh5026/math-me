import { clamp, ease, lerp } from '../components/show/clock'
import { cut, I, mix, put, rgb, spun, type Mat, type V3 } from '../components/show/solid3d'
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
 * Each tells its story in a few words in bubbles over their heads, so it reads
 * at a glance: who wants what, what went wrong, how it ends. The rule they keep:
 * the two know each other, and neither does anything the other doesn't notice.
 * Every scene starts and ends with Pi in its place and Ip gone, and never starts
 * with reduced motion (HomeShow sees to that).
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
/** A point of a thing placed by `m`, in the scene. */
const on = (m: Mat, x: number, y: number, z = 0): V3 => { const q = put(m, x, y, z); return [q[12], q[13], q[14]] }

/** A point given from the middle of a body's head, turned the way it faces. */
const world = (b: PiBody, l: V3): V3 => { const [x, y, z] = b.at, c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [x + l[0] * c + l[2] * s, y + l[1], z - l[0] * s + l[2] * c] }
/** Where a hand ends up when it reaches for `at`: an arm is only so long (body.ts). */
const reach = (side: 1 | -1, at: V3): V3 => { const root: V3 = [side * 0.19, -0.6, 0.04], d = [at[0] - root[0], at[1] - root[1], at[2] - root[2]], fit = Math.min(1, ARM / (Math.hypot(d[0], d[1], d[2]) || 1)); return [root[0] + d[0] * fit, root[1] + d[1] * fit, root[2] + d[2] * fit] }
/** Puts a hand on something, or takes it away. */
const hold = (b: PiBody, at: V3 | null, side: 1 | -1 = 1) => { b.grab = at ? { side, at, k: 0.28 } : null }
/** Where the hand that holds something is just now, or in front of it if nothing is held. */
const handOf = (b: PiBody): V3 => (b.grab ? world(b, reach(b.grab.side, b.grab.at)) : world(b, [0, -0.45, 0.45]))
/** Where something held in that hand sits: out past the fingers, the way the body faces, so a thing `r` wide never sinks into the tummy. */
const heldBy = (b: PiBody, r: number, dy = 0): V3 => { const h = handOf(b); return [h[0] + Math.sin(b.yaw) * r, h[1] + dy, h[2] + Math.cos(b.yaw) * r] }
/** Moves a body up (or down) from where its cues put it, for a jump or a crouch. */
const lift = (b: PiBody, dy: number) => { b.home = [b.home[0], b.home[1] + dy, b.home[2]] }
/** A hop: up and down once between two moments. */
const hop = (t: number, a: number, b: number, high: number) => (inside(t, a, b) ? Math.sin(((t - a) / (b - a)) * Math.PI) * high : 0)

// ---------- physics ----------

/** The scene's gravity, in its own units a second a second: a little softer than Earth's, so a fall reads on a small picture. */
const G = 5.5
/** Thrown from a so as to land on b `dur` seconds later, falling under gravity all the way: where it is `s` seconds in. */
const toss = (a: V3, b: V3, s: number, dur: number): V3 => { const k = clamp(s / dur, 0, 1), T = k * dur, up = (b[1] - a[1] + 0.5 * G * dur * dur) / dur; return [lerp(a[0], b[0], k), a[1] + up * T - 0.5 * G * T * T, lerp(a[2], b[2], k)] }
/** Let go at p with a speed v: where it is `s` seconds later, bouncing on the grass and keeping `keep` of its speed each time, until it rolls to a stop. */
const bounce = (p: V3, v: V3, s: number, r: number, keep = 0.45): V3 => {
  let [x, y, z] = p, [vx, vy, vz] = v, left = s
  for (let n = 0; n < 8 && left > 0; n++) {
    const floor = ground(x, z) + r, c = y - floor, hit = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * c))) / G
    if (!(hit > 1e-4) || hit >= left) { const t = Math.max(0, left), nx = x + vx * t, nz = z + vz * t; return [nx, Math.max(ground(nx, nz) + r, y + vy * t - 0.5 * G * t * t), nz] }
    x += vx * hit; z += vz * hit; y = ground(x, z) + r; vy = -(vy - G * hit) * keep; vx *= 0.75; vz *= 0.75; left -= hit
    if (vy < 0.3) { const roll = Math.min(left, 0.6); return [x + vx * roll * (1 - roll / 1.2), ground(x, z) + r, z + vz * roll * (1 - roll / 1.2)] }
  }
  return [x, ground(x, z) + r, z]
}
/** A soft thing landing: squashed flat, then springing back. 1 is its own shape; `s` is seconds since it landed. */
const squash = (s: number) => (s < 0 ? 1 : 1 - 0.35 * Math.exp(-s * 9) * Math.cos(s * 22))
/** Falls from where it was let go, with a little drift, and stops on the grass. */
const drop = (p: V3, v: V3, s: number, r = 0.02): V3 => { const x = p[0] + v[0] * s, z = p[2] + v[2] * s; return [x, Math.max(ground(x, z) + r, p[1] + v[1] * s - 0.5 * G * s * s), z] }

// ---------- shapes of their own, made by the painter (solid3d.ts) ----------

/** A flat shape with its own middle, so the painter can fan it out from there; `mid` puts it back where it was drawn. */
const flat = (name: string, pts: readonly (readonly [number, number])[], h: number) => {
  const mid = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
  return { solid: cut(name, pts.map(p => [p[0] - mid[0], p[1] - mid[1]] as const), h), mid }
}
/** A stick from -1 to 1 along y, 1 wide. */
const ROD = spun('lab-rod', [[0, -1], [1, -1], [1, 1], [0, 1]], true)
/** A biscuit broken in two, nowhere near the middle: each piece drawn round its own middle. */
const CRACK: readonly (readonly [number, number])[] = [[-0.11, 0.28], [-0.15, 0.15], [-0.09, 0.03], [-0.16, -0.1], [-0.11, -0.28]]
const halfOf = (big: boolean) => {
  const R = 0.3, edge: [number, number][] = [], n = 16, top = Math.atan2(CRACK[0][1], CRACK[0][0]), low = Math.atan2(CRACK[4][1], CRACK[4][0])
  // The big piece goes from the top of the crack round the right; the small one round the left.
  for (let i = 0; i <= n; i++) { const a = big ? lerp(top, low + (low < top ? 0 : -Math.PI * 2), i / n) : lerp(low, top + (top < low ? Math.PI * 2 : 0), i / n); edge.push([Math.cos(a) * R, Math.sin(a) * R]) }
  return flat(big ? 'lab-biscuit-big' : 'lab-biscuit-small', [...edge, ...(big ? [...CRACK].reverse() : CRACK).slice(1, -1)], 0.035)
}
const BIG = halfOf(true), SMALL = halfOf(false)

const dot = (P: Pen, p: V3, r: number, c: string, f?: Parameters<Pen['draw']>[3]) => P.draw('orb', put(I, p[0], p[1], p[2], 0, 0, 0, r), c, f)
/** A stick between two points. */
const rod = (P: Pen, a: V3, b: V3, r: number, c: string) => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1e-6
  P.draw(ROD, put(I, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.acos(clamp(d[1] / L, -1, 1)), Math.atan2(d[0], d[2]), 0, r, L / 2, r), c, { shadow: false })
}
/** A string you can see against the sky: short dark sticks along a sag between two points. */
const string = (P: Pen, a: V3, b: V3, sag: number, c = '#cdb6ee', r = 0.011) => { const n = 20; let was = a; for (let i = 1; i <= n; i++) { const k = i / n, p = mixV(a, b, k), q: V3 = [p[0], p[1] - Math.sin(k * Math.PI) * sag, p[2]]; rod(P, was, q, r, c); was = q } }
const FLY = { shadow: false, glow: 1 } as const

// ---------- 1. Kite ----------

const flying = (t: number): V3 => [-0.4 + Math.sin(t * 0.9) * 0.25, 1.62 + Math.sin(t * 1.7) * 0.08, -1]
const away = (t: number): V3 => [1.6 + Math.sin(t * 1.3) * 0.1, 2.05 + Math.sin(t * 2.1) * 0.05, -1.8]
const kiteAt = (t: number, hand: V3, ip: V3): V3 => {
  if (t < 2) return mixV(add(hand, [0.25, 0.35, 0]), flying(t), k01(t, 0.4, 1.6))
  if (t < 8.3) return flying(t)
  if (t < 10.4) return mixV(flying(t), away(t), k01(t, 8.3, 1.5))
  if (t < 12.6) return mixV(away(t), flying(t), k01(t, 10.4, 1.2))
  return mixV(flying(t), add(ip, [-0.25, 1.3, -0.5]), k01(t, 12.6, 0.8))
}
const kite: Scene = {
  name: 'kite', label: 'Kite', secs: 16, when: 'day',
  pi: [[0, X, Z, 'wait', REST], [0.4, X, Z, 'happy', 0.5], [2.6, X, Z, 'giggle', 0.4], [4, X, Z, 'wait', 0.8], [5, X, Z, 'think', 0.85], [5.8, X, Z, 'happy', 0.9], [8.4, X, Z, 'shock', 0.7], [9.4, X, Z, 'point', 0.5], [11.2, X, Z, 'proud', 0.7], [12.6, X, Z, 'hello', 0.9], [14.6, X, Z, 'wait', REST], [15.6, X, Z]],
  ip: [[0, OFF, 0.35, 'wait'], [3, OFF, 0.35], [4.2, 0.35, 0.35, 'shy', -0.9], [6.8, 0.35, 0.35, 'star', -0.3], [8.1, 0.35, 0.35, 'hello', -0.6], [8.6, 0.35, 0.35, 'oops', -0.5], [10.2, 0.35, 0.35, 'star', -0.2], [11.6, 0.35, 0.35, 'happy', -0.8], [12.6, 0.35, 0.35, 'happy', 0.9], [15, OFF, 0.35]],
  says: [[1, 'pi', 'Wheee!'], [4.4, 'ip', 'Can I try?'], [5.9, 'pi', 'Hold tight!'], [7, 'ip', 'I’m flying it!', 1.2], [8.2, 'ip', 'Look, no hands!', 0.7], [8.6, 'pi', 'The kite!'], [9, 'ip', 'Oops…'], [9.6, 'pi', 'Go get it, π!'], [10.8, 'ip', 'Wow!'], [11.7, 'pi', 'Try again!'], [12.2, 'ip', 'Thanks, Pi!'], [13, 'pi', 'Bye, Ip!']],
  bare: t => t > 9.6 && t < 12,
  eye: t => (inside(t, 0.6, 4.2) || inside(t, 6.8, 8.2) || inside(t, 8.4, 11.6) ? kiteAt(t, [X + 0.3, 0, Z + 0.3], [0.35, 0, 0.35]) : null),
  act(t, pi, ip) { hold(pi, t < 6.4 ? [0.3, 0, 0.35] : null); hold(ip, inside(t, 6.2, 8.2) || t >= 11.5 ? [0.3, 0, 0.38] : null) },
  draw(P, t, pi, ip) {
    const hp = handOf(pi), hi = handOf(ip), k = kiteAt(t, hp, ip.at)
    // It leans into the wind the way it's moving, and its tail trails behind like a chain of weights.
    const ahead = kiteAt(t + 0.05, hp, ip.at), lean = clamp((ahead[0] - k[0]) * -6, -0.5, 0.5)
    const K = put(I, k[0], k[1], k[2], -0.25, Math.sin(t * 1.1) * 0.3, lean + Math.sin(t * 2.3) * 0.12, t < 2 ? lerp(0.6, 1, k01(t, 0.4, 1.6)) : 1), low = on(K, 0, -0.44), mid = on(K, 0, 0.02, 0.02)
    P.draw('sc-kite', K, WHITE, { shine: 0.2 })
    let was = low
    for (let i = 1; i <= 4; i++) { const back = kiteAt(t - i * 0.12, hp, ip.at), p = add(low, [(back[0] - k[0]) * 0.8 + Math.sin(t * 3 - i * 0.8) * 0.03 * i, -i * 0.17 + (back[1] - k[1]) * 0.5, 0]); rod(P, was, p, 0.01, '#7a4fb0'); P.draw('sc-bow', put(I, p[0], p[1], p[2], 0, 0, Math.sin(t * 4 - i) * 0.4, 1), SWEETS[i % SWEETS.length]); was = p }
    // The string: Pi's, then Ip's, then nobody's until the golden pi brings it to Ip.
    const loose: V3 = add(mid, [Math.sin(t * 2) * 0.2, -0.95, 0.05]), fetch = mixV(loose, hi, k01(t, 10.4, 1.2))
    const end = t < 6 ? hp : t < 6.6 ? mixV(hp, hi, k01(t, 6, 0.6)) : t < 8.3 ? hi : t < 10.4 ? loose : t < 11.6 ? fetch : hi
    string(P, end, mid, t >= 8.3 && t < 10.4 ? 0 : 0.14)
    if (inside(t, 9.6, 12)) {
      const head = add(pi.at, [0, 0.98, 0]), g = t < 10.4 ? mixV(head, loose, k01(t, 9.6, 0.8)) : t < 11.6 ? fetch : mixV(hi, head, k01(t, 11.6, 0.4))
      P.draw('goldPi', put(I, g[0], g[1], g[2], 0, t * 6, 0, 1.6), '#ffd86b', { shadow: false, glow: 0.7 })
      for (let j = 1; j <= 5; j++) P.draw('glint', put(I, g[0] - Math.sin(t * 7 + j) * 0.05 * j, g[1] - j * 0.07, g[2], 0, 0, t * 3 + j, 0.07 * (1 - j / 6)), '#fff2b0', FLY)
    }
  },
}

// ---------- 2. Rain ----------

const cloudAt = (t: number): V3 => [lerp(-4.4, -0.45, k01(t, 0, 2)) + lerp(0, 4.8, k01(t, 12.2, 2.4)), 1.35, -0.3]
const PUDDLE: V3 = [0.2, ground(0.2, 0.62) + 0.01, 0.62], RAINBOW: V3 = [0.3, -0.9, -3.6]
// A flat rainbow, like a drawing: six smooth bands, each made of short pieces of ring that meet edge to edge.
const ARCS = 40, BAND = 0.16
const BOW = ['#ff7e7e', '#ffb36b', '#ffe36e', '#8fdc95', '#7fb9ff', '#b899ff'].map((col, j) => {
  const R = 2.9 - j * BAND, h = Math.PI / ARCS / 2 + 0.004, r0 = R - BAND / 2 - 0.004, r1 = R + BAND / 2 + 0.004
  // One piece, drawn round its own middle at (R, 0) and turned into place.
  const seg = cut(`lab-bow-${j}`, [[r0 * Math.cos(-h) - R, r0 * Math.sin(-h)], [r1 * Math.cos(-h) - R, r1 * Math.sin(-h)], [r1 * Math.cos(h) - R, r1 * Math.sin(h)], [r0 * Math.cos(h) - R, r0 * Math.sin(h)]], 0.01)
  return [col, seg, R] as const
})
const overhead = (b: PiBody): V3 => add(b.at, [0.08, 0.95, 0.05])
/** Drips running off whoever is wet. */
const drips = (P: Pen, b: PiBody, t: number, seed: number) => { for (let i = 0; i < 6; i++) { const q = (t * 1.3 + rnd(i, seed)) % 1, [x, y, z] = b.at, dx = (rnd(i, seed + 1) - 0.5) * 0.8; P.draw('egg', put(I, x + dx, lerp(y - 0.2 - Math.abs(dx) * 0.3, y - 1.05, q), z + 0.35, 0, 0, 0, 0.022, 0.045, 0.022), '#8ccaf5', { shadow: false, glow: 0.2 }) } }
const rain: Scene = {
  name: 'rain', label: 'Rain', secs: 17, when: 'day',
  pi: [[0, X, Z, 'wait', REST], [1.6, X, Z, 'shock', 0.2], [2.6, X, Z, 'aha', 0.3], [3.2, X, Z, 'proud', 0.3], [4.6, X, Z, 'wait', 0.8], [5.6, X, Z, 'happy', 0.9], [7, X, Z, 'love', 0.6], [9.3, X, Z, 'shock', 0.8], [10, X, Z, 'sulk', 0.7], [10.6, X, Z, 'aha', 0.7], [11, X, Z], [11.5, -0.4, 0.62, 'giggle', 0.6], [12.6, -0.4, 0.62, 'star', 0.2], [14.4, -0.4, 0.62, 'happy', 0.5], [14.6, -0.4, 0.62], [15.6, X, Z, 'wait', REST], [16.6, X, Z]],
  ip: [[0, OFF, 0.5, 'shock'], [4, OFF, 0.5], [5.2, 0.35, 0.5, 'sad', -0.9], [6.2, 0.35, 0.5], [6.8, 0.1, 0.5, 'love', -0.7], [7.6, 0.1, 0.5, 'plot', 0.6], [8.6, 0.1, 0.5, 'party', 0.8], [9.2, 0.75, 0.62, 'giggle', -0.5], [10.2, 0.75, 0.62, 'giggle', -0.9], [11.5, 0.75, 0.62, 'party', -0.6], [12.6, 0.75, 0.62, 'star', 0], [14.2, 0.75, 0.62, 'cheeky', 0.6], [15.6, OFF, 0.5]],
  says: [[1.6, 'pi', 'Plip?', 0.8], [2.7, 'pi', 'Pop!', 0.6], [3.3, 'pi', 'Ha! I’m dry!'], [5.3, 'ip', 'Eek! So wet!'], [5.9, 'pi', 'Come under!'], [6.9, 'ip', 'Thanks, Pi!'], [7.8, 'ip', 'Ooh… a puddle!'], [8.7, 'ip', 'Wheee!', 0.6], [9.4, 'pi', 'Hey!'], [10.1, 'ip', 'Hee hee!'], [10.7, 'pi', 'Oh, why not!'], [11.6, 'pi', 'SPLASH!'], [12.9, 'pi', 'A rainbow!'], [13.3, 'ip', 'Wow…'], [14.4, 'ip', 'Bye, soggy Pi!']],
  eye: t => (t < 2.6 ? cloudAt(t) : inside(t, 7.6, 8.6) ? PUDDLE : inside(t, 12.6, 14.2) ? add(RAINBOW, [0, 2.5, 0]) : null),
  act(t, pi, ip) { hold(pi, inside(t, 2.6, 10.8) ? [0.15, -0.1, 0.3] : null); lift(ip, hop(t, 8.6, 9.2, 0.55)); lift(pi, hop(t, 11, 11.5, 0.5)) },
  draw(P, t, pi, ip) {
    const c = cloudAt(t), wet = k01(t, 2, 0.6) * (1 - k01(t, 12.2, 0.4))
    P.draw('cloud', put(I, c[0], c[1], c[2], 0, 0, 0, 0.72), mix(rgb('#ffffff'), rgb('#9aa6c2'), Math.max(wet, k01(t, 1, 0.8) * (1 - k01(t, 12.2, 0.4)))), { shadow: false })
    // The first drop, on Pi's head.
    if (inside(t, 1.1, 1.6)) P.draw('egg', put(I, pi.at[0], lerp(c[1] - 0.2, pi.at[1] + 0.55, (t - 1.1) / 0.5), pi.at[2], 0, 0, 0, 0.03, 0.09, 0.03), '#6fb6f0', { shadow: false, glow: 0.2 })
    // The umbrella: up over Pi, then over both of them, then folded and dropped on the grass.
    const open = pop(clamp((t - 2.6) / 0.35, 0, 1)) * (1 - k01(t, 10.6, 0.3)), share = k01(t, 5.8, 0.6) * (1 - k01(t, 8.6, 0.4)), dropped = k01(t, 10.8, 0.4)
    const both: V3 = add(mixV(pi.at, ip.at, 0.5), [0, 0.95, 0]), held = mixV(overhead(pi), both, share), rest: V3 = [-1.6, ground(-1.6, 0.75) + 0.1, 0.75]
    const at = mixV(held, rest, dropped), gone = 1 - k01(t, 15.4, 0.6), spin = t * 0.4 + (inside(t, 3.2, 4.4) ? (t - 3.2) * 5 : 0)
    if (t > 2.5 && gone > 0) {
      // It springs open, sways as Pi twirls it, and folds shut before Pi drops it on the grass.
      if (dropped < 0.5) { const w = lerp(0.12, 1, open) * 1.2 * squash(t - 2.95), sway = Math.sin(t * 2.2) * 0.05 * open; P.draw('sc-umbrella', put(I, at[0], at[1], at[2], sway, spin, share * -0.35 + sway, w, 1.2 * lerp(1.15, 1, open), w), WHITE, { shine: 0.25 }) }
      else P.draw('sc-umbrella-shut', put(I, at[0], at[1], at[2], 0, 0.4, 0, 1.2 * gone), WHITE, { shine: 0.2 })
    }
    // The rain, stopping on the umbrella while it's up.
    const shade = at, cover = open > 0.5 && dropped < 0.5 ? 0.85 : 0
    if (wet > 0) for (let i = 0; i < 54; i++) {
      const x = c[0] + (rnd(i) - 0.5) * 2.4, z = c[2] + 0.3 + (rnd(i, 1) - 0.5) * 1.4, q = (t * 1.7 + rnd(i, 2)) % 1, y = lerp(c[1] - 0.2, ground(x, z), q * q)
      if (cover && Math.hypot(x - shade[0], z - shade[2]) < cover && y < shade[1] + 0.3) continue
      if (rnd(i, 3) < wet) P.draw('egg', put(I, x, y, z, 0, 0, 0, 0.02, 0.08, 0.02), '#6fb6f0', { shadow: false, glow: 0.2 })
    }
    const r = 0.62 * k01(t, 3, 2) * (1 - k01(t, 14.6, 1.4))
    if (r > 0) P.draw('orb', put(I, PUDDLE[0], PUDDLE[1], PUDDLE[2], 0, 0, 0, r, 0.012, r * 0.7), '#7dbdf0', { shine: 1, shadow: false })
    // Two splashes: Ip's, most of it on Pi, then both of them together.
    for (const [at0, n, toPi] of [[9.2, 30, true], [11.5, 36, false]] as const) if (inside(t, at0, at0 + 0.9)) for (let i = 0; i < n; i++) {
      const s = t - at0, a = rnd(i, 4) * Math.PI * 2, far = 0.6 + rnd(i, 5) * (toPi && i < 16 ? 1.3 : 0.8), way = toPi && i < 16 ? Math.PI + (rnd(i, 7) - 0.5) * 0.6 : a
      dot(P, drop([PUDDLE[0] + Math.cos(a) * 0.15, PUDDLE[1] + 0.02, PUDDLE[2] + Math.sin(a) * 0.1], [Math.cos(way) * far, 1.6 + rnd(i, 6) * 1.2, Math.sin(way) * far * 0.4], s), 0.042 * (1 - s * 0.5), '#8ccaf5', { shadow: false, glow: 0.25 })
    }
    if (inside(t, 4, 7) || inside(t, 9.2, 13.6)) drips(P, ip, t, 8)
    if (inside(t, 9.3, 13.6)) drips(P, pi, t, 7)
    // And a rainbow, once the cloud has gone.
    const sweep = k01(t, 12.4, 1.2), fade = 1 - k01(t, 15.5, 1)
    if (sweep > 0 && fade > 0) BOW.forEach(([col, seg, R]) => { for (let i = 0; i < ARCS; i++) { const a = Math.PI * ((i + 0.5) / ARCS); if ((i + 0.5) / ARCS > sweep) break; P.draw(seg, put(I, RAINBOW[0] + Math.cos(a) * R, RAINBOW[1] + Math.sin(a) * R, RAINBOW[2], 0, 0, a, 1), col, { shadow: false, glow: 1, alpha: 0.85 * fade }) } })
  },
}

// ---------- 3. Hide and seek ----------

/** A bush big enough to hide behind, if you crouch. Ip crouches; its ear tips don't. */
const BUSH: V3 = [0.85, ground(0.85, -0.2), -0.2], DEN: readonly [number, number] = [0.85, -0.7], CROUCH = -0.62
const bushAt = (t: number) => pop(clamp((t - 0.2) / 0.6, 0, 1)) * (1 - k01(t, 12.6, 0.5))
const hide: Scene = {
  name: 'hide', label: 'Hide and seek', secs: 14,
  pi: [[0, X, Z, 'wait', REST], [1.8, X, Z, 'happy', 0.8], [2.6, X, Z, 'wait', 3.1], [5.3, X, Z, 'think', 0.2], [6, X, Z, 'think', -0.8], [7.3, X, Z, 'shock', 0.9], [7.9, X, Z, 'aha', 0.9], [8.2, X, Z, 'point', 0.9], [9, X, Z, 'giggle', 0.8], [10.8, X, Z, 'happy', 0.6], [12.4, X, Z, 'wait', REST], [13.4, X, Z]],
  ip: [[0, OFF, 0.4, 'plot'], [0.4, OFF, 0.4], [1.5, 0.3, 0.4, 'hello', -0.9], [2.8, 0.3, 0.4, 'plot', 0.9], [3.7, DEN[0], DEN[1], 'cheeky', 0], [7.2, DEN[0], DEN[1], 'giggle', 0], [8.4, DEN[0], DEN[1], 'shock', -0.4], [9, DEN[0], DEN[1], 'oops', -0.5], [9.6, DEN[0], DEN[1]], [10.3, 0.3, 0.4, 'giggle', -0.8], [11.6, 0.3, 0.4, 'cheeky', 0.6], [12.1, 0.3, 0.4], [13.4, OFF, 0.4]],
  says: [[1.6, 'ip', 'Hide and seek?'], [2.3, 'pi', 'Okay! I’ll count.', 0.9], [3.1, 'pi', 'One…', 0.85], [3.95, 'pi', 'Two…', 0.85], [4.8, 'pi', 'Three!', 0.6], [5.4, 'pi', 'Ready or not!', 1.2], [6.6, 'pi', 'Where are you?', 1.1], [7.2, 'ip', 'Tee hee!', 0.8], [8.2, 'pi', 'Found you!'], [8.6, 'ip', 'Aww!'], [10.5, 'ip', 'My turn next!'], [11.4, 'pi', 'Deal!']],
  act(t, _pi, ip) {
    // Down behind the bush, up again when found.
    const down = k01(t, 3.5, 0.3) * (1 - k01(t, 8.4, 0.25))
    // Its golden pi would give it away, so it keeps that down too; only the tips of its ears show.
    ip.bare = inside(t, 3.5, 8.4)
    lift(ip, down * CROUCH + (inside(t, 7.2, 8) ? Math.abs(Math.sin(t * 18)) * 0.04 : 0) + hop(t, 8.4, 8.9, 0.35))
  },
  draw(P, t) {
    const s = bushAt(t); if (s <= 0) return
    // It rustles when Ip giggles.
    const shake = inside(t, 7.2, 8) ? Math.sin(t * 30) * 0.05 : 0, [x, y, z] = BUSH
    P.draw('sc-bush', put(I, x, y, z, 0, 0, shake, s * 0.9, s * 0.9 * squash(t - 0.8), s * 0.9), WHITE, { shine: 0.08 })
    // Leaves fly off when it rustles.
    if (inside(t, 7.2, 8.4)) for (let i = 0; i < 6; i++) { const q = t - 7.2 - i * 0.12; if (q > 0) P.draw('egg', put(I, ...drop([x + (rnd(i) - 0.5) * 0.8, y + 0.9, z + 0.3], [(rnd(i, 1) - 0.5) * 1.2, 1.2, 0.3], q), 0, 0, t * 5 + i, 0.05, 0.025, 0.015), '#86d392', { shadow: false }) }
  },
}

// ---------- 4. Snowballs ----------

const FORT: V3 = [0.55, ground(0.55, 0.72), 0.72], SLOTS: readonly V3[] = [[-0.17, 0.16, 0], [0, 0.16, 0.02], [0.17, 0.16, 0], [-0.085, 0.44, 0], [0.085, 0.44, 0], [0, 0.71, 0]]
const MADE = (i: number) => 4.8 + i * 0.5, SHOTS = [8.2, 8.7, 9.2], HIT = 11.2
/** Pi's one snowball, rolled bigger and bigger in front of it, then pushed at Ip's pile. */
const bigAt = (t: number, pi: PiBody) => { const r = lerp(0.1, 0.42, k01(t, 4.8, 3)), x = pi.at[0] + 0.42 + r, z = 0.5; return { at: [x, ground(x, z) + r, z] as V3, r } }
/** A snowball bursting where it hits. */
const splat = (P: Pen, at: V3, t0: number, t: number) => { const s = t - t0; if (s > 0 && s < 0.7) for (let i = 0; i < 12; i++) { const a = i * 0.52; dot(P, drop(add(at, [0, 0, 0.1]), [Math.cos(a) * 0.9, 0.8 + Math.abs(Math.sin(a)) * 1.2, 0.2], s), 0.045 * (1 - s / 0.7), WHITE, { shadow: false }) } }
const snow: Scene = {
  name: 'snow', label: 'Snowballs', secs: 17,
  pi: [[0, X, Z, 'wait', REST], [0.6, X, Z, 'star', 0.2], [2.4, X, Z, 'happy', 0.3], [3.1, X, Z, 'shock', 0.6], [3.8, X, Z, 'cross', 0.9], [4.8, X, Z, 'think', 1.2], [6.4, -0.75, 0.45, 'proud', 1.2], [8, -0.75, 0.45, 'oops', 0.9], [9.9, -0.75, 0.45, 'cheeky', 1.1], [10.4, -0.75, 0.45, 'proud', 1.2], [11.2, -0.4, 0.45, 'giggle', 0.6], [12, -0.4, 0.45, 'proud', 0.5], [13.8, -0.4, 0.45, 'happy', 0.7], [14.6, -0.4, 0.45, 'dizzy', 0.4], [15.2, -0.4, 0.45], [16.2, X, Z, 'wait', REST], [16.8, X, Z]],
  ip: [[0, OFF, -0.15, 'plot'], [0.8, OFF, -0.15], [2.2, 0.55, -0.15, 'plot', -1], [2.6, 0.55, -0.15, 'cheeky', -1], [3.3, 0.55, -0.15, 'giggle', -0.8], [3.9, 0.55, -0.15], [4.5, 1.15, 0.35, 'gloat', -0.9], [4.7, 1.15, 0.35, 'plot', -0.6], [7.6, 1.15, 0.35, 'gloat', -0.9], [8.1, 1.15, 0.35, 'tease', -0.9], [9.8, 1.15, 0.35, 'proud', -0.9], [10.6, 1.15, 0.35, 'shock', -0.9], [11.5, 1.15, 0.35, 'dizzy', -0.3], [13.2, 1.15, 0.35, 'fume', -0.9], [13.8, 1.15, 0.35, 'giggle', -0.8], [14.8, 1.15, 0.35, 'cheeky', 0.5], [16.2, OFF, 0.35]],
  says: [[0.7, 'pi', 'Snow!'], [3.2, 'pi', 'Hey!'], [3.4, 'ip', 'Got you!'], [4.3, 'ip', 'Snowball fight!', 0.8], [5.1, 'ip', 'One, two, three…', 1.6], [7, 'pi', 'I only need one.'], [7.6, 'ip', 'SIX!', 0.6], [8.3, 'ip', 'Take that!'], [10, 'pi', 'My turn!'], [10.7, 'ip', 'Uh oh…'], [12, 'pi', 'I win!'], [12.3, 'ip', 'Mmmf!'], [13.9, 'ip', 'Rematch tomorrow!'], [14.7, 'pi', 'Deal!']],
  eye: t => (inside(t, 0.6, 2.4) ? [X + 0.3, 1.6, 0] : inside(t, 10.4, 11.4) ? [0.5, -0.6, 0.5] : null),
  act(t, pi, ip) {
    hold(ip, inside(t, 2, 2.7) || inside(t, 4.6, 7.8) || inside(t, 7.8, 9.4) ? [0.3, -0.15, 0.4] : null)
    // Ip bends down for every snowball; Pi ducks behind its big one while they fly.
    let dip = 0; for (let i = 0; i < 6; i++) dip += hop(t, MADE(i) - 0.35, MADE(i) + 0.05, -0.2)
    lift(ip, dip); lift(pi, -0.35 * k01(t, 8.1, 0.2) * (1 - k01(t, 9.8, 0.25)) + hop(t, 14.6, 15, 0.2))
  },
  draw(P, t, pi, ip) {
    const fade = k01(t, 0, 1) * (1 - k01(t, 15.6, 1.2))
    for (let i = 0; i < 40; i++) {
      const y = 2.3 - ((t * 0.32 + rnd(i, 1) * 3.6) % 3.6), x = -2.6 + rnd(i) * 5.2 + Math.sin(t * 0.6 + i) * 0.25, z = -1.5 + rnd(i, 2) * 2.5
      if (y > ground(x, z)) P.draw('glint', put(I, x, y, z, 0, 0, t + i, 0.05 * fade), WHITE, { shadow: false, glow: 0.5 })
    }
    const ball = (p: V3, r = 0.11, spin = 0) => P.draw('sc-snowball', put(I, p[0], p[1], p[2], spin, spin * 0.7, 0, r / 1.1), WHITE, { shine: 0.3 })
    // The sneak attack, and the cap of snow it leaves on Pi.
    const head = add(pi.at, [0, 0.58, 0])
    if (inside(t, 2, 2.6)) ball(heldBy(ip, 0.1)); if (inside(t, 2.6, 3.1)) ball(toss(heldBy(ip, 0.1), head, t - 2.6, 0.5), 0.11, t * 12)
    splat(P, head, 3.1, t)
    const cap = pop(clamp((t - 3.1) / 0.2, 0, 1)) * (1 - k01(t, 14.6, 0.2)); if (cap > 0) P.draw('sc-snowcap', put(I, head[0], head[1] + 0.02, head[2], 0, 0, 0.15, 0.28 * cap, 0.28 * cap * squash(t - 3.1), 0.28 * cap), WHITE, { shine: 0.3 })
    splat(P, head, 14.7, t)
    // Ip's pile: each snowball made in its hands and put on the pile.
    const mound: V3 = add(ip.at, [0, -0.58, 0.05])
    SLOTS.forEach((o, i) => {
      const made = MADE(i), slot = add(FORT, o), hand = handOf(ip)
      if (inside(t, made - 0.3, made)) ball(hand, 0.16 * pop((t - made + 0.3) / 0.3))
      else if (inside(t, made, made + 0.3)) ball(toss(hand, slot, t - made, 0.3), 0.16)
      else if (inside(t, made + 0.3, HIT)) ball(slot, 0.16 * squash(t - made - 0.3))
      else if (inside(t, HIT, HIT + 0.4)) ball(toss(slot, add(mound, [(i - 2.5) * 0.1, 0, 0.2]), t - HIT, 0.4), 0.16, (t - HIT) * 10)
    })
    // Three throws at Pi, all on the big snowball.
    const big = bigAt(Math.min(t, 10.4), pi), pushed = t < 10.4 ? big : bigAt(t, pi), target = add(pushed.at, [pushed.r * 0.85, pushed.r * 0.2, 0.08])
    for (const s of SHOTS) { if (inside(t, s - 0.35, s)) ball(heldBy(ip, 0.1)); if (inside(t, s, s + 0.45)) ball(toss(heldBy(ip, 0.1), target, t - s, 0.45), 0.11, t * 12); splat(P, target, s + 0.45, t) }
    // Pi's big one: rolled, pushed, and then the whole lot lands on Ip, up to its chin.
    if (t > 4.8 && t < HIT + 0.3) { const k = k01(t, HIT, 0.3), p = mixV(pushed.at, mound, k), r = pushed.r; P.draw('sc-snowball', put(I, p[0], p[1], p[2], 0, 0, -p[0] / Math.max(0.1, r), r / 1.1), WHITE, { shine: 0.3 }) }
    const heap = pop(clamp((t - HIT - 0.2) / 0.3, 0, 1)) * (1 - k01(t, 13.2, 0.25))
    if (heap > 0) { const q = squash(t - HIT - 0.3); P.draw('sc-snowball', put(I, mound[0], mound[1], mound[2], 0, 0.5, 0, (0.66 / q ** 0.5) * heap, 0.6 * q * heap, (0.56 / q ** 0.5) * heap), WHITE, { shine: 0.3 }); ball(add(ip.at, [0.05, 0.62, 0]), 0.1 * heap) }
    if (inside(t, 13.2, 14.2)) for (let i = 0; i < 16; i++) { const s = t - 13.2, a = i * 0.4; ball(drop(add(mound, [0, 0.2, 0]), [Math.cos(a) * 1.1, 2 + rnd(i) * 1.2, Math.sin(a) * 0.5], s, 0.06), 0.07 * (1 - s * 0.6), s * 8 + i) }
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
  says: [[0.6, 'pi', 'Watch this!'], [2.8, 'pi', 'Round and round!'], [5, 'ip', 'Whoa…'], [6.4, 'ip', 'So cool!'], [8.3, 'pi', 'Ha ha!'], [9.1, 'ip', 'I meant to do that.'], [10.3, 'ip', 'It’s a hat now.'], [11, 'pi', 'Nice hat!']],
  eye: t => (inside(t, 1, 8.3) ? planeAt(t, [X + 0.3, 0, Z + 0.4], [0.55, 0.75, 0.35]) : null),
  act(t, pi) { hold(pi, inside(t, 0.8, 1.7) ? [0.3, 0, 0.4] : null) },
  draw(P, t, pi, ip) {
    if (t < 0.8) return
    const top = add(ip.at, [0.02, 0.8, 0]), p = planeAt(t, handOf(pi), top), q = planeAt(t + 0.03, handOf(pi), top), landed = t >= 8.2
    const yaw = landed ? 1.2 : Math.atan2(q[0] - p[0], q[2] - p[2]), climb = landed ? 0.15 : Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2]) || 1e-6)
    // It banks into its turns, like a real glider, and bobs a little as it settles on Ip's head.
    const r = planeAt(t + 0.06, handOf(pi), top), turn = Math.atan2(r[0] - q[0], r[2] - q[2]) - yaw, bank = landed ? Math.sin((t - 8.2) * 9) * 0.15 * Math.exp(-(t - 8.2) * 3) : clamp(-Math.atan2(Math.sin(turn), Math.cos(turn)) * 9, -0.8, 0.8)
    P.draw('sc-plane', put(put(I, p[0], p[1], p[2], 0, yaw, 0), 0, 0, 0, -climb, 0, bank, 2.1), WHITE, { shine: 0.1 })
    // A little trail, so the two laps read.
    if (!landed && t > 1.6) for (let i = 1; i <= 6; i++) dot(P, planeAt(t - i * 0.06, handOf(pi), top), 0.025 * (1 - i / 7), WHITE, { shadow: false, glow: 0.6, alpha: 0.8 })
  },
}

// ---------- 6. Fireflies ----------

const GLYPH: readonly (readonly [number, number])[] = [[-0.55, 0.32], [-0.33, 0.36], [-0.11, 0.37], [0.11, 0.37], [0.33, 0.36], [0.55, 0.4], [-0.27, 0.12], [-0.29, -0.12], [-0.33, -0.36], [0.24, 0.12], [0.25, -0.14], [0.34, -0.36]]
const PI_AT: V3 = [-0.35, 1.2, -0.3], CAUGHT = [2, 3.9, 5.6]
/** Where the nth firefly is, before Pi lets them go. The first three come to Pi's hands; the one Ip jumps at gets away. */
const wander = (i: number, t: number): V3 => {
  const s: V3 = i === 0 ? [-2.1, 0.6, 0] : i === 1 ? [0.2, 1.2, -0.6] : i === 2 ? [1.6, 0.25, 0.6] : [Math.cos(i * 2.4) * 2.6, 0.2 + rnd(i) * 1.6, -1 + rnd(i, 1) * 1.6]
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
/** One firefly: a small dark body, two wings beating too fast to see, and a tail that glows. `way` is where it's heading. */
const firefly = (P: Pen, p: V3, way: V3, t: number, i: number, glow: number) => {
  const yaw = Math.atan2(way[0], way[2] || 1e-6), B = put(I, p[0], p[1], p[2], 0.25 - clamp(way[1] * 8, -0.5, 0.5), yaw, Math.sin(t * 3 + i) * 0.2, 1.7)
  P.draw('sc-firefly', B, WHITE, { shine: 0.35 })
  const flap = Math.sin(t * 38 + i * 2) * 0.6
  for (const s of [-1, 1]) P.draw('sc-wing', put(put(B, s * 0.018, 0.028, 0.0, 0, s > 0 ? 0 : Math.PI, 0.35 + flap), 0, 0, 0, Math.PI / 2), WHITE, { shadow: false, alpha: 0.7, glow: 0.35 })
  const tail = on(B, 0, -0.006, -0.05)
  dot(P, tail, 0.03 * glow, '#fff3a0', FLY); dot(P, tail, 0.12 * glow, '#fff3a0', { shadow: false, glow: 1, alpha: 0.22 })
}
const HANDS = (pi: PiBody) => world(pi, reach(1, [0.12, -0.35, 0.45]))
const fireflies: Scene = {
  name: 'fireflies', label: 'Fireflies', secs: 14.4, when: 'night',
  pi: [[0, X, Z, 'wait', REST], [1.2, X, Z, 'love', 0.3], [2, X, Z, 'happy', 0.2], [3.4, X, Z, 'shock', 0.7], [3.9, X, Z, 'love', 0.2], [5.6, X, Z, 'happy', 0.3], [6.5, X, Z, 'hello', 0.8], [7.6, X, Z, 'star', 0.4], [9.6, X, Z, 'proud', 0.6], [10.6, X, Z, 'love', 0.6], [12.4, X, Z, 'wait', REST], [13.6, X, Z]],
  ip: [[0, OFF, 0.3, 'wait'], [0.8, OFF, 0.3], [2.2, 0.45, 0.35, 'plot', -0.5], [3, 0.45, 0.35, 'party', -0.3], [3.6, 0.45, 0.35, 'oops', -0.6], [4.3, 0.45, 0.35, 'sulk', -0.8], [7.6, 0.45, 0.35, 'shock', -0.3], [8.4, 0.45, 0.35, 'star', -0.3], [10.4, 0.45, 0.35, 'shy', -0.8], [11, 0.45, 0.35, 'love', -0.5], [12.2, 0.45, 0.35, 'cheeky', 0.6], [13.6, OFF, 0.3]],
  says: [[1, 'pi', 'Shh…'], [2.1, 'pi', 'One!', 0.9], [2.5, 'ip', 'I want one!', 0.6], [3, 'ip', 'Got it!', 0.5], [3.6, 'ip', 'Aww…'], [4, 'pi', 'Two!', 0.9], [5.7, 'pi', 'Three!', 0.8], [6.6, 'pi', 'Watch, Ip.'], [8.6, 'ip', 'Wow…'], [9.8, 'pi', 'It’s for you.'], [10.6, 'ip', '…thanks, Pi.']],
  eye: t => (t < 5.6 ? fireflyAt(t < 2 ? 0 : t < 3.9 ? 1 : 2, t, [X, -0.3, Z + 0.45]) : inside(t, 6.8, 9.6) ? PI_AT : null),
  act(t, pi, ip) { hold(pi, inside(t, 1.4, 6.6) ? [0.12, -0.35, 0.45] : null); lift(ip, hop(t, 2.9, 3.4, 0.35)) },
  draw(P, t, pi) {
    const hands = HANDS(pi), show = k01(t, 0, 0.8) * (1 - k01(t, 12.6, 0.8))
    for (let i = 0; i < GLYPH.length; i++) {
      // The nine others join only when the first three are let go.
      const k = i < 3 ? show : k01(t, 6.9, 0.6) * show
      if (k <= 0) continue
      const p = fireflyAt(i, t, hands), q = fireflyAt(i, t + 0.05, hands), glow = (0.75 + Math.abs(Math.sin(t * 2.3 + i * 1.7)) * 0.35) * k
      firefly(P, p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t, i, glow)
      // A trail of sparkles as they fly up into the π.
      if (inside(t, 6.9, 9.2)) for (let j = 1; j <= 4; j++) { const b = fireflyAt(i, t - j * 0.07, hands); dot(P, b, 0.02 * (1 - j / 5) * k, '#fff6c8', { shadow: false, glow: 1, alpha: 0.7 }) }
    }
    // A glow in Pi's cupped hands, brighter with each one.
    const held = CAUGHT.filter(c => t > c).length * (1 - k01(t, 6.6, 0.4))
    if (held > 0) dot(P, hands, 0.08 + held * 0.03, '#fff3a0', { shadow: false, glow: 1, alpha: 0.25 })
  },
}

// ---------- 7. Telescope ----------

/** Where the moon is once the sky is dark: HomeShow.orb at night. */
const MOON: V3 = [Math.cos(2.18) * 6, Math.sin(2.18) * 3.6 - 1.05, -6.6]
const SCOPE_AT: V3 = [0.35, ground(0.35, 0.3) + 1.04, 0.3], SCOPE_FACE = -1.1
const EYE: V3 = [SCOPE_AT[0] + Math.sin(SCOPE_FACE) * 0.5, SCOPE_AT[1] + 0.05, SCOPE_AT[2] + Math.cos(SCOPE_FACE) * 0.5]
const WAY: V3 = (() => { const d: V3 = [-0.95, 0.16, -0.25], l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l] })()
const LENS = add(EYE, [WAY[0] * 0.85, WAY[1] * 0.85, WAY[2] * 0.85])
/** Ip stands with its eye to the big end, looking back down the tube. */
const PEEK: V3 = [LENS[0] - Math.sin(1.1) * 0.5, 0, LENS[2] - Math.cos(1.1) * 0.5]
/** What Pi sees through the telescope, in a round window over its head: the moon, then an eye. */
function view(c: CanvasRenderingContext2D, t: number, w: number, h: number, see: (p: V3) => { x: number; y: number; s: number }) {
  const open = k01(t, 2.6, 0.3) * (1 - k01(t, 5.9, 0.2)); if (open <= 0) return
  const eye = t > 5.1, r = h * 0.17 * open, head = see(add(SCOPE_AT, [0, 0.6, 0])), x = clamp(head.x * w + r * 0.2, r + 6, w - r - 6), y = clamp(head.y * h - r * 1.5, r + 6, h - r - 6)
  c.save(); c.globalAlpha = open
  // Little dots up from Pi to the window, like a thought.
  for (const k of [0.25, 0.55]) { c.beginPath(); c.arc(lerp(head.x * w, x, k), lerp(head.y * h, y + r, k), h * (0.008 + k * 0.012), 0, Math.PI * 2); c.fillStyle = '#fff6e0'; c.fill() }
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#2d2250'; c.fill(); c.lineWidth = Math.max(3, r * 0.08); c.strokeStyle = '#b48cff'; c.stroke(); c.clip()
  if (!eye) {
    c.beginPath(); c.arc(x, y, r * 0.62, 0, Math.PI * 2); c.fillStyle = '#fff1b8'; c.fill()
    for (const [dx, dy, s] of [[-0.2, -0.15, 0.13], [0.22, 0.1, 0.09], [-0.05, 0.28, 0.07]]) { c.beginPath(); c.arc(x + dx * r, y + dy * r, s * r, 0, Math.PI * 2); c.fillStyle = '#ecd98e'; c.fill() }
  } else {
    // Ip's eye, right up against the glass, looking straight back.
    const blink = Math.abs(Math.sin((t - 5.1) * 2.2)) < 0.08 ? 0.15 : 1
    c.beginPath(); c.ellipse(x, y, r * 0.95, r * 0.62 * blink, 0, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill()
    c.beginPath(); c.arc(x, y, r * 0.42 * Math.min(1, blink * 1.5), 0, Math.PI * 2); c.fillStyle = '#ff9d3c'; c.fill()
    c.beginPath(); c.arc(x, y, r * 0.2 * Math.min(1, blink * 1.5), 0, Math.PI * 2); c.fillStyle = '#3b2857'; c.fill()
    c.beginPath(); c.arc(x - r * 0.12, y - r * 0.12, r * 0.08, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill()
    c.lineWidth = r * 0.07; c.strokeStyle = '#5a2f86'; c.beginPath(); c.ellipse(x, y, r * 0.95, r * 0.62 * blink, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke()
  }
  c.restore()
}
const telescope: Scene = {
  name: 'telescope', label: 'Telescope', secs: 15, when: 'night',
  pi: [[0, X, Z, 'wait', REST], [0.4, X, Z, 'aha', 0.9], [0.8, X, Z], [1.8, SCOPE_AT[0], SCOPE_AT[2], 'happy', -0.6], [2.4, SCOPE_AT[0], SCOPE_AT[2], 'think', SCOPE_FACE], [3.2, SCOPE_AT[0], SCOPE_AT[2], 'love', SCOPE_FACE], [5.8, SCOPE_AT[0], SCOPE_AT[2], 'shock', -0.7], [6.1, 0.7, 0.35], [6.6, 0.7, 0.35, 'cross', -0.9], [8.4, 0.7, 0.35, 'think', -0.5], [9.2, 0.7, 0.35, 'love', -0.5], [11.6, 0.7, 0.35, 'happy', -0.8], [12.4, 0.7, 0.35], [13.6, X, Z, 'wait', REST], [14.4, X, Z]],
  ip: [[0, -OFF, 0.1, 'plot'], [3, -OFF, 0.1, 'plot', 1.1], [4.8, PEEK[0], PEEK[2], 'plot', 1.1], [5.3, PEEK[0], PEEK[2], 'cheeky', 1.1], [6.2, PEEK[0], PEEK[2], 'giggle', 0.9], [7.4, PEEK[0], PEEK[2], 'tease', 0.9], [9, PEEK[0], PEEK[2], 'shy', 0.6], [9.6, PEEK[0], PEEK[2], 'love', 0.3], [11.6, PEEK[0], PEEK[2], 'cheeky', -0.5], [11.9, PEEK[0], PEEK[2]], [13.2, -OFF, 0.1]],
  says: [[1, 'pi', 'Telescope time!'], [3, 'pi', 'The moon!'], [4.3, 'ip', 'Tee hee…'], [5.9, 'pi', 'EEK!', 0.8], [6.2, 'ip', 'Boo!', 0.9], [6.9, 'pi', 'Ip!'], [7.4, 'ip', 'Hee hee!'], [8.6, 'pi', 'Look with me?'], [9.2, 'ip', 'Okay.'], [10.2, 'pi', 'So pretty…'], [11.8, 'ip', 'Night, Pi!']],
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
    void far
    P.draw('sc-telescope', put(I, near[0], near[1], near[2], 0, Math.atan2(WAY[2], -WAY[0]), -Math.asin(WAY[1]), s), WHITE, { shine: 0.45 })
  },
  sketch: view,
}

// ---------- 8. Balance ----------

const NAP: V3 = [-0.75, 0, Z], PUT = [6.2, 7.2, 8.2, 9.2]
const SPILL: readonly V3[] = [[-1.55, 0, 0.8], [-0.15, 0, 0.95], [0.1, 0, 0.45]]
const appleAt = (i: number, t: number, pi: PiBody, ip: PiBody): V3 => {
  const fall = 10.35, arms = add(heldBy(ip, 0.15), [(i % 2 ? 0.09 : -0.09), i * 0.09, 0]), wob = Math.sin(t * 3 + i) * 0.012 * i * i, onHead = add(pi.at, [wob, 0.62 + i * 0.29, 0])
  if (t < PUT[i]) return arms
  if (t < PUT[i] + 0.5) return arc(arms, onHead, (t - PUT[i]) / 0.5, 0.25)
  if (t < fall) return onHead
  // Pi wakes, and down they come: the top one into Pi's hand, the rest on the grass.
  if (i === 3) return t < fall + 0.6 ? arc(onHead, heldBy(pi, 0.12), (t - fall) / 0.6, 0.35) : heldBy(pi, 0.12)
  // Knocked off as Pi jumps awake: each one flies its own way and bounces to a stop on the grass.
  const off = add(pi.at, [0, 0.62 + i * 0.29, 0]), to = SPILL[i]
  return bounce(off, [(to[0] - off[0]) * 1.1, 1.4 + i * 0.3, (to[2] - off[2]) * 1.1], t - fall, 0.15)
}
const balance: Scene = {
  name: 'balance', label: 'Balance', secs: 15.6,
  pi: [[0, X, Z, 'wait', REST], [0.8, NAP[0], Z, 'sleep', 0.1], [10.2, NAP[0], Z, 'shock', 0.5], [11, NAP[0], Z, 'aha', 0.6], [11.8, NAP[0], Z, 'happy', 0.6], [13.2, NAP[0], Z, 'giggle', 0.8], [14, NAP[0], Z, 'wait', REST], [15, X, Z]],
  ip: [[0, OFF, 0.3, 'plot'], [2.2, OFF, 0.3], [4, 0.8, 0.3, 'plot', -1], [5.2, 0.8, 0.3, 'cheeky', 0], [6.2, 0.8, 0.3, 'shy', -1], [9.6, 0.8, 0.3, 'gloat', -0.6], [10.5, 0.8, 0.3, 'oops', -0.9], [11.6, 0.8, 0.3, 'shy', -0.8], [12.8, 0.8, 0.3, 'cheeky', 0.8], [13, 0.8, 0.3], [14.4, OFF, 0.3]],
  says: [[1.2, 'pi', 'Yawn… nap time.', 1.2], [4.1, 'ip', 'Apples!'], [5.2, 'ip', 'Shh!'], [6.5, 'ip', 'One…', 0.9], [7.5, 'ip', 'Two…', 0.9], [8.5, 'ip', 'Three…', 0.9], [9.4, 'ip', 'Four!', 0.6], [9.9, 'ip', 'Ta-da!'], [10.3, 'pi', 'Huh?!', 0.7], [10.6, 'ip', 'Oops!'], [11.2, 'pi', 'Ooh, an apple!'], [12.3, 'pi', 'Yum!'], [12.7, 'ip', 'Hee hee!']],
  bare: t => inside(t, 6.2, 10.6),
  act(t, pi, ip) { hold(ip, inside(t, 2.2, 9.6) ? [0.1, -0.4, 0.45] : null); hold(pi, inside(t, 10.5, 13.6) ? [0.25, -0.3, 0.42] : null) },
  draw(P, t, pi, ip) {
    const gone = 1 - k01(t, 14.8, 0.6)
    let top = 0
    for (let i = 0; i < 4; i++) {
      const p = appleAt(i, t, pi, ip)
      // Pi eats the one it caught, in three bites.
      const bites = i === 3 ? 1 - Math.min(3, Math.floor(clamp((t - 11.8) / 0.55, 0, 3.99))) / 3 : gone, r = 0.15 * bites
      if (r <= 0.001) continue
      const rolling = t > 10.35 && i < 3 ? (t - 10.35) * (5 + i) : Math.sin(t * 3 + i) * 0.1
      P.draw('sc-apple', put(I, p[0], p[1], p[2], 0, i * 1.3, rolling, r / 0.12), WHITE, { shine: 0.5 })
      if (inside(t, PUT[i] + 0.5, 10.35)) top = Math.max(top, i + 1)
    }
    // The golden pi rides on top of the pile, higher with every apple.
    if (inside(t, 6.2, 10.6)) { const y = pi.at[1] + Math.max(0.98, 0.7 + top * 0.29 + 0.02) + (t > 10.35 ? -k01(t, 10.35, 0.25) * 0.3 : 0), w = Math.sin(t * 3 + top) * 0.012 * top * top; P.draw('goldPi', put(I, pi.at[0] + w, y, pi.at[2], 0, Math.sin(t * 1.1) * 0.35, w * 3, 0.8), '#ffd86b', { shadow: false, glow: 0.12 }) }
  },
}

// ---------- 9. Truce ----------

const truce: Scene = {
  name: 'truce', label: 'Truce', secs: 14,
  pi: [[0, X, Z, 'wait', REST], [1.2, X, Z, 'cross', 0.9], [2.8, X, Z, 'shock', 0.8], [3.4, X, Z, 'think', 0.8], [4.3, X, Z, 'sad', 0.6], [5.2, X, Z, 'sulk', 0.5], [8.1, X, Z, 'love', 0.8], [9, X, Z, 'happy', 0.6], [12.2, X, Z, 'wait', REST], [13.6, X, Z]],
  ip: [[0, OFF, 0.4, 'shy'], [0.5, OFF, 0.4], [2, 0.55, 0.45, 'shy', -0.9], [2.6, 0.55, 0.45, 'plot', -0.5], [3.4, 0.55, 0.45, 'cheeky', -0.9], [4.6, 0.55, 0.45, 'tease', -0.6], [5.8, 0.55, 0.45, 'think', -0.9], [6.8, 0.55, 0.45, 'shy', -0.9], [8.6, 0.55, 0.45, 'happy', -0.7], [11.6, 0.55, 0.45, 'cheeky', 0.6], [11.9, 0.55, 0.45], [13.2, OFF, 0.4]],
  says: [[1.2, 'pi', 'What do YOU want?', 1], [2.1, 'ip', 'Truce?'], [2.7, 'ip', 'Snap!', 0.6], [3.5, 'ip', 'Here you go.'], [4.5, 'pi', 'That’s tiny…'], [4.9, 'ip', 'Hee hee!', 0.9], [6, 'ip', 'Hmm…', 0.8], [6.9, 'ip', 'Okay, okay.'], [8.2, 'pi', 'Thanks, Ip!'], [9.4, 'ip', 'Crunch!', 0.8], [9.8, 'pi', 'Yum!'], [11.6, 'ip', 'Truce is over!']],
  // Hands stay out in front. Whoever gives reaches across, and whoever takes reaches back, so the piece passes in the open between them.
  act(t, pi, ip) {
    const give = inside(t, 3.2, 4.1) || inside(t, 7, 8.1)
    // And up to the mouth for the bites.
    const mouth: V3 = [0.1, 0, 0.5]
    hold(ip, t < 11.6 ? (give ? [0.12, -0.18, 0.62] : t > 9.1 ? mouth : [0.16, -0.24, 0.5]) : null)
    hold(pi, inside(t, 3.2, 11.6) ? (give ? [0.12, -0.18, 0.62] : t > 9.3 ? mouth : [0.18, -0.24, 0.5]) : null)
  },
  draw(P, t, pi, ip) {
    if (t > 11.6) return
    const S = 1.1, a = heldBy(ip, 0.34 * S), b = heldBy(pi, 0.34 * S), split = k01(t, 2.7, 0.3), swap = k01(t, 7.2, 0.8)
    // Who has which: Ip keeps the big half at first, then thinks better of it.
    const smallTo = t < 3.4 ? a : t < 4 ? arc(a, b, (t - 3.4) / 0.6, 0.15) : mixV(b, a, swap), bigTo = t < 7.2 ? a : arc(a, b, swap, 0.25)
    const bites = (at: number) => 1 - Math.min(5, Math.floor(clamp((t - at) / 0.5, 0, 5.99))) / 5
    for (const [half, at, at0] of [[BIG, bigTo, 9.2], [SMALL, smallTo, 9.4]] as const) {
      const k = bites(at0) * S; if (k <= 0) continue
      const shift = t < 2.7 ? 1 : 1 + split * 0.6, p = t < 3.4 ? add(at, [half.mid[0] * shift * S, half.mid[1] * S, 0.02]) : at
      P.draw(half === BIG ? 'sc-biscuit-big' : 'sc-biscuit-small', put(I, p[0], p[1], p[2], 0, Math.sin(t * 0.8) * 0.2, half === BIG ? -split * 0.15 : split * 0.15, k), WHITE, { shine: 0.12 })
    }
    // Crumbs when it snaps, and with every bite.
    for (const [at0, p] of [[2.7, a], [9.2, t < 7.2 ? a : b], [9.4, t < 7.2 ? b : a]] as const) for (let j = 0; j < (at0 === 2.7 ? 1 : 5); j++) {
      const s = t - at0 - j * 0.5; if (s <= 0 || s >= 1.2) continue
      for (let i = 0; i < 6; i++) dot(P, drop(add(p, [0, 0, 0.1]), [(rnd(i, j) - 0.5) * 1.2, 0.6 + rnd(i, j + 3) * 0.8, 0.2], s, 0.02), 0.025, '#d9a152', { shadow: false })
    }
  },
}

// ---------- 10. Birthday ----------
// Ip never sets the cake down: it carries it in, holds it up for Pi to blow out the candles, and holds it while they share it.
const CANDLES = 7, R = 0.38, FED = 12.8
let cakeSeen: V3 = [-0.3, 1, 0.8]
const cakeAt = (ip: PiBody): V3 => heldBy(ip, 0.2, -0.3)
const birthday: Scene = {
  name: 'birthday', label: 'Birthday', secs: 15,
  pi: [[0, X, Z, 'wait', REST], [1.6, X, Z, 'shock', 0.8], [2.6, X, Z, 'star', 0.6], [4.4, X, Z, 'love', 0.8], [5.6, X, Z, 'aha', 0.5], [6.2, X, Z, 'think', 0.5], [7.4, X, Z, 'party', 0.3], [9, X, Z, 'love', 0.9], [10.4, X, Z, 'cheeky', 0.8], [10.8, X, Z, 'happy', 0.6], [11.2, -1.05, 0.45, 'happy', 0.6], [12.6, -1.05, 0.45, 'wait', 0.4], [13.6, X, Z, 'wait', REST], [14.4, X, Z]],
  ip: [[0, OFF, 0.45, 'shy'], [0.6, OFF, 0.45], [3, 0.5, 0.45, 'shy', -0.7], [3.9, 0.5, 0.45, 'cross', 0.6], [5, 0.5, 0.45, 'shy', -0.6], [5.6, 0.3, 0.5, 'shy', -0.9], [7.8, 0.3, 0.5, 'giggle', -0.6], [8.8, 0.3, 0.5, 'shy', -0.8], [9.8, 0.3, 0.5, 'cross', -0.3], [10.6, 0.3, 0.5, 'happy', -0.7], [11.2, 0.35, 0.55, 'happy', -0.8], [12.4, 0.35, 0.55, 'happy', -0.6], [13, 0.35, 0.55, 'cheeky', 0.6], [14, OFF, 0.45]],
  says: [[1.7, 'pi', 'A cake?!'], [3.1, 'ip', 'Hmph. Here.', 0.9], [4, 'ip', 'It wasn’t my idea!'], [4.8, 'pi', 'Seven days in a row!', 1], [5.8, 'pi', 'Make a wish…', 0.7], [6.5, 'pi', 'Fwoo!', 0.8], [7.5, 'pi', 'Yay!'], [7.9, 'ip', '…yay.'], [9, 'pi', 'Thank you, Ip!'], [9.9, 'ip', 'Don’t mention it!'], [11.4, 'pi', 'Yum!'], [11.6, 'ip', 'Yum!']],
  eye: t => (inside(t, 1.4, 7.2) ? add(cakeSeen, [0, 0.4, 0]) : null),
  // Carried low on the way in, then held up high, like a present, once Pi is to blow.
  act(t, _pi, ip) { hold(ip, t < FED ? (t < 4.8 ? [0.08, -0.42, 0.45] : [0.05, -0.22, 0.55]) : null) },
  draw(P, t, _pi, ip) {
    // Eaten in four bites, from 11.4 on.
    const left = 1 - Math.min(4, Math.floor(clamp((t - 11.4) / 0.35, 0, 4.99))) / 4
    if (left <= 0) return
    const c = cakeAt(ip), s = left, land = 1
    cakeSeen = c
    P.draw('sc-cake', put(I, c[0], c[1], c[2], 0, 0.3, 0, s / land ** 0.5, s * land, s / land ** 0.5), WHITE, { shine: 0.25 })
    const top = c[1] + 0.39 * s * land
    for (let i = 0; i < CANDLES; i++) {
      const a = (i / CANDLES) * Math.PI * 2 + 0.2, at: V3 = [c[0] + Math.cos(a) * R * 0.32, top, c[2] + Math.sin(a) * R * 0.32], tip = add(at, [0, 0.175 * s, 0]), out = 6.6 + i * 0.06
      P.draw('sc-candle', put(I, at[0], at[1], at[2], 0, a, 0, s), WHITE)
      // The flames lean away from Pi's breath just before they go out.
      const blow = inside(t, 6.2, out) ? k01(t, 6.2, 0.3) : 0
      if (t < out) P.draw('egg', put(I, tip[0] + Math.sin(t * 17 + i) * 0.006 + blow * 0.03, tip[1] + 0.045, tip[2], 0, 0, -blow * 0.9, 0.026, 0.05 + Math.sin(t * 23 + i) * 0.008, 0.026), '#ffc23d', FLY)
      else if (t < out + 1.4) { const k = (t - out) / 1.4; dot(P, add(tip, [Math.sin(k * 6 + i) * 0.05, 0.08 + k * 0.6, 0]), 0.03 + k * 0.04, '#d8d0e6', { shadow: false, alpha: 0.6 * (1 - k) }) }
    }
    // Confetti, once the candles are out.
    if (inside(t, 7.2, 10.6)) for (let i = 0; i < 36; i++) {
      // Paper pieces: shot up fast, slowed by the air, then floating down, rocking as they go.
      const k = t - 7.2, v = 2.2 + rnd(i) * 1.6, a = rnd(i, 1) * Math.PI * 2, up = (v / 3) * (1 - Math.exp(-3 * k)) - 0.32 * k, y = top + up, x = c[0] + Math.cos(a) * (1 - Math.exp(-2 * k)) * 0.5 + Math.sin(k * 4 + i) * 0.06 * k, z = c[2] + Math.sin(a) * (1 - Math.exp(-2 * k)) * 0.3
      if (y < ground(x, z)) continue
      P.draw('egg', put(I, x, y, z, Math.sin(k * 6 + i) * 1.2, t * 2 + i, i, 0.04, 0.012, 0.03), SWEETS[i % SWEETS.length], { shadow: false, glow: 0.3 })
    }
  },
}

/** The ten, in the order of the list in docs/characters/README.md. */
export const MORE: readonly Scene[] = [kite, rain, hide, snow, plane, fireflies, telescope, balance, truce, birthday]
/** One line on each, for the lab's buttons. */
export const WHAT: Readonly<Record<string, string>> = {
  kite: 'Pi flies a kite. Ip asks for a turn, shows off “no hands”, and it flies away, until Pi’s golden π fetches it back.',
  rain: 'Pi opens its umbrella and shares it with a soaked Ip. Ip splashes Pi in a puddle, Pi jumps in too, and out comes a rainbow.',
  hide: 'Pi counts to three. Ip crouches behind a bush, and its giggle gives it away.',
  snow: 'Ip hits Pi with a sneaky snowball and builds a pile of six. Pi rolls one giant snowball, and it buries Ip.',
  plane: 'Pi’s paper plane goes round the sky twice and lands on Ip’s head. Ip says it meant that.',
  fireflies: 'Night. Pi catches three fireflies (Ip misses one) and lets them go as a π, for Ip.',
  telescope: 'Night. Pi looks at the moon through a telescope, and Ip’s eye looks back.',
  balance: 'Pi naps. Ip stacks four apples on its head; Pi wakes and catches the last one.',
  truce: 'Ip breaks a biscuit, gives Pi the tiny half, then swaps.',
  birthday: 'For a streak of 7, 30 or 100: Ip brings the cake and says it wasn’t its idea.',
}
