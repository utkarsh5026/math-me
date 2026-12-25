import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { begin, bestFrom, canStep, fight, FIRST_RIDERS, power, specOf, step, type Stretch } from './stampede'
import { laneNow, ROAD_BOSS, ROAD_GATES, ROAD_MONSTER, script, STAMPEDE_HOWTO, standing } from './stampedeHowto'

// The demos must never show a move the real game wouldn't take, and what each
// step says has to be what its road really does.

const picksOf = (k: number) => replay(STAMPEDE_HOWTO[k]).at(-1)!.demo.picks
/** Runs a road by the rules alone: what every monster and boss made of the crowd. */
function play(road: readonly Stretch[], picks: readonly number[]) {
  const happy: boolean[] = [], fights: ReturnType<typeof fight>[] = []
  let at = 0, spot = begin(), bus = FIRST_RIDERS
  for (const j of picks) {
    const t = step(road[at], spot, j)
    if (t.happy !== null) happy.push(t.happy)
    spot = t.spot
    if (spot.r === road[at].rows.length) { const f = fight(road[at].boss, power(spot), bus); fights.push(f); bus = f.bus; at++; spot = begin() }
  }
  return { happy, fights }
}

describe("Stampede's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(STAMPEDE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(STAMPEDE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of STAMPEDE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses roads shorter than the first real stretch, with bosses that can be beaten', () => {
    for (const s of [...ROAD_GATES, ...ROAD_MONSTER, ...ROAD_BOSS]) {
      expect(s.rows.length).toBeLessThan(specOf(1).rows)
      expect(s.best).toBe(bestFrom(s, begin()).best)
      expect(s.boss).toBeLessThanOrEqual(s.best)
    }
  })

  it('every tap is one gate the game takes, on the gate the hand points at, and each road is run to its end', () => {
    for (const st of STAMPEDE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) { expect(b.demo.picks).toBe(a.demo.picks); continue }
        const j = b.demo.picks.at(-1)!
        expect(b.demo.picks).toEqual([...a.demo.picks, j])
        expect(b.hand).toBe(`gate${j}`)
        expect(canStep(laneNow(st.road, a.demo.picks), j)).toBe(true)
      }
      expect(shots.at(-1)!.taps).toBe(st.road.reduce((n, s) => n + s.rows.length, 0))
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('shows what the words say: a cross monster then a happy one, and spare Pis then a bus that helps', () => {
    expect(play(ROAD_GATES, picksOf(0)).fights.map(f => f.won)).toEqual([true])
    expect(play(ROAD_MONSTER, picksOf(1)).happy).toEqual([false, true])
    const { fights } = play(ROAD_BOSS, picksOf(2))
    expect(fights.map(f => f.won)).toEqual([true, true])
    expect(fights[0].spare).toBeGreaterThan(0)
    expect(fights[1].helped).toBeGreaterThan(0)
  })

  it('refuses to write a demo the game would not allow', () => {
    expect(() => script(ROAD_GATES).tap(1, 0).tap(1, 2)).toThrow(/refuses: gate 2 after 0/) // two lanes away
    expect(() => script(ROAD_MONSTER).tap(1, 0).tap(1, 0).tap(1, 0)).toThrow(/refuses/) // the road has ended
    expect(() => script(ROAD_GATES).tap(1, 3 as 0)).toThrow(/the start/)
  })

  it('starts each stretch back in the middle lane', () => {
    expect(laneNow(ROAD_GATES, [])).toBe(1)
    expect(laneNow(ROAD_GATES, [2])).toBe(2)
    expect(laneNow(ROAD_MONSTER, [0])).toBe(1)
    expect(standing(ROAD_MONSTER, [0, 1])).toMatchObject({ at: 1, spot: { lane: 1, r: 1 } })
  })

  it('every still picture is a moment the demo reaches', () => {
    for (const st of STAMPEDE_HOWTO) {
      const { picks } = stillShot(st).demo
      expect(replay(st).some(s => String(s.demo.picks) === String(picks)), st.caption).toBe(true)
    }
  })
})
