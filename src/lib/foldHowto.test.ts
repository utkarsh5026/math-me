import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { COLOURS, isNet, lastNet, reveal, why } from './fold'
import { DEMO_NETS, FOLD_HOWTO, foldScript, MARK_OFF, MARKED, MARKED_VIEW, MIRROR, OPP, PLAIN_VIEW, RIGHT } from './foldHowto'

// The demos must never show something the real game wouldn't: every tap is
// replayed, and every verdict is checked against Fold's own rules.

describe("Fold's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(FOLD_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(FOLD_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of FOLD_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses real nets that fail for the reasons the captions give', () => {
    for (const p of DEMO_NETS) expect(isNet(p.sqs)).toBe(true)
    expect(why(DEMO_NETS[RIGHT], PLAIN_VIEW)).toBe('ok')
    expect(why(DEMO_NETS[MARKED], MARKED_VIEW)).toBe('ok')
    expect(why(DEMO_NETS[OPP], PLAIN_VIEW)).toBe('opposite')
    expect(why(DEMO_NETS[MIRROR], PLAIN_VIEW)).toBe('mirror')
    expect(why(DEMO_NETS[MARK_OFF], MARKED_VIEW)).toBe('mark')
    // The words on the steps match what the fold shows.
    const opp = reveal(DEMO_NETS[OPP], PLAIN_VIEW)
    expect(opp.why === 'opposite' && opp.pair.map(c => COLOURS[c]).sort()).toEqual(['pink', 'yellow'])
    const mirror = reveal(DEMO_NETS[MIRROR], PLAIN_VIEW)
    expect(mirror.why === 'mirror' && [COLOURS[mirror.got], COLOURS[mirror.want]]).toEqual(['blue', 'green'])
    expect(reveal(DEMO_NETS[MARK_OFF], MARKED_VIEW).rings).toEqual([0])
  })

  it('every change on the board is one legal tap, and every verdict is the real one', () => {
    for (const st of FOLD_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps).toBeLessThanOrEqual(1)
        expect([z.view, z.nets]).toEqual([a.view, a.nets])
        if (z.shown && !a.shown) {
          // The last wrong net is crossed out and the one that's left folds by itself, and it makes the cube.
          expect(tapped).toBe(false)
          expect(a.phase).toBe(2)
          expect(z.crossed).toEqual([...a.crossed, a.pick])
          expect(why(DEMO_NETS[a.nets[a.pick!]], a.view)).not.toBe('ok')
          expect(z.pick).toBe(lastNet(z.nets.length, z.crossed))
          expect(why(DEMO_NETS[z.nets[z.pick!]], z.view)).toBe('ok')
          expect([z.phase, z.pi]).toEqual([0, 'aha'])
        } else if (a.pick === null && z.pick !== null) {
          // A net folds when it's tapped, and only one that isn't crossed out.
          expect(tapped, st.caption).toBe(true)
          expect(shots[k].hand).toBe(`n${z.pick}`)
          expect(a.crossed).not.toContain(z.pick)
          expect(z.phase).toBe(0)
        } else if (z.phase === 1 && a.phase === 0) {
          // A picked net folds up by itself.
          expect(tapped).toBe(false)
          expect(z.pick).not.toBeNull()
        } else if (z.phase === 2 && a.phase !== 2) {
          // Once folded it turns, and Pi reacts to the real verdict.
          expect(tapped).toBe(false)
          expect(a.phase).toBe(1)
          const ok = why(DEMO_NETS[z.nets[z.pick!]], z.view) === 'ok'
          expect(z.pi).toBe(z.shown ? 'aha' : ok ? 'party' : 'oops')
        } else if (z.crossed.length > a.crossed.length) {
          // Only a wrong net gets crossed out, after it has shown why.
          expect(tapped).toBe(false)
          expect(a.phase).toBe(2)
          expect(z.crossed).toEqual([...a.crossed, a.pick])
          expect(why(DEMO_NETS[a.nets[a.pick!]], a.view)).not.toBe('ok')
          expect([z.pick, z.phase]).toEqual([null, 0])
          // Crossed out and nothing folds, so there must still be a choice.
          expect(lastNet(z.nets.length, z.crossed)).toBeNull()
        } else {
          // Nothing else changes the board.
          expect(tapped, st.caption).toBe(false)
          expect([z.pick, z.phase, z.crossed]).toEqual([a.pick, a.phase, a.crossed])
        }
      }
      expect(shots.at(-1)!.hand, st.caption).toBeNull()
    }
  })

  it('the first step finds the cube, the second crosses out a wrong net, and the rest get down to one net that folds by itself', () => {
    const ends = FOLD_HOWTO.map(st => replay(st).at(-1)!.demo)
    expect(ends[0].pi).toBe('party')
    expect([ends[1].crossed, ends[1].pick, ends[1].shown]).toEqual([[0], null, false])
    for (const e of ends.slice(2)) expect([e.shown, e.phase, e.pick]).toEqual([true, 2, lastNet(e.nets.length, e.crossed)])
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of FOLD_HOWTO) {
      const s = stillShot(st)
      const same = (x: typeof s) => JSON.stringify([x.demo.pick, x.demo.phase, x.demo.crossed, x.demo.pi]) === JSON.stringify([s.demo.pick, s.demo.phase, s.demo.crossed, s.demo.pi])
      expect(replay(st).some(same), st.caption).toBe(true)
    }
  })

  it('the script refuses taps the game would refuse', () => {
    const start = FOLD_HOWTO[0].start
    expect(() => foldScript(start).pick(2)).toThrow()                        // no third net
    expect(() => foldScript(start).pick(-1)).toThrow()
    expect(() => foldScript({ ...start, crossed: [0] }).pick(0)).toThrow()   // already crossed out
    expect(() => foldScript({ ...start, pick: 1 }).pick(0)).toThrow()        // one is still folding
    expect(() => foldScript({ ...start, shown: true }).pick(1)).toThrow()    // the game is showing it
  })
})
