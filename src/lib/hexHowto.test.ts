import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { demoCells, HEX_HOWTO, HOWTO_N } from './hexHowto'
import { chain, PI, race, winner, YOU } from './hex'

const n = HOWTO_N

describe('hex how to play', () => {
  it('has a few steps that follow the house rules', () => {
    expect(HEX_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(HEX_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of HEX_HOWTO) expect(stepProblems(s)).toEqual([])
  })

  it('only ever adds one hex at a time to an empty spot, taking turns with you first', () => {
    for (const s of HEX_HOWTO) {
      const shots = replay(s)
      for (const { demo } of shots) {
        expect(new Set([...demo.you, ...demo.pi]).size).toBe(demo.you.length + demo.pi.length)
        expect(demo.you.length - demo.pi.length).toBeGreaterThanOrEqual(0)
        expect(demo.you.length - demo.pi.length).toBeLessThanOrEqual(1)
      }
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        // Nobody's hexes are ever taken away: each list only grows at its end.
        expect(b.you.slice(0, a.you.length)).toEqual(a.you)
        expect(b.pi.slice(0, a.pi.length)).toEqual(a.pi)
        const added = b.you.length - a.you.length + b.pi.length - a.pi.length
        expect(added).toBeLessThanOrEqual(1)
        if (b.you.length > a.you.length) {
          // You claim a hex only with a tap, on the hex the hand points at, while nobody has won.
          expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
          expect(shots[k].hand).toBe(`h${b.you[b.you.length - 1]}`)
          expect(winner(n, demoCells(a))).toBe(0)
        }
        // Pi lights up a hex before taking it.
        if (b.pi.length > a.pi.length) expect(a.aiming).toBe(b.pi[b.pi.length - 1])
      }
    }
  })

  it('cheers only for a real chain, and every demo but the first ends in one', () => {
    for (const s of HEX_HOWTO) for (const { demo } of replay(s)) if (demo.won) expect(winner(n, demoCells(demo))).toBe(YOU)
    const [claim, link, block] = HEX_HOWTO.map(s => replay(s).at(-1)!.demo)
    expect(winner(n, demoCells(claim))).toBe(0)
    expect(link.won && block.won).toBe(true)
    expect(chain(n, demoCells(link), YOU)).toEqual([2, 4, 6])
  })

  it('shows a link with two ways in: Pi blocks one, you take the other', () => {
    const s = HEX_HOWTO[1]
    const before = demoCells(s.start)
    // Two empty hexes on the top row would finish the chain, so one Pi move can't stop it.
    const ways = [0, 1, 2].filter(i => before[i] === 0 && race(n, (() => { const c = before.slice(); c[i] = YOU; return c })(), YOU).need === 0)
    expect(ways).toEqual([1, 2])
    expect(replay(s).at(-1)!.demo.pi).toContain(1)
  })

  it('blocks Pi when Pi is one hex away, and that same hex wins', () => {
    const s = HEX_HOWTO[2]
    const before = demoCells(s.start), after = demoCells(replay(s).at(-1)!.demo)
    expect(race(n, before, PI).need).toBe(1)
    expect(race(n, after, PI).need).toBe(Infinity)
    expect(winner(n, after)).toBe(YOU)
  })

  it('has still frames that are moments of the demo', () => {
    for (const s of HEX_HOWTO) {
      const st = stillShot(s), shots = replay(s)
      expect(shots.some(x => x.demo.you.join() === st.demo.you.join() && x.demo.pi.join() === st.demo.pi.join() && x.demo.won === st.demo.won)).toBe(true)
    }
    expect(stillShot(HEX_HOWTO[1]).demo.won).toBe(true)
  })

  it('ends each loop with the hand hidden', () => {
    for (const s of HEX_HOWTO) expect(replay(s).at(-1)!.hand).toBeNull()
  })
})
