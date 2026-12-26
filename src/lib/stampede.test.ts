import { describe, expect, it } from 'vitest'
import { apply } from './gateRunner'
import { seeded } from './rng'
import {
  begin, bestFrom, bestKey, canStep, FALLBACK, fight, FRIEND, habit, headline, lanesFrom, likes, PACES, power, SEATS, secondsPerRow, signOf, slip,
  specOf, START, step, stretch, wants, WORLDS, worldOf, xpFor, type Monster, type Row, type Spot, type Stretch, type Taste,
} from './stampede'

const st = (rows: Row[], boss = 1): Stretch => { const s = { no: 1, rows, boss, best: 0 }; return { ...s, best: bestFrom(s, begin()).best } }
const EVEN: Monster = { taste: 'even' }

/** Every route down a stretch, by hand: no shared code with bestFrom but the rules of one row, written out again here. */
function everyRoute(s: Stretch): { path: number[]; worth: number }[] {
  const out: { path: number[]; worth: number }[] = []
  const go = (r: number, lane: number, n: number, friends: number, path: number[]) => {
    if (n <= 0) { out.push({ path, worth: 0 }); return }
    if (r === s.rows.length) { out.push({ path, worth: n + 10 * friends }); return }
    for (const j of [lane - 1, lane, lane + 1]) {
      if (j < 0 || j > 2) continue
      const { gates, monster: m } = s.rows[r]
      let x = apply(n, gates[j]), f = friends
      if (m && x > 0) {
        const ok = { even: x % 2 === 0, fives: x % 5 === 0, threes: x % 3 === 0, small: x <= (m.max ?? 0) }[m.taste]
        if (ok) f++; else x = (x - (x % 2)) / 2
      }
      go(r + 1, j, x, f, [...path, j])
    }
  }
  go(0, 1, 10, 0, [])
  return out
}
const roads = Array.from({ length: 12 }, (_, i) => { const rng = seeded(i + 1); return Array.from({ length: 14 }, (_, k) => stretch(k + 1, rng)) })
const all = roads.flat()

describe('Stampede: one row', () => {
  it('knows what each monster likes, and says so on its sign', () => {
    const small: Monster = { taste: 'small', max: 25 }
    expect([4, 7, 0].map(n => likes(EVEN, n))).toEqual([true, false, true])
    expect([15, 12].map(n => likes({ taste: 'fives' }, n))).toEqual([true, false])
    expect([12, 20].map(n => likes({ taste: 'threes' }, n))).toEqual([true, false])
    expect([25, 26].map(n => likes(small, n))).toEqual([true, false])
    expect(([EVEN, { taste: 'fives' }, { taste: 'threes' }, small] as Monster[]).map(signOf)).toEqual(['EVEN', '5s', '3s', 'max 25'])
    expect(([EVEN, { taste: 'fives' }, { taste: 'threes' }, small] as Monster[]).map(wants)).toEqual(['an even crowd', 'a crowd in fives', 'a crowd in threes', '25 or fewer'])
  })

  it('a happy monster joins, a cross one eats half (rounding against the crowd), and gates with no monster just count', () => {
    const s = st([{ gates: [['x', 2], ['+', 5], ['-', 10]], monster: EVEN }])
    expect(step(s, begin(), 0)).toEqual({ spot: { r: 1, lane: 0, n: 20, friends: 1 }, gate: 20, happy: true })
    expect(step(s, begin(), 1)).toEqual({ spot: { r: 1, lane: 1, n: 7, friends: 0 }, gate: 15, happy: false })
    // Nobody left: there is no one for the monster to judge.
    expect(step(s, begin(), 2)).toEqual({ spot: { r: 1, lane: 2, n: 0, friends: 0 }, gate: 0, happy: null })
    expect(step(st([{ gates: [['x', 2], ['+', 5], ['+', 1]] }]), begin(), 1).happy).toBeNull()
  })

  it('moves one lane at a time, and counts friends at the boss only while someone is left', () => {
    expect(lanesFrom(0)).toEqual([0, 1])
    expect(lanesFrom(1)).toEqual([0, 1, 2])
    expect(lanesFrom(2)).toEqual([1, 2])
    expect(canStep(0, 2)).toBe(false)
    expect(canStep(0, -1)).toBe(false)
    expect(power({ r: 0, lane: 0, n: 12, friends: 2 })).toBe(12 + 2 * FRIEND)
    expect(power({ r: 0, lane: 0, n: 0, friends: 2 })).toBe(0)
  })
})

