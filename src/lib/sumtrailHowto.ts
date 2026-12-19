import type { Frame, HowToStep } from './howto'
import { fall, LADDER_START, ladderLift, pops, starsFor, step, trailSum, type Reveal } from './sumtrail'

/**
 * Sum Trail's How to play: four self-playing steps on 3 × 3 boards (drawing a
 * trail that makes the target, going too far and sliding back, a matching
 * neighbour popping with the trail, and par as the longest trail with the
 * reveal after a short one). Every clear ends with gravity: the numbers above
 * fall and new ones drop in. Plain data, so sumtrailHowto.test.ts can replay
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
  /** One id per cell; a number keeps its id as it falls, and a new number gets a new one, so its bubble drops in. */
  ids: number[]
  /** After the last clear: where each cell's number came from (fall in sumtrail.ts), or null before any clear. */
  src: number[] | null
  /** A clear in progress: the trail and its popped twins leaving. */
  burst: { key: number; clear: number[]; pop: number[]; board: number[] } | null
  /** The last pops' dots and values, cleared when the next line starts. */
  sparks: { key: number; clear: number[]; pop: number[]; board: number[] } | null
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
  /** The ladder's sheet: no stars or par, targets go up by one, and a miss ends the round. */
  ladder: boolean
  /** The ladder round is over. */
  ended: boolean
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
      frames.push({ hand: `cell${i}`, ms: GLIDE }, { tap: true, set: set({ chain: [i], pi: 'focus', sparks: null }), ms: TAP })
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
      const len = d.chain.length, stars = d.ladder ? 1 : starsFor(len, d.par)
      const reveal: Reveal | null = d.ladder ? null : { board: d.board, target: d.target, mine: d.chain, trail, par: d.par }
      // The trail and its twins leave, then gravity: numbers fall, and `fill` drops in, row by row, into the cells left empty.
      const pop = pops(d.board, d.chain, DEMO_N)
      const burst = { key: d.clears + 1, clear: d.chain, pop, board: d.board }
      const src = fall([...d.chain, ...pop], DEMO_N)
      let k = 0
      const board = src.map(s => (s >= 0 ? d.board[s] : fill[k++]))
      const ids = src.map(s => (s >= 0 ? d.ids[s] : ++nextId))
      frames.push({ set: set({ chain: [], burst, sparks: pop.length ? burst : null, pi: stars === 3 ? 'cheer' : 'correct' }), ms: 320 })
      frames.push({ set: set({ board, ids, src, ...next, burst: null, clears: d.clears + 1, stamp: d.ladder ? null : { len, par: d.par, stars }, reveal }), ms: d.ladder ? 900 : 1600 })
      return b
    },
    /** The ladder: lifting a line that misses ends the round. */
    miss() {
      if (ladderLift(d.board, d.chain, d.target) !== 'miss') throw new Error('not a miss')
      frames.push({ set: set({ chain: [], ended: true, pi: 'oops' }), ms: 2200 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

/**
 * The pop step's board: one 5 is a twin of the 5 below it.
 *
 *   4 7 5
 *   5 3 9
 *   1 6 8
 */
export const POP_BOARD = [4, 7, 5, 5, 3, 9, 1, 6, 8]

const at = (target: number, par: number, parWays: number, board = DEMO_BOARD): SumTrailDemo => ({
  board, ids: board.map((_, i) => i + 1), src: null, burst: null, sparks: null, target, par, parWays, chain: [], over: false, shake: 0, clears: 0, stamp: null, reveal: null, pi: 'focus',
  ladder: false, ended: false,
})

const S1 = at(13, 4, 2), SP = at(13, 4, 1, POP_BOARD), S3 = at(18, 5, 1)

// What each lift leaves behind: the settled board's next target, with its par.
const AFTER_1 = { target: 38, par: 6, parWays: 8 }
const AFTER_2 = { target: 38, par: 6, parWays: 8 }
const AFTER_POP = { target: 39, par: 5, parWays: 21 }
const AFTER_3 = { target: 35, par: 7, parWays: 3 }

export const SUMTRAIL_HOWTO: SumTrailStep[] = [
  {
    caption: 'Draw a line that makes the target',
    sub: 'Diagonals count too. Lift on the exact total: it clears, and the numbers above **fall**.',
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
    caption: 'Matching neighbours pop too',
    sub: 'A number touching your line that **matches** one in it pops with it, for bonus points.',
    start: SP,
    frames: script(SP).press(3).to(0).to(4).to(6).lift([3, 0, 4, 6], [8, 9, 7, 6, 9], AFTER_POP).rest(1600).frames,
    still: { chain: [3, 0, 4, 6], hand: 'cell6' },
  },
  {
    caption: 'Par is the longest trail',
    sub: 'Use the most numbers you can for **3 stars**. The badge says how many longest trails there are.',
    start: S3,
    frames: script(S3).press(5).to(4).to(7).lift([2, 1, 4, 6, 3], [8, 7, 9], AFTER_3).rest(2400).frames,
    still: { board: [4, 8, 7, 5, 9, 2, 1, 7, 8], ids: [1, 10, 11, 4, 12, 3, 7, 2, 9], src: [0, -1, -1, 3, -1, 2, 6, 1, 8], ...AFTER_3, clears: 1, stamp: { len: 3, par: 5, stars: 1 }, reveal: { board: DEMO_BOARD, target: 18, mine: [5, 4, 7], trail: [2, 1, 4, 6, 3], par: 5 }, pi: 'correct' },
  },
]

// ---------------------------------------------------------------------------
// The ladder's sheet: two steps on the demo board, from 10 to 12, then a miss.
// ---------------------------------------------------------------------------

/** The board after the first step's two clears, where the miss happens. */
export const MISS_BOARD = [8, 3, 2, 4, 7, 9, 1, 2, 8]
const L1: SumTrailDemo = { ...at(LADDER_START, 3, 3), ladder: true }
const L2: SumTrailDemo = { ...at(12, 5, 1, MISS_BOARD), ladder: true }

export const SUMTRAIL_LADDER_HOWTO: SumTrailStep[] = [
  {
    caption: 'Targets go up by one',
    sub: 'Make **10**, then 11, then 12. Matching neighbours pop, and the numbers above fall.',
    start: L1,
    frames: script(L1).press(1).to(4).lift([1, 4], [2, 5], { target: 11, par: 3, parWays: 4 })
      .press(3).to(7).lift([3, 7], [8, 3, 7], { target: 12, par: 5, parWays: 1 }).rest(1200).frames,
    still: { chain: [1, 4], hand: 'cell4' },
  },
  {
    caption: 'One miss ends the round',
    sub: 'Lift a line that comes up **short**, or go past, and it ends. Your score is the highest target you made.',
    start: L2,
    frames: script(L2).press(0).to(1).miss().rest(600).frames,
    still: { ended: true, pi: 'oops' },
  },
]

/** The total of the trail drawn so far. */
export const demoSum = (d: SumTrailDemo) => trailSum(d.board, d.chain)
