import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  apply, canon, COLOURS, faceOf, HEXOMINOES, isNet, lastNet, LEVELS, levelKey, look, makeRound, makes, NETS, norm, NORMAL, normals, oppositePair, painted,
  plan, reveal, revealTurn, rot, RUN, SHOWN, squareOn, starsFor, tally, TURNS, turnsShowing, variants, why, WRONG, xpForRun,
  type Level, type M3, type Piece, type Sq, type View,
} from './fold'

// Folding is checked against a different method that knows nothing of the
// hinges: roll a die across the squares. Each roll tips the die onto its next
// side, and the face that ends up underneath is the one that square covers.
// Six squares make a cube when every roll agrees and each face is used once.

type Die = { D: number; U: number; N: number; S: number; E: number; W: number }
const roll = (d: Die, dx: number, dy: number): Die =>
  dx === 1 ? { ...d, D: d.E, W: d.D, U: d.W, E: d.U }
    : dx === -1 ? { ...d, D: d.W, E: d.D, U: d.E, W: d.U }
      : dy === 1 ? { ...d, D: d.S, N: d.D, U: d.N, S: d.U }
        : { ...d, D: d.N, S: d.D, U: d.S, N: d.U }
const sameDie = (a: Die, b: Die) => (Object.keys(a) as (keyof Die)[]).every(k => a[k] === b[k])

function rollsIntoCube(sqs: readonly Sq[]): boolean {
  const at = (x: number, y: number) => sqs.findIndex(s => s[0] === x && s[1] === y)
  const dice: (Die | null)[] = sqs.map(() => null)
  dice[0] = { D: 0, U: 1, N: 2, S: 3, E: 4, W: 5 }
  const queue = [0]
  while (queue.length) {
    const i = queue.shift()!
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = at(sqs[i][0] + dx, sqs[i][1] + dy)
      if (j < 0) continue
      const next = roll(dice[i]!, dx, dy)
      if (dice[j] === null) { dice[j] = next; queue.push(j) } else if (!sameDie(dice[j]!, next)) return false
    }
  }
  return new Set(dice.map(d => d!.D)).size === 6
}

const det = (m: M3) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
const mul = (a: M3, b: M3) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]))

const CROSS: Sq[] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]
const piece = (sqs: Sq[], cs: number[], marks?: number[]): Piece => ({ sqs, paint: cs.map((c, i) => ({ c, mark: marks ? marks[i] : null })) })
// The first demo net: pink in the middle, yellow above, green to the right.
const RIGHT = piece(CROSS, [2, 4, 3, 1, 0, 5])
const viewOf = (p: Piece, turn = TURNS[0]): View => look(painted(p), turn.m)
const flipX = (p: Piece): Piece => ({ sqs: p.sqs.map(([x, y]) => [-x, y] as Sq), paint: p.paint })

describe('folding', () => {
  it('finds the 35 shapes of six squares, and the 11 that make a cube, as rolling a die does', () => {
    expect(HEXOMINOES).toHaveLength(35)
    expect(new Set(HEXOMINOES.map(canon)).size).toBe(35)
    expect(NETS).toHaveLength(11)
    for (const s of HEXOMINOES) expect(isNet(s)).toBe(rollsIntoCube(s))
    // ...however the net is turned or flipped.
    for (const s of NETS) for (const v of variants(s)) expect(isNet(v)).toBe(true)
  })

  it('folds the cross the way you would by hand', () => {
    const faces = normals(norm(CROSS)).map(faceOf)
    expect(faces).toEqual(['top', 'left', 'front', 'right', 'bottom', 'back'])
    const p = plan(CROSS)
    expect(p.base).toBe(2)
    expect(p.dir).toEqual([ 'u', 'l', null, 'r', 'd', 'd' ])
    expect(p.parent).toEqual([2, 2, -1, 2, 2, 4])
  })

  it('counts a shape\'s looks: 4 for the cross and the T, 2 for the line, 8 for a lopsided L', () => {
    expect(variants(CROSS)).toHaveLength(4)
    expect(variants([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]])).toHaveLength(2)
    expect(variants([[0, 0], [1, 0], [2, 0], [1, 1], [1, 2], [1, 3]])).toHaveLength(4)
    expect(variants([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 4]])).toHaveLength(8)
  })

  it('turns like CSS: a quarter turn about each axis', () => {
    expect(apply(rot('x', 1), NORMAL.front)).toEqual(NORMAL.top)
    expect(apply(rot('y', 1), NORMAL.front)).toEqual(NORMAL.right)
    expect(apply(rot('z', 1), NORMAL.right)).toEqual(NORMAL.bottom)
    expect(rot('z', -1)).toEqual(rot('z', 3))
    expect(rot('x', 4)).toEqual(rot('x', 0))
  })

  it('has all 24 turns of a cube, and no others', () => {
    expect(TURNS).toHaveLength(24)
    expect(new Set(TURNS.map(t => t.m.join())).size).toBe(24)
    for (const t of TURNS) expect(det(t.m)).toBe(1)
    const all = new Set(TURNS.map(t => t.m.join()))
    for (const a of TURNS) for (const b of TURNS) expect(all.has(mul(a.m, b.m).join())).toBe(true)
    expect(TURNS[0].q).toEqual([0, 0, 0])
  })
})

