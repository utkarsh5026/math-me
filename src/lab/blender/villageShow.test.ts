import { describe, expect, it } from 'vitest'
import { adjacency, generate, tap } from '../../lib/dollar'
import { Lens } from '../../components/show/solid3d'
import { ClayVillage } from './villageClay'
import { DrawnVillage } from './villageDrawn'
import { PaperVillage } from './villagePaper'
import { farOf, FOV, see } from './villagePlace'
import { TAG, Village, type Tell } from './villageShow'
import type { Pen } from '../../components/buddies/body'
import { unpack } from '../../components/buddies/pack'
import cast from '../../components/buddies/buddies.bin?url&inline'
import folkBin from './villageFolk.bin?url&inline'
import clayBin from './villageClay.bin?url&inline'
import paperBin from './villagePaper.bin?url&inline'

const LOOKS = { clay: ClayVillage, paper: PaperVillage, drawn: DrawnVillage } as const
function dice(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 } }
const run = (s: Village, secs: number) => { for (let i = 0; i < secs * 60; i++) s.update(1 / 60) }
/** What the picture says, with no figures: coins less patches, and whether the fire is lit. */
const reads = (s: Village) => s.homes.map(h => h.coins.length - h.patches.length)

describe.each(Object.entries(LOOKS))('the village (%s)', (_, Look) => {
  it('ends where the rules say, however fast you tap, and with reduced motion', () => {
    const r = dice(5)
    for (let round = 0; round < 24; round++) {
      const b = generate(round % 8, r), s = new Look(b.edges, b.money), adj = adjacency(b.n, b.edges); let m: number[] = [...b.money]
      s.pi.calm = round % 3 === 0
      for (let k = 0; k < 12; k++) { const v = Math.floor(r() * b.n); m = tap(m, adj, v); s.give(v); run(s, r() * 0.3) }
      run(s, 1.4)
      expect(s.homes.map(h => h.m)).toEqual(m); expect(reads(s)).toEqual(m); expect(s.busy).toBe(false)
      s.homes.forEach(h => { expect(h.coins.length * h.patches.length).toBe(0); expect(Math.round(h.lit)).toBe(h.m >= 0 ? 1 : 0) })
    }
  })
  it('undoes in the middle of a roll', () => {
    const b = generate(5, dice(9)), s = new Look(b.edges, b.money); s.give(0); run(s, 0.3); s.set(b.money); run(s, 1)
    expect(reads(s)).toEqual([...b.money]); expect(s.rollers).toHaveLength(0)
  })
  it('tells each thing once', () => {
    const s = new Look([[0, 1], [0, 2], [0, 3]], [1, -1, -2, 0]), heard: Tell[] = []; s.tell = e => heard.push(e); s.give(0); run(s, 2)
    const of = (k: Tell['k']) => heard.filter(e => e.k === k).map(e => ('v' in e ? e.v : -1))
    expect(of('leave')).toEqual([0, 0, 0]); expect(of('land')).toEqual([1, 2, 3]); expect(of('free')).toEqual([1]); expect(of('broke')).toEqual([0])
  })
  it('leaves exactly the patches the sum is short by', () => {
    for (let i = 0; i < 12; i++) { const b = generate(5, dice(i + 2), undefined, true), s = new Look(b.edges, b.money), short = -b.money.reduce((a, x) => a + x, 0); s.proof(); run(s, 4); expect(s.sumReady).toBe(true); expect(s.sum!.patches.filter((_, k) => s.inSum(1, k).left)).toHaveLength(short); expect(s.sum!.coins.every((_, k) => s.inSum(0, k).gone)).toBe(true) }
  })
  it('gives every coin and patch a place of its own, and keeps everybody in the picture', () => {
    for (const n of [5, 6, 7]) {
      const s = new Look(Array.from({ length: n - 1 }, (_, i) => [0, i + 1] as const), Array<number>(n).fill(-9)); run(s, 1)
      for (let v = 0; v < n; v++) {
        for (const spot of [(k: number) => s.coin(v, k), (k: number) => s.patch(v, k)]) { const at = Array.from({ length: 9 }, (_, k) => s.spot(spot(k))); at.forEach((a, i) => { expect(a.x).toBeGreaterThan(0.01); expect(a.x).toBeLessThan(0.99); expect(a.y).toBeGreaterThan(0.01); expect(a.y).toBeLessThan(0.99); at.slice(i + 1).forEach(q => { expect(Math.hypot(a.x - q.x, a.y - q.y)).toBeGreaterThan(0.016) }) }) }
        // The ninth coin still clears the name below it.
        expect(s.spot(s.coin(v, 8)).y + 0.01).toBeLessThan(s.spot(s.tag(v)).y - (TAG * s.cam.aspect) / 2); expect(s.spot(s.tag(v)).y + (TAG * s.cam.aspect) / 2).toBeLessThan(1)
        const h = s.head(v), foot = s.spot(s.stand(v)); expect(h.y).toBeGreaterThan(0); expect(foot.y).toBeLessThan(1); expect(h.y).toBeLessThan(foot.y)
      }
    }
  })
  it('dances at the end, in a ring only for a perfect evening', () => {
    for (const stars of [1, 2, 3]) { const s = new Look([[0, 1], [0, 2], [0, 3], [0, 4]], [0, 1, 0, 2, 0]), heard: string[] = [], was = s.folk.map(f => [f.x, f.z]); s.tell = e => heard.push(e.k); s.finish(stars); run(s, 3); expect(heard.filter(k => k === 'light')).toHaveLength(5); expect(heard.filter(k => k === 'dance')).toHaveLength(1); expect(s.folk.slice(1).every((f, i) => Math.hypot(f.x - was[i + 1][0], f.z - was[i + 1][1]) > 0.3)).toBe(stars === 3); expect(s.dusk).toBeGreaterThan(0.95) }
  })
})

