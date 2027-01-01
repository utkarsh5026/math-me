import { describe, expect, it } from 'vitest'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './dollarBook.bin?url&inline'
import { DollarBook, type Pen } from './dollarBook'
import { DollarDrawn } from './dollarDrawn'
import { farOf, FOV, see } from './dollarPlace'
import { rollMs, TAG, type Tell, type Village, type VillageScene } from './dollarVillage'
import { Lens, shapeOf } from './show/solid3d'
import { adjacency, generate, solve, solved, starsFor, tap } from '../lib/dollar'
import { DOLLAR_HOWTO } from '../lib/dollarHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, models] = await open(file)
addModels(buddies); addModels(models)

const LOOKS = { book: DollarBook, flat: DollarDrawn } as const
const run = (s: Village, secs: number, each?: () => void) => { for (let i = 0; i < Math.round(secs * 60); i++) { s.update(1 / 60); each?.() } }
/** What the picture says, with no figures: coins less patches. */
const reads = (s: Village) => s.homes.map(h => h.coins.length - h.patches.length)
/** A page and its village: taps, undo and the end, by the real rules. */
function game(Look: new (s: VillageScene) => Village, edges: VillageScene['edges'], money: readonly number[], calm = false) {
  const adj = adjacency(money.length, edges), at = (log: readonly number[]) => log.reduce((m, v) => tap(m, adj, v), [...money]); let log: number[] = [], more: Partial<VillageScene> = {}
  const scene = (): VillageScene => ({ edges, money: at(log), taps: log.length, by: log.at(-1) ?? null, end: null, ...more })
  const s = new Look(scene()), heard: Tell[] = []; s.pi.calm = calm; s.tell = e => heard.push(e)
  return { s, heard, scene, give: (v: number) => { log = [...log, v]; s.play(scene()) }, undo: () => { log = log.slice(0, -1); s.play(scene()) }, set: (m: Partial<VillageScene>) => { more = { ...more, ...m }; s.play(scene()) }, get money() { return at(log) }, count: (k: Tell['k']) => heard.filter(e => e.k === k).length }
}
const settled = (s: Village, m: readonly number[]) => {
  expect(s.busy).toBe(false); expect(s.homes.map(h => h.m)).toEqual(m); expect(reads(s)).toEqual(m)
  s.homes.forEach(h => { expect(h.coins.length * h.patches.length).toBe(0); expect(Math.round(h.lit)).toBe(h.m >= 0 ? 1 : 0) })
}
const star = (n: number) => Array.from({ length: n - 1 }, (_, i) => [0, i + 1] as const)

