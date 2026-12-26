import { describe, expect, it } from 'vitest'
import {
  arrowsMatter, free, generate, habitWorks, levelKey, LEVELS, lookAt, MAX_HOLES, neighbours, nextStep, parSpan, riding, run, rungOf, RUNGS, solve, solved,
  spot, starsFor, STEPS, touches, WAY_WORD, xpForBoard, type Board, type Friend, type Hole,
} from './gears'
import { pick, seeded, shuffle, type Rng } from './rng'

// Gears must be exact: which gears touch, which way each one turns, every jam
// found, gears dropping off when nothing links them, and par from the solver
// checked against trying every set of gears.

const make = (holes: Hole[], motor: number, friends: Friend[] = []): Board => ({ level: 'Learn', holes, nb: neighbours(holes), motor, friends, par: 0 })
/** The middle and its six neighbours, in order round the ring. */
const RING: Hole[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]

/** Every way to take out as few gears as possible, by trying every set of 0, then 1, then 2… gears. */
function brute(b: Board): number[][] | null {
  const can = free(b)
  for (let k = 0; k <= can.length; k++) {
    const hits: number[][] = []
    const go = (from: number, out: number[]) => {
      if (out.length === k) { if (solved(b, out)) hits.push(out); return }
      for (let i = from; i < can.length; i++) go(i + 1, [...out, can[i]])
    }
    go(0, [])
    if (hits.length) return hits.sort((x, y) => x.join().localeCompare(y.join()))
  }
  return null
}

/** A random clump of holes with a motor and friends, solvable or not. */
function scrap(rng: Rng, n: number, friends: number): Board {
  const holes: Hole[] = [[0, 0]]
  while (holes.length < n) {
    const a = pick(rng, holes), s = pick(rng, STEPS), h: Hole = [a[0] + s[0], a[1] + s[1]]
    if (!holes.some(x => x[0] === h[0] && x[1] === h[1])) holes.push(h)
  }
  const [motor, ...rest] = shuffle(rng, holes.map((_, i) => i))
  return make(holes, motor, rest.slice(0, friends).map(at => ({ at, way: pick(rng, [-1, 0, 1] as const) })))
}

