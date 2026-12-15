import { int, pick, type Rng } from './rng'

export type Op = 'add' | 'sub' | 'mul' | 'div' | 'sq' | 'pct'

export const OPS: { id: Op; label: string; symbol: string }[] = [
  { id: 'add', label: 'Addition', symbol: '+' },
  { id: 'sub', label: 'Subtraction', symbol: '−' },
  { id: 'mul', label: 'Multiplication', symbol: '×' },
  { id: 'div', label: 'Division', symbol: '÷' },
  { id: 'sq', label: 'Squares', symbol: 'x²' },
  { id: 'pct', label: 'Percentages', symbol: '%' },
]

export interface Problem {
  /** What the player sees, e.g. "47 × 6". Also the identity used by the review deck. */
  text: string
  answer: number
  op: Op | 'trick'
}

export const MIN_LEVEL = 1
export const MAX_LEVEL = 10
const clampLevel = (l: number) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(l)))

// Operand ranges per level: [aLo, aHi, bLo, bHi]. Index 0 = level 1.
// Exported for Sprint's surprise cards (src/lib/sprint.ts), which build sums from the same ranges.
export const ADD: [number, number, number, number][] = [
  [2, 9, 2, 9], [10, 49, 2, 9], [10, 49, 10, 49], [10, 99, 10, 99], [100, 499, 10, 99],
  [100, 999, 10, 99], [100, 999, 100, 999], [1000, 4999, 100, 999], [1000, 9999, 100, 999], [1000, 9999, 1000, 9999],
]
export const MUL: [number, number, number, number][] = [
  [2, 5, 2, 9], [2, 9, 2, 9], [2, 12, 2, 12], [10, 19, 2, 9], [10, 99, 2, 9],
  [10, 19, 10, 19], [10, 99, 10, 19], [100, 999, 2, 9], [10, 99, 10, 99], [100, 999, 10, 99],
]
export const SQ: [number, number][] = [
  [2, 9], [2, 12], [2, 15], [11, 20], [11, 25], [21, 40], [26, 50], [41, 75], [51, 99], [90, 130],
]
const PCT: number[][] = [
  [10, 50], [10, 20, 50], [10, 20, 25, 50], [5, 10, 20, 25, 50, 75], [5, 15, 20, 25, 30, 75],
  [5, 15, 30, 40, 60, 75], [12, 15, 35, 45, 60, 80], [8, 12, 35, 45, 65, 85], [4, 8, 12, 16, 35, 65], [3, 7, 12, 17, 33, 66],
]

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

export function generate(op: Op, level: number, rng: Rng = Math.random): Problem {
  const L = clampLevel(level) - 1
  switch (op) {
    case 'add': {
      const [a1, a2, b1, b2] = ADD[L]
      const a = int(rng, a1, a2), b = int(rng, b1, b2)
      return rng() < 0.5 ? { text: `${a} + ${b}`, answer: a + b, op } : { text: `${b} + ${a}`, answer: a + b, op }
    }
    case 'sub': {
      // Build it backwards so the answer is never negative: (b + c) − b = c
      const [a1, a2, b1, b2] = ADD[L]
      const b = int(rng, a1, a2), c = int(rng, b1, b2)
      return { text: `${b + c} − ${b}`, answer: c, op }
    }
    case 'mul': {
      const [a1, a2, b1, b2] = MUL[L]
      const a = int(rng, a1, a2), b = int(rng, b1, b2)
      return rng() < 0.5 ? { text: `${a} × ${b}`, answer: a * b, op } : { text: `${b} × ${a}`, answer: a * b, op }
    }
    case 'div': {
      // Division is multiplication run in reverse: (a × b) ÷ b = a, always a whole number.
      const [a1, a2, b1, b2] = MUL[L]
      const a = int(rng, a1, a2), b = int(rng, Math.max(2, b1), b2)
      return { text: `${a * b} ÷ ${b}`, answer: a, op }
    }
    case 'sq': {
      const [lo, hi] = SQ[L]
      const n = int(rng, lo, hi)
      return { text: `${n}²`, answer: n * n, op }
    }
    case 'pct': {
      const p = pick(rng, PCT[L])
      // p% of n is whole exactly when n is a multiple of 100 / gcd(p, 100)
      const step = 100 / gcd(p, 100)
      const maxK = Math.max(2, Math.floor((L < 4 ? 400 : 1200) / step))
      const n = step * int(rng, 1, maxK)
      return { text: `${p}% of ${n}`, answer: (p * n) / 100, op }
    }
  }
}

export function generateMixed(ops: Op[], level: number | Partial<Record<Op, number>>, rng: Rng = Math.random): Problem {
  const op = pick(rng, ops)
  const lv = typeof level === 'number' ? level : (level[op] ?? 3)
  return generate(op, lv, rng)
}
