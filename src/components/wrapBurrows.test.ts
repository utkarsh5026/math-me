import { describe, expect, it } from 'vitest'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import type { Pen } from './buddies/body'
import cast from './buddies/buddies.bin?url&inline'
import file from './wrapBurrows.bin?url&inline'
import { shapeOf } from './show/solid3d'
import { WrapBurrows } from './wrapBurrows'
import { Place } from './wrapPlace'
import { allMoves, generate, LEVELS, shift, solvedBoard, type Axis } from '../lib/wrap'
import { WrapRun, type Deal } from '../lib/wrapRun'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, models] = await open(file)
addModels(buddies); addModels(models)

const almost: Deal = { n: 3, tiles: shift(solvedBoard(3), 3, 'row', 1, 1), par: 1 }
/** Everything that is drawn, and nothing that isn't a number. */
function look(s: WrapBurrows) { const out: string[] = []; const pen: Pen = { draw(n, m) { if (!Array.from(m).every(Number.isFinite)) throw new Error(`${String(n)} is nowhere`); out.push(String(n)); if (!hasModel(n as string) && !shapeOf(n)) throw new Error(`no model ${String(n)}`) } }; s.solids(pen); return out }
function game(d: Deal, calm = false) { const run = new WrapRun(d, calm), s = new WrapBurrows(run); s.pi.calm = calm; s.listen(); return { run, s, go: (secs: number, each?: () => void) => { for (let i = 0; i < Math.round(secs * 60); i++) { run.update(1 / 60); s.update(1 / 60); each?.() } } } }
const settled = ({ run, s }: ReturnType<typeof game>) => { expect(run.line).toBeNull(); const at = s.stand(); expect(at.map(x => x.t)).toEqual(run.tiles); at.forEach((x, i) => { expect(x.p).toEqual(s.place.at(Math.floor(i / run.n), i % run.n)) }) }
/** Phones, short ones, a tablet and How to play. */
const SHAPES = [358 / 380, 328 / 300, 460 / 500, 576 / 500, 300 / 300, 250 / 300]

