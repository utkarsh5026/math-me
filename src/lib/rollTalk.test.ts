import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { LINES, sayMs, talk, type Moment } from './rollTalk'

const MOMENTS = Object.keys(LINES) as Moment[], every = MOMENTS.flatMap(m => LINES[m][1].map(text => ({ m, text })))
describe('What Pi says in Roll', () => {
  it('fits its bubble, on one line, and stays up long enough to read but no longer', () => {
    for (const { text } of every) { expect(text.length, text).toBeLessThanOrEqual(26); expect(sayMs(text)).toBeGreaterThan(900); expect(sayMs(text)).toBeLessThan(2000) }
  })
  it('gives nothing away while you play: no numbers, ways, or whether it can be done', () => {
    for (const { m, text } of every) if (!['knit', 'proved', 'home1', 'home2', 'home3'].includes(m)) expect(text, m).not.toMatch(/\d|\b(one more|two|three|four|five|six|left|right|north|south|east|west|far|possible|impossible|can’t|never|par|odd|even|rolls?)\b/i)
  })
  it('never judges a roll: a tick means one part matches, not that it was the right way to go', () => {
    for (const { m, text } of every) if (['roll', 'tick', 'undo', 'misfit', 'blocked'].includes(m)) expect(text, m).not.toMatch(/nice|yes|good|great|like that!|close|almost|nearly|mirror|this way|keep going/i)
  })
  it('doesn’t repeat itself while there is something else to say, and never runs dry', () => {
    for (const m of MOMENTS) { const heard: string[] = [], rng = seeded(4); for (let i = 0; i < LINES[m][1].length; i++) { const l = talk(m, rng, heard); expect(heard).not.toContain(l.text); expect(l.feel).toBe(LINES[m][0]); heard.push(l.text) } expect(LINES[m][1]).toContain(talk(m, rng, heard).text) }
  })
})
