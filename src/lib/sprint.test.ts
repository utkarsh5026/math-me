import { describe, expect, it } from 'vitest'
import {
  BANK_START, BLITZ_MS, bump, card, chainable, check, DEALT, DOWN, niceStep, SIGNS, step, twistKind, flashMs, ghostAt, isRight, KIND_ORDER, KINDS, maybeTwist, nearMiss, nextKind, points, ramp,
  show, solution, SPRINT_OPS, startMs, sum, targetMs, thin, toProblem, TWISTS, UP_FAST, UP_SLOW, type Card, type Kind, type SprintOp, type Sum, type Twist,
} from './sprint'
import { seeded } from './rng'
import { parse } from '../test/math'

const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1)
const whole = (x: number) => Number.isInteger(x) && x >= 0

/** Works out a boss card's value from its text alone: "(47 × 6) + 9". */
function boss(text: string): number {
  const m = /^\((.+)\) ([×+−÷]) (\d+)$/.exec(text)
  if (!m) throw new Error(`Not a boss sum: ${text}`)
  const v = parse(m[1]).value, k = Number(m[3])
  return m[2] === '×' ? v * k : m[2] === '+' ? v + k : m[2] === '−' ? v - k : v / k
}

/** Works out "47 × 23 + 18", "11 + 52 + 9", "47² + 3": × and ² before + and −, left to right. Independent of the code under test. */
function evaluate(text: string): number {
  const terms = text.split(' ')
  const val = (t: string) => (t.endsWith('²') ? Number(t.slice(0, -1)) ** 2 : Number(t))
  // Fold × first into a list of [sign, product] parts, then add them up.
  const parts: [string, number][] = [['+', val(terms[0])]]
  for (let i = 1; i < terms.length; i += 2) {
    const op = terms[i], n = val(terms[i + 1])
    if (op === '×') parts[parts.length - 1][1] *= n
    else parts.push([op, n])
  }
  return parts.reduce((t, [op, n]) => (op === '+' ? t + n : t - n), 0)
}
const SIGN_FN: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b }

/** Fills the ? in a missing-number card and checks the equation holds. */
function holds(text: string, n: number): boolean {
  const [lhs, rhs] = text.replace('?', String(n)).split(' = ')
  return parse(lhs).value === Number(rhs)
}

describe('sum', () => {
  it('gives whole, non-negative parts that match the shown sum, for every op and level', () => {
    const rng = seeded(1)
    for (const op of SPRINT_OPS) for (const L of LEVELS) for (let i = 0; i < 300; i++) {
      const s = sum(op, L, rng)
      expect(s.op).toBe(op)
      expect(whole(s.c)).toBe(true)
      expect(parse(show(s)).value).toBe(s.c)
    }
  })
  it('rounds and clamps the level', () => {
    const rng = seeded(2)
    for (let i = 0; i < 200; i++) {
      expect(sum('add', 0, rng).c).toBeLessThanOrEqual(18)
      expect(sum('sq', 99, rng).a).toBeGreaterThanOrEqual(90)
      expect(sum('mul', 1.4, rng).c).toBeLessThanOrEqual(45)
    }
  })
})

describe('bump', () => {
  it('makes the same kind of sum with a bigger answer that still matches its text', () => {
    const rng = seeded(3)
    for (const op of SPRINT_OPS) for (let i = 0; i < 50; i++) {
      const s = sum(op, 4, rng), t = bump(s)
      expect(t.op).toBe(op)
      expect(t.c).toBeGreaterThan(s.c)
      expect(parse(show(t)).value).toBe(t.c)
    }
  })
})

describe('nearMiss', () => {
  it('is always a whole number, not negative, and never the answer', () => {
    const rng = seeded(4)
    for (const op of SPRINT_OPS) for (const L of LEVELS) for (let i = 0; i < 200; i++) {
      const s = sum(op, L, rng), x = nearMiss(s, rng)
      expect(whole(x)).toBe(true)
      expect(x).not.toBe(s.c)
    }
  })
  it('can swap the last two digits, and step one times-table row away', () => {
    const swaps = new Set<number>(), steps = new Set<number>()
    const m: Sum = { op: 'mul', a: 7, b: 8, c: 56 }, q: Sum = { op: 'sq', a: 12, b: 2, c: 144 }
    for (let seed = 0; seed < 400; seed++) { swaps.add(nearMiss(m, seeded(seed))); steps.add(nearMiss(q, seeded(seed))) }
    expect(swaps.has(65)).toBe(true)
    expect(swaps.has(63)).toBe(true) // 56 + 7
    expect(steps.has(168)).toBe(true) // 13² − 1
    expect(nearMiss({ op: 'add', a: 1, b: 1, c: 2 }, () => 0.99)).toBeGreaterThanOrEqual(0)
  })
})

