import { describe, expect, it } from 'vitest'
import words from '../data/words.json'
import type { WordData } from './words'
import { seeded } from './rng'
import { BLOCKED } from './fillin'
import {
  boardFrom, byCount, byPattern, clearLetter, countsOf, decodings, encode, everyday, freeLetter, generate, isFull, isSolved, levelKey, LEVELS, lookWord,
  loadCipher, makeKey, nextOpen, patternOf, place, RULES, SAYINGS, sayingsAt, sentence, SHORT_WORDS, startGuess, starsFor, uniqueWith, xpFor, type Guess,
} from './cipher'

const EVERY = everyday(words as WordData)
const DICT = byPattern(EVERY)
const common = new Set(Object.values((words as WordData).common).flatMap(s => s.split(' ')))

/** Brute force: every way of picking one word per distinct code word from `ws`, kept only if the letters agree and stay one-to-one. */
function brute(code: string[], ws: string[]): string[] {
  const distinct = [...new Set(code)]
  const out: string[] = []
  const rec = (i: number, picked: string[]) => {
    if (i === distinct.length) {
      const m = new Map<string, string>(), back = new Map<string, string>()
      for (let k = 0; k < distinct.length; k++) for (let j = 0; j < distinct[k].length; j++) {
        const a = distinct[k][j], b = picked[k][j]
        if ((m.has(a) && m.get(a) !== b) || (back.has(b) && back.get(b) !== a)) return
        m.set(a, b); back.set(b, a)
      }
      out.push(code.map(w => [...w].map(c => m.get(c)).join('')).join(' '))
      return
    }
    for (const w of ws) if (w.length === distinct[i].length) rec(i + 1, [...picked, w])
  }
  rec(0, [])
  return out.sort()
}
const readings = (code: string[], ws: string[], fixed: Record<string, string> = {}) =>
  decodings(code, byPattern(ws), fixed).map(m => code.map(w => [...w].map(c => m[c]).join('')).join(' ')).sort()

describe('the sayings', () => {
  it('every word is an everyday word of up to six letters, and no blocked word', () => {
    for (const s of SAYINGS) for (const w of s.text.toLowerCase().split(' ')) {
      expect(/^[a-z]+$/.test(w), s.text).toBe(true)
      expect(w.length <= 2 ? SHORT_WORDS.includes(w) : common.has(w) && w.length <= 6, `${w} in ${s.text}`).toBe(true)
      expect(BLOCKED.has(w)).toBe(false)
    }
  })

  it('each level has sayings, every one with a topic and a meaning, and none twice', () => {
    for (const l of LEVELS) expect(sayingsAt(l).length).toBeGreaterThanOrEqual(5)
    expect(new Set(SAYINGS.map(s => s.text)).size).toBe(SAYINGS.length)
    for (const s of SAYINGS) {
      expect(s.topic.trim().length, s.text).toBeGreaterThan(0)
      expect(s.meaning.trim().length, s.text).toBeGreaterThan(10)
      expect(s.text).toBe(s.text.trim().replace(/\s+/g, ' '))
    }
  })

  it('Easy sayings always have an A, I or THE to start from', () => {
    for (const s of sayingsAt('easy')) expect(s.text.split(' ').some(w => w === 'A' || w === 'I' || w === 'THE'), s.text).toBe(true)
  })

  it("each saying's key letters are in it and fit in its level's given letters", () => {
    for (const s of SAYINGS) {
      expect(new Set(s.key).size, s.text).toBe(s.key.length)
      for (const c of s.key) expect(s.text, c).toContain(c)
      expect(s.key.length, s.text).toBeLessThanOrEqual(RULES[s.level].given)
    }
  })

  it('with its key letters given, every saying has exactly one answer in everyday words', () => {
    for (const s of SAYINGS) expect(uniqueWith(s.text, [...s.key], DICT), s.text).toBe(true)
  })

  it('the key letters are needed: without them the same search finds another answer', () => {
    for (const s of SAYINGS.filter(x => x.key)) expect(uniqueWith(s.text, [], DICT), s.text).toBe(false)
  })
})

