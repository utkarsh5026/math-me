import { describe, expect, it } from 'vitest'
import { clock, compareSolves, DAILY_MODES, dateLabel, KEEP_BOARDS, KEEP_DAYS, lastWeek, LAUNCH, planFor, puzzleNumber, saveSolve, shareLine, starText, versusLine, type DayResult } from './dailyPuzzle'

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

describe('the calendar', () => {
  it('numbers the days from launch, across a leap day', () => {
    expect(puzzleNumber(LAUNCH)).toBe(1)
    expect(puzzleNumber('2026-12-25')).toBe(2)
    expect(puzzleNumber('2028-03-01') - puzzleNumber('2028-02-28')).toBe(2)
  })

  it('follows the rotation for a year: a game per weekday, and a hard board on Sunday', () => {
    const byDay = [null, 'pour', 'loop', 'code', 'wrap', 'liars', 'mines'], sundays: string[] = []
    for (let i = 0; i < 366; i++) {
      const day = addDays(LAUNCH, i), p = planFor(day)
      if (weekday(day) === 0) { expect(p.level, day).toBe('Hard'); sundays.push(p.mode) }
      else expect(p, day).toEqual({ mode: byDay[weekday(day)], level: weekday(day) === 5 ? 'Easy' : 'Medium' })
    }
    // Any six Sundays in a row use all six games.
    for (let i = 0; i + 6 <= sundays.length; i++) expect(new Set(sundays.slice(i, i + 6)).size).toBe(DAILY_MODES.length)
  })

  it('writes the date like a calendar page', () => {
    expect(dateLabel('2026-12-24')).toBe('THU 24 DEC')
    expect(dateLabel('2027-01-03')).toBe('SUN 3 JAN')
  })
})

describe('saving a solve', () => {
  const blank = () => ({ dailyPuzzle: {} as Record<string, DayResult>, sharedPaid: {} as Record<string, number> })
  const r = (stars: number): DayResult => ({ mode: 'pour', stars, ms: 1000, moves: 6 })

  it('keeps the first solve of the day, even when a later one is better', () => {
    const d = blank()
    saveSolve(d, { code: 'a', xp: 50, day: LAUNCH, result: r(1) })
    saveSolve(d, { code: 'a', xp: 70, day: LAUNCH, result: r(3) })
    expect(d.dailyPuzzle[LAUNCH].stars).toBe(1)
    expect(d.sharedPaid.a).toBe(70)
    saveSolve(d, { code: 'a', xp: 50, day: LAUNCH, result: r(1) })
    expect(d.sharedPaid.a).toBe(70)
  })

  it('leaves the calendar alone for a challenge that is not the daily', () => {
    const d = blank()
    saveSolve(d, { code: 'a', xp: 50, day: null, result: r(3) })
    expect(d.dailyPuzzle).toEqual({})
    expect(d.sharedPaid).toEqual({ a: 50 })
  })

  it('forgets the oldest days and the boards played longest ago', () => {
    const d = blank()
    for (let i = 0; i < KEEP_DAYS + 5; i++) saveSolve(d, { code: 'x', xp: 1, day: addDays(LAUNCH, i), result: r(2) })
    expect(Object.keys(d.dailyPuzzle)).toHaveLength(KEEP_DAYS)
    expect(d.dailyPuzzle[addDays(LAUNCH, 4)]).toBeUndefined()
    expect(d.dailyPuzzle[addDays(LAUNCH, 5)]).toBeDefined()
    for (let i = 1; i < KEEP_BOARDS; i++) saveSolve(d, { code: `b${i}`, xp: 1, day: null, result: r(2) })
    saveSolve(d, { code: 'x', xp: 1, day: null, result: r(2) }) // played again just now
    saveSolve(d, { code: 'new', xp: 1, day: null, result: r(2) })
    expect(Object.keys(d.sharedPaid)).toHaveLength(KEEP_BOARDS)
    expect(d.sharedPaid.x).toBe(1)
    expect(d.sharedPaid.b1).toBeUndefined()
  })

  it('shows the last seven days, today last', () => {
    const days = { '2026-12-24': r(3), '2026-12-22': r(1), '2026-12-17': r(3) }
    expect(lastWeek(days, '2026-12-24').map(x => [x.letter, x.stars])).toEqual([['F', null], ['S', null], ['S', null], ['M', null], ['T', 1], ['W', null], ['T', 3]])
  })
})

describe('sharing and comparing', () => {
  it('writes stars and time only, never the moves or a proof', () => {
    expect(shareLine('pour', { stars: 3, ms: 84_900, moves: 6 }, LAUNCH)).toBe('MathMe Daily #1 · Pour · ★★★ · 1:24')
    expect(shareLine('wrap', { stars: 2, ms: 5_000, proved: true }, null)).toBe('MathMe · Wrap · ★★☆ · 0:05')
    expect(starText(1)).toBe('★☆☆')
    expect(clock(3_600_000)).toBe('60:00')
    expect(clock(-5)).toBe('0:00')
  })

  it('puts stars first, then moves, then time', () => {
    const a = { stars: 3, moves: 6, ms: 90_000 }
    expect(compareSolves(a, { stars: 2, moves: 5, ms: 1_000 })).toBeGreaterThan(0)
    expect(compareSolves(a, { stars: 3, moves: 7, ms: 1_000 })).toBeGreaterThan(0)
    expect(compareSolves(a, { stars: 3, moves: 6, ms: 60_000 })).toBeLessThan(0)
    expect(compareSolves(a, { stars: 3, moves: 6, ms: 90_400 })).toBe(0) // the same on the clock both see
    expect(compareSolves({ stars: 3, ms: 9_000 }, { stars: 3, ms: 10_000 })).toBeGreaterThan(0)
  })

  it('says why you won, or that you did not', () => {
    const f = { stars: 2, moves: 8, ms: 60_000 }
    expect(versusLine({ stars: 3, moves: 6, ms: 90_000 }, f)).toBe('More stars than your friend!')
    expect(versusLine({ stars: 2, moves: 7, ms: 90_000 }, f)).toBe('You saved 1 move!')
    expect(versusLine({ stars: 2, moves: 6, ms: 90_000 }, f)).toBe('You saved 2 moves!')
    expect(versusLine({ stars: 2, moves: 8, ms: 50_000 }, f)).toBe('Just as good, and faster!')
    expect(versusLine({ stars: 2, ms: 50_000 }, { stars: 2, ms: 60_000 })).toBe('Just as good, and faster!')
    expect(versusLine(f, f)).toBe('A perfect tie!')
    expect(versusLine({ stars: 1, moves: 12, ms: 1_000 }, f)).toBe('Your friend keeps the lead')
  })
})
