/**
 * Compass (spatial memory), lab logic for the prototype. Not a src/lib module
 * yet: it moves there, with tests, once a direction is picked.
 *
 * A sky is an n×n grid with a few stars. The player plants one pin, the stars
 * go out, and the sky goes through one of the square's symmetries (a quarter
 * or half turn, or a mirror). The player then taps where the stars are now.
 *
 * Cells are [row, col] with row 0 at the top. Every move is one of the eight
 * symmetries of the square (the dihedral group D4), so applying a move and
 * then its inverse always gives the cell back.
 */

export type Cell = readonly [number, number]
export type Move = 'cw' | 'ccw' | 'half' | 'flipLR' | 'flipTB' | 'flipDiag' | 'flipAnti'
export type Level = 'easy' | 'normal' | 'hard'

export const LEVELS: Record<Level, { n: number; stars: number; strays: number; moves: Move[]; label: string }> = {
  easy: { n: 4, stars: 4, strays: 0, moves: ['cw', 'ccw'], label: 'Easy · 4×4, quarter turns' },
  normal: { n: 5, stars: 5, strays: 1, moves: ['cw', 'ccw', 'half', 'flipLR', 'flipTB'], label: 'Normal · 5×5, turns and mirrors' },
  hard: { n: 6, stars: 6, strays: 1, moves: ['cw', 'ccw', 'half', 'flipLR', 'flipTB', 'flipDiag', 'flipAnti'], label: 'Hard · 6×6, every turn and mirror' },
}

/** What the player reads, and how the board moves on screen: a CSS rotate3d axis and angle that does exactly this move. */
export const MOVES: Record<Move, { name: string; short: string; axis: readonly [number, number, number]; deg: number; mirror: boolean }> = {
  cw: { name: 'A quarter turn right', short: '↻ 90°', axis: [0, 0, 1], deg: 90, mirror: false },
  ccw: { name: 'A quarter turn left', short: '↺ 90°', axis: [0, 0, 1], deg: -90, mirror: false },
  half: { name: 'A half turn', short: '↻ 180°', axis: [0, 0, 1], deg: 180, mirror: false },
  flipLR: { name: 'A mirror, left to right', short: '⇋ mirror', axis: [0, 1, 0], deg: 180, mirror: true },
  flipTB: { name: 'A mirror, top to bottom', short: '⇅ mirror', axis: [1, 0, 0], deg: 180, mirror: true },
  flipDiag: { name: 'A mirror on the ↘ diagonal', short: '⤡ mirror', axis: [1, 1, 0], deg: 180, mirror: true },
  flipAnti: { name: 'A mirror on the ↗ diagonal', short: '⤢ mirror', axis: [1, -1, 0], deg: 180, mirror: true },
}

/** Where a cell lands after a move. Screen y points down, so a clockwise quarter turn sends [r, c] to [c, n-1-r]. */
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

/** The move that undoes `move` (the mirrors and the half turn undo themselves). */
export function inverse(move: Move): Move {
  return move === 'cw' ? 'ccw' : move === 'ccw' ? 'cw' : move
}

export const key = ([r, c]: Cell) => `${r},${c}`

export type Sky = { n: number; stars: Cell[]; move: Move; level: Level }

const near = (a: Cell, b: Cell) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))

/**
 * A new sky: a cluster of touching stars (sides or corners) plus, from Normal
 * up, a stray star at least two cells from the cluster. That stray is the
 * point of the pin: put it in the cluster and the stray is the one dot you
 * carry on its own, or put it between them and carry both.
 *
 * A sky whose stars look the same after the move is thrown away, so the
 * answer is never "tap where they already were".
 */
export function makeSky(level: Level, rand: () => number = Math.random): Sky {
  const { n, stars, strays, moves } = LEVELS[level]
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]
  for (;;) {
    const move = pick(moves)
    const cluster: Cell[] = [[Math.floor(rand() * n), Math.floor(rand() * n)]]
    while (cluster.length < stars - strays) {
      const [r, c] = pick(cluster)
      const next: Cell = [r + pick([-1, 0, 1]), c + pick([-1, 0, 1])]
      if (next[0] < 0 || next[1] < 0 || next[0] >= n || next[1] >= n) continue
      if (cluster.some(s => key(s) === key(next))) continue
      cluster.push(next)
    }
    const all = [...cluster]
    let tries = 0
    while (all.length < stars && tries++ < 200) {
      const s: Cell = [Math.floor(rand() * n), Math.floor(rand() * n)]
      if (cluster.every(x => near(x, s) >= 2) && all.every(x => key(x) !== key(s))) all.push(s)
    }
    if (all.length < stars) continue
    const before = new Set(all.map(key))
    if (all.every(s => before.has(key(apply(move, s, n))))) continue
    return { n, stars: all, move, level }
  }
}

/** How a round went: stars placed, taps on empty sky, and stars missed (all in the sky's own, unturned cells). */
export function judge(sky: Sky, taps: readonly Cell[]) {
  const stars = new Set(sky.stars.map(key))
  const hit = taps.filter(t => stars.has(key(t)))
  const wrong = taps.filter(t => !stars.has(key(t)))
  const tapped = new Set(taps.map(key))
  const missed = sky.stars.filter(s => !tapped.has(key(s)))
  return { hit, wrong, missed, placed: hit.length, of: sky.stars.length }
}

/** Stars for a run: 3 for every star placed, 2 for at most two missed in the run, else 1. */
export function runStars(placed: number, of: number): 1 | 2 | 3 {
  return placed === of ? 3 : of - placed <= 2 ? 2 : 1
}