describe('Wrap’s oasis', () => {
  it('has everybody where the rules say once it is still, however fast you tap or undo', () => {
    const r = seeded(4)
    for (const calm of [false, true]) for (const level of LEVELS) {
      const g = game(generate(level, r), calm), ms = allMoves(g.run.n)
      for (let i = 0; i < 30; i++) { const m = ms[Math.floor(r() * ms.length)]; if (r() < 0.2) g.run.undo(); else g.run.push(m.axis, m.index, m.k); g.go(r() * 0.2); look(g.s) }
      g.go(1); settled(g)
    }
  })
  it('shows somebody go down one burrow and come up the other, and nobody jumps', () => {
    for (const axis of ['row', 'col'] as Axis[]) for (const k of [1, -1] as const) {
      const g = game(almost), at = axis === 'row' ? 0 : 2, line = g.run.of(axis, 1), rider = line[k > 0 ? 2 : 0], path: (number | null)[] = [], mound: number[] = []; let last = new Map(g.s.stand().map(x => [x.t, x.p]))
      g.run.push(axis, 1, k)
      g.go(0.8, () => {
        const now = new Map(g.s.stand().map(x => [x.t, x.p])), p = now.get(rider); path.push(p ? p[at] : null); if (g.s.under) mound.push(g.s.under.p[at])
        for (const [t, q] of now) { const b = last.get(t); if (b && t !== rider) expect(Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2])).toBeLessThan(0.35) } last = now
      })
      const seen = path.flatMap(x => (x === null ? [] : [x])), { hole, half, q } = g.s.place
      expect(path).toContain(null); expect(seen[0] * k).toBeGreaterThan(half - q); expect(Math.max(...seen.map(x => x * k))).toBeCloseTo(hole, 1); expect(Math.min(...seen.map(x => x * k))).toBeCloseTo(-hole, 1)
      // The bump runs back the other way, under the line.
      expect(mound.length).toBeGreaterThan(3); mound.slice(1).forEach((x, i) => { expect((x - mound[i]) * k).toBeLessThan(0) }); settled(g)
    }
  })
  it('lifts only who the bump is under', () => {
    const g = game(almost); g.run.drag('row', 1, 0.5); const u = g.s.under!; expect(u.p[0]).toBeCloseTo(0); expect(u.p[2]).toBeCloseTo(0); expect(u.up).toBe(1); g.run.drag('row', 1, 0.05); expect(g.s.under).toBeNull()
  })
  it('a tap means the square under it, on every screen', () => {
    for (const n of [3, 4, 5]) for (const a of SHAPES) { const p = new Place(n), lens = p.aim(a); for (let i = 0; i < n * n; i++) { const c = p.at(Math.floor(i / n), i % n), s = lens.see([c[0], 0.25 * p.q, c[2]]), got = p.spot(s.x, s.y); expect(got.row).toBeCloseTo(Math.floor(i / n) + 0.5, 3); expect(got.col).toBeCloseTo((i % n) + 0.5, 3) } }
  })
  it('keeps every burrow and Pi in the picture, and its arrows apart and pointing out', () => {
    for (const n of [3, 4, 5]) for (const a of SHAPES) {
      const p = new Place(n), ends = p.ends(a); expect(ends).toHaveLength(4 * n); expect(new Set(ends.map(e => e.key)).size).toBe(4 * n)
      for (const q of p.must) { const s = p.lens.see(q); expect(Math.min(s.x, s.y)).toBeGreaterThan(0); expect(Math.max(s.x, s.y)).toBeLessThan(1.001) }
      for (const e of ends) { expect(Math.min(e.x, e.y)).toBeGreaterThan(0.02); expect(Math.max(e.x, e.y)).toBeLessThan(0.99); expect((e.axis === 'row' ? Math.cos(e.turn) : Math.sin(e.turn)) * e.k).toBeGreaterThan(0.8); for (const o of ends) if (o !== e) expect(Math.hypot((e.x - o.x) * a, e.y - o.y) * 300).toBeGreaterThan(24) }
    }
  })
  it('jumps for a win when the last one is home, and lets off bursts only for three stars', () => {
    for (const over of [false, true]) { const g = game(almost); if (over) { g.run.push('row', 0, 1); g.run.push('row', 0, -1) } g.run.push('row', 1, -1); let bits = 0; g.go(0.1); expect(g.s.stand().some(x => x.face === 'cheer')).toBe(false); g.go(0.9); g.go(1, () => { bits = Math.max(bits, look(g.s).filter(n => n === 'star' || n === 'ball').length) }); expect(g.s.stand().every(x => x.face === 'cheer')).toBe(true); expect(bits > 0).toBe(!over); settled(g) }
  })
  it('never gives a board away: it looks the same whether or not it can be done, until you claim', () => {
    const t = [1, 2, 0, 4, 3, 5, 6, 7, 8], a = game({ n: 3, tiles: t, par: null }), b = game({ n: 3, tiles: t, par: 5 })
    for (const g of [a, b]) { g.run.push('row', 2, 1); g.go(2) } expect(look(a.s)).toEqual(look(b.s)); expect(a.s.stand()).toEqual(b.s.stand())
  })
  it('wears the faces it is given, and rests with reduced motion until something changes', () => {
    const g = game(almost, true); g.s.set({ 0: 'dizzy', 1: 'sleepy', 2: 'worried' }, true, 'aha'); look(g.s); expect(g.s.stand().slice(0, 3).map(x => x.face)).toEqual(['dizzy', 'sleepy', 'worried']); expect(g.s.resting).toBe(false); g.go(1); expect(g.s.resting).toBe(true)
    g.run.push('row', 0, 1); expect(g.s.resting).toBe(false); g.go(1); g.s.dark = true; g.go(0.1); expect(g.s.resting).toBe(false); g.go(1); g.run.again(); expect(g.s.resting).toBe(false); g.go(1); settled(g)
  })
  it('is light enough to fetch and to draw', () => {
    const g = game(generate('Hard', seeded(3))), { tris } = g.s.weigh(); expect(size).toBeLessThan(90_000); expect(tris).toBeLessThan(180_000)
  })
})
