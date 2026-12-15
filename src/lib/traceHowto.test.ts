import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { boardFor, check, extend, makeTraceDict, spell } from './trace'
import type { WordData } from './words'
import { DEMO_HIDDEN, DEMO_LETTERS, DEMO_N, TRACE_HOWTO } from './traceHowto'

// The demos must never show a move the real game wouldn't allow: the board is
// solved by the real solver, every tile the hand reaches goes through the
// game's drag rule, and every lift is checked against Trace's own rules and
// the real word list.

const board = boardFor(makeTraceDict(data as WordData), 'easy', DEMO_LETTERS, DEMO_HIDDEN)

describe("Trace's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(TRACE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(TRACE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of TRACE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows a real board, smaller than any level, whose hidden word is everyday and on it', () => {
    expect(board.n).toBe(DEMO_N)
    expect(DEMO_LETTERS).toHaveLength(DEMO_N * DEMO_N)
    expect(board.common).toContain(DEMO_HIDDEN)
    expect(DEMO_HIDDEN).toHaveLength(6)
  })

  it('every tile the hand presses goes through the drag rule', () => {
    let ignored = 0
    for (const st of TRACE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) continue
        const i = Number(b.hand!.slice(4))
        expect(b.hand).toBe(`tile${i}`)
        expect(b.demo.path).toEqual(extend(a.demo.path, i, DEMO_N))
        if (b.demo.path.length === a.demo.path.length) ignored++
      }
    }
    expect(ignored).toBeGreaterThan(0) // the jump that doesn't take
  })

  it('every lift does what the game does with that path', () => {
    let made = 0, bounced = 0, sixes = 0
    for (const st of TRACE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(a.demo.path.length && !b.demo.path.length)) continue
        expect(b.taps).toBe(a.taps) // lifting isn't a tap
        const r = check(board, a.demo.found, a.demo.path), w = spell(DEMO_LETTERS, a.demo.path)
        if (b.demo.found.length > a.demo.found.length) {
          made++
          expect(r, w).toBe('common')
          expect(b.demo.found).toEqual([...a.demo.found, w])
          expect(b.demo.pop).toEqual(a.demo.path)
          expect(b.demo.msg).toBe(w === DEMO_HIDDEN ? 'seven' : 'good')
          if (w === DEMO_HIDDEN) sixes++
        } else {
          bounced++
          expect(r, w).toBe('word')
          expect(b.demo.msg).toBe('bad')
          expect(b.demo.shake).toBe(a.demo.shake + 1)
        }
      }
    }
    expect(made).toBeGreaterThan(1)
    expect(bounced).toBeGreaterThan(0)
    expect(sixes).toBe(1)
  })

  it('words a step starts with are really on this board', () => {
    for (const st of TRACE_HOWTO) for (const w of st.start.found) expect(board.common).toContain(w)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of TRACE_HOWTO) {
      const { demo, hand } = stillShot(st)
      const hit = replay(st).some(s => s.demo.found.join() === demo.found.join() && s.demo.path.join() === demo.path.join() && s.demo.msg === demo.msg
        && s.demo.pop.join() === demo.pop.join() && s.demo.pi === demo.pi && (hand === null || s.hand === hand))
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop ends with the hand gone and nothing traced', () => {
    for (const st of TRACE_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.path).toEqual([])
    }
  })
})
