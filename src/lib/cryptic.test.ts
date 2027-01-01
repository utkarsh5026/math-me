import { describe, expect, it } from 'vitest'
import words from '../data/words.json'
import { seeded } from './rng'
import {
  addLetter, boxes, checkClue, clearBuilt, CLUES, dailyClue, dailyIndex, dayKeyOf, enumeration, fodder, found, gaps, hiddenAt, judge, KINDS, meaningOf,
  hintLetter, part, practiceIndex, program, runOrder, signalOf, SIGNALS, solve, start, starsFor, streak, tagOf, takeBack, tapStart, tapWord, xpFor, type Clue, type Play,
} from './cryptic'

const ALL = new Set(Object.values((words as { all: Record<string, string> }).all).join(' ').split(' ').map(w => w.toUpperCase()))
const isWord = (w: string) => ALL.has(w)

/** Letter counts, an independent way to test an anagram. */
function counts(s: string) { const m = new Map<string, number>(); for (const ch of s) m.set(ch, (m.get(ch) ?? 0) + 1); return m }
const sameLetters = (a: string, b: string) => a.length === b.length && [...counts(a)].every(([ch, n]) => counts(b).get(ch) === n)
const letters = (ws: readonly string[]) => ws.join('').toUpperCase().replace(/[^A-Z]/g, '')

describe('the clue bank', () => {
  it('has plenty of clues of every kind, each answer once', () => {
    expect(CLUES.length).toBeGreaterThanOrEqual(30)
    for (const k of KINDS) expect(CLUES.filter(c => c.kind === k).length, k).toBeGreaterThanOrEqual(8)
    expect(new Set(CLUES.map(c => c.answer)).size).toBe(CLUES.length)
  })

  it('every clue passes the check, with a playable answer', () => {
    for (const c of CLUES) expect(checkClue(c, isWord), c.words.join(' ')).toEqual([])
  })

  it('every clue really works, checked a second way', () => {
    for (const c of CLUES) {
      const f = letters(c.words.filter((_, i) => c.roles[i] === 'f'))
      if (c.kind === 'mix') { expect(sameLetters(f, c.answer), c.answer).toBe(true); expect(f).not.toBe(c.answer) }
      if (c.kind === 'flip') expect([...c.answer].reverse().join(''), c.answer).toBe(f)
      if (c.kind === 'hide') {
        // Some start inside one word and end inside a later one.
        const ws = c.words.filter((_, i) => c.roles[i] === 'f').map(w => letters([w]))
        let ok = false
        for (let s = 0; s < f.length; s++) if (f.slice(s, s + c.answer.length) === c.answer) {
          let at = 0; const owner = (k: number) => ws.findIndex(w => { const hit = k < at + w.length; at += w.length; return hit })
          const a = owner(s); at = 0; const b = owner(s + c.answer.length - 1)
          if (a !== b) ok = true
        }
        expect(ok, c.answer).toBe(true)
      }
    }
  })

  it('keeps the meaning at one end and the signal one the game teaches', () => {
    for (const c of CLUES) {
      expect(c.roles[0] === 'm' || c.roles[c.roles.length - 1] === 'm', c.answer).toBe(true)
      expect(SIGNALS[c.kind]).toContain(signalOf(c))
    }
  })

  it('reads the parts of a clue', () => {
    const c = CLUES[0]
    expect(c.words.join(' ')).toBe('Notes played on rock')
    expect(part(c, 'f')).toEqual(['Notes'])
    expect(fodder(c)).toBe('NOTES')
    expect(meaningOf(c)).toBe('rock')
    expect(signalOf(c)).toBe('played')
    expect(enumeration(c)).toBe('(5)')
    expect(program(c)).toBe('STONE = mix(NOTES)')
    const opal = CLUES.find(x => x.answer === 'OPAL')!
    expect(gaps(opal)).toEqual([5])
    expect(hiddenAt(opal)).toBe(4)
    expect(program(opal)).toBe('OPAL = hidden in(HIPPOPALACE)')
    expect(program(CLUES.find(x => x.answer === 'STOP')!)).toBe('STOP = flip(POTS)')
  })
})

