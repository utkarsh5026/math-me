import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  bestKey, coloursOf, deal, fullDeck, groups, hintFor, HINT_MS, isGroup, isOver, LEVELS, nextHint, SPEC, tap, xorOf, xpForClear, type Run,
} from './dots'

// Independent checks: count each colour card by card, never XOR.
const countOf = (cards: readonly number[], colour: number) => cards.filter(m => Math.floor(m / 2 ** colour) % 2 === 1).length
const allEven = (cards: readonly number[], k: number) => Array.from({ length: k }, (_, c) => countOf(cards, c) % 2 === 0).every(Boolean)
/** Every non-empty set of slots whose cards have every colour even, by listing subsets recursively. */
function bruteGroups(table: readonly (number | null)[], k: number): string[] {
  const slots = table.map((c, i) => (c === null ? -1 : i)).filter(i => i >= 0)
  const out: string[] = []
  const walk = (i: number, chosen: number[]) => {
    if (i === slots.length) { if (chosen.length && allEven(chosen.map(s => table[s]!), k)) out.push(chosen.join(',')); return }
    walk(i + 1, chosen)
    walk(i + 1, [...chosen, slots[i]])
  }
  walk(0, [])
  return out.sort()
}
/** Every way to choose `size` items, for the exhaustive Learn check. */
function* choose<T>(xs: readonly T[], size: number, from = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === size) { yield acc; return }
  for (let i = from; i <= xs.length - (size - acc.length); i++) yield* choose(xs, size, i + 1, [...acc, xs[i]])
}
/** Play a whole game, always taking the first group listed, and check the rules at every step. */
function playOut(r: Run, check: (r: Run) => void = () => {}) {
  let steps = 0
  while (!isOver(r)) {
    check(r)
    const g = groups(r.table)[0]
    for (const s of g) r = tap(r, s).run
    if (++steps > 100) throw new Error('game did not end')
  }
  return r
}

describe('dots: the deck', () => {
  it('has every non-empty colour set once, and each colour on exactly half of the patterns', () => {
    for (const lv of LEVELS) {
      const k = SPEC[lv].colours
      const deck = fullDeck(k)
      expect(deck).toHaveLength(2 ** k - 1)
      expect(new Set(deck).size).toBe(deck.length)
      expect(deck.every(m => m >= 1 && m < 2 ** k)).toBe(true)
      for (let c = 0; c < k; c++) expect(countOf(deck, c)).toBe(2 ** (k - 1))
      expect(allEven(deck, k)).toBe(true) // so the whole deck is one big group
    }
  })

  it('levels: k colours, k + 1 cards on the table', () => {
    expect(SPEC).toEqual({ Learn: { colours: 4, table: 5 }, Medium: { colours: 5, table: 6 }, Hard: { colours: 6, table: 7 } })
    for (const lv of LEVELS) expect(SPEC[lv].table).toBe(SPEC[lv].colours + 1)
  })

  it('a deal uses the whole deck once, and a seed always gives the same deal', () => {
    for (const lv of LEVELS) {
      const r = deal(seeded(7), lv)
      expect(r.table).toHaveLength(SPEC[lv].table)
      expect([...r.table, ...r.deck].sort((a, b) => a! - b!)).toEqual(fullDeck(SPEC[lv].colours))
      expect(deal(seeded(7), lv)).toEqual(r)
      expect(r).toMatchObject({ sel: [], groups: 0, combo: 0, best: 0, hints: 0, step: 0 })
    }
    expect(deal(seeded(1), 'Hard').table).not.toEqual(deal(seeded(2), 'Hard').table)
  })
})

