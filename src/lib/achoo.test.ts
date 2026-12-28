import { describe, expect, it } from 'vitest'
import { seeded, shuffle } from './rng'
import {
  advise, aim, beside, generate, HINT_DEPTH, levelKey, LEVELS, movers, room, RULES, run, saver, solve, starsFor, twist, xpForBoard,
  type Nudge, type Setup,
} from './achoo'

// ---------- the rules again, written another way ----------
// The reference draws the board as a grid of letters and pushes letters about:
// '.' empty, '#' block, '*' cake, and digits for creatures.
type Grid = string[][]
const draw = (b: Setup, pos: readonly number[] = b.pos): Grid => {
  const g: Grid = Array.from({ length: b.n }, () => Array<string>(b.n).fill('.'))
  const put = (c: number, s: string) => { g[(c - (c % b.n)) / b.n][c % b.n] = s }
  b.blocks.forEach(c => put(c, '#')); b.cakes.forEach(c => put(c, '*')); pos.forEach((c, i) => put(c, String(i)))
  return g
}
const D = [{ y: -1, x: 0 }, { y: 0, x: 1 }, { y: 1, x: 0 }, { y: 0, x: -1 }]
const find = (g: Grid, who: number) => { const y = g.findIndex(r => r.includes(String(who))); return { y, x: g[y].indexOf(String(who)) } }
/** Runs the chain on the grid itself; returns which sneezes wet a cake, and the final grid. */
function slowRun(b: Setup, start: Grid) {
  const g = start.map(r => [...r]), wet: number[] = []
  for (let who = 0; who < b.dir.length; who++) {
    const d = D[b.dir[who]]
    let { y, x } = find(g, who)
    do { y += d.y; x += d.x } while (g[y]?.[x] === '.')
    const met = g[y]?.[x]
    if (met === '*') wet.push(who)
    else if (met !== undefined && met !== '#' && g[y + d.y]?.[x + d.x] === '.') { g[y + d.y][x + d.x] = met; g[y][x] = '.' }
  }
  return { wet, grid: g }
}
/** Tries every sequence of up to `max` nudges with no memory at all. */
function slowPar(b: Setup, max: number): number | null {
  const reach = (g: Grid, left: number): boolean => {
    if (left === 0) return slowRun(b, g).wet.length === 0
    for (let who = 0; who < b.dir.length; who++) for (const d of D) {
      const { y, x } = find(g, who)
      if (g[y + d.y]?.[x + d.x] !== '.') continue
      const h = g.map(r => [...r]); h[y][x] = '.'; h[y + d.y][x + d.x] = String(who)
      if (reach(h, left - 1)) return true
    }
    return false
  }
  for (let k = 0; k <= max; k++) if (reach(draw(b), k)) return k
  return null
}
function anyBoard(seed: number, n: number, creatures: number, cakes: number, blocks: number): Setup {
  const rng = seeded(seed), p = shuffle(rng, Array.from({ length: n * n }, (_, i) => i))
  return { n, pos: p.slice(0, creatures), dir: p.slice(0, creatures).map(() => Math.floor(rng() * 4)), cakes: p.slice(creatures, creatures + cakes), blocks: p.slice(creatures + cakes, creatures + cakes + blocks) }
}
/** Plays nudges one at a time, failing on an illegal one. */
function follow(b: Setup, nudges: readonly Nudge[], from: readonly number[] = b.pos) {
  let pos = [...from]
  for (const { who, dir } of nudges) {
    const to = room(b, pos, pos[who], dir)
    expect(to).not.toBeNull()
    pos = pos.map((p, i) => (i === who ? to! : p))
  }
  return pos
}

/**
 *  . . .      0 sneezes right and blows 1 from the middle to the right-hand
 *  0>1v.      edge, so 1's sneeze lands on the cake. Left alone, 1 would
 *  . . *      have missed it.
 */
const TINY: Setup = { n: 3, pos: [3, 4], dir: [1, 2], cakes: [8], blocks: [] }

