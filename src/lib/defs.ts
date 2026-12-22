/**
 * Word meanings for the word games: one short meaning per word, from
 * Princeton WordNet 3.1 with plainer ones written by people where WordNet's
 * read badly (src/data/defs.json and defs-rare.json, built by
 * scripts/build-defs.mjs; npm run defs).
 *
 * A meaning is read-only: it never changes a board, par or score. Many words
 * have none (THE, YOU, AND aren't in WordNet), so every caller must cope with
 * null.
 *
 * In the files, each word maps to either its own meaning, "n a flexible
 * container" (the first letter is its kind), or a pointer to the word it is a
 * form of, "=bag" for BAGS. A pointer is one step: the word pointed to always
 * has its own meaning.
 *
 * Two files: defs.json holds the everyday words, defs-rare.json every other
 * playable word. Their pointers may lead into defs.json, so the rare file is
 * only ever read together with it.
 */

/** What sort of word it is: n a thing, v a doing word, a a describing word, r an adverb. */
export type Kind = 'n' | 'v' | 'a' | 'r'
export const KIND_NAMES: Record<Kind, string> = { n: 'thing', v: 'doing word', a: 'describing word', r: 'how or when' }

export interface Meaning {
  /** The word asked about, lowercase. */
  word: string
  /** The word the meaning belongs to: `word` itself, or its base (BAG for BAGS). */
  base: string
  kind: Kind
  text: string
}

/** The shape of src/data/defs.json and defs-rare.json. */
export interface DefsData { source: string; defs: Record<string, string> }

export interface Defs {
  /** The number of words with a meaning (forms included). */
  size: number
  /** The meaning of `word` (any case), following a form to its base word; null when there's none. */
  meaning(word: string): Meaning | null
}

const KINDS = new Set<string>(['n', 'v', 'a', 'r'])

/** One entry read as a meaning of its own, or null if it isn't one (a pointer, or badly formed). */
function own(entry: string | undefined): { kind: Kind; text: string } | null {
  if (!entry || entry[1] !== ' ' || !KINDS.has(entry[0])) return null
  const text = entry.slice(2).trim()
  return text ? { kind: entry[0] as Kind, text } : null
}

/** Meanings from one or more files; a later file's entry for a word wins. */
export function parseDefs(...files: readonly DefsData[]): Defs {
  const defs = new Map<string, string>()
  for (const f of files) for (const [w, e] of Object.entries(f.defs)) defs.set(w, e)
  return {
    size: defs.size,
    meaning(word) {
      const w = word.toLowerCase()
      const entry = defs.get(w)
      const base = entry?.startsWith('=') ? entry.slice(1) : w
      const m = own(base === w ? entry : defs.get(base))
      return m ? { word: w, base, ...m } : null
    },
  }
}

let everyday: Promise<Defs> | null = null
let rare: Promise<Defs> | null = null
/**
 * Loads the meanings once, on first use (their own chunks, so nothing is
 * downloaded until a game asks). With `rare`, every playable word; without,
 * the everyday words only, which is a third of the size.
 */
export function loadDefs(opts: { rare?: boolean } = {}): Promise<Defs> {
  if (opts.rare) {
    rare ??= Promise.all([import('../data/defs.json'), import('../data/defs-rare.json')])
      .then(([a, b]) => parseDefs(a.default as DefsData, b.default as DefsData))
    return rare
  }
  everyday ??= import('../data/defs.json').then(m => parseDefs(m.default as DefsData))
  return everyday
}

/**
 * The meaning of one word, loading only what it needs: the everyday file
 * first, and the rare file only when the word isn't in it (a bonus word, an
 * odd ladder step). Null when neither has one.
 */
export async function loadMeaning(word: string): Promise<Meaning | null> {
  const m = (await loadDefs()).meaning(word)
  return m ?? (await loadDefs({ rare: true })).meaning(word)
}

/** Every different word in a text, lowercase, in the order they first appear ("A friend in need" → a, friend, in, need). */
export function wordsIn(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z]+/g) ?? [])]
}
