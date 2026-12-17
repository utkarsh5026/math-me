import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { seeded } from './rng'
import { makeDict, parseWords, type WordData } from './words'
import { changedAt, deck, OPPOSITE_EVERY, oppositeTurn, floor, fromGoal, generate, LEVELS, levelKey, network, nextWord, oppositeLevels, opposites, PAIR_TONES, pairPar, PAIRS, RULES, shortestLadders, starsFor, xpForBoard, type Board, type Level, type Pair } from './ladder'

// Independent model: one-letter neighbours by scanning the list, and the
// fewest steps by growing the reached set a layer at a time (no queue, no buckets).
function oneApart(a: string, b: string) {
  let n = 0
  for (let i = 0; i < a.length; i++) if (a.charAt(i) !== b.charAt(i)) n++
  return n === 1
}
function steps(list: readonly string[], from: string, to: string, only?: (w: string) => boolean): number | null {
  const seen = new Set([from])
  let frontier = [from]
  for (let k = 0; frontier.length; k++) {
    if (frontier.includes(to)) return k
    const next = list.filter(w => !seen.has(w) && (!only || only(w)) && frontier.some(f => oneApart(f, w)))
    next.forEach(w => seen.add(w))
    frontier = next
  }
  return null
}
/** A ladder is legal when it starts and ends right and every step is one letter to a real word. */
function legal(list: readonly string[], ladder: readonly string[], start: string, goal: string) {
  return ladder[0] === start && ladder[ladder.length - 1] === goal && ladder.every(w => list.includes(w)) && ladder.slice(1).every((w, i) => oneApart(ladder[i], w))
}

const DICTS = parseWords(data as WordData)
const dictFor = (level: (typeof LEVELS)[number]) => DICTS[RULES[level].len]
const FIX = makeDict(4, ['cold', 'cord', 'card', 'ward', 'warm', 'word', 'worm', 'wold', 'corm', 'idea'], ['cold', 'warm', 'card', 'ward', 'cord', 'idea'])

describe('generate', () => {
  it('deals fair boards on every level: everyday words, par in range and exact', () => {
    for (const level of LEVELS) {
      const d = dictFor(level), { len, par: [lo, hi] } = RULES[level]
      for (let s = 1; s <= (len >= 5 ? 3 : 6); s++) {
        const b = generate(d, level, seeded(s * 7 + len))
        expect(b.level).toBe(level)
        expect(b.start).toHaveLength(len)
        expect(b.goal).toHaveLength(len)
        expect(b.start).not.toBe(b.goal)
        expect(d.isCommon(b.start) && d.isCommon(b.goal)).toBe(true)
        expect(b.par).toBeGreaterThanOrEqual(lo)
        expect(b.par).toBeLessThanOrEqual(hi)
        // Par is the true fewest steps over the big list...
        expect(steps(d.all, b.start, b.goal)).toBe(b.par)
        // ...and everyday words alone can match it.
        expect(steps(d.all, b.start, b.goal, d.isCommon)).toBe(b.par)
      }
    }
  })
  it('gives the same board for the same seed', () => {
    expect(generate(DICTS[4], '4', seeded(42))).toEqual(generate(DICTS[4], '4', seeded(42)))
  })
  it('never deals the board just played', () => {
    const b = generate(DICTS[3], '3', seeded(5))
    for (let i = 0; i < 5; i++) {
      const c = generate(DICTS[3], '3', seeded(5), b)
      expect(c.start === b.start && c.goal === b.goal).toBe(false)
    }
  })
  it('refuses a dictionary of the wrong length', () => {
    expect(() => generate(DICTS[3], '4')).toThrow()
  })
})

