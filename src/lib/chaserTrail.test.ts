import { describe, expect, it } from 'vitest'
import { KINDS } from './chaser'
import { firstPlace, isMeeting, met, onward, passed, PLACES, stopAt, TRAIL, VISIT } from './chaserTrail'
import { seeded } from './rng'
import type { Session } from './storage'

const s = (over: Partial<Session>) => ({ mode: 'chaser', correct: 1, tag: 'chaser:Learn', ...over }) as Session

describe("Chaser's trail", () => {
  it('meets the monsters one at a time, a gentle board first, then brings all five back on Hard', () => {
    expect(TRAIL).toHaveLength(20)
    KINDS.forEach((kind, i) => {
      expect(TRAIL.slice(i * 3, i * 3 + 3)).toEqual([{ kind, level: 'Learn' }, { kind, level: 'Easy' }, { kind, level: 'Easy' }])
      expect(TRAIL[15 + i]).toEqual({ kind, level: 'Hard' })
    })
    expect(TRAIL.map((_, i) => i).filter(isMeeting)).toEqual([0, 3, 6, 9, 12])
    expect(isMeeting(TRAIL.length)).toBe(false)
  })

  it('goes one stop on at a time and never past the endless part', () => {
    let at = 0
    for (let k = 0; k < 30; k++) { expect(PLACES).toContain(at); at = onward(at) }
    expect(at).toBe(TRAIL.length)
  })

  it('after the last stop, deals Hard boards and never the same monster twice in a row', () => {
    const rng = seeded(4), seen = new Set<string>()
    let last = TRAIL[19].kind
    for (let k = 0; k < 60; k++) {
      const x = stopAt(TRAIL.length, last, rng)
      expect(x.level).toBe('Hard'); expect(x.kind).not.toBe(last)
      seen.add(last = x.kind)
    }
    expect(seen.size).toBe(KINDS.length)
    expect(KINDS).toContain(stopAt(TRAIL.length, null).kind)
    expect(stopAt(4, 'pi')).toEqual(TRAIL[4])
  })

  it('counts what is behind you, monster by monster', () => {
    expect(KINDS.map(k => passed(0, k))).toEqual([0, 0, 0, 0, 0])
    expect(KINDS.map(k => passed(5, k))).toEqual([3, 2, 0, 0, 0])
    expect(KINDS.map(k => passed(17, k))).toEqual([4, 4, 3, 3, 3])
    expect(KINDS.map(k => passed(20, k))).toEqual([4, 4, 4, 4, 4])
    expect(KINDS.map(k => met(2, k))).toEqual([true, false, false, false, false])
    expect(KINDS.map(k => met(VISIT.length, k))).toEqual([true, true, false, false, false])
  })

  it("starts at Pi, or past Pi for someone who already escaped Pi's bigger boards", () => {
    expect(firstPlace([])).toBe(0)
    expect(firstPlace([s({}), s({ mode: 'glow', tag: 'chaser:Hard' }), s({ tag: 'chaser:Hard', correct: 0 })])).toBe(0)
    expect(firstPlace([s({ tag: 'chaser:Easy' })])).toBe(3)
    expect(firstPlace([s({ tag: 'chaser:Hard' })])).toBe(3)
  })
})
