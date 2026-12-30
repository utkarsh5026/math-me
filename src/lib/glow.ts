import type { Rng } from './rng'
import { boardXp, starsFor } from './puzzle'

/** Stars use the shared rule in src/lib/puzzle.ts. */
export { starsFor }

/**
 * Glow: a light-toggling grid puzzle.
 *
 * The board is a flat array read row by row: 1 is a lit cell, 0 a dark one.
 * Pressing a cell flips it and the cells directly above, below, left and
 * right of it. The puzzle is solved when every cell is dark.
 *
 * Why it is maths: flipping twice is the same as not flipping, so each cell
 * only cares whether the number of presses touching it is odd or even. That
 * is arithmetic mod 2 (0 + 0 = 0, 0 + 1 = 1, 1 + 1 = 0). Two facts follow:
 *
 * 1. The order of presses never matters, because addition doesn't care
 *    about order.
 * 2. Pressing a cell twice cancels out, so a best solution presses each cell
 *    at most once.
 *
 * So a solution is just a set of cells, and finding one means solving n²
 * equations (one per cell: "the presses that touch me add up to my light")
 * in n² unknowns over the numbers mod 2. `solve` does that exactly with
 * Gaussian elimination on bitmasks, then picks the smallest set, which is
 * the board's par.
 */

export const SIZES = [3, 4, 5] as const
export type Size = (typeof SIZES)[number]

export const darkBoard = (n: number): number[] => Array(n * n).fill(0)

export const isDark = (b: readonly number[]) => b.every(v => v === 0)

export const litCount = (b: readonly number[]) => b.reduce((s, v) => s + v, 0)

/** The cells a press at `pos` flips: itself and its up/down/left/right neighbours. */
export function reach(pos: number, n: number): number[] {
  const r = Math.floor(pos / n), c = pos % n, out = [pos]
  if (r > 0) out.push(pos - n)
  if (r < n - 1) out.push(pos + n)
  if (c > 0) out.push(pos - 1)
  if (c < n - 1) out.push(pos + 1)
  return out
}

/** Press a cell. Returns a new board, or null if `pos` is off the board. */
export function press(b: readonly number[], n: number, pos: number): number[] | null {
  if (!Number.isInteger(pos) || pos < 0 || pos >= n * n || b.length !== n * n) return null
  const out = b.slice()
  for (const p of reach(pos, n)) out[p] ^= 1
  return out
}

/**
 * A random puzzle that is always solvable and never already dark.
 *
 * On 4×4 and 5×5 boards many patterns of lights can never be cleared (the
 * equations have no solution). Rather than generating lights and checking,
 * we start dark and press a random set of cells, each with even odds. Since
 * presses undo themselves, pressing that same set again clears the board, so
 * a solution always exists.
 */
export function scramble(rng: Rng, n: number): number[] {
  for (;;) {
    let b = darkBoard(n)
    for (let pos = 0; pos < n * n; pos++) if (rng() < 0.5) b = press(b, n, pos)!
    if (!isDark(b)) return b
  }
}

/**
 * The fewest presses that turn the board dark, as a sorted list of cells, or
 * null if no set of presses can. Exact: everything is whole numbers mod 2.
 *
 * Each equation is a bitmask: bit j is set if pressing cell j flips this
 * cell, and bit n² holds the cell's light (the right-hand side). Elimination
 * leaves some unknowns "free": any choice for them gives a solution. A 5×5
 * board has 2 free unknowns and a 4×4 has 4, so trying every choice
 * (at most 16) and keeping the smallest is cheap.
 */
export function solve(b: readonly number[], n: number): number[] | null {
  const N = n * n
  if (b.length !== N) return null
  const rhs = 1 << N
  const rows = Array.from({ length: N }, (_, i) => {
    let m = b[i] ? rhs : 0
    for (const p of reach(i, n)) m |= 1 << p // the press grid is symmetric: j reaches i iff i reaches j
    return m
  })
  const pivots: number[] = [] // pivots[k] = column of row k's leading 1
  let r = 0
  for (let col = 0; col < N && r < N; col++) {
    const at = rows.findIndex((m, i) => i >= r && (m >> col) & 1)
    if (at < 0) continue
    ;[rows[r], rows[at]] = [rows[at], rows[r]]
    for (let i = 0; i < N; i++) if (i !== r && (rows[i] >> col) & 1) rows[i] ^= rows[r]
    pivots.push(col); r++
  }
  // A row reading 0 = 1 means the lights can't all go out.
  for (let i = r; i < N; i++) if (rows[i] & rhs) return null
  const free = Array.from({ length: N }, (_, c) => c).filter(c => !pivots.includes(c))
  let best: number[] | null = null
  for (let choice = 0; choice < 1 << free.length; choice++) {
    const x = Array(N).fill(0)
    free.forEach((c, k) => { x[c] = (choice >> k) & 1 })
    pivots.forEach((col, k) => {
      let v = (rows[k] & rhs) ? 1 : 0
      for (const c of free) if ((rows[k] >> c) & 1) v ^= x[c]
      x[col] = v
    })
    const cells = x.flatMap((v, i) => (v ? [i] : []))
    if (!best || cells.length < best.length) best = cells
  }
  return best
}

