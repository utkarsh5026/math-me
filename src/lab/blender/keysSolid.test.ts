import { describe, expect, it } from 'vitest'
import { addModels, hasModel, trianglesIn } from '../../components/buddies/painter'
import { unpack } from '../../components/buddies/pack'
import type { Pen } from '../../components/buddies/body'
import type { BuddyShow } from '../../components/buddies/useBuddies'
import { W, type Options } from '../../components/keysShow'
import { spotOf, type Finish, type Mat } from '../../components/show/solid3d'
import { allShut, fresh, generate, LEVELS, makeSolver, spend, tryPair, type Pair } from '../../lib/keys'
import { seeded } from '../../lib/rng'
import cast from '../../components/buddies/buddies.bin?url&inline'
import deep from './keysDeep.bin?url&inline'
import { cells, DeepShow, lockSpots, TALL, type Hung, type KeysSolid } from './keysSolid'

// The sea only paints what the real show says. These tests paint into a
// list instead of a canvas and hold it against the rules and the page.
const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); addModels(unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); return b.byteLength }
const sizes: number[] = []
for (const f of [cast, deep]) sizes.push(await open(f))

it('is small to download', () => { for (const n of sizes.slice(1)) expect(n).toBeLessThan(160 * 1024) })

const WORLDS = [['deep', DeepShow]] as const
const from = () => ({ x: 0, y: 0 })
interface Drawn { s: string; m: Mat; f?: Finish }
const paint = (s: KeysSolid) => { const out: Drawn[] = [], pen: Pen = { draw: (q, m, _c, f) => { out.push({ s: q, m, f }) } }; s.frame(pen); return out }
const run = (s: KeysSolid, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
const hang = (keys: readonly number[], uses: readonly number[], up: readonly number[] = [], state: Hung['state'] = 'idle'): Hung[] => keys.map((v, i) => ({ value: up.includes(i) ? v : null, uses: uses[i], state: up.includes(i) ? state : 'idle' }))
const make = (World: new (o: Options) => KeysSolid, locks: readonly number[], o: Partial<Options> = {}) => new World({ locks, room: 1, prize: 0, ...o })

describe.each(WORLDS)('Keys in Blender: %s', (_, World) => {
  it('whole games: every model is in the files, and the picture stays light enough', () => {
    let most = 0
    for (let seed = 1; seed <= 9; seed++) {
      const rnd = seeded(seed), v = generate(LEVELS[seed % 3], rnd), s = make(World, v.locks, { room: seed, prize: seed % 3, calm: seed % 4 === 0, dark: seed % 2 === 0 }), solver = makeSolver(v.keys, v.locks)
      let uses = fresh(v.keys), shut = allShut(v.locks)
      const look = (sec: number) => { for (let t = 0; t < sec; t += 0.12) { run(s, 0.12); const d = paint(s); for (const q of d) { if (!hasModel(q.s) && !trianglesIn(q.s)) throw new Error(`no model ${q.s}`); expect(q.m.every(Number.isFinite)).toBe(true) } most = Math.max(most, d.reduce((a, q) => a + trianglesIn(q.s), 0)) } }
      s.hung = hang(v.keys, uses, v.keys.map((_k, i) => i)); look(0.5)
      while (shut.length) {
        const { lock, pair } = solver.solve(uses, shut)![0]
        s.hung = hang(v.keys, uses); s.select(lock); s.pick([pair[0]], from); look(0.3); s.pick([...pair], from)
        uses = spend(uses, pair); shut = shut.filter(l => l !== lock); s.hung = hang(v.keys, uses, pair, 'good'); s.good(lock, pair.filter(k => uses[k] === 0), shut.length, 3); look(shut.length ? 0.6 : 3)
      }
      expect([s.door, s.walk]).toEqual([1, 1])
    }
    expect(most).toBeLessThan(200_000)
  })

  it('every lock and key is under its own button, however the eye leans', () => {
    for (const [n, keys] of [[2, 4], [3, 5], [4, 6]] as const) for (const tilt of [null, { x: 1, y: 1 }, { x: -1, y: -1 }]) {
      const s = make(World, Array.from({ length: n }, (_x, i) => 8 + i)); s.hung = hang(Array.from({ length: keys }, (_x, i) => i + 1), fresh(Array(keys).fill(0))); s.tilt = tilt; run(s, 2)
      const d = paint(s), pct = (v: string) => parseFloat(v) / 100
      // A key whole: the middle of its bow and the end of its shaft.
      const bows = d.filter(q => q.s === 'kBow'); expect(bows.length).toBe(keys)
      cells(keys).forEach((c, i) => { for (const [x, y] of [[-42, 0], [-57, 0], [0, 0], [-42, 15], [-42, -15]]) { const p = s.see(spotOf(bows[i].m, x / 62.5, y / 62.5)); expect(Math.abs(p.x - c.x)).toBeLessThanOrEqual(c.w / 2 + 2); expect(Math.abs(p.y - c.y)).toBeLessThanOrEqual(43) ; expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(W) } })
      const dials = d.filter(q => q.s === 'ksDial'); expect(dials.length).toBe(n)
      lockSpots(n).forEach((b, l) => { const p = s.see(spotOf(dials[l].m)); expect(Math.abs(p.x / W - pct(b.left) - pct(b.width) / 2) * W).toBeLessThan(3); expect(Math.abs(p.y / TALL - pct(b.top) - pct(b.height) / 2) * TALL).toBeLessThan(3) })
    }
  })

  it('a key that is face down never has its number drawn, and a right pair looks like a wrong one until the lock answers', () => {
    const keys = [3, 8, 6, 10, 2], locks = [9, 11, 16], A = make(World, locks), B = make(World, locks), pair: Pair = [0, 1]
    const digits = (s: KeysSolid) => paint(s).filter(q => /^kd\d$/.test(q.s)).length, shown = locks.join('').length
    expect(tryPair(keys, 11, pair)).toBe('open')
    for (const s of [A, B]) { s.hung = hang(keys, fresh(keys)); s.select(1); run(s, 1); expect(digits(s)).toBe(shown); s.pick([0], from); run(s, 0.5); expect(digits(s)).toBe(shown); s.pick([...pair], from) }
    A.hung = hang(keys, fresh(keys), pair, 'good'); B.hung = hang(keys, fresh(keys), pair, 'bad'); A.good(1, [], 2); B.bad(1, 11)
    const key = (s: KeysSolid) => paint(s).filter(q => q.s.startsWith('kBow') || q.s.startsWith('kPic') || q.s.startsWith('kd')).map(q => [q.s, ...[...q.m].map(v => v.toFixed(4))])
    for (let t = 0; t < 0.15; t += 1 / 60) { A.update(1 / 60); B.update(1 / 60); expect(key(A)).toEqual(key(B)) }
  })

  it('every use costs a tooth', () => {
    const s = make(World, [5, 9, 11]); s.hung = hang([1, 2, 3, 4, 5], [2, 1, 0, 2, 1]); run(s, 1)
    expect(paint(s).filter(q => q.s === 'kTooth').length).toBe(6)
  })

  // ---------- Pi ----------
  const ready = (locks: readonly number[], sel: number, o: Partial<Options> = {}) => { const s = make(World, locks, { room: 2, ...o }); s.hung = hang([3, 8, 6, 10, 2], fresh(Array(5).fill(0))); s.select(sel); run(s, 1.2); return s }
  const pi = (s: KeysSolid) => { const d = paint(s), a = d.findIndex(q => q.s === 'head'), b = d.findIndex(q => q.s === 'ksPanel'); return d.slice(a, b).map(q => [q.s, ...[...q.m].map(v => v.toFixed(3))]) }

  it('Pi does the same for a right pair as for a wrong one until the lock has answered', () => {
    const A = ready([9, 11, 16], 1), B = ready([9, 11, 16], 1)
    for (const s of [A, B]) { s.pick([0], from); run(s, 0.4); s.pick([0, 1], from) }
    A.good(1, [], 2); A.select(0); B.bad(1, 14)
    for (let t = 0; t < 0.25; t += 1 / 60) { A.update(1 / 60); B.update(1 / 60); expect(pi(A)).toEqual(pi(B)) }
  })

  it('Pi goes to the side of the lock you choose, and never stands in front of one', () => {
    for (const n of [2, 3, 4]) for (let l = 0; l < n; l++) for (const tilt of [null, { x: 1, y: 1 }, { x: -1, y: -1 }]) {
      const s = ready(Array.from({ length: n }, (_x, i) => 8 + i), l); s.tilt = tilt; run(s, 1)
      const box = lockSpots(n).map(b => { const v = (k: string) => parseFloat(k) / 100; return { x0: v(b.left) * W, x1: (v(b.left) + v(b.width)) * W, y0: v(b.top) * TALL, y1: (v(b.top) + v(b.height)) * TALL } })
      const p = s.see([s.pi.feet[0], s.pi.feet[1] + 0.68, s.pi.feet[2]]), wide = 24, tall = 36
      for (const q of box) expect(p.x + wide < q.x0 || p.x - wide > q.x1 || p.y + tall < q.y0 || p.y - tall > q.y1).toBe(true)
    }
  })

  it('the page can tell Pi about less motion, as it does for every game', () => {
    const show: BuddyShow = make(World, [9, 11]); expect(() => { show.pi.calm = true; show.pi.calm = false }).not.toThrow()
  })

  it('Pi drops everything the moment you move, and is back on its spot with less motion asked for', () => {
    const s = ready([9, 11, 16], 0); s.pick([0, 1], from); s.bad(0, 14); run(s, 0.6); expect(s.pi.still).toBe(false)
    s.pick([2], from); run(s, 0.7); expect(s.pi.post).toBe('stand'); expect(['wait']).toContain(s.pi.body.feel)
    const c = ready([9, 11, 16], 0, { calm: true }), home = [...c.pi.feet]; c.pick([0, 1], from); c.good(0, [], 2); c.stuck([1])
    for (let t = 0; t < 5; t += 0.1) { run(c, 0.1); expect(c.pi.feet).toEqual(home) }
  })

  it('Pi rides the wheel once round, and is there in the next room', () => {
    const s = ready([9, 11], 0); s.sync([0]); s.select(0); const home = [...s.pi.feet]; s.pick([0, 1], from); s.good(0, [], 0, 3); const seen = new Set<string>()
    for (let t = 0; t < 4; t += 1 / 60) { s.update(1 / 60); seen.add(s.pi.post) }
    expect([...seen]).toEqual(['stand', 'hit', 'wheel', 'lead']); expect(s.pi.post).toBe('stand'); expect(s.pi.body.feel).toBe('party'); s.pi.feet.forEach((v, i) => expect(v).toBeCloseTo(home[i], 0))
  })
})