describe('sneezes', () => {
  it('knows the edges', () => {
    expect([0, 1, 2, 3].map(d => beside(3, 4, d))).toEqual([1, 5, 7, 3])
    expect([beside(3, 1, 0), beside(3, 5, 1), beside(3, 7, 2), beside(3, 3, 3)]).toEqual([null, null, null, null])
  })

  it('stops at the first thing it meets', () => {
    const row = (pos: number[], cakes: number[], blocks: number[]) => aim({ n: 5, dir: [1, 0], cakes, blocks }, pos, 0)
    expect(row([10, 0], [], [])).toMatchObject({ hit: 'none', at: null, gap: 4 })
    expect(row([10, 0], [13], [12])).toMatchObject({ hit: 'block', at: 12, gap: 1 })
    expect(row([10, 0], [12], [13])).toMatchObject({ hit: 'cake', at: 12, gap: 1 })
    expect(row([10, 11], [13], [])).toMatchObject({ hit: 'creature', at: 11, gap: 0, target: 1, to: 12 })
  })

  it('leaves a creature where it is when a block, a cake, a creature or the edge is behind it', () => {
    const hit = (pos: number[], cakes: number[], blocks: number[]) => aim({ n: 4, dir: [1, 0, 0], cakes, blocks }, pos, 0).to
    expect(hit([4, 5, 0], [], [6])).toBe(5)
    expect(hit([4, 5, 0], [6], [])).toBe(5)
    expect(hit([4, 5, 6], [], [])).toBe(5)
    expect(hit([4, 7, 0], [], [])).toBe(7)
    expect(hit([4, 5, 0], [], [])).toBe(6)
  })

  it('an early sneeze changes where a later one goes', () => {
    const c = run(TINY, TINY.pos)
    expect(c.at).toEqual([[3, 4], [3, 5], [3, 5]])
    expect(c.wet).toEqual([1])
    expect(run(TINY, TINY.pos, [0, 1]).wet).toEqual([])
  })

  it('matches the grid reference on random boards', () => {
    for (let seed = 0; seed < 1500; seed++) {
      const b = anyBoard(seed, 4 + (seed % 3), 2 + (seed % 4), 1 + (seed % 4), seed % 5), slow = slowRun(b, draw(b)), fast = run(b, b.pos)
      expect(fast.wet, `seed ${seed}`).toEqual(slow.wet)
      expect(draw(b, fast.at.at(-1)!), `seed ${seed}`).toEqual(slow.grid)
    }
  })
})

describe('par', () => {
  it('matches trying every sequence of nudges on small boards', () => {
    const seen = new Set<number | null>()
    for (let seed = 0; seed < 260; seed++) {
      const b = anyBoard(seed, 4, 2 + (seed % 2), 2 + (seed % 3), seed % 4), slow = slowPar(b, 3)
      expect(solve(b, b.pos, 3)?.par ?? null, `seed ${seed}`).toBe(slow)
      seen.add(slow)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, null])
  })

  it('every plan is legal, exactly par long, and keeps the cakes dry', () => {
    for (let seed = 0; seed < 60; seed++) {
      const b = anyBoard(seed, 5, 4, 3, 3), s = solve(b, b.pos, 4)
      for (const p of s?.plans ?? []) {
        expect(p.nudges).toHaveLength(s!.par)
        expect(follow(b, p.nudges)).toEqual(p.pos)
        expect(slowRun(b, draw(b, p.pos)).wet).toEqual([])
      }
    }
  })

  it('gives up when nobody can move, however far it may look', () => {
    // Two boxed-in creatures: 0 sneezes straight at a cake.
    expect(solve({ n: 2, dir: [1, 0], cakes: [1], blocks: [3] }, [0, 2], 9)).toBeNull()
  })
})

describe('the blow-back', () => {
  it('decides TINY: it looks safe as it stands, and it is not', () => {
    expect(twist(TINY, TINY.pos, solve(TINY, TINY.pos, 3)!.par)).toEqual({ decides: true, naive: 0 })
  })

  it('does not decide a board with nobody in the way', () => {
    const b: Setup = { n: 3, pos: [0, 8], dir: [1, 2], cakes: [2], blocks: [] }
    expect(twist(b, b.pos, 1)).toEqual({ decides: false, naive: 1 })
  })

  it('counts a forgetful player who finds nothing within par as fooled', () => {
    // Without the blow-back 1 is stuck next to the cake for longer than par.
    let found = false
    for (let seed = 0; seed < 4000 && !found; seed++) {
      const b = anyBoard(seed, 4, 3, 3, 3), s = solve(b, b.pos, 2)
      if (!s) continue
      const t = twist(b, b.pos, s.par)
      if (t.naive === null) { found = true; expect(t.decides).toBe(true) }
    }
    expect(found).toBe(true)
  })

  it('names the sneeze that saved a cake, and only a real save', () => {
    const b = { ...TINY, cakes: [7] }
    expect(run(b, b.pos).wet).toEqual([])
    expect(saver(b, b.pos)).toMatchObject({ who: 0, target: 1, to: 5 })
    expect(saver({ ...b, cakes: [6] }, b.pos)).toBeNull()
    expect(saver({ ...b, blocks: [5] }, b.pos)).toBeNull()
  })
})

