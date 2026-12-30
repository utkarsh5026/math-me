import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { hasTarget, into, movesFor, par, step, type Move } from './pour'
import { bails, drip, dry, newRun, NOSE, type Flood } from './pourFlood'
import { FLOOD_HOWTO, type FloodTarget } from './pourFloodHowto'
import { seeded } from './rng'

// The demos must never show a drip, a flood or a bail that the run's own rules wouldn't give.

const tapFor = (m: Move): FloodTarget => (m.k === 'fill' ? 'faucet' : m.k === 'empty' ? 'sink' : `jug${into(m)}` as FloodTarget)

describe("the Flood run's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(FLOOD_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0]); expect(FLOOD_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of FLOOD_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })
  it('every move is one real move, and the bucket and the cellar do what the rules say', () => {
    for (const st of FLOOD_HOWTO) {
      const board = [...st.caps, st.target] as [number, number, number], shots = replay(st)
      let f: Flood = { ...newRun(seeded(1)), now: { board, level: 'Learn', bucket: par(board)! }, water: st.start.water }
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.s !== a.demo.s) {
          const legal = movesFor(2).filter(m => m.i === a.demo.lifted && tapFor(m) === b.hand && String(step(st.caps, a.demo.s, m)) === String(b.demo.s))
          expect(legal, `${st.caption}: ${a.demo.s} to ${b.demo.s}`).toHaveLength(1)
          f = drip(f, hasTarget(b.demo.s, st.target))
          expect(b.demo).toMatchObject({ used: f.used, water: f.water, lifted: null, done: hasTarget(b.demo.s, st.target) })
        } else if (b.demo.water !== a.demo.water) { expect(b.demo.done).toBe(true); expect(bails(f)).toBe(true); expect(b.demo.water).toBe(a.demo.water - 1) }
        if (b.demo.lifted !== null && b.demo.lifted !== a.demo.lifted) expect(b.hand).toBe(`jug${b.demo.lifted}`)
      }
      expect(shots.at(-1)!.hand).toBeNull(); expect(f.water).toBeLessThan(NOSE)
    }
  })
  it('shows a clean board, a flood and a bail, one a step', () => {
    const ends = FLOOD_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends[0]).toMatchObject({ done: true, water: 0, used: 2 })
    expect(ends[1].water).toBe(FLOOD_HOWTO[1].start.water + 1); expect(ends[1].done).toBe(false)
    expect(ends[2].water).toBe(FLOOD_HOWTO[2].start.water - 1); expect(dry({ ...newRun(seeded(1)), used: 2, now: { board: [3, 5, 2], level: 'Learn', bucket: 2 } })).toBe(true)
  })
  it('every still picture is a moment of its own demo', () => {
    for (const st of FLOOD_HOWTO) { const { demo } = stillShot(st); expect(replay(st).some(x => String(x.demo.s) === String(demo.s) && x.demo.used === demo.used && x.demo.water === demo.water), st.caption).toBe(true) }
  })
})
