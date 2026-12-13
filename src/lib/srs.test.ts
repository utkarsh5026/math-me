import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addMiss, dueCards, INTERVALS, MAX_BOX, review, SLOW_MS } from './srs'
import { getData, resetAll } from './storage'
import { dayNumber } from './dates'
import type { Problem } from './problems'

const p: Problem = { text: '47 × 6', answer: 282, op: 'mul' }
const card = () => getData().cards[p.text]

describe('Leitner review deck', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 13, 12, 0))
    resetAll()
  })
  afterEach(() => vi.useRealTimers())

  it('uses boxes 1–5 with 0/1/2/4/8/16-day gaps and an 8s "slow" line', () => {
    expect(INTERVALS).toEqual([0, 1, 2, 4, 8, 16])
    expect(MAX_BOX).toBe(5)
    expect(SLOW_MS).toBe(8000)
  })

  it('a miss makes a box-1 card that is due today', () => {
    addMiss(p)
    expect(card()).toEqual({ text: '47 × 6', answer: 282, op: 'mul', box: 1, due: dayNumber(), lapses: 1 })
    expect(dueCards().map(c => c.text)).toEqual(['47 × 6'])
  })

  it('each right answer moves it up a box and pushes the next review out: 2, 4, 8, 16 days', () => {
    addMiss(p)
    const today = dayNumber()
    const steps: [number, number][] = []
    for (let k = 0; k < 4; k++) { review(p.text, true); steps.push([card().box, card().due - today]) }
    expect(steps).toEqual([[2, 2], [3, 4], [4, 8], [5, 16]])
  })

  it('a right answer in box 5 means mastered: the card leaves the deck', () => {
    addMiss(p)
    for (let k = 0; k < 4; k++) review(p.text, true)
    expect(card().box).toBe(5)
    review(p.text, true)
    expect(card()).toBeUndefined()
  })

  it('a wrong answer sends it back to box 1, due tomorrow, and counts a lapse', () => {
    addMiss(p)
    review(p.text, true)
    review(p.text, true)
    review(p.text, false)
    expect(card()).toMatchObject({ box: 1, due: dayNumber() + 1, lapses: 2 })
  })

  it('missing the same problem again resets the card and adds a lapse', () => {
    addMiss(p)
    review(p.text, true)
    addMiss(p)
    expect(card()).toMatchObject({ box: 1, due: dayNumber(), lapses: 2 })
  })

  it('reviewing a card that is not in the deck does nothing', () => {
    review('1 + 1', true)
    review('1 + 1', false)
    expect(getData().cards).toEqual({})
  })

  it('dueCards only returns cards due on or before the day asked about', () => {
    addMiss(p)
    review(p.text, true) // due in 2 days
    addMiss({ text: '9²', answer: 81, op: 'sq' }) // due today
    const today = dayNumber()
    expect(dueCards(today).map(c => c.text)).toEqual(['9²'])
    expect(dueCards(today + 1).map(c => c.text)).toEqual(['9²'])
    expect(dueCards(today + 2).map(c => c.text).sort()).toEqual(['47 × 6', '9²'])
  })
})
