import { describe, expect, it } from 'vitest'
import { CHUNK, type Dir } from './memory'
import { BEAT, LEAD, ROLL, showEnds, SHOWN, spans, stops, upFor } from './memoryTime'

/**
 * The timers the page ran before the train, played out: the first digit after
 * 700 ms, then one a second. Forwards and backwards took each digit away after
 * 800 ms. In Chunks a digit stayed until the next tile began, or typing did.
 */
function before(n: number, dir: Dir) {
  const on = Array.from({ length: n }, (_, i) => 700 + i * 1000), end = 700 + n * 1000
  return { on, end, off: on.map((t, i) => (dir === 'chunks' ? on[(Math.floor(i / 3) + 1) * 3] ?? end : t + 800)) }
}
const DIRS: Dir[] = ['forward', 'backward', 'chunks']
const LENGTHS = Array.from({ length: 20 }, (_, i) => i + 1)

describe('the time each digit can be read', () => {
  it('is the same as before, to the millisecond, for every digit and every way to play', () => {
    for (const dir of DIRS) for (const n of LENGTHS) {
      const was = before(n, dir), now = spans(n, dir)
      expect(now).toHaveLength(n)
      now.forEach((s, i) => {
        expect(s.off - s.on, `${dir}, digit ${i + 1} of ${n}`).toBe(was.off[i] - was.on[i])
        expect(upFor(i, n, dir)).toBe(s.off - (stops(n, dir).find(x => x.first <= i && i <= x.last)!.on + (dir === 'chunks' ? (i % CHUNK) * BEAT : 0)))
      })
    }
  })
  it('is 800 ms out of every second, forwards and backwards', () => {
    expect([LEAD, SHOWN, ROLL, BEAT]).toEqual([700, 800, 200, 1000])
    expect(spans(4, 'forward')).toEqual([{ on: 700, off: 1500 }, { on: 1700, off: 2500 }, { on: 2700, off: 3500 }, { on: 3700, off: 4500 }])
  })
})

describe('the beat', () => {
  it('forwards and backwards did not move at all: every digit comes up, and typing starts, when it did', () => {
    for (const dir of ['forward', 'backward'] as const) for (const n of LENGTHS) {
      expect(spans(n, dir).map(s => s.on)).toEqual(before(n, dir).on)
      expect(showEnds(n, dir)).toBe(before(n, dir).end)
    }
  })
  it('in Chunks only the roll between two threes is added, 200 ms each', () => {
    for (const n of LENGTHS) {
      const was = before(n, 'chunks')
      spans(n, 'chunks').forEach((s, i) => expect(s.on - was.on[i]).toBe(Math.floor(i / CHUNK) * ROLL))
      expect(showEnds(n, 'chunks') - was.end).toBe(Math.floor((n - 1) / CHUNK) * ROLL)
    }
  })
})

describe('the train', () => {
  it('never has a digit up while it rolls, and never the digits of two stops at once', () => {
    for (const dir of DIRS) for (const n of LENGTHS) {
      const all = stops(n, dir), up = spans(n, dir)
      expect(all[0].on).toBe(LEAD)
      all.forEach((s, k) => {
        if (k) expect(s.on - all[k - 1].off).toBe(ROLL)
        for (let i = 0; i < n; i++) {
          const mine = i >= s.first && i <= s.last
          expect(up[i].on >= s.on && up[i].off <= s.off).toBe(mine)
        }
      })
      expect(all[all.length - 1].last).toBe(n - 1)
    }
  })
  it('has nothing to show for no digits', () => { expect(stops(0, 'forward')).toEqual([]); expect(showEnds(0, 'chunks')).toBe(LEAD) })
})
