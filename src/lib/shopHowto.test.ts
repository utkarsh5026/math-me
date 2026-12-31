import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { best, COINS, fits, greedy, isTrap, judge, meets, MOON_SETS, SPECS, wishesFor } from './shopkeeper'
import { demo, script, SHOP_HOWTO } from './shopHowto'

// The demos must never show a coin the real game wouldn't take: every tap is
// replayed through the game's own rules, a coin bounces back only when it
// would give too much, and a hand-over is only shown for the exact change.

const change = (d: { paid: number; bill: number }) => d.paid - d.bill

describe("Shopkeeper's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(SHOP_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(SHOP_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of SHOP_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every tap is one coin under the hand: into the tray if it fits, bounced back if it is too much', () => {
    let coins = 0, bounces = 0
    for (const st of SHOP_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.given).toEqual([])
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) { expect(b.demo.given).toEqual(a.demo.given); continue }
        expect(b.taps).toBe(a.taps + 1)
        expect(a.demo.verdict).toBeNull() // nothing after the change was handed over
        if (b.hand === 'hand') continue
        const v = Number(b.hand!.slice(2))
        expect(b.hand).toBe(`c:${v}`)
        expect(a.demo.coins).toContain(v)
        if (b.demo.bounces > a.demo.bounces) {
          bounces++
          expect(a.demo.show).toBe(true)
          expect(fits(change(a.demo), a.demo.given, v)).toBe(false)
          expect(b.demo.given).toEqual(a.demo.given)
          expect(b.demo.bounced).toBe(v)
        } else {
          coins++
          expect(!a.demo.show || fits(change(a.demo), a.demo.given, v)).toBe(true)
          expect(b.demo.given).toEqual([...a.demo.given, v])
          expect(b.demo.verdict).toBe(a.demo.show ? judge(a.demo.coins, change(a.demo), b.demo.given, a.demo.wish) : null)
        }
      }
    }
    expect(coins).toBe(12)
    expect(bounces).toBe(1)
  })

  it('shows par, then a wish met, then a Moon trap beaten, then a right Hand over in the Market', () => {
    const ends = SHOP_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends[0].verdict).toBe('par')
    expect(ends[0].given).toEqual(best(COINS, change(ends[0])))
    expect(ends[0].patience).toBeLessThan(1)
    // The wish is one the game could deal, and the coins the sub line rules out are biggest-first's.
    expect(ends[1].verdict).toBe('par')
    expect(wishesFor(ends[1].kind, COINS, change(ends[1]))).toContainEqual(ends[1].wish)
    expect(greedy(COINS, change(ends[1]))).toEqual([5, 1])
    expect(meets(ends[1].wish, [5, 1])).toBe(false)
    expect(ends[1].given).toHaveLength(4)
    expect(MOON_SETS.some(s => s.join() === ends[2].coins.join())).toBe(true)
    expect(isTrap(ends[2].coins, change(ends[2]))).toBe(true)
    expect(ends[2].verdict).toBe('par')
    expect(ends[3].show).toBe(SPECS.Medium.show)
    expect(ends[3].verdict).toBe(judge(ends[3].coins, change(ends[3]), ends[3].given))
    expect(ends[3].verdict).toBe('par')
    const lastTap = replay(SHOP_HOWTO[3]).filter((s, k, all) => k > 0 && s.taps > all[k - 1].taps).at(-1)!
    expect(lastTap.hand).toBe('hand')
  })

  it('each reduced-motion picture is a moment the demo really reaches', () => {
    for (const st of SHOP_HOWTO) {
      const still = stillShot(st)
      const hit = replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo))
      expect(hit, st.caption).toBe(true)
      expect(still.hand).toBeTruthy()
    }
  })

  it('every loop ends with the hand gone', () => {
    for (const st of SHOP_HOWTO) expect(replay(st).at(-1)!.hand).toBeNull()
  })

  it('refuses a demo that breaks the rules', () => {
    expect(() => script(demo(COINS, 12, 20)).tap(3)).toThrow(/doesn't have/)
    expect(() => script(demo(COINS, 18, 20)).tap(2).tap(1)).toThrow(/after the change/)
    expect(() => script(demo(COINS, 12, 20)).handOver()).toThrow(/hands itself over/)
    expect(() => script(demo(COINS, 37, 50, false)).tap(10).handOver()).toThrow(/wrong change/)
    const pip = demo(COINS, 4, 10, true, 'kid', { k: 'count', n: 2 }), fuss = demo(COINS, 4, 10, true, 'fuss', { k: 'no', coin: 5 })
    expect(() => script(pip).tap(1).tap(1).tap(1)).toThrow(/won't take/)
    expect(() => script(fuss).tap(5)).toThrow(/won't take/)
    expect(() => script({ ...pip, show: false }).tap(5).handOver()).toThrow(/meeting the wish/)
    // In the Market nothing bounces: a coin that is too much still goes in the tray.
    const f = script(demo(COINS, 47, 50, false)).tap(5).frames
    expect(f.at(-1)!.set!.given).toEqual([5])
    expect(f.at(-1)!.set!.verdict).toBeNull()
  })
})
