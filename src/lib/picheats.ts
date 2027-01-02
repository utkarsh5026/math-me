import { boardXp, starsFor } from './puzzle'
import type { Dict, WordLength } from './words'
import { shuffle, type Rng } from './rng'

export { starsFor }

/**
 * Pi cheats: guess Pi's secret word from a small table of words. Pi answers
 * with how many letters of your guess sit in the right spot (CAKE vs LANE: A
 * and E, so 2). Pi never holds one word: after every answer it may swap to any
 * word that still fits every answer so far, so it never lies, but it always
 * answers with the group of words that keeps you guessing longest. You win by
 * cornering it, one word left, and guessing that word.
 *
 * Any word on the table may be guessed, even one already ruled out: a word
 * that is out can still split the rest. Par is the exact fewest guesses that
 * corner Pi whatever it does, found by minimax over every subset of the table
 * (a bitmask), so it can't be beaten and Pi's play is perfect.
 *
 * A set of words still in play is a bitmask over the board's words (bit i is
 * word i).
 */

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/**
 * Word length, how many words are on the table, the par range and the XP
 * bonus per level. `near` is how many letters each word shares in place with
 * the board's seed word, so a table reads as one family (CAKE, LAKE, TAKE...)
 * and Pi's answers vary.
 */
export const RULES: Record<Level, { len: WordLength; words: number; near: number; par: readonly [number, number]; xp: number }> = {
  Easy: { len: 3, words: 6, near: 1, par: [3, 4], xp: 0 },
  Medium: { len: 4, words: 8, near: 2, par: [4, 5], xp: 20 },
  Hard: { len: 5, words: 10, near: 3, par: [5, 6], xp: 40 },
}

/** How many letters of `a` and `b` sit in the same spot. */
export function score(a: string, b: string): number {
  let n = 0
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) n++
  return n
}

/** Every word in a set, in board order. */
export const wordsIn = (words: readonly string[], mask: number) => words.filter((_, i) => mask & (1 << i))
/** How many words a set holds. */
export function count(mask: number): number { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n }
/** The set of every word on a table of `n`. */
export const full = (n: number) => (1 << n) - 1

/** One jar: Pi's answer and the words in play that would get it. */
export interface Jar { f: number; mask: number }

/**
 * The words in `mask` grouped by what Pi answers to guess `g` (an index into
 * `words`), smallest answer first. Empty jars are left out.
 */
export function jars(words: readonly string[], mask: number, g: number): Jar[] {
  const by = new Map<number, number>()
  words.forEach((w, i) => { if (mask & (1 << i)) { const f = score(words[g], w); by.set(f, (by.get(f) ?? 0) | (1 << i)) } })
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([f, m]) => ({ f, mask: m }))
}

/**
 * The exact solver for one table: `cost(mask)` is the fewest guesses that
 * corner Pi from the words in `mask`, counting the last guess that names its
 * word, whatever Pi answers. `value(mask, g)` is the same after guessing `g`
 * first. Both are memoized, so a whole game costs at most one pass over the
 * table's subsets.
 */
export function solver(words: readonly string[]) {
  const len = words[0].length
  const memo = new Map<number, number>()
  const value = (mask: number, g: number): number => {
    const js = jars(words, mask, g)
    // A guess that leaves every word in one jar (and doesn't name the last word) teaches nothing.
    if (js.length === 1 && js[0].f !== len) return Infinity
    return 1 + Math.max(...js.map(j => (j.f === len ? 0 : cost(j.mask))))
  }
  const cost = (mask: number): number => {
    if (count(mask) === 1) return 1
    const hit = memo.get(mask)
    if (hit !== undefined) return hit
    let best = Infinity
    for (let g = 0; g < words.length; g++) best = Math.min(best, value(mask, g))
    memo.set(mask, best)
    return best
  }
  /** Every guess that keeps par from `mask`, in board order. */
  const best = (mask: number) => words.map((_, g) => g).filter(g => value(mask, g) === cost(mask))
  return { cost, value, best }
}
export type Solver = ReturnType<typeof solver>

/**
 * Pi's answer to guess `g` from the words in `mask`: the jar that keeps you
 * guessing longest; among those, the fullest; among those, any (by `rng`).
 * Pi names your word (the full answer) only when it is the last one left,
 * because any other jar costs you at least one more guess.
 */
export function answer(words: readonly string[], s: Solver, mask: number, g: number, rng: Rng = Math.random): Jar {
  const len = words[0].length
  const js = jars(words, mask, g)
  const worth = (j: Jar) => (j.f === len ? 0 : s.cost(j.mask))
  const top = Math.max(...js.map(worth))
  const longest = js.filter(j => worth(j) === top)
  const most = Math.max(...longest.map(j => count(j.mask)))
  const pickFrom = longest.filter(j => count(j.mask) === most)
  return pickFrom[Math.floor(rng() * pickFrom.length)]
}

