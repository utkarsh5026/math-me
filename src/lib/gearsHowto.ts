import type { Frame, HowToStep } from './howto'
import { neighbours, solve, type Board, type Friend, type Hole } from './gears'

/**
 * Gears' How to play: three self-playing machines. Three gears that all touch
 * jam, and taking one out frees them; gears left hanging drop off for free;
 * a friend with an arrow has to spin that way. Plain data, so
 * gearsHowto.test.ts can replay every tap against the real rules. The sheet
 * that draws it is src/components/GearsHowTo.tsx.
 */

/** The hand points at a hole, by its place in the board's list. */
export type GearsTarget = `h${number}`

export type GearsDemo = {
  /** The gears taken out so far. */
  out: number[]
  /** Everyone is spinning their way: the friend hops and Pi cheers. */
  won: boolean
  pi: 'focus' | 'think' | 'cheer' | 'shrug'
}

export type GearsStep = HowToStep<GearsDemo, GearsTarget> & {
  board: Board
  /** Which rider sits in each friend's gear. */
  who: number[]
}

function board(holes: Hole[], motor: number, friends: Friend[]): Board {
  const b = { level: 'Learn' as const, holes, nb: neighbours(holes), motor, friends }
  return { ...b, par: solve(b)![0].length }
}

const START: GearsDemo = { out: [], won: false, pi: 'focus' }
const GLIDE = 700, LAND = 1000

/** Writes a demo the way a player plays it: each tap takes a gear out, or puts it back. */
function script() {
  const frames: Frame<GearsDemo, GearsTarget>[] = []
  let out: number[] = []
  const s = {
    tap(i: number, extra: Partial<GearsDemo> = {}, ms = LAND) {
      out = out.includes(i) ? out.filter(x => x !== i) : [...out, i]
      frames.push({ hand: `h${i}`, ms: GLIDE }, { tap: true, set: { out, ...extra }, ms })
      return s
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return s },
    frames,
  }
  return s
}

export const GEARS_HOWTO: GearsStep[] = [
  {
    board: board([[0, 0], [1, 0], [0, 1]], 0, [{ at: 1, way: 0 }]), who: [0],
    caption: 'Tap a gear to take it out',
    sub: "Three gears that all touch **can't turn**. Get your friend spinning.",
    start: START,
    frames: script().tap(2, { won: true, pi: 'cheer' }).rest(2200).frames,
    still: { out: [2], won: true, pi: 'cheer' },
  },
  {
    board: board([[0, 0], [-1, 0], [-1, 1], [-2, 0], [-2, 2], [-2, 3], [0, 1], [-3, 3]], 3, [{ at: 1, way: 0 }]), who: [1],
    caption: 'Loose gears drop off for free',
    sub: 'Take out as few as you can. The fewest is **par**, for 3 stars.',
    start: START,
    frames: script().tap(2, { won: true, pi: 'cheer' }).rest(2600).frames,
    still: { out: [2], won: true, pi: 'cheer' },
  },
  {
    // The middle gear is the quick way out, but it leaves a chain that spins the friend backwards.
    board: board([[0, 0], [-1, 0], [0, -1], [1, -1], [1, 0]], 1, [{ at: 4, way: 1 }]), who: [3],
    caption: 'Match the arrows',
    sub: 'Touching gears turn **opposite ways**. Wrong way round? Tap the hole to put a gear back.',
    start: START,
    frames: script().tap(0, { pi: 'shrug' }, 1700).tap(0, { pi: 'think' }).tap(2).tap(3, { won: true, pi: 'cheer' }).rest(2200).frames,
    still: { out: [2, 3], won: true, pi: 'cheer' },
  },
]
