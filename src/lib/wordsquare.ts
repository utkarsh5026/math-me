import { boardXp } from './puzzle'
import { shuffle, type Rng } from './rng'
import type { WordData } from './words'
import { BLOCKED } from './fillin'

/**
 * Word square: fill a small grid so every row and every column is a word.
 * Some letters are given; the rest wait in a tray, and every tray letter is
 * used exactly once.
 *
 * Fair by construction: the board maker builds a square of everyday words
 * (different words across and down on 3×3 and 4×4; on 5×5 the same five words
 * read across and down, a classic word square, since no 5×5 of everyday words
 * has ten different ones), then picks which letters to give and keeps the
 * board only if
 *   - it has exactly one answer, counted by an exact search in which any real
 *     word counts (not only everyday ones), and
 *   - it can be solved by reasoning alone (constraint propagation: a square
 *     only one letter fits), so there is never a guess.
 * Because the answer is unique, a full grid whose every row and column is a
 * real word is the answer, so the game never has to compare with it.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]
export type Size = 3 | 4 | 5

/** Grid size, how many letters are given, whether the same words read across and down, and XP bonus per level. */
export const RULES: Record<Level, { n: Size; given: number; same: boolean; xp: number }> = {
  easy: { n: 3, given: 3, same: false, xp: 0 },
  medium: { n: 4, given: 6, same: false, xp: 20 },
  hard: { n: 5, given: 9, same: true, xp: 40 },
}

/** One length's words: any real word counts on the board, answers use everyday words only. */
export interface SqDict {
  n: number
  /** Every playable word, sorted. */
  all: readonly string[]
  has(w: string): boolean
  /** Whether `p` starts some playable word. */
  isPrefix(p: string): boolean
  /** Everyday words a board's answer can use (blocked words left out), sorted. */
  common: readonly string[]
  isCommon(w: string): boolean
  /** Whether `p` starts some everyday answer word. */
  isCommonPrefix(p: string): boolean
}
export type SqDicts = Record<Size, SqDict>

const prefixesOf = (ws: readonly string[]) => { const s = new Set<string>(); for (const w of ws) for (let i = 0; i <= w.length; i++) s.add(w.slice(0, i)); return s }

/** One length's dictionary from word lists. */
export function makeSqDict(n: number, all: readonly string[], common: readonly string[]): SqDict {
  const ok = (w: string) => w.length === n && /^[a-z]+$/.test(w)
  const words = [...new Set(all.filter(ok))].sort()
  const set = new Set(words)
  const everyday = [...new Set(common.filter(w => ok(w) && set.has(w) && !BLOCKED.has(w)))].sort()
  const pre = prefixesOf(words), cpre = prefixesOf(everyday), cset = new Set(everyday)
  return { n, all: words, has: w => set.has(w), isPrefix: p => pre.has(p), common: everyday, isCommon: w => cset.has(w), isCommonPrefix: p => cpre.has(p) }
}

/** The 3-, 4- and 5-letter dictionaries from the word file. */
export function makeSqDicts(data: WordData): SqDicts {
  const split = (s: string | undefined) => (s ? s.split(' ') : [])
  return Object.fromEntries(([3, 4, 5] as const).map(n => [n, makeSqDict(n, split(data.all[n]), split(data.common[n]))])) as SqDicts
}

export interface Board {
  level: Level
  n: Size
  /** The answer, one word per row. */
  rows: string[]
  /** Which squares are given, by index `r * n + c`. */
  given: boolean[]
  /** The tray: every missing letter once, A–Z. Tiles are named by their index here. */
  tray: string[]
}

/** A placement in progress: which tray tile sits on each square, by square index. */
export type Placed = Readonly<Record<number, number>>

/** A row or a column. */
export type Line = { kind: 'row' | 'col'; i: number }
export type LineState = 'open' | 'good' | 'bad'

