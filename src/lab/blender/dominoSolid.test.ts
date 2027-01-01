import { describe, expect, it } from 'vitest'
import type { Pen } from '../../components/buddies/body'
import { unpack } from '../../components/buddies/pack'
import { addModels, hasModel } from '../../components/buddies/painter'
import cast from '../../components/buddies/buddies.bin?url&inline'
import { DominoShow, showHeight, type Options } from '../../components/dominoShow'
import { shapeOf, type Mat } from '../../components/show/solid3d'
import { deal, judge, LEVELS, tiling, type Board, type Deal, type Level } from '../../lib/dominoes'
import { seeded } from '../../lib/rng'
import { DominoWorld, type Turned, type World } from './dominoSolid'
import file from './dominoWorlds.bin?url&inline'

// The worlds only paint what DominoShow says; the show has its own tests.

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [bytes, worlds] = await open(file)
addModels(buddies); addModels(worlds)

const KINDS: World[] = ['bed', 'fig']
const board = (l: Level, can: boolean): Deal => { for (let k = 1; ; k++) { const d = deal(l, seeded(k)); if (!!d.tiling === can) return d } }
type Inside = { solids(p: Pen): void; frame(w: number, h: number): Turned; root: Mat; s: number }
const inside = (s: DominoWorld) => s as unknown as Inside
const W = 358
function table(kind: World, b: Board, o: Partial<Options> = {}) {
  const e = new DominoShow({ board: b, tell: () => {}, ...o }), s = new DominoWorld(kind, e), h = showHeight(W, b); s.pi.calm = !!o.calm
  const drawn = () => { const all: { name: string; m: Mat }[] = []; inside(s).frame(W, h); inside(s).solids({ draw: (name, m) => { all.push({ name, m }) } }); return all }
  return { e, s, h, drawn, run: (sec: number, each?: () => void) => { for (let i = 0; i < Math.round(sec * 60); i++) { s.update(1 / 60); each?.() } } }
}
const times = (m: Mat, p: readonly number[]) => [0, 1, 2, 3].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i])
const count = (t: ReturnType<typeof table>, n: string) => t.drawn().filter(d => d.name === n).length

describe.each(KINDS)('Dominoes in Blender: %s', kind => {
  const body = kind === 'bed' ? 'dSoft' : 'dClay'

  it('draws only models that are packed, and comes to rest, through whole games', () => {
    expect(bytes).toBeLessThan(160 * 1024)
    for (const l of LEVELS) for (const calm of [false, true]) {
      const d = board(l, true), t = table(kind, d.board, { calm, line: calm ? 0 : 5, full: () => true }), road = calm ? 0 : count(t, body); let i = 0
      const look = () => { if (i++ % 11 === 0) for (const { name, m } of t.drawn()) { expect(hasModel(name) || shapeOf(name) !== undefined, name).toBe(true); expect([...m].every(Number.isFinite), name).toBe(true) } }
      const all = tiling(d.board)!; all.forEach(([a, b], k) => { t.run(0.3, look); expect(t.e.lay(a, b)).toBe(true); if (k < all.length - 1) { t.run(0.2, look); expect(count(t, body) - road, `${l} ${k}`).toBe(k + 1) } })
      t.run(12, look); expect(t.e.state).toBe('done'); expect(count(t, body + 'Half')).toBe(all.length * 2)
      if (calm) expect(t.s.resting).toBe(true)
    }
  })

  it('paints each square, and the whole ride, just where the show’s camera says', () => {
    for (const l of LEVELS) {
      const d = board(l, true), t = table(kind, d.board, { line: 9 }); let turned = 0
      const same = () => {
        const eye = inside(t.s).frame(W, t.h), lens = eye.lens(inside(t.s).s, W, t.h) as unknown as { vp: Mat }; turned = Math.max(turned, Math.abs(eye.yaw))
        for (const [dx, dy] of [[0, 0], [1, 0.5], [-1, -1]]) for (const z of [0, 0.5]) {
          const x = eye.v.x + dx, y = eye.v.y + dy, q = times(lens.vp, times(inside(t.s).root, [x, z, y])), p = eye.p(x, y, z)
          expect((q[0] / q[3] + 1) * W / 2).toBeCloseTo(p.x, 1); expect((1 - q[1] / q[3]) * t.h / 2).toBeCloseTo(p.y, 1)
        }
      }
      t.run(0.1); same()
      // Nothing is turned while squares can be pressed: a finger in the middle of one means that one.
      const eye = inside(t.s).frame(W, t.h), { w, hole } = d.board; expect(eye.yaw).toBeCloseTo(0, 9)
      hole.forEach((no, i) => { if (no) return; const p = eye.p((i % w) + 0.5, Math.floor(i / w) + 0.5), f = eye.floor(p.x, p.y); expect(Math.floor(f.y) * w + Math.floor(f.x)).toBe(i) })
      for (const [a, b] of tiling(d.board)!) t.e.lay(a, b)
      let i = 0; t.run(12, () => { if (i++ % 7 === 0) same() })
      expect(turned).toBeGreaterThan(0.1)
    }
  })

  it('gives nothing away before the answer: no colours, no counts, and looks the same on a board that can’t be done', () => {
    for (const l of LEVELS) for (const can of [true, false]) {
      const t = table(kind, board(l, can).board), names = new Set<string>(); t.run(4, () => t.drawn().forEach(d => names.add(d.name)))
      for (const no of ['ask', 'bang', 'rope', 'ring', 'plate']) expect(names, no).not.toContain(no)
    }
  })

  it('shows the proof: partners tied, and a ? on each square left over', () => {
    for (const l of LEVELS) {
      const d = board(l, false), t = table(kind, d.board); t.run(0.5); t.e.claim(); t.e.marked = new Set(d.proof!.many); const v = judge(d.board, t.e.marked)!
      t.e.prove(v); t.run(12); expect(count(t, 'rope')).toBe(t.e.links.length); expect(count(t, 'ask')).toBe(t.e.left.size); expect(t.e.left.size).toBeGreaterThan(0)
    }
  })
})
