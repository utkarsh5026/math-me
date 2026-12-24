import { describe, expect, it } from 'vitest'
import { seeded, shuffle } from './rng'
import {
  advise, canEscape, dest, flood, generate, levelKey, LEVELS, play, record, RULES, shutDoor, solve, starsFor, stuckGates, WAIT, xpForBoard,
  type Board, type Room,
} from './pastme'

// ---------- the rules again, written another way ----------
// The solver moves all the selves at once. The game records them one after
// another, so the reference does too: it finds every way self 1 can hold pads
// over time, then every way self 2 can given one of those, and so on. A
// "timeline" is the set of pads held at the start of each turn, as a string.
const step = (r: Room, c: number): number[] => {
  const row = Math.floor(c / r.n), col = c % r.n, out = [c]
  if (row > 0) out.push(c - r.n)
  if (row < r.n - 1) out.push(c + r.n)
  if (col > 0) out.push(c - 1)
  if (col < r.n - 1) out.push(c + 1)
  return out.filter(x => !r.walls.includes(x))
}
const padsOf = (r: Room, c: number) => r.gates.reduce((m, g, i) => (g.pad === c ? m | (1 << i) : m), 0)

/** The fewest turns, up to `max`, given the walks of the earlier selves as cells per turn; null if it takes longer. */
function slowPar(r: Room, selves: number, max: number, earlier: readonly (readonly number[])[] = []): number | null {
  const held = (t: number) => earlier.reduce((m, cells) => m | padsOf(r, cells[Math.min(t, cells.length - 1)]), 0)
  let lines = new Set([Array.from({ length: max }, (_, t) => held(t)).join()]), best: number | null = null
  for (let s = 0; s < selves; s++) {
    const next = new Set<string>()
    for (const line of lines) {
      const open = line.split(',').map(Number)
      let now = new Map([[`${r.start}|`, { c: r.start, mine: [] as number[] }]])
      for (let t = 0; t < max; t++) {
        const then = new Map<string, { c: number; mine: number[] }>()
        for (const { c, mine } of now.values()) for (const to of step(r, c)) {
          const g = r.gates.findIndex(x => x.door === to)
          if (g >= 0 && to !== c && !(open[t] & (1 << g))) continue
          if (to === r.exit) { best = Math.min(best ?? Infinity, t + 1); continue }
          const m = [...mine, open[t] | padsOf(r, c)]
          then.set(`${to}|${m}`, { c: to, mine: m })
        }
        now = then
      }
      for (const { mine } of now.values()) next.add(mine.join())
    }
    lines = next
  }
  return best
}

/** Any small room at all, fair or not. */
function anyRoom(seed: number, n: number, gates: number, walls: number, selves: number): Room {
  const p = shuffle(seeded(seed), Array.from({ length: n * n }, (_, i) => i)), at = 2 + 2 * gates
  return { n, start: p[0], exit: p[1], gates: Array.from({ length: gates }, (_, i) => ({ pad: p[2 + 2 * i], door: p[3 + 2 * i] })), walls: p.slice(at, at + walls), selves }
}

/**
 *  . . #     Self 1 goes up onto the pad (0). Self 2 goes down, then through
 *  S # E     the door (7) and round to the exit. Four turns.
 *  . D .
 */
const TINY: Room = { n: 3, start: 3, exit: 5, walls: [1, 2, 4], gates: [{ pad: 0, door: 7 }], selves: 2 }
const deals = (level: (typeof LEVELS)[number], count: number) => Array.from({ length: count }, (_, s) => generate(level, seeded(s + 1)))

