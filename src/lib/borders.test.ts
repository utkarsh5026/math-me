import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { atlas, berryCount, canTrade, cellsOf, cutOff, generate, groups, isWin, LEVELS, levelKey, needOf, nextTo, partners, RULES, solve, starsFor, swap, tally, waste, wasted, wasteful, won, xpForBoard, type Board } from './borders'

// The rules again, written with rows and columns and a flood of its own, so
// nothing here leans on the code it checks.
type Grid = number[][]
const grid = (map: readonly number[]): Grid => { const n = Math.sqrt(map.length); return Array.from({ length: n }, (_, r) => map.slice(r * n, r * n + n)) }
/** Whether every area is one piece of n squares. */
function sound(map: readonly number[]): boolean {
  const g = grid(map), n = g.length
  for (let a = 0; a < n; a++) {
    let first: [number, number] | null = null, size = 0
    g.forEach((row, r) => row.forEach((x, c) => { if (x === a) { size++; first ??= [r, c] } }))
    if (size !== n) return false
    const seen = new Set<string>(), walk = (r: number, c: number) => { if (g[r]?.[c] !== a || seen.has(`${r},${c}`)) return; seen.add(`${r},${c}`); walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1) }
    walk(first![0], first![1])
    if (seen.size !== n) return false
  }
  return true
}
/** The same map whatever its areas are called: numbered in the order they turn up. */
const plain = (map: readonly number[]) => { const names = new Map<number, number>(); return map.map(a => { if (!names.has(a)) names.set(a, names.size); return names.get(a)! }).join('') }
const beats = (votes: readonly boolean[], map: readonly number[]) => {
  const n = Math.sqrt(map.length), score = new Map<number, number>()
  map.forEach((a, c) => score.set(a, (score.get(a) ?? 0) + (votes[c] ? 1 : -1)))
  return [...score.values()].filter(s => s > 0).length > n / 2
}
/** Every map one trade away, by trying every pair of squares. */
const trades = (map: readonly number[]) => { const out: number[][] = []; for (let a = 0; a < map.length; a++) for (let b = a + 1; b < map.length; b++) if (map[a] !== map[b]) { const m = [...map]; [m[a], m[b]] = [m[b], m[a]]; if (sound(m)) out.push(m) } return out }
/** Par by plain breadth-first search over those. */
function brute(votes: readonly boolean[], map: readonly number[], limit: number): number | null {
  let edge = [[...map]], seen = new Set([plain(map)])
  for (let d = 0; d <= limit; d++) {
    if (edge.some(m => beats(votes, m))) return d
    const next: number[][] = []
    for (const m of edge) for (const t of trades(m)) { const k = plain(t); if (!seen.has(k)) { seen.add(k); next.push(t) } }
    edge = next
  }
  return null
}
const mapOf = (n: number, i: number) => Array.from({ length: n * n }, (_, c) => atlas(n).maps[i].findIndex(a => a & (1 << c)))
const many = (count: number, each: (b: Board, seed: number) => void) => { for (let s = 0; s < count; s++) each(generate(LEVELS[s % 4], seeded(s + 1)), s) }

describe('Borders: the maps', () => {
  it('knows every way to cut a cake: 10 maps of 3 × 3 and 4,006 of 5 × 5, all sound and all different', () => {
    for (const [n, count] of [[3, 10], [5, 4006]] as const) {
      const all = atlas(n).maps.map((_, i) => mapOf(n, i))
      expect(all).toHaveLength(count)
      expect(new Set(all.map(plain)).size).toBe(count)
      expect(all.every(sound)).toBe(true)
    }
  })
  it('joins two maps exactly when a trade turns one into the other', () => {
    for (const n of [3, 5]) {
      const { maps, near } = atlas(n), step = n === 3 ? 1 : 57
      for (let i = 0; i < maps.length; i += step) {
        const want = new Set(trades(mapOf(n, i)).map(plain)), got = near[i].map(j => plain(mapOf(n, j)))
        expect(new Set(got).size).toBe(got.length)
        expect(new Set(got)).toEqual(want)
      }
    }
  })
  it('can reach every map from any other, so no trade is ever a dead end', () => {
    for (const n of [3, 5]) { const { near, maps } = atlas(n), seen = new Set([0]); for (const i of seen) near[i].forEach(j => seen.add(j)); expect(seen.size).toBe(maps.length) }
  })
})

describe('Borders: trading', () => {
  it('allows a trade exactly when both areas stay in one piece, and names the squares that would come loose', () => {
    many(16, b => {
      for (let a = 0; a < b.n * b.n; a++) {
        const ok = partners(b.start, a)
        for (let c = 0; c < b.n * b.n; c++) {
          const legal = b.start[a] !== b.start[c] && sound(swap(b.start, a, c))
          expect(canTrade(b.start, a, c)).toBe(legal); expect(ok.includes(c)).toBe(legal)
          if (b.start[a] !== b.start[c]) expect(cutOff(b.start, a, c).length > 0).toBe(!legal)
        }
      }
    })
  })
  it('says which square is cut off', () => {
    // Three rows. Giving away the middle of the top row leaves its ends apart.
    expect(cutOff([0, 0, 0, 1, 1, 1, 2, 2, 2], 1, 7)).toHaveLength(4)
    expect(cutOff([0, 0, 0, 1, 1, 1, 2, 2, 2], 2, 3)).toEqual([])
    expect(canTrade([0, 0, 0, 1, 1, 1, 2, 2, 2], 0, 1)).toBe(false)
  })
  it('knows what is next to what', () => {
    expect(nextTo(0, 3).sort()).toEqual([1, 3]); expect(nextTo(4, 3).sort()).toEqual([1, 3, 5, 7]); expect(nextTo(5, 3).sort()).toEqual([2, 4, 8])
  })
  it('counts votes and winners', () => {
    const votes = [...'110100001'].map(x => x === '1'), map = [0, 0, 0, 1, 1, 1, 2, 2, 2]
    expect(tally(votes, map)).toEqual([2, 1, 1]); expect(won(votes, map)).toEqual([0]); expect(isWin(votes, map)).toBe(false); expect(berryCount(votes)).toBe(4)
    expect(cellsOf(map, 1)).toEqual([3, 4, 5]); expect(needOf(3)).toBe(2); expect(needOf(5)).toBe(3)
  })
})

