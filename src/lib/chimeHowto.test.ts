import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { judge, noteAt, SPEC, stepMs, STEPS } from './chime'
import { CHIME_HOWTO, DEMO, STEP } from './chimeHowto'

// The demos must never show something the real game wouldn't: every tap is
// judged by Chime's own judge at the step the wheel's hand is on.

const ms = stepMs(DEMO.bpm)
const bellOf = (hand: string | null) => Number(hand?.replace('bell', ''))

describe("Chime's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CHIME_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CHIME_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CHIME_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('the demo groove is a real Learn groove, and a demo step is about a real step', () => {
    expect(DEMO.bells).toBe(SPEC.Learn.bells)
    expect(DEMO.bpm).toBe(SPEC.Learn.bpm)
    expect(DEMO.notes[0].step).toBe(0)
    expect(new Set(DEMO.notes.map(n => n.bell)).size).toBe(DEMO.bells)
    expect(Math.abs(STEP - ms)).toBeLessThan(20)
  })

  it("Pi's pass rings each note on its step and shows its peg", () => {
    const [first] = CHIME_HOWTO, shots = replay(first)
    expect(first.button).toBe(true)
    // The only tap is the Play button.
    expect(shots.at(-1)!.taps).toBe(1)
    const press = shots.findIndex(x => x.taps === 1)
    expect(shots[press].hand).toBe('play')
    for (const x of shots) {
      if (x.demo.step === null) continue
      const i = noteAt(DEMO, x.demo.step)
      expect(x.demo.ring).toBe(i >= 0 ? DEMO.notes[i].bell : null)
      expect(x.demo.pegs).toEqual(DEMO.notes.map((n, k) => (n.step <= x.demo.step! ? k : -1)).filter(k => k >= 0))
      expect(x.demo.locked).toEqual([])
    }
    expect(shots.some(x => x.demo.step === STEPS - 1)).toBe(true)
  })

  it('every tap on a bell is judged by the real rules: locks lock, slips slip', () => {
    for (const st of CHIME_HOWTO.slice(1)) {
      const shots = replay(st)
      let locks = 0, slips = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) {
          // No tap, no change to what's locked.
          expect(b.demo.locked).toEqual(a.demo.locked)
          continue
        }
        expect(b.taps).toBe(a.taps + 1)
        const bell = bellOf(b.hand)
        expect(Number.isInteger(bell), st.caption).toBe(true)
        const at = (b.demo.loop - 1) * STEPS * ms + b.demo.step! * ms
        const r = judge(DEMO, a.demo.locked, bell, at)
        if (b.demo.locked.length > a.demo.locked.length) {
          expect(r).toEqual({ k: 'lock', note: b.demo.locked.at(-1)!, spot: true })
          expect(b.demo.locked).toEqual([...a.demo.locked, b.demo.locked.at(-1)!])
          expect(b.demo.ring).toBe(bell)
          locks++
        } else {
          expect(r.k).toBe('slip')
          expect(b.demo.slip).toBe(bell)
          slips++
        }
      }
      expect(locks + slips).toBeGreaterThan(0)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('the tapping step locks the whole groove in loop 1; the slip step slips once and then locks a note', () => {
    const end = replay(CHIME_HOWTO[1]).at(-1)!
    expect(end.demo.full).toBe(true)
    expect([...end.demo.locked].sort()).toEqual([0, 1, 2, 3])
    const slip = replay(CHIME_HOWTO[2])
    expect(slip.filter((x, k) => k > 0 && x.demo.slip !== null && slip[k - 1].demo.slip === null)).toHaveLength(1)
    expect(slip.at(-1)!.demo.locked).toEqual([0, 1, 2])
    expect(slip.at(-1)!.demo.full).toBe(false)
  })

  it('locked notes play along on later steps, and only they do', () => {
    for (const st of CHIME_HOWTO.slice(1)) {
      for (const x of replay(st)) {
        if (x.demo.step === null || x.demo.ring === null) continue
        const i = noteAt(DEMO, x.demo.step)
        expect(i).toBeGreaterThanOrEqual(0)
        expect(x.demo.locked).toContain(i)
      }
    }
  })

  it('each still frame is a moment from its step', () => {
    for (const st of CHIME_HOWTO) {
      const s = stillShot(st)
      expect(s.demo.groove).toBe(DEMO)
      if (s.hand?.startsWith('bell')) expect(bellOf(s.hand)).toBeLessThan(DEMO.bells)
    }
  })
})
