import { describe, expect, it } from 'vitest'
import {
  BOGEYS, bestKey, bustWhy, canFinish, centre, CLAIM_PENALTY, dartByLabel, dartOf, DARTS, deal, FINISH, hitAt, judge, keepsCombo, LEVELS,
  levelTag, MAX_CARD, NUMS, ORDER, par, parseDart, points, PROOF_POINTS, proof, proved, R, ringBand, route, routeText, RUN_SECONDS, SPECS,
  spotOf, TWO, TWO_MAX, VALUES, VISIT, xpFor, type Dart,
} from './checkout'
import { comboMult, xpForAnswer } from './game'
import { seeded } from './rng'

// ---------- an independent oracle: every dart written out by hand, every visit tried ----------

/** The 62 darts as a darts player lists them: singles 1-20 and 25, doubles 1-20 and the bull (50), trebles 1-20. */
const HAND: { label: string; v: number; double: boolean }[] = []
for (let n = 1; n <= 20; n++) HAND.push({ label: `${n}`, v: n, double: false }, { label: `D${n}`, v: 2 * n, double: true }, { label: `T${n}`, v: 3 * n, double: false })
HAND.push({ label: '25', v: 25, double: false }, { label: 'Bull', v: 50, double: true })

/** Fewest darts that check `score` out by trying every ordered visit of 1, 2 and 3 darts. Infinity if none. */
function brute(score: number): number {
  for (const d of HAND) if (d.double && d.v === score) return 1
  for (const a of HAND) for (const d of HAND) if (d.double && a.v + d.v === score) return 2
  for (const a of HAND) for (const b of HAND) for (const d of HAND) if (d.double && a.v + b.v + d.v === score) return 3
  return Infinity
}
/** Fewest darts for any score, by breadth-first search over what's left, ending on a double. */
function bfs(score: number): number {
  let frontier = new Set([score]), n = 0
  while (frontier.size && n < 12) {
    n++
    for (const s of frontier) if (HAND.some(d => d.double && d.v === s)) return n
    const next = new Set<number>()
    for (const s of frontier) for (const d of HAND) if (s - d.v >= 2) next.add(s - d.v)
    frontier = next
  }
  return Infinity
}

const sum = (ds: readonly Dart[]) => ds.reduce((s, d) => s + d.v, 0)
const D = (label: string) => dartByLabel(label)!

describe('the darts', () => {
  it('are the 62 darts on a board, with the right scores and labels', () => {
    expect(DARTS).toHaveLength(62)
    expect(DARTS.map(d => `${d.label}:${d.v}`).sort()).toEqual(HAND.map(d => `${d.label}:${d.v}`).sort())
    expect(new Set(DARTS.map(d => d.label)).size).toBe(62)
    expect(NUMS).toHaveLength(21)
  })

  it('finishes only on the 20 doubles and the Bull', () => {
    expect(FINISH).toHaveLength(21)
    expect(FINISH.every(d => d.ring === 'D')).toBe(true)
    expect(FINISH.map(d => d.v).sort((a, b) => a - b)).toEqual(HAND.filter(d => d.double).map(d => d.v).sort((a, b) => a - b))
  })

  it('has 43 distinct one-dart scores from 1 to 60', () => {
    expect(VALUES).toEqual([...new Set(HAND.map(d => d.v))].sort((a, b) => a - b))
    expect(VALUES).toHaveLength(43)
    expect([VALUES[0], VALUES.at(-1)]).toEqual([1, 60])
  })

  it('looks darts up by number and ring, and by label', () => {
    expect(dartOf(20, 'T')).toMatchObject({ v: 60, label: 'T20' })
    expect(dartOf(25, 'D')).toMatchObject({ v: 50, label: 'Bull' })
    expect(dartOf(25, 'T')).toBeUndefined()
    expect(dartOf(21, 'S')).toBeUndefined()
    expect(dartByLabel('D16')?.v).toBe(32)
    expect(dartByLabel('T25')).toBeUndefined()
  })
})

