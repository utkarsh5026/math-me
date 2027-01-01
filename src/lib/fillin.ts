import { boardXp } from './puzzle'
import { pick, type Rng } from './rng'
import type { WordData } from './words'

/**
 * Fill-in (word placement): a crossword-shaped grid with no clues. You get the
 * list of words, and each one goes in exactly one gap; where two words cross
 * they share a letter.
 *
 * Fair by construction: the board maker lays everyday words across each other
 * like a crossword, then keeps the board only if
 *   - it has exactly one answer (an exact solver counts them), and
 *   - it can be solved by reasoning alone, one sure move at a time: a gap that
 *     only one word fits, or a word that fits only one gap (no guessing).
 * Because the answer is unique, any full grid whose crossings agree is the
 * answer, so the game never has to say "wrong": a word that clashes with a
 * crossing letter simply won't go in.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** Grid size, word count, word lengths and XP bonus per level. */
export const RULES: Record<Level, { w: number; h: number; words: number; len: readonly [number, number]; xp: number }> = {
  easy: { w: 7, h: 7, words: 6, len: [3, 6], xp: 0 },
  medium: { w: 8, h: 9, words: 9, len: [3, 7], xp: 20 },
  hard: { w: 10, h: 10, words: 13, len: [3, 8], xp: 40 },
}

/** Everyday words that don't belong on a children's puzzle board, even though the lists hold them. */
export const BLOCKED = new Set('cum cums sex sexy sexes damn hell kill kills killed killing drug drugs gun guns nazi bomb bombs bombing dead die died dies death beer wine booze'.split(' '))

/** A gap: a run of two or more white squares, across ('a') or down ('d'). */
export interface Slot {
  id: number
  dir: 'a' | 'd'
  /** Where it starts. */
  r: number
  c: number
  /** Its squares, as indexes `r * width + c`. */
  cells: number[]
}

export interface Board {
  level: Level
  /** The answer, one string per row, '.' for a black square. */
  rows: string[]
  w: number
  h: number
  /** Every gap: across ones top to bottom, then down ones left to right. */
  slots: Slot[]
  /** The words to place, shortest first then A–Z. */
  words: string[]
}

/** A placement in progress: the word in each filled gap, by gap id. */
export type Placed = Readonly<Record<number, string>>

/** Every run of two or more white squares, across then down. */
export function slotsOf(rows: readonly string[]): Slot[] {
  const h = rows.length, w = rows[0].length
  const white = (r: number, c: number) => r >= 0 && r < h && c >= 0 && c < w && rows[r][c] !== '.'
  const out: Slot[] = []
  for (const dir of ['a', 'd'] as const) {
    const [dr, dc] = dir === 'a' ? [0, 1] : [1, 0]
    const outer = dir === 'a' ? h : w, inner = dir === 'a' ? w : h
    for (let i = 0; i < outer; i++) for (let j = 0; j < inner; j++) {
      const r = dir === 'a' ? i : j, c = dir === 'a' ? j : i
      if (!white(r, c) || white(r - dr, c - dc)) continue
      const cells: number[] = []
      for (let k = 0; white(r + dr * k, c + dc * k); k++) cells.push((r + dr * k) * w + c + dc * k)
      if (cells.length >= 2) out.push({ id: out.length, dir, r, c, cells })
    }
  }
  return out
}

/** The word a gap holds in the answer. */
export const answerOf = (b: Pick<Board, 'rows' | 'w'>, s: Slot) => s.cells.map(i => b.rows[Math.floor(i / b.w)][i % b.w]).join('')

/** A board from its answer rows. */
export function boardFromRows(level: Level, rows: readonly string[]): Board {
  const slots = slotsOf(rows)
  const b = { rows: [...rows], w: rows[0].length, h: rows.length }
  const words = slots.map(s => answerOf(b, s)).sort((x, y) => x.length - y.length || (x < y ? -1 : 1))
  return { level, ...b, slots, words }
}

/** The letters on the grid: square index → letter, from every filled gap. */
export function lettersOn(b: Board, placed: Placed): Map<number, string> {
  const m = new Map<number, string>()
  for (const s of b.slots) { const x = placed[s.id]; if (x) s.cells.forEach((i, k) => m.set(i, x[k])) }
  return m
}

/** The squares where `word` in gap `id` would disagree with a crossing word already placed (the gap's own word aside). */
export function clashes(b: Board, placed: Placed, word: string, id: number): number[] {
  const others = { ...placed }
  delete others[id]
  const m = lettersOn(b, others)
  return b.slots[id].cells.filter((i, k) => m.has(i) && m.get(i) !== word[k])
}

/** Whether a word can go in a gap now: the right length, and no crossing letter disagrees. */
export const fits = (b: Board, placed: Placed, word: string, id: number) =>
  word.length === b.slots[id].cells.length && clashes(b, placed, word, id).length === 0