describe('checkClue', () => {
  const ok: Clue = { kind: 'mix', words: ['Notes', 'played', 'on', 'rock'], roles: 'fslm', answer: 'STONE' }
  const bad = (x: Partial<Clue>, w?: (s: string) => boolean) => checkClue({ ...ok, ...x }, w)
  it('passes a fair clue and catches each kind of mistake', () => {
    expect(checkClue(ok)).toEqual([])
    expect(bad({ roles: 'fsl' })).toEqual(['roles and words differ in length'])
    expect(bad({ roles: 'fsxm' })).toContain('unknown role')
    expect(bad({ roles: 'fsll' })).toContain('no m')
    expect(bad({ words: ['Notes', 'rock', 'played', 'on', 'stone'], roles: 'fmsfl', answer: 'STONE' })).toContain('f is split')
    expect(bad({ words: ['On', 'rock', 'notes', 'played'], roles: 'lmfs' })).toContain('meaning is not at an end')
    expect(bad({ answer: 'ST' })).toContain('answer must be 3 to 6 capital letters')
    expect(bad({}, () => false)).toContain('answer is not a playable word')
    expect(bad({ words: ['Stone', 'played', 'on', 'rock'], answer: 'STONE' })).toContain('answer shows in the clue')
    expect(bad({ words: ['Notes', 'fried', 'on', 'rock'] })).toContain('signal "fried" is not a mix signal')
    expect(bad({ answer: 'STONY' })).toContain('not an anagram')
    expect(bad({ words: ['St', 'one', 'played', 'on', 'rock'], roles: 'ffslm' })).toContain('not an anagram')
    expect(checkClue({ kind: 'flip', words: ['Pots', 'back', 'to', 'halt'], roles: 'fslm', answer: 'SPOT' })).toContain('does not read back')
    expect(checkClue({ kind: 'hide', words: ['Gem', 'in', 'hippo', 'palace'], roles: 'msff', answer: 'RUBY' })).toContain('answer is not hidden')
    expect(checkClue({ kind: 'hide', words: ['Tree', 'in', 'the', 'ashes'], roles: 'msff', answer: 'ASH' })).toContain('hidden word does not cross a gap')
  })
})

describe('the daily clue', () => {
  it('is the same all day and walks through every clue before any comes back', () => {
    expect(dailyClue('2026-12-23')).toBe(dailyClue('2026-12-23'))
    const seen = new Set<number>()
    for (let k = 0; k < CLUES.length; k++) seen.add(dailyIndex(new Date(Date.UTC(2027, 0, 1 + k)).toISOString().slice(0, 10)))
    expect(seen.size).toBe(CLUES.length)
    expect(dailyIndex('1969-12-01')).toBeGreaterThanOrEqual(0)
  })

  it('practice never deals today’s clue or the one just played', () => {
    const rng = seeded(4)
    for (let k = 0; k < 200; k++) { const i = practiceIndex(3, rng, 5); expect(i).not.toBe(3); expect(i).not.toBe(5); expect(CLUES[i]).toBeDefined() }
    expect(practiceIndex(0, () => 0)).toBe(1)
  })

  it('counts a streak of days ending today, or yesterday while today is still open', () => {
    const s = new Set(['2026-12-20', '2026-12-21', '2026-12-22'])
    expect(streak(s, '2026-12-22')).toBe(3)
    expect(streak(s, '2026-12-23')).toBe(3)
    expect(streak(s, '2026-12-24')).toBe(0)
    expect(streak(new Set(['2026-12-31', '2027-01-01']), '2027-01-01')).toBe(2)
    expect(streak(new Set(), '2026-12-23')).toBe(0)
    expect(dayKeyOf('2026-12-23')).toBe('cryptic:2026-12-23')
  })
})

