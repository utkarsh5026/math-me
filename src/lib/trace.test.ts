import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { seeded } from './rng'
import type { WordData } from './words'
import {
  boardFor, byEnding, capOf, check, extend, findPath, generate, halfPath, heat, HIDDEN_LEN, hotStart, isPath, LEVELS, levelKey, loadTrace,
  makeTraceDict, MAX_LEN, RARE, RULES, solve, spell, timedBestKey, TIMED_S, WEIGHTS, xpFor, type Board,
} from './trace'

const W = data as WordData
const D = makeTraceDict(W)
const split = (s: string | undefined) => (s ? s.split(' ') : [])
const COMMON = new Set(Object.values(W.common).flatMap(split))
const ALL = new Set([...Object.values(W.all).flatMap(split), ...COMMON])

// Independent model: two tiles touch when their rows and columns each differ
// by at most one (and they aren't the same tile). Every simple path of up to
// six tiles is listed by brute force, with no trie and no pruning.
const near = (a: number, b: number, n: number) =>
  a !== b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1

function allPaths(letters: string, n: number, upTo = MAX_LEN): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>()
  const walk = (path: number[]) => {
    const w = path.map(i => letters[i]).join('')
    if (!out.has(w)) out.set(w, new Set())
    out.get(w)!.add(path[0])
    if (path.length === upTo) return
    for (let j = 0; j < n * n; j++) if (!path.includes(j) && near(path[path.length - 1], j, n)) walk([...path, j])
  }
  for (let i = 0; i < n * n; i++) walk([i])
  return out
}

/** Every word of the big list a brute-force path spells, with its start tiles. */
function bruteWords(letters: string, n: number, min: number) {
  return new Map([...allPaths(letters, n)].filter(([w]) => w.length >= min && ALL.has(w)))
}

const FIX = makeTraceDict({ all: { 3: 'cat act tac', 4: 'cats', 6: 'stacks' }, common: { 3: 'cat act', 6: 'castle quarts kisses' } })
// c a x
// t s x
// x x x
const MINI = 'caxtsxxxx'

describe('makeTraceDict', () => {
  it('keeps every word, marks everyday ones, and seeds from everyday sixes with no Q and at most one S', () => {
    expect(FIX.seeds).toEqual(['castle'])
    // Empty lists, words under 3 letters and words with other characters are left out.
    const odd = makeTraceDict({ all: { 2: 'at', 3: "o'k dog", 4: '' }, common: { 3: 'Cat' } })
    expect(solve(odd, 'dogxxxxxx', 3, 1).common).toEqual([])
    expect(solve(odd, 'dogxxxxxx', 3, 1).extra).toEqual(['dog'])
    expect(solve(odd, 'atxxxxxxx', 3, 1).extra).toEqual([])
    expect(D.seeds.length).toBeGreaterThan(1000)
    for (const w of D.seeds) {
      expect(w).toHaveLength(HIDDEN_LEN)
      expect(COMMON.has(w)).toBe(true)
      expect(w).not.toContain('q')
      expect([...w].filter(c => c === 's').length).toBeLessThanOrEqual(1)
    }
  })
})

describe('paths and the drag rule', () => {
  it('a path is distinct touching tiles on the board', () => {
    expect(isPath([0], 4)).toBe(true)
    expect(isPath([0, 5, 10, 15], 4)).toBe(true)
    expect(isPath([], 4)).toBe(false)
    expect(isPath([0, 2], 4)).toBe(false)
    expect(isPath([3, 4], 4)).toBe(false) // end of one row to the start of the next
    expect(isPath([0, 1, 0], 4)).toBe(false)
    expect(isPath([0, 16], 4)).toBe(false)
    expect(isPath([-1], 4)).toBe(false)
    expect(isPath([0.5], 4)).toBe(false)
    expect(spell('abcd', [3, 0, 2])).toBe('dac')
  })

  it('extend adds a touching new tile, steps back on the tile before, and ignores the rest', () => {
    expect(extend([], 7, 4)).toEqual([7])
    expect(extend([0], 5, 4)).toEqual([0, 5])
    expect(extend([0, 5], 5, 4)).toEqual([0, 5])
    expect(extend([0, 5], 0, 4)).toEqual([0])
    expect(extend([0, 5, 6], 0, 4)).toEqual([0, 5, 6]) // used, and not the tile before
    expect(extend([0, 5], 7, 4)).toEqual([0, 5]) // not touching
    expect(extend([3], 4, 4)).toEqual([3]) // wraps a row: not touching
  })

  it('every extend of a path is still a path, checked against the row/column model', () => {
    const rng = seeded(4)
    for (let k = 0; k < 300; k++) {
      let p: number[] = []
      for (let s = 0; s < 12; s++) {
        const i = Math.floor(rng() * 25), next = extend(p, i, 5)
        expect(isPath(next, 5)).toBe(true)
        if (next.length === p.length + 1) expect(p.length === 0 || near(p[p.length - 1], i, 5)).toBe(true)
        p = next
      }
    }
  })
})

