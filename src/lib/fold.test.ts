import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  allOn, apply, blunder, canon, deal, faceOf, HEXOMINOES, isNet, LEVELS, levelKey, makeRound, NETS, norm, NORMAL, normals, palNet, partFor, peel,
  plan, QUARTER, reopen, rot, RUN, starsFor, stick, STRAIGHT, tally, TO_STICK, TURNS, TWISTY, variants, wrongSquares, xpForRun,
  type Desk, type Face, type Level, type M3, type Part, type Round, type Sq,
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

/** The box, worked out by rolling a die over the net: which square covers the side opposite another, and each square's neighbours on the box. */
function rolled(sqs: readonly Sq[]): Die[] {
  const dice: Die[] = []
  dice[0] = { D: 0, U: 1, N: 2, S: 3, E: 4, W: 5 }
  const queue = [0]
  while (queue.length) {
    const i = queue.shift()!
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = sqs.findIndex(s => s[0] === sqs[i][0] + dx && s[1] === sqs[i][1] + dy)
      if (j >= 0 && !dice[j]) { dice[j] = roll(dice[i], dx, dy); queue.push(j) }
    }
  }
  return dice
}

describe('where each square of a pal ends up', () => {
  it('matches rolling a die, for all 11 nets every way round, wherever the face is', () => {
    for (const s of NETS) for (const v of variants(s)) {
      const dice = rolled(v)
      for (let face = 0; face < 6; face++) for (let r = 0; r < 4; r++) {
        const n = palNet(v, face, r)
        // With the die standing on the face's square, its far side is the back, and the side toward the face's own up is the head.
        // The paper is seen from outside the box, so the die (rolling on top of the paper) has left and right the way you see them.
        const d = dice[face], round4 = [d.N, d.E, d.S, d.W]
        const want: Record<Face, number> = { front: d.D, back: d.U, top: round4[r], right: round4[(r + 1) % 4], bottom: round4[(r + 2) % 4], left: round4[(r + 3) % 4] }
        expect(n.place.map(at => want[at])).toEqual(dice.map(x => x.D))
        expect(n.up[face]).toBe(r)
      }
    }
  })

  it('reads a cross by eye: head above the face, bottom below, a side each way, the back two squares on', () => {
    expect(palNet(CROSS, 2, 0).place).toEqual(['top', 'left', 'front', 'right', 'bottom', 'back'])
    // Printed upside down, the head is below it and left and right swap.
    expect(palNet(CROSS, 2, 2).place).toEqual(['bottom', 'right', 'front', 'left', 'top', 'back'])
  })

  it('says which way up each side stands: whatever is up on the paper points to the lid once folded', () => {
    const n = palNet(CROSS, 2, 0)
    // The sides stand the way they lie. The back comes round over the bottom, so it lies upside down.
    expect(n.up).toEqual([0, 0, 0, 0, 0, 2])
    for (const s of NETS) for (let f = 0; f < 6; f++) for (const u of palNet(s, f, 1).up) expect(QUARTER[u]).toBeDefined()
  })

  it('knows what belongs on each side', () => {
    const all: Face[] = ['front', 'back', 'left', 'right', 'top', 'bottom']
    expect(all.map(f => partFor(f, null))).toEqual([null, 'back', 'side', 'side', 'top', 'feet'])
    expect(all.map(f => partFor(f, 'left'))).toEqual([null, 'back', 'hold', 'side', 'top', 'feet'])
    expect(partFor('right', 'right')).toBe('hold')
  })
})

describe('rounds', () => {
  it('splits the nets into six with a strip of four and five that twist', () => {
    expect([STRAIGHT.length, TWISTY.length]).toEqual([6, 5])
  })

  for (const level of LEVELS) it(`deals fair ${level} pals`, () => {
    const rng = seeded(level.length * 101)
    const faces = new Set<number>(), turns = new Set<number>(), holds = new Set<string | null>()
    let last: Round | undefined
    for (let n = 0; n < 150; n++) {
      const r = makeRound(level, rng, last)
      expect(isNet(r.net.sqs)).toBe(true)
      if (last) expect(canon(r.net.sqs)).not.toBe(canon(last.net.sqs))
      expect(new Set(r.net.place).size).toBe(6)
      expect(r.net.place[r.net.face]).toBe('front')
      // The face is always printed, and what's left off is exactly what's in the tray, in one of the level's sets.
      expect(r.printed[r.net.face]).toBe(true)
      const missing = r.parts.filter((_, i) => !r.printed[i])
      expect([...missing].sort()).toEqual([...r.tray].sort())
      expect(TO_STICK[level].map(s => [...s].sort().join())).toContain([...r.tray].sort().join())
      expect(r.parts.filter(p => p === 'hold')).toHaveLength(level === 'Hard' ? 1 : 0)
      const kinds = level === 'Hard' ? TWISTY : level === 'Normal' ? NETS : STRAIGHT
      expect(kinds.map(canon)).toContain(canon(r.net.sqs))
      if (level === 'Learn' || level === 'Easy') expect(r.net.faceR).toBe(0)
      faces.add(r.net.face); turns.add(r.net.faceR); holds.add(r.hold); last = r
    }
    expect(faces.size).toBe(6)
    expect(turns.size).toBe(level === 'Learn' || level === 'Easy' ? 1 : 4)
    expect(holds).toEqual(new Set(level === 'Hard' ? ['left', 'right'] : [null]))
  })

  it('has one right way to put a pal together, but for two plain paws', () => {
    const count = (r: Round) => {
      const free = r.parts.flatMap((_, i) => (r.printed[i] ? [] : [i])), seen = new Set<string>()
      const go = (d: Desk, k: number) => {
        if (k === free.length) { if (wrongSquares(r, d).length === 0) seen.add(d.on.join()); return }
        d.tray.forEach((t, j) => { if (t) go(stick(r, d, { tray: j }, free[k])!, k + 1) })
      }
      go(deal(r), 0)
      return seen.size
    }
    const rng = seeded(5)
    for (const level of LEVELS) for (let n = 0; n < 12; n++) expect(count(makeRound(level, rng))).toBe(1)
  })

  it('gives the same pal for the same seed', () => {
    expect(makeRound('Hard', seeded(42))).toEqual(makeRound('Hard', seeded(42)))
    expect(makeRound('Easy').tray).toHaveLength(3)
  })
})

