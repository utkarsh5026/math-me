import { describe, expect, it } from 'vitest'
import { apply, bestPlay, bestRun, dailyRun, evaluate, linePoints, PERKS, type Hand, type Op, type PerkId } from './deckrun.score'
import { int, pick, seeded } from '../lib/rng'

/** Brute force, written separately from bestPlay: every ordered pick of numbers and operators. */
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
  for (let k = 2; k <= hand.nums.length; k++) {
    if (k - 1 > hand.ops.length) break
    for (const faces of perms(hand.nums, k)) for (const ops of perms(hand.ops, k - 1)) for (const vals of expand(faces)) {
      if (evaluate(vals, ops) !== hand.target) continue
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

const OPS: Op[] = ['+', '-', '*', '/']

describe('Deck Run scoring spike', () => {
  it('works steps out as whole numbers of 0 or more', () => {
    expect(apply(7, '-', 9)).toBeNull()
    expect(apply(7, '/', 2)).toBeNull()
    expect(apply(8, '/', 0)).toBeNull()
    expect(apply(8, '/', 2)).toBe(4)
    expect(evaluate([2, 3, 4], ['+', '*'])).toBe(20) // left to right, not 2 + 12
    expect(evaluate([2], [])).toBe(2)
    expect(evaluate([2, 3], [])).toBeNull()
  })

  it('agrees with brute force on random hands, with and without perks', () => {
    const rng = seeded(7)
    for (let t = 0; t < 250; t++) {
      const nums = [0, 0, 0, 0, 0].map(() => int(rng, 1, 10))
      const ops = [0, 0, 0].map(() => pick(rng, OPS))
      const target = int(rng, 5, 60)
      const perks = new Set(PERKS.filter(() => rng() < 0.3).map(p => p.id))
      const hand = { nums, ops, target }
      const b = bestPlay(hand, perks)
      const want = brute(hand, perks)
      expect(b?.points ?? -1).toBe(want.best)
      expect(b?.lines ?? 0).toBe(want.lines)
      if (b) expect(b.worst).toBe(want.worst)
      if (b) {
        expect(evaluate(b.nums, b.ops)).toBe(target)
        expect(linePoints(b.faces, b.ops, perks, 3)).toBe(b.points)
      }
    }
  })

  it('does not change the hand it is given', () => {
    const hand: Hand = { nums: [9, 2, 5, 2, 7], ops: ['*', '+', '-'], target: 21 }
    bestPlay(hand)
    expect(hand).toEqual({ nums: [9, 2, 5, 2, 7], ops: ['*', '+', '-'], target: 21 })
  })

  it('deals the same run to everyone on a day, and every hand can be played', () => {
    expect(dailyRun('2026-12-20')).toEqual(dailyRun('2026-12-20'))
    expect(dailyRun('2026-12-20')).not.toEqual(dailyRun('2026-12-21'))
    for (let d = 1; d <= 60; d++) {
      const run = dailyRun(`2027-01-${String(d).padStart(2, '0')}`)
      expect(run.hands).toHaveLength(5)
      for (const h of run.hands) {
        expect(h.target).toBeGreaterThanOrEqual(12)
        expect(h.target).toBeLessThanOrEqual(99)
        const b = bestPlay(h)!
        expect(b.lines).toBeGreaterThanOrEqual(3)
        expect(b.worst).toBeLessThan(b.points)
      }
    }
  })

  it('finds the best run over every perk path', () => {
    const run = dailyRun('2026-12-20')
    const best = bestRun(run)
    // Check against walking all 81 paths by hand.
    let top = 0
    const walk = (r: number, perks: PerkId[], total: number) => {
      total += bestPlay(run.hands[r], new Set(perks))!.points
      if (r === run.hands.length - 1) { top = Math.max(top, total); return }
      for (const p of run.offers[r]) walk(r + 1, perks.includes(p) ? perks : [...perks, p], total)
    }
    walk(0, [], 0)
    expect(best.total).toBe(top)
    expect(best.picks).toHaveLength(4)
    expect(best.rounds.reduce((a, b) => a + b, 0)).toBe(best.total)
  })
})
