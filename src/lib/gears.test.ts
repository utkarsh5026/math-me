import { describe, expect, it } from 'vitest'
import {
  allGears, canPlace, generate, left, levelKey, LEVELS, MAX_PAR, meshes, OFFSETS, paint, paintAllows, RULES, run, samePeg, sameSpeed,
  SIZES, sizeFor, solve, solved, speedOf, speedText, starsFor, teeth, WAY_WORD, wayText, xpForBoard, type Board, type Gear, type Size, type Way,
} from './gears'
import { seeded } from './rng'

// Gears must be exact: meshing on whole-number distances, the way and speed of
// every gear, odd loops found, par from the solver checked against brute
// force, and every "Can't be done" explained by the paint rule.

const g = (x: number, y: number, r: Size): Gear => ({ x, y, r })
const make = (over: Partial<Board> = {}): Board => ({
  level: 'Learn', n: 8, motor: g(2, 2, 2), fixed: [], out: { x: 6, y: 5 }, goal: { way: 1, speed: speedOf(2, 1) }, tray: { 1: 2, 2: 2, 3: 2 }, par: null, ...over,
})

describe('sizes, speeds and words', () => {
  it('gives every size 8 teeth per unit of radius, so all three share one tooth size', () => {
    expect(SIZES.map(teeth)).toEqual([8, 16, 24])
  })

  it('writes a speed as motor ÷ output in lowest terms, and finds the size a speed needs', () => {
    expect(speedOf(2, 1)).toEqual({ num: 2, den: 1 })
    expect(speedOf(2, 2)).toEqual({ num: 1, den: 1 })
    expect(speedOf(2, 3)).toEqual({ num: 2, den: 3 })
    expect(speedOf(3, 2)).toEqual({ num: 3, den: 2 })
    expect(sameSpeed({ num: 2, den: 4 }, { num: 1, den: 2 })).toBe(true)
    expect(sameSpeed({ num: 2, den: 3 }, { num: 3, den: 2 })).toBe(false)
    for (const m of SIZES) for (const r of SIZES) expect(sizeFor(m, speedOf(m, r))).toBe(r)
    expect(sizeFor(2, { num: 5, den: 4 })).toBeNull()
  })

  it('shows speeds and ways the way players read them', () => {
    expect([speedOf(3, 1), speedOf(2, 1), speedOf(1, 1), speedOf(3, 2), speedOf(2, 3), speedOf(1, 2), speedOf(1, 3)].map(speedText))
      .toEqual(['×3', '×2', '×1', '×1½', '×⅔', '×½', '×⅓'])
    expect(speedText({ num: 5, den: 4 })).toBe('×5/4')
    expect([wayText(1), wayText(-1)]).toEqual(['↻', '↺'])
    expect([WAY_WORD[1], WAY_WORD[-1]]).toEqual(['clockwise', 'anticlockwise'])
  })
})

describe('meshing and the paint rule', () => {
  it('lists every whole-number offset at each meshing distance', () => {
    for (let d = 2; d <= 6; d++) {
      const brute: string[] = []
      for (let dx = -10; dx <= 10; dx++) for (let dy = -10; dy <= 10; dy++) if (dx * dx + dy * dy === d * d) brute.push(`${dx},${dy}`)
      expect(OFFSETS[d].map(o => o.join(',')).sort()).toEqual(brute.sort())
    }
    // 5 = 3² + 4²: Medium and Large mesh on the diagonal too.
    expect(OFFSETS[5]).toHaveLength(12)
  })

  it('meshes gears whose rims just touch, and no others', () => {
    expect(meshes(g(0, 0, 1), g(2, 0, 1))).toBe(true)
    expect(meshes(g(0, 0, 2), g(3, 4, 3))).toBe(true)
    expect(meshes(g(0, 0, 1), g(3, 0, 1))).toBe(false)
    expect(meshes(g(0, 0, 2), g(3, 0, 2))).toBe(false)
  })

  it('every possible mesh joins two gears of the same paint', () => {
    for (const a of SIZES) for (const b of SIZES) for (const [dx, dy] of OFFSETS[a + b]) for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++)
      expect(paint(x, y, a), `${a}${b} ${dx},${dy}`).toBe(paint(x + dx, y + dy, b))
  })
})

