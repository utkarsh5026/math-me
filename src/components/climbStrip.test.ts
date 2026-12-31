import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { ClimbStrip, ledge, rockOf } from './climbStrip'

// Plays whole climbs with no canvas, and looks at where Pi is.

const DT = 1 / 60
const go = (s: ClimbStrip, secs: number) => { for (let t = 0; t < secs - 1e-9; t += DT) s.update(DT) }
const make = (calm = false) => new ClimbStrip({ dark: false, calm }, seeded(1))
const unpaint = (s: ClimbStrip) => { (s as unknown as { dirty: boolean }).dirty = false }

describe("Survival's climb", () => {
  it('goes up with every step, never too far for one jump', () => {
    for (let i = 0; i < 400; i++) {
      const a = ledge(i), b = ledge(i + 1)
      expect(b.x - a.x).toBeGreaterThan(45); expect(b.x - a.x).toBeLessThan(80)
      expect(b.z - a.z).toBeGreaterThan(12); expect(b.z - a.z).toBeLessThan(36)
    }
  })

  it('stands on the ledge the answers earned, however fast they came', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 40; seed++) {
      const rnd = seeded(seed), s = make(calm)
      let at = 0, run = 0
      for (let i = 0; i < 40; i++) {
        if (rnd() < 0.2) { run = 0; at = Math.max(0, at - 1); s.stumble() } else { at++; s.leap(++run) }
        expect(s.at).toBe(at)
        go(s, rnd() * 0.8)
        for (const v of [s.x, s.z, s.pi.spin, ...s.pi.limbs]) expect(Number.isFinite(v)).toBe(true)
      }
      go(s, 4)
      expect({ x: s.x, z: s.z }).toEqual(ledge(at))
      expect([s.trip, s.pi.spin, s.pi.stance]).toEqual([0, 0, 'stand'])
    }
  })

  it('jumps over the edge of the next ledge and not through it', () => {
    for (const combo of [1, 3, 6, 10]) for (let i = 0; i < 40; i++) {
      const s = make()
      s.at = i; Object.assign(s, ledge(i)); s.leap(combo)
      const to = ledge(i + 1)
      // Its middle passes the edge, 25 pixels before the spot it lands on.
      while (s.air > 0) { s.update(DT); if (s.x > to.x - 25) expect(s.z).toBeGreaterThanOrEqual(to.z - 1) }
      expect({ x: s.x, z: s.z }).toEqual(to)
    }
  })

  it('is standing again before the next question, and has a balloon for each heart', () => {
    const s = make()
    for (let i = 1; i <= 4; i++) { s.leap(i); go(s, 0.6) }
    for (const left of [2, 1]) { s.stumble(); s.heart(left); go(s, 1.4); expect([s.hearts, s.trip, s.air > 0, s.gone]).toEqual([left, 0, false, -1]) }
    expect(s.at).toBe(2)
  })

  it('ends under a parachute: down slowly, and never into the cliff', () => {
    for (const from of [1, 6, 30]) {
      const s = make()
      for (let i = 1; i <= from; i++) { s.leap(i); go(s, 0.6) }
      s.stumble(); s.heart(0)
      let last = s.z
      for (let t = 0; t < 1.4; t += DT) {
        s.update(DT)
        // The highest ledge whose rock is under Pi's feet.
        if (from > 5) for (let i = 0; i <= from; i++) if (s.x > ledge(i).x - 25) expect(s.z).toBeGreaterThan(ledge(i).z - 2)
        if (s.gone > 0.7) expect((last - s.z) / DT).toBeLessThan(40)
        last = s.z
      }
      expect(s.hearts).toBe(0)
    }
  })

  it('starts a level on the ledge its answer jumped to, once, and keeps the old rock below', () => {
    const s = make()
    s.level(1)
    for (let i = 1; i <= 12; i++) { s.leap(i); s.level(1 + Math.floor(i / 5)); go(s, 0.5) }
    expect(s.levels.map(l => [l.ledge, l.n])).toEqual([[0, 1], [5, 2], [10, 3]])
    expect([4, 5, 9, 10, 99].map(i => s.levelAt(i))).toEqual([1, 2, 2, 3, 3])
    expect(s.levels.every(l => l.up === 1)).toBe(true)
    expect(rockOf(1)).not.toBe(rockOf(2))
    expect(rockOf(0)).toBe(rockOf(1))
  })

  it('with reduced motion slides and comes to rest', () => {
    const s = make(true)
    s.leap(1); unpaint(s); expect(s.resting).toBe(false)
    go(s, 0.4); expect({ x: s.x, z: s.z }).toEqual(ledge(1))
    s.stumble(); s.heart(2); go(s, 3); unpaint(s)
    expect(s.resting).toBe(true)
    expect(s.t).toBe(0)
  })
})
