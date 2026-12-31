import { describe, expect, it } from 'vitest'
import { deal, fits, judge, LEVELS, nbrs, squares, type Board, type Domino } from '../lib/dominoes'
import { DOMINOES_HOWTO, fromRows } from '../lib/dominoesHowto'
import { LEAD_MS, replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { DominoShow, LINE_MAX, showHeight, type Options, type Tell } from './dominoShow'

// The show stands dominoes up, drops them and knocks a whole line over, but
// the rules decide where each one lies. These tests play whole boards with no
// canvas and hold every domino on screen against src/lib/dominoes.ts.

const show = (board: Board, o: Omit<Options, 'board' | 'tell'> = {}) => {
  const told: Tell[] = [], s = new DominoShow({ board, ...o, tell: e => told.push(e) })
  return { s, told, run: (secs: number) => { for (let t = 0; t < secs; t += 1 / 60) s.update(1 / 60) }, count: (k: Tell['k']) => told.filter(e => e.k === k).length }
}
const good = (level: (typeof LEVELS)[number], seed: number) => { for (let k = seed * 100; ; k++) { const d = deal(level, seeded(k)); if (d.tiling) return { board: d.board, tiling: d.tiling } } }
/** Every domino lies flat over its two squares and nothing is still moving. */
function lies(s: DominoShow, want: readonly Domino[]) {
  expect(s.tiles.map(t => [t.a, t.b])).toEqual(want)
  for (const t of s.tiles) {
    const m = (i: number) => [(i % s.board.w) + 0.5, Math.floor(i / s.board.w) + 0.5], [ax, ay] = m(t.a), [bx, by] = m(t.b)
    expect(Math.hypot(t.p.x + Math.cos(t.p.a) * 1.08 - (ax + bx) / 2, t.p.y + Math.sin(t.p.a) * 1.08 - (ay + by) / 2)).toBeLessThan(0.05)
    expect(Math.abs(t.p.t - Math.PI / 2) + Math.abs(t.p.z) + t.h + t.dur + Math.abs(t.p.k - 1)).toBeLessThan(0.02)
  }
}
type Inside = { eye(): { p(x: number, y: number): { x: number; y: number } }; leaving: unknown[] }
const inside = (s: DominoShow) => s as unknown as Inside
const px = (s: DominoShow, x: number, y: number) => { const p = inside(s).eye().p(x, y); return [p.x, p.y] as const }
const mid = (s: DominoShow, i: number) => px(s, (i % s.board.w) + 0.5, Math.floor(i / s.board.w) + 0.5)

describe('Dominoes: the show', () => {
  it('knocks every one down by the one before, rings once, and lies back where the rules say', () => {
    for (const line of [0, 21, LINE_MAX]) for (const level of LEVELS) for (let k = 1; k <= 4; k++) {
      const { board, tiling } = good(level, k), { s, told, run, count } = show(board, { line, full: () => k % 2 === 0 })
      for (const [a, b] of tiling) expect(s.lay(a, b)).toBe(true)
      expect(count('covered')).toBe(1)
      run(11)
      const n = tiling.length + line
      expect(told.flatMap(e => (e.k === 'tip' ? [e.n] : []))).toEqual(Array.from({ length: n - 1 }, (_, i) => i + 1))
      for (const once of ['covered', 'wake', 'lean', 'bell', 'paint', 'done'] as const) expect(count(once), `${level} ${once}`).toBe(1)
      expect(told.find(e => e.k === 'bell')).toEqual({ k: 'bell', full: k % 2 === 0 })
      expect(s.state).toBe('done'); lies(s, tiling)
    }
  })

  it('has no run with reduced motion, but says the same words, and comes to rest', () => {
    for (const level of LEVELS) {
      const { board, tiling } = good(level, 1), { s, run, count } = show(board, { calm: true, line: 9 })
      for (const [a, b] of tiling) s.lay(a, b)
      run(3)
      expect([count('covered'), count('paint'), count('done'), count('tip'), count('bell')]).toEqual([1, 1, 1, 0, 0])
      lies(s, tiling); expect(s.resting).toBe(true)
    }
  })

  it('drops none when they are laid and lifted as fast as you like', () => {
    const dice = seeded(9)
    for (const calm of [false, true]) {
      const { board } = good('Hard', 3), { s, run, count } = show(board, { calm, line: 5 }), want: Domino[] = [], cells = squares(board)
      for (let k = 0; k < 500; k++) {
        const a = cells[Math.floor(dice() * cells.length)], on = s.tiles.find(t => t.a === a || t.b === a)
        if (on) { s.lift(on); want.splice(want.findIndex(d => d[0] === on.a), 1) }
        else { const b = nbrs(board, a, s.open)[0]; if (b !== undefined && s.covered < cells.length - 2) { expect(fits(board, a, b, s.open)).toBe(true); s.lay(a, b); want.push([a, b]) } }
        // The state is right at once, before anything has moved.
        expect(s.now().laid).toEqual(want)
        if (dice() < 0.4) run(dice() * 0.1)
      }
      run(1.5); lies(s, want); expect(inside(s).leaving).toHaveLength(0); expect(count('covered')).toBe(0)
    }
  })

  it('can be cut short at any moment and still ends in the same place', () => {
    const { board, tiling } = good('Easy', 2)
    for (let t = 0; t < 8; t += 0.3) {
      const { s, run, count } = show(board, { line: 14 })
      for (const [a, b] of tiling) s.lay(a, b)
      run(t); s.skip()
      // A finger still busy laying the last one doesn't cut the show short.
      if (t < 0.4) expect(s.state).toBe('show')
      run(0.6); s.skip(); run(2)
      expect(s.state).toBe('done'); expect(count('done')).toBe(1); lies(s, tiling)
    }
  })

  it('counts as the rules do, and gives the dominoes back after a wrong area', () => {
    const b = fromRows(['#.#.', '....', '..#.', '...#'])
    for (const calm of [false, true]) for (const cut of [0, 1, 2.5]) {
      const r = show(b, { calm })
      r.s.lay(4, 5); r.s.claim(); r.run(1); r.s.markAll()
      const v = judge(b, r.s.marked)!
      r.s.prove(v); if (cut) { r.run(cut); r.s.skip() } r.run(8)
      expect(r.told.filter(e => e.k === 'verdict')).toEqual([{ k: 'verdict', proves: true }]); expect(r.s.state).toBe('done')
      if (!cut) { expect(r.count('count')).toBe(Math.max(v.many.length, v.few.length)); expect(r.told.filter(e => e.k === 'count' && e.over)).toHaveLength(v.many.length - v.few.length) }
      const w = show(b, { calm })
      w.s.lay(4, 5); w.s.claim(); w.run(1); w.s.tap(14); w.s.prove(judge(b, w.s.marked)!); if (cut) { w.run(cut); w.s.skip() } w.run(6)
      expect(w.told.slice(-2)).toEqual([{ k: 'verdict', proves: false }, { k: 'back' }]); expect(w.s.state).toBe('play'); lies(w.s, [[4, 5]])
    }
  })

  it('puts the tray back however quickly you change your mind', () => {
    const { board, tiling } = good('Hard', 1), some = tiling.slice(0, -2)
    for (const wait of [0, 0.05, 0.2]) {
      const { s, run } = show(board)
      for (const [a, b] of some) s.lay(a, b)
      s.claim(); run(wait); s.back(); s.lift(s.tiles[s.tiles.length - 1]); run(2)
      lies(s, some.slice(0, -1)); expect(inside(s).leaving).toHaveLength(0)
    }
  })

  it('takes a press on a square to mean that square, by finger, and puts its button there', () => {
    for (const level of LEVELS) for (const top of [false, true]) {
      const { board } = good(level, 4), { s, run } = show(board), size = s as unknown as { H: number }
      size.H = showHeight(360, board)
      if (top) s.claim()
      run(1)
      squares(board).forEach(i => {
        expect(s.cellAt(...mid(s, i))).toBe(i)
        const q = DominoShow.spot(board, i, top), n = (v: string) => parseFloat(v) / 100
        expect(s.cellAt((n(q.left) + n(q.width) / 2) * 360, (n(q.top) + n(q.height) / 2) * size.H)).toBe(i)
        // On a phone 390 wide (358 of canvas) every square is a real target.
        expect(Math.min(n(q.width) * 358, n(q.height) * showHeight(358, board))).toBeGreaterThan(41)
      })
    }
  })

  it('lays by dragging and by two taps, and lifts by a tap that ends where it began', () => {
    const { s, run } = show(fromRows(['...', '...']))
    run(0.1)
    s.down(...mid(s, 0)); expect(s.now().held).toBe(0); s.move(...mid(s, 1)); s.up(...mid(s, 1)); expect(s.now().laid).toEqual([[0, 1]])
    s.down(...mid(s, 3)); s.up(...mid(s, 3)); s.down(...mid(s, 4)); s.up(...mid(s, 4)); expect(s.now().laid).toEqual([[0, 1], [3, 4]])
    s.down(...mid(s, 0)); s.up(...mid(s, 5)); expect(s.tiles).toHaveLength(2)
    s.down(...mid(s, 0)); s.drop(); expect(s.tiles).toHaveLength(2)
    s.down(...mid(s, 0)); s.up(...mid(s, 1)); run(1); lies(s, [[3, 4]])
    // The keyboard plays the same moves.
    s.tap(1); s.tap(2); run(1); lies(s, [[3, 4], [1, 2]]); s.tap(2); run(1); lies(s, [[3, 4]])
  })

  it('says so for every press that can’t work, and changes nothing', () => {
    for (const calm of [false, true]) {
      const { s, told, run } = show(fromRows(['..', '.#']), { calm })
      run(0.1)
      s.down(...mid(s, 3)); s.up(); expect(told.at(-1)?.k).toBe('hole')
      s.tap(3); expect(told.at(-1)?.k).toBe('hole')
      s.down(...mid(s, 1)); s.move(...px(s, 1.99, 0.5)); expect(told.at(-1)?.k).toBe('block')
      s.move(...px(s, 1.5, 1.4)); expect(told.at(-1)?.k).toBe('block'); s.up()
      expect(s.lay(0, 3)).toBe(false); expect(s.tiles).toHaveLength(0)
    }
  })

  it('tells a square with no partner once, and never before the rules know it', () => {
    const { s, run, count } = show(fromRows(['...', '...']))
    s.lay(1, 2); s.lay(3, 4); expect(s.now().stuck).toBe(true); run(1); expect(count('stuck')).toBe(1)
    s.lift(s.tiles[1]); expect(s.now().stuck).toBe(false)
  })

  it('plays How to play to where its script ends', () => {
    for (const step of DOMINOES_HOWTO) {
      const { s, run, count } = show(fromRows(step.rows)), shots = replay(step)
      run(LEAD_MS / 1000)
      step.frames.forEach((f, i) => { s.follow(shots[i].demo, shots[i + 1].demo); expect(s.now().laid).toEqual(shots[i + 1].demo.placed); run(f.ms / 1000) })
      const end = shots.at(-1)!.demo
      expect(count('done')).toBe(end.won ? 1 : 0); expect(count('verdict')).toBe(end.proved ? 1 : 0)
      expect(s.state).toBe(end.won || end.proved ? 'done' : 'play')
    }
  })
})