describe('card', () => {
  const N = 120
  it('deals fair cards of every kind, op and level', () => {
    const rng = seeded(5)
    for (const kind of KIND_ORDER) for (const op of SPRINT_OPS) for (const L of LEVELS) for (let i = 0; i < N; i++) {
      const c = card(kind, [op], L, rng)
      expect(c.kind).toBe(kind)
      if (['calc', 'missing', 'tf', 'bigger', 'flash', 'boss', 'which'].includes(kind)) expect(c.op).toBe(op)
      expect(c.level).toBe(L)
      switch (c.kind) {
        case 'calc': case 'flash':
          expect(parse(c.text).value).toBe(c.answer)
          break
        case 'missing':
          expect(c.text.split('?').length).toBe(2)
          expect(whole(c.answer)).toBe(true)
          expect(holds(c.text, c.answer)).toBe(true)
          break
        case 'tf': {
          const [lhs, rhs] = c.text.split(' = ')
          expect(parse(lhs).value).toBe(c.truth)
          expect(Number(rhs)).toBe(c.shown)
          expect(c.answer).toBe(c.shown === c.truth)
          break
        }
        case 'bigger': {
          const [l, r] = c.values
          expect(parse(c.left).value).toBe(l)
          expect(parse(c.right).value).toBe(r)
          expect(l).not.toBe(r)
          expect(c.answer).toBe(l > r ? 'L' : 'R')
          expect(c.text).toBe(`${c.left} or ${c.right}`)
          break
        }
        case 'boss':
          expect(whole(c.answer)).toBe(true)
          expect(boss(c.text)).toBe(c.answer)
          break
        case 'sign': {
          const m = /^(\d+) \? (\d+) = (\d+)$/.exec(c.text)!
          const [a, b, v] = [Number(m[1]), Number(m[2]), Number(m[3])]
          expect([a, b, v]).toEqual([c.a, c.b, c.c])
          // Exactly one sign fits, and it's the answer.
          expect(SIGNS.filter(g => SIGN_FN[g](a, b) === v)).toEqual([c.answer])
          break
        }
        case 'parity':
          expect(evaluate(c.text)).toBe(c.value)
          expect(c.value).toBeGreaterThanOrEqual(0)
          expect(c.answer).toBe(c.value % 2 ? 'odd' : 'even')
          // The reason has the same shape as the sum, with each number's own parity.
          expect(c.why).toBe(c.text.replace(/\d+/g, n => (Number(n) % 2 ? 'odd' : 'even')))
          break
        case 'last':
          expect(evaluate(c.text)).toBe(c.value)
          expect(c.answer).toBe(c.value % 10)
          expect(Number(c.why.split(' = ')[1]) % 10).toBe(c.answer)
          // No factor ends in 0, which would make it trivial.
          for (const n of c.text.match(/\d+/g)!) expect(Number(n) % 10).not.toBe(0)
          break
        case 'estimate': {
          expect(evaluate(c.text)).toBe(c.value)
          expect(c.options).toContain(c.answer)
          const d = c.options.map(o => Math.abs(o - c.value))
          const near = Math.min(...d), stepSize = c.options[1] - c.options[0]
          expect(Math.abs(c.answer - c.value)).toBe(near)
          // Clearly nearest: every other option is at least 0.4 of a step further away.
          for (const x of d) if (x !== near) expect(x - near).toBeGreaterThanOrEqual(0.4 * stepSize)
          expect(c.options[2] - c.options[1]).toBe(stepSize)
          expect(c.options[0]).toBeGreaterThan(0)
          break
        }
        case 'chain': {
          const m = /^ans ([+−×÷]) (\d+)$/.exec(c.text)!
          expect(SIGN_FN[m[1]](c.prev, Number(m[2]))).toBe(c.answer)
          expect(whole(c.answer)).toBe(true)
          break
        }
        case 'which': {
          expect(c.options.length).toBe(3)
          expect(new Set(c.options).size).toBe(3)
          expect(Number(c.text)).toBe(c.target)
          c.options.forEach((o, i) => expect(parse(o).value === c.target).toBe(i === c.answer))
          break
        }
      }
    }
  })
  it('hides either side of a subtraction or division, and the root of a square', () => {
    const rng = seeded(6)
    const texts = { sub: new Set<boolean>(), div: new Set<boolean>() }
    for (let i = 0; i < 200; i++) {
      for (const op of ['sub', 'div'] as const) texts[op].add(card('missing', [op], 3, rng).text.startsWith('?'))
      expect(card('missing', ['sq'], 3, rng).text).toMatch(/^\?² = \d+$/)
      expect(card('missing', ['add'], 3, rng).text.startsWith('?')).toBe(false)
    }
    expect([...texts.sub].sort()).toEqual([false, true])
    expect([...texts.div].sort()).toEqual([false, true])
  })
  it('deals true and false about evenly, with close wrong answers', () => {
    const rng = seeded(7)
    let yes = 0, gaps = 0
    for (let i = 0; i < 2000; i++) {
      const c = card('tf', ['mul'], 5, rng) as Extract<Card, { kind: 'tf' }>
      if (c.answer) yes++
      else gaps += Math.abs(c.shown - c.truth) / c.truth
    }
    expect(yes / 2000).toBeGreaterThan(0.45)
    expect(yes / 2000).toBeLessThan(0.55)
    expect(gaps / (2000 - yes)).toBeLessThan(0.25)
  })
  it('keeps "which is bigger" close: most pairs are within 12%', () => {
    const rng = seeded(8)
    let close = 0
    for (let i = 0; i < 1000; i++) {
      const c = card('bigger', ['add', 'mul'], 6, rng) as Extract<Card, { kind: 'bigger' }>
      const [l, r] = c.values
      if (Math.abs(l - r) / Math.max(l, r) < 0.12) close++
    }
    expect(close).toBeGreaterThan(900)
  })
  it('still deals two different sums when chance keeps giving the same one', () => {
    for (const op of SPRINT_OPS) {
      const c = card('bigger', [op], 3, () => 0) as Extract<Card, { kind: 'bigger' }>
      expect(c.values[0]).not.toBe(c.values[1])
      expect(parse(c.right).value).toBe(c.values[1])
      expect(c.answer).toBe('R')
    }
  })
  it('uses every second step on a boss sum, and builds a square boss from times tables', () => {
    const rng = seeded(9), seen = new Set<string>()
    for (let i = 0; i < 600; i++) {
      const c = card('boss', ['mul', 'add'], 1 + (i % 6), rng)
      seen.add(c.text.split(') ')[1][0])
      expect(card('boss', ['sq'], 4, rng).text).toMatch(/^\(\d+ × \d+\)/)
    }
    expect([...seen].sort()).toEqual(['+', '×', '÷', '−'].sort())
  })
})

