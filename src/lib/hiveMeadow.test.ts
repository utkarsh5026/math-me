import { describe, expect, it } from 'vitest'
import { beeMode, byDepth, headOf, MEADOW_H, MEADOW_W, PLACES, places, plant, pollenFor, ROWS, stemFor, toneFor, type Said } from './hiveMeadow'

const SEED = 'cdeilnt:e'

describe('places', () => {
  it('has one place for each spot in every row, all inside the meadow', () => {
    const ps = places(SEED)
    expect(ps).toHaveLength(PLACES)
    expect(PLACES).toBe(56)
    ROWS.forEach((r, row) => {
      const mine = ps.filter(p => p.row === row)
      expect(mine).toHaveLength(r.n)
      for (const p of mine) {
        expect(p.s).toBe(r.s)
        expect(Math.abs(p.y - r.y)).toBeLessThanOrEqual(2)
      }
    })
    for (const p of ps) {
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(MEADOW_W)
      expect(p.y).toBeLessThan(MEADOW_H)
    }
  })

  it('keeps flowers in a row apart, so a full meadow is a picture and not a crowd', () => {
    const ps = places(SEED)
    ROWS.forEach((r, row) => {
      const xs = ps.filter(p => p.row === row).map(p => p.x).sort((a, b) => a - b)
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual((MEADOW_W / r.n) * 0.5 - 1e-9)
    })
  })

  it('is the same for the same board and different for another', () => {
    expect(places(SEED)).toEqual(places(SEED))
    expect(places(SEED)).not.toEqual(places('abcdefg:a'))
  })

  it('spreads the first ten flowers over the rows instead of filling one row first', () => {
    for (const seed of ['abcdefg:a', SEED, 'hmoprtu:o', 'bglnoru:n']) {
      const rows = new Set(places(seed).slice(0, 10).map(p => p.row))
      expect(rows.size).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('what grows', () => {
  it('stems grow 4 a letter from 14, cap at 8 letters, with sunflowers tallest and daisies lowest', () => {
    expect(stemFor('line', false)).toBe(14)
    expect(stemFor('lined', false)).toBe(18)
    expect(stemFor('client', false)).toBe(22)
    expect(stemFor('lentil', false)).toBe(22)
    expect(stemFor('tinnier', false)).toBe(26)
    expect(stemFor('linelined', false)).toBe(30)
    expect(stemFor('intelcd', false)).toBe(34)
    expect(stemFor('client', true)).toBe(9)
    for (const w of ['line', 'lined', 'client', 'tinnier', 'linelined']) {
      expect(stemFor(w, false)).toBeLessThan(stemFor('intelcd', false))
      expect(stemFor(w, true)).toBeLessThan(stemFor(w, false))
    }
  })

  it('colours a flower like its word chip', () => {
    expect(toneFor('line', false)).toBe('lime')
    expect(toneFor('lined', false)).toBe('mint')
    expect(toneFor('lentil', false)).toBe('sky')
    expect(toneFor('tinnier', false)).toBe('pink')
    expect(toneFor('intelcd', false)).toBe('sun')
    expect(toneFor('intelcd', true)).toBe('white')
  })
})

describe('plant', () => {
  const words = ['line', 'lined', 'tinnier', 'intelcd', 'nile']

  it('puts the nth word in the nth place and never moves a flower once it is up', () => {
    const spots = places(SEED)
    const one = plant(SEED, words.slice(0, 2), [])
    const all = plant(SEED, words, new Set(['nile']))
    expect(all.slice(0, 2)).toEqual(one)
    all.forEach((p, i) => {
      expect(p.word).toBe(words[i])
      expect([p.x, p.y, p.row, p.s]).toEqual([spots[i].x, spots[i].y, spots[i].row, spots[i].s])
    })
  })

  it('makes sunflowers, daisies and flowers, from an array or a set of bonus words', () => {
    const a = plant(SEED, words, ['nile']), b = plant(SEED, words, new Set(['nile']))
    expect(a).toEqual(b)
    expect(a.map(p => p.kind)).toEqual(['bloom', 'bloom', 'bloom', 'sun', 'daisy'])
    expect(a.map(p => p.tone)).toEqual(['lime', 'mint', 'pink', 'sun', 'white'])
    for (const p of a) {
      expect([5, 6]).toContain(p.petals)
      expect(Math.abs(p.lean)).toBeLessThanOrEqual(3)
    }
  })

  it('a word always looks the same, on any board', () => {
    const x = plant(SEED, ['line'], [])[0], y = plant('abcdefg:a', ['line'], [])[0]
    expect([x.petals, x.lean, x.h, x.tone]).toEqual([y.petals, y.lean, y.h, y.tone])
  })

  it('goes round again past the last place, half a step to the side and still in the meadow', () => {
    const many = Array.from({ length: PLACES + 5 }, (_, i) => `w${i}xx`)
    const ps = plant(SEED, many, [])
    for (let i = 0; i < 5; i++) {
      const first = ps[i], again = ps[PLACES + i]
      expect(again.row).toBe(first.row)
      expect(again.x).not.toBeCloseTo(first.x, 5)
      expect(again.x).toBeGreaterThanOrEqual(0)
      expect(again.x).toBeLessThan(MEADOW_W)
    }
  })

  it('draws back rows first and finds the top of each head', () => {
    const ps = plant(SEED, Array.from({ length: 30 }, (_, i) => `w${i}ab`), [])
    const d = byDepth(ps)
    for (let i = 1; i < d.length; i++) expect(d[i].y > d[i - 1].y || (d[i].y === d[i - 1].y && d[i].x >= d[i - 1].x)).toBe(true)
    for (const p of ps) {
      const h = headOf(p)
      expect(h.y).toBeCloseTo(p.y - p.h * p.s)
      expect(h.y).toBeGreaterThan(0)
      expect(Math.abs(h.x - p.x)).toBeLessThanOrEqual(3)
    }
  })

  it('40 words in a full Hard meadow each get a place of their own', () => {
    const ps = plant(SEED, Array.from({ length: 40 }, (_, i) => `word${i}`), [])
    expect(new Set(ps.map(p => `${p.row}:${p.x}`)).size).toBe(40)
  })
})

describe('the bee', () => {
  it('carries one grain of pollen a letter, up to six', () => {
    expect([0, 1, 4, 6, 7, 15, -1].map(pollenFor)).toEqual([0, 1, 4, 6, 6, 6, 0])
  })

  it('does what the last Enter said, and typing always wins', () => {
    const said: [Said | null | undefined, string][] = [
      ['good', 'plant'], ['bonus', 'plant'], ['seven', 'dance'], ['dup', 'point'], ['bad', 'drop'], ['centre', 'look'], [null, 'rest'], [undefined, 'rest'],
    ]
    for (const [s, m] of said) {
      expect(beeMode('', s)).toBe(m)
      expect(beeMode('li', s)).toBe('letter')
    }
  })
})
