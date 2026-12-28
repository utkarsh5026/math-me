import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { parseWords, type WordData } from './words'
import { seeded } from './rng'
import {
  ANIMALS, arguablyHides, binTakes, BODY, checkBin, decoys, doubleFits, EXTRA, HEARTS, hidden, isMeaning, judge, levelKey, LEVELS, makeBoard, makePool,
  maskOf, MEANING_IDS, MEANING_LISTS, nextPeek, NEVER, NUMBERS, RARE_ANIMALS, revealBins, RULE_IDS, RULES, RULES_FOR, SKIP, splits, starsFor, TWO_MEANINGS, twoMeanings, xpForBoard, type Board, type RuleId,
} from './groups'

const DICTS = parseWords(data as WordData)
const EVERYDAY = [3, 4, 5, 6].flatMap(n => DICTS[n as 3].common)
const POOL = makePool(EVERYDAY)

// Independent model of "fair": every split of the 16 words into 4 unordered
// groups of 4 where each group shares a rule, found by trying every partition
// (2.6 million at most) and checking each group with the rule tests directly.
function brute(words: readonly string[]): string[][][] {
  const out: string[][][] = []
  const shares = (g: string[]) => RULE_IDS.some(id => g.every(w => RULES[id].test(w)))
  const rec = (left: string[], acc: string[][]): void => {
    if (!left.length) { out.push(acc); return }
    const [a, ...rest] = left
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) for (let k = j + 1; k < rest.length; k++) {
      const g = [a, rest[i], rest[j], rest[k]]
      if (shares(g)) rec(rest.filter((_, x) => x !== i && x !== j && x !== k), [...acc, g])
    }
  }
  rec([...words], [])
  return out
}
const norm = (split: string[][]) => split.map(g => [...g].sort().join(' ')).sort()

