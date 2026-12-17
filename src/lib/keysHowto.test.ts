import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { allShut, fresh, makeSolver, spend, tryPair, type Pair } from './keys'
import { AFTER_EIGHT, DEMO_KEYS, DEMO_LOCKS, KEYS_HOWTO, keysScript } from './keysHowto'

// The demos must never show a move the real game wouldn't allow: every tap is
// replayed, and every lock that opens is checked against Keys' own rules.

const solver = makeSolver(DEMO_KEYS, DEMO_LOCKS)

describe("Keys' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(KEYS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(KEYS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of KEYS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses a vault that can be opened from the start', () => {
    expect(solver.solve(fresh(DEMO_KEYS), allShut(DEMO_LOCKS))).not.toBeNull()
  })

  it('every change on the board is one legal tap, and every lock opens to a pair that adds up', () => {
    for (const st of KEYS_HOWTO) {
      const shots = replay(st)
      let opened = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand, tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        if (a.up && !z.up) {
          // The keys flip with a tap on "I've got them".
          expect(tapped && hand === 'got', st.caption).toBe(true)
        } else if (z.picks.length > a.picks.length) {
          // A key is picked by tapping it, and only while it has a use left and the numbers are hidden.
          const i = z.picks[z.picks.length - 1]
          expect(tapped, st.caption).toBe(true)
          expect(hand).toBe(`k${i}`)
          expect(z.picks.slice(0, -1)).toEqual(a.picks)
          expect(a.uses[i]).toBeGreaterThan(0)
          expect(a.up).toBe(false)
          expect(z.ok).toBe(z.picks.length === 2 && tryPair(DEMO_KEYS, DEMO_LOCKS[a.sel!], [z.picks[0], z.picks[1]]) === 'open')
        } else if (z.sel !== a.sel && z.shut.length === a.shut.length) {
          // Switching locks is a tap on a shut one.
          expect(tapped).toBe(true)
          expect(hand).toBe(`l${z.sel}`)
          expect(a.shut).toContain(z.sel)
        } else if (z.shut.length < a.shut.length) {
          // The lock opens: it was the chosen one, the two picks add up to it, and they each lose a use.
          opened++
          expect(tapped).toBe(false)
          expect(a.ok).toBe(true)
          const pair = [...a.picks].sort() as unknown as Pair
          expect(tryPair(DEMO_KEYS, DEMO_LOCKS[a.sel!], pair)).toBe('open')
          expect(z.shut).toEqual(a.shut.filter(l => l !== a.sel))
          expect(z.uses).toEqual(spend(a.uses, pair))
          // The next lock is the first one still shut, as in the game.
          expect(z.sel).toBe(z.shut[0] ?? null)
          expect(z.picks).toEqual([])
        } else {
          // Nothing else changes the board.
          expect(tapped, st.caption).toBe(false)
          expect([z.uses, z.shut, z.sel, z.picks]).toEqual([a.uses, a.shut, a.sel, a.picks])
        }
        // Pi parties only once every lock is open.
        if (z.pi === 'party') expect(z.shut).toEqual([])
      }
      const end = shots.at(-1)!
      expect(end.hand, st.caption).toBeNull()
      expect([end.demo.picks, end.demo.ok]).toEqual([[], false])
      expect(opened, st.caption).toBe([0, 1, 2][KEYS_HOWTO.indexOf(st)])
    }
  })

  it('step 2 picks up where step 1 leaves off, and step 3 where step 2 does', () => {
    const end1 = replay(KEYS_HOWTO[0]).at(-1)!.demo, end2 = replay(KEYS_HOWTO[1]).at(-1)!.demo
    expect(end1.up).toBe(false)
    expect({ ...KEYS_HOWTO[1].start, pi: end1.pi }).toEqual(end1)
    expect({ ...end2, pi: 'focus' }).toEqual(AFTER_EIGHT)
    expect(KEYS_HOWTO[2].start).toEqual(AFTER_EIGHT)
  })

  it('the planning step is true: 3 + 9 for 12 gets stuck, and the demo opens it with 5 + 7 and finishes', () => {
    const { uses, shut } = AFTER_EIGHT
    const rest = shut.filter(l => l !== 2)
    expect(solver.solve(spend(uses, [0, 3]), rest)).toBeNull()
    expect(solver.solve(spend(uses, [1, 2]), rest)).not.toBeNull()
    const shots = replay(KEYS_HOWTO[2])
    const firstOpen = shots.findIndex((x, k) => k > 0 && x.demo.shut.length < shots[k - 1].demo.shut.length)
    expect(shots[firstOpen - 1].demo.sel).toBe(2)
    expect([...shots[firstOpen - 1].demo.picks].sort()).toEqual([1, 2])
    expect(shots.at(-1)!.demo.shut).toEqual([])
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of KEYS_HOWTO) {
      const s = stillShot(st)
      const same = (x: typeof s) => JSON.stringify([x.demo.up, x.demo.uses, x.demo.shut, x.demo.sel, x.demo.picks, x.demo.ok]) === JSON.stringify([s.demo.up, s.demo.uses, s.demo.shut, s.demo.sel, s.demo.picks, s.demo.ok])
      expect(replay(st).some(same), st.caption).toBe(true)
    }
  })

  it('the script refuses moves the game would refuse', () => {
    const start = { ...AFTER_EIGHT }
    expect(() => keysScript(start).open(0, 3)).toThrow()          // 3 + 9 isn't 10
    expect(() => keysScript({ ...start, uses: [0, 1, 2, 2] }).open(0, 2)).toThrow() // the 3 is worn out
    expect(() => keysScript({ ...start, sel: null }).open(0, 2)).toThrow()          // no lock chosen
    expect(() => keysScript(start).lock(0)).toThrow()             // 8 is already open
    expect(() => keysScript(start).lock(1)).toThrow()             // 10 is already chosen
  })
})
