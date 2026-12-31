import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack, type Model } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './slideTray.bin?url&inline'
import { shapeOf, type Lens, type Mat } from './show/solid3d'
import { SlideShow, type SlideNoise, type SlideView } from './slideShow'
import { doneRows, isSolved, shuffle, SIZES, slide, solvedBoard, tileFor, type Dir, type Size } from '../lib/slide'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, tray] = await open(file)
addModels(buddies); addModels(tray)

interface Inside { solids(p: Pen): void; aim(a: number): void; lens: Lens; blocks: { v: number; x: number; z: number; y: number; vx: number; vz: number }[]; cell(p: number): readonly [number, number]; hole: number; size: number }
const inside = (s: SlideShow) => s as unknown as Inside
const viewOf = (n: Size, board: number[], more: Partial<SlideView> = {}): SlideView => ({ id: 1, n, board, moves: 0, tells: true, sums: false, newBest: false, ...more })
interface Heard { what: SlideNoise; t: number; k: number }
/** A page and its tray: it answers a finger by the real rules, as Slide.tsx does. */
function game(n: Size, board: number[], more: Partial<SlideView> = {}, calm = false) {
  let view = viewOf(n, board, more), t = 0
  const s = new SlideShow(view, seeded(3)), heard: Heard[] = [], tried: number[] = []
  s.pi.calm = calm; s.on = (what, _, k) => { heard.push({ what, t, k }) }
  const go = (pos: number) => { tried.push(pos); const r = slide(view.board as number[], n, pos); if (r) { view = { ...view, board: r.board, moves: view.moves + r.moved }; s.show(view) } else s.refuse(view.board[pos]) }
  s.onTry = go
  const run = (secs: number, each?: () => void) => { for (let i = 0; i < Math.round(secs * 60); i++) { s.update(1 / 60); t += 1 / 60; each?.() } }
  return { s, heard, tried, go, run, get board() { return view.board as number[] }, set: (v: Partial<SlideView>) => { view = { ...view, ...v }; s.show(view) }, now: () => t }
}
const names = (s: SlideShow) => { const all = new Set<string>(), pics = new Set<string>(); inside(s).solids({ draw: (x, _m, _c, f) => { all.add(x); if (f?.pic) pics.add(f.pic.name) } }); return { all, pics } }
/** How far the worst block is from where the rules say it lies. */
const astray = (s: SlideShow, board: number[]) => Math.max(...inside(s).blocks.map(b => { const [x, z] = inside(s).cell(board.indexOf(b.v)); return Math.hypot(b.x - x, b.z - z, b.y) }))
const centre = (s: SlideShow, p: number, aspect: number) => { const [l, t, r, b] = s.boxOf(p, aspect); return [(l + r) / 2, (t + b) / 2] as const }