describe('Borders: par', () => {
  it('matches trying every trade, on every map of every 3 × 3 cake with four berries', () => {
    for (let v = 0; v < 512; v++) {
      const votes = Array.from({ length: 9 }, (_, c) => !!(v & (1 << c)))
      if (berryCount(votes) !== 4) continue
      for (let i = 0; i < 10; i++) expect(solve(votes, mapOf(3, i))?.par ?? null).toBe(brute(votes, mapOf(3, i), 10))
    }
  })
  it('matches trying every trade on dealt 5 × 5 cakes', () => {
    for (let s = 0; s < 14; s++) { const b = generate(s % 2 ? 'Easy' : 'Medium', seeded(s + 90), true); expect(brute(b.votes, b.start, 4)).toBe(b.par) }
  })
  it('gives a first trade that is legal and brings the win one nearer, all the way', () => {
    many(40, b => {
      let map: readonly number[] = b.start, left = b.par
      if (left === null) { expect(solve(b.votes, map)).toBeNull(); return }
      for (; left > 0; left--) {
        const s = solve(b.votes, map)!
        expect(s.par).toBe(left); expect(canTrade(map, ...s.first!)).toBe(true)
        map = swap(map, ...s.first!)
      }
      expect(solve(b.votes, map)).toEqual({ par: 0, first: null }); expect(isWin(b.votes, map)).toBe(true); expect(beats(b.votes, map)).toBe(true)
    })
  })
})

describe('Borders: dealing', () => {
  it('deals fair cakes at every level: sizes, crowds, par, and a start berries are losing', () => {
    many(120, b => {
      const R = RULES[b.level]
      expect(b.n).toBe(R.n); expect(b.votes).toHaveLength(b.n ** 2); expect(sound(b.start)).toBe(true)
      expect(won(b.votes, b.start).length).toBeLessThanOrEqual(1)
      expect(berryCount(b.votes) * 2).toBeLessThan(b.n ** 2)
      if (b.par === null) expect(berryCount(b.votes)).toBe(8)
      else { expect(R.berries).toContain(berryCount(b.votes)); expect(b.par).toBeGreaterThanOrEqual(R.par[0]); expect(b.par).toBeLessThanOrEqual(R.par[1]) }
    })
  })
  it('deals the impossible only on Medium and Hard, about one time in six, always short of berries', () => {
    const none = { Learn: 0, Easy: 0, Medium: 0, Hard: 0 }
    for (const l of LEVELS) for (let s = 0; s < 150; s++) if (generate(l, seeded(s * 7 + 3)).par === null) none[l]++
    expect(none.Learn + none.Easy).toBe(0)
    for (const l of ['Medium', 'Hard'] as const) { expect(none[l]).toBeGreaterThan(10); expect(none[l]).toBeLessThan(42) }
    const b = generate('Hard', seeded(5), false)
    expect(b.par).toBeNull()
    // No map at all wins it, by the second set of rules.
    expect(atlas(5).maps.some((_, i) => beats(b.votes, mapOf(5, i)))).toBe(false)
  })
  it('deals the same cake for the same seed', () => { expect(generate('Hard', seeded(4))).toEqual(generate('Hard', seeded(4))); expect(generate('Learn').level).toBe('Learn') })
})

describe('Borders: seeing why', () => {
  it('counts the fruit that made no difference', () => {
    expect(waste(3, 5)).toEqual({ berries: 0, blue: 2 }); expect(waste(5, 5)).toEqual({ berries: 2, blue: 0 }); expect(waste(1, 5)).toEqual({ berries: 1, blue: 1 }); expect(waste(0, 3)).toEqual({ berries: 0, blue: 1 })
    many(40, b => {
      const w = wasted(b.votes, b.start), wins = won(b.votes, b.start).length, need = needOf(b.n)
      expect(w.berries).toBe(berryCount(b.votes) - wins * need); expect(w.blue).toBe(b.n ** 2 - berryCount(b.votes) - (b.n - wins) * need)
    })
  })
  it('points at the area where most berries are wasted', () => {
    many(40, b => { const per = tally(b.votes, b.start).map(x => waste(x, b.n).berries); expect(per[wasteful(b.votes, b.start)]).toBe(Math.max(...per)) })
  })
  it('groups the berries, and the last group is short exactly when the cake is impossible by counting', () => {
    many(60, b => {
      const g = groups(b.votes), need = needOf(b.n)
      expect(g).toHaveLength(need); expect(new Set(g.flat()).size).toBe(g.flat().length); expect(g.flat().every(c => b.votes[c])).toBe(true)
      expect(g[need - 1].length < need).toBe(b.par === null)
    })
  })
  it('stars and XP follow the shared rule', () => {
    expect([starsFor(3, 3, false), starsFor(5, 3, false), starsFor(6, 3, false), starsFor(3, 3, true), starsFor(0, null, false)]).toEqual([3, 2, 1, 2, 3])
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 70, 90, 125]); expect(levelKey('Hard')).toBe('borders:Hard')
  })
})
