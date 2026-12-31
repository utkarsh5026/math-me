import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { checkBin, RULES, splits } from './groups'
import { DEMO_EASY, DEMO_HARD, DEMO_MEANING, DEMO_TRAP, GROUPS_HOWTO, groupsScript, START_EASY, START_HARD } from './groupsHowto'

// The demos must never show something the real game wouldn't do: every tap is
// replayed, and every bin that fills is checked with Groups' own checkBin.

const norm = (s: string[][]) => s.map(g => [...g].sort().join(' ')).sort()

describe("Groups' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(GROUPS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(GROUPS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of GROUPS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses real boards that sort only one way, against the whole rule book', () => {
    for (const b of [DEMO_EASY, DEMO_TRAP, DEMO_MEANING]) {
      b.groups.forEach((g, i) => { for (const w of g) expect(RULES[b.rules[i]].test(w), w).toBe(true) })
      const s = splits(b.words)
      expect(s.length).toBe(1)
      expect(norm(s[0])).toEqual(norm(b.groups))
    }
    expect(DEMO_HARD.shown).toBe(0)
    // PEEP really is the trap: double letters and a mirror word.
    expect(RULES.double.test('peep') && RULES.mirror.test('peep')).toBe(true)
  })

  it('every change on the board is one legal tap, and every full bin is judged by the real rules', () => {
    let snaps = 0, bounces = 0
    for (const st of GROUPS_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo).toEqual(st.start)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand, tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        // Words are never lost or doubled: pile + bins + held always hold the same words.
        const all = (d: typeof a) => [...d.pile, ...d.bins.flatMap(b => b.words)].sort()
        expect(all(z)).toEqual(all(st.start))
        if (z.held && z.held !== a.held) {
          // A word is picked up by tapping it in the pile.
          expect(tapped, st.caption).toBe(true)
          expect(hand).toBe(`w-${z.held}`)
          expect(a.pile).toContain(z.held)
        } else if (a.held && !z.held) {
          // It is dropped by tapping a bin that isn't done and has room; it leaves the pile and lands at the end of that bin.
          expect(tapped).toBe(true)
          const k2 = Number(hand!.slice(1))
          expect(hand).toBe(`b${k2}`)
          expect(a.bins[k2].done).toBe(false)
          expect(a.bins[k2].words.length).toBeLessThan(4)
          expect(z.bins[k2].words).toEqual([...a.bins[k2].words, a.held])
          expect(z.pile).toEqual(a.pile.filter(w => w !== a.held))
        } else if (z.bins.some((b, i) => b.done && !a.bins[i].done)) {
          // A bin snaps shut by itself (no tap) only when the real check says its four are right.
          expect(tapped).toBe(false)
          const i = z.bins.findIndex((b, j) => b.done && !a.bins[j].done)
          const sorted = a.bins.filter(b => b.done).map(b => st.board.groups.findIndex(g => g.includes(b.words[0])))
          expect(checkBin(st.board, a.bins[i].bin, a.bins[i].words, sorted).ok).toBe(true)
          expect(z.pi).toBe(z.bins.every(b => b.done) ? 'party' : 'correct')
          snaps++
        } else if (z.bad !== null && a.bad === null) {
          // A wrong four: the real check says no, and it costs exactly one heart.
          expect(tapped).toBe(false)
          const b = a.bins[z.bad]
          expect(b.words.length).toBe(4)
          expect(checkBin(st.board, b.bin, b.words, []).ok).toBe(false)
          expect(z.hearts).toBe(a.hearts - 1)
          expect(z.pi).toBe('oops')
          bounces++
        } else if (a.bad !== null && z.bad === null) {
          // Then the four words spring back to the pile and the bin is empty again.
          expect(tapped).toBe(false)
          expect(z.bins[a.bad].words).toEqual([])
          expect([...z.pile].sort()).toEqual([...a.pile, ...a.bins[a.bad].words].sort())
        } else {
          // Nothing else changes the board.
          expect(tapped, st.caption).toBe(false)
          expect(z).toEqual(a)
        }
      }
      // Each loop ends with the hand gone, nothing held and nothing shaking.
      const last = shots[shots.length - 1]
      expect(last.hand).toBeNull()
      expect(last.demo.held).toBeNull()
      expect(last.demo.bad).toBeNull()
    }
    expect(snaps).toBe(6)
    expect(bounces).toBe(1)
  })

  it('the trap step really is a trap: PEEP in the double bin can\'t be finished', () => {
    expect(checkBin(DEMO_TRAP, 0, ['apple', 'book', 'add', 'peep'], []).ok).toBe(false)
    expect(checkBin(DEMO_TRAP, 1, ['level', 'noon', 'eye', 'peep'], [0]).ok).toBe(true)
  })

  it('the meaning step is true to the rules: BAT is an animal, BATH only hides one', () => {
    expect([RULES.creature.test('bat'), RULES.animal.test('bat')]).toEqual([true, false])
    expect([RULES.creature.test('bath'), RULES.animal.test('bath')]).toEqual([false, true])
    expect(checkBin(DEMO_MEANING, 0, ['tiger', 'frog', 'duck', 'bath'], []).ok).toBe(false)
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of GROUPS_HOWTO) {
      const still = stillShot(st)
      const shots = replay(st)
      expect(shots.some(s => JSON.stringify(s.demo) === JSON.stringify(still.demo)), st.caption).toBe(true)
      expect(still.hand).not.toBeNull()
    }
  })

  it('refuses a demo that breaks the rules', () => {
    expect(() => groupsScript(DEMO_EASY, START_EASY).pick('zebra')).toThrow()
    expect(() => groupsScript(DEMO_EASY, START_EASY).drop(0)).toThrow()
    expect(() => groupsScript(DEMO_HARD, { ...START_HARD, bins: [{ bin: 2, words: ['bone', 'stone', 'often', 'money'], done: true }] }).pick('plant').drop(0)).toThrow()
  })
})
