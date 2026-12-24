import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  addMove, bestMove, blockers, cells, clearRoad, enc, EXIT_ROW, GOAL, grid, LEVELS, levelForPar, levelKey, makeBoard, N, par, parkBoard, parkKey, room, RULES, RUSH_KEY, RUSH_START, RUSH_TOP, rushBoard, rushPar, rushXp, slides, slideWord, starsFor, touches,
  won, xpForBoard, YOU, type Board, type Car, type Move,
} from './traffic'

/**
 * An independent model of the lot: a 6 × 6 picture as a string, one letter
 * per car, and a slide made of one-cell steps into an empty cell. Fewest
 * moves comes from a breadth-first search over the pictures, where a move is
 * one car stepped any number of cells the same way.
 */
const NAMES = 'ABCDEFGHIJKLMNOP'
function picture(cars: readonly Car[], pos: readonly number[]): string {
  const a = Array<string>(N * N).fill('.')
  cars.forEach((c, i) => {
    for (let k = 0; k < c.len; k++) {
      const r = c.dir === 'h' ? c.lane : pos[i] + k, col = c.dir === 'h' ? pos[i] + k : c.lane
      if (a[r * N + col] !== '.') throw new Error('overlap')
      a[r * N + col] = NAMES[i]
    }
  })
  return a.join('')
}
function stepOnce(p: string, car: string, dr: number, dc: number): string | null {
  const a = p.split(''), mine: number[] = []
  a.forEach((x, k) => { if (x === car) mine.push(k) })
  for (const k of mine) {
    const r = Math.floor(k / N) + dr, c = (k % N) + dc
    if (r < 0 || c < 0 || r >= N || c >= N) return null
    const t = a[r * N + c]
    if (t !== '.' && t !== car) return null
  }
  for (const k of mine) a[k] = '.'
  for (const k of mine) a[(Math.floor(k / N) + dr) * N + (k % N) + dc] = car
  return a.join('')
}
const youOut = (p: string) => p[EXIT_ROW * N + N - 1] === 'A'
/** Your car fills both cells of the bay, read off the picture. */
const youParked = (bay: readonly number[]) => (p: string) => bay.every(x => p[x] === 'A')
function brutePar(cars: readonly Car[], pos: readonly number[], done = youOut): number {
  const s0 = picture(cars, pos)
  if (done(s0)) return 0
  const seen = new Set([s0])
  let layer = [s0], d = 0
  while (layer.length) {
    d++
    const nx: string[] = []
    for (const p of layer) {
      cars.forEach((c, i) => {
        for (const [dr, dc] of c.dir === 'h' ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]) {
          let q = stepOnce(p, NAMES[i], dr, dc)
          while (q) {
            if (!seen.has(q)) { seen.add(q); nx.push(q) }
            q = stepOnce(q, NAMES[i], dr, dc)
          }
        }
      })
    }
    if (nx.some(done)) return d
    layer = nx
  }
  return -1
}

const ONE: Car[] = [YOU, { dir: 'v', len: 2, lane: 3 }, { dir: 'h', len: 2, lane: 4 }]
const TWO: Car[] = [YOU, { dir: 'v', len: 2, lane: 4 }, { dir: 'h', len: 2, lane: 0 }, { dir: 'v', len: 3, lane: 4 }]

/** Plays a board out by following best moves, checking each is a legal slide. Returns the moves used. */
function playOut(b: Board): number {
  let p = b.pos.slice(), used = 0
  for (;;) {
    const m = bestMove(b, p)
    if (!m) return used
    const [lo, hi] = room(b.cars, p, m[0]), by = m[1] - p[m[0]]
    expect(by).not.toBe(0)
    expect(by).toBeGreaterThanOrEqual(lo)
    expect(by).toBeLessThanOrEqual(hi)
    p = p.slice(); p[m[0]] = m[1]; used++
    expect(used).toBeLessThanOrEqual(b.par)
  }
}

