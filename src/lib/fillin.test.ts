import { describe, expect, it } from 'vitest'
import short from '../data/words.json'
import long from '../data/words-long.json'
import { seeded } from './rng'
import type { WordData } from './words'
import {
  answerOf, BLOCKED, boardFromRows, clashes, countSolutions, crossingsIn, fair, fits, gapsFor, generate, isSolved, layout, lettersOn,
  LEVELS, levelKey, loadFillin, makeFillDict, RULES, slotsOf, solveByLogic, starsFor, sureMove, targetAt, trim, unplaced, xpFor,
  type Board, type Placed,
} from './fillin'

const D = makeFillDict(short as WordData, long as WordData)

// A 3×3 ring of four words. It is its own mirror image (swap across and down),
// so it has two answers and no sure first move.
const RING = boardFromRows('easy', ['cat', 'a.o', 'rod'])

// Independent check of a full placement: every square's letter agrees between
// its across and down words, and every word was used once.
function validFill(b: Board, placed: Placed) {
  const seen = new Map<number, string>()
  for (const s of b.slots) {
    const w = placed[s.id]
    if (!w || w.length !== s.cells.length) return false
    for (let k = 0; k < w.length; k++) {
      const had = seen.get(s.cells[k])
      if (had && had !== w[k]) return false
      seen.set(s.cells[k], w[k])
    }
  }
  return [...Object.values(placed)].sort().join() === [...b.words].sort().join()
}

describe('slotsOf', () => {
  it('finds runs of two or more, across then down', () => {
    const s = slotsOf(['ab.', '..c', 'de.'])
    expect(s.map(x => [x.dir, x.r, x.c, x.cells.length])).toEqual([
      ['a', 0, 0, 2],
      ['a', 2, 0, 2],
    ])
    const r = slotsOf(['cat', 'a.o', 'rod'])
    expect(r.map(x => x.dir + x.r + x.c)).toEqual(['a00', 'a20', 'd00', 'd02'])
    expect(r[3].cells).toEqual([2, 5, 8])
    expect(r.map(x => x.id)).toEqual([0, 1, 2, 3])
  })
})

describe('boards from rows', () => {
  it('reads the answer of each gap and lists the words shortest first, then A–Z', () => {
    expect(RING.slots.map(s => answerOf(RING, s))).toEqual(['cat', 'rod', 'car', 'tod'])
    expect(RING.words).toEqual(['car', 'cat', 'rod', 'tod'])
    const b = boardFromRows('easy', ['zebra', 'o....', 'o....'])
    expect(b.words).toEqual(['zoo', 'zebra'])
    expect([b.w, b.h]).toEqual([5, 3])
  })
})

describe('placing', () => {
  it('lays letters, spots clashes and checks fits', () => {
    const p: Placed = { 0: 'cat' }
    expect([...lettersOn(RING, p)]).toEqual([[0, 'c'], [1, 'a'], [2, 't']])
    // 'tod' down the right column starts on the t of cat: fine. 'rod' there clashes at the top.
    expect(clashes(RING, p, 'tod', 3)).toEqual([])
    expect(clashes(RING, p, 'rod', 3)).toEqual([2])
    expect(fits(RING, p, 'tod', 3)).toBe(true)
    expect(fits(RING, p, 'rod', 3)).toBe(false)
    expect(fits(RING, p, 'zebra', 3)).toBe(false)
    // A gap's own word never clashes with itself when you swap it.
    expect(clashes(RING, p, 'car', 0)).toEqual([])
    expect(gapsFor(RING, p, 'car')).toEqual([1, 2]) // the bottom gap has no crossing letters yet
    expect(gapsFor(RING, p, 'rod')).toEqual([1])
    expect(unplaced(RING, p)).toEqual(['car', 'rod', 'tod'])
    expect(isSolved(RING, p)).toBe(false)
    expect(isSolved(RING, { 0: 'cat', 1: 'rod', 2: 'car', 3: 'tod' })).toBe(true)
  })
})

