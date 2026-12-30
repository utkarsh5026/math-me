import { describe, expect, it } from 'vitest'
import { seeded, type Rng } from './rng'
import {
  bestKey, carefulFinish, chain, fallAt, pairUp, waveIndex, colourGap, deal, fits, isDark, judge, levelKey, LEVELS, matching, missWords, nbrs, proof, proofWords, RULES, squares,
  starsForBoard, stuck, tiling, wallBoard, xpForBoard, type Board, type Domino,
} from './dominoes'

// The solver is checked against plain methods that know nothing of it:
// a brute force that tries every domino on the first open square, and
// certificates checked square by square (a covering, or a counted proof).

const board = (rows: string[]): Board => ({ w: rows[0].length, h: rows.length, hole: rows.join('').split('').map(ch => ch === '#') })

/** Neighbours by hand, from row and column. */
function around(b: Board, i: number): number[] {
  const r = Math.floor(i / b.w), c = i % b.w
  return [[r - 1, c], [r, c + 1], [r + 1, c], [r, c - 1]].filter(([y, x]) => y >= 0 && x >= 0 && y < b.h && x < b.w && !b.hole[y * b.w + x]).map(([y, x]) => y * b.w + x)
}

function bruteCovers(b: Board): boolean {
  const used = new Set<number>()
  const go = (): boolean => {
    const i = b.hole.findIndex((x, k) => !x && !used.has(k))
    if (i < 0) return true
    for (const j of around(b, i)) {
      if (used.has(j)) continue
      used.add(i); used.add(j)
      if (go()) return true
      used.delete(i); used.delete(j)
    }
    return false
  }
  return go()
}

/** A covering is every open square exactly once, in side-by-side pairs. */
function coveringOk(b: Board, t: readonly Domino[]): boolean {
  const seen = new Set<number>()
  for (const [a, c] of t) {
    if (seen.has(a) || seen.has(c) || !around(b, a).includes(c)) return false
    seen.add(a); seen.add(c)
  }
  return seen.size === b.hole.filter(x => !x).length
}

/**
 * A proof is open squares of one colour, open squares of the other colour that
 * include every square they touch, and fewer of those: each domino on `many`
 * needs its own square from `few`, so some of `many` are always left over.
 */
function proofOk(b: Board, many: readonly number[], few: readonly number[], dark: boolean): boolean {
  const colour = (i: number) => ((Math.floor(i / b.w) + (i % b.w)) % 2 === 0)
  if (many.some(i => b.hole[i] || colour(i) !== dark) || few.some(i => b.hole[i] || colour(i) === dark)) return false
  const has = new Set(few)
  return many.every(i => around(b, i).every(j => has.has(j))) && new Set(many).size === many.length && has.size === few.length && few.length < many.length
}

const randomBoard = (rng: Rng): Board => {
  const w = 1 + Math.floor(rng() * 5), h = 1 + Math.floor(rng() * 5)
  return { w, h, hole: Array.from({ length: w * h }, () => rng() < 0.25) }
}

