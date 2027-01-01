import { beforeEach, describe, expect, it } from 'vitest'
import { comboMult, levelInfo, TITLES, titleLine, toNextMult, xpForAnswer, xpToNext, award, awardRetry, buyFreeze, FREEZE_COST } from './game'
import { applyFreezes, getData, resetAll, streak, update, type Session } from './storage'

const session = (day: string): Session => ({ mode: 'sprint', at: `${day}T12:00:00Z`, day, durationMs: 60000, attempted: 10, correct: 10, score: 10 })

describe('combos and XP', () => {
  it('multiplier steps up at 3, 6 and 10 in a row', () => {
    expect([0, 2, 3, 5, 6, 9, 10, 40].map(comboMult)).toEqual([1, 1, 2, 2, 3, 3, 4, 4])
    expect([0, 2, 3, 9, 10].map(toNextMult)).toEqual([3, 1, 3, 1, 0])
  })
  it('XP is 10 × multiplier, plus 5 for a fast answer', () => {
    expect(xpForAnswer(1, 3000)).toBe(10)
    expect(xpForAnswer(6, 900)).toBe(35)
  })
})

describe('levels', () => {
  it('level boundaries follow xpToNext', () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, into: 0, need: 100 })
    expect(levelInfo(99).level).toBe(1)
    expect(levelInfo(100)).toMatchObject({ level: 2, into: 0, need: xpToNext(2) })
    expect(levelInfo(100 + 160 + 5)).toMatchObject({ level: 3, into: 5 })
  })
})

describe('streak freezes', () => {
  beforeEach(() => resetAll())
  it('bridges a missed day when there are enough freezes', () => {
    update(d => { d.sessions = [session('2026-03-01'), session('2026-03-02')]; d.freezes = 1 })
    expect(streak(getData().sessions, '2026-03-04')).toBe(0) // the 3rd was missed
    expect(applyFreezes('2026-03-04')).toBe(1)
    expect(getData().freezes).toBe(0)
    expect(streak(getData().sessions, '2026-03-04')).toBe(3)
  })
  it('keeps freezes when the gap is too big to bridge', () => {
    update(d => { d.sessions = [session('2026-03-01')]; d.freezes = 1 })
    expect(applyFreezes('2026-03-05')).toBe(0)
    expect(getData().freezes).toBe(1)
  })
  it('buying a freeze costs gems', () => {
    expect(buyFreeze()).toBe(false)
    update(d => { d.gems = FREEZE_COST + 5 })
    expect(buyFreeze()).toBe(true)
    expect(getData()).toMatchObject({ gems: 5, freezes: 1 })
  })
})

describe('awards', () => {
  beforeEach(() => resetAll())
  it('adds XP with a completion bonus and unlocks badges once', () => {
    update(d => { d.sessions = [session('2026-03-01')] })
    const r = award(95, { mode: 'sprint', correct: 10, attempted: 10, bestCombo: 10, fastCount: 0, durationMs: 60000 })
    expect(r.xpGained).toBe(115)
    expect(r.leveledUp).toBe(true)
    expect(r.badges.map(b => b.id).sort()).toEqual(['combo10', 'first'])
    const again = award(0, { mode: 'sprint', correct: 10, attempted: 10, bestCombo: 10, fastCount: 0, durationMs: 60000 })
    expect(again.badges).toEqual([])
  })
})

describe('awardRetry', () => {
  beforeEach(resetAll)
  it('adds its XP to the first reward, with no session, bonus or badges', () => {
    const first = award(60, { mode: 'ladder', correct: 1, attempted: 1, bestCombo: 0, fastCount: 0, durationMs: 1000 })
    expect(first).toMatchObject({ xpGained: 80, leveledUp: false })
    const sessions = getData().sessions.length
    const r = awardRetry(20, first)
    expect(r).toMatchObject({ xpGained: 100, leveledUp: true, before: first.before, badges: first.badges, goalJustMet: first.goalJustMet })
    expect(getData().xp).toBe(100)
    expect(getData().sessions).toHaveLength(sessions)
    expect(awardRetry(0, first)).toBe(first)
    expect(getData().xp).toBe(100)
  })
})

describe('title lines', () => {
  it('gives every title an honest level-up line', () => {
    for (const t of TITLES) {
      expect(titleLine(t).length, t).toBeGreaterThan(10)
      // Principle 10: say what the puzzles practise, never that they upgrade a brain or raise IQ.
      expect(titleLine(t), t).not.toMatch(/brain|IQ|smarter|intelligen/i)
    }
  })
})
