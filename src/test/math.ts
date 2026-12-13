/**
 * Test-only helpers. An independent way to read problem text and work out
 * its value, so tests never trust the code they are checking.
 */

export interface Parsed {
  kind: 'add' | 'sub' | 'mul' | 'div' | 'sq' | 'pct'
  a: number
  b: number
  value: number
}

/** Reads "47 + 6", "53 − 6", "47 × 6", "282 ÷ 6", "47²" and "15% of 80". */
export function parse(text: string): Parsed {
  let m = /^(\d+) ([+−×÷]) (\d+)$/.exec(text)
  if (m) {
    const a = Number(m[1]), b = Number(m[3])
    switch (m[2]) {
      case '+': return { kind: 'add', a, b, value: a + b }
      case '−': return { kind: 'sub', a, b, value: a - b }
      case '×': return { kind: 'mul', a, b, value: a * b }
      case '÷': return { kind: 'div', a, b, value: a / b }
    }
  }
  m = /^(\d+)²$/.exec(text)
  if (m) { const n = Number(m[1]); return { kind: 'sq', a: n, b: n, value: n * n } }
  m = /^(\d+)% of (\d+)$/.exec(text)
  if (m) { const p = Number(m[1]), n = Number(m[2]); return { kind: 'pct', a: p, b: n, value: (p * n) / 100 } }
  throw new Error(`Unrecognised problem text: ${JSON.stringify(text)}`)
}

/**
 * The answer pad (Drill.tsx) keeps digits only, at most 9 of them, and accepts
 * the moment Number(typed) equals the answer. So every answer must be a whole,
 * non-negative number that can be typed that way.
 */
export function typeable(answer: number): boolean {
  const s = String(answer)
  return Number.isInteger(answer) && answer >= 0 && /^\d{1,9}$/.test(s) && Number(s) === answer
}

/** Last whole number after "Answer:" in a worked example's steps. */
export function exampleAnswer(steps: string[]): number {
  const last = steps[steps.length - 1]
  const m = /Answer:.*?(\d+)\s*$/.exec(last)
  if (!m) throw new Error(`No answer in step: ${last}`)
  return Number(m[1])
}
