import { describe, expect, it } from 'vitest'
import { mostLean, surface, tipFor, type P } from './pourBody'

/** How much of a `w` by `h` jug lies under the line through two points, by counting small squares. */
function under(w: number, h: number, [p, q]: [P, P], a: number) {
  let n = 0
  const N = 200, nx = -Math.sin(a), ny = Math.cos(a), d = ((p.x + q.x) * nx + (p.y + q.y) * ny) / 2
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (((i + 0.5) / N - 0.5) * w * nx + ((j + 0.5) / N) * h * ny <= d) n++
  return n / (N * N)
}

describe('water in a jug', () => {
  it('lies level at its exact height in a jug that stands', () => {
    expect(surface(80, 120, 0.4, 0)).toEqual([{ x: -40, y: 48 }, { x: 40, y: 48 }])
    expect(surface(80, 120, 1, 0)).toEqual([{ x: -40, y: 120 }, { x: 40, y: 120 }])
  })
  it('is nowhere in an empty jug', () => { expect(surface(80, 120, 0, 0.3)).toBeNull() })
  it('keeps its volume however the jug leans', () => {
    for (const f of [0.1, 0.35, 0.5, 0.8]) for (const a of [-2.4, -1.2, -0.4, 0.2, 0.9, 1.5, 2]) {
      const s = surface(80, 130, f, a)!
      expect(under(80, 130, s, a), `${f} at ${a}`).toBeCloseTo(f, 1)
      // Both ends are on the glass, the left one first along the surface.
      for (const p of s) { expect(Math.abs(p.x)).toBeLessThanOrEqual(40 + 1e-6); expect(p.y).toBeGreaterThanOrEqual(-1e-6); expect(p.y).toBeLessThanOrEqual(130 + 1e-6) }
      expect((s[1].x - s[0].x) * Math.cos(a) + (s[1].y - s[0].y) * Math.sin(a)).toBeGreaterThan(0)
    }
  })
  it('has no surface when a jug on its side is brim full', () => { expect(surface(80, 120, 1.2, 0.5)).toBeNull() })
})

describe('how far a jug tips', () => {
  it('is not at all when it is full, and right over when it is empty', () => {
    expect(tipFor(80, 120, 1)).toBe(0); expect(tipFor(80, 120, 0)).toBe(Math.PI / 2)
    let last = 0
    for (let f = 1; f > 0; f -= 0.05) { const a = tipFor(80, 120, f); expect(a).toBeGreaterThanOrEqual(last); last = a }
  })
  it('is just enough to bring the water to its lip', () => {
    for (const f of [0.2, 0.5, 0.75, 0.95]) {
      // Tipping clockwise brings the right side of the water up to the right lip.
      const s = surface(80, 120, f, tipFor(80, 120, f))!
      expect(s[1].x).toBeCloseTo(40, 3); expect(s[1].y).toBeCloseTo(120, 1)
    }
  })
  it('gives its water room to slosh, but never over the rim or off the bottom', () => {
    expect(mostLean(80, 120, 0)).toBe(0); expect(mostLean(80, 120, 1)).toBe(0)
    const s = surface(80, 120, 0.7, mostLean(80, 120, 0.7))!
    expect(s[1].y).toBeCloseTo(120, 1); expect(s[0].y).toBeGreaterThan(0)
  })
})
