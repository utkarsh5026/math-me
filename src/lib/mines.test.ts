import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  attempt, canFit, ctxOf, flood, generate, HEARTS, isForced, keepsTwist, LEVELS, levelKey, nbrs, nextStep, numberAt, numbers, opening,
  solve, specFor, starsFor, triples, TWISTS, twistBreaks, xpForBoard, type Board, type Ctx, type Spec, type Twist,
} from './mines'

// Independent helpers: plain loops over coordinates, never the code under test.
const near = (w: number, h: number, i: number) => {
  const x = i % w, y = Math.floor(i / w), out: number[] = []
  for (let Y = y - 1; Y <= y + 1; Y++) for (let X = x - 1; X <= x + 1; X++) if ((X !== x || Y !== y) && X >= 0 && X < w && Y >= 0 && Y < h) out.push(Y * w + X)
  return out
}
const count = (w: number, h: number, mines: readonly boolean[], i: number) => near(w, h, i).filter(j => mines[j]).length
/** The twist checked the slow, obvious way. */
function twistHolds(w: number, h: number, mines: readonly boolean[], twist: Twist): boolean {
  const at = (x: number, y: number) => x >= 0 && x < w && y >= 0 && y < h && mines[y * w + x]
  if (twist === 'loners') return mines.every((m, i) => !m || near(w, h, i).every(j => !mines[j]))
  if (twist === 'nothree') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]])
      if (at(x, y) && at(x + dx, y + dy) && at(x + 2 * dx, y + 2 * dy)) return false
    return true
  }
  if (twist === 'touch') {
    const all = mines.flatMap((m, i) => (m ? [i] : []))
    const group = new Set(all.slice(0, 1))
    for (let grew = true; grew;) {
      grew = false
      for (const i of all) if (!group.has(i) && near(w, h, i).some(j => group.has(j))) { group.add(i); grew = true }
    }
    return group.size === all.length
  }
  return true
}
/** Every layout of `m` mines on a w×h board that keeps the twist. */
function layouts(w: number, h: number, m: number, twist: Twist): boolean[][] {
  const n = w * h, out: boolean[][] = []
  const pick = (from: number, left: number, cur: boolean[]) => {
    if (left === 0) { if (twistHolds(w, h, cur, twist)) out.push(cur.slice()); return }
    for (let i = from; i <= n - left; i++) { cur[i] = true; pick(i + 1, left - 1, cur); cur[i] = false }
  }
  pick(0, m, Array(n).fill(false))
  return out
}
/** The layouts that agree with everything known: open cells safe with the right number, known mines mines. */
const consistent = (all: boolean[][], b: Board, k: Int8Array, nums: number[]) =>
  all.filter(mm => [...k].every((x, i) => x === -1 || (x === 1 ? mm[i] : !mm[i] && count(b.w, b.h, mm, i) === nums[i])))

const SMALL: Record<Twist, Spec> = {
  classic: { w: 5, h: 4, m: 5, twist: 'classic' },
  touch: { w: 5, h: 4, m: 5, twist: 'touch' },
  loners: { w: 5, h: 4, m: 5, twist: 'loners' },
  nothree: { w: 5, h: 4, m: 6, twist: 'nothree' },
}
function smallBoards(twist: Twist, n: number, seed: number): Board[] {
  const rng = seeded(seed), out: Board[] = []
  for (let t = 0; out.length < n && t < 20000; t++) { const b = attempt(SMALL[twist], rng); if (b) out.push(b) }
  return out
}

