import { describe, expect, it } from 'vitest'
import { allMoves, apply, generate, LEVELS, shift, solvable, solvedBoard, type Axis } from './wrap'
import { seeded } from './rng'
import { seat, WrapRun, type Deal, type Heard } from './wrapRun'

/** One move from a finished row, with another row still to do. */
const almostRow = (): Deal => ({ n: 3, tiles: shift(shift(solvedBoard(3), 3, 'row', 1, 1), 3, 'row', 2, 1), par: 2 })
/** One move from solved. */
const almostWon = (n: number): Deal => ({ n, tiles: shift(solvedBoard(n), n, 'row', 1, 1), par: 1 })
const ears = (r: WrapRun) => { const heard: Heard[] = []; r.on(e => heard.push(e)); return { heard, of: (k: Heard['k']) => heard.filter(e => e.k === k) } }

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
    const w = new WrapRun(almostWon(3)); expect([0, 3, 8].map(t => w.home(t))).toEqual([true, false, true]); w.claim(); expect(w.end).toBeNull(); expect(w.claimed).toBe(true)
    const t = [1, 0, 2, 3, 4, 5, 6, 7, 8]; expect(solvable(t, 3)).toBe(false); const c = new WrapRun({ n: 3, tiles: t, par: null }); c.claim(); expect(c.end).toBe('cant')
  })
  it('plays a move at once with reduced motion, and still says who went round', () => {
    for (const k of [1, -1] as const) { const r = new WrapRun(almostRow(), true), { heard } = ears(r), rider = r.of('col', 0)[k > 0 ? 2 : 0]; r.push('col', 0, k); expect(r.line).toBeNull(); expect(heard.map(e => e.k)).toEqual(['push', 'ride', 'land']); expect(heard[1]).toEqual({ k: 'ride', tile: rider }); r.undo(); expect(r.moves).toBe(0); expect(heard[3]).toEqual({ k: 'push', undo: true }) }
    const r = new WrapRun(almostRow(), true); r.drag('row', 0, 1.2); r.drop(); expect(r.line).toBeNull(); expect(r.moves).toBe(1)
  })
  it('says once that somebody goes down and once that they come up, however the line is moved', () => {
    for (const k of [1, -1] as const) { const r = new WrapRun(almostRow()), { heard } = ears(r), rider = r.of('row', 0)[k > 0 ? 2 : 0]; r.push('row', 0, k); settle(r); expect(heard.filter(e => e.k === 'ride' || e.k === 'out')).toEqual([{ k: 'ride', tile: rider }, { k: 'out', tile: rider }]) }
    // A finger that trembles on the edge says nothing, and one that pulls right round tells of everybody.
    const r = new WrapRun(almostRow()), e = ears(r); for (let i = 0; i < 20; i++) r.drag('row', 0, i % 2 ? 0.05 : 0); expect(e.of('ride')).toEqual([])
    for (let x = 0; x <= 3.001; x += 0.05) r.drag('row', 0, x); expect(e.of('ride').map(x => 'tile' in x && x.tile)).toEqual([2, 1, 0]); expect(e.of('out')).toHaveLength(3)
    r.drop(); settle(r); expect(e.of('dizzy')).toHaveLength(1); expect(e.of('push')).toEqual([]); expect(r.moves).toBe(0)
  })
  it('never swings past its place, even when a fast line is called back', () => {
    // Four squares to go at full speed, then some of them taken back.
    for (let wait = 1; wait < 20; wait++) for (const back of [1, 2, 3]) { const r = new WrapRun(almostRow()); for (let i = 0; i < 4; i++) r.push('row', 0, 1); for (let i = 0; i < wait; i++) r.update(1 / 60); for (let i = 0; i < back; i++) r.undo(); const from = Math.sign(r.line?.off ?? 0); for (let i = 0; i < 200 && r.line; i++) { r.update(1 / 60); expect((r.line?.off ?? 0) * from).toBeGreaterThanOrEqual(0) } expect(r.line).toBeNull(); expect(r.tiles).toEqual(shift(almostRow().tiles, 3, 'row', 0, 4 - back)) }
  })
  it('a grabbed line stays in the hand: no push or undo gets in, and time does not move it', () => {
    const r = new WrapRun(almostRow()), e = ears(r), was = [...r.tiles]; r.drop(); r.drag('row', 0, 0.4); r.push('col', 1, 1); r.undo(); r.update(1); expect(r.line).toMatchObject({ off: 0.4, held: true }); expect(r.tiles).toEqual(was); expect(e.of('dud')).toHaveLength(1)
  })
  it('answers a tap with nothing to do, and a finished board stays as it is', () => {
    let late = 0; const r = new WrapRun(almostWon(3)), e = ears(r), off = r.on(() => { late++ }); r.update(1); off(); r.undo(); expect(late).toBe(0); expect(e.of('dud')).toHaveLength(1); r.push('row', 1, -1); settle(r); const t = [...r.tiles]; r.push('row', 1, 1); r.undo(); r.drag('row', 1, 1); r.claim(); expect(e.of('dud')).toHaveLength(3); expect(r.tiles).toEqual(t); expect(e.of('claim')).toEqual([])
  })
  it('counts the stars, and deals the same board again', () => {
    const won = (n: number, f: (r: WrapRun) => void = () => {}) => { const r = new WrapRun(almostWon(3)); f(r); for (let i = 0; i < n; i++) { r.push('row', 0, 1); r.push('row', 0, -1) } r.push('row', 1, -1); settle(r); expect(r.end).toBe('won'); return r }
    expect([won(0).stars, won(1).stars, won(2).stars]).toEqual([3, 2, 1]); expect(won(0, r => { r.claim() }).stars).toBe(2); expect(won(0, r => { r.helped = true }).stars).toBe(2)
    const c = new WrapRun({ n: 3, tiles: [1, 0, 2, 3, 4, 5, 6, 7, 8], par: null }); c.push('row', 0, 1); settle(c); c.claim(); expect(c.stars).toBe(3)
    const r = won(1, r => { r.claim() }), e = ears(r); r.again(); expect(r).toMatchObject({ tiles: almostWon(3).tiles, moves: 0, end: null, claimed: false, line: null }); r.push('row', 1, -1); settle(r); expect(e.of('land')).toMatchObject([{ won: true, home: [3, 4, 5] }]); expect(r.stars).toBe(3)
  })
})
