import { beforeEach, describe, expect, it } from 'vitest'
import { BADGES, chestAvailable, comboMult, FAST_MS, levelInfo, TITLES, toNextMult, xpForAnswer, xpToNext } from './game'
import { getData, resetAll, update, type Session } from './storage'

const session = (day: string, over: Partial<Session> = {}): Session => ({ mode: 'sprint', at: `${day}T12:00:00Z`, day, durationMs: 60000, attempted: 10, correct: 10, score: 10, ...over })
const badge = (id: string) => BADGES.find(b => b.id === id)!

describe('combo multiplier at every run length', () => {
  it('x1 for 0–2, x2 for 3–5, x3 for 6–9, x4 from 10', () => {
    expect(Array.from({ length: 13 }, (_, r) => comboMult(r))).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4])
    expect(Array.from({ length: 13 }, (_, r) => toNextMult(r))).toEqual([3, 2, 1, 3, 2, 1, 4, 3, 2, 1, 0, 0, 0])
  })
})

describe('XP per answer', () => {
  it('fast means under 1.5s; 1500ms exactly is not fast', () => {
    expect(FAST_MS).toBe(1500)
    expect(xpForAnswer(0, 1499)).toBe(15)
    expect(xpForAnswer(0, 1500)).toBe(10)
    expect(xpForAnswer(3, 1500)).toBe(20)
    expect(xpForAnswer(10, 100)).toBe(45)
  })
})

describe('player levels and titles', () => {
  it('xpToNext grows by 60 per level', () => {
    expect([1, 2, 3, 10].map(xpToNext)).toEqual([100, 160, 220, 640])
  })
  it('levelInfo walks the thresholds exactly', () => {
    let total = 0
    for (let lv = 1; lv <= 25; lv++) {
      expect(levelInfo(total)).toMatchObject({ level: lv, into: 0, need: xpToNext(lv) })
      total += xpToNext(lv)
      expect(levelInfo(total - 1).level).toBe(lv)
    }
  })
  it('a new title every two levels, ending at Grandmaster', () => {
    const titleAt = (lv: number) => { let xp = 0; for (let k = 1; k < lv; k++) xp += xpToNext(k); return levelInfo(xp).title }
    expect(TITLES).toHaveLength(10)
    expect([1, 2, 3, 4, 19, 20, 40].map(titleAt)).toEqual(['Counter', 'Counter', 'Adder', 'Adder', 'Grandmaster', 'Grandmaster', 'Grandmaster'])
  })
})

describe('badges', () => {
  beforeEach(() => resetAll())
  it('there are 15 with unique ids', () => {
    expect(BADGES).toHaveLength(15)
    expect(new Set(BADGES.map(b => b.id)).size).toBe(15)
  })
  it('Sharpshooter needs 20+ right with no misses, and not in Digit span, Make 24 or Slide', () => {
    const s = { mode: 'sprint' as const, correct: 20, attempted: 20, bestCombo: 20, fastCount: 0, durationMs: 1 }
    const d = getData()
    expect(badge('perfect').check(d, s)).toBe(true)
    expect(badge('perfect').check(d, { ...s, correct: 19, attempted: 19 })).toBe(false)
    expect(badge('perfect').check(d, { ...s, attempted: 21 })).toBe(false)
    expect(badge('perfect').check(d, { ...s, mode: 'memory' })).toBe(false)
    expect(badge('perfect').check(d, { ...s, mode: 'target' })).toBe(false)
    expect(badge('perfect').check(d, { ...s, mode: 'slide' })).toBe(false)
  })
  it('Tile Slider needs a solved Slide puzzle of 4×4 or bigger', () => {
    const s = { mode: 'slide' as const, correct: 1, attempted: 1, bestCombo: 0, fastCount: 0, durationMs: 1 }
    const d = getData()
    expect(badge('slide4').check(d, { ...s, tag: '3:numbers' })).toBe(false)
    expect(badge('slide4').check(d, { ...s, tag: '4:numbers' })).toBe(true)
    expect(badge('slide4').check(d, { ...s, tag: '5:maths' })).toBe(true)
    expect(badge('slide4').check(d, { ...s, tag: '4:maths', correct: 0 })).toBe(false)
    expect(badge('slide4').check(d, { ...s, mode: 'sprint', tag: '4:numbers' })).toBe(false)
    expect(badge('slide4').check(d, s)).toBe(false) // no tag
  })
  it('combo, speed and total-answer badges use their thresholds', () => {
    const s = { mode: 'sprint' as const, correct: 0, attempted: 0, bestCombo: 24, fastCount: 9, durationMs: 1 }
    const d = getData()
    expect(badge('combo10').check(d, s)).toBe(true)
    expect(badge('combo25').check(d, s)).toBe(false)
    expect(badge('combo25').check(d, { ...s, bestCombo: 25 })).toBe(true)
    expect(badge('speed').check(d, s)).toBe(false)
    expect(badge('speed').check(d, { ...s, fastCount: 10 })).toBe(true)
    update(dd => { dd.sessions = Array.from({ length: 10 }, () => session('2026-03-01', { correct: 9 })) })
    expect(badge('century').check(getData())).toBe(false)
    update(dd => { dd.sessions.push(session('2026-03-01', { correct: 10 })) })
    expect(badge('century').check(getData())).toBe(true)
  })
  it('Puzzle Solver counts only Make 24 solves', () => {
    update(dd => { dd.sessions = [session('2026-03-01', { mode: 'target', correct: 9 }), session('2026-03-01', { correct: 50 })] })
    expect(badge('make24').check(getData())).toBe(false)
    update(dd => { dd.sessions.push(session('2026-03-02', { mode: 'target', correct: 1 })) })
    expect(badge('make24').check(getData())).toBe(true)
  })
})

describe('daily chest', () => {
  beforeEach(() => resetAll())
  it('opens once the daily goal of games is met, once per day', () => {
    update(d => { d.dailyGoal = 3; d.sessions = [session('2026-03-01'), session('2026-03-01')] })
    expect(chestAvailable(getData(), '2026-03-01')).toBe(false)
    update(d => { d.sessions.push(session('2026-03-01')) })
    expect(chestAvailable(getData(), '2026-03-01')).toBe(true)
    update(d => { d.chests.push('2026-03-01') })
    expect(chestAvailable(getData(), '2026-03-01')).toBe(false)
  })
})
