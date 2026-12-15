import type { Frame, HowToStep } from './howto'

/**
 * Hive's How to play: three self-playing steps on one small board (how a word
 * is made, a word without the middle letter bouncing, and a seven that uses
 * every letter). Plain data, so hiveHowto.test.ts can replay every demo
 * against the real word lists and rules. The board that draws it is
 * src/components/HiveHowTo.tsx.
 */

/** The demo board: the seven letters and the middle one, as dealt on Easy. */
export const DEMO_LETTERS = 'acgiknt'
export const DEMO_CENTRE = 'c'
/** The outer letters in the order the flower shows them. */
export const DEMO_RING = ['t', 'a', 'k', 'i', 'n', 'g'] as const

/** The hand points at a letter of the flower, or at Enter. */
export type HiveTarget = `petal${string}` | 'enter'

export type HiveDemo = {
  /** The word being typed. */
  word: string
  /** Words found so far, oldest first. */
  found: string[]
  /** The line under the word after Enter. */
  msg: '' | 'centre' | 'good' | 'seven'
  /** Counts bounced words; each one shakes the word. */
  shake: number
  pi: 'idle' | 'focus' | 'oops' | 'correct' | 'starstruck'
}

export type HiveStep = HowToStep<HiveDemo, HiveTarget>

const GLIDE = 380, TAP = 260

/**
 * Writes a demo the way a player plays: tap each letter, then Enter. `make`
 * types a word that scores, `bounce` one the game sends back for having no
 * middle letter. The test checks both against the real rules.
 */
function script(found: string[] = []) {
  const frames: Frame<HiveDemo, HiveTarget>[] = []
  let shake = 0
  const kept = [...found]
  const type = (w: string) => [...w].forEach((c, i) => frames.push({ hand: `petal${c}`, ms: i ? GLIDE - 120 : GLIDE }, { tap: true, set: { word: w.slice(0, i + 1), msg: '' }, ms: TAP }))
  const enter = () => frames.push({ hand: 'enter', ms: GLIDE })
  const b = {
    make(w: string) {
      type(w); enter()
      kept.push(w)
      const seven = new Set(w).size === 7
      frames.push({ tap: true, set: { word: '', found: [...kept], msg: seven ? 'seven' : 'good', pi: seven ? 'starstruck' : 'correct' }, ms: 700 })
      return b
    },
    bounce(w: string) {
      type(w); enter()
      frames.push({ tap: true, set: { word: '', shake: ++shake, msg: 'centre', pi: 'oops' }, ms: 900 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (found: string[] = []): HiveDemo => ({ word: '', found, msg: '', shake: 0, pi: 'focus' })

export const HIVE_HOWTO: HiveStep[] = [
  {
    caption: 'Tap letters to make a word',
    sub: 'Words have **4 letters or more**. Letters can be used again.',
    start: at(),
    frames: script().make('tack').rest(1400).frames,
    still: { found: ['tack'], msg: 'good', pi: 'correct' },
  },
  {
    caption: 'Every word needs the middle letter',
    sub: 'A word without it bounces back. Nothing is lost.',
    start: at(['tack']),
    frames: script(['tack']).bounce('gait').rest(600).frames,
    still: { shake: 1, msg: 'centre', pi: 'oops' },
  },
  {
    caption: 'Every board hides a word using all seven',
    sub: 'Find words to fill the meter. **Halfway** earns a star.',
    start: at(['tack', 'acting']),
    frames: script(['tack', 'acting']).make('attacking').rest(2200).frames,
    still: { found: ['tack', 'acting', 'attacking'], msg: 'seven', pi: 'starstruck' },
  },
]