describe('painted nets', () => {
  it('shows pink in front, yellow on top and green on the right for the first demo net', () => {
    expect(viewOf(RIGHT).map(v => COLOURS[v.c])).toEqual(['pink', 'yellow', 'green'])
    expect(viewOf(RIGHT).map(v => v.face)).toEqual(SHOWN)
    expect(why(RIGHT, viewOf(RIGHT))).toBe('ok')
    expect(oppositePair(RIGHT, viewOf(RIGHT))).toBeNull()
    expect(revealTurn(RIGHT, viewOf(RIGHT)).m).toEqual(TURNS[0].m)
  })

  it('shows each colour-corner in exactly one way, since all six colours differ', () => {
    for (const t of TURNS) expect(turnsShowing(RIGHT, viewOf(RIGHT, t))).toEqual([t])
  })

  it('never makes the cube from a mirror image', () => {
    const rng = seeded(7)
    for (let n = 0; n < 300; n++) {
      const r = makeRound('Easy', rng)
      const p = r.options[r.answer]
      expect(why(flipX(p), r.view)).toBe('mirror')
    }
  })

  it('names the two colours that land opposite', () => {
    // Pink and yellow sit two apart in a row, so they fold onto opposite faces.
    const opp = piece([[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]], [0, 3, 1, 2, 4, 5])
    const v = viewOf(RIGHT)
    expect(why(opp, v)).toBe('opposite')
    expect(oppositePair(opp, v)?.map(c => COLOURS[c]).sort()).toEqual(['pink', 'yellow'])
    const r = reveal(opp, v)
    expect(r.why).toBe('opposite')
    if (r.why !== 'opposite') return
    expect(r.rings.map(i => opp.paint[i].c).sort()).toEqual([2, 3])
    // The turn still shows the front it can.
    expect(look(painted(opp), r.turn.m)[0].c).toBe(v[0].c)
  })

  it('shows which colour a mirror net puts on the right', () => {
    const mirror = piece(CROSS, [2, 1, 3, 4, 0, 5])
    const v = viewOf(RIGHT)
    const r = reveal(mirror, v)
    expect(r.why).toBe('mirror')
    if (r.why !== 'mirror') return
    expect([r.front, r.top, r.want, r.got].map(c => COLOURS[c])).toEqual(['pink', 'yellow', 'green', 'blue'])
    expect(r.rings).toEqual([squareOn(mirror, r.turn.m, 'right')])
    expect(mirror.paint[r.rings[0]].c).toBe(4)
  })

  it('checks the symbols by each edge on Hard', () => {
    const marked = piece(CROSS, [2, 4, 3, 1, 0, 5], [0, 1, 2, 3, 0, 1])
    const v = viewOf(marked)
    expect(v.every(x => x.mark !== null)).toBe(true)
    expect(why(marked, v)).toBe('ok')
    expect(reveal(marked, v).rings).toHaveLength(3)
    // Turn the symbol on the top square: the colours still fit, the symbol doesn't.
    const off = piece(CROSS, [2, 4, 3, 1, 0, 5], [1, 1, 2, 3, 0, 1])
    expect(why(off, v)).toBe('mark')
    const r = reveal(off, v)
    expect(r.why).toBe('mark')
    expect(r.rings).toEqual([0])
    // A plain piece never matches a marked view, and a marked piece never matches a plain one.
    expect(makes(RIGHT, v)).toBe(false)
    expect(makes(marked, viewOf(RIGHT))).toBe(false)
  })

  it('finds the square on each face after a turn', () => {
    expect(SHOWN.map(f => squareOn(RIGHT, TURNS[0].m, f))).toEqual([2, 0, 3])
  })
})

