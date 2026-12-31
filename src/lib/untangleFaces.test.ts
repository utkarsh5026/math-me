import { describe, expect, it } from 'vitest'
import { B } from './untangleFree'
import { CHARACTERS, draw, feeling, MOODS, PARTS, toward, type Around, type Mood } from './untangleFaces'

const calm: Around = { held: false, reach: 0.3, speed: 0, sincePoke: 99, pokes: 0, sinceHit: 99, hit: 0, near: 0, watching: false, joined: false, outside: false, yawning: false, asleep: false, sings: false, music: false, loud: 0 }
const feels = (a: Partial<Around>, who: Mood = 'shy') => feeling({ ...calm, ...a }, who)

describe('untangle free play: how a ball feels', () => {
  it('is itself when nothing happens, and hums when it plays', () => {
    for (const c of CHARACTERS) expect(feels({}, c)).toBe(c)
    expect(feels({ sings: true, music: true })).toBe('hum')
    expect(feels({ music: true })).toBe('shy')
    expect(feels({ music: true }, 'sunny')).toBe('hum')
  })
  it('shows being held: singing on the move, straining when stretched far, scared off the board', () => {
    expect(feels({ held: true })).toBe('held')
    expect(feels({ held: true, loud: 0.5 })).toBe('sing')
    expect(feels({ held: true, loud: 0.5, reach: 0.9 })).toBe('strain')
    expect(feels({ held: true, outside: true, reach: 0.9 })).toBe('scared')
  })
  it('shows what just happened to it', () => {
    expect(feels({ sincePoke: 0.2, pokes: 1 })).toBe('giggle')
    expect(feels({ sincePoke: 0.2, pokes: 5 })).toBe('laugh')
    expect(feels({ sinceHit: 0.1, hit: 500 })).toBe('ouch')
    expect(feels({ sinceHit: 0.1, hit: 100 })).toBe('shy')
    expect(feels({ sinceHit: 0.8, hit: 2000 })).toBe('dizzy')
    expect(feels({ speed: 900 })).toBe('whee')
  })
  it('watches a held ball, minds a tight band, falls for a neighbour, and gets sleepy', () => {
    expect(feels({ watching: true })).toBe('watch')
    expect(feels({ watching: true, joined: true, reach: 0.6 })).toBe('tugged')
    expect(feels({ near: 1 })).toBe('love')
    expect(feels({ near: 9 })).toBe('shy')
    expect(feels({ yawning: true })).toBe('yawn')
    expect(feels({ asleep: true })).toBe('asleep')
  })
})

describe('untangle free play: drawing a face', () => {
  const numbers = (o: unknown) => (JSON.stringify(o).match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number)

  it('draws every mood wherever the eyes look, with no broken numbers and nothing far off the ball', () => {
    for (const m of Object.values(MOODS)) for (const [gx, gy] of [[0, 0], [1, 1], [-1, -1]]) for (const t of [0, 1.37]) {
      const a = draw(m, gx, gy, t)
      expect(Object.keys(a).sort()).toEqual(PARTS.map(p => p.part).sort())
      expect(JSON.stringify(a)).not.toMatch(/NaN|Infinity|null/)
      for (const part of ['whiteL', 'whiteR', 'pupilL', 'pupilR', 'lids', 'shut', 'brows', 'mouth', 'tongue', 'lick'] as const) for (const n of numbers(a[part])) expect(Math.abs(n)).toBeLessThan(B + 12)
    }
  })
  it('keeps the pupils inside the whites of the eyes', () => {
    for (const m of Object.values(MOODS)) for (const g of [-1, 0, 1]) {
      const { whiteL: w, pupilL: p } = draw(m, g, g, 0)
      if (w.display === 'none') continue
      expect(Math.abs(Number(p.cx) + 21) + Number(p.rx)).toBeLessThanOrEqual(Number(w.rx) + 0.2)
      expect(Math.abs(Number(p.cy) + 9) + Number(p.ry)).toBeLessThanOrEqual(Number(w.ry) + 0.2)
    }
  })
  it('shows one kind of eyes and one kind of mouth at a time', () => {
    for (const m of Object.values(MOODS)) {
      const a = draw(m, 0, 0, 0), on = (k: keyof typeof a) => a[k].display !== 'none'
      expect([on('whiteL'), on('shut'), on('dizzyL'), on('loveL')].filter(Boolean).length).toBe(1)
      expect(on('mouth')).toBe(!on('teeth'))
    }
  })
  it('makes twenty faces that all look different', () => {
    const seen = Object.values(MOODS).map(m => JSON.stringify(draw(m, 0, 0, 0)))
    expect(new Set(seen).size).toBe(20)
  })
  it('melts from one face into another, a little at a time', () => {
    const l = { ...MOODS.sunny }
    toward(l, MOODS.whee, 0.5)
    expect(l.mouth).toBeCloseTo(0.5)
    for (let k = 0; k < 40; k++) toward(l, MOODS.dizzy, 0.5)
    expect(l.eyes).toBe('dizzy')
    toward(l, MOODS.love, 1)
    expect(l).toEqual(MOODS.love)
    expect(MOODS.sunny.mouth).toBe(0)
  })
})
