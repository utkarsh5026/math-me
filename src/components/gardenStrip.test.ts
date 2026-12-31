import { describe, expect, it } from 'vitest'
import { nextLevel } from '../lib/adaptive'
import { OPS, type Op } from '../lib/problems'
import { seeded } from '../lib/rng'
import { tallAt } from './gardenArt'
import { GardenStrip } from './gardenStrip'

// Plays Adaptive with the real staircase and no canvas, and looks at the plants.

const DT = 1 / 60
const go = (s: GardenStrip, secs: number, each?: () => void) => { for (let t = 0; t < secs - 1e-9; t += DT) { s.update(DT); each?.() } }
const ALL = OPS.map(o => o.id)

/** A page: it scores an answer first, tells the strip, and then asks the next question, as Drill does. */
function page(ops: Op[], calm = false, at = 2) {
  const levels: Partial<Record<Op, number>> = Object.fromEntries(ops.map(o => [o, at]))
  let op = ops[0], run = 0
  const s = new GardenStrip({ ops, level: o => levels[o] ?? 2, asking: () => op }, { dark: false, calm }, seeded(1))
  return {
    s, levels, plant: (o: Op) => s.plants.find(p => p.op === o)!,
    answer(right: boolean, next: Op, ms = 1000) { levels[op] = nextLevel(levels[op]!, op, right, ms); if (right) s.leap(++run); else { run = 0; s.stumble() } op = next },
  }
}

describe("Adaptive's garden", () => {
  it('has one plant for each operation picked, as tall as its level', () => {
    for (const ops of [['sq'], ['add', 'div'], ALL] as Op[][]) expect(page(ops).s.plants.map(p => [p.op, p.tall])).toEqual(ops.map(o => [o, 2]))
    for (let l = 1; l < 10; l += 0.1) expect(tallAt(l + 0.1)).toBeGreaterThan(tallAt(l))
  })

  it('never harms a plant, whatever the answers and however fast they come', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 30; seed++) {
      const rnd = seeded(seed), g = page(ALL, calm), best = { ...g.levels }
      for (let i = 0; i < 50; i++) {
        const was = g.s.plants.map(p => p.tall)
        g.answer(rnd() < 0.6, ALL[Math.floor(rnd() * 6)], rnd() * 9000)
        for (const o of ALL) best[o] = Math.max(best[o]!, g.levels[o]!)
        go(g.s, rnd() * 0.9, () => {
          g.s.plants.forEach((p, k) => { expect(p.tall).toBeGreaterThanOrEqual(was[k] - 1e-9); was[k] = p.tall })
          expect(g.s.z).toBeGreaterThanOrEqual(0)
          // Any higher and its hat would leave the 96 pixels.
          expect(g.s.z).toBeLessThan(54)
          expect(g.s.u).toBeGreaterThanOrEqual(-1e-6); expect(g.s.u).toBeLessThanOrEqual(5 + 1e-6)
        })
      }
      go(g.s, 8)
      for (const p of g.s.plants) { expect(p.tall).toBeCloseTo(best[p.op]!, 6); expect(p.bug).toBeCloseTo(g.levels[p.op]!, 6) }
      expect([g.s.u, g.s.z, g.s.pi.spin, g.s.pi.stance]).toEqual([g.s.at, 0, 0, 'stand'])
    }
  })

  it('waters the plant that was answered and goes to the one asked next', () => {
    const g = page(['add', 'mul'])
    g.answer(true, 'mul'); go(g.s, 1)
    expect(g.plant('add').tall).toBeCloseTo(2.35, 6); expect(g.plant('mul').tall).toBe(2)
    expect([g.s.at, g.s.u]).toEqual([1, 1])
  })

  it('shows a miss with the ladybird, and is ready before the next question', () => {
    const g = page(['add', 'mul'])
    g.answer(false, 'mul')
    go(g.s, 1.3)
    expect(g.plant('add')).toMatchObject({ tall: 2, best: 2 }); expect(g.plant('add').bug).toBeCloseTo(1.1, 6)
    expect(g.s.trip).toBe(0)
  })

  it('celebrates a new whole level once, not again on the way back up', () => {
    const g = page(['add'])
    const won: number[] = []
    for (const right of [true, true, true, false, true, true, true]) { g.answer(right, 'add'); go(g.s, 2); won.push(g.s.won) }
    expect(won).toEqual([0, 0, 1, 1, 1, 1, 1])
    expect(g.plant('add').badge).toBe(-1)
  })

  it('with reduced motion moves without jumping and comes to rest', () => {
    const g = page(['add', 'mul'], true), s = g.s as unknown as { dirty: boolean }
    g.answer(true, 'mul'); go(g.s, 0.6, () => expect(g.s.z).toBe(0))
    g.answer(false, 'add'); go(g.s, 3); s.dirty = false
    expect(g.s.resting).toBe(true); expect(g.s.t).toBe(0)
  })
})
