import { describe, expect, it } from 'vitest'
import { gaveMove, HINT_STEPS, hintLabel, boardXp, nearMiss, retryXp, CAPPED_STARS, parRange, STAR_MARGIN, starsFor, wrongClaimMsg } from './puzzle'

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

describe('retries', () => {
  it('pay only what the new stars add, never twice', () => {
    for (const bonus of [0, 40]) for (const a of [1, 2, 3]) for (const b of [1, 2, 3]) {
      const best = Math.max(a, b)
      expect(boardXp(bonus, a) + retryXp(bonus, a, b)).toBe(boardXp(bonus, best))
      expect(retryXp(bonus, best, b)).toBe(0)
    }
    expect(retryXp(20, 2, 3)).toBe(20)
  })

  it('name how close an over-par solve came', () => {
    expect([4, 5, 6, 8].map(n => nearMiss(n, 5, 'step'))).toEqual([null, null, '1 step off par!', '3 steps off par'])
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
