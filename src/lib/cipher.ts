import { boardXp } from './puzzle'
import { shuffle, type Rng } from './rng'
import type { WordData } from './words'
import { BLOCKED } from './fillin'

/**
 * Cipher: crack a short saying where every letter was swapped for another.
 * Tap a scrambled letter, then the real letter it stands for; every copy of it
 * fills at once. A few letters are given from the start.
 *
 * Fair by construction. Every word in every saying is an everyday word (on the
 * common word list, or a short word like A, IS or OF), and each saying comes
 * with the letters that must be given for it to have exactly one answer in
 * everyday words. cipher.test.ts proves that with an exact solver: with those
 * letters given, only one way of swapping the letters back turns every word
 * into an everyday word. Because a letter's swap is the same everywhere, that
 * property belongs to the saying, not to the key, so any key deals a fair board.
 *
 * Levels change how much help the board gives, never the rules: Easy gives 3
 * letters and a topic and always has an A, I or THE to start from; Medium
 * gives 2 letters and a topic; Hard gives 1 letter (only where the saying
 * needs it for one answer, a random one otherwise) and no topic.
 */

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** Letters given from the start, whether the topic shows, and the XP bonus, per level. */
export const RULES: Record<Level, { given: number; topic: boolean; xp: number }> = {
  easy: { given: 3, topic: true, xp: 0 },
  medium: { given: 2, topic: true, xp: 20 },
  hard: { given: 1, topic: false, xp: 40 },
}

export interface Saying {
  /** Upper case, words split by single spaces, letters only. */
  text: string
  level: Level
  /** A few words for the topic tag: "A saying about {topic}". */
  topic: string
  /** One line on what it means, shown after it is cracked. */
  meaning: string
  /** Plain letters that must be given so the saying has exactly one answer ('' when none are needed). */
  key: string
}