describe('checking and showing answers', () => {
  const calc: Card = { kind: 'calc', op: 'add', text: '7 + 5', answer: 12, level: 1 }
  const miss: Card = { kind: 'missing', op: 'mul', text: '7 × ? = 56', answer: 8, level: 2 }
  const tfT: Card = { kind: 'tf', op: 'mul', text: '7 × 8 = 56', answer: true, shown: 56, truth: 56, level: 2 }
  const tfF: Card = { kind: 'tf', op: 'mul', text: '7 × 8 = 54', answer: false, shown: 54, truth: 56, level: 2 }
  const bigL: Card = { kind: 'bigger', op: 'mul', text: '9 × 7 or 8 × 8', left: '9 × 7', right: '8 × 8', answer: 'R', values: [63, 64], level: 3 }
  const bigR: Card = { ...bigL, answer: 'L', left: '8 × 8', right: '9 × 7', values: [64, 63] }

  it('isRight compares the given answer exactly', () => {
    expect(isRight(calc, 12)).toBe(true)
    expect(isRight(calc, 13)).toBe(false)
    expect(isRight(tfF, false)).toBe(true)
    expect(isRight(tfF, true)).toBe(false)
    expect(isRight(bigL, 'R')).toBe(true)
    expect(isRight(bigL, 'L')).toBe(false)
  })
  it('check accepts the answer the moment it is typed', () => {
    expect(check('12', 12)).toBe('right')
    expect(check('0', 0)).toBe('right')
    expect(check('8', 8)).toBe('right')
  })
  it('check waits while the input is shorter than the answer', () => {
    expect(check('', 12)).toBe('pending')
    expect(check('1', 12)).toBe('pending')
    expect(check('9', 120)).toBe('pending')
    expect(check('99', 120)).toBe('pending')
  })
  it('check calls a full-length wrong answer a miss, so guessing digit by digit is not free', () => {
    expect(check('13', 12)).toBe('wrong')
    expect(check('7', 8)).toBe('wrong')
    expect(check('1', 0)).toBe('wrong')
    expect(check('0', 5)).toBe('wrong')
    expect(check('123', 12)).toBe('wrong')
  })
  it('check never lets a run through every one-digit guess for a one-digit answer', () => {
    for (let ans = 0; ans <= 9; ans++) {
      const firstWrong = [...'0123456789'].find(d => Number(d) !== ans)!
      expect(check(firstWrong, ans)).toBe('wrong')
    }
  })
  it('solution fills in the right answer for each kind', () => {
    expect(solution(calc)).toBe('7 + 5 = 12')
    expect(solution(miss)).toBe('7 × 8 = 56')
    expect(solution(tfT)).toBe('7 × 8 = 56 is true')
    expect(solution(tfF)).toBe("7 × 8 = 54 is false. It's 56")
    expect(solution(bigL)).toBe('8 × 8 is bigger: 64 vs 63')
    expect(solution(bigR)).toBe('8 × 8 is bigger: 64 vs 63')
  })
  it('solution shows the reason on the structure cards', () => {
    const par: Card = { kind: 'parity', op: 'mul', text: '47 × 23 + 18', answer: 'odd', value: 1099, why: 'odd × odd + even', level: 3 }
    expect(solution(par)).toBe('ODD: odd × odd + even is odd')
    const last: Card = { kind: 'last', op: 'mul', text: '47 × 23', answer: 1, value: 1081, why: '7 × 3 = 21', level: 3 }
    expect(solution(last)).toBe('47 × 23 ends in 1, because 7 × 3 = 21')
    const est: Card = { kind: 'estimate', op: 'mul', text: '48 × 21', answer: 1000, options: [800, 1000, 1200], value: 1008, level: 4 }
    expect(solution(est)).toBe('48 × 21 = 1008, closest to 1000')
    const sg: Card = { kind: 'sign', op: 'mul', text: '6 ? 4 = 24', answer: '×', a: 6, b: 4, c: 24, level: 2 }
    expect(solution(sg)).toBe('6 × 4 = 24')
    const ch: Card = { kind: 'chain', op: 'add', text: 'ans + 7', answer: 23, prev: 16, level: 2 }
    expect(solution(ch)).toBe('16 + 7 = 23')
    const wh: Card = { kind: 'which', op: 'mul', text: '42', answer: 1, options: ['5 × 9', '6 × 7', '8 × 6'], target: 42, level: 2 }
    expect(solution(wh)).toBe('6 × 7 = 42')
    expect(toProblem(par)).toEqual({ problem: { text: '47 × 23 + 18', answer: 1099, op: 'mul' }, review: false })
    expect(toProblem(last).review).toBe(false)
    expect(toProblem(est).problem.answer).toBe(1008)
    expect(toProblem(sg)).toEqual({ problem: { text: '6 ? 4 = 24', answer: 24, op: 'mul' }, review: false })
    // A chain step goes to review as the plain sum it was.
    expect(toProblem(ch)).toEqual({ problem: { text: '16 + 7', answer: 23, op: 'add' }, review: true })
    expect(toProblem(wh)).toEqual({ problem: { text: '6 × 7', answer: 42, op: 'mul' }, review: false })
  })
  it('toProblem sends only plain typed sums to the review deck', () => {
    expect(toProblem(calc)).toEqual({ problem: { text: '7 + 5', answer: 12, op: 'add' }, review: true })
    expect(toProblem({ ...calc, kind: 'flash' }).review).toBe(true)
    expect(toProblem({ ...calc, kind: 'boss', text: '(3 + 4) × 2', answer: 14 }).review).toBe(true)
    expect(toProblem(miss)).toEqual({ problem: { text: '7 × ? = 56', answer: 8, op: 'mul' }, review: false })
    expect(toProblem(tfF)).toEqual({ problem: { text: '7 × 8 = 54', answer: 56, op: 'mul' }, review: false })
    expect(toProblem(bigL)).toEqual({ problem: { text: '9 × 7 or 8 × 8', answer: 64, op: 'mul' }, review: false })
  })
})

