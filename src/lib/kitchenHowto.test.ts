import { describe, expect, it } from 'vitest'
import { replay, stepProblems, STEP_RANGE, stillShot } from './howto'
import { busiest, load, send, served, solve, START } from './kitchen'
import { cookMs, KITCHEN_HOWTO, kitchenScript } from './kitchenHowto'
import { runsFor } from '../components/kitchenShow'

// Every demo is replayed against the real rules: a sheet that shows an illegal move would teach the wrong game.
describe("Kitchen's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(KITCHEN_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0]); expect(KITCHEN_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of KITCHEN_HOWTO) expect(stepProblems(s), s.caption).toEqual([])
  })
  it('every change is one tap the rules allow, and the clock has time to run', () => {
    for (const step of KITCHEN_HOWTO) {
      const { kitchen: k } = step, shots = replay(step)
      expect(step.start.state).toEqual(START)
      shots.slice(1).forEach((b, i) => {
        const a = shots[i], was = a.demo.state, is = b.demo.state
        if (is !== was) {
          expect(b.taps).toBe(a.taps + 1)
          expect(is).toEqual(send(k, was, Number(b.hand!.slice(1))))
          expect(step.frames[i].ms).toBeGreaterThan(runsFor(is.t - was.t) * 1000)
        }
        if (b.demo.no !== null && a.demo.no === null) { expect(b.hand).toBe(`d${b.demo.no}`); expect(send(k, is, b.demo.no)).toBeNull() }
        expect(b.demo.served).toBe(served(k, is)); if (b.demo.served) expect(b.demo.pi).toBe('party')
      })
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
  it('steps 1 to 3 serve dinner by 7:00, and step 3 in exactly par', () => {
    for (const s of KITCHEN_HOWTO.slice(0, 3)) { const { demo } = replay(s).at(-1)!; expect(demo.served, s.caption).toBe(true); expect(demo.state.t).toBeLessThanOrEqual(s.kitchen.time) }
    expect(replay(KITCHEN_HOWTO[2]).at(-1)!.demo.state.t).toBe(solve(KITCHEN_HOWTO[2].kitchen).end)
  })
  it("step 4 really can't be done, for the reason it gives", () => {
    const { kitchen: k, sub, ...s } = KITCHEN_HOWTO[3]
    expect(solve(k).end).toBeGreaterThan(k.time); expect(busiest(k)).toBe(0); expect(load(k, 0)).toBeGreaterThan(k.time); expect(sub).toContain('= 12'); expect(sub).toContain('in 10'); expect(replay({ sub, ...s }).at(-1)!.demo.proved).toBe(true)
  })
  it('each still frame is a moment the replay reaches', () => {
    for (const s of KITCHEN_HOWTO) { const { demo } = stillShot(s); expect(replay(s).some(x => JSON.stringify(x.demo) === JSON.stringify(demo)), s.caption).toBe(true) }
  })
  it("won't write a move that breaks the rules", () => {
    const k = KITCHEN_HOWTO[1].kitchen
    expect(() => kitchenScript(k).send(0).send(1)).toThrow(); expect(() => kitchenScript(k).busy(0)).toThrow(); expect(cookMs(5)).toBeGreaterThan(cookMs(0))
  })
})
