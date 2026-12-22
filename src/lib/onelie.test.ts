import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  aliveIn, ALL_LEVELS, answer, bestAsk, canCorner, canCornerRun, damage, generate, hits, HOT, levelKey, LEVELS, lieAt, liesAt, lineFor, LINES, livesOf, makeBoard, need, needRun, parFor, PLAIN, pokeLine, POKES, roads, roomFor, RULES, starsFor, tally, toGo, TWO, upTo, wasted, xpForBoard,
  type Ask, type Twist,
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

// ---- Two lies and Runs only ----

const TWISTS: Twist[] = [{ lies: 2, runs: false }, { lies: 1, runs: true }, { lies: 2, runs: true }]
/** An independent search that works on lives in order and tries every allowed question, with no counting, no symmetry and no memory between sizes. */
function plain(lives: number[], q: number, runs: boolean, seen = new Map<string, boolean>()): boolean {
  if (lives.length <= 1) return true
  if (!q) return false
  const k = `${lives.join('')},${q}`
  if (seen.has(k)) return seen.get(k)!
  let r = false
  for (let m = 1; m < 2 ** lives.length - 1 && !r; m++) {
    const inside = lives.map((_, i) => (m >> i) & 1)
    if (runs && inside.join('').replace(/^0+|0+$/g, '').includes('0')) continue
    r = [1, 0].every(yes => plain(lives.map((l, i) => l - (inside[i] === yes ? 0 : 1)).filter(l => l > 0), q - 1, runs, seen))
  }
  seen.set(k, r)
  return r
}
function playTwist(N: number, t: Twist, choose: (log: Ask[]) => number[], seed: number, max = 60) {
  const rng = seeded(seed), log: Ask[] = []
  while (aliveIn(N, log, t.lies).length > 1 && log.length < max) { const set = choose(log); log.push({ set, yes: answer(N, log, set, rng, t) }) }
  return log
}
/** A random question the rules allow and that tells you something. */
function anyAsk(N: number, t: Twist, log: Ask[], r: () => number): number[] {
  for (;;) {
    const i = Math.floor(r() * N), j = i + 1 + Math.floor(r() * (N - i))
    const set = t.runs ? upTo(N).slice(i, j) : upTo(N).filter(() => r() < 0.5)
    if (!wasted(N, log, set, t.lies)) return set
  }
}
const isRun = (set: readonly number[]) => set.every((n, i) => !i || n === set[i - 1] + 1)

describe('two lies', () => {
  it('matches a plain search from every small position', () => {
    const seen = new Map<string, boolean>()
    for (let c = 0; c <= 3; c++) for (let a = 0; a <= 3 - Math.max(0, c - 2); a++) for (let b = 0; b <= 2; b++) for (let q = 0; q <= 7; q++)
      expect(canCorner(a, b, q, c), `${c},${a},${b},${q}`).toBe(plain([...Array(c).fill(3), ...Array(a).fill(2), ...Array(b).fill(1)], q, false, seen))
  })

  it('knows par, and where the count is one question short, so those sizes are never dealt', () => {
    expect([7, 8, 12, 14, 15, 16, 19, 20].map(N => parFor(TWO, N))).toEqual([9, 9, 10, 10, 10, 10, 11, 11])
    const short = upTo(20).filter(N => N > 1 && (({ used, room }) => used <= room)(roomFor(0, 0, need(0, 0, N) - 1, N)))
    expect(short).toEqual([3, 4, 5, 6, 9, 10, 11, 17, 18])
    const { sizes, trapSizes } = RULES[TWO]
    for (const N of [...sizes, ...trapSizes!]) expect(short).not.toContain(N)
  })

  it('counts lives down from three, and finds up to two lies', () => {
    const log: Ask[] = [{ set: [1, 2], yes: false }, { set: [1, 3], yes: false }, { set: [1, 2], yes: false }]
    expect(upTo(4).map(n => livesOf(n, log, 2))).toEqual([0, 1, 2, 3])
    expect(tally(4, log, 2)).toEqual({ a: 1, b: 1, c: 1 })
    expect(aliveIn(4, log, 2)).toEqual([2, 3, 4])
    expect(liesAt(2, log)).toEqual([0, 2])
    expect(liesAt(4, log)).toEqual([])
    expect(damage(4, log, [4], true, 2)).toEqual({ crack: 1, pop: 1 })
    expect(damage(4, log, [4], false, 2)).toEqual({ crack: 1, pop: 0 })
  })

  it('deals boards the questions alone never give away, each solvable or shown impossible by the count', () => {
    const r = seeded(21), bs = Array.from({ length: 600 }, () => generate(TWO, r))
    for (const b of bs) {
      expect(b.par).toBe(b.q >= need(0, 0, b.N) ? need(0, 0, b.N) : null)
      const { used, room } = roomFor(0, 0, b.q, b.N)
      expect(used > room).toBe(b.par === null)
    }
    expect([...new Set(bs.map(b => b.q))].sort()).toEqual([10, 9])
    for (const q of [9, 10]) expect(new Set(bs.filter(b => b.q === q).map(b => b.par === null)).size, `${q} questions`).toBe(2)
    expect(Math.abs(bs.filter(b => b.par === null).length / bs.length - RULES[TWO].traps)).toBeLessThan(0.06)
    expect(ALL_LEVELS).toEqual([...LEVELS, TWO])
    expect(xpForBoard(TWO, 3)).toBe(120)
  })
})