describe('the honeycomb', () => {
  it('gives every hole six neighbours, each exactly one apart, and nothing else touches', () => {
    for (const s of STEPS) expect(touches([3, -2], [3 + s[0], -2 + s[1]])).toBe(true)
    let near = 0
    for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
      const p = spot([q, r]), d = Math.hypot(p.x, p.y)
      expect(touches([0, 0], [q, r])).toBe(Math.abs(d - 1) < 1e-9)
      if (q || r) expect(d).toBeGreaterThan(1 - 1e-9)
      if (touches([0, 0], [q, r])) near++
    }
    expect(near).toBe(6)
    expect(neighbours([[0, 0], ...RING])[0]).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('the machine', () => {
  it('turns touching gears opposite ways along a chain', () => {
    const m = run(make([[0, 0], [1, 0], [2, 0], [3, 0]], 0), [])
    expect(m).toMatchObject({ way: [1, -1, 1, -1], jam: false, bad: [], on: [true, true, true, true] })
    expect([WAY_WORD[1], WAY_WORD[-1]]).toEqual(['clockwise', 'anticlockwise'])
  })

  it('jams on three gears that all touch, and names every three', () => {
    expect(run(make([[0, 0], [1, 0], [0, 1]], 0), [])).toMatchObject({ jam: true, bad: [[0, 1, 2]] })
    // A full hexagon of seven: six threes round the middle.
    const m = run(make([[0, 0], ...RING], 0), [])
    expect(m.bad).toHaveLength(6)
    for (const t of m.bad) expect(t).toContain(0)
  })

  it('runs round a ring of six, and jams on a ring of nine that has no three in it', () => {
    expect(run(make(RING, 0), [])).toMatchObject({ jam: false, way: [1, -1, 1, -1, 1, -1] })
    // Nine gears round three empty holes that all touch.
    const inside: Hole[] = [[0, 0], [1, 0], [0, 1]]
    const round: Hole[] = []
    for (const a of inside) for (const s of STEPS) { const h: Hole = [a[0] + s[0], a[1] + s[1]]; if (![...inside, ...round].some(x => x[0] === h[0] && x[1] === h[1])) round.push(h) }
    expect(round).toHaveLength(9)
    const b = make(round, 0), m = run(b, [])
    expect(m.jam).toBe(true)
    expect(m.bad).toHaveLength(1)
    expect([...m.bad[0]].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    m.bad[0].forEach((i, k) => expect(b.nb[i]).toContain(m.bad[0][(k + 1) % 9]))
  })

  it('drops gears the motor no longer reaches, but never a friend', () => {
    const b = make([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 0, [{ at: 4, way: 0 }])
    const m = run(b, [1])
    expect(m.on).toEqual([true, false, false, false, true])
    expect(m.way).toEqual([1, 0, 0, 0, 0])
    expect(riding(m, b.friends[0])).toBe(false)
  })

  it('jams exactly when no way of turning works, tried every way', () => {
    const rng = seeded(21)
    for (let t = 0; t < 300; t++) {
      const b = scrap(rng, 3 + (t % 7), 0), n = b.holes.length
      let works = false
      for (let c = 0; c < 1 << n && !works; c++) works = b.nb.every((ns, i) => ns.every(j => ((c >> i) & 1) !== ((c >> j) & 1)))
      const m = run(b, [])
      expect(m.jam).toBe(!works)
      if (!m.jam) b.nb.forEach((ns, i) => ns.forEach(j => expect(m.way[i]).toBe(-m.way[j])))
      for (const t3 of m.bad) expect(t3.length % 2).toBe(1)
    }
  })

  it('gives a ride only the way a friend likes', () => {
    const b = (way: Friend['way']) => make([[0, 0], [1, 0]], 0, [{ at: 1, way }])
    expect([-1, 0, 1].map(w => solved(b(w as Friend['way']), []))).toEqual([true, true, false])
    // Not while it is jammed.
    expect(solved(make([[0, 0], [1, 0], [0, 1]], 0, [{ at: 1, way: 0 }]), [])).toBe(false)
  })
})

describe('the solver', () => {
  it('finds par and every best answer, against trying every set of gears', { timeout: 60_000 }, () => {
    const rng = seeded(5)
    let can = 0, cant = 0
    for (let t = 0; t < 500; t++) {
      const b = scrap(rng, 4 + (t % 8), 1 + (t % 3)), want = brute(b), got = solve(b)
      expect(got).toEqual(want)
      if (want) can++; else cant++
    }
    expect(can).toBeGreaterThan(150)
    expect(cant).toBeGreaterThan(30)
  })

  it('carries on from gears already out, and stops at the most allowed', () => {
    const b = make([[0, 0], [1, 0], [0, 1]], 0, [{ at: 1, way: 0 }])
    expect(solve(b)).toEqual([[2]])
    expect(solve(b, [2])).toEqual([[]])
    expect(solve(b, [], 0)).toBeNull()
    // Two friends in one three with the motor: nothing left to take out.
    expect(solve(make([[0, 0], [1, 0], [0, 1]], 0, [{ at: 1, way: 0 }, { at: 2, way: 0 }]))).toBeNull()
  })

  it('knows when always taking the gear in the most jams is enough, by playing it out', () => {
    const rng = seeded(8)
    for (let t = 0; t < 120; t++) {
      const b0 = scrap(rng, 6 + (t % 5), 1), plans = solve(b0)
      if (!plans || !plans[0].length) continue
      const b = { ...b0, par: plans[0].length }
      let hit = false
      for (let k = 0; k < 60 && !hit; k++) {
        const out: number[] = []
        for (let m = run(b, out); m.jam; m = run(b, out)) {
          const jams = free(b).map(i => ({ i, n: m.bad.filter(x => x.includes(i)).length })), top = Math.max(...jams.map(j => j.n))
          if (top <= 0) break
          out.push(pick(rng, jams.filter(j => j.n === top)).i)
        }
        hit = solved(b, out) && out.length === b.par
      }
      if (hit) expect(habitWorks(b)).toBe(true)
      if (!habitWorks(b)) expect(hit).toBe(false)
    }
  })
})

describe('hints', () => {
  it('lead to par from the start, and back to par after wrong turns', { timeout: 60_000 }, () => {
    const rng = seeded(14)
    for (const level of LEVELS) for (let t = 0; t < 6; t++) {
      const b = generate(level, rng, 1 + t)
      // Start from nothing, then from a few random gears out.
      for (const wrong of [0, 2]) {
        let out = shuffle(rng, free(b)).slice(0, wrong)
        for (let k = 0; k < 20; k++) {
          const s = nextStep(b, out)
          if (!s) break
          expect(out.includes(s.at)).toBe(s.put === 'back')
          out = s.put === 'back' ? out.filter(i => i !== s.at) : [...out, s.at]
        }
        expect(solved(b, out)).toBe(true)
        if (!wrong) expect(out).toHaveLength(b.par)
      }
    }
  })

  it('point at a real jam without giving the gear away', () => {
    const rng = seeded(4)
    for (let t = 0; t < 20; t++) {
      const b = generate('Hard', rng), m = run(b, []), at = lookAt(b, m)
      expect(m.bad).toContainEqual(at)
      expect(at!.filter(i => free(b).includes(i)).length).toBeGreaterThanOrEqual(2)
    }
    // Only one gear in the jam could go, so there is nothing to point at.
    const b = make([[0, 0], [1, 0], [0, 1]], 0, [{ at: 1, way: 0 }])
    expect(lookAt(b, run(b, []))).toBeNull()
  })
})

describe('boards', () => {
  it('every rung deals boards that can be done, in its par range, with arrows that matter', { timeout: 120_000 }, () => {
    for (const level of LEVELS) RUNGS[level].forEach((R, k) => {
      const rng = seeded(k * 10 + level.length)
      expect(R.gears).toBeLessThanOrEqual(MAX_HOLES)
      for (let t = 0; t < 8; t++) {
        const b = generate(level, rng, k + 1)
        expect(b.level).toBe(level)
        expect(b.holes).toHaveLength(R.gears)
        expect(new Set(b.holes.map(String)).size).toBe(R.gears)
        expect(b.nb).toEqual(neighbours(b.holes))
        expect(new Set([b.motor, ...b.friends.map(f => f.at)]).size).toBe(R.friends + 1)
        expect(b.friends.filter(f => f.way)).toHaveLength(R.arrows)
        expect(run(b, []).jam).toBe(true)
        expect(b.par).toBeGreaterThanOrEqual(R.par[0])
        expect(b.par).toBeLessThanOrEqual(R.par[1])
        const plans = solve(b)!
        expect(plans[0]).toHaveLength(b.par)
        for (const p of plans) expect(solved(b, p)).toBe(true)
        expect(arrowsMatter(b)).toBe(R.arrows > 0)
        if (R.tricky) expect(habitWorks(b)).toBe(false)
      }
    })
  })

  it('climbs within a level and stays on its last rung', () => {
    expect(rungOf('Learn', 1).gears).toBe(3)
    expect(rungOf('Learn', 0)).toBe(RUNGS.Learn[0])
    expect(rungOf('Easy', 99)).toBe(RUNGS.Easy.at(-1))
    for (const level of LEVELS) expect(parSpan(level)[0]).toBeLessThanOrEqual(parSpan(level)[1])
    expect(parSpan('Learn')).toEqual([1, 2])
    // The first boards of each level get bigger from level to level.
    const first = LEVELS.map(l => RUNGS[l][0].gears)
    expect([...first].sort((a, b) => a - b)).toEqual(first)
  })

  it('is the same for the same seed, and never repeats the board just played', () => {
    expect(generate('Easy', seeded(9))).toEqual(generate('Easy', seeded(9)))
    const first = generate('Learn', seeded(2))
    expect(generate('Learn', seeded(2), 1, first)).not.toEqual(first)
  })

  it('scores with the shared kit and tags by level', () => {
    expect(starsFor(2, 2, false)).toBe(3)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Hard', 1)).toBe(100)
    expect(xpForBoard('Expert', 2)).toBe(150)
    expect(levelKey('Easy')).toBe('gears:Easy')
  })
})
