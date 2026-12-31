import MEANING from '../data/groups-meaning.json'
import { boardXp, type Stars } from './puzzle'
import { shuffle, type Rng } from './rng'

/**
 * Groups: sort 16 words into 4 bins of 4. Each bin is a rule the code can
 * check: most are about letters (double letters, mirror words, a number spelled
 * inside, letters in ABC order...), and some are about what
 * the word means (Is an animal, You can wear it...). Some words fit two of the
 * board's rules: traps. Easy names all four bins, Medium two, Hard none, so on
 * Hard you find the rules too.
 *
 * A meaning rule is a fixed word list (src/data/groups-meaning.json), so its
 * test is plain membership. A list can't cover every opinion, so words someone
 * could argue about (is a TANK a vehicle?) are on a `never` list and are left
 * out of the pool: they are never dealt, in the bin or outside it.
 *
 * Fair by check, not by hope: every board is tested against the whole rule
 * book, not just its own four rules. We list every set of 4 board words that
 * share any rule in the book, then count the ways to split the 16 words into
 * 4 such sets (an exact cover). A board is kept only when that count is
 * exactly 1. So a player who knows the rule book can always reach the answer,
 * and any other four that "look" right is a trap that can't be finished. The
 * count is tested against a brute force over every split in groups.test.ts.
 *
 * The page is src/pages/Groups.tsx; the word, bin and band pieces are
 * src/components/GroupsPieces.tsx.
 */

