import { pick, type Rng } from './rng'
import { boardXp, CAPPED_STARS, type Stars } from './puzzle'
import { EASY_ART, HARD_ART, INK, MEDIUM_ART, type Drawing, type Ink } from './pictureArt'

/**
 * Picture logic (nonograms). The numbers beside a line are its runs of filled
 * cells, in order, with at least one gap between runs. Match every row and
 * column and a picture appears.
 *
 * Every board is fair: it is kept only if a solver that looks at one line at a
 * time, and never guesses, fills it completely. Each step of that solver is
 * certain, so a board it finishes has exactly one answer. The rounds it needs
 * grade the board.
 *
 * The idea to discover is overlap. A line's runs and the gaps between them take
 * some room, and what's left over is all they can slide. A run longer than that
 * always covers its middle: a 7 in a row of 10 can slide by 3, so 4 are sure.
 */

export type Level = 'Easy' | 'Medium' | 'Hard'
export const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
export const SIZE: Record<Level, number> = { Easy: 5, Medium: 10, Hard: 15 }
export const DRAWINGS: Record<Level, readonly Drawing[]> = { Easy: EASY_ART, Medium: MEDIUM_ART, Hard: HARD_ART }

export const BLANK = 0, FILL = 1, CROSS = 2
export type Cell = typeof BLANK | typeof FILL | typeof CROSS

export interface Line {
  /** "Row 3" or "Column 1". */
  name: string
  row: boolean
  /** Which row or column, from 0. */
  n: number
  /** Its cells on the board, in order. */
  idx: number[]
  clue: number[]
}

export interface Board {
  /** The drawing's id, or 'critter' for a made-up one. */
  id: string
  name: string
  level: Level
  w: number
  h: number
  /** Each cell's colour in the finished picture; null is empty. */
  art: (Ink | null)[]
  /** Rows from the top, then columns from the left. */
  lines: Line[]
  /** How many times round the board the line solver goes. */
  rounds: number
}

// ---------- one line ----------

/** The lengths of the runs of filled cells, in order. */
export function runs(line: readonly boolean[]): number[] {
  const out: number[] = []
  let r = 0
  for (const on of [...line, false]) if (on) r++; else if (r) { out.push(r); r = 0 }
  return out
}

/** The room a clue takes when packed tight: its runs plus one gap between each. */
export const room = (clue: readonly number[]) => clue.reduce((s, c) => s + c + 1, 0) - (clue.length ? 1 : 0)

/** Where each run starts with the whole clue pushed to one end. */
export function packed(clue: readonly number[], n: number, right = false): number[] {
  let at = right ? n - room(clue) : 0
  return clue.map(c => { const s = at; at += c + 1; return s })
}

/** Every way to lay a clue along a line that agrees with the marks already there. */
export function layouts(clue: readonly number[], marks: readonly Cell[]): boolean[][] {
  const n = marks.length, out: boolean[][] = [], line: boolean[] = Array(n).fill(false)
  const lay = (k: number, from: number) => {
    if (k === clue.length) {
      if (marks.every((m, i) => m === BLANK || (m === FILL) === line[i])) out.push(line.slice())
      return
    }
    const last = n - room(clue.slice(k))
    for (let p = from; p <= last; p++) {
      line.fill(true, p, p + clue[k])
      lay(k + 1, p + clue[k] + 1)
      line.fill(false, p, p + clue[k])
      // The next start would leave this filled cell out of every run.
      if (marks[p] === FILL) break
    }
  }
  lay(0, 0)
  return out
}

/** The blank cells one line settles by itself, and what each must be. Empty if the line can't fit at all. */
export function forced(line: Line, cells: readonly Cell[]): [number, Cell][] {
  const ways = layouts(line.clue, line.idx.map(i => cells[i]))
  if (!ways.length) return []
  return line.idx.flatMap((i, j): [number, Cell][] => (cells[i] === BLANK && ways.every(w => w[j] === ways[0][j]) ? [[i, ways[0][j] ? FILL : CROSS]] : []))
}

export type LineState = 'open' | 'done' | 'broken'
/** Done: the filled cells match the numbers. Broken: no way of finishing the line fits them any more. Both use only what the player can see. */
export function lineState(line: Line, cells: readonly Cell[]): LineState {
  const marks = line.idx.map(i => cells[i])
  if (runs(marks.map(m => m === FILL)).join() === line.clue.join()) return 'done'
  return layouts(line.clue, marks).length ? 'open' : 'broken'
}

// ---------- the board ----------

export function linesOf(on: readonly boolean[], w: number, h: number): Line[] {
  const line = (row: boolean, n: number): Line => {
    const idx = Array.from({ length: row ? w : h }, (_, j) => (row ? n * w + j : j * w + n))
    return { name: `${row ? 'Row' : 'Column'} ${n + 1}`, row, n, idx, clue: runs(idx.map(i => on[i])) }
  }
  return [...Array.from({ length: h }, (_, y) => line(true, y)), ...Array.from({ length: w }, (_, x) => line(false, x))]
}

