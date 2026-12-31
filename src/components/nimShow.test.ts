import { describe, expect, it } from 'vitest'
import { ARM, type Pen } from './buddies/body'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './nimTable.bin?url&inline'
import { RADIUS } from './nimSweets'
import { NimShow } from './nimShow'
import { shapeOf } from './show/solid3d'
import { winningMoves } from '../lib/nim'
import { NimDuel } from '../lib/nimDuel'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, table] = await open(file)
addModels(buddies); addModels(table)

const ASPECT = 0.75
interface Inside { solids(p: Pen): void; lens: { look(...a: unknown[]): void }; focus: number[]; bowls: { all: { c: number[]; bowl: number }[] }; ip: { n: number[]; grab: { side: 1 | -1 } | null } }
const inside = (s: NimShow) => s as unknown as Inside
/** Moves both on together, as the page does, and notes what is drawn. */
const run = (d: NimDuel, s: NimShow, secs: number, each?: () => void, names = new Set<string>()) => {
  for (let t = 0; t < secs; t += 1 / 60) { d.update(1 / 60); s.update(1 / 60); each?.() }
  inside(s).solids({ draw: x => { if (typeof x === 'string') names.add(x) } }); inside(s).lens.look(inside(s).focus, 0, 0.54, 11, 0.52, ASPECT)
  return names
}
const play = (d: NimDuel, well: boolean) => { const h = d.heaps, m = winningMoves(h)[0], heap = m && well ? h.findIndex((v, i) => v !== m[i]) : h.findIndex(v => v > 0); d.play({ heap, from: m && well ? m[heap] : h[heap] - 1 }) }

describe('Nim’s table', () => {
  it('is small to download', () => { expect(size).toBeLessThan(25 * 1024) })
  it('plays whole duels, won and lost: nothing it draws is missing, no arm stretches, no macaron is lost', () => {
    for (const [seed, well, calm] of [[1, true, false], [2, false, false], [3, true, true], [4, false, true]] as const) {
      const d = new NimDuel(seed > 2 ? 'Medium' : 'Hard', false, seeded(seed)), s = new NimShow(d, seeded(seed)), names = new Set<string>(); let long = 0
      d.calm = s.pi.calm = calm
      const arm = () => { const b = inside(s).ip; if (b.grab) { const k = b.grab.side, o = k > 0 ? 22 : 19; long = Math.max(long, Math.hypot(b.n[o] - k * 0.19, b.n[o + 1] + 0.6, b.n[o + 2] - 0.04)) } }
      let guard = 0
      while (d.phase !== 'won' && d.phase !== 'lost' && guard++ < 400) { if (d.phase === 'you') play(d, well); run(d, s, 0.5, arm, names) }
      run(d, s, 4, arm, names)
      expect(d.phase).toBe(well ? 'won' : 'lost'); expect(long).toBeGreaterThan(0.3); expect(long).toBeLessThan(ARM * 1.12)
      for (const n of names) expect(hasModel(n) || shapeOf(n as never) !== undefined, n).toBe(true)
      // The last one was eaten; every other lies in the bowl of whoever took it.
      const w = d.winner ?? 0; expect(s.count).toEqual(d.bowls.map((b, i) => b.length - +(i === w)))
      const at = [[0.86, 0, 1.82], [1.74, 0.82, -1.85]]
      for (const m of inside(s).bowls.all) { const [x, y, z] = at[m.bowl], r = Math.hypot(m.c[0] - x, m.c[2] - z); expect(r).toBeLessThan(RADIUS + 0.02); expect(m.c[1]).toBeGreaterThan(y) }
      expect(s.ip.crown).toBe(!well); expect(s.pi.crown).toBe(well)
      if (calm) expect(s.resting).toBe(true)
    }
  })
  it('lifts and takes exactly the macaron under your finger, on every tower', () => {
    const d = new NimDuel('Hard', false, seeded(1), [9, 5, 7, 8]), s = new NimShow(d); run(d, s, 3)
    d.heaps.forEach((n, heap) => { for (let from = 0; from < n; from++) { const p = s.at({ heap, from }); expect(s.pick(p.x, p.y, ASPECT)).toEqual({ heap, from }) } })
    const a = s.at({ heap: 1, from: 4 }), b = s.at({ heap: 1, from: 2 }); s.down(a.x, a.y, ASPECT); expect(d.aim).toMatchObject({ heap: 1, from: 4 }); s.move(b.x, b.y, ASPECT); expect(d.aim).toMatchObject({ heap: 1, from: 2 })
    s.move(0.02, 0.02, ASPECT); s.up(); expect(d.heaps).toEqual([9, 5, 7, 8]); s.down(b.x, b.y, ASPECT); s.up(); expect(d.heaps).toEqual([9, 2, 7, 8])
  })
  it('can join a duel that has already begun', () => {
    const d = new NimDuel('Hard', false, seeded(5), [4, 6, 3]); d.play({ heap: 1, from: 2 }); for (let t = 0; t < 5; t += 0.1) d.update(0.1)
    const s = new NimShow(d, seeded(1)); expect(s.count).toEqual(d.bowls.map(b => b.length)); run(d, s, 1); expect(s.count[0]).toBe(4)
  })
  it('stops drawing with reduced motion until something happens', () => {
    const d = new NimDuel('Easy', false, seeded(1), [3, 2]), s = new NimShow(d); d.calm = s.pi.calm = true; run(d, s, 4); expect(s.resting).toBe(true)
    d.point({ heap: 0, from: 0 }); s.update(1 / 60); expect(s.resting).toBe(false); run(d, s, 1); expect(s.resting).toBe(true); s.dark = true; s.update(1 / 60); expect(s.resting).toBe(false)
  })
  it('a poke never wipes a worried face away', () => {
    const d = new NimDuel('Hard', false, () => 0.5, [1, 2, 4]), s = new NimShow(d); d.play({ heap: 2, from: 3 }); while (d.phase !== 'you') run(d, s, 0.1); run(d, s, 1)
    const { x, y } = (s as unknown as { lens: { see(p: number[]): { x: number; y: number } }; head: number[] }).lens.see((s as unknown as { head: number[] }).head); s.down(x, y, ASPECT); expect(d.ip).toBe('oops'); expect(s.ip.feel).toBe('oops')
  })
})
