import { linePoints, OP_POINTS, type Op, type PerkId } from '../lib/deckrun'

/** One card's share of a line: what it is worth by itself, and what each perk makes of it. */
export interface Part { kind: 'num' | 'op'; base: number; perks: { id: PerkId; label: string; to: number }[]; points: number }

const PRIMES = [2, 3, 5, 7]

/**
 * A line's points card by card, in the order they lie (number, operator,
 * number...), and what All in adds for the whole line. The rules only give the
 * total, and the shares add up to exactly that (tested for every perk).
 */
export function scoreParts(faces: readonly number[], ops: readonly Op[], perks: ReadonlySet<PerkId>, opCount: number): { parts: Part[]; bonus: number } {
  const parts: Part[] = []
  const part = (kind: Part['kind'], base: number, steps: [PerkId, boolean, string, (p: number) => number][]) => {
    let points = base
    const got: Part['perks'] = []
    for (const [id, on, label, go] of steps) if (on && perks.has(id)) { points = go(points); got.push({ id, label, to: points }) }
    parts.push({ kind, base, perks: got, points })
  }
  faces.forEach((f, i) => {
    const op = ops[i - 1]
    if (op) part('op', OP_POINTS[op], [['sharp', op === '/', '×3', p => p * 3], ['times', op === '*', '×2', p => p * 2], ['minus', op === '-', '×2', p => p * 2]])
    part('num', f, [['primes', PRIMES.includes(f), '×2', p => p * 2], ['evens', f % 2 === 0, '+4', p => p + 4], ['finish', i === faces.length - 1, '×3', p => p * 3]])
  })
  return { parts, bonus: linePoints(faces, ops, perks, opCount) - parts.reduce((a, p) => a + p.points, 0) }
}
