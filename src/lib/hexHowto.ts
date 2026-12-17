import type { HowToStep } from './howto'
import { empty, PI, YOU, type Cell } from './hex'

/**
 * Hex's How to play: three self-playing steps on a 3×3 board (claim a hex,
 * link top to bottom, block Pi's chain). Plain data, so hexHowto.test.ts can
 * replay every demo against Hex's real rules. The board that draws it is
 * src/components/HexHowTo.tsx.
 */

export type HexTarget = `h${number}`

export type HexDemo = {
  /** Your hexes, in the order they were taken. */
  you: number[]
  /** Pi's hexes, in the order they were taken. */
  pi: number[]
  /** The hex Pi is lighting up before it takes it. */
  aiming: number | null
  /** Your chain is complete: it lights up. */
  won: boolean
  mood: 'think' | 'worried' | 'party' | 'smug' | 'idle'
}

export type HexStep = HowToStep<HexDemo, HexTarget>

/** Every demo is a 3×3 board. */
export const HOWTO_N = 3

export const demoCells = (d: Pick<HexDemo, 'you' | 'pi'>): Cell[] => {
  const c = empty(HOWTO_N)
  d.you.forEach(i => (c[i] = YOU))
  d.pi.forEach(i => (c[i] = PI))
  return c
}

const demo = (you: number[], pi: number[], extra: Partial<HexDemo> = {}): HexDemo => ({ you, pi, aiming: null, won: false, mood: 'idle', ...extra })

export const HEX_HOWTO: HexStep[] = [
  {
    caption: 'Tap a hexagon to claim it',
    sub: "You're **yellow**, Pi is **purple**. You take turns, and you always go first.",
    start: demo([], []),
    frames: [
      { hand: 'h4', ms: 650 }, { tap: true, set: { you: [4] }, ms: 600 }, { hand: null, set: { mood: 'think' }, ms: 500 },
      { set: { aiming: 7 }, ms: 500 }, { set: { aiming: null, pi: [7], mood: 'idle' }, ms: 1600 },
    ],
    still: { you: [4], pi: [7], hand: 'h4' },
  },
  {
    caption: 'Link top to bottom to win',
    sub: 'Any unbroken **yellow chain** from your top side to your bottom side wins. The dashes show your shortest way.',
    start: demo([4, 6], [7]),
    frames: [
      { set: { mood: 'think' }, ms: 400 }, { set: { aiming: 1 }, ms: 500 }, { set: { aiming: null, pi: [7, 1], mood: 'idle' }, ms: 600 },
      { hand: 'h2', ms: 650 }, { tap: true, set: { you: [4, 6, 2] }, ms: 300 }, { hand: null, set: { won: true, mood: 'party' }, ms: 2300 },
    ],
    still: { you: [4, 6, 2], pi: [7, 1], won: true, mood: 'party' },
  },
  {
    caption: "Block Pi's chain across",
    sub: 'Pi links **left to right**. Taking the hex Pi needs also builds your chain: Hex never ends in a draw.',
    start: demo([2, 7], [3, 4], { mood: 'smug' }),
    frames: [
      { hand: 'h5', ms: 900 }, { tap: true, set: { you: [2, 7, 5], mood: 'worried' }, ms: 500 },
      { hand: null, set: { won: true }, ms: 2200 },
    ],
    still: { you: [2, 7, 5], won: true, mood: 'worried', hand: 'h5' },
  },
]
