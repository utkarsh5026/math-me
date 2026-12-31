import { describe, expect, it } from 'vitest'
import { hands, solve } from '../../lib/target'
import { DoughHand, stepsOf } from './doughHand'

const play = (nums: number[], expr: string) => {
  const h = new DoughHand(nums)
  for (const s of stepsOf(expr, nums)) {
    const a = h.lumps.find(l => l.id === s.first)!, b = h.lumps.find(l => l.id === s.second)!
    h.join(h.choices(a, b).find(c => c.op === s.op && c.first === a)!)
  }
  return h
}

describe('Make 24 by joining two at a time (lab)', () => {
  it('can reach 24 on every hand from 1 to 9 that the solver can, and undo gets back to the start', () => {
    for (const nums of hands(9)) {
      const s = solve(nums); if (!s) continue
      const h = play(nums, s)
      expect(h.hit, `${nums} ${s}`).toBe(true)
      while (h.past.length) h.undo()
      expect(h.lumps.map(l => l.expr).sort()).toEqual(nums.map(String).sort())
    }
  })
  it('never offers a division by nothing', () => {
    const h = play([5, 5, 2, 3], '5 − 5'), zero = h.last ?? h.lumps.find(l => l.value[0] === 0)!, two = h.lumps.find(l => l.expr === '2')!
    expect(h.choices(two, zero).map(c => c.label)).toEqual(['2 + 0', '2 × 0', '2 − 0', '0 − 2', '0 ÷ 2'])
  })
  it('only counts 24 when all four are in it', () => {
    expect(play([3, 8, 2, 1], '3 × 8').hit).toBe(false)
    expect(play([3, 8, 2, 1], '3 × 8 − (2 − 1)').hit).toBe(false)
  })
})
