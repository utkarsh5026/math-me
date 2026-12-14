import { describe, expect, it } from 'vitest'
import { adjacency, candidates, generate, hintTap, layout, LEVELS, levelKey, randomGraph, RULES, solve, solved, starsFor, tap, total, xpForBoard, type Board } from './dollar'
import { seeded } from './rng'

/**
 * Checks against a model that knows nothing of tap counts or the Laplacian:
 * a breadth-first search that plays real taps one at a time, giving $1 along
 * each line, and stops at the first board with nobody in debt.
 */
function fewestTaps(money: readonly number[], edges: readonly (readonly [number, number])[], max: number): number | null {
  const give = (m: number[], v: number) => {
    const out = m.slice()
    for (const [a, b] of edges) { if (a === v) { out[a]--; out[b]++ } else if (b === v) { out[b]--; out[a]++ } }
    return out
  }
  let frontier = [money.slice()]
  const seen = new Set([money.join()])
  for (let d = 0; d <= max; d++) {
    if (frontier.some(m => m.every(x => x >= 0))) return d
    const next: number[][] = []
    for (const m of frontier) for (let v = 0; v < m.length; v++) {
      const t = give(m, v), k = t.join()
      if (!seen.has(k)) { seen.add(k); next.push(t) }
    }
    frontier = next
  }
  return null
}

const connected = (n: number, edges: readonly (readonly [number, number])[]) => {
  const seen = new Set([0]), stack = [0]
  while (stack.length) { const v = stack.pop()!; for (const [a, b] of edges) for (const [x, y] of [[a, b], [b, a]]) if (x === v && !seen.has(y)) { seen.add(y); stack.push(y) } }
  return seen.size === n
}

