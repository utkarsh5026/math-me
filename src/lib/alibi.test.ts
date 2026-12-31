import { describe, expect, it } from 'vitest'
import {
  accuse, broken, checks, cliqueLine, cliques, clock, drag, drawable, draws, fits, generate, graph, layout, LEVELS, levelKey, list, makeCase, met,
  missing, NAMES, oneDrag, overlap, pairs, ring, RULES, SLOTS, starsFor, story, strangers, TONES, why, withMeeting, xpFor,
  type Adj, type Bar,
} from './alibi'
import { seeded } from './rng'

// ---------- an independent check: try every set of bars ----------

/**
 * Every way to draw n bars on `slots` half hours, tried one guest at a time.
 * Each bar put down crosses off the bars that no longer agree with it for the
 * guests still to come, and a guest with none left ends that try early.
 */
function bruteDrawable(adj: Adj, slots = 2 * adj.length): boolean {
  const n = adj.length
  const iv: Bar[] = []
  for (let s = 0; s < slots; s++) for (let t = s + 1; t <= slots; t++) iv.push([s, t])
  const hit = iv.map(a => iv.map(b => overlap(a, b)))
  /** `left` holds the bars still open to guest k and to each guest after. */
  const go = (k: number, left: readonly (readonly number[])[]): boolean => {
    if (k === n) return true
    return left[0].some(b => {
      const next: number[][] = []
      for (let j = 1; j < left.length; j++) {
        const meet = ((adj[k] >> (k + j)) & 1) === 1
        const open = left[j].filter(c => hit[b][c] === meet)
        if (!open.length) return false
        next.push(open)
      }
      return go(k + 1, next)
    })
  }
  return go(0, adj.map(() => iv.map((_, i) => i)))
}

const fromBits = (n: number, mask: number) => graph(n, pairs(n).filter((_, k) => (mask >> k) & 1))
const C4 = graph(4, [[0, 1], [1, 2], [2, 3], [3, 0]])
const C5 = graph(5, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]])
/** The net: a triangle with a guest hanging off each corner. No ring, but still no timeline (three guests far apart from each other). */
const NET = graph(6, [[0, 1], [1, 2], [2, 0], [0, 3], [1, 4], [2, 5]])

/** A hand-made case: Ana, Ben, Cy, Dee in a ring, Eli with Dee. Ana says she met Cy; Cy says no. */
const NAMES5 = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli']
const TONES5 = ['pink', 'sky', 'mint', 'sun', 'orange'] as const
const TRUTH = graph(5, [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [0, 2]])
const START: Bar[] = [[7, 9], [0, 2], [4, 6], [9, 12], [1, 3]]
const CASE = makeCase(TRUTH, 0, 2, NAMES5, [...TONES5], START)!

describe('drawing meetings as bars', () => {
  it('agrees with trying every set of bars on every graph of four guests', () => {
    for (let m = 0; m < 1 << 6; m++) {
      const adj = fromBits(4, m)
      expect(drawable(adj), `graph ${m}`).toBe(bruteDrawable(adj))
    }
  })

  it('agrees with trying every set of bars on random graphs of five guests', () => {
    const rng = seeded(7)
    for (let k = 0; k < 80; k++) {
      const adj = fromBits(5, Math.floor(rng() * 1024))
      expect(drawable(adj)).toBe(bruteDrawable(adj))
    }
  })

  it('lays out every drawable graph on the evening, exactly', () => {
    const rng = seeded(3)
    for (let k = 0; k < 200; k++) {
      const n = 4 + (k % 3)
      const adj = fromBits(n, Math.floor(rng() * (1 << (n * (n - 1) / 2))))
      const bars = layout(adj)
      expect(bars === null).toBe(!drawable(adj))
      if (!bars) continue
      expect(draws(bars, adj)).toBe(true)
      for (const [s, t] of bars) { expect(s).toBeGreaterThanOrEqual(0); expect(t).toBeLessThanOrEqual(SLOTS); expect(t).toBeGreaterThan(s) }
    }
  })

  it('finds rings and nothing else', () => {
    expect(ring(C4)).toHaveLength(4)
    expect(ring(C5)).toHaveLength(5)
    expect(ring(withMeeting(C4, 0, 2, true))).toBeNull()
    expect(ring(C5, [0, 2])).toHaveLength(5)
    expect(ring(graph(4, [[0, 1], [2, 3]]))).toBeNull()
    // Two separate triangles are not a ring, and neither is a triangle.
    expect(ring(graph(6, [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3]]))).toBeNull()
    // Around the ring, each guest meets the next.
    const r = ring(C5)!
    r.forEach((v, k) => expect(met(C5, v, r[(k + 1) % r.length])).toBe(true))
    // The shortest ring wins: C4 inside a bigger ring with one crossing.
    const two = graph(6, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 3]])
    expect(ring(two)).toHaveLength(4)
  })

  it('knows the groups who all met and can line them up when there is a timeline', () => {
    expect(cliques(graph(3, [[0, 1], [1, 2], [0, 2]]))).toEqual([0b111])
    expect(cliques(graph(3, [[0, 1], [1, 2]])).sort()).toEqual([0b011, 0b110])
    expect(cliqueLine(graph(3, [[0, 1], [1, 2]]))).not.toBeNull()
    expect(ring(NET)).toBeNull()
    expect(cliqueLine(NET)).toBeNull()
    expect(drawable(NET)).toBe(false)
    expect(layout(NET)).toBeNull()
    expect(layout(C4)).toBeNull()
  })

  it('switches a meeting on and off', () => {
    const on = withMeeting(C4, 0, 2, true)
    expect(met(on, 0, 2) && met(on, 2, 0)).toBe(true)
    expect(withMeeting(on, 2, 0, false)).toEqual(C4)
  })
})