export type LetterId = 'double' | 'mirror' | 'bookend' | 'number' | 'animal' | 'body' | 'abc' | 'zyx' | 'novowel' | 'zigzag'
/** Rules about what a word means. `creature` is "Is an animal"; `animal` is the letter rule "Hides an animal". */
export const MEANING_IDS = ['creature', 'wear', 'vehicle', 'weather'] as const
export type MeaningId = (typeof MEANING_IDS)[number]
export type RuleId = LetterId | MeaningId
export const LEVELS = ['Easy', 'Medium', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

export interface Rule {
  id: RuleId
  name: string
  /** One short line for the rule book. */
  hint: string
  /** An example word for the rule book. */
  example: string
  test(w: string): boolean
  /** Letter positions that show the rule (for highlighting after a solve). None for a meaning rule: it's the whole word. */
  marks(w: string): number[]
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u'])
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i)
const all = (w: string) => range(0, w.length)

/** Endings that make a hidden word not hidden: CATS is just cats, SIXTY is just a number. */
const FORMS = ['', 's', 'es', 'ed', 'd', 'ing', 'er', 'ers', 'y']
const NUMBER_FORMS = ['', 's', 'h', 'r', 'y', 'th', 'ths', 'ty', 'teen', 'fold', 'some']

/** Words that look like an animal with an ending but aren't: CODED is from code, not cod. These do hide it. */
const LOOKALIKES = new Set(['cater', 'coded', 'coding', 'crowd', 'rated', 'rating'])

/** The first place `w` hides one of `xs`, or null. A word that is just x with an ending (CATS, SIXTY) doesn't count. */
export function hidden(w: string, xs: readonly string[], forms: readonly string[] = FORMS): { word: string; at: number } | null {
  for (const x of xs) {
    const at = w.indexOf(x)
    if (at < 0) continue
    if (at === 0 && forms.includes(w.slice(x.length)) && !LOOKALIKES.has(w)) continue
    return { word: x, at }
  }
  return null
}

export const NUMBERS = ['three', 'seven', 'eight', 'four', 'five', 'nine', 'one', 'two', 'six', 'ten'] as const
export const ANIMALS = ['bear', 'deer', 'goat', 'hare', 'lion', 'mole', 'mule', 'seal', 'swan', 'toad', 'wasp', 'wolf',
  'buck', 'carp', 'crow', 'lice', 'stag', 'tick',
  'ant', 'ape', 'bat', 'bee', 'boa', 'bug', 'cat', 'cod', 'cow', 'cub', 'dog', 'eel', 'elk', 'emu', 'ewe', 'fox', 'hen', 'hog', 'owl', 'pig', 'pup', 'ram',
  'rat', 'ray', 'yak', 'ox'] as const
/** Animals few players know, or words with a commoner meaning. Hiding one (the ASS in GRASS) doesn't count, so a board with the hidden-animal bin leaves those words out. */
export const RARE_ANIMALS = ['egret', 'sable', 'hake', 'hart', 'hind', 'ling', 'pike', 'rail', 'sole', 'teal', 'asp', 'ass', 'cur', 'kid', 'moa', 'nag', 'nit', 'tit'] as const
export const BODY = ['chin', 'hand', 'knee', 'neck', 'nose', 'shin', 'foot', 'head', 'arm', 'ear', 'eye', 'hip', 'jaw', 'leg', 'lip', 'rib', 'toe'] as const

const hide = (xs: readonly string[], forms = FORMS) => ({
  test: (w: string) => hidden(w, xs, forms) !== null,
  marks: (w: string) => { const h = hidden(w, xs, forms); return h ? range(h.at, h.at + h.word.length) : [] },
})

/** Each meaning bin's words, and the arguable ones that are never dealt. */
export const MEANING_LISTS: Record<MeaningId, { in: readonly string[]; never: readonly string[] }> = MEANING.bins
/** Every arguable word, from all the bins. */
export const NEVER: ReadonlySet<string> = new Set(MEANING_IDS.flatMap(id => MEANING_LISTS[id].never))
/** Words with a second everyday meaning: the bin's meaning first, then the other one. */
export const TWO_MEANINGS: Readonly<Record<string, readonly string[]>> = MEANING.two
export const isMeaning = (id: RuleId): id is MeaningId => (MEANING_IDS as readonly RuleId[]).includes(id)

const means = (id: MeaningId, name: string, hint: string, example: string): Rule => {
  const words = new Set(MEANING_LISTS[id].in)
  return { id, name, hint, example, test: w => words.has(w), marks: () => [] }
}

export const RULES: Record<RuleId, Rule> = {
  double: {
    id: 'double', name: 'Double letters', hint: 'Two of the same letter side by side', example: 'APPLE',
    test: w => /(.)\1/.test(w),
    marks: w => { const out: number[] = []; for (let i = 1; i < w.length; i++) if (w[i] === w[i - 1]) out.push(i - 1, i); return [...new Set(out)] },
  },
  mirror: {
    id: 'mirror', name: 'Mirror words', hint: 'Reads the same backwards', example: 'LEVEL',
    test: w => w.length >= 3 && w === [...w].reverse().join(''), marks: all,
  },
  bookend: {
    id: 'bookend', name: 'Same first and last', hint: 'Starts and ends with the same letter', example: 'TOAST',
    test: w => w.length >= 3 && w[0] === w[w.length - 1], marks: w => [0, w.length - 1],
  },
  number: { id: 'number', name: 'Hides a number', hint: 'A number is spelled inside', example: 'BONE', ...hide(NUMBERS, NUMBER_FORMS) },
  animal: { id: 'animal', name: 'Hides an animal', hint: 'An animal is spelled inside a longer word', example: 'PLANT', ...hide(ANIMALS) },
  body: { id: 'body', name: 'Hides a body part', hint: 'A body part is spelled inside', example: 'HEART', ...hide(BODY) },
  abc: {
    id: 'abc', name: 'ABC order', hint: 'Every letter comes later in the alphabet (or same)', example: 'GHOST',
    test: w => w.length >= 4 && [...w].every((c, i) => i === 0 || c >= w[i - 1]), marks: all,
  },
  zyx: {
    id: 'zyx', name: 'ZYX order', hint: 'Every letter comes earlier in the alphabet (or same)', example: 'SPOON',
    test: w => w.length >= 4 && [...w].every((c, i) => i === 0 || c <= w[i - 1]), marks: all,
  },
  novowel: {
    id: 'novowel', name: 'No A E I O U', hint: 'Not one of the five vowels', example: 'RHYTHM',
    test: w => [...w].every(c => !VOWELS.has(c)), marks: w => all(w).filter(i => w[i] === 'y'),
  },
  zigzag: {
    id: 'zigzag', name: 'Zigzag', hint: 'Vowels and other letters take turns', example: 'TOMATO',
    test: w => w.length >= 5 && [...w].every((c, i) => i === 0 || VOWELS.has(c) !== VOWELS.has(w[i - 1])),
    marks: w => all(w).filter(i => VOWELS.has(w[i])),
  },
  creature: means('creature', 'Is an animal', 'Beasts, birds, fish and bugs', 'TIGER'),
  wear: means('wear', 'You can wear it', 'Clothes, and things like a ring', 'SCARF'),
  vehicle: means('vehicle', 'Is a vehicle', 'Built to take you places', 'TRAIN'),
  weather: means('weather', 'Weather', 'You’d hear it in a forecast', 'STORM'),
}

export const RULE_IDS = Object.keys(RULES) as RuleId[]

/** Which rules each level draws from, how many of a board's rules it shows, and how many trap words it wants. */
export const RULES_FOR: Record<Level, { rules: readonly RuleId[]; shown: number; traps: readonly [number, number] }> = {
  Easy: { rules: ['double', 'mirror', 'bookend', 'number', 'animal', 'body', ...MEANING_IDS], shown: 4, traps: [1, 2] },
  Medium: { rules: ['double', 'mirror', 'bookend', 'number', 'animal', 'body', 'abc', 'novowel', ...MEANING_IDS], shown: 2, traps: [2, 3] },
  Hard: { rules: RULE_IDS, shown: 0, traps: [3, 5] },
}

/** Hearts per board: a wrong bin of four costs one. */
export const HEARTS = 3
/** Stars: 3 with no slips, one fewer per wrong bin or peek (never below 1). */
export const starsFor = (slips: number): Stars => Math.max(1, 3 - slips) as Stars
const LEVEL_XP: Record<Level, number> = { Easy: 0, Medium: 30, Hard: 70 }
export const xpForBoard = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)
export const levelKey = (level: Level) => `groups:${level}`

