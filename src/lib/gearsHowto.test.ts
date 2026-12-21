import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { canPlace, run, solve, solved, type Gear } from './gears'
import { GEARS_HOWTO } from './gearsHowto'

// The demos must never show a placement the real game wouldn't allow: every
// gear is replayed against Gears' own rules, machine and solver.

const [MESH, FAST, GOAL, JAM] = GEARS_HOWTO
const same = (a: readonly Gear[], b: readonly Gear[]) => JSON.stringify(a) === JSON.stringify(b)

describe("Gears' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GEARS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GEARS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GEARS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses small empty boards with par from the exact solver', () => {
    for (const st of GEARS_HOWTO) {
      expect(st.board.n).toBeLessThanOrEqual(9)
      expect(st.board.fixed).toEqual([])
      expect(st.board.par).toBe(solve(st.board)?.length ?? null)
    }
  })

  it('every placement is one legal gear: pick its size in the tray, then tap its peg', () => {
    for (const st of GEARS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.pick !== a.demo.pick) {
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`t${b.demo.pick}`)
        }
        if (!same(b.demo.placed, a.demo.placed)) {
          // One more gear, of the size picked, on the peg the hand taps, where the real game allows it.
          expect(b.demo.placed.slice(0, -1)).toEqual(a.demo.placed)
          const gear = b.demo.placed[b.demo.placed.length - 1]
          expect(gear.r, st.caption).toBe(b.demo.pick)
          expect(b.hand).toBe(`p${gear.x}_${gear.y}`)
          expect(b.taps).toBe(a.taps + 1)
          expect(canPlace(st.board, a.demo.placed, gear), `${st.caption}: ${JSON.stringify(gear)}`).toBe(true)
        }
      }
    }
  })

  it('shows each step\'s point on the real machine', () => {
    const end = (st: typeof MESH) => replay(st).at(-1)!.demo
    // Touching gears turn opposite ways.
    const m1 = run(MESH.board, end(MESH).placed)
    expect(m1.way).toEqual([1, -1])
    // A Small gear on a Medium motor turns at ×2.
    expect(run(FAST.board, end(FAST).placed).output).toEqual({ way: -1, speed: { num: 2, den: 1 } })
    // The goal step finishes in exactly par, solved, and only then cheers.
    expect(end(GOAL).placed).toHaveLength(GOAL.board.par!)
    expect(solved(GOAL.board, end(GOAL).placed)).toBe(true)
    for (const s of replay(GOAL)) if (s.demo.won) expect(solved(GOAL.board, s.demo.placed)).toBe(true)
    // The last step closes an odd loop.
    const m4 = run(JAM.board, end(JAM).placed)
    expect(m4.jam).not.toBeNull()
    expect(m4.jam!.loop.length % 2).toBe(1)
  })

  it('every still frame is a moment the demo reaches, and every loop ends with the hand gone', () => {
    for (const st of GEARS_HOWTO) {
      const shots = replay(st)
      const still = stillShot(st)
      expect(shots.some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo)), st.caption).toBe(true)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
