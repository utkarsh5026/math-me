import type { Frame, HowToStep } from './howto'
import { addWall, emptyWalls, stops } from './robots'

/**
 * Robots' How to play: three self-playing steps on tiny 4 × 4 boards (the
 * real game starts at 5 × 5). Pick a robot and send it to a glowing spot,
 * get Zip onto the star in par, and the surprise: a robot can't stop in open
 * space, not even on the star. Plain data, so robotsHowto.test.ts can replay
 * every demo against the real rules in src/lib/robots.ts. The board that
 * draws it is src/components/RobotsHowTo.tsx.
 */

/** The hand points at a robot (r0 is Zip) or at the cell of a glowing spot (c0 to c15). */
export type RobotsTarget = `r${number}` | `c${number}`

export type RobotsDemo = {
  /** Each robot's cell, Zip first. */
  pos: readonly number[]
  /** The picked robot: its spots glow. */
  sel: number
  moves: number
  /** How many cells the last slide covered, so it takes as long on screen as in the game. */
  cells: number
  /** Zip is on the star: the robots cheer and the stars pop in. */
  won: boolean
  pi: 'focus' | 'think' | 'party'
}

export type RobotsStep = HowToStep<RobotsDemo, RobotsTarget> & {
  n: number
  walls: readonly number[]
  /** The star, or null on the first step, which only shows how a move works. */
  target: number | null
  /** Show the moves and par, and the stars once Zip is home. */
  score: boolean
}

export const N = 4
const GLIDE = 650, TAP = 450, SLIDE = 900

/**
 * Writes a demo the way a player plays it: tap a robot to pick it, then tap
 * one of its glowing spots. A slide only goes where the real rules say the
 * picked robot stops, so a demo can't show a robot stopping in open space.
 */
export function robotsScript(n: number, walls: readonly number[], target: number | null, start: RobotsDemo) {
  let d = start
  const frames: Frame<RobotsDemo, RobotsTarget>[] = []
  const push = (f: Frame<RobotsDemo, RobotsTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Tap robot i. */
    pick(i: number) {
      if (i < 0 || i >= d.pos.length || d.won) throw new Error(`robot ${i} can't be picked`)
      push({ hand: `r${i}`, ms: GLIDE }); push({ tap: true, set: { sel: i }, ms: TAP }); return s
    },
    /** Tap the spot on cell `to`: the picked robot slides there. One move. */
    slide(to: number) {
      const spot = d.won ? undefined : stops(n, walls, d.pos, d.sel).find(x => x.to === to)
      if (!spot) throw new Error(`robot ${d.sel} can't stop on ${to}`)
      const pos = d.pos.slice(); pos[d.sel] = to
      const from = d.pos[d.sel], cells = Math.abs(Math.floor(to / n) - Math.floor(from / n)) + Math.abs((to % n) - (from % n))
      const won = d.sel === 0 && to === target
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { pos, moves: d.moves + 1, cells, won, pi: won ? 'party' : d.pi }, ms: SLIDE })
      return s
    },
    /** Pi takes a look at the board. */
    pi(pi: RobotsDemo['pi']) { push({ set: { pi }, ms: TAP }); return s },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const at = (pos: readonly number[]): RobotsDemo => ({ pos, sel: 0, moves: 0, cells: 0, won: false, pi: 'focus' })

/** Step 1: Zip and Bop on an open board. Zip stops against Bop, then Bop slides down to the wall. */
const OPEN = emptyWalls(N)
const step1 = robotsScript(N, OPEN, null, at([0, 3])).pick(0).slide(2).pick(1).slide(15).rest(1200)

/** Step 2: a brick wall stands right of the star, so Zip goes up, then right, and stops on it. Par 2. */
const WALLED = emptyWalls(N)
addWall(WALLED, N, 2, 1)
export const GOAL_START = [12] as const
export const GOAL_TARGET = 2
const step2 = robotsScript(N, WALLED, GOAL_TARGET, at(GOAL_START)).slide(0).slide(2).rest(2400)

/**
 * Step 3: the star is in open space, so Zip slides right past it to the edge.
 * The board is fair (Bop and the brick wall make it solvable), but the demo
 * stops after the slide: how to stop Zip there is the player's to find.
 */
const OVER = emptyWalls(N)
addWall(OVER, N, 1, 2)
export const PAST_START = [4, 13] as const
export const PAST_TARGET = 6
const step3 = robotsScript(N, OVER, PAST_TARGET, at(PAST_START)).slide(7).pi('think').rest(2200)

export const ROBOTS_HOWTO: RobotsStep[] = [
  {
    n: N, walls: OPEN, target: null, score: false,
    caption: 'Tap a robot, then a glowing spot',
    sub: 'It slides until a **wall** or another robot stops it.',
    start: step1.start, frames: step1.frames,
    still: { pos: [2, 3], sel: 1, moves: 1, hand: 'c15' },
  },
  {
    n: N, walls: WALLED, target: GOAL_TARGET, score: true,
    caption: 'Get Zip onto the star',
    sub: 'Fewest moves is **par**. Match it for 3 stars.',
    start: step2.start, frames: step2.frames,
    still: { pos: [2], moves: 2, cells: 2, won: true, pi: 'party' },
  },
  {
    n: N, walls: OVER, target: PAST_TARGET, score: false,
    caption: "Robots can't stop in open space",
    sub: 'Not even on the star: Zip slides **right past** it.',
    start: step3.start, frames: step3.frames,
    still: { hand: 'c7' },
  },
]
