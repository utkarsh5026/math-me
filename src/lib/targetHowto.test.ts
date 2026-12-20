import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { evaluate, needsFraction, solve, usesExactly } from './target'
import { FRACTION_HAND, HAND, hits, SIGNS, TARGET_HOWTO, targetScript, typed, usedTiles, type TargetDemo } from './targetHowto'

// The demos must never show something the real game wouldn't: every tap is
// replayed, every value is the real evaluator's, and every solve is checked
// against Make 24's own rules and exact solver.

const board = (x: TargetDemo) => JSON.stringify([x.expr, x.solved, x.streak])

describe("Make 24's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(TARGET_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(TARGET_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of TARGET_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses hands of four numbers from 1 to 9 that the exact solver can make 24 with', () => {
    for (const nums of [HAND, FRACTION_HAND]) {
      expect(nums).toHaveLength(4)
      nums.forEach(n => expect(n >= 1 && n <= 9).toBe(true))
      expect(solve([...nums])).not.toBeNull()
    }
  })

  it('every change on the board is one legal tap, the way the keypad types it', () => {
    for (const st of TARGET_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand
        const tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        if (z.expr !== a.expr) {
          expect(tapped, st.caption).toBe(true)
          expect(a.solved).toBe(false)
          if (hand!.startsWith('n')) {
            // A tile adds its number, only while it isn't used, and is used after.
            const i = Number(hand!.slice(1))
            expect(usedTiles(st.nums, a.expr)[i], `${st.caption}: ${a.expr} + tile ${i}`).toBe(false)
            expect(z.expr).toBe(typed(a.expr, String(st.nums[i])))
            expect(usedTiles(st.nums, z.expr)[i]).toBe(true)
          } else {
            // A sign key adds its sign.
            const op = hand!.slice(2)
            expect(hand!.startsWith('op') && SIGNS.includes(op as never)).toBe(true)
            expect(z.expr).toBe(typed(a.expr, op))
          }
        } else if (z.solved !== a.solved) {
          // Check solves, only on a real hit: 24 exactly, with every number once.
          expect(tapped).toBe(true)
          expect(hand).toBe('check')
          const r = evaluate(a.expr)
          expect(r.ok && r.value).toEqual([24, 1])
          expect(r.ok && usesExactly(r.used, [...st.nums])).toBe(true)
          expect(z.streak).toBe(a.streak + 1)
        } else {
          // Nothing else changes the board.
          expect(tapped, st.caption).toBe(false)
          expect(z.streak).toBe(a.streak)
        }
        // Pi parties only on a solve, and a solve is always a hit.
        expect(z.pi === 'party').toBe(z.solved)
        if (z.solved) expect(hits(st.nums, z.expr)).toBe(true)
      }
    }
  })

  it('the first step only types part of it, so it is not yet 24 with every number', () => {
    const end = replay(TARGET_HOWTO[0]).at(-1)!.demo
    expect(end.solved).toBe(false)
    const r = evaluate(end.expr)
    expect(r.ok).toBe(true)
    expect(r.ok && usesExactly(r.used, [...HAND])).toBe(false)
    expect(usedTiles(HAND, end.expr).filter(Boolean)).toHaveLength(2)
    // It shows both kinds of key: numbers and signs, brackets included.
    const tapped = new Set(replay(TARGET_HOWTO[0]).map(x => x.hand))
    expect([...tapped].some(t => t?.startsWith('n'))).toBe(true)
    expect(tapped.has('op(')).toBe(true)
  })

  it('step 2 picks up where step 1 leaves off and ends on a solve that uses every number once', () => {
    const end1 = replay(TARGET_HOWTO[0]).at(-1)!.demo
    expect(TARGET_HOWTO[1].start.expr).toBe(end1.expr)
    expect(TARGET_HOWTO[1].nums).toEqual(TARGET_HOWTO[0].nums)
    const end = replay(TARGET_HOWTO[1]).at(-1)!.demo
    expect(end.solved).toBe(true)
    expect(hits(HAND, end.expr)).toBe(true)
    expect(usedTiles(HAND, end.expr)).toEqual([true, true, true, true])
  })

  it('the fraction step really passes through a fraction, and the hand needs one', () => {
    const st = TARGET_HOWTO[2]
    const shots = replay(st)
    const values = shots.map(x => evaluate(x.demo.expr)).filter(r => r.ok)
    expect(values.some(r => r.ok && r.value[0] === 24 && r.value[1] === 5)).toBe(true) // "the bracket makes 24/5"
    expect(shots.at(-1)!.demo.solved).toBe(true)
    expect(needsFraction([...FRACTION_HAND])).toBe(true)
    expect(solve([...FRACTION_HAND], 24, true)).toBeNull()
  })

  it('each still frame is a moment its own demo reaches', () => {
    for (const st of TARGET_HOWTO) {
      const s = stillShot(st)
      expect(replay(st).some(x => board(x.demo) === board(s.demo)), st.caption).toBe(true)
    }
    expect(stillShot(TARGET_HOWTO[1]).demo.solved).toBe(true)
    const frac = evaluate(stillShot(TARGET_HOWTO[2]).demo.expr)
    expect(frac.ok && frac.value).toEqual([24, 5])
  })

  it('every loop ends with the hand gone', () => {
    for (const st of TARGET_HOWTO) expect(replay(st).at(-1)!.hand, st.caption).toBeNull()
  })

  it('the script refuses taps the game would refuse', () => {
    const empty: TargetDemo = { expr: '', solved: false, streak: 0, pi: 'focus' }
    expect(() => targetScript(HAND, empty).num(0).num(0)).toThrow()                // the 4 is already used
    expect(() => targetScript(HAND, empty).num(0).sign('×').num(1).check()).toThrow() // 4 × 1 isn't 24
    expect(() => targetScript([4, 6, 1, 1], empty).num(0).sign('×').num(1).check()).toThrow() // 24, but the 1s are unused
    const done = targetScript(HAND, { ...empty, expr: '(5−1)×(4+2)' }).check()
    expect(() => done.num(0)).toThrow()
    expect(() => done.sign('+')).toThrow()
    expect(() => done.check()).toThrow()
    // The keypad puts a space between two numbers, and nowhere else.
    expect(typed('4', '1')).toBe('4 1')
    expect(typed('4', '×')).toBe('4×')
    expect(typed('', '4')).toBe('4')
    // A repeated number greys its tiles from the right, as on the page.
    expect(usedTiles([5, 1, 5, 5], '5')).toEqual([false, false, false, true])
    expect(usedTiles([5, 1, 5, 5], '(5−1÷5')).toEqual([false, true, true, true])
    expect(() => targetScript([5, 1, 5, 5], empty).num(0)).toThrow() // the 5 to tap first is the rightmost
    expect(usedTiles(HAND, '(')).toEqual([false, false, false, false])
    expect(usedTiles(HAND, '7')).toEqual([false, false, false, false]) // a number that isn't on a tile greys nothing
  })
})