describe('running the machine', () => {
  it('leaves everything still with no gears placed', () => {
    const m = run(make(), [])
    expect(m.way).toEqual([1])
    expect(m.outIdx).toBe(-1)
    expect(m.output).toBeNull()
    expect(m.jam).toBeNull()
  })

  it('flips the way at every mesh and takes the speed from the motor and output teeth only', () => {
    const b = make()
    const m = run(b, [g(6, 2, 2), g(6, 5, 1)])
    expect(m.pairs).toEqual([[0, 1], [1, 2]])
    expect(m.way).toEqual([1, -1, 1])
    expect(m.output).toEqual({ way: 1, speed: { num: 2, den: 1 } })
    expect(solved(b, [g(6, 2, 2), g(6, 5, 1)])).toBe(true)
    // The other way: one gear fewer in the chain.
    expect(run({ ...b, out: { x: 5, y: 2 } }, [g(5, 2, 1)]).output).toEqual({ way: -1, speed: { num: 2, den: 1 } })
    expect(solved(b, [g(6, 2, 2)])).toBe(false)
  })

  it('reports a gear on the output axle that nothing turns as still', () => {
    const m = run(make(), [g(6, 5, 1)])
    expect(m.outIdx).toBe(1)
    expect(m.way[1]).toBe(0)
    expect(m.output).toBeNull()
  })

  it('jams on an odd loop and names the loop and the clash', () => {
    // A 3-4-5 triangle: Small, Medium and Large all mesh each other.
    const b = make({ n: 9, motor: g(6, 2, 2), out: { x: 3, y: 6 } })
    const m = run(b, [g(3, 2, 1), g(3, 6, 3)])
    expect(m.jam).not.toBeNull()
    expect([...m.jam!.loop].sort()).toEqual([0, 1, 2])
    expect(m.way[m.jam!.clash[0]]).toBe(m.way[m.jam!.clash[1]])
    expect(m.output).toBeNull()
    // Each step round the reported loop is a real mesh.
    const gs = allGears(b, [g(3, 2, 1), g(3, 6, 3)]), L = m.jam!.loop
    for (let i = 0; i < L.length; i++) expect(meshes(gs[L[i]], gs[L[(i + 1) % L.length]])).toBe(true)
    expect(L.length % 2).toBe(1)
  })

  it('turns happily round an even loop', () => {
    // Four Smalls in a square, two apart.
    const b = make({ motor: g(1, 1, 1), out: { x: 3, y: 3 }, goal: { way: 1, speed: speedOf(1, 1) }, tray: { 1: 3, 2: 0, 3: 0 } })
    const m = run(b, [g(3, 1, 1), g(1, 3, 1), g(3, 3, 1)])
    expect(m.jam).toBeNull()
    expect(m.output).toEqual({ way: 1, speed: { num: 1, den: 1 } })
  })
})