/** The sayings, by level. Every one is a well-known, public-domain proverb or saying. */
export const SAYINGS: readonly Saying[] = [
  // Easy: always an A, I or THE to start from.
  { level: 'easy', text: 'A FRIEND IN NEED IS A FRIEND INDEED', topic: 'friends', key: 'S', meaning: 'A real friend is the one who helps when you’re in trouble.' },
  { level: 'easy', text: 'WHERE THERE IS A WILL THERE IS A WAY', topic: 'trying hard', key: 'SY', meaning: 'If you really want something, you’ll find a way to do it.' },
  { level: 'easy', text: 'A PENNY SAVED IS A PENNY EARNED', topic: 'money', key: 'IS', meaning: 'Money you don’t spend is as good as money you earn.' },
  { level: 'easy', text: 'SLOW AND STEADY WINS THE RACE', topic: 'patience', key: 'CRW', meaning: 'Calm, steady work beats rushing.' },
  { level: 'easy', text: 'HOME IS WHERE THE HEART IS', topic: 'home', key: 'IMS', meaning: 'Home is wherever the people you love are.' },
  { level: 'easy', text: 'THE BEST THINGS IN LIFE ARE FREE', topic: 'what matters', key: 'BGL', meaning: 'Love, friends and fun don’t cost anything.' },
  { level: 'easy', text: 'A BIRD IN THE HAND IS WORTH TWO IN THE BUSH', topic: 'choices', key: 'E', meaning: 'Something you already have beats something better you might not get.' },
  { level: 'easy', text: 'A FRIEND TO ALL IS A FRIEND TO NONE', topic: 'friends', key: 'T', meaning: 'Someone who sides with everyone can’t be counted on by anyone.' },
  { level: 'easy', text: 'EVERY CLOUD HAS A SILVER LINING', topic: 'hope', key: 'HU', meaning: 'Even a bad time has something good in it.' },
  { level: 'easy', text: 'TWO WRONGS DO NOT MAKE A RIGHT', topic: 'fairness', key: 'KM', meaning: 'Doing something bad back doesn’t fix the first bad thing.' },
  { level: 'easy', text: 'A CHANGE IS AS GOOD AS A REST', topic: 'taking a break', key: 'CIR', meaning: 'Doing something different can refresh you as much as resting.' },
  { level: 'easy', text: 'ONE STEP AT A TIME', topic: 'big jobs', key: 'AMN', meaning: 'Break a big job into small parts and do them in turn.' },
  { level: 'easy', text: 'A LITTLE GOES A LONG WAY', topic: 'small things', key: 'GWY', meaning: 'A small amount of something can do a lot of good.' },
  { level: 'easy', text: 'THE SKY IS THE LIMIT', topic: 'dreams', key: 'HKL', meaning: 'There’s no end to what you can do.' },
  // Medium.
  { level: 'medium', text: 'TWO HEADS ARE BETTER THAN ONE', topic: 'teamwork', key: 'BD', meaning: 'Two people thinking together can solve more than one alone.' },
  { level: 'medium', text: 'BETTER LATE THAN NEVER', topic: 'time', key: 'LV', meaning: 'Doing something late is better than not doing it at all.' },
  { level: 'medium', text: 'MONEY DOES NOT GROW ON TREES', topic: 'money', key: 'GM', meaning: 'Money takes work to get, so spend it with care.' },
  { level: 'medium', text: 'DO NOT PUT ALL YOUR EGGS IN ONE BASKET', topic: 'risk', key: 'PY', meaning: 'Spread your chances so one failure can’t ruin everything.' },
  { level: 'medium', text: 'GREAT MINDS THINK ALIKE', topic: 'ideas', key: 'DM', meaning: 'Said when two people have the same idea at once.' },
  { level: 'medium', text: 'IT IS NEVER TOO LATE TO LEARN', topic: 'learning', key: 'SV', meaning: 'You can pick up something new at any age.' },
  { level: 'medium', text: 'EVERY LITTLE BIT HELPS', topic: 'helping', key: 'BR', meaning: 'Even a small effort adds up.' },
  { level: 'medium', text: 'BETTER TO BE SAFE THAN SORRY', topic: 'care', key: 'FS', meaning: 'Taking care now beats being sorry later.' },
  { level: 'medium', text: 'LEARN TO WALK BEFORE YOU RUN', topic: 'learning', key: 'TW', meaning: 'Get the basics right before trying the hard part.' },
  // Hard: one letter given and no topic.
  { level: 'hard', text: 'GOOD THINGS COME TO THOSE WHO WAIT', topic: 'patience', key: 'M', meaning: 'Being patient often pays off.' },
  { level: 'hard', text: 'ALL GOOD THINGS MUST COME TO AN END', topic: 'endings', key: '', meaning: 'Even the best times don’t last forever.' },
  { level: 'hard', text: 'FIRST THINGS FIRST', topic: 'what to do next', key: 'G', meaning: 'Do the most important thing before anything else.' },
  { level: 'hard', text: 'SAFETY FIRST', topic: 'care', key: 'F', meaning: 'Make sure nobody gets hurt before doing anything else.' },
  { level: 'hard', text: 'STRIKE WHILE THE IRON IS HOT', topic: 'timing', key: 'K', meaning: 'Act while the chance is there.' },
]

/** The usual order of letters in English, most common first: hint 1 shows it beside the board's own counts. */
export const ENGLISH_ORDER = 'ETAOINSHRDLU'

/** Real words of one and two letters, which the word list (3 to 6 letters) leaves out. */
export const SHORT_WORDS: readonly string[] = 'a i am an as at be by do go he hi if in is it me my no of oh ok on or so to up us we'.split(' ')

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const isLetter = (c: string) => c >= 'A' && c <= 'Z'

/**
 * A key: the code letter for each plain letter, A to Z, as a 26-letter string.
 * Every letter swaps to a different one (no letter stands for itself).
 */
export function makeKey(rng: Rng = Math.random): string {
  for (;;) {
    const k = shuffle(rng, [...ALPHABET])
    if (k.every((c, i) => c !== ALPHABET[i])) return k.join('')
  }
}

/** A saying in code: each letter swapped by `key`, spaces kept. */
export const encode = (text: string, key: string) => [...text].map(c => (isLetter(c) ? key[c.charCodeAt(0) - 65] : c)).join('')

export interface Board {
  level: Level
  saying: Saying
  /** The saying in code, upper case. */
  code: string
  /** The real letter behind each code letter on the board. */
  truth: Record<string, string>
  /** Code letters given from the start. */
  given: string[]
  /** Each code letter once, in reading order. */
  order: string[]
}

/** The board for a saying and a key, with these plain letters given. */
export function boardFrom(saying: Saying, key: string, givenPlain: readonly string[]): Board {
  const code = encode(saying.text, key)
  const truth: Record<string, string> = {}
  ;[...saying.text].forEach((p, i) => { if (isLetter(p)) truth[code[i]] = p })
  const order = [...new Set([...code].filter(isLetter))]
  const toCode = (p: string) => key[p.charCodeAt(0) - 65]
  return { level: saying.level, saying, code, truth, given: givenPlain.map(toCode), order }
}

