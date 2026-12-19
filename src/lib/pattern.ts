import { pick, shuffle, type Rng } from './rng'

/**
 * Pattern: pads light up on a square grid for a moment, then go dark; tap the
 * ones that lit, in any order. Every clear adds a pad (and the grid grows),
 * and one wrong pad ends the run. The score is the biggest pattern cleared.
 *
 * The idea to discover is structure. Past Learn, a pattern is built from a
 * small grammar instead of scattered at random:
 * - a **mirror**: every pad has its reflection across a line (up–down,
 *   left–right or a diagonal), so half the pattern gives the rest;
 * - a **turn**: the pattern looks the same after half a turn (or a quarter
 *   turn) about the centre, so one half (or one quarter) is the whole thing;
 * - a **knight's path**: each pad is a chess knight's jump from the last;
 * - a **repeat**: one small shape stamped two to four times.
 * Spotting "it's a mirror" turns 12 pads into 6 plus one idea, which is how
 * strong players remember far more than raw memory allows.
 *
 * Every pattern has exactly the size the round asks for (3, then 4, 5…), so
 * the run climbs one pad at a time. There are no impossible boards: any
 * pattern can be tapped back.
 */

export const LEVELS = ['Learn', 'Mirror', 'Turn', 'Mix'] as const
export type Level = (typeof LEVELS)[number]

export type Axis = 'v' | 'h' | 'd' | 'a'
export type Shape =
  | { k: 'random' }
  /** v: left–right mirror (a vertical line), h: up–down, d: the top-left to bottom-right diagonal, a: the other diagonal. */
  | { k: 'mirror'; axis: Axis }
  | { k: 'turn'; order: 2 | 4 }
  /** The pads in jump order. */
  | { k: 'knight'; path: number[] }
  /** Each copy of the shape, its cells in the same order. */
  | { k: 'repeat'; copies: number[][] }
export type Kind = Shape['k']

/** A pattern on an n×n grid. Cells are numbered row by row: cell r·n + c. */
export interface Pattern { n: number; cells: number[]; shape: Shape }

/** The first pattern of a run has this many pads; each clear adds one. */
export const START = 3
/** The biggest pattern a run deals. */
export const MAX_SIZE = 20
/** The biggest grid. */
export const MAX_GRID = 9

/** Pattern size in round i (0-based). */
export const sizeFor = (round: number) => Math.min(MAX_SIZE, START + round)
/** The usual grid for a pattern of k pads: 4×4 for the smallest, up to 8×8. */
export const gridFor = (k: number) => (k <= 4 ? 4 : k <= 7 ? 5 : k <= 11 ? 6 : k <= 16 ? 7 : 8)
/** How long the pattern stays lit, in ms, once every pad has lit. */
export const studyMs = (k: number) => 900 + 160 * k

export const rcOf = (i: number, n: number) => [Math.floor(i / n), i % n] as const
const at = (r: number, c: number, n: number) => r * n + c

/** A cell's reflection across the axis. */
export function mirrorCell(i: number, n: number, axis: Axis): number {
  const [r, c] = rcOf(i, n)
  return axis === 'v' ? at(r, n - 1 - c, n) : axis === 'h' ? at(n - 1 - r, c, n) : axis === 'd' ? at(c, r, n) : at(n - 1 - c, n - 1 - r, n)
}
/** A cell turned a quarter turn clockwise about the grid's centre. */
export const turnCell = (i: number, n: number) => { const [r, c] = rcOf(i, n); return at(c, n - 1 - r, n) }

/** Every cell's group of images, deduplicated: the "orbits" a symmetric pattern is built from. */
function orbits(n: number, images: (i: number) => number[]): number[][] {
  const seen = new Set<number>(), out: number[][] = []
  for (let i = 0; i < n * n; i++) {
    if (seen.has(i)) continue
    const o = [...new Set([i, ...images(i)])].sort((a, b) => a - b)
    o.forEach(x => seen.add(x)); out.push(o)
  }
  return out
}

/** Picks orbits that add up to exactly k cells: `singles` one-cell orbits, then whole bigger ones. */
function fromOrbits(rng: Rng, os: number[][], k: number, size: number): number[] | null {
  const ones = shuffle(rng, os.filter(o => o.length === 1)), big = shuffle(rng, os.filter(o => o.length === size))
  const single = k % size
  if (single > ones.length || (k - single) / size > big.length) return null
  return [...ones.slice(0, single), ...big.slice(0, (k - single) / size)].flat()
}

