import { describe, expect, it } from 'vitest'
import { ALL_PUZZLES, TRAINING } from '../components/games'
import { CATALOG, EXTRA, searchGames, slips, words, type Entry } from './search'

const titles = (q: string) => searchGames(q).hits.map(h => h.game.title)

describe('the catalog', () => {
  it('has every game on Home once, so a new game is searchable as soon as it is listed', () => {
    const routes = CATALOG.map(e => e.to)
    expect(new Set(routes).size).toBe(routes.length)
    for (const g of [...ALL_PUZZLES, ...TRAINING]) expect(routes).toContain(g.to)
    expect(routes).toContain('/daily')
  })

  it('only has extra words for games that exist', () => {
    const routes = new Set(CATALOG.map(e => e.to))
    for (const to of Object.keys(EXTRA)) expect(routes, to).toContain(to)
  })

  it('puts a game with no group or extra words under a heading, and still finds it', () => {
    const cut = CATALOG.find(e => e.to === '/cut')!
    expect(['Just added', 'Beat Pi']).toContain(cut.group)
    expect(CATALOG.find(e => e.to === '/sprint')!.group).toBe('Training')
  })
})

describe('finding a game', () => {
  it('puts every game first for its own name, typed with or without spaces', () => {
    for (const e of CATALOG) {
      expect(titles(e.title)[0], e.title).toBe(e.title)
      expect(titles(e.title.toUpperCase().replace(/ /g, ''))[0], e.title).toBe(e.title)
    }
  })

  it('finds every named way to play, and says which it is', () => {
    for (const e of CATALOG) for (const way of EXTRA[e.to]?.ways ?? []) {
      const top = searchGames(way).hits[0]
      expect(top.game.title, way).toBe(e.title)
      expect(top.why, way).toBe(`Has ${way}`)
    }
  })

  it('finds games by what they are about', () => {
    expect(titles('cars')).toEqual(['Traffic'])
    expect(titles('the game with cars')).toEqual(['Traffic'])
    expect(titles('minesweeper')).toEqual(['Mines'])
    expect(titles('money').sort()).toEqual(['Balance', 'Dollar Game', 'Shopkeeper'])
    expect(titles('two player').sort()).toEqual(['Cut', 'Hex', 'Nim'])
    expect(searchGames('cars').hits[0].why).toBe('cars')
  })

  it('finds a group by its theme, the game with that name first', () => {
    const memory = titles('memory')
    expect(memory[0]).toBe('Memory')
    for (const t of ['Pattern', 'Curtain', 'Chime', 'Keys', 'Compass']) expect(memory).toContain(t)
    expect(titles('words')).toContain('Hive')
  })

  it('works while the word is half typed, from the first letter', () => {
    expect(titles('t')).toContain('Traffic')
    expect(titles('traf')[0]).toBe('Traffic')
    expect(titles('rush h')[0]).toBe('Traffic')
    expect(titles('sumtr')[0]).toBe('Sum Trail')
    // One letter only starts a name, or nearly every game would match.
    expect(titles('t').every(t => words(t).some(w => w.startsWith('t')))).toBe(true)
  })

  it('takes plurals, endings, accents and punctuation as they come', () => {
    expect(titles('bombs')).toContain('Mines')
    expect(titles('cherries')).toEqual([])
    expect(titles('gloss')).not.toContain('Glow')
    expect(titles('café')[0]).toBe('Pour')
    expect(titles('cafe')[0]).toBe('Pour')
    expect(titles('fill in')[0]).toBe('Fill-in')
    expect(titles('stacking')).toContain('Pancakes')
  })
})

describe('typos', () => {
  it('forgives a slip in a name', () => {
    for (const q of ['trafic', 'tarffic', 'traffci']) expect(titles(q)[0], q).toBe('Traffic')
    expect(titles('minsweeper')[0]).toBe('Mines')
    expect(titles('maek 24')[0]).toBe('Make 24')
    expect(searchGames('trafic').near).toBe(true)
    expect(searchGames('traffic').near).toBe(false)
  })

  it('brings the right game into the top three for any one slip in a name of five letters or more', () => {
    for (const e of CATALOG) {
      const t = e.title.toLowerCase()
      if (!/^[a-z]{5,}$/.test(t)) continue
      for (let i = 1; i < t.length; i++) {
        for (const q of [t.slice(0, i) + t.slice(i + 1), t.slice(0, i - 1) + t[i] + t[i - 1] + t.slice(i + 1)]) {
          // Some slips are words of their own ("trace" without its c, "tricks" without its r).
          if (!searchGames(q).near) continue
          expect(titles(q).slice(0, 3), q).toContain(e.title)
        }
      }
    }
  })

  it('never guesses when a game has the word as typed', () => {
    expect(titles('cut')[0]).toBe('Cut')
    expect(searchGames('cut').near).toBe(false)
  })

  it('counts slips: a letter wrong, missing, extra or swapped is one', () => {
    expect(slips('hive', 'hive')).toBe(0)
    expect(slips('hive', 'five')).toBe(1)
    expect(slips('hve', 'hive')).toBe(1)
    expect(slips('hivee', 'hive')).toBe(1)
    expect(slips('hvie', 'hive')).toBe(1)
    expect(slips('', 'hive')).toBe(4)
  })
})

describe('when it does not fit', () => {
  it('finds nothing for an empty search, only marks, or something the app has no game for', () => {
    for (const q of ['', '   ', '???', 'chess', 'zzzz', 'hard']) expect(searchGames(q), q).toEqual({ hits: [], near: false })
  })

  it('falls back to the games that fit some of the words, and says so', () => {
    const r = searchGames('cars volcano')
    expect(r.hits[0].game.title).toBe('Traffic')
    expect(r.near).toBe(true)
  })

  it('still searches when every word is a filler word', () => {
    expect(titles('games')).toEqual(['Dollar Game'])
  })

  it('has no answer from an empty shelf', () => {
    expect(searchGames('traffic', [] as Entry[]).hits).toEqual([])
  })
})
