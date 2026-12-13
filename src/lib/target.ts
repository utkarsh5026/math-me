import { int, type Rng } from './rng'

/**
 * "Hit the target": combine four numbers with + − × ÷ to make the target.
 * Each number must be used exactly once. Exact rational arithmetic is used so
 * that solutions like 8 ÷ (3 − 8 ÷ 3) = 24 are found despite the fractions.
 */

type Frac = [number, number] // numerator, denominator (den > 0)
const g = (a: number, b: number): number => (b === 0 ? Math.abs(a) : g(b, a % b))
const norm = ([n, d]: Frac): Frac => { if (d < 0) { n = -n; d = -d } const k = g(n, d) || 1; return [n / k, d / k] }
const add = (a: Frac, b: Frac) => norm([a[0] * b[1] + b[0] * a[1], a[1] * b[1]])
const sub = (a: Frac, b: Frac) => norm([a[0] * b[1] - b[0] * a[1], a[1] * b[1]])
const mul = (a: Frac, b: Frac) => norm([a[0] * b[0], a[1] * b[1]])
const div = (a: Frac, b: Frac): Frac | null => (b[0] === 0 ? null : norm([a[0] * b[1], a[1] * b[0]]))

interface Item { v: Frac; e: string }

/**
 * Returns one solution expression, or null if none exists. With
 * `wholeOnly`, every step must give a whole number (negatives are fine), so
 * a hand that is solvable but not this way needs a fraction somewhere.
 */
export function solve(nums: number[], target = 24, wholeOnly = false): string | null {
  const start: Item[] = nums.map(n => ({ v: [n, 1], e: String(n) }))
  const seen = new Set<string>()
  const rec = (items: Item[]): string | null => {
    if (items.length === 1) return items[0].v[0] === target && items[0].v[1] === 1 ? items[0].e : null
    const key = items.map(i => `${i.v[0]}/${i.v[1]}`).sort().join(',')
    if (seen.has(key)) return null
    seen.add(key)
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue
        const a = items[i], b = items[j]
        const rest = items.filter((_, k) => k !== i && k !== j)
        const cands: (Item | null)[] = [
          i < j ? { v: add(a.v, b.v), e: `(${a.e} + ${b.e})` } : null,
          { v: sub(a.v, b.v), e: `(${a.e} − ${b.e})` },
          i < j ? { v: mul(a.v, b.v), e: `${a.e} × ${b.e}` } : null,
        ]
        const q = div(a.v, b.v)
        if (q) cands.push({ v: q, e: `${a.e} ÷ ${wrap(b.e)}` })
        for (const c of cands) {
          if (!c || (wholeOnly && c.v[1] !== 1)) continue
          const r = rec([...rest, c])
          if (r) return r
        }
      }
    }
    return null
  }
  const r = rec(start)
  return r ? stripOuter(r) : null
}

const wrap = (e: string) => (/^\d+$/.test(e) || (e.startsWith('(') && balancedOuter(e)) ? e : `(${e})`)
function balancedOuter(e: string) {
  let depth = 0
  for (let i = 0; i < e.length; i++) {
    if (e[i] === '(') depth++
    else if (e[i] === ')') { depth--; if (depth === 0 && i < e.length - 1) return false }
  }
  return true
}
const stripOuter = (e: string) => (e.startsWith('(') && balancedOuter(e) ? e.slice(1, -1) : e)

/**
 * A fraction trap: the hand makes the target, but only by passing through a
 * fraction, as in 8 ÷ (3 − 8 ÷ 3) = 24. Whole-number habits can't find these.
 */
export const needsFraction = (nums: number[], target = 24) =>
  solve(nums, target) !== null && solve(nums, target, true) === null

export function newPuzzle(rng: Rng, max = 9, target = 24): { nums: number[]; solution: string } {
  for (;;) {
    const nums = [0, 0, 0, 0].map(() => int(rng, 1, max))
    const s = solve(nums, target)
    if (s) return { nums, solution: s }
  }
}

// ---------- A small, safe expression evaluator (no eval) ----------

export type EvalResult = { ok: true; value: Frac; used: number[] } | { ok: false; error: string }

/** Grammar: expr = term (('+'|'-') term)* ; term = factor (('*'|'/') factor)* ; factor = number | '(' expr ')' */
export function evaluate(src: string): EvalResult {
  const s = src.replace(/[×xX*]/g, '*').replace(/[÷/]/g, '/').replace(/[−–]/g, '-').replace(/\s+/g, '')
  let i = 0
  const used: number[] = []
  const fail = (error: string): never => { throw new Error(error) }
  const expr = (): Frac => {
    let v = term()
    while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = term(); v = op === '+' ? add(v, r) : sub(v, r) }
    return v
  }
  const term = (): Frac => {
    let v = factor()
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++]; const r = factor()
      if (op === '*') v = mul(v, r)
      else v = div(v, r) ?? fail('Division by zero')
    }
    return v
  }
  const factor = (): Frac => {
    if (s[i] === '(') { i++; const v = expr(); if (s[i] !== ')') fail('Missing )'); i++; return v }
    const m = /^\d+/.exec(s.slice(i))
    if (!m) fail(i >= s.length ? 'Incomplete expression' : `Unexpected "${s[i]}"`)
    i += m![0].length
    const n = Number(m![0])
    used.push(n)
    return [n, 1]
  }
  try {
    if (!s) return { ok: false, error: 'Type an expression' }
    const v = expr()
    if (i < s.length) fail(`Unexpected "${s[i]}"`)
    return { ok: true, value: v, used }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

export function usesExactly(used: number[], nums: number[]): boolean {
  const a = used.slice().sort((x, y) => x - y), b = nums.slice().sort((x, y) => x - y)
  return a.length === b.length && a.every((v, k) => v === b[k])
}
