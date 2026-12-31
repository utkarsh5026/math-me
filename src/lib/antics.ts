import { pick, type Rng } from './rng'

/**
 * A cast that keeps busy while the player thinks (K6 in docs/feel/kit.md):
 * what every game's little scenes have in common. Each game deals its own
 * scenes (hexAntics.ts, liarsAntics.ts) out of these parts, for show only.
 */

/** One part of a scene: who (a place on the board), what they do, whom they do it to, when it starts and how long it lasts, in ms. */
export interface Part<A extends string> { at: number; act: A; to: number; wait: number; ms: number }

/** Somebody does something alone, with an eye on anybody else there is. `lonely` is where they look if there is nobody. */
export function alone<A extends string>(at: number, folk: readonly number[], acts: readonly (readonly [A, number])[], rng: Rng, lonely: () => number): Part<A>[] {
  const [act, ms] = pick(rng, acts), others = folk.filter(j => j !== at)
  return [{ at, act, to: others.length ? pick(rng, others) : lonely(), wait: 0, ms }]
}

/** The part somebody is playing at time `t`, in seconds, out of parts that were dealt at `t0`. */
export const busyAt = <P extends Part<string> & { t0: number }>(parts: readonly P[], at: number, t: number): P | undefined => parts.find(p => p.at === at && t >= p.t0 + p.wait / 1000 && t < p.t0 + (p.wait + p.ms) / 1000)