describe('dots: a group is always on the table', () => {
  it('every one of the 3,003 possible Learn tables has a group (exhaustive)', () => {
    let tables = 0
    for (const t of choose(fullDeck(4), 5)) { tables++; expect(bruteGroups(t, 4).length).toBeGreaterThan(0) }
    expect(tables).toBe(3003)
  })

  it('random Medium and Hard tables have a group, and groups() finds exactly the brute-force groups', () => {
    const rng = seeded(2026)
    for (let i = 0; i < 400; i++) {
      const lv = i % 2 ? 'Medium' : 'Hard'
      const { table } = deal(rng, lv)
      const brute = bruteGroups(table, SPEC[lv].colours)
      expect(brute.length).toBeGreaterThan(0)
      expect(groups(table).map(g => [...g].sort((a, b) => a - b).join(',')).sort()).toEqual(brute)
    }
  })

  it('fewer cards than k + 1 need not have a group: one colour per card', () => {
    expect(groups([1, 2, 4, 8, 16, 32])).toEqual([])
  })

  it('groups() lists the smallest first and skips empty slots', () => {
    const g = groups([0b011, null, 0b110, 0b101, 0b011])
    expect(g[0]).toEqual([0, 4]) // a pair of identical cards is the smallest group
    expect(g.every(x => !x.includes(1))).toBe(true)
    expect(groups([null, null])).toEqual([])
  })
})

describe('dots: isGroup', () => {
  it('needs at least one card, no repeats, no blank card, and every colour even', () => {
    expect(isGroup([0b0101, 0b0110, 0b0011])).toBe(true)
    expect(isGroup([0b0101, 0b0110])).toBe(false)
    expect(isGroup([])).toBe(false)
    expect(isGroup([5, 5])).toBe(false) // the same card twice is not two cards
    expect(isGroup([0])).toBe(false)
  })

  it('agrees with counting colours on random piles', () => {
    const rng = seeded(9)
    for (let i = 0; i < 500; i++) {
      const pile = [...new Set(Array.from({ length: 1 + Math.floor(rng() * 6) }, () => 1 + Math.floor(rng() * 63)))]
      expect(isGroup(pile)).toBe(allEven(pile, 6))
    }
  })

  it('xorOf and coloursOf', () => {
    expect(xorOf([])).toBe(0)
    expect(xorOf([0b1100, 0b1010])).toBe(0b0110)
    expect(coloursOf(0b101001, 6)).toEqual([0, 3, 5])
  })
})

describe('dots: tapping', () => {
  const run = (table: (number | null)[], deck: number[] = []): Run =>
    ({ level: 'Learn', deck, table, sel: [], groups: 0, combo: 0, best: 0, hints: 0, step: 0 })

  it('a pick reports which colours turned odd and which cancelled', () => {
    let t = tap(run([0b0101, 0b0110, 0b0011, 0b1000, 0b1111]), 0)
    expect(t).toMatchObject({ kind: 'pick', turnedOdd: [0, 2], cancelled: [] })
    t = tap(t.run, 1)
    expect(t).toMatchObject({ kind: 'pick', turnedOdd: [1], cancelled: [2] })
    expect(t.run.sel).toEqual([0, 1])
  })

  it('the group clears the moment every colour is even, and new cards fill the same slots', () => {
    let r = run([0b0101, 0b0110, 0b0011, 0b1000, 0b1111], [0b1001, 0b1010, 0b0100])
    r = tap(r, 0).run; r = tap(r, 1).run
    const t = tap(r, 2)
    expect(t).toMatchObject({ kind: 'clear', cancelled: [0, 1], cleared: [0, 1, 2], deckEmptied: true })
    expect(t.run).toMatchObject({ table: [0b1001, 0b1010, 0b0100, 0b1000, 0b1111], deck: [], sel: [], groups: 1, combo: 1, best: 1, step: 0 })
  })

  it('once the deck is empty, cleared slots stay empty and the game ends when the table is clear', () => {
    let r = run([0b0101, 0b0110, 0b0011, null, null])
    for (const s of [0, 1, 2]) r = tap(r, s).run
    expect(r.table).toEqual([null, null, null, null, null])
    expect(isOver(r)).toBe(true)
  })

  it('untapping takes a card back and breaks the combo', () => {
    let r: Run = { ...run([3, 5, 6, 1, 2]), combo: 4, best: 4 }
    r = tap(r, 0).run
    const t = tap(r, 0)
    expect(t.kind).toBe('unpick')
    expect(t.run).toMatchObject({ sel: [], combo: 0, best: 4 })
  })

  it('tapping an empty or missing slot does nothing', () => {
    const r = run([3, null, 6])
    expect(tap(r, 1)).toMatchObject({ kind: 'none', run: r })
    expect(tap(r, 9)).toMatchObject({ kind: 'none', run: r })
  })

  it('combos grow with clean clears and the best is kept', () => {
    let r = deal(seeded(3), 'Medium')
    for (let i = 0; i < 3; i++) for (const s of groups(r.table)[0]) r = tap(r, s).run
    expect(r).toMatchObject({ groups: 3, combo: 3, best: 3 })
    r = nextHint(r)
    expect(r).toMatchObject({ combo: 0, best: 3 })
  })
})

