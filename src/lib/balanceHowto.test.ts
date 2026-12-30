import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE, type Shot } from './howto'
import { accuse, canWeigh, isSafe, kindsOf, LEVEL, OUT_TEXT, OUTS, sides, solvable, splitOf, suspectsOf, type Out } from './balance'
import { after, ASK, BALANCE_HOWTO, heavies, HELLO, resultOf, THINK, type BalanceDemo, type BalanceTarget } from './balanceHowto'

// The demos must never show a weighing or a catch the real game wouldn't:
// every coin move, weighing and accusation is replayed against Balance's own rules.

type S = Shot<BalanceDemo, BalanceTarget>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** The results Pi may show for this weighing: the ones that keep the most suspects (all demo fakes are heavier). */
const piMay = (d: BalanceDemo): Out[] => {
  const g = splitOf(d.hyps, d.place), n = (o: Out) => suspectsOf(g[o]).length
  const most = Math.max(...OUTS.map(n))
  return OUTS.filter(o => n(o) === most)
}

describe("Balance's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(BALANCE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(BALANCE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of BALANCE_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('uses boards smaller than any real level, each one fair, with a heavy fake', () => {
    for (const st of BALANCE_HOWTO) {
      expect(st.coins).toBeLessThan(LEVEL.Easy.suspects)
      expect(st.weighs).toBeLessThanOrEqual(LEVEL.Easy.weighs)
      expect(st.start.place).toHaveLength(st.coins)
      expect(solvable(kindsOf(heavies(st.coins), st.coins), st.weighs), st.caption).toBe(true)
    }
  })

  it('every coin is moved by tapping it, then tapping the tray it goes on', () => {
    for (const st of BALANCE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        // Picking a coin up: a tap on that coin, while weighing.
        if (b.demo.sel !== null && b.demo.sel !== a.demo.sel) {
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`c${b.demo.sel}`)
          expect(a.demo.phase).toBe('weigh')
        }
        if (same(a.demo.place, b.demo.place)) continue
        // The placement changed: exactly the picked-up coin went to the tray the hand tapped.
        const c = a.demo.sel
        expect(c, st.caption).not.toBeNull()
        expect(b.taps).toBe(a.taps + 1)
        expect(b.hand === 'L' || b.hand === 'R').toBe(true)
        expect(b.demo.place).toEqual(a.demo.place.map((s, i) => (i === c ? b.hand : s)))
        expect(a.demo.place[c!]).not.toBe(b.hand)
        expect(b.demo.sel).toBeNull()
      }
    }
  })

  it('every weighing is pressed with matched trays and shows a result Pi may pick, leaving exactly the real cases', () => {
    let weighings = 0
    for (const st of BALANCE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.deciding && !a.demo.deciding) {
          // Pressing Weigh: a tap on the button, with the same number of coins on each tray.
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe('weigh')
          expect(a.demo.phase).toBe('weigh')
          expect(a.demo.left).toBeGreaterThan(0)
          expect(canWeigh(a.demo.place), st.caption).toBe(true)
          expect(b.demo.say).toBe(THINK)
          expect(b.demo.hyps).toBe(a.demo.hyps)
        }
        if (same(a.demo.hyps, b.demo.hyps)) continue
        // The cases changed: that's Pi's answer to the weighing just pressed.
        weighings++
        expect(a.demo.deciding).toBe(true)
        expect(b.demo.deciding).toBe(false)
        expect(b.taps).toBe(a.taps)
        const out = b.demo.tilt
        expect(b.demo.chosen).toBe(out)
        expect(piMay(a.demo), st.caption).toContain(out)
        expect(b.demo.hyps).toEqual(splitOf(a.demo.hyps, a.demo.place)[out])
        expect(b.demo.left).toBe(a.demo.left - 1)
        // As in the game: naming starts when the weighings run out or one case is left, and Pi sulks at one.
        const n = b.demo.hyps.length
        expect(b.demo.phase).toBe(b.demo.left === 0 || n <= 1 ? 'accuse' : 'weigh')
        expect(b.demo.pi).toBe(n === 1 ? 'sad' : 'happy')
        expect(b.demo.say).toBe(after(out, suspectsOf(b.demo.hyps).length))
        expect(b.demo.say.startsWith(OUT_TEXT[out])).toBe(true)
      }
    }
    expect(weighings).toBe(2)
  })

  it('the trays only show a result after a weighing, and the cases only change by weighing', () => {
    for (const st of BALANCE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.tilt !== a.demo.tilt || b.demo.chosen !== a.demo.chosen) expect(b.demo.deciding || a.demo.deciding).toBe(true)
        if (b.demo.left !== a.demo.left) expect(a.demo.deciding).toBe(true)
      }
    }
  })

  it('a coin is named by tapping it and then the name button, and wins exactly when accuse says so', () => {
    let named = 0
    for (const st of BALANCE_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.phase === 'accuse' && a.demo.phase === 'weigh' && !a.demo.deciding) {
          // "I know the fake", pressed early.
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe('know')
          expect(b.demo.say).toBe(ASK)
        }
        if (b.demo.picked !== null && b.demo.picked !== a.demo.picked) {
          expect(a.demo.phase).toBe('accuse')
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`c${b.demo.picked}`)
        }
        if ((b.demo.phase === 'won' || b.demo.phase === 'lost') && a.demo.phase === 'accuse') {
          named++
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe('name')
          const r = accuse(a.demo.hyps, a.demo.picked!, 1)
          expect(b.demo.phase, st.caption).toBe(r.ok ? 'won' : 'lost')
          expect(b.demo.reveal).toBe(r.other?.c ?? null)
          expect(b.demo.pi).toBe(r.ok ? 'wow' : 'cheer')
        }
      }
    }
    expect(named).toBe(2)
  })

  it('the first step shows both trays filled and the heavier one going down', () => {
    const [first] = BALANCE_HOWTO
    const hands = new Set(replay(first).map(x => x.hand))
    for (const t of ['L', 'R', 'weigh'] as const) expect(hands.has(t)).toBe(true)
    const end = replay(first).at(-1)!.demo
    expect(end.tilt).not.toBe(0)
    // The fake is on the tray that went down.
    const { L, R } = sides(end.place)
    expect(end.hyps).toEqual([{ c: (end.tilt === 1 ? L : R)[0], d: 1 }])
    expect(first.start.say).toBe(HELLO(first.weighs))
  })

  it('the second step carries on from the first and catches Pi with the one coin left', () => {
    const [first, second] = BALANCE_HOWTO
    expect(second.start).toEqual(replay(first).at(-1)!.demo)
    expect(second.start.hyps).toHaveLength(1)
    const end = replay(second).at(-1)!.demo
    expect(end.phase).toBe('won')
    expect(end.picked).toBe(second.start.hyps[0].c)
    expect(second.sub).toContain(`coin ${end.picked! + 1}`)
  })

  it("the third step weighs safely, goes Pi's way, and loses only by naming too early", () => {
    const third = BALANCE_HOWTO[2], shots = replay(third)
    expect(third.start.say).toBe(HELLO(third.weighs))
    const pressed = shots.findIndex(x => x.demo.deciding)
    const before = shots[pressed - 1].demo, result = shots[pressed + 1].demo
    // The weighing was a good one: every result could still be won.
    expect(isSafe(before.hyps, before.place, before.left)).toBe(true)
    // Pi had one biggest path and took it.
    expect(piMay(before)).toEqual([result.tilt])
    // Then the player named a coin with weighings left and two suspects, so Pi had another coin to show.
    const end = shots.at(-1)!.demo
    expect(result.left).toBeGreaterThan(0)
    expect(suspectsOf(result.hyps).length).toBeGreaterThan(1)
    expect(end.phase).toBe('lost')
    expect(end.reveal).not.toBe(end.picked)
    expect(result.hyps.some(h => h.c === end.reveal)).toBe(true)
  })

  it('says ahead what each weighing will show, for the show to stage', () => {
    for (const st of BALANCE_HOWTO) {
      const shots = replay(st), k = shots.findIndex(x => x.demo.deciding)
      expect(resultOf(st)).toEqual(k < 0 ? null : { tilt: shots[k + 1].demo.tilt, hyps: shots[k + 1].demo.hyps })
    }
  })

  it('each still frame is a moment its own demo reaches', () => {
    for (const st of BALANCE_HOWTO) {
      const s = stillShot(st).demo
      expect(replay(st).some(x => same(x.demo, s)), st.caption).toBe(true)
    }
  })

  it('every loop ends with the hand gone, no coin held and Pi done deciding', () => {
    for (const st of BALANCE_HOWTO) {
      const end: S = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.sel).toBeNull()
      expect(end.demo.deciding).toBe(false)
    }
  })
})
