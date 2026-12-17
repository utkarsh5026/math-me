import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { UNTANGLE_HOWTO } from './untangleHowto'
import { proof, tangles } from './untangle'

describe('untangle how to play', () => {
  it('has a few steps that follow the house rules', () => {
    expect(UNTANGLE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(UNTANGLE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of UNTANGLE_HOWTO) expect(stepProblems(s)).toEqual([])
  })

  it('starts every demo tangled, and only the held dot ever moves', () => {
    for (const s of UNTANGLE_HOWTO) {
      const shots = replay(s)
      expect(tangles(s.edges, s.start.pos).count).toBeGreaterThan(0)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        const moved = b.pos.map((p, i) => (p.x !== a.pos[i].x || p.y !== a.pos[i].y ? i : -1)).filter(i => i >= 0)
        expect(moved.length).toBeLessThanOrEqual(1)
        if (moved.length) { expect(a.held).toBe(moved[0]); expect(b.goal).toEqual(b.pos[moved[0]]); expect(shots[k].hand).toBe('goal') }
      }
    }
  })

  it('grabs a dot only after the hand is on it', () => {
    for (const s of UNTANGLE_HOWTO) {
      const shots = replay(s)
      for (let k = 1; k < shots.length; k++) if (shots[k].demo.held !== null && shots[k - 1].demo.held === null) {
        expect(shots[k].hand).toBe(`d${shots[k].demo.held}`)
        expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
      }
    }
  })

  it('untangles the first two boards for real, and cheers only when they are', () => {
    for (const s of UNTANGLE_HOWTO.slice(0, 2)) {
      const shots = replay(s), end = shots[shots.length - 1].demo
      expect(tangles(s.edges, end.pos).count).toBe(0)
      for (const { demo } of shots) if (demo.won) expect(tangles(s.edges, demo.pos).count).toBe(0)
      // The second board takes two drags, and the first drag doesn't finish it.
      if (s === UNTANGLE_HOWTO[1]) expect(shots.filter(x => x.demo.held !== null && x.hand === 'goal').length).toBe(2)
    }
    expect(replay(UNTANGLE_HOWTO[1]).some(x => x.demo.held === null && x.demo.goal === null && !x.demo.won && tangles(UNTANGLE_HOWTO[1].edges, x.demo.pos).count > 0 && x.demo.pos !== UNTANGLE_HOWTO[1].start.pos)).toBe(true)
  })

  it('counts the five all-joined dots after pressing "Can\'t be done", past the room for 9', () => {
    const s = UNTANGLE_HOWTO[2], shots = replay(s)
    const p = proof(s.start.pos.length, s.edges)
    expect(p).toEqual({ kind: 'flat', lines: 10, limit: 9 })
    const pressed = shots.findIndex(x => x.hand === 'cant' && x.taps > 0 && x.demo.pi === 'aha')
    const first = shots.findIndex(x => x.demo.counted > 0)
    expect(pressed).toBeGreaterThan(0)
    expect(first).toBeGreaterThan(pressed)
    expect(shots[shots.length - 1].demo.counted).toBe(10)
    for (const { demo } of shots) expect(tangles(s.edges, demo.pos).count).toBeGreaterThan(0)
  })

  it('has still frames that show each step', () => {
    const [drag, clear, cant] = UNTANGLE_HOWTO.map(stillShot)
    expect(tangles(UNTANGLE_HOWTO[0].edges, drag.demo.pos).count).toBe(0)
    expect(clear.demo.won && tangles(UNTANGLE_HOWTO[1].edges, clear.demo.pos).count === 0).toBe(true)
    expect(cant.demo.counted).toBe(10)
    expect(cant.hand).toBe('cant')
  })
})