/** Words Groups never uses, on top of the word list's own block list: nothing grim or grown-up on a family board. */
export const SKIP = new Set(`
  beer beers bomb bombs bombed bloody damn damns damned dead deadly die died dies drug drugs drunk gun guns hell kill kills killed killer
  murder naked nude sexes sexist sexual vomit wine wines whisky vodka booze bullet rifle pistol shoot shot stab stabbed suicide
  slave slaves nazi racist hate hated hates fat ugly idiot stupid dumb sick blood corpse grave war wars weapon weapons drown
  cigar smoke smoked smoking toxic poison poisons victim victims crime crimes prison jail
  abort abuse abused affair bet bigot cancer condom crack curse death devil evil fool fooled hang hanged heroin lethal lust moron
  racism sin terror witch jerk gang riot gin lager liquor pub wee toilet thy bible church god pope pray
`.trim().split(/\s+/))

/** Extra everyday puzzle words the list is missing (mostly mirror words). */
export const EXTRA = ['civic', 'kayak', 'madam', 'rotor', 'tenet', 'stats', 'toot', 'peep', 'pup', 'tot', 'dad', 'mom', 'gag', 'pip', 'bib']

/** The word pool: 3–6 letters, no plurals of another word, nothing in SKIP or on a never list. */
export function makePool(words: readonly string[]): string[] {
  const set = new Set(words)
  const out = new Set<string>()
  for (const w of [...words, ...EXTRA]) {
    if (!/^[a-z]{3,6}$/.test(w) || SKIP.has(w) || NEVER.has(w)) continue
    if (w.endsWith('s') && (set.has(w.slice(0, -1)) || (w.endsWith('es') && set.has(w.slice(0, -2))))) continue
    out.add(w)
  }
  return [...out].sort()
}

/** Bit mask of the rules a word fits, in RULE_IDS order. */
export function maskOf(w: string): number {
  let m = 0
  RULE_IDS.forEach((id, i) => { if (RULES[id].test(w)) m |= 1 << i })
  return m
}