describe('dots: whole games', () => {
  it('every level plays out to an empty table; table plus deck always has every colour even', () => {
    for (const lv of LEVELS) for (let seed = 1; seed <= 20; seed++) {
      const k = SPEC[lv].colours
      const end = playOut(deal(seeded(seed), lv), r => {
        const inPlay = [...r.table.filter((c): c is number => c !== null), ...r.deck]
        expect(allEven(inPlay, k)).toBe(true)
        expect(groups(r.table).length).toBeGreaterThan(0)
        // When the deck has run out, the cards left on the table are themselves a group.
        if (r.deck.length === 0) expect(isGroup(r.table.filter((c): c is number => c !== null))).toBe(true)
      })
      expect(isOver(end)).toBe(true)
      expect(end.deck).toEqual([])
      expect(end.groups).toBeGreaterThan(0)
    }
  })

  it('deckEmptied fires exactly once in a game, on the clear that deals the last card', () => {
    let r = deal(seeded(11), 'Learn'), fired = 0
    while (!isOver(r)) {
      for (const s of groups(r.table)[0]) {
        const t = tap(r, s)
        if (t.deckEmptied) { fired++; expect(t.run.deck).toEqual([]); expect(r.deck.length).toBeGreaterThan(0) }
        r = t.run
      }
    }
    expect(fired).toBe(1)
  })
})

describe('dots: hints', () => {
  it('steps go 1, 2, 3 and stop; each costs a hint and breaks the combo', () => {
    let r: Run = { ...deal(seeded(5), 'Hard'), combo: 2 }
    r = nextHint(r); expect(r).toMatchObject({ step: 1, hints: 1, combo: 0 })
    r = nextHint(nextHint(r)); expect(r).toMatchObject({ step: 3, hints: 3 })
    expect(nextHint(r)).toBe(r)
    const over: Run = { ...r, step: 0, table: [null, null] }
    expect(nextHint(over)).toBe(over)
    expect(HINT_MS).toBe(5000)
  })

  it('a card ruled out is in no group, and the start card is in one', () => {
    const rng = seeded(77)
    let ruled = 0
    for (let i = 0; i < 300; i++) {
      const lv = LEVELS[i % 3], k = SPEC[lv].colours
      const { table } = deal(rng, lv)
      const h = hintFor(table, k)
      const brute = bruteGroups(table, k).map(g => g.split(',').map(Number))
      expect(brute.some(g => g.includes(h.start))).toBe(true)
      if (h.ruledOut >= 0) { ruled++; expect(brute.some(g => g.includes(h.ruledOut))).toBe(false) }
      else expect(new Set(brute.flat()).size).toBe(table.length)
    }
    expect(ruled).toBeGreaterThan(0)
  })

  it('spots a colour on one card, or on exactly two', () => {
    expect(hintFor([0b0001, 0b0011, 0b0010, 0b0100], 4)).toMatchObject({ lonely: true, ruledOut: 3, start: 0 })
    expect(hintFor([0b0011, 0b0011], 2)).toMatchObject({ lonely: false, paired: true, start: 0 })
    expect(hintFor([0b011, 0b101, 0b110, 0b111], 3)).toMatchObject({ lonely: false, paired: false, ruledOut: 3 })
    expect(hintFor([null, null], 4)).toEqual({ lonely: false, paired: false, ruledOut: -1, start: -1 })
  })
})

describe('dots: scoring', () => {
  it('XP: 30, plus 20/40/70 by level, plus 20 with no hints', () => {
    expect(xpForClear('Learn', 0)).toBe(70)
    expect(xpForClear('Medium', 1)).toBe(70)
    expect(xpForClear('Hard', 0)).toBe(120)
    expect(xpForClear('Hard', 3)).toBe(100)
  })

  it('best times are kept per level', () => {
    expect(LEVELS.map(bestKey)).toEqual(['dots:Learn', 'dots:Medium', 'dots:Hard'])
  })
})
