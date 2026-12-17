import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  allShut, fresh, generate, HEARTS, levelKey, LEVELS, makeSolver, makeVault, pairsFor, RULES, spend, starsFor, studyMs, tryPair, USES, whyStuck, xpForVault,
  type Move, type Uses,
} from './keys'

// The solver is checked against a plain brute force that knows nothing of it:
// try every pair of keys on every lock, and count each key's uses.

/** Every way to give each lock in `shut` a pair adding up to it, ignoring uses. */
function* assignments(keys: readonly number[], locks: readonly number[], shut: readonly number[]): Generator<[number, number][]> {
  if (shut.length === 0) { yield []; return }
  const [l, ...rest] = shut
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    if (keys[i] + keys[j] !== locks[l]) continue
    for (const more of assignments(keys, locks, rest)) yield [[i, j], ...more]
  }
}

/** Whether some assignment uses no key more often than it has uses left. */
function bruteOpens(keys: readonly number[], locks: readonly number[], uses: Uses, shut: readonly number[]): boolean {
  for (const a of assignments(keys, locks, shut)) {
    const used = keys.map(() => 0)
    for (const [i, j] of a) { used[i]++; used[j]++ }
    if (used.every((u, k) => u <= uses[k])) return true
  }
  return false
}

/** Checks a plan by hand: every lock once, each pair adds up, and no key is used past its uses. */
function planWorks(keys: readonly number[], locks: readonly number[], uses: Uses, shut: readonly number[], plan: readonly Move[]): boolean {
  if ([...plan.map(m => m.lock)].sort().join() !== [...shut].sort().join()) return false
  const used = keys.map(() => 0)
  for (const { lock, pair: [i, j] } of plan) {
    if (i === j || keys[i] + keys[j] !== locks[lock]) return false
    used[i]++; used[j]++
  }
  return used.every((u, k) => u <= uses[k])
}

/** The example from the roadmap: 12 = 3 + 9 looks natural, but then 8 and 10 both need the 3. */
const K = [3, 5, 7, 9], L = [8, 10, 12]

describe('Keys rules', () => {
  it('finds the pairs that add up, among keys with a use left', () => {
    expect(pairsFor(K, fresh(K), 12)).toEqual([[0, 3], [1, 2]])
    expect(pairsFor(K, [0, 2, 2, 2], 12)).toEqual([[1, 2]])
    expect(pairsFor(K, fresh(K), 13)).toEqual([])
    expect(fresh(K)).toEqual([USES, USES, USES, USES])
    expect(allShut(L)).toEqual([0, 1, 2])
  })

  it('spends one use from each key of a pair, and nothing else', () => {
    expect(spend([2, 2, 2, 2], [0, 3])).toEqual([1, 2, 2, 1])
    expect(spend([1, 2, 1, 1], [0, 2])).toEqual([0, 2, 0, 1])
  })

  it('says whether a pair opens a lock, or is too high or too low', () => {
    expect(tryPair(K, 8, [0, 1])).toBe('open')
    expect(tryPair(K, 8, [0, 3])).toBe('high')
    expect(tryPair(K, 12, [0, 1])).toBe('low')
  })

  it('works out the roadmap example: 3 + 9 for 12 is the trap, 5 + 7 is safe', () => {
    const s = makeSolver(K, L)
    expect(planWorks(K, L, fresh(K), allShut(L), s.solve(fresh(K), allShut(L))!)).toBe(true)
    expect(s.solve(spend(fresh(K), [0, 3]), [0, 1])).toBeNull()
    expect(s.solve(spend(fresh(K), [1, 2]), [0, 1])).not.toBeNull()
    // By hand: of the 4 right first moves (8 = 3+5, 10 = 3+7, 12 = 3+9, 12 = 5+7), 12 = 3+9 always gets stuck,
    // 8 or 10 first gets stuck 1 time in 3 (12 = 3+9 is one of the three right moves left), and 5+7 never does.
    expect(s.deadRate(fresh(K), allShut(L))).toBeCloseTo((1 + 1 / 3 + 1 / 3 + 0) / 4, 12)
    expect(s.deadRate(fresh(K), [])).toBe(0)
  })

  it('matches a brute force on thousands of random small vaults, and every plan it gives works', () => {
    const rng = seeded(7)
    let open = 0, shut = 0
    for (let n = 0; n < 3000; n++) {
      const k = 3 + Math.floor(rng() * 4)
      const keys = Array.from({ length: k }, () => 1 + Math.floor(rng() * 9))
      const locks = Array.from({ length: 1 + Math.floor(rng() * 4) }, () => 3 + Math.floor(rng() * 15))
      const uses = keys.map(() => Math.floor(rng() * 3))
      const s = makeSolver(keys, locks)
      const plan = s.solve(uses, allShut(locks))
      expect(plan !== null, JSON.stringify({ keys, locks, uses })).toBe(bruteOpens(keys, locks, uses, allShut(locks)))
      if (plan) { open++; expect(planWorks(keys, locks, uses, allShut(locks), plan)).toBe(true) } else shut++
      // The trap rate is a chance, and it is 1 exactly when no right move is left anywhere.
      const d = s.deadRate(uses, allShut(locks))
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(1)
      if (!plan) expect(d).toBe(1)
    }
    // Both answers come up often, so the check means something.
    expect(open).toBeGreaterThan(100)
    expect(shut).toBeGreaterThan(100)
  })

  it('says why a vault is stuck: a lock no pair fits, a key two locks fight over, or something subtler', () => {
    // 8 = 3+5, then 12 = 3+9: the 3 is worn out, and 10 needed 3 + 7.
    expect(whyStuck(K, L, spend(spend(fresh(K), [0, 1]), [0, 3]), [1])).toEqual({ kind: 'none', lock: 1, need: [0, 2], worn: 0 })
    // 12 = 3+9 first: 8 and 10 both need the 3, which has one use left.
    expect(whyStuck(K, L, spend(fresh(K), [0, 3]), [0, 1])).toEqual({ kind: 'clash', locks: [0, 1], key: 0, left: 1 })
    // A lock no two keys could ever make.
    expect(whyStuck(K, [99], fresh(K), [0])).toEqual({ kind: 'none', lock: 0, need: null, worn: null })
    // Both keys of the only pair have uses left elsewhere but none here: the second key is the worn one.
    expect(whyStuck(K, [8], [1, 0, 2, 2], [0])).toEqual({ kind: 'none', lock: 0, need: [0, 1], worn: 1 })
    // 3 = 2+1 needs both its keys, and 9 can only be 2+7 or 8+1: each takes one of them. Stuck, but no single lock or key shows it.
    const keys = [2, 8, 1, 7], locks = [9, 3], uses = [1, 2, 1, 1]
    expect(makeSolver(keys, locks).solve(uses, allShut(locks))).toBeNull()
    expect(whyStuck(keys, locks, uses, allShut(locks))).toEqual({ kind: 'other' })
  })
})

