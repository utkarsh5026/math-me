import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack, type Model } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './pancakePicnic.bin?url&inline'
import { aim, boxOn, picnicShape, rowOn } from './pancakePlace'
import { PancakePicnic } from './pancakePicnic'
import { PancakeShow, type Options, type Tell } from './pancakeShow'
import { Lens, shapeOf, type Mat } from './show/solid3d'
import { flip, generate, LEVELS, solve } from '../lib/pancakes'
import { seeded } from '../lib/rng'

// The picnic only paints what the show says. What the show does is tested in
// pancakeShow.test.ts, on the flying spatula too.

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, picnic] = await open(file)
addModels(buddies); addModels(picnic)

const up = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const inside = (s: PancakePicnic) => s as unknown as { solids(p: Pen): void; frame(w: number, h: number): void; lens: Lens; ride: { out: number } }
function table(stack: readonly number[], o: Partial<Options> & { calm?: boolean } = {}) {
  const told: Tell[] = [], e = new PancakeShow({ stack, goal: up(stack.length), par: 99, stars: () => 3, quick: true, ...o, tell: t => told.push(t) }), s = new PancakePicnic(e)
  s.pi.calm = !!o.calm
  return { e, s, told, run: (sec: number, each?: () => void) => { for (let i = 0; i < Math.round(sec * 60); i++) { s.update(1 / 60); each?.() } } }
}
const drawn = (s: PancakePicnic) => { const all: { name: string; m: Mat }[] = []; inside(s).solids({ draw: (name, m) => { all.push({ name, m }) } }); return all }
/** A stack one flip from sorted. */
const nearly = (n: number) => flip(up(n), n - 1)
const SCREENS = [270, 300, 358, 460]

