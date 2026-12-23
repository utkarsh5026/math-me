import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { aliveIn, lieAt, livesOf, need, roomFor, tally, toGo, upTo, wasted, type Twist } from './onelie'
import { GAME, GAME_RUNS, GAME_TWO, ONELIE_HOWTO, RUNS_HOWTO, TWO_HOWTO } from './onelieHowto'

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

describe('the sheets for two lies and runs only', () => {
  const sheets = [
    { name: 'two lies', steps: TWO_HOWTO, game: GAME_TWO, t: { lies: 2, runs: false } as Twist },
    { name: 'runs only', steps: RUNS_HOWTO, game: GAME_RUNS, t: { lies: 1, runs: true } as Twist },
  ]
  it('follow the house rules, and fit in one sheet together', () => {
    for (const { steps, name } of sheets) {
      expect(steps.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
      for (const st of steps) expect(stepProblems(st), `${name}: ${st.caption}`).toEqual([])
    }
    expect(TWO_HOWTO.length + RUNS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
  })

  it('change the board only by legal taps, with answers the real Pi could give', () => {
    for (const { steps, t, game } of sheets) for (const st of steps) {
      expect(st.lies ?? 1).toBe(t.lies)
      expect(st.runs ?? false).toBe(t.runs)
      const shots = replay(st)
      expect(shots[0].demo.log).toEqual(game.slice(0, shots[0].demo.log.length))
      let asked = false
      for (let k = 1; k < shots.length; k++) {
        const p = shots[k - 1].demo, s = shots[k].demo, hand = shots[k].hand, tapped = shots[k].taps > shots[k - 1].taps
        if (tapped) asked = hand === 'ask'
        if (s.log.length !== p.log.length) {
          expect(asked).toBe(true)
          expect(s.log).toEqual([...p.log, { set: p.sel, yes: s.say === 'Yes!' }])
          expect(wasted(st.N, p.log, p.sel, t.lies)).toBe(false)
          expect(toGo(st.N, s.log, t)).toBeGreaterThanOrEqual(toGo(st.N, [...p.log, { set: p.sel, yes: s.say !== 'Yes!' }], t))
        } else if (s.sel !== p.sel) {
          expect(tapped).toBe(true)
          const n = Number(hand!.slice(1))
          // One end, then every number up to the other end; or one more number.
          expect(s.sel).toEqual(t.runs && p.sel.length ? upTo(n).slice(p.sel[0] - 1) : [...p.sel, n])
        }
      }
      expect(replay(st).map(x => x.demo), st.caption).toContainEqual(stillShot(st).demo)
    }
  })

  it('show what the captions say', () => {
    const at = (st: typeof TWO_HOWTO[number], k: number, lies: number) => upTo(st.N).map(n => livesOf(n, replay(st).at(k)!.demo.log, lies))
    expect(at(TWO_HOWTO[0], 0, 2)).toEqual([1, 2, 2, 3])
    expect(at(TWO_HOWTO[0], -1, 2)).toEqual([0, 1, 2, 3])
    expect(TWO_HOWTO[0].q).toBe(need(0, 0, 4))
    const { N, q } = TWO_HOWTO[1], { used, room } = roomFor(0, 0, q, N)
    expect(used).toBeGreaterThan(room)
    expect(used / N).toBe(46)
    expect(roomFor(1, 0, q).used).toBe(10)
    // The second run covers 3 and 4, which are out.
    expect(at(RUNS_HOWTO[1], 0, 1).slice(2, 4)).toEqual([0, 0])
    expect(GAME_RUNS[2].set).toEqual(expect.arrayContaining([3, 4]))
  })
})
