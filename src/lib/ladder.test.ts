import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { seeded } from './rng'
import { makeDict, parseWords, type WordData } from './words'
import { changedAt, floor, fromGoal, generate, LEVELS, levelKey, network, nextWord, RULES, shortestLadders, starsFor, xpForBoard, type Board } from './ladder'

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
