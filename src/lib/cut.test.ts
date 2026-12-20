import { describe, expect, it } from 'vitest'
import {
  all, bestCut, bestKey, canMove, coachMove, count, cut, deal, drop, fits, formatValue, GROUND, has, layout, LEVEL, LEVELS, other,
  piMove, pieces, SHAPES, simplest, standing, starter, value, W, xpForWin, type Drawing, type Who,
} from './cut'
import { seeded } from './rng'

// ---------- independent helpers ----------

/** Who wins with perfect play when `toMove` moves first, by trying every line of play to the end. */
function winnerOf(d: Drawing, mask: number, toMove: Who, memo = new Map<string, Who>()): Who {
  const key = `${mask}:${toMove}`
  const hit = memo.get(key)
  if (hit) return hit
  let win: Who = other(toMove)
  for (let i = 0; i < d.sticks.length && win !== toMove; i++) {
    if (!has(mask, i) || d.sticks[i].who !== toMove) continue
    if (winnerOf(d, cut(d, mask, i), other(toMove), memo) === toMove) win = toMove
  }
  memo.set(key, win)
  return win
}

/** A stalk's value by the classic rule: the first run of one colour counts 1 each, then every later stick half the one before, with its own sign. */
function stalkRule(colours: Who[]): number {
  const sign = (w: Who) => (w === 'you' ? 1 : -1)
  let v = 0, k = 0
  while (k < colours.length && colours[k] === colours[0]) { v += sign(colours[k]); k++ }
  let step = 0.5
  for (; k < colours.length; k++) { v += sign(colours[k]) * step; step /= 2 }
  return v
}

/** Every set of colours for n sticks. */
const colourings = (n: number): Who[][] => Array.from({ length: 1 << n }, (_, m) => Array.from({ length: n }, (_, i) => (m >> i & 1 ? 'you' : 'pi')))

/** A stalk drawing straight up from the ground. */
const stalkOf = (colours: Who[]): Drawing => ({
  nodes: [{ x: 0, y: GROUND, ground: true }, ...colours.map((_, k) => ({ x: 0, y: GROUND - 50 * (k + 1) }))],
  sticks: colours.map((who, k) => ({ a: k, b: k + 1, who })),
})

const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0)

// ---------- tests ----------

describe('standing and drop', () => {
  it('a cut low on a stalk brings down every stick above it', () => {
    const d = stalkOf(['you', 'pi', 'pi'])
    expect(drop(d, all(d), 0)).toBe(0b111)
    expect(cut(d, all(d), 0)).toBe(0)
    expect(drop(d, all(d), 1)).toBe(0b110)
    expect(cut(d, all(d), 2)).toBe(0b011)
  })

  it('a house stays up when one post is cut, and falls when both are', () => {
    const d = layout(['house'], ['you', 'pi', 'you', 'pi', 'pi'])
    expect(cut(d, all(d), 0)).toBe(0b11110) // post 1 gone, the rest still hangs from post 2
    expect(cut(d, cut(d, all(d), 0), 1)).toBe(0)
    expect(standing(d, 0b11100)).toBe(0) // no posts: nothing touches the ground
  })

  it('a flower cut at the stem drops everything; a leaf cut drops just the leaf', () => {
    const d = layout(['flower'], ['you', 'you', 'pi', 'pi', 'pi', 'pi', 'you'])
    expect(drop(d, all(d), 0)).toBe(all(d))
    expect(drop(d, all(d), 3)).toBe(1 << 3)
    expect(drop(d, all(d), 2)).toBe((1 << 2) | (1 << 5) | (1 << 6)) // the stem top takes both petals
  })

  it('never keeps a stick that is not joined to the ground, and keeps every one that is', () => {
    for (let s = 1; s <= 60; s++) {
      const d = deal(LEVELS[s % 3], seeded(s))
      const rng = seeded(s + 1000)
      const mask = Math.floor(rng() * (all(d) + 1))
      const st = standing(d, mask)
      expect(st & ~mask).toBe(0)
      // Flood from the ground by hand, through sticks of the mask only.
      const reach = new Set(d.nodes.flatMap((n, i) => (n.ground ? [i] : [])))
      for (let pass = 0; pass < d.sticks.length; pass++) d.sticks.forEach((t, i) => { if (has(mask, i) && (reach.has(t.a) || reach.has(t.b))) { reach.add(t.a); reach.add(t.b) } })
      d.sticks.forEach((t, i) => expect(has(st, i)).toBe(has(mask, i) && reach.has(t.a)))
    }
  })
})

