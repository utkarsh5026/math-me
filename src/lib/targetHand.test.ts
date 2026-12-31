import { describe, expect, it } from 'vitest'
import { closest, evaluate, hands, solve, type Frac } from './target'
import { doStep, lumpText, needleAt, said, stepsOf, TargetHand, tidy, TypedSum, type HandEvent } from './targetHand'

const play = (nums: readonly number[], expr: string) => { const h = new TargetHand(nums); for (const s of stepsOf(expr, nums)) expect(doStep(h, s), expr).toBe(true); return h }
const values = (h: TargetHand) => h.lumps.map(l => lumpText(l.value)).sort()
const heard = (h: TargetHand) => { const out: HandEvent['kind'][] = []; h.on(e => { out.push(e.kind) }); return out }

describe('Make 24, joined two at a time', () => {
  it('reaches 24 on every hand from 1 to 13 that the solver can, says how, and undo gets back to the start', () => {
    let n = 0
    for (const nums of hands(13)) {
      const s = solve(nums); if (!s) continue
      n++; const h = play(nums, s), sum = tidy(h.last!.expr, nums), r = evaluate(sum)
      expect(h.hit, `${nums} ${s}`).toBe(true)
      expect(r.ok && r.value, sum).toEqual([24, 1]); expect(r.ok && [...r.used].sort()).toEqual([...nums].sort())
    }
    expect(n).toBe(1820 - 458)
    const h = play([3, 8, 2, 1], '3 × 8 − (2 − 1)'); while (h.past.length) h.undo()
    expect(h.lumps.map(l => [l.id, l.expr, l.slot]).sort()).toEqual([[0, '3', 0], [1, '8', 1], [2, '2', 2], [3, '1', 3]])
  })
  it('works out exactly what its evaluator says, whatever you join (400 random games)', () => {
    let x = 7; const rnd = (n: number) => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x >> 8) % n }
    for (let g = 0; g < 400; g++) {
      const nums = [0, 0, 0, 0].map(() => 1 + rnd(13)), h = new TargetHand(nums)
      while (!h.last) {
        const a = h.lumps[rnd(h.lumps.length)], rest = h.lumps.filter(l => l !== a), b = rest[rnd(rest.length)]
        h.touch(a.id, b.id); const cs = h.choices(h.ask!), c = cs[rnd(cs.length)]; expect(h.join(c.op, c.first.id)).toBe(true)
        // All four numbers are on the board, once each.
        expect(h.lumps.flatMap(l => l.from).sort()).toEqual([0, 1, 2, 3]); expect(new Set(h.lumps.map(l => l.slot)).size).toBe(h.lumps.length)
      }
      const r = evaluate(tidy(h.last.expr, nums)); expect(r.ok && r.value, h.last.expr).toEqual(h.last.value); expect(h.hit).toBe(h.last.value[0] === 24 && h.last.value[1] === 1)
    }
  })
  it('offers both ways round where it matters, and never a division by nothing', () => {
    const h = play([5, 5, 2, 3], '5 − 5'), zero = h.find(4)!, two = h.find(2)!, three = h.find(3)!
    expect(h.choices({ a: two, b: three }).map(c => c.label)).toEqual(['2 + 3', '2 − 3', '2 ÷ 3', '2 × 3', '3 − 2', '3 ÷ 2'])
    expect(h.choices({ a: two, b: zero }).map(c => c.label)).toEqual(['2 + 0', '2 − 0', '2 × 0', '0 − 2', '0 ÷ 2'])
    h.undo(); expect(h.choices({ a: h.find(0)!, b: h.find(1)! })).toHaveLength(4)
  })
  it('only counts 24 with all four in it', () => {
    expect(play([3, 8, 2, 1], '3 × 8').hit).toBe(false)
    const h = play([3, 8, 2, 1], '3 × 8 − (2 − 1)'); expect(h.last).not.toBeNull(); expect(h.hit).toBe(false); expect(h.over).toBe(false)
    h.undo(); expect(values(h)).toEqual(['1', '24'])
  })
  it('tapping one and then another holds them together, and lets go again', () => {
    const h = new TargetHand([1, 2, 3, 4]), log = heard(h)
    h.tap(0); expect(h.picked).toBe(0); h.tap(0); expect(h.picked).toBeNull(); h.tap(0); h.tap(1); expect(h.ask).toMatchObject({ a: { id: 0 }, b: { id: 1 } }); expect(h.picked).toBeNull()
    h.tap(2); expect(h.ask).toBeNull(); expect(h.picked).toBe(2); h.never(); expect(h.picked).toBeNull(); h.never()
    expect(log).toEqual(['pick', 'pick', 'pick', 'ask', 'never', 'pick', 'never'])
    h.tap(9); h.touch(1, 1); h.touch(1, 9); h.pick(null); expect(log).toHaveLength(7)
    h.look(1); h.look(1); expect(h.focus).toBe(1); expect(log).toHaveLength(8)
    expect(h.join('+', 0)).toBe(false); h.touch(0, 1); expect(h.join('+', 3)).toBe(false); h.undo(); expect(h.ask).toBeNull(); expect(h.past).toHaveLength(0); h.undo()
  })
  it('a hand that is over stays over', () => {
    const won = play([4, 1, 5, 2], '(5 − 1) × (4 + 2)'); expect(won.over).toBe(true); won.undo(); won.reset(); expect(won.hit).toBe(true); won.tap(6); expect(won.picked).toBeNull()
    const h = play([1, 1, 1, 1], '1 + 1'), log = heard(h), near = closest([1, 1, 1, 1]); h.prove(near)
    expect(log).toEqual(['undo', 'proved']); expect(h.proved).toEqual(near); expect(h.lumps).toHaveLength(4)
    h.tap(0); h.touch(0, 1); h.undo(); expect(h.ask).toBeNull(); h.wrong(); expect(log.at(-1)).toBe('wrong')
  })
  it('stops telling somebody who left', () => { const h = new TargetHand([1, 2, 3, 4]); let n = 0; h.on(() => { n++ })(); h.tap(0); expect(n).toBe(0) })
  it('writes sums down with only the brackets they need', () => {
    for (const [nums, sum] of [[[8, 3, 8, 3], '8 ÷ (3 − 8 ÷ 3)'], [[2, 6, 3, 9], '(9 − 3) × (6 − 2)'], [[9, 1, 2, 3], '9 − (1 − 2) − 3'], [[8, 4, 2, 1], '8 ÷ (4 × 2) + 1'], [[1, 2, 3, 4], '(1 + 2 + 3) × 4']] as const) expect(tidy(play(nums, sum).last!.expr, nums)).toBe(sum)
    const h = play([8, 3, 8, 3], '3 − 8 ÷ 3'); expect(h.past.map(said)).toEqual(['8 ÷ 3 = 8/3', '3 − 8/3 = 1/3'])
    const back = new TargetHand([2, 9, 1, 1]); back.touch(0, 1); back.join('−', 1); expect(back.past.map(said)).toEqual(['9 − 2 = 7'])
    expect(lumpText([-7, 8])).toBe('−7/8')
  })
  it('the needle stands up at 24 only, leans to the side it is on, and further the further off', () => {
    expect(needleAt([24, 1])).toBe(0); expect(needleAt([25, 1])).toBe(20); expect(needleAt([22, 1])).toBe(-40); expect(needleAt([169, 1])).toBe(120)
    const all: Frac[] = [[-9, 1], [0, 1], [1, 3], [20, 1], [47, 2], [24, 1], [73, 3], [26, 1], [40, 1], [3024, 1]], at = all.map(needleAt); expect(at).toEqual([...at].sort((a, b) => a - b))
  })
})