describe('Past Me moves', () => {
  it('steps, waits, and stops at walls and edges', () => {
    expect(dest(TINY, 3, 0)).toBe(0)
    expect(dest(TINY, 3, 2)).toBe(6)
    expect(dest(TINY, 3, 1)).toBeNull()
    expect(dest(TINY, 3, 3)).toBeNull()
    expect(dest(TINY, 0, 0)).toBeNull()
    expect(dest(TINY, 8, 2)).toBeNull()
    expect(dest(TINY, 8, 1)).toBeNull()
    expect(dest(TINY, 3, WAIT)).toBe(3)
  })

  it('a door needs an earlier self on its pad, but never stops anyone leaving or waiting in it', () => {
    expect(shutDoor(TINY, 6, 7, [])).toBe(0)
    expect(shutDoor(TINY, 6, 7, [3])).toBe(0)
    expect(shutDoor(TINY, 6, 7, [0])).toBe(-1)
    expect(shutDoor(TINY, 7, 7, [])).toBe(-1)
    expect(shutDoor(TINY, 7, 8, [])).toBe(-1)
  })

  it('plays walks together, with each self standing still once its walk is over', () => {
    const { at, jam } = play(TINY, [[0], [2, 1, 1, 0]], 5)
    expect(at).toEqual([[3, 0, 0, 0, 0, 0], [3, 6, 7, 8, 5, 5]])
    expect(jam).toEqual([null, null])
  })

  it('a door opens only once the pad was held when the turn began', () => {
    // Self 1 waits a turn first, so it reaches the pad as self 2 arrives at the door: one turn too late.
    const { at, jam } = play(TINY, [[WAIT, 0], [2, 1, 1, 0]], 4)
    expect(jam).toEqual([null, 1])
    expect(at[1]).toEqual([3, 6, 6, 6, 6])
  })

  it('a later self never helps an earlier one', () => {
    const { jam } = play(TINY, [[2, 1], [0]], 2)
    expect(jam).toEqual([1, null])
  })

  it('a walk into a wall stops there too', () => {
    expect(play(TINY, [[1, 0]], 2)).toEqual({ at: [[3, 3, 3]], jam: [0] })
  })

  it('adding a self never changes what the earlier ones did', () => {
    for (const b of deals('Hard', 6)) {
      if (b.par === null) continue
      const w = solve(b)!.walks
      expect(play(b, w, b.par).at.slice(0, 2)).toEqual(play(b, w.slice(0, 2), b.par).at)
    }
  })
})

describe('Recording a move', () => {
  it('adds to the end, records over the middle, and keeps a walk when the move is the same', () => {
    expect(record([0, 1], null, 2, 3)).toEqual([0, 1, 3])
    expect(record([0, 1, 2], null, 1, 3)).toEqual([0, 3])
    expect(record([0, 1, 2], null, 1, 1)).toEqual([0, 1, 2])
  })
  it('fills a gap with waits, and drops what came after a jam', () => {
    expect(record([0], null, 3, 1)).toEqual([0, WAIT, WAIT, 1])
    expect(record([0, 1, 2, 3], 1, 1, 1)).toEqual([0, 1])
    expect(record([0, 1, 2, 3], 1, 3, 2)).toEqual([0, WAIT, WAIT, 2])
    expect(record([0, 1, 2, 3], 2, 0, 0)).toEqual([0, 1])
  })
})

