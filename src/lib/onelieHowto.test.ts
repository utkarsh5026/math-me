import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { aliveIn, lieAt, livesOf, need, roomFor, tally, wasted } from './onelie'
import { GAME, ONELIE_HOWTO } from './onelieHowto'

// Every demo is replayed against the real rules: numbers are picked one tap at
// a time, a question lands only from a tap on Ask Pi, and Pi's answer is one the
// game's Pi could give (the answer that keeps you asking at least as long).

describe("One Lie's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(ONELIE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(ONELIE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of ONELIE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('changes the board only by legal taps', () => {
    for (const st of ONELIE_HOWTO) {
      const shots = replay(st)
      let asked = false
      for (let k = 1; k < shots.length; k++) {
        const p = shots[k - 1], s = shots[k], tapped = s.taps > p.taps
        if (tapped) asked = s.hand === 'ask'
        if (s.demo.log.length !== p.demo.log.length) {
          expect(s.demo.log.length).toBe(p.demo.log.length + 1)
          expect(asked).toBe(true)
          expect(s.demo.log.at(-1)!.set).toEqual(p.demo.sel)
          expect(wasted(st.N, p.demo.log, p.demo.sel)).toBe(false)
          expect(s.demo.sel).toEqual([])
          expect(s.demo.say).toBe(s.demo.log.at(-1)!.yes ? 'Yes!' : 'No!')
        } else if (s.demo.sel !== p.demo.sel) {
          expect(tapped).toBe(true)
          expect(s.demo.sel).toEqual([...p.demo.sel, Number(s.hand!.slice(1))])
          expect(livesOf(s.demo.sel.at(-1)!, s.demo.log)).toBeGreaterThan(0)
        }
      }
      expect(shots.at(-1)!.hand).toBeNull()
      expect(shots.at(-1)!.demo.sel).toEqual([])
    }
  })

  it('has Pi answer the way the real Pi does', () => {
    GAME.forEach((q, i) => {
      const after = (yes: boolean) => { const t = tally(4, [...GAME.slice(0, i), { set: q.set, yes }]); return need(t.a, t.b) }
      expect(after(q.yes), `question ${i + 1}`).toBeGreaterThanOrEqual(after(!q.yes))
    })
  })

  it('shows what the captions say: a crack, then a pop', () => {
    const [one, two] = ONELIE_HOWTO.map(st => replay(st).at(-1)!.demo.log)
    expect([1, 2, 3, 4].map(n => livesOf(n, one))).toEqual([2, 2, 1, 1])
    expect(livesOf(3, two)).toBe(0)
  })

  it('corners Pi in exactly par, and names the real number and the real lie', () => {
    const st = ONELIE_HOWTO[2], shots = replay(st), end = shots.at(-1)!.demo
    expect(end.log).toEqual(GAME)
    expect(end.log.length).toBe(need(st.N, 0))
    expect(st.q).toBe(end.log.length)
    const [n, ...rest] = aliveIn(st.N, end.log)
    expect(rest).toEqual([])
    expect(end.say).toBe(`It's ${n}! I lied on question ${lieAt(n, end.log) + 1}.`)
    for (const s of ONELIE_HOWTO) for (const { demo } of replay(s)) if (demo.shown) expect(aliveIn(s.N, demo.log)).toHaveLength(1)
  })

  it('claims only a board that really is impossible, by the solver and by the count', () => {
    const st = ONELIE_HOWTO[3], { used, room } = roomFor(st.N, 0, st.q)
    expect(need(st.N, 0)).toBeGreaterThan(st.q)
    expect(used).toBeGreaterThan(room)
    for (const s of ONELIE_HOWTO) {
      const shots = replay(s), at = shots.findIndex(x => x.demo.room)
      expect(at >= 0).toBe(s === st)
      if (at >= 0) expect(shots[at].hand).toBe('cant')
    }
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of ONELIE_HOWTO) expect(replay(st).map(x => x.demo), st.caption).toContainEqual(stillShot(st).demo)
  })
})