describe('pieces', () => {
  it('splits shapes that only meet at the ground and keeps loops whole', () => {
    const d = layout(['stalk2', 'house', 'y'], Array<Who>(10).fill('you'))
    expect(pieces(d, all(d))).toEqual([0b11, 0b1111100, 0b1110000000])
    expect(pieces(d, 0)).toEqual([])
  })

  it('splits one shape in two when the stick joining them is gone', () => {
    const d = layout(['tree'], ['you', 'pi', 'pi', 'you'])
    expect(pieces(d, 0b1011)).toEqual([0b0011, 0b1000]) // the branch is gone, so its twig is a piece of its own
    expect(pieces(d, 0b0110)).toEqual([0b0110]) // two branches still meet at the fork
  })
})

describe('simplest', () => {
  it('picks the simplest number in the gap', () => {
    expect(simplest(-Infinity, Infinity)).toBe(0)
    expect(simplest(-1, 1)).toBe(0)
    expect(simplest(0, Infinity)).toBe(1)
    expect(simplest(2, Infinity)).toBe(3)
    expect(simplest(-Infinity, 0)).toBe(-1)
    expect(simplest(-Infinity, -3)).toBe(-4)
    expect(simplest(0, 1)).toBe(0.5)
    expect(simplest(0.5, 1)).toBe(0.75)
    expect(simplest(1, 2)).toBe(1.5)
    expect(simplest(-1, -0.5)).toBe(-0.75)
    expect(simplest(0.25, 3)).toBe(1)
    expect(simplest(0.375, 0.5)).toBe(0.4375)
  })
})

describe('value', () => {
  it('matches the classic stalk rule for every stalk up to 7 sticks', () => {
    for (let n = 1; n <= 7; n++) for (const c of colourings(n)) {
      const d = stalkOf(c)
      expect(value(d, all(d))).toBe(stalkRule(c))
    }
  })

  it('gives the empty drawing 0 and adds separate pieces', () => {
    const d = layout(['stalk2', 'stalk1', 'stalk3'], ['you', 'pi', 'pi', 'you', 'pi', 'you'])
    expect(value(d, 0)).toBe(0)
    expect(value(d, all(d))).toBe(stalkRule(['you', 'pi']) + stalkRule(['pi']) + stalkRule(['you', 'pi', 'you']))
  })

  it('says who wins whoever starts, checked by playing every line to the end', () => {
    let checked = 0
    for (let s = 1; s <= 120; s++) {
      const d = deal(LEVELS[s % 3], seeded(s))
      const rng = seeded(s * 7)
      for (const mask of [all(d), standing(d, Math.floor(rng() * (all(d) + 1))), standing(d, Math.floor(rng() * (all(d) + 1)))]) {
        const v = value(d, mask)
        const first = winnerOf(d, mask, 'you'), second = winnerOf(d, mask, 'pi')
        if (v > 0) expect([first, second]).toEqual(['you', 'you'])
        else if (v < 0) expect([first, second]).toEqual(['pi', 'pi'])
        else expect([first, second]).toEqual(['pi', 'you']) // whoever moves first loses
        checked++
      }
    }
    expect(checked).toBe(360)
  })

  it('is a dyadic number (a whole number over a power of two)', () => {
    for (let s = 1; s <= 60; s++) {
      const d = deal(LEVELS[s % 3], seeded(s))
      expect(Number.isInteger(value(d, all(d)) * 1024)).toBe(true)
    }
  })

  it('reads a loop: the house worth −1 needs both posts cut to fall', () => {
    const house = layout(['house'], ['you', 'pi', 'you', 'pi', 'pi'])
    expect(value(house, all(house))).toBe(-1)
  })
})

describe('best cuts, Pi and the coach', () => {
  it('Pi always keeps a won game won, and the coach finds your winning cut', () => {
    for (let s = 1; s <= 80; s++) {
      const d = deal(LEVELS[s % 3], seeded(s))
      const rng = seeded(s * 3)
      const mask = standing(d, Math.floor(rng() * (all(d) + 1)))
      const memo = new Map<number, number>()
      if (canMove(d, mask, 'pi')) {
        const winning = d.sticks.some((t, i) => has(mask, i) && t.who === 'pi' && winnerOf(d, cut(d, mask, i), 'you') === 'pi')
        const m = piMove(d, mask, 0, seeded(1), memo)
        expect(d.sticks[m].who).toBe('pi')
        if (winning) expect(winnerOf(d, cut(d, mask, m), 'you')).toBe('pi')
      } else expect(piMove(d, mask, 0, seeded(1))).toBe(-1)
      if (canMove(d, mask, 'you')) {
        const winning = d.sticks.some((t, i) => has(mask, i) && t.who === 'you' && winnerOf(d, cut(d, mask, i), 'pi') === 'you')
        const m = coachMove(d, mask, memo)
        expect(d.sticks[m].who).toBe('you')
        if (winning) expect(winnerOf(d, cut(d, mask, m), 'pi')).toBe('you')
      } else expect(coachMove(d, mask)).toBe(-1)
    }
  })

  it('takes the first of equally good cuts', () => {
    const d = stalkOf(['you'])
    const two = layout(['stalk1', 'stalk1'], ['pi', 'pi'])
    expect(bestCut(d, all(d), 'you')).toBe(0)
    expect(bestCut(two, all(two), 'pi')).toBe(0)
    expect(bestCut(two, all(two), 'you')).toBe(-1)
  })

  it('slips to a random purple stick when the roll is under the slip', () => {
    const d = layout(['stalk3'], ['you', 'pi', 'pi'])
    // Pi's best is the top stick (2): cutting stick 1 throws away two of Pi's sticks.
    expect(piMove(d, all(d), 0)).toBe(2)
    const low = () => 0
    expect(piMove(d, all(d), 0.5, low)).toBe(1) // roll 0 slips, then picks the first purple stick
    expect(piMove(d, all(d), 0.5, () => 0.6)).toBe(2) // no slip
  })
})

