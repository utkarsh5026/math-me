import { int, shuffle, type Rng } from './rng'
import { boardXp, type Stars } from './puzzle'

/**
 * Keys: a memory puzzle with sums. A row of keys shows its numbers for a few
 * seconds, then the keys flip face down and only their pictures stay. Open
 * every lock with two keys whose numbers add up to it. Each key works twice,
 * so a key that two locks need can't also go on a third: plan which pairs to
 * spend. A wrong pair says "too high" or "too low" and costs a heart, never a
 * key.
 *
 * Fair by construction: every vault is built from a real plan, so it can
 * always be opened, and the exact solver checks the vault again after every
 * lock. If a move leaves no way to open the rest, the game says so at once,
 * says why with whyStuck, and offers to take that move back with a pair that
 * works. A dead end is a planning slip to learn from, not a loss.
 *
 * Gentle on purpose: Easy vaults have no traps at all (no order of right pairs
 * gets stuck). Normal vaults keep the chance that right pairs picked at random
 * get stuck between 10% and 40%, Hard between 35% and 80%, worked out exactly
 * by deadRate.
 */

export const LEVELS = ['Easy', 'Normal', 'Hard'] as const
export type Level = (typeof LEVELS)[number]

/** A vault's size: keys (different numbers in lo..hi), locks (different sums), and the band its trap rate must fall in. */
export type Size = { keys: number; locks: number; lo: number; hi: number; dead: readonly [number, number] }

export const RULES: Record<Level, Size> = {
  Easy: { keys: 4, locks: 2, lo: 1, hi: 9, dead: [0, 0] },
  Normal: { keys: 5, locks: 3, lo: 1, hi: 12, dead: [0.1, 0.4] },
  Hard: { keys: 6, locks: 4, lo: 2, hi: 15, dead: [0.35, 0.8] },
}

/** How many times a key works before it wears out. */
export const USES = 2
/** Hearts per vault: each wrong pair costs one, and the vault ends when they run out. */
export const HEARTS = 3
/** How many vaults the maker tries before settling for the one whose trap rate is closest to the band. */
export const TRIES = 400

/** Uses left on each key: USES when new, 0 when worn out. */
export type Uses = readonly number[]
/** Two keys by index, the lower first. */
export type Pair = readonly [number, number]
export type Move = { lock: number; pair: Pair }
export interface Vault { keys: number[]; locks: number[]; dead: number }

/** Every key new. */
export const fresh = (keys: readonly number[]): number[] => keys.map(() => USES)
/** Every lock shut. */
export const allShut = (locks: readonly number[]): number[] => locks.map((_, l) => l)

/** Pairs of keys with a use left whose numbers add up to `target`. */
export function pairsFor(keys: readonly number[], uses: Uses, target: number): Pair[] {
  const out: Pair[] = []
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++)
    if (uses[i] > 0 && uses[j] > 0 && keys[i] + keys[j] === target) out.push([i, j])
  return out
}

/** The uses after a pair opens a lock: one less on each of its two keys. */
export const spend = (uses: Uses, [i, j]: Pair): number[] => uses.map((u, k) => (k === i || k === j ? u - 1 : u))

/** What trying two keys on a lock does: it opens, or their sum is too high or too low. */
export function tryPair(keys: readonly number[], target: number, [i, j]: Pair): 'open' | 'high' | 'low' {
  const sum = keys[i] + keys[j]
  return sum === target ? 'open' : sum > target ? 'high' : 'low'
}

/**
 * The exact solver for one vault. `shut` lists the locks still shut. Locks can
 * be opened in any order, so `solve` tries every pair for the first shut lock
 * and recurses, memoized on uses and shut locks, and returns one plan or null.
 * `deadRate` is the exact chance of getting stuck when every move is a right
 * pair, picked at random among all the right pairs for every shut lock: 0
 * means the vault has no traps.
 */