/** k random pads; the callers keep k within the grid. */
function makeRandom(rng: Rng, n: number, k: number): Pattern {
  return { n, cells: shuffle(rng, Array.from({ length: n * n }, (_, i) => i)).slice(0, k), shape: { k: 'random' } }
}

function makeMirror(rng: Rng, n: number, k: number): Pattern | null {
  // Small patterns mirror left–right or up–down, which are the easiest to see; diagonals join from 6 pads.
  const first = shuffle<Axis>(rng, ['v', 'h']), rest = shuffle<Axis>(rng, ['d', 'a'])
  for (const axis of k < 6 ? [...first, ...rest] : shuffle(rng, [...first, ...rest])) {
    const cells = fromOrbits(rng, orbits(n, i => [mirrorCell(i, n, axis)]), k, 2)
    if (cells) return { n, cells, shape: { k: 'mirror', axis } }
  }
  return null
}

function makeTurn(rng: Rng, n: number, k: number): Pattern | null {
  // Quarter turns from 8 pads, when the count allows; otherwise half turns.
  for (const order of (k >= 8 ? [4, 2] : [2]) as (2 | 4)[]) {
    const images = (i: number) => (order === 2 ? [turnCell(turnCell(i, n), n)] : [turnCell(i, n), turnCell(turnCell(i, n), n), turnCell(turnCell(turnCell(i, n), n), n)])
    const cells = fromOrbits(rng, orbits(n, images), k, order)
    if (cells) return { n, cells, shape: { k: 'turn', order } }
  }
  return null
}

const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const
/** The cells a knight can jump to from i. */
export function knightMoves(i: number, n: number): number[] {
  const [r, c] = rcOf(i, n)
  return JUMPS.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n).map(([a, b]) => at(a, b, n))
}

function makeKnight(rng: Rng, n: number, k: number): Pattern | null {
  // A random walk that never lands twice, restarted when it gets stuck.
  for (let tries = 0; tries < 300; tries++) {
    const path = [Math.floor(rng() * n * n)]
    while (path.length < k) {
      const next = knightMoves(path[path.length - 1], n).filter(x => !path.includes(x))
      if (!next.length) break
      path.push(pick(rng, next))
    }
    if (path.length === k) return { n, cells: [...path], shape: { k: 'knight', path } }
  }
  return null
}

/** The little shapes a repeat stamps, as [row, column] offsets. Some join only at corners, so they read as a shape, not a block. */
export const STAMPS: Record<2 | 3 | 4, readonly (readonly [number, number])[][]> = {
  2: [[[0, 0], [0, 1]], [[0, 0], [1, 0]], [[0, 0], [1, 1]], [[0, 1], [1, 0]]],
  3: [[[0, 0], [0, 1], [1, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 0], [1, 1]], [[0, 1], [1, 0], [1, 2]]],
  4: [[[0, 0], [0, 1], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 0], [1, 1], [1, 2]], [[0, 0], [0, 1], [1, 1], [1, 2]], [[0, 0], [0, 2], [2, 0], [2, 2]]],
}

/** The 3×3 block around a cell (itself included). */
function around(i: number, n: number): number[] {
  const [r, c] = rcOf(i, n), out: number[] = []
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const a = r + dr, b = c + dc
    if (a >= 0 && b >= 0 && a < n && b < n) out.push(at(a, b, n))
  }
  return out
}

function makeRepeat(rng: Rng, n: number, k: number): Pattern | null {
  // Two to four copies, the shape as big as the count allows.
  const sizes = ([4, 3, 2] as const).filter(s => k % s === 0 && k / s >= 2 && k / s <= 4)
  for (const s of sizes) for (const stamp of shuffle(rng, [...STAMPS[s]])) {
    // Stamps are at most 3 across and grids at least 4, so every stamp fits.
    const h = Math.max(...stamp.map(p => p[0])) + 1, w = Math.max(...stamp.map(p => p[1])) + 1
    for (let tries = 0; tries < 200; tries++) {
      const used = new Set<number>(), copies: number[][] = []
      for (let t = 0; t < 60 && copies.length < k / s; t++) {
        const r0 = Math.floor(rng() * (n - h + 1)), c0 = Math.floor(rng() * (n - w + 1))
        const cells = stamp.map(([r, c]) => at(r0 + r, c0 + c, n))
        // Copies never touch, even at a corner, so each one reads as its own stamp.
        if (cells.some(x => around(x, n).some(y => used.has(y)))) continue
        cells.forEach(x => used.add(x)); copies.push(cells)
      }
      if (copies.length === k / s) return { n, cells: copies.flat(), shape: { k: 'repeat', copies } }
    }
  }
  return null
}

