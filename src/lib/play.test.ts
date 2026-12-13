import { beforeEach, describe, expect, it } from 'vitest'
import { completeDrill, completeOther, needsReview, summarise, type Answer } from './play'
import { getData, resetAll } from './storage'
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