describe('sticking and folding', () => {
  const NET = palNet(CROSS, 2, 0)
  const make = (tray: Part[], hold: 'left' | 'right' | null = null): Round => {
    const parts = NET.place.map(at => partFor(at, hold))
    return { net: NET, parts, printed: parts.map(p => p === null || !tray.includes(p)), tray, hold }
  }
  const [HEAD, LEFT, FACE, RIGHT, FEET, BACK] = [0, 1, 2, 3, 4, 5]

  it('sticks from the tray, swaps with what is there, and moves between squares', () => {
    const r = make(['top', 'back', 'feet'])
    let d = deal(r)
    expect(d.on).toEqual([null, 'side', null, 'side', null, null])
    d = stick(r, d, { tray: 0 }, BACK)!
    expect([d.on[BACK], d.tray]).toEqual(['top', [null, 'back', 'feet']])
    // Onto a square that's taken: the one that was there goes back to the same place in the tray.
    d = stick(r, d, { tray: 1 }, BACK)!
    expect([d.on[BACK], d.tray]).toEqual(['back', [null, 'top', 'feet']])
    d = stick(r, d, { tray: 1 }, HEAD)!
    d = stick(r, d, { square: BACK }, HEAD)!
    expect([d.on[HEAD], d.on[BACK]]).toEqual(['back', 'top'])
    expect(allOn(d)).toBe(false)
    d = stick(r, d, { tray: 2 }, FEET)!
    expect(allOn(d)).toBe(true)
  })

  it('refuses the face, printed squares, empty places and squares off the net', () => {
    const r = make(['top', 'back']), d = deal(r)
    expect(stick(r, d, { tray: 0 }, FACE)).toBeNull()
    expect(stick(r, d, { tray: 0 }, LEFT)).toBeNull()
    expect(stick(r, d, { tray: 0 }, 9)).toBeNull()
    expect(stick(r, d, { square: LEFT }, HEAD)).toBeNull()
    expect(stick(r, d, { square: HEAD }, BACK)).toBeNull()
    expect(stick(r, stick(r, d, { tray: 0 }, HEAD)!, { tray: 0 }, BACK)).toBeNull()
    expect(peel(r, d, HEAD)).toBeNull()
    expect(peel(r, d, LEFT)).toBeNull()
  })

  it('peels one off into the first free place', () => {
    const r = make(['top', 'back'])
    let d = stick(r, stick(r, deal(r), { tray: 0 }, HEAD)!, { tray: 1 }, BACK)!
    d = peel(r, d, BACK)!
    expect([d.on[BACK], d.tray]).toEqual([null, ['back', null]])
  })

  it('keeps what was right after a silly fold and hands the rest back', () => {
    const r = make(['top', 'back', 'feet'])
    let d = deal(r)
    d = stick(r, d, { tray: 2 }, FEET)!; d = stick(r, d, { tray: 0 }, BACK)!; d = stick(r, d, { tray: 1 }, HEAD)!
    expect(wrongSquares(r, d)).toEqual([HEAD, BACK])
    const o = reopen(r, d)
    expect([o.on[HEAD], o.on[BACK], o.on[FEET]]).toEqual([null, null, 'feet'])
    expect(o.tray.filter(Boolean).sort()).toEqual(['back', 'top'])
    expect(reopen(r, o)).toEqual(o)
  })

  it('points at the silliest mistake, and knows a mirror mix-up when it sees one', () => {
    const r = make(['top', 'back', 'feet'])
    expect(blunder(r, deal(r))).toBeNull()
    let d = stick(r, stick(r, stick(r, deal(r), { tray: 0 }, BACK)!, { tray: 1 }, FEET)!, { tray: 2 }, HEAD)!
    expect(blunder(r, d)).toEqual({ part: 'feet', at: 'top', mirror: false })
    const h = make(['side', 'hold'], 'right')
    d = stick(h, stick(h, deal(h), { tray: 0 }, RIGHT)!, { tray: 1 }, LEFT)!
    expect(blunder(h, d)).toEqual({ part: 'hold', at: 'left', mirror: true })
  })
})

describe('scoring', () => {
  it('counts silly folds as extra tries, and gives stars for a run', () => {
    expect(RUN).toBe(5)
    expect(tally(0)).toEqual({ correct: 5, attempted: 5 })
    expect(tally(3)).toEqual({ correct: 5, attempted: 8 })
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 2, 1, 1])
  })

  it('gives more XP for harder levels and a clean run', () => {
    const at = (l: Level) => xpForRun(l, 1)
    expect(LEVELS.map(at)).toEqual([30, 40, 70, 110])
    expect(xpForRun('Hard', 3)).toBe(130)
    expect(levelKey('Hard')).toBe('fold:Hard')
  })
})
