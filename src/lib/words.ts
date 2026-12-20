/**
 * Words for the word games: fast lookup, one-letter neighbours, exact
 * shortest distances, anagrams and pattern search over the bundled word lists
 * (src/data/words.json, built by scripts/build-words.mjs from SCOWL).
 *
 * Each word length is its own network: two words are joined when they differ
 * in exactly one letter (COLD–CORD). A word ladder is a path in it, so the
 * fewest steps between two words is a breadth-first search, which is exact.
 *
 * Two lists per length: `all`, every word a player may type, and `common`,
 * the everyday words boards start and end on (a subset of `all`).
 *
 * Anagrams share a key, their letters sorted (STONE, NOTES and ONSET are all
 * ENOST). A pattern is a word with blanks: `_` or `?` stands for any one
 * letter (C_LD is COLD, CORD's no). The indexes for these two queries are
 * built on first use, so loading the lists costs no more than before.
 */

export const WORD_LENGTHS = [3, 4, 5, 6] as const
export type WordLength = (typeof WORD_LENGTHS)[number]

/** The shape of src/data/words.json: space-separated words per length. */
export interface WordData { all: Record<string, string>; common: Record<string, string> }

export interface Dict {
  len: number
  /** Every playable word, sorted. */
  all: readonly string[]
  /** The everyday words, sorted; every one is also in `all`. */
  common: readonly string[]
  has(w: string): boolean
  isCommon(w: string): boolean
  /** Every word that differs from `w` in exactly one letter, in a fixed order. */
  neighbours(w: string): string[]
  /** Every word spelled with exactly these letters in any order (the word itself too, if it is one), sorted. */
  anagrams(letters: string): string[]
  /** Every word that fits `pattern` (`_` or `?` is any letter; see `fitsPattern`), sorted. */
  matching(pattern: string): string[]
}

/** The letters of a word in A–Z order: two words are anagrams exactly when their keys match. */
export const anagramKey = (w: string) => [...w.toLowerCase()].sort().join('')

/** True for the blank in a pattern: `_` or `?`. */
export const isBlank = (c: string) => c === '_' || c === '?'

/** Whether `word` fits `pattern`: same length, and every letter of the pattern is the word's letter there (`_` or `?` fits any letter). Case is ignored. */
export function fitsPattern(pattern: string, word: string): boolean {
  if (pattern.length !== word.length) return false
  const p = pattern.toLowerCase(), w = word.toLowerCase()
  for (let i = 0; i < p.length; i++) if (!isBlank(p[i]) && p[i] !== w[i]) return false
  return true
}

/** How many places two words of the same length differ in. */
export function hamming(a: string, b: string): number {
  let n = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++
  return n
}

/** Builds one length's dictionary. Neighbours come from wildcard buckets (c_ld holds cold, cord...), so a lookup is a few small lists, not a scan. */
export function makeDict(len: number, all: readonly string[], common: readonly string[]): Dict {
  const words = [...new Set(all.filter(w => w.length === len))].sort()
  const set = new Set(words)
  const usual = [...new Set(common.filter(w => set.has(w)))].sort()
  const usualSet = new Set(usual)
  const buckets = new Map<string, string[]>()
  for (const w of words) for (let i = 0; i < len; i++) {
    const k = w.slice(0, i) + '_' + w.slice(i + 1)
    const b = buckets.get(k)
    if (b) b.push(w); else buckets.set(k, [w])
  }
  // Built on first use: anagram groups by key, and for each place the words
  // (by index, ascending) with each letter there.
  let byKey: Map<string, string[]> | null = null
  let at: Map<string, number[]>[] | null = null
  return {
    len, all: words, common: usual,
    has: w => set.has(w),
    isCommon: w => usualSet.has(w),
    neighbours(w) {
      const out: string[] = []
      for (let i = 0; i < len; i++) for (const x of buckets.get(w.slice(0, i) + '_' + w.slice(i + 1)) ?? []) if (x !== w) out.push(x)
      return out
    },
    anagrams(letters) {
      if (!byKey) {
        byKey = new Map()
        for (const w of words) {
          const k = anagramKey(w), g = byKey.get(k)
          if (g) g.push(w); else byKey.set(k, [w])
        }
      }
      return [...(byKey.get(anagramKey(letters)) ?? [])]
    },
    matching(pattern) {
      if (pattern.length !== len) return []
      if (!at) {
        at = Array.from({ length: len }, () => new Map<string, number[]>())
        words.forEach((w, j) => {
          for (let i = 0; i < len; i++) {
            const l = at![i].get(w[i])
            if (l) l.push(j); else at![i].set(w[i], [j])
          }
        })
      }
      // Start from the shortest list of a fixed letter, then check the rest.
      const p = pattern.toLowerCase()
      let best: readonly number[] | null = null
      for (let i = 0; i < len; i++) {
        if (isBlank(p[i])) continue
        const l = at[i].get(p[i]) ?? []
        if (!best || l.length < best.length) best = l
      }
      if (!best) return [...words]
      const out: string[] = []
      for (const j of best) if (fitsPattern(p, words[j])) out.push(words[j])
      return out
    },
  }
}

/** All lengths' dictionaries from the bundled JSON. */
export function parseWords(data: WordData): Record<WordLength, Dict> {
  const split = (s: string | undefined) => (s ? s.split(' ') : [])
  return Object.fromEntries(WORD_LENGTHS.map(n => [n, makeDict(n, split(data.all[n]), split(data.common[n]))])) as Record<WordLength, Dict>
}

let loading: Promise<Record<WordLength, Dict>> | null = null
/** Loads the word lists once, on first use (a separate chunk, so the rest of the app stays small). */
export function loadWords(): Promise<Record<WordLength, Dict>> {
  loading ??= import('../data/words.json').then(m => parseWords(m.default as WordData))
  return loading
}

/**
 * Exact fewest one-letter steps from `from` to every word it can reach
 * (breadth-first search). With `only`, the path may use only those words
 * (the start always counts).
 */
export function distances(dict: Dict, from: string, only?: (w: string) => boolean): Map<string, number> {
  const d = new Map([[from, 0]])
  const q = [from]
  for (let h = 0; h < q.length; h++) {
    const w = q[h], dw = d.get(w)! + 1
    for (const n of dict.neighbours(w)) if (!d.has(n) && (!only || only(n))) { d.set(n, dw); q.push(n) }
  }
  return d
}

/** Why a step from `from` to `to` is or isn't allowed. */
export type StepCheck = 'ok' | 'same' | 'length' | 'two' | 'word'

/** A step changes exactly one letter and lands on a real word. Checked in that order, so the message names the first rule broken. */
export function checkStep(dict: Dict, from: string, to: string): StepCheck {
  if (to.length !== from.length) return 'length'
  const h = hamming(from, to)
  if (h === 0) return 'same'
  if (h > 1) return 'two'
  return dict.has(to) ? 'ok' : 'word'
}