describe('typing a join', () => {
  const typist = (nums: readonly number[]) => { const h = new TargetHand(nums), t = new TypedSum(h); return { h, t, type: (s: string) => { for (const k of s) t.press(k) } } }
  it('8 / 3 joins them, and what it made can be typed next', () => {
    const { h, t, type } = typist([4, 1, 5, 2]); type('5-'); expect(t.text).toBe('5 − '); expect(h.picked).toBe(2); type('1'); expect(values(h)).toEqual(['2', '4', '4']); expect(t.text).toBe('')
    type('4+2'); type('6*4'); expect(h.hit).toBe(true)
  })
  it('waits when a number could still become a longer one, and Enter settles it', () => {
    const { h, t, type } = typist([1, 13, 2, 5]); type('1'); expect(h.picked).toBeNull(); expect(t.text).toBe('1'); type('3'); expect(h.picked).toBe(1); expect(t.typed).toBe('')
    // With the 13 taken, 1 can only be the 1.
    type('x'); type('1'); expect(h.past.map(said)).toEqual(['13 × 1 = 13'])
    h.undo(); type('5+'); type('1'); expect(h.past).toHaveLength(0); t.press('Enter'); expect(h.past.map(said)).toEqual(['5 + 1 = 6'])
  })
  it('a number that is not there is forgotten, and two alike are two numbers', () => {
    const { h, t, type } = typist([8, 8, 3, 3]); type('7'); expect(t.typed).toBe(''); type('8÷8'); expect(values(h)).toEqual(['1', '3', '3'])
  })
  it('a lump below zero or a fraction is typed as it is written', () => {
    const { h, t, type } = typist([2, 7, 8, 8]); type('2-7'); type('8+-5'); expect(h.past.map(said)).toEqual(['2 − 7 = −5', '8 + −5 = 3']); h.undo(); type('-5'); expect(h.picked).toBe(4)
    const f = typist([8, 3, 8, 3]); f.type('8/3'); f.type('3-8'); expect(f.t.typed).toBe('8'); f.type('/3'); expect(f.h.past.map(said)[1]).toBe('3 − 8/3 = 1/3')
    const g = typist([5, 1, 5, 5]); g.type('1/5'); g.type('5-1/5'); expect(g.h.past.map(said)[1]).toBe('5 − 1/5 = 24/5'); g.type('24/5*5'); expect(g.h.hit).toBe(true); expect(t.text).toBe('')
  })
  it('works with what you picked or hold: a sign is enough', () => {
    const { h, t, type } = typist([4, 1, 5, 2]); h.tap(0); type('+'); type('2'); expect(h.past.map(said)).toEqual(['4 + 2 = 6'])
    h.touch(2, 1); type('-'); expect(h.past.map(said)[1]).toBe('5 − 1 = 4'); type('+'); expect(t.text).toBe('')
    h.touch(4, 5); type('6'); expect(h.ask).toBeNull(); type('++'); expect(t.text).toBe('6 + ')
    h.touch(4, 5); expect(t.text).toBe('')
  })
  it('Backspace takes back a digit, a sign, then a join; Escape lets go; other keys are not ours', () => {
    const { h, t, type } = typist([1, 13, 2, 5]); type('2+5'); type('1'); t.press('Backspace'); expect(t.text).toBe(''); type('7+'); t.press('Backspace'); expect(t.text).toBe(''); expect(h.past).toHaveLength(1); t.press('Backspace'); expect(h.past).toHaveLength(0)
    type('2+'); t.press('Escape'); expect(t.text).toBe(''); expect(h.picked).toBeNull(); expect(t.press('q')).toBe(false); expect(t.press('Enter')).toBe(false)
    type('5+'); h.touch(0, 1); h.join('+', 0); expect(t.text).toBe('')
    // Letting go of the first one by hand forgets the sign.
    type('5+'); h.tap(3); expect(h.picked).toBeNull(); expect(t.text).toBe('')
  })
})
