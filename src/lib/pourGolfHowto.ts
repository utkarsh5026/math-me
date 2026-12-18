import type { Frame, HowToStep } from './howto'

/**
 * Pour golf's How to play: three self-playing steps (a hole at par, a hole one
 * over, and the card adding up). Plain data, so pourGolfHowto.test.ts can
 * replay every move against Pour's real rules and check each stroke count
 * against the board's real par. The board that draws it is
 * src/components/GolfHowTo.tsx. How fill, pour and empty work is Pour's own
 * How to play.
 */

export type GolfTarget = 'jug0' | 'jug1' | 'faucet' | 'sink' | 'next'

export type GolfDemo = {
  s: number[]
  strokes: number
  /** The jug the hand has picked up. */
  lifted: number | null
  /** The jug pouring into the other one right now. */
  pour: number | null
  /** The hole is done: the ball drops in the cup and the score stamps in. */
  holed: boolean
  /** Strokes over par on each hole played so far (the course map's flags). */
  card: number[]
  /** The round is over: the total shows. */
  done: boolean
}

export type GolfStep = HowToStep<GolfDemo, GolfTarget> & {
  /** 'hole' shows one hole's jugs; 'course' shows the map of nine flags and the round's total. */
  kind: 'hole' | 'course'
  caps: number[]
  target: number
}

export const GOLF_START: GolfDemo = { s: [0, 0], strokes: 0, lifted: null, pour: null, holed: false, card: [], done: false }
const GLIDE = 650, TAP = 600

/** Writes a hole's demo the way a player plays it. Each move gives the amounts it leads to; the test checks them. */
function script() {
  const frames: Frame<GolfDemo, GolfTarget>[] = []
  let strokes = 0
  const b = {
    pick(i: number) { frames.push({ hand: `jug${i}` as GolfTarget, ms: GLIDE }, { tap: true, set: { lifted: i }, ms: TAP }); return b },
    fill(s: number[]) { frames.push({ hand: 'faucet', ms: GLIDE }, { tap: true, set: { s, lifted: null, strokes: ++strokes }, ms: TAP }); return b },
    /** `then` lands as the pour settles: here, the hole-out. */
    pour(from: number, s: number[], then: Partial<GolfDemo>) {
      frames.push({ hand: `jug${1 - from}` as GolfTarget, ms: GLIDE }, { tap: true, set: { s, lifted: null, pour: from, strokes: ++strokes }, ms: 500 }, { set: { pour: null, ...then }, ms: 400 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

/** Eight holes already played on the last step's card: one bogey among them. */
const EIGHT = [0, 0, 1, 0, 0, 0, 0, 0]

export const GOLF_HOWTO: GolfStep[] = [
  {
    kind: 'hole', caps: [3, 5], target: 2,
    caption: 'Every move is a stroke',
    sub: 'Make the amount. **Par** is the fewest moves it can take.',
    start: GOLF_START,
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { holed: true }).rest(1800).frames,
    still: { s: [0, 5], strokes: 1, lifted: 1, hand: 'jug0' },
  },
  {
    kind: 'hole', caps: [3, 5], target: 3,
    caption: 'Each move over par adds one',
    sub: 'One over is a _bogey_. Restarting a hole keeps your strokes.',
    start: GOLF_START,
    frames: script().pick(1).fill([0, 5]).pick(1).pour(1, [3, 2], { holed: true }).rest(1800).frames,
    still: { s: [3, 2], strokes: 2, holed: true },
  },
  {
    kind: 'course', caps: [3, 5], target: 2,
    caption: 'Nine holes make one round',
    sub: 'Everyone gets the same course today. **E** means par on every hole.',
    start: { ...GOLF_START, card: EIGHT },
    frames: [
      { set: { card: [...EIGHT, 0] }, ms: 1100 },
      { hand: 'next', ms: GLIDE },
      { tap: true, set: { done: true }, ms: 1800 },
      { hand: null, ms: 600 },
    ],
    still: { card: [...EIGHT, 0], done: true },
  },
]
