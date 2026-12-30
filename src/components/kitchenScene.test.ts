import { describe, expect, it } from 'vitest'
import { begun, busiest, generate, LEVELS, nextOf, sendable, served, solve, START, STATIONS, stepsOf, workOf, type Board } from '../lib/kitchen'
import { seeded } from '../lib/rng'
import { KitchenScene, type Tell } from './kitchenScene'

// The solid kitchen, played with no graphics card: it has to stand where the rules say, whatever a finger does.
const DT = 1 / 60
function stage(b: Board, o: { calm?: boolean; enter?: boolean; flat?: boolean } = {}) {
  const said: Tell[] = [], show = new KitchenScene({ kitchen: b, tell: e => said.push(e), flat: false, rng: seeded(5), ...o })
  const run = (s = 30) => { for (let t = 0; t < s && (show.busy || t < 0.05); t += DT) show.update(DT) }
  return { show, said, run, of: (k: Tell['k']) => said.filter(e => e.k === k) }
}
type Stage = ReturnType<typeof stage>
const best = (g: Stage, b: Board) => { for (let i = 0; !g.show.served && i < 60; i++) { const { first } = solve(b, g.show.state); if (first === 'wait') g.show.wait(); else g.show.tap(first!); g.run() } g.run() }
const boards = (n = 12, can?: boolean) => Array.from({ length: n }, (_, i) => generate(LEVELS[i % 4], seeded(i + 1), can))
/** Where on the picture a dish or a cook is, seen from straight ahead. */
const spot = (g: Stage, d: number) => { for (let y = 0.98; y > 0.4; y -= 0.01) for (let x = 0.02; x < 1; x += 0.01) { if (g.show.grabs(x, y)) { const s = g.show as unknown as { dishAt(x: number, y: number): number }; if (s.dishAt(x, y) === d) return [x + 0.03, y - 0.04] as const } } throw new Error(`no dish ${d}`) }
const cook = (g: Stage, m: number) => { const s = g.show as unknown as { cookAt(x: number, y: number): number | null }; const hits: (readonly [number, number])[] = []; for (let y = 0.2; y < 0.7; y += 0.02) for (let x = 0.02; x < 1; x += 0.02) if (s.cookAt(x, y) === m) hits.push([x, y]); return hits[hits.length >> 1] }
const toss = (g: Stage, from: readonly [number, number], to: readonly [number, number], frames = 8) => { g.show.down(...from); for (let i = 1; i <= frames; i++) { g.show.drags(from[0] + ((to[0] - from[0]) * i) / frames, from[1] + ((to[1] - from[1]) * i) / frames); g.show.update(DT) } g.show.up(...to) }
const home = (g: Stage, b: Board) => b.dishes.forEach((_, d) => { const p = g.show.pose(d); expect(p.still).toBe(true); p.p.forEach((x, i) => expect(x).toBeCloseTo(p.home[i], 3)) })

