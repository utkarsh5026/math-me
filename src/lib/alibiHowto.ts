import type { Frame, HowToStep } from './howto'
import { accuse, drag, graph, makeCase, type Bar, type Case, type Grip } from './alibi'

/**
 * Alibi's How to play: three self-playing steps on one tiny party. Ana, Ben,
 * Cy and Dee meet around a ring with Ana and Cy across it; Ana says she met
 * Cy, and Cy says they never did. Slide Ana's bar, slide Ben's in to meet
 * Ana and Cy, then accuse Cy. Plain data, written by playing the real rules in
 * alibi.ts, so alibiHowto.test.ts can replay it. The board that draws it is
 * src/components/AlibiHowTo.tsx.
 */

const START: Bar[] = [[4, 8], [9, 11], [2, 10], [5, 9]]
export const DEMO: Case = makeCase(graph(4, [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]]), 0, 2, ['Ana', 'Ben', 'Cy', 'Dee'], ['pink', 'sky', 'mint', 'sun'], START)!

export type AlibiTarget = `bar${number}` | `accuse${number}` | 'open'
export type AlibiDemo = { bars: Bar[]; accusing: boolean; caught: boolean; pi: 'think' | 'correct' | 'aha' | 'party' }
export type AlibiStep = HowToStep<AlibiDemo, AlibiTarget>

/** Plays the party the way a player would, through the real rules, writing frames as it goes. */
function script(from: Bar[]) {
  const frames: Frame<AlibiDemo, AlibiTarget>[] = []
  let bars = from
  const b = {
    /** Drags guest i's bar by one half hour, `times` times. */
    drag(i: number, grip: Grip, by: number, times: number) {
      frames.push({ hand: `bar${i}`, ms: 420 })
      for (let k = 0; k < times; k++) {
        bars = bars.map((x, j) => (j === i ? drag(x, grip, by) : x))
        frames.push({ tap: true, set: { bars }, ms: 260 })
      }
      frames.push({ set: { pi: 'correct' }, ms: 700 })
      return b
    },
    open() { frames.push({ hand: 'open', ms: 420 }, { tap: true, set: { accusing: true }, ms: 700 }); return b },
    accuse(i: number) {
      // Only the right guest, with the bars fitting, closes the case (the test checks it does).
      frames.push({ hand: `accuse${i}`, ms: 420 }, { tap: true, set: { caught: accuse(DEMO, bars, i) === 'solved', accusing: false, pi: 'party' }, ms: 1800 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    get bars() { return bars },
    frames,
  }
  return b
}

const at = (bars: Bar[]): AlibiDemo => ({ bars, accusing: false, caught: false, pi: 'think' })
const s1 = script(START).drag(0, 'move', -1, 2).drag(0, 'right', 1, 1).rest(1000)
const s2 = script(s1.bars).drag(1, 'move', -1, 6).rest(1200)
const s3 = script(s2.bars).open().accuse(2).rest(1400)

export const ALIBI_HOWTO: AlibiStep[] = [
  {
    caption: 'Each guest came once',
    sub: 'Their bar is their visit. **Slide** it, or **stretch** an end.',
    start: at(START),
    frames: s1.frames,
    still: { bars: s1.bars, pi: 'correct', hand: 'bar0' },
  },
  {
    caption: 'Overlapping bars met',
    sub: 'Fit every story both guests _agree_ on.',
    start: at(s1.bars),
    frames: s2.frames,
    still: { bars: s2.bars, pi: 'correct' },
  },
  {
    caption: 'Two stories disagree',
    sub: 'Only one can fit. **Accuse** the other guest.',
    start: at(s2.bars),
    frames: s3.frames,
    still: { bars: s3.bars, caught: true, pi: 'party' },
  },
]
