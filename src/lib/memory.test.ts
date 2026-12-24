import { beforeEach, describe, expect, it } from 'vitest'
import { chunks, expected, isPlateau, makeDigits, offersChunks, spanKey, START, startLength, STUCK_RUNS, tilesRight } from './memory'
import { BADGES } from './game'
import { completeOther } from './play'
import { seeded } from './rng'
import { getData, importData, resetAll, setBest, unlockChunks, type Session } from './storage'

const run = (score: number, tag = 'forward', mode: Session['mode'] = 'memory'): Session =>
  ({ mode, at: '2026-12-23T12:00:00Z', day: '2026-12-23', durationMs: 1000, attempted: 1, correct: 1, score, tag })
const runs = (...spans: number[]) => spans.map(s => run(s))

describe('the digits', () => {
  it('have the length asked for and never repeat one twice running', () => {
    const rng = seeded(1), seen = new Set<string>()
    for (let n = 0; n <= 40; n++) for (let k = 0; k < 20; k++) {
      const s = makeDigits(n, rng)
      expect(s).toMatch(new RegExp(`^[0-9]{${n}}$`))
      expect(s).not.toMatch(/(.)\1/)
      for (const c of s) seen.add(c)
    }
    expect(seen.size).toBe(10)
  })
  it('use Math.random when no source is given', () => expect(makeDigits(6)).toMatch(/^\d{6}$/))
})

describe('tiles', () => {
  it('group 472916 as 472 and 916', () => expect(chunks('472916')).toEqual(['472', '916']))
  it('join back to the same digits, all full but the last', () => {
    for (let n = 0; n <= 20; n++) {
      const s = makeDigits(n, seeded(n)), c = chunks(s)
      expect(c.join('')).toBe(s)
      expect(c).toHaveLength(Math.ceil(n / 3))
      c.forEach((x, i) => expect(x).toHaveLength(i < c.length - 1 ? 3 : n - 3 * i))
    }
  })
  it('know which one slipped, short answers included', () => {
    expect(tilesRight('4729165', '4729165')).toEqual([true, true, true])
    expect(tilesRight('4729165', '4729615')).toEqual([true, false, true])
    expect(tilesRight('4729165', '4729')).toEqual([true, false, false])
  })
})

it('only backwards is typed in reverse', () => {
  expect(expected('4729', 'forward')).toBe('4729')
  expect(expected('4729', 'backward')).toBe('9274')
  expect(expected('4729', 'chunks')).toBe('4729')
})

it('Chunks starts one under the forwards best, never below 4; the others at 4', () => {
  expect([undefined, 4, 5, 6, 9].map(b => startLength('chunks', b))).toEqual([4, 4, 4, 5, 8])
  expect(startLength('forward', 9)).toBe(START)
  expect(startLength('backward', 9)).toBe(START)
})

describe('a plateau', () => {
  it('is three runs without a new best, so it takes at least four', () => {
    expect(STUCK_RUNS).toBe(3)
    expect(isPlateau([])).toBe(false)
    expect(isPlateau(runs(6, 5, 5))).toBe(false)
    expect(isPlateau(runs(6, 5, 5, 4))).toBe(true)
  })
  it('counts equalling the best as stuck, and a record as not', () => {
    expect(isPlateau(runs(6, 6, 6, 6))).toBe(true)
    for (const r of [[7, 5, 5], [5, 7, 5], [5, 5, 7]]) expect(isPlateau(runs(6, ...r))).toBe(false)
  })
  it('ignores runs of 0, the other ways to play and other games', () => {
    expect(isPlateau(runs(6, 0, 0, 0))).toBe(false)
    expect(isPlateau([...runs(6), run(4, 'backward'), run(4, 'chunks'), run(4, 'forward', 'compare')])).toBe(false)
    expect(isPlateau([...runs(6, 5), run(9, 'chunks'), ...runs(5), run(9, 'backward'), ...runs(5)])).toBe(true)
  })
  it('agrees with counting the runs since the last record', () => {
    const rng = seeded(7)
    for (let t = 0; t < 2000; t++) {
      const spans = Array.from({ length: Math.floor(rng() * 10) }, () => Math.floor(rng() * 8))
      let best = 0, since = 0
      for (const s of spans) { if (!s) continue; if (s > best) { best = s; since = 0 } else since++ }
      expect(isPlateau(runs(...spans)), spans.join()).toBe(since >= 3)
    }
  })
})

describe('unlocking Chunks', () => {
  beforeEach(resetAll)
  const finish = (score: number) => completeOther('memory', { correct: 1, attempted: 1, durationMs: 1000, score, xp: 0, tag: 'forward' })

  it('is offered at the plateau, once, and stays unlocked', () => {
    for (const s of [6, 5, 5]) { finish(s); expect(offersChunks(getData())).toBe(false) }
    finish(6)
    expect(offersChunks(getData())).toBe(true)
    unlockChunks()
    expect(getData().chunks).toBe(true)
    finish(5)
    expect(offersChunks(getData())).toBe(false)
  })
  it('a backup from before Chunks loads with it locked', () => {
    importData(JSON.stringify({ version: 1, sessions: [] }))
    expect(getData().chunks).toBe(false)
  })
  it('a Chunks best is its own: it never earns Elephant', () => {
    const elephant = BADGES.find(b => b.id === 'memory8')!
    setBest(spanKey('chunks'), 12)
    expect(elephant.check(getData(), undefined)).toBe(false)
    expect(getData().best[spanKey('forward')]).toBeUndefined()
    setBest(spanKey('forward'), 8)
    expect(elephant.check(getData(), undefined)).toBe(true)
  })
})