describe('dropping', () => {
  it('picks the gap a dropped word goes in', () => {
    const p: Placed = { 0: 'cat' }
    // Square 6 (bottom left) is in the bottom gap and the left gap: car fits both, across comes first.
    expect(targetAt(RING, p, 'car', 6)?.id).toBe(1)
    // Only the left gap is lit (a hint named it), so that one.
    expect(targetAt(RING, p, 'car', 6, new Set([2]))?.id).toBe(2)
    // rod clashes in the right gap but it's the only gap through square 5: it goes there to show the clash.
    expect(targetAt(RING, p, 'rod', 5)?.id).toBe(3)
    // Square 1 is only in the top gap, which is full: still that gap.
    expect(targetAt(RING, p, 'rod', 1)?.id).toBe(0)
    // A word of the wrong length goes to the gap anyway, to show the length.
    expect(targetAt(RING, p, 'zebra', 1)?.id).toBe(0)
    // The black square in the middle has no gap.
    expect(targetAt(RING, p, 'car', 4)).toBeUndefined()
  })

  it('finds where a placed word crosses another', () => {
    expect(crossingsIn(RING, { 0: 'cat' }, 0)).toEqual([])
    expect(crossingsIn(RING, { 0: 'cat', 3: 'tod' }, 3)).toEqual([0])
    expect(crossingsIn(RING, { 0: 'cat', 1: 'rod', 2: 'car', 3: 'tod' }, 1)).toEqual([0, 2])
  })
})

// A partly filled grid where three gaps are left: the top-left one must start
// with c, the other two must end with g. Left to place: cat, cog, dog.
// Every gap fits two of them, but cat fits only the top-left gap.
const LATTICE: Board = {
  ...boardFromRows('easy', ['cat.dog', 'u.....u', 'p.....m', '.......', 'dog....', '..n....', '..u....']),
  words: ['cat', 'cog', 'dog', 'cup', 'gnu', 'gum'],
}
const FRAME: Placed = { 3: 'cup', 4: 'gnu', 5: 'gum' }

describe('sure moves', () => {
  it('finds a gap only one word fits', () => {
    // Nothing placed on the ring: every word fits every gap, so there is no sure move.
    expect(sureMove(RING, {})).toBeNull()
    // With cat across the top, the left gap must start with c: only car does.
    expect(sureMove(RING, { 0: 'cat' })).toEqual({ id: 2, word: 'car', why: 'gap' })
    // Lengths alone can force a gap.
    const b = boardFromRows('easy', ['abc.def', '.......', 'abcd...'])
    expect(sureMove(b, {})).toEqual({ id: 2, word: 'abcd', why: 'gap' })
  })

  it('falls back to a word that fits only one gap', () => {
    expect(LATTICE.slots.map(s => s.dir + s.r + s.c)).toEqual(['a00', 'a04', 'a40', 'd00', 'd42', 'd06'])
    expect(unplaced(LATTICE, FRAME)).toEqual(['cat', 'cog', 'dog'])
    for (const id of [0, 1, 2]) expect(['cat', 'cog', 'dog'].filter(w => fits(LATTICE, FRAME, w, id)).length).toBe(2)
    expect(sureMove(LATTICE, FRAME)).toEqual({ id: 0, word: 'cat', why: 'word' })
  })

  it('finds none when same-length words are all still open', () => {
    const b = boardFromRows('easy', ['ab.cde', '......', 'fg.hij'])
    expect(b.words).toEqual(['ab', 'fg', 'cde', 'hij'])
    expect(sureMove(b, {})).toBeNull()
  })
})

describe('solvers', () => {
  it('counts answers up to the cap', () => {
    expect(countSolutions(RING)).toBe(2)
    expect(countSolutions(RING, 1)).toBe(1)
    expect(countSolutions(RING, 5)).toBe(2)
    // Words that cannot cross: no answer at all.
    expect(countSolutions({ ...RING, words: ['cat', 'dog', 'eel', 'fox'] })).toBe(0)
  })

  it('solves by logic or reports it stuck', () => {
    expect(solveByLogic(RING)).toEqual({ ok: false, steps: 0 })
    const b = generate(D, 'easy', seeded(3))
    expect(solveByLogic(b)).toEqual({ ok: true, steps: b.words.length })
  })

  it('judges boards fair', () => {
    expect(fair(RING)).toBe(false) // two answers
    expect(fair(boardFromRows('easy', ['zebra', 'o....', 'o....']))).toBe(false) // no shared length
    expect(fair(generate(D, 'medium', seeded(5)))).toBe(true)
  })
})