describe.each(Object.entries(LOOKS))('the Dollar Game’s village (%s)', (_, Look) => {
  it('ends where the rules say, however fast you tap or undo', () => {
    const r = seeded(5)
    for (const calm of [false, true]) for (let rung = 0; rung < 10; rung++) {
      const b = generate(rung, r), g = game(Look, b.edges, b.money, calm)
      for (let k = 0; k < 16; k++) { if (r() < 0.2) g.undo(); else g.give(Math.floor(r() * b.n)); run(g.s, r() * 0.3) }
      run(g.s, 1.5); settled(g.s, g.money)
    }
  })
  it('undoes in the middle of a roll, and a board handed over whole is simply there', () => {
    const b = generate(5, seeded(9)), g = game(Look, b.edges, b.money); g.give(0); run(g.s, 0.3); expect(g.s.busy).toBe(true); g.undo(); run(g.s, 1); settled(g.s, b.money)
    const c = generate(7, seeded(2)), now: VillageScene = { edges: c.edges, money: c.money, taps: 0, by: null, end: null }; g.s.play(now); run(g.s, 1); settled(g.s, c.money); expect(g.s.edges).toBe(c.edges)
  })
  it('tells each thing once, and only a coin that pays a debt is said to', () => {
    for (const calm of [false, true]) {
      const g = game(Look, [[0, 1], [0, 2], [0, 3]], [1, -1, -2, 0], calm); g.give(0); run(g.s, 2)
      const of = (k: Tell['k']) => g.heard.flatMap(e => (e.k === k && 'v' in e ? [e.v] : []))
      expect(of('leave')).toEqual([0, 0, 0]); expect(of('land')).toEqual([1, 2, 3]); expect(of('free')).toEqual([1]); expect(of('broke')).toEqual([0])
      expect(g.heard.flatMap(e => (e.k === 'land' ? [!!e.paid] : []))).toEqual([true, true, false])
    }
  })
  it('the coins are in when the page thinks so', () => {
    for (const many of [1, 2, 6]) { const g = game(Look, star(many + 1), [9, ...Array<number>(many).fill(0)]); g.give(0); run(g.s, rollMs(many) / 1000 - 0.05); expect(g.s.busy).toBe(true); run(g.s, 0.1); expect(g.s.busy).toBe(false) }
  })
  it('waits for the last coin, then goes dark and dances, in a ring only for three stars', () => {
    for (const calm of [false, true]) for (const stars of [1, 2, 3]) {
      const g = game(Look, star(5), [4, -1, 0, 1, -1], calm), was = g.s.folk.map(f => [f.x, f.z]); g.give(0); g.set({ end: { stars } })
      run(g.s, 4); settled(g.s, [0, 0, 1, 2, 0])
      for (const k of ['dusk', 'dance'] as const) expect(g.count(k)).toBe(1)
      expect(g.count('light')).toBe(5); expect(g.heard.findIndex(e => e.k === 'dusk')).toBeGreaterThan(g.heard.map(e => e.k).lastIndexOf('land')); expect(g.s.dusk).toBeGreaterThan(0.95)
      if (!calm) expect(g.s.folk.slice(1).every((f, i) => Math.hypot(f.x - was[i + 1][0], f.z - was[i + 1][1]) > 0.3)).toBe(stars === 3)
      g.set({ end: null, money: [4, -1, 0, 1, -1], taps: 0, by: null }); run(g.s, 2.5); settled(g.s, [4, -1, 0, 1, -1]); expect(g.s.dusk).toBeLessThan(0.05)
    }
  })
  it('leaves exactly the patches the sum is short by, even with coins on their way', () => {
    for (const calm of [false, true]) for (let i = 0; i < 12; i++) {
      const b = generate(5, seeded(i + 2), undefined, true), g = game(Look, b.edges, b.money, calm), short = -b.money.reduce((a, x) => a + x, 0)
      if (i % 2) { g.give(0); run(g.s, 0.2) } g.set({ end: 'cant' }); run(g.s, 4)
      expect(g.count('sum')).toBe(1); expect(g.s.sum!.patches.filter((_, k) => g.s.inSum(1, k).left)).toHaveLength(short); expect(g.s.sum!.coins.every((_, k) => g.s.inSum(0, k).gone)).toBe(true)
    }
  })
  it('everybody shakes their head at a wrong "Can’t be done", and nothing else changes', () => {
    const g = game(Look, star(5), [1, 0, -1, 2, 0]); run(g.s, 0.5); g.set({ no: 1 }); let most = 0; run(g.s, 0.7, () => { most = Math.max(most, Math.min(...g.s.folk.map(f => Math.abs(f.yaw)))) }); expect(most).toBeGreaterThan(0.15); run(g.s, 1); settled(g.s, [1, 0, -1, 2, 0]); expect(g.heard).toEqual([])
  })
  it('a hint rings and fades exactly whom it is told to', () => {
    const g = game(Look, star(5), [1, 0, -1, 2, 0]); expect([g.s.nudge, g.s.rests]).toEqual([null, null]); g.set({ nudge: 3, rests: 2 }); expect([g.s.nudge, g.s.rests]).toEqual([3, 2]); g.set({ nudge: null, rests: null }); expect([g.s.nudge, g.s.rests]).toEqual([null, null])
  })
  it('rests with reduced motion, and wakes for a tap', () => {
    const g = game(Look, star(5), [1, 0, -1, 2, 0], true); run(g.s, 2); expect(g.s.resting).toBe(true); g.give(1); expect(g.s.resting).toBe(false)
  })
  it('plays How to play to where its script says', () => {
    for (const st of DOLLAR_HOWTO) {
      let s: Village | null = null, stars = 0
      const par = solve(st.start.money, adjacency(st.start.money.length, st.edges))?.par ?? null
      for (const { demo: d, ms } of replay(st).map((x, k) => ({ demo: x.demo, ms: st.frames[k - 1]?.ms ?? 400 }))) {
        if (d.end === 'won') stars = starsFor(d.taps, par, false)
        const scene: VillageScene = { edges: st.edges, money: d.money, taps: d.taps, by: d.give, end: d.end === 'won' ? { stars } : d.end }
        if (s) s.play(scene); else s = new Look(scene)
        run(s, ms / 1000)
      }
      const end = replay(st).at(-1)!.demo; expect(s!.homes.map(h => h.m)).toEqual(end.money); expect(!!s!.done).toBe(end.end === 'won'); expect(!!s!.sum).toBe(end.end === 'cant')
      if (end.end === 'won') { expect(solved(end.money)).toBe(true); expect(s!.done!.stars).toBe(3) }
    }
  })
  it('gives every coin and patch a place of its own, and keeps everybody in the picture', () => {
    for (const n of [4, 5, 6, 7]) {
      const { s } = game(Look, star(n), Array<number>(n).fill(-9)); run(s, 1)
      for (let v = 0; v < n; v++) {
        for (const spot of [(k: number) => s.coin(v, k), (k: number) => s.patch(v, k)]) { const at = Array.from({ length: 9 }, (_, k) => s.spot(spot(k))); at.forEach((a, i) => { expect(Math.min(a.x, a.y)).toBeGreaterThan(0.01); expect(Math.max(a.x, a.y)).toBeLessThan(0.99); at.slice(i + 1).forEach(q => { expect(Math.hypot(a.x - q.x, a.y - q.y)).toBeGreaterThan(0.016) }) }) }
        // The ninth coin still clears the name below it.
        const tag = s.spot(s.tag(v)).y, half = (TAG * s.cam.aspect) / 2; expect(s.spot(s.coin(v, 8)).y + 0.01).toBeLessThan(tag - half); expect(tag + half).toBeLessThan(1)
        const h = s.head(v), foot = s.spot(s.stand(v)); expect(h.y).toBeGreaterThan(0); expect(foot.y).toBeLessThan(1); expect(h.y).toBeLessThan(foot.y)
      }
      // A finger on somebody, their house or their money gets that house's button: it is a quarter of the picture wide, round the door.
      for (let v = 0; v < n; v++) for (const p of [s.spot(s.stand(v)), s.spot(s.coin(v, 4)), s.door(v)]) { const near = s.at.map((_, u) => s.door(u)).map(d => Math.max(Math.abs(d.x - p.x), Math.abs(d.y - p.y))); expect(near.indexOf(Math.min(...near))).toBe(v); expect(near[v]).toBeLessThan(0.12) }
    }
  })
})