describe('the rules', () => {
  it('fit their own examples', () => {
    for (const id of RULE_IDS) expect(RULES[id].test(RULES[id].example.toLowerCase()), id).toBe(true)
  })

  it('check the letters as stated', () => {
    const yes: Record<RuleId, string[]> = {
      double: ['apple', 'book', 'add'], mirror: ['level', 'noon', 'eye'], bookend: ['toast', 'eye', 'dread'],
      number: ['bone', 'often', 'weight', 'network', 'canine'], animal: ['plant', 'scatter', 'heel', 'cramp', 'crown', 'crowd', 'boat', 'code', 'coding', 'cube', 'debug', 'box', 'police', 'stage', 'ticket', 'tray', 'rating'], body: ['heart', 'chip', 'legal', 'machine'],
      abc: ['ghost', 'almost', 'billow'], zyx: ['spoon', 'wolf', 'zone'], novowel: ['rhythm', 'fly'], zigzag: ['tomato', 'banana', 'honey'],
      creature: ['bat', 'cow', 'fly', 'mice'], wear: ['boot', 'ring', 'jeans'], vehicle: ['bus', 'kayak', 'coach'], weather: ['rain', 'fog', 'sunny'],
    }
    const no: Record<RuleId, string[]> = {
      double: ['apart', 'abc'], mirror: ['tall', 'ab', 'aa'], bookend: ['tall', 'aa'],
      number: ['one', 'tens', 'sixty', 'tenth', 'eighty', 'fiver', 'eighth', 'cat'], animal: ['cat', 'cats', 'hens', 'owls', 'dog', 'crow', 'pup', 'sealed', 'grass'], body: ['arm', 'arms', 'armed', 'army', 'tree'],
      abc: ['act', 'abca'], zyx: ['zoo', 'apple'], novowel: ['math', 'any'], zigzag: ['tree', 'robot'.slice(0, 4), 'aaaaa'],
      creature: ['bath', 'beef', 'yeti', 'robot'], wear: ['foot', 'sew', 'table'], vehicle: ['road', 'horse', 'driver'], weather: ['quiet', 'low', 'water'],
    }
    for (const id of RULE_IDS) {
      for (const w of yes[id]) expect(RULES[id].test(w), `${id} ${w}`).toBe(true)
      for (const w of no[id]) expect(RULES[id].test(w), `${id} ${w}`).toBe(false)
    }
  })

  it('light up the letters that show the rule', () => {
    expect(RULES.double.marks('balloon')).toEqual([2, 3, 4, 5])
    expect(RULES.mirror.marks('level')).toEqual([0, 1, 2, 3, 4])
    expect(RULES.bookend.marks('toast')).toEqual([0, 4])
    expect(RULES.number.marks('often')).toEqual([2, 3, 4])
    expect(RULES.animal.marks('plant')).toEqual([2, 3, 4])
    expect(RULES.body.marks('heart')).toEqual([1, 2, 3])
    expect(RULES.body.marks('tree')).toEqual([])
    expect(RULES.abc.marks('ghost')).toEqual([0, 1, 2, 3, 4])
    expect(RULES.novowel.marks('rhythm')).toEqual([2])
    expect(RULES.zigzag.marks('tomato')).toEqual([1, 3, 5])
    // Every rule's marks sit inside the word, and a word that fits a rule has at least one mark (No A E I O U marks its Ys, if any; a meaning rule marks none).
    for (const w of POOL.slice(0, 600)) for (const id of RULE_IDS) {
      const m = RULES[id].marks(w)
      expect(m.every(i => i >= 0 && i < w.length)).toBe(true)
      if (RULES[id].test(w) && id !== 'novowel' && !isMeaning(id)) expect(m.length, `${id} ${w}`).toBeGreaterThan(0)
    }
  })

  it('find a hidden word only when it is not just the word with an ending', () => {
    expect(hidden('often', NUMBERS)).toEqual({ word: 'ten', at: 2 })
    expect(hidden('tens', NUMBERS)).toBeNull()
    expect(hidden('earth', BODY)).toEqual({ word: 'ear', at: 0 })
    expect(hidden('cats', ANIMALS)).toBeNull()
    expect(hidden('scat', ANIMALS)).toEqual({ word: 'cat', at: 1 })
    expect(hidden('zzz', ANIMALS)).toBeNull()
  })

  it('finds every animal in a dealt word, whatever its ending, unless the word really is that animal', () => {
    // An animal at the start with an ending is skipped as a form of it. SEALED is the only pool word where that's true.
    const skipped = POOL.filter(w => !hidden(w, ANIMALS) && ANIMALS.some(a => a !== w && w.includes(a)))
    expect(skipped).toEqual(['sealed'])
    for (const a of RARE_ANIMALS) expect((ANIMALS as readonly string[]).includes(a), a).toBe(false)
  })

  it('knows the words that hide an animal few players know', () => {
    expect(['grass', 'gasp', 'kidnap', 'regret'].map(arguablyHides)).toEqual([true, true, true, true])
    // CARPET hides a carp, and STAGE a stag: they count, so there's nothing to argue about.
    expect(['carpet', 'stage', 'table'].map(arguablyHides)).toEqual([false, false, false])
  })

  it('give each word a bit mask of the rules it fits', () => {
    const m = maskOf('kayak')
    RULE_IDS.forEach((id, i) => expect(!!(m & (1 << i)), id).toBe(RULES[id].test('kayak')))
    expect(RULES.mirror.test('kayak') && RULES.animal.test('kayak')).toBe(true)
  })
})

describe('the word pool', () => {
  it('is everyday words of 3 to 6 letters, with no plurals of other words', () => {
    const set = new Set(POOL)
    expect(POOL.length).toBeGreaterThan(2500)
    for (const w of POOL) {
      expect(w).toMatch(/^[a-z]{3,6}$/)
      if (w.endsWith('s')) expect(set.has(w.slice(0, -1)), w).toBe(false)
    }
    expect(POOL).toEqual([...POOL].sort())
  })

  it('is family-friendly', () => {
    for (const w of POOL) expect(SKIP.has(w), w).toBe(false)
    for (const w of ['beer', 'kill', 'gun', 'drug', 'devil', 'sexes', 'naked', 'murder', 'bible', 'condom']) expect(POOL).not.toContain(w)
    for (const w of ['fuck', 'shit', 'slut', 'bitch', 'sex', 'piss', 'butt']) expect(POOL).not.toContain(w)
  })

  it('adds the extra mirror words, which are real words', () => {
    for (const w of EXTRA) {
      expect(DICTS[w.length as 3].has(w), w).toBe(true)
      expect(POOL).toContain(w)
    }
    expect(makePool(['cats', 'cat', 'boxes', 'box', 'a', 'apples', 'beer'])).toEqual([...EXTRA, 'apples', 'box', 'cat'].sort())
  })

  it('has enough words for every rule to make boards', () => {
    for (const id of RULE_IDS) expect(POOL.filter(w => RULES[id].test(w)).length, id).toBeGreaterThanOrEqual(10)
  })
})

