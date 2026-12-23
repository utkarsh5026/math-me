import { describe, expect, it } from 'vitest'
import { advise, byRules, cutOff, degrees, generate, groups, isFlat, levelKey, LEVELS, MAX, netOf, press, solve, solved, SPEC, starsFor, stroll, tightest, totalOf, toward, xpForBoard, type Isle, type Net } from './bridges'
import { int, seeded, type Rng } from './rng'

/** The rules written a second way: bridges are painted square by square on a grid, and links are a flood fill over it. */
function legal(isles: readonly Isle[], gaps: Net['gaps'], v: readonly number[], linked = true): boolean {
  const paint = new Map<string, number>()
  const want = isles.map(x => x[2]), next = isles.map(() => new Set<number>())
  for (let k = 0; k < gaps.length; k++) {
    if (!v[k]) continue
    const [a, b] = gaps[k]
    want[a] -= v[k]; want[b] -= v[k]; next[a].add(b); next[b].add(a)
    const [r, c] = isles[a], [y, x] = isles[b]
    for (let i = r + Math.sign(y - r), j = c + Math.sign(x - c); i !== y || j !== x; i += Math.sign(y - r), j += Math.sign(x - c)) {
      if (paint.has(`${i},${j}`)) return false
      paint.set(`${i},${j}`, k)
    }
  }
  if (want.some(Boolean)) return false
  const seen = new Set([0])
  for (const i of seen) next[i].forEach(o => seen.add(o))
  return !linked || seen.size === isles.length
}

function brute(net: Net, linked = true): number[][] {
  const out: number[][] = [], n = net.gaps.length
  for (let code = 0; code < 3 ** n; code++) {
    const v = Array.from({ length: n }, (_, k) => Math.floor(code / 3 ** k) % 3)
    if (legal(net.isles, net.gaps, v, linked)) out.push(v)
  }
  return out
}

/** Any islands at all with believable numbers, solvable or not. */
function scatter(rng: Rng): Net {
  const cells = new Map<number, Isle>(), size = int(rng, 3, 7)
  while (cells.size < size) { const r = int(rng, 0, 3), c = int(rng, 0, 3); cells.set(r * 4 + c, [r, c, 1]) }
  const isles = [...cells.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]), bare = netOf(isles)
  // Numbers from random bridges (crossings and all), so a good share can be done.
  const deg = degrees(bare, bare.gaps.map(() => int(rng, 0, 2)))
  return netOf(isles.map(([r, c], i) => [r, c, Math.max(1, deg[i])] as const))
}

// A plus: 0 top, 1 left, 2 right, 3 bottom. Its two gaps cross.
const PLUS = netOf([[0, 1, 1], [1, 0, 1], [1, 2, 1], [2, 1, 1]])
// A row 1-2-2-1.
const ROW = netOf([[0, 0, 1], [0, 2, 2], [0, 4, 2], [0, 6, 1]])

describe('Bridges geometry', () => {
  it('sees only the nearest island each way, and knows what crosses', () => {
    expect(ROW.gaps).toEqual([[0, 1], [1, 2], [2, 3]])
    expect(ROW.cross).toEqual([[], [], []])
    expect(PLUS.gaps).toEqual([[0, 3], [1, 2]])
    expect(PLUS.cross).toEqual([[1], [0]])
    expect(PLUS.gaps.map(g => isFlat(PLUS.isles, g))).toEqual([false, true])
    // The order islands are listed in doesn't matter.
    expect(netOf([[0, 6, 1], [0, 0, 1], [0, 3, 2]]).gaps).toEqual([[1, 2], [2, 0]])
  })

  it('finds the gap in a direction', () => {
    expect(toward(PLUS, 0, 1, 0)).toBe(0)
    expect(toward(PLUS, 3, -1, 0)).toBe(0)
    expect(toward(PLUS, 2, 0, -1)).toBe(1)
    expect(toward(PLUS, 0, 0, 1)).toBe(-1)
  })

  it('counts bridges, groups and cut-off groups', () => {
    expect(degrees(ROW, [1, 2, 0])).toEqual([1, 3, 2, 0])
    expect(groups(ROW, [1, 0, 1])).toEqual([0, 0, 2, 2])
    expect(cutOff(ROW, [0, 0, 0])).toEqual([])
    expect(cutOff(ROW, [0, 2, 0])).toEqual([1])
    expect(cutOff(ROW, [1, 1, 1])).toEqual([])
    expect(cutOff(netOf([[0, 0, 1], [0, 2, 1], [2, 0, 1], [2, 2, 1]]), [1, 0, 0, 1])).toEqual([0, 2])
    expect(solved(ROW, [1, 1, 1])).toBe(true)
    expect(solved(ROW, [0, 2, 0])).toBe(false)
  })
})

