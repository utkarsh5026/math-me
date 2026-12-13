import { describe, expect, it } from 'vitest'
import { DOWN, nextLevel, targetMs, UP_FAST, UP_SLOW } from './adaptive'
import { generate, type Op } from './problems'
import { seeded } from './rng'

describe('staircase constants', () => {
  it('fast and right +0.35, slow and right +0.1, wrong −0.9', () => {
    expect([UP_FAST, UP_SLOW, DOWN]).toEqual([0.35, 0.1, 0.9])
  })
})

describe('targetMs (what counts as fast)', () => {
  it('starts at 2s for + − %, 2.6s for × ÷ x², and adds 650ms per level', () => {
    expect(targetMs('add', 1)).toBe(2000)
    expect(targetMs('sub', 1)).toBe(2000)
    expect(targetMs('pct', 1)).toBe(2000)
    expect(targetMs('mul', 1)).toBe(2600)
    expect(targetMs('div', 1)).toBe(2600)
    expect(targetMs('sq', 1)).toBe(2600)
    expect(targetMs('add', 10)).toBe(2000 + 650 * 9)
    expect(targetMs('mul', 4.5)).toBe(2600 + 650 * 3.5)
  })
})

describe('nextLevel', () => {
  it('moves by the exact step sizes', () => {
    expect(nextLevel(3, 'add', true, 1000)).toBeCloseTo(3.35, 10)
    expect(nextLevel(3, 'add', true, 9000)).toBeCloseTo(3.1, 10)
    expect(nextLevel(3, 'add', false, 1000)).toBeCloseTo(2.1, 10)
    expect(nextLevel(3, 'add', false, 99999)).toBeCloseTo(2.1, 10)
  })
  it('an answer exactly on the target time still counts as fast', () => {
    const t = targetMs('mul', 4)
    expect(nextLevel(4, 'mul', true, t)).toBeCloseTo(4.35, 10)
    expect(nextLevel(4, 'mul', true, t + 1)).toBeCloseTo(4.1, 10)
  })
  it('the target time is measured at the current level', () => {
    // 2000 + 650 × 4 = 4600ms at level 5 for addition
    expect(nextLevel(5, 'add', true, 4600)).toBeCloseTo(5.35, 10)
    expect(nextLevel(5, 'add', true, 4601)).toBeCloseTo(5.1, 10)
  })
  it('never leaves the 1–10 range', () => {
    expect(nextLevel(10, 'add', true, 1)).toBe(10)
    expect(nextLevel(9.9, 'add', true, 1)).toBe(10)
    expect(nextLevel(1, 'add', false, 1)).toBe(1)
    expect(nextLevel(1.5, 'add', false, 1)).toBe(1)
  })
  it('climbs when success is well above ~72% and falls when well below (all answers fast)', () => {
    // Break-even is DOWN / (UP_FAST + DOWN) = 0.9 / 1.25 = 72% success.
    const walk = (successRate: number, steps = 4000) => {
      const r = seeded(1)
      let l = 5
      for (let k = 0; k < steps; k++) l = nextLevel(l, 'add', r() < successRate, 0)
      return l
    }
    expect(walk(0.9)).toBeGreaterThan(8)
    expect(walk(0.5)).toBeLessThan(3)
  })
  it('every level the staircase can reach still generates valid problems', () => {
    const ops: Op[] = ['add', 'sub', 'mul', 'div', 'sq', 'pct']
    const r = seeded(2)
    for (const op of ops) {
      let l = 2
      for (let k = 0; k < 400; k++) {
        const p = generate(op, l, r)
        expect(Number.isInteger(p.answer) && p.answer >= 0, `${op} L${l} ${p.text}`).toBe(true)
        l = nextLevel(l, op, r() < 0.75, r() * 6000)
      }
    }
  })
})
