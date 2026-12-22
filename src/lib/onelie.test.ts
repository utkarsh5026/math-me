import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  aliveIn, answer, bestAsk, canCorner, damage, generate, hits, HOT, levelKey, LEVELS, lieAt, lineFor, LINES, livesOf, makeBoard, need, roomFor, RULES, starsFor, tally, upTo, wasted, xpForBoard,
  type Ask,
} from './onelie'

// Independent model of the game: a list of [number, lies so far] and a plain
// search over every split, with no counting bound and no symmetry shortcut.
const seen = new Map<string, boolean>()
function brute(a: number, b: number, q: number): boolean {
  if (a + b <= 1) return true
  if (q === 0) return false
  const k = `${a},${b},${q}`
  if (seen.has(k)) return seen.get(k)!
  let r = false
  for (let x = 0; x <= a && !r; x++) for (let y = 0; y <= b && !r; y++) {
    const yes = [x, y + (a - x)], no = [a - x, b - y + x]
    r = brute(yes[0], yes[1], q - 1) && brute(no[0], no[1], q - 1)
  }
  seen.set(k, r)
  return r
}
/** How many of the answers would be false if n were Pi's number. */
const liesFor = (n: number, log: readonly Ask[]) => log.filter(q => (q.set.includes(n) ? 'yes' : 'no') !== (q.yes ? 'yes' : 'no')).length

/** Plays a board with `choose`; Pi answers as in the game. */
function play(N: number, choose: (log: Ask[]) => number[], seed = 1) {
  const rng = seeded(seed), log: Ask[] = []
  while (aliveIn(N, log).length > 1 && log.length < 60) {
    const set = choose(log)
    expect(wasted(N, log, set)).toBe(false)
    log.push({ set, yes: answer(N, log, set, rng) })
  }
  return log
}

describe('the solver', () => {
  it('matches a plain search from every small position', () => {
    for (let a = 0; a <= 9; a++) for (let b = 0; b <= 9; b++) for (let q = 0; q <= 7; q++) expect(canCorner(a, b, q), `${a},${b},${q}`).toBe(brute(a, b, q))
  })

  it('knows par for 1 to N', () => {
    expect([1, 2, 4, 6, 8, 10, 16, 17, 28, 29].map(N => need(N, 0))).toEqual([0, 3, 5, 6, 6, 7, 7, 8, 8, 9])
  })

  it('has a count that is the exact reason for every size the levels use', () => {
    for (const l of LEVELS) for (const N of RULES[l].sizes) {
      const p = need(N, 0), short = roomFor(N, 0, p - 1), ok = roomFor(N, 0, p)
      expect(short.used, `${N}`).toBeGreaterThan(short.room)
      expect(ok.used).toBeLessThanOrEqual(ok.room)
    }
    // Where the count alone would be wrong, so these sizes are never dealt.
    const gaps = upTo(32).filter(N => N > 1 && (({ used, room }) => used <= room)(roomFor(N, 0, need(N, 0) - 1)))
    expect(gaps).toEqual([3, 5, 9])
  })

  it('counts 16 in 7 as a perfect fit', () => expect(roomFor(16, 0, 7)).toEqual({ used: 128, room: 128 }))
})

