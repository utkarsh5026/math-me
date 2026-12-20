import type { Frame, HowToStep } from './howto'
import { clearLift, clearStep, fullMask, listOf, valuesAt, type Shape } from './sumtrailClear'

/**
 * How to play for Sum Trail's Clear the board: three self-playing steps on
 * one 3×3 level. A line that makes 10 clears with its twins and the numbers
 * above fall; the last line empties the board at par; and a first line that
 * strands the board (the card says so) is undone. Plain data, so
 * sumtrailClearHowto.test.ts replays every demo against the game's own
 * drawing rule, lift and exact solver. The board that draws it is
 * src/components/SumTrailClearHowTo.tsx.
 *
 *   5 6 1
 *   5 3 4
 *   4 4 1
 *
 * Target 10, par 2: 5 + 4 + 1 along the bottom pops the 5 above it and both
 * 4s next to it, and what's left falls into 6 + 3 + 1. Two 5s also make 10,
 * but then nothing left can be cleared.
 */
export const CLEAR_DEMO_SHAPE: Shape = { w: 3, h: 3 }
export const CLEAR_DEMO_BOARD = [5, 6, 1, 5, 3, 4, 4, 4, 1]
export const CLEAR_DEMO_TARGET = 10
export const CLEAR_DEMO_PAR = 2

/** The hand points at a place on the board, or at Undo. */
export type ClearTarget = `cell${number}` | 'undo'

export interface ClearDemo {
  board: number[]
  target: number
  par: number
  /** The cells still on the board (bitmask). */
  left: number
  /** Lines cleared so far. */
  lines: number
  /** The places drawn so far, in order. */
  chain: number[]
  over: boolean
  /** A clear in progress: the line's places and the twins popping. */
  leaving: { line: number[]; pop: number[] } | null
  pi: 'focus' | 'correct' | 'cheer' | 'oops' | 'shrug'
}

export type ClearStep = HowToStep<ClearDemo, ClearTarget>

const GLIDE = 380, TAP = 220

/**
 * Writes a demo the way a player plays: press, slide, lift, undo. Every place
 * the hand reaches goes through the game's drawing rule (`clearStep`) and
 * every lift through its own lift (`clearLift`), so a demo can't show a move
 * the game wouldn't take.
 */
function script(start: ClearDemo) {
  const frames: Frame<ClearDemo, ClearTarget>[] = []
  let d = { ...start }
  const history: number[] = []
  const set = (s: Partial<ClearDemo>) => { d = { ...d, ...s }; return s }
  const vals = () => valuesAt(d.board, d.left, CLEAR_DEMO_SHAPE)
  const b = {
    press(p: number) {
      frames.push({ hand: `cell${p}`, ms: GLIDE }, { tap: true, set: set({ chain: [p], pi: 'focus' }), ms: TAP })
      return b
    },
    to(p: number) {
      // The test checks every step is one the game takes (never ignored, never past the target).
      const r = clearStep(vals(), d.chain, p, d.target, CLEAR_DEMO_SHAPE.w)
      frames.push({ hand: `cell${p}`, ms: GLIDE }, { tap: true, set: set({ chain: (r as { chain: number[] }).chain }), ms: TAP })
      return b
    },
    lift(pi: ClearDemo['pi'], hold: number) {
      // The test checks every lift clears.
      const mv = clearLift(d.board, d.left, d.chain, d.target, CLEAR_DEMO_SHAPE)!
      history.push(d.left)
      frames.push({ set: set({ chain: [], leaving: { line: d.chain, pop: listOf(mv.pop) }, pi }), ms: 360 })
      frames.push({ set: set({ left: mv.after, lines: d.lines + 1, leaving: null }), ms: hold })
      return b
    },
    undo() {
      frames.push({ hand: 'undo', ms: GLIDE }, { tap: true, set: set({ left: history.pop()!, lines: d.lines - 1, pi: 'focus' }), ms: 900 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const START: ClearDemo = {
  board: CLEAR_DEMO_BOARD, target: CLEAR_DEMO_TARGET, par: CLEAR_DEMO_PAR, left: fullMask(CLEAR_DEMO_SHAPE), lines: 0, chain: [], over: false, leaving: null, pi: 'focus',
}

/** After the first line (5 + 4 + 1 along the bottom) and its twins: 6, 3 and 1 have fallen to the bottom. */
export const AFTER_FIRST = START.left & ~((1 << 0) | (1 << 3) | (1 << 5) | (1 << 6) | (1 << 7) | (1 << 8))
const SECOND: ClearDemo = { ...START, left: AFTER_FIRST, lines: 1 }

export const SUMTRAIL_CLEAR_HOWTO: ClearStep[] = [
  {
    caption: 'Every line makes the target',
    sub: 'Lift on **10** and it clears. Matching neighbours pop too, then the numbers above fall.',
    start: START,
    frames: script(START).press(3).to(7).to(8).lift('cheer', 1500).rest(600).frames,
    still: { chain: [3, 7, 8], hand: 'cell8' },
  },
  {
    caption: 'Empty the board in the fewest lines',
    sub: 'No new numbers come in. **Par** is the fewest lines: this board takes 2.',
    start: SECOND,
    frames: script(SECOND).press(4).to(7).to(8).lift('cheer', 2000).rest(600).frames,
    still: { left: 0, lines: 2, pi: 'cheer' },
  },
  {
    caption: 'Stuck? Undo the line',
    sub: 'Two 5s make 10 too, but then nothing left can. The card says so: **undo** costs nothing.',
    start: START,
    frames: script(START).press(0).to(3).lift('shrug', 1800).undo().rest(800).frames,
    still: { left: START.left & ~((1 << 0) | (1 << 3)), lines: 1, pi: 'shrug', hand: 'undo' },
  },
]