/** The sayings at a level. */
export const sayingsAt = (level: Level) => SAYINGS.filter(s => s.level === level)

/**
 * Deals a board: a saying at the level (not the one just played, if there is a
 * choice), a fresh key, and the given letters: the saying's key letters, then
 * random others up to the level's count.
 */
export function generate(level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const pool = sayingsAt(level)
  // Skip the saying just played: pick among the others, then step over its place.
  const skip = avoid ? pool.findIndex(s => s.text === avoid.saying.text) : -1
  let i = Math.floor(rng() * (pool.length - (skip >= 0 ? 1 : 0)))
  if (skip >= 0 && i >= skip) i++
  const saying = pool[i]
  const must = [...saying.key]
  const others = shuffle(rng, [...new Set([...saying.text].filter(c => isLetter(c) && !must.includes(c)))])
  const given = [...must, ...others].slice(0, Math.max(RULES[level].given, must.length))
  return boardFrom(saying, makeKey(rng), given)
}

/** A player's letters so far: the real letter they named for each code letter. */
export type Guess = Record<string, string>

/** The guess a board starts with: just its given letters. */
export const startGuess = (b: Board): Guess => Object.fromEntries(b.given.map(c => [c, b.truth[c]]))

/**
 * Names `plain` as the real letter behind code letter `c`. A real letter can
 * stand for only one code letter, so if another letter had it, that one is
 * cleared. Letters in `locked` (given, or shown by a hint) can't change, and
 * neither can a real letter one of them already uses: then nothing changes.
 */
export function place(guess: Guess, c: string, plain: string, locked: readonly string[]): Guess {
  if (locked.includes(c)) return guess
  if (locked.some(l => guess[l] === plain)) return guess
  const next: Guess = {}
  for (const [k, v] of Object.entries(guess)) if (v !== plain) next[k] = v
  next[c] = plain
  return next
}

/** Takes back the letter named for code letter `c` (unless it is locked). */
export function clearLetter(guess: Guess, c: string, locked: readonly string[]): Guess {
  if (locked.includes(c) || !(c in guess)) return guess
  const next = { ...guess }
  delete next[c]
  return next
}

/** Whether every code letter on the board has a letter named. */
export const isFull = (b: Board, g: Guess) => b.order.every(c => g[c])

/** Whether the saying is cracked: every code letter has its real letter. */
export const isSolved = (b: Board, g: Guess) => b.order.every(c => g[c] === b.truth[c])

/** How many times each code letter appears on the board. */
export function countsOf(b: Board): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of b.code) if (isLetter(c)) out[c] = (out[c] ?? 0) + 1
  return out
}

/** The board's code letters, most used first (A to Z on a tie): hint 1's chart. */
export function byCount(b: Board): string[] {
  const n = countsOf(b)
  return [...b.order].sort((x, y) => n[y] - n[x] || x.localeCompare(y))
}

/** The code letters that come next for the keyboard's arrows and after naming a letter: the next open one in reading order. */
export function nextOpen(b: Board, g: Guess, from: string | null): string | null {
  const i = from ? b.order.indexOf(from) : -1
  for (let k = 1; k <= b.order.length; k++) {
    const c = b.order[(i + k + b.order.length) % b.order.length]
    if (!g[c]) return c
  }
  return null
}

// ---------- Everyday words and the exact solver ----------

/** The words a saying's answer may use: the short words plus every everyday word of 3 to 6 letters (blocked words left out). */
export function everyday(data: WordData): Set<string> {
  const out = new Set(SHORT_WORDS)
  for (const s of Object.values(data.common)) for (const w of s.split(' ')) if (/^[a-z]+$/.test(w) && !BLOCKED.has(w)) out.add(w)
  return out
}

/** A word's letter pattern: "noon" and "deed" are both 0,1,1,0. Two words can swap into each other only if their patterns match. */
export const patternOf = (w: string) => { const m = new Map<string, number>(); return [...w].map(c => m.get(c) ?? (m.set(c, m.size), m.size - 1)).join(',') }

/** Words grouped by letter pattern, for the solver. */
export function byPattern(words: Iterable<string>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const w of words) { const p = patternOf(w), l = out.get(p); if (l) l.push(w); else out.set(p, [w]) }
  return out
}