describe('board geometry', () => {
  it('neighbours and numbers match a plain count on every cell of several board shapes', () => {
    for (const [w, h] of [[1, 1], [3, 2], [5, 5], [7, 4]]) {
      const rng = seeded(w * 10 + h), mines = Array.from({ length: w * h }, () => rng() < 0.3)
      for (let i = 0; i < w * h; i++) {
        expect([...nbrs(w, h)[i]].sort((a, b) => a - b)).toEqual(near(w, h, i))
        expect(numberAt(w, h, mines, i)).toBe(count(w, h, mines, i))
      }
      expect(numbers({ w, h, mines })).toEqual(mines.map((_, i) => count(w, h, mines, i)))
      expect(nbrs(w, h)).toBe(nbrs(w, h)) // cached
    }
  })

  it('finds every straight line of three, and nothing else', () => {
    // Lines of three on a w×h board: across, down and both diagonals.
    const expected = (w: number, h: number) => h * Math.max(0, w - 2) + w * Math.max(0, h - 2) + 2 * Math.max(0, w - 2) * Math.max(0, h - 2)
    for (const [w, h] of [[3, 3], [5, 4], [7, 7], [2, 5]]) {
      const t = triples(w, h)
      expect(t).toHaveLength(expected(w, h))
      for (const [a, b, c] of t) {
        const p = [a, b, c].map(i => [i % w, Math.floor(i / w)])
        expect(p[1][0] - p[0][0]).toBe(p[2][0] - p[1][0])
        expect(p[1][1] - p[0][1]).toBe(p[2][1] - p[1][1])
        expect(near(w, h, a)).toContain(b)
      }
      expect(triples(w, h)).toBe(t)
    }
  })

  it('keepsTwist agrees with the slow check on every layout of a small board', () => {
    for (const twist of TWISTS) for (let mask = 0; mask < 1 << 9; mask++) {
      const mines = Array.from({ length: 9 }, (_, i) => !!((mask >> i) & 1))
      expect(keepsTwist(3, 3, mines, twist)).toBe(twistHolds(3, 3, mines, twist))
    }
  })
})

