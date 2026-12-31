import { describe, expect, it } from 'vitest'
import { empty, nbrs, PI, race, winner, YOU, type Cell } from './hex'
import { alone, thinkNow } from './hexThink'
import {
  apart, beat, crowned, gifts, HEARTS, lead, markFor, newRoad, opening, over, paintable, parseRoad, play, put, RIVALS, rivalTurn, roadTag, shoved, shoves, stumble, take, TRICKS, xpForRoad,
  type Act, type Rival, type RivalId, type Road, type Trick,
} from './hexRivals'
import { seeded } from './rng'

const board = (...rows: string[]): Cell[] => [...rows.join('')].map(c => (c === 'y' ? YOU : c === 'p' ? PI : 0))
const rival = (id: RivalId, extra: Partial<Rival> = {}): Rival => ({ ...RIVALS.find(r => r.id === id)!, ...extra })
const turn = (r: Rival, c: readonly Cell[], { k = 1, mark = null as number | null, copied = [] as Trick[], seed = 1 } = {}) => {
  const g = rivalTurn(r, c, k, mark, copied, seeded(seed))
  for (;;) { const x = g.next(); if (x.done) return x.value }
}
const after = (c: readonly Cell[], acts: readonly Act[]) => acts.reduce<Cell[]>((b, a) => play(b, a), [...c])

describe('the six', () => {
  it('get bigger boards along the road, and only say what they are', () => {
    expect(RIVALS.map(r => r.id)).toEqual(['pip', 'dash', 'swipe', 'twins', 'hoot', 'pi'])
    RIVALS.forEach((r, k) => { if (k) expect(r.n).toBeGreaterThanOrEqual(RIVALS[k - 1].n); expect(r.rule).toMatch(/\.$/) })
  })
  it('open fairly, except Dash, who starts two ahead', () => {
    for (const r of RIVALS) for (let s = 1; s <= 30; s++) {
      const c = opening(r, seeded(s)), y = c.filter(v => v === YOU).length, p = c.filter(v => v === PI).length
      expect(c).toHaveLength(r.n * r.n)
      expect([y, p]).toEqual(r.id === 'dash' ? [0, 2] : r.n === 7 ? [2, 2] : [1, 1])
      if (r.id === 'dash') expect(race(r.n, c, PI).need).toBeLessThan(r.n)
    }
  })
})

describe('tricks', () => {
  it('shoves a touching rival straight away, onto open water only', () => {
    const c = board('....', '.yp.', '.p..', '....')
    const s = shoves(4, c, YOU)
    expect(s).toContainEqual({ from: 6, to: 7 })
    expect(s).toContainEqual({ from: 9, to: 13 })
    for (const { from, to } of s) {
      expect(c[from]).toBe(PI)
      expect(c[to]).toBe(0)
      expect(nbrs(4, from)).toContain(to)
      const d = shoved(c, { from, to })
      expect([d[from], d[to]]).toEqual([0, PI])
      expect(d.filter(Boolean)).toHaveLength(3)
    }
    // Off the edge, or somebody in the way: nothing to push.
    expect(shoves(3, board('.yp', '...', '...'), YOU)).toEqual([])
    expect(shoves(3, board('ypy', '...', '...'), YOU)).toEqual([])
    expect(shoves(4, c, PI).every(x => c[x.from] === YOU)).toBe(true)
  })
  it('paints only a hex that holds nobody', () => {
    const c = board('.p..', '....', 'yp..', '.p..')
    expect(paintable(4, c, YOU)).toEqual([1])
    expect(paintable(4, c, PI)).toEqual([8])
  })
  it("keeps a Double's hexes from touching", () => {
    const c = board('....', '.y..', '....', '...p'), open = apart(4, c, [5])
    expect(open.length).toBe(16 - 2 - nbrs(4, 5).length)
    for (const i of open) { expect(c[i]).toBe(0); expect(nbrs(4, i)).not.toContain(5) }
    expect(apart(4, c, [5, 15]).length).toBeLessThan(open.length)
    expect(apart(2, board('y.', '.y'), [0, 3])).toEqual([])
  })
  it('knows who is ahead, also when a side is cut off', () => {
    expect(lead(3, empty(3), YOU)).toBe(0)
    expect(lead(3, board('.y.', '.y.', '...'), YOU)).toBeGreaterThan(0)
    expect(lead(3, board('.y.', '.y.', '.y.'), YOU)).toBe(20)
  })
  it('has a name and a line for each', () => { for (const t of Object.values(TRICKS)) expect(t.line).toMatch(/\.$/) })
})

