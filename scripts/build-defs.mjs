// Builds src/data/defs.json, the short word meanings the word games can show.
//
//   npm run defs
//
// Run it after `npm run words`: it gives a meaning to the words in
// src/data/words.json and words-long.json, so it must see the current lists.
//
// Source: Princeton WordNet 3.1, through the `wordnet-db` package (a dev
// dependency, so nothing from it ships except what this script writes).
// WordNet's licence lets us copy and redistribute it as long as its notice
// comes with it; it is reproduced in src/data/DEFS-LICENSE.txt.
//
// How a word gets its meaning:
// 1. A plain meaning a person wrote (scripts/defs-plain.json) wins.
// 2. Else WordNet's most-used sense of the word itself: the sense with the
//    highest tagged count in index.sense (how often people meant that sense
//    in WordNet's tagged texts), ties to the lower sense number, then noun,
//    verb, adjective, adverb. Only the first clause of the gloss is kept.
// 3. Else, if the word is a form of another (BAGS, RAN, BIGGER), it points to
//    that word: by the irregular table in scripts/defs-forms.json, then by the
//    regular endings WordNet's own morphology uses. Pointers are one step:
//    the base word always has a meaning of its own.
// 4. Else no meaning (THE, YOU, AND are not in WordNet).
// A sense whose meaning marks it as crude, sexual or a slur (GLOSS_BLOCK
// below) is skipped for the next, and so is a sense that is a name (PARKS as
// Rosa Parks). A form never points to a blocked word (scripts/blocklist.mjs).
// When a word's own senses were never seen in WordNet's tagged texts and it
// is a form of a word that has a meaning, it points to that word: BONES is
// "more than one bone" rather than WordNet's rare sense, a percussion instrument.
//
// Two files, so a game loads only what it needs:
// - defs.json:      the everyday words (and the words they point to).
// - defs-rare.json: every other playable word (bonus words, odd ladder steps).
// Shape: { source, defs: { bag: "n a flexible container", bags: "=bag" } }
// where the first letter is the kind (n thing, v doing, a describing,
// r adverb) and "=" points to the base word, which is in the same file or in
// defs.json. src/lib/defs.ts reads them.

import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { BLOCK } from './blocklist.mjs'

const require = createRequire(import.meta.url)
const pkg = dirname(require.resolve('wordnet-db/package.json'))
const dict = join(pkg, 'dict')
const here = dirname(new URL(import.meta.url).pathname)
const dataDir = join(here, '..', 'src', 'data')
const readJson = p => JSON.parse(readFileSync(p, 'utf8'))

// Words in a gloss that mark a sense we never show. WordNet labels crude and
// slur senses in the gloss itself ("(vulgar slang)", "offensive term for"),
// so these catch them. Not the word blocklist: glosses use DONKEY's ASS,
// genus HOMO and the bird TIT innocently.
const GLOSS_BLOCK = new Set(`
  sexual sexually intercourse copulate copulation coitus genital genitals genitalia vagina vulva vaginal
  testicle testicles scrotum erection orgasm masturbate masturbation prostitute prostitutes prostitution
  obscene vulgar vulgarism pornographic pornography erotic offensive slur derogatory disparaging contemptuous
  homosexual lesbian penis buttocks fuck fucking fucked shit cunt whore whores slut porn sex sexes anus anal
  sperm negro faggot fagot
`.trim().split(/\s+/))
const clean = gloss => !gloss.toLowerCase().split(/[^a-z]+/).some(t => GLOSS_BLOCK.has(t))

// The playable words, from the current word lists.
const lists = ['words.json', 'words-long.json'].map(f => readJson(join(dataDir, f)))
const words = [...new Set(lists.flatMap(l => Object.values(l.all).flatMap(s => s.split(' '))))].sort()

// WordNet: the gloss of a synset, read from data.<pos> at its byte offset.
const POS = { 1: 'noun', 2: 'verb', 3: 'adj', 4: 'adv', 5: 'adj' }
const KIND = { noun: 'n', verb: 'v', adj: 'a', adv: 'r' }
const ORDER = { noun: 0, verb: 1, adj: 2, adv: 3 }
const data = Object.fromEntries(['noun', 'verb', 'adj', 'adv'].map(p => [p, readFileSync(join(dict, `data.${p}`))]))
function gloss(lemma, pos, offset) {
  const buf = data[pos]
  const end = buf.indexOf(10, offset)
  const line = buf.subarray(offset, end).toString('utf8')
  // A name: the synset spells this lemma only with a capital (Parks, Mars).
  const head = line.slice(0, line.indexOf('| ')).split(' ')
  const spelled = Array.from({ length: parseInt(head[3], 16) }, (_, i) => head[4 + 2 * i].replace(/\(.*\)$/, ''))
  const mine = spelled.filter(x => x.toLowerCase() === lemma)
  if (mine.length && mine.every(x => x !== lemma)) return null
  // Drop a short leading label: "(mathematics) a relation..." → "a relation...".
  const g = line.slice(line.indexOf('| ') + 2).replace(/^\([^()]{1,30}\)\s+/, '')
  // First clause only: stop at the first ";" that isn't inside brackets, and drop examples ("...").
  let depth = 0
  for (let i = 0; i < g.length; i++) {
    const c = g[i]
    if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    else if ((c === ';' || c === '"') && depth === 0) return g.slice(0, i).trim()
  }
  return g.trim()
}
/** Tidy a clause: WordNet's `quotes' become 'quotes', and a trailing colon goes. */
const tidy = g => g.replace(/`([^`']*)'/g, "'$1'").replace(/\s*:$/, '')

