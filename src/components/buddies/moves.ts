import { clamp, ease } from '../show/clock'
import type { Feel } from './body'

/**
 * How Pi and Ip act with their whole body. Each feeling is a small
 * dance: given the seconds since it began, where the body is (x right, y up, z
 * towards you), how it is turned (yaw round, pitch over, roll to the side) and
 * how stretched it is. Springs in body.ts smooth one into the next, and the
 * feet, cape, ears and cords follow from the movement.
 */
export interface Move { x?: number; y?: number; z?: number; yaw?: number; pitch?: number; roll?: number; sq?: number; /** Kicks the feet in the air. */ kick?: number }
const { sin, cos, abs, PI } = Math, TAU = PI * 2
/** 0 to 1 between two moments, soft at both ends. */
const go = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a), 0, 1))
/** There and back between two moments. */
const stay = (t: number, a: number, b: number, soft = 0.25) => go(t, a, a + soft) * (1 - go(t, b - soft, b))
/** A jump that starts at `a`, lasts `d` and goes up `h`. */
const jump = (t: number, a: number, d: number, h: number) => { const u = (t - a) / d; return u > 0 && u < 1 ? 4 * h * u * (1 - u) : 0 }
/** Crouching just before a jump. */
const dip = (t: number, a: number, k = 0.16) => (t > a - 0.22 && t < a ? -k * sin(((t - a + 0.22) / 0.22) * PI) : 0)

