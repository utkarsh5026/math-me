import { beforeEach, describe, expect, it } from 'vitest'
import { pourFullMarks, BADGES, chestAvailable, proofs, comboMult, FAST_MS, levelInfo, TITLES, toNextMult, xpForAnswer, xpToNext } from './game'
import { getData, resetAll, update, type Session } from './storage'
import { bestKey, FULL_MARKS, pool } from './pour'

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
    expect(new Set(TITLES).size).toBe(10)
    expect([1, 2, 3, 4, 19, 20, 40].map(titleAt)).toEqual(['Tinkerer', 'Tinkerer', 'Explorer', 'Explorer', 'Grandmaster', 'Grandmaster', 'Grandmaster'])
  })
})

describe('badges', () => {
  beforeEach(() => resetAll())
  it('there are 25 with unique ids', () => {
    expect(BADGES).toHaveLength(25)
    expect(new Set(BADGES.map(b => b.id)).size).toBe(25)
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

describe('puzzle badges', () => {
  beforeEach(() => resetAll())
  const solve = (mode: Session['mode'], over: Partial<Session> = {}) => session('2026-03-01', { mode, attempted: 1, correct: 1, score: 1, ...over })
  const has = (id: string, ...ss: Session[]) => { update(dd => { dd.sessions = ss }); return badge(id).check(getData()) }

  it('par badges need a solve that recorded par, in that puzzle', () => {
    expect(has('par-glow', solve('glow', { tag: '3' }))).toBe(false) // an old session without par
    expect(has('par-glow', solve('glow', { tag: '3', par: false }))).toBe(false)
    expect(has('par-glow', solve('pour', { par: true }))).toBe(false)
    expect(has('par-glow', solve('glow', { tag: '3', par: true }))).toBe(true)
    expect(has('par-pour', solve('pour', { par: true }))).toBe(true)
  })
  it('Blackout needs par on a 5×5 Glow board', () => {
    expect(has('par-glow5', solve('glow', { tag: '4', par: true }), solve('glow', { tag: '5', par: false }))).toBe(false)
    expect(has('par-glow5', solve('glow', { tag: '5', par: true }))).toBe(true)
  })
  it('Proved It at the first correct Impossible, Prover at 10', () => {
    const proofs = (n: number) => Array.from({ length: n }, () => solve('pour', { proved: true }))
    expect(has('proved')).toBe(false)
    expect(has('proved', ...proofs(1))).toBe(true)
    expect(has('prover', ...proofs(9), solve('pour', { par: true }))).toBe(false)
    expect(has('prover', ...proofs(10))).toBe(true)
  })
  it('Full Marks needs 3 stars on 10 different Hard Pour boards, impossible ones included', () => {
    expect(FULL_MARKS).toBe(10)
    const keys = [...pool('Hard').solvable.slice(0, 9), pool('Hard').impossible[0]].map(bestKey)
    update(dd => { keys.forEach(k => { dd.best[k] = 3 }); dd.best[keys[9]] = 2; dd.best[bestKey(pool('Learn').solvable[0])] = 3 })
    expect(pourFullMarks(getData())).toBe(false) // 9 Hard boards, and a Learn board doesn't count
    expect(badge('pour-stars').check(getData())).toBe(false)
    update(dd => { dd.best[keys[9]] = 3 })
    expect(badge('pour-stars').check(getData())).toBe(true)
  })
  it('All Three needs an unaided solve of a Pour trap board: every pair of jugs shares a factor, all three do not', () => {
    expect(has('pour-trio', solve('pour', { tag: 'pour:6-10-15-1', helped: false }))).toBe(true)
    expect(has('pour-trio', solve('pour', { tag: 'pour:6-10-15-1', helped: true }))).toBe(false) // Pi moved
    expect(has('pour-trio', solve('pour', { tag: 'pour:6-10-15-1' }))).toBe(false) // no record of help: not counted
    expect(has('pour-trio', solve('pour', { tag: 'pour:4-6-12-10', helped: false }))).toBe(false) // all three share 2
    expect(has('pour-trio', solve('pour', { tag: 'pour:6-10-5', helped: false }))).toBe(false) // two jugs
    expect(has('pour-trio', solve('pour', { tag: 'pour:4-6-10-3', helped: false, proved: true }))).toBe(false) // a proof, not this
    expect(has('pour-trio', solve('glow', { tag: 'pour:6-10-15-1', helped: false }))).toBe(false)
  })
  it('Fraction Trap needs a solved Make 24 hand that only works through a fraction', () => {
    const s = { mode: 'target' as const, correct: 1, attempted: 1, bestCombo: 0, fastCount: 0, durationMs: 1 }
    const d = getData()
    expect(badge('fraction').check(d, { ...s, tag: '3,3,8,8' })).toBe(true) // 8 ÷ (3 − 8 ÷ 3)
    expect(badge('fraction').check(d, { ...s, tag: '1,2,3,4' })).toBe(false) // 1 × 2 × 3 × 4
    expect(badge('fraction').check(d, { ...s, tag: '3,3,8,8', correct: 0 })).toBe(false) // gave up
    expect(badge('fraction').check(d, { ...s, mode: 'glow', tag: '3,3,8,8' })).toBe(false)
    expect(badge('fraction').check(d, { ...s, tag: undefined })).toBe(false)
    expect(badge('fraction').check(d)).toBe(false)
  })
  it('Outplayed needs an unaided Nim win on Hard', () => {
    expect(has('nim-hard', solve('nim', { tag: 'nim:Hard' }))).toBe(false) // old session: help unknown
    expect(has('nim-hard', solve('nim', { tag: 'nim:Hard', helped: true }))).toBe(false)
    expect(has('nim-hard', solve('nim', { tag: 'nim:Medium', helped: false }))).toBe(false)
    expect(has('nim-hard', solve('nim', { tag: 'nim:Hard', helped: false, correct: 0 }))).toBe(false)
    expect(has('nim-hard', solve('nim', { tag: 'nim:Hard', helped: false }))).toBe(true)
  })
  it('Pigeonhole needs a Hard Dots deck cleared with no hints', () => {
    expect(has('dots-hard', solve('dots', { tag: 'dots:Hard', helped: true }))).toBe(false)
    expect(has('dots-hard', solve('dots', { tag: 'dots:Medium', helped: false }))).toBe(false)
    expect(has('dots-hard', solve('dots', { tag: 'dots:Hard', helped: false, correct: 0 }))).toBe(false)
    expect(has('dots-hard', solve('dots', { tag: 'dots:Hard' }))).toBe(false) // help unknown
    expect(has('dots-hard', solve('dots', { tag: 'dots:Hard', helped: false }))).toBe(true)
  })
  it('proofs counts correct Impossible calls in any puzzle', () => {
    update(dd => { dd.sessions = [solve('pour', { proved: true }), solve('glow', { proved: true }), solve('pour')] })
    expect(proofs(getData())).toBe(2)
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