describe('the exact solver', () => {
  it('matches a brute-force search on small word lists', () => {
    const ws = ['cat', 'dog', 'tag', 'god', 'act', 'cod', 'got', 'to', 'at', 'go', 'a', 'i', 'it', 'tide', 'deed', 'need', 'feed', 'noon', 'moon', 'dot']
    const cases = [['xyz'], ['xyz', 'zyx'], ['ab', 'ba'], ['abcd', 'eccd'], ['abba', 'ab'], ['a', 'ab', 'abc'], ['abc', 'dbe', 'fa'], ['abbc', 'dbbe'], ['abcd', 'cd']]
    for (const code of cases) expect(readings(code, ws), code.join(' ')).toEqual(brute(code, ws))
  })

  it('finds nothing for a word no word in the list fits', () => {
    expect(decodings(['abcdefghijk'], DICT)).toEqual([])
    const tiny = byPattern(['cat'])
    const b = boardFrom(SAYINGS.find(x => x.text === 'SAFETY FIRST')!, makeKey(seeded(2)), ['F'])
    expect(lookWord(b, startGuess(b), b.given, tiny)).toEqual({ word: 1, fits: 0 })
  })

  it('respects letters already known, and the limit', () => {
    const ws = ['cat', 'bat', 'hat', 'rat']
    expect(readings(['xyz'], ws, { x: 'h' })).toEqual(['hat'])
    expect(decodings(['xyz'], byPattern(ws), {}, 2)).toHaveLength(2)
    // A known letter that another code letter would also need rules that reading out.
    expect(readings(['xyz', 'wyz'], ws, { x: 'c' })).toEqual(['cat bat', 'cat hat', 'cat rat'])
  })

  it('letter patterns', () => {
    expect(patternOf('noon')).toBe(patternOf('deed'))
    expect(patternOf('noon')).not.toBe(patternOf('need'))
    expect(patternOf('a')).toBe('0')
  })
})

