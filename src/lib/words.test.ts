import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import longData from '../data/words-long.json'
import blocklistSource from '../../scripts/blocklist.mjs?raw'
import { anagramKey, checkStep, distances, fitsPattern, hamming, isBlank, loadWords, makeDict, parseWords, WORD_LENGTHS, type WordData } from './words'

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

// Independent models for anagrams and patterns: count each letter, and
// compare place by place. Neither sorts letters or uses the indexes under test.
function sameLetters(a: string, b: string) {
  if (a.length !== b.length) return false
  const n = new Map<string, number>()
  for (const c of a) n.set(c, (n.get(c) ?? 0) + 1)
  for (const c of b) { const k = n.get(c); if (!k) return false; n.set(c, k - 1) }
  return true
}
function fits(p: string, w: string) {
  return p.length === w.length && [...p].every((c, i) => c === '_' || c === '?' || c === w.charAt(i))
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

describe('anagramKey', () => {
  it('sorts the letters, so anagrams share a key and others do not', () => {
    expect(anagramKey('stone')).toBe('enost')
    expect(anagramKey('Notes')).toBe('enost')
    expect(anagramKey('onset')).toBe(anagramKey('tones'))
    expect(anagramKey('stone')).not.toBe(anagramKey('stony'))
    expect(anagramKey('')).toBe('')
  })
})

describe('fitsPattern', () => {
  it('takes _ or ? as any letter and needs every other letter to match', () => {
    expect(isBlank('_')).toBe(true)
    expect(isBlank('?')).toBe(true)
    expect(isBlank('a')).toBe(false)
    expect(fitsPattern('c_ld', 'cold')).toBe(true)
    expect(fitsPattern('c?ld', 'cold')).toBe(true)
    expect(fitsPattern('c_ld', 'cord')).toBe(false)
    expect(fitsPattern('____', 'warm')).toBe(true)
    expect(fitsPattern('cold', 'cold')).toBe(true)
    expect(fitsPattern('C_LD', 'Cold')).toBe(true)
  })
  it('never fits a word of another length', () => {
    expect(fitsPattern('c_ld', 'colds')).toBe(false)
    expect(fitsPattern('___', 'cold')).toBe(false)
  })
})

describe('anagrams', () => {
  const ANA = makeDict(4, ['stop', 'pots', 'tops', 'spot', 'post', 'opts', 'tubs', 'stub', 'bust', 'cold'], ['stop', 'spot'])
  it('finds every word with the same letters, sorted, from a word or any jumble', () => {
    expect(ANA.anagrams('stop')).toEqual(['opts', 'post', 'pots', 'spot', 'stop', 'tops'])
    expect(ANA.anagrams('TSOP')).toEqual(['opts', 'post', 'pots', 'spot', 'stop', 'tops'])
    expect(ANA.anagrams('bust')).toEqual(['bust', 'stub', 'tubs'])
    expect(ANA.anagrams('dloc')).toEqual(['cold'])
  })
  it('finds none for letters that spell nothing, or the wrong number of letters', () => {
    expect(ANA.anagrams('qzxj')).toEqual([])
    expect(ANA.anagrams('stops')).toEqual([])
    expect(ANA.anagrams('')).toEqual([])
  })
  it('hands out a copy, so changing an answer changes nothing inside', () => {
    ANA.anagrams('stop').push('zzzz')
    expect(ANA.anagrams('stop')).toHaveLength(6)
  })
  it('matches a full scan for every 3-letter word and a sample of longer ones', () => {
    const d3 = DICTS[3]
    for (const w of d3.all) expect(d3.anagrams(w)).toEqual(d3.all.filter(x => sameLetters(w, x)))
    for (const n of [4, 5, 6] as const) {
      const d = DICTS[n]
      for (let i = 0; i < d.all.length; i += Math.ceil(d.all.length / 60)) {
        const w = d.all[i]
        expect(d.anagrams(w)).toEqual(d.all.filter(x => sameLetters(w, x)))
      }
    }
  })
  it('knows everyday anagrams', () => {
    expect(DICTS[5].anagrams('stone')).toEqual(expect.arrayContaining(['notes', 'onset', 'stone', 'tones']))
    expect(DICTS[4].anagrams('evil')).toEqual(expect.arrayContaining(['live', 'veil', 'vile']))
    expect(DICTS[6].anagrams('listen')).toEqual(expect.arrayContaining(['enlist', 'listen', 'silent', 'tinsel']))
  })
})

describe('matching', () => {
  it('finds every word that fits, sorted', () => {
    expect(FIX.matching('wor_')).toEqual(['word', 'worm'])
    expect(FIX.matching('c__d')).toEqual(['card', 'cold', 'cord'])
    expect(FIX.matching('?o?d')).toEqual(['cold', 'cord', 'wold', 'word'])
    expect(FIX.matching('WAR?')).toEqual(['ward', 'warm'])
    expect(FIX.matching('cold')).toEqual(['cold'])
  })
  it('finds every word for an all-blank pattern, as a copy', () => {
    const all = FIX.matching('____')
    expect(all).toEqual(FIX.all)
    all.pop()
    expect(FIX.matching('????')).toEqual(FIX.all)
  })
  it('finds none for a letter no word has there, or the wrong length', () => {
    expect(FIX.matching('z___')).toEqual([])
    expect(FIX.matching('c_zd')).toEqual([])
    expect(FIX.matching('c_l')).toEqual([])
    expect(FIX.matching('c_lds')).toEqual([])
  })
  it('matches a full scan on real words, whichever fixed letter is rarest', () => {
    for (const n of WORD_LENGTHS) {
      const d = DICTS[n]
      const patterns = ['_'.repeat(n), 'q' + '_'.repeat(n - 1), '_'.repeat(n - 1) + 'e', 's' + '_'.repeat(n - 2) + 'x', 'e' + '?'.repeat(n - 2) + 'z']
      // Blank out every other letter of a sample of words, from both ends.
      for (let i = 0; i < d.all.length; i += Math.ceil(d.all.length / 40)) {
        const w = d.all[i]
        patterns.push([...w].map((c, k) => (k % 2 ? '_' : c)).join(''), [...w].map((c, k) => (k % 2 ? c : '?')).join(''))
      }
      for (const p of patterns) expect(d.matching(p)).toEqual(d.all.filter(w => fits(p, w)))
    }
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

describe('the blocklist', () => {
  // Read from scripts/blocklist.mjs itself, so the test and the build can't drift apart.
  const BLOCK = blocklistSource.match(/`([^`]*)`/)![1].trim().split(/\s+/)
  it('keeps every blocked word and its listed forms out of both word lists', () => {
    expect(BLOCK).toEqual(expect.arrayContaining(['cum', 'cums', 'cumming', 'farting', 'damns']))
    const files = [data, longData] as WordData[]
    const words = new Set(files.flatMap(f => [...Object.values(f.all), ...Object.values(f.common)].flatMap(s => s.split(' '))))
    for (const w of BLOCK) expect(words.has(w), w).toBe(false)
  })
})