export interface Board {
  level: Level
  rules: RuleId[]
  /** groups[i] holds the four words of rules[i]. */
  groups: string[][]
  /** The 16 words in play order. */
  words: string[]
  /** How many of rules[] the player sees from the start (the first `shown`). */
  shown: number
  /** Words that fit two or more of the board's rules. */
  traps: string[]
}

/**
 * Every way to split `words` (16) into 4 groups of 4 that each share at least
 * one rule in the book. Stops counting at `cap`.
 */
export function splits(words: readonly string[], cap = 2): string[][][] {
  const n = words.length
  const masks = words.map(maskOf)
  const quads: number[] = []
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const ab = masks[a] & masks[b]; if (!ab) continue
    for (let c = b + 1; c < n; c++) {
      const abc = ab & masks[c]; if (!abc) continue
      for (let d = c + 1; d < n; d++) if (abc & masks[d]) quads.push((1 << a) | (1 << b) | (1 << c) | (1 << d))
    }
  }
  const full = (1 << n) - 1
  const out: number[][] = []
  const go = (used: number, path: number[]) => {
    if (out.length >= cap) return
    if (used === full) { out.push([...path]); return }
    let low = 0; while (used & (1 << low)) low++
    for (const q of quads) if (q & (1 << low) && !(q & used)) { path.push(q); go(used | q, path); path.pop() }
  }
  go(0, [])
  return out.map(p => p.map(q => words.filter((_, i) => q & (1 << i))))
}

/** Every set of 4 board words that shares a rule in the book but isn't one of the answer groups. */
export function decoys(b: Board): string[][] {
  const key = (g: readonly string[]) => [...g].sort().join(' ')
  const answers = new Set(b.groups.map(key))
  const out: string[][] = []
  const w = b.words, m = w.map(maskOf)
  for (let a = 0; a < 16; a++) for (let c1 = a + 1; c1 < 16; c1++) for (let c2 = c1 + 1; c2 < 16; c2++) for (let d = c2 + 1; d < 16; d++)
    if (m[a] & m[c1] & m[c2] & m[d]) { const g = [w[a], w[c1], w[c2], w[d]]; if (!answers.has(key(g))) out.push(g) }
  return out
}

/** Could a player argue this word hides an animal when the rule says it doesn't? */
export const arguablyHides = (w: string) => !RULES.animal.test(w) && hidden(w, RARE_ANIMALS) !== null

const pickOne = <T,>(rng: Rng, xs: readonly T[]) => xs[Math.floor(rng() * xs.length)]

/** No two board words where one is inside the other or they share their first four letters (BEAR, BEARD): too samey. */
function clash(a: string, b: string) {
  return a.includes(b) || b.includes(a) || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4))
}

/**
 * Makes a board: picks four rules, a few trap words that fit two of them, fills
 * each group with words that fit only its own rule (among the four), then
 * keeps the board only if the rule-book check finds exactly one split.
 */
export function makeBoard(level: Level, pool: readonly string[], rng: Rng = Math.random, tries = 2000): Board {
  const L = RULES_FOR[level]
  const fits = new Map<RuleId, string[]>(RULE_IDS.map(id => [id, pool.filter(w => RULES[id].test(w))]))
  for (let t = 0; t < tries; t++) {
    const rules = shuffle(rng, [...L.rules]).slice(0, 4) as RuleId[]
    const on = (w: string) => rules.filter(r => RULES[r].test(w))
    const groups: string[][] = rules.map(() => [])
    const used: string[] = []
    const animals = rules.includes('animal')
    const ok = (w: string) => !used.some(u => clash(u, w)) && !(animals && arguablyHides(w))
    const want = L.traps[0] + Math.floor(rng() * (L.traps[1] - L.traps[0] + 1))
    // Trap words first: each fits its own rule and at least one other on the board.
    for (let k = 0, guard = 0; k < want && guard < 60; guard++) {
      const i = Math.floor(rng() * 4)
      if (groups[i].length >= 2) continue
      const cand = fits.get(rules[i])!.filter(w => on(w).length >= 2 && ok(w))
      if (!cand.length) continue
      const w = pickOne(rng, cand); groups[i].push(w); used.push(w); k++
    }
    // Then plain words that fit only their own rule here.
    let full = true
    for (let i = 0; i < 4 && full; i++) {
      const cand = shuffle(rng, fits.get(rules[i])!.filter(w => on(w).length === 1))
      for (const w of cand) { if (groups[i].length >= 4) break; if (ok(w)) { groups[i].push(w); used.push(w) } }
      if (groups[i].length < 4) full = false
    }
    if (!full) continue
    const words = shuffle(rng, groups.flat())
    const traps = words.filter(w => on(w).length >= 2)
    if (traps.length < L.traps[0] || traps.length > L.traps[1]) continue
    const s = splits(words)
    if (s.length !== 1) continue
    return { level, rules, groups, words, shown: L.shown, traps }
  }
  throw new Error('no board')
}

