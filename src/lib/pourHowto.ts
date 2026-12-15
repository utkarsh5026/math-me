import type { Frame, HowToStep } from './howto'

/**
 * Pour's How to play: four self-playing steps (moves, the goal and par,
 * "Can't be done", and Trio's three jugs). Plain data, so pourHowto.test.ts can replay every demo
 * against Pour's real rules. The board that draws it is src/components/PourHowTo.tsx.
 */

export type PourTarget = 'jug0' | 'jug1' | 'jug2' | 'faucet' | 'sink' | 'cant'

export type PourDemo = {
  /** One amount per jug: two jugs, or three on the Trio step. */
  s: number[]
  /** The jug the hand has picked up. */
  lifted: number | null
  /** The jug tipping right now, and the jug its water goes into. */
  pour: number | null
  to: number | null
  moves: number
  /** The target is made: the jug glows and the stars pop in. */
  glow: boolean
  pi: 'idle' | 'think' | 'cheer' | 'aha'
  cant: 'idle' | 'right'
}

export type PourStep = HowToStep<PourDemo, PourTarget> & {
  caps: number[]
  target: number | null
  sink?: boolean
  cant?: boolean
}

const START: PourDemo = { s: [0, 0], lifted: null, pour: null, to: null, moves: 0, glow: false, pi: 'idle', cant: 'idle' }
const GLIDE = 650, TAP = 600

/**
 * Writes a demo the way a player would play it: pick a jug up, then tap where
 * its water goes. Each move gives the amounts it leads to; the test checks them.
 */
function script() {
  const frames: Frame<PourDemo, PourTarget>[] = []
  let moves = 0
  const jug = (i: number) => `jug${i}` as PourTarget
  const b = {
    pick(i: number) { frames.push({ hand: jug(i), ms: GLIDE }, { tap: true, set: { lifted: i }, ms: TAP }); return b },
    fill(s: number[], extra: Partial<PourDemo> = {}) { frames.push({ hand: 'faucet', ms: GLIDE }, { tap: true, set: { s, lifted: null, moves: ++moves, ...extra }, ms: TAP }); return b },
    empty(s: number[], extra: Partial<PourDemo> = {}) { frames.push({ hand: 'sink', ms: GLIDE }, { tap: true, set: { s, lifted: null, moves: ++moves, ...extra }, ms: TAP }); return b },
    /** Pour the lifted jug `from` into jug `to` (with two jugs, the other one): tip it, then stand it back up. */
    pour(from: number, s: number[], extra: Partial<PourDemo> = {}, to = 1 - from) {
      frames.push({ hand: jug(to), ms: GLIDE }, { tap: true, set: { s, lifted: null, pour: from, to, moves: ++moves, ...extra }, ms: 500 }, { set: { pour: null, to: null }, ms: 400 })
      return b
    },
    claim(extra: Partial<PourDemo>) { frames.push({ hand: 'cant', ms: 800 }, { tap: true, set: { cant: 'right', ...extra }, ms: TAP }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const POUR_HOWTO: PourStep[] = [
  {
    caps: [3, 5], target: null, sink: true,
    caption: 'Tap a jug, then where its water goes',
    sub: 'The tap fills it, the sink empties it, the other jug takes what fits.',
    start: START,
    frames: script().pick(0).fill([3, 0]).pick(0).pour(0, [0, 3]).pick(1).empty([0, 0]).rest(900).frames,
    still: { s: [0, 3], lifted: 0, hand: 'jug1' },
  },
  {
    caps: [3, 5], target: 2,
    caption: 'Make the exact amount in either jug',
    sub: 'Fewest moves is **par**. Match it for 3 stars.',
    start: START,
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { glow: true, pi: 'cheer' }).rest(2200).frames,
    still: { s: [3, 2], moves: 2, glow: true, pi: 'cheer' },
  },
  {
    caps: [2, 4], target: 3, cant: true,
    caption: "Some boards can't be done",
    sub: "Spot _why_, then press **Can't be done**. A wrong guess caps your stars at 2.",
    start: START,
    frames: script().pick(0).fill([2, 0]).pick(0).pour(0, [0, 2], { pi: 'think' }).rest(900).claim({ pi: 'aha' }).rest(2600).frames,
    still: { s: [0, 2], moves: 2, cant: 'right', pi: 'aha' },
  },
  {
    // No two of these jugs can make 5: 3 and 4 are too small, 3 and 12 go in 3s, 4 and 12 in 4s.
    caps: [3, 4, 12], target: 5,
    caption: 'On Trio, pour any jug into any other',
    sub: 'Every **Trio** board needs all three jugs.',
    start: { ...START, s: [0, 0, 0] },
    frames: script().pick(2).fill([0, 0, 12]).pick(2).pour(2, [3, 0, 9], {}, 0).pick(2).pour(2, [3, 4, 5], { glow: true, pi: 'cheer' }, 1).rest(2200).frames,
    still: { s: [3, 4, 5], moves: 3, glow: true, pi: 'cheer' },
  },
]
