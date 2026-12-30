import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  begun, busiest, busyAt, canSend, chainOf, clock, cooking, finished, FOOD, generate, LEVELS, levelKey, load, luck, nextOf, RULES, send, sendable, served, solve, START, starsFor, STATIONS, stepsOf, wait, workOf, xpForBoard,
  type Board, type Job, type Kitchen, type State,
} from './kitchen'

// Par again, a different way: every order each station could take its dishes
// in, cooked by a small loop of its own. No clock, no choices, no search.
const perms = (a: number[]): number[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])))
function brute(b: Kitchen): number {
  const lines = [0, 1, 2].map(m => perms(b.dishes.flatMap((f, d) => ((FOOD[f].steps as readonly number[]).includes(m) ? [d] : []))))
  let best = Infinity
  for (const x of lines[0]) for (const y of lines[1]) for (const z of lines[2]) {
    const line = [x, y, z], at = [0, 0, 0], station = [0, 0, 0], step = b.dishes.map(() => 0), dish = b.dishes.map(() => 0)
    for (let moved = true; moved;) {
      moved = false
      for (let m = 0; m < 3; m++) {
        const d = line[m][at[m]]
        if (d === undefined || FOOD[b.dishes[d]].steps[step[d]] !== m) continue
        station[m] = dish[d] = Math.max(station[m], dish[d]) + b.mins[d][step[d]]; step[d]++; at[m]++; moved = true
      }
    }
    if (at.every((k, m) => k === line[m].length)) best = Math.min(best, ...[Math.max(...dish)])
  }
  return best
}
/** A finished log breaks no rule: steps in order, whole, and never two at once on a station or for a dish. */
function legal(b: Kitchen, log: readonly Job[]) {
  b.dishes.forEach((f, d) => {
    const mine = log.filter(j => j.d === d)
    expect(mine.map(j => j.m)).toEqual(FOOD[f].steps); expect(mine.map(j => j.to - j.from)).toEqual(b.mins[d])
    mine.slice(1).forEach((j, i) => expect(j.from).toBeGreaterThanOrEqual(mine[i].to))
  })
  for (const m of STATIONS) { const at = log.filter(j => j.m === m).sort((x, y) => x.from - y.from); at.slice(1).forEach((j, i) => expect(j.from).toBeGreaterThanOrEqual(at[i].to)) }
}
/** Plays the solver's advice to the end. */
function follow(b: Kitchen, s: State = START): State {
  for (let i = 0; !served(b, s); i++) { if (i > 60) throw new Error('never ends'); const { first } = solve(b, s); s = (first === 'wait' ? wait(b, s) : send(b, s, first!))! }
  return s
}
const deals = (n: number, each: (b: Board, seed: number) => void, can?: boolean) => { for (let i = 0; i < n; i++) each(generate(LEVELS[i % 4], seeded(i + 1), can), i) }
const demo: Kitchen = { dishes: ['pie', 'carrot', 'bread'], mins: [[6, 2, 4], [1, 2], [4, 4]], time: 14 }

