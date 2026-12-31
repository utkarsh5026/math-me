import { describe, expect, it } from 'vitest'
import { Fall, touch } from './dominoFall'

const run = (n: number, gap: number, gone: number[] = [], speed = 1.5) => {
  const hits: { i: number; by: number; at: number }[] = []
  let t = 0
  const f = new Fall(new Array(n - 1).fill(gap), 0.75, (i, by) => hits.push({ i, by, at: t }), new Set(gone))
  f.push(0, speed)
  while (t < 12 && !(f.still && t > 0.1)) { f.step(1 / 60); t += 1 / 60 }
  return { f, hits, t }
}

describe('the chain', () => {
  it('goes all the way to the bell, each knocked by the one before, at every spacing', () => {
    for (const gap of [0.7, 0.85, 1, 1.2, 1.35]) for (const n of [2, 7, 12, 20, 60]) {
      const { hits, t } = run(n, gap)
      expect(hits.map(h => [h.i, h.by]), `${n} ${gap}`).toEqual(Array.from({ length: n }, (_, i) => [i + 1, i]))
      expect(t).toBeLessThan(12)
    }
  })
  it('stops where one is taken out', () => {
    const { f, hits } = run(12, 1, [6])
    expect(hits.map(h => h.i)).toEqual([1, 2, 3, 4, 5])
    expect(f.lean.slice(7)).toEqual([0, 0, 0, 0, 0])
  })
  it('does nothing after too small a push', () => {
    const { f, hits } = run(5, 1, [], 0.3)
    expect(hits).toEqual([]); expect(f.lean).toEqual([0, 0, 0, 0, 0])
  })
  it('never lets one pass through the next', () => {
    const f = new Fall(new Array(19).fill(1), 0.75, () => {}); f.push()
    for (let k = 0; k < 400; k++) { f.step(1 / 60); for (let i = 0; i < 19; i++) expect(f.lean[i]).toBeLessThan(touch(1, f.lean[i + 1]) + 0.05) }
  })
})
