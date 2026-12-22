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
 *
 * Pieces (robots-1 in docs/hooks/robots.md) change a slide but keep it
 * deterministic, so the same search still gives exact par:
 * - bumper: a diagonal in a cell. A robot that slides in turns 90° and keeps
 *   going: '/' turns up↔right and down↔left, '\' turns up↔left and down↔right.
 * - door: a one-way flap on one side of a cell. Robots pass out of `cell`
 *   towards `dir`; the other way it's a wall.
 * - portal: two linked cells. A robot that slides into one comes out of the
 *   other, still moving the same way. If a robot sits on the twin, the
 *   portal can't send you, so you stop on it.
 * - pad: a sticky cell. A robot that slides onto it stops there.
 * A robot that starts a move on a piece just leaves it, and a slide that would
 * go round forever isn't a move (the robot stays put, as if blocked).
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

/** The four pieces, in the order the piece trail unlocks them. */
export const PIECES = ['bumper', 'door', 'portal', 'pad'] as const
export type PieceKind = (typeof PIECES)[number]
export type Piece =
  | { kind: 'bumper'; cell: number; slant: '/' | '\\' }
  | { kind: 'door'; cell: number; dir: number }
  | { kind: 'portal'; a: number; b: number }
  | { kind: 'pad'; cell: number }
const NONE: readonly Piece[] = []

/** The opposite of each direction, and where each bumper slant turns each direction. */
const OPP = [2, 3, 0, 1]
export const TURN: Record<'/' | '\\', readonly number[]> = { '/': [1, 0, 3, 2], '\\': [3, 2, 1, 0] }

/**
 * One cell of a slide, for animating it: what happened on arriving there and
 * which piece did it, and the door (if any) the robot went through, or was
 * shut out by, when it tried to leave.
 */
export interface Step { cell: number; event?: 'bump' | 'warp-in' | 'warp-out' | 'pad'; piece?: number; door?: number; shut?: boolean }

/** The piece standing on a cell (doors sit on edges, so never), or -1. */
const pieceOn = (pieces: readonly Piece[], cell: number) =>
  pieces.findIndex(p => (p.kind === 'portal' ? p.a === cell || p.b === cell : p.kind !== 'door' && p.cell === cell))

/**
 * Robot i's whole slide in direction d, one cell at a time: where it stops,
 * the direction it ends up moving in, and the cells it passes. With no
 * pieces the path is a straight line.
 */
export function trace(n: number, walls: readonly number[], pos: readonly number[], i: number, d: number, pieces: readonly Piece[] = NONE): { to: number; dir: number; path: Step[] } {
  let cell = pos[i], dir = d
  const path: Step[] = [{ cell }]
  const seen = new Set<number>()
  const busy = (c: number) => pos.some((p, j) => j !== i && p === c)
  for (;;) {
    if (seen.has(cell * 4 + dir)) return { to: pos[i], dir: d, path: [{ cell: pos[i] }] }
    seen.add(cell * 4 + dir)
    const D = DIRS[dir], here = path[path.length - 1]
    if (walls[cell] & D.bit) return { to: cell, dir, path }
    const next = cell + D.dr * n + D.dc
    const shut = pieces.findIndex(p => p.kind === 'door' && p.cell === next && p.dir === OPP[dir])
    if (shut >= 0) { here.door = shut; here.shut = true; return { to: cell, dir, path } }
    if (busy(next)) return { to: cell, dir, path }
    const door = pieces.findIndex(p => p.kind === 'door' && p.cell === cell && p.dir === dir)
    if (door >= 0) here.door = door
    cell = next
    const step: Step = { cell }
    path.push(step)
    const k = pieceOn(pieces, cell)
    if (k < 0) continue
    const p = pieces[k]
    if (p.kind === 'pad') { step.event = 'pad'; step.piece = k; return { to: cell, dir, path } }
    if (p.kind === 'bumper') { step.event = 'bump'; step.piece = k; dir = TURN[p.slant][dir]; continue }
    // Otherwise it's a portal (doors sit on edges, never on a cell).
    const { a, b } = p as Extract<Piece, { kind: 'portal' }>, twin = a === cell ? b : a
    if (busy(twin)) return { to: cell, dir, path }
    step.event = 'warp-in'; step.piece = k
    cell = twin
    path.push({ cell, event: 'warp-out', piece: k })
  }
}