describe('Traffic: the lot', () => {
  it('places cars on the cells they cover', () => {
    expect(cells(YOU, 1)).toEqual([EXIT_ROW * N + 1, EXIT_ROW * N + 2])
    expect(cells({ dir: 'v', len: 3, lane: 4 }, 2)).toEqual([2 * N + 4, 3 * N + 4, 4 * N + 4])
    const g = grid(ONE, [0, 2, 1])
    expect([...g].filter(x => x >= 0)).toHaveLength(6)
    expect(g[EXIT_ROW * N + 3]).toBe(1)
    expect(g[4 * N + 2]).toBe(2)
    expect(picture(ONE, [0, 2, 1])).toBe('......' + '......' + 'AA.B..' + '...B..' + '.CC...' + '......')
  })

  it('knows how far each car can slide either way', () => {
    // Your car is stopped by the car in column 3; that car can go up 2, or down 2 to the bottom.
    expect(room(ONE, [0, 2, 1], 0)).toEqual([0, 1])
    expect(room(ONE, [0, 2, 1], 1)).toEqual([-2, 2])
    expect(room(ONE, [0, 2, 1], 2)).toEqual([-1, 3])
    // Every slide out of a position is one car moved inside its room.
    const all = slides(ONE, [0, 2, 1])
    expect(all).toHaveLength(1 + 4 + 4)
    for (const q of all) expect(q.filter((v, i) => v !== [0, 2, 1][i])).toHaveLength(1)
  })

  it('numbers positions one to one', () => {
    expect(enc([0, 2, 1])).toBe(0 * 36 + 2 * 6 + 1)
    expect(enc([GOAL, 0, 1])).not.toBe(enc([GOAL, 1, 0]))
  })

  it('counts a slide of the car moved last as the same move', () => {
    let h: Move[] = []
    h = addMove(h, 1, 2, 1)
    h = addMove(h, 1, 1, 0) // the same car again: still one move, now 2 → 0
    expect(h).toEqual([{ car: 1, from: 2, to: 0 }])
    h = addMove(h, 0, 0, 2)
    expect(h).toHaveLength(2)
    h = addMove(h, 0, 2, 0) // back where it started: that move is gone
    expect(h).toEqual([{ car: 1, from: 2, to: 0 }])
  })

  it('is won when your nose reaches the exit', () => {
    expect(won([GOAL, 0, 1])).toBe(true)
    expect(won([GOAL - 1, 0, 1])).toBe(false)
  })
})

describe('Traffic: par', () => {
  it('matches the hand-worked demos', () => {
    expect(par(ONE, [0, 2, 1])).toBe(2)
    expect(par(ONE, [0, 0, 1])).toBe(1)
    expect(par(ONE, [GOAL, 0, 1])).toBe(0)
    expect(par(TWO, [0, 1, 3, 3])).toBe(3)
  })

  it('is -1 when your car can never get out, or the search runs past its cap', () => {
    // A car across your row, going your way, can never get out of it.
    expect(par([YOU, { dir: 'h', len: 2, lane: EXIT_ROW }], [0, 3])).toBe(-1)
    expect(par(TWO, [0, 1, 3, 3], 2)).toBe(-1)
  })

  it('matches an independent search over pictures of the lot', () => {
    const rng = seeded(11)
    for (let t = 0; t < 30; t++) {
      const b = makeBoard('Easy', rng)
      expect(brutePar(b.cars, b.pos)).toBe(b.par)
    }
    for (let t = 0; t < 4; t++) {
      const b = makeBoard('Normal', rng)
      expect(brutePar(b.cars, b.pos)).toBe(b.par)
    }
    expect(brutePar([YOU, { dir: 'h', len: 2, lane: EXIT_ROW }], [0, 3])).toBe(-1)
    expect(brutePar(ONE, [GOAL, 0, 1])).toBe(0)
  })
})