describe('keys and boards', () => {
  it('a key swaps every letter for a different one, and the same seed gives the same key', () => {
    for (let n = 0; n < 50; n++) {
      const k = makeKey(seeded(n))
      expect([...k].sort().join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
      for (let i = 0; i < 26; i++) expect(k[i]).not.toBe(String.fromCharCode(65 + i))
    }
    expect(makeKey(seeded(7))).toBe(makeKey(seeded(7)))
  })

  it('encodes letter by letter and keeps the spaces', () => {
    const k = makeKey(seeded(1))
    const code = encode('A FRIEND IN NEED', k)
    expect(code.split(' ').map(w => w.length)).toEqual([1, 6, 2, 4])
    expect(code[2]).toBe(k[5]) // F
    expect(code.split(' ')[3][1]).toBe(code.split(' ')[3][2]) // NEED's double E stays double
  })

  it('every level deals its own sayings, with the key letters and the right number given', () => {
    for (const l of LEVELS) for (let n = 0; n < 40; n++) {
      const b = generate(l, seeded(n))
      expect(b.saying.level).toBe(l)
      expect(b.given).toHaveLength(Math.max(RULES[l].given, b.saying.key.length))
      expect(new Set(b.given).size).toBe(b.given.length)
      const plain = b.given.map(c => b.truth[c])
      for (const c of b.saying.key) expect(plain).toContain(c)
      // The truth reads the saying back.
      expect([...b.code].map(c => (c === ' ' ? ' ' : b.truth[c])).join('')).toBe(b.saying.text)
      expect(b.order).toEqual([...new Set(b.code.replace(/ /g, ''))])
    }
  })

  it('a board from another level is no reason to skip a saying', () => {
    const easy = generate('easy', seeded(5))
    const seen = new Set<string>()
    for (let n = 0; n < 200; n++) seen.add(generate('hard', seeded(n), easy).saying.text)
    expect(seen.size).toBe(sayingsAt('hard').length)
  })

  it('the same seed deals the same board, and the saying just played is not dealt again', () => {
    expect(generate('medium', seeded(3))).toEqual(generate('medium', seeded(3)))
    for (const l of LEVELS) for (let n = 0; n < 20; n++) {
      const a = generate(l, seeded(n))
      expect(generate(l, seeded(n + 100), a).saying.text).not.toBe(a.saying.text)
    }
  })
})

describe('playing a board', () => {
  const s = SAYINGS.find(x => x.text === 'A FRIEND IN NEED IS A FRIEND INDEED')!
  const key = 'QWERTYUIOPASDFGHJKLZXCVBNM'
  const b = boardFrom(s, key, ['S', 'E', 'N'])

  it('starts with only the given letters', () => {
    expect(b.given).toEqual(['L', 'T', 'F'])
    expect(startGuess(b)).toEqual({ L: 'S', T: 'E', F: 'N' })
    expect(isFull(b, startGuess(b))).toBe(false)
  })

  it('a real letter stands for one code letter only, and locked letters never change', () => {
    let g: Guess = startGuess(b)
    g = place(g, 'R', 'D', b.given)
    expect(g.R).toBe('D')
    g = place(g, 'Q', 'D', b.given) // moves D from R to Q
    expect(g).toEqual({ L: 'S', T: 'E', F: 'N', Q: 'D' })
    expect(place(g, 'L', 'X', b.given)).toBe(g) // given letter
    expect(place(g, 'Q', 'E', b.given)).toBe(g) // E belongs to a given letter
    expect(clearLetter(g, 'Q', b.given)).toEqual(startGuess(b))
    expect(clearLetter(g, 'L', b.given)).toBe(g)
    expect(clearLetter(g, 'K', b.given)).toBe(g)
  })

  it('solved only when every letter is right; full but wrong is not', () => {
    const right: Guess = { ...b.truth }
    expect(isSolved(b, right)).toBe(true)
    const wrong = { ...right, Q: right.O, O: right.Q }
    expect(isFull(b, wrong)).toBe(true)
    expect(isSolved(b, wrong)).toBe(false)
  })

  it('counts letters and sorts by count', () => {
    const n = countsOf(b)
    expect(Object.values(n).reduce((x, y) => x + y, 0)).toBe(s.text.replace(/ /g, '').length)
    const order = byCount(b)
    for (let i = 1; i < order.length; i++) expect(n[order[i - 1]]).toBeGreaterThanOrEqual(n[order[i]])
    expect(order[0]).toBe('T') // E, the most used letter
  })

  it('moves to the next open letter in reading order', () => {
    const g = startGuess(b)
    expect(nextOpen(b, g, null)).toBe('Q')
    expect(nextOpen(b, g, 'Q')).toBe('Y')
    expect(nextOpen(b, { ...b.truth }, 'Q')).toBeNull()
  })

  it('hint 2 rings the word fewest everyday words fit, counting only certain letters', () => {
    const g = startGuess(b)
    const w = lookWord(b, g, b.given, DICT)!
    expect(b.code.split(' ')[w.word]).toBe('FTTR') // NEED: with E and N given, only one word fits, and it is shorter than INDEED
    expect(w.fits).toBe(1)
    expect(lookWord(b, { ...b.truth }, b.given, DICT)).toBeNull()
  })

  it('hint 3 gives the most used letter that is still wrong', () => {
    const g = startGuess(b)
    const c = freeLetter(b, g, b.given)!
    expect(b.given).not.toContain(c)
    expect(countsOf(b)[c]).toBe(Math.max(...b.order.filter(x => !b.given.includes(x)).map(x => countsOf(b)[x])))
    expect(freeLetter(b, { ...b.truth }, b.given)).toBeNull()
  })
})

describe('scoring', () => {
  it('stars, XP and tags', () => {
    expect([0, 1, 2, 3, 5].map(starsFor)).toEqual([3, 2, 2, 1, 1])
    expect(xpFor('easy', 3)).toBe(50)
    expect(xpFor('hard', 1)).toBe(70)
    expect(levelKey('medium')).toBe('cipher:medium')
    expect(sentence('A FRIEND IN NEED')).toBe('A friend in need')
  })

  it('loads the words once, lazily, grouped by pattern', async () => {
    const a = loadCipher(), b = loadCipher()
    expect(a).toBe(b)
    expect((await a).get(patternOf('need'))).toContain('need')
  })

  it('everyday words include the short ones and leave blocked words out', () => {
    for (const w of SHORT_WORDS) expect(EVERY.has(w)).toBe(true)
    for (const w of BLOCKED) expect(EVERY.has(w)).toBe(false)
  })
})