describe('dominoes rules', () => {
  it('colours like a chessboard, with the top left dark', () => {
    const b = board(['...', '...'])
    expect([0, 1, 2, 3, 4, 5].map(i => isDark(b, i))).toEqual([true, false, true, false, true, false])
  })

  it('finds neighbours, leaving out holes and covered squares', () => {
    const b = board(['.#.', '...', '...'])
    expect(nbrs(b, 4).sort()).toEqual([3, 5, 7])
    expect(nbrs(b, 0)).toEqual([3])
    expect(nbrs(b, 8, i => i !== 5)).toEqual([7])
    expect(fits(b, 3, 4)).toBe(true)
    expect(fits(b, 0, 1)).toBe(false)
    expect(fits(b, 2, 6)).toBe(false)
    expect(fits(b, 3, 4, i => i !== 3)).toBe(false)
  })

  it('says a board can be covered exactly when a brute force can cover it', () => {
    const rng = seeded(11)
    for (let t = 0; t < 4000; t++) {
      const b = randomBoard(rng), p = proof(b), cover = tiling(b)
      expect(p === null).toBe(bruteCovers(b))
      expect(cover === null).toBe(p !== null)
      if (cover) expect(coveringOk(b, cover)).toBe(true)
      if (p) expect(proofOk(b, p.many, p.few, p.dark)).toBe(true)
    }
  })

  it('names the reason: unequal colours, a cut-off pocket, or a neck', () => {
    // Two dark corners gone: 3 light squares and 1 dark... here, light outnumbers dark.
    const count = proof(board(['#.#', '...']))!
    expect(count).toMatchObject({ kind: 'count', dark: false, many: [1, 3, 5] })
    // Equal counts, but the top-left square is cut off.
    expect(proof(board(['.#..', '##..', '..#.']))).toEqual({ kind: 'pocket', dark: true, many: [0], few: [] })
    // Equal counts, but two dark corners share their only light neighbour, the middle of the left edge.
    const neck = board(['.##.', '....', '.##.'])
    expect(proof(neck)).toEqual({ kind: 'neck', dark: true, many: [8, 0], few: [4] })
    expect(proof(board(['....', '....']))).toBeNull()
    expect(proof(board(['#..', '..#']))).toBeNull()
  })

  it('finds the largest set of dominoes that fit', () => {
    const b = board(['.#.', '...'])
    const mate = matching(b)
    const pairs = squares(b).filter(i => mate[i] > i).length
    expect(pairs).toBe(2)
    for (const i of squares(b)) if (mate[i] >= 0) expect(mate[mate[i]]).toBe(i)
  })

  it('judges a marked area: it proves the point only if one colour outnumbers its partners', () => {
    // Two dark corners gone: the whole board has 3 light squares and 2 dark ones touching them.
    const b = board(['#.#', '...'])
    expect(judge(b, squares(b))).toEqual({ dark: false, many: [1, 3, 5], few: [4], proves: true })
    // One light square touches two dark ones: no proof.
    expect(judge(b, [1])).toEqual({ dark: false, many: [1], few: [4], proves: false })
    expect(judge(b, [3, 4])).toEqual({ dark: false, many: [3], few: [4], proves: false })
    expect(judge(b, [])).toBeNull()
    expect(judge(b, [0])).toBeNull()
    // Duplicates and holes in the marked area don't count twice.
    expect(judge(b, [1, 1, 0])).toEqual(judge(b, [1]))
    // The neck: the two dark corners alone prove it.
    expect(judge(board(['.##.', '....', '.##.']), [0, 8])).toEqual({ dark: true, many: [0, 8], few: [4], proves: true })
  })

  it('never lets a marked area pass on a board that can be covered (no guessing)', () => {
    const rng = seeded(5)
    for (let t = 0; t < 1500; t++) {
      const b = randomBoard(rng)
      if (!bruteCovers(b)) continue
      const all = squares(b)
      // Random areas, and every proof-shaped area the solver could give.
      for (let k = 0; k < 6; k++) expect(judge(b, all.filter(() => rng() < 0.5))?.proves ?? false).toBe(false)
      expect(judge(b, all)?.proves ?? false).toBe(false)
    }
  })

  it('always passes the solver\'s own proof area', () => {
    const rng = seeded(6)
    for (let t = 0; t < 1500; t++) {
      const b = randomBoard(rng), p = proof(b)
      if (p) expect(judge(b, [...p.many, ...p.few])!.proves).toBe(true)
    }
  })

  it('pairs every partner square with its own square for the reveal, and leaves the rest over', () => {
    const neck = board(['.##.', '....', '.##.'])
    expect(pairUp(neck, [8, 0], [4])).toEqual({ pairs: [[4, 0]], left: [8] })
    const rng = seeded(12)
    for (let t = 0; t < 1500; t++) {
      const b = randomBoard(rng), p = proof(b)
      if (!p) continue
      const { pairs, left } = pairUp(b, p.many, p.few)
      // Each pair is side by side, no square is used twice, and the leftovers are exactly the unpaired many.
      for (const [f, m] of pairs) expect(around(b, f)).toContain(m)
      expect(new Set(pairs.map(x => x[1])).size).toBe(pairs.length)
      expect(left.length + pairs.length).toBe(p.many.length)
      expect(left.length).toBeGreaterThanOrEqual(p.many.length - p.few.length)
      // Hall's theorem at work: when the reason isn't a plain colour count, every partner gets used.
      if (p.kind !== 'count') expect(pairs.length).toBe(p.few.length)
    }
    // A partner that touches nothing in many stays unpaired.
    expect(pairUp(board(['...']), [0], [1, 2])).toEqual({ pairs: [[1, 0]], left: [] })
  })

  it('orders squares in a wave from the top-left corner', () => {
    const b = board(['...', '...'])
    expect([0, 1, 2, 3, 4, 5].map(i => waveIndex(b, i))).toEqual([0, 1, 2, 1, 2, 3])
  })

  it('speeds the chain up, but keeps every knock 45 ms from the next', () => {
    const gaps = Array.from({ length: 20 }, (_, w) => fallAt(w + 1) - fallAt(w))
    expect(fallAt(0)).toBe(0)
    gaps.forEach((g, i) => { expect(g).toBeGreaterThanOrEqual(0.045 - 1e-9); if (i) expect(g).toBeLessThanOrEqual(gaps[i - 1] + 1e-9) })
    expect(gaps[0]).toBeCloseTo(0.13)
  })

  it('knocks once for each wave, then comes home on the last domino', () => {
    const b = board(['....', '....'])
    // Waves 0, 1, 2 and 3: two dominoes across the top, two along the bottom.
    const c = chain(b, [[0, 1], [2, 3], [5, 4], [6, 7]], false)
    expect(c.knocks.map(k => [k.k, k.of, k.back])).toEqual([[0, 3, false], [1, 3, false], [2, 3, false]])
    expect(c.home).toBeCloseTo(fallAt(3) * 1000 + 60)
    expect([c.turn, c.last]).toEqual([null, 3])
  })

  it('runs the chain back again for full marks, on any board it deals', () => {
    for (let s = 0; s < 60; s++) for (const l of LEVELS) {
      const d = deal(l, seeded(s))
      if (!d.tiling) continue
      const once = chain(d.board, d.tiling, false), c = chain(d.board, d.tiling, true), of = once.knocks.length
      expect(c.knocks).toHaveLength(2 * of + 1)
      expect(c.knocks.filter(k => k.back)).toHaveLength(of)
      const at = [...c.knocks.map(k => k.ms), c.home]
      at.slice(1).forEach((ms, i) => expect(ms - at[i]).toBeGreaterThanOrEqual(45 - 1e-6))
      expect(c.turn!).toBeGreaterThan(once.home)
    }
  })

  it('finds squares left with no partner', () => {
    const b = board(['...', '...'])
    expect(stuck(b, i => i !== 1 && i !== 3)).toEqual([0])
    expect(stuck(b, () => true)).toEqual([])
  })

  it('measures how often a careful player finishes', () => {
    expect(carefulFinish(board(['..', '..']), seeded(1))).toBe(1)
    // A board that can be covered, but where squares with two choices hide a wrong one.
    const trap = board(['...#.', '.#...', '..#..', '..#..'])
    expect(bruteCovers(trap)).toBe(true)
    const f = carefulFinish(trap, seeded(2), 200)
    expect(f).toBeGreaterThan(0.2)
    expect(f).toBeLessThan(0.9)
    expect(carefulFinish(board(['.#.']), seeded(3))).toBe(0)
  })
})