describe('Bridges moves', () => {
  it('lays one, two, then none', () => {
    const b = netOf([[0, 0, 3], [0, 2, 3]])
    let v = [0]
    for (const want of [1, 2, 0]) { const p = press(b, v, 0); expect(p).toEqual({ ok: true, v: [want] }); if (p.ok) v = p.v }
  })
  it('clears early when an end is full, and refuses a new bridge there', () => {
    expect(press(ROW, [1, 0, 0], 0)).toEqual({ ok: true, v: [0, 0, 0] })
    expect(press(ROW, [0, 2, 0], 0)).toEqual({ ok: false, why: 'full', isles: [1] })
  })
  it('refuses to cross', () => {
    expect(press(PLUS, [1, 0], 1)).toEqual({ ok: false, why: 'cross', gap: 0 })
  })
  it('never passes a number, crosses or goes over two, however you play', () => {
    const rng = seeded(4)
    for (let n = 0; n < 60; n++) {
      const b = generate('Easy', rng)
      let v: number[] = b.gaps.map(() => 0)
      for (let t = 0; t < 40; t++) {
        const p = press(b, v, int(rng, 0, v.length - 1))
        if (p.ok) v = p.v
        expect(degrees(b, v).every((d, i) => d <= b.isles[i][2])).toBe(true)
        expect(v.every((x, k) => x <= MAX && (!x || b.cross[k].every(o => !v[o])))).toBe(true)
      }
    }
  })
})

describe('Bridges solver', () => {
  it('matches trying every layout, with and without the linking rule', () => {
    const rng = seeded(11), seen = { none: 0, one: 0, many: 0 }
    for (let n = 0; n < 1000; n++) {
      const net = scatter(rng)
      if (net.gaps.length > 7) continue
      for (const linked of [true, false]) {
        const all = brute(net, linked), got = solve(net, { limit: Infinity, linked })
        expect(got.count).toBe(all.length)
        if (all.length) expect(all).toContainEqual(got.first); else expect(got.first).toBeNull()
        expect(solve(net, { linked }).count).toBe(Math.min(2, all.length))
      }
      const all = brute(net)
      seen[all.length === 0 ? 'none' : all.length === 1 ? 'one' : 'many']++
      if (totalOf(net.isles) % 2) expect(all).toEqual([])
      // Rules only ever finish a board that really has one answer.
      const sure = byRules(net)
      if (sure) expect(all).toEqual([sure])
      for (const v of all) expect(solved(net, v)).toBe(true)
    }
    expect(Math.min(seen.none, seen.one, seen.many)).toBeGreaterThan(5)
  })
})

