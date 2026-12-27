import { describe, expect, it } from 'vitest'
import { chain, PI, race, winner, YOU, type Cell } from './hex'
import { alone, bridges } from './hexThink'
import { shoved, shoves } from './hexRivals'
import { HEX_ROAD_HOWTO, ROAD_HOWTO_N as n, roadCells } from './hexRivalsHowto'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'

const last = (k: number) => replay(HEX_ROAD_HOWTO[k]).at(-1)!.demo
const diff = (a: readonly Cell[], b: readonly Cell[]) => a.flatMap((v, i) => (v === b[i] ? [] : [i]))

describe("hex's how to play", () => {
  it('has a few steps that follow the house rules', () => {
    expect(HEX_ROAD_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(HEX_ROAD_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of HEX_ROAD_HOWTO) expect(stepProblems(s)).toEqual([])
  })

  it('changes the pond by one legal move at a time: a friend on an empty hex, taking turns, or a real shove', () => {
    for (const s of HEX_ROAD_HOWTO) {
      const shots = replay(s)
      for (let k = 1; k < shots.length; k++) {
        const p = shots[k - 1], q = shots[k], a = roadCells(p.demo), b = roadCells(q.demo), changed = diff(a, b)
        if (!changed.length) continue
        // The last hex touched is one that changed, and nobody plays on after a win.
        expect(changed).toContain(q.demo.last)
        expect(winner(n, a)).toBe(0)
        if (changed.length === 1) {
          const [i] = changed, yours = b[i] === YOU
          expect(a[i]).toBe(0)
          // You are level when it's your turn, and one ahead when it's theirs.
          expect(p.demo.you.length - p.demo.pi.length).toBe(yours ? 0 : 1)
          if (yours) { expect(q.hand).toBe(`h${i}`); expect(q.taps).toBe(p.taps + 1) }
        } else {
          expect(p.demo.shove).toBe('aim')
          const real = shoves(n, a, YOU).find(x => q.hand === `h${x.from}` && diff(shoved(a, x), b).length === 0)
          expect(real).toBeDefined()
          expect(q.demo.shove).toBe('none')
        }
      }
    }
  })

  it('ends the first step holding hands', () => {
    const d = last(0), c = roadCells(d)
    expect(d.you.every(i => !alone(n, c, i))).toBe(true)
    expect(winner(n, c)).toBe(0)
  })

  it('shows a real bridge: they take one gap, you take the other and win', () => {
    const s = HEX_ROAD_HOWTO[1], [b] = bridges(n, roadCells(s.start), YOU)
    expect([...s.start.you].sort()).toEqual([b.a, b.b])
    const d = last(1)
    expect(new Set([d.pi.at(-1), d.you.at(-1)])).toEqual(new Set(b.gaps))
    expect(d.won).toBe(true)
  })

  it("lets Swipe eye only a friend who holds nobody's hand, and the answer gives it one", () => {
    const shots = replay(HEX_ROAD_HOWTO[2]), eyed = shots.find(x => x.demo.mark !== null)!
    expect(alone(n, roadCells(eyed.demo), eyed.demo.mark!)).toBe(true)
    expect(alone(n, roadCells(last(2)), eyed.demo.mark!)).toBe(false)
    expect(last(2).mark).toBeNull()
    for (const s of [0, 1, 3]) expect(replay(HEX_ROAD_HOWTO[s]).every(x => x.demo.mark === null)).toBe(true)
  })

  it('needs the shove: without it you are not one hex from winning', () => {
    const c = roadCells(HEX_ROAD_HOWTO[3].start)
    expect(race(n, c, YOU).need).toBeGreaterThan(1)
    expect(last(3).won).toBe(true)
  })

  it('passes the star only along a real line', () => {
    for (const s of HEX_ROAD_HOWTO) for (const { demo } of [...replay(s), stillShot(s)]) {
      if (!demo.won) continue
      expect(winner(n, roadCells(demo))).toBe(YOU)
      expect(chain(n, roadCells(demo), YOU).length).toBeGreaterThanOrEqual(n)
      expect(chain(n, roadCells(demo), PI)).not.toHaveLength(n)
    }
  })

  it('has still frames that are moments of the demo, and ends each loop with the hand gone', () => {
    for (const s of HEX_ROAD_HOWTO) {
      const shots = replay(s), still = stillShot(s)
      expect(shots.some(x => JSON.stringify(x.demo) === JSON.stringify(still.demo))).toBe(true)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
