import type { Frame, HowToStep } from './howto'
import type { Pattern } from './pattern'

/**
 * Pattern's How to play: three self-playing steps (the pads light and go
 * dark, tapping them back in any order, and a mirror that gives you half the
 * pattern free). Plain data, so patternHowto.test.ts can replay every demo
 * against Pattern's real rules. The board that draws it is
 * src/components/PatternHowTo.tsx.
 */

export type PatternTarget = 'show' | `pad${number}`

export type PatternDemo = {
  pat: Pattern
  /** The pattern is showing. */
  lit: boolean
  /** The pads tapped so far. */
  found: number[]
  /** The pattern is cleared: the pads bounce. */
  cheer: boolean
  /** The hidden shape is drawn on top. */
  shape: boolean
  pi: 'idle' | 'memorize' | 'focus' | 'party'
}

export type PatternStep = HowToStep<PatternDemo, PatternTarget> & {
  /** The board shows the Show me button. */
  button?: true
}

const GLIDE = 600, TAP = 650

const base = (pat: Pattern, extra: Partial<PatternDemo> = {}): PatternDemo => ({ pat, lit: false, found: [], cheer: false, shape: false, pi: 'focus', ...extra })

/** Writes a demo the way a player plays it: point at a pad, tap, and it lights as found. Finding the last one clears the pattern. */
function script(pat: Pattern) {
  const frames: Frame<PatternDemo, PatternTarget>[] = []
  let found: number[] = []
  const b = {
    show() {
      frames.push({ hand: 'show', ms: GLIDE }, { tap: true, set: { lit: true, pi: 'memorize' }, ms: 1900 }, { hand: null, set: { lit: false, pi: 'focus' }, ms: 1000 })
      return b
    },
    tap(x: number) {
      found = [...found, x]
      const done = found.length === pat.cells.length
      frames.push({ hand: `pad${x}`, ms: GLIDE }, { tap: true, set: { found, ...(done ? { cheer: true, pi: 'party' } : {}) }, ms: TAP })
      return b
    },
    hide() { frames.push({ hand: null, set: { lit: false, pi: 'focus' }, ms: 800 }); return b },
    shape() { frames.push({ hand: null, set: { shape: true }, ms: 1200 }); return b },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

/** Four scattered pads on a 4×4 pad. */
export const SCATTER: Pattern = { n: 4, cells: [1, 6, 8, 15], shape: { k: 'random' } }
/** Six pads mirrored left to right: 1, 4, 9 on the left and 2, 7, 10 their reflections. */
export const MIRROR: Pattern = { n: 4, cells: [1, 2, 4, 7, 9, 10], shape: { k: 'mirror', axis: 'v' } }

export const PATTERN_HOWTO: PatternStep[] = [
  {
    button: true,
    caption: 'Remember the pads that light up',
    sub: 'Each pad plays its own **note**, so a pattern is a little tune too.',
    start: base(SCATTER, { pi: 'idle' }),
    frames: script(SCATTER).rest(600).show().rest(800).frames,
    still: { lit: true, pi: 'memorize', hand: 'show' },
  },
  {
    caption: 'Tap them back, in any order',
    sub: 'Clear it and the next pattern has one more pad. _One wrong pad_ ends the run.',
    start: base(SCATTER),
    frames: script(SCATTER).rest(500).tap(8).tap(1).tap(15).tap(6).rest(1700).frames,
    still: { found: [8, 1], hand: 'pad15' },
  },
  {
    caption: 'Spot the shape: half is enough',
    sub: 'A **mirror** gives you the other half free. Later levels hide turns, knight paths and repeats.',
    start: base(MIRROR, { lit: true, pi: 'memorize' }),
    frames: script(MIRROR).rest(1600).hide().tap(1).tap(4).tap(9).shape().tap(2).tap(7).tap(10).rest(1800).frames,
    still: { lit: false, pi: 'focus', found: [1, 4, 9], shape: true, hand: 'pad2' },
  },
]