describe('Traffic: boards', () => {
  for (const level of LEVELS) {
    it(`deals fair ${level} boards with an exact par in range`, () => {
      const rng = seeded(level.length * 977 + 3), R = RULES[level]
      const count = level === 'Hard' ? 12 : 20
      for (let t = 0; t < count; t++) {
        const b = makeBoard(level, rng)
        expect(b.level).toBe(level)
        expect(b.cars[0]).toEqual(YOU)
        expect(b.cars.length).toBeLessThanOrEqual(1 + R.cars[1] + R.trucks[1])
        expect(b.cars.slice(1).some(c => c.dir === 'h' && c.lane === EXIT_ROW)).toBe(false)
        expect(() => picture(b.cars, b.pos)).not.toThrow()
        expect(b.par).toBeGreaterThanOrEqual(R.par[0])
        expect(b.par).toBeLessThanOrEqual(R.par[1])
        expect(par(b.cars, b.pos)).toBe(b.par)
        expect(b.left(b.pos)).toBe(b.par)
        expect(playOut(b)).toBe(b.par)
        // A car is on your road at the start: there's always something to clear.
        expect(blockers(b.cars, b.pos).first.length).toBeGreaterThan(0)
      }
    })
  }

  it('deals the same board for the same seed, and never the one just played', () => {
    const a = makeBoard('Normal', seeded(42))
    expect(makeBoard('Normal', seeded(42))).toMatchObject({ cars: a.cars, pos: a.pos, par: a.par })
    const b = makeBoard('Normal', seeded(42), a)
    expect(b.cars === a.cars || (enc(b.pos) === enc(a.pos) && JSON.stringify(b.cars) === JSON.stringify(a.cars))).toBe(false)
    expect(makeBoard('Easy').par).toBeGreaterThanOrEqual(RULES.Easy.par[0])
  })

  it('answers -1 for positions the board never reaches, and no best move once out', () => {
    const b = makeBoard('Easy', seeded(5))
    expect(b.left([1, 2])).toBe(-1)
    expect(b.left(b.pos.map(() => 9))).toBe(-1)
    let p = b.pos.slice()
    for (let m = bestMove(b, p); m; m = bestMove(b, p)) { p = p.slice(); p[m[0]] = m[1] }
    expect(won(p)).toBe(true)
    expect(bestMove(b, p)).toBeNull()
  })
})

