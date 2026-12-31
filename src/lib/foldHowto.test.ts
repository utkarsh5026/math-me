import { describe, expect, it } from 'vitest'
import { allOn, blunder, reopen, stick, wrongSquares } from './fold'
import { BACK, demoRound, FACE, FEET, FOLD_HOWTO, foldScript, HEAD, RIGHT, type FoldDemo } from './foldHowto'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'

// The demos must never show something the real game wouldn't: every sticker and
// every fold is replayed against Fold's own rules.

const ups = (k: number) => replay(FOLD_HOWTO[k]).filter(s => s.demo.folded).map(s => s.demo)
const wrong = (d: FoldDemo) => wrongSquares(d.round, d)

describe("Fold's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(FOLD_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(FOLD_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of FOLD_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('reads the net the way the captions say', () => {
    const { place } = demoRound([]).net
    expect([place[HEAD], place[FACE], place[FEET], place[BACK], place[RIGHT]]).toEqual(['top', 'front', 'bottom', 'back', 'right'])
    const { sqs } = demoRound([]).net
    // Above the face, and two in a straight line from it.
    expect([sqs[HEAD][0] - sqs[FACE][0], sqs[HEAD][1] - sqs[FACE][1]]).toEqual([0, -1])
    expect([sqs[BACK][0] - sqs[FACE][0], sqs[BACK][1] - sqs[FACE][1]]).toEqual([0, 2])
  })

  it('every change on the board is one legal move', () => {
    for (const st of FOLD_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, tapped = shots[k].taps === shots[k - 1].taps + 1, hand = shots[k].hand
        expect(z.round).toBe(a.round)
        if (z.folded && !a.folded) {
          // The Fold button, once every sticker is on.
          expect([tapped, hand, allOn(a)]).toEqual([true, 'fold', true])
          expect(z.on).toEqual(a.on)
        } else if (a.folded && !z.folded) {
          // Only a silly box opens again, and what was right stays on.
          expect(tapped).toBe(false)
          expect(wrong(a).length).toBeGreaterThan(0)
          expect({ on: z.on, tray: z.tray }).toEqual(reopen(a.round, a))
        } else if (z.on !== a.on) {
          // A sticker in the hand goes on the square the hand points at.
          expect(tapped).toBe(true)
          expect({ on: z.on, tray: z.tray }).toEqual(stick(a.round, a, { tray: a.picked! }, Number(hand!.slice(1))))
          expect(z.bumped).toEqual([Number(hand!.slice(1)), (a.bumped?.[1] ?? 0) + 1])
        } else if (z.picked !== a.picked) {
          expect(tapped).toBe(true)
          expect(hand).toBe(`t${z.picked}`)
          expect(a.tray[z.picked!]).not.toBeNull()
        } else expect(tapped).toBe(false)
      }
      expect(shots.at(-1)!.hand, st.caption).toBeNull()
    }
  })

  it('wakes the pal in every step but the silly one, which puts the tail on its head', () => {
    for (const k of [0, 1, 3]) expect(ups(k).map(wrong)).toEqual(ups(k).map(() => []))
    const silly = ups(2)[0]
    expect(blunder(silly.round, silly)).toEqual({ part: 'back', at: 'top', mirror: false })
    const end = replay(FOLD_HOWTO[2]).at(-1)!.demo
    expect([end.folded, end.on[FEET], end.on[HEAD], end.on[BACK]]).toEqual([false, 'feet', null, null])
    expect(FOLD_HOWTO[3].start.round.hold).toBe('right')
  })

  it('each still frame shows the box as the demo folds it', () => {
    FOLD_HOWTO.forEach((st, k) => {
      const s = stillShot(st).demo
      expect([s.folded, s.on]).toEqual([true, ups(k)[0].on])
    })
  })

  it('the script refuses what the game would refuse', () => {
    const r = demoRound(['top', 'back'])
    expect(() => foldScript(r).stick(0, FACE)).toThrow()
    expect(() => foldScript(r).stick(0, HEAD).stick(0, BACK)).toThrow()   // that sticker has gone
    expect(() => foldScript(r).fold()).toThrow()                          // stickers still to go on
    const up = foldScript(r).stick(0, HEAD).stick(1, BACK).fold()
    expect(() => up.fold()).toThrow()                                     // it's already a box
    expect(() => up.stick(0, HEAD)).toThrow()
  })
})
