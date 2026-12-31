import { describe, expect, it } from 'vitest'
import { OPS, type Op } from '../lib/problems'
import { seeded } from '../lib/rng'
import { FINISH_MS, hour, PathStrip } from './pathStrip'

// Walks whole sets with no canvas, and looks at Pi and the stones.

const DT = 1 / 60
const N = 20, ops: Op[] = Array.from({ length: N }, (_, i) => OPS[i % 6].id)
const make = (calm = false, been: boolean[] = []) => new PathStrip({ ops, soFar: () => been }, { dark: false, calm }, seeded(1))
const go = (s: PathStrip, secs: number, each?: () => void) => { for (let t = 0; t < secs - 1e-9; t += DT) { s.update(DT); each?.() } }
const states = (s: PathStrip) => s.stones.map(q => q.state)
const walk = (s: PathStrip, how: boolean[], gap: (right: boolean) => number) => { let run = 0; for (const right of how) { if (right) s.leap(++run); else { run = 0; s.stumble() } go(s, gap(right)) } }

describe("Daily Mix's path", () => {
  it('takes one stone for each answer, right or wrong, however fast they come', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 40; seed++) {
      const rnd = seeded(seed), s = make(calm), how: boolean[] = []
      let run = 0
      for (let i = 0; i < N; i++) {
        const right = rnd() < 0.75
        how.push(right)
        if (right) s.leap(++run); else { run = 0; s.stumble() }
        expect(s.at).toBe(i + 1)
        expect(states(s)).toEqual(ops.map((_, k) => (k > i ? 'ahead' : how[k] ? 'right' : 'missed')))
        // The last answer is followed by the hop ashore, which has its own test.
        if (i < N - 1) go(s, rnd() * 0.8, () => {
          expect(s.z).toBeGreaterThanOrEqual(0); expect(s.z).toBeLessThan(45)
          expect(s.u).toBeGreaterThanOrEqual(0); expect(s.u).toBeLessThanOrEqual(s.at + 1e-6)
          for (const q of s.stones) expect(Math.abs(q.dip)).toBeLessThan(10)
        })
      }
      expect(s.flawless).toBe(how.every(Boolean))
      go(s, 4)
      expect([s.u, s.z, s.pi.spin]).toEqual([N + 1, 0, 0])
    }
  })

  it('has shown the whole finish before the results come, after a right answer or a miss', () => {
    const right = make(); walk(right, Array(N - 1).fill(true), () => 0.5); right.leap(N)
    go(right, FINISH_MS / 1000); expect(right.end).toBeGreaterThan(1.3)
    // After a miss Drill shows the answer for 1.4 s first.
    const miss = make(); walk(miss, Array(N - 1).fill(true), () => 0.5); miss.stumble()
    go(miss, 1.4 + FINISH_MS / 1000); expect(miss.end).toBeGreaterThan(1.3)
    const calm = make(true); walk(calm, Array(N).fill(true), () => 0.5)
    go(calm, FINISH_MS / 1000 - 0.5); expect(calm.end).toBeGreaterThan(1)
  })

  it('never ends early, and ignores anything after the last stone', () => {
    const s = make()
    walk(s, Array(N - 1).fill(true), () => 0.3); go(s, 5)
    expect([s.end, s.ashore]).toEqual([-1, false])
    s.leap(N); go(s, 3); s.leap(N + 1); s.stumble(); go(s, 1)
    expect(s.at).toBe(N); expect(s.flawless).toBe(true)
  })

  it('picks up where the answers are when it appears in the middle of a run', () => {
    const s = make(false, [true, false, true])
    expect([s.at, s.u]).toEqual([3, 3])
    expect(states(s).slice(0, 4)).toEqual(['right', 'missed', 'right', 'ahead'])
    s.leap(2); go(s, 1); expect(s.u).toBe(4)
  })

  it('is standing again before the next question after a miss', () => {
    const s = make(); s.leap(1); go(s, 0.6); s.stumble(); go(s, 1.4)
    expect([s.trip, s.u, s.z, s.pi.stance]).toEqual([0, 2, 0, 'stand'])
  })

  it('with reduced motion comes to rest, on the way and at the end', () => {
    const s = make(true), clean = () => { (s as unknown as { dirty: boolean }).dirty = false }
    s.leap(1); go(s, 3); clean(); expect(s.resting).toBe(true)
    walk(s, Array(N - 1).fill(true), () => 0.4); go(s, 4); clean()
    expect(s.resting).toBe(true); expect(s.t).toBe(0)
  })

  it('has a colour for every hour', () => {
    for (const dark of [false, true]) for (let k = -0.2; k <= 1.2; k += 0.05) for (const col of hour(k, dark)) expect(col).toMatch(/^#[0-9a-f]{6}$/)
  })
})
