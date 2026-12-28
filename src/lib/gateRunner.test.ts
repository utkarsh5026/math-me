import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  apply, begin, bestFrom, runRow, boardProblem, canMove, choiceLabel, choices, FALLBACK, finished, generate, greedy, label, LEVELS, levelTag,
  nextLevel, niceWall, orderMatters, par, run, runMiss, sameChoice, solve, SPECS, split, starsFor, SUGGEST_AFTER, tap, taps, wallFor, worst, xpFor,
  type Board, type Choice, type Gate, type Level, type State,
} from './gateRunner'

// ---------- An independent model ----------
// Gates are read back from the text shown on the track and worked out by hand,
// lanes are checked with their own rule, and every route is listed by brute
// force, so nothing here trusts apply, canMove, run or solve.

function byLabel(x: number, text: string): number {
  if (text === 'n²') return x * x
  const v = Number(text.slice(1))
  switch (text[0]) {
    case '+': return x + v
    case '−': return x >= v ? x - v : 0
    case '×': return x * v
    case '÷': return (x - (x % v)) / v // whole groups only: take away the stragglers, then share out exactly
  }
  throw new Error(`unknown gate ${text}`)
}

/** Every route (legal or not) as raw choices: any lane on a plain row, any ordered pair of different gates on a pick-two row. */
function allRoutes(b: Board): Choice[][] {
  let out: Choice[][] = [[]]
  for (const row of b.rows) {
    const opts: Choice[] = row.pick2
      ? [0, 1, 2].flatMap(p => [0, 1, 2].filter(q => q !== p).map(q => [p, q] as const))
      : Array.from({ length: b.lanes }, (_, j) => j)
    out = out.flatMap(r => opts.map(c => [...r, c]))
  }
  return out
}

/** Hand-runs a route: the final crowd (0 once everyone is gone), or null if it steps two lanes. */
function handRun(b: Board, route: Choice[]): number | null {
  let x = b.start, lane = b.lanes === 3 ? 1 : 0
  for (let r = 0; r < route.length; r++) {
    if (x === 0) return 0
    const row = b.rows[r], c = route[r]
    if (typeof c === 'number') {
      if (b.lanes === 3 && (c === lane - 2 || c === lane + 2)) return null
      x = byLabel(x, label(row.gates[c])); lane = c
    } else {
      x = byLabel(x, label(row.gates[c[0]]))
      x = x === 0 ? 0 : byLabel(x, label(row.gates[c[1]])); lane = c[1]
    }
  }
  return x
}

const finals = (b: Board) => allRoutes(b).map(r => handRun(b, r)).filter((x): x is number => x !== null)
const brutePar = (b: Board) => Math.max(0, ...finals(b))
const bruteWorst = (b: Board) => Math.min(...finals(b))

/** "Bigger every time", hand-written: biggest crowd now, ties stay in lane then leftmost. */
function handGreedy(b: Board): number {
  let x = b.start, lane = b.lanes === 3 ? 1 : 0
  for (const row of b.rows) {
    if (x === 0) return 0
    if (row.pick2) {
      const after = row.gates.map(g => byLabel(x, label(g)))
      const p = after.indexOf(Math.max(...after))
      const then = row.gates.map((g, i) => (i === p ? -1 : byLabel(after[p], label(g))))
      const q = then.indexOf(Math.max(...then))
      x = then[q]; lane = q
      continue
    }
    const open = [0, 1, 2].filter(j => j < b.lanes && (b.lanes === 2 || Math.abs(j - lane) <= 1))
    const vals = open.map(j => byLabel(x, label(row.gates[j])))
    const top = Math.max(...vals)
    const pickLane = vals[open.indexOf(lane)] === top ? lane : open[vals.indexOf(top)]
    x = top; lane = pickLane
  }
  return x
}

const boards = (level: Level, n: number, from = 1) => Array.from({ length: n }, (_, i) => generate(level, seeded(from + i)))

// ---------- Gates ----------