describe('dollar game', () => {
  it('a tap gives $1 along each line and keeps the total', () => {
    const adj = adjacency(3, [[0, 1], [1, 2]])
    expect(tap([0, 2, 0], adj, 1)).toEqual([1, 0, 1])
    expect(tap([1, 0, 1], adj, 1, -1)).toEqual([0, 2, 0])
    expect(tap([3, -1, 5], adj, 0, 2)).toEqual([1, 1, 5])
    expect(total(tap([3, -1, 5], adj, 2))).toBe(7)
    expect(solved([0, 1])).toBe(true)
    expect(solved([0, -1])).toBe(false)
  })

  it('lines are only spokes and ring edges, so none cross', () => {
    expect(candidates(5)).toEqual([[0, 1], [1, 2], [0, 2], [2, 3], [0, 3], [3, 4], [0, 4], [1, 4]])
    const pts = layout(7)
    expect(pts[0]).toEqual([50, 49])
    for (const [x, y] of pts.slice(1)) expect(Math.hypot(x - 50, y - 49)).toBeCloseTo(34, 1)
    expect(pts[1]).toEqual([50, 15])
  })

  it('random graphs are connected with exactly the loops asked for', () => {
    const rng = seeded(11)
    for (let t = 0; t < 200; t++) {
      const n = 5 + (t % 3), g = t % 4, edges = randomGraph(n, g, rng)
      expect(edges.length).toBe(n - 1 + g)
      expect(connected(n, edges)).toBe(true)
      expect(new Set(edges.map(e => e.join())).size).toBe(edges.length)
    }
  })

  it('par matches a search over real taps on random small boards', () => {
    const rng = seeded(5)
    for (let t = 0; t < 250; t++) {
      const n = 4 + (t % 3), edges = randomGraph(n, t % 3, rng), adj = adjacency(n, edges)
      const money = Array.from({ length: n }, () => Math.floor(rng() * 9) - 4)
      const s = solve(money, adj, 7), brute = fewestTaps(money, edges, 7)
      expect(s?.par ?? null).toBe(brute)
      if (s) {
        expect(s.sigma.reduce((a, b) => a + b, 0)).toBe(s.par)
        expect(solved(s.sigma.reduce((m, k, v) => tap(m, adj, v, k), money))).toBe(true)
      }
    }
  })

  it('a negative total has no answer, however many taps', () => {
    const adj = adjacency(3, [[0, 1], [1, 2]])
    expect(solve([5, -3, -3], adj)).toBeNull()
    expect(fewestTaps([5, -3, -3], [[0, 1], [1, 2]], 6)).toBeNull()
    expect(solve([0, 0, 0], adj)).toEqual({ par: 0, sigma: [0, 0, 0] })
  })

  it('the order of taps never matters', () => {
    const b = generate('Hard', seeded(3), undefined, false), rng = seeded(4)
    const seq = b.sigma.flatMap((k, v) => Array<number>(k).fill(v))
    for (let t = 0; t < 20; t++) {
      const order = seq.map(v => [rng(), v]).sort((a, c) => a[0] - c[0]).map(x => x[1])
      expect(solved(order.reduce((m, v) => tap(m, b.adj, v), b.money))).toBe(true)
    }
  })

  it('the hint names a villager on a shortest finish', () => {
    const b = generate('Medium', seeded(8), undefined, false)
    const v = hintTap(b.money, b.adj)!
    expect(b.sigma[v]).toBeGreaterThan(0)
    expect(solve(tap(b.money, b.adj, v), b.adj)!.par).toBe(b.par! - 1)
    expect(hintTap([1, 1], adjacency(2, [[0, 1]]))).toBeNull()
    expect(hintTap([-1, -1], adjacency(2, [[0, 1]]))).toBeNull()
  })

  it.each(LEVELS)('every %s board is fair and in range', level => {
    const R = RULES[level], rng = seeded(level.length * 31)
    let imp = 0
    for (let t = 0; t < 120; t++) {
      const b: Board = generate(level, rng)
      expect(b.n).toBe(R.n)
      const g = b.edges.length - b.n + 1
      expect(g).toBeGreaterThanOrEqual(R.genus[0]); expect(g).toBeLessThanOrEqual(R.genus[1])
      expect(connected(b.n, b.edges)).toBe(true)
      const ok = new Set(candidates(b.n).map(e => e.join()))
      expect(b.edges.every(e => ok.has(e.join()))).toBe(true)
      expect(b.money.every(x => Math.abs(x) <= 9)).toBe(true)
      expect(solved(b.money)).toBe(false)
      if (b.par === null) {
        imp++
        expect(total(b.money)).toBeLessThan(0)
        expect(b.money.filter(x => x < 0).length).toBeGreaterThanOrEqual(2)
        expect(b.money.filter(x => x > 0).length).toBeGreaterThanOrEqual(2)
      } else {
        expect(b.par).toBeGreaterThanOrEqual(R.par[0]); expect(b.par).toBeLessThanOrEqual(R.par[1])
        if (t < 25) expect(fewestTaps(b.money, b.edges, b.par)).toBe(b.par)
      }
    }
    if (R.impossible) expect(imp).toBeGreaterThan(10)
    else expect(imp).toBe(0)
  })

  it('forces either kind, avoids the last board and repeats with a seed', () => {
    expect(generate('Easy', seeded(1), undefined, true).par).toBeNull()
    expect(generate('Hard', seeded(1), undefined, false).par).not.toBeNull()
    expect(generate('Medium', seeded(9))).toEqual(generate('Medium', seeded(9)))
    const a = generate('Easy', seeded(2))
    for (let t = 0; t < 30; t++) expect(generate('Easy', seeded(2), a)).not.toEqual(a)
  })

  it('stars, XP and tags', () => {
    expect([starsFor(4, 4, false), starsFor(6, 4, false), starsFor(7, 4, false), starsFor(3, 4, true), starsFor(0, null, false), starsFor(0, null, true)]).toEqual([3, 2, 1, 2, 3, 2])
    expect([xpForBoard('Easy', 3), xpForBoard('Medium', 2), xpForBoard('Hard', 1)]).toEqual([50, 60, 100])
    expect(levelKey('Hard')).toBe('dollar:Hard')
  })
})