describe('Slide’s toy tray', () => {
  it('is small to download', () => { expect(size).toBeLessThan(125 * 1024) })
  it('ends every random game with each block where the rules put it, and draws only what the app ships', () => {
    for (const n of SIZES) for (const calm of [false, true]) {
      const rng = seeded(n), g = game(n, shuffle(rng, n), {}, calm); g.run(1.5)
      for (let i = 0; i < 120; i++) { g.go(Math.floor(rng() * n * n)); g.run(rng() * 0.3) }
      g.run(1.2); expect(astray(g.s, g.board)).toBeLessThan(0.01); expect(inside(g.s).hole).toBe(g.board.indexOf(0))
      for (const x of names(g.s).all) expect(hasModel(x) || shapeOf(x) !== undefined, x).toBe(true)
      if (calm) expect(g.s.resting).toBe(true)
    }
  })
  it('makes a row of three sound like three blocks, one after another', () => {
    const g = game(4, solvedBoard(4)); g.set({ id: 2, board: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0].map((_, i) => (i < 12 ? i + 1 : [14, 13, 15, 0][i - 12])), moves: 1 })
    g.run(1); g.heard.length = 0; const from = g.now(); g.go(12); g.run(1)
    const knocks = g.heard.filter(h => h.what === 'knock' && h.k > 0.3).map(h => h.t - from)
    expect(knocks).toHaveLength(3); knocks.slice(1).forEach((t, i) => { expect(t - knocks[i]).toBeGreaterThan(0.025) }); expect(knocks[2]).toBeLessThan(0.3)
  })
  it('finds the block under a finger on every shape of screen, and its button lies over it', () => {
    for (const n of SIZES) for (const aspect of [0.7, 0.91, 1.3, 2]) {
      const s = new SlideShow(viewOf(n, shuffle(seeded(1), n, 20)))
      for (let p = 0; p < n * n; p++) { const [x, y] = centre(s, p, aspect); expect(s.cellAt(x, y)).toBe(p); expect(Math.min(x, y)).toBeGreaterThan(0); expect(Math.max(x, y)).toBeLessThan(1) }
    }
  })
  it('taps, drags, lets a half-hearted drag spring back, and reads a swipe', () => {
    for (const calm of [false, true]) {
      const g = game(4, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 12, 13, 14, 11, 15], { moves: 1 }, calm), A = 1; g.run(1)
      const drag = (from: number, to: number, k: number) => { const a = centre(g.s, from, A), b = centre(g.s, to, A); let t = 0; g.s.press(...a, t); for (let i = 1; i <= 8; i++) { g.s.drag(a[0] + ((b[0] - a[0]) * k * i) / 8, a[1] + ((b[1] - a[1]) * k * i) / 8, (t += 40)); g.run(0.04) } return g.s.drop(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) }
      expect(drag(11, 10, 0.25)).toBeNull(); g.run(0.6); expect(g.tried).toEqual([]); expect(astray(g.s, g.board)).toBeLessThan(0.01)
      expect(drag(11, 10, 0.8)).toBeNull(); g.run(0.6); expect(g.tried).toEqual([11]); expect(astray(g.s, g.board)).toBeLessThan(0.01)
      // Two at once: the one behind pushes the one in front.
      expect(drag(9, 11, 0.45)).toBeNull(); g.run(0.6); expect(g.tried).toEqual([11, 9]); expect(astray(g.s, g.board)).toBeLessThan(0.01)
      const [x, y] = centre(g.s, 3, A); g.s.press(x, y, 0); g.s.drop(x, y); expect(g.tried).toEqual([11, 9, 3]) // asked for, and turned down
      expect(drag(0, 1, 1)).toBe('right'); expect(drag(7, 3, 1)).toBe('up')
      g.s.press(...centre(g.s, g.board.indexOf(0), A), 0); g.s.drop(...centre(g.s, g.board.indexOf(0), A)); expect(g.tried).toHaveLength(3) // a poke at Pi is no move
    }
  })
  it('never tells in Maths mode that a block is home, unless the values are showing', () => {
    // 15 slides into its place without finishing the row.
    const start = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 13, 0, 15]
    const low = (s: SlideShow) => { const tops: number[] = []; inside(s).solids({ draw: (x, m: Mat) => { if (x === 'core') tops.push(Math.round(m[13] * 1000)) } }); return new Set(tops).size }
    const hidden = game(4, start, { sums: true, tells: false, moves: 1 }), shown = game(4, start, { sums: true, moves: 1 }), plain = game(4, start, { moves: 1 })
    for (const g of [hidden, shown, plain]) { g.run(1); g.heard.length = 0; g.go(15); g.run(1.5) }
    expect(hidden.heard.some(h => h.what === 'home')).toBe(false); expect(low(hidden.s)).toBe(1)
    // 14 blocks weren't home; the one now in the corner's row must differ when it may tell.
    for (const g of [shown, plain]) expect(low(g.s)).toBe(2)
    const { all, pics } = names(hidden.s); expect([...all].some(x => x.startsWith('cut'))).toBe(false); for (let v = 1; v < 16; v++) expect(pics.has(`sum${v}`)).toBe(true)
  })
  it('hops along a finished row, and ends with the last block in and Pi on top, crowned', () => {
    for (const n of SIZES) for (const newBest of [false, true]) {
      let b = solvedBoard(n); const back: Dir[] = ['right', 'down', 'right'], undo: Dir[] = ['left', 'up', 'left']
      for (const d of back) b = slide(b, n, tileFor(b, n, d)!)!.board
      const g = game(n, b, { moves: 1 }); g.run(1)
      for (const d of undo) { g.heard.length = 0; g.set({ newBest }); g.go(tileFor(g.board, n, d)!); g.run(0.5) }
      expect(isSolved(g.board)).toBe(true); g.run(3); const cubes = names(g.s)
      expect(cubes.all.has('hole')).toBe(false); expect(g.s.pi.crown).toBe(true)
      expect(g.heard.filter(h => h.what === 'hop')).toHaveLength((n * n - 1) * (newBest ? 2 : 1) + 1)
      let over = 0; g.s.onOver = () => { over++ }; g.s.press(0.5, 0.5, 0); g.s.drop(0.5, 0.5); expect(over).toBe(1)
      // A new shuffle starts clean.
      g.set({ id: 9, board: shuffle(seeded(2), n), moves: 0 }); g.run(2); expect(g.s.pi.crown).toBe(false); expect(names(g.s).all.has('hole')).toBe(true)
    }
    const g = game(4, [1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8, 13, 14, 15, 12], { moves: 1 }); g.run(1); g.heard.length = 0; expect(doneRows(g.board, 4)).toEqual([]); g.go(15); g.run(1); expect(isSolved(g.board)).toBe(true)
  })
  it('never cuts the tray or Pi off, on any shape of screen, from the deal to the end', () => {
    const corners = new Map<string, [number, number, number][]>(), skip = new Set(['table', 'rings', 'car', 'peg', 'ball', 'star', 'glint', 'orb', 'heart'])
    for (const bin of [buddies, tray]) {
      const len = new DataView(bin).getUint32(0, true); let at = 4 + len
      for (const m of JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, len))) as Model[]) {
        const p = new Int16Array(bin.slice(at, at + m.verts * 16)), all: [number, number, number][] = []
        for (let i = 0; i < m.verts; i += 9) all.push([0, 1, 2].map(k => (p[i * 8 + k] / 32767) * m.half + m.mid[k]) as [number, number, number])
        corners.set(m.name, all); at += m.verts * 16 + Math.ceil((m.tris * 6) / 4) * 4
      }
    }
    for (const n of SIZES) {
      let b = solvedBoard(n); for (const d of ['down', 'down', 'right'] as const) b = slide(b, n, tileFor(b, n, d)!)!.board
      const g = game(n, b, { moves: 1 }); let worst = -1, who = ''
      const look = () => { for (const a of [358 / 394, 328 / 361, 288 / 317, 344 / 480, 1.2, 1.8]) { inside(g.s).aim(a); inside(g.s).solids({ draw: (x, m: Mat) => { if (skip.has(x) || (x === 'core' && m[13] > 0.5)) return; /* dropping in from above */ for (const [px, py, pz] of corners.get(x) ?? []) { const q = inside(g.s).lens.see([m[0] * px + m[4] * py + m[8] * pz + m[12], m[1] * px + m[5] * py + m[9] * pz + m[13], m[2] * px + m[6] * py + m[10] * pz + m[14]]), out = Math.max(-q.x, q.x - 1, -q.y, q.y - 1); if (out > worst) { worst = out; who = `${x} on ${n} at ${a.toFixed(2)}` } } } }) } }
      g.run(0.6); look(); for (const d of ['left', 'up', 'up'] as const) { g.go(tileFor(g.board, n, d)!); for (let i = 0; i < 4; i++) { g.run(0.07); look() } }
      for (let i = 0; i < 24; i++) { g.run(0.14); look() }
      expect(isSolved(g.board)).toBe(true); expect(worst, who).toBeLessThan(0)
    }
  })
})
