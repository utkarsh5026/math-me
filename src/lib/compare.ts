import { int, pick, type Rng } from './rng'

/**
 * "Which is bigger?" — a number-sense drill. Exact calculation is too slow on
 * purpose; you have to estimate, round, or reason about structure (e.g. a product
 * of two numbers with a fixed sum is largest when they are equal).
 */
export interface Side { text: string; value: number }
export interface Pair { left: Side; right: Side }

const kinds: ((rng: Rng) => Side)[] = [
  rng => { const a = int(rng, 11, 79), b = int(rng, 11, 79); return { text: `${a} × ${b}`, value: a * b } },
  rng => { const d = int(rng, 3, 19), n = int(rng, 1, d - 1); return { text: `${n}/${d}`, value: n / d } },
  rng => { const p = pick(rng, [12, 15, 18, 22, 35, 40, 45, 65, 75]); const n = int(rng, 20, 240); return { text: `${p}% of ${n}`, value: (p * n) / 100 } },
  rng => { const b = int(rng, 2, 9), e = int(rng, 2, b < 4 ? 10 : 5); return { text: `${b}^${e}`, value: b ** e } },
  rng => { const n = int(rng, 10, 400); return { text: `√${n}`, value: Math.sqrt(n) } },
]

/** Generates two different expressions of the same kind whose values are within `closeness` of each other. */
export function makePair(rng: Rng, closeness = 0.12): Pair {
  for (let tries = 0; ; tries++) {
    const k = pick(rng, kinds)
    const left = k(rng), right = k(rng)
    if (left.text === right.text || left.value === right.value) continue
    const ratio = Math.max(left.value, right.value) / Math.min(left.value, right.value)
    if (ratio - 1 <= closeness || tries > 200) return { left, right }
  }
}
