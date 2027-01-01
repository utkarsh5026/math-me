import { dayNumberFromKey } from './dates'
import { hashSeed, seeded, shuffle, type Rng } from './rng'
import { boardXp } from './puzzle'

/**
 * Cryptic clues, one a day. A cryptic clue is a tiny program: one end of it
 * means the answer (the meaning), and the rest is wordplay that builds the same
 * word: a signal word that says what to do (mix, hide, flip) and the letters it
 * works on. Some small words are only glue.
 *
 * The player taps the parts in order (meaning, signal, letters), then runs the
 * wordplay: taps the letters into the answer for a Mix or a Flip, or taps where
 * the answer starts for a Hidden clue. The answer has to fit both halves.
 *
 * Every clue is hand-written for this game. `checkClue` proves each one is
 * fair: the anagram really is one, the hidden word really is there across a
 * gap, the reversal really reads back, the meaning sits at one end and the
 * signal is one the game teaches. cryptic.test.ts runs it over every clue, and
 * checks every answer is a playable word.
 */

export type Kind = 'mix' | 'hide' | 'flip'
/** m: the meaning, s: the signal, f: the letters, l: glue. */
export type Role = 'm' | 's' | 'f' | 'l'
export interface Clue {
  kind: Kind
  /** The clue's words, as shown. */
  words: readonly string[]
  /** One role per word, as a string: "fslm" for "Notes played on rock". */
  roles: string
  answer: string
}

export const KINDS: readonly Kind[] = ['mix', 'hide', 'flip']
export const KIND_NAME: Record<Kind, string> = { mix: 'Mix', hide: 'Hidden', flip: 'Flip' }
/** What each kind of signal tells you to do, in a few words. */
export const KIND_DOES: Record<Kind, string> = {
  mix: 'Mix the letters into a new word',
  hide: 'The answer hides across the gap',
  flip: 'Read the letters backwards',
}

/** The signals the game uses, by kind. Every clue's signal is one of these, so they can be learned. */
export const SIGNALS: Record<Kind, readonly string[]> = {
  mix: ['played', 'broken', 'messy', 'cooked', 'wild', 'stirred up', 'wildly', 'mess', 'wrongly', 'poorly', 'dancing', 'wandering', 'shaken'],
  hide: ['hidden in', 'some', 'inside', 'found in', 'held in', 'in'],
  flip: ['turned over', 'turned around', 'backwards', 'returning', 'back', 'sent back', 'going back', 'turns back', 'reversed'],
}

const c = (kind: Kind, text: string, roles: string, answer: string): Clue => ({ kind, words: text.split(' '), roles, answer })

/** The clue bank: all written for MathMe, each checked by `checkClue`. */
export const CLUES: readonly Clue[] = [
  c('mix', 'Notes played on rock', 'fslm', 'STONE'),
  c('mix', 'Messy earth gives body part', 'sflmm', 'HEART'),
  c('mix', 'Lemon cooked into another fruit', 'fsllm', 'MELON'),
  c('mix', 'Pots broken leave a mark', 'fsllm', 'SPOT'),
  c('mix', "Diet shaken by the sea's rise and fall", 'fsllmmmm', 'TIDE'),
  c('mix', 'Wild night for an object', 'sfllm', 'THING'),
  c('mix', 'Ocean stirred up a small boat', 'fsslmm', 'CANOE'),
  c('mix', 'Costly read, wildly', 'mfs', 'DEAR'),
  c('mix', 'Dusty mess? Time to learn', 'fsllm', 'STUDY'),
  c('mix', 'Below, wrongly, is an arm joint', 'fsllmm', 'ELBOW'),
  c('mix', 'Teach poorly and swindle', 'fslm', 'CHEAT'),
  c('mix', 'Angel dancing at a corner', 'fsllm', 'ANGLE'),
  c('mix', 'Horse wandering on the beach', 'fsllm', 'SHORE'),
  c('hide', 'Gem hidden in hippo palace', 'mssff', 'OPAL'),
  c('hide', 'Get paid by some bear names', 'mmlsff', 'EARN'),
  c('hide', 'Animal inside cargo at last', 'msfff', 'GOAT'),
  c('hide', 'Wish found in each opera', 'mssff', 'HOPE'),
  c('hide', 'World found in heart health', 'mssff', 'EARTH'),
  c('hide', 'Shelter held in that entrance', 'mssff', 'TENT'),
  c('hide', 'Limb inside solar mirror', 'msff', 'ARM'),
  c('hide', 'Bird found in slow lane', 'mssff', 'OWL'),
  c('hide', 'Fruit found in cheap earrings', 'mssff', 'PEAR'),
  c('hide', 'Young sheep in small ambush', 'mmsff', 'LAMB'),
  c('flip', 'Pots turned over to halt', 'fsslm', 'STOP'),
  c('flip', 'Rats turned around for a night light', 'fssllmm', 'STAR'),
  c('flip', "Live backwards? That's wicked", 'fslm', 'EVIL'),
  c('flip', 'Drawer returning for a prize', 'fsllm', 'REWARD'),
  c('flip', 'Keep back for a quick look', 'fsllmm', 'PEEK'),
  c('flip', 'Part sent back as a snare', 'fssllm', 'TRAP'),
  c('flip', 'Deer going back to a riverside plant', 'fssllmm', 'REED'),
  c('flip', 'Wolf turns back to run like water', 'fsslmmm', 'FLOW'),
  c('flip', "Doom reversed? It's a feeling", 'fsllm', 'MOOD'),
  c('flip', 'Peels back for a nap', 'fsllm', 'SLEEP'),
]

