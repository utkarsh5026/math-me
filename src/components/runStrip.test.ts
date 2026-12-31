import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { GROUND, HURDLE, RunStrip, TRIP } from './runStrip'
import type { Cue } from '../lib/drillSound'
import { CHASE, SprintStrip, spread } from './sprintStrip'

// The strips show what was scored and decide nothing. These run them with no
// canvas and look at where Pi and the ghost are.

const DT = 1 / 60
const go = (s: RunStrip, secs: number, dt = DT) => { for (let t = 0; t < secs - 1e-9; t += dt) s.update(dt) }
const make = (calm = false) => new RunStrip({ dark: false, calm }, seeded(1))
/** How long until Pi is back on the ground, and how high it got and how far it went. */
function flight(combo: number) {
  const s = make()
  s.leap(combo)
  const from = s.dist
  let top = 0, secs = 0
  do { s.update(DT); secs += DT; top = Math.max(top, s.z) } while (s.z > 0)
  return { top, secs, far: s.dist - from, standing: s.hurdles.every(h => !h.down) }
}

describe('the plain strip', () => {
  it('leaps higher and farther with every multiplier, and always clears the hurdle', () => {
    const f = [1, 3, 6, 10].map(flight)
    for (const x of f) { expect(x.standing).toBe(true); expect(x.top).toBeGreaterThan(HURDLE * 2); expect(x.top).toBeLessThan(GROUND - 40); expect(x.secs).toBeLessThan(0.65) }
    for (let i = 1; i < f.length; i++) { expect(f[i].top).toBeGreaterThan(f[i - 1].top); expect(f[i].far).toBeGreaterThan(f[i - 1].far) }
  })

  it('takes answers at any speed: every one leaps at once, and none knocks a hurdle over', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = seeded(seed), s = make()
      for (let run = 1; run <= 20; run++) {
        const was = s.z
        s.leap(run); s.update(DT)
        expect(s.z).toBeGreaterThan(was)
        for (let f = Math.floor(rnd() * 40); f > 0; f--) { s.update(DT); expect(s.z).toBeLessThan(52) }
      }
      go(s, 2)
      expect(s.hurdles.every(h => !h.down)).toBe(true)
      expect(s.z).toBe(0)
    }
  })

  it('runs faster in a combo, and a miss takes all of it away', () => {
    const s = make(), v: number[] = []
    for (let run = 1; run <= 10; run++) { s.leap(run); go(s, 3); if ([1, 3, 6, 10].includes(run)) v.push(s.v) }
    expect([...v].sort((a, b) => a - b)).toEqual(v)
    expect(new Set(v.map(Math.round)).size).toBe(4)
    s.stumble()
    expect(s.trip).toBe(TRIP)
    expect(s.hurdles.at(-1)!.down).toBe(true)
    go(s, TRIP * 0.8)
    expect(s.v).toBeLessThan(30)
    go(s, 3)
    expect(s.v).toBeCloseTo(v[0], 0)
  })

  it('always lands on its feet, whatever trick it was in', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = seeded(seed), s = make()
      for (let i = 0; i < 25; i++) {
        if (rnd() < 0.2) s.stumble(); else s.leap(1 + Math.floor(rnd() * 14))
        for (let f = Math.floor(rnd() * 80); f > 0; f--) {
          s.update(DT)
          // On the ground and not rolling, Pi is upright.
          if (s.z === 0 && s.trip === 0) expect(s.pi.spin).toBe(0)
          expect(Math.abs(s.pi.bend)).toBeLessThan(0.33)
          for (const v of s.pi.limbs) expect(Math.abs(v)).toBeLessThan(90)
        }
      }
      go(s, 3)
      expect([s.z, s.trip, s.pi.spin, s.pi.stance]).toEqual([0, 0, 0, 'run'])
    }
  })

  it('does a bigger trick at every multiplier: no turn, then one, then two', () => {
    const turns = (combo: number) => { const s = make(); let most = 0; s.leap(combo); do { s.update(DT); most = Math.max(most, s.pi.spin) } while (s.z > 0); return Math.round(most / (Math.PI * 2)) }
    expect([1, 3, 6, 10].map(turns)).toEqual([0, 0, 1, 2])
  })

  it('a stumble in the air brings Pi down, and is over before the next question', () => {
    const s = make()
    s.leap(4); go(s, 0.2); s.stumble(); go(s, 0.3)
    expect(s.z).toBe(0)
    // Drill shows the answer for 1.4 s and Sprint for 1.3.
    expect(TRIP).toBeLessThan(1.3)
    s.leap(1)
    expect(s.trip).toBe(0)
  })

  it('is the same leap on a slow phone', () => {
    const run = (dt: number) => { const s = make(); s.leap(3); go(s, 2, dt); return s.dist }
    expect(run(1 / 20)).toBeCloseTo(run(1 / 120), 6)
  })

  it('with reduced motion only slides, and rests in between', () => {
    const s = make(true)
    go(s, 1)
    expect(s.dist).toBe(0)
    s.leap(1); expect(s.resting).toBe(false)
    go(s, 1)
    const once = s.dist
    expect(once).toBeGreaterThan(0)
    expect([s.z, s.v, s.t, s.hurdles.length]).toEqual([0, 0, 0, 0])
    s.stumble(); go(s, 1)
    expect(s.dist).toBe(once)
  })
})

