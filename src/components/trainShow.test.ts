import { describe, expect, it } from 'vitest'
import { expected, makeDigits, type Dir } from '../lib/memory'
import { MEMORY_HOWTO } from '../lib/memoryHowto'
import { replay } from '../lib/howto'
import { spans, upFor } from '../lib/memoryTime'
import { seeded } from '../lib/rng'
import { BOARD_Z, DIGIT, WIDE } from './trainArt'
import { SHOWN_PX, TrainShow, type Options, type Tell } from './trainShow'

// The train stages the digits and the answer; the rules and the clock decide
// them. These tests play whole rounds with no canvas and hold what is on the
// boards against src/lib/memory.ts and src/lib/memoryTime.ts.

const DIRS: Dir[] = ['forward', 'backward', 'chunks']
const DT = 1 / 120
function make(seq: string, dir: Dir, o: Options = {}) { const told: Tell[] = [], s = new TrainShow({ ...o, tell: e => told.push(e) }); s.round(seq, dir); return { s, told } }
const run = (s: TrainShow, secs: number, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) s.update(dt) }
/** Lets the digits ride past, so the player can type. */
function pass(s: TrainShow) { for (let i = 0; s.phase === 'show'; i++) { if (i > 9999) throw new Error('it never ends'); s.update(1 / 60) } return s }
const play = (seq: string, dir: Dir, o: Options = {}) => { const p = make(seq, dir, o); pass(p.s); return p }
/** What can be read on the boards, from left to right. */
const row = (s: TrainShow) => [...s.seq].map((_, i) => ({ x: s.place(i).x, face: s.face(i) })).filter(w => w.face && w.face.open >= 0.5).sort((a, b) => a.x - b.x).map(w => w.face!.digit).join('')
const wrongs = (seq: string, by = 1) => [...seq].map(d => String((+d + by) % 10)).join('')

describe('the digits riding past', () => {
  it('can each be read for as long as they always could, standing still in the middle', () => {
    for (const calm of [false, true]) for (const dir of DIRS) for (const n of [4, 5, 7, 9]) {
      const seq = makeDigits(n, seeded(n)), { s, told } = make(seq, dir, { calm }), ms = [...seq].map(() => 0), stood: (number | undefined)[] = []
      while (s.phase === 'show' || s.ms < 100) {
        const up = [...seq].map((_, i) => i).filter(i => (s.face(i)?.open ?? 0) >= 0.5)
        for (const i of up) {
          ms[i] += DT * 1000
          expect(s.face(i)!.digit).toBe(seq[i])
          // Only the blind's own first and last blink may move: 50 ms, in which the board is less than half open after `off`.
          const p = s.place(i), w = spans(n, dir)[i]
          if (s.phase === 'show' && s.ms < w.off) { expect(p.x).toBe(stood[i] ??= p.x); expect(p.hop + p.tip).toBe(0) }
        }
        if (dir !== 'chunks') { expect(up.length).toBeLessThanOrEqual(1); if (up.length && s.phase === 'show' && s.ms < spans(n, dir)[up[0]].off) expect(s.place(up[0]).x).toBeCloseTo(0, 9) }
        else for (const i of up) expect(Math.floor(i / 3)).toBe(Math.floor(up[0] / 3))
        s.update(DT)
      }
      ms.forEach((t, i) => expect(Math.abs(t - upFor(i, n, dir)), `${dir}, digit ${i + 1} of ${n}`).toBeLessThan(2 * DT * 1000 + 0.01))
      expect(told.filter(e => e.k === 'digit').map(e => e.k === 'digit' && e.i)).toEqual([...seq].map((_, i) => i))
      expect(told.filter(e => e.k === 'ready')).toHaveLength(1)
    }
  })
  it('are as big as they always were, on any stage', () => {
    for (const dir of DIRS) for (const [w, h] of [[328, 236], [358, 300], [448, 330]]) {
      const { s } = make('472916', dir); run(s, 0.8)
      const p = s.lens(w, h).p(0, WIDE / 2, BOARD_Z)
      expect(p.f * DIGIT).toBeCloseTo(dir === 'chunks' ? SHOWN_PX.three : SHOWN_PX.one, 6)
      expect(p.x).toBeCloseTo(w / 2, 6); expect(p.y).toBeCloseTo(h / 2, 6)
    }
  })
  it('follow the real clock, so a slow phone keeps none of them up for longer', () => {
    let now = 5000
    const s = new TrainShow({ now: () => now }); s.round('4729', 'forward')
    now += 1600; s.update(0.05)
    expect(s.ms).toBe(1600); expect(row(s)).toBe('')
    now += 60_000; s.update(0.05); expect(s.phase).toBe('call')
  })
  it('sound the same whatever they are', () => {
    for (const dir of DIRS) { const [a, b] = ['472916', '805347'].map(q => play(q, dir).told); expect(a).toEqual(b) }
  })
})

