import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { groupOf, solved } from './kaleidoscope'
import { KALEIDOSCOPE_HOWTO } from './kaleidoscopeHowto'

// The demos must never show a move the real game wouldn't allow: every tap is
// replayed against Kaleidoscope's own rules and solver.

const [MIRROR, COPIES, GOAL, CANT] = KALEIDOSCOPE_HOWTO

describe("Kaleidoscope's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(KALEIDOSCOPE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(KALEIDOSCOPE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of KALEIDOSCOPE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every piece laid is one tap on that piece in the tray, and Can\'t be done is only pressed on an impossible board', () => {
    for (const st of KALEIDOSCOPE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.placed.join() !== a.demo.placed.join()) {
          expect(b.demo.placed.slice(0, -1)).toEqual(a.demo.placed)
          const p = b.demo.placed.at(-1)!
          expect(st.board.tray).toContain(p)
          expect(a.demo.placed).not.toContain(p)
          expect(b.hand).toBe(`p${p}`)
          expect(b.taps).toBe(a.taps + 1)
        }
        if (b.demo.cant && !a.demo.cant) {
          expect(b.hand).toBe('cant')
          expect(b.taps).toBe(a.taps + 1)
          expect(st.board.par).toBeNull()
        }
        if (b.demo.won) expect(solved(st.board, b.demo.placed)).toBe(true)
      }
    }
  })

  it("shows each step's point on the real window", () => {
    const end = (st: typeof MIRROR) => replay(st).at(-1)!.demo
    // One mirror: the tile and one flipped copy.
    expect(groupOf(4, end(MIRROR).placed)).toEqual([0, 6])
    // Two mirrors at right angles: four panes, the half turn among them.
    expect(groupOf(4, end(COPIES).placed)).toEqual([0, 2, 4, 6])
    // The goal step matches in exactly par.
    expect(end(GOAL).placed).toHaveLength(GOAL.board.par!)
    expect(end(GOAL).won).toBe(true)
    // The last board can't be done, and its target has no flipped panes.
    expect(CANT.board.par).toBeNull()
    expect(CANT.board.target.every(e => e < 4)).toBe(true)
    expect(end(CANT).cant).toBe(true)
  })

  it('every still frame is a moment the demo reaches, and every loop ends with the hand gone', () => {
    for (const st of KALEIDOSCOPE_HOWTO) {
      const shots = replay(st)
      const still = stillShot(st)
      expect(shots.some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo)), st.caption).toBe(true)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