describe('nextKind', () => {
  it('starts with three plain sums, and deals only sums when the mix is off', () => {
    const rng = seeded(10)
    expect(nextKind([], 10, true, rng)).toBe('calc')
    expect(nextKind(['calc', 'calc'], 10, true, rng)).toBe('calc')
    for (let i = 0; i < 50; i++) expect(nextKind(['tf', 'boss', 'missing', 'tf'], 10, false, rng)).toBe('calc')
  })
  it('lets each kind in only from its level, never three in a row, never two boss sums running', () => {
    const rng = seeded(11)
    for (const L of [1, 1.5, 2.5, 3, 3.5, 6, 10]) {
      const h: Kind[] = []
      const seen = new Set<Kind>()
      for (let i = 0; i < 3000; i++) {
        const k = nextKind(h, L, true, rng)
        if (h.length >= 3) expect(L).toBeGreaterThanOrEqual(KINDS[k].from)
        if (h.length >= 3) expect(h.at(-1) === k && h.at(-2) === k).toBe(false)
        expect(k === 'boss' && h.at(-1) === 'boss').toBe(false)
        h.push(k)
        seen.add(k)
      }
      expect(seen.size).toBe(DEALT.filter(k => L >= KINDS[k].from).length)
      for (const k of seen) expect(KINDS[k].twist).toBeUndefined()
    }
  })
  it('falls back to the last kind in the pool if rounding leaves nothing picked', () => {
    expect(nextKind(['calc', 'calc', 'calc'], 1, true, () => 1)).toBe('missing')
    expect(nextKind(['calc', 'calc', 'calc'], 10, true, () => 1)).toBe('estimate')
  })
})

