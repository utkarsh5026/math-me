import { describe, expect, it } from 'vitest'
import short from '../data/words.json'
import long from '../data/words-long.json'
import { seeded } from './rng'
import type { WordData } from './words'
import {
  BANNED, bits, boardFor, byEnding, check, generate, halfWord, isSeven, lengthsLeft, LEVELS, levelKey, loadHive,
  makeHiveDict, maskOf, MIN_LEN, needFor, RULES, stageOf, STAGES, starsFor, startsLeft, xpFor, type Board,
} from './hive'

const D = makeHiveDict(short as WordData, long as WordData)
const split = (s: string | undefined) => (s ? s.split(' ') : [])
const flat = (f: WordData, k: 'all' | 'common') => Object.values(f[k]).flatMap(split)
const COMMON = new Set([...flat(short as WordData, 'common'), ...flat(long as WordData, 'common')])
const ALL = new Set([...COMMON, ...flat(short as WordData, 'all'), ...flat(long as WordData, 'all')])

// Independent model: a word fits a board when every letter is one of the seven
// and the middle letter is in it (checked letter by letter, no bit masks).
const fits = (w: string, letters: string, centre: string) =>
  w.length >= MIN_LEN && !w.includes(BANNED) && [...w].every(c => letters.includes(c)) && w.includes(centre)

const FIX = makeHiveDict(
  { all: { 4: 'tack taco acta', 5: 'stack', 9: 'attacking' }, common: { 4: 'tack tick', 6: 'acting', 9: 'attacking' } },
  { all: { 7: 'tacking', 8: '' }, common: { 7: '' } },
)

describe('masks', () => {
  it('give a bit per letter and count them', () => {
    expect(maskOf('a')).toBe(1)
    expect(maskOf('cab')).toBe(7)
    expect(bits(maskOf('attacking'))).toBe(7)
    expect(bits(0)).toBe(0)
    expect(isSeven('attacking')).toBe(true)
    expect(isSeven('acting')).toBe(false)
  })
})

describe('makeHiveDict', () => {
  it('keeps every word of 4+ letters without S, marked everyday or not, and seeds from everyday sevens', () => {
    expect(FIX.words.map(x => x.w)).toEqual(['acta', 'acting', 'attacking', 'tack', 'tacking', 'taco', 'tick'])
    expect(FIX.words.find(x => x.w === 'tack')!.common).toBe(true)
    expect(FIX.words.find(x => x.w === 'taco')!.common).toBe(false)
    expect(FIX.seeds).toEqual([maskOf('attacking')])
  })

  it('the real lists give hundreds of seeds, none with S', () => {
    expect(D.seeds.length).toBeGreaterThan(300)
    for (const m of D.seeds) expect(bits(m) === 7 && !(m & maskOf('s'))).toBe(true)
    expect(D.words.every(x => x.w.length >= MIN_LEN && !x.w.includes('s'))).toBe(true)
  })
})

describe('boardFor', () => {
  it('lists every everyday word and every other word that fits, A–Z', () => {
    const b = boardFor(FIX, 'easy', 'tcakgin', 'c')
    expect(b.letters).toBe('acgiknt')
    expect(b.common).toEqual(['acting', 'attacking', 'tack', 'tick'])
    expect(b.extra).toEqual(['acta', 'tacking'])
  })

  it('matches a letter-by-letter scan of the real lists', () => {
    for (const [letters, centre] of [['acgiknt', 'c'], ['abelopr', 'p'], ['aefinrt', 'r']]) {
      const b = boardFor(D, 'medium', letters, centre)
      const want = [...ALL].filter(w => fits(w, letters, centre)).sort()
      expect([...b.common, ...b.extra].sort()).toEqual(want)
      expect(b.common.every(w => COMMON.has(w))).toBe(true)
      expect(b.extra.some(w => COMMON.has(w))).toBe(false)
    }
  })
})

describe('generate', () => {
  it('deals fair boards on every level: a seven, the right number of everyday words', () => {
    for (const level of LEVELS) {
      for (let s = 1; s <= 5; s++) {
        const b = generate(D, level, seeded(s * 31 + level.length))
        const [lo, hi] = RULES[level].words
        expect(b.level).toBe(level)
        expect(b.letters).toHaveLength(7)
        expect(new Set(b.letters).size).toBe(7)
        expect(b.letters).not.toContain('s')
        expect(b.letters).toContain(b.centre)
        expect(b.common.length).toBeGreaterThanOrEqual(lo)
        expect(b.common.length).toBeLessThanOrEqual(hi)
        expect(b.common.some(isSeven)).toBe(true)
        expect(b.common.every(w => fits(w, b.letters, b.centre))).toBe(true)
      }
    }
  })

  it('is repeatable from a seed and never deals the same board twice in a row', () => {
    const a = generate(D, 'easy', seeded(5)), b = generate(D, 'easy', seeded(5))
    expect(a).toEqual(b)
    for (let s = 1; s < 30; s++) {
      const next = generate(D, 'easy', seeded(5), a)
      expect(next.letters + next.centre).not.toBe(a.letters + a.centre)
    }
    // With one seed the only way to avoid the last board is another middle letter.
    const one = { words: D.words, seeds: [maskOf('attacking')] }
    const first = generate(one, 'easy', seeded(2))
    for (let s = 1; s < 10; s++) expect(generate(one, 'easy', seeded(s), first).centre).not.toBe(first.centre)
  })

  it('uses Math.random when no generator is given', () => {
    expect(generate(D, 'hard').letters).toHaveLength(7)
  })
})

