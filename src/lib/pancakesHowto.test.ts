import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { flip, isSorted, RULES, solve, starsFor } from './pancakes'
import { PANCAKES_HOWTO } from './pancakesHowto'

// The demos must never show a flip the real game wouldn't make: every change
// of the stack is replayed with Pancakes' own flip, and par with its exact solver.

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const sizes = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

describe("Pancakes' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(PANCAKES_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(PANCAKES_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of PANCAKES_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses stacks smaller than any real level, holding each size once', () => {
    for (const st of PANCAKES_HOWTO) {
      expect(st.start.stack.length).toBeLessThan(RULES.Learn.n)
      expect([...st.start.stack].sort((a, b) => a - b)).toEqual(sizes(st.start.stack.length))
      expect(st.start.flips).toBe(0)
    }
  })

  it('a pancake is only lifted by pressing it, and never the top one alone', () => {
    for (const st of PANCAKES_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.lift !== null && b.demo.lift !== a.demo.lift) {
          expect(b.taps, st.caption).toBe(a.taps + 1)
          expect(b.hand).toBe(`p${b.demo.lift}`)
          // Flipping only the top pancake changes nothing, so the game never lifts it.
          expect(b.demo.lift).toBeGreaterThanOrEqual(1)
          expect(b.demo.lift).toBeLessThan(b.demo.stack.length)
        }
      }
    }
  })

  it('every change of stack is exactly the game\'s flip at the pressed pancake, and is counted', () => {
    for (const st of PANCAKES_HOWTO) {
      const shots = replay(st)
      let flips = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (same(a.demo.stack, b.demo.stack)) continue
        // Letting go flips at the lifted pancake, the one the hand pressed.
        const at = a.demo.lift
        expect(at, st.caption).not.toBeNull()
        expect(a.hand).toBe(`p${at}`)
        expect(b.demo.stack).toEqual(flip(a.demo.stack, at!))
        expect(b.demo.lift).toBeNull()
        expect(b.demo.last).toBe(at)
        expect(b.demo.flips).toBe(++flips)
      }
      expect(replay(st).at(-1)!.demo.flips).toBe(flips)
    }
  })

  it('the first step flips a few pancakes and then the whole stack, and leaves it unsorted', () => {
    const [first] = PANCAKES_HOWTO, shots = replay(first)
    const lifts = shots.map(x => x.demo.lift).filter((x): x is number => x !== null)
    expect(new Set(lifts).size).toBeGreaterThan(1)
    expect(lifts).toContain(first.start.stack.length - 1)
    expect(lifts.some(x => x < first.start.stack.length - 1)).toBe(true)
    for (const x of shots) expect(isSorted(x.demo.stack)).toBe(false)
    expect(first.goal).toBe(false)
  })

  it('the goal step carries on from the first and is sorted in exactly par for 3 stars, served only when sorted', () => {
    const [first, goal] = PANCAKES_HOWTO
    expect(goal.goal).toBe(true)
    expect(goal.start.stack).toEqual(replay(first).at(-1)!.demo.stack)
    const par = solve(goal.start.stack).length
    const shots = replay(goal), end = shots.at(-1)!.demo
    expect(isSorted(end.stack)).toBe(true)
    expect(end.flips).toBe(par)
    expect(end.served).toBe(true)
    expect(end.pi).toBe('party')
    expect(starsFor(end.flips, par, false)).toBe(3)
    for (const x of shots) {
      if (x.demo.served) expect(isSorted(x.demo.stack)).toBe(true)
      if (x.demo.pi === 'party') expect(x.demo.served).toBe(true)
    }
    // Not sorted before the last flip: the demo doesn't stop early or go past par.
    for (const x of shots) if (x.demo.flips < par) expect(isSorted(x.demo.stack)).toBe(false)
  })

  it('each still frame is a moment its own demo reaches', () => {
    for (const st of PANCAKES_HOWTO) {
      const s = stillShot(st)
      const seen = replay(st).some(x => same(x.demo, s.demo) && (s.hand === null || x.hand === s.hand))
      expect(seen, st.caption).toBe(true)
    }
    expect(stillShot(PANCAKES_HOWTO[1]).demo.served).toBe(true)
  })

  it('every loop ends with the hand gone and nothing lifted', () => {
    for (const st of PANCAKES_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.lift).toBeNull()
    }
  })
})
