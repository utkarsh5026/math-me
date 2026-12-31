import { describe, expect, it } from 'vitest'
import { call, LINES, sayMs, talk, type Moment } from './curtainTalk'
import { movesFor } from './curtain'
import { seeded } from './rng'

const MOMENTS = Object.keys(LINES) as Moment[]
const every = MOMENTS.flatMap(m => LINES[m].flatMap(([who, from]) => from.map(text => ({ m, who, text }))))
const over: readonly Moment[] = ['ok', 'perfect', 'bad', 'replay', 'back', 'done']

describe('What Ip and Pi say in Curtain', () => {
  it('fits its bubble: Ip’s is narrow, Pi’s is wide', () => {
    for (const { who, text } of every) { expect(text.length, text).toBeLessThanOrEqual(who === 'ip' ? 30 : 34); for (const w of text.split(' ')) expect(w.length, text).toBeLessThanOrEqual(12) }
  })

  it('gives nothing away before the reveal: no number, no place, no move, and nothing about being right or wrong', () => {
    for (const { m, text } of every) if (!over.includes(m)) {
      expect(text, m).not.toMatch(/\d|\b(two|three|four|five|six|seven|first|last|middle|right|wrong|sorted|nearly|almost|close|shift|swap|reverse)\b/i)
    }
  })

  it('has the same drumroll whatever is coming, as it is told nothing but the peek', () => {
    for (let s = 1; s < 40; s++) expect(talk('roll', { peeked: true }, seeded(s))).toEqual(talk('roll', { peeked: false }, seeded(s)))
  })

  it('says a line for each of them in order, and one of them when either will do', () => {
    for (const m of MOMENTS) for (let s = 1; s < 30; s++) {
      const said = talk(m, { peeked: true }, seeded(s))
      if (m === 'idle') expect(said).toHaveLength(1); else expect(said.map(l => l.who)).toEqual(LINES[m].map(([who]) => who))
      for (const l of said) expect(every.some(e => e.m === m && e.who === l.who && e.text === l.text)).toBe(true)
    }
  })

  it('doesn’t repeat itself while there is something else to say, and never runs dry', () => {
    const heard: string[] = [], rng = seeded(4)
    for (let i = 0; i < 4; i++) { const [ip] = talk('open', { peeked: true }, rng, heard); expect(heard).not.toContain(ip.text); heard.push(ip.text) }
    for (const m of MOMENTS) expect(talk(m, { peeked: true }, rng, every.map(e => e.text)).every(l => l.text)).toBe(true)
  })

  it('minds a wrong row with you: sad first, with the true count, then cross with Ip; and counts cards at no other moment', () => {
    for (const n of [4, 5, 6, 7]) for (let home = 0; home <= n - 2; home++) {
      const seen = { peeked: true, home, off: n - home }, [ip, pi, next] = talk('bad', seen, seeded(home + 1))
      expect([ip.who, pi.who, next.who]).toEqual(['ip', 'pi', 'pi']); expect([ip.feel, pi.feel, next.feel]).toEqual([undefined, 'sad', 'cross'])
      expect(pi.text.length).toBeLessThanOrEqual(34); expect(pi.text.match(/\d/)?.[0]).toBe(home === 0 ? undefined : home === n - 2 ? '2' : String(home))
      for (const m of MOMENTS) if (m !== 'bad') expect(talk(m, seen, seeded(3))).toEqual(talk(m, { peeked: true }, seeded(3)))
    }
  })

  it('reminds you of the peek only while you still have it', () => {
    const idle = (peeked: boolean) => Array.from({ length: 200 }, (_, s) => talk('idle', { peeked }, seeded(s))[0].text)
    expect(idle(false).some(t => t.includes('peek'))).toBe(true); expect(idle(true).some(t => t.includes('peek'))).toBe(false)
  })

  it('teases, but is never nasty to the player', () => { for (const { text } of every) expect(text).not.toMatch(/stupid|dumb|loser|idiot|useless/i) })

  it('calls every move by the name on its button, and stays up long enough to read', () => {
    for (const m of movesFor(7)) expect(call(m)).toEqual({ who: 'ip', text: expect.stringMatching(/^(Swap \d↔\d|← Shift|Shift →|⇆ Reverse)!$/) as string })
    for (const { text } of every) { expect(sayMs(text)).toBeGreaterThan(1200); expect(sayMs(text)).toBeLessThan(2800) }
  })
})