describe('hints', () => {
  it('following the next word from the start reaches the goal in exactly par legal steps', () => {
    for (const level of LEVELS) {
      const d = dictFor(level), b = generate(d, level, seeded(11))
      const toGoal = fromGoal(d, b.goal)
      const ladder = [b.start]
      while (ladder[ladder.length - 1] !== b.goal) ladder.push(nextWord(d, toGoal, ladder[ladder.length - 1])!)
      expect(ladder).toHaveLength(b.par + 1)
      expect(legal(d.all, ladder, b.start, b.goal)).toBe(true)
    }
  })
  it('prefers an everyday word, and gives nothing at the goal or off the network', () => {
    const toGoal = fromGoal(FIX, 'warm')
    expect(nextWord(FIX, toGoal, 'cold')).toBe('cord')
    expect(nextWord(FIX, toGoal, 'corm')).toBe('worm') // the only word one step closer, though not an everyday one
    expect(nextWord(FIX, toGoal, 'word')).toBe('ward')
    expect(nextWord(FIX, toGoal, 'warm')).toBeNull()
    expect(nextWord(FIX, toGoal, 'idea')).toBeNull()
    // With no everyday word one step closer, the first in A–Z order.
    expect(nextWord(FIX, fromGoal(FIX, 'worm'), 'wold')).toBe('word')
  })
  it('says which letter a step changes', () => {
    expect(changedAt('cold', 'cord')).toBe(2)
    expect(changedAt('card', 'ward')).toBe(0)
  })
})

describe('the reveal', () => {
  it('finds distinct shortest ladders, everyday words first', () => {
    const ls = shortestLadders(FIX, 'cold', 'warm')
    expect(ls[0]).toEqual(['cold', 'cord', 'card', 'ward', 'warm'])
    expect(new Set(ls.map(l => l.join())).size).toBe(ls.length)
    for (const l of ls) {
      expect(l).toHaveLength(5)
      expect(legal(FIX.all, l, 'cold', 'warm')).toBe(true)
    }
    expect(shortestLadders(FIX, 'cold', 'idea')).toEqual([])
    expect(shortestLadders(FIX, 'cold', 'warm', 1)).toHaveLength(1)
  })
  it('real boards: every shortest ladder shown is legal and exactly par long', () => {
    for (const level of LEVELS) {
      const d = dictFor(level), b = generate(d, level, seeded(3))
      const ls = shortestLadders(d, b.start, b.goal)
      expect(ls.length).toBeGreaterThan(0)
      for (const l of ls) {
        expect(l).toHaveLength(b.par + 1)
        expect(legal(d.all, l, b.start, b.goal)).toBe(true)
      }
    }
  })
  it('lays words out by distance from the start, with your ladder drawn over the shortest ones', () => {
    const board: Board = { level: '4', start: 'cold', goal: 'warm', par: 4 }
    const path = ['cold', 'wold', 'cold', 'cord', 'corm', 'worm', 'warm']
    const net = network(FIX, board, path)
    expect(net.rows[0]).toEqual(['cold'])
    expect(net.rows[4]).toEqual(['warm'])
    const dist = Object.fromEntries([['cold', 0], ['cord', 1], ['wold', 1], ['corm', 2], ['card', 2], ['word', 2], ['ward', 3], ['worm', 3], ['warm', 4]])
    net.rows.forEach((r, i) => r.forEach(w => expect(dist[w]).toBe(i)))
    for (const w of path) expect(net.rows.flat()).toContain(w)
    expect(net.edges.filter(e => e.kind === 'you')).toHaveLength(path.length - 1)
    const par = net.edges.filter(e => e.kind === 'par')
    expect(new Set(par.map(e => [e.a, e.b].sort().join())).size).toBe(par.length)
    for (const e of net.edges) expect(oneApart(e.a, e.b)).toBe(true)
  })
  it('a path that wanders past par still gets a row', () => {
    const board: Board = { level: '4', start: 'card', goal: 'cord', par: 1 }
    const net = network(FIX, board, ['card', 'ward', 'warm', 'worm', 'corm', 'cord'])
    expect(net.rows[3]).toEqual(['worm'])
    expect(net.rows.every(r => Array.isArray(r))).toBe(true)
  })
  it('says how many letters differ and how big the detour is', () => {
    expect(floor({ level: '4', start: 'cold', goal: 'warm', par: 4 })).toEqual({ differ: 4, detour: 0 })
    expect(floor({ level: '3', start: 'ape', goal: 'apt', par: 3 })).toEqual({ differ: 1, detour: 2 })
  })
})

