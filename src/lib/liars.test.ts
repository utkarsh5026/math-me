import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import {
  begin, cardText, clueText, colCells, compile, generate, holds, judge, learn, LEVELS, levelKey, nbrs, proven, refs, rowCells, RULES,
  starsFor, truthText, unmarked, waves, xpForBoard, type Board, type Clue, lineFor, HONEST_LINES, LIAR_LINES, PROVE_LINE, WRONG_LINE,
} from './liars'

// Independent model: clues checked person by person with plain arrays, and the proof found by
// trying every honest/liar assignment from scratch (no candidate list, no bit tricks).
type Shape = { rows: number; cols: number }
function around(b: Shape, i: number): number[] {
  const r = Math.floor(i / b.cols), c = i % b.cols, out: number[] = []
  for (let j = 0; j < b.rows * b.cols; j++) {
    const rr = Math.floor(j / b.cols), cc = j % b.cols
    if (j !== i && Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1) out.push(j)
  }
  return out
}
function truth(b: Shape, cl: Clue, liar: readonly boolean[]): boolean {
  const count = (cells: number[]) => cells.filter(i => liar[i]).length
  switch (cl.k) {
    case 'is': return liar[cl.t] === cl.liar
    case 'same': return (liar[cl.a] === liar[cl.b]) === cl.same
    case 'nb': return count(around(b, cl.t)) === cl.n
    case 'odd': return count(around(b, cl.t)) % 2 === 1
    case 'row': return count(Array.from({ length: b.cols }, (_, c) => cl.r * b.cols + c)) === cl.n
    case 'col': return count(Array.from({ length: b.rows }, (_, r) => r * b.cols + cl.c)) === cl.n
  }
}
const asArray = (m: number, N: number) => Array.from({ length: N }, (_, i) => !!((m >> i) & 1))
/** Every assignment that agrees with the marks and with each marked person's clue. */
function fits(b: Board, marks: ReadonlyMap<number, boolean>): boolean[][] {
  const N = b.rows * b.cols, out: boolean[][] = []
  for (let m = 0; m < 1 << N; m++) {
    const a = asArray(m, N)
    if ([...marks].every(([i, l]) => a[i] === l && truth(b, b.clues[i], a) === !l)) out.push(a)
  }
  return out
}
function bruteProven(b: Board, marks: ReadonlyMap<number, boolean>): (boolean | null)[] {
  const all = fits(b, marks)
  return Array.from({ length: b.rows * b.cols }, (_, i) => (all.every(a => a[i]) ? true : all.every(a => !a[i]) ? false : null))
}

const g33 = { rows: 3, cols: 3 }, g45 = { rows: 4, cols: 5 }

describe('liars: the card held up at the end', () => {
  it('says each clue in a few letters, and "me" for its speaker', () => {
    const cards: [Clue, number, string][] = [
      [{ k: 'is', t: 1, liar: true }, 0, 'Ben: liar'], [{ k: 'is', t: 7, liar: false }, 0, 'Hana: honest'],
      [{ k: 'same', a: 0, b: 2, same: true }, 0, 'me = Cleo'], [{ k: 'same', a: 3, b: 2, same: false }, 0, 'Dev ≠ Cleo'],
      [{ k: 'nb', t: 4, n: 2 }, 4, 'by me: 2'], [{ k: 'nb', t: 4, n: 0 }, 1, 'by Eli: 0'], [{ k: 'odd', t: 6 }, 1, 'by Gus: odd'],
      [{ k: 'row', r: 1, n: 3 }, 1, 'row 2: 3'], [{ k: 'col', c: 4, n: 1 }, 1, 'col E: 1'],
    ]
    for (const [cl, s, text] of cards) { expect(cardText(cl, s)).toBe(text); expect(text.length).toBeLessThanOrEqual(13) }
  })
})

