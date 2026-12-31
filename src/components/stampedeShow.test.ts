import { describe, expect, it } from 'vitest'
import { LEAD_MS } from '../lib/howto'
import { seeded } from '../lib/rng'
import { begin, bestFrom, fight, FIRST_RIDERS, lanesFrom, PACES, power, type Fight } from '../lib/stampede'
import { STAMPEDE_HOWTO } from '../lib/stampedeHowto'
import { DRAWN, playTo, Show, type Tell } from './stampedeShow'

// The show animates hundreds of bodies, but the rules decide everything that
// counts. These tests run whole roads with no canvas and hold the crowd on
// screen, the boss and the bus against the rules at every step.

const make = () => { throw new Error('nothing is drawn here') }

describe('Stampede: the run', () => {
  for (const pace of PACES) it(`${pace}: crowd, boss and bus follow the rules all the way to the end`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rnd = seeded(seed * 31), told: string[] = []
      let bus = FIRST_RIDERS, plan: Fight | null = null
      const tell = (e: Tell) => {
        told.push(e.k)
        if (e.k === 'monster') { expect(s.shown).toBe(e.to); expect(s.spot.n).toBe(e.to) }
        if (e.k === 'boss') {
          expect(s.shown).toBe(s.spot.n)
          expect(s.crowd).toBe(Math.min(s.spot.n, DRAWN))
          expect(e.worth).toBe(power(s.spot))
          plan = fight(s.st.boss, e.worth, bus)
        }
        if (e.k === 'won') { expect(plan!.won).toBe(true); expect(s.bossLeft).toBe(0); expect(s.shown).toBe(plan!.spare); bus = plan!.bus; expect(s.bus).toBe(bus) }
        if (e.k === 'over' && e.worth > 0) { expect(plan!.won).toBe(false); expect(e.short).toBe(plan!.short); expect(s.bossLeft).toBe(e.short) }
      }
      const s: Show = new Show({ seed, pace, calm: seed % 4 === 0, make, tell })
      let row = -1
      while (s.phase !== 'over' && s.no < 12 && s.t < 600) {
        s.update(rnd() < 0.02 ? 0.25 : 1 / 30) // now and then a frame that took far too long
        const here = s.no * 10 + s.spot.r
        if (s.phase === 'run' && s.spot.r < s.st.rows.length && row !== here) {
          row = here
          const lanes = lanesFrom(s.spot.lane)
          s.steer(rnd() < (seed % 4) / 4 ? lanes[Math.floor(rnd() * lanes.length)] : bestFrom(s.st, s.spot).path[0])
        }
        if (rnd() < 0.02) s.nudge(rnd() < 0.5 ? -1 : 1)
      }
      expect(s.t).toBeLessThan(600)
      expect(told.filter(k => k === 'over').length).toBe(s.phase === 'over' ? 1 : 0)
      expect(told.filter(k => k === 'won').length).toBe(s.beaten)
    }
  })

  it('walking waits at a row for as long as it takes; running does not', () => {
    const walk = new Show({ seed: 2, pace: 'walk', make }), run = new Show({ seed: 2, pace: 'run', make })
    for (let i = 0; i < 300; i++) { walk.update(1 / 30); run.update(1 / 30) }
    expect(walk.waiting).toBe(true)
    expect(walk.path).toEqual([])
    expect(run.waiting).toBe(false)
    expect(run.path.length).toBeGreaterThan(0)
  })

  it('refuses a gate two lanes away', () => {
    const bumps: string[] = [], s = new Show({ seed: 2, pace: 'walk', make, tell: e => { if (e.k === 'bump') bumps.push(e.k) } })
    playTo(s, [0], 1)
    s.steer(2)
    expect(bumps).toHaveLength(1)
    expect(s.aim).toBe(0)
  })

  it('cheers a new best the moment it happens, once', () => {
    const best: number[] = [], s: Show = new Show({ seed: 6, pace: 'walk', best: 1, make, tell: e => { if (e.k === 'won' && e.record) best.push(e.no) } })
    while (s.beaten < 4) { if (s.waiting) s.steer(bestFrom(s.st, s.spot).path[0]); s.update(1 / 30) }
    expect(best).toEqual([2])
  })
})

describe("Stampede: the How to play's timing", () => {
  it('the crowd is standing at the row every time the hand taps, and the road is over before it loops', () => {
    for (const st of STAMPEDE_HOWTO) {
      const s = new Show({ seed: 3, pace: 'walk', road: st.road, make }), run = (ms: number) => { for (let t = 0; t < ms - 1; t += 1000 / 60) s.update(1 / 60) }
      run(LEAD_MS)
      for (const f of st.frames) {
        if (f.tap) { expect(s.waiting, `${st.caption}, at ${s.t.toFixed(1)} s`).toBe(true); s.steer(f.set!.picks!.at(-1)!) }
        run(f.ms)
      }
      expect(s.beaten, st.caption).toBe(st.road.length)
      expect(s.no, st.caption).toBe(st.road.length)
    }
  })

  it('starts from the ten who always set off', () => {
    expect(new Show({ seed: 1, pace: 'run', make }).spot).toEqual(begin())
  })
})