describe('Bridges boards', () => {
  for (const level of LEVELS) it(`${level}: right size, one answer or a hidden odd total`, () => {
    const rng = seeded(77), spec = SPEC[level], N = 60
    let odd = 0
    for (let n = 0; n < N; n++) {
      const b = generate(level, rng)
      expect([b.w, b.h, b.level]).toEqual([spec.w, spec.h, level])
      expect(b.isles.length).toBeGreaterThanOrEqual(spec.isles[0])
      expect(b.isles.length).toBeLessThanOrEqual(spec.isles[1])
      for (const [r, c, k] of b.isles) {
        expect(r >= 0 && r < b.h && c >= 0 && c < b.w && k >= 1 && k <= 8).toBe(true)
        expect(b.isles.some(([y, x]) => Math.abs(y - r) + Math.abs(x - c) === 1)).toBe(false)
      }
      b.isles.forEach(([, , k], i) => expect(k).toBeLessThanOrEqual(MAX * b.at[i].length))
      if (!b.answer) {
        odd++
        expect(totalOf(b.isles) % 2).toBe(1)
        expect(solve(b).count).toBe(0)
        continue
      }
      expect(totalOf(b.isles)).toBe(2 * b.answer.reduce((s, x) => s + x, 0))
      expect(legal(b.isles, b.gaps, b.answer)).toBe(true)
      expect(solve(b, { limit: Infinity }).count).toBe(1)
      expect(solve(b, { linked: false }).count > 1).toBe(spec.linking)
      expect(byRules(b)).toEqual(b.answer)
    }
    if (spec.odd) { expect(odd).toBeGreaterThan(2); expect(odd).toBeLessThan(N / 3) } else expect(odd).toBe(0)
  })

  it('some answers go round in a ring, so "no rings" is never a safe guess', () => {
    const rng = seeded(3)
    const ring = Array.from({ length: 30 }, () => generate('Medium', rng)).some(b => b.answer && b.answer.filter(Boolean).length >= b.isles.length)
    expect(ring).toBe(true)
  })

  it('the same seed deals the same board', () => {
    for (const l of LEVELS) expect(generate(l, seeded(5))).toEqual(generate(l, seeded(5)))
    expect(generate('Easy').answer).not.toBeNull()
  })
})

describe('Bridges hints', () => {
  it('points at the island with least room, by the board alone', () => {
    // The corner 4 needs both its gaps full; the others have room.
    const b = netOf([[0, 0, 4], [0, 2, 3], [2, 0, 3], [2, 2, 2]])
    expect(tightest(b, b.gaps.map(() => 0))).toBe(0)
    expect(tightest(ROW, [1, 1, 1])).toBeNull()
    // Top is blocked by the bridge across, so it has no room at all.
    expect(tightest(PLUS, [0, 1])).toBe(0)
  })

  it('following the last hint always solves the board, from an empty or a messy start, and never cuts a group off', () => {
    const rng = seeded(21)
    for (const level of LEVELS) for (let n = 0; n < 25; n++) {
      const b = generate(level, rng)
      let v: number[] = b.gaps.map(() => 0)
      if (n % 2) for (let t = 0; t < 30; t++) { const p = press(b, v, int(rng, 0, v.length - 1)); if (p.ok) v = p.v }
      if (!b.answer) { expect(advise(b, v)).toBeNull(); continue }
      for (let t = 0, a = advise(b, v); a; a = advise(b, v)) {
        expect(++t).toBeLessThanOrEqual(2 * b.gaps.length)
        const was = cutOff(b, v)
        v = v.map((x, k) => (k === a!.gap ? a!.to : x))
        expect(cutOff(b, v).filter(g => !was.includes(g))).toEqual([])
        // No crossing is ever made on the way.
        expect(v.every((x, k) => !x || b.cross[k].every(o => !v[o]))).toBe(true)
      }
      expect(v).toEqual(b.answer)
    }
  })
})

describe('Bridges stroll and scoring', () => {
  it("Pi's walk visits every island and only steps over bridges", () => {
    const rng = seeded(8)
    for (let n = 0; n < 20; n++) {
      const b = generate('Easy', rng), walk = stroll(b, b.answer!)
      expect(new Set(walk).size).toBe(b.isles.length)
      for (let i = 1; i < walk.length; i++) expect(b.gaps.some((g, k) => b.answer![k] > 0 && g.includes(walk[i]) && g.includes(walk[i - 1]))).toBe(true)
      expect(walk.indexOf(walk.at(-1)!)).toBe(walk.length - 1)
    }
  })
  it('stars, XP and tags', () => {
    expect([0, 1, 2, 5].map(c => starsFor(c, false))).toEqual([3, 2, 1, 1])
    expect([0, 1, 2].map(c => starsFor(c, true))).toEqual([2, 2, 1])
    expect(LEVELS.map(l => [xpForBoard(l, 2), xpForBoard(l, 3)])).toEqual([[40, 60], [60, 80], [90, 110]])
    expect(levelKey('Hard')).toBe('bridges:Hard')
  })
})
