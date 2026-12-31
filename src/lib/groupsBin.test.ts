import { describe, expect, it } from 'vitest'
import { binMood, chewFor, CHEW_MS, CHEW_MS_STILL, lookOf } from './groupsBin'

describe('Groups bin moods', () => {
  const base = { words: 0, open: false, chewing: false, bad: false, solved: false }

  it('opens for a word in your hand while it has room, whatever its count', () => {
    for (const words of [0, 1, 2, 3]) expect(binMood({ ...base, words, open: true })).toBe('open')
    expect(binMood({ ...base, words: 4, open: true })).not.toBe('open')
  })

  it('waits, licking its lips, with two or three words in', () => {
    expect(binMood({ ...base, words: 0 })).toBe('idle')
    expect(binMood({ ...base, words: 1 })).toBe('idle')
    expect(binMood({ ...base, words: 2 })).toBe('wait')
    expect(binMood({ ...base, words: 3 })).toBe('wait')
  })

  it('chews until the answer is in, then grins or spits', () => {
    expect(binMood({ ...base, words: 4, chewing: true })).toBe('chew')
    expect(binMood({ ...base, words: 4, chewing: true, open: true })).toBe('chew')
    expect(binMood({ ...base, words: 4, solved: true })).toBe('yum')
    expect(binMood({ ...base, words: 4, bad: true })).toBe('yuck')
  })

  it('chews for one fixed time, set only by reduced motion', () => {
    expect(chewFor(false)).toBe(CHEW_MS)
    expect(chewFor(true)).toBe(CHEW_MS_STILL)
    expect(CHEW_MS).toBeGreaterThanOrEqual(900)
  })

  it('left bins eye the right ones and the other way round', () => {
    expect([0, 1, 2, 3].map(lookOf)).toEqual([1, -1, 1, -1])
  })
})
