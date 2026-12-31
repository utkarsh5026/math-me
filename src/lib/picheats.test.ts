import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { seeded } from './rng'
import { makeDict, parseWords, type WordData } from './words'
import {
  answer, CAUGHT_LINE, count, firstSlip, full, generate, holdAfter, jars, LEVELS, levelKey, lineFor, LINES, pawPath, RULES, score, slack, solver, starsFor, wordsIn, xpForBoard,
  type Board, type Turn,
} from './picheats'

const DICTS = parseWords(data as WordData)

// Independent model: Pi's answer counted letter by letter, and the exact
// game value by a plain game-tree search over lists of words (no bitmasks,
// no memo). value = 1 + the worst answer Pi can give; naming the last word ends it.
const same = (a: string, b: string) => [...a].filter((c, i) => c === b.charAt(i)).length
function tree(table: readonly string[], left: readonly string[]): number {
  if (left.length === 1) return 1
  let best = Infinity
  for (const g of table) {
    const groups = new Map<number, string[]>()
    for (const w of left) groups.set(same(g, w), [...(groups.get(same(g, w)) ?? []), w])
    if (groups.size === 1) continue // tells you nothing
    let worst = 0
    for (const [f, ws] of groups) worst = Math.max(worst, f === g.length ? 0 : tree(table, ws))
    best = Math.min(best, 1 + worst)
  }
  return best
}

/** Plays one game: the player picks with `choose`, Pi answers as the game does. Returns the turns and Pi's final word. */
function play(b: Board, choose: (mask: number, turn: number) => number, seed = 1) {
  const s = solver(b.words), rng = seeded(seed), n = b.words.length, len = b.words[0].length
  let mask = full(n), held = Math.floor(rng() * n)
  const turns: Turn[] = []
  while (turns.length < 40) {
    const g = choose(mask, turns.length)
    const j = answer(b.words, s, mask, g, rng)
    turns.push({ g, before: mask, f: j.f, kept: j.mask })
    held = holdAfter(held, j.mask, rng)
    mask = j.mask
    if (j.f === len) break
  }
  return { turns, held, s }
}

describe('score and jars', () => {
  it('counts letters in the same spot, as an independent count does', () => {
    const ws = DICTS[4].common.slice(0, 120)
    for (const a of ws) for (const b of ws.slice(0, 30)) expect(score(a, b)).toBe(same(a, b))
    expect(score('cake', 'lane')).toBe(2)
    expect(score('cake', 'cake')).toBe(4)
  })

  it('splits the words in play by answer, smallest answer first, with nothing lost or doubled', () => {
    const words = ['cake', 'cane', 'cape', 'lake', 'lane', 'make', 'take', 'tape']
    const mask = 0b10110111
    for (let g = 0; g < words.length; g++) {
      const js = jars(words, mask, g)
      expect(js.map(j => j.f)).toEqual([...js.map(j => j.f)].sort((a, b) => a - b))
      expect(js.reduce((m, j) => m | j.mask, 0)).toBe(mask)
      expect(js.reduce((n, j) => n + count(j.mask), 0)).toBe(count(mask))
      for (const j of js) for (const w of wordsIn(words, j.mask)) expect(same(words[g], w)).toBe(j.f)
    }
  })

  it('counts and lists sets', () => {
    expect(count(0)).toBe(0)
    expect(count(0b1011)).toBe(3)
    expect(full(5)).toBe(0b11111)
    expect(wordsIn(['a', 'b', 'c'], 0b101)).toEqual(['a', 'c'])
  })
})

describe('solver', () => {
  it('matches a plain game-tree search on the example table', () => {
    const words = ['cake', 'cane', 'cape', 'lake', 'lane', 'make', 'take', 'tape']
    expect(solver(words).cost(full(8))).toBe(tree(words, words))
    expect(solver(words).cost(full(8))).toBe(4)
  })

  it('matches a plain game-tree search on generated Easy tables and small Medium ones', () => {
    for (let i = 0; i < 25; i++) {
      const b = generate(DICTS[3], 'Easy', seeded(100 + i))
      expect(solver(b.words).cost(full(b.words.length))).toBe(tree(b.words, b.words))
      const m = generate(DICTS[4], 'Medium', seeded(200 + i)).words.slice(0, 5)
      expect(solver(m).cost(full(5))).toBe(tree(m, m))
    }
  })

  it('needs one guess for one word, and two for two', () => {
    expect(solver(['cat', 'cot']).cost(0b01)).toBe(1)
    expect(solver(['cat', 'cot']).cost(0b11)).toBe(2)
  })

  it('treats a guess that splits nothing as useless', () => {
    // CAT and BAT both share "at" with HAT, so guessing HAT (out of play) tells you nothing.
    expect(solver(['bat', 'cat', 'hat']).value(0b011, 2)).toBe(Infinity)
  })

  it('lists exactly the guesses that keep par', () => {
    const words = ['cake', 'cane', 'cape', 'lake', 'lane', 'make', 'take', 'tape'], s = solver(words)
    const best = s.best(full(8))
    expect(best.length).toBeGreaterThan(0)
    words.forEach((_, g) => expect(best.includes(g)).toBe(s.value(full(8), g) === s.cost(full(8))))
  })
})

