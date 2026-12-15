import { boardXp } from './puzzle'
import { int, type Rng } from './rng'
import { randomTrail, touching } from './sumtrail'
import type { WordData } from './words'

/**
 * Trace (letter grid): find words by dragging through touching letters.
 * Touching includes diagonals, and a word never uses the same tile twice, so a
 * word is a path in the board's grid graph that visits no tile twice.
 *
 * Fair by construction: a board starts from an everyday six-letter word laid
 * along a random path (its "hidden word"), and the other tiles get common
 * letters. The solver then searches every path from every tile, cut short as
 * soon as its letters stop being the start of a real word (a trie), so it
 * lists every word on the board and the score is exact: the share of the
 * board's everyday words found. Any other real word still counts, as a bonus
 * word, so a player is never refused a real word.
 *
 * The word lists hold words of 3 to 6 letters, so those are the words that count.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** Board side, shortest word, how many everyday words a board holds, and the XP bonus, per level. */
export const RULES: Record<Level, { n: number; min: number; words: readonly [number, number]; xp: number }> = {
  easy: { n: 4, min: 3, words: [15, 30], xp: 0 },
  medium: { n: 4, min: 4, words: [25, 45], xp: 20 },
  hard: { n: 5, min: 4, words: [40, 70], xp: 40 },
}

/** Longest word the lists hold. */
export const MAX_LEN = 6
/** The hidden word's length. */
export const HIDDEN_LEN = 6
/** Seconds in the timed variant. */
export const TIMED_S = 180

/**
 * How often each letter fills a free tile, out of 98 (roughly the letters of
 * everyday English, as in tile word games). No Q, since no tile can follow it
 * on its own. `capOf` and `RARE` limit repeats and odd letters (see `pickLetter`).
 */
export const WEIGHTS: Record<string, number> = {
  e: 12, a: 9, i: 9, o: 8, n: 6, r: 6, t: 6, l: 4, s: 4, u: 4, d: 4, g: 3,
  b: 2, c: 2, m: 2, p: 2, f: 2, h: 2, v: 2, w: 2, y: 2, k: 1, j: 1, x: 1, z: 1,
}

/** A trie node: the next letters, and whether the letters so far are a word. */
export interface Node { next: Map<string, Node>; word?: true; common?: true }

export interface TraceDict {
  root: Node
  /** Everyday six-letter words with no Q and at most one S: one hidden word each. */
  seeds: string[]
}

/** Builds the trie of every word from the word file (the big list; everyday words marked). */
export function makeTraceDict(data: WordData): TraceDict {
  const split = (s: string | undefined) => (s ? s.split(' ') : [])
  const common = new Set(Object.values(data.common).flatMap(split))
  const all = new Set([...Object.values(data.all).flatMap(split), ...common])
  const root: Node = { next: new Map() }
  for (const w of all) {
    if (!/^[a-z]{3,}$/.test(w)) continue
    let at = root
    for (const c of w) {
      let nx = at.next.get(c)
      if (!nx) { nx = { next: new Map() }; at.next.set(c, nx) }
      at = nx
    }
    at.word = true
    if (common.has(w)) at.common = true
  }
  const seeds = [...common].filter(w => w.length === HIDDEN_LEN && /^[a-z]+$/.test(w) && !w.includes('q') && sCount(w) <= 1).sort()
  return { root, seeds }
}

const sCount = (s: string) => [...s].filter(c => c === 's').length

export interface Board {
  level: Level
  /** Board side: n × n tiles. */
  n: number
  /** The tiles row by row, one letter each. */
  letters: string
  /** Every everyday word on the board, A–Z: the words that score. */
  common: string[]
  /** Every other real word on the board, A–Z: bonus words. */
  extra: string[]
  /** One path for each word on the board, the first the search finds. */
  paths: Record<string, number[]>
  /** For each word, the tiles a path for it can start from (a bit per tile). */
  starts: Record<string, number>
  /** The everyday six-letter word the board was built around. */
  hidden: string
}

/** A path is one or more distinct tiles, each touching the one before. */
export function isPath(path: readonly number[], n: number): boolean {
  if (!path.length) return false
  if (path.some(i => !Number.isInteger(i) || i < 0 || i >= n * n)) return false
  if (new Set(path).size !== path.length) return false
  return path.every((c, k) => k === 0 || touching(path[k - 1], c, n))
}

/** The letters along a path. */
export const spell = (letters: string, path: readonly number[]) => path.map(i => letters[i]).join('')