const MAKERS: Record<Kind, (rng: Rng, n: number, k: number) => Pattern | null> = { random: makeRandom, mirror: makeMirror, turn: makeTurn, knight: makeKnight, repeat: makeRepeat }

/** The kinds a level deals, in the order to try them. */
export function kindsFor(level: Level, rng: Rng = Math.random): Kind[] {
  return level === 'Learn' ? ['random'] : level === 'Mirror' ? ['mirror'] : level === 'Turn' ? ['turn'] : shuffle<Kind>(rng, ['mirror', 'turn', 'knight', 'repeat'])
}

/**
 * A pattern of exactly k pads for the level. The grid is the usual one for k
 * (gridFor), never smaller than `minN` (so the grid never shrinks in a run),
 * and one bigger when the count can't be built on it (a half turn of an odd
 * count needs a centre cell, so an odd grid).
 */
export function generate(level: Level, k: number, rng: Rng = Math.random, minN = 0): Pattern {
  const base = Math.max(gridFor(k), minN)
  const kinds = kindsFor(level, rng)
  for (let n = base; n <= Math.min(base + 1, MAX_GRID); n++) {
    for (const kind of kinds) {
      const p = MAKERS[kind](rng, n, k)
      if (p && p.cells.length === k) return p
    }
  }
  // Only a count bigger than any grid gets here (the game never deals one): scatter as many pads as the biggest grid holds.
  return makeRandom(rng, MAX_GRID, Math.min(k, MAX_GRID * MAX_GRID))
}

export type Tap = 'found' | 'again' | 'clear' | 'wrong'
/** What a tap on `cell` does, given the pads already found: find one, repeat one (ignored), finish the pattern, or end the run. */
export function tapResult(p: Pattern, found: readonly number[], cell: number): Tap {
  if (!p.cells.includes(cell)) return 'wrong'
  if (found.includes(cell)) return 'again'
  return found.length + 1 === p.cells.length ? 'clear' : 'found'
}

/** The order the pads light and sing in: left to right, top to bottom within a column, so a pattern plays as a little tune. */
/**
 * The note of the cell at row `r`, column `c` on an n×n grid, in semitones above
 * the grid's lowest note: one step up the major pentatonic scale (C D E G A) for
 * each column to the right and each row up, then on into the next octave.
 * Pattern's pads and Glow's bulbs both use it, so any set of cells plays as a
 * short tune that never clashes.
 */
export const pentatonic = (r: number, c: number, n: number) => {
  const p = c + (n - 1 - r)
  return [0, 2, 4, 7, 9][p % 5] + 12 * Math.floor(p / 5)
}

export const tuneOrder = (p: Pattern) => [...p.cells].sort((a, b) => (a % p.n) - (b % p.n) || a - b)

/** One line on the structure a pattern hid, for after a clear or a miss. */
export function structureLine(s: Shape, size: number): string {
  if (s.k === 'mirror') return s.axis === 'v' || s.axis === 'h' ? `A mirror: one side gives you the other.` : 'A mirror on the diagonal: half of it gives the rest.'
  if (s.k === 'turn') return s.order === 4 ? 'It looks the same after a quarter turn: one corner is the whole pattern.' : 'Half a turn: every pad has a twin across the centre.'
  if (s.k === 'knight') return `A knight's path: ${size - 1} jumps, like the chess piece.`
  if (s.k === 'repeat') return `One little shape, stamped ${s.copies.length} times.`
  return 'No hidden shape on Learn: just memory.'
}

const LEVEL_XP: Record<Level, number> = { Learn: 0, Mirror: 10, Turn: 15, Mix: 25 }
/** XP for a run: nothing if no pattern was cleared, else 10, plus 3 per pad past the first pattern, plus the level's bonus. */
export const xpForRun = (level: Level, longest: number) => (longest < START ? 0 : 10 + 3 * (longest - START) + LEVEL_XP[level])

/** The session tag and best-score key for a level. */
export const levelKey = (level: Level) => `pattern:${level}`
