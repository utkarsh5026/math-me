import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { after, has, judge, key, MOVES, toggle, type Cell } from './compass'
import { base, cellTarget, COMPASS_HOWTO, MIRROR_SKY, TURN_SKY } from './compassHowto'

// The demos must never show something the real game wouldn't: the pin goes in
// only before the move, the move happens only after Turn the sky, every tap is
// the game's own toggle, and Light them up judges with the game's judge.

const same = (a: readonly Cell[], b: readonly Cell[]) => a.length === b.length && a.every((c, i) => key(c) === key(b[i]))

describe("Compass's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(COMPASS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(COMPASS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of COMPASS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('the demo skies are tiny, real skies that change under their move', () => {
    for (const sky of [TURN_SKY, MIRROR_SKY]) {
      expect(sky.n).toBeLessThan(4)
      expect(new Set(sky.buddies.map(key)).size).toBe(sky.buddies.length)
      expect(new Set(after(sky).map(key))).not.toEqual(new Set(sky.buddies.map(key)))
    }
    expect(MOVES[TURN_SKY.move].mirror).toBe(false)
    expect(MOVES[MIRROR_SKY.move].mirror).toBe(true)
  })

  it('every change of board is one legal step, made by the tap the game takes for it', () => {
    for (const st of COMPASS_HOWTO) {
      const shots = replay(st), sky = st.start.sky
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        const tapped = b.taps === a.taps + 1
        // The pin goes in with a tap on its square, only while the buddies are up and the sky hasn't moved.
        if (key(a.demo.pin ?? [-1, -1]) !== key(b.demo.pin ?? [-1, -1])) {
          expect(tapped).toBe(true)
          expect(b.hand).toBe(cellTarget(b.demo.pin!))
          expect(a.demo.show).toBe('awake')
          expect(a.demo.turned).toBe(false)
        }
        // Turn the sky puts the buddies to sleep; the move itself comes once they're gone.
        if (a.demo.show === 'awake' && b.demo.show === 'sleepy') {
          expect(tapped).toBe(true)
          expect(b.hand).toBe('turn')
          expect(a.demo.pin).not.toBeNull()
        }
        if (!a.demo.turned && b.demo.turned) expect(a.demo.show).toBe('none')
        // A tap in the dark is the game's toggle on the square under the hand, after the move.
        if (!same(a.demo.taps, b.demo.taps)) {
          expect(tapped).toBe(true)
          expect(a.demo.turned).toBe(true)
          expect(a.demo.show).toBe('none')
          const c = b.demo.taps.find(x => !has(a.demo.taps, x)) ?? a.demo.taps.find(x => !has(b.demo.taps, x))!
          expect(b.hand).toBe(cellTarget(c))
          expect(b.demo.taps).toEqual(toggle(a.demo.taps, c, sky.buddies.length))
        }
        // Light them up only with one tap per buddy, and the party only when every one was found.
        if (a.demo.show === 'none' && b.demo.show === 'reveal') {
          expect(tapped).toBe(true)
          expect(b.hand).toBe('check')
          expect(a.demo.taps).toHaveLength(sky.buddies.length)
          expect(b.demo.party).toBe(judge(sky, b.demo.taps).placed === sky.buddies.length)
        }
        if (b.demo.party) expect(judge(sky, b.demo.taps).placed).toBe(sky.buddies.length)
      }
      expect(shots.at(-1)!.hand).toBeNull()
    }
  })

  it('the tapped squares are where the buddies went: the cells that rode the move, under the finger', () => {
    for (const st of COMPASS_HOWTO.filter(s => replay(s).some(x => x.demo.show === 'reveal'))) {
      const end = replay(st).at(-1)!.demo
      expect(judge(st.start.sky, end.taps)).toMatchObject({ placed: st.start.sky.buddies.length, wrong: [], missed: [] })
      expect(end.party).toBe(true)
      expect(end.turned).toBe(true)
    }
  })

  it('steps go in order: plant, turn, tap, then a mirror', () => {
    const [plant, turn, tap, mirror] = COMPASS_HOWTO
    expect(replay(plant).every(x => !x.demo.turned)).toBe(true)
    expect(replay(plant).at(-1)!.demo.pin).toEqual([0, 0])
    expect(replay(turn).at(-1)!.demo).toMatchObject({ turned: true, show: 'none', taps: [] })
    expect(tap.start).toMatchObject({ turned: true, show: 'none' })
    expect(mirror.start.sky).toBe(MIRROR_SKY)
    expect(base(TURN_SKY)).toMatchObject({ show: 'awake', pin: null, turned: false, party: false })
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of COMPASS_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => x.demo.show === s.show && x.demo.turned === s.turned && x.demo.party === s.party
        && key(x.demo.pin ?? [-1, -1]) === key(s.pin ?? [-1, -1]) && same(x.demo.taps, s.taps)), st.caption).toBe(true)
    }
  })
})
