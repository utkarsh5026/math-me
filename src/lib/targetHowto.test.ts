import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { needsFraction, solve } from './target'
import { lumpText } from './targetHand'
import { EMPTY, FRACTION_HAND, HAND, handAt, TARGET_HOWTO, targetScript, type TargetDemo } from './targetHowto'

// The demos must never show something the real game wouldn't: every tap is
// replayed on the real hand, and every solve is checked against Make 24's own
// rules and exact solver.

const board = (x: TargetDemo) => JSON.stringify([x.joins, x.picked, x.ask, x.solved, x.streak])
const values = (nums: readonly number[], d: TargetDemo) => handAt(nums, d).lumps.map(l => lumpText(l.value)).sort()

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

  it('every change on the board is one tap, and does what that tap does in the game', () => {
    for (const st of TARGET_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand, tapped = shots[k].taps - shots[k - 1].taps
        expect(tapped).toBeLessThanOrEqual(1)
        if (board(a) === board(z)) { expect(tapped, st.caption).toBe(0); continue }
        expect(tapped, st.caption).toBe(1); expect(a.solved).toBe(false)
        // The same tap on the real hand.
        const real = handAt(st.nums, a)
        if (hand!.startsWith('l')) real.tap(Number(hand!.slice(1)))
        else expect(real.join(hand![1] as never, Number(hand!.slice(2)))).toBe(true)
        expect(z.picked).toBe(real.picked)
        expect(z.ask).toEqual(real.ask && [real.ask.a.id, real.ask.b.id])
        expect(handAt(st.nums, z).lumps.map(l => [l.id, l.expr])).toEqual(real.lumps.map(l => [l.id, l.expr]))
        // It rings only at 24 with all four in it, and then the streak goes up by one.
        expect(z.solved).toBe(real.hit); expect(z.streak).toBe(a.streak + +real.hit)
        expect(z.pi === 'party').toBe(z.solved)
      }
    }
  })

  it('the first step makes one join and stops, and the second picks up there and rings the bell', () => {
    const end1 = replay(TARGET_HOWTO[0]).at(-1)!.demo, end2 = replay(TARGET_HOWTO[1]).at(-1)!.demo
    expect(end1.solved).toBe(false); expect(values(HAND, end1)).toEqual(['2', '4', '4'])
    expect(TARGET_HOWTO[1].start.joins).toEqual(end1.joins); expect(TARGET_HOWTO[1].nums).toEqual(TARGET_HOWTO[0].nums)
    expect(end2.solved).toBe(true); expect(values(HAND, end2)).toEqual(['24'])
  })

  it('the fraction step makes 24/5 from 5 − 1/5, as it says, and the hand needs a fraction', () => {
    const st = TARGET_HOWTO[2], seen = replay(st).map(x => values(FRACTION_HAND, x.demo).join(' '))
    expect(seen[0]).toBe('1/5 5 5'); expect(seen).toContain('24/5 5'); expect(seen.at(-1)).toBe('24')
    expect(needsFraction([...FRACTION_HAND])).toBe(true)
  })

  it('each still frame is a moment its own demo reaches, and points at something that is there', () => {
    for (const st of TARGET_HOWTO) {
      const s = stillShot(st), h = handAt(st.nums, s.demo)
      expect(replay(st).some(x => board(x.demo) === board(s.demo)), st.caption).toBe(true)
      if (s.hand?.startsWith('l')) expect(h.find(Number(s.hand.slice(1)))).toBeDefined()
      else if (s.hand) expect(h.choices(h.ask!).map(c => `w${c.op}${c.first.id}`)).toContain(s.hand)
    }
  })

  it('every loop ends with the hand gone', () => {
    for (const st of TARGET_HOWTO) expect(replay(st).at(-1)!.hand, st.caption).toBeNull()
  })

  it('the script refuses taps the game would refuse', () => {
    expect(() => targetScript(HAND, EMPTY).lump(9)).toThrow()
    expect(() => targetScript(HAND, EMPTY).way('+', 0)).toThrow()                 // nothing is held together
    expect(() => targetScript(HAND, EMPTY).lump(0).lump(1).lump(2)).toThrow()      // it waits for a sign
    expect(() => targetScript(HAND, EMPTY).lump(0).lump(1).way('+', 3)).toThrow()  // 3 isn't one of them
    expect(() => handAt(HAND, { ...EMPTY, joins: [{ op: '+', first: 0, second: 7 }] })).toThrow()
    const done = targetScript(HAND, TARGET_HOWTO[1].start); done.lump(0).lump(3).way('+', 0).lump(4).lump(5).way('×', 4)
    expect(() => done.lump(6)).toThrow()
  })
})