describe('check', () => {
  const b: Board = boardFor(FIX, 'easy', 'acgiknt', 'c')
  it('says what a typed word is, in order', () => {
    expect(check(b, [], 'tac')).toBe('short')
    expect(check(b, [], 'zzzz')).toBe('letters')
    expect(check(b, [], 'stack')).toBe('letters')
    expect(check(b, [], 'tint')).toBe('centre')
    expect(check(b, ['tack'], 'tack')).toBe('found')
    expect(check(b, [], 'tack')).toBe('common')
    expect(check(b, [], 'acta')).toBe('bonus')
    expect(check(b, [], 'tacc')).toBe('word')
  })
})

describe('stages and score', () => {
  it('reaches each stage at its share of the words, rounding up', () => {
    expect(STAGES.map(s => s.at)).toEqual([0, 0.25, 0.5, 0.75, 1])
    const t = 14
    expect([0, 3, 4, 6, 7, 10, 11, 13, 14].map(n => stageOf(n, t))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4])
    expect([0, 1, 2, 3, 4].map(s => needFor(s, t))).toEqual([0, 4, 7, 11, 14])
  })

  it('gives stars from Halfway, and the last hint caps them at 2', () => {
    expect([0, 1, 2, 3, 4].map(s => starsFor(s, false))).toEqual([0, 0, 1, 2, 3])
    expect([0, 1, 2, 3, 4].map(s => starsFor(s, true))).toEqual([0, 0, 1, 2, 2])
  })

  it('pays board XP once a star is earned, else 10', () => {
    expect(xpFor('easy', 0)).toBe(10)
    expect(xpFor('easy', 1)).toBe(30)
    expect(xpFor('medium', 2)).toBe(50)
    expect(xpFor('hard', 3)).toBe(90)
    expect(levelKey('hard')).toBe('hive:hard')
  })
})

describe('hints', () => {
  const left = ['tick', 'tack', 'acting', 'attacking', 'taint']
  it('count the words left by length and by first two letters', () => {
    expect(lengthsLeft(left)).toEqual([[4, 2], [5, 1], [6, 1], [9, 1]])
    expect(startsLeft(left)).toEqual([['ac', 1], ['at', 1], ['ta', 2], ['ti', 1]])
    expect(lengthsLeft([])).toEqual([])
  })

  it('half of the shortest word left, A–Z among ties', () => {
    expect(halfWord(left)).toEqual({ word: 'tack', shown: 'ta__' })
    expect(halfWord(['taint', 'acting'])).toEqual({ word: 'taint', shown: 'tai__' })
    expect(halfWord(['tock', 'tick', 'tack', 'tuck'])!.word).toBe('tack')
    expect(halfWord([])).toBeNull()
  })
})

describe('byEnding', () => {
  it('groups by shared endings, biggest first, lone ones into other', () => {
    expect(byEnding(['acting', 'tacking', 'eating', 'potter', 'later', 'tick', 'nation', 'ration', 'happy'])).toEqual([
      { ending: 'ing', words: ['acting', 'tacking', 'eating'] },
      { ending: 'er', words: ['potter', 'later'] },
      { ending: 'ion', words: ['nation', 'ration'] },
      { ending: 'other', words: ['happy', 'tick'] },
    ])
  })

  it('needs three letters before an ending, and leaves out an empty other', () => {
    expect(byEnding(['ring', 'king'])).toEqual([{ ending: 'other', words: ['king', 'ring'] }])
    expect(byEnding(['acting', 'eating'])).toEqual([{ ending: 'ing', words: ['acting', 'eating'] }])
    expect(byEnding([])).toEqual([])
    expect(byEnding(['potter', 'later', 'acting', 'eating', 'nation', 'ration']).map(g => g.ending)).toEqual(['er', 'ing', 'ion'])
    expect(byEnding(['nation', 'ration', 'acting', 'eating', 'potter', 'later']).map(g => g.ending)).toEqual(['er', 'ing', 'ion'])
  })
})

describe('loadHive', () => {
  it('loads both lists once', async () => {
    const p = loadHive()
    expect(loadHive()).toBe(p)
    expect((await p).seeds).toEqual(D.seeds)
  })
})
