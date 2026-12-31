import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  at, bestTests, boardFrom, book, knockouts, levelKey, LEVELS, makeBoard, makeProof, MIN_SUSPECTS, passes, PROOF, PROOF_YES, ruleOf, RULES, show, SPARE,
  standing, starsFor, TRIOS, xpForBoard, yesRun, type Board, type Trio,
} from './rule'

// The rules again, written a different way (sorting, counting, strings), so a slip in the book shows up here.
const sorted = (t: Trio) => [...t].sort((a, b) => a - b).join()
const sum = (t: Trio) => t.reduce((a, b) => a + b, 0)
const odds = (t: Trio) => t.filter(v => '13579'.includes(String(v))).length
const kinds = (t: Trio) => new Set(t).size
const rising = (t: Trio) => sorted(t) === t.join() && kinds(t) === 3
const flip = (t: Trio): Trio => [t[2], t[1], t[0]]
const BY_HAND: Record<string, (t: Trio) => boolean> = {
  up: rising, down: t => rising(flip(t)), allEven: t => odds(t) === 0, allOdd: t => odds(t) === 3,
  step2: t => ['1,3,5', '2,4,6', '3,5,7', '4,6,8', '5,7,9'].includes(t.join()), diff: t => kinds(t) === 3, pair: t => kinds(t) < 3,
  over10: t => sum(t) >= 11, small: t => !/[789]/.test(t.join()), under15: t => sum(t) <= 14,
  sumEven: t => odds(t) % 2 === 0, sumOdd: t => odds(t) % 2 === 1, by3: t => Number(t.join('')) % 3 === 0,
  ends: t => t[2] - t[0] > 0, gaps: t => t[0] + t[2] === 2 * t[1],
  peak: t => t.indexOf(Math.max(...t)) === 1 && t.lastIndexOf(Math.max(...t)) === 1, dip: t => t.indexOf(Math.min(...t)) === 1 && t.lastIndexOf(Math.min(...t)) === 1,
  someEven: t => odds(t) < 3, third: t => sum(t) === 2 * t[2], noDown: t => sorted(t) === t.join(), same: t => odds(t) % 3 === 0,
  firstEven: t => '2468'.includes(String(t[0])), upEven: t => ['2,4,6', '2,4,8', '2,6,8', '4,6,8'].includes(t.join()),
  upOrDown: t => rising(t) || rising(flip(t)), close: t => t.every(a => t.every(b => a - b < 5)),
}

/** Fewest tests by trying every set of one, then two, then three trios (one of each kind). */
function bruteForcePar(rule: string, ids: readonly string[]): number {
  const foes = ids.filter(i => i !== rule), kindsOf = new Set<string>()
  for (const t of TRIOS) kindsOf.add(foes.map(f => (passes(f, t) !== passes(rule, t) ? '1' : '0')).join(''))
  const ks = [...kindsOf].map(k => [...k].map(Number)), done = (xs: number[][]) => foes.every((_, f) => xs.some(x => x[f]))
  if (ks.some(a => done([a]))) return 1
  if (ks.some((a, i) => ks.some((b, j) => j > i && done([a, b])))) return 2
  return 3
}

/** Someone who tests well: every test splits the rules still standing as evenly as it can. */
function goodPlayer(b: Board): number {
  let left = b.suspects, n = 0
  while (left.length > 1) {
    const worst = (t: Trio) => { const y = left.filter(i => passes(i, t)).length; return Math.max(y, left.length - y) }
    const t = TRIOS.reduce((p, q) => (worst(q) < worst(p) ? q : p))
    left = standing(left, b.rule, [t]); n++
  }
  return n
}

