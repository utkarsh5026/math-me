import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { beside, room, RULES, run, solve, twist } from './achoo'
import { ACHOO_HOWTO, achooScript, BOARD, solved, type AchooDemo } from './achooHowto'

// The demos must never show a move the real game wouldn't make: every tap is
// replayed through Achoo's own rules, and the par shown is the solver's.

const blank: AchooDemo = { pos: BOARD.pos, sel: null, nudges: 0, beat: null }

describe("Achoo's How to play", () => {
  it('has a sensible number of steps, each following the house rules, on a tiny board', () => {
    expect(ACHOO_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(ACHOO_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of ACHOO_HOWTO) {
      expect(stepProblems(st), st.caption).toEqual([])
      expect(st.board.n).toBeLessThan(RULES.Learn.n)
      expect(st.par).toBe(solve(st.board, st.board.pos, 5)!.par)
    }
  })

  it('every change of board is one real tap, or the chain playing on', () => {
    for (const st of ACHOO_HOWTO) {
      const shots = replay(st), last = 2 * st.board.pos.length - 1
      for (let k = 1; k < shots.length; k++) {
        const { demo: a, taps } = shots[k - 1], { demo: b, hand } = shots[k]
        if (shots[k].taps === taps) {
          if (a.beat !== null && a.beat < last) expect(b).toEqual({ ...a, beat: a.beat + 1 })
          else expect(b).toEqual({ ...a, sel: hand === null ? null : a.sel })
          continue
        }
        expect(a.beat).toBeNull()
        if (hand === 'go') { expect(b).toEqual({ ...a, sel: null, beat: 0 }); continue }
        const cell = Number(hand!.slice(1)), on = a.pos.indexOf(cell)
        if (on >= 0) { expect(b).toEqual({ ...a, sel: on }); continue }
        const from = a.pos[a.sel!], dir = [0, 1, 2, 3].find(d => beside(st.board.n, from, d) === cell)!
        expect(room(st.board, a.pos, from, dir)).toBe(cell)
        expect(b).toEqual({ ...a, pos: a.pos.map((p, i) => (i === a.sel ? cell : p)), nudges: a.nudges + 1 })
      }
      const end = shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.sel).toBeNull()
      expect(end.demo.beat === null || end.demo.beat === last).toBe(true)
    }
  })

  it('step 2 gets the cake wet only because 1 moves 2', () => {
    const end = replay(ACHOO_HOWTO[1]).at(-1)!.demo, c = run(BOARD, end.pos)
    expect(c.wet).toEqual([1])
    expect(c.sneezes[0]).toMatchObject({ target: 1, at: 4, to: 5 })
    expect(solved(BOARD, end)).toBe(false)
    expect(twist(BOARD, BOARD.pos, 1).decides).toBe(true)
  })

  it('step 3 keeps it dry in exactly par, and only then counts as solved', () => {
    const shots = replay(ACHOO_HOWTO[2]), end = shots.at(-1)!.demo
    expect(end.nudges).toBe(ACHOO_HOWTO[2].par)
    expect(solved(BOARD, end)).toBe(true)
    for (const s of shots) if (s.demo.beat !== 3) expect(solved(BOARD, s.demo)).toBe(false)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of ACHOO_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo) && s.hand === still.hand), st.caption).toBe(true)
    }
  })

  it('the script refuses what the game would refuse', () => {
    expect(() => achooScript(BOARD, blank).nudge(0)).toThrow()
    expect(() => achooScript(BOARD, blank).pick(1).nudge(3)).toThrow()
    expect(() => achooScript(BOARD, { ...blank, sel: 0, beat: 3 }).nudge(0)).toThrow()
  })
})