describe("a rival's turn", () => {
  it('always takes a win that is there, and stops there', () => {
    for (const r of RIVALS) {
      const c = empty(r.n); for (let i = 0; i < r.n - 1; i++) c[r.n + i] = PI
      const { acts } = turn(r, c, { k: 4, copied: ['double'] })
      expect(acts).toHaveLength(1)
      expect(winner(r.n, after(c, acts))).toBe(PI)
    }
  })
  it('Pip often plays anywhere, but never on a taken hex', () => {
    const seen = new Set<number>(), c = board('y....', '.....', '..p..', '.....', '.....')
    for (let s = 1; s <= 40; s++) { const [a] = turn(rival('pip'), c, { seed: s }).acts as { at: number }[]; expect(c[a.at]).toBe(0); seen.add(a.at) }
    expect(seen.size).toBeGreaterThan(8)
  })
  it('Dash runs his shortest way, and stops to block once you are close', () => {
    const r = rival('dash')
    for (let s = 1; s <= 20; s++) {
      const c = opening(r, seeded(s)), { acts } = turn(r, c, { seed: s })
      expect(race(6, after(c, acts), PI).need).toBe(race(6, c, PI).need - 1)
    }
    // Four of yours in a row and one way left: running on would lose on the spot.
    const c = board('...y..', '...y..', '...y..', '...y..', 'p.....', '.p.p..'), close = put(c, 27, YOU)
    expect(race(6, close, YOU).need).toBe(1)
    const b = after(close, turn(r, close).acts)
    expect(race(6, b, YOU).need).toBeGreaterThan(1)
  })
  it('Swipe steals on every third turn, only the one she marked and only while it is alone', () => {
    const r = rival('swipe', { sims: 40 }), c = empty(6); c[14] = YOU; c[27] = PI
    expect(markFor(6, c)).toBe(14)
    expect(turn(r, c, { k: 3, mark: 14 }).acts).toEqual([{ kind: 'steal', at: 14 }])
    expect(play(c, { kind: 'steal', at: 14 })[14]).toBe(PI)
    expect(turn(r, c, { k: 2, mark: 14 }).acts[0].kind).toBe('place')
    expect(turn(r, c, { k: 3 }).acts[0].kind).toBe('place')
    const held = put(c, nbrs(6, 14)[0], YOU)
    expect(alone(6, held, 14)).toBe(false)
    expect(turn(r, held, { k: 3, mark: 14 }).acts[0].kind).toBe('place')
    expect(markFor(6, held)).toBeNull()
  })
  it('Swipe marks the one that hurts most', () => {
    const c = empty(6); c[14] = YOU; c[21] = YOU; c[13] = PI
    const m = markFor(6, c)!, hurt = (i: number) => lead(6, put(c, i, PI), PI)
    for (const i of paintable(6, c, PI)) expect(hurt(m)).toBeGreaterThanOrEqual(hurt(i))
  })
  it('the twins play two on every fourth turn, if there is room', () => {
    const r = rival('twins', { sims: 40 }), c = opening(r, seeded(3))
    expect(turn(r, c, { k: 3 }).acts).toHaveLength(1)
    const two = turn(r, c, { k: 4 }).acts as { at: number }[]
    expect(two).toHaveLength(2)
    expect(two[0].at).not.toBe(two[1].at)
    expect(two.every(a => c[a.at] === 0)).toBe(true)
  })
  it('Hoot reads ahead and has no tricks', () => {
    const c = opening(rival('hoot'), seeded(1))
    expect(turn(rival('hoot', { sims: 60 }), c, { k: 4, copied: ['double'] })).toEqual({ acts: [expect.objectContaining({ kind: 'place' })] })
  })
})

