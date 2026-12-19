import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { CAUGHT_LINE, count, full, jars, LINES, solver } from './picheats'
import { PICHEATS_HOWTO, TABLE } from './picheatsHowto'

// The demos must never show Pi doing something the real game wouldn't: every
// number Pi says is recounted here letter by letter, and every jar it keeps is
// checked against the game's own rule (the jar worth the most guesses to you).

const W = [...TABLE], LEN = W[0].length
const same = (a: string, b: string) => [...a].filter((c, i) => c === b.charAt(i)).length
const said = new Set<string>(Object.values(LINES).flat())

describe("Pi cheats' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(PICHEATS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(PICHEATS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of PICHEATS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every tap lands on a word of the table', () => {
    for (const st of PICHEATS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) if (shots[k].taps > shots[k - 1].taps) expect(shots[k].hand, st.caption).toMatch(/^w[0-5]$/)
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('every number Pi says is the real count of letters in place', () => {
    for (const st of PICHEATS_HOWTO) for (const { demo } of replay(st)) {
      if (demo.pair && demo.f !== null) expect(demo.f, st.caption).toBe(same(W[demo.pair[0]], W[demo.pair[1]]))
      if (demo.f !== null && demo.f < LEN && !demo.say.includes('…')) expect(said.has(demo.say.replace(' (I may have swapped.)', ''))).toBe(true)
    }
  })

  it('shows CAKE against LANE as 2, as the sub line says', () => {
    const end = replay(PICHEATS_HOWTO[1]).at(-1)!.demo
    expect(end.pair!.map(i => W[i])).toEqual(['cake', 'lane'])
    expect(end.f).toBe(2)
    expect(PICHEATS_HOWTO[1].sub).toContain('**2**')
  })

  it('sorts the table into the real jars and keeps the jar the game\'s Pi keeps', () => {
    const st = PICHEATS_HOWTO[2], s = solver(W), shots = replay(st)
    const g = Number(shots.find(x => x.demo.jars)!.hand!.slice(1))
    const real = jars(W, full(W.length), g)
    const shown = shots.find(x => x.demo.jars)!.demo.jars!
    expect(shown).toEqual(real)
    const keptF = shots.find(x => x.demo.kept !== null)!.demo.kept!
    const worth = (f: number, m: number) => (f === LEN ? 0 : s.cost(m))
    const kept = real.find(j => j.f === keptF)!
    expect(worth(kept.f, kept.mask)).toBe(Math.max(...real.map(j => worth(j.f, j.mask))))
    // Afterwards only the kept jar's words are in play, and Pi never names the guess.
    expect(shots.at(-1)!.demo.mask).toBe(kept.mask)
    expect(keptF).toBeLessThan(LEN)
  })

  it('catches Pi only when one word is left and you guess it', () => {
    const st = PICHEATS_HOWTO[3], end = replay(st).at(-1)!.demo
    expect(count(st.start.mask)).toBe(1)
    expect(st.start.mask).toBe(1 << end.pair![0])
    expect(end.f).toBe(LEN)
    expect(end.say).toBe(CAUGHT_LINE)
    for (const s of PICHEATS_HOWTO.slice(0, 3)) for (const { demo } of replay(s)) expect(demo.f === LEN).toBe(false)
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of PICHEATS_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => x.demo.lift === s.lift && x.demo.f === s.f && x.demo.kept === s.kept && x.demo.say === s.say && JSON.stringify(x.demo.pair) === JSON.stringify(s.pair)), st.caption).toBe(true)
    }
  })
})
