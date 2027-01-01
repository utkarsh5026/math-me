import { describe, expect, it } from 'vitest'
import { BODY, centre, COCOON_S, CURL_S, flight, FLY_LAND, heading, hop, lasts, leave, RUN_S, unroll, upDelay } from './traceCrawl'

describe('traceCrawl', () => {
  it('puts tile centres where the board draws them', () => {
    expect(centre(0, 4)).toEqual({ x: 0.5, y: 0.5 })
    expect(centre(6, 4)).toEqual({ x: 2.5, y: 1.5 })
    expect(centre(24, 5)).toEqual({ x: 4.5, y: 4.5 })
  })

  it('keeps the body wider than a tile but not wider than a tile and its gap', () => {
    // A tile with its padding is 0.86 wide: the body must show round it, and
    // the gap between two tiles is 0.14, so 1.14 would cover a neighbour's edge.
    expect(BODY).toBeGreaterThan(0.86)
    expect(BODY).toBeLessThan(1.14)
  })

  it('faces the way the line last went', () => {
    expect(heading([centre(0, 4), centre(1, 4)])).toEqual({ x: 1, y: 0 })
    const d = heading([centre(0, 4), centre(5, 4)])
    expect(d.x).toBeCloseTo(Math.SQRT1_2)
    expect(d.y).toBeCloseTo(Math.SQRT1_2)
    // The finger still near the middle of the last tile: go by the step before.
    expect(heading([centre(0, 4), centre(4, 4), { x: 0.5, y: 1.62 }])).toEqual({ x: 0, y: 1 })
    // Towards the finger once it has moved off.
    expect(heading([centre(0, 4), { x: 0.5, y: 0.1 }])).toEqual({ x: 0, y: -1 })
    expect(heading([centre(0, 4), { x: 0.9, y: 0.5 }]).x).toBeCloseTo(1)
  })

  it('faces up when there is nothing to go by', () => {
    expect(heading([])).toEqual({ x: 0, y: -1 })
    expect(heading([centre(3, 4)])).toEqual({ x: 0, y: -1 })
    expect(heading([centre(3, 4), { x: 3.55, y: 0.5 }])).toEqual({ x: 0, y: -1 })
  })

  it('unrolls quickly, a little longer for a longer word', () => {
    const short = unroll([centre(0, 4), centre(1, 4)])
    const long = unroll([0, 1, 2, 3, 7, 11].map(i => centre(i, 4)))
    expect(short.dur).toBeLessThan(long.dur)
    expect(long.dur).toBeLessThanOrEqual(0.32)
    expect(unroll([0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4, 5, 6, 10, 9].map(i => centre(i, 4))).dur).toBe(0.32)
    expect(short.times).toEqual([0, 1])
  })

  it('times the head by distance, so it keeps pace with the shortening body', () => {
    // 0 → 1 is one tile, 1 → 6 a diagonal: going back, the head leaves 6 first.
    const { times } = unroll([0, 1, 6].map(i => centre(i, 4)))
    expect(times[0]).toBe(0)
    expect(times[1]).toBeCloseTo(Math.SQRT2 / (Math.SQRT2 + 1))
    expect(times[2]).toBe(1)
    for (let j = 1; j < times.length; j++) expect(times[j]).toBeGreaterThan(times[j - 1])
  })

  it('handles a path with no length', () => {
    expect(unroll([centre(2, 4)])).toEqual({ dur: 0.1, times: [0] })
    expect(unroll([])).toEqual({ dur: 0.1, times: [0] })
  })

  it('brings tiles back up from the head end first', () => {
    const pts = [0, 1, 2, 3].map(i => centre(i, 4))
    const delays = pts.map((_, k) => upDelay(pts, k))
    expect(delays[3]).toBe(0)
    expect(delays[0]).toBeCloseTo(unroll(pts).dur)
    for (let k = 1; k < 4; k++) expect(delays[k]).toBeLessThan(delays[k - 1])
    expect(upDelay(pts, 9)).toBe(0)
  })

  it('runs out of the board under its last column, later from higher up', () => {
    expect(leave(6, 4, false)).toEqual({ col: 2, start: CURL_S, out: CURL_S + 2.5 * RUN_S })
    expect(leave(14, 4, false).out).toBeCloseTo(CURL_S + 0.5 * RUN_S)
    expect(leave(2, 5, true)).toEqual({ col: 2, start: COCOON_S, out: COCOON_S + 4.5 * RUN_S })
  })

  it('never hops or flies higher than a hair over the board edge', () => {
    const from = { x: 100, y: 300 }, to = { x: 20, y: 360 }
    const h = hop(from, to)
    expect(h.x[0]).toBe(100); expect(h.x.at(-1)).toBe(20); expect(h.y.at(-1)).toBe(360)
    expect(Math.min(...h.y)).toBeGreaterThanOrEqual(from.y - 6)
    expect(h.times).toEqual([0, 0.3, 1])
    const f = flight(from, to)
    expect(Math.min(...f.y)).toBeGreaterThanOrEqual(from.y)
    expect(f.x[2]).toBe(20); expect(f.y[2]).toBe(360)
    expect(f.times[2]).toBe(FLY_LAND)
    expect(f.x).toHaveLength(f.times.length)
    // A garden somehow above the edge still never pulls it up over the board.
    expect(Math.min(...flight(from, { x: 20, y: 310 }).y)).toBeGreaterThanOrEqual(from.y)
  })

  it('lasts as long as the unroll or the run to the edge, and a little more', () => {
    const cells = [0, 1, 2]
    expect(lasts(cells, 4, 'back')).toBeCloseTo(unroll(cells.map(i => centre(i, 4))).dur + 0.08)
    expect(lasts(cells, 4, 'hop')).toBeCloseTo(leave(2, 4, false).out + 0.06)
    expect(lasts(cells, 4, 'fly')).toBeCloseTo(leave(2, 4, true).out + 0.06)
    expect(lasts([], 4, 'hop')).toBeCloseTo(leave(0, 4, false).out + 0.06)
  })
})