describe('par', () => {
  it('matches brute force over every visit, for every score from 2 to 170', () => {
    for (let s = 2; s <= MAX_CARD; s++) {
      const b = brute(s)
      if (b <= VISIT) expect(par(s), `score ${s}`).toBe(b)
      else expect(par(s), `score ${s}`).toBeGreaterThan(VISIT)
      expect(canFinish(s), `score ${s}`).toBe(b <= VISIT)
    }
  })

  it('matches a breadth-first search when one visit is not enough', () => {
    for (const s of BOGEYS) expect(par(s)).toBe(bfs(s))
    for (let s = 2; s <= MAX_CARD; s++) expect(par(s), `score ${s}`).toBe(bfs(s))
  })

  it('knows the famous checkouts', () => {
    expect(par(170)).toBe(3)
    expect(par(121)).toBe(3)
    expect(par(100)).toBe(2)
    expect(par(50)).toBe(1)
    expect(par(40)).toBe(1)
    expect(par(41)).toBe(2)
    expect(par(99)).toBe(3)
    expect(par(2)).toBe(1)
  })

  it('has no answer outside 2 to 170', () => {
    for (const s of [-5, 0, 1, 171, 501, 2.5, NaN]) expect(par(s)).toBe(Infinity)
    expect(canFinish(1)).toBe(false)
  })

  it('lists the scores with no 3-dart checkout', () => {
    expect(BOGEYS).toEqual([159, 162, 163, 165, 166, 168, 169])
  })

  it("gives Pi's way: a real checkout in exactly par darts, ending on a double", () => {
    for (let s = 2; s <= MAX_CARD; s++) {
      const r = route(s)
      if (!canFinish(s)) { expect(r).toBeNull(); expect(routeText(s)).toBe(''); continue }
      expect(r, `score ${s}`).not.toBeNull()
      expect(r!.length).toBe(par(s))
      expect(sum(r!)).toBe(s)
      expect(r!.at(-1)!.ring).toBe('D')
      expect(judge(s, r!)).toBe('par')
      expect(routeText(s)).toBe(r!.map(d => d.label).join(' '))
    }
    expect(routeText(170)).toBe('T20 T20 Bull')
    expect(routeText(40)).toBe('D20')
    expect(routeText(32)).toBe('D16')
    expect(routeText(100)).toBe('T20 D20')
  })
})

describe('the proof', () => {
  it('knows every total two darts can make, and the gaps above 100', () => {
    const two = new Set(HAND.flatMap(a => HAND.map(b => a.v + b.v)))
    expect([...TWO].sort((a, b) => a - b)).toEqual([...two].sort((a, b) => a - b))
    expect(Math.max(...TWO)).toBe(TWO_MAX)
    expect(Array.from({ length: 21 }, (_, i) => 100 + i).filter(t => !TWO.has(t))).toEqual([103, 106, 109, 112, 113, 115, 116, 118, 119])
  })

  it('proves exactly the scores with no checkout', () => {
    for (let s = 2; s <= MAX_CARD; s++) expect(proved(s), `score ${s}`).toBe(!canFinish(s))
  })

  it('checks only doubles that leave at most 120, and says the rest leave too much', () => {
    for (const s of BOGEYS) {
      const p = proof(s)
      expect(p.close.length).toBeGreaterThan(0)
      for (const r of p.close) { expect(r.left).toBe(s - r.d.v); expect(r.left).toBeLessThanOrEqual(TWO_MAX); expect(TWO.has(r.left)).toBe(false) }
      expect(p.far).not.toBeNull()
      expect(p.far!.left).toBeGreaterThan(TWO_MAX)
      // Every double not checked leaves at least as much as the one named.
      for (const d of FINISH) if (!p.close.some(r => r.d === d)) expect(s - d.v).toBeGreaterThanOrEqual(p.far!.left)
    }
    expect(proof(169).close.map(r => `${r.d.label}:${r.left}`)).toEqual(['Bull:119'])
    expect(proof(159).close.map(r => `${r.d.label}:${r.left}`)).toEqual(['Bull:109', 'D20:119'])
  })

  it('has nothing far away when every double is close', () => {
    expect(proof(40).far).toBeNull()
    expect(proof(3).close.map(r => r.d.label)).toEqual(['D1'])
  })
})

