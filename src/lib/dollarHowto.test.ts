import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { adjacency, BANDS, candidates, LADDER, solve, solved, starsFor, tap, total } from './dollar'
import { DOLLAR_HOWTO, type DollarStep } from './dollarHowto'

// The demos must never show a move the real game wouldn't allow: every change
// of money is replayed against the Dollar Game's own tap, and the goal and
// "Can't be done" steps are checked with its exact solver.

const adjOf = (st: DollarStep) => adjacency(st.start.money.length, st.edges)
const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join()

describe("The Dollar Game's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(DOLLAR_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(DOLLAR_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of DOLLAR_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses villages smaller than any real board, drawn only with lines the game can draw', () => {
    const smallest = Math.min(...LADDER.map(r => r.n))
    for (const st of DOLLAR_HOWTO) {
      const n = st.start.money.length
      expect(n, st.caption).toBeLessThan(smallest)
      const lines = candidates(n).map(e => e.join())
      for (const e of st.edges) expect(lines, st.caption).toContain([...e].sort((a, b) => a - b).join())
      expect(new Set(st.edges.map(e => e.join())).size).toBe(st.edges.length)
    }
  })

  it('every change of money is one legal tap, on the villager who gives', () => {
    for (const st of DOLLAR_HOWTO) {
      const adj = adjOf(st), n = st.start.money.length, shots = replay(st)
      let taps = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        expect(b.taps - a.taps, st.caption).toBeLessThanOrEqual(1)
        if (same(a.demo.money, b.demo.money)) {
          // Nothing moved: no villager was tapped, and the tap count stands.
          expect(b.demo.taps).toBe(a.demo.taps)
          if (b.demo.give !== null) expect(b.demo.give).toBe(a.demo.give)
          continue
        }
        // The money changed: it was a tap on a villager, and exactly one villager's tap explains it.
        expect(b.taps, st.caption).toBe(a.taps + 1)
        expect(a.demo.give, 'the last coins have landed').toBeNull()
        const who = Array.from({ length: n }, (_, v) => v).filter(v => same(tap(a.demo.money, adj, v), b.demo.money))
        expect(who, `${st.caption}: ${a.demo.money} -> ${b.demo.money}`).toHaveLength(1)
        expect(b.hand).toBe(`v${who[0]}`)
        expect(b.demo.give).toBe(who[0])
        expect(b.demo.taps).toBe(++taps)
        expect(a.demo.end, 'no taps once the board is over').toBeNull()
      }
    }
  })

  it('the money adds up to the same total all the way through', () => {
    for (const st of DOLLAR_HOWTO) for (const x of replay(st)) expect(total(x.demo.money), st.caption).toBe(total(st.start.money))
  })

  it('every loop starts fresh and ends with the hand gone and no coins in the air', () => {
    for (const st of DOLLAR_HOWTO) {
      expect([st.start.give, st.start.taps, st.start.end], st.caption).toEqual([null, 0, null])
      const end = replay(st).at(-1)!
      expect(end.hand, st.caption).toBeNull()
      expect(end.demo.give).toBeNull()
    }
  })

  it('the first step shows a villager with three lines giving $3 into debt, and one with one line giving $1', () => {
    const [first] = DOLLAR_HOWTO, adj = adjOf(first), shots = replay(first)
    expect(first.goal).toBe(false)
    const gives = shots.flatMap((x, k) => (k > 0 && x.demo.give !== null && shots[k - 1].demo.give === null ? [{ v: x.demo.give, before: shots[k - 1].demo.money, after: x.demo.money }] : []))
    expect(gives.map(g => adj[g.v].length)).toEqual([3, 1])
    expect(gives[0].before[gives[0].v]).toBeGreaterThanOrEqual(0)
    expect(gives[0].after[gives[0].v]).toBeLessThan(0)
    for (const x of shots) expect(x.demo.end).toBeNull()
  })

  it('the goal step is a real puzzle, solved in exactly par, and the win shows only once nobody is in debt', () => {
    const goal = DOLLAR_HOWTO[1], adj = adjOf(goal)
    expect(goal.goal).toBe(true)
    expect(solved(goal.start.money)).toBe(false)
    const par = solve(goal.start.money, adj)!.par
    expect(par).toBeGreaterThan(1)
    const shots = replay(goal), end = shots.at(-1)!
    expect(end.demo.taps).toBe(par)
    expect(solved(end.demo.money)).toBe(true)
    expect(end.demo.end).toBe('won')
    // "Match it for 3 stars."
    expect(starsFor(par, par, false)).toBe(3)
    expect(starsFor(par + 1, par, false)).toBeLessThan(3)
  })

  it('the win and the party come on exactly when nobody is in debt and the coins have landed', () => {
    for (const st of DOLLAR_HOWTO) {
      for (const x of replay(st)) {
        const won = st.goal && solved(x.demo.money) && x.demo.give === null
        expect(x.demo.end === 'won', `${st.caption}: ${x.demo.money}`).toBe(won)
        expect(x.demo.pi === 'party').toBe(won)
      }
    }
  })

  it("the Can't-be-done step is truly impossible, for the reason the reveal adds up: a total below $0", () => {
    const cant = DOLLAR_HOWTO[2], adj = adjOf(cant)
    expect(cant.cant).toBe(true)
    expect(DOLLAR_HOWTO.filter(st => st.cant)).toEqual([cant])
    expect(total(cant.start.money)).toBeLessThan(0)
    expect(solve(cant.start.money, adj)).toBeNull()
    // It looks like a real impossible board: some in debt, some with money.
    expect(cant.start.money.filter(x => x < 0).length).toBeGreaterThanOrEqual(2)
    expect(cant.start.money.filter(x => x > 0).length).toBeGreaterThanOrEqual(1)
    const shots = replay(cant), end = shots.at(-1)!
    expect(end.demo.end).toBe('cant')
    // The claim is a tap on the button, made while the board is still in play.
    const k = shots.findIndex(x => x.demo.end === 'cant')
    expect(shots[k].hand).toBe('cant')
    expect(shots[k].taps).toBe(shots[k - 1].taps + 1)
    expect(solved(shots[k].demo.money)).toBe(false)
  })

  it('the claims in the captions are exact: impossible boards start on Medium, and a wrong guess caps the stars at 2', () => {
    for (let r = BANDS.Easy[0]; r <= BANDS.Easy[1]; r++) expect(LADDER[r].impossible).toBe(0)
    expect(LADDER[BANDS.Medium[0]].impossible).toBeGreaterThan(0)
    expect(starsFor(0, null, true)).toBe(2)
    expect(starsFor(3, 3, true)).toBe(2)
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of DOLLAR_HOWTO) {
      const s = stillShot(st).demo
      expect(s.give, st.caption).toBeNull()
      const hit = replay(st).some(x => same(x.demo.money, s.money) && x.demo.taps === s.taps && x.demo.end === s.end && x.demo.give === null)
      expect(hit, st.caption).toBe(true)
    }
    expect(stillShot(DOLLAR_HOWTO[1]).demo.end).toBe('won')
    expect(stillShot(DOLLAR_HOWTO[2]).demo.end).toBe('cant')
  })
})
