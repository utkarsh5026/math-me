import { describe, expect, it } from 'vitest'
import { aliveWorlds, allowed, answer, codeOf, codesLeft, digits, fair, FAMILIES, generate, LEVELS, levelKey, RULES, rulesLeft, solver, starsFor, whoSaysNo, withoutEach, worldsOf, xpForBoard, type Asked, type Board } from './code'
import { seeded } from './rng'

/**
 * A plain model to check against: the minimax over every question, with no
 * memo, no de-duplication and no shortcuts. Worst case questions to know the code.
 */
function brute(b: Pick<Board, 'fams' | 'worlds'>, s: number[], d: number): boolean {
  if (new Set(s.map(i => b.worlds[i].code)).size === 1) return true
  if (d === 0) return false
  for (let j = 0; j < b.fams.length; j++) for (let t = 0; t < 125; t++) {
    const a = s.filter(i => answer(b.fams[j], b.worlds[i].rules[j], t)), n = s.filter(i => !answer(b.fams[j], b.worlds[i].rules[j], t))
    if (a.length && n.length && brute(b, a, d - 1) && brute(b, n, d - 1)) return true
  }
  return false
}
const bruteFair = (fams: number[], rules: number[]) => {
  const fits = (skip: number) => Array.from({ length: 125 }, (_, t) => t).filter(t => fams.every((f, j) => j === skip || FAMILIES[f].of(digits(t)) === rules[j])).length
  return fits(-1) === 1 && fams.every((_, j) => fits(j) > 1)
}

