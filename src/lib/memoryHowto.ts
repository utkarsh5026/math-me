import type { Frame, HowToStep } from './howto'
import { expected, type Dir } from './memory'
import { showEnds } from './memoryTime'

/**
 * Digit span's How to play: three trains of three digits. One is called back
 * in order, one reversed (it backs out, last wagon first), and one has a
 * wrong digit, so the wagon shows what was on it. Plain data, so
 * memoryHowto.test.ts can replay every demo against src/lib/memory.ts. The
 * board that draws it is src/components/MemoryHowTo.tsx.
 */

/** The hand points at a key: a digit, or ok. */
export type MemoryTarget = `k${number}` | 'kok'
export type MemoryDemo = {
  /** The train has gone past, and it's time to type. */
  gone: boolean
  typed: string
  /** What checking said, or null before that. */
  ok: boolean | null
}
export type MemoryStep = HowToStep<MemoryDemo, MemoryTarget> & { seq: string; dir: Dir }

/** The keys under the demo, enough for every step. */
export const DEMO_KEYS = ['2', '4', '5', '7'] as const
const GLIDE = 420, TAP = 380, OUT = 1100
const START: MemoryDemo = { gone: false, typed: '', ok: null }

/** Writes a demo the way a player plays it: watch the train, tap the keys, check. Whether that was right comes from the real rules. */
export function memoryScript(seq: string, dir: Dir) {
  let typed = '', done = false
  const frames: Frame<MemoryDemo, MemoryTarget>[] = [{ ms: showEnds(seq.length, dir) }, { set: { gone: true }, ms: OUT }]
  const s = {
    type(digits: string) {
      for (const k of digits) {
        if (done || typed.length >= seq.length || !(DEMO_KEYS as readonly string[]).includes(k)) throw new Error(`${k} can't be typed`)
        typed += k
        frames.push({ hand: `k${Number(k)}`, ms: GLIDE }, { tap: true, set: { typed }, ms: TAP })
      }
      return s
    },
    check() {
      if (done || !typed) throw new Error('nothing to check')
      done = true
      frames.push({ hand: 'kok', ms: GLIDE }, { tap: true, set: { ok: typed === expected(seq, dir) }, ms: TAP }, { hand: null, ms: 1500 })
      return s
    },
    frames,
  }
  return s
}

const SEQ = '472'
export const MEMORY_HOWTO: readonly MemoryStep[] = [
  {
    caption: 'Call the wagons back in order', sub: 'Remember the digit in each wagon. Then the train comes out of the **far** tunnel.',
    seq: SEQ, dir: 'forward', start: START, frames: memoryScript(SEQ, 'forward').type('472').check().frames,
    still: { gone: true, typed: '47', hand: 'k2' },
  },
  {
    caption: 'Reversed, the train backs out', sub: 'So the **last** wagon comes first: 4 7 2 is typed 2 7 4.',
    seq: SEQ, dir: 'backward', start: START, frames: memoryScript(SEQ, 'backward').type('274').check().frames,
    still: { gone: true, typed: '27', hand: 'k4' },
  },
  {
    caption: 'A wrong wagon shows its digit', sub: 'Every right answer adds a wagon. **Two misses in a row** end the run.',
    seq: SEQ, dir: 'forward', start: START, frames: memoryScript(SEQ, 'forward').type('452').check().frames,
    still: { gone: true, typed: '452', ok: false },
  },
]