describe('Pi', () => {
  it('never lies, and perfect play corners it in exactly par', () => {
    for (const level of LEVELS) for (let i = 0; i < 12; i++) {
      const b = generate(DICTS[RULES[level].len], level, seeded(300 + i))
      const s = solver(b.words)
      const { turns, held } = play(b, mask => s.best(mask)[0], i)
      expect(turns.length).toBe(b.par)
      expect(firstSlip(s, turns)).toBeNull()
      // Pi's last word fits every answer it gave.
      for (const t of turns) expect(same(b.words[t.g], b.words[held])).toBe(t.f)
      expect(turns.at(-1)!.g).toBe(held)
    }
  })

  it('never lies to a random player either, and is always caught', () => {
    for (const level of LEVELS) for (let i = 0; i < 12; i++) {
      const b = generate(DICTS[RULES[level].len], level, seeded(400 + i))
      const r = seeded(i)
      // Picks any word still in play, so the game always ends.
      const { turns, held, s } = play(b, mask => { const ins = b.words.map((_, g) => g).filter(g => mask & (1 << g)); return ins[Math.floor(r() * ins.length)] }, i)
      const last = turns.at(-1)!
      expect(last.f).toBe(b.words[0].length)
      expect(turns.length).toBeGreaterThanOrEqual(b.par)
      for (const t of turns) {
        expect(same(b.words[t.g], b.words[held])).toBe(t.f)
        // Pi keeps the jar worth the most guesses to you.
        const left = (j: { f: number; mask: number }) => (j.f === b.words[0].length ? 0 : s.cost(j.mask))
        const kept = jars(b.words, t.before, t.g).find(j => j.mask === t.kept)!
        expect(Math.max(...jars(b.words, t.before, t.g).map(left))).toBe(left(kept))
      }
    }
  })

  it('names your word only when it is the last one left', () => {
    const words = ['cake', 'cane', 'cape', 'lake', 'lane', 'make', 'take', 'tape'], s = solver(words)
    expect(answer(words, s, full(8), 0, seeded(1)).f).not.toBe(4)
    expect(answer(words, s, 0b1, 0, seeded(1))).toEqual({ f: 4, mask: 0b1 })
  })

  it('keeps its word when it still fits and swaps to one that fits when not', () => {
    expect(holdAfter(2, 0b0110, seeded(1))).toBe(2)
    for (let i = 0; i < 20; i++) expect([1, 2]).toContain(holdAfter(0, 0b0110, seeded(i)))
  })
})

describe('firstSlip', () => {
  it('finds the first guess that cost a guess, with the guesses that would have kept par', () => {
    // A Hard table where some opening guess costs Pi a guess.
    let b: Board | undefined, bad = -1
    for (let i = 0; bad < 0; i++) {
      b = generate(DICTS[5], 'Hard', seeded(500 + i))
      const s = solver(b.words)
      bad = b.words.findIndex((_, g) => s.value(full(10), g) > s.cost(full(10)))
    }
    const s = solver(b!.words)
    const { turns } = play(b!, (mask, t) => (t === 0 ? bad : s.best(mask)[0]))
    expect(turns.length).toBeGreaterThan(b!.par)
    expect(firstSlip(s, turns)).toEqual({ at: 0, better: s.best(full(10)) })
    // A later slip is found at its own turn.
    const late = play(b!, (mask, t) => { if (t !== 1) return s.best(mask)[0]; const w = b!.words.findIndex((_, g) => s.value(mask, g) > s.cost(mask)); return w < 0 ? s.best(mask)[0] : w })
    const slip = firstSlip(s, late.turns)
    if (slip) expect(slip.at).toBe(1)
  })
})