/**
 * The drag rule: the path after the finger reaches tile `i`. Back onto the
 * tile before the last undoes the last; a tile already used or not touching
 * the last is ignored.
 */
export function extend(path: readonly number[], i: number, n: number): number[] {
  if (!path.length) return [i]
  const last = path[path.length - 1]
  if (i === last) return [...path]
  if (path.length > 1 && i === path[path.length - 2]) return path.slice(0, -1)
  if (path.includes(i) || !touching(last, i, n)) return [...path]
  return [...path, i]
}

/**
 * The solver: every word of `min` or more letters on the board. A depth-first
 * search from every tile, cut short as soon as the letters stop being the
 * start of a word, so it visits only paths that could still spell something.
 */
export function solve(d: TraceDict, letters: string, n: number, min: number): Pick<Board, 'common' | 'extra' | 'paths' | 'starts'> {
  const paths: Record<string, number[]> = {}, starts: Record<string, number> = {}
  const common = new Set<string>()
  const path: number[] = []
  const go = (i: number, node: Node, s: string) => {
    if (node.word && s.length >= min) {
      if (!paths[s]) paths[s] = [...path]
      starts[s] = (starts[s] ?? 0) | (1 << path[0])
      if (node.common) common.add(s)
    }
    for (let j = 0; j < n * n; j++) {
      if (path.includes(j) || !touching(i, j, n)) continue
      const nx = node.next.get(letters[j])
      if (!nx) continue
      path.push(j); go(j, nx, s + letters[j]); path.pop()
    }
  }
  for (let i = 0; i < n * n; i++) {
    const nx = d.root.next.get(letters[i])
    if (nx) { path.push(i); go(i, nx, letters[i]); path.pop() }
  }
  const words = Object.keys(paths).sort()
  return { common: words.filter(w => common.has(w)), extra: words.filter(w => !common.has(w)), paths, starts }
}

/** A path on the board spelling `w`, or null if there is none. */
export function findPath(letters: string, n: number, w: string): number[] | null {
  const path: number[] = []
  const go = (k: number): boolean => {
    if (k === w.length) return true
    for (let j = 0; j < n * n; j++) {
      if (letters[j] !== w[k] || path.includes(j) || (k > 0 && !touching(path[k - 1], j, n))) continue
      path.push(j)
      if (go(k + 1)) return true
      path.pop()
    }
    return false
  }
  return w && go(0) ? path : null
}

/** Rare letters: a board gets at most one of them on its free tiles. */
export const RARE = 'jkvwxyz'
/** How many of one letter a board may hold: three Es, one S, two of anything else. */
export const capOf = (c: string) => (c === 'e' ? 3 : c === 's' ? 1 : 2)

/**
 * A letter for a free tile, by `WEIGHTS`, skipping any letter the board
 * already holds `capOf` of, and any rare letter once the free tiles have one,
 * so boards don't fill up with repeats (three Is in a row) or odd letters.
 */
function pickLetter(rng: Rng, tiles: readonly string[], rareUsed: boolean): string {
  const ws = Object.entries(WEIGHTS).filter(([c]) => tiles.filter(t => t === c).length < capOf(c) && !(rareUsed && RARE.includes(c)))
  let r = rng() * ws.reduce((t, [, w]) => t + w, 0)
  for (const [c, w] of ws) { r -= w; if (r < 0) return c }
  /* v8 ignore next */
  return 'e'
}

/**
 * The board for some letters on a level: the solver's word lists, with `hidden`
 * as its hidden word. The side comes from the letters (n × n of them), so a
 * smaller board (the How to play's 3 × 3) can be played by a level's rules.
 */
export function boardFor(d: TraceDict, level: Level, letters: string, hidden: string): Board {
  const n = Math.round(Math.sqrt(letters.length))
  return { level, n, letters, hidden, ...solve(d, letters, n, RULES[level].min) }
}

/**
 * A random board for the level: an everyday six-letter word laid along a
 * random path, the other tiles filled by `pickLetter`, kept if its count of everyday words is in the level's range. `avoid`
 * is the board just played, never dealt twice in a row.
 */
