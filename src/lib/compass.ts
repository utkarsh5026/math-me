import { boardXp, type Stars } from './puzzle'
import { pick, type Rng } from './rng'

/**
 * Compass (spatial memory). A few round buddies sit on a square patch of night
 * sky. You study them and plant one pin; the lights go out and the whole sky
 * makes one move (a quarter or half turn, or a mirror); then you tap the
 * squares where the buddies are now. The pin rides along with the move, so it
 * is your anchor: put it inside the biggest cluster and you carry one shape
 * through the move instead of a handful of loose points.
 *
 * Cells are [row, col] with row 0 at the top. Every move is one of the eight
 * symmetries of the square (the dihedral group D4), so each one has an inverse
 * and a sky never loses or gains a buddy. The page turns the board with CSS
 * `rotate3d` using MOVES[move].axis and .deg; compass.test.ts checks that this
 * screen rotation and `apply` agree on every cell.
 */

export type Cell = readonly [number, number]
export type Move = 'cw' | 'ccw' | 'half' | 'flipLR' | 'flipTB' | 'flipDiag' | 'flipAnti'

export const LEVELS = ['Easy', 'Normal', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Each level's sky. Easy: 4 touching buddies on 4×4, quarter turns only.
 * Normal: 5 on 5×5 (one a stray, away from the rest), adds the half turn and
 * the left-right and top-bottom mirrors. Hard: 6 on 6×6 (one stray), adds the
 * two diagonal mirrors.
 */
export const LEVEL: Record<Level, { n: number; count: number; strays: number; moves: readonly Move[] }> = {
  Easy: { n: 4, count: 4, strays: 0, moves: ['cw', 'ccw'] },
  Normal: { n: 5, count: 5, strays: 1, moves: ['cw', 'ccw', 'half', 'flipLR', 'flipTB'] },
  Hard: { n: 6, count: 6, strays: 1, moves: ['cw', 'ccw', 'half', 'flipLR', 'flipTB', 'flipDiag', 'flipAnti'] },
}

export const ALL_MOVES: readonly Move[] = LEVEL.Hard.moves

/**
 * What a player reads for each move, and how the board moves on screen: a CSS
 * `rotate3d(axis, deg)`. Turns spin in the plane (axis z); mirrors flip the
 * board over in 3D about the line they reflect in.
 */
export const MOVES: Record<Move, { name: string; tip: string; axis: readonly [number, number, number]; deg: number; mirror: boolean }> = {
  cw: { name: 'A quarter turn right', tip: 'Everything turns together', axis: [0, 0, 1], deg: 90, mirror: false },
  ccw: { name: 'A quarter turn left', tip: 'Everything turns together', axis: [0, 0, 1], deg: -90, mirror: false },
  half: { name: 'A half turn', tip: 'Top goes to bottom, left to right', axis: [0, 0, 1], deg: 180, mirror: false },
  flipLR: { name: 'A mirror, left to right', tip: 'Left and right swap sides', axis: [0, 1, 0], deg: 180, mirror: true },
  flipTB: { name: 'A mirror, top to bottom', tip: 'Top and bottom swap', axis: [1, 0, 0], deg: 180, mirror: true },
  flipDiag: { name: 'A mirror on the ↘ diagonal', tip: 'Rows become columns', axis: [1, 1, 0], deg: 180, mirror: true },
  flipAnti: { name: 'A mirror on the ↗ diagonal', tip: 'Rows become columns, the other way', axis: [1, -1, 0], deg: 180, mirror: true },
}

/** Where a cell lands after a move on an n×n sky. Screen y points down, so a quarter turn right sends [r, c] to [c, n-1-r]. */
export function apply(move: Move, [r, c]: Cell, n: number): Cell {
  const e = n - 1
  switch (move) {
    case 'cw': return [c, e - r]
    case 'ccw': return [e - c, r]
    case 'half': return [e - r, e - c]
    case 'flipLR': return [r, e - c]
    case 'flipTB': return [e - r, c]
    case 'flipDiag': return [c, r]
    case 'flipAnti': return [e - c, e - r]
  }
}

/** The move that undoes `move`: the quarter turns undo each other, the half turn and every mirror undo themselves. */
export const inverse = (move: Move): Move => (move === 'cw' ? 'ccw' : move === 'ccw' ? 'cw' : move)

export const key = ([r, c]: Cell) => `${r},${c}`
export const has = (cells: readonly Cell[], c: Cell) => cells.some(x => x[0] === c[0] && x[1] === c[1])
/** Steps between two cells counting diagonal steps as one (a king's move). Touching cells are 1 apart. */
export const gap = (a: Cell, b: Cell) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))

