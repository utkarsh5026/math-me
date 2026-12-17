import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { begin, clueText, holds, judge, learn, HONEST_LINES, LIAR_LINES, PROVE_LINE, waves, type Know } from './liars'
import { LIARS_HOWTO, type LiarsStep } from './liarsHowto'

// The demos must never show a mark the real game wouldn't allow: every mark
// that lands is replayed against Liars' own checker, and so is the one it refuses.

/** The checker's view at the start of a step: the start person, then anyone the step begins with marked. */
function knowAt(st: LiarsStep): Know {
  let know = begin(st.board)
  // Mark the step's preset people in the order the real game would allow them.
  for (let left = true; left;) {
    left = false
    st.start.marks.forEach((v, i) => {
      if (v !== -1 && know.marks[i] === -1 && judge(know, i, v === 1) === 'right') { know = learn(st.board, know, i, v === 1); left = true }
    })
  }
  return know
}

describe("Liars' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(LIARS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(LIARS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of LIARS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses boards with one answer, whose clues are true for the honest and false for liars', () => {
    for (const st of LIARS_HOWTO) {
      const b = st.board
      b.clues.forEach((cl, i) => expect(holds(b, cl, b.liars), clueText(b, cl, i)).toBe(!b.liars[i]))
      expect(waves(b)).not.toBeNull()
      expect(b.liars[b.start]).toBe(false)
    }
  })

  it('every mark that lands is proven, tapped on the person and then on its button, and says a line', () => {
    for (const st of LIARS_HOWTO) {
      const shots = replay(st)
      let know = knowAt(st)
      expect([...know.marks], st.caption).toEqual([...st.start.marks])
      expect(st.start.order[0]).toBe(st.board.start)
      expect([...st.start.order].sort()).toEqual(st.start.marks.flatMap((v, i) => (v === -1 ? [] : [i])))
      let refused = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], z = shots[k]
        if (z.demo.pick !== null && a.demo.pick === null) {
          expect(z.taps).toBe(a.taps + 1)
          expect(z.hand).toBe(`p${z.demo.pick}`)
          expect(a.demo.marks[z.demo.pick]).toBe(-1)
        }
        if (a.demo.pick !== null && z.demo.pick === null) {
          // The choice closes with a tap on Honest or Liar: the mark lands if it's proven, and is refused otherwise.
          const i = a.demo.pick, liar = z.hand === 'liar'
          expect(z.taps).toBe(a.taps + 1)
          expect(['honest', 'liar']).toContain(z.hand)
          const verdict = judge(know, i, liar)
          expect(verdict, st.caption).not.toBe('wrong')
          expect(z.demo.say?.cell).toBe(i)
          if (verdict === 'right') {
            know = learn(st.board, know, i, liar)
            expect([...z.demo.marks]).toEqual([...know.marks])
            expect(z.demo.order).toEqual([...a.demo.order, i])
            expect(z.demo.say!.kind).toBe(liar ? 'liar' : 'honest')
            expect((liar ? LIAR_LINES : HONEST_LINES) as readonly string[]).toContain(z.demo.say!.text)
          } else {
            refused++
            expect(z.demo.marks).toEqual(a.demo.marks)
            expect(z.demo.say).toEqual({ cell: i, kind: 'unproven', text: PROVE_LINE })
          }
        } else if (z.demo.marks !== a.demo.marks) expect(z.demo.marks).toEqual(a.demo.marks)
        // Pi parties only once everyone is marked.
        if (z.demo.pi === 'party') expect(z.demo.marks.every(v => v !== -1)).toBe(true)
      }
      const end = shots.at(-1)!
      expect(end.hand).toBeNull()
      expect(refused, st.caption).toBe(st === LIARS_HOWTO[2] ? 1 : 0)
    }
  })

  it('the first step marks an honest clue, the second flips a liar\'s, the third waits for proof', () => {
    const ends = LIARS_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends[0].marks).toEqual([0, 1, -1])
    expect(LIARS_HOWTO[1].start.marks).toEqual([0, 1, -1])
    expect(ends[1].marks).toEqual([0, 1, 1])
    expect(ends[2].marks).toEqual([0, 1, 0])
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of LIARS_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => x.demo.marks.join() === s.marks.join() && x.demo.order.join() === s.order.join() && x.demo.say?.cell === s.say?.cell && x.demo.say?.kind === s.say?.kind), st.caption).toBe(true)
    }
  })
})