describe('maybeTwist', () => {
  it('waits for the warm-up and the gap, and never repeats the last twist', () => {
    const rng = seeded(12)
    expect(maybeTwist(20, 0, null, false, rng)).toBe(null)
    expect(maybeTwist(5, -100, null, true, rng)).toBe(null)
    expect(maybeTwist(12, 6, 'rush', true, rng)).toBe(null)
    for (let i = 0; i < 200; i++) {
      const last = (['rush', 'double', 'blitz', 'chain', 'flip'] as Twist[])[i % 5]
      const t = maybeTwist(30, 0, last, true, rng)
      expect(t).not.toBe(null)
      expect(t).not.toBe(last)
    }
    expect(maybeTwist(16, 6, null, true, () => 0)).toBe('rush')
    expect(maybeTwist(15, 6, null, true, () => 0.99)).toBe(null)
    expect(maybeTwist(16, 6, null, true, () => 0.99)).toBe('flip')
  })
  it('has five twists of a few cards each', () => {
    expect(Object.keys(TWISTS)).toEqual(['rush', 'double', 'blitz', 'chain', 'flip'])
    expect(TWISTS.chain.cards).toBe(4)
    expect(TWISTS.flip.cards).toBe(4)
    expect(TWISTS.blitz.cards).toBe(3)
    expect(BLITZ_MS).toBe(3000)
  })
})