describe('placing gears', () => {
  const b = make()
  it('allows touching rims but not overlaps, the edge, or an empty tray', () => {
    expect(canPlace(b, [], g(5, 2, 1))).toBe(true)
    expect(canPlace(b, [], g(4, 2, 1))).toBe(false)
    expect(canPlace(b, [], g(0, 5, 1))).toBe(false)
    expect(canPlace(b, [], g(7, 7, 2))).toBe(false)
    expect(canPlace(b, [], g(5, 0, 1))).toBe(false)
    expect(canPlace(b, [], g(5, 7, 2))).toBe(false)
    const two = [g(5, 2, 1), g(5, 6, 1)]
    expect(left(b, two, 1)).toBe(0)
    expect(canPlace(b, two, g(1, 6, 1))).toBe(false)
    expect(canPlace(b, two, g(1, 6, 2))).toBe(false)
    expect(canPlace(b, two, g(6, 6, 2))).toBe(false)
    expect(samePeg({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(true)
  })
})

/** Every set of up to `k` gears, as a brute-force check on the solver. */
function brute(b: Board, k: number): number | null {
  const spots: Gear[] = []
  for (let x = 0; x <= b.n; x++) for (let y = 0; y <= b.n; y++) for (const r of SIZES) if (canPlace(b, [], g(x, y, r))) spots.push(g(x, y, r))
  const go = (from: number, cur: Gear[], size: number): boolean => {
    if (cur.length === size) return solved(b, cur)
    for (let i = from; i < spots.length; i++) if (canPlace(b, cur, spots[i]) && go(i + 1, [...cur, spots[i]], size)) return true
    return false
  }
  for (let size = 0; size <= k; size++) if (go(0, [], size)) return size
  return null
}

describe('the solver', () => {
  it('gives no machine when the paint rule rules it out, or no size gives the speed', () => {
    const b = make({ out: { x: 6, y: 6 } })
    expect(paintAllows(b)).toBe(false)
    expect(solve(b)).toBeNull()
    expect(paintAllows(make({ goal: { way: 1, speed: { num: 5, den: 4 } } }))).toBe(false)
    expect(solve(make({ goal: { way: 1, speed: { num: 5, den: 4 } } }))).toBeNull()
  })

  it('finds a shortest machine whose gears can be placed one by one', () => {
    const b = make()
    const p = solve(b)!
    expect(p).toHaveLength(2)
    let cur: Gear[] = []
    for (const x of p) { expect(canPlace(b, cur, x)).toBe(true); cur = [...cur, x] }
    expect(solved(b, cur)).toBe(true)
  })

  it('carries on from gears already placed, and gives up on a jam or a wrong output gear', () => {
    const b = make()
    expect(solve(b, [g(6, 2, 2)])).toEqual([g(6, 5, 1)])
    expect(solve(b, [g(6, 2, 2), g(6, 5, 1)])).toEqual([])
    // A right-sized output gear nothing turns yet: link it up.
    expect(solve(b, [g(6, 5, 1)])).toHaveLength(1)
    // A wrong-sized gear on the axle can't be fixed by adding gears.
    expect(solve(make({ out: { x: 5, y: 6 } }), [g(5, 6, 2)])).toBeNull()
    // Nor can a jam.
    const tri = make({ n: 9, motor: g(6, 2, 2), out: { x: 7, y: 6 } })
    expect(solve(tri, [g(3, 2, 1), g(3, 6, 3)])).toBeNull()
    // Nor a wrong way already on the output.
    expect(solve({ ...b, goal: { ...b.goal, way: -1 } }, [g(6, 2, 2), g(6, 5, 1)])).toBeNull()
  })

  it('respects the tray and the depth limit', () => {
    expect(solve(make({ tray: { 1: 1, 2: 1, 3: 0 } }))).not.toBeNull()
    expect(solve(make({ tray: { 1: 0, 2: 2, 3: 2 } }))).toBeNull()
    expect(solve(make(), [], 1)).toBeNull()
    expect(MAX_PAR).toBeGreaterThanOrEqual(RULES.Hard.par[1])
  })

  it('matches a brute-force search over every set of gears on small boards', { timeout: 120_000 }, () => {
    const rng = seeded(11)
    let checked = 0, found = 0
    for (let t = 0; t < 2000 && checked < 14; t++) {
      const n = 8, mr = (1 + Math.floor(rng() * 2)) as Size, need = (1 + Math.floor(rng() * 3)) as Size
      const motor = g(mr + Math.floor(rng() * (n - 2 * mr + 1)), mr + Math.floor(rng() * (n - 2 * mr + 1)), mr)
      const out = { x: need + Math.floor(rng() * (n - 2 * need + 1)), y: need + Math.floor(rng() * (n - 2 * need + 1)) }
      const way: Way = rng() < 0.5 ? 1 : -1
      const b = make({ n, motor, out, goal: { way, speed: speedOf(mr, need) }, tray: { 1: 2, 2: 2, 3: 1 } })
      // Only boards the paint rule allows and where the output gear fits, so the search has real work to do.
      if (!paintAllows(b) || !canPlace(b, [], { ...out, r: need })) continue
      const s = solve(b, [], 3)
      expect(s?.length ?? null, JSON.stringify(b)).toBe(brute(b, 3))
      checked++
      if (s) found++
    }
    expect(found).toBeGreaterThan(2)
    expect(checked).toBe(14)
  })
})

describe('boards', () => {
  it('every level deals fair boards: par in range from the solver, or a paint proof', { timeout: 120_000 }, () => {
    for (const level of LEVELS) {
      const rng = seeded(level.length * 7 + 3)
      const R = RULES[level]
      for (let i = 0; i < 8; i++) {
        const b = generate(level, rng)
        expect(b.level).toBe(level)
        expect(b.n).toBe(R.n)
        expect(R.motor).toContain(b.motor.r)
        expect(b.fixed).toHaveLength(R.fixed)
        for (const r of SIZES) { expect(b.tray[r]).toBeGreaterThanOrEqual(R.tray[0]); expect(b.tray[r]).toBeLessThanOrEqual(R.tray[1]) }
        expect(run(b, []).jam).toBeNull()
        expect(allGears(b, []).some(x => samePeg(x, b.out))).toBe(false)
        if (b.par === null) {
          expect(R.impossible).toBeGreaterThan(0)
          expect(paintAllows(b)).toBe(false)
          expect(solve(b)).toBeNull()
        } else {
          expect(paintAllows(b)).toBe(true)
          expect(b.par).toBeGreaterThanOrEqual(R.par[0])
          expect(b.par).toBeLessThanOrEqual(R.par[1])
          expect(solve(b)).toHaveLength(b.par)
        }
      }
    }
  })

  it('Learn is never impossible, and the harder levels sometimes are', { timeout: 120_000 }, () => {
    const rng = seeded(5)
    for (let i = 0; i < 10; i++) expect(generate('Learn', rng).par).not.toBeNull()
    const hard = Array.from({ length: 16 }, () => generate('Hard', rng))
    expect(hard.some(b => b.par === null)).toBe(true)
    expect(hard.some(b => b.par !== null)).toBe(true)
  })

  it('is the same for the same seed, and never repeats the board just played', () => {
    expect(generate('Easy', seeded(9))).toEqual(generate('Easy', seeded(9)))
    const first = generate('Learn', seeded(2))
    const again = generate('Learn', seeded(2), first)
    expect(samePeg(again.motor, first.motor) && samePeg(again.out, first.out)).toBe(false)
    // With locked gears too: the next board differs somewhere.
    const easy = generate('Easy', seeded(4))
    const next = generate('Easy', seeded(4), easy)
    expect(JSON.stringify([next.motor, next.out, next.fixed])).not.toBe(JSON.stringify([easy.motor, easy.out, easy.fixed]))
  })

  it('scores with the shared kit and tags by level', () => {
    expect(starsFor(2, 2, false)).toBe(3)
    expect(xpForBoard('Learn', 3)).toBe(50)
    expect(xpForBoard('Hard', 1)).toBe(100)
    expect(levelKey('Easy')).toBe('gears:Easy')
  })
})
