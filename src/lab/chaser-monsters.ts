import { addWall, canGo, edgeCells, emptyWalls, MOVES, piStep, stepTo, WAIT, walk, type Maze } from '../lib/chaser'
import type { Rng } from '../lib/rng'

/**
 * Chaser, prototype: four new monsters with a move of their own. Your side of
 * the game is unchanged (one step or a wait, out on the door's square before
 * anyone else moves), and so is what they all share with Pi: they come
 * straight at you, sideways first, and never plan. Only the move differs:
 *
 * - pi:    two hops. Sticks stop it.
 * - gobb:  a jawbreaker. One roll, and it can't stop until a stick or the rim does.
 * - boing: a jelly frog. Two leaps of exactly two squares, over any stick, and
 *          only when a leap brings it closer, so it keeps to a quarter of the board.
 * - floss: candyfloss. Floats one square, straight through the sticks. It moves
 *          when you do, so whether it's an odd or even number of steps away
 *          only changes when you wait.
 * - gumbo: a gummy bear. Hops once, then twice, then three times, then naps.
 *
 * Nothing is random, so par is still exact: a breadth-first search over your
 * square, the monster's square and (for Gumbo) where it is in its count.
 */
export const KINDS = ['pi', 'gobb', 'boing', 'floss', 'gumbo'] as const
export type Kind = (typeof KINDS)[number]

/** Gumbo's hops, turn by turn. */
export const COUNT = [1, 2, 3, 0] as const

/** One thing the monster does: gets somewhere, runs into a stick, or has nothing to do. */
export type Step = { k: 'go'; from: number; to: number } | { k: 'bump'; cell: number; d: number } | { k: 'still'; cell: number } | { k: 'nap'; cell: number }
export type Out = 'play' | 'won' | 'caught' | 'blocked'
export interface Turn { you: number; foe: number; beat: number; out: Out; steps: Step[] }

