import { describe, expect, it } from 'vitest'
import everyday from '../data/defs.json'
import rareFile from '../data/defs-rare.json'
import words from '../data/words.json'
import wordsLong from '../data/words-long.json'
import plainFile from '../../scripts/defs-plain.json'
import formsFile from '../../scripts/defs-forms.json'
import blocklistSource from '../../scripts/blocklist.mjs?raw'
import { KIND_NAMES, loadDefs, loadMeaning, parseDefs, wordsIn, type DefsData } from './defs'
import type { WordData } from './words'

const common = everyday as DefsData
const rare = rareFile as DefsData
const merged: Record<string, string> = { ...rare.defs, ...common.defs }
const split = (d: WordData, which: 'all' | 'common') => Object.values(d[which]).flatMap(s => s.split(' '))
const lists = [words, wordsLong] as WordData[]
const playable = new Set(lists.flatMap(d => split(d, 'all')))
const everydayWords = [...new Set(lists.flatMap(d => split(d, 'common')))]
const { _about: _p, ...plain } = plainFile as Record<string, string>
const { _about: _f, ...forms } = formsFile as Record<string, string>

// The word blocklist the lists are built with, read from its source so the
// two can't drift apart.
const BLOCK = new Set(blocklistSource.match(/`([^`]*)`/)![1].trim().split(/\s+/))
// Words that must never appear in a meaning. Not the whole blocklist: glosses
// use the donkey's ASS, genus HOMO and the bird TIT innocently.
const NEVER = ['fuck', 'fucked', 'shit', 'cunt', 'whore', 'whores', 'slut', 'porn', 'sex', 'sexual', 'intercourse', 'genitals', 'penis', 'vagina', 'anus', 'obscene', 'vulgar', 'offensive', 'slur', 'derogatory']

describe('parseDefs', () => {
  const d = parseDefs(
    { source: 't', defs: { bag: 'n a flexible container', bags: '=bag', ran: '=run', loop: '=bags', odd: 'x what', bare: 'n ', run: 'v go fast' } },
    { source: 't2', defs: { run: 'v move fast on foot', gone: '=nowhere' } },
  )
  it('reads a meaning with its kind', () => {
    expect(d.meaning('bag')).toEqual({ word: 'bag', base: 'bag', kind: 'n', text: 'a flexible container' })
  })
  it('follows a form to its base word, one step', () => {
    expect(d.meaning('BAGS')).toEqual({ word: 'bags', base: 'bag', kind: 'n', text: 'a flexible container' })
    expect(d.meaning('loop')).toBeNull() // a pointer to a pointer is never followed
  })
  it('lets a later file win', () => {
    expect(d.meaning('ran')?.text).toBe('move fast on foot')
    expect(d.size).toBe(8)
  })
  it('gives null for missing, broken and badly formed entries', () => {
    expect(d.meaning('the')).toBeNull()
    expect(d.meaning('gone')).toBeNull()
    expect(d.meaning('odd')).toBeNull()
    expect(d.meaning('bare')).toBeNull()
  })
  it('names every kind', () => {
    expect(Object.keys(KIND_NAMES).sort()).toEqual(['a', 'n', 'r', 'v'])
  })
})

describe('the bundled meanings', () => {
  const all = parseDefs(common, rare)
  const day = parseDefs(common)

  it('are well formed: a kind and plain text, or a pointer', () => {
    for (const [w, e] of Object.entries(merged)) {
      expect(w).toMatch(/^[a-z]+$/)
      expect(e, w).toMatch(/^(=[a-z]+|[nvar] [^\s|`][^|`\n]{0,299})$/)
    }
  })

  it('every pointer leads to a meaning of its own, and the everyday file stands alone', () => {
    for (const [file, defs] of [['everyday', common.defs], ['all', merged]] as const) {
      for (const [w, e] of Object.entries(defs)) {
        if (!e.startsWith('=')) continue
        const target = defs[e.slice(1)]
        expect(target, `${file}: ${w} -> ${e}`).toBeDefined()
        expect(target.startsWith('='), `${file}: ${w} -> ${e}`).toBe(false)
      }
    }
  })

  it('cover the words the games use, and only those and their bases', () => {
    const bases = new Set(Object.values(merged).filter(e => e.startsWith('=')).map(e => e.slice(1)))
    for (const w of Object.keys(merged)) expect(playable.has(w) || bases.has(w), w).toBe(true)
    for (const w of Object.keys(common.defs)) expect(everydayWords.includes(w) || bases.has(w), w).toBe(true)
    const covered = everydayWords.filter(w => day.meaning(w)).length
    expect(covered / everydayWords.length).toBeGreaterThan(0.98)
    expect(all.size).toBeGreaterThan(28000)
  })

  it('never hold a blocked word, as a word or inside a meaning', () => {
    expect(BLOCK.size).toBeGreaterThan(100)
    for (const [w, e] of Object.entries(merged)) {
      expect(BLOCK.has(w), w).toBe(false)
      if (e.startsWith('=')) expect(BLOCK.has(e.slice(1)), w).toBe(false)
      if (e.startsWith('=')) continue
      const tokens = e.toLowerCase().split(/[^a-z]+/)
      for (const t of NEVER) expect(tokens.includes(t), `${w}: ${e}`).toBe(false)
    }
  })

  it('use the plain meanings people wrote', () => {
    expect(Object.keys(plain).length).toBeGreaterThan(0)
    for (const [w, e] of Object.entries(plain)) {
      expect(e, w).toMatch(/^[nvar] \S/)
      if (playable.has(w)) expect(merged[w], w).toBe(e)
    }
  })

  it('send irregular forms to their base word', () => {
    for (const [form, base] of Object.entries(forms)) {
      if (!(form in merged) || !merged[form].startsWith('=')) continue
      expect(merged[form], form).toBe(`=${base}`)
    }
    expect(day.meaning('ran')?.base).toBe('run')
    expect(day.meaning('feet')?.base).toBe('foot')
    expect(day.meaning('mice')?.base).toBe('mouse')
  })

  it('locks in a few known words', () => {
    expect(day.meaning('cold')).toEqual({ word: 'cold', base: 'cold', kind: 'a', text: 'having a low temperature; not warm' })
    expect(day.meaning('bags')).toMatchObject({ base: 'bag', kind: 'n', text: 'a flexible container with a single opening' })
    expect(day.meaning('parks')?.base).toBe('park') // not Rosa Parks: names are skipped
    expect(day.meaning('bones')?.base).toBe('bone') // not WordNet's rare sense, a percussion instrument
    expect(day.meaning('stone')?.text).toBe('a lump or mass of hard consolidated mineral matter')
    expect(day.meaning('the')).toBeNull()
  })
})

describe('loadDefs', () => {
  it('loads each set once; the rare set is a superset of the everyday one', async () => {
    const p = loadDefs()
    expect(loadDefs()).toBe(p)
    const r = loadDefs({ rare: true })
    expect(loadDefs({ rare: true })).toBe(r)
    const [d, all] = await Promise.all([p, r])
    expect(d.size).toBe(Object.keys(common.defs).length)
    expect(all.size).toBe(Object.keys(merged).length)
    expect(d.meaning('zebra')).toBeNull()
    expect(all.meaning('zebra')?.kind).toBe('n')
  })
})

describe('loadMeaning', () => {
  it('finds everyday words, then rare ones, else null', async () => {
    expect((await loadMeaning('Cold'))?.text).toBe('having a low temperature; not warm')
    expect((await loadMeaning('zebra'))?.kind).toBe('n') // only in the rare file
    expect(await loadMeaning('the')).toBeNull()
  })
})

describe('wordsIn', () => {
  it('lists each word once, lowercase, in order', () => {
    expect(wordsIn('A FRIEND IN NEED IS A FRIEND INDEED')).toEqual(['a', 'friend', 'in', 'need', 'is', 'indeed'])
    expect(wordsIn("Don't panic!")).toEqual(['don', 't', 'panic'])
    expect(wordsIn('')).toEqual([])
  })
})
