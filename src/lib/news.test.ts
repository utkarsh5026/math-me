import { beforeEach, describe, expect, it } from 'vitest'
import { NEWS, NEWS_DAYS, NEWS_MAX, newsOnOpen, recentNews, unseenNews, type NewsItem } from './news'
import { getData, importData, markNewsSeen, resetAll } from './storage'
import { ALL_PUZZLES, TRAINING } from '../components/games'
import { dayNumberFromKey } from './dates'

const item = (id: string, date: string, over: Partial<NewsItem> = {}): NewsItem =>
  ({ id, date, kind: 'update', to: '/pour', title: id, text: `${id}.`, ...over })

const keyOf = (dn: number) => new Date(dn * 86400000).toISOString().slice(0, 10)
const daysBefore = (today: string, n: number) => keyOf(dayNumberFromKey(today) - n)

describe('the NEWS list', () => {
  it('has unique ids', () => {
    expect(new Set(NEWS.map(n => n.id)).size).toBe(NEWS.length)
  })

  it('is newest first, with real dates', () => {
    for (const n of NEWS) {
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(keyOf(dayNumberFromKey(n.date))).toBe(n.date)
    }
    for (let i = 1; i < NEWS.length; i++) expect(NEWS[i - 1].date >= NEWS[i].date).toBe(true)
  })

  it('every card opens a game that exists, so its button never lands on a blank page', () => {
    // Home lists Daily Mix by itself, after the training games.
    const routes = new Set([...[...ALL_PUZZLES, ...TRAINING].map(g => g.to), '/daily'])
    for (const n of NEWS) expect(routes, n.id).toContain(n.to)
  })

  it('keeps the copy short enough to read at a glance', () => {
    for (const n of NEWS) {
      expect(n.title.length, n.id).toBeLessThanOrEqual(32)
      expect(n.text.length, n.id).toBeLessThanOrEqual(160)
      expect(n.text, n.id).toMatch(/[.?!]$/)
    }
  })
})

describe('recent and unseen news', () => {
  const today = '2026-06-30'
  const list = [
    item('fresh', today),
    item('week', daysBefore(today, 7)),
    item('edge', daysBefore(today, NEWS_DAYS - 1)),
    item('old', daysBefore(today, NEWS_DAYS)),
    item('future', '2026-07-05'),
  ]

  it('shows news from the last NEWS_DAYS days, newest first, never from the future', () => {
    expect(recentNews(today, list).map(n => n.id)).toEqual(['fresh', 'week', 'edge'])
  })

  it('sorts by date even if the list is out of order', () => {
    expect(recentNews(today, [...list].reverse()).map(n => n.id)).toEqual(['fresh', 'week', 'edge'])
  })

  it('shows at most NEWS_MAX cards, keeping the newest', () => {
    const many = Array.from({ length: NEWS_MAX + 3 }, (_, i) => item(`n${i}`, daysBefore(today, i)))
    const got = recentNews(today, many)
    expect(got).toHaveLength(NEWS_MAX)
    expect(got[0].id).toBe('n0')
  })

  it('drops what the player has seen, and lets an older unseen card take its place', () => {
    const many = Array.from({ length: NEWS_MAX + 1 }, (_, i) => item(`n${i}`, daysBefore(today, i)))
    const got = unseenNews(['n0', 'n2'], today, many)
    expect(got.map(n => n.id)).toEqual(['n1', ...many.slice(3).map(n => n.id)])
  })

  it('opens by itself only for a player who has played and has something unseen', () => {
    expect(newsOnOpen(false, [], today, list)).toBe(false)
    expect(newsOnOpen(true, [], today, list)).toBe(true)
    expect(newsOnOpen(true, ['fresh', 'week', 'edge'], today, list)).toBe(false)
    expect(newsOnOpen(true, [], '2027-06-30', list)).toBe(false)
  })

  it('works on the real list with its default arguments', () => {
    const today = NEWS[0].date
    expect(recentNews(today)[0]).toBe(NEWS[0])
    expect(unseenNews(NEWS.map(n => n.id), today)).toEqual([])
    expect(newsOnOpen(true, [], today)).toBe(true)
  })
})

describe('remembering seen news', () => {
  beforeEach(() => resetAll())

  it('starts empty, adds each id once', () => {
    expect(getData().news).toEqual([])
    markNewsSeen(['a', 'b'])
    markNewsSeen(['b', 'c'])
    expect(getData().news).toEqual(['a', 'b', 'c'])
  })

  it('does not save when nothing is new', () => {
    markNewsSeen(['a'])
    const before = getData()
    markNewsSeen(['a'])
    markNewsSeen([])
    expect(getData()).toBe(before)
  })

  it('a backup from before What\'s new loads with nothing seen', () => {
    importData(JSON.stringify({ version: 1, sessions: [] }))
    expect(getData().news).toEqual([])
  })
})
