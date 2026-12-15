import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { checkStep, distances, hamming, loadWords, makeDict, parseWords, WORD_LENGTHS, type WordData } from './words'

// Independent model: a word's neighbours by scanning the whole list letter by
// letter, and distances by growing the reached set one layer at a time with
// that scan. Nothing here uses the buckets or the queue under test.
function oneApart(a: string, b: string) {
  if (a.length !== b.length) return false
  let n = 0
  for (let i = 0; i < a.length; i++) if (a.charAt(i) !== b.charAt(i)) n++
  return n === 1
}
function layered(list: readonly string[], from: string, only?: (w: string) => boolean) {
  const d = new Map([[from, 0]])
  let frontier = [from]
  for (let k = 1; frontier.length; k++) {
    const next = list.filter(w => !d.has(w) && (!only || only(w)) && frontier.some(f => oneApart(f, w)))
    next.forEach(w => d.set(w, k))
    frontier = next
  }
  return d
}

const DICTS = parseWords(data as WordData)
const FIX = makeDict(4, ['cold', 'cord', 'card', 'ward', 'warm', 'word', 'worm', 'wold', 'idea', 'idea', 'toolong', 'cat'], ['cold', 'warm', 'card', 'idea', 'zzzz'])

describe('hamming', () => {
  it('counts the places two words differ', () => {
    expect(hamming('cold', 'cold')).toBe(0)
    expect(hamming('cold', 'cord')).toBe(1)
    expect(hamming('cold', 'warm')).toBe(4)
  })
})

describe('makeDict', () => {
  it('keeps one length, drops repeats, sorts, and only counts common words that are playable', () => {
    expect(FIX.all).toEqual(['card', 'cold', 'cord', 'idea', 'ward', 'warm', 'wold', 'word', 'worm'])
    expect(FIX.common).toEqual(['card', 'cold', 'idea', 'warm'])
    expect(FIX.has('cold')).toBe(true)
    expect(FIX.has('cat')).toBe(false)
    expect(FIX.isCommon('cord')).toBe(false)
    expect(FIX.isCommon('zzzz')).toBe(false)
  })
  it('finds neighbours, and none for an island word or a word not in the list', () => {
    expect(FIX.neighbours('cold').sort()).toEqual(['cord', 'wold'])
    expect(FIX.neighbours('idea')).toEqual([])
    expect(FIX.neighbours('qqqq')).toEqual([])
  })
  it('matches a full scan for every 3-letter word and a sample of longer ones', () => {
    const d3 = DICTS[3]
    for (const w of d3.all) expect(d3.neighbours(w).sort()).toEqual(d3.all.filter(x => oneApart(w, x)))
    for (const n of [4, 5, 6] as const) {
      const d = DICTS[n]
      for (let i = 0; i < d.all.length; i += Math.ceil(d.all.length / 60)) {
        const w = d.all[i]
        expect(d.neighbours(w).sort()).toEqual(d.all.filter(x => oneApart(w, x)))
      }
    }
  })
})

describe('distances', () => {
  it('is the exact fewest steps on a small network', () => {
    const d = distances(FIX, 'cold')
    expect(Object.fromEntries(d)).toEqual({ cold: 0, cord: 1, wold: 1, card: 2, word: 2, ward: 3, worm: 3, warm: 4 })
    expect(d.has('idea')).toBe(false)
  })
  it('can be limited to some words', () => {
    expect(distances(FIX, 'cold', w => w !== 'cord').get('warm')).toBe(4)
    expect(distances(FIX, 'cold', w => w !== 'cord' && w !== 'wold').size).toBe(1)
  })
  it('matches the layered scan on real words', () => {
    const d3 = DICTS[3]
    for (const from of ['cat', 'dog', 'ink', d3.all[100]]) {
      expect(distances(d3, from)).toEqual(layered(d3.all, from))
      expect(distances(d3, from, d3.isCommon)).toEqual(layered(d3.all, from, d3.isCommon))
    }
    const d4 = DICTS[4]
    expect(distances(d4, 'cold')).toEqual(layered(d4.all, 'cold'))
  })
})

describe('checkStep', () => {
  it('names the first rule a step breaks', () => {
    expect(checkStep(FIX, 'cold', 'cord')).toBe('ok')
    expect(checkStep(FIX, 'cold', 'cold')).toBe('same')
    expect(checkStep(FIX, 'cold', 'colds')).toBe('length')
    expect(checkStep(FIX, 'cold', 'card')).toBe('two')
    expect(checkStep(FIX, 'cold', 'colt')).toBe('word')
  })
})

describe('the bundled word lists', () => {
  it('hold plain words of the right length, sorted, with common words inside the big list', () => {
    for (const n of WORD_LENGTHS) {
      const d = DICTS[n], raw = (data as WordData).all[n].split(' ')
      expect(raw).toEqual(d.all)
      expect(d.all.every(w => w.length === n && /^[a-z]+$/.test(w))).toBe(true)
      expect(d.common.every(w => d.has(w))).toBe(true)
      expect((data as WordData).common[n].split(' ')).toEqual(d.common)
    }
  })
  it('are big: thousands of words to play with', () => {
    expect(DICTS[3].all.length).toBeGreaterThan(600)
    expect(DICTS[4].all.length).toBeGreaterThan(2400)
    expect(DICTS[5].all.length).toBeGreaterThan(5000)
    expect(DICTS[6].all.length).toBeGreaterThan(8000)
    expect(DICTS[4].common.length).toBeGreaterThan(800)
  })
  it('know everyday words and leave out names and offensive words', () => {
    for (const w of ['cat', 'dog', 'cold', 'warm', 'stone', 'bridge', 'colour', 'color']) expect(DICTS[w.length as 3].has(w)).toBe(true)
    for (const w of ['fuck', 'shit', 'cunt', 'slut', 'whore', 'fag', 'kike', 'spic', 'nigga', 'bitch', 'paris']) expect(DICTS[w.length as 3].has(w)).toBe(false)
  })
  it('parse an empty length as no words', () => {
    const d = parseWords({ all: { 3: 'cat cot' }, common: {} })
    expect(d[3].all).toEqual(['cat', 'cot'])
    expect(d[3].common).toEqual([])
    expect(d[6].all).toEqual([])
  })
  it('load once, lazily', async () => {
    const p = loadWords()
    expect(loadWords()).toBe(p)
    const d = await p
    expect(d[4].all).toEqual(DICTS[4].all)
  })
})