describe('Kitchen: the rules', () => {
  it('sends a dish to its next station, one at a time, and says no otherwise', () => {
    expect(sendable(demo, START)).toEqual([0, 1, 2])
    const a = send(demo, START, 0)!
    expect(a.log).toEqual([{ d: 0, m: 0, from: 0, to: 6 }]); expect(a.t).toBe(0)
    expect(busyAt(a.log, 0, 0)?.d).toBe(0); expect(busyAt(a.log, 0, 6)).toBeUndefined(); expect(cooking(a.log, 0, 5)?.m).toBe(0)
    expect(canSend(demo, a, 0)).toBe(false); expect(send(demo, a, 1)).toBeNull(); expect(sendable(demo, a)).toEqual([2])
  })
  it('stands still while there is a choice, and runs by itself when there is none', () => {
    const b = send(demo, send(demo, START, 0)!, 2)!
    // The bread is out at 4, but the knife is taken until 6: that is the first choice there is.
    expect(b.t).toBe(6); expect(finished(b.log, 2, 6)).toBe(1); expect(sendable(demo, b)).toEqual([0, 1, 2])
  })
  it('waits for the next finish, and not at all when nothing is cooking', () => {
    expect(wait(demo, START)).toBeNull()
    expect(wait(demo, send(demo, START, 1)!)!.t).toBe(1)
  })
  it('random dinners always finish and never break a rule', () => {
    deals(80, (b, i) => {
      const rnd = seeded(i * 7 + 3)
      let s = START
      for (let k = 0; !served(b, s); k++) {
        expect(k).toBeLessThan(80)
        const can = sendable(b, s), d = Math.floor(rnd() * b.dishes.length), was = s
        if (rnd() < 0.3) s = wait(b, s) ?? s
        else { const n = send(b, s, d); expect(n !== null).toBe(can.includes(d)); s = n ?? s }
        expect(s.t).toBeGreaterThanOrEqual(was.t)
        expect(served(b, s) || sendable(b, s).length > 0).toBe(true)
      }
      legal(b, s.log); expect(s.t).toBe(Math.max(...s.log.map(j => j.to))); expect(wait(b, s)).toBeNull(); expect(sendable(b, s)).toEqual([])
      b.dishes.forEach((_, d) => { expect(begun(s.log, d)).toBe(stepsOf(b, d).length); expect(nextOf(b, s.log, d)).toBeUndefined() })
    })
  })
  it('tells the time', () => { expect(clock(demo, 0)).toBe('6:46'); expect(clock(demo, 14)).toBe('7:00'); expect(clock(demo, 23.9)).toBe('7:09') })
  it('counts the work of a station', () => {
    expect(workOf(demo, 0)).toEqual([{ d: 0, mins: 6 }, { d: 1, mins: 1 }, { d: 2, mins: 4 }]); expect(STATIONS.map(m => load(demo, m))).toEqual([11, 4, 8]); expect(busiest(demo)).toBe(0)
  })
})

describe('Kitchen: par', () => {
  it('matches trying every order on every station', () => {
    const rnd = seeded(5), kinds = Object.keys(FOOD) as (keyof typeof FOOD)[]
    for (let i = 0; i < 60; i++) {
      const dishes = [...kinds].sort(() => rnd() - 0.5).slice(0, 2 + (i % 3)), b: Kitchen = { dishes, mins: dishes.map(f => FOOD[f].steps.map(() => 1 + Math.floor(rnd() * 9))), time: 30 }, best = solve(b)
      expect(best.end, JSON.stringify(b)).toBe(brute(b)); legal(b, best.log); expect(Math.max(...best.log.map(j => j.to))).toBe(best.end)
    }
  }, 30_000)
  it('following its advice serves dinner exactly at par', () => {
    deals(40, b => { const s = follow(b); legal(b, s.log); expect(s.t).toBe(solve(b).end) })
  })
  it('from the middle of a dinner, it still finds the best that is left', () => {
    deals(24, (b, i) => {
      const rnd = seeded(i + 50)
      let s = START
      for (let k = 0; k < 3; k++) { const can = sendable(b, s); s = send(b, s, can[Math.floor(rnd() * can.length)])! }
      const { end, log } = solve(b, s)
      expect(log.slice(0, s.log.length)).toEqual(s.log); expect(end).toBeGreaterThanOrEqual(solve(b).end); expect(follow(b, s).t).toBe(end)
    })
  })
  it('has nothing to say once dinner is served', () => { const s = follow(demo); expect(solve(demo, s)).toMatchObject({ end: 12, first: null }) })
})

