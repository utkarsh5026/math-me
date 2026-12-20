import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { coloursOf, fullDeck, groups, has, HINT_MS, isGroup, isOver, SPEC, tap, xorOf } from './dots'
import { AFTER_FIRST, asRun, DEMO_K, DOTS_HOWTO, dotsScript, FRESH, type DotsDemo } from './dotsHowto'

// The demos must never show a move the real game wouldn't allow: every tap is
// replayed against Dots' own rules, and every group that clears is checked to
// have every colour even.

const cardsOf = (d: DotsDemo, slots: readonly number[]) => slots.map(s => d.table[s]!)
const board = (d: DotsDemo) => JSON.stringify([d.table, d.deck, d.sel, d.groups])
const live = (d: DotsDemo) => d.table.filter((c): c is number => c !== null)

describe("Dots' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(DOTS_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(DOTS_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of DOTS_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('plays a whole deck with fewer colours than any real level, laid out the way the game deals', () => {
    expect(DEMO_K).toBeLessThan(Math.min(...Object.values(SPEC).map(s => s.colours)))
    expect([...FRESH.table, ...FRESH.deck].map(Number).sort((a, b) => a - b)).toEqual(fullDeck(DEMO_K))
    // One more card on the table than there are colours, as in every level.
    expect(FRESH.table).toHaveLength(DEMO_K + 1)
    for (const st of DOTS_HOWTO) for (const x of replay(st)) for (const c of live(x.demo)) expect(c).toBeLessThan(1 << DEMO_K)
  })

  it('every change on the board is one legal tap, or a group that clears and deals new cards', () => {
    for (const st of DOTS_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, z = shots[k].demo, hand = shots[k].hand
        const tapped = shots[k].taps === shots[k - 1].taps + 1
        expect(shots[k].taps - shots[k - 1].taps, st.caption).toBeLessThanOrEqual(1)
        if (board(a) === board(z)) { expect(tapped, st.caption).toBe(false); continue }
        if (JSON.stringify(a.table) === JSON.stringify(z.table)) {
          expect(tapped, st.caption).toBe(true)
          if (z.sel.length === a.sel.length + 1) {
            // A pick: the card is there and not picked yet; the colours that burst are the ones it cancels.
            const slot = z.sel.at(-1)!, card = a.table[slot]!
            expect(hand).toBe(`c${slot}`)
            expect(z.sel.slice(0, -1)).toEqual(a.sel)
            expect(card).not.toBeNull()
            const before = xorOf(cardsOf(a, a.sel))
            expect(z.pops).toEqual(coloursOf(card, DEMO_K).filter(c => has(before, c)))
            // The real tap agrees: a pick, or the pick that completes a group.
            const res = tap(asRun(a), slot)
            expect(res.kind).toBe(xorOf(cardsOf(z, z.sel)) === 0 ? 'clear' : 'pick')
            if (res.kind === 'pick') expect(res.run.sel).toEqual(z.sel)
          } else {
            // A take-back: tapping a picked card unpicks it.
            expect(z.sel.length).toBe(a.sel.length - 1)
            const slot = a.sel.find(s => !z.sel.includes(s))!
            expect(hand).toBe(`c${slot}`)
            const res = tap(asRun(a), slot)
            expect(res.kind).toBe('unpick')
            expect(res.run.sel).toEqual(z.sel)
          }
        } else {
          // The group clears: no tap, the picks are a real group, and new cards drop into their slots from the deck in order.
          expect(tapped, st.caption).toBe(false)
          expect(isGroup(cardsOf(a, a.sel))).toBe(true)
          const deck = [...a.deck]
          expect(z.table).toEqual(a.table.map((c, s) => (a.sel.includes(s) ? deck.shift() ?? null : c)))
          expect(z.deck).toEqual(deck)
          expect([z.sel, z.groups]).toEqual([[], a.groups + 1])
          // The same as the real tap that completed it.
          const last = a.sel.at(-1)!, res = tap(asRun({ ...a, sel: a.sel.slice(0, -1) }), last)
          expect(res.kind).toBe('clear')
          expect([res.run.table, res.run.deck, res.run.groups]).toEqual([z.table, z.deck, z.groups])
        }
      }
    }
  })

  it('the prism only shows clear on a real group, and that group always clears next', () => {
    for (const st of DOTS_HOWTO) {
      const shots = replay(st).map(x => x.demo)
      shots.forEach((x, k) => {
        if (!x.sel.length || xorOf(cardsOf(x, x.sel)) !== 0) return
        const next = shots.slice(k + 1).find(y => board(y) !== board(x))!
        expect(next.groups, st.caption).toBe(x.groups + 1)
      })
    }
  })

  it('there is always a group on the table, and the banner shows only when everything left is one', () => {
    for (const st of DOTS_HOWTO) {
      for (const x of replay(st)) {
        if (live(x.demo).length) expect(groups(x.demo.table).length, st.caption).toBeGreaterThan(0)
        if (x.demo.banner) {
          expect(x.demo.deck).toEqual([])
          expect(isGroup(live(x.demo))).toBe(true)
        }
      }
    }
    // It comes on in the game's moment: right after the clear that dealt the last card.
    expect(replay(DOTS_HOWTO[1]).some(x => x.demo.banner)).toBe(true)
  })

  it('the first step shows a pick, a cancel and a take-back, and clears nothing', () => {
    const shots = replay(DOTS_HOWTO[0]).map(x => x.demo)
    expect(shots.some(x => x.pops.length > 0)).toBe(true)
    expect(shots.some((x, k) => k > 0 && x.sel.length < shots[k - 1].sel.length)).toBe(true)
    for (const x of shots) expect(x.groups).toBe(0)
  })

  it('step 3 picks up where step 2 leaves off and clears the whole deck, with Pi partying only then', () => {
    const end2 = replay(DOTS_HOWTO[1]).at(-1)!.demo
    expect({ ...end2, banner: false, pi: 'focus' }).toEqual(AFTER_FIRST)
    expect(DOTS_HOWTO[2].start).toEqual(AFTER_FIRST)
    expect(DOTS_HOWTO[1].start).toEqual(FRESH)
    const shots = replay(DOTS_HOWTO[2])
    expect(isOver(asRun(shots.at(-1)!.demo))).toBe(true)
    for (const st of DOTS_HOWTO) for (const x of replay(st)) expect(x.demo.pi === 'party', st.caption).toBe(isOver(asRun(x.demo)))
  })

  it('the clock starts on the first tap (or runs from the start mid-game) and stops when the deck is clear', () => {
    for (const st of DOTS_HOWTO) {
      const running = st.start.groups > 0
      let t = 0, on = running, stopped = false, d = st.start
      for (const f of st.frames) {
        const was = d
        d = f.set ? { ...d, ...f.set } : d
        if (!on && f.tap) on = true
        if (!stopped) expect(d.secs, st.caption).toBe(on ? st.start.secs + Math.floor(t / 1000) : 0)
        else expect(d.secs).toBe(was.secs)
        if (on && !stopped) t += f.ms
        if (live(d).length === 0) stopped = true
      }
    }
  })

  it('the claim in the caption is exact: each hint adds 5 seconds', () => {
    expect(HINT_MS).toBe(5000)
  })

  it('every loop starts with nothing picked and ends with the hand gone and nothing picked', () => {
    for (const st of DOTS_HOWTO) {
      expect(st.start.sel, st.caption).toEqual([])
      const end = replay(st).at(-1)!
      expect(end.hand, st.caption).toBeNull()
      expect(end.demo.sel).toEqual([])
    }
  })

  it('each still frame shows a moment from its own demo', () => {
    for (const st of DOTS_HOWTO) {
      const s = stillShot(st).demo
      const hit = replay(st).some(x => board(x.demo) === board(s) && x.demo.secs === s.secs && x.demo.pi === s.pi)
      expect(hit, st.caption).toBe(true)
    }
    const clear = stillShot(DOTS_HOWTO[1]).demo
    expect(xorOf(cardsOf(clear, clear.sel))).toBe(0)
  })

  it('the script refuses a tap on an empty slot', () => {
    expect(() => dotsScript({ ...AFTER_FIRST, table: [null, 0b010, 0b111, 0b100] }).pick(0)).toThrow()
  })
})