/** Par: the fewest presses that clear the board (null if it can't be cleared). */
export const par = (b: readonly number[], n: number): number | null => solve(b, n)?.length ?? null

/** Each size's bonus on top of the kit's XP for a board (30, plus 20 for 3 stars). */
const SIZE_XP: Record<number, number> = { 3: 20, 4: 60, 5: 120 }
/** XP for a finished board, cleared or correctly called unclearable: the shared rule in src/lib/puzzle.ts. */
export const xpForBoard = (n: number, stars: number) => boardXp(SIZE_XP[n] ?? 0, stars)

export const bestKey = (n: number) => `glow:${n}`

/**
 * Going round in circles: how many presses ago the board last looked exactly
 * like `board`, or null if it is new. `history` holds every board of this
 * attempt, oldest first, starting with the board you were dealt.
 *
 * When this is a number k, the last k presses changed nothing: every bulb was
 * flipped an even number of times by them. That is the mod 2 rule showing
 * itself, and the page says so instead of letting the player keep looping.
 */
export function loopBack(history: readonly (readonly number[])[], board: readonly number[]): number | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i]
    if (h.length === board.length && h.every((v, j) => v === board[j])) return history.length - i
  }
  return null
}

/**
 * A hint from where the player stands now, not from the board they were dealt:
 * `left` is the fewest presses that clear it from here, and `cell` is one
 * press of such a best set (the first one, reading row by row), with `row` its
 * row. Pressing `cell` always brings `left` down by exactly one. Null if the
 * board is dark or can't be cleared.
 */
export function hint(b: readonly number[], n: number): { left: number; cell: number; row: number } | null {
  const best = solve(b, n)
  if (!best || best.length === 0) return null
  return { left: best.length, cell: best[0], row: Math.floor(best[0] / n) }
}

/** One press of Pi's solve: a top-row press Pi chose first, or a chase press forced by the lit bulb right above it. */
export interface ChaseStep { pos: number; kind: 'seed' | 'chase' }

/**
 * How Pi solves a board, in a way a person can follow and repeat: light
 * chasing.
 *
 * Chasing: go down the rows; under every lit bulb, press the bulb right below
 * it. That press turns the lit bulb off and touches nothing in the rows above,
 * so each row goes dark and stays dark. Only the last row can be left lit,
 * because nothing is below it.
 *
 * The key fact: once you decide which top-row bulbs to press, every other
 * press is forced (a lit bulb in row r can only be fixed from row r + 1 without
 * spoiling the rows above). So every solution is "some top-row presses, then
 * chase", and there are only 2ⁿ ways to press the top row. Pi tries them all,
 * keeps the ones whose chase ends dark, and plays the shortest. Each bulb is
 * pressed at most once, so that shortest is exactly par.
 *
 * Returns the presses in order, how many top rows Pi tried and how many ended
 * dark, or null if no top row works (the board can't be cleared).
 */
export function chasePlan(b: readonly number[], n: number): { steps: ChaseStep[]; tried: number; working: number } | null {
  if (b.length !== n * n) return null
  let best: ChaseStep[] | null = null, working = 0
  for (let seed = 0; seed < 1 << n; seed++) {
    let x = b.slice()
    const steps: ChaseStep[] = []
    for (let c = 0; c < n; c++) if ((seed >> c) & 1) { x = press(x, n, c)!; steps.push({ pos: c, kind: 'seed' }) }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) {
      if (x[r * n + c]) { const pos = (r + 1) * n + c; x = press(x, n, pos)!; steps.push({ pos, kind: 'chase' }) }
    }
    if (!isDark(x)) continue
    working++
    if (!best || steps.length < best.length) best = steps
  }
  return best && { steps: best, tried: 1 << n, working }
}