describe('Traffic: hints and scoring', () => {
  it('lights the cars on your road, then the cars in their way', () => {
    // The car on your road can't go up past the car above it, and a truck sits below.
    expect(blockers(TWO, [0, 1, 3, 3])).toEqual({ first: [1], second: [2, 3] })
    expect(blockers(ONE, [0, 2, 1])).toEqual({ first: [1], second: [] })
    expect(blockers(ONE, [GOAL, 0, 1])).toEqual({ first: [], second: [] })
    // Going down, the car must end with its top below your row: every cell down to there counts.
    const down: Car[] = [YOU, { dir: 'v', len: 2, lane: 3 }, { dir: 'h', len: 2, lane: 4 }, { dir: 'h', len: 2, lane: 0 }]
    expect(blockers(down, [0, 1, 3, 2])).toEqual({ first: [1], second: [3, 2] })
    // A car that slides along your row isn't asked to move up or down.
    const across: Car[] = [YOU, { dir: 'h', len: 2, lane: EXIT_ROW }, { dir: 'v', len: 2, lane: 4 }]
    expect(blockers(across, [0, 3, 0])).toEqual({ first: [1], second: [] })
  })

  it('says a slide in words', () => {
    expect(slideWord(YOU, 2)).toBe('right 2 spots')
    expect(slideWord(YOU, -1)).toBe('left 1 spot')
    expect(slideWord(ONE[1], -2)).toBe('up 2 spots')
    expect(slideWord(ONE[1], 1)).toBe('down 1 spot')
  })

  it('scores against par and tags the level', () => {
    expect(starsFor(5, 5, false)).toBe(3)
    expect(starsFor(7, 5, false)).toBe(2)
    expect(starsFor(8, 5, false)).toBe(1)
    expect(starsFor(5, 5, true)).toBe(2)
    expect([xpForBoard('Easy', 1), xpForBoard('Normal', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 120])
    expect(levelKey('Hard')).toBe('traffic:Hard')
  })
})

describe('Traffic: your car drives itself out', () => {
  // Random walks over real lots, exit and Park it, every level.
  const walk = (seed: number, steps: number, check: (b: Board, pos: number[]) => void) => {
    const r = seeded(seed)
    for (const make of [makeBoard, parkBoard]) for (const level of LEVELS) for (let k = 0; k < 2; k++) {
      const b = make(level, r)
      let pos = [...b.pos]
      for (let s = 0; s < steps; s++) { check(b, pos); const to = slides(b.cars, pos); pos = to[Math.floor(r() * to.length)] }
    }
  }

  it('sees the road is clear exactly when one move is left, so launching never costs a move', () => {
    let clear = 0
    walk(4, 400, (b, pos) => {
      const left = b.left(pos)
      expect(clearRoad(b.cars, pos, b.goal)).toBe(left <= 1)
      if (left !== 1) return
      clear++
      // The launch is one real slide of your car, and it ends the lot.
      const out = [b.goal, ...pos.slice(1)]
      expect(slides(b.cars, pos).map(enc)).toContain(enc(out))
      expect(won(out, b.goal)).toBe(true)
    })
    expect(clear).toBeGreaterThan(50)
  })

  it('never finds the road clear on a lot as it is dealt', () => {
    const r = seeded(5)
    for (const make of [makeBoard, parkBoard]) for (const level of LEVELS) for (let k = 0; k < 6; k++) {
      const b = make(level, r)
      expect(clearRoad(b.cars, b.pos, b.goal)).toBe(false)
    }
  })

  it('knows which car a slide would run into', () => {
    walk(6, 60, (b, pos) => {
      const g = grid(b.cars, pos)
      b.cars.forEach((c, i) => {
        for (const s of [1, -1] as const) {
          // Step one cell at a time from the car's end until something is there.
          let p = s > 0 ? pos[i] + c.len : pos[i] - 1
          const at = () => (c.dir === 'h' ? c.lane * N + p : p * N + c.lane)
          while (p >= 0 && p < N && g[at()] < 0) p += s
          expect(touches(b.cars, pos, i, s)).toBe(p < 0 || p >= N ? -1 : g[at()])
        }
      })
    })
  })
})

describe('Traffic: Rush hour', () => {
  it('climbs par by one from Easy\'s lowest and tops out at Hard\'s highest', () => {
    expect([RUSH_START, RUSH_TOP]).toEqual([RULES.Easy.par[0], RULES.Hard.par[1]])
    expect([0, 1, 2, 12, 13, 14, 50].map(rushPar)).toEqual([3, 4, 5, 15, 16, 16, 16])
  })

  it('gives each par the traffic of the level whose range holds it', () => {
    expect([3, 5, 6, 9, 10, 16, 20].map(levelForPar)).toEqual(['Easy', 'Easy', 'Normal', 'Normal', 'Hard', 'Hard', 'Hard'])
  })

  it('makes every lot with exactly the par the run asks for, checked by a separate search', () => {
    const rng = seeded(11)
    let last: Board | undefined
    for (const cleared of [0, 1, 2, 3, 4, 5, 6, 7, 9, 13, 20]) {
      const b = rushBoard(cleared, rng, last)
      expect(b.par, `lot after ${cleared}`).toBe(rushPar(cleared))
      expect(par(b.cars, b.pos), `lot after ${cleared}`).toBe(b.par)
      expect(b.level).toBe(levelForPar(b.par))
      last = b
    }
  }, 30000)

  it('takes a level\'s own rules unless it is given others', () => {
    const b = makeBoard('Normal', seeded(3), undefined, { ...RULES.Normal, par: [7, 7] })
    expect(b.par).toBe(7)
    expect(par(b.cars, b.pos)).toBe(7)
  })

  it('pays each lot at par what a 3-star lot of its level pays', () => {
    expect(rushXp(0)).toBe(0)
    // Pars 3, 4, 5 are Easy (50 each); 6 and 7 are Normal (80 each).
    expect(rushXp(3)).toBe(150)
    expect(rushXp(5)).toBe(310)
    expect(rushXp(14) - rushXp(13)).toBe(xpForBoard('Hard', 3))
    expect(RUSH_KEY).toBe('traffic:rush')
  })
})

describe('Traffic: Park it', () => {
  // Your car slides up and down column 1; its bay is in the middle of the lane, with a car across it.
  const DOWN: Car = { dir: 'v', len: 2, lane: 1 }
  const ACROSS: Car[] = [DOWN, { dir: 'h', len: 2, lane: 2 }]

  it('is done when your car stops in its bay, not at the exit', () => {
    expect(won([2, 0], 2)).toBe(true)
    expect(won([GOAL, 0], 2)).toBe(false)
    expect(par(ACROSS, [0, 0], undefined, 2)).toBe(2)
    expect(par(ACROSS, [0, 2], undefined, 2)).toBe(1)
    expect(par(ACROSS, [2, 2], undefined, 2)).toBe(0)
    // Behind a car in its own lane, there's no way to the far end.
    expect(par([DOWN, { dir: 'v', len: 2, lane: 1 }], [0, 2], undefined, 4)).toBe(-1)
  })

  for (const level of LEVELS) {
    it(`deals fair ${level} lots with an exact par in the level's range`, () => {
      const rng = seeded(level.length * 31 + 7), R = RULES[level]
      for (let t = 0; t < (level === 'Hard' ? 10 : 25); t++) {
        const b = parkBoard(level, rng)
        expect(b.level).toBe(level)
        expect(b.cars[0].len).toBe(2)
        expect(b.goal).toBeGreaterThanOrEqual(0)
        expect(b.goal).toBeLessThanOrEqual(N - 2)
        expect(b.cars.length).toBeLessThanOrEqual(1 + R.cars[1] + R.trucks[1])
        expect(() => picture(b.cars, b.pos)).not.toThrow()
        expect(b.par).toBeGreaterThanOrEqual(R.par[0])
        expect(b.par).toBeLessThanOrEqual(R.par[1])
        expect(par(b.cars, b.pos, undefined, b.goal)).toBe(b.par)
        expect(b.left(b.pos)).toBe(b.par)
        expect(playOut(b)).toBe(b.par)
        expect(blockers(b.cars, b.pos, b.goal).first.length).toBeGreaterThan(0)
      }
    }, 30000)
  }

  it('matches an independent search over pictures of the lot', () => {
    const rng = seeded(23)
    for (let t = 0; t < 30; t++) {
      const b = parkBoard(t < 26 ? 'Easy' : 'Normal', rng)
      expect(brutePar(b.cars, b.pos, youParked(cells(b.cars[0], b.goal)))).toBe(b.par)
    }
  }, 30000)

  it('puts the bay all over the lot: both ways, both directions of travel, middle and ends', () => {
    const rng = seeded(2), lots = Array.from({ length: 60 }, () => parkBoard('Easy', rng))
    expect(new Set(lots.map(b => b.cars[0].dir))).toEqual(new Set(['h', 'v']))
    expect(new Set(lots.map(b => b.goal))).toEqual(new Set([0, 1, 2, 3, 4]))
    expect(lots.some(b => b.goal > b.pos[0]) && lots.some(b => b.goal < b.pos[0])).toBe(true)
  })

  it('deals the same lot for the same seed, and never the one just played', () => {
    const a = parkBoard('Easy', seeded(8))
    const again = parkBoard('Easy', seeded(8))
    expect(again).toMatchObject({ cars: a.cars, pos: a.pos, goal: a.goal, par: a.par })
    const b = parkBoard('Easy', seeded(8), a)
    expect(JSON.stringify([b.cars, b.pos, b.goal])).not.toBe(JSON.stringify([a.cars, a.pos, a.goal]))
    expect(parkBoard('Easy').par).toBeGreaterThanOrEqual(RULES.Easy.par[0])
  })

  it('tags its lots apart from the exit lots of the same level', () => {
    expect(LEVELS.map(parkKey)).toEqual(['traffic:park:Easy', 'traffic:park:Normal', 'traffic:park:Hard'])
    expect(LEVELS.map(parkKey).some(k => LEVELS.map(levelKey).includes(k))).toBe(false)
  })

  it('lights the cars between yours and the bay, whichever way you have to go', () => {
    // Down to the bay: the car across row 2 can leave to the right, but a car stands there.
    const cars: Car[] = [DOWN, { dir: 'h', len: 2, lane: 2 }, { dir: 'v', len: 2, lane: 2 }]
    expect(blockers(cars, [0, 0, 2], 2)).toEqual({ first: [1], second: [2] })
    // A car past the bay isn't in the way.
    expect(blockers(ACROSS, [0, 0], 0)).toEqual({ first: [], second: [] })
    expect(blockers([DOWN, { dir: 'h', len: 2, lane: 5 }], [0, 0], 2)).toEqual({ first: [], second: [] })
    // Back up to a bay at the top.
    expect(blockers(ACROSS, [4, 0], 0)).toEqual({ first: [1], second: [] })
  })

  it('knows a car in your own lane has to pull on past the bay', () => {
    const cars: Car[] = [DOWN, { dir: 'v', len: 2, lane: 1 }, { dir: 'h', len: 2, lane: 5 }]
    // Bay at rows 2-3: the car ahead must reach rows 4-5, where another car stands.
    expect(blockers(cars, [0, 2, 0], 2)).toEqual({ first: [1], second: [2] })
    // The same going up, with the bay at rows 2-3 and the car ahead needing rows 0-1.
    expect(blockers([DOWN, { dir: 'v', len: 2, lane: 1 }, { dir: 'h', len: 2, lane: 0 }], [4, 2, 0], 2)).toEqual({ first: [1], second: [2] })
    // No room past the bay either way: it's in your way, and nothing else is worth lighting.
    expect(blockers([DOWN, { dir: 'v', len: 2, lane: 1 }], [0, 3], 4)).toEqual({ first: [1], second: [] })
    expect(blockers([DOWN, { dir: 'v', len: 2, lane: 1 }], [4, 1], 0)).toEqual({ first: [1], second: [] })
  })
})
