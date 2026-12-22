import type { Frame, HowToStep } from './howto'
import { addWall, emptyWalls, stepTo, turn, WAIT, type Maze } from './chaser'

/**
 * Chaser's How to play: three self-playing steps on 4 × 4 trays. You step and
 * Pi hops twice; a wall stops Pi, because Pi never walks round; then you walk
 * to the door while Pi is stuck. Plain data, so chaserHowto.test.ts can replay
 * every move against the real rules in src/lib/chaser.ts. The board that
 * draws it is src/components/ChaserHowTo.tsx.
 */

/** The hand points at a cell: one next to you to step there, or your own to wait. */
export type ChaserTarget = `c${number}`

export type ChaserDemo = {
  you: number
  pi: number
  /** Pi's cells during the last move (start, after hop 1, after hop 2), so the hops play as in the game. */
  path: readonly number[]
  moves: number
  /** Where Pi pushed into a wall on the last move, so that wall wobbles. */
  bump: { cell: number; d: number } | null
  won: boolean
  mood: 'smug' | 'oops' | 'impressed'
}

export type ChaserStep = HowToStep<ChaserDemo, ChaserTarget> & {
  maze: Maze
  /** Show the moves and par, and the stars once you escape. */
  score: boolean
  par: number
}

export const N = 4
const GLIDE = 650, HOP = 1000

/**
 * Writes a demo the way a player plays it: tap the cell next to you to step
 * there (or yourself to wait), and Pi answers with its two hops. Every move
 * goes through the real rules, so a demo can't show a move the game wouldn't
 * allow, a catch, or Pi stepping the wrong way.
 */
export function chaserScript(maze: Maze, start: ChaserDemo) {
  let d = start
  const frames: Frame<ChaserDemo, ChaserTarget>[] = []
  const push = (f: Frame<ChaserDemo, ChaserTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** One move: a direction (0 up, 1 right, 2 down, 3 left) or WAIT. */
    move(m: number) {
      const t = turn(maze, d.you, d.pi, m)
      if (d.won || t.out === 'blocked' || t.out === 'caught') throw new Error(`move ${m} from ${d.you} isn't safe`)
      const to = m === WAIT ? d.you : stepTo(maze.n, d.you, m)
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { you: t.you, pi: t.pi, path: t.path, moves: d.moves + 1, bump: t.bumps[0] ?? null, won: t.out === 'won', mood: t.out === 'won' ? 'impressed' : t.bumps.length ? 'oops' : 'smug' }, ms: HOP })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const at = (you: number, pi: number, moves = 0): ChaserDemo => ({ you, pi, path: [pi], moves, bump: null, won: false, mood: 'smug' })

/** Step 1: an open tray. You step up; Pi hops right (sideways first), then down. */
export const OPEN: Maze = { n: N, walls: emptyWalls(N), exit: 15 }
const step1 = chaserScript(OPEN, at(13, 0)).move(0).rest(1400)

/**
 * Steps 2 and 3: one licorice stick under the top row. Pi is right above you,
 * so walking straight down to the door gets you caught. Step right instead:
 * Pi follows over the stick and gets stuck on it, then you slip round.
 */
const TRAP_WALLS = emptyWalls(N)
addWall(TRAP_WALLS, N, 1, 2)
export const TRAP: Maze = { n: N, walls: TRAP_WALLS, exit: 12 }
export const TRAP_START = { you: 4, pi: 0 } as const
const step2 = chaserScript(TRAP, at(TRAP_START.you, TRAP_START.pi)).move(1).move(2).rest(1400)
const mid = step2.frames.reduce((x, f) => (f.set ? { ...x, ...f.set } : x), step2.start)
const step3 = chaserScript(TRAP, at(mid.you, mid.pi, mid.moves)).move(3).move(2).rest(2200)

export const CHASER_HOWTO: ChaserStep[] = [
  {
    maze: OPEN, score: false, par: 0,
    caption: 'You step, then Pi steps twice',
    sub: 'Pi always closes the **side-to-side** gap first.',
    start: step1.start, frames: step1.frames,
    still: { you: 9, pi: 5, path: [0, 1, 5], moves: 1, hand: 'c9' },
  },
  {
    maze: TRAP, score: false, par: 0,
    caption: 'Pi never walks round a wall',
    sub: 'Lure Pi behind one and it **stays stuck**.',
    start: step2.start, frames: step2.frames,
    still: { you: 5, pi: 1, path: [0, 1, 1], moves: 1, bump: { cell: 1, d: 2 }, mood: 'oops', hand: 'c5' },
  },
  {
    maze: TRAP, score: true, par: 4,
    caption: 'Reach the door to escape',
    sub: 'Fewest moves is **par**. Match it for 3 stars.',
    start: step3.start, frames: step3.frames,
    still: { you: 12, pi: 4, path: [4], moves: 4, won: true, mood: 'impressed', hand: 'c12' },
  },
]
