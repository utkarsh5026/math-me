import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { blockers, clearRoad, GOAL, grid, par, room, won } from './traffic'
import { BACK, BACK_START, BAY, BAY_START, ONE, ONE_START, TRAFFIC_HOWTO, TRAFFIC_PARK_HOWTO, TRAFFIC_RUSH_HOWTO, trafficScript, TWO, TWO_START, type TrafficDemo } from './trafficHowto'

const SHEETS = [...TRAFFIC_HOWTO, ...TRAFFIC_RUSH_HOWTO, ...TRAFFIC_PARK_HOWTO]

// The demos must never show something the real game wouldn't: every drag is
// replayed and checked against Traffic's own rules.

const at = (cars: TrafficDemo['cars'], pos: TrafficDemo['pos']): TrafficDemo => ({ cars, pos, exited: false, moves: 0, par: par(cars, pos), pi: 'think' })

describe("Traffic's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    for (const sheet of [TRAFFIC_HOWTO, TRAFFIC_RUSH_HOWTO, TRAFFIC_PARK_HOWTO]) {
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
      const bay = st.start.bay?.at
      expect(st.start.moves, 'every demo starts on an untouched lot').toBe(0)
      expect(st.start.par).toBe(bay === undefined ? (st.start.cars === TWO ? 3 : 2) : par(st.start.cars, st.start.pos, undefined, bay))
      let last = -1
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        expect(z.cars).toBe(a.cars)
        expect(z.par).toBe(a.par)
        // The lot never shows two cars on one cell.
        expect([...grid(z.cars, z.pos)].filter(x => x >= 0)).toHaveLength(z.cars.reduce((t, c) => t + c.len, 0))
        const moved = z.pos.map((p, i) => (p !== a.pos[i] ? i : -1)).filter(i => i >= 0)
        if (moved.length) {
          // A car moves when the hand drags it, inside the room it has, and that's one move. Your car moves by itself
          // too, but only all the way to the goal once the road is clear; over par in a run it waits for the hand.
          expect(moved).toHaveLength(1)
          const i = moved[0], [lo, hi] = room(a.cars, a.pos, i), by = z.pos[i] - a.pos[i], goal = bay ?? GOAL
          if (clearRoad(a.cars, a.pos, goal)) {
            expect(i).toBe(0)
            expect(won(z.pos, goal)).toBe(true)
            expect(tapped, st.caption).toBe(!!z.rush && z.moves > z.par)
          } else expect(tapped, st.caption).toBe(true)
          if (tapped) expect(shots[k].hand).toBe(`c${i}`)
          expect(by).toBeGreaterThanOrEqual(lo)
          expect(by).toBeLessThanOrEqual(hi)
          // The same car again straight after is still the same move.
          expect(z.moves).toBe(a.moves + (i === last ? 0 : 1))
          last = i
          expect(a.exited).toBe(false)
          expect(a.bay?.parked ?? false).toBe(false)
          // Out of the exit in the same breath as the drive.
          expect(z.exited).toBe(bay === undefined && won(z.pos))
        } else {
          expect(tapped).toBe(false)
          expect(z.moves).toBe(a.moves)
        }
        // Your car only drives out from the exit, and Pi only cheers once it has.
        if (z.exited && !a.exited) expect(won(z.pos)).toBe(true)
        // Your car only counts as parked once it has stopped in its bay. The bay never moves.
        expect(z.bay?.at).toBe(bay)
        if (z.bay?.parked && !a.bay!.parked) expect(won(z.pos, bay)).toBe(true)
        // Pi only cheers once your car is out or parked, and not on the lot that ends a run.
        expect(z.pi === 'party').toBe((z.exited && !z.rush?.over) || (z.bay?.parked ?? false))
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
      if ((end.exited && !end.rush?.over) || end.bay) expect(end.moves).toBe(end.par)
    }
  })

  it('shows a still frame that is a real moment of the demo', () => {
    for (const st of SHEETS) {
      const s = stillShot(st).demo
      const seen = replay(st).some(x => x.demo.pos.every((p, i) => p === s.pos[i]) && x.demo.moves === s.moves && x.demo.exited === s.exited && x.demo.bay?.parked === s.bay?.parked)
      expect(seen, st.caption).toBe(true)
    }
  })

  it("Rush hour's sheet clears one lot at par, then ends the run on a lot out over par", () => {
    const ends = TRAFFIC_RUSH_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends.map(d => d.rush)).toEqual([{ cleared: 1, over: false }, { cleared: 1, over: true }])
    expect(ends[1].moves).toBe(ends[1].par + 1)
    // Over par your car waits for the tap, and at par it doesn't.
    expect(() => trafficScript(TRAFFIC_RUSH_HOWTO[1].start).slide(0, 2).slide(2, 1).slide(1, 0).drive()).toThrow()
    expect(() => trafficScript(TRAFFIC_RUSH_HOWTO[0].start).slide(1, 0).drive(true)).toThrow()
    // The second lot starts where the first left the count.
    expect(TRAFFIC_RUSH_HOWTO[1].start.rush).toEqual(ends[0].rush)
    // Only a lot that's out can be scored, and only once.
    expect(() => trafficScript({ ...at(ONE, ONE_START), rush: { cleared: 0, over: false } }).rushEnd()).toThrow()
    expect(() => trafficScript({ ...at(ONE, [0, 0, 1]), rush: { cleared: 0, over: false } }).drive().rushEnd().rushEnd()).toThrow()
    expect(() => trafficScript(at(ONE, [0, 0, 1])).drive().rushEnd()).toThrow()
  })

  it("Park it's sheet clears the way and parks, then backs into a bay behind it", () => {
    expect(par(BAY, BAY_START, undefined, 3)).toBe(2)
    expect(blockers(BAY, BAY_START, 3)).toEqual({ first: [1], second: [] })
    expect(par(BACK, BACK_START, undefined, 1)).toBe(2)
    expect(blockers(BACK, BACK_START, 1).first).toEqual([1])
    for (const st of TRAFFIC_PARK_HOWTO) expect(replay(st).at(-1)!.demo.bay!.parked).toBe(true)
    // The second demo really goes backwards.
    expect(BACK_START[0]).toBeGreaterThan(1)
    // Your car only parks once it can see its bay, and then nothing moves.
    const start = TRAFFIC_PARK_HOWTO[1].start
    expect(() => trafficScript(start).drive()).toThrow()
    expect(() => trafficScript(start).slide(1, 0).drive().slide(1, 1)).toThrow()
    expect(() => trafficScript(start).slide(1, 0).drive().drive()).toThrow()
  })

  it("won't write a demo that breaks the rules", () => {
    // Through another car, nowhere at all, or out before the road is clear.
    expect(() => trafficScript(at(ONE, ONE_START)).slide(0, 3)).toThrow()
    expect(() => trafficScript(at(ONE, ONE_START)).slide(1, 2)).toThrow()
    expect(() => trafficScript(at(ONE, ONE_START)).drive()).toThrow()
    expect(() => trafficScript(at(ONE, [0, 0, 1])).drive().slide(1, 2)).toThrow()
  })
})
