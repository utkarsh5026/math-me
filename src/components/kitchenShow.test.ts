import { describe, expect, it } from 'vitest'
import { begun, cooking, generate, LEVELS, sendable, send, served, solve, START, stepsOf, type Board } from '../lib/kitchen'
import { seeded } from '../lib/rng'
import { KitchenShow, plateAt, runsFor, showHeight, type Tell } from './kitchenShow'

// The show is played here with no canvas: it has to end where the rules say, tell each moment once, and never lose a dish.
const DT = 1 / 60
function stage(b: Board, o: { calm?: boolean; enter?: boolean } = {}) {
  const said: Tell[] = [], show = new KitchenShow({ kitchen: b, tell: e => said.push(e), ...o })
  const run = (s = 30) => { for (let t = 0; t < s && (show.busy || t < 0.05); t += DT) show.update(DT) }
  return { show, said, run, of: (k: Tell['k']) => said.filter(e => e.k === k) }
}
const best = (g: ReturnType<typeof stage>, b: Board) => { for (let i = 0; !g.show.served && i < 60; i++) { const { first } = solve(b, g.show.state); if (first === 'wait') g.show.wait(); else g.show.tap(first!); g.run() } g.run() }
const boards = (n = 12, can?: boolean) => Array.from({ length: n }, (_, i) => generate(LEVELS[i % 4], seeded(i + 1), can))

describe("Kitchen's show", () => {
  it('serves dinner at par when it follows the best plan, and says so once', () => {
    for (const b of boards(12, true)) {
      const g = stage(b)
      best(g, b)
      expect(g.show.state.t).toBe(b.par); expect(g.show.now).toBe(b.par); expect(g.show.over).toBe('best')
      expect(g.of('served')).toEqual([{ k: 'served', how: 'best' }]); expect(g.of('done')).toHaveLength(1)
      const steps = b.dishes.reduce((n, _, d) => n + stepsOf(b, d).length, 0)
      expect(g.of('on')).toHaveLength(steps); expect(g.of('off')).toHaveLength(steps); expect(g.of('off').filter(e => e.k === 'off' && e.ready)).toHaveLength(b.dishes.length)
      b.dishes.forEach((_, d) => expect(g.show.pose(d)).toMatchObject({ at: null, still: true }))
    }
  })
  it("a kitchen that can't be done always ends late", () => { for (const b of [generate('Medium', seeded(3), false), generate('Hard', seeded(4), false)]) { const g = stage(b); best(g, b); expect(g.show.over).toBe('late') } })
  it('the clock on the wall ticks through every minute, and only forwards', () => {
    const b = boards(1)[0], g = stage(b)
    best(g, b)
    expect(g.of('minute').map(e => e.k === 'minute' && e.t)).toEqual(Array.from({ length: b.par! }, (_, i) => i + 1))
  })
  it('says why a tap does nothing, and changes nothing', () => {
    const b: Board = { dishes: ['pie', 'carrot'], mins: [[6, 2, 4], [1, 2]], time: 14, level: 'Easy', par: 12 }, g = stage(b)
    // The pie is on the knife and the carrots want it: the clock runs by itself until the pie is done.
    const was = generate('Hard', seeded(8), true), h = stage(was)
    const two = sendable(was, START).find(d => sendable(was, send(was, START, d)!).length && send(was, START, d)!.t === 0)!
    h.show.tap(two); h.run(1)
    const s = h.show.state
    h.show.tap(two); expect(h.said.at(-1)!.k).toBe('cooking'); expect(h.show.state).toBe(s)
    const stuck = was.dishes.findIndex((_, d) => d !== two && stepsOf(was, d)[0] === stepsOf(was, two)[0])
    if (stuck >= 0) { h.show.tap(stuck); expect(h.said.at(-1)!.k).toBe('busy'); expect(h.show.state).toBe(s) }
    g.show.wait(); expect(g.said).toEqual([]); expect(g.show.undo()).toBe(false)
  })
  it('mashing, waiting and undoing at any moment never leaves the rules or loses a dish', () => {
    boards(16).forEach((b, i) => {
      const g = stage(b, { enter: true }), rnd = seeded(i + 90)
      for (let k = 0; k < 160; k++) {
        const r = rnd()
        if (r < 0.65) g.show.tap(Math.floor(rnd() * b.dishes.length)); else if (r < 0.75) g.show.wait(); else if (r < 0.82) g.show.undo()
        for (let f = Math.floor(rnd() * 14); f > 0; f--) g.show.update(DT)
        expect(g.show.now).toBeLessThanOrEqual(g.show.state.t)
      }
      while (!g.show.served) { const can = sendable(b, g.show.state); if (g.show.moving) g.run(); else g.show.tap(can[0]) }
      g.run()
      expect(served(b, g.show.state)).toBe(true); expect(g.of('served')).toHaveLength(1)
      b.dishes.forEach((_, d) => { expect(begun(g.show.state.log, d)).toBe(stepsOf(b, d).length); expect(g.show.pose(d)).toMatchObject({ at: null, still: true }) })
    })
  })
  it('undo in mid-air puts everybody back where the rules have them', () => {
    for (const b of boards(8)) {
      const g = stage(b), first = sendable(b, START)[0]
      g.show.tap(first); g.show.update(DT * 5)
      expect(g.show.undo()).toBe(true); g.run()
      expect(g.show.state).toBe(START); expect(g.show.now).toBe(0); b.dishes.forEach((_, d) => { expect(cooking(START.log, d, 0)).toBeUndefined(); expect(g.show.pose(d).at).toBeNull() })
    }
  })
  it("can't be undone once dinner is on the table", () => { const b = boards(1)[0], g = stage(b); best(g, b); expect(g.show.undo()).toBe(false) })
  it('rests when motion is reduced, and a tap still works', () => {
    const b = boards(1)[0], g = stage(b, { calm: true, enter: true })
    g.run(2); expect(g.show.resting).toBe(true)
    best(g, b); expect(g.show.over).toBe('best'); expect(g.show.resting || g.show.over !== null).toBe(true)
  })
  it('finds what is under a finger', () => {
    const b = boards(3)[2], { show } = stage(b), n = b.dishes.length
    b.dishes.forEach((_, d) => { const p = plateAt(d, n); expect(show.under((p.left / 100) * 300, (p.top / 100) * showHeight(300), 300)).toEqual({ dish: d }) })
    expect(show.under(150, 2, 300)).toBeNull(); expect(runsFor(10)).toBeGreaterThan(1)
  })
})