describe('playing a clue', () => {
  const stone = CLUES[0]
  it('finds the parts in order: meaning, signal, letters', () => {
    let p: Play = start()
    expect(tapWord(stone, p, 2)).toEqual({ ok: false, why: 'glue' })
    expect(tapWord(stone, p, 0)).toEqual({ ok: false, why: 'not-meaning' })
    let t = tapWord(stone, p, 3); if (!t.ok) throw new Error(); p = t.play
    expect(p.phase).toBe('s'); expect(found(p, 'm')).toBe(true); expect(found(p, 's')).toBe(false); expect(found(p, 'l')).toBe(false)
    expect(tapWord(stone, p, 3)).toEqual({ ok: null })
    expect(tapWord(stone, p, 0)).toEqual({ ok: false, why: 'not-signal' })
    t = tapWord(stone, p, 1); if (!t.ok) throw new Error(); p = t.play
    expect(tapWord(stone, p, 1)).toEqual({ ok: null })
    const opal = CLUES.find(x => x.answer === 'OPAL')!
    expect(tapWord(opal, { phase: 'f', built: [] }, 0)).toEqual({ ok: null })
    expect(tapWord(stone, { phase: 'f', built: [] }, 2)).toEqual({ ok: false, why: 'glue' })
    expect(tapWord(CLUES.find(x => x.answer === 'HEART')!, { phase: 'f', built: [] }, 3)).toEqual({ ok: null })
    t = tapWord(stone, p, 0); if (!t.ok) throw new Error(); p = t.play
    expect(p.phase).toBe('build')
    expect(tapWord(stone, p, 0)).toEqual({ ok: null })
    expect(tapWord(stone, solve(p), 0)).toEqual({ ok: null })
  })

  it('tells a wrong signal from wrong letters', () => {
    const heart = CLUES.find(x => x.answer === 'HEART')!
    expect(tapWord(heart, { phase: 's', built: [] }, 1)).toEqual({ ok: false, why: 'not-signal' })
    expect(tapWord(stone, { phase: 'f', built: [] }, 1)).toEqual({ ok: null })
    const opal = CLUES.find(x => x.answer === 'OPAL')!
    expect(tapWord(opal, { phase: 'f', built: [] }, 1)).toEqual({ ok: null })
    expect(tapWord(CLUES.find(x => x.answer === 'EARN')!, { phase: 'f', built: [] }, 0)).toEqual({ ok: null })
    expect(tapWord(CLUES.find(x => x.answer === 'EARN')!, { phase: 'f', built: [] }, 2)).toEqual({ ok: false, why: 'glue' })
    expect(tapWord(CLUES.find(x => x.answer === 'GOAT')!, { phase: 's', built: [] }, 3)).toEqual({ ok: false, why: 'not-signal' })
    expect(tapWord(CLUES.find(x => x.answer === 'STAR')!, { phase: 'f', built: [] }, 0)).toEqual({ ok: true, play: { phase: 'build', built: [] } })
    expect(tapWord(CLUES.find(x => x.answer === 'STAR')!, { phase: 'm', built: [] }, 1)).toEqual({ ok: false, why: 'not-meaning' })
    expect(tapWord(CLUES.find(x => x.answer === 'STAR')!, { phase: 'm', built: [] }, 0)).toEqual({ ok: false, why: 'not-meaning' })
    expect(tapWord(stone, { phase: 'f', built: [] }, 3)).toEqual({ ok: null })
  })

  it('builds a Mix word letter by letter, takes letters back and judges the word', () => {
    let p: Play = { phase: 'build', built: [] }
    for (const [i, want] of [[4, null], [2, null], [1, null], [0, null]] as const) { const r = addLetter(stone, p, i)!; expect(r.word).toBe(want); p = r.play }
    expect(addLetter(stone, p, 4)).toBeNull()
    expect(addLetter(stone, p, 9)).toBeNull()
    expect(boxes(stone, p)).toEqual(['S', 'T', 'O', 'N', null])
    expect(takeBack(p).built).toEqual([4, 2, 1])
    expect(takeBack(start())).toEqual(start())
    const full = addLetter(stone, p, 3)!
    expect(full.word).toBe('STONE')
    expect(judge(stone, 'STONE', isWord)).toBe('right')
    expect(judge(stone, 'ONSET', isWord)).toBe('word')
    expect(judge(stone, 'NSETO', isWord)).toBe('not-word')
    expect(clearBuilt(full.play).built).toEqual([])
    expect(boxes(stone, solve(full.play))).toEqual([...'STONE'])
    expect(addLetter(stone, start(), 0)).toBeNull()
  })

  it('a Flip must read backwards exactly', () => {
    const stop = CLUES.find(x => x.answer === 'STOP')!
    expect(judge(stop, 'STOP', isWord)).toBe('right')
    expect(judge(stop, 'SPOT', isWord)).toBe('not-flip')
  })

  it('finds a hidden word by where it starts', () => {
    const opal = CLUES.find(x => x.answer === 'OPAL')!
    const p: Play = { phase: 'build', built: [] }
    expect(tapStart(opal, p, 0)).toEqual({ right: false, got: 'HIPP', play: p })
    expect(tapStart(opal, p, 9)?.got).toBe('CE')
    const r = tapStart(opal, p, 4)!
    expect(r.right).toBe(true); expect(r.play).toEqual({ phase: 'done', built: [4, 5, 6, 7] })
    expect(tapStart(stone, p, 0)).toBeNull()
    expect(tapStart(opal, start(), 4)).toBeNull()
    expect(addLetter(opal, p, 0)).toBeNull()
    expect(boxes(opal, p)).toEqual([null, null, null, null])
  })

  it('the letter hint always leads to the answer, even after wrong letters', () => {
    for (const c of CLUES.filter(x => x.kind !== 'hide')) {
      const wrongFirst = [...fodder(c)].findIndex(ch => ch !== c.answer[0])
      for (const first of [[], [wrongFirst]]) {
        let p: Play = { phase: 'build', built: first }
        for (let k = 0; k < 8; k++) p = hintLetter(c, p) ?? p
        expect(boxes(c, p).join(''), c.answer).toBe(c.answer)
        expect(hintLetter(c, p)).toBeNull()
      }
      expect(hintLetter(c, start())).toBeNull()
    }
    expect(hintLetter(CLUES.find(x => x.answer === 'OPAL')!, { phase: 'build', built: [] })).toBeNull()
  })
})