describe('the meaning lists', () => {
  const everyday = new Set([...EVERYDAY, ...EXTRA])

  it('hold everyday words Groups can deal, each in one place only', () => {
    const seen = new Set<string>()
    for (const id of MEANING_IDS) {
      const { in: words, never } = MEANING_LISTS[id]
      expect(words.length, id).toBeGreaterThanOrEqual(12)
      for (const w of words) expect(POOL, `${id} ${w}`).toContain(w)
      for (const w of [...words, ...never]) {
        expect(everyday.has(w), `${id} ${w}`).toBe(true)
        expect(seen.has(w), `${w} is listed twice`).toBe(false)
        seen.add(w)
      }
      expect([...words], id).toEqual([...words].sort())
      expect([...never], id).toEqual([...never].sort())
    }
  })

  it('keep the arguable words out of the pool, so no board can hold one', () => {
    expect(NEVER.size).toBe(MEANING_IDS.reduce((n, id) => n + MEANING_LISTS[id].never.length, 0))
    for (const w of NEVER) expect(POOL, w).not.toContain(w)
    for (const w of ['tank', 'yeti', 'badge', 'cold', 'human', 'winter']) expect(NEVER.has(w), w).toBe(true)
  })

  it('agree with the hidden-animal rule: every pool word it can hide is in the animal bin', () => {
    for (const a of ANIMALS) if (POOL.includes(a)) expect(RULES.creature.test(a), a).toBe(true)
  })

  it('give a second meaning only to words in a bin, short enough to read at a glance', () => {
    for (const [w, two] of Object.entries(TWO_MEANINGS)) {
      expect(MEANING_IDS.some(id => RULES[id].test(w)), w).toBe(true)
      expect(two.length, w).toBe(2)
      expect(two[0]).not.toBe(two[1])
      for (const t of two) { expect(t.length, t).toBeLessThanOrEqual(50); expect(t).toMatch(/^[a-z].*[a-z]$/) }
    }
  })

  it('show both meanings only when a rule on the board is about meaning', () => {
    expect(twoMeanings('bat', ['creature', 'double'])).toEqual(TWO_MEANINGS.bat)
    expect(twoMeanings('bat', ['wear', 'double'])).toBeNull()
    expect(twoMeanings('cow', ['creature'])).toBeNull()
    expect(twoMeanings('book', ['double'])).toBeNull()
  })

  it('are used on every level, and turn up on most of their boards', () => {
    for (const level of LEVELS) for (const id of MEANING_IDS) expect(RULES_FOR[level].rules, level).toContain(id)
    const rng = seeded(9)
    for (const level of LEVELS) {
      const n = Array.from({ length: 40 }, () => makeBoard(level, POOL, rng)).filter(b => b.rules.some(isMeaning)).length
      expect(n, level).toBeGreaterThan(20)
    }
  })
})

describe('splits (the fairness check)', () => {
  it('matches a brute force over every split on dealt boards', () => {
    const rng = seeded(11)
    for (const level of LEVELS) for (let i = 0; i < 5; i++) {
      const b = makeBoard(level, POOL, rng)
      const all = brute(b.words)
      expect(all.length, b.words.join(' ')).toBe(1)
      expect(norm(all[0])).toEqual(norm(b.groups))
      expect(norm(splits(b.words)[0])).toEqual(norm(b.groups))
    }
  })

  it('counts every split when there are many, the same as the brute force', () => {
    let tried = 0
    for (const A of RULE_IDS) for (const B of RULE_IDS) {
      if (A >= B) continue
      const both = POOL.filter(w => RULES[A].test(w) && RULES[B].test(w))
      if (both.length < 8) continue
      const [C, D] = RULE_IDS.filter(x => x !== A && x !== B)
      const only = (id: RuleId) => POOL.filter(w => RULES[id].test(w) && RULE_IDS.filter(r => RULES[r].test(w)).length === 1)
      const words = [...both.slice(0, 8), ...only(C).slice(0, 4), ...only(D).slice(0, 4)]
      if (new Set(words).size !== 16) continue
      const want = brute(words).length
      expect(want).toBeGreaterThan(1)
      expect(splits(words, 1e9).length, `${A} ${B}`).toBe(want)
      expect(splits(words).length).toBe(2)
      tried++
    }
    expect(tried).toBeGreaterThanOrEqual(1)
  })

  it('counts a word that fits by meaning and by spelling both ways, the same as the brute force', () => {
    // BOOT and DRESS can each go in either bin, so the last places can be filled two ways: not a fair board.
    const words = ['boot', 'dress', 'scarf', 'hat', 'shirt', 'apple', 'ladder', 'kitten', 'rain', 'fog', 'mist', 'snow', 'bus', 'car', 'van', 'taxi']
    const want = brute(words)
    expect(want.length).toBe(2)
    expect(splits(words, 1e9).map(norm).sort()).toEqual(want.map(norm).sort())
  })

  it('finds no split when some word shares no rule with any three others', () => {
    const words = ['apple', 'book', 'add', 'tree', 'level', 'noon', 'eye', 'deed', 'often', 'bone', 'stone', 'tone', 'plant', 'giant', 'meant', 'zzzz']
    expect(splits(words)).toEqual([])
    expect(brute(words)).toEqual([])
  })
})

