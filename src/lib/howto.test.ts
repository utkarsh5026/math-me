import { describe, expect, it } from 'vitest'
import { advance, autoOpen, begin, LEAD_MS, LOOP_MS, loopMs, MAX_CAPTION_WORDS, replay, rich, stepProblems, stillShot, type HowToStep } from './howto'

type D = { n: number; on: boolean }
const step = (over: Partial<HowToStep<D, 'a' | 'b'>> = {}): HowToStep<D, 'a' | 'b'> => ({
  caption: 'Tap the button', sub: 'It counts up.', start: { n: 0, on: false },
  frames: [{ hand: 'a', ms: 600 }, { tap: true, set: { n: 1 }, ms: 500 }, { hand: null, set: { on: true }, ms: 900 }],
  still: { n: 1, hand: 'a' },
  ...over,
})

describe('playing a demo', () => {
  it('starts with no hand and no taps', () => {
    expect(begin({ n: 3, on: false })).toEqual({ demo: { n: 3, on: false }, hand: null, taps: 0 })
  })

  it('a frame changes only what it names', () => {
    const s = begin<D, 'a' | 'b'>({ n: 0, on: false })
    expect(advance(s, { hand: 'b', ms: 1 })).toEqual({ demo: { n: 0, on: false }, hand: 'b', taps: 0 })
    expect(advance({ ...s, hand: 'a' }, { tap: true, set: { n: 2 }, ms: 1 })).toEqual({ demo: { n: 2, on: false }, hand: 'a', taps: 1 })
    expect(advance({ ...s, hand: 'a' }, { hand: null, ms: 1 }).hand).toBeNull()
  })

  it('a frame never changes the shot it was given', () => {
    const s = begin<D, 'a'>({ n: 0, on: false })
    advance(s, { set: { n: 5 }, tap: true, ms: 1 })
    expect(s).toEqual({ demo: { n: 0, on: false }, hand: null, taps: 0 })
  })

  it('replay lists the start and every frame in order', () => {
    const r = replay(step())
    expect(r).toHaveLength(4)
    expect(r.map(x => x.demo.n)).toEqual([0, 0, 1, 1])
    expect(r.map(x => x.hand)).toEqual([null, 'a', 'a', null])
    expect(r[3]).toEqual({ demo: { n: 1, on: true }, hand: null, taps: 1 })
  })

  it('the still frame lays its fields over the start', () => {
    expect(stillShot(step())).toEqual({ demo: { n: 1, on: false }, hand: 'a', taps: 0 })
    expect(stillShot(step({ still: { on: true } }))).toEqual({ demo: { n: 0, on: true }, hand: null, taps: 0 })
  })

  it('a loop lasts the lead-in, every frame and the pause', () => {
    expect(loopMs(step())).toBe(LEAD_MS + 600 + 500 + 900 + LOOP_MS)
  })
})

describe('house rules for a step', () => {
  it('a good step has no problems', () => {
    expect(stepProblems(step())).toEqual([])
  })

  it('catches a long, missing or blank caption', () => {
    const long = Array.from({ length: MAX_CAPTION_WORDS + 1 }, () => 'word').join(' ')
    expect(stepProblems(step({ caption: long }))).toEqual([`caption has ${MAX_CAPTION_WORDS + 1} words (max ${MAX_CAPTION_WORDS})`])
    expect(stepProblems(step({ caption: Array(MAX_CAPTION_WORDS).fill('w').join(' ') }))).toEqual([])
    expect(stepProblems(step({ caption: '   ' }))).toEqual(['no caption'])
  })

  it('catches a missing sub line, a demo with no tap and a frame with no time', () => {
    expect(stepProblems(step({ sub: ' ' }))).toEqual(['no sub line'])
    expect(stepProblems(step({ frames: [{ hand: 'a', ms: 500 }] }))).toEqual(['the demo never taps'])
    expect(stepProblems(step({ frames: [{ tap: true, ms: 0 }] }))).toEqual(['a frame has no duration'])
  })
})

describe('opening by itself', () => {
  it('only on a first visit to a puzzle not played yet', () => {
    expect(autoOpen(false, false)).toBe(true)
    expect(autoOpen(true, false)).toBe(false)
    expect(autoOpen(false, true)).toBe(false)
    expect(autoOpen(true, true)).toBe(false)
  })
})

describe('rich sub lines', () => {
  it('splits out bold and italic runs', () => {
    expect(rich("Spot _why_, then press **Can't be done**.")).toEqual([
      { text: 'Spot ' }, { text: 'why', italic: true }, { text: ', then press ' }, { text: "Can't be done", bold: true }, { text: '.' },
    ])
  })

  it('plain text stays one run, and empty text has none', () => {
    expect(rich('Just words.')).toEqual([{ text: 'Just words.' }])
    expect(rich('')).toEqual([])
  })

  it('markers at the edges, and unclosed markers kept as text', () => {
    expect(rich('**Par**')).toEqual([{ text: 'Par', bold: true }])
    expect(rich('a ** b _ c')).toEqual([{ text: 'a ** b _ c' }])
  })
})

describe('remembering the sheet was seen', () => {
  it('markHowTo records a puzzle once', async () => {
    const { getData, markHowTo, resetAll } = await import('./storage')
    resetAll()
    expect(getData().howto).toEqual([])
    markHowTo('pour'); markHowTo('pour')
    expect(getData().howto).toEqual(['pour'])
    resetAll()
  })

  it('a backup from before How to play existed loads with nothing seen', async () => {
    const { exportData, getData, importData, resetAll } = await import('./storage')
    resetAll()
    const old = JSON.parse(exportData())
    delete old.howto
    importData(JSON.stringify(old))
    expect(getData().howto).toEqual([])
    resetAll()
  })
})