describe('gates', () => {
  it('work out to whole, non-negative crowds, as their labels say', () => {
    const gates: Gate[] = [['+', 20], ['-', 30], ['x', 3], ['/', 2], ['/', 3], ['^', 2]]
    for (let x = 0; x <= 200; x++) for (const g of gates) {
      const y = apply(x, g)
      expect(Number.isInteger(y) && y >= 0).toBe(true)
      expect(y).toBe(byLabel(x, label(g)))
    }
  })

  it('leave the stragglers behind on ÷ and stop at 0 on −', () => {
    expect(apply(7, ['/', 2])).toBe(3)
    expect(apply(10, ['/', 3])).toBe(3)
    expect(apply(5, ['-', 9])).toBe(0)
    expect(apply(12, ['^', 2])).toBe(144)
  })

  it('are written the way the track shows them', () => {
    expect(([['+', 20], ['-', 5], ['x', 3], ['/', 2], ['^', 2]] as Gate[]).map(g => label(g))).toEqual(['+20', '−5', '×3', '÷2', 'n²'])
  })
})

describe('lanes', () => {
  it('let Easy take either gate, and three lanes step at most one lane sideways', () => {
    const two = FALLBACK.Easy, three = FALLBACK.Medium
    expect([canMove(two, 0, 1), canMove(two, 1, 0), canMove(two, 0, 2)]).toEqual([true, true, false])
    expect([canMove(three, 0, 0), canMove(three, 0, 1), canMove(three, 0, 2), canMove(three, 1, 2), canMove(three, 2, 0), canMove(three, 1, -1)]).toEqual([true, true, false, true, false, false])
  })

  it('offer every ordered pair of different gates on a pick-two row, whatever the lane', () => {
    const b = FALLBACK.Expert
    expect(choices(b, 1, 0)).toHaveLength(6)
    expect(choices(b, 1, 2)).toEqual(choices(b, 1, 0))
  })
})

// ---------- The exact solver against brute force ----------
// The brute-force groups get a minute each, as in mines.test.ts: slow CI runners with coverage need more than the 5s default.

describe('par and the route to it', { timeout: 60_000 }, () => {
  for (const level of LEVELS) {
    it(`match brute force over every route on ${level} boards`, () => {
      for (const b of [FALLBACK[level], ...boards(level, level === 'Expert' ? 25 : 60)]) {
        const s = solve(b)
        expect(s.best).toBe(brutePar(b))
        expect(run(b, s.path)?.x).toBe(s.best)
        expect(handRun(b, s.path as Choice[])).toBe(s.best)
        expect(worst(b)).toBe(bruteWorst(b))
      }
    })
  }

  it('agree with brute force on boards the generator throws away too', () => {
    // Random tracks with every kind of gate, kept or not.
    const rng = seeded(99)
    for (let t = 0; t < 120; t++) {
      const lanes = rng() < 0.3 ? 2 : 3
      const kinds: Gate[] = [['+', 10], ['+', 30], ['-', 20], ['-', 40], ['x', 2], ['x', 3], ['/', 2], ['/', 3], ['^', 2]]
      // n² only on one row, so every crowd stays a whole number JavaScript holds exactly.
      const sq = Math.floor(rng() * 4)
      const g = (r: number) => () => { const k = kinds[Math.floor(rng() * kinds.length)]; return k[0] === '^' && r !== sq ? kinds[4] : k }
      const rows = Array.from({ length: 4 }, (_, r) => (lanes === 3 && r === 2 && rng() < 0.5 ? { gates: [g(r)(), g(r)(), g(r)()], pick2: true } : { gates: Array.from({ length: lanes }, g(r)) }))
      const b: Board = { level: 'Hard', lanes: lanes as 2 | 3, start: 1 + Math.floor(rng() * 12), wall: 0, rows }
      expect(par(b)).toBe(brutePar(b))
      expect(worst(b)).toBe(bruteWorst(b))
      expect(greedy(b).x).toBe(handGreedy(b))
      expect(Number.isSafeInteger(par(b))).toBe(true)
    }
  })

  it('treat a crowd of 0 as the end of the run', () => {
    const b: Board = { level: 'Hard', lanes: 2, start: 10, wall: 0, rows: [{ gates: [['-', 40], ['+', 10]] }, { gates: [['+', 50], ['x', 2]] }] }
    expect(run(b, [0, 0])).toBeNull()
    expect(handRun(b, [0, 0])).toBe(0)
    expect(par(b)).toBe(70)
    expect(worst(b)).toBe(0)
    expect(solve(b, 0, 0, 0).best).toBe(0)
  })

  it('reject routes that break the rules', () => {
    const m = FALLBACK.Medium
    expect(run(m, [0, 2, 1, 1, 1])).toBeNull() // two lanes sideways
    expect(run(m, [1, 1, 1])).toBeNull() // too short
    const e = FALLBACK.Expert
    const good = solve(e).path
    const broken = good.map(c => (typeof c === 'number' ? c : [c[0], c[0]] as const))
    expect(run(e, broken)).toBeNull() // the same gate twice
    expect(run(e, good.map(c => (typeof c === 'number' ? [c, c] as const : c[0])))).toBeNull() // pairs on plain rows, lanes on pick-two rows
    expect(runRow(e, 1, 0, 10, 1)).toBeNull() // a lane on a pick-two row
    expect(runRow(e, 9, 0, 10, 1)).toBeNull() // no such row
    expect(orderMatters(m, [0, 2, 1, 1, 1])).toBe(false) // an illegal route proves nothing
  })
})

