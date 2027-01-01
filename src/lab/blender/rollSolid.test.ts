import { describe, expect, it } from 'vitest'
import { seeded } from '../../lib/rng'
import { far, generate, LEVELS, ORIENTATIONS, PIPS, roll, solve, type Board } from '../../lib/roll'
import type { Pen } from '../../components/buddies/body'
import { shapeOf } from '../../components/show/solid3d'
import { unpack } from '../../components/buddies/pack'
import { addModels, hasModel } from '../../components/buddies/painter'
import cast from '../../components/buddies/buddies.bin?url&inline'
import basket from './rollBasket.bin?url&inline'
import lamp from './rollLamp.bin?url&inline'
import { BasketShow, LampShow, type RollSolid } from './rollSolid'

// Both places are painted from the real show, so the rules are tested there
// (rollShow.test.ts). These hold what is new: what the far side shows, where a
// finger lands, and that nothing is drawn that was never made.

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const sizes: number[] = []
for (const f of [cast, basket, lamp]) { const [n, models] = await open(f); sizes.push(n); addModels(models) }

const PLACES = [['basket', BasketShow], ['lamp', LampShow]] as const
const board = (seed: number, par = true): Board => { for (let k = seed; ; k += 97) { const b = generate(LEVELS[seed % LEVELS.length], seeded(k)); if ((b.par !== null) === par) return b } }
const settle = (s: RollSolid) => { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(1 / 30) } }
/** A pen that writes down what it was asked to draw. */
const pen = () => { const names = new Set<string>(); return { names, pen: { draw: (m: unknown) => { if (typeof m === 'string') names.add(m) } } as unknown as Pen } }
const dots = (l: { x: number; y: number }[]) => l.map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`.replaceAll('-0.000', '0.000')).sort()

it('is small to download', () => { expect(sizes[1]).toBeLessThan(140 * 1024); expect(sizes[2]).toBeLessThan(90 * 1024) })

describe('Roll in the lamp house', () => {
  it('shines exactly the number that faces away, whichever way the die lies', () => {
    const s = new LampShow({ board: board(1), skin: 0, quick: true, stars: () => 3, tell: () => {} })
    for (const R of ORIENTATIONS) { const l = s.spill(R, 0); expect(l).toHaveLength(PIPS[far(R)].length); expect(l.every(p => p.k === 1)).toBe(true); expect(new Set(dots(l)).size).toBe(l.length) }
  })
  it('lights the wanted dots when the die is home, and the light stays on the wall', () => {
    for (let seed = 1; seed < 25; seed++) {
      const b = board(seed), s = new LampShow({ board: b, skin: seed, quick: true, calm: true, stars: () => 3, tell: () => {} }); settle(s)
      let pos = b.start; for (const d of solve(b, b.start)!) { pos = roll(b, pos, d)!; s.go(d); settle(s) }
      const x = b.goal.x + 0.5 - b.n / 2; expect(dots(s.spill(pos.R, x))).toEqual(dots(s.spill(b.goal.R, x)))
      for (const p of s.spill(pos.R, x)) { expect(Math.abs(p.x)).toBeLessThan(b.n / 2 + 0.3); expect(p.y).toBeGreaterThan(0.45); expect(p.y).toBeLessThan(2.1) }
    }
  })
})

describe.each(PLACES)('Roll in the %s', (_, Show) => {
  it('a finger on the middle of a square finds that square, in a wide picture and a tall one', () => {
    for (let seed = 1; seed < 5; seed++) for (const [w, h] of [[360, 360], [500, 340], [340, 420]]) {
      const b = board(seed), s = new Show({ board: b, skin: 0, quick: true, stars: () => 3, tell: () => {} }); s.frame(w, h)
      const eye = (s as unknown as { eye(): { p(x: number, y: number): { x: number; y: number } } }).eye()
      for (let i = 0; i < b.n * b.n; i++) { const p = eye.p((i % b.n) + 0.5, Math.floor(i / b.n) + 0.5); expect(s.cellAt(p.x, p.y)).toBe(i); expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(w); expect(p.y).toBeLessThan(h) }
    }
  })
  it('only draws models that were made, all the way through a game', () => {
    for (const seed of [1, 2, 3, 4]) {
      const b = board(seed), s = new Show({ board: b, skin: seed, quick: true, stars: () => 3, tell: () => {} }), { pen: P, names } = pen()
      const look = () => { s.frame(360, 360); s.solids(P) }
      for (let i = 0; s.busy && i < 900; i++) { s.update(1 / 30); look() }
      const way = solve(b, b.start)!; s.lean(way[0]); for (let i = 0; i < 20; i++) { s.update(1 / 30); look() } s.lean(null)
      for (const d of way) { s.go(d); for (let i = 0; i < 60; i++) { s.update(1 / 30); look() } }
      for (const m of names) expect(hasModel(m) || shapeOf(m as never) !== undefined, m).toBe(true)
      expect(names.size).toBeGreaterThan(20)
    }
  })
})
