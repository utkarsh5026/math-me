import type { Frame, HowToStep } from './howto'

/**
 * The Flood run's How to play: three self-playing steps (moves drip into the
 * bucket, a full bucket floods the cellar, a clean board lets Pi bail). Plain
 * data, so pourFloodHowto.test.ts can replay it against the run's real rules
 * in pourFlood.ts. The board that draws it is src/components/FloodHowTo.tsx.
 * How fill, pour and empty work is Pour's own How to play.
 */

export type FloodTarget = 'jug0' | 'jug1' | 'faucet' | 'sink'
export type FloodDemo = {
  s: number[]
  /** The jug the hand has picked up. */
  lifted: number | null
  /** Moves on this board, and steps of water in the cellar. */
  used: number; water: number
  /** The board is done. */
  done: boolean
}
export type FloodStep = HowToStep<FloodDemo, FloodTarget> & { caps: number[]; target: number }

const GLIDE = 650, TAP = 700
export const FLOOD_START: FloodDemo = { s: [0, 0], lifted: null, used: 0, water: 0, done: false }

/** Writes a demo the way a player plays it. Each move gives the amounts it leads to; the test checks them. */
function script() {
  const frames: Frame<FloodDemo, FloodTarget>[] = []
  let used = 0
  const go = (hand: FloodTarget, s: number[], extra: Partial<FloodDemo>) => { frames.push({ hand, ms: GLIDE }, { tap: true, set: { s, lifted: null, used: ++used, ...extra }, ms: 1000 }); return b }
  const b = {
    pick(i: number) { frames.push({ hand: `jug${i}` as FloodTarget, ms: GLIDE }, { tap: true, set: { lifted: i }, ms: TAP }); return b },
    fill(s: number[], extra: Partial<FloodDemo> = {}) { return go('faucet', s, extra) },
    empty(s: number[], extra: Partial<FloodDemo> = {}) { return go('sink', s, extra) },
    pour(from: number, s: number[], extra: Partial<FloodDemo> = {}) { return go(`jug${1 - from}` as FloodTarget, s, extra) },
    then(set: Partial<FloodDemo>, ms: number) { frames.push({ hand: null, set, ms }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

export const FLOOD_HOWTO: FloodStep[] = [
  {
    caps: [3, 5], target: 2,
    caption: "Every move drips into Pi's bucket",
    sub: 'It takes as many moves as the board needs. Make 2 L in time!',
    start: FLOOD_START,
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { done: true }).rest(1600).frames,
    still: { s: [0, 5], used: 1, lifted: 1, hand: 'jug0' },
  },
  {
    caps: [3, 5], target: 2,
    caption: 'Bucket full? The cellar floods',
    sub: "Each extra move lets in one step. At Pi's nose, the run is over.",
    start: { ...FLOOD_START, water: 3 },
    frames: script().pick(0).fill([3, 0]).pick(0).empty([0, 0]).pick(1).fill([0, 5], { water: 4 }).rest(1700).frames,
    still: { s: [0, 5], used: 3, water: 4 },
  },
  {
    caps: [3, 5], target: 2,
    caption: 'No spill? Pi bails some out',
    sub: "Clear board after board. A wrong _Can't be done_ lets in **two** steps.",
    start: { ...FLOOD_START, water: 4 },
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { done: true }).then({ water: 3 }, 1900).frames,
    still: { s: [3, 2], used: 2, water: 3, done: true },
  },
]
