import type { Frame, HowToStep } from './howto'
import { starsFor, step, trailSum, type Reveal } from './sumtrail'

/**
 * Sum Trail's How to play: four self-playing steps on one 3 × 3 board
 * (drawing a trail that makes the target, going too far and sliding back, par
 * as the longest trail with the reveal after a short one, and a target with
 * only one longest trail). Plain data, so sumtrailHowto.test.ts can replay
 * every demo against the game's own drawing rule and exact solver. The board
 * that draws it is src/components/SumTrailHowTo.tsx.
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
  /** The most numbers a trail making the target can use, and how many different trails that long there are. */
  par: number
  parWays: number
  /** The cells drawn so far, in order. */
  chain: number[]
  /** The line went past the target and snapped. */
  over: boolean
  /** Counts snaps; each one shakes the board. */
  shake: number
  /** Trails cleared so far; each one replays the stamp. */
  clears: number
  /** The stamp after the last clear. */
  stamp: { len: number; par: number; stars: number } | null
  /** The last target's par, drawn on its board after a clear. */
  reveal: Reveal | null
  pi: 'focus' | 'correct' | 'cheer' | 'oops'
}

export type SumTrailStep = HowToStep<SumTrailDemo, SumTrailTarget>

const GLIDE = 380, TAP = 220

/**
 * Writes a demo the way a player plays: press a number, slide onto touching
 * ones, lift. Every number the hand reaches goes through the game's own
 * drawing rule (`step`), so the demo can't show a move the game wouldn't take:
 * passing the target snaps the line, and drawing back undoes one number.
 * `lift` states the numbers that drop into the cleared cells, the next target
 * with its par, and a longest trail for the target just made. The test checks
 * every move, lift and par against the game's solver.
 */
function script(start: SumTrailDemo) {
  const frames: Frame<SumTrailDemo, SumTrailTarget>[] = []
  let d = { ...start }, nextId = Math.max(...start.ids)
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
        frames.push({ tap: true, set: set({ chain: r.chain, over: true, shake: d.shake + 1, pi: 'oops' }), ms: 650 },
          { set: set({ chain: [], over: false }), ms: 500 })
      } else frames.push({ tap: true, set: set({ chain: r.kind === 'ignore' ? d.chain : r.chain }), ms: TAP })
      return b
    },
    lift(trail: number[], fill: number[], next: { target: number; par: number; parWays: number }) {
      const len = d.chain.length, stars = starsFor(len, d.par)
      const reveal: Reveal = { board: d.board, target: d.target, mine: d.chain, trail, par: d.par }
      const board = [...d.board], ids = [...d.ids]
      d.chain.forEach((c, k) => { board[c] = fill[k]; ids[c] = ++nextId })
      frames.push({ set: set({ board, ids, ...next, chain: [], clears: d.clears + 1, stamp: { len, par: d.par, stars }, reveal, pi: stars === 3 ? 'cheer' : 'correct' }), ms: 1600 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

const at = (target: number, par: number, parWays: number): SumTrailDemo => ({
  board: DEMO_BOARD, ids: DEMO_BOARD.map((_, i) => i + 1), target, par, parWays, chain: [], over: false, shake: 0, clears: 0, stamp: null, reveal: null, pi: 'focus',
})

const S1 = at(13, 4, 2), S3 = at(18, 5, 1), S4 = at(22, 6, 1)

// What each lift leaves behind: the refilled board's next target, with its par.
const AFTER_1 = { target: 21, par: 4, parWays: 1 }
const AFTER_2 = { target: 21, par: 4, parWays: 1 }
const AFTER_3 = { target: 22, par: 5, parWays: 1 }
const AFTER_4 = { target: 29, par: 4, parWays: 3 }

export const SUMTRAIL_HOWTO: SumTrailStep[] = [
  {
    caption: 'Draw a line that makes the target',
    sub: 'Diagonals count too. Lift on the exact total to clear it.',
    start: S1,
    frames: script(S1).press(0).to(3).to(6).to(4).lift([0, 3, 6, 4], [8, 9, 6, 7], AFTER_1).rest(1400).frames,
    still: { chain: [0, 3, 6, 4], hand: 'cell4' },
  },
  {
    caption: 'Too far? Slide back, or it snaps',
    sub: 'Draw back over a number to undo it. Going **past** the target snaps the line.',
    start: S1,
    frames: script(S1).press(0).to(1).to(4).press(0).to(1).to(0).to(3).to(4).to(6).lift([0, 3, 4, 6], [9, 8, 7, 6], AFTER_2).rest(1400).frames,
    still: { chain: [0, 1, 4], over: true, shake: 1, pi: 'oops', hand: 'cell4' },
  },
  {
    caption: 'Par is the longest trail',
    sub: 'Use the most numbers you can for **3 stars**. After a clear, par is drawn for you.',
    start: S3,
    frames: script(S3).press(5).to(4).to(7).lift([2, 1, 4, 6, 3], [8, 7, 9], AFTER_3).rest(2400).frames,
    still: { board: [4, 7, 2, 5, 7, 8, 1, 9, 8], ids: [1, 2, 3, 4, 11, 10, 7, 12, 9], ...AFTER_3, clears: 1, stamp: { len: 3, par: 5, stars: 1 }, reveal: { board: DEMO_BOARD, target: 18, mine: [5, 4, 7], trail: [2, 1, 4, 6, 3], par: 5 }, pi: 'correct' },
  },
  {
    caption: 'Some targets have just one',
    sub: 'The badge says how many longest trails there are. Find the **only** one.',
    start: S4,
    frames: script(S4).press(2).to(1).to(0).to(3).to(6).to(4).lift([2, 1, 0, 3, 6, 4], [9, 8, 9, 7, 9, 8], AFTER_4).rest(1800).frames,
    still: { chain: [2, 1, 0, 3, 6, 4], hand: 'cell4' },
  },
]

/** The total of the trail drawn so far. */
export const demoSum = (d: SumTrailDemo) => trailSum(d.board, d.chain)
