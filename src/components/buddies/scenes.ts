import { clamp, ease, lerp } from '../show/clock'
import { I, put, type V3 } from '../show/solid3d'
import { WHITE, type Feel, type PiBody, type Pen } from './body'

/**
 * The little things Pi and Ip get up to at the top of Home while
 * nobody touches anything. A scene is data: for each of them, where to be when,
 * in what mood and facing which way; plus whatever they carry. HomeShow plays
 * one after another with a rest in between.
 */
/** When, across, towards you, and from then on: a mood and a way to face (0 is you, up is to the right). */
export type Cue = readonly [at: number, x: number, z: number, feel?: Feel, face?: number]
export type SceneName = 'peek' | 'steal' | 'butterfly' | 'nap' | 'chase' | 'gift' | 'stars'
export interface Scene {
  /** One of SceneName for the scenes on Home; the lab's drafts have names of their own. */
  name: string; label: string; secs: number; when?: 'day' | 'night'
  pi: readonly Cue[]; ip: readonly Cue[]
  /** Behind the hill, Ip stands on nothing: how far it's up, from 0 to 1. */ up?: (t: number) => number
  /** Where both look, if not at each other: across and up. */ watch?: (t: number) => readonly [number, number] | null
  /** Something in the scene both turn their heads to follow, if not each other. */ eye?: (t: number) => V3 | null
  /** Whether Pi's golden π is off its head just now. */ bare?: (t: number) => boolean
  /** Whatever the cues can't say (a hand on something), set every moment before they move. */ act?: (t: number, pi: PiBody, ip: PiBody) => void
  /** The scene's own things, drawn after the two of them. */ draw?: (P: Pen, t: number, pi: PiBody, ip: PiBody) => void
  /** What they say, in a bubble over the head: when, who, the words, and for how long (until they next speak, or 1.8 seconds). */ says?: readonly Line[]
  /** Drawn flat over the picture, after the bubbles' turn: `see` gives where a point of the scene is, 0 to 1 across and down, and its size. */ sketch?: (c: CanvasRenderingContext2D, t: number, w: number, h: number, see: (p: V3) => { x: number; y: number; s: number }) => void
}
export type Line = readonly [at: number, who: 'pi' | 'ip', words: string, secs?: number]
/** Where Pi waits, and the edge of the picture. */
export const SPOT: readonly [number, number] = [-1.2, 0.3]
const [X, Z] = SPOT, OFF = 3.6, REST = 0.18
/** Up between two moments. */
const between = (t: number, a: number, b: number, soft = 0.5) => ease(clamp((t - a) / soft, 0, 1)) * (1 - ease(clamp((t - b) / (soft * 0.6), 0, 1)))

