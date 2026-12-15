import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Robots: slide Zip (robot 0) onto the star.
 *
 * A robot moves in a straight line and keeps going until a wall, the edge of the
 * board or another robot stops it. It can't stop in open space. So when nothing
 * would stop Zip on the star, the move to discover is parking another robot
 * next to the star first, as a wall to stop against.
 *
 * Cells are numbered r * n + c. `walls[cell]` is a bitmask of the cell's blocked
 * sides: 1 up, 2 right, 4 down, 8 left. The border is always walled, and every
 * wall is stored on both cells it separates.
 *
 * Par comes from an exact breadth-first search over every position of every
 * robot (at most 36 · 35 · 34 positions on Hard), so it is the true fewest
 * moves. Every board dealt can be solved, and on every board Zip can't match
 * par alone: the shortest way always moves another robot. Robots has no
 * "impossible" boards yet: there's no visible rule that proves a star can't be
 * reached, so a claim like that would rest only on the solver's word.
 */

export const DIRS = [
  { bit: 1, dr: -1, dc: 0, opp: 4 },
  { bit: 2, dr: 0, dc: 1, opp: 8 },
  { bit: 4, dr: 1, dc: 0, opp: 1 },
  { bit: 8, dr: 0, dc: -1, opp: 2 },
] as const

export interface Move { robot: number; dir: number }

/** An n × n board with only the border walled. */
export function emptyWalls(n: number): number[] {
  const w = new Array<number>(n * n).fill(0)
  for (let i = 0; i < n; i++) { w[i] |= 1; w[(n - 1) * n + i] |= 4; w[i * n] |= 8; w[i * n + n - 1] |= 2 }
  return w
}

/** Wall off one side of a cell, and the matching side of its neighbour. */
export function addWall(w: number[], n: number, cell: number, d: number) {
  const D = DIRS[d], r = Math.floor(cell / n) + D.dr, c = (cell % n) + D.dc
  w[cell] |= D.bit
  if (r >= 0 && r < n && c >= 0 && c < n) w[r * n + c] |= D.opp
}

/** Where robot i stops when it slides in direction d. Its own cell if it can't move. */
export function slide(n: number, walls: readonly number[], pos: readonly number[], i: number, d: number): number {
  const D = DIRS[d]
  let cell = pos[i]
  for (;;) {
    if (walls[cell] & D.bit) return cell
    const next = cell + D.dr * n + D.dc
    if (pos.includes(next)) return cell
    cell = next
  }
}

/** An inner wall, named by the cell on its left (side 'r') or above it (side 'd'). */
export interface WallSeg { cell: number; side: 'r' | 'd' }

/** Every inner wall once each (the border left out), for drawing. */
export function innerWalls(n: number, walls: readonly number[]): WallSeg[] {
  const out: WallSeg[] = []
  for (let c = 0; c < n * n; c++) {
    if (c % n < n - 1 && walls[c] & 2) out.push({ cell: c, side: 'r' })
    if (c < n * (n - 1) && walls[c] & 4) out.push({ cell: c, side: 'd' })
  }
  return out
}

/**
 * The inner wall on side d of a cell, named as in `innerWalls`. Null when that
 * side is open or is the border, so the board can make the wall a robot hit react.
 */
export function wallAt(n: number, walls: readonly number[], cell: number, d: number): WallSeg | null {
  const D = DIRS[d], r = Math.floor(cell / n) + D.dr, c = (cell % n) + D.dc
  if (!(walls[cell] & D.bit) || r < 0 || r >= n || c < 0 || c >= n) return null
  return d === 1 || d === 2 ? { cell, side: d === 1 ? 'r' : 'd' } : { cell: r * n + c, side: d === 3 ? 'r' : 'd' }
}

/** Every move robot i can make: the direction and the cell it would stop on. */
export const stops = (n: number, walls: readonly number[], pos: readonly number[], i: number) =>
  [0, 1, 2, 3].map(d => ({ dir: d, to: slide(n, walls, pos, i, d) })).filter(s => s.to !== pos[i])

/** The robots after one move. */
export function apply(n: number, walls: readonly number[], pos: readonly number[], m: Move): number[] {
  const np = pos.slice()
  np[m.robot] = slide(n, walls, pos, m.robot, m.dir)
  return np
}