/**
 * Every way (up to `limit`) of reading the code words `code` (lower case) as
 * words in `dict`, with one real letter per code letter, never two code
 * letters for one real letter, and the letters in `fixed` already known.
 * Exact backtracking: it tries the word with the most letters already known
 * first, so a search is quick, but it never skips a possibility.
 */
export function decodings(code: readonly string[], dict: Map<string, string[]>, fixed: Record<string, string> = {}, limit = Infinity): Record<string, string>[] {
  const words = [...new Set(code)]
  const out: Record<string, string>[] = []
  const map = new Map(Object.entries(fixed))
  const used = new Set(map.values())
  const known = (w: string) => [...new Set(w)].filter(c => map.has(c)).length
  const rec = (rest: string[]) => {
    if (!rest.length) { out.push(Object.fromEntries(map)); return }
    let pick = 0
    for (let i = 1; i < rest.length; i++) {
      const a = rest[i], b = rest[pick]
      if (known(a) > known(b) || (known(a) === known(b) && new Set(a).size > new Set(b).size)) pick = i
    }
    const w = rest[pick]
    const left = rest.filter((_, i) => i !== pick)
    for (const cand of dict.get(patternOf(w)) ?? []) {
      const added: string[] = []
      let ok = true
      for (let i = 0; i < w.length; i++) {
        const a = w[i], b = cand[i], m = map.get(a)
        if (m !== undefined) { if (m !== b) { ok = false; break } }
        else if (used.has(b)) { ok = false; break }
        else { map.set(a, b); used.add(b); added.push(a) }
      }
      if (ok) rec(left)
      for (const a of added) { used.delete(map.get(a)!); map.delete(a) }
      if (out.length >= limit) return
    }
  }
  rec(words)
  return out
}

/** Whether a saying, with its key letters given, reads as everyday words in exactly one way. */
export function uniqueWith(text: string, given: readonly string[], dict: Map<string, string[]>): boolean {
  // The saying itself works as its own code: any other reading of it is another everyday-word saying with the same pattern.
  const fixed = Object.fromEntries(given.map(c => [c.toLowerCase(), c.toLowerCase()]))
  return decodings(text.toLowerCase().split(' '), dict, fixed, 2).length === 1
}

// ---------- Hints ----------

/**
 * Hint 2, where to look: the word not yet right with the fewest everyday words
 * that fit it, counting only letters that are certain (given or shown by a
 * hint). Ties go to the shorter word, then the earlier one. Returns its index
 * in the saying and how many words fit, or null when every word is right.
 */
export function lookWord(b: Board, g: Guess, locked: readonly string[], dict: Map<string, string[]>): { word: number; fits: number } | null {
  const words = b.code.split(' ')
  const sure = new Map(locked.map(c => [c, b.truth[c].toLowerCase()]))
  const usedSure = new Set(sure.values())
  let best: { word: number; fits: number } | null = null
  words.forEach((w, i) => {
    if ([...w].every(c => g[c] === b.truth[c])) return
    const fits = (dict.get(patternOf(w)) ?? []).filter(cand => [...w].every((c, k) => {
      const s = sure.get(c)
      return s !== undefined ? cand[k] === s : !usedSure.has(cand[k])
    })).length
    if (!best || fits < best.fits || (fits === best.fits && w.length < words[best.word].length)) best = { word: i, fits }
  })
  return best
}

/** Hint 3, one letter: the most used code letter that isn't right yet and isn't locked. */
export const freeLetter = (b: Board, g: Guess, locked: readonly string[]) =>
  byCount(b).find(c => g[c] !== b.truth[c] && !locked.includes(c)) ?? null

// ---------- Scoring ----------

/** Stars: 3 with no hints, 2 after hint 1 or 2, 1 once hint 3 gave a letter. */
export const starsFor = (hints: number): 1 | 2 | 3 => (hints === 0 ? 3 : hints < 3 ? 2 : 1)

/** XP for a cracked saying. */
export const xpFor = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a saying was on. */
export const levelKey = (level: Level) => `cipher:${level}`

/** A saying in sentence case, for the end screen: "A friend in need is a friend indeed". */
export const sentence = (text: string) => text.charAt(0) + text.slice(1).toLowerCase()

let loading: Promise<Map<string, string[]>> | null = null
/** Loads the everyday words once, grouped by pattern (a separate chunk, so the rest of the app stays small). */
export function loadCipher(): Promise<Map<string, string[]>> {
  loading ??= import('../data/words.json').then(m => byPattern(everyday(m.default as WordData)))
  return loading
}
