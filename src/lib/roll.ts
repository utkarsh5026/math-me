import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Roll: tip a die across a grid, edge over edge, until it rests on the goal
 * square with the goal number on top and the goal number facing the far edge.
 *
 * A die's orientation is a 3×3 rotation matrix R with entries −1, 0 or 1: the
 * face whose outward normal is n in the die's own frame points along R·n on
 * the board. Axes: x east (right), y south (towards the player), z up. The
 * faces are the usual die, opposite sides adding to 7: 1 on top (+z), 6 below,
 * 2 south (+y), 5 north (−y), 3 east (+x), 4 west (−x). The "far edge" is
 * north, the top of the screen. There are 24 orientations, so a board of
 * n×n squares has 24·n² states and a breadth-first search finds par exactly.
 *
 * Half of all goals can't be reached, for a reason the player can see:
 * - each roll moves the die to a square of the other chessboard colour, and
 * - each roll is a quarter turn, which swaps the die's four long diagonals in
 *   a 4-cycle: an odd permutation of them.
 * So after k rolls the square's colour has changed k times and the diagonals'
 * permutation has sign (−1)^k. The two always agree; when a goal needs an even
 * number of rolls by one count and an odd number by the other, no route exists,
 * whatever the walls. All integer arithmetic, no floating point.
 */

export type Mat = readonly (readonly number[])[]
export type Dir = 'N' | 'E' | 'S' | 'W'
export interface Pos { x: number; y: number; R: Mat }
export interface Board { level: Level; n: number; walls: readonly number[]; start: Pos; goal: Pos; par: number | null }

export const DIRS: readonly Dir[] = ['N', 'E', 'S', 'W']
export const STEP: Record<Dir, readonly [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
/** Directions on the board as vectors: up, and each side face's outward direction. */
export const UP = [0, 0, 1] as const
export const SIDE: Record<Dir, readonly number[]> = { N: [0, -1, 0], E: [1, 0, 0], S: [0, 1, 0], W: [-1, 0, 0] }
/** Each face's outward normal in the die's own frame. */
export const NORMAL: Record<number, readonly number[]> = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [0, 1, 0], 5: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0] }
/** Pip positions on a 3×3 grid (0 top left … 8 bottom right), for drawing a face. */
export const PIPS: Record<number, readonly number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }

export const ID: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
/** The board rotation for one roll: rolling east turns the top face to the east, and so on. */
export const TURN: Record<Dir, Mat> = {
  E: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
  W: [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  S: [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  N: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
}

export const mul = (A: Mat, B: Mat): Mat => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]))
/** The inverse of a rotation is its transpose. */
export const transpose = (A: Mat): Mat => [0, 1, 2].map(i => [0, 1, 2].map(j => A[j][i]))
const apply = (A: Mat, v: readonly number[]) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])
const matKey = (R: Mat) => R.flat().join(',')
export const sameOrientation = (A: Mat, B: Mat) => matKey(A) === matKey(B)

/** All 24 orientations, found by rolling from upright until nothing new appears. */
export const ORIENTATIONS: readonly Mat[] = (() => {
  const out: Mat[] = [ID], seen = new Set([matKey(ID)])
  for (let i = 0; i < out.length; i++) for (const d of DIRS) {
    const m = mul(TURN[d], out[i])
    if (!seen.has(matKey(m))) { seen.add(matKey(m)); out.push(m) }
  }
  return out
})()

/** The number on the face pointing along board direction `v` (UP, or a SIDE). */
export function faceAt(R: Mat, v: readonly number[]): number {
  for (const f of [1, 2, 3, 4, 5, 6]) if (apply(R, NORMAL[f]).every((c, i) => c === v[i])) return f
  throw new Error('not an axis direction')
}
export const top = (R: Mat) => faceAt(R, UP)
/** The face towards the far edge (the top of the screen). */
export const far = (R: Mat) => faceAt(R, SIDE.N)

const DIAGONALS = [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]
/**
 * 0 when rotation M permutes the die's four long diagonals evenly, 1 when oddly.
 * Each diagonal is a line, so d and −d are the same one.
 */
export function turnParity(M: Mat): 0 | 1 {
  const p = DIAGONALS.map(d => {
    let w = apply(M, d)
    if (w[2] < 0) w = w.map(c => -c)
    return DIAGONALS.findIndex(e => e.every((c, i) => c === w[i]))
  })
  let inversions = 0
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (p[i] > p[j]) inversions++
  return (inversions % 2) as 0 | 1
}

/** Rolls needed to cover the distance have the parity of the Manhattan distance; turns needed have turnParity's. */
export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
/** Whether the colour count and the turn count agree, which every reachable goal needs. */
export const parityAllows = (start: Pos, goal: Pos) => distance(start, goal) % 2 === turnParity(mul(goal.R, transpose(start.R)))

export const isFree = (b: Pick<Board, 'n' | 'walls'>, x: number, y: number) => x >= 0 && y >= 0 && x < b.n && y < b.n && !b.walls.includes(y * b.n + x)

/** The die after rolling one square in direction `d`, or null when a wall or the edge is in the way. */
export function roll(b: Pick<Board, 'n' | 'walls'>, s: Pos, d: Dir): Pos | null {
  const x = s.x + STEP[d][0], y = s.y + STEP[d][1]
  return isFree(b, x, y) ? { x, y, R: mul(TURN[d], s.R) } : null
}