describe('calling the wagons back', () => {
  it('ends with every wagon in the order of the train, however fast it was typed, with or without reduced motion', () => {
    for (const calm of [false, true]) for (const dir of DIRS) for (const n of [4, 6, 9, 12]) for (const gap of [0, 0.05, 0.4]) {
      const seq = makeDigits(n, seeded(n * 7)), { s, told } = play(seq, dir, { calm })
      ;[...expected(seq, dir)].forEach((d, k) => { s.type(d); expect(s.typed).toBe(expected(seq, dir).slice(0, k + 1)); run(s, gap) })
      run(s, 2)
      expect(row(s)).toBe(seq)
      for (let i = 0; i < n; i++) expect(s.place(i).y, 'on the front rails').toBe(0)
      expect(told.filter(e => e.k === 'roll')).toHaveLength(n)
      expect(s.check()).toBe(true); expect(told.filter(e => e.k === 'right')).toHaveLength(1)
    }
  })
  it('in order the first wagon comes out on the right, reversed the last one on the left', () => {
    const a = play('4729', 'forward').s; a.type('4'); run(a, 2); expect(a.place(0).x).toBeGreaterThan(0); expect(a.place(1).y).toBeLessThan(0)
    const b = play('4729', 'backward').s; b.type('9'); run(b, 2); expect(b.place(3).x).toBeLessThan(0); expect(b.place(2).y).toBeLessThan(0)
  })
  it('gives nothing away: a wrong digit moves, looks and sounds like a right one until it is checked', () => {
    for (const dir of DIRS) {
      const seq = '4729165', right = expected(seq, dir)
      const [a, b] = [right, wrongs(right)].map(text => {
        const { s, told } = play(seq, dir), seen: unknown[] = []
        for (const d of text) { s.type(d); for (let i = 0; i < 12; i++) { s.update(1 / 60); seen.push([...seq].map((_, k) => [s.place(k), s.face(k)?.open, s.face(k)?.ink, s.face(k)?.board])) } }
        return { seen, told }
      })
      expect(a.seen).toEqual(b.seen); expect(a.told).toEqual(b.told)
    }
  })
  it('a wagon sent away takes its digit along, also in the middle of a roll', () => {
    const { s } = play('4729', 'forward')
    s.type('4'); s.type('8'); run(s, 0.05); s.del(); s.type('7'); s.del(); s.del(); run(s, 2)
    expect(s.typed).toBe(''); expect(row(s)).toBe('')
    for (const d of '4729') s.type(d)
    run(s, 2); expect(row(s)).toBe('4729')
  })
  it('one digit too many, nothing to delete and nothing to check are each told, and change nothing', () => {
    const { s, told } = play('4729', 'forward'), none = () => told.filter(e => e.k === 'none').length
    s.del(); expect(none()).toBe(1)
    expect(s.check()).toBeNull(); expect(none()).toBe(2); expect(s.phase).toBe('call')
    for (const d of '4729') s.type(d)
    s.type('1'); expect(none()).toBe(3); expect(s.typed).toBe('4729')
    run(s, 2); expect(row(s)).toBe('4729')
  })
  it('does nothing while the digits ride past or after the answer', () => {
    const { s } = make('4729', 'forward'); s.type('4'); s.del(); expect(s.check()).toBeNull(); expect(s.typed).toBe('')
    pass(s); for (const d of '4729') s.type(d)
    s.check(); s.type('1'); s.del(); expect(s.typed).toBe('4729'); expect(s.check()).toBeNull()
  })
})