describe('a visit', () => {
  it('checks out on exactly 0 with a double, at par or over it', () => {
    expect(judge(100, [D('T20'), D('D20')])).toBe('par')
    expect(judge(40, [D('20'), D('D10')])).toBe('over')
    expect(judge(170, [D('T20'), D('T20'), D('Bull')])).toBe('par')
  })

  it('busts below 0, on 1 left, or on 0 without a double', () => {
    expect(judge(32, [D('T20')])).toBe('bust')
    expect(judge(21, [D('20')])).toBe('bust')
    expect(judge(60, [D('T20')])).toBe('bust')
    expect(judge(50, [D('25'), D('25')])).toBe('bust')
    expect(bustWhy(32, [D('T20')])).toBe('28 too many')
    expect(bustWhy(21, [D('20')])).toBe('1 left: no double makes 1')
    expect(bustWhy(60, [D('T20')])).toBe('0, but not on a double')
  })

  it('carries on until the third dart, then has no checkout', () => {
    expect(judge(141, [])).toBeNull()
    expect(judge(141, [D('T20')])).toBeNull()
    expect(judge(141, [D('T20'), D('T20')])).toBeNull()
    expect(judge(141, [D('T20'), D('T20'), D('1')])).toBe('noout')
  })

  it('agrees with the rules on every one- and two-dart visit for a range of cards', () => {
    for (const card of [2, 3, 40, 41, 61, 99, 100, 121, 159, 170]) for (const a of DARTS) {
      const l1 = card - a.v
      expect(judge(card, [a])).toBe(l1 === 0 && a.ring === 'D' ? (1 <= par(card) ? 'par' : 'over') : l1 < 2 ? 'bust' : null)
      if (l1 < 2) continue
      for (const b of DARTS) {
        const l2 = l1 - b.v
        expect(judge(card, [a, b])).toBe(l2 === 0 && b.ring === 'D' ? (2 <= par(card) ? 'par' : 'over') : l2 < 2 ? 'bust' : null)
      }
    }
  })
})

describe('cards', () => {
  it('stay in their level, with par in range, and Easy and Medium can always be done', () => {
    for (const level of LEVELS) {
      const { lo, hi, par: [p0, p1], cant } = SPECS[level]
      const rng = seeded(7)
      let prev = 0, bogeys = 0
      for (let i = 0; i < 2000; i++) {
        const s = deal(level, prev, rng)
        expect(s).not.toBe(prev)
        if (canFinish(s)) {
          expect(s).toBeGreaterThanOrEqual(lo); expect(s).toBeLessThanOrEqual(hi)
          expect(par(s)).toBeGreaterThanOrEqual(p0); expect(par(s)).toBeLessThanOrEqual(p1)
        } else {
          expect(cant).toBe(true)
          expect(BOGEYS).toContain(s)
          bogeys++
        }
        prev = s
      }
      if (cant) { expect(bogeys).toBeGreaterThan(400); expect(bogeys).toBeLessThan(700) } else expect(bogeys).toBe(0)
    }
  })

  it('covers every score in a level over many deals', () => {
    for (const level of ['Easy', 'Medium'] as const) {
      const seen = new Set<number>(), rng = seeded(3)
      for (let i = 0; i < 4000; i++) seen.add(deal(level, 0, rng))
      expect(seen.size).toBe(SPECS[level].hi - SPECS[level].lo + 1)
    }
  })

  it('deals the same cards for the same seed', () => {
    const run = (seed: number) => { const rng = seeded(seed); let p = 0; return Array.from({ length: 20 }, () => (p = deal('Hard', p, rng))) }
    expect(run(42)).toEqual(run(42))
    expect(run(42)).not.toEqual(run(43))
  })

  it('tags sessions and bests by level', () => {
    expect(levelTag('Hard')).toBe('checkout:Hard')
    expect(bestKey('Easy')).toBe('checkout:Easy')
  })
})

