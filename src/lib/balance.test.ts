import { describe, expect, it } from 'vitest'
import {
  accuse, afterKinds, bestKey, planEnds, planTree, PI_CORNERED, PI_LINES, piLine, canWeigh, capacity, casesOf, coachPlace, coinCount, isSafe, kindsOf, LEVEL, LEVELS, outOf, piPick,
  safeWeighing, sides, solvable, splitOf, startHyps, statusOf, suspectsOf, xpForWin, type Hyp, type Out, type Place, type PlanNode, type Play, type Side,
} from './balance'
import { seeded } from './rng'

const OUTS: Out[] = [1, 0, -1]
const allCases = (n: number, either: boolean): Hyp[] =>
  Array.from({ length: n }, (_, c) => (either ? [{ c, d: 1 as const }, { c, d: -1 as const }] : [{ c, d: 1 as const }])).flat()

/** Every placement of `total` coins with the same number on each end. */
function placements(total: number): Place[] {
  const out: Place[] = []
  for (let m = 0; m < 3 ** total; m++) {
    const p: (Side | null)[] = []
    let x = m
    for (let i = 0; i < total; i++) { p.push(([null, 'L', 'R'] as const)[x % 3]); x = Math.floor(x / 3) }
    if (canWeigh(p)) out.push(p)
  }
  return out
}

/** Brute force on real coins: is there a plan that wins whatever Pi shows? */
function brute(hyps: Hyp[], total: number, w: number): boolean {
  if (hyps.length <= 1) return true
  if (w === 0) return false
  return placements(total).some(p => { const g = splitOf(hyps, p); return OUTS.every(o => brute(g[o], total, w - 1)) })
}

describe('balance rules', () => {
  it('starts with one case per suspect, two when the fake may be light', () => {
    expect(startHyps('Easy')).toHaveLength(9)
    expect(startHyps('Medium')).toHaveLength(24)
    expect(startHyps('Hard')).toHaveLength(26)
    expect(coinCount('Hard')).toBe(14)
    expect(LEVELS.every(l => startHyps(l).length <= capacity(LEVEL[l].weighs))).toBe(true)
  })

  it('reads the seesaw: a heavy coin on the left sends it down, a light one sends it up', () => {
    const p: Place = ['L', 'R', null]
    expect(outOf({ c: 0, d: 1 }, p)).toBe(1)
    expect(outOf({ c: 0, d: -1 }, p)).toBe(-1)
    expect(outOf({ c: 1, d: 1 }, p)).toBe(-1)
    expect(outOf({ c: 1, d: -1 }, p)).toBe(1)
    expect(outOf({ c: 2, d: 1 }, p)).toBe(0)
    expect(sides(p)).toEqual({ L: [0], R: [1] })
  })

  it('only weighs the same number of coins on each end', () => {
    expect(canWeigh([null, null])).toBe(false)
    expect(canWeigh(['L', 'L', 'R'])).toBe(false)
    expect(canWeigh(['L', 'R'])).toBe(true)
  })

  it('Pi shows the result that keeps the most cases, and picks among ties', () => {
    const hyps = allCases(9, false)
    // 2 v 2: the even side keeps 5 of the 9.
    expect(piPick(hyps, ['L', 'L', 'R', 'R', null, null, null, null, null])).toBe(0)
    // 3 v 3: all three results keep 3, so Pi picks by its roll.
    const p: Place = ['L', 'L', 'L', 'R', 'R', 'R', null, null, null]
    expect(piPick(hyps, p, () => 0)).toBe(1)
    expect(piPick(hyps, p, () => 0.5)).toBe(0)
    expect(piPick(hyps, p, () => 0.99)).toBe(-1)
  })

  it('tracks what each coin could still be', () => {
    const hyps = allCases(3, true).filter(h => !(h.c === 1 && h.d === -1))
    expect(statusOf(hyps, 1)).toEqual({ heavy: true, light: false })
    expect(suspectsOf([{ c: 2, d: 1 }, { c: 0, d: -1 }, { c: 2, d: -1 }])).toEqual([0, 2])
    expect(kindsOf(hyps.filter(h => h.c !== 2), 4)).toEqual({ u: 1, h: 1, l: 0, g: 2 })
  })

  it('names the fake only when one case is left', () => {
    expect(accuse([{ c: 3, d: -1 }], 3, -1)).toEqual({ ok: true, other: null })
    expect(accuse([{ c: 3, d: -1 }], 3, 1)).toEqual({ ok: false, other: { c: 3, d: -1 } })
    expect(accuse([{ c: 3, d: 1 }, { c: 4, d: 1 }], 3, 1)).toEqual({ ok: false, other: { c: 4, d: 1 } })
    expect(accuse([], 0, 1)).toEqual({ ok: false, other: null })
  })

  it('scores harder levels higher, with a bonus for no coaching', () => {
    expect(xpForWin('Easy', true)).toBe(50)
    expect(xpForWin('Medium', false)).toBe(90)
    expect(xpForWin('Hard', false)).toBe(120)
    expect(bestKey('Hard')).toBe('balance:Hard')
  })
})