export const linesOf = (n: number): Line[] => [
  ...Array.from({ length: n }, (_, i) => ({ kind: 'row' as const, i })),
  ...Array.from({ length: n }, (_, i) => ({ kind: 'col' as const, i })),
]
/** A line's squares, in reading order. */
export const cellsOf = (l: Line, n: number): number[] => Array.from({ length: n }, (_, k) => (l.kind === 'row' ? l.i * n + k : k * n + l.i))
export const lineKey = (l: Line) => `${l.kind}${l.i}`

/** The answer letter on a square. */
export const answerAt = (b: Board, i: number) => b.rows[Math.floor(i / b.n)][i % b.n]

/** A board from its answer and the squares to give; the tray is every other letter. */
export function boardFrom(level: Level, rows: readonly string[], given: readonly number[]): Board {
  const n = rows.length as Size
  const g = Array<boolean>(n * n).fill(false)
  for (const i of given) g[i] = true
  const tray: string[] = []
  for (let i = 0; i < n * n; i++) if (!g[i]) tray.push(rows[Math.floor(i / n)][i % n])
  tray.sort()
  return { level, n, rows: [...rows], given: g, tray }
}

/** The letters on the grid now: given ones and placed tiles, null where empty. */
export function gridOf(b: Board, placed: Placed): (string | null)[] {
  const g: (string | null)[] = Array.from({ length: b.n * b.n }, (_, i) => (b.given[i] ? answerAt(b, i) : null))
  for (const [cell, t] of Object.entries(placed)) g[Number(cell)] = b.tray[t]
  return g
}

/** Tray tiles not on the grid, by index. */
export const inTray = (b: Board, placed: Placed) => { const on = new Set(Object.values(placed)); return b.tray.map((_, t) => t).filter(t => !on.has(t)) }

/** A line is open while it has a gap, good when its letters spell a real word, bad when full and not a word. */
export function lineState(d: SqDict, b: Board, grid: readonly (string | null)[], l: Line): LineState {
  const ls = cellsOf(l, b.n).map(i => grid[i])
  if (ls.some(x => !x)) return 'open'
  return d.has(ls.join('')) ? 'good' : 'bad'
}

/** Every row and column a real word. The answer is unique, so this is the answer. */
export const isSolved = (d: SqDict, b: Board, placed: Placed) => { const g = gridOf(b, placed); return linesOf(b.n).every(l => lineState(d, b, g, l) === 'good') }

/** Letter counts. */
function countOf(letters: Iterable<string>): Map<string, number> {
  const m = new Map<string, number>()
  for (const ch of letters) m.set(ch, (m.get(ch) ?? 0) + 1)
  return m
}

/** Whether `need` letters can all come out of `pool`. */
function within(need: readonly string[], pool: ReadonlyMap<string, number>): boolean {
  const used = new Map<string, number>()
  for (const ch of need) { const u = (used.get(ch) ?? 0) + 1; if (u > (pool.get(ch) ?? 0)) return false; used.set(ch, u) }
  return true
}

/**
 * The words that could still go in a line: real words that agree with the
 * letters on it, whose missing letters can all come from the tray tiles left.
 * The hint's counters show how many there are.
 */
export function wordsFitting(d: SqDict, b: Board, placed: Placed, l: Line): string[] {
  const grid = gridOf(b, placed)
  const pool = countOf(inTray(b, placed).map(t => b.tray[t]))
  const cells = cellsOf(l, b.n)
  return d.all.filter(w => {
    const need: string[] = []
    for (let k = 0; k < cells.length; k++) { const x = grid[cells[k]]; if (x) { if (x !== w[k]) return false } else need.push(w[k]) }
    return within(need, pool)
  })
}

/** The open line with the fewest words that fit (the tightest place to start), or null when every line is full. */
export function tightest(d: SqDict, b: Board, placed: Placed): { line: Line; count: number } | null {
  const grid = gridOf(b, placed)
  let best: { line: Line; count: number } | null = null
  for (const l of linesOf(b.n)) {
    if (lineState(d, b, grid, l) !== 'open') continue
    const count = wordsFitting(d, b, placed, l).length
    if (!best || count < best.count) best = { line: l, count }
  }
  return best
}