export function generate(d: TraceDict, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { n, words: [lo, hi] } = RULES[level]
  for (let tries = 0; tries < 3000; tries++) {
    const hidden = d.seeds[int(rng, 0, d.seeds.length - 1)]
    if (avoid && avoid.hidden === hidden) continue
    const trail = randomTrail(rng, HIDDEN_LEN, n)
    const tiles: string[] = Array(n * n).fill('')
    trail.forEach((i, k) => { tiles[i] = hidden[k] })
    let rare = false
    for (let i = 0; i < n * n; i++) if (!tiles[i]) { tiles[i] = pickLetter(rng, tiles, rare); rare ||= RARE.includes(tiles[i]) }
    const b = boardFor(d, level, tiles.join(''), hidden)
    if (b.common.length >= lo && b.common.length <= hi) return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/** What a lifted path turns out to be. */
export type Check = 'path' | 'short' | 'long' | 'found' | 'common' | 'bonus' | 'word'

/** Checks a traced path against the board and the words found so far (everyday and bonus). */
export function check(board: Board, found: readonly string[], path: readonly number[]): Check {
  if (!isPath(path, board.n)) return 'path'
  const w = spell(board.letters, path)
  if (w.length < RULES[board.level].min) return 'short'
  if (w.length > MAX_LEN) return 'long'
  if (found.includes(w)) return 'found'
  if (board.common.includes(w)) return 'common'
  if (board.extra.includes(w)) return 'bonus'
  return 'word'
}

/** Stars: 1 at Halfway, 2 at Sharp, 3 for every word (2 at most with the last hint), as in Hive. */
export { STAGES, stageOf, needFor, starsFor, lengthsLeft } from './hive'

/** XP for a finished board: the usual board XP once Halfway is reached, else 10 for playing. */
export const xpFor = (level: Level, stars: number) => (stars ? boardXp(RULES[level].xp, stars) : 10)

/** Endings the results screen groups words by, longest first so -est wins over -es and -s. */
export const ENDINGS = ['ing', 'est', 'ed', 'er', 'es', 'en', 'ly', 'le', 'al', 'y', 's'] as const

/**
 * The after-game reveal: every everyday word grouped by a shared ending (a
 * word joins the first ending it has, with at least two letters before it, so
 * short words like FILED and FILES group), biggest groups first and "other"
 * last. Groups of one join "other".
 */
export function byEnding(words: readonly string[]): { ending: string; words: string[] }[] {
  const groups = new Map<string, string[]>()
  for (const w of words) {
    const e = ENDINGS.find(x => w.endsWith(x) && w.length - x.length >= 2) ?? 'other'
    groups.set(e, [...(groups.get(e) ?? []), w])
  }
  const other: string[] = []
  const out: { ending: string; words: string[] }[] = []
  for (const [e, ws] of groups) {
    if (e === 'other' || ws.length < 2) other.push(...ws)
    else out.push({ ending: e, words: ws })
  }
  out.sort((a, b) => b.words.length - a.words.length || (a.ending < b.ending ? -1 : 1))
  if (other.length) out.push({ ending: 'other', words: other.sort() })
  return out
}

/** Hint 2: the tile where the most words left can start, and how many. Ties go to the first tile. Null when none are left. */
export function hotStart(board: Board, left: readonly string[]): { tile: number; count: number } | null {
  let best: { tile: number; count: number } | null = null
  for (let i = 0; i < board.n * board.n; i++) {
    const count = left.filter(w => board.starts[w] & (1 << i)).length
    if (count && (!best || count > best.count)) best = { tile: i, count }
  }
  return best
}

/** Hint 3: one word left, shortest then A–Z, with the first half of its path. Null when none are left. */
export function halfPath(board: Board, left: readonly string[]): { word: string; path: number[] } | null {
  const w = [...left].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0]
  if (!w) return null
  return { word: w, path: board.paths[w].slice(0, Math.ceil(w.length / 2)) }
}

/** The after-game "hot tiles": for each tile, how many everyday words' paths go through it. */
export function heat(board: Board): number[] {
  const h: number[] = Array(board.n * board.n).fill(0)
  for (const w of board.common) for (const i of board.paths[w]) h[i]++
  return h
}

/** The session tag for a board: its level, and `:3m` for the timed variant. */
export const levelKey = (level: Level, timed = false) => `trace:${level}${timed ? ':3m' : ''}`
/** Where the most words found in a timed game on a level is kept. */
export const timedBestKey = (level: Level) => `trace-3m:${level}`

let loading: Promise<TraceDict> | null = null
/** Loads the word file once, on first use (its own chunk, so the rest of the app stays small). */
export function loadTrace(): Promise<TraceDict> {
  loading ??= import('../data/words.json').then(m => makeTraceDict(m.default as WordData))
  return loading
}
