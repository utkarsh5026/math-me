import { describe, expect, it } from 'vitest'
import { capsOf, par, pool, xpForBoard, type Level } from './pour'
import { bails, bucketFor, clear, drip, drowned, dry, floodStars, levelAt, newRun, NOSE, STORM, stormy, wrong, WRONG, type Flood } from './pourFlood'
import { seeded } from './rng'

const run = (f: Partial<Flood> = {}, seed = 1): Flood => ({ ...newRun(seeded(seed)), ...f })
const drips = (f: Flood, n: number) => { for (let i = 0; i < n; i++) f = drip(f, false); return f }

describe("the Flood run's bucket", () => {
  it('holds par on a board that can be done', () => {
    for (const l of ['Learn', 'Easy', 'Medium', 'Hard', 'Trio'] as Level[]) for (const b of pool(l).solvable.slice(0, 25)) expect(bucketFor(b, l)).toBe(par(b))
  })
  it("holds the par of a board that looks alike on one that can't, and always the same", () => {
    for (const l of ['Easy', 'Medium', 'Hard', 'Trio'] as Level[]) {
      const pars = new Set(pool(l).solvable.map(par))
      for (const b of pool(l).impossible.slice(0, 40)) {
        const n = bucketFor(b, l)
        expect(pars.has(n), `${l} ${b}`).toBe(true); expect(bucketFor(b, l)).toBe(n)
        // From the same jugs when the level deals them at all.
        const same = pool(l).solvable.filter(x => capsOf(x).join() === capsOf(b).join())
        if (same.length) expect(same.map(par)).toContain(n)
      }
    }
  })
  it('falls back to any board of the level for jugs it never deals', () => { expect(new Set(pool('Learn').solvable.map(par)).has(bucketFor([20, 30, 5], 'Learn'))).toBe(true) })
})

describe('the Flood run', () => {
  it('gets harder: two Learn boards, three Easy, four Medium, then Trio and Hard in turn', () => {
    expect(Array.from({ length: 13 }, (_, n) => levelAt(n))).toEqual(['Learn', 'Learn', 'Easy', 'Easy', 'Easy', 'Medium', 'Medium', 'Medium', 'Medium', 'Trio', 'Hard', 'Trio', 'Hard'])
    expect(newRun(seeded(3))).toMatchObject({ water: 0, cleared: 0, used: 0, claimed: false, xp: 0, now: { level: 'Learn' } })
  })
  it('floods only once the bucket is full, a step a move, up to the nose', () => {
    const f = run(), full = drips(f, f.now.bucket)
    expect(full.water).toBe(0); expect(dry(full)).toBe(true)
    expect(drip(full, false).water).toBe(1); expect(dry(drip(full, false))).toBe(false)
    const over = drips(full, NOSE + 3)
    expect(over.water).toBe(NOSE); expect(drowned(over)).toBe(true); expect(drowned(drips(full, NOSE - 1))).toBe(false)
  })
  it('never ends on the move that finishes a board', () => {
    const f = drips(run({ water: NOSE - 1 }), 1), last = { ...f, used: f.now.bucket }
    expect(drowned(drip(last, false))).toBe(true); expect(drowned(drip(last, true))).toBe(false)
  })
  it('lets Pi bail a step after a board without a spill', () => {
    const f = run({ water: 3 }), clean = drips(f, f.now.bucket), wet = drips(f, f.now.bucket + 1)
    expect(bails(clean)).toBe(true); expect(clear(clean, seeded(2))).toMatchObject({ water: 2, cleared: 1, used: 0, claimed: false })
    expect(bails(wet)).toBe(false); expect(clear(wet, seeded(2)).water).toBe(4)
    expect(bails(run())).toBe(false); expect(clear(run(), seeded(2)).water).toBe(0)
  })
  it('stops the bailing when the storm comes', () => {
    expect(stormy(run({ cleared: STORM - 1 }))).toBe(false); expect(bails(run({ water: 3, cleared: STORM - 1 }))).toBe(true)
    const storm = run({ water: 3, cleared: STORM })
    expect(stormy(storm)).toBe(true); expect(bails(storm)).toBe(false); expect(clear(storm, seeded(2)).water).toBe(3)
  })
  it("lets two steps in for a wrong Can't be done, once a board, and that board is no longer clean", () => {
    const f = wrong(run({ water: 1 }))
    expect(f).toMatchObject({ water: 1 + WRONG, claimed: true }); expect(dry(f)).toBe(false); expect(bails(f)).toBe(false)
    expect(wrong(run({ water: NOSE - 1 })).water).toBe(NOSE); expect(clear(f, seeded(2)).claimed).toBe(false)
  })
  it('pays each board what it is worth outside a run', () => {
    const f = run({ xp: 50 }), k = f.now.bucket
    expect([k, k + 1, k + 2, k + 3].map(used => floodStars({ ...f, used }))).toEqual([3, 2, 2, 1])
    expect(floodStars({ ...f, claimed: true })).toBe(2)
    expect(clear({ ...f, used: k }, seeded(2)).xp).toBe(50 + xpForBoard('Learn', 3))
  })
  it('never deals the board just played again', () => {
    const rng = seeded(9)
    let f = newRun(rng)
    for (let i = 0; i < 40; i++) { const n = clear(f, rng); expect(n.now.board).not.toEqual(f.now.board); expect(n.now.level).toBe(levelAt(i + 1)); f = n }
  })
})