describe('Kitchen: dealing', () => {
  it('keeps to its level, and the same seed deals the same kitchen', () => {
    deals(80, (b, i) => {
      const R = RULES[b.level], work = STATIONS.map(m => load(b, m))
      expect(R.dishes).toContain(b.dishes.length); expect(new Set(b.dishes).size).toBe(b.dishes.length); b.dishes.forEach(f => expect(R.foods).toContain(f))
      b.mins.forEach((x, d) => { expect(x).toHaveLength(stepsOf(b, d).length); x.forEach(v => { expect(v).toBeGreaterThanOrEqual(R.mins[0]); expect(v).toBeLessThanOrEqual(R.mins[1]) }) })
      if (b.level !== 'Learn') expect(Math.min(...work)).toBeGreaterThan(0)
      if (b.par !== null) { expect(b.par).toBe(solve(b).end); expect(R.slack).toContain(b.time - b.par) }
      expect(generate(b.level, seeded(i + 1))).toEqual(b)
    })
  })
  it('a kitchen that can\'t be done always has one station to count, and only one', () => {
    for (const level of ['Medium', 'Hard'] as const) for (let i = 0; i < 20; i++) {
      const b = generate(level, seeded(i + 1), false), late = STATIONS.filter(m => load(b, m) > b.time)
      expect(b.par).toBeNull(); expect(late).toEqual([busiest(b)]); expect(solve(b).end).toBeGreaterThan(b.time)
    }
  })
  it('a kitchen that can be done never looks impossible, and is nearly as tight', () => {
    for (const level of ['Medium', 'Hard'] as const) for (let i = 0; i < 20; i++) { const b = generate(level, seeded(i + 1), true), top = load(b, busiest(b)); expect(top).toBeLessThanOrEqual(b.time); expect(top).toBeGreaterThanOrEqual(b.time - 4) }
  })
  it("Learn and Easy can always be done, and some of the others can't", () => {
    const share = (l: Board['level']) => Array.from({ length: 60 }, (_, i) => generate(l, seeded(i + 1))).filter(b => b.par === null).length
    expect(share('Learn')).toBe(0); expect(share('Easy')).toBe(0); expect(share('Medium')).toBeGreaterThan(2); expect(share('Medium')).toBeLessThan(22)
  })
  it('on Hard, a player who never waits can never make par', () => {
    for (let i = 0; i < 20; i++) { const b = generate('Hard', seeded(i + 1), true); expect(solve(b, START, false).end).toBeGreaterThan(b.par!); expect(luck(b, b.par!, seeded(i))).toBe(0) }
  })
})

describe('Kitchen: why, stars and XP', () => {
  it('the chain is unbroken, and ends when dinner is ready', () => {
    deals(60, b => {
      const { log, end } = solve(b), chain = chainOf(log)
      expect(chain.at(-1)!.to).toBe(end)
      chain.slice(1).forEach((j, i) => { expect(j.from).toBe(chain[i].to); expect(j.m === chain[i].m || j.d === chain[i].d).toBe(true) })
      // A best plan has no pause to hide behind.
      expect(chain[0].from).toBe(0)
    })
  })
  it('starts after a pause when a station was left waiting for nothing', () => {
    let s = send(demo, START, 1)!
    s = wait(demo, s)!; s = send(demo, s, 0)!; s = wait(demo, s)!; s = send(demo, s, 2)!
    while (!served(demo, s)) s = send(demo, s, sendable(demo, s)[0])!
    expect(chainOf(s.log)[0].from).toBe(7)
  })
  it('gives 3 stars at par, 2 by 7:00 and 1 when late, and help caps it', () => {
    const b: Board = { ...demo, level: 'Easy', par: 12 }
    expect([12, 13, 14, 15].map(t => starsFor(b, t, false))).toEqual([3, 2, 2, 1]); expect([12, 14, 15].map(t => starsFor(b, t, true))).toEqual([2, 2, 1])
    const no: Board = { ...b, par: null }
    expect(starsFor(no, null, false)).toBe(3); expect(starsFor(no, null, true)).toBe(2); expect(starsFor(no, 15, false)).toBe(1)
  })
  it('pays more for harder kitchens and for full marks', () => {
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 70, 90, 125]); expect(xpForBoard('Easy', 2)).toBe(50); expect(levelKey('Hard')).toBe('kitchen:Hard')
  })
})
