import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { canEscape, dest, play, RULES, shutDoor, solve, stuckGates } from './pastme'
import { PASTME_HOWTO, pastmeScript, ROOM, standing, TRAP, type PastMeDemo } from './pastmeHowto'

// The demos must never show a move the real game wouldn't make: every tap is
// replayed through Past Me's own rules, and the par shown is the solver's.

const blank: PastMeDemo = { walks: [[]], cur: 0, t: 0, rattles: 0, won: false, proved: false }

describe("Past Me's How to play", () => {
  it('has a sensible number of steps, each following the house rules, on tiny rooms', () => {
    expect(PASTME_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(PASTME_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of PASTME_HOWTO) {
      expect(stepProblems(st), st.caption).toEqual([])
      expect(st.room.n).toBeLessThan(RULES.Learn.n)
    }
  })

  it('every change of board is one real tap', () => {
    for (const st of PASTME_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo, hand = shots[k].hand
        if (shots[k].taps === shots[k - 1].taps) { expect(b).toEqual(a); continue }
        expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
        expect(a.won || a.proved).toBe(false)
        if (hand === 'rewind') {
          expect(a.cur + 1).toBeLessThan(st.room.selves)
          expect(b).toEqual({ ...a, walks: [...a.walks, []], cur: a.cur + 1, t: 0 })
          continue
        }
        if (hand === 'cant') { expect(b).toEqual({ ...a, proved: true }); continue }
        const now = play(st.room, a.walks, a.t).at.map(x => x[a.t]), me = now[a.cur], to = Number(hand!.slice(1))
        const m = [0, 1, 2, 3, 4].find(x => dest(st.room, me, x) === to)
        expect(m, `${st.caption}: ${me} to ${to}`).toBeDefined()
        if (shutDoor(st.room, me, to, now.slice(0, a.cur)) >= 0) { expect(b).toEqual({ ...a, rattles: a.rattles + 1 }); continue }
        expect(b).toEqual({ ...a, walks: a.walks.map((w, i) => (i === a.cur ? [...w, m] : w)), t: a.t + 1, won: to === st.room.exit })
        expect(play(st.room, b.walks, b.t).jam.every(j => j === null)).toBe(true)
        expect(standing(st.room, b)).toBe(to)
      }
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('step 1 ends stuck at the shut door, and one self really never gets out', () => {
    const end = replay(PASTME_HOWTO[0]).at(-1)!.demo
    expect(end.rattles).toBe(1)
    expect(end.won).toBe(false)
    expect(solve(ROOM, 1)).toBeNull()
  })

  it('step 3 carries on from step 2 and gets out at exactly par', () => {
    const end2 = replay(PASTME_HOWTO[1]).at(-1)!.demo, s3 = PASTME_HOWTO[2]
    expect(s3.start).toEqual(end2)
    const end3 = replay(s3).at(-1)!.demo
    expect(end3.won).toBe(true)
    expect(end3.t).toBe(solve(ROOM)!.par)
    for (const st of PASTME_HOWTO) expect(st.par).toBe(solve(st.room)?.par ?? null)
  })

  it("step 4's room really can't be done: the pad is behind its own door", () => {
    expect(solve(TRAP)).toBeNull()
    expect(solve(TRAP, 3)).toBeNull()
    expect(canEscape(TRAP)).toBe(false)
    expect(stuckGates(TRAP)).toEqual([0])
    expect(canEscape({ ...TRAP, gates: [] })).toBe(true)
    expect(replay(PASTME_HOWTO[3]).at(-1)!.demo.proved).toBe(true)
    for (const st of PASTME_HOWTO.slice(0, 3)) expect(replay(st).some(s => s.demo.proved)).toBe(false)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of PASTME_HOWTO) {
      const still = stillShot(st)
      expect(replay(st).some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo) && s.hand === still.hand), st.caption).toBe(true)
    }
  })

  it('the script refuses what the game would refuse', () => {
    expect(() => pastmeScript(ROOM, blank).move(1)).toThrow()
    expect(() => pastmeScript(ROOM, blank).move(2).move(1)).toThrow()
    expect(() => pastmeScript(ROOM, blank).rattle(0)).toThrow()
    expect(() => pastmeScript(ROOM, { ...blank, cur: 1, walks: [[], []] }).rewind()).toThrow()
  })
})