export function makeSolver(keys: readonly number[], locks: readonly number[]) {
  const memo = new Map<string, Move[] | null>()
  const idOf = (uses: Uses, shut: readonly number[]) => uses.join('') + '|' + shut.join(',')
  const solve = (uses: Uses, shut: readonly number[]): Move[] | null => {
    if (shut.length === 0) return []
    const id = idOf(uses, shut)
    const hit = memo.get(id)
    if (hit !== undefined) return hit
    let res: Move[] | null = null
    const [l, ...rest] = shut
    for (const p of pairsFor(keys, uses, locks[l])) {
      const sub = solve(spend(uses, p), rest)
      if (sub) { res = [{ lock: l, pair: p }, ...sub]; break }
    }
    memo.set(id, res)
    return res
  }
  const deadMemo = new Map<string, number>()
  const deadRate = (uses: Uses, shut: readonly number[]): number => {
    if (shut.length === 0) return 0
    const id = idOf(uses, shut)
    const hit = deadMemo.get(id)
    if (hit !== undefined) return hit
    const moves = shut.flatMap(l => pairsFor(keys, uses, locks[l]).map(pair => ({ lock: l, pair })))
    const r = moves.length === 0 ? 1 : moves.reduce((s, m) => s + deadRate(spend(uses, m.pair), shut.filter(x => x !== m.lock)), 0) / moves.length
    deadMemo.set(id, r)
    return r
  }
  return { solve, deadRate }
}

/** Why a vault is stuck, told only with what the player can see. */
export type Stuck =
  /** No two keys left add up to this lock. `need` is a pair that would, `worn` the key of it that is worn out. */
  | { kind: 'none'; lock: number; need: Pair | null; worn: number | null }
  /** These locks can each only be opened with one key, which hasn't enough uses left for all of them. */
  | { kind: 'clash'; locks: number[]; key: number; left: number }
  /** Stuck in a way that takes more than one lock to see. */
  | { kind: 'other' }

export function whyStuck(keys: readonly number[], locks: readonly number[], uses: Uses, shut: readonly number[]): Stuck {
  for (const l of shut) {
    if (pairsFor(keys, uses, locks[l]).length === 0) {
      const need = pairsFor(keys, fresh(keys), locks[l])[0] ?? null
      const worn = need ? (uses[need[0]] === 0 ? need[0] : uses[need[1]] === 0 ? need[1] : null) : null
      return { kind: 'none', lock: l, need, worn }
    }
  }
  for (let k = 0; k < keys.length; k++) {
    const needK = shut.filter(l => pairsFor(keys, uses, locks[l]).every(p => p[0] === k || p[1] === k))
    if (needK.length > uses[k]) return { kind: 'clash', locks: needK, key: k, left: uses[k] }
  }
  return { kind: 'other' }
}

/**
 * A vault of the given size, built from a real plan so it can always be
 * opened: deal different key numbers, then spend random pairs (each key at
 * most USES times) whose sums are all different. A vault is kept when its
 * trap rate is inside `size.dead`; otherwise, after TRIES vaults, the one
 * closest to the band. Locks are sorted, smallest first.
 */
export function makeVault(size: Size, rng: Rng = Math.random): Vault {
  let best: { v: Vault; gap: number } | null = null
  for (let tries = 0; tries < TRIES; tries++) {
    const keys = shuffle(rng, Array.from({ length: size.hi - size.lo + 1 }, (_, i) => size.lo + i)).slice(0, size.keys)
    const uses = fresh(keys)
    const locks: number[] = []
    for (let g = 0; g < 50 && locks.length < size.locks; g++) {
      const i = int(rng, 0, keys.length - 1), j = int(rng, 0, keys.length - 1)
      if (i === j || uses[i] === 0 || uses[j] === 0 || locks.includes(keys[i] + keys[j])) continue
      uses[i]--; uses[j]--; locks.push(keys[i] + keys[j])
    }
    if (locks.length < size.locks) continue
    locks.sort((a, b) => a - b)
    const dead = makeSolver(keys, locks).deadRate(fresh(keys), allShut(locks))
    const v = { keys, locks, dead }
    const [a, b] = size.dead
    if (dead >= a && dead <= b) return v
    const gap = dead < a ? a - dead : dead - b
    if (!best || gap < best.gap) best = { v, gap }
  }
  if (!best) throw new Error(`no vault of ${size.keys} keys holds ${size.locks} different sums`)
  return best.v
}

export const generate = (level: Level, rng: Rng = Math.random) => makeVault(RULES[level], rng)

/** How long the numbers show before the keys flip: 1.5 s plus 0.9 s a key. */
export const studyMs = (keys: number) => 1500 + 900 * keys

/** Stars for an opened vault: 3 with no slips, one fewer per wrong pair or take-back, never below 1. */
export const starsFor = (slips: number): Stars => Math.max(1, 3 - slips) as Stars

const LEVEL_XP: Record<Level, number> = { Easy: 0, Normal: 30, Hard: 70 }
export const xpForVault = (level: Level, stars: number) => boardXp(LEVEL_XP[level], stars)

export const levelKey = (level: Level) => `keys:${level}`