export type Sky = { n: number; buddies: Cell[]; move: Move }

/**
 * A new sky: a cluster of buddies that touch (by a side or a corner), plus the
 * level's strays, each at least two steps from the cluster and from each other.
 * A sky that would look the same after its move is thrown away, so the answer
 * is never "tap where they already were".
 */
export function makeSky(level: Level, rng: Rng = Math.random): Sky {
  const { n, count, strays, moves } = LEVEL[level]
  const cells: Cell[] = []
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([r, c])
  for (;;) {
    const move = pick(rng, moves)
    const cluster: Cell[] = [pick(rng, cells)]
    while (cluster.length < count - strays) {
      const next = pick(rng, cells.filter(c => !has(cluster, c) && cluster.some(x => gap(x, c) === 1)))
      cluster.push(next)
    }
    const buddies = [...cluster]
    for (let s = 0; s < strays; s++) {
      const far = cells.filter(c => buddies.every(x => gap(x, c) >= 2))
      if (far.length) buddies.push(pick(rng, far))
    }
    if (buddies.length === count && !buddies.every(b => has(buddies, apply(move, b, n)))) return { n, buddies, move }
  }
}

/** Every buddy's square after the move: the answer the player taps. */
export const after = (sky: Sky): Cell[] => sky.buddies.map(b => apply(sky.move, b, sky.n))

/**
 * Taps in recall go on and off like switches, up to one per buddy. Taps are
 * kept in the sky's own, unturned cells (as the turned board shows them, the
 * cell under your finger is the one the buddy moved with).
 */
export function toggle(taps: readonly Cell[], c: Cell, max: number): Cell[] {
  if (has(taps, c)) return taps.filter(x => x[0] !== c[0] || x[1] !== c[1])
  return taps.length < max ? [...taps, c] : [...taps]
}

/** How a sky went: buddies found, taps on empty sky, and buddies missed (all in the sky's own cells). */
export function judge(sky: Sky, taps: readonly Cell[]) {
  const found = taps.filter(t => has(sky.buddies, t))
  const wrong = taps.filter(t => !has(sky.buddies, t))
  const missed = sky.buddies.filter(b => !has(taps, b))
  return { found, wrong, missed, placed: found.length, of: sky.buddies.length }
}

/** Skies in a run. */
export const RUN = 5

/** Stars for a run, by buddies missed across all five skies: 3 for none, 2 for one or two, else 1 (the shared puzzle rule). */
export const starsFor = (missed: number): Stars => (missed === 0 ? 3 : missed <= 2 ? 2 : 1)

const LEVEL_XP: Record<Level, number> = { Easy: 0, Normal: 30, Hard: 70 }
export const xpForRun = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const levelKey = (level: Level) => `compass:${level}`

/** What Pi says after a sky, from how many were found. */
export function skyLine(placed: number, of: number): string {
  if (placed === of) return of === 1 ? 'Found them!' : `All ${of} found, right where they went!`
  if (placed === 0) return 'None this time. Watch your pin: they moved with it.'
  return `${placed} of ${of} found. The faint ones are where the rest went.`
}