/** The gaps a word could go in now (empty, right length, no clash). */
export const gapsFor = (b: Board, placed: Placed, word: string) =>
  b.slots.filter(s => !placed[s.id] && fits(b, placed, word, s.id)).map(s => s.id)

/**
 * The gap a word goes in when it's dropped on square `i` (by a tap or a drag):
 * a gap through it that the word fits (`glow`, if given: the gaps lit up for
 * it), else an empty one of its length (to show the clash), else any of its
 * length, else any (to show the length). None on a black square.
 */
export function targetAt(b: Board, placed: Placed, word: string, i: number, glow?: ReadonlySet<number>): Slot | undefined {
  const mine = b.slots.filter(s => s.cells.includes(i))
  const lit = glow ?? new Set(gapsFor(b, placed, word))
  return mine.find(s => lit.has(s.id)) ?? mine.find(s => !placed[s.id] && s.cells.length === word.length)
    ?? mine.find(s => s.cells.length === word.length) ?? mine[0]
}

/** Which letters of the word in gap `id`, by place in the word, another placed word crosses: the squares where two words agree. */
export function crossingsIn(b: Board, placed: Placed, id: number): number[] {
  const other = new Set(b.slots.filter(s => s.id !== id && placed[s.id]).flatMap(s => s.cells))
  return b.slots[id].cells.flatMap((c, k) => (other.has(c) ? [k] : []))
}

/** The words not placed yet, in list order. */
export const unplaced = (b: Board, placed: Placed) => { const used = new Set(Object.values(placed)); return b.words.filter(w => !used.has(w)) }

/** Whether every gap holds a word. Placement keeps crossings agreeing and the answer is unique, so a full grid is solved. */
export const isSolved = (b: Board, placed: Placed) => b.slots.every(s => placed[s.id])

/**
 * A move you can be sure of now, from the words not placed yet: a gap that
 * only one of them fits, else a word that fits only one gap. Null when there is
 * none, which on these boards means a word already placed is in the wrong gap.
 */
export function sureMove(b: Board, placed: Placed): { id: number; word: string; why: 'gap' | 'word' } | null {
  const left = unplaced(b, placed)
  for (const s of b.slots) {
    if (placed[s.id]) continue
    const ws = left.filter(w => fits(b, placed, w, s.id))
    if (ws.length === 1) return { id: s.id, word: ws[0], why: 'gap' }
  }
  for (const w of left) {
    const g = gapsFor(b, placed, w)
    if (g.length === 1) return { id: g[0], word: w, why: 'word' }
  }
  return null
}

/** Solves by sure moves only. `steps` is how many it took; `ok` is false if it got stuck (the board would need a guess). */
export function solveByLogic(b: Board): { ok: boolean; steps: number } {
  const placed: Record<number, string> = {}
  let steps = 0
  for (;;) {
    if (isSolved(b, placed)) return { ok: true, steps }
    const m = sureMove(b, placed)
    if (!m) return { ok: false, steps }
    placed[m.id] = m.word
    steps++
  }
}

/** How many ways the words fill the grid, counting up to `cap`. */
export function countSolutions(b: Board, cap = 2): number {
  const placed: Record<number, string> = {}
  let n = 0
  const rec = () => {
    if (n >= cap) return
    const open = b.slots.filter(s => !placed[s.id])
    if (!open.length) { n++; return }
    const left = unplaced(b, placed)
    let best = open[0], bestWs = left.filter(w => fits(b, placed, w, best.id))
    for (const s of open.slice(1)) {
      const ws = left.filter(w => fits(b, placed, w, s.id))
      if (ws.length < bestWs.length) { best = s; bestWs = ws }
    }
    for (const w of bestWs) { placed[best.id] = w; rec(); delete placed[best.id] }
  }
  rec()
  return n
}

/** The everyday words a Fill-in board can use, by length. */
export type FillDict = Record<number, string[]>

/** Builds the Fill-in dictionary from the word files: everyday words of 3 to 8 letters, minus the blocked ones. */
export function makeFillDict(...files: WordData[]): FillDict {
  const out: Record<number, Set<string>> = {}
  for (const f of files) for (const [k, s] of Object.entries(f.common)) {
    const n = Number(k)
    if (n < 3 || n > 8 || !s) continue
    for (const w of s.split(' ')) if (/^[a-z]+$/.test(w) && !BLOCKED.has(w)) (out[n] ??= new Set()).add(w)
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]))
}

/**
 * Lays words across each other like a crossword on a `w` by `h` grid until it
 * holds `n` words, or gives up. Words never touch side by side: two words meet
 * only where they cross. Returns the answer rows trimmed to the used area.
 */
