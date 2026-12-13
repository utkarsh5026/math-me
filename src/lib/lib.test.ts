import { describe, expect, it } from 'vitest'
import { generate, OPS } from './problems'
import { seeded, hashSeed } from './rng'
import { evaluate, newPuzzle, solve, usesExactly } from './target'
import { TRICKS } from './tricks'
import { makePair } from './compare'
import { nextLevel } from './adaptive'

const calc = (text: string) => {
  const pct = /^(\d+)% of (\d+)$/.exec(text)
  if (pct) return (Number(pct[1]) * Number(pct[2])) / 100
  const sq = /^(\d+)²$/.exec(text)
  if (sq) return Number(sq[1]) ** 2
  const r = evaluate(text)
  if (!r.ok) throw new Error(text)
  return r.value[0] / r.value[1]
}

describe('problem generators', () => {
  it('every op and level gives a whole, non-negative answer that matches the text', () => {
    const rng = seeded(1)
    for (const { id } of OPS) for (let l = 1; l <= 10; l++) for (let k = 0; k < 200; k++) {
      const p = generate(id, l, rng)
      expect(Number.isInteger(p.answer)).toBe(true)
      expect(p.answer).toBeGreaterThanOrEqual(0)
      expect(calc(p.text)).toBe(p.answer)
    }
  })
  it('seeded generation is reproducible (daily challenge is the same for everyone)', () => {
    const a = generate('mul', 5, seeded(hashSeed('2026-12-13')))
    const b = generate('mul', 5, seeded(hashSeed('2026-12-13')))
    expect(a).toEqual(b)
  })
})

describe('tricks', () => {
  it('every trick generator is arithmetically correct', () => {
    const rng = seeded(7)
    for (const t of TRICKS) for (let k = 0; k < 300; k++) {
      const p = t.gen(rng)
      expect(Number.isInteger(p.answer), `${t.id} ${p.text}`).toBe(true)
      expect(calc(p.text), `${t.id} ${p.text}`).toBe(p.answer)
    }
  })
})

describe('target puzzle', () => {
  it('finds known solutions including fractional ones', () => {
    expect(solve([8, 3, 8, 3])).not.toBeNull()
    expect(solve([1, 1, 1, 1])).toBeNull()
  })
  it('solutions it prints evaluate to the target and use each number once', () => {
    const rng = seeded(3)
    for (let k = 0; k < 150; k++) {
      const { nums, solution } = newPuzzle(rng)
      const r = evaluate(solution)
      expect(r.ok, solution).toBe(true)
      if (r.ok) {
        expect(r.value, solution).toEqual([24, 1])
        expect(usesExactly(r.used, nums)).toBe(true)
      }
    }
  })
  it('evaluator rejects junk safely', () => {
    expect(evaluate('alert(1)').ok).toBe(false)
    expect(evaluate('(3+').ok).toBe(false)
    expect(evaluate('4/0').ok).toBe(false)
  })
})

describe('compare + adaptive', () => {
  it('pairs are never equal', () => {
    const rng = seeded(9)
    for (let k = 0; k < 300; k++) { const p = makePair(rng); expect(p.left.value).not.toBe(p.right.value) }
  })
  it('staircase goes up when fast, down when wrong, stays in range', () => {
    expect(nextLevel(3, 'add', true, 500)).toBeGreaterThan(3)
    expect(nextLevel(3, 'add', false, 500)).toBeLessThan(3)
    expect(nextLevel(10, 'add', true, 1)).toBe(10)
    expect(nextLevel(1, 'add', false, 1)).toBe(1)
  })
})