describe('The solver', () => {
  it('finds par on a room anyone can check', () => {
    expect(solve(TINY)).toEqual({ par: 4, walks: [[0, 4, 4, 4], [2, 1, 1, 0]] })
    expect(solve(TINY, 1)).toBeNull()
  })

  // Rooms one self can leave alone say little about helping, so keep only a few of those.
  const checkAll = (seeds: number, from: number, make: (s: number) => Room, max: number) => {
    let alone = 0, helped = 0, never = 0
    for (let s = from; s < from + seeds; s++) {
      const r = make(s), solo = solve(r, 1) !== null
      if (solo && alone++ >= 10) continue
      const fast = solve(r), slow = slowPar(r, r.selves, max)
      expect(fast && fast.par <= max ? fast.par : null, JSON.stringify(r)).toBe(slow)
      if (!solo && slow !== null) helped++
      if (!solo && !fast) never++
    }
    return { helped, never }
  }
  it('matches recording two selves one after the other, on random rooms', () => {
    const { helped, never } = checkAll(300, 0, s => anyRoom(s, 4, 1 + (s % 2), 4, 2), 7)
    expect(helped).toBeGreaterThan(15)
    expect(never).toBeGreaterThan(15)
  })
  it('matches recording three selves one after the other, on random rooms', () => {
    const { helped, never } = checkAll(200, 1000, s => anyRoom(s, 3, 2, 1, 3), 6)
    expect(helped).toBeGreaterThan(15)
    expect(never).toBeGreaterThan(15)
  })

  it('its walks play without a jam and get out exactly at par, with one move per turn', () => {
    for (const l of LEVELS) for (const b of deals(l, 8)) {
      const w = solve(b)
      expect(w?.par ?? null).toBe(b.par)
      if (!w) continue
      const { at, jam } = play(b, w.walks, w.par)
      expect(jam.every(j => j === null)).toBe(true)
      expect(at.some(a => a[w.par] === b.exit)).toBe(true)
      expect(at.some(a => a.slice(0, w.par).includes(b.exit))).toBe(false)
      for (const x of w.walks) expect(x).toHaveLength(w.par)
    }
  })

  it('works on from walks already recorded, also matching the slow way', () => {
    let hits = 0
    for (let s = 0; s < 200; s++) {
      const r = anyRoom(5000 + s, 4, 2, 3, 2), rng = seeded(s)
      // A random earlier walk of up to 6 legal moves, long enough to leave pads again.
      const walk: number[] = []
      let c = r.start
      for (let k = 0; k < 6; k++) {
        const m = Math.floor(rng() * 5), to = dest(r, c, m)
        if (to !== null && shutDoor(r, c, to, []) < 0 && to !== r.exit) { walk.push(m); c = to }
      }
      const cells = play(r, [walk], walk.length).at[0]
      if (cells.includes(r.exit)) continue
      const fast = solve(r, 2, [walk]), slow = slowPar(r, 1, 11, [cells])
      expect(fast && fast.par <= 11 ? fast.par : null, `room ${s}`).toBe(slow)
      if (slow) hits++
      if (fast) expect(fast.walks[0]).toEqual(walk)
    }
    expect(hits).toBeGreaterThan(30)
  })

  it('keeps the start of a walk that is under way', () => {
    // Self 2 has wasted two turns: two more than par.
    const w = solve(TINY, 2, [[0]], [WAIT, WAIT])!
    expect(w.par).toBe(6)
    expect(w.walks[1]).toEqual([WAIT, WAIT, 2, 1, 1, 0])
    // Self 1 has gone the wrong way first.
    expect(solve(TINY, 2, [], [2])!.par).toBeGreaterThan(4)
  })

  it('gives up past its limit', () => {
    expect(solve(TINY, 2, [], [], 3)).toBeNull()
    expect(solve(TINY, 2, [], [], 4)!.par).toBe(4)
  })
})

describe("Can't be done", () => {
  it('the colouring says yes exactly when one self per door and one more can get out', () => {
    let no = 0, yes = 0
    const check = (r: Room) => {
      const can = solve(r, r.gates.length + 1) !== null
      expect(canEscape(r), JSON.stringify(r)).toBe(can)
      if (can) yes++; else no++
    }
    for (let s = 0; s < 150; s++) check(anyRoom(s, 4, 2, 4, 3))
    for (let s = 0; s < 60; s++) check(anyRoom(900 + s, 3, 3, 0, 4))
    expect(no).toBeGreaterThan(20)
    expect(yes).toBeGreaterThan(20)
  })

  it('spreads in rounds, one batch of doors at a time', () => {
    expect(flood(TINY).map(c => [...c].sort())).toEqual([[0, 3, 6], [5, 7, 8]])
    expect(flood(TINY, [0])).toHaveLength(1)
    expect(canEscape(TINY, [0])).toBe(false)
    // Put the pad behind its own door.
    const trap: Room = { ...TINY, exit: 5, gates: [{ pad: 8, door: 7 }] }
    expect(canEscape(trap)).toBe(false)
    expect(stuckGates(trap)).toEqual([0])
    expect(stuckGates(TINY)).toEqual([])
  })
})

