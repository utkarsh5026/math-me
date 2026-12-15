import { boardXp } from './puzzle'
import type { Rng } from './rng'
import type { WordData } from './words'

/**
 * Hive (seven letters): make as many words as you can from seven letters.
 * Every word has 4 or more letters and uses the middle letter; letters can be
 * used again.
 *
 * Fair by construction: a board starts from an everyday word with exactly
 * seven different letters (its "seven"), so every board has a word that uses
 * them all. The solver then lists every word the board holds, so the score is
 * exact: the share of the board's everyday words found. Any other real word
 * from the big list still counts, as a bonus word, so a player is never
 * refused a real word, and never needs an odd one to score in full.
 *
 * Boards never use S, so plurals don't fill a board with near-copies.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** How many everyday words a board holds, and the XP bonus, per level. Harder boards are bigger. */
export const RULES: Record<Level, { words: readonly [number, number]; xp: number }> = {
  easy: { words: [12, 20], xp: 0 },
  medium: { words: [21, 32], xp: 20 },
  hard: { words: [33, 50], xp: 40 },
}

/** Shortest word a board accepts. */
export const MIN_LEN = 4
/** The letter no board uses. */
export const BANNED = 's'

export interface Board {
  level: Level
  /** The seven letters, A–Z. */
  letters: string
  /** The middle letter, one of `letters`, in every word. */
  centre: string
  /** Every everyday word on the board, A–Z: the words that score. */
  common: string[]
  /** Every other real word on the board, A–Z: bonus words. */
  extra: string[]
}

/** A bit for each letter a word uses (a = 1, b = 2, c = 4...). */
export function maskOf(w: string): number {
  let m = 0
  for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97)
  return m
}

/** How many different letters a mask holds. */
export function bits(m: number): number {
  let n = 0
  for (; m; m &= m - 1) n++
  return n
}

/** Whether a word uses all seven letters of its board. */
export const isSeven = (w: string) => bits(maskOf(w)) === 7

/** The words a Hive board can be built from: every word of 4+ letters without S, with its letter mask. */
export interface HiveDict {
  words: { w: string; m: number; common: boolean }[]
  /** Letter sets of the everyday words with exactly seven different letters: one board seed each. */
  seeds: number[]
}

/** Builds the Hive dictionary from the word files (short and long lists, same shape). */
export function makeHiveDict(...files: WordData[]): HiveDict {
  const common = new Set<string>()
  const all = new Set<string>()
  const split = (s: string | undefined) => (s ? s.split(' ') : [])
  for (const f of files) {
    for (const s of Object.values(f.common)) for (const w of split(s)) common.add(w)
    for (const s of Object.values(f.all)) for (const w of split(s)) all.add(w)
  }
  for (const w of common) all.add(w)
  const ok = (w: string) => w.length >= MIN_LEN && /^[a-z]+$/.test(w) && !w.includes(BANNED)
  const words = [...all].filter(ok).sort().map(w => ({ w, m: maskOf(w), common: common.has(w) }))
  const seeds = [...new Set(words.filter(x => x.common && bits(x.m) === 7).map(x => x.m))].sort((a, b) => a - b)
  return { words, seeds }
}

/** The letters of a mask, A–Z. */
export const lettersOf = (m: number) => [...'abcdefghijklmnopqrstuvwxyz'].filter((_, i) => m & (1 << i)).join('')

/** The solver: every word on a board, split into everyday and bonus words. */
export function boardFor(dict: HiveDict, level: Level, letters: string, centre: string): Board {
  const m = maskOf(letters), c = maskOf(centre)
  const common: string[] = [], extra: string[] = []
  for (const x of dict.words) if ((x.m & ~m) === 0 && (x.m & c)) (x.common ? common : extra).push(x.w)
  return { level, letters: lettersOf(m), centre, common, extra }
}

/**
 * A random board for the level: a random seven-letter set with a random middle
 * letter, kept if its count of everyday words is in the level's range. `avoid`
 * is the board just played, never dealt twice in a row.
 */
