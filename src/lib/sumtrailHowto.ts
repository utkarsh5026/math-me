import type { Frame, HowToStep } from './howto'
import { step, trailSum, xpForTrail } from './sumtrail'

/**
 * Sum Trail's How to play: three self-playing steps on one 3 × 3 board (draw a
 * trail that makes the target, going too far and sliding back, and longer
 * trails scoring more). Plain data, so sumtrailHowto.test.ts can replay every
 * demo against the game's own drawing rule. The board that draws it is
 * src/components/SumTrailHowTo.tsx.
 *
 *   4 7 2
 *   5 3 9
 *   1 6 8
 */
export const DEMO_N = 3
export const DEMO_BOARD = [4, 7, 2, 5, 3, 9, 1, 6, 8]

/** The hand points at a number on the board. */
export type SumTrailTarget = `cell${number}`

export type SumTrailDemo = {
  board: number[]
  /** One id per cell; a refilled cell gets a new one, so its bubble drops in. */
  ids: number[]
  target: number
  /** The cells drawn so far, in order. */
  chain: number[]
  /** The line went past the target and snapped. */
  over: boolean
  /** Counts snaps; each one shakes the board. */
  shake: number
  /** Trails cleared so far; each one replays the XP float. */
  clears: number
  /** The XP the last clear paid (0 before any). */
  gain: number
  pi: 'focus' | 'correct' | 'aha' | 'oops'
}

export type SumTrailStep = HowToStep<SumTrailDemo, SumTrailTarget>

const GLIDE = 380, TAP = 220

/**
 * Writes a demo the way a player plays: press a number, slide onto touching
 * ones, lift. Every number the hand reaches goes through the game's own
 * drawing rule (`step`), so the demo can't show a move the game wouldn't take:
 * passing the target snaps the line, and drawing back undoes one number.
 * `lift` states the numbers that drop into the cleared cells and the next
 * target. The test checks every move and lift, so a demo that shows anything
 * the game wouldn't do fails there.
 */
function script(start: SumTrailDemo) {
  const frames: Frame<SumTrailDemo, SumTrailTarget>[] = []
  let d = { ...start }, run = 0, nextId = Math.max(...start.ids)
  const set = (s: Partial<SumTrailDemo>) => { d = { ...d, ...s }; return s }
  const b = {
    press(i: number) {
      frames.push({ hand: `cell${i}`, ms: GLIDE }, { tap: true, set: set({ chain: [i], pi: 'focus' }), ms: TAP })
      return b
    },
    to(i: number) {
      const r = step(d.board, d.chain, i, d.target, DEMO_N)
      frames.push({ hand: `cell${i}`, ms: GLIDE })
      if (r.kind === 'over') {
        run = 0
        frames.push({ tap: true, set: set({ chain: r.chain, over: true, shake: d.shake + 1, pi: 'oops' }), ms: 650 },
          { set: set({ chain: [], over: false }), ms: 500 })
      } else frames.push({ tap: true, set: set({ chain: r.kind === 'ignore' ? d.chain : r.chain }), ms: TAP })
      return b
    },
    lift(fill: number[], target: number) {
      run++
      const len = d.chain.length
      const board = [...d.board], ids = [...d.ids]
      d.chain.forEach((c, k) => { board[c] = fill[k]; ids[c] = ++nextId })
      frames.push({ set: set({ board, ids, target, chain: [], gain: xpForTrail(len, run), clears: d.clears + 1, pi: len >= 4 ? 'aha' : 'correct' }), ms: 1100 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (target: number): SumTrailDemo => ({
  board: DEMO_BOARD, ids: DEMO_BOARD.map((_, i) => i + 1), target, chain: [], over: false, shake: 0, clears: 0, gain: 0, pi: 'focus',
})

const S1 = at(12), S2 = at(11), S3 = at(19)

export const SUMTRAIL_HOWTO: SumTrailStep[] = [
  {
    caption: 'Draw a line that makes the target',
    sub: 'Diagonals count too. Lift on the exact total to clear it.',
    start: S1,
    frames: script(S1).press(0).to(3).to(4).lift([2, 8, 6], 13).rest(1400).frames,
    still: { chain: [0, 3, 4], hand: 'cell4' },
  },
  {
    caption: 'Too far? Slide back, or it snaps',
    sub: 'Draw back over a number to undo it. Going **past** the target breaks your combo.',
    start: S2,
    frames: script(S2).press(5).to(2).to(1).press(2).to(4).to(2).to(5).lift([4, 5], 10).rest(1400).frames,
    still: { chain: [5, 2, 1], over: true, shake: 1, pi: 'oops', hand: 'cell1' },
  },
  {
    caption: 'Longer trails score more',
    sub: '**5 XP** per number, times your combo. The target changes after every clear.',
    start: S3,
    frames: script(S3).press(6).to(7).to(4).to(5).lift([3, 2, 9, 5], 14).rest(1800).frames,
    still: { board: [4, 7, 2, 5, 9, 5, 3, 2, 8], ids: [1, 2, 3, 4, 12, 13, 10, 11, 9], target: 14, clears: 1, gain: xpForTrail(4, 1), pi: 'aha' },
  },
]

/** The total of the trail drawn so far. */
export const demoSum = (d: SumTrailDemo) => trailSum(d.board, d.chain)
