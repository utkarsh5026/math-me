import { describe, expect, it } from 'vitest'
import { RULES } from './liars'
import { beside, scene, type Antic, type Part } from './liarsAntics'
import { seeded } from './rng'

const all = (n: number) => Array.from({ length: n }, (_, i) => i)
const many = (b: { rows: number; cols: number }, free: readonly number[], seed = 4) => { const rng = seeded(seed); return Array.from({ length: 1500 }, () => scene(b, free, rng)) }
const BOARDS = [...Object.values(RULES), { rows: 1, cols: 3 }]

describe('what the people of Liars do while you think', () => {
  it('only asks people who have time, never gives anyone two things at once, and always ends', () => {
    for (const b of BOARDS) for (const free of [all(b.rows * b.cols), all(b.rows * b.cols).filter(i => i % 3 !== 1), [0]]) for (const s of many(b, free)) {
      expect(s.length).toBeGreaterThan(0)
      for (const p of s) { expect(free).toContain(p.at); expect(free).toContain(p.to); expect(p.wait).toBeGreaterThanOrEqual(0); expect(p.ms).toBeGreaterThan(0) }
      for (const p of s) for (const q of s) if (p !== q && p.at === q.at) expect(p.wait + p.ms <= q.wait || q.wait + q.ms <= p.wait).toBe(true)
    }
  })
  it('has no scene when nobody has time', () => { expect(scene(RULES.Easy, [], seeded(1))).toEqual([]) })
  it('whispers only to the person right beside', () => {
    const b = RULES.Hard
    expect(beside(b, 5)).toEqual([6]); expect(beside(b, 7)).toEqual([6, 8]); expect(beside(b, 9)).toEqual([8])
    const w = many(b, all(20)).filter(s => s[0].act === 'whisper')
    expect(w.length).toBeGreaterThan(100)
    for (const [a, l] of w) { expect(beside(b, a.at)).toContain(a.to); expect(l).toMatchObject({ at: a.to, act: 'listen', to: a.at }) }
  })
  it('gets round to everything, and to everyone about equally', () => {
    const acts = new Set<Antic>(), n = Array(20).fill(0), parts: Part[] = many(RULES.Hard, all(20), 9).flat()
    for (const p of parts) { acts.add(p.act); n[p.at]++ }
    expect(acts.size).toBe(15)
    expect(Math.min(...n) * 2.5).toBeGreaterThan(Math.max(...n))
  })
  it('is dealt from the board’s shape, who has time and the dice, and nothing else', () => {
    // It takes no board, so there is nowhere to pass who lies or who is marked: the shape is copied here to prove nothing else is read.
    for (const { rows, cols } of BOARDS) {
      const seen: string[] = [], spy = new Proxy({ rows, cols }, { get: (o, k) => { seen.push(String(k)); return Reflect.get(o, k) } })
      expect(many(spy, all(rows * cols))).toEqual(many({ rows, cols }, all(rows * cols)))
      expect(new Set(seen)).toEqual(new Set(['rows', 'cols']))
    }
  })
})