describe('ramp, points and timing', () => {
  it('gives taps less time and boss sums twice the time', () => {
    expect(targetMs('calc', 1)).toBe(2200)
    expect(targetMs('missing', 3)).toBe(3500)
    expect(targetMs('tf', 1)).toBe(1500)
    expect(targetMs('bigger', 5)).toBe(2700)
    expect(targetMs('boss', 1)).toBe(4400)
  })
  it('jumps a whole level per quick answer while placing, then steps', () => {
    expect(ramp(1, 'calc', true, 500, true)).toBe(2)
    expect(ramp(3.7, 'calc', true, 500, true)).toBe(4)
    expect(ramp(3, 'calc', true, 99999, true)).toBeCloseTo(3 + UP_SLOW)
    expect(ramp(3, 'calc', true, 500, false)).toBeCloseTo(3 + UP_FAST)
    expect(ramp(3, 'calc', true, 99999, false)).toBeCloseTo(3 + UP_SLOW)
    expect(ramp(3, 'calc', false, 500, true)).toBeCloseTo(3 - DOWN)
    expect(ramp(1.2, 'tf', false, 0, false)).toBe(1)
    expect(ramp(10, 'boss', true, 0, true)).toBe(10)
  })
  it('places a quick, accurate player at a high level within a few cards', () => {
    let L = 1
    for (let i = 0; i < 6; i++) L = ramp(L, 'calc', true, 1000, true)
    expect(L).toBe(7)
    L = ramp(L, 'calc', false, 0, true)
    expect(L).toBeCloseTo(6.1)
  })
  it('scores level × combo, ×3 for boss sums and ×2 during double points', () => {
    expect(points(1, 1, 'calc', null)).toBe(1)
    expect(points(6.4, 1, 'calc', null)).toBe(6)
    expect(points(6, 3, 'tf', null)).toBe(12)
    expect(points(6, 10, 'boss', 'double')).toBe(6 * 4 * 3 * 2)
    expect(points(2, 1, 'bigger', 'rush')).toBe(2)
  })
  it('shows a Remember-it card a little longer at higher levels', () => {
    expect(flashMs(1)).toBe(1420)
    expect(flashMs(10)).toBe(2500)
  })
  it('starts the clock from the setting', () => {
    expect(startMs(60)).toBe(60000)
    expect(startMs(120)).toBe(120000)
    expect(startMs('bank')).toBe(BANK_START)
  })
})

describe('ghost', () => {
  const trail = [{ t: 0, p: 0 }, { t: 1000, p: 3 }, { t: 2500, p: 9 }]
  it('reads the ghost’s points at any moment', () => {
    expect(ghostAt(trail, 0)).toBe(0)
    expect(ghostAt(trail, 999)).toBe(0)
    expect(ghostAt(trail, 1000)).toBe(3)
    expect(ghostAt(trail, 9999)).toBe(9)
    expect(ghostAt([], 5)).toBe(0)
  })
  it('thins a long trail but keeps its first and last marks', () => {
    expect(thin(trail)).toBe(trail)
    const long = Array.from({ length: 500 }, (_, i) => ({ t: i * 100, p: i }))
    const out = thin(long, 50)
    expect(out.length).toBe(50)
    expect(out[0]).toEqual(long[0])
    expect(out.at(-1)).toEqual(long.at(-1))
    expect(out.every((m, i) => i === 0 || m.t > out[i - 1].t)).toBe(true)
  })
})

describe('a whole surprise run', () => {
  it('deals a fair mix that climbs and falls with the player', () => {
    const rng = seeded(13)
    const ops: SprintOp[] = ['add', 'sub', 'mul', 'div', 'sq']
    const h: Kind[] = []
    let L = 1, placing = true
    const count: Partial<Record<Kind, number>> = {}
    for (let i = 0; i < 2000; i++) {
      const k = nextKind(h, L, true, rng)
      const c = card(k, ops, L, rng)
      h.push(k)
      count[k] = (count[k] ?? 0) + 1
      const right = rng() < 0.8
      if (!right) placing = false
      L = ramp(L, k, right, rng() * 3000, placing)
      expect(L).toBeGreaterThanOrEqual(1)
      expect(L).toBeLessThanOrEqual(10)
      expect(c.level).toBeGreaterThanOrEqual(1)
    }
    for (const k of DEALT) expect(count[k]).toBeGreaterThan(50)
  })
})