describe('Pancakes’ picnic', () => {
  it('is small to download', () => { expect(size).toBeLessThan(130 * 1024) })

  it('draws only what the app ships, and every number once it lies still, through whole games', () => {
    for (const [seed, l] of LEVELS.entries()) for (const calm of [false, true]) {
      const b = generate(l, seeded(seed + 3)), t = table(b.stack, { calm, quick: false }), look = () => { for (const { name } of drawn(t.s)) expect(hasModel(name) || shapeOf(name) !== undefined, name).toBe(true) }
      inside(t.s).frame(358, 358 * picnicShape(b.stack.length))
      let i = 0; const now = () => { if (i++ % 9 === 0) look() }
      t.run(2.5, now)
      for (const k of solve(b.stack)) { t.e.lift(k); t.run(0.3, now); t.e.go(k); t.run(1.6, now); const names = drawn(t.s).map(d => d.name); if (t.e.state === 'play') for (const v of b.stack) expect(names, `${v}`).toContain(`choc${v}`) }
      expect(t.e.state).toBe('sorted'); t.run(9, now)
      const names = drawn(t.s).map(d => d.name); for (const x of ['butter', 'strawberry', 'blueberry', 'pool', 'run']) expect(names, x).toContain(x)
      expect(names).not.toContain('ride') // Pi has got off it.
      if (calm) expect(t.s.resting).toBe(true)
    }
  })

  it('slips them off from the top, and the first to go lands lowest', () => {
    for (const n of [5, 6, 7, 9]) for (let k = 1; k < n; k++) {
      const stack = [...up(n)].reverse(), t = table(stack, { goal: [0] }), moved = stack.slice(0, k + 1), landed: number[] = []; let high = 0
      t.told.length = 0; t.e.go(k)
      t.run(1.4, () => { for (const v of moved) { const b = t.e.body.get(v)!; high = Math.max(high, b.z); if (!b.fl && !landed.includes(v)) landed.push(v) } })
      expect(landed).toEqual(moved)
      expect(t.told.filter(e => e.k === 'tuck').map(e => (e as { i: number }).i)).toEqual(moved.map((_, i) => i))
      const z = moved.map(v => t.e.body.get(v)!.z); for (let i = 1; i <= k; i++) expect(z[i]).toBeGreaterThan(z[i - 1])
      expect(high).toBeLessThan(0.2 + (n + k + 3) * t.e.T)
    }
  })

  it('takes over from the flat picture in the middle of a flip, and the stack still ends right', () => {
    for (let at = 0; at < 60; at += 4) {
      const b = generate('Easy', seeded(at + 1)), e = new PancakeShow({ stack: b.stack, goal: up(b.stack.length), par: 99, stars: () => 3 })
      for (let i = 0; i < 90; i++) e.update(1 / 60)
      e.go(4); for (let i = 0; i < at; i++) e.update(1 / 60)
      const s = new PancakePicnic(e); for (let i = 0; i < 360; i++) s.update(1 / 60)
      const want = flip(b.stack, 4); expect(e.stack).toEqual(want)
      want.forEach((v, j) => { const q = e.body.get(v)!; expect(q.fl).toBeNull(); expect(q.z).toBeCloseTo(0.2 + (want.length - 1 - j) * e.T, 1) })
    }
  })

  it('every spot down the stack is a pancake, in order with no holes, and each number is its own', () => {
    for (const [i, l] of LEVELS.entries()) for (let seed = 1; seed <= 12; seed++) {
      const { stack } = generate(l, seeded(seed * 7 + i)), n = stack.length, t = table(stack, { calm: true })
      for (const w of SCREENS) {
        const h = w * picnicShape(n), lens = new Lens(), row = (x: number, y: number) => t.s.rowAt(x, y); inside(t.s).frame(w, h); aim(lens, n, w / h)
        const mid = lens.see([0, 0.7, 0.7]).x * w, seen: number[] = []; let last: number | null = null, ended = false
        for (let y = 0; y < h; y++) { const k = row(mid, y); if (k === null) ended ||= last !== null; else { expect(ended, 'a hole').toBe(false); if (k !== last) seen.push(k); last = k } }
        expect(seen).toEqual(stack.map((_, j) => j)); expect(row(mid, 2)).toBeNull(); expect(row(mid, h - 1)).toBeNull(); expect(row(w - 3, h / 2)).toBeNull()
        t.run(0.1); let found = 0
        for (const { name, m } of drawn(t.s)) if (name.startsWith('choc')) { const p = lens.see([m[12], m[13], m[14]]); expect(stack[row(p.x * w, p.y * h)!], name).toBe(+name.slice(4)); found++ }
        expect(found).toBe(n)
      }
    }
  })

  it('means the same pancake while a flip is in the air and the camera has stepped back', () => {
    const { stack } = generate('Hard', seeded(5)), t = table(stack), w = 358, h = w * picnicShape(9), at = stack.map((_, j) => { const b = boxOn(stack, j); return [((b.left + b.width / 2) / 100) * w, ((b.top + b.height / 2) / 100) * h] as const }); let back = 1
    t.s.update(0.02); t.e.go(8)
    // The stack is the new one at once; the places stay put. Its widths differ, so ask at the middle of each.
    t.run(1.3, () => { inside(t.s).frame(w, h); back = Math.min(back, t.e.zoom); stack.forEach((_, j) => { const b = boxOn(t.e.stack, j); expect(t.s.rowAt(at[j][0], ((b.top + b.height / 2) / 100) * h)).toBe(j) }) })
    expect(back).toBeLessThan(0.95)
  })

  it('lays each button over its pancake', () => {
    for (const n of [4, 5, 6, 7, 9]) {
      const stack = flip(up(n), 3), w = 358, h = w * picnicShape(n), lens = new Lens(); aim(lens, n, w / h); let last = 0
      stack.forEach((_, j) => { const b = boxOn(stack, j); expect(b.top).toBeGreaterThanOrEqual(last - 1e-6); expect(b.height * h / 100).toBeGreaterThan(14); last = b.top + b.height; expect(rowOn(lens, stack, ((b.left + b.width / 2) / 100) * w, ((b.top + b.height / 2) / 100) * h, w, h)).toBe(j) })
      expect(last).toBeLessThan(100)
    }
  })

  it('never cuts off a pancake or Pi, on any shape of screen, from the deal to the end', () => {
    const corners = new Map<string, [number, number, number][]>(), keep = /^(cake|choc\d|toque|head|foot|hood|ride|goldPi|slate)$/
    for (const b of [buddies, picnic]) {
      const len = new DataView(b).getUint32(0, true); let at = 4 + len
      for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, len))) as Model[]) {
        const p = new Int16Array(b.slice(at, at + m.verts * 16)), all: [number, number, number][] = []
        for (let i = 0; i < m.verts; i += 9) all.push([0, 1, 2].map(k => (p[i * 8 + k] / 32767) * m.half + m.mid[k]) as [number, number, number])
        corners.set(m.name, all); at += m.verts * 16 + Math.ceil((m.tris * 6) / 4) * 4
      }
    }
    for (const n of [5, 7, 9]) {
      const t = table(nearly(n), { par: 1 }); let worst = -1, who = '', i = 0
      const look = () => {
        if (i++ % 6) return
        for (const w of SCREENS) {
          inside(t.s).frame(w, w * picnicShape(n)); const away = t.e.cheer // the empty spatula flies off, and swung away behind it needs no room
          for (const { name, m } of drawn(t.s)) {
            if (!keep.test(name) || (name === 'ride' && (away || inside(t.s).ride.out > 0.3))) continue
            for (const [px, py, pz] of corners.get(name) ?? []) { const q = inside(t.s).lens.see([m[0] * px + m[4] * py + m[8] * pz + m[12], m[1] * px + m[5] * py + m[9] * pz + m[13], m[2] * px + m[6] * py + m[10] * pz + m[14]]), out = Math.max(-q.x, q.x - 1, -q.y, q.y - 1); if (out > worst) { worst = out; who = `${name}, ${n} pancakes, ${i} frames in` } }
          }
        }
      }
      for (let k = 1; k < n; k++) { t.e.lift(k); t.run(0.5, look) }
      t.e.go(n - 1); t.run(10, look)
      expect(t.e.state).toBe('sorted'); expect(worst, who).toBeLessThan(0)
    }
  })
})
