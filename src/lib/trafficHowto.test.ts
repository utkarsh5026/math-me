import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { blockers, grid, par, room, won } from './traffic'
import { ONE, ONE_START, TRAFFIC_HOWTO, TRAFFIC_RUSH_HOWTO, trafficScript, TWO, TWO_START, type TrafficDemo } from './trafficHowto'

const SHEETS = [...TRAFFIC_HOWTO, ...TRAFFIC_RUSH_HOWTO]

// The demos must never show something the real game wouldn't: every drag is
// replayed and checked against Traffic's own rules.

const at = (cars: TrafficDemo['cars'], pos: TrafficDemo['pos']): TrafficDemo => ({ cars, pos, exited: false, moves: 0, par: par(cars, pos), pi: 'think' })

describe("Traffic's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    for (const sheet of [TRAFFIC_HOWTO, TRAFFIC_RUSH_HOWTO]) {
      expect(sheet.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
      expect(sheet.length).toBeLessThanOrEqual(STEP_RANGE[1])
    }
    for (const st of SHEETS) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses lots that say what the captions say', () => {
    // One car on your road, par 2; then a car blocking the car that blocks you, par 3.
    expect(par(ONE, ONE_START)).toBe(2)
    expect(blockers(ONE, ONE_START)).toEqual({ first: [1], second: [] })
    expect(par(TWO, TWO_START)).toBe(3)
    expect(blockers(TWO, TWO_START).first).toEqual([1])
    expect(blockers(TWO, TWO_START).second).toContain(2)
  })

  it('every change on the board is one legal drag, and the moves count is right', () => {
    for (const st of SHEETS) {
      const shots = replay(st)
      expect(st.start.par).toBe(st.start.cars === TWO ? 3 : 2)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        expect(z.cars).toBe(a.cars)
        expect(z.par).toBe(a.par)
        // The lot never shows two cars on one cell.
        expect([...grid(z.cars, z.pos)].filter(x => x >= 0)).toHaveLength(z.cars.reduce((t, c) => t + c.len, 0))
        const moved = z.pos.map((p, i) => (p !== a.pos[i] ? i : -1)).filter(i => i >= 0)
        if (moved.length) {
          // A car moves only when the hand drags it, inside the room it has, and that's one move.
          expect(moved).toHaveLength(1)
          const i = moved[0], [lo, hi] = room(a.cars, a.pos, i), by = z.pos[i] - a.pos[i]
          expect(tapped, st.caption).toBe(true)
          expect(shots[k].hand).toBe(`c${i}`)
          expect(by).toBeGreaterThanOrEqual(lo)
          expect(by).toBeLessThanOrEqual(hi)
          expect(z.moves).toBe(a.moves + 1)
          expect(a.exited).toBe(false)
        } else {
          expect(tapped).toBe(false)
          expect(z.moves).toBe(a.moves)
        }
        // Your car only drives out from the exit, and Pi only cheers once it has.
        if (z.exited && !a.exited) expect(won(z.pos)).toBe(true)
        // Pi only cheers once your car is out, and not on the lot that ends a run.
        expect(z.pi === 'party').toBe(z.exited && !z.rush?.over)
        // Rush hour's count only moves when a lot is scored: one more at par, or the run over past par.
        if (z.rush && (z.rush.cleared !== a.rush!.cleared || z.rush.over !== a.rush!.over)) {
          expect(z.exited).toBe(true)
          expect(a.rush!.over).toBe(false)
          if (z.moves <= z.par) expect(z.rush).toEqual({ cleared: a.rush!.cleared + 1, over: false })
          else expect(z.rush).toEqual({ cleared: a.rush!.cleared, over: true })
        }
      }
      // A lot that ends with your car out ends at par (the demo shows the best way), except the one that shows a run ending.
      const end = shots[shots.length - 1].demo
      if (end.exited && !end.rush?.over) expect(end.moves).toBe(end.par)
    }
  })

  it('shows a still frame that is a real moment of the demo', () => {
    for (const st of SHEETS) {
      const s = stillShot(st).demo
      const seen = replay(st).some(x => x.demo.pos.every((p, i) => p === s.pos[i]) && x.demo.moves === s.moves && x.demo.exited === s.exited)
      expect(seen, st.caption).toBe(true)
    }
  })

  it("Rush hour's sheet clears one lot at par, then ends the run on a lot out over par", () => {
    const ends = TRAFFIC_RUSH_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends.map(d => d.rush)).toEqual([{ cleared: 1, over: false }, { cleared: 1, over: true }])
    expect(ends[1].moves).toBe(ends[1].par + 1)
    // The second lot starts where the first left the count.
    expect(TRAFFIC_RUSH_HOWTO[1].start.rush).toEqual(ends[0].rush)
    // Only a lot that's out can be scored, and only once.
    expect(() => trafficScript({ ...at(ONE, ONE_START), rush: { cleared: 0, over: false } }).rushEnd()).toThrow()
    expect(() => trafficScript({ ...at(ONE, [0, 0, 1]), rush: { cleared: 0, over: false } }).slide(0, 4).out().rushEnd().rushEnd()).toThrow()
    expect(() => trafficScript(at(ONE, [0, 0, 1])).slide(0, 4).out().rushEnd()).toThrow()
  })

  it("won't write a demo that breaks the rules", () => {
    // Through another car, nowhere at all, or out before the road is clear.
    expect(() => trafficScript(at(ONE, ONE_START)).slide(0, 3)).toThrow()
    expect(() => trafficScript(at(ONE, ONE_START)).slide(1, 2)).toThrow()
    expect(() => trafficScript(at(ONE, ONE_START)).out()).toThrow()
    expect(() => trafficScript(at(ONE, [0, 0, 1])).slide(0, 4).out().slide(1, 2)).toThrow()
  })
})
