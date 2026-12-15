import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Wrap: slide whole rows and columns of an n × n board. A tile pushed off one
 * edge comes back in on the other, so a slide is a loop of n tiles. Put every
 * tile home: tile t belongs in cell t (cells numbered r * n + c).
 *
 * The idea to discover is parity. Any arrangement can be sorted by swapping
 * pairs, and for a given arrangement the number of swaps is always even or
 * always odd. A loop of n tiles is n − 1 swaps, so on an odd board every slide
 * is an even number of swaps and the parity never changes: a board that needs
 * an odd number of swaps can never be solved. On an even board a slide is an
 * odd number of swaps, so either kind can be fixed.
 *
 * A move is one line shifted by one cell. Par is the fewest such moves, found
 * by an exact breadth-first search run from both ends at once. Solvable boards
 * come from scrambling the solved board; impossible ones are a solvable board
 * with two tiles swapped, which makes the swap count odd. Both are checked.
 */

export type Axis = 'row' | 'col'
/** One line shifted by one cell: k = 1 is right (row) or down (column). */
export interface Move { axis: Axis; index: number; k: 1 | -1 }

const mod = (a: number, m: number) => ((a % m) + m) % m

export const solvedBoard = (n: number) => Array.from({ length: n * n }, (_, i) => i)
export const isSolved = (board: readonly number[]) => board.every((t, i) => t === i)

/** Shift one line by k cells (any whole k; it wraps round). */
export function shift(board: readonly number[], n: number, axis: Axis, index: number, k: number): number[] {
  const b = board.slice()
  for (let i = 0; i < n; i++) {
    if (axis === 'row') b[index * n + mod(i + k, n)] = board[index * n + i]
    else b[mod(i + k, n) * n + index] = board[i * n + index]
  }
  return b
}
export const apply = (board: readonly number[], n: number, m: Move) => shift(board, n, m.axis, m.index, m.k)

/** How many moves a shift of k cells is: on a 3-wide line two to the right is one to the left. */
export const shiftCost = (n: number, k: number) => Math.min(mod(k, n), n - mod(k, n)) % n

/** Every move on an n × n board: each line, both ways. */
export function allMoves(n: number): Move[] {
  const out: Move[] = []
  for (const axis of ['row', 'col'] as const) for (let index = 0; index < n; index++) for (const k of [1, -1] as const) out.push({ axis, index, k })
  return out
}
export const inverse = (m: Move): Move => ({ ...m, k: -m.k as 1 | -1 })

/**
 * The loops of the arrangement, as lists of cells, for tiles not already home.
 * Follow a tile to its home cell, then the tile there to its home, and so on
 * until back at the start. A loop of k tiles takes k − 1 swaps to sort.
 */
export function loops(board: readonly number[]): number[][] {
  const seen = board.map(() => false), out: number[][] = []
  board.forEach((t, i) => {
    if (t === i || seen[i]) return
    const loop: number[] = []
    for (let j = i; !seen[j]; j = board[j]) { seen[j] = true; loop.push(j) }
    out.push(loop)
  })
  return out
}

/** The fewest swaps that sort the board: the sum of (loop length − 1). */
export const swapsNeeded = (board: readonly number[]) => loops(board).reduce((s, l) => s + l.length - 1, 0)

/** Swaps in one slide: a loop of n tiles. */
export const swapsPerSlide = (n: number) => n - 1

/** Whether slides can ever sort the board: always on an even board, and on an odd one only when the swap count is even. */
export const solvable = (board: readonly number[], n: number) => n % 2 === 0 || swapsNeeded(board) % 2 === 0

const keyOf = (b: readonly number[]) => String.fromCharCode(...b)

/**
 * The fewest moves that sort the board, and one way to do it, by a
 * breadth-first search run from the board and from the solved board at once
 * until the two meet. Null if the board can't be solved, or needs more than
 * `maxDepth` moves.
 */