describe('scoring', () => {
  it('scores par checkouts with the shared combo multiplier, over par at half, the rest nothing', () => {
    expect(points('par', 100, 1)).toBe(100)
    expect(points('par', 100, 3)).toBe(100 * comboMult(3))
    expect(points('par', 121, 10)).toBe(121 * 4)
    expect(points('over', 41, 0)).toBe(21)
    expect(points('bust', 100, 5)).toBe(0)
    expect(points('noout', 100, 5)).toBe(0)
    expect(points('proof', 169, 1)).toBe(PROOF_POINTS)
    expect(points('proof', 169, 6)).toBe(PROOF_POINTS * 3)
  })

  it('keeps the combo only for par and proofs, and gives XP to match', () => {
    expect((['par', 'proof', 'over', 'bust', 'noout'] as const).filter(keepsCombo)).toEqual(['par', 'proof'])
    expect(xpFor('par', 3, 500)).toBe(xpForAnswer(3, 500))
    expect(xpFor('proof', 1, 9000)).toBe(xpForAnswer(1, 9000))
    expect(xpFor('over', 0, 500)).toBe(5)
    expect(xpFor('bust', 4, 500)).toBe(0)
    expect(xpFor('noout', 4, 500)).toBe(0)
  })

  it('has a 90 second run and a 10 second penalty for a wrong claim', () => {
    expect(RUN_SECONDS).toBe(90)
    expect(CLAIM_PENALTY).toBe(10)
  })
})

describe('typing a dart', () => {
  it('reads singles, doubles, trebles and the bull', () => {
    expect(parseDart('t20')?.label).toBe('T20')
    expect(parseDart(' D16 ')?.label).toBe('D16')
    expect(parseDart('7')?.label).toBe('7')
    expect(parseDart('s19')?.label).toBe('19')
    expect(parseDart('25')?.label).toBe('25')
    for (const b of ['b', 'Bull', 'db', 'D25']) expect(parseDart(b)?.label).toBe('Bull')
  })

  it('refuses what is not a dart', () => {
    for (const t of ['', 't25', '21', 'x5', 't', '0', 'd0', '100', 'bul']) expect(parseDart(t), t).toBeUndefined()
  })

  it('reads every dart from its own label', () => {
    for (const d of DARTS) expect(parseDart(d.label)).toBe(d)
  })
})

describe('the board', () => {
  it('has the numbers in the real order, each once', () => {
    expect([...ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(ORDER.slice(0, 3)).toEqual([20, 1, 18])
  })

  it('lands every dart where it is aimed', () => {
    for (const d of DARTS) {
      const [x, y] = spotOf(d)
      expect(hitAt(x, y)?.d, d.label).toBe(d)
    }
  })

  it('scores the top of the board as 20, the right as 6 and the bottom as 3', () => {
    expect(hitAt(0, -(R.tIn + R.tOut) / 2)?.d.label).toBe('T20')
    expect(hitAt(0, -(R.dIn + R.dOut) / 2)?.d.label).toBe('D20')
    expect(hitAt(30, 0)?.d.label).toBe('6')
    expect(hitAt(0, 30)?.d.label).toBe('3')
    expect(hitAt(-30, 0)?.d.label).toBe('11')
  })

  it('reads the bull, the 25 and off the board', () => {
    expect(hitAt(0, 0)?.d.label).toBe('Bull')
    expect(hitAt(R.bull, 0)?.d.label).toBe('Bull')
    expect(hitAt(R.outer - 0.5, 0)?.d.label).toBe('25')
    expect(hitAt(R.dOut + 1, 0)).toBeNull()
    expect(hitAt(0, R.edge)).toBeNull()
  })

  it('tells the inside single band from the outside one', () => {
    expect(hitAt(0, -30)).toMatchObject({ inner: true })
    expect(hitAt(0, -70)).toMatchObject({ inner: false })
    expect(hitAt(0, -30)?.d.label).toBe('20')
    expect(hitAt(0, -70)?.d.label).toBe('20')
  })

  it('splits wedges on their edges, 9 degrees either side of the middle', () => {
    const at = (deg: number, r = 40) => hitAt(r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180))?.d.n
    for (let i = 0; i < 20; i++) {
      expect(at(centre(i))).toBe(ORDER[i])
      expect(at(centre(i) - 8.9)).toBe(ORDER[i])
      expect(at(centre(i) + 8.9)).toBe(ORDER[i])
    }
  })

  it('gives each ring its band', () => {
    expect(ringBand('T', false)).toEqual([R.tIn, R.tOut])
    expect(ringBand('D', true)).toEqual([R.dIn, R.dOut])
    expect(ringBand('S', true)).toEqual([R.outer, R.tIn])
    expect(ringBand('S', false)).toEqual([R.tOut, R.dIn])
  })
})
