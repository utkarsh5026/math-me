import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { addLetter, checkClue, fodder, start, tapWord, type Play } from './cryptic'
import { CRYPTIC_HOWTO, DEMO, SPELL, WORD } from './crypticHowto'

// The demos must never show a move the real game wouldn't allow: every tap on a
// word or a letter changes the board exactly as the real rules do.

describe("Cryptic's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(CRYPTIC_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(CRYPTIC_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of CRYPTIC_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('plays a fair clue from the bank, tapping the words and letters it names', () => {
    expect(checkClue(DEMO)).toEqual([])
    expect(DEMO.words[WORD.rock]).toBe('rock')
    expect(DEMO.words[WORD.played]).toBe('played')
    expect(DEMO.words[WORD.notes]).toBe('Notes')
    expect(SPELL.map(i => fodder(DEMO)[i]).join('')).toBe(DEMO.answer)
  })

  it('every tap changes the board as the real rules do, and only the last letter solves it', () => {
    let p: Play = start(), taps = 0
    for (const st of CRYPTIC_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo.play).toEqual(p)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (!(b.taps > a.taps)) continue
        taps++
        const n = Number(b.hand!.replace(/\D/g, ''))
        if (b.hand!.startsWith('word')) { const t = tapWord(DEMO, p, n); expect(t.ok).toBe(true); if (t.ok) p = t.play }
        else { const r = addLetter(DEMO, p, n)!; p = r.word === DEMO.answer ? { ...r.play, phase: 'done' } : r.play }
        expect(b.demo.play).toEqual(p)
        expect(b.demo.running).toBe(p.phase === 'done')
      }
    }
    expect(taps).toBe(8)
    expect(p.phase).toBe('done')
  })

  it('each step starts where the one before left off, and its still frame is a real moment', () => {
    for (let s = 1; s < CRYPTIC_HOWTO.length; s++) {
      const prev = replay(CRYPTIC_HOWTO[s - 1])
      expect(CRYPTIC_HOWTO[s].start.play).toEqual(prev[prev.length - 1].demo.play)
    }
    for (const st of CRYPTIC_HOWTO) {
      const still = stillShot(st).demo
      expect(replay(st).some(sh => JSON.stringify(sh.demo.play) === JSON.stringify(still.play))).toBe(true)
    }
  })
})
