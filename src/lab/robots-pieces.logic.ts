import { DIRS, emptyWalls } from '../lib/robots'
import { seeded, type Rng } from '../lib/rng'

/**
 * Throwaway logic for the robots-pieces prototype (robots-1 in docs/hooks/robots.md).
 * Once a direction is picked, the real version goes into src/lib/robots.ts with
 * tests against a step-by-step model, and this file is deleted.
 *
 * Pieces:
 * - bumper: a diagonal in a cell. A robot that slides in turns 90° and keeps
 *   going. '/' turns up↔right and down↔left; '\' turns up↔left and down↔right.
 * - door: a flap on one side of a cell. Robots pass through it only the way
 *   its arrow points (out of `cell` towards `dir`); the other way it's a wall.
 * - portal: two linked cells. A robot that slides into one comes out of the
 *   other, still moving the same way. If a robot is sitting on the twin, the
 *   portal can't send you, so you stop on it.
 * - pad: a sticky cell. A robot that slides onto it stops there.
 * A robot that starts a move standing on a piece just leaves it. A slide that
 * would go round forever isn't a move (the robot stays put).
 */

export type Kind = 'bumper' | 'door' | 'portal' | 'pad'
export type Piece =
  | { kind: 'bumper'; cell: number; slant: '/' | '\\' }
  | { kind: 'door'; cell: number; dir: number }
  | { kind: 'portal'; a: number; b: number }
  | { kind: 'pad'; cell: number }

export interface PBoard { n: number; walls: number[]; pieces: Piece[]; robots: number[]; target: number; par: number }

/** One stretch of a slide, for animating it: the cells it crosses and what happened at the end. */
export interface Step { cell: number; event?: 'bump' | 'door' | 'warp-in' | 'warp-out' | 'pad'; piece?: number }

/** The opposite of each direction. */
const OPP = [2, 3, 0, 1]
const TURN: Record<'/' | '\\', number[]> = { '/': [1, 0, 3, 2], '\\': [3, 2, 1, 0] }

/** Where robot i ends up sliding in direction d, and the cells it passes, one at a time. */
export function trace(b: Pick<PBoard, 'n' | 'walls' | 'pieces'>, pos: readonly number[], i: number, d: number): { to: number; path: Step[] } {
  const { n, walls, pieces } = b
  let cell = pos[i], dir = d
  const path: Step[] = [{ cell }]
  const seen = new Set<number>()
  const busy = (c: number) => pos.some((p, j) => j !== i && p === c)
  for (;;) {
    const key = cell * 4 + dir
    if (seen.has(key)) return { to: pos[i], path: [{ cell: pos[i] }] }
    seen.add(key)
    const D = DIRS[dir]
    if (walls[cell] & D.bit) return { to: cell, path }
    const next = cell + D.dr * n + D.dc
    // A door on this edge that only lets robots through the other way.
    const shut = pieces.findIndex(p => p.kind === 'door' && p.cell === next && p.dir === OPP[dir])
    if (shut >= 0) { path[path.length - 1].event = 'door'; path[path.length - 1].piece = shut; return { to: cell, path } }
    if (busy(next)) return { to: cell, path }
    const open = pieces.findIndex(p => p.kind === 'door' && p.cell === cell && p.dir === dir)
    cell = next
    const step: Step = { cell }
    if (open >= 0) { path[path.length - 1].event = 'door'; path[path.length - 1].piece = open }
    path.push(step)
    const k = pieces.findIndex(p => (p.kind === 'portal' ? p.a === cell || p.b === cell : p.cell === cell) && p.kind !== 'door')
    if (k < 0) continue
    const p = pieces[k]
    if (p.kind === 'pad') { step.event = 'pad'; step.piece = k; return { to: cell, path } }
    if (p.kind === 'bumper') { step.event = 'bump'; step.piece = k; dir = TURN[p.slant][dir]; continue }
    if (p.kind === 'portal') {
      const twin = p.a === cell ? p.b : p.a
      if (busy(twin)) return { to: cell, path }
      step.event = 'warp-in'; step.piece = k
      cell = twin
      path.push({ cell, event: 'warp-out', piece: k })
    }
  }
}

export const slideTo = (b: Pick<PBoard, 'n' | 'walls' | 'pieces'>, pos: readonly number[], i: number, d: number) => trace(b, pos, i, d).to

export const moves = (b: Pick<PBoard, 'n' | 'walls' | 'pieces'>, pos: readonly number[], i: number) =>
  [0, 1, 2, 3].map(d => ({ dir: d, to: slideTo(b, pos, i, d) })).filter(s => s.to !== pos[i])