/**
 * The encore after a solve: every bulb pressed an odd number of times (the ones
 * that counted), each with its step in the good-job wave, which runs from the
 * top-left corner one diagonal at a time (row + column). Bulbs on one diagonal
 * share a step, so they ring together. In wave order, then by position.
 */
export const encore = (odd: readonly number[], n: number): { pos: number; step: number }[] =>
  odd.flatMap((v, pos) => (v ? [{ pos, step: Math.floor(pos / n) + (pos % n) }] : [])).sort((a, b) => a.step - b.step || a.pos - b.pos)

/** When the good-job wave reaches each step from the top-left corner, in ms after it starts. It winds down like a music box: every step takes a fifth longer than the one before. */
export function windDown(step: number): number {
  let ms = 0
  for (let k = 0; k < step; k++) ms += 90 * 1.2 ** k
  return ms
}

/** The encore with its times: `ms` after the wave starts, `left` how far it still is from the end (1 to 0), and `rest`, when the last note has died down enough for the ending. */
export function goodnight(odd: readonly number[], n: number): { notes: { pos: number; ms: number; left: number }[]; rest: number } {
  const lights = encore(odd, n), end = lights.length ? lights[lights.length - 1].step : 0
  return { notes: lights.map(({ pos, step }) => ({ pos, ms: windDown(step), left: 1 - step / Math.max(1, end) })), rest: windDown(end + 1) + 120 }
}

/**
 * Quiet patterns: the sets of presses that change nothing at all. Press every
 * cell of one and each light gets flipped an even number of times. Found by
 * light chasing from a dark board: press some top-row cells, chase down, and
 * if the board ends dark the presses made are a quiet pattern. Every quiet
 * pattern is found this way, since the top row decides the rest.
 *
 * 3×3 has none, 4×4 has 15 and 5×5 has 3. They are why some boards can never
 * be cleared: because the press grid is symmetric, a press flips an even
 * number of the cells in any quiet pattern too. So how many lights are awake
 * inside one only ever changes by an even amount. If that count is odd, it
 * can never reach 0, and the board can't go dark. (And a board where every
 * quiet pattern holds an even count can always be cleared.)
 *
 * Sorted by size, smallest first, each as a sorted list of cells.
 */
export function quietPatterns(n: number): number[][] {
  const out: number[][] = []
  for (let seed = 1; seed < 1 << n; seed++) {
    let x = darkBoard(n)
    const cells: number[] = []
    for (let c = 0; c < n; c++) if ((seed >> c) & 1) { x = press(x, n, c)!; cells.push(c) }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) {
      if (x[r * n + c]) { const pos = (r + 1) * n + c; x = press(x, n, pos)!; cells.push(pos) }
    }
    if (isDark(x)) out.push(cells.sort((a, b) => a - b))
  }
  return out.sort((a, b) => a.length - b.length || a[0] - b[0])
}

/**
 * The proof that a board can't be cleared: the smallest quiet pattern with an
 * odd number of awake lights in it (see quietPatterns), with that count. Null
 * if there is none, which means the board can be cleared.
 */
export function proof(b: readonly number[], n: number): { cells: number[]; awake: number } | null {
  for (const cells of quietPatterns(n)) {
    const awake = cells.reduce((s, p) => s + b[p], 0)
    if (awake % 2 === 1) return { cells, awake }
  }
  return null
}

/** Sizes that deal boards that can't be cleared (3×3 has no quiet patterns, so every 3×3 board can be cleared). */
export const canBeUnclearable = (n: number) => n >= 4

/** How often a 4×4 or 5×5 deal is a board that can't be cleared. */
export const UNCLEARABLE_SHARE = 0.25

/**
 * A board that can't be cleared, never dark: every light on or off with even
 * odds, kept only if no set of presses clears it. Most 4×4 and 5×5 patterns
 * are like this (15 in 16, and 3 in 4), so this is quick. Null on 3×3, where
 * there are none.
 */
export function unclearable(rng: Rng, n: number): number[] | null {
  if (!canBeUnclearable(n)) return null
  for (;;) {
    const b = Array.from({ length: n * n }, () => (rng() < 0.5 ? 1 : 0))
    if (solve(b, n) === null) return b
  }
}

/**
 * The next board for a size: on 4×4 and 5×5, one in four (UNCLEARABLE_SHARE)
 * can't be cleared and the right answer is "Can't be done"; the rest, and
 * every 3×3 board, are scrambled from dark and always clear.
 */
export const deal = (rng: Rng, n: number): number[] =>
  (canBeUnclearable(n) && rng() < UNCLEARABLE_SHARE ? unclearable(rng, n) : null) ?? scramble(rng, n)