/**
 * Constraint propagation from some fixed letters. Every open square keeps the
 * letters it could still hold; a line keeps the words that fit those letters
 * and the tray; each square keeps only letters that both its row and its
 * column allow. Repeats until nothing changes, then fixes every square left
 * with one letter, and starts again. Returns the squares it fixed in order
 * (`ok` when the grid is full; false when it would need a guess).
 */
export function propagate(d: SqDict, b: Board, fixed: readonly (string | null)[]): { ok: boolean; order: { cell: number; letter: string }[] } {
  const n = b.n, N = n * n
  const at = [...fixed]
  // Tray letters not yet used by a fixed square (given squares aren't in the tray).
  const pool = countOf(b.tray)
  for (let i = 0; i < N; i++) if (at[i] && !b.given[i]) pool.set(at[i]!, pool.get(at[i]!)! - 1)
  const order: { cell: number; letter: string }[] = []
  const lines = linesOf(n).map(l => cellsOf(l, n))
  for (;;) {
    if (at.every(Boolean)) return { ok: true, order }
    const left = new Set([...pool].filter(([, k]) => k > 0).map(([ch]) => ch))
    const cand: Set<string>[] = at.map(x => (x ? new Set([x]) : new Set(left)))
    for (let changed = true; changed;) {
      changed = false
      for (const cells of lines) {
        const allow = cells.map(() => new Set<string>())
        for (const w of d.all) {
          const need: string[] = []
          let fit = true
          for (let k = 0; k < n && fit; k++) {
            if (!cand[cells[k]].has(w[k])) fit = false
            else if (!at[cells[k]]) need.push(w[k])
          }
          if (fit && within(need, pool)) cells.forEach((_, k) => allow[k].add(w[k]))
        }
        cells.forEach((c, k) => {
          for (const ch of [...cand[c]]) if (!allow[k].has(ch)) { cand[c].delete(ch); changed = true }
        })
      }
    }
    const sure = at.flatMap((x, i) => (!x && cand[i].size === 1 ? [i] : []))
    if (!sure.length) return { ok: false, order }
    for (const i of sure) {
      const ch = [...cand[i]][0]
      // Two squares both needing the last tile of a letter: no answer from here. A board with one answer never gets here.
      /* v8 ignore next */
      if (!pool.get(ch)) return { ok: false, order }
      at[i] = ch
      pool.set(ch, pool.get(ch)! - 1)
      order.push({ cell: i, letter: ch })
    }
  }
}

/** Solves from the given letters by reasoning alone. `steps` is how many letters it fixed. */
export function solveByLogic(d: SqDict, b: Board): { ok: boolean; steps: number } {
  const r = propagate(d, b, gridOf(b, {}))
  return { ok: r.ok, steps: r.order.length }
}

/** How many ways the tray fills the grid with every row and column a real word, counting up to `cap`. */
export function countSolutions(d: SqDict, b: Board, cap = 2): number {
  const n = b.n
  const pool = countOf(b.tray)
  const rows: string[] = []
  let found = 0
  const rec = () => {
    const r = rows.length
    if (r === n) { found++; return }
    for (const w of d.all) {
      let ok = true
      const need: string[] = []
      for (let c = 0; c < n && ok; c++) {
        const i = r * n + c
        if (b.given[i]) { if (answerAt(b, i) !== w[c]) ok = false }
        else need.push(w[c])
        if (ok && !d.isPrefix(rows.map(x => x[c]).join('') + w[c])) ok = false
      }
      if (!ok || !within(need, pool)) continue
      for (const ch of need) pool.set(ch, pool.get(ch)! - 1)
      rows.push(w)
      rec()
      rows.pop()
      for (const ch of need) pool.set(ch, pool.get(ch)! + 1)
      if (found >= cap) return
    }
  }
  rec()
  return found
}

/**
 * A random square of everyday words: every row and column an everyday word.
 * With `same`, row k and column k are the same word; otherwise all 2n words
 * differ. Null if the search runs out of tries.
 */