describe('dictionary', () => {
  it('keeps everyday 3 to 8 letter words, a–z only, minus blocked ones', () => {
    const d = makeFillDict(
      { all: {}, common: { 2: 'ox', 3: 'cat dog sex', 4: 'kill tree', 9: 'elephants', 5: '' } },
      { all: {}, common: { 3: 'cat éte', 8: 'elephant' } },
    )
    expect(d).toEqual({ 3: ['cat', 'dog'], 4: ['tree'], 8: ['elephant'] })
    for (const ws of Object.values(D)) for (const w of ws) expect(BLOCKED.has(w)).toBe(false)
    expect(Object.keys(D).map(Number)).toEqual([3, 4, 5, 6, 7, 8])
  })
})

describe('layout', () => {
  it('crosses words and never lets them touch side by side', () => {
    for (let s = 1; s <= 30; s++) {
      const rows = layout(D[5].concat(D[4]), 7, 7, 6, seeded(s))
      if (!rows) continue
      const b = boardFromRows('easy', rows)
      expect(b.slots.length).toBe(6)
      expect(b.w).toBeLessThanOrEqual(7)
      expect(b.h).toBeLessThanOrEqual(7)
      for (const sl of b.slots) expect(D[sl.cells.length]).toContain(answerOf(b, sl))
    }
  })

  it('gives up when the words cannot cross', () => {
    expect(layout(['abc', 'def', 'ghi'], 7, 7, 3, seeded(1))).toBeNull()
  })

  it('trims empty edges', () => {
    expect(trim(['.....', '..ab.', '..c..', '.....'])).toEqual(['ab', 'c.'])
  })
})

describe('generate', () => {
  it('makes fair boards of the right size for every level', () => {
    for (const level of LEVELS) for (let s = 1; s <= 6; s++) {
      const b = generate(D, level, seeded(s * 7919))
      const r = RULES[level]
      expect(b.level).toBe(level)
      expect(b.words.length).toBe(r.words)
      expect(b.w).toBeLessThanOrEqual(r.w)
      expect(b.h).toBeLessThanOrEqual(r.h)
      for (const w of b.words) {
        expect(w.length).toBeGreaterThanOrEqual(r.len[0])
        expect(w.length).toBeLessThanOrEqual(r.len[1])
      }
      expect(countSolutions(b)).toBe(1)
      const lens = b.words.map(w => w.length)
      expect(new Set(lens).size).toBeLessThan(lens.length)
      // Playing only sure moves fills the grid with the true answer.
      const placed: Record<number, string> = {}
      for (let m = sureMove(b, placed); m; m = sureMove(b, placed)) placed[m.id] = m.word
      expect(isSolved(b, placed)).toBe(true)
      expect(validFill(b, placed)).toBe(true)
      for (const sl of b.slots) expect(placed[sl.id]).toBe(answerOf(b, sl))
    }
  }, 60000)

  it('is the same for the same seed, and never repeats the board just played', () => {
    const a = generate(D, 'easy', seeded(42))
    expect(generate(D, 'easy', seeded(42)).rows).toEqual(a.rows)
    expect(generate(D, 'easy', seeded(42), a).rows).not.toEqual(a.rows)
    expect(generate(D, 'medium').words.length).toBe(RULES.medium.words)
  })
})

describe('scoring', () => {
  it('gives stars by hints and XP by level', () => {
    expect([0, 1, 2, 5].map(starsFor)).toEqual([3, 2, 1, 1])
    expect(xpFor('easy', 3)).toBe(50)
    expect(xpFor('hard', 2)).toBe(70)
    expect(levelKey('medium')).toBe('fillin:medium')
  })
})

describe('loadFillin', () => {
  it('loads the words once', async () => {
    const p = loadFillin()
    expect(loadFillin()).toBe(p)
    expect((await p)[5].length).toBe(D[5].length)
  })
})
