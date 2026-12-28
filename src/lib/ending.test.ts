import { describe, expect, it } from 'vitest'
import { endingFor } from './ending'

describe('endingFor', () => {
  it('never plays a win for a round that just ran out', () => {
    expect(endingFor({ party: false, over: true })).toBe('over')
    expect(endingFor({ party: false })).toBeNull()
  })
  it('does not repeat a solve the page already played', () => {
    expect(endingFor({ party: true })).toBe('solved')
    expect(endingFor({ party: true, rang: true })).toBeNull()
    expect(endingFor({ party: false, rang: true, over: true })).toBeNull()
  })
  it('still tells a perfect solve after a plain solve sound', () => {
    expect(endingFor({ party: true, perfect: true })).toBe('perfect')
    expect(endingFor({ party: true, perfect: true, rang: true })).toBe('perfect')
  })
  it('puts a new best first, whatever else is true', () => {
    for (const party of [true, false]) for (const perfect of [true, false]) for (const rang of [true, false]) for (const over of [true, false])
      expect(endingFor({ party, perfect, rang, over, best: true })).toBe('best')
  })
})