describe('the logic solver', { timeout: 60_000 }, () => {
  it('every deduction on small boards of every twist is true in every layout that fits what is known', () => {
    let steps = 0
    for (const twist of TWISTS) {
      const all = layouts(5, 4, SMALL[twist].m, twist)
      for (const b of smallBoards(twist, 12, 7)) {
        const nums = numbers(b), k = opening(b), c = ctxOf(b)
        while (k.includes(-1)) {
          const s = nextStep(c, k)!
          expect(s, twist).not.toBeNull()
          const fit = consistent(all, b, k, nums)
          expect(fit.length).toBeGreaterThan(0)
          for (const mm of fit) for (const i of s.cells) expect(mm[i], `${twist} ${s.rule}`).toBe(s.mine)
          // The deduction is also true on the real board.
          for (const i of s.cells) expect(b.mines[i]).toBe(s.mine)
          for (const i of s.cells) if (s.mine) k[i] = 1; else flood(b, k, i)
          steps++
        }
      }
    }
    expect(steps).toBeGreaterThan(100)
  })

  it('canFit is exact: it says yes exactly when some layout fits with the cell set that way', () => {
    for (const twist of TWISTS) {
      const all = layouts(5, 4, SMALL[twist].m, twist)
      for (const b of smallBoards(twist, 4, 11)) {
        const nums = numbers(b), k = opening(b), c = ctxOf(b)
        // Check every hidden cell at the start, and again halfway through the solve.
        for (let round = 0; round < 2; round++) {
          const fit = consistent(all, b, k, nums)
          for (let i = 0; i < k.length; i++) if (k[i] === -1) for (const v of [0, 1] as const) {
            expect(canFit(c, k, i, v), `${twist} cell ${i}=${v}`).toBe(fit.some(mm => mm[i] === !!v))
            expect(isForced(c, k, i, !!v)).toBe(!fit.some(mm => mm[i] === !v))
          }
          const chain = solve(b)!
          for (const s of chain.slice(0, Math.ceil(chain.length / 2))) for (const i of s.cells) if (s.mine) k[i] = 1; else flood(b, k, i)
        }
      }
    }
  })

  it('a search that runs out of budget says "don\'t know", and that counts as proved for the player', () => {
    const b = generate('Hard', 'touch', seeded(3))
    const c = ctxOf(b), k = opening(b)
    const hidden = [...k.keys()].find(i => k[i] === -1)!
    expect(canFit(c, k, hidden, 1, true, 1)).toBeNull()
    expect(isForced(c, k, hidden, false, 1)).toBe(true)
  })

  it('rules out layouts that break the numbers or the twist before searching', () => {
    // 3×1: the open middle cell says 1, so both ends can't be mines.
    const c: Ctx = { w: 3, h: 1, nums: [0, 1, 0], twist: 'classic', total: 1 }
    const k = new Int8Array([-1, 0, -1])
    expect(canFit(c, k, 0, 1)).toBe(true)
    expect(canFit(c, new Int8Array([1, 0, -1]), 2, 1)).toBe(false)
    // Two touching mines already known break "No mines touch".
    const lone: Ctx = { w: 2, h: 2, nums: [0, 0, 0, 0], twist: 'loners', total: 2 }
    expect(canFit(lone, new Int8Array([1, -1, -1, -1]), 1, 1)).toBe(false)
    // Two mines in a row and a third set on the line break "No three in a row".
    const three: Ctx = { w: 3, h: 1, nums: [0, 0, 0], twist: 'nothree', total: 3 }
    expect(canFit(three, new Int8Array([1, 1, -1]), 2, 1)).toBe(false)
    // Too many mines known for the total.
    expect(canFit({ ...c, total: 0 }, new Int8Array([-1, 0, -1]), 0, 1)).toBe(false)
  })

  it('reads the twist rules as single steps', () => {
    // A known mine with No mines touch: everything around it is safe.
    const lone = nextStep({ w: 3, h: 3, nums: Array(9).fill(0), twist: 'loners', total: 2 }, new Int8Array([1, -1, -1, -1, -1, -1, -1, -1, -1]))!
    expect(lone).toMatchObject({ rule: 'twist', mine: false, level: 1, why: [0] })
    expect(lone.cells.sort()).toEqual([1, 3, 4])
    // Two mines in a row with No three in a row: the third cell of the line is safe.
    const three = nextStep({ w: 3, h: 3, nums: Array(9).fill(0), twist: 'nothree', total: 3 }, new Int8Array([1, 1, -1, -1, -1, -1, -1, -1, -1]))!
    expect(three).toMatchObject({ rule: 'twist', mine: false, cells: [2], why: [0, 1] })
    // Without the twist, neither step is made.
    expect(nextStep({ w: 3, h: 3, nums: Array(9).fill(0), twist: 'loners', total: 2 }, new Int8Array([1, -1, -1, -1, -1, -1, -1, -1, -1]), false)?.rule).not.toBe('twist')
  })

  it('uses the mine total: all found means the rest is safe, and the last cells can be all mines', () => {
    const c: Ctx = { w: 2, h: 1, nums: [0, 0], twist: 'classic', total: 1 }
    expect(nextStep(c, new Int8Array([1, -1]))).toMatchObject({ rule: 'total', mine: false, cells: [1] })
    expect(nextStep({ ...c, total: 2 }, new Int8Array([1, -1]))).toMatchObject({ rule: 'total', mine: true, cells: [1] })
  })

  it('has nothing to say once every cell is known', () => {
    expect(nextStep({ w: 2, h: 1, nums: [0, 0], twist: 'classic', total: 1 }, new Int8Array([1, 0]))).toBeNull()
  })

  it('gives up when a guess is needed, and solve says so', () => {
    // One mine somewhere among four hidden cells, with nothing open: no cell can be proved.
    expect(nextStep({ w: 2, h: 2, nums: [0, 0, 0, 0], twist: 'classic', total: 1 }, new Int8Array(4).fill(-1))).toBeNull()
    // A 2×2 corner with one mine and the opening far away floods to a 50/50.
    const b: Board = { w: 4, h: 2, mines: [false, false, false, true, false, false, false, false], twist: 'classic', total: 1, open: 0, grade: 0 }
    // Cell 3's mine is next to 2, 6 and 7; the opening floods to 0, 1, 4, 5 and shows 1s on 2 and 6, which can't tell 3 from 7.
    expect(solve(b)).toBeNull()
  })

  it('every kind of step shows up across generated boards', () => {
    const rules = new Set<string>(), levels = new Set<number>()
    for (const twist of TWISTS) for (const lv of LEVELS) for (const s of solve(generate(lv, twist, seeded(lv.length + twist.length)))!) { rules.add(s.rule); levels.add(s.level) }
    expect([...levels].sort()).toEqual([1, 2, 3])
    for (const r of ['count', 'pair', 'twist']) expect(rules.has(r), r).toBe(true)
    const classicHard = solve(generate('Hard', 'classic', seeded(5)))!
    expect(classicHard.some(s => s.rule === 'deep')).toBe(true)
  })
})