describe('Dealt rooms', () => {
  const count = (b: Board) => new Set([b.start, b.exit, ...b.walls, ...b.gates.flatMap(g => [g.pad, g.door])]).size

  it('follow the level, need every door and every self, and know their par', () => {
    for (const l of LEVELS) for (const b of deals(l, 25)) {
      const R = RULES[l]
      expect(b).toMatchObject({ level: l, n: R.n, selves: R.selves })
      expect(b.gates).toHaveLength(R.gates)
      expect(b.walls).toHaveLength(R.walls)
      expect(count(b)).toBe(2 + 2 * R.gates + R.walls)
      if (b.par === null) continue
      expect(b.par).toBeGreaterThanOrEqual(R.par[0])
      expect(b.par).toBeLessThanOrEqual(R.par[1])
      expect(solve(b, b.selves - 1)).toBeNull()
      b.gates.forEach((_, i) => expect(canEscape(b, [i])).toBe(false))
      expect(stuckGates(b)).toEqual([])
    }
  })

  it("an impossible room has a pad nobody can reach, though nothing but doors is in the way", () => {
    const traps = [...deals('Medium', 40), ...deals('Hard', 30)].filter(b => b.par === null)
    expect(traps.length).toBeGreaterThan(5)
    for (const b of traps) {
      expect(solve(b)).toBeNull()
      expect(canEscape(b)).toBe(false)
      expect(stuckGates(b).length).toBeGreaterThan(0)
      expect(flood(b).length).toBeGreaterThan(1)
      expect(flood({ ...b, gates: [] })[0]).toEqual(expect.arrayContaining([b.exit, ...b.gates.map(g => g.pad)]))
    }
  })

  it('Learn and Easy can always be done, and Medium and Hard mostly', () => {
    for (const l of ['Learn', 'Easy'] as const) expect(deals(l, 40).every(b => b.par !== null)).toBe(true)
    for (const l of ['Medium', 'Hard'] as const) {
      const share = deals(l, 60).filter(b => b.par === null).length / 60
      expect(share).toBeGreaterThan(0.05)
      expect(share).toBeLessThan(0.45)
    }
  })

  it('are the same for the same seed, and never the one to avoid', () => {
    const a = generate('Easy', seeded(7))
    expect(generate('Easy', seeded(7))).toEqual(a)
    expect(generate('Easy', seeded(7), a)).not.toEqual(a)
  })
})

describe('Hint 3', () => {
  it('sends self 1 to the pad, says when to rewind, then walks self 2 out', () => {
    expect(advise(TINY, [[]], 0, 0)).toEqual({ do: 'move', move: 0 })
    expect(advise(TINY, [[0]], 0, 1)).toEqual({ do: 'rewind' })
    expect(advise(TINY, [[0], []], 1, 0)).toEqual({ do: 'move', move: 2 })
    expect(advise(TINY, [[0], [2, 1]], 1, 2)).toEqual({ do: 'move', move: 1 })
  })

  it('says to wait only when stepping now would cost a turn', () => {
    // The pad is a step further from the start than the door is, so self 2 has to wait once.
    const r: Room = { n: 3, start: 6, exit: 2, walls: [1, 4], gates: [{ pad: 0, door: 7 }], selves: 2 }
    expect(solve(r)!.par).toBe(6)
    expect(advise(r, [[]], 0, 0)).toEqual({ do: 'move', move: 0 })
    expect(advise(r, [[0, 0], []], 1, 0)).toEqual({ do: 'move', move: WAIT })
  })

  it('says which walk to record again when an earlier one rules it out', () => {
    // Self 1 never went to the pad.
    expect(advise(TINY, [[2], []], 1, 0)).toEqual({ do: 'redo', self: 0 })
  })

  it('looks past a jam', () => {
    expect(advise(TINY, [[0], [WAIT, 1, 1]], 1, 2)).toEqual({ do: 'move', move: 2 })
  })

  it('following it from an empty plan gets out at par on every level', () => {
    for (const l of LEVELS) for (const b of deals(l, l === 'Hard' ? 4 : 8)) {
      if (b.par === null) continue
      const walks: number[][] = [[]]
      let cur = 0, t = 0
      for (let k = 0; k < 200; k++) {
        const a = advise(b, walks, cur, t)
        if (a.do === 'rewind') { walks.push([]); cur++; t = 0; continue }
        expect(a.do).toBe('move')
        walks[cur] = record(walks[cur], null, t, a.do === 'move' ? a.move : WAIT)
        t++
        if (play(b, walks, t).at[cur][t] === b.exit) break
      }
      expect(t, `${l} ${JSON.stringify(b)}`).toBe(b.par)
    }
  })
})

describe('Scoring', () => {
  it('uses the shared stars and pays more for harder levels', () => {
    expect(starsFor(9, 9, false)).toBe(3)
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 70, 95, 130])
    expect(xpForBoard('Learn', 1)).toBe(30)
    expect(levelKey('Hard')).toBe('pastme:Hard')
  })
})
