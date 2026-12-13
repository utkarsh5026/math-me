import { pick, type Rng } from './rng'

/**
 * Slide: the classic sliding tiles puzzle.
 *
 * The board is a flat array read row by row. Each cell holds a tile's value
 * (1 … n²−1) or 0 for the gap. It is solved when the values run 1, 2, 3 … in
 * order with the gap last (bottom-right).
 *
 * In "maths" mode each tile shows a small sum instead of its value, so the
 * player has to work the value out before they know where the tile belongs.
 * The rules and the board are exactly the same in both modes.
 */

export type TileSet = 'numbers' | 'maths'
export type Dir = 'left' | 'right' | 'up' | 'down'
export const SIZES = [3, 4, 5] as const
export type Size = (typeof SIZES)[number]

export const solvedBoard = (n: number): number[] => [...Array.from({ length: n * n - 1 }, (_, i) => i + 1), 0]

export const isSolved = (b: readonly number[]) => b[b.length - 1] === 0 && b.every((v, i) => i === b.length - 1 || v === i + 1)

/** Cells next to `pos` (up, down, left, right), staying on the board. */
function neighbours(pos: number, n: number): number[] {
  const r = Math.floor(pos / n), c = pos % n, out: number[] = []
  if (r > 0) out.push(pos - n)
  if (r < n - 1) out.push(pos + n)
  if (c > 0) out.push(pos - 1)
  if (c < n - 1) out.push(pos + 1)
  return out
}

/**
 * A random, always-solvable board.
 *
 * Exactly half of all arrangements of the tiles can never be solved (swapping
 * any two tiles flips a parity that legal moves keep fixed). Rather than
 * shuffling freely and checking that parity, we start from the solved board
 * and make many random legal moves. Every move can be undone, so the result
 * can always be slid back. Never stepping straight back keeps the walk from
 * wasting moves, and the gap is returned to the bottom-right at the end, like
 * a fresh puzzle.
 */
export function shuffle(rng: Rng, n: number, steps = n * n * 40): number[] {
  for (;;) {
    const b = solvedBoard(n)
    let gap = b.length - 1, prev = -1
    const swap = (p: number) => { b[gap] = b[p]; b[p] = 0; prev = gap; gap = p }
    for (let k = 0; k < steps; k++) swap(pick(rng, neighbours(gap, n).filter(p => p !== prev)))
    // walk the gap home: right along its row, then down its column
    while (gap % n < n - 1) swap(gap + 1)
    while (gap < b.length - n) swap(gap + n)
    if (!isSolved(b)) return b
  }
}

/**
 * Slide toward the gap. Tapping a tile next to the gap moves just that tile;
 * tapping one further along the gap's row or column moves the whole line.
 * Returns the new board and how many tiles moved, or null if `pos` is not in
 * line with the gap.
 */
export function slide(b: readonly number[], n: number, pos: number): { board: number[]; moved: number } | null {
  const gap = b.indexOf(0)
  if (pos === gap || pos < 0 || pos >= b.length) return null
  const sameRow = Math.floor(pos / n) === Math.floor(gap / n)
  const sameCol = pos % n === gap % n
  if (!sameRow && !sameCol) return null
  const step = sameRow ? Math.sign(pos - gap) : Math.sign(pos - gap) * n
  const board = b.slice()
  let moved = 0
  for (let p = gap; p !== pos; p += step) { board[p] = board[p + step]; board[p + step] = 0; moved++ }
  return { board, moved }
}

/**
 * The tile that an arrow key or swipe moves: the one beside the gap on the
 * opposite side, so "left" pulls the tile to the right of the gap leftwards.
 */
export function tileFor(b: readonly number[], n: number, dir: Dir): number | null {
  const gap = b.indexOf(0), r = Math.floor(gap / n), c = gap % n
  if (dir === 'left') return c < n - 1 ? gap + 1 : null
  if (dir === 'right') return c > 0 ? gap - 1 : null
  if (dir === 'up') return r < n - 1 ? gap + n : null
  return r > 0 ? gap - n : null
}

/**
 * Sums for maths mode, a few per value so puzzles don't look the same every
 * time. Kept short enough to fit a 5×5 tile on a phone. Unit tests check that
 * each one really equals its value.
 */
export const SUMS: Record<number, string[]> = {
  1: ['7−6', '9÷9', '1²', '√1'],
  2: ['√4', '10÷5', '11−9'],
  3: ['12÷4', '√9', '15−12'],
  4: ['2²', '√16', '20÷5'],
  5: ['15÷3', '√25', '13−8'],
  6: ['2×3', '√36', '24÷4'],
  7: ['√49', '14÷2', '15−8'],
  8: ['2³', '2×4', '32÷4'],
  9: ['3²', '√81', '27÷3'],
  10: ['40÷4', '2×5', '17−7'],
  11: ['√121', '19−8', '55÷5'],
  12: ['3×4', '36÷3', '√144'],
  13: ['6+7', '20−7', '39÷3'],
  14: ['2×7', '9+5', '42÷3'],
  15: ['45÷3', '3×5', '23−8'],
  16: ['4²', '2×8', '√256'],
  17: ['9+8', '25−8', '51÷3'],
  18: ['3×6', '36÷2', '11+7'],
  19: ['25−6', '11+8', '38÷2'],
  20: ['4×5', '60÷3', '27−7'],
  21: ['3×7', '42÷2', '30−9'],
  22: ['2×11', '44÷2', '13+9'],
  23: ['30−7', '15+8', '46÷2'],
  24: ['4!', '3×8', '72÷3'],
}

/** One sum per tile for a new puzzle (index = value). */
export const pickSums = (rng: Rng, n: number): string[] =>
  ['', ...Array.from({ length: n * n - 1 }, (_, i) => pick(rng, SUMS[i + 1]))]

/** XP for a solve: bigger boards and maths tiles are worth more, plus a bonus for a new best. */
export const xpForSolve = (n: number, set: TileSet, newBest: boolean) =>
  40 + ({ 3: 0, 4: 40, 5: 100 } as Record<number, number>)[n] + (set === 'maths' ? 30 : 0) + (newBest ? 20 : 0)

export const bestKey = (n: number, set: TileSet) => `slide:${n}:${set}`
