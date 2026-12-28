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
 * Four more monsters can stand in Pi's place. They all come straight at you,
 * sideways first, and never plan; only the move differs (see foeStep):
 * - gobb, a jawbreaker: one roll, and only a wall stops it.
 * - gumbo, a gummy bear: hops once, then twice, then three times, then naps.
 * - boing, a jelly frog: two leaps of exactly two squares, over any wall, and
 *   only when a leap brings it closer.
 * - floss, candyfloss: floats one square, straight through the walls.
 *
 * Cells are numbered r * n + c. `walls[cell]` is a bitmask of the cell's
 * blocked sides: 1 up, 2 right, 4 down, 8 left. The border is always walled
 * (the door is a cell, not a gap) and every inner wall is stored on both
 * cells it separates.
 *
 * Par comes from an exact breadth-first search over every pair (your cell,
 * the monster's cell, Gumbo's place in its count), at most 36 · 36 · 4
 * positions on Hard, so it is the true fewest moves, waits included.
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

/** Who is after you, in the order you meet them. */
export const KINDS = ['pi', 'gobb', 'gumbo', 'boing', 'floss'] as const
export type Kind = (typeof KINDS)[number]

/** The parts of a board that the rules look at. Without a kind, it's Pi. */
export interface Maze { n: number; walls: readonly number[]; exit: number; kind?: Kind }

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

/** Gumbo's hops, turn by turn; 0 is the nap. */
export const COUNT = [1, 2, 3, 0] as const
const hops = (kind: Kind, beat: number) => kind === 'gumbo' ? COUNT[beat] : kind === 'pi' || kind === 'boing' ? 2 : 1

/** One thing a monster does: gets somewhere, pushes into a wall, can't get any closer (still), or sleeps. */
export type Step = { k: 'go'; from: number; to: number } | { k: 'bump'; cell: number; d: number } | { k: 'still'; cell: number } | { k: 'nap'; cell: number }

/** What the monster on `foe` does next if you stand on `you` (a different cell). */
export function foeStep(m: Maze, foe: number, you: number): Step {
  const { n, walls, kind = 'pi' } = m, [dr, dc] = gap(n, foe, you), side = dc > 0 ? 1 : 3, along = dr > 0 ? 2 : 0
  if (kind === 'boing') {
    if (Math.abs(dc) > 1) return { k: 'go', from: foe, to: foe + 2 * Math.sign(dc) }
    if (Math.abs(dr) > 1) return { k: 'go', from: foe, to: foe + 2 * n * Math.sign(dr) }
    return { k: 'still', cell: foe }
  }
  if (kind === 'floss') return { k: 'go', from: foe, to: stepTo(n, foe, dc ? side : along) }
  if (kind === 'gobb') {
    const d = dc && canGo(n, walls, foe, side) ? side : dr && canGo(n, walls, foe, along) ? along : -1
    if (d < 0) return { k: 'bump', cell: foe, d: dc ? side : along }
    let to = foe
    while (to !== you && canGo(n, walls, to, d)) to = stepTo(n, to, d)
    return { k: 'go', from: foe, to }
  }
  const s = piStep(n, walls, foe, you)
  return s.bump === null ? { k: 'go', from: foe, to: s.to } : { k: 'bump', cell: foe, d: s.bump }
}

export type Outcome = 'play' | 'won' | 'caught' | 'blocked'

export interface Turn {
  you: number
  /** The monster's cell, whoever it is. */
  pi: number
  /** Where Gumbo is in its count now; always 0 for the others. */
  beat: number
  /** blocked: the step runs into a wall, and nothing happens. */
  out: Outcome
  /** The monster's cell before, and after each thing it did (just the start if it had no turn). */
  path: number[]
  /** Each step where it pushed into a wall: the cell it stood on and the side. */
  bumps: { cell: number; d: number }[]
  /** Everything it did, in order. */
  steps: Step[]
}

/** One move: yours, then the monster's. */
export function turn(m: Maze, you: number, pi: number, move: number, beat = 0): Turn {
  const { kind = 'pi' } = m, path = [pi], steps: Step[] = [], bumps: Turn['bumps'] = [], did = { path, bumps, steps }
  if (move !== WAIT) {
    if (!canGo(m.n, m.walls, you, move)) return { you, pi, beat, out: 'blocked', ...did }
    you = stepTo(m.n, you, move)
  }
  if (you === pi) return { you, pi, beat, out: 'caught', ...did }
  if (you === m.exit) return { you, pi, beat, out: 'won', ...did }
  const count = hops(kind, beat), next = kind === 'gumbo' ? (beat + 1) % COUNT.length : 0
  if (!count) steps.push({ k: 'nap', cell: pi })
  for (let k = 0; k < count; k++) {
    const s = foeStep(m, pi, you)
    steps.push(s)
    if (s.k === 'bump') bumps.push({ cell: s.cell, d: s.d })
    if (s.k === 'go') pi = s.to
    path.push(pi)
    if (pi === you) return { you, pi, beat: next, out: 'caught', ...did }
  }
  return { you, pi, beat: next, out: 'play', ...did }
}

/**
 * The fewest moves from here to the door, and one shortest list of moves, or
 * null if the monster always catches you first. Breadth-first over every
 * (your cell, its cell, its beat), trying moves in MOVES order.
 */