describe('lives', () => {
  const log: Ask[] = [{ set: [1, 2], yes: true }, { set: [1, 3], yes: false }]
  it('drop by one for each answer a number disagrees with', () => {
    expect([1, 2, 3, 4].map(n => livesOf(n, log))).toEqual([1, 2, 0, 1])
    for (const n of [1, 2, 3, 4]) expect(livesOf(n, log)).toBe(2 - liesFor(n, log))
    expect(livesOf(3, [...log, { set: [3], yes: false }])).toBe(0)
    expect(tally(4, log)).toEqual({ a: 1, b: 2 })
    expect(aliveIn(4, log)).toEqual([1, 2, 4])
  })
  it('previews what each answer would do', () => {
    expect(damage(4, log, [2], true)).toEqual({ crack: 0, pop: 2 })
    expect(damage(4, log, [2], false)).toEqual({ crack: 1, pop: 0 })
  })
  it('calls a question about nobody, or everybody left, wasted', () => {
    expect(wasted(4, log, [])).toBe(true)
    expect(wasted(4, log, [3])).toBe(true)
    expect(wasted(4, log, [1, 2, 4])).toBe(true)
    expect(wasted(4, log, [1, 2])).toBe(false)
  })
  it('finds the lie, or says there was none', () => {
    expect(lieAt(2, log)).toBe(-1)
    expect(lieAt(4, log)).toBe(0)
    expect(lieAt(1, log)).toBe(1)
    expect(hits(1, log[1])).toBe(true)
  })
})

describe('Pi', () => {
  it('is cornered in exactly par by best questions, on every size, and lies at most once', () => {
    for (const N of [2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 16, 17, 22, 28]) for (let s = 0; s < 6; s++) {
      const log = play(N, l => bestAsk(N, l), s), [last] = aliveIn(N, log)
      expect(log.length, `${N}`).toBe(need(N, 0))
      expect(liesFor(last, log)).toBeLessThanOrEqual(1)
    }
  })

  it('splits each group in half, as the hint before it says, whenever that is a best question', () => {
    // 28 numbers after one half-and-half question: 14 in their shells, 14 cracked.
    const log: Ask[] = [{ set: upTo(14), yes: false }], pick = bestAsk(28, log)
    expect([1, 2].map(l => pick.filter(n => livesOf(n, log) === l).length)).toEqual([7, 7])
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= 12; b++) {
      if (a + b < 2) continue
      const N = a + b, l: Ask[] = b ? [{ set: upTo(b), yes: false }] : [], set = bestAsk(N, l)
      const x = set.filter(n => livesOf(n, l) === 2).length, y = set.length - x
      const worst = (i: number, j: number) => Math.max(need(i, a - i + j), need(a - i, b - j + i))
      const halves = [[Math.ceil(a / 2), Math.floor(b / 2)], [Math.floor(a / 2), Math.ceil(b / 2)]]
      if (halves.some(([i, j]) => i + j > 0 && i + j < N && worst(i, j) === worst(x, y))) {
        expect(Math.abs(2 * x - a), `${a} shelled, ${b} cracked`).toBeLessThanOrEqual(1)
        expect(Math.abs(2 * y - b), `${a} shelled, ${b} cracked`).toBeLessThanOrEqual(1)
      }
    }
  })

  it('is never cornered below par by lucky questions, always leaves a number that fits, and always gives the harder answer', () => {
    for (let s = 0; s < 150; s++) {
      const r = seeded(500 + s), N = 2 + Math.floor(r() * 15)
      const log = play(N, l => {
        const alive = aliveIn(N, l), k = 1 + Math.floor(r() * (alive.length - 1))
        return [...alive].sort(() => r() - 0.5).slice(0, k)
      }, s)
      expect(log.length).toBeGreaterThanOrEqual(need(N, 0))
      expect(aliveIn(N, log)).toHaveLength(1)
      log.forEach((q, i) => {
        const after = (yes: boolean) => { const t = tally(N, [...log.slice(0, i), { set: q.set, yes }]); return need(t.a, t.b) }
        expect(after(q.yes)).toBeGreaterThanOrEqual(after(!q.yes))
      })
    }
  })

  it('leaves you more to tell apart when both answers take as long', () => {
    // Asking about 1 of 7 with both lives: no is far worse for you. Asking about 3 of 8: no keeps 5 whole.
    expect(answer(8, [], [1], seeded(1))).toBe(false)
    expect(answer(8, [], [1, 2, 3], seeded(1))).toBe(false)
    expect(answer(8, [], [1, 2, 3, 4, 5], seeded(1))).toBe(true)
  })

  it('flips a coin when the answers are equal', () => {
    expect(answer(8, [], [1, 2, 3, 4], () => 0.1)).toBe(true)
    expect(answer(8, [], [1, 2, 3, 4], () => 0.9)).toBe(false)
  })

  it('always gets away on an impossible board, even from best questions', () => {
    for (const N of [4, 6, 8, 16, 17, 28]) {
      const q = need(N, 0) - 1, log: Ask[] = [], rng = seeded(N)
      while (log.length < q) { const set = bestAsk(N, log); log.push({ set, yes: answer(N, log, set, rng) }) }
      expect(aliveIn(N, log).length).toBeGreaterThan(1)
    }
  })
})

