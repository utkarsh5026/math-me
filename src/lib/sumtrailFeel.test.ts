import { describe, expect, it } from 'vitest'
import { fall, N } from './sumtrail'
import { fallPlan, fallTime, halves, jumpPx, knocks, landings, lineWidth, NEW_GAP, totalScale } from './sumtrailFeel'

const len = (pts: { x: number; y: number }[]) => pts.slice(1).reduce((a, p, k) => a + Math.hypot(p.x - pts[k].x, p.y - pts[k].y), 0)

describe('fallPlan', () => {
  it('leaves a board with nothing gone standing still', () => {
    expect(fallPlan(fall([])).every(d => d.rows === 0 && d.land === 0)).toBe(true)
  })

  it('drops each number by the rows that emptied under it, and new numbers from above the board', () => {
    // Column 0: rows 2 and 3 clear. Rows 0 and 1 fall two rows; two new numbers come in.
    const plan = fallPlan(fall([8, 12]))
    expect(plan[12].rows).toBe(2) // was row 1
    expect(plan[8].rows).toBe(2) // was row 0
    expect(plan[4].rows).toBe(2 + NEW_GAP)
    expect(plan[0].rows).toBe(2 + NEW_GAP)
    expect(plan[1].rows).toBe(0)
  })

  it('lets lower rows go first, and never lands a number before the one under it', () => {
    // Every way to empty up to three cells of a 4×4 board.
    for (let a = 0; a < N * N; a++) for (let b = a; b < N * N; b++) for (let c = b; c < N * N; c += 5) {
      const plan = fallPlan(fall([a, b, c]))
      for (let i = N; i < N * N; i++) {
        const up = plan[i - N], me = plan[i]
        if (up.rows > 0 && me.rows > 0) {
          expect(up.start).toBeGreaterThan(me.start)
          expect(up.land).toBeGreaterThanOrEqual(me.land)
        }
      }
    }
  })
})

describe('knocks and landings', () => {
  it('knocks a number that stays when one lands on it, at the moment it lands', () => {
    // Column 1: row 2 clears, so rows 0 and 1 fall onto row 3, which stays.
    const plan = fallPlan(fall([9]))
    const k = knocks(plan)
    expect(k[13]).toBe(plan[9].land)
    expect(k[9]).toBeNull()
    expect(k[0]).toBeNull()
  })

  it('lists every landing in time order, merging near-together ones', () => {
    const plan = fallPlan(fall([12, 13, 14, 15]))
    const all = landings(plan, 0, 99)
    expect(all.length).toBe(N * N)
    expect(all.every((l, i) => i === 0 || l.at >= all[i - 1].at)).toBe(true)
    // The bottom row of a board that drops a whole row lands together, as one tock.
    expect(landings(plan).length).toBeLessThan(all.length)
    expect(landings(plan, 0.03, 5).length).toBeLessThanOrEqual(5)
  })
})

describe('weight you can tell apart', () => {
  it('jumps the board harder for every number a trail has, and far harder for seven than for three', () => {
    for (let l = 3; l <= 7; l++) expect(jumpPx(l)).toBeGreaterThan(jumpPx(l - 1))
    expect(jumpPx(7)).toBeGreaterThanOrEqual(4 * jumpPx(3))
    expect(jumpPx(16)).toBeLessThanOrEqual(32)
  })

  it('thickens the line as it grows, up to a cap', () => {
    expect(lineWidth(7)).toBeGreaterThan(lineWidth(3))
    expect(lineWidth(16)).toBe(34)
  })

  it('swells the running total as it nears the target, and no further past it', () => {
    expect(totalScale(0, 20)).toBeCloseTo(0.7)
    expect(totalScale(10, 20)).toBeLessThan(totalScale(18, 20))
    expect(totalScale(20, 20)).toBeCloseTo(1.2)
    expect(totalScale(25, 20)).toBeCloseTo(1.2)
    expect(totalScale(5, 0)).toBeCloseTo(0.7)
  })

  it('takes no time to fall no distance, and longer for a longer fall', () => {
    expect(fallTime(0)).toBe(0)
    expect(fallTime(4)).toBeGreaterThan(fallTime(1))
    expect(fallTime(4)).toBeLessThan(4 * fallTime(1))
  })
})

describe('halves', () => {
  it('splits a line at half its length, each half running from its own end to the break', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]
    const [a, b] = halves(pts)
    expect(a[0]).toEqual(pts[0])
    expect(b[0]).toEqual(pts[3])
    expect(a[a.length - 1]).toEqual(b[b.length - 1])
    expect(len(a)).toBeCloseTo(150)
    expect(len(b)).toBeCloseTo(150)
  })

  it('splits a two-point line in the middle', () => {
    const [a, b] = halves([{ x: 0, y: 0 }, { x: 0, y: 200 }])
    expect(a).toEqual([{ x: 0, y: 0 }, { x: 0, y: 100 }])
    expect(b).toEqual([{ x: 0, y: 200 }, { x: 0, y: 100 }])
  })

  it('leaves a single point, or a line of no length, whole', () => {
    expect(halves([{ x: 5, y: 5 }])).toEqual([[{ x: 5, y: 5 }], [{ x: 5, y: 5 }]])
    const [a, b] = halves([{ x: 5, y: 5 }, { x: 5, y: 5 }])
    expect(a[a.length - 1]).toEqual({ x: 5, y: 5 })
    expect(b[b.length - 1]).toEqual({ x: 5, y: 5 })
  })
})
