import type { Problem } from './problems'
import type { Card } from './storage'
import { getData, update } from './storage'
import { dayNumber } from './dates'

/**
 * A Leitner spaced-repetition deck for problems you got wrong or answered slowly.
 *
 * Memory decays, and each successful recall from memory makes the trace decay more
 * slowly. So the ideal moment to review is *just before* you would forget. Leitner
 * approximates that with boxes: a card starts in box 1 (due again tomorrow); every
 * correct recall promotes it one box (longer gap); a miss sends it back to box 1.
 * After surviving box 5, the fact is considered mastered and leaves the deck.
 */
export const INTERVALS = [0, 1, 2, 4, 8, 16] // days until due, indexed by box
export const MAX_BOX = 5

/** Answering slower than this counts as "not fluent yet" even if correct. */
export const SLOW_MS = 8000

export function addMiss(p: Problem) {
  update(d => {
    const prev = d.cards[p.text]
    d.cards[p.text] = {
      text: p.text, answer: p.answer, op: p.op,
      box: 1, due: dayNumber() + INTERVALS[0], // due today: review it once the session ends
      lapses: (prev?.lapses ?? 0) + 1,
    }
  })
}

export function review(text: string, correct: boolean) {
  update(d => {
    const c = d.cards[text]
    if (!c) return
    if (!correct) {
      c.box = 1
      c.lapses++
      c.due = dayNumber() + INTERVALS[1]
    } else if (c.box >= MAX_BOX) {
      delete d.cards[text]
    } else {
      c.box++
      c.due = dayNumber() + INTERVALS[c.box]
    }
  })
}

export function dueCards(today = dayNumber()): Card[] {
  return Object.values(getData().cards).filter(c => c.due <= today)
}
