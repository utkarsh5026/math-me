import { describe, expect, it } from 'vitest'
import {
  apply, BEST_KEY, bestPlay, bestRun, dailyRun, dealRun, evaluate, GLYPH, layCard, lineState, lineText, linePoints, MIN_LINES,
  NUMS_IN_HAND, OFFERS, OP_POINTS, OPS, OPS_IN_HAND, percent, perkById, PERKS, REFUSAL_TEXT, ROUNDS, runKey, runStars, runXp,
  TARGET_RANGE, type Hand, type Op, type PerkId, type Placed,
} from './deckrun'
import { int, pick, seeded } from './rng'

/** Brute force, written apart from bestPlay: every ordered pick of number cards, operator cards and wild values. */
function brute(hand: Hand, perks: Set<PerkId>) {
  const seen = new Set<string>()
  let best = -1, worst = Infinity
  const perms = <T,>(xs: T[], k: number): T[][] => {
    if (k === 0) return [[]]
    const out: T[][] = []
    xs.forEach((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)], k - 1).forEach(p => out.push([x, ...p])))
    return out
  }
  const expand = (faces: number[]): number[][] => {
    if (faces.length === 0) return [[]]
    const rest = expand(faces.slice(1))
    const vs = perks.has('wild7') && faces[0] === 7 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [faces[0]]
    return vs.flatMap(v => rest.map(r => [v, ...r]))
  }
  // Work a line out by hand, without apply/evaluate.
  const work = (vals: number[], ops: Op[]) => {
    let acc = vals[0]
    for (let i = 0; i < ops.length; i++) {
      const b = vals[i + 1]
      if (ops[i] === '+') acc += b
      else if (ops[i] === '-') { if (acc < b) return null; acc -= b }
      else if (ops[i] === '*') acc *= b
      else { if (b === 0 || acc % b !== 0) return null; acc /= b }
    }
    return acc
  }
  for (let k = 2; k <= hand.nums.length && k - 1 <= hand.ops.length; k++) {
    for (const faces of perms(hand.nums, k)) for (const ops of perms(hand.ops, k - 1)) for (const vals of expand(faces)) {
      if (work(vals, ops) !== hand.target) continue
      const key = `${faces}|${vals}|${ops}`
      if (seen.has(key)) continue
      seen.add(key)
      const pts = linePoints(faces, ops, perks, hand.ops.length)
      best = Math.max(best, pts)
      worst = Math.min(worst, pts)
    }
  }
  return { best, worst, lines: seen.size }
}

const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))

describe('Deck Run: steps and points', () => {
  it('keeps every step whole and 0 or more, left to right', () => {
    expect(apply(9, '+', 4)).toBe(13)
    expect(apply(9, '-', 4)).toBe(5)
    expect(apply(4, '-', 4)).toBe(0)
    expect(apply(7, '-', 9)).toBeNull()
    expect(apply(6, '*', 7)).toBe(42)
    expect(apply(8, '/', 2)).toBe(4)
    expect(apply(7, '/', 2)).toBeNull()
    expect(apply(8, '/', 0)).toBeNull()
    expect(evaluate([2, 3, 4], ['+', '*'])).toBe(20) // not 2 + 12
    expect(evaluate([2], [])).toBe(2)
    expect(evaluate([], [])).toBeNull()
    expect(evaluate([2, 3], [])).toBeNull()
    expect(evaluate([2, 5, 1], ['-', '+'])).toBeNull() // 2 − 5 breaks before the + could fix it
  })

  it('scores each card, and each perk changes exactly its cards', () => {
    expect(OPS.map(o => OP_POINTS[o])).toEqual([5, 8, 8, 15])
    expect(OPS.map(o => GLYPH[o]).join('')).toBe('+−×÷')
    const faces = [2, 7, 9, 4], ops: Op[] = ['*', '/', '-']
    const base = 2 + 7 + 9 + 4 + 8 + 15 + 8
    const p = (...ids: PerkId[]) => linePoints(faces, ops, new Set(ids))
    expect(p()).toBe(base)
    expect(p('primes')).toBe(base + 2 + 7)
    expect(p('evens')).toBe(base + 4 + 4)
    expect(p('finish')).toBe(base + 4 * 2)
    expect(p('sharp')).toBe(base + 15 * 2)
    expect(p('times')).toBe(base + 8)
    expect(p('minus')).toBe(base + 8)
    expect(p('allin')).toBe(base + 25)
    expect(linePoints(faces, ['*', '/'], new Set<PerkId>(['allin']))).toBe(base - 8 + 0) // two of three operators: no bonus
    expect(p('wild7')).toBe(base) // a wild changes what you can play, not the points
    expect(linePoints([2, 2], ['+'], new Set<PerkId>(['primes', 'evens', 'finish']))).toBe((2 * 2 + 4) + (2 * 2 + 4) * 3 + 5)
    expect(PERKS).toHaveLength(8)
    expect(new Set(PERKS.map(x => x.id)).size).toBe(8)
    expect(perkById('wild7').name).toBe('Lucky seven')
  })

  it('writes a line left to right', () => {
    expect(lineText([4, 5, 7], ['*', '+'])).toBe('4 × 5 + 7')
    expect(lineText([9], [])).toBe('9')
  })
})

