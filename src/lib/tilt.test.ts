import { describe, expect, it } from 'vitest'
import { heldAs, lookFrom } from './tilt'

describe('tilt', () => {
  it('starts straight on, however the phone is held', () => {
    for (const [b, g] of [[0, 0], [45, 0], [60, -20], [89, 30], [95, -80]]) expect(lookFrom()(b, g)).toEqual({ x: 0, y: 0 })
  })

  it('leaning the right side back looks from the left, and lifting the top looks from above', () => {
    for (const b of [0, 30, 50]) {
      const side = lookFrom(); side(b, 0); expect(side(b, 20).x).toBeLessThan(-0.5)
      const other = lookFrom(); other(b, 0); expect(other(b, -20).x).toBeGreaterThan(0.5)
      const nod = lookFrom(); nod(b, 0); const up = nod(b + 10, 0); expect(up.y).toBeLessThan(-0.4); expect(Math.abs(up.x)).toBeLessThan(0.01)
    }
  })

  it('stays within -1 to 1 and never jumps as the phone goes past upright', () => {
    const look = lookFrom()
    let last = look(60, 5)
    for (let b = 60; b <= 120; b += 0.5) {
      const now = look(b, 5)
      expect(Math.abs(now.x)).toBeLessThanOrEqual(1); expect(Math.abs(now.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(now.y - last.y)).toBeLessThan(0.06); expect(Math.abs(now.x - last.x)).toBeLessThan(0.06)
      last = now
    }
    // Upright, the two plain angles can swing wildly while the phone hardly moves.
    expect(Math.abs(heldAs(89.5, 60).side - heldAs(89.5, -60).side)).toBeLessThan(0.02)
  })

  it('works on its side too: the same turn of the screen gives the same look', () => {
    // Turned a quarter to the left, the phone's right edge is the screen's top.
    const flat = heldAs(0, 0, 90); expect(flat.side).toBeCloseTo(0); expect(flat.nod).toBeCloseTo(0)
    expect(heldAs(0, -20, 90).nod).toBeCloseTo(heldAs(20, 0).nod); expect(heldAs(20, 0, 90).side).toBeCloseTo(heldAs(0, 20).side)
    const look = lookFrom(); look(30, 0); expect(look(0, 30, 90)).toEqual({ x: 0, y: 0 })
  })

  it('a new way of holding it slowly becomes straight on', () => {
    const look = lookFrom(); look(40, 0)
    const first = look(50, 0).y
    let y = first
    for (let k = 0; k < 600; k++) y = look(50, 0).y
    expect(first).toBeLessThan(-0.4); expect(Math.abs(y)).toBeLessThan(0.1)
  })
})
