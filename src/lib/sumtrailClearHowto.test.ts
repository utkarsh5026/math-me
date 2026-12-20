import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { RANGE } from './sumtrail'
import { clearLift, clearSolver, clearState, clearStep, fullMask, listOf, valuesAt } from './sumtrailClear'
import {
  AFTER_FIRST, CLEAR_DEMO_BOARD, CLEAR_DEMO_PAR, CLEAR_DEMO_SHAPE, CLEAR_DEMO_TARGET, SUMTRAIL_CLEAR_HOWTO, type ClearDemo,
} from './sumtrailClearHowto'

// The demos must never show a move the real game wouldn't allow: every place
// the hand reaches goes through the game's drawing rule, every clear through
// its own lift, the card's words come from the exact solver, and par is
// checked against a hand count of the board.

const solver = clearSolver(CLEAR_DEMO_BOARD, CLEAR_DEMO_TARGET, CLEAR_DEMO_SHAPE)
const full = fullMask(CLEAR_DEMO_SHAPE)
const vals = (d: ClearDemo) => valuesAt(d.board, d.left, CLEAR_DEMO_SHAPE)

describe("Sum Trail's Clear the board How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(SUMTRAIL_CLEAR_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SUMTRAIL_CLEAR_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SUMTRAIL_CLEAR_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a real level: numbers the game deals, par from the solver', () => {
    for (const v of CLEAR_DEMO_BOARD) { expect(v).toBeGreaterThanOrEqual(RANGE[0]); expect(v).toBeLessThanOrEqual(RANGE[1]) }
    expect(solver.left(full)).toBe(CLEAR_DEMO_PAR)
    // By hand: 5 + 4 + 1 along the bottom pops the 5 above it and the two 4s beside it; 6, 3 and 1 fall into a line of 10.
    expect(valuesAt(CLEAR_DEMO_BOARD, AFTER_FIRST, CLEAR_DEMO_SHAPE)).toEqual([null, null, null, null, 6, null, null, 3, 1])
    expect(solver.left(AFTER_FIRST)).toBe(1)
    // Without twins it would take the board's total over 10, so twins are what make par.
    expect(CLEAR_DEMO_BOARD.reduce((a, b) => a + b, 0) / CLEAR_DEMO_TARGET).toBeGreaterThan(CLEAR_DEMO_PAR)
  })

  it('every place the hand reaches goes through the drawing rule, and every clear through the lift', () => {
    let lifts = 0, undos = 0
    for (const st of SUMTRAIL_CLEAR_HOWTO) {
      const shots = replay(st)
      const history: number[] = []
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (shots[k].taps !== shots[k - 1].taps) {
          const hand = shots[k].hand!
          if (hand === 'undo') {
            undos++
            expect(b.left).toBe(history.pop())
            expect(b.lines).toBe(a.lines - 1)
            continue
          }
          const p = Number(hand.slice(4))
          if (a.chain.length === 0) { expect(b.chain).toEqual([p]); expect(vals(a)[p]).not.toBeNull(); continue }
          const r = clearStep(vals(a), a.chain, p, a.target, CLEAR_DEMO_SHAPE.w)
          expect(r.kind === 'extend' || r.kind === 'undo').toBe(true)
          if (r.kind === 'extend' || r.kind === 'undo') expect(b.chain).toEqual(r.chain)
        }
        if (b.leaving && !a.leaving) {
          lifts++
          const mv = clearLift(a.board, a.left, a.chain, a.target, CLEAR_DEMO_SHAPE)!
          expect(mv).not.toBeNull()
          expect(b.leaving).toEqual({ line: a.chain, pop: listOf(mv.pop) })
          const settled = shots[k + 1].demo
          expect(settled.left).toBe(mv.after)
          expect(settled.lines).toBe(a.lines + 1)
          history.push(a.left)
        }
      }
    }
    expect(lifts).toBe(3)
    expect(undos).toBe(1)
  })

  it('shows par reached, and undoes a first line that strands the board', () => {
    const [first, second, stuck] = SUMTRAIL_CLEAR_HOWTO
    const end = (i: number) => replay([first, second, stuck][i]).at(-1)!.demo
    expect(clearState(end(0).lines, solver.left(end(0).left), CLEAR_DEMO_PAR)).toBe('par')
    expect(end(1).left).toBe(0)
    expect(end(1).lines).toBe(CLEAR_DEMO_PAR)
    // The third step: after two 5s, nothing left can be cleared, so the card says so; then undo brings the board back.
    const shots = replay(stuck)
    expect(shots.some(s => clearState(s.demo.lines, solver.left(s.demo.left), CLEAR_DEMO_PAR) === 'stuck')).toBe(true)
    expect(end(2).left).toBe(full)
  })

  it('still frames are moments the demo reaches', () => {
    for (const st of SUMTRAIL_CLEAR_HOWTO) {
      const still = stillShot(st).demo
      const reached = replay(st).some(s => s.demo.left === still.left && s.demo.lines === still.lines && JSON.stringify(s.demo.chain) === JSON.stringify(still.chain))
      expect(reached, st.caption).toBe(true)
    }
  })
})
