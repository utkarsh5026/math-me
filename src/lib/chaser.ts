import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Chaser: reach the door before Pi catches you.
 *
 * You take one step (up, right, down or left) or wait. Then Pi takes two
 * steps, and each of Pi's steps follows the same greedy rule:
 * 1. if you're in another column, step sideways towards you;
 * 2. otherwise, or if a wall is in the way, step up or down towards you;
 * 3. if that's blocked too (or you're in the same row), stand still.
 * You escape the moment you step onto the door's cell, before Pi moves.
 * You're caught if you step onto Pi or Pi lands on you, even halfway through
 * its two steps.
 *
 * Pi is twice as fast, so you can't outrun it in the open. The idea to find
 * is that Pi never goes round: lure it to the far side of a wall, where its
 * greedy step pushes into the wall and it stands still while you walk away.
 *
 * Cells are numbered r * n + c. `walls[cell]` is a bitmask of the cell's
 * blocked sides: 1 up, 2 right, 4 down, 8 left. The border is always walled
 * (the door is a cell, not a gap) and every inner wall is stored on both
 * cells it separates.
 *
 * Par comes from an exact breadth-first search over every pair (your cell,
 * Pi's cell), at most 36 · 36 positions on Hard, so it is the true fewest
 * moves, waits included.
 */

export const DIRS = [
  { dr: -1, dc: 0, bit: 1 },
  { dr: 0, dc: 1, bit: 2 },
  { dr: 1, dc: 0, bit: 4 },
  { dr: 0, dc: -1, bit: 8 },
] as const
/** The move that stands still. Moves 0 to 3 are DIRS. */
export const WAIT = 4
export const MOVES = [0, 1, 2, 3, WAIT] as const

/** The parts of a board that the rules look at. */
export interface Maze { n: number; walls: readonly number[]; exit: number }

/** A board with only its border walled. */
export function emptyWalls(n: number): number[] {
  const w = new Array<number>(n * n).fill(0)
  for (let k = 0; k < n; k++) { w[k] |= 1; w[(n - 1) * n + k] |= 4; w[k * n] |= 8; w[k * n + n - 1] |= 2 }
  return w
}

/** Wall off side d of `cell` (and the matching side of its neighbour). */
export function addWall(w: number[], n: number, cell: number, d: number) {
  const D = DIRS[d], r = Math.floor(cell / n) + D.dr, c = (cell % n) + D.dc
  w[cell] |= D.bit
  if (r >= 0 && r < n && c >= 0 && c < n) w[r * n + c] |= DIRS[(d + 2) % 4].bit
}

/** Whether a step from `cell` towards side d is open. */
export const canGo = (_n: number, walls: readonly number[], cell: number, d: number) => !(walls[cell] & DIRS[d].bit)
/** The cell next to `cell` on side d (only meaningful when canGo). */
export const stepTo = (n: number, cell: number, d: number) => cell + DIRS[d].dr * n + DIRS[d].dc

/** The row and column gaps from a to b. */
const gap = (n: number, a: number, b: number) => [Math.floor(b / n) - Math.floor(a / n), (b % n) - (a % n)] as const

/**
 * One of Pi's greedy steps towards `you`. When Pi can't move at all, `bump`
 * is the side it pushed against (the sideways one if it tried both);
 * otherwise null, even if a wall turned it from sideways to up or down.
 */
export function piStep(n: number, walls: readonly number[], pi: number, you: number): { to: number; bump: number | null } {
  const [dr, dc] = gap(n, pi, you)
  let bump: number | null = null
  if (dc) {
    const d = dc > 0 ? 1 : 3
    if (canGo(n, walls, pi, d)) return { to: stepTo(n, pi, d), bump: null }
    bump = d
  }
  if (dr) {
    const d = dr > 0 ? 2 : 0
    if (canGo(n, walls, pi, d)) return { to: stepTo(n, pi, d), bump: null }
    bump ??= d
  }
  return { to: pi, bump }
}

export type Outcome = 'play' | 'won' | 'caught' | 'blocked'

export interface Turn {
  you: number
  pi: number
  /** blocked: the step runs into a wall, and nothing happens. */
  out: Outcome
  /** Pi's cell before, after its first step and after its second (just the start if Pi didn't move). */
  path: number[]
  /** Each step where Pi pushed into a wall: the cell it stood on and the side. */
  bumps: { cell: number; d: number }[]
}

/** One move: yours, then Pi's two steps. */
export function turn(m: Maze, you: number, pi: number, move: number): Turn {
  const path = [pi]
  if (move !== WAIT) {
    if (!canGo(m.n, m.walls, you, move)) return { you, pi, out: 'blocked', path, bumps: [] }
    you = stepTo(m.n, you, move)
  }
  if (you === pi) return { you, pi, out: 'caught', path, bumps: [] }
  if (you === m.exit) return { you, pi, out: 'won', path, bumps: [] }
  const bumps: Turn['bumps'] = []
  for (let k = 0; k < 2; k++) {
    const s = piStep(m.n, m.walls, pi, you)
    if (s.bump !== null) bumps.push({ cell: pi, d: s.bump })
    pi = s.to
    path.push(pi)
    if (pi === you) return { you, pi, out: 'caught', path, bumps }
  }
  return { you, pi, out: 'play', path, bumps }
}

/**
 * The fewest moves from (you, pi) to the door, and one shortest list of
 * moves, or null if Pi always catches you first. Breadth-first over every
 * (your cell, Pi's cell) pair, trying moves in MOVES order.
 */
export function solve(m: Maze, you: number, pi: number): { par: number; moves: number[] } | null {
  const N = m.n * m.n, key = (y: number, p: number) => y * N + p
  const prev = new Map<number, [number, number] | null>([[key(you, pi), null]])
  let q: [number, number][] = [[you, pi]]
  while (q.length) {
    const next: [number, number][] = []
    for (const [y, p] of q) {
      for (const mv of MOVES) {
        const t = turn(m, y, p, mv)
        if (t.out === 'blocked' || t.out === 'caught') continue
        if (t.out === 'won') {
          const moves: number[] = [mv]
          for (let k = key(y, p), e = prev.get(k); e; k = e[0], e = prev.get(k)) moves.unshift(e[1])
          return { par: moves.length, moves }
        }
        const k2 = key(t.you, t.pi)
        if (prev.has(k2)) continue
        prev.set(k2, [key(y, p), mv])
        next.push([t.you, t.pi])
      }
    }
    q = next
  }
  return null
}

/** The fewest steps from `from` to `to` with Pi ignored, or -1 if walls cut them apart. */
export function walk(m: Maze, from: number, to: number): number {
  const dist = new Map([[from, 0]]), q = [from]
  for (let i = 0; i < q.length; i++) {
    const c = q[i]
    if (c === to) return dist.get(c)!
    for (let d = 0; d < 4; d++) if (canGo(m.n, m.walls, c, d)) {
      const x = stepTo(m.n, c, d)
      if (!dist.has(x)) { dist.set(x, dist.get(c)! + 1); q.push(x) }
    }
  }
  return -1
}

/** Every move of a list played out from (you, pi), or null if one of them is blocked or caught. */
export function playOut(m: Maze, you: number, pi: number, moves: readonly number[]): Turn[] | null {
  const out: Turn[] = []
  for (const mv of moves) {
    const t = turn(m, you, pi, mv)
    if (t.out === 'blocked' || t.out === 'caught') return null
    out.push(t)
    you = t.you; pi = t.pi
  }
  return out
}

/** How many moves of a list leave Pi pushing into a wall. */
export const trapsIn = (turns: readonly Turn[]) => turns.filter(t => t.bumps.length > 0).length

/**
 * Hint 2: the wall Pi gets stuck on next along a shortest route from here
 * (the cell Pi stands on and the side it pushes), or null if none is left.
 */
export function nextTrap(m: Maze, you: number, pi: number): { cell: number; d: number } | null {
  const sol = solve(m, you, pi)
  const turns = sol && playOut(m, you, pi, sol.moves)
  return turns?.find(t => t.bumps.length)?.bumps[0] ?? null
}

/** The side of the door's cell that opens onto the edge: top or bottom row first, then left or right. */
export function doorSide(n: number, exit: number): number {
  const r = Math.floor(exit / n), c = exit % n
  return r === 0 ? 0 : r === n - 1 ? 2 : c === 0 ? 3 : 1
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Per level: board size, inner wall pieces, the par range, how many moves
 * longer than the plain walk to the door par must be (so walking straight
 * there gets you caught), and how many moves of the shortest route must leave
 * Pi pushing into a wall.
 */
export const RULES: Record<Level, { n: number; walls: number; par: readonly [number, number]; detour: number; traps: number }> = {
  Learn: { n: 4, walls: 3, par: [4, 6], detour: 2, traps: 1 },
  Easy: { n: 5, walls: 8, par: [7, 10], detour: 3, traps: 1 },
  Hard: { n: 6, walls: 13, par: [10, 16], detour: 3, traps: 2 },
}

export interface Board extends Maze { level: Level; you: number; pi: number; par: number; solution: readonly number[] }

const same = (a: Board, b: Board) => a.you === b.you && a.pi === b.pi && a.exit === b.exit && a.walls.every((w, i) => w === b.walls[i])

/** The cells on the edge of an n × n board. */
export const edgeCells = (n: number) => Array.from({ length: n * n }, (_, i) => i).filter(i => {
  const r = Math.floor(i / n), c = i % n
  return r === 0 || c === 0 || r === n - 1 || c === n - 1
})

/**
 * A random board for the level: inner wall pieces dropped on open sides, the
 * door on an edge cell, you and Pi on two other cells. It's kept only if it
 * can be won, par is in the level's range, par is at least `detour` moves
 * more than the plain walk to the door, the shortest route found traps Pi at
 * least `traps` times, and it isn't the `avoid` board.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, walls: count, par: [lo, hi], detour, traps } = RULES[level], ri = (k: number) => Math.floor(rng() * k)
  const edge = edgeCells(n)
  for (let tries = 0; tries < 200000; tries++) {
    const walls = emptyWalls(n)
    for (let placed = 0; placed < count;) {
      const cell = ri(n * n), d = 1 + ri(2)
      if (!canGo(n, walls, cell, d)) continue
      addWall(walls, n, cell, d); placed++
    }
    const exit = edge[ri(edge.length)], you = ri(n * n), pi = ri(n * n)
    if (you === pi || you === exit || pi === exit) continue
    const m: Maze = { n, walls, exit }
    const sol = solve(m, you, pi)
    if (!sol || sol.par < lo || sol.par > hi) continue
    if (sol.par < walk(m, you, exit) + detour) continue
    if (trapsIn(playOut(m, you, pi, sol.moves)!) < traps) continue
    const b: Board = { level, n, walls, exit, you, pi, par: sol.par, solution: sol.moves }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `chaser:${level}`
