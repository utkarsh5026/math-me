import { describe, expect, it } from 'vitest'
import { alone, busyAt } from './antics'
import { seeded } from './rng'

const ACTS = [['yawn', 900], ['wave', 500]] as const

describe('a cast that keeps busy', () => {
  it('gives one person one thing to do, looking at somebody else', () => {
    const rng = seeded(3), seen = new Set<string>()
    for (let k = 0; k < 200; k++) {
      const [p, ...rest] = alone(2, [1, 2, 5], ACTS, rng, () => 9)
      expect(rest).toEqual([]); expect(p.at).toBe(2); expect([1, 5]).toContain(p.to); expect(p.wait).toBe(0); expect(p.ms).toBe(p.act === 'yawn' ? 900 : 500)
      seen.add(`${p.act}${p.to}`)
    }
    expect(seen.size).toBe(4)
  })
  it('looks where it is told when there is nobody else', () => { expect(alone(2, [2], ACTS, seeded(1), () => 9)[0].to).toBe(9) })
  it('knows who is busy: from when their part starts until it ends', () => {
    const parts = [{ at: 1, act: 'yawn', to: 1, wait: 500, ms: 1000, t0: 2 }, { at: 1, act: 'wave', to: 3, wait: 1500, ms: 500, t0: 2 }]
    expect([2, 2.4, 2.5, 3.4, 3.5, 3.9, 4].map(t => busyAt(parts, 1, t)?.act)).toEqual([undefined, undefined, 'yawn', 'yawn', 'wave', 'wave', undefined])
    expect(busyAt(parts, 3, 3)).toBeUndefined()
  })
})