describe('balance solver', () => {
  it('can win every level against Pi', () => {
    for (const l of LEVELS) expect(solvable(kindsOf(startHyps(l), coinCount(l)), LEVEL[l].weighs)).toBe(true)
  })

  it('knows the classic limits', () => {
    const heavy = (n: number) => ({ u: 0, h: n, l: 0, g: 0 })
    expect(solvable(heavy(9), 2)).toBe(true)
    expect(solvable(heavy(10), 2)).toBe(false) // 10 cases, only 9 results
    expect(solvable(heavy(27), 3)).toBe(true)
    // Heavy or light, no real coin: 3 in 2 weighings, 12 in 3, never 13.
    expect(solvable({ u: 3, h: 0, l: 0, g: 0 }, 2)).toBe(true)
    expect(solvable({ u: 4, h: 0, l: 0, g: 0 }, 2)).toBe(false) // 8 cases fit in 9, but no first weighing splits them
    expect(solvable({ u: 12, h: 0, l: 0, g: 0 }, 3)).toBe(true)
    expect(solvable({ u: 13, h: 0, l: 0, g: 0 }, 3)).toBe(false)
    // With one real coin: 4 in 2, 13 in 3, not 14.
    expect(solvable({ u: 4, h: 0, l: 0, g: 1 }, 2)).toBe(true)
    expect(solvable({ u: 13, h: 0, l: 0, g: 1 }, 3)).toBe(true)
    expect(solvable({ u: 14, h: 0, l: 0, g: 1 }, 3)).toBe(false)
    expect(solvable({ u: 0, h: 1, l: 0, g: 0 }, 0)).toBe(true)
    expect(solvable({ u: 0, h: 2, l: 0, g: 0 }, 0)).toBe(false)
  })

  it('matches brute force on small tables', () => {
    for (const total of [2, 3, 4, 5]) for (const either of [false, true]) for (const spare of [0, 1]) {
      if (total - spare < 1) continue
      const hyps = allCases(total - spare, either)
      for (const w of [1, 2]) expect(solvable(kindsOf(hyps, total), w), `${total} ${either} ${spare} ${w}`).toBe(brute(hyps, total, w))
    }
  })

  it('matches brute force on random positions', () => {
    const rng = seeded(7)
    for (let i = 0; i < 60; i++) {
      const total = 3 + Math.floor(rng() * 3)
      const hyps = allCases(total, true).filter(() => rng() < 0.6)
      expect(solvable(kindsOf(hyps, total), 2)).toBe(brute(hyps, total, 2))
    }
  })

  it('moves coins between kinds the way a weighing does', () => {
    const k = { u: 4, h: 1, l: 1, g: 2 }
    const next = afterKinds(k, { u: 2, h: 1, l: 0, g: 0 }, { u: 1, h: 0, l: 1, g: 1 })
    expect(next[1]).toEqual({ u: 0, h: 3, l: 2, g: 3 })
    expect(next[-1]).toEqual({ u: 0, h: 1, l: 2, g: 5 })
    expect(next[0]).toEqual({ u: 1, h: 0, l: 0, g: 7 })
    expect(casesOf(next[0])).toBe(2)
  })

  it('knows 6 v 6 fails for 12 coins and 4 v 4 works', () => {
    const hyps = startHyps('Medium')
    expect(isSafe(hyps, Array.from({ length: 12 }, (_, c) => (c < 6 ? 'L' : 'R')), 3)).toBe(false)
    expect(isSafe(hyps, Array.from({ length: 12 }, (_, c) => (c < 4 ? 'L' : c < 8 ? 'R' : null)), 3)).toBe(true)
    expect(isSafe(hyps, Array(12).fill(null), 3)).toBe(false)
  })

  it('coaches a safe weighing that wins whatever Pi shows, on every level', () => {
    for (const l of LEVELS) {
      const total = coinCount(l)
      // Play every branch Pi could take, following the coach each time.
      const play = (hyps: Hyp[], w: number): boolean => {
        if (hyps.length <= 1) return true
        const p = coachPlace(hyps, total, w)
        if (!p || !isSafe(hyps, p, w)) return false
        const g = splitOf(hyps, p)
        return OUTS.every(o => play(g[o], w - 1))
      }
      expect(play(startHyps(l), LEVEL[l].weighs), l).toBe(true)
    }
  })

  it('uses the known-real coin only when it helps', () => {
    const p = coachPlace(startHyps('Hard'), 14, 3)!
    const { L, R } = sides(p)
    expect(L.length).toBe(R.length)
    expect(isSafe(startHyps('Hard'), p, 3)).toBe(true)
  })

  it('has no coaching once the position is lost or already known', () => {
    expect(coachPlace(allCases(13, true), 13, 3)).toBeNull()
    expect(safeWeighing({ u: 0, h: 1, l: 0, g: 3 }, 2)).toBeNull()
    expect(safeWeighing({ u: 0, h: 3, l: 0, g: 0 }, 0)).toBeNull()
  })
})