describe('Keys vaults', () => {
  it('every level deals the right size, different numbers in range, and a vault that opens', () => {
    for (const level of LEVELS) {
      const r = RULES[level]
      for (let seed = 1; seed <= 150; seed++) {
        const v = generate(level, seeded(seed))
        expect(v.keys).toHaveLength(r.keys)
        expect(v.locks).toHaveLength(r.locks)
        expect(new Set(v.keys).size).toBe(r.keys)
        expect(new Set(v.locks).size).toBe(r.locks)
        expect(v.keys.every(k => k >= r.lo && k <= r.hi)).toBe(true)
        expect([...v.locks]).toEqual([...v.locks].sort((a, b) => a - b))
        expect(bruteOpens(v.keys, v.locks, fresh(v.keys), allShut(v.locks)), `${level} ${seed}`).toBe(true)
        // Its trap rate is in the level's band, and is the solver's own answer.
        expect(v.dead).toBeGreaterThanOrEqual(r.dead[0])
        expect(v.dead).toBeLessThanOrEqual(r.dead[1])
        expect(v.dead).toBe(makeSolver(v.keys, v.locks).deadRate(fresh(v.keys), allShut(v.locks)))
      }
    }
  })

  it('Easy has no traps: every order of right pairs opens it', () => {
    // Walk every right move from every reachable state: none leads to a dead end.
    for (let seed = 1; seed <= 60; seed++) {
      const v = generate('Easy', seeded(seed))
      const walk = (uses: Uses, shut: number[]): void => {
        if (shut.length) expect(bruteOpens(v.keys, v.locks, uses, shut)).toBe(true)
        for (const l of shut) for (const p of pairsFor(v.keys, uses, v.locks[l])) walk(spend(uses, p), shut.filter(x => x !== l))
      }
      walk(fresh(v.keys), allShut(v.locks))
    }
  })

  it('Normal and Hard have traps, and Hard has more', () => {
    const mean = (level: 'Normal' | 'Hard') => Array.from({ length: 60 }, (_, i) => generate(level, seeded(i + 1)).dead).reduce((a, b) => a + b) / 60
    expect(mean('Normal')).toBeGreaterThan(0.1)
    expect(mean('Hard')).toBeGreaterThan(mean('Normal'))
  })

  it('a fixed seed gives a fixed vault', () => {
    expect(generate('Normal', seeded(42))).toEqual(generate('Normal', seeded(42)))
    const v = generate('Normal', seeded(42))
    expect([v.keys, v.locks]).toEqual([[4, 8, 12, 10, 2], [12, 14, 16]])
    expect(v.dead).toBeCloseTo(2 / 15, 12)
  })

  it('settles for the closest vault when none fits the band, and refuses a size that can\'t be dealt', () => {
    const v = makeVault({ keys: 5, locks: 3, lo: 1, hi: 12, dead: [2, 2] }, seeded(3))
    expect(v.keys).toHaveLength(5)
    expect(bruteOpens(v.keys, v.locks, fresh(v.keys), allShut(v.locks))).toBe(true)
    expect(() => makeVault({ keys: 2, locks: 3, lo: 1, hi: 2, dead: [0, 1] }, seeded(1))).toThrow()
    expect(generate('Easy').keys).toHaveLength(RULES.Easy.keys)
  })
})

describe('Keys scoring', () => {
  it('shows the numbers longer for more keys', () => {
    expect(studyMs(4)).toBe(5100)
    expect(studyMs(6)).toBe(6900)
  })

  it('gives 3 stars for no slips, one fewer per slip, never below 1', () => {
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 1, 1, 1])
    expect(HEARTS).toBe(3)
  })

  it('gives more XP for harder levels and for 3 stars', () => {
    expect(xpForVault('Easy', 1)).toBe(30)
    expect(xpForVault('Easy', 3)).toBe(50)
    expect(xpForVault('Normal', 2)).toBe(60)
    expect(xpForVault('Hard', 3)).toBe(120)
    expect(levelKey('Hard')).toBe('keys:Hard')
  })
})
