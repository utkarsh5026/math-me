import { describe, expect, it } from 'vitest'
import { dayKey, dayNumber, dayNumberFromKey, formatMs } from './dates'

describe('dates', () => {
  it('dayKey uses the local calendar date', () => {
    expect(dayKey(new Date(2026, 11, 13, 0, 5))).toBe('2026-12-13')
    expect(dayKey(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01')
  })
  it('dayNumber and dayNumberFromKey agree and count whole days', () => {
    const d = new Date(2026, 11, 13, 18, 0)
    expect(dayNumber(d)).toBe(dayNumberFromKey('2026-12-13'))
    expect(dayNumberFromKey('1970-01-01')).toBe(0)
    expect(dayNumberFromKey('2026-12-14') - dayNumberFromKey('2026-12-13')).toBe(1)
    expect(dayNumberFromKey('2025-03-01') - dayNumberFromKey('2025-02-28')).toBe(1)
    expect(dayNumberFromKey('2024-03-01') - dayNumberFromKey('2024-02-28')).toBe(2) // leap year
  })
  it('formatMs shows ms, seconds or minutes', () => {
    expect(formatMs(0)).toBe('0ms')
    expect(formatMs(999.4)).toBe('999ms')
    expect(formatMs(1000)).toBe('1.0s')
    expect(formatMs(59949)).toBe('59.9s')
    expect(formatMs(60000)).toBe('1:00')
    expect(formatMs(125000)).toBe('2:05')
  })
})
