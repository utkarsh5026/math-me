import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { isDark, par, press, reach, solve } from './glow'
import { GLOW_HOWTO } from './glowHowto'

// The demos must never show a move the real game wouldn't make: every change
// of the lights is replayed against Glow's own `press`, and the goal step
// against its exact solver.

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i])

describe("Glow's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GLOW_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GLOW_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GLOW_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every change of the lights is exactly one tap on the light the hand is on, as the real game presses it', () => {
    for (const st of GLOW_HOWTO) {
      const shots = replay(st)
      let taps = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.b === a.demo.b) { expect(b.demo.taps, st.caption).toBe(a.demo.taps); continue }
        expect(b.taps, st.caption).toBe(a.taps + 1)
        expect(b.hand).toBe(`l${b.demo.last}`)
        expect(press(a.demo.b, st.n, b.demo.last!), `${st.caption}: tap ${b.demo.last}`).toEqual(b.demo.b)
        expect(b.demo.taps).toBe(++taps)
      }
    }
  })

  it('the good-job faces show only when every light is really asleep', () => {
    for (const st of GLOW_HOWTO) for (const x of replay(st)) expect(x.demo.solved, st.caption).toBe(isDark(x.demo.b))
  })

  it('the first step shows a middle tap and a corner tap, with lights both waking and nodding off', () => {
    const shots = replay(GLOW_HOWTO[0]), n = GLOW_HOWTO[0].n
    const tapped = shots.filter((x, k) => k > 0 && x.demo.b !== shots[k - 1].demo.b).map(x => x.demo.last!)
    expect(reach(tapped[0], n)).toHaveLength(5) // the middle: itself and four neighbours
    expect(reach(tapped[1], n)).toHaveLength(3) // a corner: itself and two
    let woke = false, slept = false
    for (let k = 1; k < shots.length; k++) shots[k].demo.b.forEach((v, i) => { const was = shots[k - 1].demo.b[i]; if (v > was) woke = true; if (v < was) slept = true })
    expect(woke && slept).toBe(true)
  })

  it('the goal step is solved in exactly par, from the exact solver', () => {
    const goal = GLOW_HOWTO[1]
    expect(goal.showPar).toBe(true)
    expect(isDark(goal.start.b)).toBe(false)
    const end = replay(goal).at(-1)!.demo
    expect(isDark(end.b)).toBe(true)
    expect(end.taps).toBe(par(goal.start.b, goal.n))
    expect(solve(goal.start.b, goal.n)).toHaveLength(end.taps)
  })

  it('every loop starts with no taps and ends with the hand gone', () => {
    for (const st of GLOW_HOWTO) {
      expect(st.start.taps).toBe(0)
      expect(st.start.last).toBeNull()
      expect(st.start.b).toHaveLength(st.n * st.n)
      expect(replay(st).at(-1)!.hand).toBeNull()
    }
  })

  it('each still frame shows a board the demo really reaches', () => {
    for (const st of GLOW_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => same(x.demo.b, s.b) && x.demo.solved === s.solved), st.caption).toBe(true)
    }
    expect(stillShot(GLOW_HOWTO[1]).demo.solved).toBe(true)
  })
})