describe('format', () => {
  it('writes values the way the chips show them', () => {
    expect([0, 1, -1, 0.5, -0.5, 0.25, 0.75, 1.5, -2.25, 0.375, 2.375, 3].map(v => formatValue(v)))
      .toEqual(['0', '+1', '−1', '+½', '−½', '+¼', '+¾', '+1½', '−2¼', '+3/8', '+2 3/8', '+3'])
    expect(formatValue(1.5, false)).toBe('1½')
    expect(formatValue(-0.125, false)).toBe('−1/8')
  })
})

describe('boards', () => {
  it('every shape fits the drawing, stands on the ground and is joined up', () => {
    for (const [name, s] of Object.entries(SHAPES)) {
      const d = layout([name as keyof typeof SHAPES], Array<Who>(s.sticks.length).fill('you'))
      expect(standing(d, all(d))).toBe(all(d))
      expect(pieces(d, all(d))).toHaveLength(1)
      for (const n of d.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0); expect(n.x).toBeLessThanOrEqual(W)
        expect(n.y).toBeGreaterThanOrEqual(40); expect(n.y).toBeLessThanOrEqual(GROUND)
        expect(n.ground === true).toBe(n.y === GROUND)
      }
    }
  })

  it('deals boards that fit their level: above 0, in the window, fair to both sides, and no wider than the drawing', () => {
    for (const level of LEVELS) for (let s = 1; s <= 60; s++) {
      const d = deal(level, seeded(s))
      const v = value(d, all(d))
      const { max, fraction, least, pieces: kinds } = LEVEL[level]
      expect(v).toBeGreaterThan(0)
      expect(v).toBeLessThanOrEqual(max)
      if (fraction) expect(Number.isInteger(v)).toBe(false)
      expect(count(d, all(d), 'you')).toBeGreaterThanOrEqual(least)
      expect(count(d, all(d), 'pi')).toBeGreaterThanOrEqual(least)
      expect(pieces(d, all(d)).length).toBeGreaterThanOrEqual(kinds.length)
      expect(d.sticks.length).toBeLessThanOrEqual(20)
      expect(Math.max(...d.nodes.map(n => n.x))).toBeLessThanOrEqual(W)
      // You win whoever starts.
      expect(winnerOf(d, all(d), 'pi')).toBe('you')
    }
  })

  it('a fixed seed gives a fixed board', () => {
    expect(deal('Hard', seeded(42))).toEqual(deal('Hard', seeded(42)))
    deal('Learn') // works without an rng too
  })

  it('rejects boards outside the window', () => {
    expect(fits(layout(['stalk3', 'stalk3', 'stalk3'], Array<Who>(9).fill('you')), 'Learn')).toBe(false) // worth 9: too easy
    expect(fits(layout(['stalk2', 'stalk2', 'stalk2'], ['you', 'pi', 'you', 'pi', 'pi', 'you']), 'Learn')).toBe(true) // ½ + ½ − ½
    expect(fits(layout(['y', 'stalk2'], ['you', 'you', 'you', 'pi', 'pi']), 'Easy')).toBe(false) // 3 − 2 = 1, a whole number
  })
})

describe('turns and scoring', () => {
  it('takes turns starting', () => {
    expect([0, 1, 2, 3].map(starter)).toEqual(['you', 'pi', 'you', 'pi'])
    expect(other('you')).toBe('pi')
  })

  it('pays more for harder levels and for a win without coaching', () => {
    expect(LEVELS.map(l => xpForWin(l, false))).toEqual([50, 70, 90])
    expect(LEVELS.map(l => xpForWin(l, true))).toEqual([30, 50, 70])
    expect(bestKey('Easy')).toBe('cut:Easy')
  })
})
