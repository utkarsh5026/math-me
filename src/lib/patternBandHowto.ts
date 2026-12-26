import type { Frame, HowToStep } from './howto'
import { colOf, COLS, tapResult, type Part } from './patternBand'

/**
 * The Band's How to play: four self-playing steps (a part plays and lights its
 * pads, tapping it back, the next part going on top, and a grump to leave
 * out). Plain data, so patternBandHowto.test.ts can replay every demo against
 * the real rules. The board that draws it is src/components/PatternBandHowTo.tsx.
 */

export type BandTarget = 'start' | `pad${number}`

export interface BandDemo {
  phase: 'ready' | 'count' | 'show' | 'recall' | 'lock'
  /** The beat, and which showing this is (0 the first: pads light as the beat reaches them). */
  col: number; look: number
  found: number[]
  pi: 'idle' | 'memorize' | 'focus' | 'party'
}

export type BandStep = HowToStep<BandDemo, BandTarget> & {
  /** The song so far; the last part is the one on the board. */
  parts: Part[]
  /** The board shows the Start the band button. */
  button?: true
}

/** Kick, clap, kick, clap: the same half twice. */
export const BEAT: Part = { voice: 0, rows: 3, shown: [16, 10, 20, 14], answer: [16, 10, 20, 14], grumps: [], trick: 'loop', twist: 'plain', looks: 2 }
/** A bass line that climbs: lines 4, 3, 2, 1 on beats 1, 3, 5 and 7. */
export const BASS: Part = { voice: 1, rows: 4, shown: [24, 18, 12, 6], answer: [24, 18, 12, 6], grumps: [], trick: 'climb', twist: 'plain', looks: 2 }
/** A marimba part with a grump on beat 4 of the bottom line. */
export const GRUMPY: Part = { voice: 2, rows: 4, shown: [0, 10, 4, 14], answer: [0, 10, 4, 14], grumps: [27], trick: 'loop', twist: 'grump', looks: 2 }

const GLIDE = 560, TAP = 420, BEAT_MS = 230

const base = (extra: Partial<BandDemo> = {}): BandDemo => ({ phase: 'recall', col: 0, look: 0, found: [], pi: 'focus', ...extra })

/** Writes a demo the way a player plays it. Finding the last pad brings the part back. */
function script(part: Part) {
  const frames: Frame<BandDemo, BandTarget>[] = []
  let found: number[] = []
  const b = {
    frames,
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    start() { frames.push({ hand: 'start', ms: GLIDE }, { tap: true, set: { phase: 'count', pi: 'memorize' }, ms: 500 }); return b },
    /** The beat sweeps across `times`, lighting the pads the first time. */
    sweep(times: number, phase: 'show' | 'lock' = 'show') {
      for (let look = 0; look < times; look++) for (let col = 0; col < COLS; col++) frames.push({ hand: null, set: { phase, col, look, ...(phase === 'show' ? { pi: 'memorize' as const } : {}) }, ms: BEAT_MS })
      return b
    },
    dark(ms: number) { frames.push({ hand: null, set: { phase: 'recall', pi: 'focus' }, ms }); return b },
    tap(x: number) {
      const clear = tapResult(part, found, x) === 'clear'
      found = [...found, x]
      frames.push({ hand: `pad${x}`, ms: GLIDE }, { tap: true, set: { found, col: colOf(x), ...(clear ? { phase: 'lock' as const, pi: 'party' as const } : {}) }, ms: TAP })
      return b
    },
  }
  return b
}

export const BAND_HOWTO: BandStep[] = [
  {
    parts: [BEAT], button: true,
    caption: 'Watch a part play',
    sub: 'Pads light up as the **beat** goes past. Up on the board is up in pitch.',
    start: base({ phase: 'ready', pi: 'idle' }),
    frames: script(BEAT).rest(500).start().sweep(2).dark(700).frames,
    still: { phase: 'show', look: 1, col: 4, pi: 'memorize', hand: 'start' },
  },
  {
    parts: [BEAT],
    caption: 'Tap it back, in any order',
    sub: 'No clock on the tapping. _Three wrong pads_ end the run.',
    start: base(),
    frames: script(BEAT).rest(400).tap(10).tap(16).tap(20).tap(14).sweep(1, 'lock').frames,
    still: { found: [10, 16, 20], col: 4, hand: 'pad14' },
  },
  {
    parts: [BEAT, BASS],
    caption: 'It stays, and the next joins in',
    sub: 'Every part you bring back **keeps playing**. Fill the stage and the song is whole.',
    start: base({ phase: 'count', pi: 'memorize' }),
    frames: script(BASS).rest(500).sweep(1).dark(400).tap(24).tap(18).tap(12).tap(6).sweep(2, 'lock').frames,
    still: { phase: 'lock', found: BASS.answer, col: 4, pi: 'party', hand: 'pad6' },
  },
  {
    parts: [BEAT, GRUMPY],
    caption: 'Later parts have a twist',
    sub: 'Leave the **grump** out. Others play once, run backwards, or can only be heard.',
    start: base({ phase: 'count', pi: 'memorize' }),
    frames: script(GRUMPY).rest(500).sweep(2).dark(400).tap(0).tap(10).tap(4).tap(14).sweep(1, 'lock').frames,
    still: { phase: 'show', look: 1, col: 3, pi: 'memorize' },
  },
]