describe('liars: the grid', () => {
  it('counts 8-way neighbours: 3 in a corner, 5 on an edge, 8 inside', () => {
    expect(nbrs(g33, 0)).toEqual([1, 3, 4])
    expect(nbrs(g33, 1)).toHaveLength(5)
    expect(nbrs(g33, 4)).toHaveLength(8)
    for (let i = 0; i < 20; i++) expect(nbrs(g45, i)).toEqual(around(g45, i))
  })

  it('lists rows, columns and the people a clue is about', () => {
    expect(rowCells(g45, 1)).toEqual([5, 6, 7, 8, 9])
    expect(colCells(g45, 2)).toEqual([2, 7, 12, 17])
    expect(refs(g33, { k: 'is', t: 5, liar: true })).toEqual([5])
    expect(refs(g33, { k: 'same', a: 1, b: 7, same: false })).toEqual([1, 7])
    expect(refs(g33, { k: 'nb', t: 0, n: 1 })).toEqual([1, 3, 4])
    expect(refs(g33, { k: 'odd', t: 0 })).toEqual([1, 3, 4])
    expect(refs(g33, { k: 'row', r: 2, n: 0 })).toEqual([6, 7, 8])
    expect(refs(g33, { k: 'col', c: 0, n: 0 })).toEqual([0, 3, 6])
  })
})

describe('liars: clues', () => {
  const kinds: Clue[] = [
    { k: 'is', t: 7, liar: true }, { k: 'is', t: 0, liar: false }, { k: 'same', a: 3, b: 12, same: true }, { k: 'same', a: 19, b: 0, same: false },
    { k: 'nb', t: 0, n: 2 }, { k: 'nb', t: 7, n: 0 }, { k: 'odd', t: 6 }, { k: 'odd', t: 19 },
    { k: 'row', r: 3, n: 2 }, { k: 'col', c: 4, n: 0 }, { k: 'col', c: 1, n: 4 },
  ]

  it('matches a person-by-person check on random assignments', () => {
    const rng = seeded(7)
    for (let t = 0; t < 400; t++) {
      const m = Math.floor(rng() * (1 << 20)), a = asArray(m, 20)
      for (const cl of kinds) {
        expect(compile(g45, cl)(m)).toBe(truth(g45, cl, a))
        expect(holds(g45, cl, a)).toBe(truth(g45, cl, a))
      }
    }
  })

  it("reads each clue in the speaker's own words", () => {
    expect(clueText(g33, { k: 'is', t: 1, liar: true }, 0)).toBe('Ben is a liar.')
    expect(clueText(g33, { k: 'is', t: 0, liar: false }, 0)).toBe('I am honest.')
    expect(clueText(g33, { k: 'same', a: 0, b: 2, same: true }, 0)).toBe('Cleo and I are the same kind.')
    expect(clueText(g33, { k: 'same', a: 2, b: 0, same: false }, 0)).toBe('Cleo and I are different kinds.')
    expect(clueText(g33, { k: 'same', a: 1, b: 2, same: true }, 0)).toBe('Ben and Cleo are the same kind.')
    expect(clueText(g33, { k: 'nb', t: 0, n: 0 }, 0)).toBe('None of my neighbours is a liar.')
    expect(clueText(g33, { k: 'nb', t: 0, n: 3 }, 4)).toBe("All of Ada's neighbours are liars.")
    expect(clueText(g33, { k: 'nb', t: 4, n: 1 }, 4)).toBe('Exactly one of my neighbours is a liar.')
    expect(clueText(g33, { k: 'nb', t: 4, n: 2 }, 0)).toBe("Exactly two of Eli's neighbours are liars.")
    expect(clueText(g33, { k: 'odd', t: 4 }, 4)).toBe('My neighbours hold an odd number of liars.')
    expect(clueText(g33, { k: 'odd', t: 4 }, 0)).toBe("Eli's neighbours hold an odd number of liars.")
    expect(clueText(g33, { k: 'row', r: 1, n: 0 }, 0)).toBe('Row 2 has no liars.')
    expect(clueText(g33, { k: 'row', r: 0, n: 3 }, 0)).toBe('Everyone in row 1 is a liar.')
    expect(clueText(g45, { k: 'col', c: 4, n: 1 }, 0)).toBe('Column E has exactly one liar.')
    expect(clueText(g45, { k: 'col', c: 0, n: 2 }, 0)).toBe('Column A has exactly two liars.')
  })

  it("says what a liar's clue really means", () => {
    expect(truthText(g33, { k: 'is', t: 1, liar: true })).toBe('Ben is honest.')
    expect(truthText(g33, { k: 'is', t: 1, liar: false })).toBe('Ben is a liar.')
    expect(truthText(g33, { k: 'same', a: 1, b: 2, same: true })).toBe('Ben and Cleo are different kinds.')
    expect(truthText(g33, { k: 'same', a: 1, b: 2, same: false })).toBe('Ben and Cleo are the same kind.')
    expect(truthText(g33, { k: 'odd', t: 4 })).toBe("Eli's neighbours hold an even number of liars.")
    expect(truthText(g33, { k: 'nb', t: 0, n: 0 })).toBe("Ada's neighbours include at least one liar.")
    expect(truthText(g33, { k: 'nb', t: 0, n: 3 })).toBe("Ada's neighbours include at least one honest person.")
    expect(truthText(g33, { k: 'nb', t: 4, n: 1 })).toBe("Not exactly one of Eli's neighbours is a liar.")
    expect(truthText(g33, { k: 'nb', t: 4, n: 2 })).toBe("Not exactly two of Eli's neighbours are liars.")
    expect(truthText(g33, { k: 'row', r: 1, n: 0 })).toBe('Row 2 has at least one liar.')
    expect(truthText(g33, { k: 'col', c: 2, n: 3 })).toBe('Column C has at least one honest person.')
    expect(truthText(g33, { k: 'row', r: 0, n: 1 })).toBe("Row 1 doesn't have exactly one liar.")
    expect(truthText(g33, { k: 'col', c: 0, n: 2 })).toBe("Column A doesn't have exactly two liars.")
  })
})