export function squareOf(d: SqDict, same: boolean, rng: Rng, budget = 20000): string[] | null {
  const n = d.n
  const words = shuffle(rng, [...d.common])
  const rows: string[] = []
  let nodes = 0
  const rec = (): boolean => {
    if (++nodes > budget) return false
    const r = rows.length
    if (r === n) {
      // Each column passed the everyday-prefix check at full length, so it is an everyday word.
      const cols = Array.from({ length: n }, (_, c) => rows.map(x => x[c]).join(''))
      const all = new Set(same ? rows : [...rows, ...cols])
      return all.size === (same ? n : 2 * n)
    }
    for (const w of words) {
      if (rows.includes(w)) continue
      let ok = true
      for (let c = 0; c < n && ok; c++) {
        if (same && c < r && w[c] !== rows[c][r]) ok = false
        else if (!d.isCommonPrefix(rows.map(x => x[c]).join('') + w[c])) ok = false
      }
      if (!ok) continue
      rows.push(w)
      if (rec()) return true
      rows.pop()
      if (nodes > budget) return false
    }
    return false
  }
  return rec() ? rows : null
}

/** Whether a board is worth dealing: one answer, solvable without a guess, and no row or column given whole. */
export function fair(d: SqDict, b: Board): boolean {
  if (linesOf(b.n).some(l => cellsOf(l, b.n).every(i => b.given[i]))) return false
  return countSolutions(d, b) === 1 && solveByLogic(d, b).ok
}

/** A random fair board for the level. `avoid` is the board just played, never dealt twice in a row. */
export function generate(ds: SqDicts, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, given, same } = RULES[level]
  const d = ds[n]
  for (let tries = 0; tries < 400; tries++) {
    const rows = squareOf(d, same, rng)
    if (!rows || (avoid && avoid.rows.join() === rows.join())) continue
    for (let k = 0; k < 12; k++) {
      const cells = shuffle(rng, Array.from({ length: n * n }, (_, i) => i)).slice(0, given)
      const b = boardFrom(level, rows, cells)
      if (fair(d, b)) return b
    }
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/**
 * A square you can be sure of now, for the last hint: reasoning from the given
 * letters and the tiles already right, the first square it fixes that isn't
 * right yet, with its letter. Null when the grid is already the answer.
 */
export function sureTile(d: SqDict, b: Board, placed: Placed): { cell: number; letter: string } | null {
  const grid = gridOf(b, placed)
  const right = grid.map((x, i) => (x && x === answerAt(b, i) ? x : null))
  if (right.every(Boolean)) return null
  const r = propagate(d, b, right)
  /* v8 ignore next -- fair boards always propagate to the end, so a step is found */
  return r.order[0] ?? (() => { const i = right.findIndex(x => !x); return { cell: i, letter: answerAt(b, i) } })()
}

/**
 * Places the hint's tile: a tray tile with that letter goes on the square, and
 * whatever tile sat there goes back. If no tray tile has the letter, the one
 * holding it on a wrong square moves over.
 */
export function placeSure(b: Board, placed: Placed, cell: number, letter: string): Record<number, number> {
  const next: Record<number, number> = { ...placed }
  delete next[cell]
  const free = inTray(b, next).find(t => b.tray[t] === letter)
  if (free !== undefined) { next[cell] = free; return next }
  const from = Object.entries(next).find(([c, t]) => b.tray[t] === letter && answerAt(b, Number(c)) !== letter)!
  delete next[Number(from[0])]
  next[cell] = from[1]
  return next
}

/** Stars: 3 with no hint, 2 after the counters or the glowing line, 1 once a tile was placed for you. */
export const starsFor = (hints: number): 1 | 2 | 3 => (hints === 0 ? 3 : hints < 3 ? 2 : 1)

/** XP for a solved square. */
export const xpFor = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a square was on. */
export const levelKey = (level: Level) => `wordsquare:${level}`

let loading: Promise<SqDicts> | null = null
/** Loads the word lists once, on first use (a separate chunk, so the rest of the app stays small). */
export function loadWordSquare(): Promise<SqDicts> {
  loading ??= import('../data/words.json').then(m => makeSqDicts(m.default as WordData))
  return loading
}