describe("Kitchen's solid scene", () => {
  it('ends at par on the best plan, with everyone in place and each moment told once', () => {
    for (const calm of [false, true]) for (const b of boards(8, true)) {
      const g = stage(b, { calm })
      best(g, b); home(g, b)
      const steps = b.dishes.reduce((n, _, d) => n + stepsOf(b, d).length, 0)
      expect(g.show.state.t).toBe(b.par); expect(g.of('served')).toEqual([{ k: 'served', how: 'best' }]); expect(g.of('done')).toHaveLength(1)
      for (const k of ['send', 'on', 'land', 'off'] as const) expect(g.of(k)).toHaveLength(steps)
    }
  })
  it('a late dinner bangs the table, and only when it is late', () => { const b = generate('Hard', seeded(4), false), g = stage(b), h = stage(boards(1)[0]); best(g, b); expect(g.of('served')).toEqual([{ k: 'served', how: 'late' }]); expect(g.of('bang').length).toBeGreaterThan(1); best(h, boards(1)[0]); expect(h.of('bang')).toEqual([]) })
  it('mashing, throwing, poking, waiting and undoing never leave the rules or lose a dish', () => {
    boards(12).forEach((b, i) => {
      const g = stage(b, { enter: true }), r = seeded(i + 40)
      for (let k = 0; k < 140; k++) {
        const x = r()
        if (x < 0.3) g.show.tap(Math.floor(r() * b.dishes.length)); else if (x < 0.4) g.show.wait(); else if (x < 0.5) g.show.undo()
        else if (x < 0.65) g.show.down(r(), r()); else if (x < 0.85) g.show.drags(r(), r()); else if (x < 0.95) g.show.up(r(), r()); else g.show.cancel()
        for (let f = Math.floor(r() * 12); f > 0; f--) g.show.update(DT)
      }
      g.show.cancel()
      while (!g.show.served) { if (g.show.moving) g.run(); else g.show.tap(sendable(b, g.show.state)[0]) }
      g.run()
      expect(served(b, g.show.state)).toBe(true); expect(g.of('served')).toHaveLength(1); home(g, b)
      b.dishes.forEach((_, d) => expect(begun(g.show.state.log, d)).toBe(stepsOf(b, d).length))
    })
  })
  it('a dish thrown at its next cook goes there', () => {
    for (const b of boards(4)) b.dishes.forEach((_, d) => { const g = stage(b); g.run(1); toss(g, spot(g, d), cook(g, nextOf(b, START.log, d)!)); expect(g.show.state.log).toMatchObject([{ d }]); expect(g.of('grab')).toHaveLength(1) })
  })
  it('thrown at any other cook it is spat back, and nothing has happened', () => {
    for (const b of boards(4)) for (const m of STATIONS) {
      const d = b.dishes.findIndex((_, i) => nextOf(b, START.log, i) !== m)
      if (d < 0) continue
      const g = stage(b)
      g.run(1); toss(g, spot(g, d), cook(g, m), 30); g.run()
      expect(g.of('wrong')).toEqual([{ k: 'wrong', d, m }]); expect(g.show.state).toBe(START); home(g, b)
    }
  })
  it('let go of slowly, over nothing, a dish falls back on its plate', () => { const b = boards(1)[0], g = stage(b); g.run(1); const p = spot(g, 0); toss(g, p, [p[0], 0.99], 40); g.run(); expect(g.of('drop')).toHaveLength(1); expect(g.show.state).toBe(START); home(g, b) })
  it('a tap on a dish sends it, a tap on a cook pokes it', () => {
    const b = boards(1)[0], g = stage(b)
    g.run(1); g.show.down(...cook(g, 1)); g.show.up(...cook(g, 1)); expect(g.of('poke')).toEqual([{ k: 'poke', m: 1 }]); expect(g.show.state).toBe(START)
    const p = spot(g, 0); g.show.down(...p); g.show.up(...p); expect(g.show.state.log).toMatchObject([{ d: 0 }])
  })
  it('dragging the table looks round, and it swings back', () => { const g = stage(boards(1)[0]); g.show.down(0.05, 0.1); g.show.drags(0.4, 0.1); expect(g.show.turned).toBeLessThan(-0.5); g.show.up(0.4, 0.1); for (let i = 0; i < 400; i++) g.show.update(DT); expect(Math.abs(g.show.turned)).toBeLessThan(0.02) })
  it('undo in mid-air puts everybody back', () => { for (const b of boards(8)) { const g = stage(b); g.show.tap(sendable(b, START)[0]); for (let i = 0; i < 9; i++) g.show.update(DT); expect(g.show.undo()).toBe(true); g.run(); expect(g.show.state).toBe(START); home(g, b) } })
  it('the proof piles up every dish the busiest cook needs, once', () => {
    for (const calm of [false, true]) { const b = generate('Hard', seeded(4), false), n = workOf(b, busiest(b)).length, g = stage(b, { calm }); g.show.proof(); g.show.proof(); g.run(); expect(g.of('stack')).toEqual(Array.from({ length: n }, (_, i) => ({ k: 'stack', n: i + 1 }))); expect(g.show.stacked).toBe(n); expect(g.show.state).toBe(START) }
  })
  it('the band is only whoever is cooking', () => { const b = boards(3)[2], g = stage(b); best(g, b); for (const e of g.of('beat')) if (e.k === 'beat') expect(e.who.some(Boolean)).toBe(true) })
  it('a tap cuts the ending short', () => { const b = boards(1, true)[0], g = stage(b); for (let i = 0; !g.show.served; i++) { const { first } = solve(b, g.show.state); if (first === 'wait') g.show.wait(); else g.show.tap(first!); while (g.show.moving) g.show.update(DT) } while (!g.of('served').length) g.show.update(DT); g.show.down(0.5, 0.5); g.show.update(DT); expect(g.of('done')).toHaveLength(1) })
  it('rests when motion is reduced or How to play is open', () => { const b = boards(1)[0], g = stage(b, { calm: true, enter: true }); g.run(); for (let i = 0; i < 300; i++) g.show.update(DT); expect(g.show.resting).toBe(true); const h = stage(b); expect(h.show.resting).toBe(false); h.show.held = true; expect(h.show.resting).toBe(true) })
  it('without WebGL 2 it is the flat kitchen, and plays the same', () => { const b = boards(1, true)[0], g = stage(b, { flat: true }); best(g, b); expect(g.show.state.t).toBe(b.par); expect(g.of('done')).toHaveLength(1); expect(g.show.grabs(0.5, 0.8)).toBe(false); expect(new KitchenScene({ kitchen: b }).flat).toBe(true) })
  it('every solid of every moment is placed, whatever is going on', () => {
    for (const b of boards(8)) {
      const g = stage(b), seen = () => { let n = 0; g.show.solids({ draw: (_, m) => { n++; for (const x of m) if (!Number.isFinite(x)) throw new Error('lost') } }); return n }
      expect(seen()).toBeGreaterThan(60)
      for (let i = 0; !g.show.served && i < 60; i++) { const { first } = solve(b, g.show.state); if (first === 'wait') g.show.wait(); else g.show.tap(first!); while (g.show.moving) { g.show.update(DT); if (i % 2) seen() } }
      g.run(1); expect(seen()).toBeLessThan(700)
    }
  })
})