describe('"bigger every time"', { timeout: 60_000 }, () => {
  for (const level of LEVELS) {
    it(`matches a hand-written greedy on ${level}`, () => {
      for (const b of boards(level, 30)) {
        const g = greedy(b)
        expect(g.x).toBe(handGreedy(b))
        expect(run(b, g.path)?.x).toBe(g.x)
      }
    })
  }

  it('is the best play on Easy, where every gate only grows the crowd and both are open', () => {
    for (const b of boards('Easy', 100)) expect(greedy(b).x).toBe(par(b))
  })
})

// ---------- Boards ----------

describe('generated boards', { timeout: 60_000 }, () => {
  for (const level of LEVELS) {
    it(`stay in the ${level} spec`, () => {
      const s = SPECS[level]
      for (const b of boards(level, level === 'Expert' ? 40 : 80, 500)) {
        expect(b.level).toBe(level)
        expect(b.lanes).toBe(s.lanes)
        expect(b.start).toBe(s.start)
        expect(b.rows).toHaveLength(s.rows)
        b.rows.forEach((row, r) => {
          expect(!!row.pick2).toBe(s.pick2.includes(r))
          expect(row.gates).toHaveLength(row.pick2 ? 3 : s.lanes)
          expect(new Set(row.gates.map(label)).size).toBe(row.gates.length) // no twin gates in a row
          for (const [k, v] of row.gates) expect(s.ops.some(([kk, vs]) => kk === k && vs.includes(v))).toBe(true)
        })
        const kinds = new Set(b.rows.flatMap(r => r.gates.map(g => g[0])))
        for (const k of s.needs) expect(kinds.has(k)).toBe(true)
        const p = brutePar(b), g = handGreedy(b)
        expect(p).toBeGreaterThanOrEqual(s.minPar)
        expect(p).toBeLessThanOrEqual(s.maxPar)
        expect(b.wall).toBeLessThanOrEqual(p) // par always breaks the wall
        if (level === 'Easy') expect(b.wall).toBeGreaterThan(bruteWorst(b)) // some route falls short
        else {
          expect(b.wall).toBeGreaterThan(g) // "bigger every time" never breaks the wall
          expect(g).toBeLessThanOrEqual(p * s.greedyShare)
        }
        if (s.pick2.length) expect(orderMatters(b, solve(b).path)).toBe(true)
        expect(boardProblem(b)).toBeNull()
      }
    })
  }

  it('have enough values of every gate kind to fill a row with different gates', () => {
    for (const level of LEVELS) {
      const s = SPECS[level], widest = Math.max(s.lanes, s.pick2.length ? 3 : 0)
      for (const [, vs] of s.ops) expect(vs.length).toBeGreaterThanOrEqual(Math.ceil(widest / s.ops.length))
    }
  })

  it('are fixed by the seed and vary between seeds', () => {
    for (const level of LEVELS) {
      expect(generate(level, seeded(42))).toEqual(generate(level, seeded(42)))
      expect(new Set(boards(level, 10).map(b => JSON.stringify(b.rows))).size).toBeGreaterThan(5)
    }
  })

  it('fall back to hand-checked boards that pass the same checks', () => {
    for (const level of LEVELS) {
      expect(boardProblem(FALLBACK[level])).toBeNull()
      const w = wallFor(FALLBACK[level])
      expect(w).toBeLessThanOrEqual(brutePar(FALLBACK[level]))
      expect(w).toBeGreaterThan(level === 'Easy' ? bruteWorst(FALLBACK[level]) : handGreedy(FALLBACK[level]))
    }
    // A generator that never gets a usable board still returns one.
    const always0 = () => 0
    const b = generate('Hard', always0)
    expect(boardProblem(b)).toBeNull()
    expect(b.wall).toBe(wallFor(FALLBACK.Hard))
  })

  it('spot boards that are no good', () => {
    const flat: Board = { level: 'Medium', lanes: 3, start: 10, wall: 0, rows: Array.from({ length: 5 }, () => ({ gates: [['+', 10], ['+', 20], ['x', 2]] as Gate[] })) }
    expect(boardProblem(flat)).toBe('bigger-every-time comes too close')
    expect(boardProblem({ ...flat, rows: flat.rows.map(() => ({ gates: [['+', 10], ['+', 20], ['+', 30]] as Gate[] })) })).toBe('missing a gate kind')
    expect(boardProblem({ ...FALLBACK.Easy, rows: [{ gates: [['+', 10], ['x', 2]] }] })).toBe('par too small')
    expect(boardProblem({ ...FALLBACK.Easy, start: 20, rows: Array.from({ length: 4 }, () => ({ gates: [['x', 3], ['+', 10]] as Gate[] })) })).toBe('par too big')
    expect(boardProblem({ ...FALLBACK.Easy, rows: [{ gates: [['x', 3], ['x', 3]] }, { gates: [['+', 10], ['+', 10]] }, { gates: [['x', 2], ['x', 2]] }, { gates: [['x', 2], ['x', 2]] }] })).toBe('every route ties')
  })
})