export function layout(pool: readonly string[], w: number, h: number, n: number, rng: Rng): string[] | null {
  const g: string[][] = Array.from({ length: h }, () => Array<string>(w).fill(''))
  const own: { a: boolean; d: boolean }[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => ({ a: false, d: false })))
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= h || c >= w ? '' : g[r][c])
  const used = new Set<string>()
  const crossings = (word: string, r: number, c: number, dir: 'a' | 'd') => {
    const [dr, dc] = dir === 'd' ? [1, 0] : [0, 1]
    const er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1)
    if (r < 0 || c < 0 || er >= h || ec >= w) return -1
    if (at(r - dr, c - dc) || at(er + dr, ec + dc)) return -1
    let n = 0
    for (let i = 0; i < word.length; i++) {
      const rr = r + dr * i, cc = c + dc * i, x = g[rr][cc]
      if (x) { if (x !== word[i] || own[rr][cc][dir]) return -1; n++ }
      else if (dir === 'a' ? at(rr - 1, cc) || at(rr + 1, cc) : at(rr, cc - 1) || at(rr, cc + 1)) return -1
    }
    return n
  }
  const put = (word: string, r: number, c: number, dir: 'a' | 'd') => {
    const [dr, dc] = dir === 'd' ? [1, 0] : [0, 1]
    for (let i = 0; i < word.length; i++) { g[r + dr * i][c + dc * i] = word[i]; own[r + dr * i][c + dc * i][dir] = true }
    used.add(word)
  }
  const longest = pool.filter(x => x.length === Math.max(...pool.map(y => y.length)))
  const first = pick(rng, longest)
  put(first, Math.floor(h / 2) - (rng() < 0.5 ? 1 : 0), Math.floor((w - first.length) / 2), 'a')
  for (let fails = 0; used.size < n && fails < 200;) {
    let best: { word: string; r: number; c: number; dir: 'a' | 'd'; n: number } | null = null
    for (let t = 0; t < 60; t++) {
      const word = pick(rng, pool)
      if (used.has(word)) continue
      for (let k = 0; k < 12; k++) {
        const r = Math.floor(rng() * h), c = Math.floor(rng() * w), x = g[r][c]
        if (!x) continue
        const dir = own[r][c].a ? 'd' : 'a'
        const idx = [...word].flatMap((ch, i) => (ch === x ? [i] : []))
        if (!idx.length) continue
        const i = pick(rng, idx)
        const R = dir === 'd' ? r - i : r, C = dir === 'a' ? c - i : c
        const cr = crossings(word, R, C, dir)
        if (cr > 0 && (!best || cr > best.n)) best = { word, r: R, c: C, dir, n: cr }
      }
    }
    if (best) { put(best.word, best.r, best.c, best.dir); fails = 0 } else fails++
  }
  if (used.size < n) return null
  return trim(g.map(row => row.map(x => x || '.').join('')))
}

/** Drops empty rows and columns around a grid. */
export function trim(rows: readonly string[]): string[] {
  const kept = rows.filter(r => /[a-z]/.test(r))
  const cols = [...kept[0]].map((_, c) => kept.some(r => r[c] !== '.'))
  const a = cols.indexOf(true), z = cols.lastIndexOf(true)
  return kept.map(r => r.slice(a, z + 1))
}

/**
 * Whether a board is worth dealing: at least two words share a length (so
 * placing takes thought), it has one answer, and it solves without a guess.
 */
export function fair(b: Board): boolean {
  const lens = b.words.map(w => w.length)
  if (new Set(lens).size === lens.length) return false
  return countSolutions(b) === 1 && solveByLogic(b).ok
}

/** A random fair board for the level. `avoid` is the board just played, never dealt twice in a row. */
export function generate(dict: FillDict, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { w, h, words, len: [lo, hi] } = RULES[level]
  const pool = Object.entries(dict).filter(([k]) => +k >= lo && +k <= hi).flatMap(([, ws]) => ws)
  for (let tries = 0; tries < 3000; tries++) {
    const rows = layout(pool, w, h, words, rng)
    if (!rows) continue
    const b = boardFromRows(level, rows)
    if (avoid && avoid.rows.join() === b.rows.join()) continue
    if (fair(b)) return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/** Stars: 3 with no hint, 2 with one, 1 with more. */
export const starsFor = (hints: number): 1 | 2 | 3 => (hints === 0 ? 3 : hints === 1 ? 2 : 1)

/** XP for a solved board. */
export const xpFor = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `fillin:${level}`

let loading: Promise<FillDict> | null = null
/** Loads both word files once, on first use (separate chunks, so the rest of the app stays small). */
export function loadFillin(): Promise<FillDict> {
  loading ??= Promise.all([import('../data/words.json'), import('../data/words-long.json')])
    .then(([a, b]) => makeFillDict(a.default as WordData, b.default as WordData))
  return loading
}