/** Fewest moves to get Zip (robot 0) onto the star, by breadth-first search over every robot position. */
export function solve(b: Pick<PBoard, 'n' | 'walls' | 'pieces'>, start: readonly number[], target: number, maxDepth = 12): { par: number; first: { robot: number; dir: number } } | null {
  if (start[0] === target) return null
  const nn = b.n * b.n, key = (p: readonly number[]) => p.reduce((k, x) => k * nn + x, 0)
  const from = new Map<number, [number, number, number] | null>([[key(start), null]])
  let frontier: number[][] = [start.slice()]
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: number[][] = []
    for (const pos of frontier) {
      const pk = key(pos)
      for (let i = 0; i < pos.length; i++) for (let d = 0; d < 4; d++) {
        const to = slideTo(b, pos, i, d)
        if (to === pos[i]) continue
        const np = pos.slice(); np[i] = to
        const k = key(np)
        if (from.has(k)) continue
        from.set(k, [pk, i, d])
        if (i === 0 && to === target) {
          let s = from.get(k)!, first = { robot: s[1], dir: s[2] }
          for (let t = from.get(s[0]); t; s = t, t = from.get(s[0])) first = { robot: t[1], dir: t[2] }
          return { par: depth, first }
        }
        next.push(np)
      }
    }
    frontier = next
  }
  return null
}

/** The debut boards for a piece: tiny boards with only that piece, getting a little harder. */
export const DEBUT: { n: number; robots: number; count: number; par: [number, number] }[] = [
  { n: 4, robots: 1, count: 1, par: [1, 1] },
  { n: 4, robots: 1, count: 2, par: [2, 3] },
  { n: 5, robots: 2, count: 2, par: [3, 4] },
]

/**
 * A debut board for a piece. Kept only if par is in range and the piece is
 * needed: with the pieces taken away, Zip can't reach the star as fast.
 */
export function debutBoard(kind: Kind, stage: number, rng: Rng): PBoard {
  const { n, robots, count, par: [lo, hi] } = DEBUT[stage], ri = (k: number) => Math.floor(rng() * k)
  for (let tries = 0; tries < 20000; tries++) {
    const walls = emptyWalls(n), pieces: Piece[] = [], used = new Set<number>()
    const free = () => { for (;;) { const c = ri(n * n); if (!used.has(c)) { used.add(c); return c } } }
    for (let p = 0; p < (kind === 'portal' ? 1 : count); p++) {
      if (kind === 'bumper') pieces.push({ kind, cell: free(), slant: rng() < 0.5 ? '/' : '\\' })
      else if (kind === 'pad') pieces.push({ kind, cell: free() })
      else if (kind === 'portal') pieces.push({ kind, a: free(), b: free() })
      else {
        const cell = ri(n * n), dir = ri(4), D = DIRS[dir], r = Math.floor(cell / n) + D.dr, c = (cell % n) + D.dc
        if (r < 0 || c < 0 || r >= n || c >= n || pieces.some(q => q.kind === 'door' && (q.cell === cell || q.cell === r * n + c))) { p--; continue }
        pieces.push({ kind, cell, dir })
      }
    }
    const cells: number[] = []
    while (cells.length < robots) { const c = ri(n * n); if (!used.has(c) && !cells.includes(c)) cells.push(c) }
    // The star may sit on a sticky pad (that's how a pad first shows its use), never on another piece.
    const target = ri(n * n)
    if (cells.includes(target) || (used.has(target) && kind !== 'pad')) continue
    const sol = solve({ n, walls, pieces }, cells, target, hi)
    if (!sol || sol.par < lo) continue
    const bare = solve({ n, walls, pieces: [] }, cells, target, sol.par)
    if (bare) continue
    // Every piece on the board should be touched by some first move, so none is decoration.
    if (!pieces.every((_, k) => [0, 1, 2, 3].some(d => trace({ n, walls, pieces }, cells, 0, d).path.some(s => s.piece === k)) || cells.length > 1)) continue
    return { n, walls, pieces, robots: cells, target, par: sol.par }
  }
  /* v8 ignore next */
  throw new Error(`no ${kind} debut board ${stage}`)
}

/** The three debut boards for each piece, fixed by a seed so the prototype shows the same ones each time. */
export const debutSet = (kind: Kind, seed = 7) => [0, 1, 2].map(s => debutBoard(kind, s, seeded(seed * 31 + s + kind.length * 101)))
