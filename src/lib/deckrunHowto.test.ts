import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { bestPlay, layCard, lineState, type Placed } from './deckrun'
import { DECKRUN_HOWTO, demo, HAND_A, script } from './deckrunHowto'

// The demos must never show a card the real game wouldn't take: every card is
// laid again through the game's own layCard, a bank only happens on a line
// that lands, and the par step really banks par.

const NONE = new Set<never>()

describe("Deck Run's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(DECKRUN_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(DECKRUN_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of DECKRUN_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every new card is one legal card, tapped where the hand is', () => {
    let cards = 0
    for (const st of DECKRUN_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.line).toEqual([])
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.line.length === a.demo.line.length) continue
        cards++
        expect(b.taps).toBe(a.taps + 1)
        expect(a.demo.banked).toBe(false)
        const c = b.demo.line.at(-1)!
        expect(b.hand).toBe(`${c.kind === 'num' ? 'n' : 'o'}${c.i}`)
        expect(layCard(a.demo.deal, a.demo.line, NONE, { kind: c.kind, i: c.i })).toEqual(b.demo.line)
      }
    }
    expect(cards).toBe(3 + 5 + 7)
  })

  it('banks only lines that land, and the last step banks par', () => {
    const ends = DECKRUN_HOWTO.map(st => replay(st).at(-1)!)
    expect(ends[0].demo.banked).toBe(false)
    expect(lineState(HAND_A, ends[0].demo.line, NONE).value).toBe(20)
    for (const end of ends.slice(1)) {
      expect(end.demo.banked).toBe(true)
      expect(lineState(end.demo.deal, end.demo.line, NONE).exact).toBe(true)
    }
    const two = lineState(ends[1].demo.deal, ends[1].demo.line, NONE)
    expect(two.points).toBeLessThan(bestPlay(ends[1].demo.deal)!.points)
    const three = lineState(ends[2].demo.deal, ends[2].demo.line, NONE)
    expect(three.points).toBe(bestPlay(ends[2].demo.deal)!.points)
    expect(ends[2].demo.pi).toBe('party')
    // The bank tap is the Bank button.
    for (const st of DECKRUN_HOWTO.slice(1)) {
      const shots = replay(st)
      const k = shots.findIndex(s => s.demo.banked)
      expect(shots[k].hand).toBe('bank')
      expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
    }
  })

  it('stills are moments the replay reaches, and loops end with the hand gone', () => {
    for (const st of DECKRUN_HOWTO) {
      const shots = replay(st)
      const s = stillShot(st)
      expect(shots.some(x => JSON.stringify(x.demo) === JSON.stringify(s.demo) && x.hand === s.hand)).toBe(true)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('refuses to script a card or a bank the game would refuse', () => {
    expect(() => script(demo(HAND_A)).op(0)).toThrow(/refuses \(order\)/)
    expect(() => script(demo(HAND_A)).num(0).op(2).num(3)).not.toThrow()
    expect(() => script(demo(HAND_A)).num(3).op(2).num(0)).toThrow(/refuses \(below\)/)
    expect(() => script(demo(HAND_A)).num(0).bank()).toThrow(/misses the target/)
    const line: Placed[] = [{ kind: 'num', i: 0, v: 4 }]
    expect(layCard(HAND_A, line, NONE, { kind: 'num', i: 1 })).toBe('order')
  })
})