describe('the rule book', () => {
  it('has all 729 trios of digits 1 to 9, each in its own place', () => {
    expect(TRIOS).toHaveLength(729)
    expect(new Set(TRIOS.map(show)).size).toBe(729)
    TRIOS.forEach((t, i) => expect(at(t)).toBe(i))
  })

  it('answers every trio the way the rule reads', () => {
    expect(Object.keys(BY_HAND).sort()).toEqual(RULES.map(r => r.id).sort())
    for (const r of RULES) {
      const wrong = TRIOS.filter(t => passes(r.id, t) !== BY_HAND[r.id](t))
      expect(wrong.map(show), r.name).toEqual([])
    }
  })

  it('gives every rule its own name and an example that fits it', () => {
    expect(new Set(RULES.map(r => r.name)).size).toBe(RULES.length)
    for (const r of RULES) expect(passes(r.id, r.eg), r.name).toBe(true)
    expect(ruleOf('up').name).toBe('Going up')
  })

  it('has no two rules that act alike, and none that says the same to everything', () => {
    const acts = RULES.map(r => TRIOS.map(t => +passes(r.id, t)).join(''))
    expect(new Set(acts).size).toBe(RULES.length)
    for (const a of acts) { expect(a).toContain('0'); expect(a).toContain('1') }
  })

  it('grows with the level', () => {
    expect(LEVELS.map(l => book(l).length)).toEqual([9, 17, 25])
    expect(book('Hard')).toEqual(expect.arrayContaining(book('Medium')))
    expect(book('Medium')).toEqual(expect.arrayContaining(book('Easy')))
    expect(levelKey('Hard')).toBe('rule:Hard')
  })
})

describe('par', () => {
  it('is the fewest tests that rule out every other rule, against a brute force', () => {
    const rng = seeded(3)
    for (const l of LEVELS) for (const rule of book(l)) {
      const yes = TRIOS.filter(t => passes(rule, t)), b = boardFrom(l, rule, yes[Math.floor(rng() * yes.length)])
      expect(b.par, `${l} ${rule}`).toBe(b.best.length)
      if (b.suspects.length > 1) expect(b.par, `${l} ${rule} ${show(b.open)}`).toBe(bruteForcePar(rule, b.suspects))
      expect(standing(b.suspects, rule, b.best)).toEqual([rule])
    }
  })

  it('is nothing when only one rule is left', () => {
    expect(bestTests('up', ['up'])).toEqual([])
  })

  it('plus SPARE is always enough for a player whose tests split the rules evenly', () => {
    const rng = seeded(11)
    for (const l of LEVELS) for (let i = 0; i < 25; i++) {
      const b = makeBoard(l, rng), n = goodPlayer(b)
      expect(n).toBeGreaterThanOrEqual(b.par)
      expect(n, `${l} ${b.rule} ${show(b.open)}`).toBeLessThanOrEqual(b.par + SPARE)
    }
  })
})

describe('boards', () => {
  it('open with a trio that passes and leaves several rules possible', () => {
    const rng = seeded(21)
    for (const l of LEVELS) for (let i = 0; i < 40; i++) {
      const b = makeBoard(l, rng)
      expect(book(l)).toContain(b.rule)
      expect(passes(b.rule, b.open)).toBe(true)
      expect(b.suspects).toContain(b.rule)
      expect(b.suspects.length).toBeGreaterThanOrEqual(MIN_SUSPECTS)
      expect(b.suspects).toEqual(book(l).filter(i => passes(i, b.open)))
      expect(b.par).toBeGreaterThanOrEqual(1)
    }
  })

  it('can hide any rule in the level, never the same one twice in a row, and repeat for a seed', () => {
    for (const l of LEVELS) {
      const rng = seeded(8), hidden = new Set<string>()
      let last: string | undefined
      for (let i = 0; i < 160; i++) {
        const b = makeBoard(l, rng, last)
        expect(b.rule).not.toBe(last)
        last = b.rule
        hidden.add(b.rule)
      }
      expect([...hidden].sort()).toEqual([...book(l)].sort())
    }
    expect(makeBoard('Medium', seeded(5))).toEqual(makeBoard('Medium', seeded(5)))
    expect(book('Easy')).toContain(makeBoard('Easy').rule)
  })
})