describe('liars: the exact checker', () => {
  it('agrees with a from-scratch search at every step of a solve, in a random order', () => {
    const rng = seeded(11)
    for (let t = 0; t < 12; t++) {
      const b = generate(t < 10 ? 'Learn' : 'Easy', rng)
      const marks = new Map([[b.start, false]])
      let know = begin(b)
      while (unmarked(know)) {
        const want = bruteProven(b, marks), got = proven(know)
        expect([...got].map(v => (v === -1 ? null : v === 1))).toEqual(want)
        const ready = want.flatMap((v, i) => (v !== null && !marks.has(i) ? [i] : []))
        expect(ready.length).toBeGreaterThan(0)
        const i = ready[Math.floor(rng() * ready.length)]
        expect(want[i]).toBe(b.liars[i])
        expect(judge(know, i, b.liars[i])).toBe('right')
        expect(judge(know, i, !b.liars[i])).toBe('wrong')
        marks.set(i, b.liars[i])
        know = learn(b, know, i, b.liars[i])
      }
      expect(know.cands).toHaveLength(1)
    }
  })

  it('refuses a mark the clues do not prove yet, and leaves its input alone', () => {
    const b = generate('Learn', seeded(3)), know = begin(b), p = proven(know)
    const open = p.findIndex(v => v === -1)
    expect(open).toBeGreaterThanOrEqual(0)
    expect(judge(know, open, true)).toBe('unproven')
    expect(judge(know, open, false)).toBe('unproven')
    const i = p.findIndex((v, j) => v !== -1 && j !== b.start)
    const before = know.cands.length
    learn(b, know, i, p[i] === 1)
    expect(know.cands).toHaveLength(before)
    expect(know.marks[i]).toBe(-1)
  })

  it('proves nobody when the clues showing cannot hold', () => {
    expect([...proven({ marks: new Int8Array([0, -1]), cands: new Int32Array(0) })]).toEqual([-1, -1])
  })

  it('finds no way through a board whose clues prove nothing', () => {
    const clue: Clue = { k: 'same', a: 1, b: 2, same: true }
    const b: Board = { level: 'Learn', rows: 3, cols: 3, liars: Array(9).fill(false), clues: Array(9).fill(clue), start: 0 }
    expect(waves(b)).toBeNull()
  })
})

