import { describe, expect, it } from 'vitest'
import { seeded } from '../../lib/rng'
import { Bits } from './bits'
import { Cam, type Vec } from './camera'
import { Clock } from './clock'
import { disc } from './solids'

// The kit under the shows (docs/feel/kit.md): the clock, the camera and the bits.

const run = (c: Clock, s: number, dt = 1 / 60) => { let d = 0; for (let t = 0; t < s - 1e-9; t += dt) d += c.tick(dt); return d }

describe('the clock', () => {
  it('runs acts in order, and always lets each one finish', () => {
    const c = new Clock(), seen: string[] = []
    let last = 0
    c.at(0.2, () => seen.push('b')); c.at(0.1, () => seen.push('a')); c.act(0, 0.3, k => { last = k }, () => seen.push('start'))
    run(c, 0.25); expect(seen).toEqual(['start', 'a', 'b']); expect(c.busy).toBe(true)
    // One long frame is no reason to skip the end.
    c.tick(5); expect(last).toBe(1); expect(c.busy).toBe(false)
  })
  it('hurries when a move is waiting', () => {
    const c = new Clock(); c.act(0, 1); c.hurry = true
    run(c, 0.45); expect(c.busy).toBe(false)
  })
  it('stands still in a freeze and slows down in slow motion, but never with reduced motion', () => {
    const c = new Clock(); c.freeze(0.1); expect(run(c, 0.08)).toBe(0); expect(run(c, 0.5)).toBeGreaterThan(0.3)
    const s = new Clock(); s.slowdown(0.5, 10); expect(run(s, 1)).toBeCloseTo(0.5, 1)
    const q = new Clock(); q.calm = true; q.freeze(1); q.slowdown(0.1, 1); q.jolt(1); expect(q.shake).toBe(0); expect(run(q, 0.5)).toBeCloseTo(0.5, 1)
  })
  it('forgets everything when cleared, even from inside an act', () => {
    const c = new Clock(), seen: number[] = []
    c.at(0.1, () => { seen.push(1); c.clear() }); c.at(0.1, () => seen.push(2)); c.at(0.2, () => seen.push(3))
    run(c, 0.5); expect(seen).toEqual([1]); expect(c.busy).toBe(false)
  })
})

describe('the camera', () => {
  it('finds the square under a finger when the table is turned and zoomed, and knows what is nearer', () => {
    const cam = new Cam(5, 0.8, 2.4)
    cam.fit(358, 320, [[0, 0, 0], [5, 0, 0], [0, 5, 0], [5, 5, 0]])
    expect(cam.near(2, 4)).toBeGreaterThan(cam.near(2, 1))
    for (const yaw of [-0.2, 0.7, Math.PI]) for (const zoom of [0.7, 1]) {
      cam.yaw = yaw; cam.zoom = zoom
      for (let i = 0; i < 25; i++) { const p = cam.p((i % 5) + 0.5, Math.floor(i / 5) + 0.5); expect(cam.cellAt(p.x, p.y)).toBe(i) }
    }
    // Half a turn: what was in front is at the back, and its front face looks away.
    expect(cam.near(2, 4)).toBeLessThan(cam.near(2, 1)); expect(cam.sees([0, 2, 0], [0, 1, 0])).toBe(false); expect(cam.sees([0, 2, 0], [0, -1, 0])).toBe(true)
  })
  it('finds the square under a finger at every size and tilt', () => {
    for (const n of [3, 4, 5, 8]) for (const tilt of [0, 0.4, 0.86, 1.1]) for (const far of [1.6, 2.3, 5]) {
      const cam = new Cam(n, tilt, far)
      cam.fit(358, 320, [[0, 0, 0], [n, 0, 0], [0, n, 0], [n, n, 0]])
      for (let i = 0; i < n * n; i++) for (const [u, v] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.95]]) { const p = cam.p((i % n) + u, Math.floor(i / n) + v); expect(cam.cellAt(p.x, p.y)).toBe(i) }
      for (const [x, y] of [[-0.1, 1], [n + 0.1, 1], [1, -0.1], [1, n + 0.1]]) { const p = cam.p(x, y); expect(cam.cellAt(p.x, p.y)).toBe(-1) }
    }
  })
  it('fits what it is given, and draws near things bigger', () => {
    const cam = new Cam(4, 0.86, 2), pts: Vec[] = [[0, 0, 1], [4, 0, 1], [0, 4, 0], [4, 4, 0]]
    cam.fit(300, 200, pts)
    for (const v of pts) { const p = cam.p(...v); expect(p.x).toBeGreaterThan(-0.01); expect(p.x).toBeLessThan(300.01); expect(p.y).toBeGreaterThan(-0.01); expect(p.y).toBeLessThan(200.01) }
    expect(cam.p(2, 4).f).toBeGreaterThan(cam.p(2, 0).f)
  })
})

describe('the bits', () => {
  const count = (b: Bits) => (b as unknown as { bits: unknown[] }).bits.length
  it('never pile up, all go away again, and are left out with reduced motion', () => {
    const b = new Bits(seeded(1))
    for (let i = 0; i < 50; i++) b.spray('star', 40, 1, 1, 0, 2, ['#fff'], 0.1, 1)
    expect(count(b)).toBeGreaterThan(20); expect(count(b)).toBeLessThanOrEqual(120)
    for (let i = 0; i < 300; i++) b.update(1 / 30)
    expect(count(b)).toBe(0)
    b.calm = true; b.spray('star', 40, 1, 1, 0, 2, ['#fff'], 0.1, 1); expect(count(b)).toBe(0)
  })
})

describe('a thick round thing', () => {
  /** A canvas that only counts what is filled. */
  const paper = () => { const fills: string[] = [], c = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() { fills.push(c.fillStyle) }, fillStyle: '', strokeStyle: '', lineWidth: 1 }; return { c: c as unknown as CanvasRenderingContext2D, fills } }
  it('shows the face that looks at you, whichever way up it is', () => {
    const cam = new Cam(4, 1.3, 5); cam.fit(300, 300, [[0, 0, 0], [4, 4, 1]])
    // Turned over about its left and right ends, a few degrees at a time.
    const seen = (deg: number) => { const a = (deg * Math.PI) / 180, { c, fills } = paper(), up = disc(c, (u, w, h) => cam.px([u, w * Math.cos(a) + h * 0.2 * Math.sin(a), 1 - w * Math.sin(a) + h * 0.2 * Math.cos(a)]), [[0.1, 1], [0, 0], [0.1, -1]], ['a', 'b'], 'face'); expect(fills.slice(0, 2)).toEqual(['a', 'b']); expect(fills.includes('face')).toBe(up !== 0); return up }
    for (const deg of [0, 30, 60, 90, 120, 150]) expect(seen(deg), `${deg}`).toBe(1)
    for (const deg of [180, 210, 240, 270, 300, 330]) expect(seen(deg), `${deg}`).toBe(-1)
  })
})