describe('Deck Run: best play', () => {
  it('agrees with brute force on random hands, with and without perks', () => {
    const rng = seeded(7)
    for (let t = 0; t < 250; t++) {
      const nums = Array.from({ length: NUMS_IN_HAND }, () => int(rng, 1, 10))
      const ops = Array.from({ length: OPS_IN_HAND }, () => pick(rng, OPS))
      const target = int(rng, 5, 60)
      const perks = new Set(PERKS.filter(() => rng() < 0.3).map(p => p.id))
      const hand = { nums, ops, target }
      const b = bestPlay(hand, perks)
      const want = brute(hand, perks)
      expect(b?.points ?? -1).toBe(want.best)
      expect(b?.lines ?? 0).toBe(want.lines)
      if (b) {
        expect(b.worst).toBe(want.worst)
        expect(evaluate(b.nums, b.ops)).toBe(target)
        expect(linePoints(b.faces, b.ops, perks, ops.length)).toBe(b.points)
        for (const f of b.faces) expect(nums).toContain(f)
      }
    }
  })

  it('plays wild 7s as other numbers only with Lucky seven', () => {
    const hand: Hand = { nums: [7, 1, 1, 1, 1], ops: ['+', '+', '+'], target: 13 }
    expect(bestPlay(hand)).toBeNull() // 7 + 1 + 1 + 1 is only 10
    const b = bestPlay(hand, new Set<PerkId>(['wild7']))!
    expect(evaluate(b.nums, b.ops)).toBe(13)
    expect(b.faces).toContain(7)
    expect(b.nums).toContain(10)
  })

  it('does not change the hand it is given', () => {
    const hand: Hand = { nums: [9, 2, 5, 2, 7], ops: ['*', '+', '-'], target: 21 }
    bestPlay(hand)
    expect(hand).toEqual({ nums: [9, 2, 5, 2, 7], ops: ['*', '+', '-'], target: 21 })
  })
})

describe('Deck Run: laying a line', () => {
  const hand: Hand = { nums: [6, 3, 7, 2, 4], ops: ['-', '/', '+'], target: 5 }
  const none = new Set<PerkId>()
  const lay = (line: Placed[] | ReturnType<typeof layCard>, kind: 'num' | 'op', i: number, v?: number, perks = none) => {
    if (!Array.isArray(line)) throw new Error(`refused: ${line}`)
    return layCard(hand, line, perks, { kind, i }, v)
  }

  it('takes number, operator, number… and refuses the rest with a reason', () => {
    expect(lay([], 'op', 0)).toBe('order')
    const one = lay([], 'num', 0) as Placed[]
    expect(lay(one, 'num', 1)).toBe('order')
    expect(lay(one, 'num', 0)).toBe('used')
    const two = lay(one, 'op', 0) as Placed[] // 6 −
    expect(lay(two, 'op', 1)).toBe('order')
    expect(lay(two, 'num', 2)).toBe('below') // 6 − 7
    const three = lay(two, 'num', 3) as Placed[] // 6 − 2 = 4
    const four = lay(three, 'op', 1) as Placed[] // 4 ÷
    expect(lay(four, 'num', 1)).toBe('split') // 4 ÷ 3
    expect(lay(four, 'op', 1)).toBe('used')
    expect(REFUSAL_TEXT.below).toMatch(/below 0/)
    expect(REFUSAL_TEXT.split).toMatch(/divide/)
  })

  it('tracks the running total, the points and when the line lands', () => {
    expect(lineState(hand, [], none)).toMatchObject({ totals: [], value: null, wantsNum: true, points: 0, exact: false })
    let line = lay([], 'num', 0) as Placed[]
    expect(lineState(hand, line, none)).toMatchObject({ totals: [6], value: 6, exact: false })
    line = lay(lay(line, 'op', 0), 'num', 4) as Placed[] // 6 − 4 = 2
    line = lay(lay(line, 'op', 2), 'num', 1) as Placed[] // 2 + 3 = 5
    const st = lineState(hand, line, none)
    expect(st.totals).toEqual([6, 2, 5])
    expect(st.exact).toBe(true)
    expect(st.points).toBe(6 + 4 + 3 + 8 + 5)
    expect(lineState(hand, line.slice(0, -1), none).exact).toBe(false) // ends on an operator
    expect(lineState({ ...hand, target: 6 }, [{ kind: 'num', i: 0, v: 6 }], none).exact).toBe(false) // one card is not a line
  })

  it('lets a wild 7 be any number from 1 to 10, and only a 7, and only with the perk', () => {
    const wild = new Set<PerkId>(['wild7'])
    expect(lay([], 'num', 2, 9)).toBe('wild')
    expect(lay([], 'num', 0, 9, wild)).toBe('wild') // a 6 is not wild
    expect(lay([], 'num', 2, 11, wild)).toBe('wild')
    const line = lay([], 'num', 2, 9, wild) as Placed[]
    expect(line).toEqual([{ kind: 'num', i: 2, v: 9 }])
    const st = lineState(hand, line, wild)
    expect(st.value).toBe(9)
    expect(st.faces).toEqual([7])
  })

  it('agrees with bestPlay: its best line can be laid card by card and lands', () => {
    for (const day of days(20)) {
      const run = dailyRun(day)
      for (const h of run.hands) {
        const b = bestPlay(h)!
        let line: Placed[] = []
        const left = h.nums.map((n, i) => ({ n, i })), opsLeft = h.ops.map((o, i) => ({ o, i }))
        b.nums.forEach((v, k) => {
          if (k > 0) {
            const j = opsLeft.findIndex(x => x.o === b.ops[k - 1])
            line = layCard(h, line, new Set(), { kind: 'op', i: opsLeft[j].i }) as Placed[]
            opsLeft.splice(j, 1)
          }
          const j = left.findIndex(x => x.n === b.faces[k])
          line = layCard(h, line, new Set(), { kind: 'num', i: left[j].i }, v) as Placed[]
          left.splice(j, 1)
        })
        const st = lineState(h, line, new Set())
        expect(st.exact).toBe(true)
        expect(st.points).toBe(b.points)
      }
    }
  })
})

