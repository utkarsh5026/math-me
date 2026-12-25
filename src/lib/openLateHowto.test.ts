import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { countOf, GIVES, HEARTS, minus, offers, SHELF, toTill, ways } from './openLate'
import { day, LATE_HOWTO, script } from './openLateHowto'
import { seeded } from './rng'

// Every tap in the demos is replayed against the till and the queue, so they never show change the game would refuse.

const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

describe("Open late's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(LATE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(LATE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of LATE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every coin tapped is in the till, and every hand-over is one of the ways', () => {
    let coins = 0, served = 0
    for (const st of LATE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) continue
        if (b.hand!.startsWith('c:')) {
          const v = Number(b.hand!.slice(2))
          coins++
          expect(countOf(minus(a.demo.till, toTill(a.demo.given)), v)).toBeGreaterThan(0)
          expect(b.demo.given).toEqual([...a.demo.given, v])
          expect(total(b.demo.given)).toBeLessThanOrEqual(a.demo.queue[a.demo.at].change)
        } else if (b.hand === 'hand') {
          served++
          expect(ways(a.demo.queue[a.demo.at], a.demo.till)).toContainEqual(toTill(a.demo.given))
          expect(b.demo.till).toEqual(minus(a.demo.till, toTill(a.demo.given)))
        }
      }
    }
    expect(coins).toBe(7)
    expect(served).toBe(3)
  })

  it('serves two and keeps enough for the third, then spends the only 1 and loses a heart, then picks a helper', () => {
    const [a, b, c] = LATE_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(a.at).toBe(1)
    expect(a.hearts).toBe(HEARTS)
    expect(ways(a.queue[2], a.till).length).toBeGreaterThan(0)
    expect(b.mood).toBe('gone')
    expect(b.hearts).toBe(HEARTS - 1)
    expect(ways(b.queue[1], b.till)).toEqual([])
    expect(c.picked).toBe('tea')
    // The three on offer are three the game could offer, and the sub line's shelf is the real one.
    expect(Array.from({ length: 400 }, (_, s) => offers(HEARTS, false, seeded(s)).sort().join())).toContain([...c.offer!].sort().join())
    expect(GIVES.ones).toEqual([1])
    expect(SHELF).toBe(3)
  })

  it('each reduced-motion picture is a moment the demo really reaches', () => {
    for (const st of LATE_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo)), st.caption).toBe(true)
      expect(still.hand).toBeTruthy()
    }
  })

  it('every loop ends with the hand gone', () => {
    for (const st of LATE_HOWTO) expect(replay(st).at(-1)!.hand).toBeNull()
  })

  it('refuses a demo that breaks the rules', () => {
    expect(() => script(day()).tap(10)).toThrow(/doesn't have/)
    expect(() => script(day()).tap(1).tap(1)).toThrow(/doesn't have/)
    expect(() => script(day()).tap(5).tap(2)).toThrow(/too much/)
    expect(() => script(day()).tap(5).handOver()).toThrow(/wrong change/)
    expect(() => script(day()).tap(5).tap(1).handOver().tap(2)).toThrow(/nobody/)
    expect(() => script(day()).sendAway()).toThrow(/could serve/)
    expect(() => script(day()).pick('tea')).toThrow(/isn't offered/)
    expect(() => script(day(['ones', 'twos', 'tea'])).pick('heart')).toThrow(/isn't offered/)
  })
})