describe('niceWall', () => {
  it('rounds to two figures inside (lo, hi], or keeps the target when rounding would leave the range', () => {
    expect(niceWall(150, 290, 234)).toBe(230)
    expect(niceWall(3380, 5460, 4629)).toBe(4600)
    expect(niceWall(299, 301, 300)).toBe(300)
    expect(niceWall(3001, 3099, 3050)).toBe(3050)
    expect(niceWall(40, 45, 41)).toBe(41)
    for (let lo = 0; lo < 400; lo += 7) for (let hi = lo + 1; hi < lo + 300; hi += 13) {
      const w = niceWall(lo, hi, lo + Math.ceil((hi - lo) * 0.6))
      expect(w > lo && w <= hi).toBe(true)
    }
  })
})

// ---------- Playing one tap at a time ----------

describe('a run, tap by tap', { timeout: 60_000 }, () => {
  const play = (b: Board, ts: number[]) => ts.reduce<State | null>((s, j) => (s ? tap(b, s, j) : null), begin(b))

  it('reaches par by tapping the best route, on every level', () => {
    for (const level of LEVELS) for (const b of boards(level, 10)) {
      const best = solve(b)
      const s = play(b, taps(best.path))!
      expect(s.x).toBe(best.best)
      expect(finished(b, s)).toBe(true)
      expect(s.path).toEqual(best.path)
    }
  })

  it('takes a pick-two row as two taps, in order', () => {
    const b = FALLBACK.Expert
    const s0 = play(b, [solve(b).path[0] as number])!
    const s1 = tap(b, s0, 2)!
    expect(s1.first).toBe(2)
    expect(s1.r).toBe(s0.r)
    expect(s1.x).toBe(apply(s0.x, b.rows[1].gates[2]))
    expect(tap(b, s1, 2)).toBeNull() // the same gate again
    const s2 = tap(b, s1, 0)!
    expect(s2.r).toBe(2)
    expect(s2.lane).toBe(0)
    expect(s2.path[1]).toEqual([2, 0])
    expect(s2.x).toBe(handRun({ ...b, rows: b.rows.slice(0, 2) }, s2.path as Choice[]))
  })

  it('refuses a gate two lanes away, a gate that isn’t there, and any tap after the end', () => {
    const b = FALLBACK.Medium
    const s = tap(b, begin(b), 0)!
    expect(tap(b, s, 2)).toBeNull()
    expect(tap(b, s, 3)).toBeNull()
    const end = play(b, taps(solve(b).path))!
    expect(tap(b, end, 0)).toBeNull()
  })

  it('ends at once when the crowd is wiped out, even half way through a pick-two row', () => {
    const b: Board = { level: 'Expert', lanes: 3, start: 6, wall: 0, rows: [{ gates: [['-', 10], ['+', 10], ['x', 2]], pick2: true }, { gates: [['+', 1], ['+', 2], ['+', 3]] }] }
    const s = tap(b, begin(b), 0)!
    expect(s.x).toBe(0)
    expect(finished(b, s)).toBe(true)
    expect(tap(b, s, 1)).toBeNull()
  })

  it('knows whether par is still in reach', () => {
    for (const level of LEVELS) for (const b of boards(level, 8, 300)) {
      const p = par(b)
      expect(bestFrom(b, begin(b))).toBe(p)
      // Along the best route par stays in reach, tap by tap.
      let s = begin(b)
      for (const j of taps(solve(b).path)) { s = tap(b, s, j)!; expect(bestFrom(b, s)).toBe(p) }
      // From Medium up, "bigger every time" loses it at some point.
      if (level !== 'Easy') {
        let g = begin(b), lost = false
        for (const j of taps(greedy(b).path)) { g = tap(b, g, j)!; if (bestFrom(b, g) < p) lost = true }
        expect(lost).toBe(true)
      }
    }
    expect(bestFrom(FALLBACK.Medium, { ...begin(FALLBACK.Medium), x: 0 })).toBe(0)
  })

  it('works out the best from half way through a pick-two row by brute force', () => {
    const b = FALLBACK.Expert
    const s0 = play(b, [0])!
    for (let first = 0; first < 3; first++) {
      const s = tap(b, s0, first)!
      const brute = Math.max(...allRoutes(b).filter(r => r[0] === 0 && typeof r[1] !== 'number' && r[1][0] === first).map(r => handRun(b, r) ?? 0))
      expect(bestFrom(b, s)).toBe(brute)
    }
  })
})