describe('structure cards', () => {
  it('niceStep rounds up to 1, 2 or 5 times a power of ten', () => {
    expect([0.5, 1, 1.5, 3, 7, 12, 121, 2001].map(niceStep)).toEqual([1, 1, 2, 5, 10, 20, 200, 5000])
  })
  it('deals odd and even about evenly', () => {
    const rng = seeded(21)
    let odd = 0
    for (let i = 0; i < 2000; i++) { const c = card('parity', SPRINT_OPS, 1 + (i % 10), rng); if (c.kind === 'parity' && c.answer === 'odd') odd++ }
    expect(odd).toBeGreaterThan(800)
    expect(odd).toBeLessThan(1200)
  })
  it('uses numbers too big to just work out, growing with the level', () => {
    const rng = seeded(22)
    const biggest = (L: number) => {
      let m = 0
      for (let i = 0; i < 200; i++) for (const k of ['parity', 'last'] as Kind[]) m = Math.max(m, ...card(k, SPRINT_OPS, L, rng).text.match(/\d+/g)!.map(Number))
      return m
    }
    expect(biggest(2)).toBeLessThan(100)
    expect(biggest(5)).toBeGreaterThan(100)
    expect(biggest(8)).toBeGreaterThan(1000)
  })
  it('puts the right estimate in every position', () => {
    const rng = seeded(23), at = new Set<number>()
    for (let i = 0; i < 300; i++) { const c = card('estimate', SPRINT_OPS, 5, rng); if (c.kind === 'estimate') at.add(c.options.indexOf(c.answer)) }
    expect(at).toEqual(new Set([0, 1, 2]))
  })
  it('asks every sign, and settles a sum two signs fit (2 ? 2 = 4) by changing it', () => {
    const rng = seeded(24), signs = new Set<string>()
    for (let i = 0; i < 400; i++) { const c = card('sign', SPRINT_OPS, 1 + (i % 10), rng); if (c.kind === 'sign') signs.add(c.answer) }
    expect(signs).toEqual(new Set(SIGNS))
    // Every draw the same: 2 + 2 and 2 × 2 both make 4 until the sum is bumped.
    const c = card('sign', ['mul'], 1, () => 0)
    expect(c.kind === 'sign' && SIGNS.filter(g => SIGN_FN[g](c.a, c.b) === c.c)).toEqual([c.kind === 'sign' && c.answer])
  })
  it('steps on a value without going negative or fractional', () => {
    const rng = seeded(25)
    for (let v = 0; v <= 300; v++) for (const L of [1, 6]) {
      const [sg, k, r] = step(v, L, rng)
      expect(SIGN_FN[sg](v, k)).toBe(r)
      expect(whole(r)).toBe(true)
    }
  })
  it('puts the right sum of an upside-down card in every position, and falls back to bigger sums', () => {
    const rng = seeded(26), at = new Set<number>()
    for (let i = 0; i < 300; i++) { const c = card('which', SPRINT_OPS, 1 + (i % 10), rng); if (c.kind === 'which') at.add(c.answer) }
    expect(at).toEqual(new Set([0, 1, 2]))
    // Chance deals the same sum every time, so nothing close turns up: the decoys are the next sums up.
    const c = card('which', ['add'], 1, () => 0)
    expect(c.kind === 'which' && c.options.filter((_, i) => i !== c.answer).map(o => parse(o).value)).toEqual([5, 6])
  })
})

describe('twists that deal their own cards', () => {
  const calc: Card = { kind: 'calc', op: 'add', text: '7 + 5', answer: 12, level: 1 }
  const tf: Card = { kind: 'tf', op: 'mul', text: '7 × 8 = 54', answer: false, shown: 54, truth: 56, level: 2 }
  it('chains from the last number answer, or starts from a plain sum', () => {
    expect(twistKind('chain', calc)).toBe('chain')
    expect(twistKind('chain', tf)).toBe('calc')
    expect(twistKind('chain', null)).toBe('calc')
    expect(twistKind('flip', tf)).toBe('which')
    for (const t of ['rush', 'double', 'blitz'] as Twist[]) expect(twistKind(t, calc)).toBe(null)
    expect(twistKind(null, calc)).toBe(null)
  })
  it('knows which answers a chain can build on', () => {
    expect(chainable(calc)).toBe(12)
    expect(chainable({ ...calc, kind: 'boss', answer: 30 })).toBe(30)
    expect(chainable(tf)).toBe(null)
    expect(chainable(null)).toBe(null)
  })
  it('builds a chain card on the last answer, or on a fresh sum without one', () => {
    const c = card('chain', ['add'], 3, seeded(27), 16)
    expect(c.kind === 'chain' && c.prev).toBe(16)
    const d = card('chain', ['add'], 3, seeded(27))
    expect(d.kind === 'chain' && d.prev).toBeGreaterThan(0)
  })
  it('a run of chain cards stays whole and not negative', () => {
    const rng = seeded(28)
    let v = 12
    for (let i = 0; i < 2000; i++) {
      const c = card('chain', SPRINT_OPS, 1 + (i % 10), rng, v)
      expect(whole(c.answer as number)).toBe(true)
      v = i % 4 === 3 ? 12 : (c.answer as number)
    }
  })
})