/**
 * Solve from a blank board one line at a time, never guessing. Every line in a
 * round sees the same board, so `rounds` doesn't depend on the order of lines.
 * Any BLANK left in `cells` means the board needs a guess and must not be dealt.
 */
export function solve(lines: readonly Line[], size: number): { cells: Cell[]; rounds: number } {
  const cells: Cell[] = Array(size).fill(BLANK)
  for (let rounds = 0; ; rounds++) {
    const sure = lines.flatMap(l => forced(l, cells))
    if (!sure.length) return { cells, rounds }
    for (const [i, v] of sure) cells[i] = v
  }
}

/** A drawing as a board, flipped left to right if asked, or null if it would need a guess. */
export function toBoard(d: Drawing, level: Level, flip = false): Board | null {
  const rows = d.art.trim().split('\n').map(r => (flip ? [...r].reverse() : [...r])), h = rows.length, w = rows[0].length
  const art = rows.flat().map(c => (c === '.' ? null : INK[c as keyof typeof INK]))
  const lines = linesOf(art.map(a => a !== null), w, h), { cells, rounds } = solve(lines, w * h)
  return cells.includes(BLANK) ? null : { id: d.id, name: d.name, level, w, h, art, lines, rounds }
}

export const CRITTER = 'critter'
/** Body and tummy colours for made-up critters. */
const COATS = ['gl', 'vh', 'oy', 'bh', 'rp'] as const

/** One go at a made-up symmetric creature, or null if it came out too thin, too easy or needs a guess. */
export function critter(level: Level, rng: Rng): Board | null {
  const n = SIZE[level], mid = (n - 1) / 2, on: boolean[] = Array(n * n).fill(false)
  const far = (x: number, y: number) => Math.hypot(x - mid, y - mid) / (n * 0.55)
  for (let y = 0; y < n; y++) for (let x = 0; x <= mid; x++) on[y * n + x] = on[y * n + n - 1 - x] = rng() < 1.05 - far(x, y) * 0.75
  // Keep only the part joined to the middle, so it is one creature and not dust.
  const body = new Set<number>(), todo = [Math.floor(mid) * n + Math.floor(mid)]
  while (todo.length) {
    const i = todo.pop()!, x = i % n
    if (!on[i] || body.has(i)) continue
    body.add(i)
    if (x) todo.push(i - 1)
    if (x < n - 1) todo.push(i + 1)
    if (i >= n) todo.push(i - n)
    if (i + n < n * n) todo.push(i + n)
  }
  if (body.size < n * n * 0.42) return null
  const [coat, tummy] = pick(rng, COATS)
  const art = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (!body.has(y * n + x) ? '.' : far(x, y - n * 0.08) < 0.5 ? tummy : coat)).join('')).join('\n')
  const b = toBoard({ id: CRITTER, name: 'a wild critter', art }, level)
  return b && b.rounds >= 2 ? b : null
}

const TRIES = 300
/** How often a critter turns up while there are still new drawings, and once there are none. */
const SHARE = { some: 0.25, none: 0.5 }

/**
 * Deal a board: one of the few easiest drawings the player hasn't solved yet,
 * so a level climbs as they go, with critters mixed in. `last` is never dealt
 * twice running, and the first board of a level is always a drawing.
 */
export function generate(level: Level, solved: readonly string[] = [], rng: Rng = Math.random, last?: string): Board {
  const all = DRAWINGS[level], fresh = byGrade(level).filter(d => !solved.includes(d.id) && d.id !== last)
  if (fresh.length < all.length && rng() < (fresh.length ? SHARE.some : SHARE.none))
    for (let t = 0; t < TRIES; t++) { const b = critter(level, rng); if (b) return b }
  const from = fresh.length ? fresh.slice(0, 3) : all.filter(d => d.id !== last)
  // Flipping a picture keeps it fair: every row just reads the other way.
  return toBoard(pick(rng, from), level, rng() < 0.5)!
}

const graded = new Map<Level, Drawing[]>()
/** A level's drawings, fewest solver rounds first. */
export function byGrade(level: Level): readonly Drawing[] {
  let g = graded.get(level)
  if (!g) {
    g = DRAWINGS[level].map(d => ({ d, r: toBoard(d, level)!.rounds })).sort((a, b) => a.r - b.r).map(x => x.d)
    graded.set(level, g)
  }
  return g
}

export const blankCells = (b: Board): Cell[] => Array(b.w * b.h).fill(BLANK)
export const isSolved = (b: Board, cells: readonly Cell[]) => b.lines.every(l => lineState(l, cells) === 'done')
/** Whether some mark disagrees with the picture. The player isn't told this for free (see nextHint). */
export const hasWrong = (b: Board, cells: readonly Cell[]) => cells.some((c, i) => c !== BLANK && (c === FILL) !== (b.art[i] !== null))

// ---------- strokes ----------

export type Tool = typeof FILL | typeof CROSS
/** A drag from one cell to another. It changes only cells that look like the first one did. */
export interface Stroke { from: number; to: number; was: Cell; put: Cell }