export const MOVES: Record<Feel, (s: number) => Move> = {
  // Shifts its weight, and now and then bounces on its toes.
  wait: s => { const t = s % 9; return { yaw: sin(s * 0.7) * 0.16, x: sin(s * 0.45) * 0.05, roll: sin(s * 0.9) * 0.035, y: jump(t, 5.6, 0.3, 0.1) + jump(t, 5.95, 0.3, 0.07), sq: dip(t, 5.6, 0.08) } },
  // Runs up from the back, hops to a stop and leans in to wave.
  hello: s => ({ z: -1.5 + 1.75 * go(s, 0, 0.8), y: jump(s, 0.75, 0.42, 0.34) + jump(s % 2.6, 1.9, 0.36, 0.14), sq: dip(s, 0.75), pitch: 0.12 * go(s, 1, 1.3), yaw: 0.12 * sin(s * 2) }),
  point: s => ({ x: 0.12 * go(s, 0, 0.3), y: jump(s, 0.05, 0.36, 0.2), yaw: 0.28 * go(s, 0.1, 0.4) }),
  // Paces up and down, stopping to look up.
  think: s => { const t = s % 6, a = go(t, 0.3, 1.9), b = go(t, 3.3, 4.9); return { x: 0.55 * (a - b) - 0.2, yaw: 1.05 * stay(t, 0.2, 2.1) - 1.05 * stay(t, 3.2, 5.1) } },
  // Sidles across on tiptoe, then a twirl of the cape.
  cheeky: s => { const t = s % 4.4; return { x: 0.42 * sin((t / 4.4) * TAU), y: abs(sin(t * 7)) * 0.05 + jump(t, 3.2, 0.5, 0.26), yaw: TAU * go(t, 3.15, 3.8), sq: dip(t, 3.2, 0.1) } },
  // Creeps all the way round in a crouch, then stops to rub its hands.
  plot: s => { const t = s % 5.4, a = TAU * go(t, 0.5, 3.4), on = stay(t, 0.4, 3.5); return { x: 0.68 * sin(a), z: 0.5 * cos(a) - 0.5, yaw: a + (PI / 2) * on, y: -0.03 * on + abs(sin(t * 8)) * 0.035 * on, sq: -0.06 * on, pitch: 0.1 } },
  // Laughs so hard that it falls over and kicks its feet.
  giggle: s => { const t = s % 5, d = stay(t, 1, 3.9, 0.35); return { pitch: -1.28 * d, y: -0.2 * d + jump(t, 0.95, 0.4, 0.16) + jump(t, 3.7, 0.45, 0.2), yaw: 0.75 * d, roll: sin(t * 9) * 0.07 * d, x: -0.12 * d, kick: d } },
  // Turns its back, wiggles, spins round and sticks its tongue out.
  tease: s => { const t = s % 4, back = stay(t, 0.25, 1.75, 0.3); return { yaw: t < 1 ? PI * back : PI + PI * go(t, 1.4, 1.8), roll: sin(t * 15) * 0.16 * back, x: sin(t * 15) * 0.05 * back, y: jump(t, 1.45, 0.42, 0.3) + jump(t, 2.3, 0.3, 0.12) + jump(t, 2.7, 0.3, 0.12), pitch: -0.12 * back + 0.14 * go(t, 1.8, 2.1), z: 0.3 * go(t, 1.7, 2) * (1 - go(t, 3.6, 4)) } },
  // A twirling leap, then skips round in a ring.
  happy: s => { const t = s % 4, a = TAU * go(t, 1, 3.3), on = stay(t, 0.95, 3.4); return { y: jump(t, 0.14, 0.72, 0.85) + abs(sin(t * 8.6)) * 0.16 * on + jump(t, 3.45, 0.4, 0.3), yaw: TAU * go(t, 0.16, 0.84) + a + (PI / 2) * on, x: 0.72 * sin(a), z: 0.55 * cos(a) - 0.55, sq: dip(t, 0.14, 0.1) + dip(t, 3.45) } },
  // Side to side, a backflip, a spin.
  party: s => { const t = s % 5; const side = stay(t, 0, 2.3, 0.2) + stay(t, 3.9, 5, 0.2); return { x: 0.5 * sin(t * 5.4) * side, roll: -0.2 * sin(t * 5.4) * side, y: abs(sin(t * 5.4)) * 0.26 * side + jump(t, 2.5, 0.85, 1.05) + jump(t, 3.45, 0.4, 0.3), pitch: -TAU * go(t, 2.58, 3.28), yaw: TAU * go(t, 3.4, 3.95), sq: dip(t, 2.5, 0.2), kick: stay(t, 2.5, 3.35, 0.1) * 0.6 } },
  // Bounds right up to the glass and quivers there.
  star: s => ({ z: 1.25 * go(s, 0.15, 0.6), y: jump(s, 0.12, 0.5, 0.5) + 0.05 + abs(sin(s * 7)) * 0.07, pitch: 0.1 * go(s, 0.5, 0.8), sq: dip(s, 0.12, 0.1) }),
  // Waltzes with itself.
  love: s => { const t = s % 6; return { x: 0.36 * sin((t / 6) * TAU), z: -0.18 + 0.18 * cos((t / 6) * TAU), roll: 0.12 * sin(t * 2.1), yaw: 0.35 * sin(t * 1.05) + TAU * go(t, 3.4, 5), y: abs(sin(t * 2.1)) * 0.08 } },
  // Crouches, then the idea shoots it into the air.
  aha: s => ({ y: jump(s, 0.24, 0.8, 1) + 0.04, yaw: TAU * go(s, 0.28, 0.9), sq: dip(s, 0.24, 0.24), z: 0.3 * go(s, 0.3, 0.9) }),
  // Struts down to the front and strikes a pose.
  proud: s => { const t = s % 6.5; return { z: -0.9 + 1.25 * go(t, 0.1, 1.9) - 1.25 * go(t, 5.3, 6.4), yaw: TAU * go(t, 2.1, 2.6) + PI * stay(t, 5.1, 6.45, 0.2), roll: 0.07 * sin(t * 8) * stay(t, 0, 2), y: jump(t, 2.05, 0.45, 0.24), pitch: -0.1 } },
  // Shoots up and back, and lands trembling.
  shock: s => ({ y: jump(s, 0, 0.5, 0.95) + jump(s, 0.5, 0.25, 0.14), z: -0.75 * go(s, 0, 0.45), x: sin(s * 52) * 0.016 * go(s, 0.5, 0.7), pitch: -0.14 * go(s, 0, 0.3), kick: stay(s, 0, 0.5, 0.1) }),
  // Its feet slide away. Up, down, and it sits there.
  oops: s => ({ z: 0.3 * go(s, 0, 0.35), pitch: -1.3 * stay(s, 0.08, 0.85, 0.24) - 0.2 * stay(s, 0.7, 2.2), y: jump(s, 0.08, 0.5, 0.45) - 0.24 * stay(s, 0.4, 2.2, 0.2) + jump(s, 2.05, 0.35, 0.18), kick: stay(s, 0.05, 0.9, 0.1), roll: sin(s * 3) * 0.04 }),
  // Stomps off, turns its back, and checks that you are watching.
  sulk: s => { const w = stay(s, 0, 1.3, 0.1), t = Math.max(0, s - 1.4) % 4, peek = s > 1.4 ? stay(t, 0.9, 3.2) : 0; return { x: 0.55 * go(s, 0, 1.2), y: abs(sin(s * 8.5)) * 0.14 * w + jump(s, 1.2, 0.25, 0.1), yaw: 1.5 * go(s, 0, 0.3) + 0.95 * go(s, 1.15, 1.4) - 2 * peek, sq: -0.04, roll: 0.05 } },
  // Leans its whole weight in.
  push: s => ({ pitch: 0.3 * go(s, 0, 0.12), sq: -0.05 + sin(s * 30) * 0.01 }),
  // Sits down to it and rocks a little.
  knit: s => ({ y: -0.16 * go(s, 0, 0.4), pitch: 0.08, roll: sin(s * 3.4) * 0.05, sq: -0.05 + abs(sin(s * 7)) * 0.02 }),
  // One stamp, then a huff every so often.
  cross: s => { const t = s % 2.6; return { y: jump(s, 0.02, 0.26, 0.14), sq: s > 1 ? 0.05 * stay(t, 1.4, 2, 0.2) - 0.05 * stay(t, 1.9, 2.4, 0.15) : 0, roll: 0.05, pitch: 0.04 } },
  // Sinks down and rocks a little.
  sad: s => ({ y: -0.24 * go(s, 0.2, 1.1), pitch: 0.14 * go(s, 0.2, 1), roll: 0.07 * sin(s * 1.4), yaw: 0.3 * go(s, 0.3, 1.2), sq: -0.05 }),
  // Spins like a top, staggers, falls over, gets up again.
  dizzy: s => { const t = s % 5.6, w = stay(t, 0.9, 3.4), d = stay(t, 3.3, 4.9, 0.35); return { yaw: TAU * 3 * go(t, 0, 1.1), x: 0.42 * sin(t * 2.6) * w + 0.2 * d, z: 0.25 * sin(t * 3.7) * w, roll: 0.26 * sin(t * 3.1) * w - 1.3 * d, y: -0.26 * d + jump(t, 4.6, 0.4, 0.15) } },
  // Backs away behind its own shoulder.
  shy: s => ({ z: -0.4 * go(s, 0, 0.8), yaw: -0.85 * go(s, 0.1, 0.7) + 0.6 * stay(s % 4, 2, 3.4), roll: 0.06 * sin(s * 2.2), sq: -0.03 }),
  // Rocks with laughter, then a leap with the cape flying.
  gloat: s => { const t = s % 4.6; return { pitch: -0.24 * stay(t, 0, 2.6), y: abs(sin(t * 9)) * 0.06 * stay(t, 0, 2.6) + jump(t, 2.75, 0.75, 0.85) + jump(t, 3.7, 0.3, 0.12) + jump(t, 4.05, 0.3, 0.12), yaw: TAU * go(t, 2.8, 3.45), sq: dip(t, 2.75, 0.18), z: 0.25 * go(t, 2.8, 3.4) * (1 - go(t, 4.2, 4.6)) } },
  // Stamps in a circle, then throws itself down and drums on the floor.
  fume: s => { const t = s % 5, on = stay(t, 0, 2.5, 0.2), a = TAU * go(t, 0.2, 2.4), d = stay(t, 2.55, 4.5, 0.3); return { x: 0.5 * sin(a), z: 0.4 * cos(a) - 0.4, yaw: a + (PI / 2) * stay(t, 0.1, 2.5) + 0.75 * d, y: abs(sin(t * 9.5)) * 0.2 * on + jump(t, 2.45, 0.4, 0.5) - 0.26 * d + jump(t, 4.3, 0.35, 0.15), pitch: 1.3 * d, kick: d, sq: abs(sin(t * 22)) * 0.05 * d } },
  // Curls up on its side.
  sleep: s => ({ roll: 1.25 * go(s, 0.7, 1.7), y: -0.25 * go(s, 0.7, 1.7), x: 0.3 * go(s, 0.7, 1.7), yaw: -0.1, sq: sin(s * 1.5) * 0.02 }),
}
