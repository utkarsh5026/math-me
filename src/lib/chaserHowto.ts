import type { Frame, HowToStep } from './howto'
import { addWall, emptyWalls, stepTo, turn, WAIT, type Kind, type Maze } from './chaser'

/**
 * Chaser's How to play: three self-playing steps on 4 × 4 trays. You step and
 * Pi hops twice; a wall stops Pi, because Pi never walks round; then you walk
 * to the door while Pi is stuck. The other monsters have two steps each, shown
 * when you first meet them: their move, then an escape in par. Plain data, so chaserHowto.test.ts can replay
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
  /** Where Gumbo is in its count. */
  beat: number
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
      const t = turn(maze, d.you, d.pi, m, d.beat)
      if (d.won || t.out === 'blocked' || t.out === 'caught') throw new Error(`move ${m} from ${d.you} isn't safe`)
      const to = m === WAIT ? d.you : stepTo(maze.n, d.you, m)
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { you: t.you, pi: t.pi, path: t.path, moves: d.moves + 1, bump: t.bumps[0] ?? null, won: t.out === 'won', beat: t.beat, mood: t.out === 'won' ? 'impressed' : t.bumps.length ? 'oops' : 'smug' }, ms: HOP })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const at = (you: number, pi: number, moves = 0): ChaserDemo => ({ you, pi, path: [pi], moves, bump: null, won: false, mood: 'smug', beat: 0 })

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
const step3 = chaserScript(TRAP, at(mid.you, mid.pi, mid.moves)).move(3).move(2).rest(2600)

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

/** A 4 × 4 tray with a stick on side d of each listed cell. */
const tray = (kind: Kind, exit: number, sticks: readonly (readonly [number, number])[]): Maze => {
  const walls = emptyWalls(N)
  for (const [cell, d] of sticks) addWall(walls, N, cell, d)
  return { n: N, walls, exit, kind }
}
const OUT = { score: true, caption: 'Reach the door to escape' } as const
const won = (you: number, pi: number, moves: number) => ({ you, pi, path: [pi], moves, won: true, mood: 'impressed', hand: `c${you}` }) as const

// Gobb: a roll along the bottom that goes past you; then two of them, and out.
const ROLL = tray('gobb', 3, [])
const gobb1 = chaserScript(ROLL, at(10, 12)).move(0).move(3).rest(1400)
const GOBB = tray('gobb', 7, [[1, 1]])
const gobb2 = chaserScript(GOBB, at(4, 13)).move(WAIT).move(1).move(1).move(1).rest(2600)

// Gumbo: one tray in two halves. It counts to three while you hide above a stick, then you leave while it sleeps.
const GUMBO = tray('gumbo', 3, [[1, 2], [14, 1]])
const gumbo1 = chaserScript(GUMBO, at(4, 14)).move(0).move(1).move(WAIT).rest(1400)
const counted = gumbo1.frames.reduce((x, f) => (f.set ? { ...x, ...f.set } : x), gumbo1.start)
const gumbo2 = chaserScript(GUMBO, counted).move(1).move(1).rest(2600)

// Boing: over a stick; then out from right beside it.
const LEAP = tray('boing', 3, [[8, 1]])
const boing1 = chaserScript(LEAP, at(15, 8)).move(0).rest(1400)
const BOING = tray('boing', 13, [[4, 2], [10, 2]])
const boing2 = chaserScript(BOING, at(15, 12)).move(0).move(3).move(3).move(2).rest(2600)

// Floss: through a stick; then a wait, and out.
const DRIFT = tray('floss', 3, [[8, 1]])
const floss1 = chaserScript(DRIFT, at(14, 8)).move(1).move(0).rest(1400)
const FLOSS = tray('floss', 2, [[5, 2], [5, 1]])
const floss2 = chaserScript(FLOSS, at(4, 6)).move(0).move(WAIT).move(1).move(1).rest(2600)

/** Everyone's How to play. Pi's is the game's own; the rest open when you first meet them. */
export const HOWTOS: Record<Kind, readonly ChaserStep[]> = {
  pi: CHASER_HOWTO,
  gobb: [
    { maze: ROLL, score: false, par: 0, caption: 'Gobb rolls until something stops it', sub: 'It **can’t stop** next to you, only at a stick or the edge.',
      start: gobb1.start, frames: gobb1.frames, still: { you: 6, pi: 15, path: [12, 15], moves: 1, hand: 'c6' } },
    { maze: GOBB, par: 4, ...OUT, sub: 'A roll that **runs into you** is a catch.',
      start: gobb2.start, frames: gobb2.frames, still: won(7, 12, 4) },
  ],
  gumbo: [
    { maze: GUMBO, score: false, par: 0, caption: 'Gumbo hops once, twice, then three times', sub: 'The **bubble** shows what comes next.',
      start: gumbo1.start, frames: gumbo1.frames, still: { you: 1, pi: 5, path: [13, 9, 5], moves: 2, beat: 2, hand: 'c1' } },
    { maze: GUMBO, score: true, par: 5, caption: 'Then it naps for one turn', sub: 'After the nap it starts again **at one**.',
      start: gumbo2.start, frames: gumbo2.frames, still: { ...won(3, 5, 5), beat: 0 } },
  ],
  boing: [
    { maze: LEAP, score: false, par: 0, caption: 'Boing leaps two squares, over any stick', sub: 'It gets **two leaps** for every step of yours.',
      start: boing1.start, frames: boing1.frames, still: { you: 11, pi: 10, path: [8, 10, 10], moves: 1, hand: 'c11' } },
    { maze: BOING, par: 4, ...OUT, sub: 'Too close for a leap of two, Boing **stays put**.',
      start: boing2.start, frames: boing2.frames, still: won(13, 14, 4) },
  ],
  floss: [
    { maze: DRIFT, score: false, par: 0, caption: 'Floss floats right through the sticks', sub: 'It moves **one square** for every move of yours.',
      start: floss1.start, frames: floss1.frames, still: { you: 15, pi: 9, path: [8, 9], moves: 1, hand: 'c15' } },
    { maze: FLOSS, par: 4, ...OUT, sub: '**Waiting** counts as a move too.',
      start: floss2.start, frames: floss2.frames, still: won(2, 5, 4) },
  ],
}