/** Start a stroke: a blank cell takes the tool's mark, a marked one is rubbed out. */
export const strokeAt = (cells: readonly Cell[], i: number, tool: Tool): Stroke => ({ from: i, to: i, was: cells[i], put: cells[i] === BLANK ? tool : BLANK })

/** The cells a stroke covers: a straight line, along whichever way it has gone further. */
export function strokeCells(w: number, { from, to }: Pick<Stroke, 'from' | 'to'>): number[] {
  const x0 = from % w, y0 = Math.floor(from / w), x1 = to % w, y1 = Math.floor(to / w)
  const across = Math.abs(x1 - x0) >= Math.abs(y1 - y0), [a, b] = across ? [x0, x1] : [y0, y1]
  return Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => Math.min(a, b) + k).map(k => (across ? y0 * w + k : k * w + x0))
}

export function paint(w: number, cells: readonly Cell[], s: Stroke): Cell[] {
  const out = cells.slice()
  for (const i of strokeCells(w, s)) if (out[i] === s.was) out[i] = s.put
  return out
}

/** Cross off whatever is still blank in a finished line. */
export const tidy = (line: Line, cells: readonly Cell[]): Cell[] => cells.map((c, i) => (c === BLANK && line.idx.includes(i) ? CROSS : c))

// ---------- the workbench ----------

/** Slide run `k` to start at `to`. It stops at the ends and pushes the runs in its way, always leaving a gap. */
export function pushBar(clue: readonly number[], n: number, at: readonly number[], k: number, to: number): number[] {
  const next = at.slice()
  next[k] = Math.max(packed(clue, n)[k], Math.min(packed(clue, n, true)[k], to))
  for (let j = k + 1; j < clue.length; j++) next[j] = Math.max(next[j], next[j - 1] + clue[j - 1] + 1)
  for (let j = k - 1; j >= 0; j--) next[j] = Math.min(next[j], next[j + 1] - clue[j] - 1)
  return next
}

/** How far a line's runs can slide, and the cells they cover at both ends, so were certain from the start. */
export function overlap(line: Pick<Line, 'clue' | 'idx'>): { spare: number; sure: number[] } {
  const n = line.idx.length, spare = n - room(line.clue), left = packed(line.clue, n)
  return { spare, sure: line.clue.flatMap((c, k) => Array.from({ length: Math.max(0, c - spare) }, (_, j) => left[k] + spare + j)) }
}

/** The line that shows overlap best after a solve: it can slide, some cells never move, and it has few runs. Null if no line does. */
export function showLine(b: Board): Line | null {
  const good = b.lines.map(l => ({ l, o: overlap(l) })).filter(x => x.o.spare > 0 && x.o.sure.length > 0)
  return good.sort((p, q) => p.l.clue.length - q.l.clue.length || q.o.spare - p.o.spare)[0]?.l ?? null
}

// ---------- hints and scoring ----------

/**
 * Where the last two hints point. 'wrong': some mark is already wrong, and the
 * last hint rubs every wrong one out. Telling the player costs a slip, or a
 * hint would be a free way to check a guess. Otherwise the line that settles
 * the most cells right now, and one of them.
 */
export type Hint = { kind: 'wrong' } | { kind: 'line'; line: Line; cell: number; put: Cell }
export function nextHint(b: Board, cells: readonly Cell[]): Hint {
  if (hasWrong(b, cells)) return { kind: 'wrong' }
  const best = b.lines.map(line => ({ line, sure: forced(line, cells) })).reduce((p, q) => (q.sure.length > p.sure.length ? q : p))
  // A cell to fill is worth more to the player than one to cross.
  const [cell, put] = best.sure.find(([, v]) => v === FILL) ?? best.sure[0]
  return { kind: 'line', line: best.line, cell, put }
}
export const rubOut = (b: Board, cells: readonly Cell[]): Cell[] => cells.map((c, i) => (c !== BLANK && (c === FILL) !== (b.art[i] !== null) ? BLANK : c))

/** Slips that still earn 2 stars. */
export const SLIP_MARGIN = 2
/** 3 stars with no slip, 2 with one or two, 1 after that. The last hint caps it at 2. */
export function starsFor(slips: number, helped: boolean): Stars {
  const s = slips === 0 ? 3 : slips <= SLIP_MARGIN ? 2 : 1
  return (helped ? Math.min(s, CAPPED_STARS) : s) as Stars
}

const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
/** XP for a board: 30, plus the level's bonus, plus 20 for 3 stars (the shared rule). */
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `picture:${level}`

/** Where a solved drawing's best stars are kept. */
export const pictureKey = (id: string) => `picture:pic:${id}`
export const TOTAL = LEVELS.reduce((s, l) => s + DRAWINGS[l].length, 0)
/** The drawings solved so far, on every level. */
export const solvedIds = (bests: Readonly<Record<string, number>>) => LEVELS.flatMap(l => DRAWINGS[l].map(d => d.id)).filter(id => bests[pictureKey(id)] > 0)