describe('makeBoard', () => {
  it('deals fair boards with the level\'s rules, named bins and traps', () => {
    const rng = seeded(5)
    for (const level of LEVELS) for (let i = 0; i < 25; i++) {
      const b = makeBoard(level, POOL, rng)
      const L = RULES_FOR[level]
      expect(new Set(b.words).size).toBe(16)
      expect(new Set(b.rules).size).toBe(4)
      expect(b.shown).toBe(L.shown)
      expect(b.level).toBe(level)
      for (const r of b.rules) expect(L.rules).toContain(r)
      b.groups.forEach((g, i) => {
        expect(g.length).toBe(4)
        for (const w of g) { expect(RULES[b.rules[i]].test(w)).toBe(true); expect(POOL).toContain(w) }
      })
      expect([...b.words].sort()).toEqual(b.groups.flat().sort())
      // Traps are exactly the words that fit two or more of the board's rules, as many as the level asks for.
      expect(b.traps.sort()).toEqual(b.words.filter(w => b.rules.filter(r => RULES[r].test(w)).length >= 2).sort())
      expect(b.traps.length).toBeGreaterThanOrEqual(L.traps[0])
      expect(b.traps.length).toBeLessThanOrEqual(L.traps[1])
      // With the hidden-animal bin, no word hides an animal the rule doesn't know.
      if (b.rules.includes('animal')) for (const w of b.words) expect(arguablyHides(w), w).toBe(false)
      // Only one way to sort the board, against the whole rule book.
      const s = splits(b.words)
      expect(s.length).toBe(1)
      expect(norm(s[0])).toEqual(norm(b.groups))
      // No word sits inside another, and no two start with the same four letters.
      for (const x of b.words) for (const y of b.words) if (x !== y) {
        expect(x.includes(y), `${x} ${y}`).toBe(false)
        if (x.length >= 4 && y.length >= 4) expect(x.slice(0, 4) === y.slice(0, 4), `${x} ${y}`).toBe(false)
      }
    }
  })

  it('names all bins on Easy, two on Medium and none on Hard, and Hard uses harder rules', () => {
    expect(LEVELS.map(l => RULES_FOR[l].shown)).toEqual([4, 2, 0])
    expect(RULES_FOR.Easy.rules).not.toContain('abc')
    expect(RULES_FOR.Hard.rules).toEqual(RULE_IDS)
  })

  it('deals the same board for the same seed', () => {
    expect(makeBoard('Medium', POOL, seeded(42))).toEqual(makeBoard('Medium', POOL, seeded(42)))
    expect(makeBoard('Hard', POOL, seeded(1)).words).not.toEqual(makeBoard('Hard', POOL, seeded(2)).words)
  })

  it('gives up with an error when the pool can\'t make a board', () => {
    expect(() => makeBoard('Easy', ['apple', 'level'], seeded(1), 20)).toThrow('no board')
    expect(makeBoard('Easy', POOL).words.length).toBe(16)
  })
})