describe('flood', () => {
  it('opens only safe cells, ripples out by distance, and stops at numbers', () => {
    const b = generate('Medium', 'classic', seeded(21))
    const k = new Int8Array(b.w * b.h).fill(-1), out = flood(b, k, b.open)
    expect(out[0]).toEqual([b.open, 0])
    for (const [i, d] of out) {
      expect(b.mines[i]).toBe(false)
      expect(k[i]).toBe(0)
      if (d > 0) expect(out.some(([j, e]) => e === d - 1 && near(b.w, b.h, i).includes(j) && count(b.w, b.h, b.mines, j) === 0)).toBe(true)
    }
    // Every opened cell with no mine around it has all its neighbours opened too.
    for (const [i] of out) if (count(b.w, b.h, b.mines, i) === 0) for (const j of near(b.w, b.h, i)) expect(k[j]).toBe(0)
    expect(flood(b, k, b.open)).toEqual([]) // already open
    expect(flood(b, k, b.mines.indexOf(true))).toEqual([]) // a mine never opens
  })
})

describe('twistBreaks', () => {
  it('marks touching flags, three in a row, and a split group once every mine is marked', () => {
    const m = (...on: number[]) => Array.from({ length: 9 }, (_, i) => on.includes(i))
    expect([...twistBreaks({ w: 3, h: 3, twist: 'loners', total: 2 }, m(0, 4))].sort()).toEqual([0, 4])
    expect(twistBreaks({ w: 3, h: 3, twist: 'loners', total: 2 }, m(0, 2)).size).toBe(0)
    expect([...twistBreaks({ w: 3, h: 3, twist: 'nothree', total: 3 }, m(2, 4, 6))].sort()).toEqual([2, 4, 6])
    expect(twistBreaks({ w: 3, h: 3, twist: 'nothree', total: 3 }, m(0, 1, 3)).size).toBe(0)
    expect([...twistBreaks({ w: 3, h: 3, twist: 'touch', total: 2 }, m(0, 8))].sort()).toEqual([0, 8])
    expect(twistBreaks({ w: 3, h: 3, twist: 'touch', total: 3 }, m(0, 8)).size).toBe(0) // not all marked yet
    expect(twistBreaks({ w: 3, h: 3, twist: 'classic', total: 2 }, m(0, 1)).size).toBe(0)
  })
})