describe("Sprint's race", () => {
  const race = (calm = false) => { const told: Cue[] = []; return { told, s: new SprintStrip({ dark: false, calm, say: c => { if (c === 'passed' || c === 'overtaken') told.push(c) } }, seeded(1)) } }

  it('puts the ghost on the right side, farther for a bigger gap, and never off the strip', () => {
    let last = 0
    expect(spread(0)).toBe(0)
    for (let g = 1; g < 5000; g++) { const x = spread(g); expect(x).toBeGreaterThan(last); expect(spread(-g)).toBe(-x); last = x }
    expect(spread(1)).toBeGreaterThan(10)
    // Pi runs at 46% of a strip that is 328 wide on the narrowest phone it shows on.
    expect(last + 20).toBeLessThan(328 * 0.46)
  })

  it('ends up exactly where the points say, whatever happened on the way', () => {
    for (const calm of [false, true]) {
      const rnd = seeded(3), { s } = race(calm)
      for (let i = 0; i < 200; i++) {
        const gap = Math.round((rnd() - 0.5) * 400)
        s.ghost(gap); if (rnd() < 0.5) s.leap(1 + Math.floor(rnd() * 12)); else s.stumble()
        go(s, rnd() * 0.5)
      }
      go(s, 3)
      expect(s.lead).toBe(spread(s.gap!))
    }
  })

  it('tells each pass once, and never for a level start or a tie', () => {
    const { s, told } = race()
    for (const g of [0, 0, 3, 5]) s.ghost(g)
    expect(told).toEqual([])
    s.ghost(-2); s.ghost(-2); s.ghost(-9)
    expect(told).toEqual(['overtaken'])
    s.ghost(0); s.ghost(-1); s.ghost(0)
    expect(told).toEqual(['overtaken'])
    s.ghost(4); s.ghost(8)
    expect(told).toEqual(['overtaken', 'passed'])
  })

  it('makes a big moment of it only after a real chase', () => {
    const words = (secs: number) => { const { s } = race(); s.ghost(-5); go(s, secs); const bits = (s as unknown as { bits: { busy: boolean } }).bits; expect(bits.busy).toBe(false); s.ghost(5); return bits.busy }
    expect(words(CHASE + 0.5)).toBe(true)
    expect(words(CHASE / 2)).toBe(false)
    // Drawing level on the way past doesn't end the chase.
    const { s } = race(); s.ghost(-5); go(s, CHASE + 0.5); s.ghost(0); go(s, 0.3); s.ghost(5)
    expect((s as unknown as { bits: { busy: boolean } }).bits.busy).toBe(true)
  })

  it('without a best run there is nobody in the other lane', () => {
    const { s, told } = race()
    s.leap(1); go(s, 2)
    expect(s.gap).toBe(null)
    expect(told).toEqual([])
  })

  it('with reduced motion the strip comes to rest', () => {
    const { s } = race(true)
    // draw() would clear this; there is no canvas here.
    const painted = () => { (s as unknown as { dirty: boolean }).dirty = false }
    s.level(1); s.ghost(-5); s.leap(1); s.ghost(6); s.level(4); painted()
    expect(s.resting).toBe(false)
    go(s, 3); painted()
    expect(s.resting).toBe(true)
  })
})