describe("Pi's paw", () => {
  it('measures a guess by the end screen\'s numbers: slack 0 exactly when the guess keeps par', () => {
    for (const level of LEVELS) for (let i = 0; i < 6; i++) {
      const b = generate(DICTS[RULES[level].len], level, seeded(700 + i))
      const s = solver(b.words), all = full(b.words.length)
      b.words.forEach((_, g) => {
        if (jars(b.words, all, g).length === 1) return
        const t = { g, before: all }
        expect(slack(s, t)).toBe(s.value(all, g) - s.cost(all))
        expect(slack(s, t)).toBeGreaterThanOrEqual(0)
        expect(slack(s, t) === 0).toBe(firstSlip(s, [{ ...t, f: 0, kept: 0 }]) === null)
      })
    }
  })

  it('tries every jar after the best split, glances at one after a one-guess slip, and goes straight otherwise', () => {
    expect(pawPath([0, 1, 2], 1, 0)).toEqual([0, 1, 2, 1])
    expect(pawPath([0, 1, 2], 2, 0)).toEqual([0, 1, 2])
    expect(pawPath([0, 1, 2], 1, 1)).toEqual([0, 1])
    expect(pawPath([0, 1, 2], 0, 1)).toEqual([1, 0])
    expect(pawPath([0, 1, 2], 2, 3)).toEqual([2])
    expect(pawPath([1], 1, 1)).toEqual([1])
  })

  it('always ends on the jar Pi keeps, and its length depends on the slack alone', () => {
    for (let n = 1; n <= 5; n++) {
      const fs = [...Array(n).keys()]
      for (const kept of fs) for (const sl of [0, 1, 2, 3]) {
        const p = pawPath(fs, kept, sl)
        expect(p.at(-1)).toBe(kept)
        p.forEach(f => expect(fs).toContain(f))
        if (sl === 0) expect(new Set(p).size).toBe(n)
        if (sl >= 2) expect(p).toEqual([kept])
      }
    }
  })
})

describe('generate', () => {
  it('keeps every level to its word length, table size, family and par range', () => {
    for (const level of LEVELS) {
      const { len, words: k, near, par: [lo, hi] } = RULES[level]
      const dict = DICTS[len]
      for (let i = 0; i < 20; i++) {
        const b = generate(dict, level, seeded(i))
        expect(b.level).toBe(level)
        expect(b.words).toHaveLength(k)
        expect(new Set(b.words).size).toBe(k)
        expect([...b.words].sort()).toEqual(b.words)
        for (const w of b.words) { expect(w).toHaveLength(len); expect(dict.isCommon(w)).toBe(true) }
        // One word (the seed) shares at least `near` letters in place with every other.
        expect(b.words.some(a => b.words.every(w => w === a || same(a, w) >= near))).toBe(true)
        expect(b.par).toBeGreaterThanOrEqual(lo)
        expect(b.par).toBeLessThanOrEqual(hi)
        expect(b.par).toBe(solver(b.words).cost(full(k)))
      }
    }
  })

  it('is fixed for a fixed seed', () => {
    expect(generate(DICTS[4], 'Medium', seeded(9))).toEqual(generate(DICTS[4], 'Medium', seeded(9)))
  })

  it('never deals the same table twice in a row', () => {
    const b = generate(DICTS[3], 'Easy', seeded(5))
    for (let i = 0; i < 10; i++) expect(generate(DICTS[3], 'Easy', seeded(5), b).words).not.toEqual(b.words)
  })

  it('refuses a dictionary of the wrong length', () => {
    expect(() => generate(DICTS[3], 'Medium')).toThrow()
  })

  it('skips seeds without a big enough family', () => {
    // Only the words of a real table are related; the made-up ones share nothing, so they are skipped.
    const b = generate(DICTS[3], 'Easy', seeded(3))
    const list = [...b.words, 'xyz', 'qjv', 'wkx']
    const got = generate(makeDict(3, list, list), 'Easy', seeded(4))
    for (const w of got.words) expect(b.words).toContain(w)
  })
})

describe('scoring and lines', () => {
  it('uses the shared par stars and XP with the level bonus', () => {
    expect(starsFor(4, 4, false)).toBe(3)
    expect(xpForBoard('Easy', 3)).toBe(50)
    expect(xpForBoard('Hard', 1)).toBe(70)
    expect(levelKey('Medium')).toBe('picheats:Medium')
  })

  it('has a line for every answer Pi can give short of naming the word', () => {
    for (const level of LEVELS) for (let f = 0; f < RULES[level].len; f++) expect(LINES[f].length).toBeGreaterThan(0)
    expect(lineFor(2, 4)).toBe(LINES[2][1])
    expect(CAUGHT_LINE.length).toBeGreaterThan(0)
  })
})