export const SCENES: readonly Scene[] = [
  { name: 'peek', label: 'Peekaboo', secs: 6.4, up: t => between(t, 0.2, 5.3),
    pi: [[0, X, Z, 'wait', REST], [4.2, X, Z, 'cross', 0.95], [6, X, Z, 'wait', REST]], ip: [[0, 1.42, -1.9, 'cheeky', -0.35], [2, 1.42, -1.9, 'gloat'], [4.5, 1.42, -1.9, 'shock', -0.5]] },
  // Off with the golden pi, and flat on its back.
  { name: 'steal', label: 'Stolen π', secs: 12,
    pi: [[0, X, Z, 'wait', REST], [3.2, X, Z, 'think', 0], [4, X, Z, 'shock', 0.9], [4.7, X, Z], [5.7, -0.35, 0.45, 'cross', 1.1], [7.3, -0.35, 0.45, 'aha', 0.4], [8.6, -0.35, 0.45, 'tease', 0.9], [10, -0.35, 0.45], [11.2, X, Z, 'proud', REST], [12, X, Z]],
    ip: [[0, OFF, 0, 'plot'], [2.6, -0.42, -0.35, 'plot', -1], [3.1, -0.42, -0.35, 'cheeky', 0.6], [4, -0.42, -0.2], [5.2, 1.3, 0.4, 'tease', -0.9], [6.6, 1.3, 0.4, 'oops', -0.4], [8.7, 1.3, 0.4, 'fume', -0.6], [10.2, 1.3, 0.4], [11.4, OFF, 0.4]] },
  // The toughest rascal in the hills, undone by a butterfly.
  { name: 'butterfly', label: 'Butterfly', secs: 12, when: 'day', up: t => between(t, 4, 11),
    pi: [[0, X, Z, 'wait', REST], [2.4, X, Z, 'happy', 0.2], [4.6, X, Z, 'wait', 0.6], [8.2, X, Z, 'love', 0.7], [10.8, X, Z, 'cheeky', 0.8]], ip: [[0, 1.42, -1.9, 'cheeky', -0.3], [5.6, 1.42, -1.9, 'shock', 0], [6.8, 1.42, -1.9, 'star', 0], [9.8, 1.42, -1.9, 'shy', -0.5]] },
  { name: 'nap', label: 'Nap time', secs: 13,
    pi: [[0, X, Z, 'wait', REST], [0.8, -0.55, Z, 'sleep', REST], [5.6, -0.55, Z, 'shock', 0.5], [6.4, -0.85, Z], [6.9, -0.85, Z, 'cross', 1], [11.6, -0.85, Z, 'wait', REST], [12.6, X, Z]],
    ip: [[0, OFF, 0.2, 'plot'], [1.4, OFF, 0.2], [4.2, 1.1, 0.3, 'plot', -1], [5.5, 1.1, 0.3, 'gloat', -0.9], [7, 0.9, 0.3, 'giggle', -0.2], [9.6, 0.9, 0.3, 'tease', -0.8], [10.6, 0.9, 0.3], [11.8, OFF, 0.2]] },
  // First one runs, then the other.
  { name: 'chase', label: 'Chase', secs: 9.3,
    pi: [[0, X, Z, 'wait', REST], [1.3, X, Z, 'shock', 0.9], [1.7, X, Z], [2.7, -OFF, 0], [3.5, -OFF, 0.2, 'cross'], [5.4, 0.9, 0.4, 'cross', 1.1], [6.8, 0.9, 0.4, 'proud', 0], [8.1, 0.9, 0.4], [9.2, X, Z, 'wait', REST]],
    ip: [[0, OFF, 0.2, 'plot'], [0.3, OFF, 0.2, 'gloat'], [1.9, -0.2, 0.2], [2.9, -3.1, 0.1, 'shock'], [3.05, -3.1, 0.1], [5, OFF, 0.3], [9.3, OFF, 0.3]] },
  // It's just a flower. It doesn't mean anything.
  { name: 'gift', label: 'A flower', secs: 13,
    pi: [[0, X, Z, 'wait', REST], [1.6, X, Z, 'cross', 0.9], [4.2, X, Z, 'shock', 0.9], [5.4, X, Z, 'love', 0.7], [9, X, Z, 'happy', 0.4], [11.4, X, Z, 'wait', REST]],
    ip: [[0, OFF, 0.2, 'wait'], [2.6, 0.25, 0.4, 'shy', -0.8], [3.6, 0.25, 0.4, 'wait', -1], [5.6, 0.25, 0.4, 'shy', -0.5], [7.4, 0.25, 0.4, 'shock', 0], [8.3, 0.25, 0.4, 'cross', 0.1], [9.6, 0.25, 0.4], [11.2, OFF, 0.3]] },
  // For one minute a night they're only friends.
  { name: 'stars', label: 'Shooting stars', secs: 13, when: 'night', watch: t => (t > 0.8 && t < 9.6 ? [0.55, 0.9] : null),
    pi: [[0, X, Z, 'wait', 0.3], [1.6, X, Z, 'aha', 0.3], [3.4, X, Z, 'wait', 0.35], [6, X, Z, 'love', 0.35], [9.8, X, Z, 'cheeky', 0.9], [12.2, X, Z, 'wait', REST]],
    ip: [[0, OFF, 0.1, 'wait'], [1, OFF, 0.1], [3, 0.28, 0.25, 'shy', 0.1], [4.6, 0.28, 0.25, 'star', 0.1], [6.6, 0.28, 0.25, 'love', 0.1], [10, 0.28, 0.25, 'shock', -0.4], [10.8, 0.28, 0.25], [12.2, OFF, 0.2]] },
]

/** The front hill: how high its grass is. The same numbers draw it. */
export const HILL = { at: [-1, -3.05, 0.3], size: [4.6, 2, 2.4] } as const
export const ground = (x: number, z: number) => HILL.at[1] + HILL.size[1] * Math.sqrt(Math.max(0.02, 1 - ((x - HILL.at[0]) / HILL.size[0]) ** 2 - ((z - HILL.at[2]) / HILL.size[2]) ** 2))
/** The far ends of a scene move out with the edge of a wide picture, so nobody pops up in plain sight. */
const edge = (x: number, half: number) => { const a = Math.abs(x); return a < 3 ? x : Math.sign(x) * Math.max(a, half + 1 - (OFF - a)) }
/** Walks a body along its cues; `half` is how far the picture reaches to either side. */
export function follow(b: PiBody, cues: readonly Cue[], t: number, was: number, up?: number, half = 0) {
  let i = 0; while (i < cues.length - 1 && cues[i + 1][0] <= t) i++
  const a = cues[i], c = cues[Math.min(i + 1, cues.length - 1)], k = c[0] > a[0] ? clamp((t - a[0]) / (c[0] - a[0]), 0, 1) : 1, x = lerp(edge(a[1], half), edge(c[1], half), k), z = lerp(a[2], c[2], k), speed = Math.hypot(edge(c[1], half) - edge(a[1], half), c[2] - a[2]) / Math.max(0.01, c[0] - a[0])
  for (const q of cues) if (q[3] && q[0] > was && q[0] <= t) b.set(q[3])
  let face = 0; for (const q of cues) if (q[4] !== undefined && q[0] <= t) face = q[4]
  b.led = true; b.yaw = speed > 0.35 ? Math.atan2(c[1] - a[1], c[2] - a[2]) : face
  b.home = [x, up !== undefined ? -2.75 + up * 1.72 : ground(x, z) + 1.04 + (speed > 1.4 ? Math.abs(Math.sin(t * 11)) * 0.12 : 0), z]
}

