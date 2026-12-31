import { describe, expect, it } from 'vitest'
import { TUNE } from '../../lib/beatTables'
import { BARS, finish, part, PARTS, solo, together, type Sound } from './beatMusic'

const HALF = 0.33, SIXTEENTH = HALF / 2
const all = (who: number) => Array.from({ length: 16 }, (_, b) => part(who, b, HALF)).flat()
const loudest = (s: readonly Sound[]) => Math.max(...s.map(x => x.vol))

describe('the band', () => {
  it('has a part and a solo for every player', () => {
    PARTS.forEach((_, who) => { expect(all(who).length).toBeGreaterThan(0); expect(solo(who, HALF).length).toBeGreaterThan(0) })
  })
  it('starts every stroke on the beat or an even part of it', () => {
    // The seeds of a maraca that land late, up to 30 ms, belong to the stroke before them.
    for (const s of [0, 1, 2, 3].flatMap(w => [...all(w), ...solo(w, HALF)])) { const off = s.at - Math.floor(s.at / SIXTEENTH + 1e-6) * SIXTEENTH; expect(off).toBeLessThan(0.03) }
  })
  it('keeps inside its own beat, so the next one is never late', () => {
    for (const w of [0, 1, 2, 3]) for (const s of [...all(w), ...solo(w, HALF)]) expect(s.at).toBeLessThan(HALF * 2)
  })
  it('never holds a note a half step from the tune', () => {
    // An F under an E is a sweet seventh from far enough below; the same two next to each other would clash.
    for (const bar of BARS) for (const n of [...bar.bass, ...bar.horn]) for (const m of TUNE) expect(Math.abs(m - n)).not.toBe(1)
  })
  it('gives every player something a phone can play', () => {
    for (const w of [0, 1, 2, 3]) expect(loudest(all(w).filter(s => (s.k === 'tone' ? s.f >= 320 : s.k === 'hiss' ? s.from > 1000 : true)))).toBeGreaterThan(0.03)
  })
  it('leaves out who has lost the beat, and lets a new one show off', () => {
    expect(together(4, HALF, 2, 1)).toEqual(part(0, 4, HALF)); expect(together(4, HALF, 2, -1, 1)).toEqual([...part(0, 4, HALF), ...solo(1, HALF)]); expect(together(4, HALF, 0)).toEqual([])
  })
  it('ends on a bigger chord with more of them', () => {
    const n = [0, 1, 2, 3, 4].map(k => finish(k, 0.6).length); expect(n).toEqual([...n].sort((a, b) => a - b)); expect(new Set(n).size).toBe(5)
  })
})