describe('generated boards', { timeout: 60_000 }, () => {
  it('every level and twist gives fair boards of the stated size, solvable by logic alone', () => {
    for (const lv of LEVELS) for (const twist of TWISTS) {
      const rng = seeded(100 + lv.length * 7 + twist.length)
      for (let r = 0; r < (lv === 'Hard' ? 2 : 4); r++) {
        const b = generate(lv, twist, rng), spec = specFor(lv, twist)
        expect([b.w, b.h, b.total, b.twist]).toEqual([spec.w, spec.h, spec.m, spec.twist])
        expect(b.mines.filter(Boolean)).toHaveLength(b.total)
        expect(twistHolds(b.w, b.h, b.mines, b.twist)).toBe(true)
        // The opening is a cell with no mine around it, and floods a fair amount of the board.
        expect(b.mines[b.open]).toBe(false)
        expect(count(b.w, b.h, b.mines, b.open)).toBe(0)
        const opened = opening(b).filter(x => x === 0).length
        expect(opened).toBeGreaterThanOrEqual(3)
        expect(opened).toBeLessThanOrEqual(b.w * b.h * 0.45)
        const chain = solve(b)!
        expect(chain).not.toBeNull()
        expect(b.grade).toBe(Math.max(...chain.map(s => s.level)))
        if (spec.maxGrade) expect(b.grade).toBeLessThanOrEqual(spec.maxGrade)
        if (spec.minGrade) expect(b.grade).toBeGreaterThanOrEqual(spec.minGrade)
        // A twist board can't be finished from the numbers alone: the twist is needed.
        if (b.twist !== 'classic') expect(solve(b, false)).toBeNull()
      }
    }
  })

  it('levels step up: Easy is 5×5 plain, Medium 6×6, Hard 7×7 with a deep step', () => {
    expect(specFor('Easy', 'touch')).toEqual({ w: 5, h: 5, m: 4, twist: 'classic', maxGrade: 2 })
    for (const t of TWISTS) {
      expect(specFor('Medium', t).w).toBe(6)
      expect(specFor('Hard', t)).toMatchObject({ w: 7, minGrade: 3 })
      expect(specFor('Hard', t).m).toBeGreaterThan(specFor('Medium', t).m)
    }
  })

  it('a fixed seed gives a fixed board, and "avoid" never deals the same board twice', () => {
    expect(generate('Medium', 'loners', seeded(9))).toEqual(generate('Medium', 'loners', seeded(9)))
    const a = generate('Easy', 'classic', seeded(4))
    // Replaying the same seed with `avoid` set must skip that board.
    expect(generate('Easy', 'classic', seeded(4), a)).not.toEqual(a)
  })

  it('attempt turns down layouts that can\'t be fair', () => {
    const rng = seeded(1)
    // Too many mines for "No mines touch" on a tiny board: no layout at all.
    expect(attempt({ w: 3, h: 3, m: 5, twist: 'loners' }, rng)).toBeNull()
    // A board full of mines has no cell to open from.
    expect(attempt({ w: 3, h: 3, m: 8, twist: 'classic' }, rng)).toBeNull()
    // An opening that floods the whole board is too generous.
    expect(attempt({ w: 4, h: 4, m: 1, twist: 'classic' }, rng)).toBeNull()
    // Grades outside the asked range are turned down.
    let tooEasy = 0
    for (let t = 0; t < 50; t++) if (attempt({ w: 5, h: 5, m: 4, twist: 'classic', minGrade: 4 }, rng) === null) tooEasy++
    expect(tooEasy).toBe(50)
  })
})

describe('scoring', () => {
  it('3 stars with no wrong digs, one fewer each, never below 1, capped at 2 by a guess or the last hint', () => {
    expect([0, 1, 2, 3, 9].map(n => starsFor(n, false))).toEqual([3, 2, 1, 1, 1])
    expect([0, 1, 2].map(n => starsFor(n, true))).toEqual([2, 2, 1])
    expect(HEARTS).toBe(3)
  })

  it('XP is 30, plus 0/30/70 by level, plus 20 for 3 stars', () => {
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 80, 120])
    expect(LEVELS.map(l => xpForBoard(l, 2))).toEqual([30, 60, 100])
  })

  it('tags a board by level and twist; Easy is always plain', () => {
    expect(levelKey('Hard', 'touch')).toBe('mines:Hard:touch')
    expect(levelKey('Easy', 'touch')).toBe('mines:Easy:classic')
    expect(levelKey('Medium')).toBe('mines:Medium:classic')
  })
})