// ---------- Scoring and the reveal ----------

describe('stars, XP and levels', () => {
  const b = { ...FALLBACK.Medium, wall: 450 } // par 560
  it('give 0 below the wall, 1 for breaking it, 2 from half way to par, 3 for par', () => {
    expect(par(b)).toBe(560)
    expect([449, 450, 504, 505, 559, 560].map(x => starsFor(b, x))).toEqual([0, 1, 1, 2, 2, 3])
    expect(starsFor({ ...b, wall: 560 }, 560)).toBe(3)
    expect(starsFor(b, 505, 560)).toBe(2)
  })

  it('say how far a run fell short: of the wall if it held, of par if it broke', () => {
    expect([-20, 0, 449, 450, 559, 560, 600].map(x => runMiss(b, x))).toEqual(['450 short of the wall', '450 short of the wall', '1 short of the wall', '110 short of par', '1 short of par', null, null])
  })

  it('give XP like the puzzles, nothing when the wall held', () => {
    expect(xpFor('Easy', 0)).toBe(0)
    expect([xpFor('Easy', 1), xpFor('Medium', 2), xpFor('Hard', 3), xpFor('Expert', 3)]).toEqual([30, 50, 90, 120])
  })

  it('tag sessions, and step up one level at a time', () => {
    expect(levelTag('Hard')).toBe('gates:Hard')
    expect(LEVELS.map(nextLevel)).toEqual(['Medium', 'Hard', 'Expert', null])
    expect(SUGGEST_AFTER).toBe(3)
  })
})