describe('Stampede: the best crowd', () => {
  it('matches a brute force over every route', () => {
    for (const s of all) expect(bestFrom(s, begin()).best).toBe(Math.max(...everyRoute(s).map(x => x.worth)))
  })

  it('gives a route that really gets there', () => {
    for (const s of all) {
      const { best, path } = bestFrom(s, begin())
      let spot: Spot = begin()
      for (const j of path) { expect(canStep(spot.lane, j)).toBe(true); spot = step(s, spot, j).spot }
      expect(power(spot)).toBe(best)
    }
  })

  it('is nothing once nobody is left', () => {
    expect(bestFrom(st([{ gates: [['+', 1], ['+', 2], ['+', 3]] }]), { r: 0, lane: 1, n: 0, friends: 1 })).toEqual({ best: 0, path: [] })
  })
})

describe('Stampede: the road', () => {
  it('every boss can be beaten by the ten who set off, with a number no bigger than the best crowd', () => {
    for (const s of all) {
      expect(s.boss).toBeGreaterThan(0)
      expect(s.boss).toBeLessThanOrEqual(s.best)
      expect(everyRoute(s).some(x => x.worth >= s.boss)).toBe(true)
    }
  })

  it('deals what each stretch promises: rows, gates, monsters, and a best crowd in range', () => {
    for (const s of all) {
      const spec = specOf(s.no)
      expect(s.rows).toHaveLength(spec.rows)
      expect(s.rows.filter(r => r.monster)).toHaveLength(spec.monsters)
      expect(s.best).toBeGreaterThanOrEqual(spec.best[0])
      expect(s.best).toBeLessThanOrEqual(spec.best[1])
      for (const r of s.rows) {
        expect(new Set(r.gates.map(String)).size).toBe(3)
        expect(r.gates.filter(g => g[0] === '-' || g[0] === '/').length).toBeLessThanOrEqual(1)
        for (const g of r.gates) expect(spec.ops as readonly string[]).toContain(g[0])
        if (r.monster) expect(spec.tastes).toContain(r.monster.taste)
        expect(r.monster?.max !== undefined).toBe(r.monster?.taste === 'small')
      }
    }
  })

  it('from the second boss "always the bigger gate" falls short, and from the eighth so does looking one row further', () => {
    for (const s of all) {
      if (s.no >= 2) expect(habit(s, 1)).toBeLessThan(s.boss)
      if (s.no >= 8) expect(habit(s, 2)).toBeLessThan(s.boss)
    }
  })

  it('looking all the way ahead always beats the boss', () => {
    for (const s of all) expect(habit(s, s.rows.length)).toBe(s.best)
  })

  it('every monster can be pleased and can be upset, and the best route has a friend along', () => {
    for (const s of all.filter(x => x.rows.some(r => r.monster))) {
      const seen = s.rows.map(() => new Set<boolean>())
      for (const { path } of everyRoute(s)) { let spot = begin(); path.forEach((j, r) => { const t = step(s, spot, j); if (t.happy !== null) seen[r].add(t.happy); spot = t.spot }) }
      s.rows.forEach((r, i) => expect(seen[i].size).toBe(r.monster ? 2 : 0))
      let spot = begin()
      for (const j of bestFrom(s, begin()).path) spot = step(s, spot, j).spot
      expect(spot.friends).toBeGreaterThan(0)
    }
  })

  it('brings in one new thing at a time and never gets easier', () => {
    expect(specOf(1).monsters).toBe(0)
    const met = new Set<Taste>()
    for (let no = 2; no <= 7; no++) { const fresh = specOf(no).tastes.filter(t => !met.has(t)); expect(fresh.length).toBeLessThanOrEqual(1); fresh.forEach(t => met.add(t)) }
    expect(met.size).toBe(4)
    for (let no = 1; no < 30; no++) {
      const a = specOf(no), b = specOf(no + 1)
      expect(b.rows).toBeGreaterThanOrEqual(a.rows)
      expect(b.share).toBeGreaterThanOrEqual(a.share)
      expect(b.beats).toBeGreaterThanOrEqual(a.beats)
      expect(secondsPerRow(no + 1)).toBeLessThanOrEqual(secondsPerRow(no))
    }
    expect(specOf(99).share).toBeLessThan(1)
    expect(secondsPerRow(99)).toBe(2.3)
  })

  it('is the same road for the same seed', () => {
    const rng = seeded(5), again = seeded(5)
    for (let no = 1; no < 6; no++) expect(stretch(no, rng)).toEqual(stretch(no, again))
  })

  it('falls back to a hand-checked stretch when the dice never give a good one', () => {
    const s = stretch(8, () => 0)
    expect(s.rows).toBe(FALLBACK)
    expect(s.boss).toBeLessThanOrEqual(s.best)
    expect(s.best).toBe(Math.max(...everyRoute(s).map(x => x.worth)))
    expect(habit(s, 1)).toBeLessThan(s.best)
  })

  it('moves to a new world every three bosses', () => {
    expect([1, 3, 4, 7, 10, 13].map(worldOf)).toEqual([WORLDS[0], WORLDS[0], WORLDS[1], WORLDS[2], WORLDS[3], WORLDS[0]])
  })
})

