import type { Frame, HowToStep } from './howto'
import { solve, speedOf, type Board, type Gear, type Size, type Way } from './gears'

/**
 * Gears' How to play: four self-playing steps on small empty boards. Touching
 * gears turn opposite ways; fewer teeth turn faster; a chain matches the goal
 * in par; an odd loop jams. Plain data, so gearsHowto.test.ts can replay every
 * placement against Gears' real rules. The board that draws it is
 * src/components/GearsHowTo.tsx.
 */

/** The hand points at a tray button (t1 Small, t2 Medium, t3 Large) or a peg (p<x>_<y>). */
export type GearsTarget = `t${Size}` | `p${number}_${number}`

export type GearsDemo = {
  placed: Gear[]
  /** The size picked in the tray. */
  pick: Size
  /** The machine does what the goal asks: the stars pop in and Pi cheers. */
  won: boolean
  pi: 'focus' | 'think' | 'cheer' | 'oops'
}

export type GearsStep = HowToStep<GearsDemo, GearsTarget> & {
  board: Board
  /** Show the goal strip. */
  goal?: boolean
  /** Show par and the stars it earns. */
  par?: boolean
}

/** A small empty board with a Medium motor, a goal at ×2 and par from the exact solver. */
function board(n: number, motor: [number, number], out: [number, number], way: Way): Board {
  const b: Board = { level: 'Learn', n, motor: { x: motor[0], y: motor[1], r: 2 }, fixed: [], out: { x: out[0], y: out[1] }, goal: { way, speed: speedOf(2, 1) }, tray: { 1: 2, 2: 2, 3: 2 }, par: null }
  return { ...b, par: solve(b)?.length ?? null }
}

const START: GearsDemo = { placed: [], pick: 1, won: false, pi: 'focus' }
const GLIDE = 650, TAP = 500, LAND = 900

/**
 * Writes a demo the way a player plays it: tap a size in the tray, then tap
 * a peg to put that gear there. Each placement says where the gear goes; the
 * test checks it is a legal placement on that step's board.
 */
function script() {
  const frames: Frame<GearsDemo, GearsTarget>[] = []
  let placed: Gear[] = []
  const b = {
    pick(r: Size) { frames.push({ hand: `t${r}`, ms: GLIDE }, { tap: true, set: { pick: r }, ms: TAP }); return b },
    place(x: number, y: number, r: Size, extra: Partial<GearsDemo> = {}) {
      placed = [...placed, { x, y, r }]
      frames.push({ hand: `p${x}_${y}`, ms: GLIDE }, { tap: true, set: { placed, ...extra }, ms: LAND })
      return b
    },
    rest(ms: number, extra?: Partial<GearsDemo>) { frames.push({ hand: null, set: extra, ms }); return b },
    frames,
  }
  return b
}

export const GEARS_HOWTO: GearsStep[] = [
  {
    board: board(8, [2, 2], [6, 6], 1),
    caption: 'Touching gears turn opposite ways',
    sub: 'Pick a size, then tap a peg. Gears whose rims touch **mesh**.',
    start: START,
    frames: script().pick(2).place(6, 2, 2).rest(2400).frames,
    still: { placed: [{ x: 6, y: 2, r: 2 }], pick: 2 },
  },
  {
    board: board(8, [2, 2], [5, 2], -1), goal: true,
    caption: 'Fewer teeth, faster turns',
    sub: 'The motor has **16** teeth and a Small gear **8**, so it turns twice as fast: ×2.',
    start: START,
    frames: script().pick(1).place(5, 2, 1, { pi: 'think' }).rest(2400).frames,
    still: { placed: [{ x: 5, y: 2, r: 1 }], pi: 'think' },
  },
  {
    board: board(8, [2, 2], [6, 5], 1), goal: true, par: true,
    caption: "Match the goal's way and speed",
    sub: 'Fewest gears is **par**: match it for 3 stars.',
    start: START,
    frames: script().pick(2).place(6, 2, 2).pick(1).place(6, 5, 1, { won: true, pi: 'cheer' }).rest(2400).frames,
    still: { placed: [{ x: 6, y: 2, r: 2 }, { x: 6, y: 5, r: 1 }], pick: 1, won: true, pi: 'cheer' },
  },
  {
    board: board(9, [6, 2], [7, 7], 1),
    caption: 'An odd loop jams',
    sub: 'Round a loop the way flips at every gear, so an **odd** loop locks up.',
    start: START,
    frames: script().pick(1).place(3, 2, 1).pick(3).place(3, 6, 3, { pi: 'oops' }).rest(2800).frames,
    still: { placed: [{ x: 3, y: 2, r: 1 }, { x: 3, y: 6, r: 3 }], pick: 3, pi: 'oops' },
  },
]