describe('code', () => {
  it('codes and digits go both ways', () => {
    expect(digits(0)).toEqual([1, 1, 1])
    expect(digits(124)).toEqual([5, 5, 5])
    expect(digits(codeOf([3, 1, 4]))).toEqual([3, 1, 4])
    for (let t = 0; t < 125; t++) expect(codeOf(digits(t))).toBe(t)
  })

  it('every topic splits all 125 codes, and every rule fits some code', () => {
    for (const f of FAMILIES) {
      const counts = f.rules.map(() => 0)
      for (let t = 0; t < 125; t++) counts[f.of(digits(t))]++
      expect(counts.every(c => c > 0)).toBe(true)
      expect(counts.reduce((a, c) => a + c, 0)).toBe(125)
    }
    expect(new Set(FAMILIES.map(f => f.id)).size).toBe(FAMILIES.length)
    const at = (id: string) => FAMILIES.find(f => f.id === id)!
    expect(at('rep').of([2, 2, 2])).toBe(2)
    expect(at('rep').of([2, 3, 2])).toBe(1)
    expect(at('big').of([5, 5, 1])).toBe(3)
    expect(at('big').of([1, 5, 2])).toBe(1)
    expect(at('ones').of([1, 1, 1])).toBe(2)
    expect(at('evens').of([2, 4, 1])).toBe(2)
    expect(at('sum9').of([3, 3, 3])).toBe(1)
    expect(at('cmp02').of([4, 1, 2])).toBe(2)
  })

  it('the two promises match a plain count over all codes', () => {
    const rng = seeded(3)
    for (let k = 0; k < 400; k++) {
      const fams = FAMILIES.map((_, i) => i).sort(() => rng() - 0.5).slice(0, 3 + (k % 3))
      const rules = fams.map(f => Math.floor(rng() * FAMILIES[f].rules.length))
      expect(fair(fams, rules)).toBe(bruteFair(fams, rules))
      expect(allowed(fams, rules).every(t => fams.every((f, j) => answer(f, rules[j], t)))).toBe(true)
    }
  })

  it('every world keeps both promises, gives its one code, and none are missed', () => {
    const fams = [0, 4, 7, 10]
    const ws = worldsOf(fams)
    let count = 0
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) for (let d = 0; d < 4; d++) if (bruteFair(fams, [a, b, c, d])) count++
    expect(ws.length).toBe(count)
    for (const w of ws) expect(allowed(fams, w.rules)).toEqual([w.code])
  })

  it('par matches the plain minimax, and the hint finishes within it', () => {
    const rng = seeded(8)
    for (let k = 0; k < 6; k++) {
      const b = generate('Easy', rng), all = b.worlds.map((_, i) => i)
      expect(brute(b, all, b.par)).toBe(true)
      expect(brute(b, all, b.par - 1)).toBe(false)
      const { best, parOf } = solver(b)
      expect(parOf(all)).toBe(b.par)
      const q = best(all)!
      expect(q.left).toBe(b.par)
      const yes = all.filter(i => answer(b.fams[q.owl], b.worlds[i].rules[q.owl], q.code))
      const no = all.filter(i => !yes.includes(i))
      expect(Math.max(parOf(yes), parOf(no))).toBeLessThanOrEqual(b.par - 1)
    }
  }, 30_000) // a full minimax on six boards; slow CI runners with coverage need more than the 5s default

  it('answers narrow the worlds, and the hint has nothing to say once the code is known', () => {
    const b = generate('Medium', seeded(21))
    const asked: Asked[] = []
    const { best } = solver(b)
    for (let guard = 0; guard < 10; guard++) {
      const alive = aliveWorlds(b, asked)
      expect(alive.some(i => b.worlds[i].code === b.secret)).toBe(true)
      const q = best(alive)
      if (!q) break
      asked.push({ owl: q.owl, code: q.code, yes: answer(b.fams[q.owl], b.truth[q.owl], q.code) })
    }
    expect(asked.length).toBeLessThanOrEqual(b.par)
    expect(codesLeft(b, asked)).toEqual([b.secret])
    expect(best(aliveWorlds(b, asked))).toBeNull()
    const left = rulesLeft(b, asked)
    left.forEach((s, j) => expect(s.has(b.truth[j])).toBe(true))
    expect(codesLeft(b, []).length).toBe(b.codes)
  })

  it('every level deals fair boards in its range', () => {
    const rng = seeded(1)
    for (const level of LEVELS) {
      const R = RULES[level]
      let prev: Board | undefined
      for (let k = 0; k < 4; k++) {
        const b = generate(level, rng, prev)
        expect(b.fams.length).toBe(R.owls)
        expect(b.fams.every(f => R.pool(FAMILIES[f]))).toBe(true)
        expect(b.fams.filter(f => FAMILIES[f].tricky).length).toBeGreaterThanOrEqual(R.tricky)
        expect(fair(b.fams, b.truth)).toBe(true)
        expect(allowed(b.fams, b.truth)).toEqual([b.secret])
        expect(b.par).toBeGreaterThanOrEqual(R.par[0])
        expect(b.par).toBeLessThanOrEqual(R.par[1])
        expect(b.codes).toBeGreaterThanOrEqual(R.codes[0])
        expect(b.codes).toBeLessThanOrEqual(R.codes[1])
        expect(b.par).toBeGreaterThanOrEqual(Math.ceil(Math.log2(b.codes)))
        expect(b.worlds.some(w => w.code === b.secret && w.rules.join() === b.truth.join())).toBe(true)
        if (prev) expect(b.secret === prev.secret && b.fams.join() === prev.fams.join()).toBe(false)
        expect(whoSaysNo(b, b.secret)).toBe(-1)
        const wrong = (b.secret + 1) % 125, j = whoSaysNo(b, wrong)
        expect(answer(b.fams[j], b.truth[j], wrong)).toBe(false)
        expect(withoutEach(b).every(n => n > 1)).toBe(true)
        prev = b
      }
    }
  })

  it('the same seed deals the same board, and avoid skips a repeat', () => {
    const a = generate('Easy', seeded(99)), b = generate('Easy', seeded(99))
    expect(b).toEqual(a)
    const c = generate('Easy', seeded(99), a)
    expect(c.secret === a.secret && c.fams.join() === a.fams.join()).toBe(false)
  })

  it('stars, XP and tags', () => {
    expect(starsFor(3, 3, false)).toBe(3)
    expect(starsFor(2, 3, false)).toBe(3)
    expect(starsFor(5, 3, false)).toBe(2)
    expect(starsFor(6, 3, false)).toBe(1)
    expect(starsFor(3, 3, true)).toBe(2)
    expect(starsFor(9, 3, true)).toBe(1)
    expect(xpForBoard('Easy', 2)).toBe(30)
    expect(xpForBoard('Medium', 3)).toBe(80)
    expect(xpForBoard('Hard', 1)).toBe(100)
    expect(levelKey('Hard')).toBe('code:Hard')
  })
})