describe('the pop-up book', () => {
  const paint = (s: Village, pen: Pen) => { (s as unknown as { world(p: Pen): void }).world(pen) }
  it('is small to download', () => { expect(size).toBeLessThan(150 * 1024) })
  it('draws only what the app ships, and ships only what it draws', () => {
    const seen = new Set<string>(), pen: Pen = { draw: s => { seen.add(s) } }
    for (const calm of [false, true]) for (const end of ['cant', { stars: 2 }, { stars: 3 }] as const) {
      const g = game(DollarBook, star(7), [6, -1, -4, 1, 0, -2, 3], calm), look = () => { paint(g.s, pen) }
      g.set({ nudge: 1 }); run(g.s, 6, look); g.give(0); run(g.s, 1.5, look); g.set({ end }); run(g.s, 4, look)
    }
    for (const x of seen) expect(hasModel(x) || shapeOf(x) !== undefined, x).toBe(true)
    const shipped = (JSON.parse(new TextDecoder().decode(new Uint8Array(models, 4, new DataView(models).getUint32(0, true)))) as { name: string }[]).map(m => m.name)
    expect(shipped.filter(x => !seen.has(x))).toEqual([])
  })
  it('puts its buttons where its camera does', () => {
    const { s } = game(DollarBook, [[0, 1]], [0, 0]), lens = new Lens(); lens.look([...s.cam.at], 0, s.cam.pitch, farOf(s.cam), FOV, s.cam.aspect)
    for (const p of [[0, 0, 0], [1.9, 0.4, -2], [-2, 0, 2.3]] as const) { const a = lens.see(p), b = see(s.cam, p); expect(a.x).toBeCloseTo(b.x, 4); expect(a.y).toBeCloseTo(b.y, 4) }
  })
  it('sinks the house of whoever owes, and stands it up again', () => {
    const g = game(DollarBook, [[0, 1]], [2, -1]), top = (v: number) => g.s.chimney(v)[1]; run(g.s, 1); expect(top(1)).toBeLessThan(top(0) * 0.75); g.give(0); run(g.s, 2); expect(top(1)).toBeCloseTo(top(0), 1)
  })
})