/** The letters of some words, A–Z only, in capitals. */
export const lettersOf = (ws: readonly string[]) => ws.join('').toUpperCase().replace(/[^A-Z]/g, '')
/** A word as shown, without its punctuation. */
export const bare = (w: string) => w.replace(/[^A-Za-z']/g, '')
/** The indexes of the words with role `r`. */
export const partIdx = (clue: Clue, r: Role) => [...clue.roles].flatMap((x, i) => (x === r ? [i] : []))
/** The words with role `r`, without punctuation. */
export const part = (clue: Clue, r: Role) => partIdx(clue, r).map(i => bare(clue.words[i]))
/** The letters the signal works on. */
export const fodder = (clue: Clue) => lettersOf(part(clue, 'f'))
/** The meaning, as the player reads it. */
export const meaningOf = (clue: Clue) => part(clue, 'm').join(' ').toLowerCase()
/** The signal, as a phrase. */
export const signalOf = (clue: Clue) => part(clue, 's').join(' ').toLowerCase()
/** The enumeration shown after the clue: (5). */
export const enumeration = (clue: Clue) => `(${clue.answer.length})`
const sorted = (s: string) => [...s].sort().join('')
const contiguous = (xs: number[]) => xs.every((x, k) => k === 0 || x === xs[k - 1] + 1)

/** Where the word gaps fall in the fodder's letters (the index of each word's first letter after the first). */
export function gaps(clue: Clue): number[] {
  const out: number[] = []
  let at = 0
  for (const w of part(clue, 'f')) { if (at) out.push(at); at += lettersOf([w]).length }
  return out
}

/** Everything wrong with a clue, or [] when it is fair. `isWord` says whether the answer is a playable word. */
export function checkClue(clue: Clue, isWord: (w: string) => boolean = () => true): string[] {
  const bad: string[] = []
  const n = clue.words.length
  if (clue.roles.length !== n) return ['roles and words differ in length']
  if (!/^[msfl]+$/.test(clue.roles)) bad.push('unknown role')
  for (const r of ['m', 's', 'f'] as const) {
    const ix = partIdx(clue, r)
    if (!ix.length) bad.push(`no ${r}`)
    else if (!contiguous(ix)) bad.push(`${r} is split`)
  }
  const m = partIdx(clue, 'm')
  if (m.length && m[0] !== 0 && m[m.length - 1] !== n - 1) bad.push('meaning is not at an end')
  if (!/^[A-Z]{3,6}$/.test(clue.answer)) bad.push('answer must be 3 to 6 capital letters')
  if (!isWord(clue.answer)) bad.push('answer is not a playable word')
  if (clue.words.some(w => lettersOf([w]) === clue.answer)) bad.push('answer shows in the clue')
  if (!SIGNALS[clue.kind].includes(signalOf(clue))) bad.push(`signal "${signalOf(clue)}" is not a ${clue.kind} signal`)
  const f = fodder(clue)
  if (clue.kind === 'mix' && !(f !== clue.answer && sorted(f) === sorted(clue.answer))) bad.push('not an anagram')
  if (clue.kind === 'flip' && [...f].reverse().join('') !== clue.answer) bad.push('does not read back')
  if (clue.kind === 'hide') {
    const at = f.indexOf(clue.answer)
    if (at < 0) bad.push('answer is not hidden')
    else if (!gaps(clue).some(g => g > at && g < at + clue.answer.length)) bad.push('hidden word does not cross a gap')
  }
  return bad
}

// ---------- which clue today ----------

/** A fixed shuffle of the bank: day after day walks through it before any clue comes back. */
const ORDER = shuffle(seeded(hashSeed('cryptic')), CLUES.map((_, i) => i))
/** Today's clue for everyone, from a day key like 2026-12-23. */
export const dailyIndex = (day: string) => ORDER[((dayNumberFromKey(day) % ORDER.length) + ORDER.length) % ORDER.length]
export const dailyClue = (day: string) => CLUES[dailyIndex(day)]
/** A practice clue: any clue but `not` (today's), at random. */
export function practiceIndex(not: number, rng: Rng = Math.random, last = -1): number {
  const pool = CLUES.map((_, i) => i).filter(i => i !== not && i !== last)
  return pool[Math.floor(rng() * pool.length)]
}

/** Where a day's solve is saved (its stars), for the streak. */
export const dayKeyOf = (day: string) => `cryptic:${day}`
/** Days in a row solved, ending today, or yesterday when today isn't solved yet. `solved` holds day keys like 2026-12-23. */
export function streak(solved: ReadonlySet<string>, today: string): number {
  const back = (k: number) => new Date((dayNumberFromKey(today) - k) * 86400000).toISOString().slice(0, 10)
  let k = solved.has(today) ? 0 : 1, n = 0
  while (solved.has(back(k))) { n++; k++ }
  return n
}

// ---------- play ----------

export type Phase = 'm' | 's' | 'f' | 'build' | 'done'
export const ORDER_OF_PARTS: readonly Role[] = ['m', 's', 'f']
export interface Play {
  phase: Phase
  /** Mix and Flip: fodder letter indexes in the order tapped. Hidden: the found run. */
  built: readonly number[]
}
export const start = (): Play => ({ phase: 'm', built: [] })
const after = (p: Phase): Phase => (p === 'm' ? 's' : p === 's' ? 'f' : 'build')
/** True once part `r` has been found. */
export const found = (p: Play, r: Role) => r !== 'l' && ORDER_OF_PARTS.indexOf(r) < ['m', 's', 'f', 'build', 'done'].indexOf(p.phase)

export type WordWhy = 'glue' | 'not-meaning' | 'not-signal' | 'not-letters'
export type WordTap = { ok: true; play: Play } | { ok: false; why: WordWhy } | { ok: null }

/** Tap word `i`: right when it belongs to the part being looked for; a part already found or a finished stage ignores the tap. */
export function tapWord(clue: Clue, p: Play, i: number): WordTap {
  if (p.phase === 'build' || p.phase === 'done') return { ok: null }
  const r = clue.roles[i] as Role
  if (found(p, r)) return { ok: null }
  if (r === p.phase) return { ok: true, play: { phase: after(p.phase), built: [] } }
  if (r === 'l') return { ok: false, why: 'glue' }
  return { ok: false, why: p.phase === 'm' ? 'not-meaning' : p.phase === 's' ? 'not-signal' : 'not-letters' }
}

/** What a full row of letters was. */
export type Verdict = 'right' | 'word' | 'not-word' | 'not-flip'
/** Judges a built word. `isWord` tells a real word that doesn't fit the meaning from a non-word. */
export function judge(clue: Clue, word: string, isWord: (w: string) => boolean): Verdict {
  if (word === clue.answer) return 'right'
  if (clue.kind === 'flip') return 'not-flip'
  return isWord(word) ? 'word' : 'not-word'
}

/** Mix or Flip: tap fodder letter `i` into the next box. Returns the full word once every box is filled. */
export function addLetter(clue: Clue, p: Play, i: number): { play: Play; word: string | null } | null {
  if (p.phase !== 'build' || clue.kind === 'hide' || p.built.includes(i) || i < 0 || i >= fodder(clue).length) return null
  const built = [...p.built, i]
  const word = built.length === clue.answer.length ? built.map(j => fodder(clue)[j]).join('') : null
  return { play: { ...p, built }, word }
}
/** Takes the last letter back out. */
export const takeBack = (p: Play): Play => (p.phase === 'build' && p.built.length ? { ...p, built: p.built.slice(0, -1) } : p)
/** Empties the boxes after a wrong word. */
export const clearBuilt = (p: Play): Play => ({ ...p, built: [] })
/** Hidden: tap where the answer starts in the fodder. Returns the letters from there and whether it's right. */
export function tapStart(clue: Clue, p: Play, i: number): { right: boolean; got: string; play: Play } | null {
  if (p.phase !== 'build' || clue.kind !== 'hide') return null
  const f = fodder(clue), got = f.slice(i, i + clue.answer.length)
  if (got === clue.answer) return { right: true, got, play: { phase: 'done', built: Array.from({ length: got.length }, (_, k) => i + k) } }
  return { right: false, got, play: p }
}
export const solve = (p: Play): Play => ({ ...p, phase: 'done' })

/** The letters in the answer boxes right now. */
export function boxes(clue: Clue, p: Play): (string | null)[] {
  if (p.phase === 'done') return [...clue.answer]
  const f = fodder(clue)
  return Array.from({ length: clue.answer.length }, (_, k) => (clue.kind !== 'hide' && p.built[k] !== undefined ? f[p.built[k]] : null))
}

/** The third hint for Mix and Flip: keeps the boxes that are right so far and puts in the next right letter. */
export function hintLetter(clue: Clue, p: Play): Play | null {
  if (p.phase !== 'build' || clue.kind === 'hide') return null
  const f = fodder(clue)
  const bad = p.built.findIndex((j, k) => f[j] !== clue.answer[k])
  const keep = bad < 0 ? [...p.built] : p.built.slice(0, bad)
  if (keep.length >= clue.answer.length) return null
  const j = [...f].findIndex((ch, x) => ch === clue.answer[keep.length] && !keep.includes(x))
  return { ...p, built: [...keep, j] }
}
/** Hidden: where the answer starts. */
export const hiddenAt = (clue: Clue) => fodder(clue).indexOf(clue.answer)

/**
 * Which letter of the fodder becomes each letter of the answer, in answer
 * order: what the machine carries to each box when it runs the wordplay after
 * a solve. A Flip takes them from the last, a Hidden clue takes the run where
 * the answer starts, and a Mix takes the player's own order when it spells the
 * answer (repeated letters stay where they put them), or else the first unused
 * match for each letter.
 */
export function runOrder(clue: Clue, built: readonly number[] = []): number[] {
  const f = fodder(clue), n = clue.answer.length
  if (clue.kind === 'flip') return Array.from({ length: n }, (_, k) => f.length - 1 - k)
  if (clue.kind === 'hide') { const h = hiddenAt(clue); return Array.from({ length: n }, (_, k) => h + k) }
  if (built.length === n && new Set(built).size === n && built.map(j => f[j]).join('') === clue.answer) return [...built]
  const used = new Set<number>()
  return [...clue.answer].map(ch => { const j = [...f].findIndex((c, x) => c === ch && !used.has(x)); used.add(j); return j })
}

/** The program behind the clue, shown after a solve: STONE = mix(NOTES). */
export function program(clue: Clue): string {
  const f = fodder(clue)
  return clue.kind === 'mix' ? `${clue.answer} = mix(${f})` : clue.kind === 'flip' ? `${clue.answer} = flip(${f})` : `${clue.answer} = hidden in(${f})`
}

// ---------- scoring ----------

/** Stars: 3 with no slips and no hints, 2 with up to two of them together, 1 otherwise. */
export const starsFor = (slips: number, hints: number): 1 | 2 | 3 => (slips + hints === 0 ? 3 : slips + hints <= 2 ? 2 : 1)
/** XP: the puzzle kit's 30 (+20 for 3 stars), plus 20 for today's clue the first time. */
export const xpFor = (daily: boolean, stars: number) => boardXp(daily ? 20 : 0, stars)
export const tagOf = (daily: boolean) => (daily ? 'cryptic:daily' : 'cryptic:practice')
