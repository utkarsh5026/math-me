import type { Frame, HowToStep } from './howto'

/**
 * Ladder's How to play: three self-playing steps (how a step works, a
 * non-word bouncing back, and climbing to the goal in par). Plain data, so
 * ladderHowto.test.ts can replay every demo against the real word list and
 * rules. The board that draws it is src/components/LadderHowTo.tsx.
 */

/** The hand points at a tile of the current word or at a key. */
export type LadderTarget = `tile${number}` | `key${string}`

export type LadderDemo = {
  /** The ladder so far, start first. */
  path: string[]
  /** The tile picked up, waiting for its new letter. */
  sel: number | null
  /** Counts rejected steps; each one shakes the row. */
  shake: number
  /** The line under the ladder after a rejected step. */
  msg: '' | 'word'
  /** The goal is reached: it lights up and the stars pop in. */
  solved: boolean
  pi: 'idle' | 'focus' | 'oops' | 'correct' | 'party'
}

/** `par`, on the goal step, is shown on the board; the test checks it against the real search. */
export type LadderStep = HowToStep<LadderDemo, LadderTarget> & { goal: string; par?: number }

const GLIDE = 600, TAP = 550

/**
 * Writes a demo the way a player plays: tap a tile, then the new letter's key.
 * `change` names the word it leads to; `bounce` tries a letter that makes no
 * word. The test checks both against the real rules.
 */
function script(start: string, goal: string) {
  const frames: Frame<LadderDemo, LadderTarget>[] = []
  const path = [start]
  let shake = 0
  const pick = (i: number) => frames.push({ hand: `tile${i}`, ms: GLIDE }, { tap: true, set: { sel: i, msg: '' }, ms: TAP })
  const b = {
    change(i: number, next: string) {
      pick(i)
      path.push(next)
      const solved = next === goal
      frames.push({ hand: `key${next[i]}`, ms: GLIDE }, { tap: true, set: { path: [...path], sel: null, solved, pi: solved ? 'party' : 'correct' }, ms: TAP })
      return b
    },
    bounce(i: number, letter: string) {
      pick(i)
      frames.push({ hand: `key${letter}`, ms: GLIDE }, { tap: true, set: { sel: null, shake: ++shake, msg: 'word', pi: 'oops' }, ms: 900 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (start: string): LadderDemo => ({ path: [start], sel: null, shake: 0, msg: '', solved: false, pi: 'focus' })

export const LADDER_HOWTO: LadderStep[] = [
  {
    goal: 'dog',
    caption: 'Change one letter at a time',
    sub: 'Tap a letter, then pick its new letter on the keys.',
    start: at('cat'),
    frames: script('cat', 'dog').change(1, 'cot').rest(1400).frames,
    still: { path: ['cat', 'cot'], pi: 'correct' },
  },
  {
    goal: 'dog',
    caption: 'Every step must be a real word',
    sub: "A word that isn't real bounces back. It costs no step.",
    start: at('cot'),
    frames: script('cot', 'dog').bounce(1, 'x').rest(600).frames,
    still: { path: ['cot'], shake: 1, msg: 'word', pi: 'oops' },
  },
  {
    goal: 'dog', par: 3,
    caption: 'Reach the goal in par steps',
    sub: 'Fewest steps is **par**. Match it for 3 stars.',
    start: at('cat'),
    frames: script('cat', 'dog').change(1, 'cot').change(2, 'cog').change(0, 'dog').rest(2400).frames,
    still: { path: ['cat', 'cot', 'cog', 'dog'], solved: true, pi: 'party' },
  },
]
