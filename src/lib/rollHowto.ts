import type { Frame, HowToStep } from './howto'
import { far, ID, ORIENTATIONS, solve, top, type Board, type Dir, type Pos } from './roll'

/**
 * Roll's How to play: three self-playing steps on 3×3 boards, smaller than
 * any real level (Learn is 4×4): how a roll works, landing on gold with both
 * numbers right in par, and a board that can't be done. Plain data, so
 * rollHowto.test.ts can replay every demo against Roll's real rules. The
 * board that draws it is src/components/RollHowTo.tsx.
 */

/** The hand points at a square (c0 … c8, row by row) or the "Can't be done" button. */
export type RollTarget = `c${number}` | 'cant'

export type RollDemo = {
  /** Where the die is, and which way up. */
  at: Pos
  /** The roll being pressed: its landing shows as a ghost die until the press lets go. */
  preview: Dir | null
  moves: number
  /** The die is home: every tick is on, the stars pop in and Pi cheers. */
  won: boolean
  cant: 'idle' | 'right'
  pi: 'focus' | 'think' | 'cheer' | 'aha'
}

export type RollStep = HowToStep<RollDemo, RollTarget> & {
  board: Board
  /** Show par and the stars it earns. */
  par?: boolean
  /** Show the "Can't be done" button. */
  cant?: boolean
}

const N = 3
const GLIDE = 650, PRESS = 550, LAND = 700

/** The die on square (x, y) with `t` on top and `f` facing the far edge. */
export function die(x: number, y: number, t: number, f: number): Pos {
  const R = ORIENTATIONS.find(m => top(m) === t && far(m) === f)
  if (!R) throw new Error(`no die has ${t} on top and ${f} facing away`)
  return { x, y, R }
}

const UPRIGHT: Pos = { x: 0, y: 0, R: ID }
/** A 3×3 board with no walls, the die upright in the top-left corner, and par from the exact solver (null when it can't be done). */
function board(goal: Pos): Board {
  const b = { n: N, walls: [], start: UPRIGHT, goal }
  return { ...b, level: 'Learn', par: solve(b, UPRIGHT)?.length ?? null }
}
const START: RollDemo = { at: UPRIGHT, preview: null, moves: 0, won: false, cant: 'idle', pi: 'focus' }

/**
 * Writes a demo the way a player plays it: press the square next to the die
 * (it leans, and a ghost die shows where it lands), then let go to roll. Each roll says
 * where the die ends up and which numbers face up and away; the test checks
 * that against the real roll.
 */
function script() {
  const frames: Frame<RollDemo, RollTarget>[] = []
  let moves = 0
  const b = {
    roll(d: Dir, to: [x: number, y: number, top: number, far: number], extra: Partial<RollDemo> = {}) {
      const [x, y, t, f] = to
      frames.push({ hand: `c${y * N + x}`, ms: GLIDE }, { tap: true, set: { preview: d }, ms: PRESS }, { set: { at: die(x, y, t, f), preview: null, moves: ++moves, ...extra }, ms: LAND })
      return b
    },
    claim(extra: Partial<RollDemo>) { frames.push({ hand: 'cant', ms: 800 }, { tap: true, set: { cant: 'right', ...extra }, ms: 600 }); return b },
    rest(ms: number, extra?: Partial<RollDemo>) { frames.push({ hand: null, set: extra, ms }); return b },
    frames,
  }
  return b
}

export const ROLL_HOWTO: RollStep[] = [
  {
    board: board(die(2, 2, 3, 1)),
    caption: 'Press a square beside the die to roll',
    sub: 'New numbers turn up, and the **mirror** shows the one facing away.',
    start: START,
    frames: script().roll('E', [1, 0, 4, 5]).roll('E', [2, 0, 6, 5]).roll('S', [2, 1, 5, 1]).roll('W', [1, 1, 4, 1]).rest(1000).frames,
    still: { at: die(1, 0, 4, 5), moves: 1, preview: 'E', hand: 'c2' },
  },
  {
    board: board(die(2, 1, 6, 3)), par: true,
    caption: 'Land on gold with both numbers right',
    sub: 'Get all three ticks. Fewest rolls is **par**: match it for 3 stars.',
    start: START,
    frames: script().roll('E', [1, 0, 4, 5]).roll('S', [1, 1, 5, 3]).roll('E', [2, 1, 6, 3], { won: true, pi: 'cheer' }).rest(2200).frames,
    still: { at: die(2, 1, 6, 3), moves: 3, won: true, pi: 'cheer' },
  },
  {
    // The die starts as the goal asks, three squares away, and still can't get there.
    board: board(die(1, 2, 1, 5)), cant: true,
    caption: "Some boards can't be done",
    sub: "Spot _why_, then press **Can't be done**. A wrong guess caps your stars at 2.",
    start: START,
    frames: script().roll('E', [1, 0, 4, 5]).roll('S', [1, 1, 5, 3]).rest(900, { pi: 'think' }).claim({ pi: 'aha' }).rest(2800).frames,
    still: { at: die(1, 1, 5, 3), moves: 2, cant: 'right', pi: 'aha' },
  },
]
