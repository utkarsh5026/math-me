import { beforeEach, describe, expect, it } from 'vitest'
import { completeDrill, completeOther, needsReview, summarise, type Answer } from './play'
import { chestAvailable } from './game'
import { dayKey } from './dates'
import { boardXp } from './puzzle'
import { puzzleStats } from './puzzleStats'
import { getData, playedOn, resetAll } from './storage'
import type { Problem } from './problems'

const prob = (text: string, answer: number, op: Problem['op']): Problem => ({ text, answer, op })
const ans = (problem: Problem, correct: boolean, ms: number, xp = 0): Answer => ({ problem, correct, ms, given: correct ? String(problem.answer) : '', xp })

const A = prob('2 + 3', 5, 'add'), M = prob('4 × 6', 24, 'mul'), T = prob('57 × 11', 627, 'trick')

describe('summarise', () => {
  it('counts, accuracy, average time of right answers only, and fast answers under 1s', () => {
    const s = summarise({ answers: [ans(A, true, 800), ans(A, false, 300), ans(M, true, 1200), ans(T, true, 2000)] })
    expect(s.n).toBe(4)
    expect(s.correct).toBe(3)
    expect(s.accuracy).toBe(0.75)
    expect(s.avgMs).toBeCloseTo((800 + 1200 + 2000) / 3, 10)
    expect(s.fastCount).toBe(1)
  })
  it('per-operation stats leave tricks out and count time only for right answers', () => {
    const s = summarise({ answers: [ans(A, true, 800), ans(A, false, 300), ans(M, true, 1200), ans(T, true, 2000)] })
    expect(s.perOp).toEqual({ add: { n: 2, correct: 1, totalMs: 800 }, mul: { n: 1, correct: 1, totalMs: 1200 } })
  })
  it('an empty game is 0% with no average time', () => {
    expect(summarise({ answers: [] })).toEqual({ n: 0, correct: 0, accuracy: 0, avgMs: 0, perOp: {}, fastCount: 0 })
  })
  it('exactly 1000ms is not "fast"', () => {
    expect(summarise({ answers: [ans(A, true, 1000), ans(A, true, 999)] }).fastCount).toBe(1)
  })
})

describe('needsReview', () => {
  it('misses always, right answers only when slower than 8s', () => {
    expect(needsReview(ans(A, false, 100))).toBe(true)
    expect(needsReview(ans(A, true, 8000))).toBe(false)
    expect(needsReview(ans(A, true, 8001))).toBe(true)
  })
})

describe('finishing a game', () => {
  beforeEach(() => resetAll())

  it('completeDrill saves the session, sends misses and slow answers to review, and awards XP plus 20 for finishing', () => {
    const slow = prob('9 × 7', 63, 'mul')
    const r = completeDrill('sprint', { answers: [ans(A, true, 900, 15), ans(M, false, 500), ans(slow, true, 9000, 10)], durationMs: 60000, bestCombo: 1, xp: 25 }, { tag: 'x' })
    const d = getData()
    expect(d.sessions).toHaveLength(1)
    expect(d.sessions[0]).toMatchObject({ mode: 'sprint', attempted: 3, correct: 2, score: 2, tag: 'x', bestCombo: 1, durationMs: 60000 })
    expect(Object.keys(d.cards).sort()).toEqual(['4 × 6', '9 × 7'])
    expect(r.xpGained).toBe(45)
    expect(d.xp).toBe(45)
  })

  it('a custom score is saved, and review: false keeps misses out of the deck', () => {
    completeDrill('review', { answers: [ans(M, false, 500)], durationMs: 1000, bestCombo: 0, xp: 0 }, { score: 7, review: false })
    expect(getData().sessions[0].score).toBe(7)
    expect(getData().cards).toEqual({})
  })

  it('a game with no answers gets no finishing bonus', () => {
    const r = completeDrill('sprint', { answers: [], durationMs: 1000, bestCombo: 0, xp: 0 })
    expect(r.xpGained).toBe(0)
  })

  it('completeOther records the score it is given', () => {
    const r = completeOther('target', { correct: 3, attempted: 4, durationMs: 90000, score: 3, xp: 120 })
    expect(getData().sessions[0]).toMatchObject({ mode: 'target', correct: 3, attempted: 4, score: 3 })
    expect(r.xpGained).toBe(140)
  })
  it('completeOther saves what a puzzle solve proved, and leaves it out otherwise', () => {
    completeOther('pour', { correct: 1, attempted: 1, durationMs: 1000, score: 4, xp: 50, tag: 'pour:6-10-5', stars: 3, proved: true })
    completeOther('glow', { correct: 1, attempted: 1, durationMs: 1000, score: 5, xp: 50, tag: '4', par: true })
    const [pour, glow] = getData().sessions
    expect(pour).toMatchObject({ stars: 3, proved: true })
    expect(glow).toMatchObject({ par: true })
    expect(JSON.parse(JSON.stringify(glow))).not.toHaveProperty('stars')
  })
})

describe('a retry of a finished board', () => {
  beforeEach(() => resetAll())
  const solve = (stars: number, paid?: number, more = {}) =>
    completeOther('pour', { correct: 1, attempted: 1, durationMs: 1000, score: 5, xp: boardXp(0, stars), stars, par: stars === 3, tag: 'pour:3-5-4', helped: false, paid, ...more })

  it('is marked as a retry, and a first try is not', () => {
    expect(solve(2).retry).toBe(false)
    expect(solve(3, boardXp(0, 2)).retry).toBe(true)
    expect(getData().sessions.map(s => s.retry)).toEqual([undefined, true])
  })

  it('pays only the third-star bonus, with no finishing bonus, and nothing without it', () => {
    expect(solve(2).xpGained).toBe(50)
    expect(solve(2, boardXp(0, 2)).xpGained).toBe(0)
    expect(solve(1, boardXp(0, 2)).xpGained).toBe(0)
    expect(solve(3, boardXp(0, 2)).xpGained).toBe(20)
    // One board pays the same in the end as solving it at par first time.
    expect(getData().xp).toBe(boardXp(0, 3) + 20)
  })

  it('does not count toward the daily goal or open the chest', () => {
    const goal = getData().dailyGoal
    for (let i = 1; i < goal; i++) solve(2)
    for (let i = 0; i < goal; i++) expect(solve(3, boardXp(0, 2)).goalJustMet).toBe(false)
    expect(playedOn(getData().sessions, dayKey())).toBe(goal - 1)
    expect(chestAvailable(getData())).toBe(false)
    expect(solve(2).goalJustMet).toBe(true)
    expect(chestAvailable(getData())).toBe(true)
  })

  it('stays out of the par rate and does not earn the par badges', () => {
    solve(2)
    // 6, 10 and 15 is a trap board, so this would earn "All Three" as well as "Measured" on a first try.
    const again = solve(3, boardXp(0, 2), { tag: 'pour:6-10-15-1' })
    expect(again.badges.map(b => b.id)).toEqual([])
    expect(puzzleStats(getData()).find(p => p.mode === 'pour')!.par).toEqual({ hit: 0, of: 1 })
    expect(solve(3, undefined, { tag: 'pour:6-10-15-1' }).badges.map(b => b.id)).toEqual(expect.arrayContaining(['par-pour', 'pour-trio']))
    expect(puzzleStats(getData()).find(p => p.mode === 'pour')!.par).toEqual({ hit: 1, of: 2 })
  })
})