// Every sense of every single-word lemma, best first.
const senses = new Map()
for (const line of readFileSync(join(dict, 'index.sense'), 'utf8').split('\n')) {
  if (!line) continue
  const [key, offset, num, tags] = line.split(' ')
  const lemma = key.slice(0, key.indexOf('%'))
  if (!/^[a-z]+$/.test(lemma)) continue
  const pos = POS[key[key.indexOf('%') + 1]]
  const list = senses.get(lemma) ?? []
  list.push({ pos, offset: Number(offset), num: Number(num), tags: Number(tags) })
  senses.set(lemma, list)
}
for (const list of senses.values()) list.sort((a, b) => b.tags - a.tags || a.num - b.num || ORDER[a.pos] - ORDER[b.pos])

/** The best clean meaning of `w` in WordNet, as "kind text", and whether people used that sense at all. */
function own(w) {
  for (const s of senses.get(w) ?? []) {
    const g = gloss(w, s.pos, s.offset)
    if (g && clean(g)) return { text: `${KIND[s.pos]} ${tidy(g)}`, seen: s.tags > 0 }
  }
  return null
}

// Regular endings, as WordNet's morphology (morphy) undoes them, plus doubled
// consonants (STOPPED → STOP, BIGGER → BIG).
const ENDINGS = [
  ['ies', 'y'], ['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'],
  ['es', 'e'], ['es', ''], ['s', ''], ['ied', 'y'], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', ''],
  ['ier', 'y'], ['iest', 'y'], ['er', 'e'], ['er', ''], ['est', 'e'], ['est', ''],
]
const undouble = b => (b.length > 2 && b.at(-1) === b.at(-2) && !'aeiou'.includes(b.at(-1)) ? b.slice(0, -1) : null)
const forms = readJson(join(here, 'defs-forms.json'))
const plain = readJson(join(here, 'defs-plain.json'))
delete forms._about
delete plain._about

/**
 * The base word `w` is a form of, with a meaning of its own, or null. With
 * `inflected`, only endings that never make a new word (plurals, -ED, -ING),
 * so GIBBER is never taken for a form of GIB.
 */
function baseOf(w, meaningOf, inflected = false) {
  const tries = []
  if (forms[w]) tries.push(forms[w])
  for (const [end, to] of ENDINGS) {
    if (inflected && /er$|est$|men$/.test(end)) continue
    if (!w.endsWith(end) || w.length - end.length < 2) continue
    const b = w.slice(0, w.length - end.length) + to
    tries.push(b)
    const u = undouble(w.slice(0, w.length - end.length))
    if (u && !to) tries.push(u)
  }
  return tries.find(b => b !== w && !BLOCK.has(b) && meaningOf(b)) ?? null
}

const memo = new Map()
const ownOf = w => {
  if (!memo.has(w)) memo.set(w, plain[w] ? { text: plain[w], seen: true } : own(w))
  return memo.get(w)
}
const meaningOf = w => ownOf(w)?.text ?? null
/** What `w` gets: its own meaning, "=base", or null. */
function entry(w) {
  const o = ownOf(w)
  if (o?.seen) return o.text
  const b = baseOf(w, meaningOf, Boolean(o))
  return b ? `=${b}` : o?.text ?? null
}

const common = new Set(lists.flatMap(l => Object.values(l.common).flatMap(s => s.split(' '))))
const defs = {}
const files = { 'defs.json': {}, 'defs-rare.json': {} }
const where = new Map()
const put = (file, w, e) => { files[file][w] = defs[w] = e; where.set(w, file) }
for (const [file, ws] of [['defs.json', words.filter(w => common.has(w))], ['defs-rare.json', words.filter(w => !common.has(w))]]) {
  for (const w of ws) {
    if (w in defs) continue // already set as a base word: keeps its own meaning
    const e = entry(w)
    if (!e) continue
    put(file, w, e)
    // The base word keeps its own meaning, so a pointer is never followed twice.
    if (e.startsWith('=')) put(where.get(e.slice(1)) ?? file, e.slice(1), meaningOf(e.slice(1)))
  }
}
// A base word set early may later have become a word with its own meaning
// that nothing points to (and isn't playable): drop it.
const pointed = new Set(Object.values(defs).filter(e => e.startsWith('=')).map(e => e.slice(1)))
const playable = new Set(words)
for (const out of Object.values(files)) for (const w of Object.keys(out)) if (!playable.has(w) && !pointed.has(w)) delete out[w]
const source = 'Princeton WordNet 3.1 via wordnet-db; plain meanings in scripts/defs-plain.json'
for (const [file, out] of Object.entries(files)) {
  const sorted = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]))
  writeFileSync(join(dataDir, file), JSON.stringify({ source, defs: sorted }) + '\n')
}
copyFileSync(join(pkg, 'LICENSE'), join(dataDir, 'DEFS-LICENSE.txt'))

// Report: coverage, and the longest everyday meanings (candidates for a plain one).
const has = ws => ws.filter(w => w in defs).length
console.log(`playable: ${has(words)} of ${words.length} have a meaning; everyday: ${has([...common])} of ${common.size}`)
const text = w => (defs[w]?.startsWith('=') ? defs[defs[w].slice(1)] : defs[w])?.slice(2) ?? ''
const longest = [...common].filter(w => w in defs && !defs[w].startsWith('=') && !(w in plain)).sort((a, b) => text(b).length - text(a).length).slice(0, 15)
console.log('longest everyday meanings (write a plain one in scripts/defs-plain.json?):')
for (const w of longest) console.log(`  ${w}: ${text(w)}`)