/**
 * The fewest moves that leave Zip on the target, and one way to do it, by
 * breadth-first search over every robot position. With `heroOnly` only Zip may
 * move. Null if no way exists within `maxDepth` moves.
 */
export function solve(n: number, walls: readonly number[], start: readonly number[], target: number, heroOnly = false, maxDepth = 20): { par: number; moves: Move[] } | null {
  if (start[0] === target) return { par: 0, moves: [] }
  const nn = n * n, key = (p: readonly number[]) => p.reduce((k, x) => k * nn + x, 0)
  const from = new Map<number, [number, number, number] | null>([[key(start), null]])
  let frontier: readonly number[][] = [start.slice()]
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: number[][] = []
    for (const pos of frontier) {
      const pk = key(pos)
      for (let i = 0; i < (heroOnly ? 1 : pos.length); i++) for (let d = 0; d < 4; d++) {
        const to = slide(n, walls, pos, i, d)
        if (to === pos[i]) continue
        const np = pos.slice(); np[i] = to
        const k = key(np)
        if (from.has(k)) continue
        from.set(k, [pk, i, d])
        if (i === 0 && to === target) {
          const moves: Move[] = []
          for (let s = from.get(k); s; s = from.get(s[0])) moves.unshift({ robot: s[1], dir: s[2] })
          return { par: depth, moves }
        }
        next.push(np)
      }
    }
    frontier = next
  }
  return null
}

/**
 * The cells next to the target where a robot would stop Zip on it: the
 * neighbours across the target's open sides. (A walled side already stops Zip.)
 */
export function blockers(n: number, walls: readonly number[], target: number): number[] {
  const r = Math.floor(target / n), c = target % n
  return DIRS.filter(D => !(walls[target] & D.bit)).map(D => (r + D.dr) * n + c + D.dc)
}

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Board size, robots (Zip included), inner wall corners and the par range per
 * level. Easy's two robots on a 5 × 5 board teach the helper move; Hard is
 * three robots on 6 × 6 with par 4 to 6.
 */
export const RULES: Record<Level, { n: number; robots: number; pieces: number; par: readonly [number, number] }> = {
  Easy: { n: 5, robots: 2, pieces: 2, par: [2, 3] },
  Medium: { n: 6, robots: 2, pieces: 3, par: [3, 4] },
  Hard: { n: 6, robots: 3, pieces: 4, par: [4, 6] },
}

export interface Board { level: Level; n: number; walls: readonly number[]; robots: readonly number[]; target: number; par: number; solution: readonly Move[] }

const same = (a: Board, b: Board) => a.target === b.target && a.robots.every((r, i) => r === b.robots[i]) && a.walls.every((w, i) => w === b.walls[i])

/**
 * A random board for the level: L-shaped wall corners inside, one short wall
 * jutting in from each side, the robots and the star on distinct cells. It's
 * kept only if par is in the level's range and Zip alone can't do it in par
 * moves, and it isn't the `avoid` board.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, robots: count, pieces, par: [lo, hi] } = RULES[level], ri = (k: number) => Math.floor(rng() * k)
  for (let tries = 0; tries < 50000; tries++) {
    const walls = emptyWalls(n)
    for (let p = 0; p < pieces; p++) {
      const cell = (1 + ri(n - 2)) * n + 1 + ri(n - 2), a = ri(4)
      addWall(walls, n, cell, a); addWall(walls, n, cell, (a + 1) % 4)
    }
    for (let s = 0; s < 4; s++) {
      const k = 1 + ri(n - 3)
      const [cell, d] = ([[k, 1], [k * n + n - 1, 2], [(n - 1) * n + k, 1], [k * n, 2]] as const)[s]
      addWall(walls, n, cell, d)
    }
    const cells: number[] = []
    while (cells.length < count + 1) { const c = ri(n * n); if (!cells.includes(c)) cells.push(c) }
    const target = cells.pop()!
    const sol = solve(n, walls, cells, target, false, hi)
    if (!sol || sol.par < lo) continue
    const alone = solve(n, walls, cells, target, true, sol.par)
    if (alone) continue
    const b: Board = { level, n, walls, robots: cells, target, par: sol.par, solution: sol.moves }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `robots:${level}`
