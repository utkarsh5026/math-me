import { describe, expect, it } from 'vitest'
import { boardXp, CAPPED_STARS, gaveMove, HINT_STEPS, hintLabel, nearMiss, parRange, parVerdict, retryXp, STAR_MARGIN, starsFor, wrongClaimMsg } from './puzzle'

describe('starsFor', () => {
  it('gives 3 at or under par, 2 within the margin, 1 beyond', () => {
    for (const par of [1, 4, 9]) {
      for (let moves = 0; moves <= par + STAR_MARGIN + 3; moves++) {
        const want = moves <= par ? 3 : moves <= par + STAR_MARGIN ? 2 : 1
        expect(starsFor(moves, par, false)).toBe(want)
      }
    }
  })

  it('caps at 2 with help, and never raises a 1', () => {
    for (let moves = 0; moves <= 12; moves++) {
      const free = starsFor(moves, 5, false)
      expect(starsFor(moves, 5, true)).toBe(Math.min(free, CAPPED_STARS))
    }
  })

  it('treats a correct claim on an impossible board (par null) as perfect', () => {
    expect(starsFor(0, null, false)).toBe(3)
    expect(starsFor(7, null, false)).toBe(3)
    expect(starsFor(0, null, true)).toBe(2)
  })
})

describe('boardXp', () => {
  it('is 30 plus the level bonus plus 20 for 3 stars', () => {
    expect([boardXp(0, 1), boardXp(0, 2), boardXp(0, 3)]).toEqual([30, 30, 50])
    expect([boardXp(70, 2), boardXp(70, 3)]).toEqual([100, 120])
  })
})

describe('parRange', () => {
  it('writes a single par, a range or an open range', () => {
    expect(parRange([4, 4])).toBe('4')
    expect(parRange([3, 6])).toBe('3–6')
    expect(parRange([8, Infinity])).toBe('8+')
  })
})

describe('wrongClaimMsg', () => {
  it('says how far the goal is and that stars are capped', () => {
    expect(wrongClaimMsg(3, 'roll')).toBe('It can be done: 3 more rolls from here. Max 2 stars now.')
    expect(wrongClaimMsg(1, 'tap')).toBe('It can be done: 1 more tap from here. Max 2 stars now.')
    expect(wrongClaimMsg(0, 'move')).toBe('It can be done: 0 more moves from here. Max 2 stars now.')
    expect(wrongClaimMsg(2, 'press')).toBe('It can be done: 2 more presses from here. Max 2 stars now.')
    expect(wrongClaimMsg(null, 'move')).toBe('It can be done from the start. Undo a few moves and look again. Max 2 stars now.')
  })
})

describe('the hint ladder', () => {
  it('has three steps, and only the last gives a move away', () => {
    expect(HINT_STEPS).toBe(3)
    expect([0, 1, 2, 3].map(gaveMove)).toEqual([false, false, false, true])
  })

  it('opens after a try and names the price of the last step', () => {
    expect(hintLabel(0, false, 'roll')).toBe('Hints after 1 roll')
    expect([0, 1, 2, 3].map(s => hintLabel(s, true, 'roll'))).toEqual(['Hint 1', 'Hint 2', 'Hold: hint 3 (max 2 stars)', 'No hints left'])
    // Undoing back to the start doesn't take back a hint already open.
    expect(hintLabel(1, false, 'roll')).toBe('Hint 2')
  })
})

describe('nearMiss', () => {
  it('is nothing at or under par', () => {
    expect([nearMiss(7, 7, 'move'), nearMiss(6, 7, 'move')]).toEqual([null, null])
  })
  it('counts how far off, in the unit the puzzle uses', () => {
    expect(nearMiss(8, 7, 'move')).toEqual({ off: 1, line: '1 move off par!' })
    expect(['move', 'press', 'flip', 'roll', 'tap', 'question', 'step', 'gear', 'turn'].map(u => nearMiss(9, 7, u)!.line)).toEqual([
      '2 moves off par!', '2 presses off par!', '2 flips off par!', '2 rolls off par!', '2 taps off par!', '2 questions off par!', '2 steps off par!', '2 gears off par!', '2 turns off par!'])
  })
  it('drops the cheer once it is no longer close', () => {
    expect(nearMiss(7 + STAR_MARGIN + 1, 7, 'move')!.line).toBe('3 moves off par')
  })
})

describe('retryXp', () => {
  it('never pays more than a first solve in total, or twice for one improvement', () => {
    for (const bonus of [0, 20, 70]) for (const a of [1, 2, 3]) for (const b of [1, 2, 3]) for (const c of [1, 2, 3]) {
      const xp = [a, b, c].map(s => boardXp(bonus, s)), second = retryXp(xp[0], xp[1]), third = retryXp(Math.max(xp[0], xp[1]), xp[2])
      expect(Math.min(second, third)).toBe(0)
      expect(xp[0] + second + third).toBe(Math.max(...xp))
    }
  })
})

describe('parVerdict', () => {
  const v = (x: Partial<Parameters<typeof parVerdict>[0]>) => parVerdict({ moves: 7, par: 7, stars: 3, unit: 'move', seen: false, before: null, ...x })
  it('changes nothing on a first solve at par or an impossible board', () => {
    expect(v({})).toEqual({ nailed: false, canRetry: false })
    expect(v({ par: null, stars: 2, before: 2 })).toEqual({ nailed: false, canRetry: false })
  })
  it('over par is the near miss, with another go', () => {
    expect(v({ moves: 8, stars: 2 })).toEqual({ headline: '1 move off par!', sub: 'You took 8. Par is 7.', nailed: false, canRetry: true })
  })
  it('par on a retry is nailed, and there is nothing left to retry', () => {
    expect(v({ before: 2 })).toMatchObject({ headline: 'Nailed it!', nailed: true, canRetry: false })
  })
  it('par with help can be tried again clean', () => {
    expect(v({ stars: 2 })).toEqual({ sub: 'On par, with help. Can you do it on your own?', nailed: false, canRetry: true })
  })
  it('once the solution has been seen, a retry is offered only while it can still earn a star', () => {
    expect(v({ moves: 12, stars: 1, seen: true }).canRetry).toBe(true)
    expect(v({ moves: 8, stars: 2, seen: true }).canRetry).toBe(false)
    expect(v({ moves: 12, stars: 1, seen: true, before: 2 }).canRetry).toBe(false)
    expect(v({ stars: 2, seen: true })).toEqual({ nailed: false, canRetry: false })
  })
})
