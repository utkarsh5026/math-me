import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { free, riding, run, solve, solved } from './gears'
import { GEARS_HOWTO } from './gearsHowto'

// The demos must never show a tap the real game wouldn't take: every one is
// replayed against Gears' own machine and solver.

const [TAP, LOOSE, ARROW] = GEARS_HOWTO

describe("Gears' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GEARS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GEARS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GEARS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('starts every step jammed, with a rider for every friend, and par from the solver', () => {
    for (const st of GEARS_HOWTO) {
      expect(run(st.board, []).jam).toBe(true)
      expect(st.who).toHaveLength(st.board.friends.length)
      expect(st.board.par).toBe(solve(st.board)![0].length)
    }
  })

  it('every tap takes one real gear out, or puts one back, in the hole the hand points at', () => {
    for (const st of GEARS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo.out, b = shots[k].demo.out
        const moved = [...a.filter(i => !b.includes(i)), ...b.filter(i => !a.includes(i))]
        expect(moved.length).toBe(shots[k].taps - shots[k - 1].taps)
        for (const i of moved) {
          expect(shots[k].hand).toBe(`h${i}`)
          expect(free(st.board)).toContain(i)
          if (b.includes(i)) expect(run(st.board, a).on[i]).toBe(true)
        }
      }
    }
  })

  it('cheers exactly when the machine runs, and finishes in par', () => {
    for (const st of GEARS_HOWTO) {
      const shots = replay(st)
      for (const s of shots) expect(s.demo.won, st.caption).toBe(solved(st.board, s.demo.out))
      expect(shots.at(-1)!.demo.won).toBe(true)
      expect(shots.at(-1)!.demo.out).toHaveLength(st.board.par)
    }
  })

  it("shows each step's point on the real machine", () => {
    expect(run(TAP.board, []).bad).toEqual([[0, 1, 2]])
    // One tap, and more gears than that come off.
    expect(LOOSE.board.par).toBe(1)
    expect(run(LOOSE.board, replay(LOOSE).at(-1)!.demo.out).on.filter(o => !o).length).toBeGreaterThanOrEqual(3)
    // The quick way out clears every jam but spins the friend backwards.
    const quick = run(ARROW.board, ARROW.frames.find(f => f.set?.out)!.set!.out!)
    expect(quick.jam).toBe(false)
    expect(quick.way[ARROW.board.friends[0].at]).not.toBe(0)
    expect(riding(quick, ARROW.board.friends[0])).toBe(false)
  })

  it('every still frame is a moment the demo reaches, and every loop ends with the hand gone', () => {
    for (const st of GEARS_HOWTO) {
      const shots = replay(st), still = stillShot(st)
      expect(shots.some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo)), st.caption).toBe(true)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
