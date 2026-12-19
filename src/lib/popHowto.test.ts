import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { batchSize, calc, lo, popPoints, show, type Expr } from './pop'
import { demo, judge, POP_HOWTO, ruleById, S1, S2, S3, script, type PopDemo } from './popHowto'

// The demos must never show a pop the real game wouldn't score: every tap is
// replayed against the rule's own test (and an independent brute-force reading
// of its label), every point against `popPoints`, every heart against the
// game's rule that only a wrong pop costs one.

const isPrimeBrute = (n: number) => n > 1 && Array.from({ length: n - 2 }, (_, i) => i + 2).every(d => n % d !== 0)
/** The rules the demos use, read straight from their labels. */
const BRUTE: Record<string, (v: number | Expr) => boolean> = {
  x7: v => (v as number) % 7 === 0,
  pr100: v => isPrimeBrute(v as number),
  e10: v => { const e = v as Expr; return (e.op === '+' ? e.a + e.b : e.op === '−' ? e.a - e.b : NaN) === 10 },
}
const same = (a: PopDemo, b: PopDemo) => JSON.stringify(a) === JSON.stringify(b)

describe("Pop's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(POP_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(POP_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of POP_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows only bubbles the rule could deal, in smaller batches than any real wave', () => {
    for (const st of POP_HOWTO) {
      const rule = ruleById(st.start.rule)
      expect(st.start.bubbles.length).toBeLessThan(batchSize(1))
      const texts = st.start.bubbles.map(b => judge(rule, b.v).text)
      expect(new Set(texts).size).toBe(texts.length)
      for (const b of st.start.bubbles) {
        if (rule.kind === 'num') {
          expect(b.v as number).toBeGreaterThanOrEqual(lo(rule))
          expect(b.v as number).toBeLessThanOrEqual(rule.max)
        } else expect(rule.pool.some(e => show(e) === show(b.v as Expr))).toBe(true)
      }
      // Every wave has a right bubble and a miss to tell apart.
      const hits = st.start.bubbles.map(b => judge(rule, b.v).hit)
      expect(hits).toContain(true)
      expect(hits).toContain(false)
    }
  })

  it("agrees with a brute-force reading of each rule's label", () => {
    for (const st of POP_HOWTO) {
      const rule = ruleById(st.start.rule)
      for (const b of st.start.bubbles) expect(judge(rule, b.v).hit, `${st.start.rule}: ${JSON.stringify(b.v)}`).toBe(BRUTE[st.start.rule](b.v))
    }
    expect(calc({ a: 13, op: '−', b: 2 })).toBe(11)
  })

  it('every pop is a tap on the bubble under the hand, scored and charged the way the game does', () => {
    let pops = 0, bad = 0
    for (const st of POP_HOWTO) {
      const rule = ruleById(st.start.rule)
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        const changed = b.bubbles.map((x, i) => [x, a.bubbles[i]] as const).map(([x, y], i) => (x.st !== y.st ? i : -1)).filter(i => i >= 0)
        const tapped = changed.filter(i => b.bubbles[i].st === 'pop' || b.bubbles[i].st === 'bad')
        if (shots[k].taps !== shots[k - 1].taps) {
          // A tap changes exactly one floating bubble, the one under the hand.
          expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
          expect(tapped).toHaveLength(1)
          const i = tapped[0]
          expect(shots[k].hand).toBe(`b${i}`)
          expect(a.bubbles[i].st).toBe('live')
          const { hit } = judge(rule, a.bubbles[i].v)
          if (hit) {
            pops++
            expect(b.bubbles[i].st).toBe('pop')
            expect(b.run).toBe(a.run + 1)
            expect(b.bubbles[i].gain).toBe(popPoints(b.run, !!a.bubbles[i].golden))
            expect(b.score).toBe(a.score + b.bubbles[i].gain!)
            expect(b.hearts).toBe(a.hearts)
          } else {
            bad++
            expect(b.bubbles[i].st).toBe('bad')
            expect(b.hearts).toBe(a.hearts - 1)
            expect(b.run).toBe(0)
            expect(b.score).toBe(a.score)
          }
        } else {
          // Without a tap nothing pops, and no heart or point changes.
          expect(tapped).toEqual([])
          expect(b.hearts).toBe(a.hearts)
          expect(b.score).toBe(a.score)
        }
      }
    }
    expect([pops, bad]).toEqual([4, 1])
  })

  it('a golden bubble that fits scores double', () => {
    const shots = replay(POP_HOWTO[0])
    const g = shots.at(-1)!.demo.bubbles.findIndex(b => b.golden)
    const b = shots.at(-1)!.demo.bubbles[g]
    expect(judge(ruleById('x7'), b.v).hit).toBe(true)
    expect(b.st).toBe('pop')
    expect(b.gain).toBe(2 * popPoints(2, false))
  })

  it('a wrong pop shows the true reason it misses', () => {
    const last = replay(POP_HOWTO[1]).at(-1)!.demo
    const bad = last.bubbles.filter(b => b.st === 'bad')
    expect(bad).toHaveLength(1)
    expect(judge(ruleById('pr100'), bad[0].v).note).toBe('91 = 7 × 13')
    expect(7 * 13).toBe(91)
    expect(last.hearts).toBe(2)
  })

  it('only a right bubble that floats away breaks the combo, with its worked answer', () => {
    let aways = 0
    for (const st of POP_HOWTO) {
      const rule = ruleById(st.start.rule)
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        b.bubbles.forEach((x, i) => {
          if (x.st !== 'gone' || a.bubbles[i].st !== 'live') return
          expect(a.bubbles[i].y, 'it floats off the top first').toBeGreaterThan(1)
          const { hit, note } = judge(rule, x.v)
          if (hit) { aways++; expect(b.run).toBe(0); expect(b.escaped).toBe(`${note} · combo lost`) }
        })
      }
    }
    expect(aways).toBe(1)
    const e = replay(POP_HOWTO[2]).at(-1)!.demo.escaped
    expect(e).toBe('7 + 3 = 10 · combo lost')
  })

  it('misses fizzle only once no right bubble is left, and every fizzled bubble is a miss', () => {
    for (const st of POP_HOWTO) {
      const rule = ruleById(st.start.rule)
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (!b.bubbles.some((x, i) => x.st === 'fizz' && a.bubbles[i].st !== 'fizz')) continue
        expect(a.bubbles.some(x => (x.st === 'live' || x.st === 'wait') && judge(rule, x.v).hit)).toBe(false)
        for (const x of b.bubbles) if (x.st === 'fizz') expect(judge(rule, x.v).hit).toBe(false)
      }
    }
  })

  it('refuses to write a demo the game would not play', () => {
    expect(() => script(S1).tap(0)).toThrow(/wait/) // not floating yet
    expect(() => script(S1).up(0, 0.5).up(2, 0.5).tap(0).end()).toThrow(/right bubbles/) // 49 is still up
    expect(() => script(S3).up(0, 0.5).tap(0).tap(0)).toThrow(/pop/) // already popped
    expect(() => script(demo('x7', [{ v: { a: 1, op: '+', b: 6 }, x: 50, y: 0, st: 'wait' }])).up(0, 0.5).tap(0)).toThrow(/number/)
    expect(() => script(demo('e10', [{ v: 10, x: 50, y: 0, st: 'wait' }])).up(0, 0.5).tap(0)).toThrow(/sum/)
    expect(() => script(S1).up(0, 0.5).tap(0).up(0, 0.6)).toThrow(/floats/) // popped bubbles don't float on
    expect(() => script(S1).away(0)).toThrow(/go/) // still under the banner
    expect(() => ruleById('nope')).toThrow(/no rule/)
  })

  it('a miss that floats away costs nothing, and a wave ending early drops the bubbles still waiting', () => {
    const s = script(S1).up(0, 0.5).tap(0).up(1, 0.5).away(1)
    expect(s.now.run).toBe(1)
    expect(s.now.escaped).toBeNull()
    expect(s.now.bubbles[1].st).toBe('gone')
    s.up(2, 0.5).tap(2).end()
    expect(s.now.bubbles[3].st).toBe('gone') // 50 never came up
    expect(judge(ruleById('x7'), 50).hit).toBe(false)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of POP_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(s => same(s.demo, still.demo)), st.caption).toBe(true)
    }
  })

  it('each loop starts at its start and ends with the hand gone and the wave over', () => {
    for (const st of POP_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots[0].demo.bubbles.every(b => b.st === 'wait')).toBe(true)
      const end = shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.bubbles.every(b => b.st !== 'live' && b.st !== 'wait')).toBe(true)
    }
    expect([S1, S2, S3].every(s => s.hearts === 3 && s.score === 0)).toBe(true)
  })
})