describe('a case', () => {
  it('is fair: the truth draws, the liar’s version holds a ring through the two guests', () => {
    expect(CASE.liar).toBe(2)
    expect(draws(CASE.solution, TRUTH)).toBe(true)
    expect(CASE.ring).toHaveLength(4)
    expect(CASE.ring).toEqual(expect.arrayContaining([0, 2]))
    expect(why(CASE)).toBe('Ana met Cy. Without that meeting, Ana, Ben, Cy and Dee would meet only around a ring, and no timeline can draw a ring.')
  })

  it('catches the guest who claims a meeting that would make a ring', () => {
    const truth = graph(4, [[0, 1], [1, 2], [2, 3]])
    const c = makeCase(truth, 3, 0, ['Ana', 'Ben', 'Cy', 'Dee'], ['pink', 'sky', 'mint', 'sun'], [[0, 2], [0, 2], [0, 2], [0, 2]])!
    expect(c.liar).toBe(3)
    expect(why(c)).toBe('Dee never met Ana. If they had, Ana, Ben, Cy and Dee would meet only around a ring, and no timeline can draw a ring.')
  })

  it('refuses cases that aren’t fair', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F'], tones = [...TONES].slice(0, 6), start: Bar[] = []
    // The truth itself can't be drawn.
    expect(makeCase(C4, 0, 2, names, tones, start)).toBeNull()
    // Both versions can be drawn.
    expect(makeCase(graph(4, [[0, 1], [1, 2]]), 2, 3, names, tones, start)).toBeNull()
    // The liar's version can't be drawn, but there's no ring to show why.
    expect(makeCase(withMeeting(NET, 2, 5, false), 2, 5, names, tones, start)).toBeNull()
  })

  it('checks every pair against the stories, and never blames the disputed one', () => {
    const cs = checks(CASE, START)
    expect(cs).toHaveLength(10)
    expect(cs.find(p => p.i === 0 && p.j === 2)).toMatchObject({ claim: 'disputed', ok: true })
    expect(fits(CASE, START)).toBe(false)
    expect(broken(CASE, START)).toBe(-1)
    expect(missing(CASE, START).map(p => [p.i, p.j])).toEqual([[0, 1], [0, 3], [1, 2], [2, 3], [3, 4]])
    expect(strangers(CASE, START).map(p => [p.i, p.j])).toEqual([[1, 4]])
    expect(fits(CASE, CASE.solution)).toBe(true)
    expect(broken(CASE, CASE.solution)).toBe(2)
    expect(missing(CASE, CASE.solution)).toEqual([])
    expect(strangers(CASE, CASE.solution)).toEqual([])
  })

  it('blames the other guest when the disputed bars are apart and the rest fits', () => {
    const truth = graph(4, [[0, 1], [1, 2], [2, 3]])
    const c = makeCase(truth, 3, 0, ['Ana', 'Ben', 'Cy', 'Dee'], ['pink', 'sky', 'mint', 'sun'], [])!
    expect(broken(c, c.solution)).toBe(3)
  })

  it('tells each guest’s own story', () => {
    expect(story(CASE, 0)).toEqual({ met: [1, 2, 3], never: null })
    expect(story(CASE, 2)).toEqual({ met: [1, 3], never: 0 })
    expect(story(CASE, 4)).toEqual({ met: [3], never: null })
  })

  it('closes only on the right guest once the bars fit', () => {
    expect(accuse(CASE, START, 0)).toBe('wrong')
    expect(accuse(CASE, CASE.solution, 0)).toBe('wrong')
    expect(accuse(CASE, START, 2)).toBe('prove')
    expect(accuse(CASE, CASE.solution, 2)).toBe('solved')
  })
})