describe('where par slipped away', { timeout: 60_000 }, () => {
  const bruteFrom = (b: Board, prefix: Choice[]) => Math.max(0, ...allRoutes(b).filter(r => prefix.every((c, i) => sameChoice(c, r[i]))).map(r => handRun(b, r) ?? -1))
  it('names the first row whose choice lowered the best crowd still reachable, by brute force', () => {
    for (const level of LEVELS) for (const b of boards(level, level === 'Expert' ? 6 : 12, 700)) {
      const p = brutePar(b)
      expect(split(b, solve(b).path)).toBeNull()
      const mine = greedy(b).path
      const sp = split(b, mine)
      if (level === 'Easy') { expect(sp).toBeNull(); continue }
      expect(sp).not.toBeNull()
      const r = sp!.row
      for (let i = 0; i < r; i++) expect(bruteFrom(b, mine.slice(0, i + 1))).toBe(p) // par still in reach up to row r
      expect(bruteFrom(b, mine.slice(0, r + 1))).toBe(sp!.kept)
      expect(sp!.kept).toBeLessThan(p)
      expect(sp!.could).toBe(p)
      expect(sp!.before).toBe(r === 0 ? b.start : handRun({ ...b, rows: b.rows.slice(0, r) }, mine.slice(0, r) as Choice[]))
      expect(sp!.mineX).toBe(handRun({ ...b, rows: b.rows.slice(0, r + 1) }, mine.slice(0, r + 1) as Choice[]))
      expect(bruteFrom(b, [...mine.slice(0, r), sp!.best])).toBe(p) // Pi's choice there keeps par
      expect(sp!.bestX).toBe(handRun({ ...b, rows: b.rows.slice(0, r + 1) }, [...mine.slice(0, r), sp!.best] as Choice[]))
    }
  })

  it('does not blame a different route to the same par, and stops at a route that is cut short or wiped out', () => {
    // Two best routes from 10: +10 then ×3, or ×2 then ×3, both 60. Taking +30 at the end loses par there.
    const b: Board = { level: 'Easy', lanes: 2, start: 10, wall: 0, rows: [{ gates: [['+', 10], ['x', 2]] }, { gates: [['x', 3], ['+', 30]] }] }
    expect(par(b)).toBe(60)
    expect(split(b, [0, 0])).toBeNull()
    expect(split(b, [1, 0])).toBeNull()
    expect(split(b, [1, 1])).toMatchObject({ row: 1, before: 20, mineX: 50, best: 0, bestX: 60, kept: 50, could: 60 })
    expect(split(FALLBACK.Medium, [7 as number])).toBeNull()
    const wipe: Board = { level: 'Hard', lanes: 2, start: 10, wall: 0, rows: [{ gates: [['-', 40], ['+', 10]] }, { gates: [['+', 50], ['x', 2]] }] }
    expect(split(wipe, [0])).toMatchObject({ row: 0, mineX: 0, kept: 0, could: 70 })
    expect(split(wipe, [1])).toBeNull() // cut short while par is still in reach
    const doomed: Board = { level: 'Hard', lanes: 2, start: 10, wall: 0, rows: [{ gates: [['-', 20], ['-', 30]] }, { gates: [['+', 5], ['+', 6]] }] }
    expect(split(doomed, [0, 0])).toBeNull() // every route is wiped out, so no move lost anything
  })

  it('reads choices the way the reveal shows them', () => {
    const e = FALLBACK.Expert
    expect(choiceLabel(e, 0, 1)).toBe('+20')
    expect(choiceLabel(e, 1, [1, 0])).toBe('×3 then −25')
    expect(taps([1, [2, 0], 0])).toEqual([1, 2, 0, 0])
    expect([sameChoice(1, 1), sameChoice([1, 2], [1, 2]), sameChoice([1, 2], [2, 1]), sameChoice(1, [1, 2]), sameChoice(undefined, 1)]).toEqual([true, true, false, false, false])
  })
})