describe('liars: boards', () => {
  for (const level of LEVELS) {
    it(`${level} boards can be solved one proven step at a time, with one answer`, () => {
      const r = RULES[level], rng = seeded(level.length * 31), N = r.rows * r.cols
      for (let t = 0; t < (level === 'Hard' ? 3 : 10); t++) {
        const b = generate(level, rng)
        expect([b.level, b.rows, b.cols, b.liars.length, b.clues.length]).toEqual([level, r.rows, r.cols, N, N])
        expect(b.liars[b.start]).toBe(false)
        const nLiars = b.liars.filter(Boolean).length
        expect(nLiars).toBeGreaterThanOrEqual(Math.ceil(N / 4))
        expect(nLiars).toBeLessThanOrEqual(Math.floor(N * 0.6))
        b.clues.forEach((cl, i) => {
          expect(r.kinds).toContain(cl.k)
          expect(holds(b, cl, b.liars)).toBe(!b.liars[i])
        })
        const w = waves(b)!
        expect(w.flat().sort((x, y) => x - y)).toEqual(Array.from({ length: N }, (_, i) => i).filter(i => i !== b.start))
        if (level !== 'Hard') expect(fits(b, new Map(b.liars.map((l, i) => [i, l] as const)))).toEqual([b.liars])
      }
    })
  }

  it('makes chains, not one big reveal, and uses odd-count clues on Hard', () => {
    const rng = seeded(4)
    const easy = Array.from({ length: 6 }, () => waves(generate('Easy', rng))!.length)
    expect(Math.min(...easy)).toBeGreaterThanOrEqual(4)
    const hard = generate('Hard', seeded(9))
    expect(waves(hard)!.length).toBeGreaterThanOrEqual(6)
    expect(Array.from({ length: 4 }, (_, s) => generate('Hard', seeded(s))).some(b => b.clues.some(c => c.k === 'odd'))).toBe(true)
  })

  it('gives the same board for the same seed', () => {
    expect(generate('Easy', seeded(5))).toEqual(generate('Easy', seeded(5)))
  })
})

describe('liars: scoring', () => {
  it('gives 3 stars with no mistakes, one fewer per mistake, and never below 1', () => {
    expect([0, 1, 2, 5].map(starsFor)).toEqual([3, 2, 1, 1])
  })

  it('gives more XP on harder levels and for 3 stars, and tags levels', () => {
    expect([xpForBoard('Learn', 2), xpForBoard('Easy', 2), xpForBoard('Hard', 2), xpForBoard('Hard', 3)]).toEqual([30, 60, 100, 120])
    expect(levelKey('Hard')).toBe('liars:Hard')
  })
})

describe('liars: lines', () => {
  it('gives honest people and liars their own lines, in turn', () => {
    expect(lineFor(false, 0)).toBe(HONEST_LINES[0])
    expect(lineFor(true, 1)).toBe(LIAR_LINES[1])
    expect(lineFor(true, LIAR_LINES.length)).toBe(LIAR_LINES[0])
    expect(new Set([...HONEST_LINES, ...LIAR_LINES, PROVE_LINE, WRONG_LINE]).size).toBe(HONEST_LINES.length + LIAR_LINES.length + 2)
    for (const l of [...HONEST_LINES, ...LIAR_LINES]) expect(l.split(' ').length).toBeLessThanOrEqual(3)
  })
})
