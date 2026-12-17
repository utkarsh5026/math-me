import { describe, expect, it } from 'vitest'
import { boardLabel, chain, coachMove, empty, flip, flipCell, levelKey, LADDER, nbrs, PI, piMove, race, startStep, TOP, winner, xpForWin, YOU, type Cell, type Who } from './hex'
import { seeded, type Rng } from './rng'

// Independent helpers, built from the drawing rather than from DIRS: two hexes touch when their centres are one hex apart.
const at = (n: number, i: number) => ({ x: (i % n) + Math.floor(i / n) / 2, y: (Math.floor(i / n) * Math.sqrt(3)) / 2 })
const touch = (n: number, a: number, b: number) => { const p = at(n, a), q = at(n, b); return a !== b && Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - 1) < 1e-9 }
const sideOf = (n: number, i: number, who: Who) => who === YOU ? [Math.floor(i / n) === 0, Math.floor(i / n) === n - 1] : [i % n === 0, i % n === n - 1]
/** Whether `who`'s own hexes link its two sides, by a plain flood fill. */
function linked(n: number, cells: readonly Cell[], who: Who): boolean {
  const seen = new Set<number>(), stack: number[] = []
  for (let i = 0; i < n * n; i++) if (cells[i] === who && sideOf(n, i, who)[0]) { seen.add(i); stack.push(i) }
  while (stack.length) {
    const i = stack.pop()!
    if (sideOf(n, i, who)[1]) return true
    for (let j = 0; j < n * n; j++) if (!seen.has(j) && cells[j] === who && touch(n, i, j)) { seen.add(j); stack.push(j) }
  }
  return false
}
/** The fewest empty hexes `who` must add to link, by trying every set of empty hexes from small to large. */
function fewest(n: number, cells: readonly Cell[], who: Who): number {
  const open = cells.map((v, i) => (v === 0 ? i : -1)).filter(i => i >= 0)
  let best = Infinity
  for (let mask = 0; mask < 1 << open.length; mask++) {
    let k = 0; for (let m = mask; m; m &= m - 1) k++
    if (k >= best) continue
    const next = cells.slice()
    open.forEach((i, b) => { if (mask & (1 << b)) next[i] = who })
    if (linked(n, next, who)) best = k
  }
  return best
}
function randomBoard(n: number, rng: Rng, fill = 0.5): Cell[] {
  return Array.from({ length: n * n }, () => (rng() < fill ? (rng() < 0.5 ? YOU : PI) : 0) as Cell)
}
function fullBoard(n: number, rng: Rng): Cell[] {
  // Equal counts as in a real game (you first): a shuffled list of colours.
  const cols: Cell[] = Array.from({ length: n * n }, (_, k) => (k % 2 ? PI : YOU))
  for (let i = cols.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cols[i], cols[j]] = [cols[j], cols[i]] }
  return cols
}

describe('the board', () => {
  it('joins each hex to exactly the hexes it touches in the drawing', () => {
    for (let n = 1; n <= 7; n++) for (let i = 0; i < n * n; i++) {
      const want = Array.from({ length: n * n }, (_, j) => j).filter(j => touch(n, i, j))
      expect([...nbrs(n, i)].sort((a, b) => a - b)).toEqual(want)
    }
    // Inside hexes have 6 neighbours, the two sharp corners 2 and the two blunt ones 3.
    expect(nbrs(5, 12)).toHaveLength(6)
    expect([nbrs(5, 0).length, nbrs(5, 24).length, nbrs(5, 4).length, nbrs(5, 20).length]).toEqual([2, 2, 3, 3])
  })

  it('flips over the long diagonal with colours swapped, and back', () => {
    const rng = seeded(7)
    for (let t = 0; t < 50; t++) {
      const n = 2 + Math.floor(rng() * 6), cells = randomBoard(n, rng)
      expect(flip(n, flip(n, cells))).toEqual(cells)
      for (let i = 0; i < n * n; i++) expect(flipCell(n, flipCell(n, i))).toBe(i)
      // Your race on the board is Pi's race on the flipped board.
      expect(race(n, flip(n, cells), PI).need).toBe(race(n, cells, YOU).need)
      expect(race(n, flip(n, cells), YOU).need).toBe(race(n, cells, PI).need)
    }
  })
})