describe('the proof', () => {
  const check = (b: Board, seen: Trio[], proof: Trio[]) => {
    expect(new Set(proof.map(show)).size).toBe(PROOF)
    const yes = proof.filter(t => passes(b.rule, t)).length
    expect(yes).toBeGreaterThanOrEqual(PROOF_YES[0])
    expect(yes).toBeLessThanOrEqual(PROOF_YES[1])
    // Judge all six by any other rule in the book and at least one call is wrong.
    expect(standing(book(b.level), b.rule, proof), `${b.level} ${b.rule} after ${seen.map(show)}`).toEqual([b.rule])
  }

  it('can only be passed with the right rule, whatever was tested before', () => {
    const rng = seeded(31)
    for (const l of LEVELS) for (const rule of book(l)) {
      const yes = TRIOS.filter(t => passes(rule, t)), b = boardFrom(l, rule, yes[Math.floor(rng() * yes.length)])
      for (const n of [0, 4, 9]) {
        const seen = Array.from({ length: n }, () => (rng() < 0.7 ? yes : TRIOS)[Math.floor(rng() * (yes.length))])
        check(b, seen, makeProof(b, seen, rng))
      }
    }
    expect(makeProof(makeBoard('Easy'), [])).toHaveLength(PROOF)
  })

  it('asks about fresh trios, unless a narrow rule has run out of them', () => {
    const rng = seeded(41), b = boardFrom('Hard', 'up', [2, 4, 6]), seen: Trio[] = [[1, 2, 3], [5, 7, 9], [3, 2, 1]]
    const old = new Set([b.open, ...seen].map(show))
    for (let i = 0; i < 20; i++) expect(makeProof(b, seen, rng).some(t => old.has(show(t)))).toBe(false)
    // Only four trios are going up and all even, so with those tested some must come back.
    const narrow = boardFrom('Hard', 'upEven', [2, 4, 6]), all: Trio[] = [[2, 4, 8], [2, 6, 8], [4, 6, 8]]
    check(narrow, all, makeProof(narrow, all, rng))
  })

  it('trips up the rules you left standing the most', () => {
    // Only trios that fit "Up by 2" were tried, so that is still standing: most of the six should tell it from "Going up".
    const rng = seeded(51), b = boardFrom('Easy', 'up', [2, 4, 6]), seen: Trio[] = [[1, 3, 5], [3, 5, 7]]
    expect(standing(book('Easy'), 'up', [b.open, ...seen])).toContain('step2')
    let trips = 0
    for (let i = 0; i < 20; i++) trips += makeProof(b, seen, rng).filter(t => passes('step2', t) !== passes('up', t)).length
    expect(trips / 20).toBeGreaterThanOrEqual(2)
  })
})

describe('the story and the score', () => {
  it('credits each test with the rules it was first to rule out', () => {
    const b = boardFrom('Easy', 'up', [2, 4, 6]), tests: Trio[] = [[4, 6, 8], [3, 5, 9], [6, 4, 2]]
    const outs = knockouts(b, tests)
    expect(outs[0]).toEqual(['small'])
    expect(outs[1]).toEqual(['allEven', 'step2'])
    expect(outs[2]).toEqual(['diff', 'over10'])
    expect(standing(b.suspects, 'up', tests)).toEqual(['up'])
    expect(knockouts(b, [])).toEqual([])
  })

  it('takes a star for going past par + SPARE and one per wrong call, never below one', () => {
    expect(starsFor(2, 2, 0)).toBe(3)
    expect(starsFor(2 + SPARE, 2, 0)).toBe(3)
    expect(starsFor(3 + SPARE, 2, 0)).toBe(2)
    expect(starsFor(2, 2, 1)).toBe(2)
    expect(starsFor(3 + SPARE, 2, 1)).toBe(1)
    expect(starsFor(30, 1, 9)).toBe(1)
  })

  it('pays more for harder books and for three stars', () => {
    expect(LEVELS.map(l => xpForBoard(l, 1))).toEqual([30, 40, 55])
    expect(xpForBoard('Hard', 3)).toBe(75)
  })

  it('counts the yeses in a row back from the last test', () => {
    expect(yesRun('up', [])).toBe(0)
    expect(yesRun('up', [[1, 2, 3], [2, 4, 6]])).toBe(2)
    expect(yesRun('up', [[1, 2, 3], [3, 2, 1], [2, 4, 6]])).toBe(1)
    expect(yesRun('up', [[1, 2, 3], [3, 2, 1]])).toBe(0)
  })
})
