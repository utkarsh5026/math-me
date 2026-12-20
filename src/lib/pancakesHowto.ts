import { replay, type Frame, type HowToStep } from './howto'

/**
 * Pancakes' How to play: two self-playing steps on a stack of four, smaller
 * than Learn's five (a flip turns over a pancake and every pancake above it,
 * and a stack sorted in exactly par). Plain data, so pancakesHowto.test.ts can
 * replay every demo against Pancakes' real rules: every flip is the game's
 * flip at the pancake the hand pressed, and par comes from the exact solver.
 * The board that draws it is src/components/PancakesHowTo.tsx.
 */

/** The hand points at a pancake by its place from the top (p0 is the top one). */
export type PancakesTarget = `p${number}`

export type PancakesDemo = {
  /** Sizes from the top, as in src/lib/pancakes.ts. */
  stack: readonly number[]
  /** The pancake pressed: it and every pancake above it are lifted, with the spatula under it. */
  lift: number | null
  flips: number
  /** Where the flip just made had the spatula, so the pancakes it turned over hop. */
  last: number | null
  /** Sorted and served: syrup, butter and stars. */
  served: boolean
  pi: 'focus' | 'party'
}

export type PancakesStep = HowToStep<PancakesDemo, PancakesTarget> & {
  /** The goal step shows the flip count, par and stars. */
  goal: boolean
}

const GLIDE = 650, HOLD = 650, LAND = 1000

const fresh = (stack: readonly number[]): PancakesDemo => ({ stack, lift: null, flips: 0, last: null, served: false, pi: 'focus' })

/**
 * Writes a demo the way a player plays: press a pancake (it lifts with every
 * pancake above it), let go to flip. Each flip states the stack it leads to;
 * the test checks it with the game's own flip.
 */
function script() {
  const frames: Frame<PancakesDemo, PancakesTarget>[] = []
  let flips = 0
  const b = {
    flip(k: number, stack: readonly number[]) {
      frames.push(
        { hand: `p${k}`, ms: GLIDE },
        { tap: true, set: { lift: k, last: null }, ms: HOLD },
        { set: { stack, lift: null, flips: ++flips, last: k }, ms: LAND },
      )
      return b
    },
    serve() { frames.push({ hand: null, set: { served: true, pi: 'party', last: null }, ms: 2600 }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

// Step 1: a small flip (the top two), then the whole stack. It isn't sorted yet; that's step 2.
const flipping: PancakesStep = {
  goal: false,
  caption: 'Press a pancake, then let go to flip',
  sub: 'It turns over with every pancake above it.',
  start: fresh([2, 4, 1, 3]),
  frames: script().flip(1, [4, 2, 1, 3]).flip(3, [3, 1, 2, 4]).rest(900).frames,
  still: { lift: 1, hand: 'p1' },
}

// Step 2: carries on from step 1's stack, sorted in par.
const sorting: PancakesStep = {
  goal: true,
  caption: 'Sort the stack, smallest on top',
  sub: 'Fewest flips is **par**. Match it for 3 stars.',
  start: fresh(replay(flipping).at(-1)!.demo.stack),
  frames: script().flip(2, [2, 1, 3, 4]).flip(1, [1, 2, 3, 4]).serve().frames,
  still: { stack: [1, 2, 3, 4], flips: 2, served: true, pi: 'party' },
}

export const PANCAKES_HOWTO: PancakesStep[] = [flipping, sorting]
