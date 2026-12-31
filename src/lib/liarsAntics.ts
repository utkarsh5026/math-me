import type { Rng } from './rng'

/**
 * What the people of Liars get up to while the player thinks: they glance
 * about, scratch, yawn (and yawns are catching), whisper to a neighbour, wave
 * across the room, sneeze, stretch, nod off. Only for show.
 *
 * Nobody may look guilty, so nothing here can be told who lies: a scene is
 * dealt from the shape of the board, who has time, and the dice. It isn't even
 * told who has been marked. src/lib/liarsAntics.test.ts and the show's own
 * test hold it to that.
 */

export type Antic = 'glance' | 'scratch' | 'yawn' | 'whisper' | 'listen' | 'giggle' | 'hum' | 'nod off' | 'wave' | 'tidy' | 'sneeze' | 'bless' | 'stretch' | 'puff' | 'peek'
/** One person's part: who, what they do, who they do it to (themselves if nobody), when it starts and how long it lasts, in ms. */
export type Part = { at: number; act: Antic; to: number; wait: number; ms: number }
type Shape = { rows: number; cols: number }

/** Things to do alone. None of them is what a cartoon does when it has something to hide: no sweating, no whistling, no shifty eyes. */
const ALONE: readonly (readonly [Antic, number])[] = [['glance', 1300], ['scratch', 1500], ['hum', 2400], ['nod off', 3200], ['tidy', 1200], ['stretch', 1900], ['puff', 1500], ['peek', 1700]]

/** The people right next to somebody, left and right, whom a whisper reaches. */
export const beside = (b: Shape, i: number) => { const c = i % b.cols; return [...(c > 0 ? [i - 1] : []), ...(c < b.cols - 1 ? [i + 1] : [])] }
/** Everyone around somebody, up, down, left and right. */
const around = (b: Shape, i: number) => [...beside(b, i), ...(i >= b.cols ? [i - b.cols] : []), ...(i < b.cols * (b.rows - 1) ? [i + b.cols] : [])]

/** A little scene for people who have time (`free`), picked at random. No scene if nobody has. */
export function scene(b: Shape, free: readonly number[], rng: Rng): Part[] {
  const any = <T,>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)]
  if (!free.length) return []
  const at = any(free), can = (xs: number[]) => xs.filter(j => free.includes(j)), roll = rng()
  const next = can(beside(b, at)), near = can(around(b, at)), others = free.filter(j => j !== at)
  if (roll < 0.24 && next.length) {
    const to = any(next)
    return [{ at, act: 'whisper', to, wait: 0, ms: 2100 }, { at: to, act: 'listen', to: at, wait: 200, ms: 1900 }, { at, act: 'giggle', to, wait: 2200, ms: 1100 }, { at: to, act: 'giggle', to: at, wait: 2150, ms: 1200 }]
  }
  if (roll < 0.4) {
    const parts: Part[] = [{ at, act: 'yawn', to: at, wait: 0, ms: 1900 }]
    if (near.length && rng() < 0.7) parts.push({ at: any(near), act: 'yawn', to: at, wait: 1100, ms: 1900 })
    return parts
  }
  if (roll < 0.5) return [{ at, act: 'sneeze', to: at, wait: 0, ms: 1700 }, ...near.map((j, k): Part => ({ at: j, act: 'bless', to: at, wait: 950 + k * 60, ms: 1100 }))]
  if (roll < 0.6 && others.length) {
    const to = any(others)
    return [{ at, act: 'wave', to, wait: 0, ms: 1700 }, { at: to, act: 'wave', to: at, wait: 700, ms: 1500 }]
  }
  const [act, ms] = any(ALONE)
  return [{ at, act, to: others.length ? any(others) : at, wait: 0, ms }]
}