const along = (path: readonly (readonly [number, number, number, number])[], t: number): V3 => { let i = 0; while (i < path.length - 2 && path[i + 1][0] <= t) i++; const a = path[i], b = path[i + 1], k = ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)] }
const FLUTTER = [[0, -3.4, 0.2, 0.6], [2.2, -0.35, 0.35, 0.9], [3.6, -0.3, 1, 0.7], [4.8, 0.3, 0.2, 0.4], [6, 1.42, -0.42, -1.35], [9.4, 1.42, -0.42, -1.35], [11.6, 3.6, 0.9, 0.4]] as const
export const flutterAt = (t: number) => along(FLUTTER, t)

/** The things in a scene that aren't Pi or Ip. */
export function props(P: Pen, s: Scene, t: number, pi: PiBody, ip: PiBody) {
  const [ax, ay, az] = pi.at, [bx, by, bz] = ip.at
  if (s.name === 'steal' && pi.bare) {
    const held: V3 = [bx + 0.78, by - 0.1 + Math.sin(t * 6) * 0.06, bz + 0.35], back = t > 6.7, k = back ? 1 - ease(clamp((t - 6.7) / 0.6, 0, 1)) : ease(clamp((t - 2.75) / 0.4, 0, 1))
    P.draw('goldPi', put(I, lerp(ax, held[0], k), lerp(ay + 0.98, held[1], k) + Math.sin(k * Math.PI) * (back ? 0.7 : 0.3), lerp(az, held[2], k), 0, back ? t * 12 : Math.sin(t * 4) * 0.5, Math.sin(t * 9) * 0.2, 1.05), WHITE, { shadow: false, glow: 0.4 })
  }
  if (s.name === 'butterfly') {
    const [x, y, z] = flutterAt(t), sat = t > 6 && t < 9.4, flap = sat ? 0.9 + Math.sin(t * 3) * 0.35 : 0.2 + Math.abs(Math.sin(t * 15)) * 1.15, B = put(I, x, y + (sat ? 0 : Math.sin(t * 5) * 0.12), z, 0.5, Math.sin(t * 1.3) * 0.5, 0, 0.3)
    for (const k of [-1, 1]) for (const low of [0, 1]) P.draw('wing', put(put(B, 0, 0, 0, 0, -k * flap, 0), k * (0.45 - low * 0.08), low ? -0.38 : 0.28, 0, 0, 0, -k * (low ? 2.2 : 0.7), low ? 0.68 : 0.95), low ? '#ff9ecb' : '#ff86bd', { glow: 0.35 })
    P.draw('orb', put(B, 0, 0, 0, 0, 0, 0, 0.09, 0.42, 0.09), '#6a4596')
  }
  if (s.name === 'gift' && t < 11.4) {
    const k = ease(clamp((t - 4.6) / 0.6, 0, 1)), out = ease(clamp((t - 3.5) / 0.4, 0, 1)), from: V3 = [bx + Math.sin(ip.yaw) * (0.35 + out * 0.3), by - 0.75 + out * 0.22, bz + Math.cos(ip.yaw) * 0.5 + 0.15], to: V3 = [ax + 0.42, ay - 0.72, az + 0.55]
    P.draw('flower', put(I, lerp(from[0], to[0], k), lerp(from[1], to[1], k), lerp(from[2], to[2], k), 0, 0.3, lerp(0.35, -0.2, k) + Math.sin(t * 3) * 0.06, 1.15), '#ffd9ec')
  }
  if (s.name === 'stars') for (const [at, x, y] of [[0.9, -0.5, 3.1], [4.6, 1.5, 3.3], [6.2, -2, 3.2]]) {
    const k = (t - at) / 1.1; if (k <= 0 || k >= 1) continue
    for (let i = 0; i < 9; i++) { const q = k - i * 0.03; if (q > 0) P.draw(i ? 'orb' : 'glint', put(I, x + q * 3.6, y - q * 1.7, -6, 0, 0, t * 3, (i ? 0.075 * (1 - i / 9) : 0.42) * Math.sin(k * Math.PI)), '#fff6cf', { glow: 1, shadow: false }) }
  }
}
