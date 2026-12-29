import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { aliveWorlds, answer, codeOf, codesLeft, fair, RULES, solver, starsFor, whoSaysNo } from './code'
import { CODE_DEMO_BOARD as B, CODE_HOWTO, codeScript, fresh, type CodeDemo } from './codeHowto'

// The demos must never show something the real game wouldn't: every turn of a
// dial, every owl's answer and every try is replayed against Code's own rules.

const board = (x: CodeDemo) => JSON.stringify([x.dial, x.asked, x.said, x.caught, x.won])

describe("Code's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CODE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CODE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CODE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a fair board smaller than any real level, with more than one code to start from', () => {
    expect(fair(B.fams, B.truth)).toBe(true)
    expect(B.worlds.some(w => w.code === B.secret && w.rules.join() === B.truth.join())).toBe(true)
    expect(B.fams.length).toBeLessThan(Math.min(...Object.values(RULES).map(r => r.owls)))
    expect(codesLeft(B, [])).toEqual([codeOf([3, 2, 1]), codeOf([3, 3, 3]), codeOf([3, 4, 5])])
    expect(B.codes).toBe(3)
    expect(B.par).toBe(2)
  })

  it('every change on the board is one legal tap, answered by the real rules', () => {
    for (const st of CODE_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.asked, st.caption).toEqual([])
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand
        const tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        // Nothing moves once the code is cracked.
        if (a.won) expect(board(z)).toBe(board(a))
        if (String(z.dial) !== String(a.dial)) {
          // A dial turns up by one with a tap on its +, and only one dial at a time.
          expect(tapped, st.caption).toBe(true)
          const moved = [0, 1, 2].filter(i => z.dial[i] !== a.dial[i])
          expect(moved).toHaveLength(1)
          expect(hand).toBe(`dial${moved[0]}`)
          expect(z.dial[moved[0]]).toBe((a.dial[moved[0]] % 5) + 1)
          z.dial.forEach(v => expect(v >= 1 && v <= 5).toBe(true))
        } else if (z.busy !== null && a.busy === null) {
          // Asking is a tap on that owl's Ask button, about a code it hasn't answered yet.
          expect(tapped, st.caption).toBe(true)
          expect(hand).toBe(`ask${z.busy}`)
          expect(a.asked.some(q => q.owl === z.busy && q.code === codeOf(a.dial))).toBe(false)
        } else if (z.asked.length > a.asked.length) {
          // The owl that thought answers, about the code on the dials, by its real rule.
          expect(tapped).toBe(false)
          expect(z.asked.slice(0, -1)).toEqual(a.asked)
          const q = z.asked.at(-1)!
          expect(q.owl).toBe(a.busy)
          expect(q.code).toBe(codeOf(a.dial))
          expect(q.yes).toBe(answer(B.fams[q.owl], B.truth[q.owl], q.code))
          expect(z.said).toEqual({ j: q.owl, yes: q.yes })
          expect(z.busy).toBeNull()
        } else if (z.won !== a.won || (z.caught !== a.caught && z.caught !== null)) {
          // A try is a tap on Try: the secret cracks it, anything else is caught by the first owl whose rule says no.
          expect(tapped, st.caption).toBe(true)
          expect(hand).toBe('try')
          const code = codeOf(a.dial)
          expect(z.won).toBe(code === B.secret)
          expect(z.caught).toBe(z.won ? null : whoSaysNo(B, code))
          if (z.caught !== null) expect(answer(B.fams[z.caught], B.truth[z.caught], code)).toBe(false)
        } else {
          // Nothing else changes the board.
          expect(tapped, st.caption).toBe(false)
          expect([z.dial, z.asked, z.won]).toEqual([a.dial, a.asked, a.won])
        }
        // Pi parties only once the code is cracked.
        expect(z.pi === 'party').toBe(z.won)
      }
    }
  })

  it('the first step shows a dial turn, a yes and a no', () => {
    const shots = replay(CODE_HOWTO[0])
    expect(shots.some(x => x.hand?.startsWith('dial') && x.taps > 0)).toBe(true)
    const answers = shots.at(-1)!.demo.asked.map(q => q.yes)
    expect(answers).toContain(true)
    expect(answers).toContain(false)
  })

  it('the goal step finds the code in exactly par, and the stars come only when it is cracked', () => {
    const goal = CODE_HOWTO[1]
    expect(goal.showPar).toBe(true)
    const shots = replay(goal), end = shots.at(-1)!.demo
    expect(end.won).toBe(true)
    expect(end.asked).toHaveLength(B.par)
    expect(end.asked).toHaveLength(solver(B).parOf(aliveWorlds(B, [])))
    expect(codeOf(end.dial)).toBe(B.secret)
    expect(starsFor(end.asked.length, B.par, false)).toBe(3)
    // The try comes only once the answers leave one code, and every question split what was left.
    const tryAt = shots.findIndex(x => x.demo.won)
    expect(codesLeft(B, shots[tryAt - 1].demo.asked)).toEqual([B.secret])
    end.asked.forEach((_, k) => expect(codesLeft(B, end.asked.slice(0, k + 1)).length).toBeLessThan(codesLeft(B, end.asked.slice(0, k)).length))
    for (const x of shots) if (x.demo.won) { expect(codeOf(x.demo.dial)).toBe(B.secret); expect(codesLeft(B, x.demo.asked)).toEqual([B.secret]) }
  })

  it('the wrong-try step is really wrong, caught by an owl whose rule says no', () => {
    const end = replay(CODE_HOWTO[2]).at(-1)!.demo
    expect(end.won).toBe(false)
    expect(codeOf(end.dial)).not.toBe(B.secret)
    expect(end.caught).not.toBeNull()
    expect(end.caught).toBe(whoSaysNo(B, codeOf(end.dial)))
    expect(starsFor(B.par, B.par, true)).toBe(2) // "caps your stars at 2"
  })

  it('each still frame is a moment its own demo reaches', () => {
    for (const st of CODE_HOWTO) {
      const s = stillShot(st)
      expect(replay(st).some(x => board(x.demo) === board(s.demo)), st.caption).toBe(true)
    }
    expect(stillShot(CODE_HOWTO[1]).demo.won).toBe(true)
    expect(stillShot(CODE_HOWTO[2]).demo.caught).not.toBeNull()
  })

  it('every loop ends with the hand gone and no owl mid-answer', () => {
    for (const st of CODE_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand, st.caption).toBeNull()
      expect(end.demo.busy).toBeNull()
      expect(end.demo.said).toBeNull()
    }
  })

  it('the script refuses moves the game would refuse', () => {
    const asked = codeScript(B, fresh([3, 3, 5])).ask(1)
    expect(() => asked.ask(1)).toThrow() // Hugo already answered 335
    const won = codeScript(B, fresh([3, 4, 5])).try()
    expect(() => won.turn(0)).toThrow()
    expect(() => won.ask(0)).toThrow()
    expect(() => won.try()).toThrow()
    // A tap turns 5 round to 1.
    expect(codeScript(B, fresh([5, 1, 1])).turn(0).frames.at(-1)!.set!.dial).toEqual([1, 1, 1])
  })
})