describe('moving bars', () => {
  it('slides a bar along the evening without leaving it', () => {
    expect(drag([2, 5], 'move', 3)).toEqual([5, 8])
    expect(drag([2, 5], 'move', -9)).toEqual([0, 3])
    expect(drag([8, 11], 'move', 4)).toEqual([9, 12])
  })

  it('stretches either end, keeping at least half an hour', () => {
    expect(drag([2, 5], 'left', -1)).toEqual([1, 5])
    expect(drag([2, 5], 'left', 9)).toEqual([4, 5])
    expect(drag([2, 5], 'left', -9)).toEqual([0, 5])
    expect(drag([2, 5], 'right', 2)).toEqual([2, 7])
    expect(drag([2, 5], 'right', -9)).toEqual([2, 3])
    expect(drag([2, 5], 'right', 99)).toEqual([2, 12])
  })

  it('knows one legal drag from anything else', () => {
    const a: Bar[] = [[0, 2], [3, 5]]
    expect(oneDrag(a, [[1, 3], [3, 5]])).toBe(true)
    expect(oneDrag(a, [[0, 2], [3, 6]])).toBe(true)
    expect(oneDrag(a, a)).toBe(false)
    expect(oneDrag(a, [[1, 3], [4, 6]])).toBe(false)
    expect(oneDrag(a, [[0, 2], [5, 5]])).toBe(false)
    expect(oneDrag(a, [[-1, 2], [3, 5]])).toBe(false)
    expect(oneDrag(a, [[0, 2], [3, 13]])).toBe(false)
  })

  it('reads slots as clock times', () => {
    expect(clock(0)).toBe('6:00')
    expect(clock(3)).toBe('7:30')
    expect(clock(12)).toBe('12:00')
  })
})

describe('dealing', () => {
  for (const level of LEVELS) {
    it(`deals fair ${level} cases`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const c = generate(level, seeded(seed))
        const n = RULES[level].guests
        expect(c.names).toHaveLength(n)
        expect(new Set(c.names.map(x => x[0])).size).toBe(n)
        expect(new Set(c.tones).size).toBe(n)
        expect(c.names.every(x => (NAMES as readonly string[]).includes(x))).toBe(true)
        expect([c.says, c.denies]).toContain(c.liar)
        expect(c.says).not.toBe(c.denies)
        // The truth draws, both by the game's layout and by brute force.
        expect(draws(c.solution, c.truth)).toBe(true)
        const lie = withMeeting(c.truth, c.says, c.denies, !met(c.truth, c.says, c.denies))
        if (n <= 5) { expect(bruteDrawable(c.truth)).toBe(true); expect(bruteDrawable(lie)).toBe(false) }
        expect(drawable(lie)).toBe(false)
        // The ring is real: in the liar's version each guest meets the next, nobody across.
        const r = c.ring
        expect(r.length).toBeGreaterThanOrEqual(4)
        expect(r).toEqual(expect.arrayContaining([c.says, c.denies]))
        for (let a = 0; a < r.length; a++) for (let b = a + 1; b < r.length; b++) {
          const next = b === a + 1 || (a === 0 && b === r.length - 1)
          expect(met(lie, r[a], r[b])).toBe(next)
        }
        // Everyone met somebody, either way, and the bars don't start solved.
        expect(c.truth.every(m => m !== 0) && lie.every(m => m !== 0)).toBe(true)
        expect(fits(c, c.start)).toBe(false)
        expect(c.start.every(([s, t]) => s >= 0 && t <= SLOTS && t > s)).toBe(true)
      }
    })
  }

  it('deals the same case for the same seed, and a different one after it', () => {
    expect(generate('medium', seeded(11))).toEqual(generate('medium', seeded(11)))
    const first = generate('easy', seeded(5))
    const again = generate('easy', seeded(5), first)
    expect(JSON.stringify([again.truth, again.says, again.denies])).not.toBe(JSON.stringify([first.truth, first.says, first.denies]))
    expect(generate('easy').names).toHaveLength(4)
  })
})

describe('scoring', () => {
  it('gives stars by slips', () => {
    expect([0, 1, 2, 5].map(starsFor)).toEqual([3, 2, 1, 1])
  })

  it('pays XP by level and stars, and tags the level', () => {
    expect(xpFor('easy', 3)).toBe(50)
    expect(xpFor('medium', 2)).toBe(50)
    expect(xpFor('hard', 3)).toBe(90)
    expect(levelKey('hard')).toBe('alibi:hard')
  })

  it('lists names the way people say them', () => {
    expect(list([])).toBe('')
    expect(list(['Ana'])).toBe('Ana')
    expect(list(['Ana', 'Ben'])).toBe('Ana and Ben')
    expect(list(['Ana', 'Ben', 'Cy'])).toBe('Ana, Ben and Cy')
  })
})