/** A fixed board for the bin checks: Easy-style (all named), then the same words with two or no named bins. */
const FIXED: Board = {
  level: 'Easy', rules: ['double', 'mirror', 'number', 'animal'], shown: 4, traps: ['peep'],
  groups: [['apple', 'peep', 'kitten', 'ladder'], ['level', 'radar', 'noon', 'civic'], ['bone', 'often', 'stone', 'money'], ['plant', 'giant', 'chapel', 'heel']],
  words: [],
}
FIXED.words = FIXED.groups.flat()

describe('bins', () => {
  it('a named bin takes only its own group; a "?" bin takes any hidden group not sorted yet', () => {
    expect(binTakes(FIXED, 1, [])).toEqual([1])
    expect(binTakes(FIXED, 1, [1])).toEqual([])
    const half = { ...FIXED, shown: 2 }
    expect(binTakes(half, 2, [])).toEqual([2, 3])
    expect(binTakes(half, 3, [3])).toEqual([2])
    expect(binTakes({ ...FIXED, shown: 0 }, 0, [1])).toEqual([0, 2, 3])
  })

  it('says why a bin of four is wrong', () => {
    expect(checkBin(FIXED, 0, ['apple', 'peep', 'kitten', 'ladder'], [])).toEqual({ ok: true, group: 0 })
    expect(checkBin(FIXED, 1, ['apple', 'peep', 'kitten', 'ladder'], [])).toEqual({ ok: false, why: 'wrong-bin', group: 0 })
    // PEEP is a mirror word too, but the mirror bin already has its four.
    expect(checkBin(FIXED, 1, ['level', 'radar', 'noon', 'peep'], [])).toEqual({ ok: false, why: 'trap', rule: 'mirror' })
    expect(checkBin(FIXED, 2, ['bone', 'often', 'stone', 'plant'], [])).toEqual({ ok: false, why: 'one-away' })
    expect(checkBin(FIXED, 2, ['bone', 'often', 'level', 'plant'], [])).toEqual({ ok: false, why: 'no' })
    // A "?" bin: a group that shares any rule is a trap; a real hidden group is right.
    const hard = { ...FIXED, shown: 0 }
    expect(checkBin(hard, 3, ['level', 'radar', 'noon', 'peep'], [])).toEqual({ ok: false, why: 'trap', rule: 'mirror' })
    expect(checkBin(hard, 3, ['level', 'radar', 'noon', 'civic'], [])).toEqual({ ok: true, group: 1 })
    expect(checkBin(hard, 3, ['level', 'radar', 'noon', 'civic'], [1])).toEqual({ ok: false, why: 'wrong-bin', group: 1 })
    expect(judge(FIXED, ['apple', 'peep', 'kitten'])).toEqual({ closest: 3 })
  })

  it('shows every group at the end, the next hidden one in each empty "?" bin', () => {
    expect(revealBins(FIXED, [null, null, null, null])).toEqual([0, 1, 2, 3])
    expect(revealBins({ ...FIXED, shown: 0 }, [2, null, null, 0])).toEqual([2, 1, 3, 0])
    expect(revealBins({ ...FIXED, shown: 2 }, [0, null, 3, null])).toEqual([0, 1, 3, 2])
  })

  it('a peek names the next hidden rule not sorted or peeked yet', () => {
    expect(nextPeek(FIXED, [], [])).toBeNull()
    const hard = { ...FIXED, shown: 0 }
    expect(nextPeek(hard, [0], [])).toBe(1)
    expect(nextPeek(hard, [0], [1, 2])).toBe(3)
    expect(nextPeek({ ...FIXED, shown: 2 }, [2], [])).toBe(3)
  })

  it('lists the traps that can\'t be finished and the words that fit two rules', () => {
    const ds = decoys(FIXED)
    expect(ds.some(g => g.includes('peep') && g.includes('level'))).toBe(true)
    for (const g of ds) expect(RULE_IDS.some(id => g.every(w => RULES[id].test(w)))).toBe(true)
    expect(doubleFits(FIXED).find(x => x.word === 'peep')?.rules).toEqual(['double', 'mirror', 'bookend'])
  })
})

describe('scoring', () => {
  it('3 hearts, stars by slips, XP by level', () => {
    expect(HEARTS).toBe(3)
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 1, 1, 1])
    expect(xpForBoard('Easy', 3)).toBe(50)
    expect(xpForBoard('Medium', 2)).toBe(60)
    expect(xpForBoard('Hard', 3)).toBe(120)
    expect(levelKey('Hard')).toBe('groups:Hard')
  })
})
