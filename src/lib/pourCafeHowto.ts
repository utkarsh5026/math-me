import type { Frame, HowToStep } from './howto'
import type { Pair } from './pour'

/**
 * The Café's How to play: two self-playing steps (serving a customer, and
 * water left over for the next one). Plain data, so pourCafeHowto.test.ts can
 * replay every demo against the Café's real rules in pourCafe.ts. The board
 * that draws it is src/components/CafeHowTo.tsx. How fill, pour and empty
 * work is Pour's own How to play.
 */

export type CafeTarget = 'jug0' | 'jug1' | 'faucet' | 'sink' | 'guest'

export type CafeDemo = {
  s: Pair
  served: number
  /** The jug the hand has picked up. */
  lifted: number | null
  /** The jug pouring into the other one right now. */
  pour: number | null
  /** The jug tipping into a customer's cup right now. */
  serving: number | null
  /** The customer just served, sipping at the counter before they leave. */
  happy: number | null
  /** Paid moves so far: serving is free. */
  moves: number
  /** The shift is done: the stars pop in. */
  glow: boolean
  pi: 'idle' | 'think' | 'cheer'
}

export type CafeStep = HowToStep<CafeDemo, CafeTarget> & { caps: Pair; orders: number[] }

export const CAFE_START: CafeDemo = { s: [0, 0], served: 0, lifted: null, pour: null, serving: null, happy: null, moves: 0, glow: false, pi: 'idle' }
const GLIDE = 650, TAP = 600

/** Writes a demo the way a player plays it. Each move gives the amounts it leads to; the test checks them. */
function script() {
  const frames: Frame<CafeDemo, CafeTarget>[] = []
  let moves = 0, served = 0
  const b = {
    pick(i: number) { frames.push({ hand: `jug${i}` as CafeTarget, ms: GLIDE }, { tap: true, set: { lifted: i }, ms: TAP }); return b },
    fill(s: Pair) { frames.push({ hand: 'faucet', ms: GLIDE }, { tap: true, set: { s, lifted: null, moves: ++moves }, ms: TAP }); return b },
    pour(from: number, s: Pair, extra: Partial<CafeDemo> = {}) {
      frames.push({ hand: `jug${1 - from}` as CafeTarget, ms: GLIDE }, { tap: true, set: { s, lifted: null, pour: from, moves: ++moves, ...extra }, ms: 500 }, { set: { pour: null }, ms: 400 })
      return b
    },
    /** Serve the front customer from the lifted jug `i`: the jug tips into their cup, they sip, then leave. */
    serve(i: number, s: Pair, extra: Partial<CafeDemo> = {}) {
      const k = served++
      frames.push({ hand: 'guest', ms: GLIDE }, { tap: true, set: { s, served, lifted: null, serving: i, happy: k, ...extra }, ms: 500 }, { set: { serving: null }, ms: 700 }, { set: { happy: null }, ms: 500 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const CAFE_HOWTO: CafeStep[] = [
  {
    caps: [3, 5], orders: [3],
    caption: 'Fill a jug, then tap the customer',
    sub: 'A jug holding _exactly_ their order glows. Serving empties it.',
    start: CAFE_START,
    frames: script().pick(0).fill([3, 0]).pick(0).serve(0, [0, 0]).rest(1200).frames,
    still: { s: [3, 0], moves: 1, lifted: 0, hand: 'guest' },
  },
  {
    caps: [3, 5], orders: [2, 3],
    caption: 'Leftover water serves the next customer',
    sub: 'Serving is free. **Par** counts every fill, pour and empty in the shift.',
    start: CAFE_START,
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { pi: 'think' }).pick(1).serve(1, [3, 0]).pick(0).serve(0, [0, 0], { glow: true, pi: 'cheer' }).rest(1800).frames,
    still: { s: [3, 2], moves: 2, pi: 'think', hand: 'jug1' },
  },
]