describe("Pi's copied tricks", () => {
  const r = rival('pi', { n: 5, sims: 150 })
  /** You are far ahead here: a line down the middle, two from home, with loose hexes about. */
  const behind = board('..y..', '..y..', 'p.y..', '...p.', '.y...')
  it('uses one only when behind, and hands it in', () => {
    expect(turn(r, behind).spent).toBeUndefined()
    const ahead = board('.....', 'p.pp.', '.....', '.....', 'y....')
    expect(turn(r, ahead, { copied: ['double', 'shove', 'paint'] }).spent).toBeUndefined()
  })
  for (const t of ['double', 'shove', 'paint'] as const) it(`can use a ${t}, and plays its normal hex as well`, () => {
    let used = 0
    for (let s = 1; s <= 60 && used < 3; s++) {
      const rng = seeded(s), c = empty(5)
      for (let k = 0; k < 4; k++) { c[thinkNow(5, c, YOU, 60, rng).move] = YOU; const o = c.flatMap((v, i) => (v ? [] : [i])); c[o[Math.floor(rng() * o.length)]] = PI; if (winner(5, c)) break }
      if (winner(5, c)) continue
      const { acts, spent } = turn(r, c, { copied: [t], seed: s })
      if (!spent) continue
      used++
      expect(spent).toBe(t)
      const b = after(c, acts)
      expect(acts[0].kind).toBe(t === 'double' ? 'place' : t)
      if (acts.length === 1) expect(winner(5, b)).not.toBe(0); else { expect(acts).toHaveLength(2); expect(acts[1].kind).toBe('place') }
      if (t === 'shove') expect(shoves(5, c, PI)).toContainEqual({ from: (acts[0] as { from: number }).from, to: (acts[0] as { to: number }).to })
      if (t === 'paint') expect(paintable(5, c, PI)).toContain((acts[0] as { at: number }).at)
      if (t === 'double') expect(nbrs(5, (acts[0] as { at: number }).at)).not.toContain((acts[1] as { at: number }).at)
      expect(b.filter(Boolean).length - c.filter(Boolean).length).toBe(t === 'double' ? 2 : acts.length - 1)
    }
    expect(used).toBeGreaterThan(0)
  })
  it('stops when the trick alone gets there', () => {
    // Your loose hex sits in the only hole of Pi's row: painting it finishes the line.
    const c = board('y.py', '.y..', 'ppyp', '....')
    const x = turn(rival('pi', { n: 4, sims: 60 }), c, { copied: ['paint'] })
    expect(x).toMatchObject({ acts: [{ kind: 'paint', at: 10 }], spent: 'paint' })
    expect(winner(4, after(c, x.acts))).toBe(PI)
  })
})

describe('the road', () => {
  const at = (r: Partial<Road>): Road => ({ ...newRoad(), ...r })
  it('starts whole, ends at no hearts or after all six', () => {
    let r = newRoad()
    expect([crowned(r), over(r)]).toEqual([false, false])
    for (let k = 0; k < RIVALS.length; k++) r = beat(r, 1000)
    expect(r).toMatchObject({ at: 6, hearts: 3, played: 6, ms: 6000 })
    expect(crowned(r)).toBe(true)
    let x = newRoad(); for (let k = 0; k < HEARTS; k++) x = stumble(x, 500)
    expect(x).toMatchObject({ at: 0, hearts: 0, played: 3, ms: 1500 })
    expect(over(x)).toBe(true)
  })
  it('always offers two gifts: new tricks first, a heart only when one is missing', () => {
    const bags: Trick[][] = [[], ['double'], ['double', 'shove'], ['double', 'shove', 'paint'], ['double', 'shove', 'paint', 'paint']]
    for (const bag of bags) for (const hearts of [1, 2, 3]) for (let s = 1; s <= 20; s++) {
      const g = gifts(at({ bag, hearts }), seeded(s))
      expect(g).toHaveLength(2)
      expect(new Set(g).size).toBe(2)
      if (hearts === HEARTS) expect(g).not.toContain('heart')
      if (!bag.length) for (const t of g) expect(bag).not.toContain(t)
      if (bag.length >= 3 && hearts < HEARTS) expect(g).toContain('heart')
    }
  })
  it('takes a trick, or a heart up to three', () => {
    expect(take(at({}), 'shove').bag).toEqual(['shove'])
    expect(take(at({ hearts: 1 }), 'heart').hearts).toBe(2)
    expect(take(at({}), 'heart').hearts).toBe(HEARTS)
  })
  it('comes back from storage, and drops anything broken', () => {
    const r = at({ at: 2, hearts: 2, bag: ['double', 'paint'], played: 4, ms: 9000 })
    expect(parseRoad(JSON.stringify(r))).toEqual(r)
    const bad: unknown[] = [null, 5, {}, { ...r, at: 6 }, { ...r, at: -1 }, { ...r, at: 1.5 }, { ...r, hearts: 0 }, { ...r, hearts: 4 }, { ...r, played: 0 }, { ...r, ms: -1 }, { ...r, ms: 'x' }, { ...r, bag: 'double' }, { ...r, bag: ['axe'] }, { ...r, at: 1 }]
    for (const b of bad) expect(parseRoad(JSON.stringify(b))).toBeNull()
    expect(parseRoad(null)).toBeNull()
    expect(parseRoad('{')).toBeNull()
  })
  it('pays more for each rival, and for hearts kept to the end', () => {
    expect(xpForRoad(at({}))).toBe(5)
    expect([1, 2, 3, 4, 5].map(k => xpForRoad(at({ at: k })))).toEqual([20, 50, 90, 140, 200])
    expect(xpForRoad(at({ at: 6, hearts: 1 }))).toBe(290)
    expect(xpForRoad(at({ at: 6, hearts: 3 }))).toBe(330)
    expect(roadTag(4)).toBe('hex:road:4')
  })
})
