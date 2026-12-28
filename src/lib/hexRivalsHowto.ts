import type { HowToStep } from './howto'
import { empty, PI, YOU, type Cell } from './hex'
import type { RivalId } from './hexRivals'

/**
 * Hex's How to play: four self-playing steps on a 3×3 pond (put friends out
 * who hold hands, join your banks over a bridge, answer Swipe's bent rule, use
 * a trick). Plain data, so hexRivalsHowto.test.ts can replay every demo
 * against the real rules. The pond that draws it is
 * src/components/HexRivalsHowTo.tsx.
 */

export type RoadTarget = `h${number}` | 'shove'

export type RoadDemo = {
  /** Your friends, then theirs, in the order they were put out. */
  you: readonly number[]
  pi: readonly number[]
  /** The last hex anyone touched: everyone looks there. */
  last: number | null
  /** The friend Swipe has her eye on. */
  mark: number | null
  /** The Shove button: not there, ready, or looking for its target. */
  shove: 'none' | 'ready' | 'aim'
  /** Your line is whole: the star goes across. */
  won: boolean
}
export type RoadStep = HowToStep<RoadDemo, RoadTarget> & { crew: RivalId }

/** Every demo is a 3×3 pond. */
export const ROAD_HOWTO_N = 3

export const roadCells = (d: Pick<RoadDemo, 'you' | 'pi'>): Cell[] => {
  const c = empty(ROAD_HOWTO_N)
  d.you.forEach(i => (c[i] = YOU))
  d.pi.forEach(i => (c[i] = PI))
  return c
}

const demo = (you: number[], pi: number[], extra: Partial<RoadDemo> = {}): RoadDemo => ({ you, pi, last: null, mark: null, shove: 'none', won: false, ...extra })

export const HEX_ROAD_HOWTO: readonly RoadStep[] = [
  {
    crew: 'pip',
    caption: 'Tap a hex to put a friend out',
    sub: 'Friends who touch **hold hands**. You take turns, and you go first.',
    start: demo([], []),
    frames: [
      { hand: 'h4', ms: 650 }, { tap: true, set: { you: [4], last: 4 }, ms: 500 }, { hand: null, ms: 400 },
      { set: { pi: [3], last: 3 }, ms: 1000 },
      { hand: 'h7', ms: 650 }, { tap: true, set: { you: [4, 7], last: 7 }, ms: 500 }, { hand: null, ms: 1300 },
    ],
    still: { you: [4, 7], pi: [3], last: 7, hand: 'h7' },
  },
  {
    crew: 'pip',
    caption: 'Join your two yellow banks',
    sub: 'Dots are a **bridge**: two ways to join. If your rival takes one, take the other.',
    start: demo([2, 7], [3]),
    frames: [
      { ms: 700 }, { set: { pi: [3, 4], last: 4 }, ms: 1100 },
      { hand: 'h5', ms: 650 }, { tap: true, set: { you: [2, 7, 5], last: 5 }, ms: 450 }, { hand: null, set: { won: true }, ms: 2300 },
    ],
    still: { you: [2, 7, 5], pi: [3, 4], last: 5, won: true },
  },
  {
    crew: 'swipe',
    caption: 'Every rival bends one rule',
    sub: "**Swipe** steals a friend who holds nobody's hand. You always see it coming.",
    start: demo([4], [3]),
    frames: [
      { set: { mark: 4 }, ms: 1300 }, { hand: 'h1', ms: 650 }, { tap: true, set: { you: [4, 1], last: 1 }, ms: 600 },
      { hand: null, set: { mark: null }, ms: 700 }, { set: { pi: [3, 7], last: 7 }, ms: 1500 },
    ],
    still: { you: [4, 1], pi: [3], last: 1, hand: 'h1' },
  },
  {
    crew: 'dash',
    caption: 'Win tricks. Use each once a match',
    sub: '**Shove** pushes a rival one step back. Then you still play your hex.',
    start: demo([1, 6], [4, 3], { shove: 'ready' }),
    frames: [
      { hand: 'shove', ms: 700 }, { tap: true, set: { shove: 'aim' }, ms: 500 },
      { hand: 'h4', ms: 650 }, { tap: true, set: { pi: [7, 3], last: 7, shove: 'none' }, ms: 1000 },
      { hand: 'h4', ms: 300 }, { tap: true, set: { you: [1, 6, 4], last: 4 }, ms: 450 }, { hand: null, set: { won: true }, ms: 2300 },
    ],
    still: { you: [1, 6, 4], pi: [7, 3], last: 4, shove: 'none', won: true },
  },
]
