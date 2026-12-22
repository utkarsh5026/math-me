import type { HowToStep } from './howto'
import { all, layout, type Drawing } from './cut'

/**
 * Cut's How to play: three self-playing steps on one small drawing (cut one of
 * your sticks, a low cut drops everything above it, Pi's sticks too, and
 * whoever can't cut loses). Plain data, so cutHowto.test.ts can replay every
 * demo against Cut's real rules. The board that draws it is
 * src/components/CutHowTo.tsx.
 */

export type CutTarget = `s${number}`

export type CutDemo = {
  /** The sticks standing. */
  mask: number
  /** The sticks that just fell (they tumble off). */
  gone: number
  /** The stick Pi is lighting up before it cuts it. */
  aiming: number | null
  /** Pi has no stick left to cut: you won. */
  won: boolean
  mood: 'idle' | 'think' | 'oops' | 'worried' | 'dizzy'
}

export type CutStep = HowToStep<CutDemo, CutTarget>

/** Three stalks: yours (2 sticks), yours with two of Pi's on top, and one of Pi's. Sticks 0–5 from left to right, bottom to top. */
export const HOWTO_DRAWING: Drawing = layout(['stalk2', 'stalk3', 'stalk1'], ['you', 'you', 'you', 'pi', 'pi', 'pi'])

const FULL = all(HOWTO_DRAWING)
const bit = (...i: number[]) => i.reduce((m, k) => m | (1 << k), 0)
const demo = (mask: number, extra: Partial<CutDemo> = {}): CutDemo => ({ mask, gone: 0, aiming: null, won: false, mood: 'idle', ...extra })

export const CUT_HOWTO: CutStep[] = [
  {
    caption: 'Cut one of your yellow sticks',
    sub: "You're **yellow**, Pi is **purple**, and each of you cuts only your own. You take turns.",
    start: demo(FULL),
    frames: [
      { hand: 's1', ms: 700 }, { tap: true, set: { mask: FULL & ~bit(1), gone: bit(1) }, ms: 600 },
      { hand: null, set: { mood: 'think' }, ms: 500 }, { set: { aiming: 5 }, ms: 550 },
      { set: { aiming: null, mask: FULL & ~bit(1, 5), gone: bit(5), mood: 'idle' }, ms: 1600 },
    ],
    still: { mask: FULL & ~bit(1), gone: bit(1), hand: 's1' },
  },
  {
    caption: 'Whatever loses the ground falls off',
    sub: "Cut low and everything above goes, **Pi's sticks too**.",
    start: demo(FULL & ~bit(1)),
    frames: [
      { hand: 's2', ms: 800 }, { tap: true, set: { mask: bit(0, 5), gone: bit(2, 3, 4), mood: 'oops' }, ms: 900 },
      { hand: null, set: { mood: 'think' }, ms: 400 }, { set: { aiming: 5 }, ms: 550 },
      { set: { aiming: null, mask: bit(0), gone: bit(5), mood: 'worried' }, ms: 1600 },
    ],
    still: { mask: bit(0, 5), gone: bit(2, 3, 4), mood: 'oops', hand: 's2' },
  },
  {
    caption: "Can't cut on your turn? You lose",
    sub: 'Pi runs out of **purple** sticks first here, so Pi loses. Keep spare sticks of your own.',
    start: demo(bit(0, 2, 5)),
    frames: [
      { hand: 's2', ms: 700 }, { tap: true, set: { mask: bit(0, 5), gone: bit(2) }, ms: 600 },
      { hand: null, set: { mood: 'think' }, ms: 400 }, { set: { aiming: 5 }, ms: 550 },
      { set: { aiming: null, mask: bit(0), gone: bit(5), mood: 'worried' }, ms: 700 },
      { hand: 's0', ms: 600 }, { tap: true, set: { mask: 0, gone: bit(0), won: true, mood: 'dizzy' }, ms: 400 },
      { hand: null, ms: 1800 },
    ],
    still: { mask: 0, gone: 0, won: true, mood: 'dizzy' },
  },
]