describe('race', () => {
  it('counts the fewest hexes still needed, checked by trying every set of empty hexes', () => {
    const rng = seeded(11)
    for (let n = 2; n <= 4; n++) for (let t = 0; t < (n === 4 ? 150 : 300); t++) {
      const cells = randomBoard(n, rng, n === 4 ? 0.45 : 0.5)
      for (const who of [YOU, PI]) expect(race(n, cells, who).need).toBe(fewest(n, cells, who))
    }
  })

  it('gives a route that runs side to side through touching hexes and holds exactly that many empty ones', () => {
    const rng = seeded(12)
    for (let t = 0; t < 400; t++) {
      const n = 2 + Math.floor(rng() * 6), cells = randomBoard(n, rng)
      for (const who of [YOU, PI]) {
        const { need, route } = race(n, cells, who)
        if (need === Infinity) { expect(route).toEqual([]); continue }
        expect(sideOf(n, route[0], who)[0]).toBe(true)
        expect(sideOf(n, route[route.length - 1], who)[1]).toBe(true)
        for (let k = 1; k < route.length; k++) expect(touch(n, route[k - 1], route[k])).toBe(true)
        expect(route.every(i => cells[i] !== (who === YOU ? PI : YOU))).toBe(true)
        expect(route.filter(i => cells[i] === 0)).toHaveLength(need)
        // Filling the route really links.
        const next = cells.slice(); route.forEach(i => (next[i] = who))
        expect(linked(n, next, who)).toBe(true)
      }
    }
  })

  it('is n on a fresh board, for both sides', () => {
    for (let n = 1; n <= 7; n++) { expect(race(n, empty(n), YOU).need).toBe(n); expect(race(n, empty(n), PI).need).toBe(n) }
  })
})

describe('winner', () => {
  it('names exactly one winner on every full board: Hex has no draws', () => {
    const rng = seeded(21)
    for (let n = 1; n <= 9; n++) for (let t = 0; t < 60; t++) {
      const cells = fullBoard(n, rng)
      const you = linked(n, cells, YOU), pi = linked(n, cells, PI)
      expect(you !== pi).toBe(true)
      expect(winner(n, cells)).toBe(you ? YOU : PI)
    }
  })

  it('names nobody before anyone links, and lights a chain of the winner\'s own hexes', () => {
    expect(winner(3, empty(3))).toBe(0)
    const rng = seeded(22)
    for (let t = 0; t < 200; t++) {
      const n = 2 + Math.floor(rng() * 6), cells = randomBoard(n, rng, 0.7)
      const w = winner(n, cells)
      expect(w).toBe(linked(n, cells, YOU) ? YOU : linked(n, cells, PI) ? PI : 0)
      if (w) expect(chain(n, cells, w).every(i => cells[i] === w)).toBe(true)
    }
  })
})

describe('piMove', () => {
  const skill = { slip: 0, wild: 0 }

  it('always picks an empty hex', () => {
    const rng = seeded(31)
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rng() * 6), cells = randomBoard(n, rng, 0.6)
      if (!cells.includes(0)) continue
      const m = piMove(n, cells, { slip: rng(), wild: rng() }, rng)
      expect(cells[m]).toBe(0)
    }
  })

  it('takes a winning hex whenever it has one, even when it would otherwise play anywhere', () => {
    const rng = seeded(32)
    let seen = 0
    for (let t = 0; t < 800 && seen < 80; t++) {
      const n = 3 + Math.floor(rng() * 4), cells = randomBoard(n, rng, 0.6)
      if (winner(n, cells) || race(n, cells, PI).need !== 1) continue
      seen++
      const next = cells.slice(); next[piMove(n, cells, { slip: 1, wild: 1 }, rng)] = PI
      expect(winner(n, next)).toBe(PI)
    }
    expect(seen).toBeGreaterThan(40)
  })

  it('blocks you when you are one hex away and a block exists, unless it plays wild', () => {
    const rng = seeded(33)
    let seen = 0
    for (let t = 0; t < 3000 && seen < 80; t++) {
      const n = 3 + Math.floor(rng() * 4), cells = randomBoard(n, rng, 0.5)
      if (winner(n, cells) || race(n, cells, YOU).need !== 1 || race(n, cells, PI).need === 1) continue
      const canBlock = cells.some((v, i) => { if (v) return false; const x = cells.slice(); x[i] = PI; return race(n, x, YOU).need > 1 })
      if (!canBlock) continue
      seen++
      const next = cells.slice(); next[piMove(n, cells, { slip: 1, wild: 0 }, rng)] = PI
      expect(race(n, next, YOU).need).toBeGreaterThan(1)
    }
    expect(seen).toBeGreaterThan(40)
  })

  it('opens near the middle at full strength, and plays the same game for the same seed', () => {
    expect(piMove(5, empty(5), skill, seeded(1))).toBe(12)
    const play = (seed: number) => {
      const rng = seeded(seed), n = 6, cells = empty(n), moves: number[] = []
      for (let k = 0; k < 10; k++) { const m = piMove(n, cells, { slip: 0.5, wild: 0.2 }, rng); cells[m] = k % 2 ? PI : YOU; moves.push(m) }
      return moves
    }
    expect(play(5)).toEqual(play(5))
    expect(play(5)).not.toEqual(play(6))
  })
})

