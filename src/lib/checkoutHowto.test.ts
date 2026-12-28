import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { canFinish, CLAIM_PENALTY, dartByLabel, judge, par, proved, SPECS } from './checkout'
import { CHECKOUT_HOWTO, dartsOf, demo, script } from './checkoutHowto'

// The demos must never show a throw the real game wouldn't take: every dart
// is replayed through the game's own `judge`, a checkout is only shown at par
// when it really is par, and a proof only for a score with no checkout.

describe("Checkout's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CHECKOUT_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CHECKOUT_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CHECKOUT_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every throw is one dart on the segment under the hand, judged by the game', () => {
    let throws = 0
    for (const st of CHECKOUT_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.darts).toEqual([])
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.darts.length === a.demo.darts.length) continue
        throws++
        expect(b.taps).toBe(a.taps + 1)
        expect(a.demo.verdict).toBeNull() // no dart after the card has ended
        expect(b.demo.darts.slice(0, -1)).toEqual(a.demo.darts)
        const label = b.demo.darts.at(-1)!
        expect(b.hand).toBe(`d:${label}`)
        expect(dartByLabel(label)).toBeDefined()
        expect(b.demo.verdict).toBe(judge(b.demo.card, dartsOf(b.demo)))
        expect(b.demo.darts.length).toBeLessThanOrEqual(3)
      }
    }
    expect(throws).toBe(6)
  })

  it('shows a checkout at par, a bust, and a proof of a score with no checkout', () => {
    const ends = CHECKOUT_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends[0].verdict).toBeNull()
    // The first step stops just above the gate, so the lift and the lock are in the picture together.
    expect(ends[0].card - dartsOf(ends[0]).reduce((s, d) => s + d.v, 0)).toBe(4)
    expect(dartsOf(ends[0]).map(d => d.ring)).toEqual(['S', 'T'])
    expect(ends[1].verdict).toBe('par')
    expect(ends[1].darts.length).toBe(par(ends[1].card))
    expect(dartsOf(ends[1]).at(-1)!.ring).toBe('D')
    // The bust gets to exactly 0: what's missing is the double.
    expect(ends[2].verdict).toBe('bust')
    expect(ends[2].card).toBe(dartsOf(ends[2]).reduce((s, d) => s + d.v, 0))
    expect(dartsOf(ends[2]).at(-1)!.ring).not.toBe('D')
    expect(ends[3].verdict).toBe('proof')
    expect(ends.map(e => e.why)).toEqual([false, false, false, true])
    expect(canFinish(ends[3].card)).toBe(false)
    expect(proved(ends[3].card)).toBe(true)
  })

  it('proves only on Hard cards, and names the real penalty', () => {
    const st = CHECKOUT_HOWTO[3]
    expect(st.start.card).toBeGreaterThanOrEqual(SPECS.Hard.lo)
    expect(st.start.card).toBeLessThanOrEqual(SPECS.Hard.hi)
    expect(st.sub).toContain(`${CLAIM_PENALTY} seconds`)
    const taps = replay(st).filter((s, k, all) => k > 0 && s.taps > all[k - 1].taps)
    expect(taps.map(s => s.hand)).toEqual(['cant'])
  })

  it('each reduced-motion picture is a moment the demo really reaches', () => {
    for (const st of CHECKOUT_HOWTO) {
      const still = stillShot(st)
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo))
      expect(hit, st.caption).toBe(true)
      expect(still.hand).toBeTruthy()
    }
  })

  it('refuses a demo that breaks the rules', () => {
    expect(() => script(demo(40)).throw('X9')).toThrow(/doesn't exist/)
    expect(() => script(demo(40)).throw('D20').throw('5')).toThrow(/after the card ended/)
    expect(() => script(demo(121)).claim()).toThrow(/can be done|but it can/)
    expect(() => script(demo(169)).throw('20').claim()).toThrow()
    const f = script(demo(50)).throw('Bull').rest(100).frames
    expect(f.at(-2)!.set!.verdict).toBe('par')
    // 20 then 20 reaches 0 on a single: a bust.
    const bust = script(demo(40)).throw('20').throw('20').frames.at(-1)!.set!
    expect(bust.verdict).toBe('bust')
  })
})