export function generate(dict: HiveDict, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const [lo, hi] = RULES[level].words
  for (let tries = 0; tries < 2000; tries++) {
    const m = dict.seeds[Math.floor(rng() * dict.seeds.length)]
    const letters = lettersOf(m)
    const centre = letters[Math.floor(rng() * 7)]
    if (avoid && avoid.letters === letters && avoid.centre === centre) continue
    const b = boardFor(dict, level, letters, centre)
    if (b.common.length >= lo && b.common.length <= hi) return b
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/** What a typed word turns out to be. */
export type Check = 'short' | 'centre' | 'letters' | 'found' | 'common' | 'bonus' | 'word'

/** Checks a word against the board and the words found so far (everyday and bonus). */
export function check(board: Board, found: readonly string[], w: string): Check {
  if (w.length < MIN_LEN) return 'short'
  if ((maskOf(w) & ~maskOf(board.letters)) !== 0) return 'letters'
  if (!w.includes(board.centre)) return 'centre'
  if (found.includes(w)) return 'found'
  if (board.common.includes(w)) return 'common'
  if (board.extra.includes(w)) return 'bonus'
  return 'word'
}

/** Stages on the way to every everyday word: the share of them that reaches each. */
export const STAGES = [
  { at: 0, name: 'Just started' },
  { at: 0.25, name: 'Warming up' },
  { at: 0.5, name: 'Halfway' },
  { at: 0.75, name: 'Sharp' },
  { at: 1, name: 'Every word' },
] as const

/** The stage reached with `n` of `total` everyday words found. */
export function stageOf(n: number, total: number): number {
  let s = 0
  STAGES.forEach((x, i) => { if (n >= Math.ceil(x.at * total)) s = i })
  return s
}

/** How many words reach a stage on a board. */
export const needFor = (stage: number, total: number) => Math.ceil(STAGES[stage].at * total)

/** Stars: 1 at Halfway, 2 at Sharp, 3 for every word (2 at most with the last hint). None below Halfway. */
export function starsFor(stage: number, helped: boolean): 0 | 1 | 2 | 3 {
  const s = stage >= 4 ? 3 : stage === 3 ? 2 : stage === 2 ? 1 : 0
  return (helped ? Math.min(s, 2) : s) as 0 | 1 | 2 | 3
}

/** XP for a finished board: the usual board XP once Halfway is reached, else 10 for playing. */
export const xpFor = (level: Level, stars: number) => (stars ? boardXp(RULES[level].xp, stars) : 10)

/** Hint 1: the words left, counted by length, shortest first. */
export function lengthsLeft(left: readonly string[]): [number, number][] {
  const by = new Map<number, number>()
  for (const w of left) by.set(w.length, (by.get(w.length) ?? 0) + 1)
  return [...by].sort((a, b) => a[0] - b[0])
}

/** Hint 2: the words left, counted by their first two letters, A–Z. */
export function startsLeft(left: readonly string[]): [string, number][] {
  const by = new Map<string, number>()
  for (const w of left) by.set(w.slice(0, 2), (by.get(w.slice(0, 2)) ?? 0) + 1)
  return [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))
}

/** Hint 3: one word left, shortest then A–Z, with its first half shown ("TAC__"). Null when none are left. */
export function halfWord(left: readonly string[]): { word: string; shown: string } | null {
  const w = [...left].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0]
  if (!w) return null
  const k = Math.ceil(w.length / 2)
  return { word: w, shown: w.slice(0, k) + '_'.repeat(w.length - k) }
}

/** Endings the results screen groups words by, longest first so -tion wins over -ion. */
export const ENDINGS = ['tion', 'ing', 'ent', 'ate', 'ion', 'ice', 'er', 'ed', 'le', 'al', 'ly', 'y'] as const

/**
 * The after-game reveal: every everyday word grouped by a shared ending (a word
 * joins the first ending it has, with at least three letters before it), the
 * biggest groups first and "other" last. Groups of one join "other".
 */
export function byEnding(words: readonly string[]): { ending: string; words: string[] }[] {
  const groups = new Map<string, string[]>()
  for (const w of words) {
    const e = ENDINGS.find(x => w.endsWith(x) && w.length - x.length >= 3) ?? 'other'
    groups.set(e, [...(groups.get(e) ?? []), w])
  }
  const other = groups.get('other') ?? []
  const out: { ending: string; words: string[] }[] = []
  for (const [e, ws] of groups) {
    if (e === 'other') continue
    if (ws.length < 2) other.push(...ws)
    else out.push({ ending: e, words: ws })
  }
  out.sort((a, b) => b.words.length - a.words.length || (a.ending < b.ending ? -1 : 1))
  if (other.length) out.push({ ending: 'other', words: other.sort() })
  return out
}

/** The session tag that marks which level a board was on. */
export const levelKey = (level: Level) => `hive:${level}`

let loading: Promise<HiveDict> | null = null
/** Loads both word files once, on first use (separate chunks, so the rest of the app stays small). */
export function loadHive(): Promise<HiveDict> {
  loading ??= Promise.all([import('../data/words.json'), import('../data/words-long.json')])
    .then(([a, b]) => makeHiveDict(a.default as WordData, b.default as WordData))
  return loading
}