describe("Pi's lines (balance-2)", () => {
  it('has several lines for every result and for being cornered', () => {
    for (const o of OUTS) expect(PI_LINES[o].length).toBeGreaterThanOrEqual(5)
    expect(PI_CORNERED.length).toBeGreaterThanOrEqual(3)
  })

  it('only names the end that went down, and never says the fake is on the seesaw after an even result', () => {
    for (const l of PI_LINES[1]) { expect(l.text).toMatch(/left/i); expect(l.text).not.toMatch(/right/i) }
    for (const l of PI_LINES[-1]) { expect(l.text).toMatch(/right/i); expect(l.text).not.toMatch(/left/i) }
    for (const l of PI_LINES[0]) expect(l.text).not.toMatch(/left|right|down|dips|sinks/i)
  })

  it('picks from the table for the result, or the cornered table', () => {
    const rng = seeded(4)
    for (const o of OUTS) for (let i = 0; i < 30; i++) {
      expect(PI_LINES[o]).toContain(piLine(o, false, [], rng))
      expect(PI_CORNERED).toContain(piLine(o, true, [], rng))
    }
  })

  it('uses every line before repeating one, and never says the same line twice in a row', () => {
    for (const seed of [1, 2, 3, 7, 99]) {
      const rng = seeded(seed), used: string[] = []
      for (let i = 0; i < 40; i++) {
        const o = OUTS[Math.floor(rng() * 3)], cornered = rng() < 0.2
        const pool = cornered ? PI_CORNERED : PI_LINES[o]
        const fresh = pool.filter(l => !used.includes(l.text))
        const line = piLine(o, cornered, used, rng)
        if (fresh.length) expect(fresh).toContain(line)
        if (used.length) expect(line.text).not.toBe(used[used.length - 1])
        used.push(line.text)
      }
    }
  })

  it("doesn't change what Pi picks", () => {
    const hyps = startHyps('Medium')
    const place: Place = Array.from({ length: 12 }, (_, c) => (c < 4 ? 'L' : c < 8 ? 'R' : null))
    const a = seeded(5), b = seeded(5)
    for (let i = 0; i < 20; i++) {
      const out = piPick(hyps, place, a)
      piLine(out, false, [], seeded(i))
      expect(out).toBe(piPick(hyps, place, b))
    }
  })
})

