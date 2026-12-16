import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { parse } from '../test/math'
import { BASE, damage, HEARTS, SYM, WINDUP_AT } from './bossBattle'
import { BOSS_HOWTO, D1, D2, D3, hitText, script, type BossDemo } from './bossHowto'

// The demos must never show a hit the real game wouldn't deal: every card's
// answer is read back from its text, a hit lands only once the answer is typed
// in full, and its damage is the game's own rule for that speed and matchup.

const pick = (d: BossDemo) => ({ hp: d.hp, hearts: d.hearts, charge: d.charge, sel: d.sel, typed: d.typed, mood: d.mood })

describe("Boss Battle's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(BOSS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(BOSS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of BOSS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('shows only right sums, written the way the game writes them', () => {
    for (const d of [D1, D2, D3]) for (const c of d.cards) {
      const p = parse(c.text)
      expect(p.kind).toBe(c.op)
      expect(p.value).toBe(c.answer)
      expect(c.text).toContain(` ${SYM[c.op]} `)
    }
    for (const st of BOSS_HOWTO) for (const s of replay(st)) for (const c of s.demo.cards) expect(parse(c.text).value).toBe(c.answer)
  })

  it('lands a hit only after the picked card’s full answer, for the game’s own damage', () => {
    let hits = 0
    for (const st of BOSS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (b.typed !== a.typed && b.typed) {
          expect(shots[k].hand).toBe('box')
          expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
        }
        if (b.sel !== a.sel && b.sel !== null) expect(shots[k].hand).toBe(`c${b.sel}`)
        if (b.hp === a.hp) continue
        hits++
        const c = a.cards[a.sel!]
        expect(Number(a.typed)).toBe(c.answer)
        const match = c.op === a.weak ? 'weak' : c.op === a.shield ? 'shield' : 'plain'
        expect(a.hp - b.hp).toBe(Math.min(a.hp, damage('fast', match)))
        expect(b.hit).toBe(hitText(damage('fast', match), 'fast', match))
        expect(b.mood).toBe(b.hp === 0 ? 'ko' : 'hurt')
      }
    }
    expect(hits).toBe(3)
  })

  it('shows the plain, weak-spot and finishing hits the captions promise', () => {
    const last = (i: number) => replay(BOSS_HOWTO[i]).at(-1)!.demo
    expect(last(0).hp).toBe(D1.hp - BASE.fast)
    expect(last(1).hp).toBe(D2.hp - 2 * BASE.fast)
    expect(last(2).hp).toBe(0)
    expect(last(2).hearts).toBe(HEARTS - 1)
    expect(replay(BOSS_HOWTO[2]).some(s => s.demo.charge === WINDUP_AT && s.demo.mood === 'wind')).toBe(true)
  })

  it('only loses a heart when the red bar is full', () => {
    for (const st of BOSS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) if (shots[k].demo.hearts < shots[k - 1].demo.hearts) expect(shots[k - 1].demo.charge).toBe(1)
    }
  })

  it('writes the hit text from its reason', () => {
    expect(hitText(30, 'fast', 'weak')).toBe('−30 Weak spot ×2')
    expect(hitText(8, 'fast', 'shield')).toBe('−8 Shielded ½')
    expect(hitText(20, 'fast2', 'plain')).toBe('−20 Very fast!')
    expect(hitText(10, 'plain', 'plain')).toBe('−10')
  })

  it('refuses to write a demo the game would not allow', () => {
    expect(() => script(D1).type('21', 'fast')).toThrow(/no card picked/)
    expect(() => script(D1).pick(0).type('22', 'fast')).toThrow(/answer is 21/)
    const shield = script(D2).pick(0).type('39', 'plain').frames
    expect(shield.at(-1)!.set).toMatchObject({ hp: D2.hp - 5, hit: '−5 Shielded ½' })
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of BOSS_HOWTO) {
      const still = pick(stillShot(st).demo)
      expect(replay(st).some(s => JSON.stringify(pick(s.demo)) === JSON.stringify(still)), st.caption).toBe(true)
    }
  })

  it('each loop starts at its start and ends with the hand gone', () => {
    for (const st of BOSS_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo).toEqual(st.start)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })
})
