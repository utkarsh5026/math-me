import { describe, expect, it } from 'vitest'
import { box, cut, I, Lens, move, mul, painter, put, shapeOf, size, spun, turnX, turnY, turnZ, type Mat, type Solid, type V3 } from './solid3d'

const at = (m: Mat, [x, y, z]: V3) => [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i])
const near = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 4))

describe('places in the scene', () => {
  it('moves, turns and sizes, the nearest one to the solid first', () => {
    near(at(mul(move(1, 2, 3), size(2, 2, 2)), [1, 1, 1]), [3, 4, 5])
    near(at(turnY(Math.PI / 2), [0, 0, 1]), [1, 0, 0]); near(at(turnX(Math.PI / 2), [0, 1, 0]), [0, 0, 1]); near(at(turnZ(Math.PI / 2), [1, 0, 0]), [0, 1, 0])
    near(at(put(I, 1, 2, 3, 0, 0, 0, 2), [1, 0, 0]), [3, 2, 3])
  })
})

describe('the camera', () => {
  const lens = new Lens()
  it('has what it looks at in the middle, higher things higher and right to the right', () => {
    lens.look([0, 1, 0], 0, 0.4, 12, 0.52, 1.06)
    const p = lens.see([0, 1, 0])
    expect(p.x).toBeCloseTo(0.5, 4); expect(p.y).toBeCloseTo(0.5, 4)
    expect(lens.see([0, 2, 0]).y).toBeLessThan(0.5); expect(lens.see([1, 1, 0]).x).toBeGreaterThan(0.5)
  })
  it('a finger on the picture finds the place it covers, from any side', () => {
    for (const yaw of [-1.2, 0, 0.7]) for (const pitch of [0.1, 0.45, 0.9]) {
      lens.look([0, 0.8, -0.4], yaw, pitch, 12, 0.52, 1.06)
      for (const x of [0.2, 0.5, 0.8]) for (const y of [0.3, 0.6]) { const w = lens.under(x, y, [0, 0.9, 1.5]), p = lens.see(w); expect(p.x).toBeCloseTo(x, 3); expect(p.y).toBeCloseTo(y, 3) }
    }
  })
})

describe('solids', () => {
  const all: [string, Solid][] = [['box', box(2, 1, 1, 0.1)], ['spun', spun('test pot', [[0, 0], [1, 0], [1, 1], [0, 1]])], ['cut', cut('test tile', [[0, 0], [1, 0], [1, 1], [0, 1]], 0.4)], ...(['ball', 'lid', 'cone', 'can', 'star', 'smile'] as const).map(s => [s, s] as [string, Solid])]
  it.each(all)('%s is made of whole triangles, each corner with a direction of length 1', (_, s) => {
    const { v: d, i: tri } = shapeOf(s)!
    expect(tri.length).toBeGreaterThan(0); expect(tri.length % 3).toBe(0); expect(d.length % 6).toBe(0)
    expect(tri.every(k => k >= 0 && k < d.length / 6)).toBe(true)
    for (let i = 0; i < d.length; i += 6) { expect(d.slice(i, i + 6).every(Number.isFinite)).toBe(true); expect(Math.hypot(d[i + 3], d[i + 4], d[i + 5])).toBeCloseTo(1, 2) }
  })
  it('a box reaches as far from its middle as it was asked to', () => {
    const { v: d } = shapeOf(box(2, 1, 0.6, 0.1))!
    ;[2, 1, 0.6].forEach((w, a) => { const v = d.filter((_, i) => i % 6 === a); expect(Math.max(...v) - Math.min(...v)).toBeCloseTo(w * 2, 3) })
  })
})

it('there is no painter where nothing can be painted', () => expect(painter()).toBeNull())