describe('rounds', () => {
  const SIZE: Record<Level, number> = { Easy: 3, Normal: 3, Hard: 4 }
  for (const level of LEVELS) it(`builds fair ${level} rounds`, () => {
    const rng = seeded(level.length * 101)
    const seen = new Set<number>()
    for (let n = 0; n < 120; n++) {
      const r = makeRound(level, rng)
      seen.add(r.answer)
      expect(r.options).toHaveLength(SIZE[level])
      expect(r.why).toHaveLength(SIZE[level])
      // Exactly one net makes the cube, and it's the answer.
      expect(r.options.map(p => makes(p, r.view))).toEqual(r.options.map((_, i) => i === r.answer))
      // Each net fails for the reason given, and the reasons are one of the level's sets.
      expect(r.options.map(p => why(p, r.view))).toEqual(r.why)
      const wrongs = r.why.filter(w => w !== 'ok').sort()
      expect(WRONG[level].map(s => [...s].sort().join())).toContain(wrongs.join())
      // Every net is a different shape, and a real net.
      expect(new Set(r.options.map(p => canon(p.sqs))).size).toBe(SIZE[level])
      for (const p of r.options) expect(isNet(p.sqs)).toBe(true)
      // The answer, turned the round's way, shows the view; symbols only on Hard.
      expect(look(painted(r.options[r.answer]), r.turn.m)).toEqual(r.view)
      expect(r.view.every(x => (x.mark !== null) === (level === 'Hard'))).toBe(true)
      for (const p of r.options) expect(new Set(p.paint.map(q => q.c)).size).toBe(6)
    }
    // The answer moves around.
    expect(seen.size).toBe(SIZE[level])
  })

  it('gives the same round for the same seed', () => {
    expect(makeRound('Hard', seeded(42))).toEqual(makeRound('Hard', seeded(42)))
    expect(makeRound('Normal').options).toHaveLength(3)
  })
})

describe('when only one net is left', () => {
  it('names it, and stays quiet while there is still a choice', () => {
    expect(lastNet(3, [])).toBeNull()
    expect(lastNet(3, [1])).toBeNull()
    expect(lastNet(3, [0, 1])).toBe(2)
    expect(lastNet(3, [2, 0])).toBe(1)
    // Hard has four nets, so it takes three wrong ones.
    expect(lastNet(4, [3, 0])).toBeNull()
    expect(lastNet(4, [3, 0, 1])).toBe(2)
  })

  for (const level of LEVELS) it(`is always the net that makes the cube on ${level}`, () => {
    const rng = seeded(level.length * 31)
    for (let n = 0; n < 60; n++) {
      const r = makeRound(level, rng)
      const wrong = r.options.map((_, i) => i).filter(i => !makes(r.options[i], r.view))
      expect(lastNet(r.options.length, wrong)).toBe(r.answer)
      expect(lastNet(r.options.length, wrong.slice(1))).toBeNull()
    }
  })
})

describe('scoring', () => {
  it("doesn't count a cube the game had to show as one you got right", () => {
    expect(tally(0, 0)).toEqual({ correct: 6, attempted: 6 })
    expect(tally(2, 0)).toEqual({ correct: 6, attempted: 8 })
    // The same two wrong nets on one cube of three: five right out of seven tries.
    expect(tally(2, 1)).toEqual({ correct: 5, attempted: 7 })
    expect(tally(12, 6)).toEqual({ correct: 0, attempted: 12 })
  })

  it('gives stars for a run', () => {
    expect(RUN).toBe(6)
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 2, 1, 1])
  })

  it('gives more XP for harder levels and a clean run', () => {
    expect(xpForRun('Easy', 1)).toBe(30)
    expect(xpForRun('Normal', 3)).toBe(80)
    expect(xpForRun('Hard', 3)).toBe(120)
    expect(levelKey('Hard')).toBe('fold:Hard')
  })
})
