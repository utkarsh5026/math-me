import { describe, expect, it } from 'vitest'
import { linePoints, OPS, PERKS, type PerkId } from './deckrun'
import { scoreParts } from './deckrunScore'
import { seeded } from './rng'

// A line is counted card by card on the table. Whatever the cards say they
// score has to add up to what the rules say the line is worth.

const some = <T,>(rng: () => number, n: number, pick: (r: number) => T) => Array.from({ length: n }, () => pick(rng()))

describe('scoring a line card by card', () => {
  it('adds up to the line for every set of perks', () => {
    const rng = seeded(7)
    for (let mask = 0; mask < 256; mask++) for (let k = 0; k < 12; k++) {
      const perks = new Set<PerkId>(PERKS.filter((_, i) => mask & (1 << i)).map(p => p.id)), n = 2 + (k % 3)
      const faces = some(rng, n, r => 1 + Math.floor(r * 10)), ops = some(rng, n - 1, r => OPS[Math.floor(r * 4)])
      const { parts, bonus } = scoreParts(faces, ops, perks, 3)
      expect(parts.map(p => p.kind)).toEqual(Array.from({ length: n * 2 - 1 }, (_, i) => (i % 2 ? 'op' : 'num')))
      expect(parts.reduce((a, p) => a + p.points, 0) + bonus).toBe(linePoints(faces, ops, perks, 3))
      expect(bonus).toBe(perks.has('allin') && n === 4 ? 25 : 0)
      // The last step on a card is what it scores, and no perk fires for nothing.
      for (const p of parts) { expect(p.perks.at(-1)?.to ?? p.base).toBe(p.points); if (p.perks.length) expect(p.points).toBeGreaterThan(p.base) }
    }
  })
  it('puts each perk on the card it fired on', () => {
    const all = new Set<PerkId>(PERKS.map(p => p.id)), { parts, bonus } = scoreParts([3, 9, 6, 2], ['*', '/', '-'], all, 3)
    expect(parts.map(p => p.perks.map(k => `${k.id} ${k.label} ${k.to}`))).toEqual([
      ['primes ×2 6'], ['times ×2 16'], [], ['sharp ×3 45'], ['evens +4 10'], ['minus ×2 16'], ['primes ×2 4', 'evens +4 8', 'finish ×3 24'],
    ])
    expect(bonus).toBe(25)
  })
})