describe("the machine's run", () => {
  it('carries the right letter to every box, each fodder letter at most once, for every clue', () => {
    for (const clue of CLUES) {
      const f = fodder(clue), r = runOrder(clue)
      expect(r.map(j => f[j]).join(''), clue.words.join(' ')).toBe(clue.answer)
      expect(new Set(r).size).toBe(r.length)
      expect(r.every(j => j >= 0 && j < f.length)).toBe(true)
    }
  })

  it('a Flip reads the letters from the last, a Hidden clue takes the run where the answer starts', () => {
    const flip = CLUES.find(c => c.answer === 'STOP')!, hide = CLUES.find(c => c.answer === 'OPAL')!
    expect(runOrder(flip)).toEqual([3, 2, 1, 0])
    expect(runOrder(hide)).toEqual([4, 5, 6, 7])
    expect(hiddenAt(hide)).toBe(4)
  })

  it("a Mix follows the player's own order when it spells the answer, and ignores one that doesn't", () => {
    const tide = CLUES.find(c => c.answer === 'TIDE')!
    expect(fodder(tide)).toBe('DIET')
    expect(runOrder(tide, [3, 1, 0, 2])).toEqual([3, 1, 0, 2])
    expect(runOrder(tide, [3, 1, 2, 0])).toEqual([3, 1, 0, 2])
    expect(runOrder(tide, [3, 3, 0, 2])).toEqual([3, 1, 0, 2])
  })
})

describe('scoring', () => {
  it('gives stars by slips and hints', () => {
    expect(starsFor(0, 0)).toBe(3)
    expect(starsFor(1, 0)).toBe(2)
    expect(starsFor(1, 1)).toBe(2)
    expect(starsFor(0, 3)).toBe(1)
    expect(starsFor(3, 0)).toBe(1)
  })
  it('gives XP like other puzzles, with a bonus for today’s clue', () => {
    expect(xpFor(false, 2)).toBe(30)
    expect(xpFor(false, 3)).toBe(50)
    expect(xpFor(true, 3)).toBe(70)
    expect(xpFor(true, 1)).toBe(50)
    expect(tagOf(true)).toBe('cryptic:daily')
    expect(tagOf(false)).toBe('cryptic:practice')
  })
})