describe('solve', () => {
  it('finds every word on a tiny board, with a real path and every start tile', () => {
    const s = solve(FIX, MINI, 3, 3)
    expect(s.common).toEqual(['act', 'cat'])
    expect(s.extra).toEqual(['cats', 'tac'])
    expect(s.paths.cat).toEqual([0, 1, 3])
    expect(s.starts.act).toBe(1 << 1)
    expect(solve(FIX, MINI, 3, 4).common).toEqual([])
  })

  it('matches a brute-force scan of every path on real boards', () => {
    const boards: [string, number, number][] = [['planeatsringmode', 4, 3], ['tracedoglinesmup', 4, 4], ['stonerailedcupmhotewardsb', 5, 4]]
    for (const [letters, n, min] of boards) {
      const want = bruteWords(letters, n, min)
      const s = solve(D, letters, n, min)
      expect([...s.common, ...s.extra].sort()).toEqual([...want.keys()].sort())
      expect(s.common.every(w => COMMON.has(w))).toBe(true)
      expect(s.extra.some(w => COMMON.has(w))).toBe(false)
      for (const [w, starts] of want) {
        expect(isPath(s.paths[w], n)).toBe(true)
        expect(spell(letters, s.paths[w])).toBe(w)
        expect(s.starts[w]).toBe([...starts].reduce((m, i) => m | (1 << i), 0))
      }
    }
  })
})

describe('findPath', () => {
  it('finds a path exactly when one exists', () => {
    const letters = 'planeatsringmode', paths = allPaths(letters, 4, 5)
    const tries = ['plan', 'rating', 'eats', 'pa', 'tap', 'sing', 'mode', 'demo', 'pp', 'gnir', 'zz', 'aa', 'tint', 'plane', 'stain']
    for (const w of [...tries, ...[...paths.keys()].filter((_, i) => i % 997 === 0)]) {
      const p = findPath(letters, 4, w)
      if (w.length <= 5) expect(p !== null, w).toBe(paths.has(w))
      if (p) { expect(isPath(p, 4)).toBe(true); expect(spell(letters, p)).toBe(w) }
    }
    expect(findPath(letters, 4, '')).toBeNull()
  })
})

describe('generate', () => {
  it('deals fair boards on every level: the hidden word on a path, letters by the rules, words in range', () => {
    for (const level of LEVELS) {
      const { n, min, words: [lo, hi] } = RULES[level]
      for (let s = 1; s <= 6; s++) {
        const b = generate(D, level, seeded(s * 17 + level.length))
        expect(b.level).toBe(level)
        expect(b.n).toBe(n)
        expect(b.letters).toMatch(new RegExp(`^[a-z]{${n * n}}$`))
        expect(b.letters).not.toContain('q')
        expect([...b.letters].filter(c => c === 's').length).toBeLessThanOrEqual(1)
        expect(b.common.length).toBeGreaterThanOrEqual(lo)
        expect(b.common.length).toBeLessThanOrEqual(hi)
        expect(b.common).toContain(b.hidden)
        expect(spell(b.letters, b.paths[b.hidden])).toBe(b.hidden)
        expect(b.common.every(w => w.length >= min && w.length <= MAX_LEN)).toBe(true)
        // Free tiles respect the caps: no letter beyond its cap (unless the hidden word alone has more), one rare letter at most.
        const hiddenTiles = new Set(b.paths[b.hidden])
        const free = [...b.letters].filter((_, i) => !hiddenTiles.has(i))
        for (const c of new Set(b.letters)) {
          const onBoard = [...b.letters].filter(x => x === c).length, inHidden = [...b.hidden].filter(x => x === c).length
          if (free.includes(c)) expect(onBoard, `${b.letters} ${c}`).toBeLessThanOrEqual(capOf(c))
          else expect(onBoard).toBe(inHidden)
        }
        expect(free.filter(c => RARE.includes(c)).length).toBeLessThanOrEqual(1)
      }
    }
  })

  it('is repeatable from a seed and never deals the same hidden word twice in a row', () => {
    const a = generate(D, 'easy', seeded(9)), b = generate(D, 'easy', seeded(9))
    expect(a).toEqual(b)
    for (let s = 1; s < 20; s++) expect(generate(D, 'easy', seeded(s), a).hidden).not.toBe(a.hidden)
  })

  it('uses Math.random when no generator is given', () => {
    expect(generate(D, 'hard').letters).toHaveLength(25)
  })

  it('fills free tiles only with weighted letters, never Q, with three Es, one S and two of anything else', () => {
    expect(WEIGHTS.q).toBeUndefined()
    expect(Object.values(WEIGHTS).every(w => w > 0)).toBe(true)
    expect([capOf('e'), capOf('s'), capOf('a'), capOf('z')]).toEqual([3, 1, 2, 2])
    expect([...RARE].every(c => WEIGHTS[c] > 0)).toBe(true)
  })
})