export const atGoal = (s: Pos, goal: Pos) => s.x === goal.x && s.y === goal.y && sameOrientation(s.R, goal.R)

/** The three things the goal asks for, each true once the die matches it. */
export const checks = (s: Pos, goal: Pos) => ({ square: s.x === goal.x && s.y === goal.y, top: top(s.R) === top(goal.R), far: far(s.R) === far(goal.R) })

const stateKey = (s: Pos) => `${s.x},${s.y},${matKey(s.R)}`

/** A shortest list of rolls from `from` to the goal, or null when no route exists. Exact BFS over (square, orientation). */
export function solve(b: Pick<Board, 'n' | 'walls' | 'goal'>, from: Pos): Dir[] | null {
  const prev = new Map<string, [string, Dir] | null>([[stateKey(from), null]])
  const queue = [from]
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q]
    if (atGoal(s, b.goal)) {
      const path: Dir[] = []
      for (let k = stateKey(s), p = prev.get(k); p; k = p[0], p = prev.get(k)) path.unshift(p[1])
      return path
    }
    for (const d of DIRS) {
      const t = roll(b, s, d)
      if (t && !prev.has(stateKey(t))) { prev.set(stateKey(t), [stateKey(s), d]); queue.push(t) }
    }
  }
  return null
}

/**
 * The "where to look" hint: every free square next to the goal, with the
 * number that must be on top there for the last roll to land the die right.
 * It's the goal rolled backwards, so it holds on every board, and says
 * nothing about whether this one can be done.
 */
export function approaches(b: Pick<Board, 'n' | 'walls' | 'goal'>): { x: number; y: number; dir: Dir; top: number }[] {
  return DIRS.flatMap(dir => {
    const x = b.goal.x - STEP[dir][0], y = b.goal.y - STEP[dir][1]
    return isFree(b, x, y) ? [{ x, y, dir, top: top(mul(transpose(TURN[dir]), b.goal.R)) }] : []
  })
}

/** Whether every free square can be reached from every other, so walls never cut the board in two. */
export function connected(n: number, walls: readonly number[]): boolean {
  const free = [...Array(n * n).keys()].filter(i => !walls.includes(i))
  const seen = new Set([free[0]]), stack = [free[0]]
  while (stack.length) {
    const i = stack.pop()!, x = i % n, y = Math.floor(i / n)
    for (const d of DIRS) {
      const X = x + STEP[d][0], Y = y + STEP[d][1], j = Y * n + X
      if (isFree({ n, walls }, X, Y) && !seen.has(j)) { seen.add(j); stack.push(j) }
    }
  }
  return seen.size === free.length
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * How boards are dealt. `par` is the range for a solvable board's best route;
 * `impossible` the share of boards that can't be done. Learn always starts
 * upright (1 on top, 5 facing away) and is never impossible, so the moves can
 * be learnt first. Hard adds walls, which never cut the board in two.
 */
export const RULES: Record<Level, { n: number; walls: number; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 4, walls: 0, par: [3, 4], impossible: 0 },
  Easy: { n: 4, walls: 0, par: [5, 8], impossible: 0.25 },
  Hard: { n: 5, walls: 3, par: [9, Infinity], impossible: 0.25 },
}

const sameBoard = (a: Board, b: Board) =>
  a.start.x === b.start.x && a.start.y === b.start.y && a.goal.x === b.goal.x && a.goal.y === b.goal.y &&
  sameOrientation(a.start.R, b.start.R) && sameOrientation(a.goal.R, b.goal.R) && a.walls.join() === b.walls.join()

/**
 * A fresh board for a level. With the level's chance it is impossible (the
 * parities disagree, and the goal is at least two squares away so it isn't
 * given away by being next door); otherwise it is solvable with par in range,
 * checked by the exact solver. `avoid` (the board just played) is never dealt
 * twice in a row.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const r = RULES[level], n = r.n
  const wantImpossible = rng() < r.impossible
  const below = (k: number) => Math.floor(rng() * k)
  for (let tries = 0; tries < 20000; tries++) {
    const walls: number[] = []
    while (walls.length < r.walls) { const i = below(n * n); if (!walls.includes(i)) walls.push(i) }
    walls.sort((a, b) => a - b)
    if (r.walls && !connected(n, walls)) continue
    const free = [...Array(n * n).keys()].filter(i => !walls.includes(i))
    const a = free[below(free.length)], g = free[below(free.length)]
    if (a === g) continue
    const start: Pos = { x: a % n, y: Math.floor(a / n), R: level === 'Learn' ? ID : ORIENTATIONS[below(24)] }
    const goal: Pos = { x: g % n, y: Math.floor(g / n), R: ORIENTATIONS[below(24)] }
    const board: Board = { level, n, walls, start, goal, par: null }
    if (avoid && sameBoard(board, avoid)) continue
    if (wantImpossible) {
      if (!parityAllows(start, goal) && distance(start, goal) >= 2) return board
      continue
    }
    if (!parityAllows(start, goal)) continue
    const path = solve(board, start)
    if (path && path.length >= r.par[0] && path.length <= r.par[1]) return { ...board, par: path.length }
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
/** XP for clearing a board: harder levels are worth more, plus a bonus for 3 stars. */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag and best-stars key for a level. */
export const levelKey = (level: Level) => `roll:${level}`

/** Plain words for a roll, used by the hint. */
export const DIR_WORD: Record<Dir, string> = { N: 'up', E: 'right', S: 'down', W: 'left' }