describe('Deck Run: dealing', () => {
  it('deals the same run to everyone on a day, and a new one each day', () => {
    expect(dailyRun('2026-12-20')).toEqual(dailyRun('2026-12-20'))
    expect(dailyRun('2026-12-20')).not.toEqual(dailyRun('2026-12-21'))
    expect(dealRun(seeded(3))).toEqual(dealRun(seeded(3)))
    expect(dealRun().hands).toHaveLength(ROUNDS)
  })

  it('deals hands with a real choice, targets in range and fresh perk offers', () => {
    for (const day of days(120)) {
      const run = dailyRun(day)
      expect(run.hands).toHaveLength(ROUNDS)
      expect(run.offers).toHaveLength(ROUNDS - 1)
      for (const h of run.hands) {
        expect(h.nums).toHaveLength(NUMS_IN_HAND)
        expect(h.ops).toHaveLength(OPS_IN_HAND)
        for (const n of h.nums) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(10) }
        expect(h.target).toBeGreaterThanOrEqual(TARGET_RANGE[0])
        expect(h.target).toBeLessThanOrEqual(TARGET_RANGE[1])
        const b = bestPlay(h)!
        expect(b.lines).toBeGreaterThanOrEqual(MIN_LINES)
        expect(b.worst).toBeLessThan(b.points)
      }
      for (const o of run.offers) {
        expect(o).toHaveLength(OFFERS)
        expect(new Set(o).size).toBe(OFFERS)
      }
    }
  })
})

describe('Deck Run: best run and grading', () => {
  it('finds the best run over every perk path', () => {
    for (const day of ['2026-12-20', '2027-02-14', '2027-07-01']) {
      const run = dailyRun(day)
      const best = bestRun(run)
      let top = 0
      const walk = (r: number, perks: PerkId[], total: number) => {
        total += brute(run.hands[r], new Set(perks)).best
        if (r === run.hands.length - 1) { top = Math.max(top, total); return }
        for (const p of run.offers[r]) walk(r + 1, perks.includes(p) ? perks : [...perks, p], total)
      }
      walk(0, [], 0)
      expect(best.total).toBe(top)
      expect(best.picks).toHaveLength(ROUNDS - 1)
      best.picks.forEach((p, r) => expect(run.offers[r]).toContain(p))
      expect(best.rounds.reduce((a, b) => a + b, 0)).toBe(best.total)
    }
  })

  it('treats picking a perk twice like picking it once', () => {
    const run = dailyRun('2026-12-20')
    const same = { ...run, offers: run.offers.map(() => ['primes', 'primes', 'primes'] as PerkId[]) }
    const best = bestRun(same)
    const want = run.hands.reduce((t, h, r) => t + bestPlay(h, new Set<PerkId>(r ? ['primes'] : []))!.points, 0)
    expect(best.total).toBe(want)
  })

  it('grades a run as a share of par, with stars and XP', () => {
    expect(percent([])).toBe(0)
    expect(percent([{ points: 0, par: 0 }])).toBe(0)
    expect(percent([{ points: 30, par: 40 }, { points: 50, par: 50 }])).toBe(88) // 80 of 90, rounded down
    expect([100, 90, 89, 70, 69, 1, 0].map(runStars)).toEqual([3, 3, 2, 2, 1, 1, 0])
    const perfect = Array.from({ length: 5 }, () => ({ points: 40, par: 40 }))
    expect(runXp(perfect)).toBe(20 + 50 + 20)
    expect(runXp([{ points: 30, par: 40 }, { points: 0, par: 30 }])).toBe(20)
    expect(runXp([{ points: 0, par: 0 }])).toBe(20)
    expect(runKey('2026-12-20')).toBe('deckrun:2026-12-20')
    expect(BEST_KEY).toBe('deckrun:best')
  })
})