describe('Stampede: the boss and the bus', () => {
  it('spare Pis ride on, up to the seats there are', () => {
    expect(fight(50, 62, 5)).toEqual({ won: true, spare: 12, helped: 0, bus: 17, short: 0 })
    expect(fight(50, 50, 5)).toMatchObject({ won: true, spare: 0, bus: 5 })
    expect(fight(50, 500, 30).bus).toBe(SEATS)
  })

  it('the bus makes up exactly what is missing, or the run ends that many short', () => {
    expect(fight(50, 42, 20)).toEqual({ won: true, spare: 0, helped: 8, bus: 12, short: 0 })
    expect(fight(50, 42, 8)).toMatchObject({ won: true, bus: 0 })
    expect(fight(50, 42, 7)).toEqual({ won: false, spare: 0, helped: 7, bus: 0, short: 1 })
  })
})

describe('Stampede: afterwards', () => {
  it('names the first choice that let the best crowd slip, and a better one from the same spot', () => {
    for (const s of all) for (const { path, worth } of everyRoute(s).slice(0, 60)) {
      const x = slip(s, path)
      if (worth === s.best) { expect(x).toBeNull(); continue }
      expect(x).not.toBeNull()
      expect(x!.took).toBe(path[x!.row])
      expect(x!.kept).toBeLessThan(x!.could)
      expect(x!.could).toBe(s.best)
      expect(x!.better).not.toBe(x!.took)
    }
  })

  it('pays for bosses and perfect stretches, and keeps a best for each pace', () => {
    expect(xpFor(0, 0)).toBe(0)
    expect(xpFor(6, 2)).toBe(70)
    expect(new Set(PACES.map(bestKey)).size).toBe(PACES.length)
  })

  it('leads with a near miss, and otherwise with how far it got', () => {
    expect(headline(4, 7)).toBe('7 short!')
    expect(headline(4, 11)).toBe('4 bosses')
    expect(headline(1, 0)).toBe('1 boss')
    expect(START).toBe(10)
  })
})
