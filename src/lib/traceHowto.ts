import type { Frame, HowToStep } from './howto'
import { extend } from './trace'

/**
 * Trace's How to play: three self-playing steps on one 3 × 3 board (how a word
 * is traced, a jump that doesn't take and a non-word bouncing, and the hidden
 * six-letter word). Plain data, so traceHowto.test.ts can replay every demo
 * against the real word list and rules. The board that draws it is
 * src/components/TraceHowTo.tsx.
 *
 *   P L A
 *   T E N
 *   C A T
 */
export const DEMO_LETTERS = 'platencat'
export const DEMO_N = 3
export const DEMO_HIDDEN = 'planet'

/** The hand points at a tile. */
export type TraceTarget = `tile${number}`

export type TraceDemo = {
  /** The tiles traced so far. */
  path: number[]
  /** Words found so far, oldest first. */
  found: string[]
  /** The line under the word after a lift. */
  msg: '' | 'good' | 'bad' | 'seven'
  /** Counts bounced words; each one shakes the word. */
  shake: number
  /** The tiles of the word that just landed (they pop), or of the hidden word (they glow gold). */
  pop: number[]
  pi: 'focus' | 'oops' | 'correct' | 'starstruck'
}

export type TraceStep = HowToStep<TraceDemo, TraceTarget>

const GLIDE = 360, TAP = 200

/**
 * Writes a demo the way a player plays: press a tile, slide through others,
 * lift. Every tile the hand reaches is fed through the game's own drag rule
 * (`extend`), so a jump to a tile that doesn't touch simply doesn't take.
 * `lift` states what the game does with the word; the test checks it.
 */
function script(found: string[] = []) {
  const frames: Frame<TraceDemo, TraceTarget>[] = []
  let path: number[] = [], shake = 0
  const kept = [...found]
  const b = {
    drag(...tiles: number[]) {
      for (const i of tiles) {
        path = extend(path, i, DEMO_N)
        frames.push({ hand: `tile${i}`, ms: GLIDE }, { tap: true, set: { path: [...path], msg: '', pop: [] }, ms: TAP })
      }
      return b
    },
    lift(kind: 'good' | 'bad' | 'seven') {
      const cells = path
      path = []
      if (kind === 'bad') frames.push({ set: { path: [], msg: 'bad', shake: ++shake, pop: [], pi: 'oops' }, ms: 1000 })
      else {
        kept.push(cells.map(i => DEMO_LETTERS[i]).join(''))
        frames.push({ set: { path: [], found: [...kept], msg: kind, pop: cells, pi: kind === 'seven' ? 'starstruck' : 'correct' }, ms: 900 })
      }
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (found: string[] = []): TraceDemo => ({ path: [], found, msg: '', shake: 0, pop: [], pi: 'focus' })

export const TRACE_HOWTO: TraceStep[] = [
  {
    caption: 'Drag through touching letters',
    sub: 'Diagonals count too. Lift your finger to check the word.',
    start: at(),
    frames: script().drag(6, 7, 8).lift('good').rest(1200).frames,
    still: { found: ['cat'], msg: 'good', pop: [6, 7, 8], pi: 'correct' },
  },
  {
    caption: 'Neighbours only, once each',
    sub: 'A jump doesn’t take. A non-word bounces back. **Nothing is lost.**',
    start: at(['cat']),
    frames: script(['cat']).drag(8, 7, 0, 6).lift('bad').rest(600).frames,
    still: { path: [8, 7], hand: 'tile0' },
  },
  {
    caption: 'Find the hidden long word',
    sub: 'Every board hides one of _six_ letters. **Halfway** earns a star.',
    start: at(['cat', 'plan']),
    frames: script(['cat', 'plan']).drag(0, 1, 2, 5, 4, 3).lift('seven').rest(2000).frames,
    still: { found: ['cat', 'plan', 'planet'], msg: 'seven', pop: [0, 1, 2, 5, 4, 3], pi: 'starstruck' },
  },
]
