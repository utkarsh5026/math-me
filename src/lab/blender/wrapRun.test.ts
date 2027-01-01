import { describe, expect, it } from 'vitest'
import { allMoves, apply, generate, LEVELS, shift, solvable, type Axis } from '../../lib/wrap'
import { seeded } from '../../lib/rng'
import { almostRow, almostWon, seat, WrapRun, type Heard } from './wrapRun'

const settle = (r: WrapRun) => { for (let i = 0; i < 400 && r.line; i++) r.update(1 / 60) }
describe('a run of Wrap', () => {
  it('ends on the same board as the rules, however fast you tap', () => {
    for (const wait of [0, 1, 7, 60]) for (const level of LEVELS) {
      const rng = seeded(wait + 3), b = generate(level, rng), r = new WrapRun(b), ms = allMoves(b.n); let t = [...b.tiles]
      for (let i = 0; i < 40 && !r.end; i++) { const m = ms[Math.floor(rng() * ms.length)]; r.push(m.axis, m.index, m.k); t = apply(t, b.n, m); expect(r.tiles).toEqual(t); for (let k = 0; k < wait; k++) r.update(1 / 60) }
      settle(r); expect(r.line).toBeNull(); expect(r.tiles).toEqual(t)
      if (!r.end) { while (r.moves) r.undo(); settle(r); expect(r.tiles).toEqual(b.tiles) }
    }
  })
  it('draws a pulled line where the rules put it, and counts the shorter way round', () => {
    for (const n of [3, 4, 5]) for (const axis of ['row', 'col'] as Axis[]) for (let k = -2 * n; k <= 2 * n; k++) {
      const start = shift(almostWon(n).tiles, n, 'col', 0, 1), r = new WrapRun({ n, tiles: start, par: 2 }); r.drag(axis, 2, k * 0.5); r.drag(axis, 2, k)
      const drawn = Array<number>(n).fill(-1); r.of(axis, 2).forEach((t, i) => { const s = seat(i, k, n); expect(s.back).toBe(0); drawn[Math.round(s.at)] = t })
      r.drop(); settle(r); expect(r.tiles).toEqual(shift(start, n, axis, 2, k)); expect(r.of(axis, 2)).toEqual(drawn); const s = ((k % n) + n) % n; expect(r.moves).toBe(Math.min(s, n - s))
    }
  })
  it('never moves anybody by a jump: at most one is round the back, and both ends of the way round meet the board', () => {
    for (const n of [3, 4, 5]) for (let off = -6; off < 6; off += 0.01) expect(Array.from({ length: n }, (_, i) => seat(i, off, n)).filter(s => s.back > 0).length).toBeLessThanOrEqual(1)
    expect(seat(2, 0.01, 3).back).toBeCloseTo(0.01); expect(seat(0, -0.01, 3).back).toBeCloseTo(0.99)
  })
  it('tells of a finished row once, a win once, and a board that can\'t be done', () => {
    const heard: Heard[] = [], r = new WrapRun(almostRow()); r.on(e => heard.push(e)); const lands = () => heard.flatMap(e => (e.k === 'land' ? [e] : []))
    r.push('row', 1, -1); settle(r); expect(lands()[0]).toMatchObject({ home: [3, 4, 5], lines: [{ axis: 'row', index: 1 }], won: false }); expect(heard.filter(e => e.k === 'ride')).toHaveLength(1)
    r.push('row', 1, 1); r.push('row', 1, -1); settle(r); expect(lands().at(-1)!.lines).toEqual([])
    r.push('row', 2, -1); settle(r); expect(lands().filter(e => e.won)).toHaveLength(1); expect(r.end).toBe('won')
    const w = new WrapRun(almostWon(3)); w.claim(); expect(w.end).toBeNull(); expect(w.claimed).toBe(true)
    const t = [1, 0, 2, 3, 4, 5, 6, 7, 8]; expect(solvable(t, 3)).toBe(false); const c = new WrapRun({ n: 3, tiles: t, par: null }); c.claim(); expect(c.end).toBe('cant')
  })
})