/** What the monster does next if you stand on `you`. */
export function foeStep(m: Maze, kind: Kind, foe: number, you: number): Step {
  const { n, walls } = m, dr = Math.floor(you / n) - Math.floor(foe / n), dc = (you % n) - (foe % n)
  const side = dc > 0 ? 1 : 3, along = dr > 0 ? 2 : 0
  if (kind === 'boing') {
    if (Math.abs(dc) > 1) return { k: 'go', from: foe, to: foe + 2 * Math.sign(dc) }
    if (Math.abs(dr) > 1) return { k: 'go', from: foe, to: foe + 2 * n * Math.sign(dr) }
    return { k: 'still', cell: foe }
  }
  if (kind === 'floss') return dc || dr ? { k: 'go', from: foe, to: stepTo(n, foe, dc ? side : along) } : { k: 'still', cell: foe }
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

const times = (kind: Kind, beat: number) => kind === 'pi' || kind === 'boing' ? 2 : kind === 'gumbo' ? COUNT[beat] : 1

/** One move: yours, then the monster's. */
export function turn(m: Maze, kind: Kind, you: number, foe: number, beat: number, move: number): Turn {
  if (move !== WAIT) {
    if (!canGo(m.n, m.walls, you, move)) return { you, foe, beat, out: 'blocked', steps: [] }
    you = stepTo(m.n, you, move)
  }
  if (you === foe) return { you, foe, beat, out: 'caught', steps: [] }
  if (you === m.exit) return { you, foe, beat, out: 'won', steps: [] }
  const steps: Step[] = [], count = times(kind, beat), next = kind === 'gumbo' ? (beat + 1) % COUNT.length : 0
  if (!count) steps.push({ k: 'nap', cell: foe })
  for (let i = 0; i < count; i++) {
    const s = foeStep(m, kind, foe, you)
    steps.push(s)
    if (s.k === 'go') foe = s.to
    if (foe === you) return { you, foe, beat: next, out: 'caught', steps }
  }
  return { you, foe, beat: next, out: 'play', steps }
}

/** The fewest moves to the door and one shortest list of them, or null if there is no way out. */
export function solve(m: Maze, kind: Kind, you: number, foe: number, beat: number): number[] | null {
  const N = m.n * m.n, key = (y: number, f: number, b: number) => (y * N + f) * 4 + b
  const prev = new Map<number, [number, number] | null>([[key(you, foe, beat), null]])
  let q = [[you, foe, beat]]
  while (q.length) {
    const next: number[][] = []
    for (const [y, f, b] of q) for (const mv of MOVES) {
      const t = turn(m, kind, y, f, b, mv)
      if (t.out === 'blocked' || t.out === 'caught') continue
      if (t.out === 'won') {
        const moves: number[] = [mv]
        for (let e = prev.get(key(y, f, b)); e; e = prev.get(e[0])) moves.unshift(e[1])
        return moves
      }
      const k = key(t.you, t.foe, t.beat)
      if (prev.has(k)) continue
      prev.set(k, [key(y, f, b), mv])
      next.push([t.you, t.foe, t.beat])
    }
    q = next
  }
  return null
}

/** Whether simply heading for the door, and dodging only when about to be caught, gets you out. */
export function runWins(m: Maze, kind: Kind, you: number, foe: number, beat: number): boolean {
  for (let k = 0; k < 40; k++) {
    let best: Turn | null = null, far = Infinity
    for (const mv of MOVES) {
      const t = turn(m, kind, you, foe, beat, mv), d = walk(m, t.you, m.exit)
      if (t.out === 'won') return true
      if (t.out === 'play' && d < far) { best = t; far = d }
    }
    if (!best) return false
    ;({ you, foe, beat } = best)
  }
  return false
}

export const LEVELS = ['Learn', 'Easy', 'Hard'] as const
export type Level = (typeof LEVELS)[number]
export interface Rule { n: number; walls: number; par: readonly [number, number]; detour: number }
export interface Board extends Maze { kind: Kind; you: number; foe: number; par: number; solution: number[] }

export function tryBoard(kind: Kind, r: Rule, rng: Rng): Board | null {
  const ri = (k: number) => Math.floor(rng() * k), { n } = r, walls = emptyWalls(n), edge = edgeCells(n)
  for (let placed = 0; placed < r.walls;) { const cell = ri(n * n), d = 1 + ri(2); if (canGo(n, walls, cell, d)) { addWall(walls, n, cell, d); placed++ } }
  const exit = edge[ri(edge.length)], you = ri(n * n), foe = ri(n * n)
  if (you === foe || you === exit || foe === exit) return null
  const m = { n, walls, exit }, solution = solve(m, kind, you, foe, 0)
  if (!solution || solution.length < r.par[0] || solution.length > r.par[1] || solution.length < walk(m, you, exit) + r.detour) return null
  return { ...m, kind, you, foe, par: solution.length, solution }
}

/** Board size, inner sticks, par and the detour over the plain walk: Chaser's own levels, with fewer sticks for the two that ignore them. */
export function ruleFor(kind: Kind, level: Level): Rule {
  const few = kind === 'boing' || kind === 'floss'
  if (level === 'Learn') return { n: 4, walls: few ? 4 : 3, par: [4, 7], detour: 2 }
  if (level === 'Easy') return { n: 5, walls: 8, par: [7, 10], detour: 2 }
  return { n: 6, walls: few ? 12 : 13, par: [10, 16], detour: 2 }
}

/** A board that can be won, but not by running for the door and dodging. */
export function generate(kind: Kind, level: Level, rng: Rng = Math.random): Board {
  const r = ruleFor(kind, level)
  for (let i = 0; i < 400000; i++) { const b = tryBoard(kind, r, rng); if (b && !runWins(b, kind, b.you, b.foe, 0)) return b }
  throw new Error(`no ${kind} ${level} board found`)
}

/**
 * The pattern behind a monster, as squares to tint, or null for the ones with
 * nothing to tint. Boing: every square it can ever land on (its row and column
 * change by two, so odd stays odd). Floss: the squares an odd number of steps
 * from it; stand on one on your turn and it can't catch you unless you wait or walk into it.
 */
export function pattern(kind: Kind, n: number, foe: number): number[] | null {
  const r = Math.floor(foe / n), c = foe % n, all = Array.from({ length: n * n }, (_, i) => i)
  if (kind === 'boing') return all.filter(i => (Math.floor(i / n) - r) % 2 === 0 && ((i % n) - c) % 2 === 0)
  if (kind === 'floss') return all.filter(i => Math.abs(Math.floor(i / n) - r + (i % n) - c) % 2 === 1)
  return null
}