describe('the plan tree (balance-3)', () => {
  const key = (h: Hyp) => `${h.c}:${h.d}`
  const nodes = (n: PlanNode): PlanNode[] => [n, ...(n.kids ? OUTS.flatMap(o => nodes(n.kids![o])) : [])]
  /** A game where the player follows the coach and Pi picks as it does in play. */
  function coachGame(level: (typeof LEVELS)[number], seed: number): Play[] {
    const rng = seeded(seed), total = coinCount(level), plays: Play[] = []
    let hyps = startHyps(level)
    for (let w = LEVEL[level].weighs; w > 0 && hyps.length > 1; w--) {
      const place = coachPlace(hyps, total, w)!
      const out = piPick(hyps, place, rng)
      plays.push({ place, out }); hyps = splitOf(hyps, place)[out]
    }
    return plays
  }

  it('splits the start cases exactly among its endings', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3]) {
      const ends = planEnds(planTree(level, coachGame(level, seed)))
      const seen = ends.flatMap(e => e.hyps.map(key)).sort()
      expect(seen).toEqual(startHyps(level).map(key).sort())
    }
  })

  it('pins every ending to one case or none on a winning plan, within the weighings', () => {
    for (const level of LEVELS) for (const seed of [1, 2, 3, 4, 5]) {
      const root = planTree(level, coachGame(level, seed))
      for (const e of planEnds(root)) { expect(e.hyps.length).toBeLessThanOrEqual(1); expect(e.lost).toBe(false); expect(e.depth).toBeLessThanOrEqual(LEVEL[level].weighs) }
    }
  })

  it("follows the player's weighings and Pi's results on their path, and only there", () => {
    for (const level of LEVELS) for (const seed of [6, 7, 8]) {
      const plays = coachGame(level, seed), root = planTree(level, plays)
      let n = root
      plays.forEach((p, i) => {
        expect(n.mine).toBe(true); expect(n.place).toEqual(p.place)
        for (const o of OUTS) expect(n.kids![o].mine).toBe(o === p.out)
        n = n.kids![p.out]; expect(n.depth).toBe(i + 1)
      })
      expect(n.kids).toBeNull(); expect(n.hyps).toHaveLength(1)
      expect(nodes(root).filter(x => x.mine)).toHaveLength(plays.length + 1)
    }
  })

  it("marks a branch lost exactly when no plan can win it after the player's own weighing", () => {
    const rng = seeded(11)
    for (const level of ['Medium', 'Hard'] as const) {
      const total = coinCount(level), w = LEVEL[level].weighs
      let lost = 0, fine = 0
      for (let t = 0; t < 120; t++) {
        // A random first weighing of the player's, safe or not.
        const per = 1 + Math.floor(rng() * Math.floor(total / 2))
        const order = Array.from({ length: total }, (_, c) => c).sort(() => rng() - 0.5)
        const place: (Side | null)[] = Array(total).fill(null)
        order.slice(0, per).forEach(c => (place[c] = 'L')); order.slice(per, 2 * per).forEach(c => (place[c] = 'R'))
        if (!canWeigh(place)) continue
        const hyps = startHyps(level), out = piPick(hyps, place, rng)
        const root = planTree(level, [{ place, out }])
        for (const o of OUTS) {
          if (o === out) continue
          const kid = root.kids![o]
          const winnable = solvable(kindsOf(kid.hyps, total), w - 1)
          expect(nodes(kid).some(x => x.lost)).toBe(!winnable)
          if (winnable) fine++; else lost++
        }
      }
      expect(lost).toBeGreaterThan(0); expect(fine).toBeGreaterThan(0)
    }
  })
})