describe('the two made in Blender', () => {
  const names = async (u: string) => { const o = unpack(await new Response((await fetch(u)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return (JSON.parse(new TextDecoder().decode(new Uint8Array(o, 4, new DataView(o).getUint32(0, true)))) as { name: string }[]).map(m => m.name) }
  const paint = (s: Village, pen: Pen) => { (s as unknown as { world(p: Pen): void }).world(pen) }, built = ['star', 'smile']
  it.each([['clay', ClayVillage], ['paper', PaperVillage]] as const)('%s draws only models that it loads', async (k, Look) => {
    const loaded = [...await names(cast), ...await names(folkBin), ...await names(k === 'clay' ? clayBin : paperBin)]
    const seen = new Set<string>(), pen: Pen = { draw: (s: string) => { seen.add(s) } }
    for (const stars of [0, 2, 3]) { const s = new Look([[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]], [6, -1, -4, 1, 0, -2, 3]); s.nudge = 1; run(s, 0.5); s.give(0); for (let i = 0; i < 90; i++) { s.update(1 / 60); paint(s, pen) } if (stars) { s.finish(stars); for (let i = 0; i < 200; i++) { s.update(1 / 60); paint(s, pen) } } else { s.proof(); run(s, 1); paint(s, pen) } }
    expect([...seen].filter(x => !loaded.includes(x) && !built.includes(x))).toEqual([])
  })
  it.each([['clay', ClayVillage], ['paper', PaperVillage]] as const)('%s puts its buttons where its camera does', (_, Look) => {
    const s = new Look([[0, 1]], [0, 0]), lens = new Lens(); lens.look([...s.cam.at], 0, s.cam.pitch, farOf(s.cam), FOV, s.cam.aspect)
    for (const p of [[0, 0, 0], [1.9, 0.4, -2], [-2, 0, 2.3]] as const) { const a = lens.see(p), b = see(s.cam, p); expect(a.x).toBeCloseTo(b.x, 4); expect(a.y).toBeCloseTo(b.y, 4) }
  })
})