describe('the answer', () => {
  it('a miss shows the real digits on every wagon and marks only the wrong ones, within the time the page waits', () => {
    for (const calm of [false, true]) for (const dir of DIRS) for (const [text, wait] of [['4739', 1.4], ['47', 1.4], ['9999', 1.4]] as const) {
      const seq = '4729', { s, told } = play(seq, dir, { calm }); for (const d of text) s.type(d)
      run(s, 0.5); expect(s.check()).toBe(false); run(s, wait)
      expect(row(s)).toBe(seq)
      const want = expected(seq, dir), bad = [...seq].map((_, i) => { const k = dir === 'backward' ? 3 - i : i; return text[k] !== want[k] })
      expect([...seq].map((_, i) => s.face(i)!.ink !== undefined)).toEqual(bad)
      const first = bad.indexOf(true)
      expect(told.filter(e => e.k === 'bump')).toHaveLength(3 - first)
      expect(told.filter(e => e.k === 'truth')).toHaveLength(1)
      expect(told.filter(e => e.k === 'brake')).toEqual([{ k: 'brake', close: text.length === 4 && bad.filter(Boolean).length === 1 }])
    }
  })
  it('a new best is told once a run, and not on a first run with nothing to beat', () => {
    const bests = (best: number) => {
      const told: Tell[] = [], s = new TrainShow({ tell: e => told.push(e) }); s.wait(4, 'forward', best)
      for (const n of [4, 5, 6, 7]) { const seq = makeDigits(n, seeded(n)); s.round(seq, 'forward'); pass(s); for (const d of seq) s.type(d); expect(s.check()).toBe(true); run(s, 0.9) }
      return told.filter(e => e.k === 'right').map(e => e.k === 'right' && e.best)
    }
    expect(bests(5)).toEqual([false, false, true, false]); expect(bests(0)).toEqual([false, false, false, false]); expect(bests(9)).toEqual([false, false, false, false])
  })
  it('all right: somebody rides in every wagon, and the train has left by the next round', () => {
    const { s, told } = play('4729', 'forward'); for (const d of '4729') s.type(d)
    run(s, 1); s.check(); run(s, 0.9)
    expect(told.filter(e => e.k === 'ride')).toHaveLength(4); expect(told.filter(e => e.k === 'leave')).toHaveLength(1)
    expect(s.place(0).y).toBeLessThan(0)
  })
  it('the pals land between their hops, however long the cheering lasts', () => {
    const { s } = play('4729', 'forward'), { pals } = s as unknown as { pals: { z: number }[] }; for (const d of '4729') s.type(d)
    run(s, 1); s.check()
    for (let t = 0; t < 12; t += 1 / 60) { s.update(1 / 60); for (const p of pals) expect(p.z).toBeLessThan(0.4) }
  })
})

it('with reduced motion the train rests once nothing happens, and wakes for a tap', () => {
  // Node has no canvas: the picture goes nowhere.
  ;(globalThis as { Path2D?: unknown }).Path2D ??= class {}
  const { s } = play('4729', 'forward', { calm: true }), c = new Proxy({}, { get: (_, k) => (String(k).endsWith('Gradient') ? () => ({ addColorStop() {} }) : k === 'globalAlpha' ? 1 : () => {}), set: () => true }) as CanvasRenderingContext2D
  run(s, 3); s.draw(c, 358, 300); s.update(1 / 60); expect(s.resting).toBe(true)
  s.type('4'); s.update(1 / 60); expect(s.resting).toBe(false)
  run(s, 3); s.draw(c, 358, 300); s.update(1 / 60); expect(s.resting).toBe(true)
  for (let i = 0; i < 200; i++) for (const w of [0, 1, 2, 3]) { s.update(1 / 60); expect(s.place(w).hop).toBe(0) }
})

it('How to play ends where its script says', () => {
  for (const step of MEMORY_HOWTO) {
    const { s } = play(step.seq, step.dir), end = replay(step).at(-1)!.demo
    for (const d of end.typed) s.type(d)
    run(s, 1); expect(s.check()).toBe(end.ok)
  }
})