describe('boards', () => {
  it('deals each level its sizes, with a par the solver can meet or a count that shows it is impossible', () => {
    for (const l of LEVELS) {
      const r = seeded(7), R = RULES[l]
      const bs = Array.from({ length: 400 }, () => generate(l, r))
      expect(new Set(bs.map(b => b.N))).toEqual(new Set(R.sizes))
      for (const b of bs) {
        if (b.par === null) { const { used, room } = roomFor(b.N, 0, b.q); expect(used).toBeGreaterThan(room); expect(brute(b.N, 0, b.q)).toBe(false) }
        else { expect(b.par).toBe(need(b.N, 0)); expect(b.q - b.par).toBeGreaterThanOrEqual(0); expect(b.q - b.par).toBeLessThanOrEqual(1); expect(brute(b.N, 0, b.q)).toBe(true) }
      }
      const share = bs.filter(b => b.par === null).length / bs.length
      expect(Math.abs(share - R.traps)).toBeLessThan(0.08)
    }
  })

  it('never lets the number of questions alone give the answer away past Learn', () => {
    for (const l of ['Easy', 'Medium', 'Hard'] as const) {
      const r = seeded(3), bs = Array.from({ length: 400 }, () => generate(l, r))
      const both = [...new Set(bs.map(b => b.q))].filter(q => bs.some(b => b.q === q && b.par === null) && bs.some(b => b.q === q && b.par !== null))
      expect(both.length, l).toBeGreaterThan(0)
    }
  })

  it('is the same for the same seed and never the one just played', () => {
    expect(generate('Hard', seeded(4))).toEqual(generate('Hard', seeded(4)))
    for (const l of LEVELS) {
      const r = seeded(11)
      let last = generate(l, r)
      for (let i = 0; i < 100; i++) { const b = generate(l, r, last); expect([b.N, b.q]).not.toEqual([last.N, last.q]); last = b }
    }
  })

  it('makes a named board', () => {
    expect(makeBoard('Easy', 8, 5)).toEqual({ level: 'Easy', N: 8, q: 5, par: null })
    expect(makeBoard('Easy', 8, 7).par).toBe(6)
  })
})

describe('scoring and lines', () => {
  it('uses the shared stars and XP', () => {
    expect([starsFor(6, 6, false), starsFor(7, 6, false), starsFor(6, 6, true), starsFor(0, null, false)]).toEqual([3, 2, 2, 3])
    expect(LEVELS.map(l => xpForBoard(l, 3))).toEqual([50, 60, 80, 100])
    expect(xpForBoard('Hard', 2)).toBe(80)
    expect(levelKey('Hard')).toBe('onelie:Hard')
  })
  it('Pi’s line says the real answer and sweats near the end', () => {
    for (let t = 0; t < 12; t++) for (const alive of [2, HOT, HOT + 1, 20]) {
      expect(lineFor(true, alive, t)).toMatch(/^Y/)
      expect(lineFor(false, alive, t)).toMatch(/^N/)
    }
    expect(LINES.yesHot).toContain(lineFor(true, HOT, 1))
    expect(LINES.no).toContain(lineFor(false, HOT + 1, 1))
  })
})
