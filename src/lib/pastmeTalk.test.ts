import { describe, expect, it } from 'vitest'
import { LINES, sayMs, talk, type Moment } from './pastmeTalk'
import { seeded } from './rng'

const MOMENTS = Object.keys(LINES) as Moment[]
const every = MOMENTS.flatMap(m => LINES[m].flatMap(([who, , from]) => from.map(text => ({ m, who, text }))))

describe('What the selves say in Past Me', () => {
  it('fits its bubble, on one line', () => { for (const { text } of every) expect(text.length, text).toBeLessThanOrEqual(26) })

  it('gives nothing away while you play: not whether it can be done, how many turns, or where to go', () => {
    for (const { m, text } of every) if (!['sorry', 'won', 'out', 'perfect'].includes(m)) expect(text, m).not.toMatch(/\d|\b(two|three|first|last|left|right|up|down|circle|triangle|square|pink|blue|violet|possible|impossible|can’t|never|par|turns?|hint|wait|rewind)\b/i)
  })

  it('has a line for everyone in the moment, in order', () => {
    for (const m of MOMENTS) for (let s = 1; s < 20; s++) { const said = talk(m, seeded(s)); expect(said.map(l => [l.who, l.feel])).toEqual(LINES[m].map(([who, feel]) => [who, feel])); for (const l of said) expect(every.some(e => e.m === m && e.who === l.who && e.text === l.text)).toBe(true) }
  })

  it('doesn’t repeat itself while there is something else to say, and never runs dry', () => {
    const heard: string[] = [], rng = seeded(4); for (let i = 0; i < 4; i++) { const [l] = talk('idle', rng, heard); expect(heard).not.toContain(l.text); heard.push(l.text) }
    expect(talk('idle', rng, heard)).toHaveLength(1)
    expect(talk('open')).toHaveLength(1)
  })

  it('stays up long enough to read and never holds things up', () => { for (const { text } of every) { expect(sayMs(text)).toBeGreaterThan(1000); expect(sayMs(text)).toBeLessThan(2000) } })
})