describe('check', () => {
  const b: Board = boardFor(FIX, 'easy', MINI, 'castle')
  it('says what a lifted path is, in order', () => {
    expect(b.n).toBe(3)
    expect(check(b, [], [0, 2])).toBe('path')
    expect(check(b, [], [0, 1])).toBe('short')
    expect(check(b, ['cat'], [0, 1, 3])).toBe('found')
    expect(check(b, [], [0, 1, 3])).toBe('common')
    expect(check(b, [], [3, 1, 0])).toBe('bonus')
    expect(check(b, [], [0, 1, 4])).toBe('word')
    const big = boardFor(D, 'hard', 'stonerailedcupmhotewardsb', 'stoner')
    expect(check(big, [], [0, 1, 2, 3, 4, 9, 14])).toBe('long')
  })
})

describe('score, hints and the reveal', () => {
  it('pays board XP once a star is earned, else 10, and tags the level and clock', () => {
    expect(xpFor('easy', 0)).toBe(10)
    expect(xpFor('easy', 1)).toBe(30)
    expect(xpFor('medium', 2)).toBe(50)
    expect(xpFor('hard', 3)).toBe(90)
    expect(levelKey('hard')).toBe('trace:hard')
    expect(levelKey('easy', true)).toBe('trace:easy:3m')
    expect(timedBestKey('medium')).toBe('trace-3m:medium')
    expect(TIMED_S).toBe(180)
  })

  it('hot start: the tile where the most words left can start, matched by brute force', () => {
    const b = generate(D, 'easy', seeded(3))
    const brute = bruteWords(b.letters, b.n, RULES.easy.min)
    for (const left of [b.common, b.common.slice(0, 5), b.common.slice(-3)]) {
      const counts = Array.from({ length: 16 }, (_, i) => left.filter(w => brute.get(w)!.has(i)).length)
      const max = Math.max(...counts)
      expect(hotStart(b, left)).toEqual({ tile: counts.indexOf(max), count: max })
    }
    expect(hotStart(b, [])).toBeNull()
  })

  it('half path: the first half of the shortest word left, A–Z among ties', () => {
    const b = boardFor(FIX, 'easy', MINI, 'castle')
    expect(halfPath(b, ['cat', 'act'])).toEqual({ word: 'act', path: [1, 0] })
    expect(halfPath(b, ['act', 'cat'])).toEqual({ word: 'act', path: [1, 0] })
    expect(halfPath(b, ['cats', 'tac'])).toEqual({ word: 'tac', path: [3, 1] })
    expect(halfPath(b, [])).toBeNull()
  })

  it('heat counts each everyday word once on every tile of its path', () => {
    const b = generate(D, 'medium', seeded(8))
    const h = heat(b)
    expect(h).toHaveLength(16)
    expect(h.reduce((a, x) => a + x, 0)).toBe(b.common.reduce((a, w) => a + w.length, 0))
    for (let i = 0; i < 16; i++) expect(h[i]).toBe(b.common.filter(w => b.paths[w].includes(i)).length)
  })
})

describe('byEnding', () => {
  it('groups by shared endings with two letters before them, biggest first, lone ones into other', () => {
    expect(byEnding(['filed', 'files', 'fed', 'field', 'fitted', 'tiles', 'sing', 'eating', 'tasty', 'jet'])).toEqual([
      { ending: 'ed', words: ['filed', 'fitted'] },
      { ending: 'es', words: ['files', 'tiles'] },
      { ending: 'other', words: ['eating', 'fed', 'field', 'jet', 'sing', 'tasty'] },
    ])
  })

  it('takes the longest ending first, breaks ties A–Z, and leaves out an empty other', () => {
    expect(byEnding(['finest', 'ripest', 'lines', 'cats', 'dogs', 'owls'])).toEqual([
      { ending: 's', words: ['cats', 'dogs', 'owls'] },
      { ending: 'est', words: ['finest', 'ripest'] },
      { ending: 'other', words: ['lines'] },
    ])
    expect(byEnding(['taller', 'bigger', 'eaten', 'beaten']).map(g => g.ending)).toEqual(['en', 'er'])
    expect(byEnding(['eaten', 'beaten', 'taller', 'bigger']).map(g => g.ending)).toEqual(['en', 'er'])
    expect(byEnding([])).toEqual([])
  })
})

describe('loadTrace', () => {
  it('loads the list once', async () => {
    const p = loadTrace()
    expect(loadTrace()).toBe(p)
    expect((await p).seeds).toEqual(D.seeds)
  })
})