describe('runs only', () => {
  it('matches a plain search from every order of lives on up to 5 numbers', () => {
    const seen = new Map<string, boolean>()
    for (let len = 1; len <= 5; len++) for (let k = 0; k < 3 ** len; k++) {
      const lives = Array.from({ length: len }, (_, i) => 1 + (Math.floor(k / 3 ** i) % 3))
      if (len === 5 && lives.filter(l => l === 3).length > 1) continue
      for (let q = 0; q <= 6; q++) expect(canCornerRun(lives.join(''), q), `${lives.join('')},${q}`).toBe(plain(lives, q, true, seen))
    }
  })

  it('takes the same par as free questions at every size any level deals, so the count still explains impossible boards', () => {
    for (const l of ALL_LEVELS) for (const N of new Set([...RULES[l].sizes, ...(RULES[l].trapSizes ?? [])])) expect(needRun(`${RULES[l].lies + 1}`.repeat(N)), `${l} ${N}`).toBe(parFor(l, N))
  })

  it('can cost a question more than free questions, but only on long, scattered boards', () => {
    const counts = (l: string) => [2, 1, 3].map(k => [...l].filter(x => Number(x) === k).length) as [number, number, number]
    for (const l of ['2222112222221112222211', '221111111121231']) expect(needRun(l), l).toBe(need(...counts(l)) + 1)
    for (let len = 2; len <= 10; len++) for (let m = 0; m < 2 ** len; m++) {
      const l = Array.from({ length: len }, (_, i) => ((m >> i) & 1 ? '2' : '1')).join('')
      expect(needRun(l), l).toBe(need(...counts(l)))
    }
  })
})

describe('Pi under every rule', () => {
  it('is cornered in exactly par by best questions, which are always allowed', () => {
    for (const t of TWISTS) for (const N of t.lies === 2 ? [2, 4, 7, 8, 12, 16] : [2, 4, 6, 8, 10, 16, 17, 28]) for (let s = 0; s < 3; s++) {
      const log = playTwist(N, t, l => bestAsk(N, l, t), s), [last] = aliveIn(N, log, t.lies)
      expect(log.length, `${N} ${JSON.stringify(t)}`).toBe(t.lies === 2 ? need(0, 0, N) : need(N, 0))
      expect(liesAt(last, log).length).toBeLessThanOrEqual(t.lies)
      if (t.runs) for (const { set } of log) expect(isRun(set)).toBe(true)
    }
  })

  it('never falls below par to random questions, gives the harder answer, and its road adds up', () => {
    for (const t of [PLAIN, ...TWISTS]) for (let s = 0; s < 40; s++) {
      const r = seeded(900 + s), N = 4 + Math.floor(r() * 9), par = toGo(N, [], t)
      const log = playTwist(N, t, l => anyAsk(N, t, l, r), s), rs = roads(N, log, t)
      expect(aliveIn(N, log, t.lies)).toHaveLength(1)
      expect(log.length).toBeGreaterThanOrEqual(par)
      expect(rs.filter(x => x.cost).length + par).toBe(log.length)
      rs.forEach((x, i) => {
        const past = log.slice(0, i)
        expect(x.took.toGo).toBeGreaterThanOrEqual(x.other.toGo)
        expect(x.took).toEqual({ numbers: aliveIn(N, log.slice(0, i + 1), t.lies).length, toGo: toGo(N, log.slice(0, i + 1), t) })
        expect(x.yes).toBe(log[i].yes)
        expect(x.asked).toBe(aliveIn(N, past, t.lies).filter(n => log[i].set.includes(n)).length)
      })
      expect(rs.at(-1)!.took).toEqual({ numbers: 1, toGo: 0 })
    }
  })

  it('marks no question on a road played at par', () => {
    for (const t of [PLAIN, ...TWISTS]) expect(roads(8, playTwist(8, t, l => bestAsk(8, l, t), 5), t).some(x => x.cost)).toBe(false)
  })

  it('always gets away on an impossible board', () => {
    for (const runs of [false, true]) for (const N of [12, 16, 20]) {
      const t: Twist = { lies: 2, runs }, log = playTwist(N, t, l => bestAsk(N, l, t), N, need(0, 0, N) - 1)
      expect(aliveIn(N, log, 2).length).toBeGreaterThan(1)
    }
  })

  it('tells the truth about how often it lies when poked', () => {
    expect(POKES.map((_, k) => pokeLine(k))).toEqual([...POKES])
    expect(pokeLine(2, 2)).toContain('twice')
    expect(pokeLine(POKES.length)).toBe(POKES[0])
  })
})