describe('coachMove', () => {
  it('finds your winning hex, and blocks Pi when Pi is one away', () => {
    const rng = seeded(41)
    let wins = 0, blocks = 0
    for (let t = 0; t < 3000 && (wins < 40 || blocks < 40); t++) {
      const n = 3 + Math.floor(rng() * 4), cells = randomBoard(n, rng, 0.5)
      if (winner(n, cells)) continue
      const m = coachMove(n, cells)
      expect(cells[m]).toBe(0)
      const next = cells.slice(); next[m] = YOU
      if (race(n, cells, YOU).need === 1) { wins++; expect(winner(n, next)).toBe(YOU) }
      else if (race(n, cells, PI).need === 1) {
        const canBlock = cells.some((v, i) => { if (v) return false; const x = cells.slice(); x[i] = YOU; return race(n, x, PI).need > 1 })
        if (canBlock) { blocks++; expect(race(n, next, PI).need).toBeGreaterThan(1) }
      }
    }
    expect(wins).toBeGreaterThanOrEqual(40)
    expect(blocks).toBeGreaterThanOrEqual(40)
  })
})

describe('the ladder', () => {
  /** A game where you follow the coach, except that now and then you play a looser hex. */
  function game(step: number, rng: Rng, loose: number): Who {
    const { n, slip, wild } = LADDER[step], cells = empty(n)
    for (;;) {
      const open = cells.map((v, i) => (v ? -1 : i)).filter(i => i >= 0)
      cells[rng() < loose ? open[Math.floor(rng() * open.length)] : coachMove(n, cells)] = YOU
      if (winner(n, cells)) return YOU
      cells[piMove(n, cells, { slip, wild }, rng)] = PI
      if (winner(n, cells)) return PI
    }
  }

  it('grows one size at a time and Pi only gets stricter', () => {
    expect(LADDER.map(b => b.n)).toEqual([3, 4, 5, 6, 7, 7])
    for (let k = 1; k < LADDER.length; k++) expect(LADDER[k].wild).toBeLessThanOrEqual(LADDER[k - 1].wild)
    expect(LADDER[TOP]).toMatchObject({ slip: 0, wild: 0 })
    expect(LADDER.slice(2).map(b => b.slip)).toEqual([0.55, 0.45, 0.3, 0])
  })

  it('stays beatable: a player following the coach wins most games on the early boards', () => {
    const rng = seeded(51)
    for (const step of [0, 1, 2]) {
      let w = 0
      for (let g = 0; g < 60; g++) if (game(step, rng, 0) === YOU) w++
      expect(w / 60).toBeGreaterThan(0.75)
    }
  })

  it('is not a walkover: Pi at full strength beats a player who picks hexes at random', () => {
    const rng = seeded(52)
    let pi = 0
    for (let g = 0; g < 30; g++) if (game(TOP, rng, 1) === PI) pi++
    expect(pi).toBeGreaterThanOrEqual(29)
  })
})

describe('progress and XP', () => {
  it('opens on the furthest board unlocked, and labels each chip', () => {
    expect(startStep(undefined)).toBe(0)
    expect(startStep(3)).toBe(3)
    expect(startStep(99)).toBe(TOP)
    expect(startStep(-2)).toBe(0)
    expect(LADDER.map((_, k) => boardLabel(k))).toEqual(['3×3', '4×4', '5×5', '6×6', '7×7', 'Full'])
    expect(levelKey(2)).toBe('hex:2')
  })

  it('pays more for bigger boards and for a win without the coach', () => {
    expect(xpForWin(0, true)).toBe(30)
    expect(xpForWin(0, false)).toBe(50)
    expect(xpForWin(TOP, false)).toBe(125)
  })
})