/** Where robot i stops when it slides in direction d. Its own cell if it can't move. */
export function slide(n: number, walls: readonly number[], pos: readonly number[], i: number, d: number, pieces: readonly Piece[] = NONE): number {
  if (pieces.length) return trace(n, walls, pos, i, d, pieces).to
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
export const stops = (n: number, walls: readonly number[], pos: readonly number[], i: number, pieces: readonly Piece[] = NONE) =>
  [0, 1, 2, 3].map(d => ({ dir: d, to: slide(n, walls, pos, i, d, pieces) })).filter(s => s.to !== pos[i])

/** The robots after one move. */
export function apply(n: number, walls: readonly number[], pos: readonly number[], m: Move, pieces: readonly Piece[] = NONE): number[] {
  const np = pos.slice()
  np[m.robot] = slide(n, walls, pos, m.robot, m.dir, pieces)
  return np
}

/**
 * The fewest moves that leave Zip on the target, and one way to do it, by
 * breadth-first search over every robot position. With `heroOnly` only Zip may
 * move. Null if no way exists within `maxDepth` moves.
 */
export function solve(n: number, walls: readonly number[], start: readonly number[], target: number, heroOnly = false, maxDepth = 20, pieces: readonly Piece[] = NONE): { par: number; moves: Move[] } | null {
  if (start[0] === target) return { par: 0, moves: [] }
  const nn = n * n, key = (p: readonly number[]) => p.reduce((k, x) => k * nn + x, 0)
  const from = new Map<number, [number, number, number] | null>([[key(start), null]])
  let frontier: readonly number[][] = [start.slice()]
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: number[][] = []
    for (const pos of frontier) {
      const pk = key(pos)
      for (let i = 0; i < (heroOnly ? 1 : pos.length); i++) for (let d = 0; d < 4; d++) {
        const to = slide(n, walls, pos, i, d, pieces)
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

/**
 * The "where to look" hint: the end of a shortest way home, worked backwards.
 * `launch` is the cell Zip's last slide starts from. When Zip is already on
 * it, `helper` is the cell another robot has to reach first, and when nothing
 * is missing but that slide, `last`. Null when Zip is home or no way exists.
 */
export function lookAt(n: number, walls: readonly number[], pos: readonly number[], target: number, pieces: readonly Piece[] = NONE): { kind: 'launch' | 'helper' | 'last'; cell: number } | null {
  const moves = solve(n, walls, pos, target, false, 20, pieces)?.moves
  if (!moves?.length) return null
  const before = moves.slice(0, -1).reduce<readonly number[]>((p, m) => apply(n, walls, p, m, pieces), pos)
  if (moves.length === 1) return { kind: 'last', cell: pos[0] }
  if (before[0] !== pos[0]) return { kind: 'launch', cell: before[0] }
  // Zip's set-up ends where it stands now, so something else must move first: the last helper to do so is the one Zip is waiting for.
  return { kind: 'helper', cell: before[moves.filter(m => m.robot !== 0).at(-1)!.robot] }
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

/** A debut board's piece and its place in that piece's three boards (0, 1 or 2). */
export interface Debut { kind: PieceKind; stage: number }

export interface Board { level: Level; n: number; walls: readonly number[]; robots: readonly number[]; target: number; par: number; solution: readonly Move[]; pieces: readonly Piece[]; debut?: Debut }

const same = (a: Board, b: Board) => a.target === b.target && a.robots.every((r, i) => r === b.robots[i]) && a.walls.every((w, i) => w === b.walls[i]) && JSON.stringify(a.pieces) === JSON.stringify(b.pieces)

/**
 * `count` pieces of one kind (one pair of portals) on cells the robots and the star don't use
 * (a pad may hold the star). Doors go on open inner edges, one per cell.
 */
function place(kind: PieceKind, count: number, n: number, walls: readonly number[], taken: readonly number[], target: number, rng: Rng): Piece[] {
  // Boards are at least 4 × 4 with at most four robots and stars, so a free cell and a free edge always exist.
  const ri = (k: number) => Math.floor(rng() * k), used = new Set(taken), out: Piece[] = []
  const free = () => { for (;;) { const c = ri(n * n); if (!used.has(c) && (c !== target || kind === 'pad')) { used.add(c); return c } } }
  for (let p = 0; p < (kind === 'portal' ? 1 : count); p++) {
    if (kind === 'door') {
      for (;;) {
        const cell = ri(n * n), dir = ri(4), D = DIRS[dir], next = cell + D.dr * n + D.dc
        if (walls[cell] & D.bit || out.some(q => q.kind === 'door' && (q.cell === cell || q.cell === next))) continue
        out.push({ kind, cell, dir }); break
      }
    } else if (kind === 'bumper') out.push({ kind, cell: free(), slant: rng() < 0.5 ? '/' : '\\' })
    else if (kind === 'pad') out.push({ kind, cell: free() })
    else out.push({ kind, a: free(), b: free() })
  }
  return out
}

/** Whether every piece changes at least one slide some robot could make from the start, so none is decoration. */
const allUsed = (n: number, walls: readonly number[], robots: readonly number[], pieces: readonly Piece[]) =>
  pieces.every((_, k) => robots.some((_, i) => [0, 1, 2, 3].some(d => trace(n, walls, robots, i, d, pieces).path.some(st => st.piece === k || st.door === k))))

/**
 * Each piece's three debut boards, getting a little harder: 4 × 4 with Zip
 * alone and one piece (par 1), 4 × 4 with Zip alone and two (par 2–3), then
 * 5 × 5 with Zip, Bop and two (par 3–4). A portal is always one linked pair.
 */
export const DEBUT: readonly { n: number; robots: number; count: number; par: readonly [number, number] }[] = [
  { n: 4, robots: 1, count: 1, par: [1, 1] },
  { n: 4, robots: 1, count: 2, par: [2, 3] },
  { n: 5, robots: 2, count: 2, par: [3, 4] },
]

/**
 * A debut board for a piece: only that piece and the border, no inner walls.
 * Kept only if par is in range, every piece is touched by some first slide,
 * and the piece is needed (with the pieces taken off, Zip can't do it in par).
 */
export function debut(kind: PieceKind, stage: number, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, robots: count, count: k, par: [lo, hi] } = DEBUT[stage], ri = (x: number) => Math.floor(rng() * x)
  const walls = emptyWalls(n)
  for (let tries = 0; tries < 50000; tries++) {
    const cells: number[] = []
    while (cells.length < count) { const c = ri(n * n); if (!cells.includes(c)) cells.push(c) }
    const target = ri(n * n)
    if (cells.includes(target)) continue
    const pieces = place(kind, k, n, walls, cells, target, rng)
    const sol = solve(n, walls, cells, target, false, hi, pieces)
    if (!sol || sol.par < lo || solve(n, walls, cells, target, false, sol.par) || !allUsed(n, walls, cells, pieces)) continue
    const b: Board = { level: 'Easy', n, walls, robots: cells, target, par: sol.par, solution: sol.moves, pieces, debut: { kind, stage } }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${kind} debut board ${stage}`)
}

/** How many of a level's boards carry pieces once some are unlocked: two in three (proposed). Easy never does. */
export const PIECE_SHARE = 2 / 3

/**
 * A random board for the level: L-shaped wall corners inside, one short wall
 * jutting in from each side, the robots and the star on distinct cells. It's
 * kept only if par is in the level's range and Zip alone can't do it in par
 * moves, and it isn't the `avoid` board.
 *
 * On Medium and Hard, once pieces are `unlocked`, most boards also carry one
 * kind of them (two of a kind, or one pair of portals), and such a board is
 * kept only if the pieces matter: without them, par can't be met.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board, unlocked: readonly PieceKind[] = []): Board {
  const { n, robots: count, pieces: corners, par: [lo, hi] } = RULES[level], ri = (k: number) => Math.floor(rng() * k)
  const kind = level !== 'Easy' && unlocked.length && rng() < PIECE_SHARE ? unlocked[ri(unlocked.length)] : null
  for (let tries = 0; tries < 50000; tries++) {
    const walls = emptyWalls(n)
    for (let p = 0; p < corners; p++) {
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
    const pieces = kind ? place(kind, 2, n, walls, cells, target, rng) : []
    const sol = solve(n, walls, cells, target, false, hi, pieces)
    if (!sol || sol.par < lo) continue
    if (solve(n, walls, cells, target, true, sol.par, pieces)) continue
    if (kind && solve(n, walls, cells, target, false, sol.par)) continue
    const b: Board = { level, n, walls, robots: cells, target, par: sol.par, solution: sol.moves, pieces }
    if (avoid && same(b, avoid)) continue
    return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** Where the piece trail keeps how many of a piece's debut boards are solved (0 to 3), in the saved bests. */
export const pieceKey = (k: PieceKind) => `robots:piece:${k}`
const doneOf = (best: Readonly<Record<string, number>>, k: PieceKind) => Math.min(best[pieceKey(k)] ?? 0, DEBUT.length)
/** Debut boards solved for each piece. */
export const pieceProgress = (best: Readonly<Record<string, number>>) => Object.fromEntries(PIECES.map(k => [k, doneOf(best, k)])) as Record<PieceKind, number>
/** The trail opens a piece once the one before it is done (all its debut boards); the first is always open. */
export const pieceOpen = (best: Readonly<Record<string, number>>, k: PieceKind) => { const i = PIECES.indexOf(k); return i === 0 || doneOf(best, PIECES[i - 1]) >= DEBUT.length }
/** The pieces that turn up in Medium and Hard boards: those whose debut boards are all solved. */
export const unlockedPieces = (best: Readonly<Record<string, number>>) => PIECES.filter(k => doneOf(best, k) >= DEBUT.length)
/** Which debut board to open for a piece: the next unsolved one, or the first again once all are done. */
export const nextStage = (best: Readonly<Record<string, number>>, k: PieceKind) => { const d = doneOf(best, k); return d >= DEBUT.length ? 0 : d }

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `robots:${level}`
