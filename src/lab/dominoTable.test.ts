import { describe, expect, it } from 'vitest'
import { deal, fits, judge, LEVELS, nbrs, squares, type Domino } from '../lib/dominoes'
import { fromRows } from '../lib/dominoesHowto'
import { seeded } from '../lib/rng'
import { DominoTable, type Look, type Tell } from './dominoTable'

const LOOKS: Look[] = ['table', 'flat', 'run']
const show = (b: Parameters<typeof judge>[0], look: Look, calm = false) => { const told: Tell[] = [], s = new DominoTable(b, look, look === 'run' ? 21 : 0, e => told.push(e)); s.calm = calm; return { s, told, run: (secs: number) => { for (let t = 0; t < secs; t += 1 / 60) s.update(1 / 60) } } }
const good = (level: (typeof LEVELS)[number], seed: number) => { for (let k = seed * 100; ; k++) { const d = deal(level, seeded(k)); if (d.tiling) return { board: d.board, tiling: d.tiling } } }
const at = (s: DominoTable) => s.tiles.map(t => { const m = (i: number) => [(i % s.board.w) + 0.5, Math.floor(i / s.board.w) + 0.5], [ax, ay] = m(t.a), [bx, by] = m(t.b), x = t.p.x + Math.cos(t.p.a) * 1.08, y = t.p.y + Math.sin(t.p.a) * 1.08; return Math.hypot(x - (ax + bx) / 2, y - (ay + by) / 2) + Math.abs(t.p.t - Math.PI / 2) + Math.abs(t.p.z) + t.h })

describe('dominoes on a table', () => {
  it('knocks every one down by the one before, rings once, and lies back where the rules say', () => {
    for (const look of LOOKS) for (const level of LEVELS) for (let k = 1; k <= 6; k++) {
      const { board, tiling } = good(level, k), { s, told, run } = show(board, look)
      for (const [a, b] of tiling) expect(s.lay(a, b)).toBe(true)
      run(10)
      const n = tiling.length + (look === 'run' ? 21 : 0)
      expect(told.flatMap(e => (e.k === 'tip' ? [e.n] : []))).toEqual(Array.from({ length: n - 1 }, (_, i) => i + 1))
      for (const once of ['covered', 'wake', 'lean', 'bell', 'paint', 'done']) expect(told.filter(e => e.k === once), `${look} ${level} ${once}`).toHaveLength(1)
      expect(s.state).toBe('done'); for (const d of at(s)) expect(d).toBeLessThan(0.05)
    }
  })
  it('drops none when they are laid and lifted as fast as you like', () => {
    const dice = seeded(9)
    for (const look of LOOKS) for (const calm of [false, true]) {
      const { board } = good('Hard', 3), { s, told, run } = show(board, look, calm), want: Domino[] = [], cells = squares(board)
      for (let k = 0; k < 400; k++) {
        const a = cells[Math.floor(dice() * cells.length)], on = s.tiles.find(t => t.a === a || t.b === a)
        if (on) { s.lift(on); want.splice(want.findIndex(d => d[0] === on.a), 1) } else { const b = nbrs(board, a, s.open)[0]; if (b !== undefined && s.covered < cells.length - 2) { expect(fits(board, a, b, s.open)).toBe(true); s.lay(a, b); want.push([a, b]) } }
        if (dice() < 0.4) run(dice() * 0.1)
      }
      expect(s.tiles.map(t => [t.a, t.b])).toEqual(want); run(1.5)
      for (const d of at(s)) expect(d).toBeLessThan(0.05)
      expect(told.some(e => e.k === 'covered')).toBe(false)
    }
  })
  it('can be cut short at any moment and still ends in the same place', () => {
    for (const look of LOOKS) for (let t = 0; t < 7; t += 0.35) {
      const { board, tiling } = good('Easy', 2), { s, told, run } = show(board, look)
      for (const [a, b] of tiling) s.lay(a, b)
      run(t); s.skip(); run(2)
      expect(s.state).toBe('done'); expect(told.filter(e => e.k === 'done')).toHaveLength(1)
      for (const d of at(s)) expect(d).toBeLessThan(0.05)
    }
  })
  it('counts as the rules do, and gives the dominoes back after a wrong area', () => {
    const b = fromRows(['#.#.', '....', '..#.', '...#']), { s, told, run } = show(b, 'table')
    s.lay(4, 5); s.claim(); run(1); s.markAll(); s.prove(judge(b, s.marked)!); run(8)
    expect(told.filter(e => e.k === 'verdict')).toEqual([{ k: 'verdict', proves: true }]); expect(s.state).toBe('done')
    const w = show(b, 'table'); w.s.lay(4, 5); w.s.claim(); w.run(1); w.s.marked.add(14); w.s.prove(judge(b, w.s.marked)!); w.run(6)
    expect(w.told.at(-1)).toEqual({ k: 'verdict', proves: false }); expect(w.s.state).toBe('play'); for (const d of at(w.s)) expect(d).toBeLessThan(0.05)
  })
  it('says so for every press that can’t work, and changes nothing', () => {
    const b = fromRows(['..', '.#']), { s, told, run } = show(b, 'table'), px = (x: number, y: number) => s['eye']().p(x, y), c = {} as CanvasRenderingContext2D
    void c; run(0.1)
    const hole = px(1.5, 1.5), one = px(1.5, 0.5), off = px(1.99, 0.5), down = px(1.5, 1.4)
    s.down(hole.x, hole.y); s.up(); expect(told.at(-1)?.k).toBe('hole')
    s.down(one.x, one.y); s.move(off.x, off.y); expect(told.at(-1)?.k).toBe('block'); s.move(down.x, down.y); expect(told.at(-1)?.k).toBe('block'); s.up()
    expect(s.tiles).toHaveLength(0)
  })
})
