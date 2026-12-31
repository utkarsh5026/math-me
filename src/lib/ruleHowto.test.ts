import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { passes, show } from './rule'
import { DEMO_RULE, RULE_HOWTO } from './ruleHowto'

// The demos must never show something the real game wouldn't: one key changes
// one digit, only the trio on the carpet is answered, and every answer is the
// hidden rule's own.

const logOf = (log: { t: readonly [number, number, number]; ok: boolean }[]) => log.map(x => show(x.t) + x.ok).join()

describe("Rule's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(RULE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(RULE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of RULE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every change is one legal step, made by the tap the game takes for it', () => {
    for (const st of RULE_HOWTO) {
      const shots = replay(st)
      for (let i = 1; i < shots.length; i++) {
        const a = shots[i - 1].demo, b = shots[i].demo, hand = shots[i].hand, tapped = shots[i].taps === shots[i - 1].taps + 1
        const landed = !!a.fly && !b.fly
        // While testing, a digit changes only under its own key, in the picked place, and the pick moves on.
        if (!a.proving && (show(a.trio) !== show(b.trio) || a.sel !== b.sel)) {
          expect(tapped).toBe(true)
          expect(a.fly).toBeNull()
          expect(b.trio).toEqual(a.trio.map((x, k) => (k === a.sel ? b.trio[k] : x)))
          expect(hand).toBe(`d${b.trio[a.sel]}`)
          expect(b.sel).toBe((a.sel + 1) % 3)
        }
        // At the door, the next trio comes up only once the last one has gone.
        if (a.proving && show(a.trio) !== show(b.trio)) expect(landed).toBe(true)
        // A trio sets off with a tap on Try, or on the right call at the door.
        if (!a.fly && b.fly) {
          expect(tapped).toBe(true)
          expect(b.fly.t).toEqual(a.trio)
          expect(b.fly.stage).toBe(a.proving ? 'go' : 'ask')
          expect(hand).toBe(a.proving ? (b.fly.ok ? 'in' : 'out') : 'try')
        }
        if (b.fly) expect(b.fly.ok).toBe(passes(DEMO_RULE, b.fly.t))
        if (a.fly && b.fly) expect(b.fly).toEqual({ ...a.fly, stage: 'go' })
        // It joins the list as it lands, with the rule's own answer.
        expect(logOf(b.log)).toBe(logOf(landed ? [...a.log, { t: a.fly!.t, ok: a.fly!.ok }] : a.log))
        expect(b.proving).toBe(a.proving)
      }
      const end = shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.fly).toBeNull()
    }
  })

  it('shows a yes and a no, then a guess proved wrong, then both calls at the door', () => {
    const [any, wrong, door] = RULE_HOWTO.map(st => replay(st).at(-1)!.demo.log)
    expect(any.map(x => x.ok)).toEqual([true, false])
    // Everything before the last trio goes up by 2 each time; the last one doesn't, and gets in all the same.
    expect(wrong.every(x => x.ok)).toBe(true)
    expect(wrong.map(x => passes('step2', x.t))).toEqual([true, true, false])
    expect(door.map(x => x.ok)).toEqual([true, false])
    expect(RULE_HOWTO[2].start.proving).toBe(true)
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of RULE_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => show(x.demo.trio) === show(s.trio) && logOf(x.demo.log) === logOf(s.log) && x.demo.fly === null), st.caption).toBe(true)
    }
  })
})