describe('dominoes boards', () => {
  it('lays wall holes and balances the colours to the gap asked for', () => {
    const rng = seeded(8)
    for (let t = 0; t < 300; t++) {
      const gap = [0, 2, -2][t % 3]
      const b = wallBoard(5, 6, 6, gap, rng)
      if (!b) continue
      expect(b.hole.filter(Boolean).length).toBe(6)
      expect(colourGap(b)).toBe(gap)
    }
    // A gap that the holes can't reach gives no board.
    expect(wallBoard(3, 3, 3, 7, seeded(1))).toBeNull()
  })

  it('deals fair boards on every level: a checked covering or a checked proof, never both', () => {
    const rng = seeded(21)
    for (const level of LEVELS) {
      const R = RULES[level]
      let cant = 0
      for (let t = 0; t < 40; t++) {
        const { board: b, proof: p, tiling: cover } = deal(level, rng)
        expect([b.w, b.h, b.hole.filter(Boolean).length]).toEqual([R.w, R.h, R.holes])
        expect((p === null) !== (cover === null)).toBe(true)
        if (cover) expect(coveringOk(b, cover)).toBe(true)
        if (p) {
          cant++
          expect(proofOk(b, p.many, p.few, p.dark)).toBe(true)
          expect(judge(b, [...p.many, ...p.few])!.proves).toBe(true)
          if (level === 'Learn') expect(p.kind).toBe('count')
          if (level === 'Hard') { expect(colourGap(b)).toBe(0); expect(p.kind).not.toBe('count') }
          if (p.kind !== 'count') expect(p.many.length + p.few.length).toBeGreaterThanOrEqual(R.minProof)
        }
        if (cover && level === 'Learn' && R.w * R.h <= 16) expect(bruteCovers(b)).toBe(true)
      }
      expect(cant).toBeGreaterThan(4)
      expect(cant).toBeLessThan(30)
    }
  })

  it('deals the same board from the same seed', () => {
    expect(deal('Hard', seeded(3))).toEqual(deal('Hard', seeded(3)))
  })

  it('makes hard boards that a careful player often gets wrong', () => {
    const rng = seeded(9)
    for (let t = 0; t < 10; t++) {
      const d = deal('Hard', rng)
      if (d.tiling) expect(carefulFinish(d.board, seeded(t), 200)).toBeLessThan(0.8)
    }
  })
})

