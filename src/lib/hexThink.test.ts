import { describe, expect, it } from 'vitest'
import { empty, flipCell, nbrs, PI, race, winner, YOU, type Cell } from './hex'
import { alone, bridges, mirrored, news, other, spread, think, thinkNow } from './hexThink'
import { seeded } from './rng'

/** Rows as strings: `y` yours, `p` Pi's, `.` empty. */
const board = (...rows: string[]): Cell[] => [...rows.join('')].map(c => (c === 'y' ? YOU : c === 'p' ? PI : 0))

describe('fair starts', () => {
  it('gives Pi your hexes in the mirror, so neither side is ahead', () => {
    for (let s = 1; s <= 40; s++) for (const [n, k] of [[5, 0], [6, 1], [7, 2]] as const) {
      const c = mirrored(n, k, seeded(s))
      expect(c.filter(v => v === YOU)).toHaveLength(k)
      expect(c.filter(v => v === PI)).toHaveLength(k)
      c.forEach((v, i) => { if (v) expect(c[flipCell(n, i)]).toBe(other(v)) })
      expect(race(n, c, YOU).need).toBe(race(n, c, PI).need)
      // Nobody starts holding hands, or right up against a rival.
      c.forEach((v, i) => { if (v) expect(nbrs(n, i).filter(j => c[j] && j !== flipCell(n, i))).toEqual([]) })
    }
  })
  it('places as many as fit when asked for too many', () => {
    const c = mirrored(3, 9, seeded(1)), y = c.filter(v => v === YOU).length
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(5)
    expect(c.filter(v => v === PI)).toHaveLength(y)
  })
})

describe('who holds hands', () => {
  it('spreads through one side only, counting steps', () => {
    const c = board('y..', 'yy.', 'p.y')
    expect([...spread(3, c, [0])]).toEqual([[0, 0], [3, 1], [4, 2]])
    expect(spread(3, c, [6]).size).toBe(1)
  })
  it('is alone only without a friend and away from its own banks', () => {
    expect(alone(3, board('...', '.y.', '...'), 4)).toBe(true)
    expect(alone(3, board('.y.', '.y.', '...'), 4)).toBe(false)
    expect(alone(3, board('.p.', '.y.', '...'), 4)).toBe(true)
    // Your banks are the first and last rows, Pi's the first and last columns.
    for (const i of [1, 7]) { const c = empty(3); c[i] = YOU; expect(alone(3, c, i)).toBe(false); c[i] = PI; expect(alone(3, c, i)).toBe(true) }
    for (const i of [3, 5]) { const c = empty(3); c[i] = PI; expect(alone(3, c, i)).toBe(false); c[i] = YOU; expect(alone(3, c, i)).toBe(true) }
    expect(alone(3, empty(3), 4)).toBe(false)
  })
})

describe('bridges', () => {
  it('finds two hexes with two empty ones between them, and each gap joins them', () => {
    const c = board('..y', '...', '.y.')
    const [b, ...rest] = bridges(3, c, YOU)
    expect(rest).toEqual([])
    expect([b.a, b.b, ...b.gaps].sort()).toEqual([2, 4, 5, 7])
    for (const g of b.gaps) { const d = [...c]; d[g] = YOU; expect(spread(3, d, [b.a]).has(b.b)).toBe(true) }
  })
  it('is gone once a gap is taken, or the two are joined some other way', () => {
    expect(bridges(3, board('..y', '.p.', '.y.'), YOU)).toEqual([])
    expect(bridges(3, board('..y', '.y.', '.y.'), YOU)).toEqual([])
    expect(bridges(3, board('..y', '...', '.y.'), PI)).toEqual([])
  })
})

describe('the rival that reads ahead', () => {
  const near = { wins: board('.y..', '.y..', '.y..', 'p.p.'), blocks: board('p..y', 'ppp.', '.y..', '.y..') }
  it('takes a win, and stops one', () => {
    for (let s = 1; s <= 5; s++) {
      const a = thinkNow(4, near.wins, YOU, 500, seeded(s)), w = [...near.wins]; w[a.move] = YOU
      expect(winner(4, w)).toBe(YOU)
      const b = thinkNow(4, near.blocks, YOU, 500, seeded(s)), x = [...near.blocks]; x[b.move] = YOU
      expect(race(4, near.blocks, PI).need).toBe(1)
      expect(race(4, x, PI).need).toBeGreaterThan(1)
    }
  })
  it('sees a sure win and a lost cause', () => {
    const c = board('.y.', '.y.', 'p.p')
    const r = thinkNow(3, c, YOU, 300, seeded(2)), d = [...c]; d[r.move] = YOU
    expect(winner(3, d)).toBe(YOU)
    expect(r.win).toBeGreaterThan(0.9)
    expect(thinkNow(3, board('yy.', '.y.', '...'), PI, 300, seeded(2)).win).toBeLessThan(0.1)
  })
  it('answers the same for the same seed, only ever on an empty hex, and pauses along the way', () => {
    const c = mirrored(5, 1, seeded(3))
    expect(thinkNow(5, c, PI, 200, seeded(9))).toEqual(thinkNow(5, c, PI, 200, seeded(9)))
    const g = think(5, c, PI, 200, seeded(9)); let pauses = 0, r = g.next()
    while (!r.done) { pauses++; r = g.next() }
    expect(pauses).toBe(3)
    expect(c[r.value.move]).toBe(0)
  })
  it('plays out a board with one hex left', () => {
    const c = board('ypy', 'pyp', 'yp.')
    expect(thinkNow(3, c, YOU, 80, seeded(1)).move).toBe(8)
  })
  it('beats a player who puts hexes anywhere', () => {
    let won = 0
    for (let s = 1; s <= 12; s++) {
      const rng = seeded(s), c = empty(4)
      for (let t = 0; !winner(4, c); t++) {
        const open = c.flatMap((v, i) => (v ? [] : [i]))
        if (t % 2) c[thinkNow(4, c, PI, 120, rng).move] = PI; else c[open[Math.floor(rng() * open.length)]] = YOU
      }
      if (winner(4, c) === PI) won++
    }
    expect(won).toBeGreaterThanOrEqual(10)
  })
})

describe('what a move did', () => {
  const after = (c: Cell[], i: number, who: 1 | 2) => { const d = [...c]; d[i] = who; return news(Math.sqrt(c.length), c, d, i, who) }
  it('counts the hands it joined', () => {
    expect(after(board('y..', '...', 'y..'), 3, YOU)).toMatchObject({ size: 3, links: 2, won: true, close: false })
    expect(after(board('yy.', '...', '...'), 3, YOU)).toMatchObject({ size: 3, links: 1, won: false, close: true })
    expect(after(empty(3), 4, YOU)).toMatchObject({ size: 1, links: 0, bridge: false, cut: false, saved: false })
  })
  it('spots a bridge, a cut and a last-second save', () => {
    expect(after(board('..y', '...', '...'), 7, YOU).bridge).toBe(true)
    expect(after(board('...', '...', '.y.'), 2, YOU).bridge).toBe(true)
    const c = board('...', 'pp.', '...')
    expect(race(3, c, PI).need).toBe(1)
    expect(after(c, 0, YOU)).toMatchObject({ cut: false, saved: false })
    const d = board('..y', 'pp.', '...')
    expect(after(d, 5, YOU)).toMatchObject({ cut: true, saved: true })
  })
})