export function solve(board: readonly number[], n: number, maxDepth = Infinity): { par: number; moves: Move[] } | null {
  if (isSolved(board)) return { par: 0, moves: [] }
  if (!solvable(board, n)) return null
  const ms = allMoves(n), inv = ms.map(m => ms.findIndex(x => x.axis === m.axis && x.index === m.index && x.k === -m.k))
  // For each side: key -> [key it came from, move index taken from there, depth].
  type Seen = Map<string, [string, number, number]>
  const sides: { seen: Seen; frontier: number[][]; depth: number }[] = [
    { seen: new Map([[keyOf(board), ['', -1, 0]]]), frontier: [board.slice()], depth: 0 },
    { seen: new Map([[keyOf(solvedBoard(n)), ['', -1, 0]]]), frontier: [solvedBoard(n)], depth: 0 },
  ]
  while (sides[0].depth + sides[1].depth < maxDepth && sides[0].frontier.length && sides[1].frontier.length) {
    // Grow the smaller side by one whole layer, and keep the shortest meeting found in it.
    const s = sides[0].frontier.length <= sides[1].frontier.length ? 0 : 1, me = sides[s], other = sides[1 - s]
    const next: number[][] = []
    let best: { key: string; total: number } | null = null
    for (const b of me.frontier) {
      const bk = keyOf(b)
      for (let mi = 0; mi < ms.length; mi++) {
        const nb = apply(b, n, ms[mi]), k = keyOf(nb)
        if (me.seen.has(k)) continue
        me.seen.set(k, [bk, mi, me.depth + 1])
        const hit = other.seen.get(k)
        if (hit) { const total = me.depth + 1 + hit[2]; if (!best || total < best.total) best = { key: k, total } }
        next.push(nb)
      }
    }
    me.frontier = next; me.depth++
    if (best) {
      // Walk back to the board on side 0, then forward to solved along side 1's moves, undone.
      const path: Move[] = []
      for (let k = best.key, e = sides[0].seen.get(k)!; e[1] >= 0; k = e[0], e = sides[0].seen.get(k)!) path.unshift(ms[e[1]])
      for (let k = best.key, e = sides[1].seen.get(k)!; e[1] >= 0; k = e[0], e = sides[1].seen.get(k)!) path.push(ms[inv[e[1]]])
      return { par: path.length, moves: path }
    }
  }
  return null
}

export const LEVELS = ['Learn', 'Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Board size, par range and the share of boards that can't be done, per level.
 * Learn and Medium never deal an impossible board: Learn so a first game is a
 * plain win, Medium because no 4 × 4 board is impossible (that's its lesson).
 */
export const RULES: Record<Level, { n: number; par: readonly [number, number]; impossible: number }> = {
  Learn: { n: 3, par: [2, 4], impossible: 0 },
  Easy: { n: 3, par: [5, 7], impossible: 0.25 },
  Medium: { n: 4, par: [5, 7], impossible: 0 },
  Hard: { n: 5, par: [6, 8], impossible: 0.25 },
}

/**
 * A board to play. `par` is null on an impossible board. `solution` is a
 * shortest way to sort it (for an impossible board, the way to sort the board
 * it was made from, before its two tiles were swapped).
 */
export interface Board { level: Level; n: number; tiles: readonly number[]; par: number | null; solution: readonly Move[]; swapped: readonly [number, number] | null }

const same = (a: Board, b: Board) => a.tiles.every((t, i) => t === b.tiles[i])

/**
 * A random board for the level. A random walk of single moves from the solved
 * board is kept only if its exact par is in the level's range. An impossible
 * board then swaps two tiles, which changes the swap count by one and makes it
 * odd. A board equal to `avoid` is never dealt twice in a row.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, par: [lo, hi], impossible } = RULES[level], ms = allMoves(n), ri = (k: number) => Math.floor(rng() * k)
  const cant = rng() < impossible
  for (let tries = 0; tries < 2000; tries++) {
    let b = solvedBoard(n), last = -1
    const walk = lo + ri(hi - lo + 4)
    for (let s = 0; s < walk; s++) {
      const mi = ri(ms.length), m = ms[mi]
      if (last >= 0 && ms[last].axis === m.axis && ms[last].index === m.index && ms[last].k === -m.k) { s--; continue }
      b = apply(b, n, m); last = mi
    }
    const sol = solve(b, n, hi)
    if (!sol || sol.par < lo) continue
    let board: Board = { level, n, tiles: b, par: sol.par, solution: sol.moves, swapped: null }
    if (cant) {
      const i = ri(n * n), j = (i + 1 + ri(n * n - 1)) % (n * n), t = b.slice();
      [t[i], t[j]] = [t[j], t[i]]
      board = { ...board, tiles: t, par: null, swapped: [i, j] }
    }
    if (avoid && same(board, avoid)) continue
    return board
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/**
 * Pi's next move for a hint: the first move of a shortest way from here (when
 * one is found within a few moves of par), or else the move that takes back
 * the player's last one, since the board can always be walked back to its
 * start and solved from there. Null on a board that can't be solved.
 */
export function hintMove(board: Board, cur: readonly number[], history: readonly Move[]): Move | null {
  if (!solvable(cur, board.n) || isSolved(cur)) return null
  const near = solve(cur, board.n, RULES[board.level].par[1])
  if (near) return near.moves[0]
  return history.length ? inverse(history[history.length - 1]) : board.solution[0] ?? null
}

/** Exact moves left from here, if that's within the level's par range (for the wrong-claim message); null when further. */
export const movesLeft = (board: Board, cur: readonly number[]) => solve(cur, board.n, RULES[board.level].par[1])?.par ?? null

const LEVEL_XP: Record<Level, number> = { Learn: 0, Easy: 20, Medium: 40, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `wrap:${level}`