describe('dealing', () => {
  it.each(LEVELS)('%s boards are fair and inside their rules', level => {
    const R = RULES[level], rng = seeded(11)
    for (let k = 0; k < 12; k++) {
      const b = generate(level, rng), all = [...b.pos, ...b.cakes, ...b.blocks]
      expect([b.n, b.pos.length, b.dir.length, b.cakes.length, b.blocks.length]).toEqual([R.n, R.creatures, R.creatures, R.cakes, R.blocks])
      expect(new Set(all).size).toBe(all.length)
      expect(all.every(c => c >= 0 && c < R.n * R.n) && b.dir.every(d => d >= 0 && d < 4)).toBe(true)
      expect(b.par).toBeGreaterThanOrEqual(R.par[0])
      expect(b.par).toBeLessThanOrEqual(R.par[1])
      expect(solve(b, b.pos, R.par[1])!.par).toBe(b.par)
      if (b.par <= 2) expect(slowPar(b, 2)).toBe(b.par)
      // Left alone, a cake gets wet, so Go is never the whole answer.
      expect(slowRun(b, draw(b)).wet.length).toBeGreaterThan(0)
      if (R.twist) expect(twist(b, b.pos, b.par).decides).toBe(true)
      else expect(slowRun(b, draw(b)).grid).not.toEqual(draw(b))
    }
  })

  it('is the same for the same seed, and never deals the same board twice running', () => {
    const a = generate('Easy', seeded(5))
    expect(generate('Easy', seeded(5))).toEqual(a)
    expect(generate('Easy', seeded(5), a).pos).not.toEqual(a.pos)
    expect(generate('Learn').level).toBe('Learn')
  })
})

describe('hints, stars and XP', () => {
  it('hint 2 names exactly the creatures a par answer moves', () => {
    for (const level of LEVELS) {
      const b = generate(level, seeded(3)), who = movers(b)
      expect(who.length).toBeGreaterThan(0)
      expect(who.length).toBeLessThanOrEqual(b.par)
      expect(solve(b, b.pos, b.par)!.plans.some(p => who.every(i => p.pos[i] !== b.pos[i] || p.nudges.some(x => x.who === i)))).toBe(true)
    }
  })

  it('following hint 3 from the start solves every level at par', () => {
    for (const level of LEVELS) for (let seed = 1; seed < 5; seed++) {
      const b = generate(level, seeded(seed))
      let pos = [...b.pos], n = 0
      for (let a = advise(b, pos); a !== 'go'; a = advise(b, pos)) { expect(a).not.toBe('undo'); pos = follow(b, [a as Nudge], pos); n++ }
      expect(n).toBe(b.par)
      expect(run(b, pos).wet).toEqual([])
    }
  })

  it('hint 3 says to undo when nothing is within reach', () => {
    expect(solve({ n: 2, dir: [1, 0], cakes: [1], blocks: [3] }, [0, 2], HINT_DEPTH)).toBeNull()
    expect(advise({ n: 2, dir: [1, 0], cakes: [1], blocks: [3] }, [0, 2])).toBe('undo')
  })

  it('pays more for harder levels and for 3 stars, and caps a wet run at 2', () => {
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 70, 95, 130])
    expect(xpForBoard('Hard', 2)).toBe(110)
    expect([starsFor(2, 2, false), starsFor(2, 2, true), starsFor(4, 2, false), starsFor(5, 2, false)]).toEqual([3, 2, 2, 1])
    expect(levelKey('Hard')).toBe('achoo:Hard')
  })
})
