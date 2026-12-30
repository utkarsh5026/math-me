import { describe, expect, it } from 'vitest'
import { berryCount, canTrade, generate, isWin, needOf, solve, swap, won } from './borders'
import { BORDERS_HOWTO, bordersScript } from './bordersHowto'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { seeded } from './rng'

// Every demo is replayed against the real rules: a sheet that shows an illegal trade would teach the wrong game.
describe("Borders' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(BORDERS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0]); expect(BORDERS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of BORDERS_HOWTO) expect(stepProblems(s), s.caption).toEqual([])
  })
  it('every change of map is one legal trade, made by tapping its two squares', () => {
    for (const step of BORDERS_HOWTO) {
      const shots = replay(step)
      shots.slice(1).forEach((b, k) => {
        const a = shots[k]
        expect(b.taps - a.taps).toBeLessThanOrEqual(1)
        if (b.demo.picked !== null && b.demo.picked !== a.demo.picked) { expect(b.taps).toBe(a.taps + 1); expect(b.hand).toBe(`c${b.demo.picked}`) }
        if (b.demo.map === a.demo.map) { expect(b.demo.trades).toBe(a.demo.trades); return }
        const from = a.demo.picked!, to = Number(b.hand!.slice(1))
        expect(b.taps).toBe(a.taps + 1); expect(canTrade(a.demo.map, from, to)).toBe(true)
        expect(b.demo.map).toEqual(swap(a.demo.map, from, to)); expect(b.demo.trades).toBe(a.demo.trades + 1); expect(b.demo.picked).toBeNull()
      })
      for (const x of shots) { expect(x.demo.won).toBe(isWin(step.votes, x.demo.map)); expect(x.demo.pi === 'party').toBe(x.demo.won) }
      expect(shots.at(-1)!.hand).toBeNull(); expect(shots.at(-1)!.demo.picked).toBeNull()
    }
  })
  it('step 1 turns one area over to the berries', () => {
    const [s] = BORDERS_HOWTO, shots = replay(s)
    expect(won(s.votes, s.start.map)).toHaveLength(0); expect(won(s.votes, shots.at(-1)!.demo.map)).toHaveLength(1)
  })
  it('step 2 wins with fewer berries, in exactly par', () => {
    const s = BORDERS_HOWTO[1], end = replay(s).at(-1)!.demo
    expect(berryCount(s.votes) * 2).toBeLessThan(9); expect(end.won).toBe(true); expect(end.trades).toBe(solve(s.votes, s.start.map)!.par); expect(end.trades).toBe(2)
  })
  it("step 3 really can't be done, for the reason it gives", () => {
    const s = BORDERS_HOWTO[2], end = replay(s).at(-1)!
    expect(solve(s.votes, s.start.map)).toBeNull(); expect(berryCount(s.votes)).toBe(needOf(3) ** 2 - 1); expect(end.demo.proved).toBe(true)
  })
  it('each still frame is a moment the replay reaches', () => {
    for (const s of BORDERS_HOWTO) { const { demo } = stillShot(s); expect(replay(s).some(x => JSON.stringify(x.demo) === JSON.stringify(demo)), s.caption).toBe(true) }
  })
  it("won't write a trade that breaks the rules", () => {
    const b = generate('Learn', seeded(1))
    expect(() => bordersScript(b.votes, [0, 0, 0, 1, 1, 1, 2, 2, 2]).trade(0, 1)).toThrow(); expect(() => bordersScript(b.votes, [0, 0, 0, 1, 1, 1, 2, 2, 2]).trade(1, 7)).toThrow()
  })
})
