import { MAX_LEVEL, MIN_LEVEL, type Op } from './problems'

/**
 * Adaptive difficulty as a "staircase".
 *
 * Learning is fastest near the edge of ability: hard enough that you have to work,
 * easy enough that you mostly succeed (~80–85% success is the usual sweet spot).
 * A staircase finds that edge automatically: fast + correct → step up a little,
 * wrong → step down more. Because down-steps are larger than up-steps, the level
 * settles where you succeed roughly down / (up + down) = 0.9 / 1.25 ≈ 72% of the
 * time (higher when some correct answers are slow), right in that zone.
 */
export const UP_FAST = 0.35
export const UP_SLOW = 0.1
export const DOWN = 0.9

/** How long a "fluent" answer should take at a given level, in ms. */
export function targetMs(op: Op, level: number): number {
  const base = op === 'mul' || op === 'div' || op === 'sq' ? 2600 : 2000
  return base + 650 * (level - 1)
}

export function nextLevel(level: number, op: Op, correct: boolean, ms: number): number {
  let l = level
  if (!correct) l -= DOWN
  else if (ms <= targetMs(op, level)) l += UP_FAST
  else l += UP_SLOW
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, l))
}