describe('dominoes scoring', () => {
  it('gives 3 stars clean, one less per wrong area, never below 1', () => {
    expect([0, 1, 2, 3, 9].map(starsForBoard)).toEqual([3, 2, 1, 1, 1])
  })

  it('gives XP by level and stars', () => {
    expect(xpForBoard('Learn', 2)).toBe(30)
    expect(xpForBoard('Easy', 3)).toBe(80)
    expect(xpForBoard('Hard', 3)).toBe(120)
  })

  it('has keys per level', () => {
    expect(levelKey('Easy')).toBe('dominoes:Easy')
    expect(bestKey('Hard')).toBe('dominoes:time:Hard')
  })

  it('puts the reason in words', () => {
    expect(proofWords({ kind: 'count', dark: true, many: [0, 2, 4], few: [1] })).toBe('3 dark squares and only 1 light. Every domino covers one of each.')
    expect(proofWords({ kind: 'neck', dark: false, many: [1, 3], few: [2] })).toBe('These 2 light squares only touch 1 dark ones. Each domino needs one of each, so some are always left over.')
    expect(missWords({ dark: true, many: [0], few: [1], proves: false })).toBe("Your area: 1 dark square touching 1 light. Enough partners, so that doesn't prove it.")
    expect(missWords({ dark: false, many: [1, 3], few: [0, 2, 4], proves: false })).toBe("Your area: 2 light squares touching 3 dark. Enough partners, so that doesn't prove it.")
  })
})
