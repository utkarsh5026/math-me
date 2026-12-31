import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack, type Model } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './targetDough.bin?url&inline'
import { shapeOf, spotOf, type Lens, type V3 } from './show/solid3d'
import { TargetShow } from './targetShow'
import { closest, solve, type Frac } from '../lib/target'
import { doStep, stepsOf, TargetHand } from '../lib/targetHand'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, dough] = await open(file)
addModels(buddies); addModels(dough)

interface Body { at: V3; hidden: boolean; l: { id: number; value: Frac } }
interface Inside { solids(p: Pen): void; lens: Lens; bodies: Map<number, Body>; joins: unknown[] }
const inside = (s: TargetShow) => s as unknown as Inside
const run = (s: TargetShow, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += 1 / 60) { s.update(1 / 60); each?.() } }
const setUp = (nums: number[], calm = false) => { const h = new TargetHand(nums), s = new TargetShow(h), log: string[] = []; s.on = n => { log.push(n) }; let weighed = 0; s.onWeighed = () => { weighed++ }; s.pi.calm = calm; return { h, s, log, weighed: () => weighed } }
const ASPECT = 0.95
const shown = (s: TargetShow) => [...inside(s).bodies.values()].filter(b => !b.hidden).map(b => b.l.id).sort()

describe('Make 24’s table', () => {
  it('is small enough to download', () => { expect(size).toBeLessThan(230 * 1024) })
  it('shows exactly the hand after every move, however fast, and draws nothing that is missing', () => {
    const rnd = seeded(4), names = new Set<string>()
    for (const calm of [false, true]) for (let g = 0; g < 25; g++) {
      const { h, s } = setUp([0, 0, 0, 0].map(() => 1 + Math.floor(rnd() * 13)), calm)
      for (let k = 0; k < 12; k++) {
        if (rnd() < 0.35) h.undo()
        else if (!h.last) { const a = h.lumps[Math.floor(rnd() * h.lumps.length)], b = h.lumps.find(l => l !== a)!; h.touch(a.id, b.id); const cs = h.choices(h.ask!), c = cs[Math.floor(rnd() * cs.length)]; h.join(c.op, c.first.id) }
        run(s, rnd() * 0.7, () => { inside(s).solids({ draw: x => { if (typeof x === 'string') names.add(x) } }) })
      }
      run(s, 4); expect(shown(s)).toEqual(h.lumps.map(l => l.id).sort()); expect(inside(s).joins).toHaveLength(0)
    }
    for (const n of names) expect(hasModel(n) || shapeOf(n as never) !== undefined, n).toBe(true)
  })
  it('rings once at 24, once all four are in, and never for anything else', () => {
    const end = (nums: number[], sum: string, calm: boolean, watching = false) => { const g = setUp(nums, calm); g.h.watching = watching; run(g.s, 1); for (const t of stepsOf(sum, nums)) { doStep(g.h, t); run(g.s, 0.3) } run(g.s, 4); expect(g.weighed()).toBe(1); return g }
    for (const calm of [false, true]) {
      const won = end([2, 6, 3, 9], '(9 − 3) × (6 − 2)', calm); expect(won.log.filter(x => x === 'bell')).toHaveLength(1); expect(won.log).not.toContain('miss')
      for (const [nums, sum] of [[[3, 8, 2, 1], '3 × 8 − (2 − 1)'], [[9, 8, 7, 5], '9 × 8 × 7 × 5']] as const) { const g = end([...nums], sum, calm); expect(g.log).toContain('miss'); expect(g.log).not.toContain('bell') }
      const seen = end([2, 6, 3, 9], '(9 − 3) × (6 − 2)', calm, true); expect(seen.log).toContain('nod'); expect(seen.log).not.toContain('bell'); expect(seen.s.pi.feel).not.toBe('party')
    }
  })
  it('a 24 you made dances to the bell: the needle is home first, it leaves the pan three times, and Undo or reduced motion never waits for it', () => {
    interface Win { needle: number; win: number; bits: unknown[]; trip: { landed: boolean } | null }
    const play = (sum: string, calm = false, watching = false) => { const g = setUp([2, 6, 3, 9], calm), w = g.s as unknown as Win; g.h.watching = watching; run(g.s, 1); for (const t of stepsOf(sum, [2, 6, 3, 9])) doStep(g.h, t); return { ...g, w } }
    const { s, h, w, log } = play('(9 − 3) × (6 − 2)'); let rung = 0, off = 1, most = 0
    const heights: number[] = [], up = () => inside(s).bodies.get(h.last!.id)!.at[1]
    run(s, 5, () => { if (log.includes('bell')) { if (!rung++) off = Math.abs(w.needle); heights.push(up()) } most = Math.max(most, w.bits.length) })
    expect(off).toBeLessThan(0.03); expect(most).toBeGreaterThan(40); expect(most).toBeLessThan(120)
    const rest = heights.at(-1)!; expect(heights.filter((y, i) => i > 0 && i < heights.length - 1 && y > rest + 0.1 && y > heights[i - 1] && y >= heights[i + 1])).toHaveLength(3)
    run(s, 3); expect(w.bits).toHaveLength(0)
    // Nothing of the party for a miss, for one that Pi shows, or (flying bits) with reduced motion.
    for (const [sum, calm, watching] of [['9 × 6 × 3 × 2', false, false], ['(9 − 3) × (6 − 2)', false, true], ['(9 − 3) × (6 − 2)', true, false]] as const) { const g = play(sum, calm, watching); let n = 0; run(g.s, 5, () => { n = Math.max(n, g.w.bits.length) }); expect(n).toBe(0); expect(g.w.win >= 0).toBe(calm); expect(g.weighed()).toBe(1) }
  })
  it('right that it can’t be done: all four go up together, and it can join a hand that is already over', () => {
    const { h, s, log, weighed } = setUp([1, 1, 1, 1]); run(s, 1); h.prove(closest([1, 1, 1, 1])); run(s, 4); expect(weighed()).toBe(1); expect(log).toContain('proved'); expect(shown(s)).toEqual([-1])
    const late = new TargetShow(h); let n = 0; late.onWeighed = () => { n++ }; run(late, 4); expect(n).toBe(1); expect(shown(late)).toEqual([-1])
    const mid = new TargetHand([2, 6, 3, 9]); doStep(mid, { op: '+', first: 0, second: 1 }); const joined = new TargetShow(mid); run(joined, 1); expect(shown(joined)).toEqual([2, 3, 4])
  })
  it('gives nothing away: a good join and a bad one look and sound the same until the scale has weighed them', () => {
    const watch = (op: '×' | '+') => { const { h, s, log } = setUp([8, 3, 1, 1]), feels: string[] = []; run(s, 2); doStep(h, { op, first: 0, second: 1 }); run(s, 3, () => { feels.push(s.pi.feel) }); return [log, feels] }
    expect(solve([24, 1, 1])).not.toBeNull(); expect(watch('×')).toEqual(watch('+'))
  })
  it('a finger picks up exactly the lump under it: tap and tap, or carry it over', () => {
    const { h, s } = setUp([4, 1, 5, 2]); run(s, 3); s.aim(ASPECT)
    const spot = (id: number) => inside(s).lens.see(inside(s).bodies.get(id)!.at)
    for (const id of [0, 1, 2, 3]) { const p = spot(id); s.down(p.x, p.y, ASPECT); s.up(); expect(h.picked).toBe(id); s.down(p.x, p.y, ASPECT); s.up(); expect(h.picked).toBeNull(); run(s, 0.6); s.aim(ASPECT) }
    const a = spot(0), b = spot(3); s.down(a.x, a.y, ASPECT); s.move(b.x, b.y, ASPECT); s.up(); expect(h.ask).toMatchObject({ a: { id: 0 }, b: { id: 3 } })
    h.never(); run(s, 1); s.aim(ASPECT); const c = spot(2); s.down(c.x, c.y, ASPECT); s.move(c.x + 0.04, c.y, ASPECT); s.up(); expect(h.ask).toBeNull(); expect(h.picked).toBeNull()
    s.down(c.x, c.y, ASPECT); s.up(); s.down(b.x, b.y, ASPECT); expect(h.ask).toMatchObject({ a: { id: 2 }, b: { id: 3 } }); s.down(0.02, 0.98, ASPECT); s.up(); expect(h.ask).toBeNull()
  })
  it('stops drawing with reduced motion until something happens', () => {
    const { h, s } = setUp([4, 1, 5, 2], true); run(s, 3); expect(s.resting).toBe(true); h.tap(0); s.update(1 / 60); expect(s.resting).toBe(false); run(s, 1); expect(s.resting).toBe(true); s.dark = true; s.update(1 / 60); expect(s.resting).toBe(false)
  })
  it('never cuts a number, Pi or the scale off, on any shape of screen, all the way to the bell', () => {
    // Every seventh corner of every model, as it is really drawn. The hills, clouds, sparkles, confetti, cloth, board, pin and stamp may run off the edge.
    const corners = new Map<string, V3[]>(), skip = new Set(['cloud', 'orb', 'egg', 'linen', 'board', 'pin', 'stamp', 'glint', 'star', 'heart', 'bead'])
    for (const bin of [buddies, dough]) {
      const v = new DataView(bin), head = v.getUint32(0, true); let at = 4 + head
      for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, head))) as Model[]) {
        const q = (k: number, j: number) => m.mid[j] + (v.getInt16(at + k * 16 + j * 2, true) / 32767) * m.half
        corners.set(m.name, Array.from({ length: Math.ceil(m.verts / 7) }, (_, k) => [q(k * 7, 0), q(k * 7, 1), q(k * 7, 2)] as const)); at += m.verts * 16 + Math.ceil((m.tris * 6) / 4) * 4
      }
    }
    // The canvas on a tall, a usual, a short and a very small phone, and on a computer.
    for (const aspect of [0.8, 358 / 371, 328 / 288, 288 / 288, 576 / 396]) for (const sum of ['(9 − 3) × (6 − 2)', '9 × 6 × 3 × 2']) {
      const nums = [2, 6, 3, 9], { h, s } = setUp(nums); let worst = 0, what = '', n = 0
      const look = () => { if (n++ % 6) return; s.aim(aspect); const { lens } = inside(s); inside(s).solids({ draw: (x, m) => { if (typeof x === 'string' && !skip.has(x)) for (const c of corners.get(x) ?? []) { const p = lens.see(spotOf(m, ...c)), out = Math.max(-p.x, p.x - 1, -p.y, p.y - 1); if (out > worst) { worst = out; what = `${x} after ${h.past.length} joins, frame ${n}` } } } }) }
      run(s, 1.5); for (const t of stepsOf(sum, nums)) { doStep(h, t); run(s, 1.2, look) } run(s, 3.5, look)
      expect(worst, `${what} at ${aspect.toFixed(2)}`).toBeLessThan(0.004)
    }
  })
})