describe('scoring', () => {
  it('uses the shared stars, XP by level and a level tag', () => {
    expect(starsFor(4, 4, false)).toBe(3)
    expect(starsFor(6, 4, false)).toBe(2)
    expect(starsFor(7, 4, false)).toBe(1)
    expect(starsFor(4, 4, true)).toBe(2)
    expect(xpForBoard('3', 3)).toBe(50)
    expect(xpForBoard('6', 1)).toBe(90)
    expect(LEVELS.map(levelKey)).toEqual(['ladder:3', 'ladder:4', 'ladder:5', 'ladder:6'])
  })
})

describe('opposite ladders', () => {
  it('turns up as every third board of a run, never the first', () => {
    expect(OPPOSITE_EVERY).toBe(3)
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(oppositeTurn)).toEqual([3, 6, 9])
    expect(oppositeTurn(0)).toBe(false)
  })

  const levelOf = (p: Pair) => LEVELS.find(l => RULES[l].len === p.start.length) as Level

  it('keeps every listed pair: everyday ends, par in range and exact, a shortest ladder of everyday words', () => {
    for (const p of PAIRS) {
      const level = levelOf(p), d = dictFor(level), { par: [lo, hi] } = RULES[level]
      expect(level, p.start).toBeDefined()
      expect(d.isCommon(p.start) && d.isCommon(p.goal), p.start).toBe(true)
      const par = steps(d.all, p.start, p.goal)
      expect(par, `${p.start}-${p.goal}`).not.toBeNull()
      expect(par! >= lo && par! <= hi, `${p.start}-${p.goal} par ${par}`).toBe(true)
      // Independent check that par never needs an odd word: the same search over everyday words plus the pair's own.
      const usual = (w: string) => d.isCommon(w) || !!p.also?.includes(w)
      expect(steps(d.all, p.start, p.goal, usual), `${p.start}-${p.goal}`).toBe(par)
      expect(pairPar(d, level, p)).toBe(par)
    }
  })

  it('needs each extra everyday word: it is a real word the list leaves out, and the pair fails without it', () => {
    for (const p of PAIRS) {
      if (!p.also) continue
      const level = levelOf(p), d = dictFor(level)
      for (const w of p.also) {
        expect(d.has(w), w).toBe(true)
        expect(d.isCommon(w), w).toBe(false)
      }
      expect(pairPar(d, level, { ...p, also: [] }), `${p.start}-${p.goal}`).toBeNull()
    }
  })

  it('lists each pair once, with two known tones', () => {
    const keys = PAIRS.map(p => `${p.start}-${p.goal}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const p of PAIRS) {
      expect(p.goal.length).toBe(p.start.length)
      expect(p.tones).toHaveLength(2)
      for (const t of p.tones) expect(PAIR_TONES).toContain(t)
    }
  })

  it('turns pairs into boards for their level only', () => {
    for (const level of oppositeLevels()) {
      const boards = opposites(dictFor(level), level)
      expect(boards.length).toBe(PAIRS.filter(p => p.start.length === RULES[level].len).length)
      for (const b of boards) {
        expect(b.level).toBe(level)
        expect(b.par).toBe(fromGoal(dictFor(level), b.goal).get(b.start))
        expect(b.tones).toBeDefined()
      }
    }
    expect(oppositeLevels()).toEqual(['3', '4'])
    expect(oppositeLevels([])).toEqual([])
  })

  it('turns down pairs that are not fair', () => {
    const d3 = dictFor('3'), d4 = dictFor('4')
    const pair = (start: string, goal: string, also?: string[]): Pair => ({ start, goal, tones: ['sky', 'orange'], also })
    expect(pairPar(d4, '4', pair('love', 'hate'))).toBeNull() // par 3 is below the 4-letter range
    expect(pairPar(d3, '3', pair('wet', 'dry'))).toBeNull() // par 5 is above the 3-letter range
    expect(pairPar(d4, '4', pair('cold', 'warm'))).toBeNull() // every par ladder needs CORD or WOLD
    expect(pairPar(d4, '4', pair('cold', 'warm', ['zzzz']))).toBeNull() // an extra word must be in the list
    expect(pairPar(d4, '4', pair('cold', 'warm', ['cord']))).toBe(4)
    expect(pairPar(d4, '4', pair('cold', 'cold'))).toBeNull()
    expect(pairPar(d4, '4', pair('dog', 'cat'))).toBeNull() // wrong length for the level
    expect(pairPar(d3, '4', pair('cold', 'warm', ['cord']))).toBeNull() // wrong dictionary for the level
    expect(pairPar(d4, '4', pair('cold', 'wold', ['cord']))).toBeNull() // the goal must be an everyday word
    expect(opposites(d4, '4', [pair('love', 'hate'), pair('head', 'tail'), pair('dog', 'cat', ['cot'])]).map(b => b.start)).toEqual(['head'])
  })

  it("Pi's hints climb every pair in par legal steps, and pick a pair's own everyday word first", () => {
    for (const p of PAIRS) {
      const level = levelOf(p), d = dictFor(level), toGoal = fromGoal(d, p.goal)
      const path = [p.start]
      while (path[path.length - 1] !== p.goal) path.push(nextWord(d, toGoal, path[path.length - 1], p.also)!)
      expect(path.length - 1).toBe(toGoal.get(p.start))
      expect(legal(d.all, path, p.start, p.goal)).toBe(true)
    }
    // In the small list, CORD and WOLD are both a step closer and neither is everyday: A–Z picks CORD, a pair's own word wins.
    const fix = makeDict(4, ['cold', 'cord', 'wold', 'word', 'ward', 'warm'], ['cold', 'warm', 'word', 'ward'])
    expect(nextWord(fix, fromGoal(fix, 'warm'), 'cold')).toBe('cord')
    expect(nextWord(fix, fromGoal(fix, 'warm'), 'cold', ['wold'])).toBe('wold')
  })

  it("puts a pair's own everyday words first in the reveal", () => {
    const d = dictFor('4')
    const [first] = shortestLadders(d, 'cold', 'warm', 3, ['cord'])
    expect(first).toEqual(['cold', 'cord', 'card', 'ward', 'warm'])
    const net = network(d, { level: '4', start: 'cold', goal: 'warm', par: 4, also: ['cord'] }, ['cold', 'cord', 'word', 'ward', 'warm'])
    expect(net.rows[1]).toContain('cord')
  })

  it('deals a shuffled deck: every board once, the same for a seed, never the board just played first', () => {
    const boards = opposites(dictFor('4'), '4')
    const a = deck(boards, seeded(3)), b = deck(boards, seeded(3))
    expect(a.map(x => x.start)).toEqual(b.map(x => x.start))
    expect([...a].map(x => x.start).sort()).toEqual(boards.map(x => x.start).sort())
    for (let s = 1; s <= 30; s++) {
      const avoid = boards[s % boards.length]
      const order = deck(boards, seeded(s), avoid)
      expect(order[0].start === avoid.start && order[0].goal === avoid.goal).toBe(false)
      expect(order).toHaveLength(boards.length)
    }
    expect(deck([boards[0]], seeded(1), boards[0])).toEqual([boards[0]])
    expect(deck([])).toEqual([])
  })
})
