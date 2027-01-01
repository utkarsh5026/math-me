import { describe, expect, it } from 'vitest'
import { generate, numbers, opening, nbrs } from './mines'
import { seeded } from './rng'
import { DIG_MAX, lastLid, partyAt, QUIET, ringOf, seenOf, sweetGap, zip } from './minesDig'

describe('what a picture of Mines may know', () => {
  it('never holds a bomb or a number that the player has not seen', () => {
    for (const level of ['Easy', 'Medium', 'Hard'] as const) for (let s = 0; s < 4; s++) {
      const b = generate(level, 'classic', seeded(s)), k = opening(b), nums = numbers(b), flags = b.mines.map((_, i) => k[i] === -1 && i % 5 === 0)
      const seen = seenOf({ ...b, nums, k, flags, phase: 'play' })
      // The same view with every bomb taken away, and every hidden number made wrong.
      const blind = seenOf({ ...b, mines: b.mines.map(() => false), nums: nums.map((n, i) => (k[i] === 0 ? n : 99)), k, flags, phase: 'play' })
      expect(blind).toEqual(seen)
      seen.cells.forEach((c, i) => { expect(c.n).toBe(k[i] === 0 ? nums[i] : null); expect(c.s).toBe(k[i] === 0 ? 'open' : flags[i] ? 'flag' : 'closed') })
    }
  })
  it('shows the bombs once the board is over', () => {
    const b = { w: 2, h: 2, mines: [true, false, true, false] }, nums = [0, 2, 0, 2], flags = [true, false, false, false]
    expect(seenOf({ ...b, nums, k: [-1, 0, -1, -1], flags, phase: 'lost' }).cells.map(c => c.s)).toEqual(['flag', 'open', 'mine', 'closed'])
    expect(seenOf({ ...b, nums, k: [1, 0, -1, 0], flags, phase: 'won' }).cells.map(c => c.s)).toEqual(['boom', 'open', 'candy', 'open'])
  })
  it('says when a number is done, and when tapping it opens something', () => {
    const b = { w: 3, h: 1, mines: [true, false, false] }, nums = [0, 1, 0]
    const at = (flags: boolean[], k: number[], phase: 'play' | 'won' = 'play') => seenOf({ ...b, nums, k, flags, phase }).cells[1]
    expect(at([false, false, false], [-1, 0, -1])).toMatchObject({ done: false, chord: false })
    expect(at([true, false, false], [-1, 0, -1])).toMatchObject({ done: true, chord: true })
    expect(at([true, false, false], [-1, 0, 0])).toMatchObject({ done: true, chord: false })
    expect(at([true, false, false], [-1, 0, -1], 'won').chord).toBe(false)
  })
})

describe('the zip', () => {
  it('opens every cell once, and is over in half a second', () => {
    for (let n = 1; n <= 40; n++) {
      const cells = Array.from({ length: n }, (_, i) => i), z = zip(7, 24, cells)
      expect(z.map(d => d.i).sort((a, b) => a - b)).toEqual(cells)
      for (const d of z) expect(d.at + d.dur).toBeLessThanOrEqual(DIG_MAX + 1e-9)
      z.forEach((d, i) => { if (i) expect(d.at).toBeGreaterThan(z[i - 1].at) })
    }
  })
  it('goes round a number like a clock, starting above it', () => {
    expect(zip(3, 4, [0, 1, 2, 3, 5, 6, 7, 8]).map(d => d.i)).toEqual([1, 2, 5, 8, 7, 6, 3, 0])
  })
  it('spreads outwards from the cell you tapped', () => {
    const far = zip(7, 24, Array.from({ length: 49 }, (_, i) => i)).map(d => Math.max(Math.abs((d.i % 7) - 3), Math.abs(Math.floor(d.i / 7) - 3)))
    expect(far).toEqual([...far].sort((a, b) => a - b))
  })
  it('does not care in which order the rules found the cells', () => {
    const around = nbrs(5, 5)[12]
    expect(zip(5, 12, [...around].reverse())).toEqual(zip(5, 12, around))
  })
})

it('rings higher and throws bigger crumbs the longer the streak, and not at all for a guess', () => {
  const rings = Array.from({ length: 14 }, (_, k) => ringOf(k + 1, false)!)
  rings.forEach((r, k) => { if (k) { expect(r.note).toBe(Math.min(9, k)); expect(r.size).toBeGreaterThanOrEqual(rings[k - 1].size) } })
  expect(rings[0]).toEqual({ note: 0, size: 0 }); expect(rings[13].size).toBe(1)
  expect(ringOf(0, false)).toEqual({ note: 0, size: 0 })
  expect(ringOf(6, true)).toBeNull()
})

describe('the end of a board', () => {
  it('waits for the last lid and half a beat of quiet, and never drags with many bombs', () => {
    const one = zip(5, 7, [7]), many = zip(7, 24, Array.from({ length: 20 }, (_, i) => i))
    expect(lastLid(one)).toBeCloseTo(0.42); expect(lastLid(many)).toBeLessThan(DIG_MAX); expect(lastLid([])).toBe(0)
    for (const calm of [false, true]) for (const bombs of [1, 4, 10, 14]) { const t = partyAt(many, bombs, calm); expect(t).toBeGreaterThan(lastLid(many) + QUIET); expect(t).toBeLessThan(2); expect(bombs * sweetGap(bombs, calm)).toBeLessThanOrEqual(0.9001) }
  })
})
