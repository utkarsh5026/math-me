import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { begin, canMove, finished, par, run, SPECS, starsFor, tap, type State } from './gateRunner'
import { BOARD_LANES, BOARD_TAP, BOARD_WALL, demo, GATE_HOWTO, script } from './gateRunnerHowto'

// The demos must never show a move the real game wouldn't take: every tap is
// replayed through the game's own rules, the wall only breaks when the crowd
// is big enough, and par and stars come from the exact solver.

const same = (a: State, b: State) => JSON.stringify(a) === JSON.stringify(b)

describe("Gate Runner's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GATE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GATE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GATE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses tracks smaller than the easiest real level', () => {
    for (const b of [BOARD_TAP, BOARD_LANES, BOARD_WALL]) expect(b.rows.length).toBeLessThan(SPECS.Easy.rows)
  })

  it('every change of the run is one tap the game takes, on the gate the hand points at', () => {
    let taps = 0
    for (const st of GATE_HOWTO) {
      const shots = replay(st)
      expect(same(shots[0].demo.s, begin(st.start.board))).toBe(true)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (same(a.demo.s, b.demo.s)) { expect(b.taps).toBe(a.taps); continue }
        taps++
        expect(b.taps).toBe(a.taps + 1)
        const m = /^g(\d+)-(\d+)$/.exec(b.hand ?? '')
        expect(m, `tap without a gate under the hand in "${st.caption}"`).not.toBeNull()
        const [r, j] = [Number(m![1]), Number(m![2])]
        expect(r).toBe(a.demo.s.r) // the gate is on the row the crowd faces
        expect(same(tap(a.demo.board, a.demo.s, j)!, b.demo.s)).toBe(true)
        expect(b.demo.pulse).toBe(a.demo.pulse + 1)
      }
    }
    expect(taps).toBe(6)
  })

  it('shows a locked gate: the hand points at a gate two lanes away and the next tap is elsewhere', () => {
    const st = GATE_HOWTO[1]
    const shots = replay(st)
    const k = shots.findIndex(s => s.hand === 'g1-0' && s.demo.s.r === 1)
    expect(k).toBeGreaterThan(0)
    const s = shots[k].demo.s
    expect(canMove(st.start.board, s.lane, 0)).toBe(false)
    expect(tap(st.start.board, s, 0)).toBeNull()
  })

  it('breaks the wall only on a finished run big enough for it, and shows par as 3 stars', () => {
    for (const st of GATE_HOWTO) for (const s of replay(st)) {
      if (s.demo.wall === 'broken') {
        expect(finished(s.demo.board, s.demo.s)).toBe(true)
        expect(s.demo.s.x).toBeGreaterThanOrEqual(s.demo.board.wall)
      }
      if (s.demo.pi === 'party') expect(s.demo.wall).toBe('broken')
    }
    const last = replay(GATE_HOWTO[2]).at(-1)!.demo
    expect(last.wall).toBe('broken')
    expect(last.s.x).toBe(par(BOARD_WALL))
    expect(starsFor(BOARD_WALL, last.s.x)).toBe(3)
    expect(run(BOARD_WALL, last.s.path)?.x).toBe(120)
  })

  it('refuses to write a demo the game would not allow', () => {
    expect(() => script(demo(BOARD_LANES)).tap(2).tap(0)).toThrow(/refuses/) // two lanes away
    expect(() => script(demo(BOARD_WALL)).tap(0).smash()).toThrow(/too small/) // the run isn't over, and 20 is short of 100
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of GATE_HOWTO) {
      const still = stillShot(st)
      const hit = replay(st).some(s => same(s.demo.s, still.demo.s) && s.demo.wall === still.demo.wall && s.demo.pulse === still.demo.pulse)
      expect(hit, st.caption).toBe(true)
    }
  })

  it('each loop starts at its start and ends with the hand gone', () => {
    for (const st of GATE_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