/** Which answer group a picked set of 4 is, or how many it shares with the closest group (3 = "one away"). */
export function judge(b: Board, pick: readonly string[]): { group: number } | { closest: number } {
  const set = new Set(pick)
  let closest = 0
  for (let i = 0; i < 4; i++) {
    const n = b.groups[i].filter(w => set.has(w)).length
    if (n === 4 && pick.length === 4) return { group: i }
    closest = Math.max(closest, n)
  }
  return { closest }
}

/**
 * Which answer groups a bin can take. Bins 0..shown-1 are named and take only
 * their own group; the rest are "?" bins and take any hidden group not sorted
 * yet, which then names the bin.
 */
export function binTakes(b: Board, bin: number, sorted: readonly number[]): number[] {
  if (bin < b.shown) return sorted.includes(bin) ? [] : [bin]
  return [0, 1, 2, 3].filter(g => g >= b.shown && !sorted.includes(g))
}

export type BinCheck =
  | { ok: true; group: number }
  /** wrong-bin: a real group, but this bin is named for another rule. trap: all four share a rule, yet one belongs elsewhere. one-away: three of them belong together. */
  | { ok: false; why: 'wrong-bin' | 'trap' | 'one-away' | 'no'; group?: number; rule?: RuleId }

/** Checks a bin once it holds four words. */
export function checkBin(b: Board, bin: number, pick: readonly string[], sorted: readonly number[]): BinCheck {
  const j = judge(b, pick)
  if ('group' in j) return binTakes(b, bin, sorted).includes(j.group) ? { ok: true, group: j.group } : { ok: false, why: 'wrong-bin', group: j.group }
  const named = bin < b.shown ? b.rules[bin] : undefined
  const shared = named ? (pick.every(w => RULES[named].test(w)) ? named : undefined) : RULE_IDS.find(id => pick.every(w => RULES[id].test(w)))
  if (shared) return { ok: false, why: 'trap', rule: shared }
  return { ok: false, why: j.closest === 3 ? 'one-away' : 'no' }
}

/**
 * Which group each bin shows when the board ends: the one sorted into it, its
 * own if it is named, or the next hidden group still unsorted for a "?" bin.
 */
export function revealBins(b: Board, owner: readonly (number | null)[]): number[] {
  const spare = [0, 1, 2, 3].filter(g => g >= b.shown && !owner.includes(g))
  return owner.map((o, bin) => o ?? (bin < b.shown ? bin : spare.shift()!))
}

/** The next hidden rule a peek names, or null when every rule is named or sorted. */
export function nextPeek(b: Board, sorted: readonly number[], peeked: readonly number[]): number | null {
  return [0, 1, 2, 3].find(g => g >= b.shown && !sorted.includes(g) && !peeked.includes(g)) ?? null
}

/** Board words that fit more than one rule in the whole book, with those rules (for the end screen's "traps"). */
export function doubleFits(b: Board): { word: string; rules: RuleId[] }[] {
  return b.words.map(w => ({ word: w, rules: RULE_IDS.filter(id => RULES[id].test(w)) })).filter(x => x.rules.length > 1)
}

/** The two meanings of a word, when one of its rules here is about meaning and it has a second everyday one; else null. */
export function twoMeanings(w: string, rules: readonly RuleId[]): readonly string[] | null {
  return rules.some(id => isMeaning(id) && RULES[id].test(w)) ? TWO_MEANINGS[w] ?? null : null
}