/**
 * The word Pi holds after an answer that leaves `kept`: the same one if it
 * still fits, otherwise any word in `kept` (a swap). Pi's word only matters
 * for the show; the game is decided by the sets.
 */
export function holdAfter(held: number, kept: number, rng: Rng = Math.random): number {
  if (kept & (1 << held)) return held
  const options = [...Array(32).keys()].filter(i => kept & (1 << i))
  return options[Math.floor(rng() * options.length)]
}

export interface Board { level: Level; words: string[]; par: number }

/**
 * A random table for the level: a seed word and a family of everyday words
 * that share at least `near` letters in place with it, kept only when par is
 * in the level's range. `avoid` is the board just played, never dealt twice
 * in a row.
 */
export function generate(dict: Dict, level: Level, rng: Rng = Math.random, avoid?: Board): Board {
  const { len, words: k, near, par: [lo, hi] } = RULES[level]
  if (dict.len !== len) throw new Error(`level ${level} needs ${len}-letter words, got ${dict.len}`)
  const common = dict.common
  for (let tries = 0; tries < 2000; tries++) {
    const seed = common[Math.floor(rng() * common.length)]
    const family = common.filter(w => w !== seed && score(seed, w) >= near)
    if (family.length < k - 1) continue
    const words = [seed, ...shuffle(rng, family).slice(0, k - 1)].sort()
    if (avoid && avoid.words.join() === words.join()) continue
    const par = solver(words).cost(full(k))
    if (par >= lo && par <= hi) return { level, words, par }
  }
  /* v8 ignore next */
  throw new Error(`no ${level} board found`)
}

/** One guess and what came of it. `before` is the set in play when it was made. */
export interface Turn { g: number; before: number; f: number; kept: number }

/**
 * The first guess that cost a guess over par (its result was worse than the
 * best possible from where it was made), and the guesses that would have kept
 * par there. Null when every guess was perfect.
 */
export function firstSlip(s: Solver, turns: readonly Turn[]): { at: number; better: number[] } | null {
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i]
    if (slack(s, t) > 0) return { at: i, better: s.best(t.before) }
  }
  return null
}

/**
 * How many guesses a guess gave away: the guesses it leaves you needing,
 * whatever Pi does, over the fewest any guess from the same spot could leave.
 * 0 is a split as even as it gets. These are the end screen's numbers:
 * `firstSlip` is the first turn whose slack is above 0.
 */
export const slack = (s: Solver, t: Pick<Turn, 'g' | 'before'>) => s.value(t.before, t.g) - s.cost(t.before)

/**
 * Where Pi's paw goes before it takes its jar, as the jars' answers in order
 * (`fs` is every jar's answer, left to right, and `kept` the one Pi takes).
 * It hesitates only by `slack`, the split's real worth: after the best split
 * it tries every jar and likes none, one guess off it glances at the jar next
 * to its pick, and worse than that it goes straight for it. Nothing else
 * about the table changes the path, so the paw tells you how good your
 * question was and nothing more.
 */
export function pawPath(fs: readonly number[], kept: number, slack: number): number[] {
  if (slack <= 0) return fs.at(-1) === kept ? [...fs] : [...fs, kept]
  if (slack === 1 && fs.length > 1) {
    const i = fs.indexOf(kept)
    return [fs[i > 0 ? i - 1 : i + 1], kept]
  }
  return [kept]
}

/** XP for a caught Pi: the shared puzzle rule with the level's bonus. */
export const xpForBoard = (level: Level, stars: number) => boardXp(RULES[level].xp, stars)

/** The session tag that marks which level a solve was on. */
export const levelKey = (level: Level) => `picheats:${level}`

/** What Pi says after each answer, by the number it says. */
export const LINES: Record<number, readonly string[]> = {
  0: ['Zero. Not one letter.', 'Nothing! Totally nothing.', 'Zero. Zip.'],
  1: ['Just one. Hee hee.', 'One letter. Only one.', 'One. Keep trying.'],
  2: ['Two. Honest two.', 'Two letters. Promise.', 'Two. Ooh, warm.'],
  3: ['Three! So close. Or are you?', 'Three. Getting warm.', 'Three letters. Hmm.'],
  4: ['Four! Close, but no.', 'Four letters. So close.', 'Four. Not quite.'],
}
/** Pi's line for the `n`th answer that says `f`. */
export const lineFor = (f: number, n: number) => LINES[f][n % LINES[f].length]
/** What Pi says when it is cornered. */
export const CAUGHT_LINE = 'Hey! You cornered me!'