export function solve(m: Maze, you: number, pi: number, beat = 0): { par: number; moves: number[] } | null {
  const N = m.n * m.n, key = (y: number, p: number, b: number) => (y * N + p) * COUNT.length + b
  const prev = new Map<number, [number, number] | null>([[key(you, pi, beat), null]])
  let q: [number, number, number][] = [[you, pi, beat]]
  while (q.length) {
    const next: typeof q = []
    for (const [y, p, b] of q) {
      for (const mv of MOVES) {
        const t = turn(m, y, p, mv, b)
        if (t.out === 'blocked' || t.out === 'caught') continue
        if (t.out === 'won') {
          const moves: number[] = [mv]
          for (let e = prev.get(key(y, p, b)); e; e = prev.get(e[0])) moves.unshift(e[1])
          return { par: moves.length, moves }
        }
        const k2 = key(t.you, t.pi, t.beat)
        if (prev.has(k2)) continue
        prev.set(k2, [key(y, p, b), mv])
        next.push([t.you, t.pi, t.beat])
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
export function playOut(m: Maze, you: number, pi: number, moves: readonly number[], beat = 0): Turn[] | null {
  const out: Turn[] = []
  for (const mv of moves) {
    const t = turn(m, you, pi, mv, beat)
    if (t.out === 'blocked' || t.out === 'caught') return null
    out.push(t)
    you = t.you; pi = t.pi; beat = t.beat
  }
  return out
}

/** How many moves of a list leave Pi pushing into a wall. */
export const trapsIn = (turns: readonly Turn[]) => turns.filter(t => t.bumps.length > 0).length

/**
 * Hint 2 for the monsters that walls stop: the wall that stops it next along
 * a shortest route from here (the cell it stands on and the side it's
 * against), or null if none does. For Gobb that's where its next roll ends.
 */
export function nextTrap(m: Maze, you: number, pi: number, beat = 0): { cell: number; d: number } | null {
  const sol = solve(m, you, pi, beat)
  for (const t of (sol && playOut(m, you, pi, sol.moves, beat)) ?? []) {
    if (t.bumps.length) return t.bumps[0]
    const s = t.steps[0]
    if (m.kind === 'gobb' && s?.k === 'go') {
      const [dr, dc] = gap(m.n, s.from, s.to)
      return { cell: s.to, d: dc ? (dc > 0 ? 1 : 3) : dr > 0 ? 2 : 0 }
    }
  }
  return null
}

/**
 * Hint 2 for the two that walls don't stop: the squares of their pattern, or
 * null for the others.
 * - Boing: every square it can ever land on. A leap changes its row or its
 *   column by two, so odd stays odd and even stays even.
 * - Floss: the squares an odd number of steps away. You both move one square,
 *   so on a turn that starts on one it can't catch you, unless you wait or
 *   walk into it; and the next turn starts on one too.
 */
export function pattern(m: Maze, foe: number): number[] | null {
  const all = Array.from({ length: m.n * m.n }, (_, i) => i)
  const odd = (i: number) => { const [dr, dc] = gap(m.n, foe, i); return [Math.abs(dr) % 2, Math.abs(dc) % 2] as const }
  if (m.kind === 'boing') return all.filter(i => { const [r, c] = odd(i); return !r && !c })
  if (m.kind === 'floss') return all.filter(i => { const [r, c] = odd(i); return r !== c })
  return null
}

/** Whether heading for the door by the shortest walk, and dodging only when about to be caught, gets you out within `most` moves. */
export function runWins(m: Maze, you: number, pi: number, most = 40): boolean {
  let beat = 0
  for (let k = 0; k < most; k++) {
    let best: Turn | null = null, far = Infinity
    for (const mv of MOVES) {
      const t = turn(m, you, pi, mv, beat), d = walk(m, t.you, m.exit)
      if (t.out === 'won') return true
      if (t.out === 'play' && d < far) { best = t; far = d }
    }
    if (!best) return false
    you = best.you; pi = best.pi; beat = best.beat
  }
  return false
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

/**
 * The rules for a monster's boards. Pi's are RULES. The others need no trap,
 * because walls don't trap them all; instead, running for the door must fail
 * (see runWins). Boing and Floss go over and through walls, so theirs only
 * get in your way, and Learn has one more and Hard one fewer.
 */
export function rulesFor(kind: Kind, level: Level): (typeof RULES)[Level] {
  const r = RULES[level]
  if (kind === 'pi') return r
  const free = kind === 'boing' || kind === 'floss'
  return { ...r, detour: 2, traps: 0, walls: r.walls + (free ? { Learn: 1, Easy: 0, Hard: -1 }[level] : 0), par: level === 'Learn' ? [4, 7] : r.par }
}

export interface Board extends Maze { kind: Kind; level: Level; you: number; pi: number; par: number; solution: readonly number[] }

const same = (a: Board, b: Board) => a.kind === b.kind && a.you === b.you && a.pi === b.pi && a.exit === b.exit && a.walls.every((w, i) => w === b.walls[i])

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
 * least `traps` times, and it isn't the `avoid` board. For the other monsters,
 * running for the door must also get you caught.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board, kind: Kind = 'pi'): Board {
  const { n, walls: count, par: [lo, hi], detour, traps } = rulesFor(kind, level), ri = (k: number) => Math.floor(rng() * k)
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
    const m: Maze = { n, walls, exit, kind }
    const sol = solve(m, you, pi)
    if (!sol || sol.par < lo || sol.par > hi || sol.par < walk(m, you, exit) + detour || trapsIn(playOut(m, you, pi, sol.moves)!) < traps) continue
    if (kind !== 'pi' && runWins(m, you, pi)) continue
    const b: Board = { kind, level, n, walls, exit, you, pi, par: sol.par, solution: sol.moves }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${kind} ${level} board found`)
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on, and whose board it was (Pi's have no name on them). */
export const levelKey = (level: Level, kind: Kind = 'pi') => `chaser:${level}${kind === 'pi' ? '' : `:${kind}`}`
