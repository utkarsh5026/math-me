import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { heapOf, isCold, isEmpty, LEVEL, moves, piMove, taken } from './nim'
import { duel, LAST_START, MOVE_START, NIM_HOWTO, nimScript, takenIds } from './nimHowto'

// The demos must never show a move the real game wouldn't allow: every take
// is replayed against Nim's own rules, and Ip only makes moves the real Ip makes.

const all = (heaps: readonly number[]) => heaps.flatMap((n, h) => Array.from({ length: n }, (_, i) => `${h}-${i}`))

describe("Nim's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(NIM_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(NIM_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of NIM_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('starts like a normal duel: your move, on a warm start no bigger than Easy, bowls empty', () => {
    for (const st of NIM_HOWTO) {
      expect(st.start.turn).toBe('you')
      expect(st.start.won).toBe(false)
      expect(st.start.bowls).toEqual({ you: [], pi: [] })
      expect(st.start.taking).toBeNull()
      // A normal duel starts warm (moving first wins), so the demo does too.
      expect(isCold(st.start.heaps)).toBe(false)
      expect(st.start.heaps.length).toBeLessThanOrEqual(LEVEL.Easy.heaps)
      for (const h of st.start.heaps) { expect(h).toBeGreaterThanOrEqual(1); expect(h).toBeLessThanOrEqual(LEVEL.Easy.max) }
    }
  })

  it('every take is one legal Nim move, yours by tapping a macaron and Ip’s as the real Ip plays it', () => {
    for (const st of NIM_HOWTO) {
      const shots = replay(st)
      let turns = 0
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k], tapped = b.taps === a.taps + 1
        expect(b.taps - a.taps).toBeLessThanOrEqual(1)
        // No macaron is ever lost or doubled: every one is in its heap or in exactly one bowl.
        expect([...all(b.demo.heaps), ...b.demo.bowls.you, ...b.demo.bowls.pi].sort()).toEqual(all(st.start.heaps).sort())
        // A tap only ever lights up your take: the macaron the hand is on and every macaron above it.
        if (tapped) {
          expect(a.demo.turn).toBe('you')
          expect(b.demo.taking?.who).toBe('you')
          expect(b.hand).toBe(`h${b.demo.taking!.heap}c${b.demo.taking!.from}`)
          expect(b.demo.heaps).toBe(a.demo.heaps)
        }
        if (b.demo.heaps === a.demo.heaps) continue
        // The heaps changed: one real move, made by whoever's turn it was, and only once their take was lit.
        turns++
        const legal = moves(a.demo.heaps).filter(m => String(m) === String(b.demo.heaps))
        expect(legal, `${st.caption}: ${a.demo.heaps} -> ${b.demo.heaps}`).toHaveLength(1)
        const heap = heapOf(a.demo.heaps, b.demo.heaps), from = b.demo.heaps[heap], who = a.demo.turn
        expect(tapped).toBe(false)
        expect(a.demo.taking).toEqual({ heap, from, who })
        expect(b.demo.taking).toBeNull()
        const gone = takenIds(heap, from, a.demo.heaps[heap])
        expect(gone).toHaveLength(taken(a.demo.heaps, b.demo.heaps))
        expect(b.demo.batch).toEqual(gone)
        expect(b.demo.bowls[who]).toEqual([...a.demo.bowls[who], ...gone])
        if (who === 'pi') {
          // Ip plays a winning move when it has one, or the smallest move when it slips or has none.
          expect([String(piMove(a.demo.heaps, 0)), String(piMove(a.demo.heaps, 1))]).toContain(String(b.demo.heaps))
          // Ip says what it takes before it takes it.
          expect(a.demo.said).toBe(`Ip takes ${taken(a.demo.heaps, b.demo.heaps)} from heap ${heap + 1}.`)
        }
        // Turns alternate until someone takes the last macaron.
        expect(b.demo.turn).toBe(isEmpty(b.demo.heaps) ? who : who === 'you' ? 'pi' : 'you')
      }
      expect(turns, st.caption).toBeGreaterThanOrEqual(2)
    }
  })

  it('the win, and Ip’s dizzy face, come only when you take the last macaron', () => {
    for (const st of NIM_HOWTO) {
      for (const x of replay(st)) {
        expect(x.demo.won).toBe(isEmpty(x.demo.heaps))
        expect(x.demo.pi === 'dizzy').toBe(x.demo.won)
      }
    }
    const last = replay(NIM_HOWTO[1]).at(-1)!.demo
    expect(last.won).toBe(true)
    expect(last.said).toBe('You took the last macaron!')
    // The last macaron went into your bowl.
    expect(last.batch.length).toBeGreaterThan(0)
    expect(last.bowls.you.slice(-last.batch.length)).toEqual(last.batch)
  })

  it('every loop ends with the hand gone and nothing lit', () => {
    for (const st of NIM_HOWTO) {
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.taking).toBeNull()
    }
  })

  it('the first step takes several macarons with one tap, then Ip answers', () => {
    const shots = replay(NIM_HOWTO[0])
    expect(NIM_HOWTO[0].start.heaps).toEqual(MOVE_START)
    const first = shots.find(x => x.demo.taking)!.demo.taking!
    expect(first.who).toBe('you')
    expect(MOVE_START[first.heap] - first.from).toBeGreaterThan(1)
    const end = shots.at(-1)!.demo
    expect(end.bowls.pi.length).toBeGreaterThan(0)
    expect(end.turn).toBe('you')
    expect(NIM_HOWTO[1].start.heaps).toEqual(LAST_START)
  })

  it('each still frame is a moment the replay reaches', () => {
    for (const st of NIM_HOWTO) {
      const s = stillShot(st)
      const seen = replay(st).some(x => String(x.demo.heaps) === String(s.demo.heaps) && JSON.stringify(x.demo.bowls) === JSON.stringify(s.demo.bowls)
        && JSON.stringify(x.demo.taking) === JSON.stringify(s.demo.taking) && x.demo.won === s.demo.won && x.demo.said === s.demo.said && (s.hand === null || x.hand === s.hand))
      expect(seen, st.caption).toBe(true)
    }
  })

  it("won't write a demo that breaks the rules", () => {
    // Out of turn, from a macaron that isn't there, Ip first, or a move after the last macaron.
    expect(() => nimScript(duel([1, 2], '')).pi()).toThrow()
    expect(() => nimScript(duel([1, 2], '')).you(0, 1)).toThrow()
    expect(() => nimScript(duel([1, 2], '')).you(3, 0)).toThrow()
    expect(() => nimScript(duel([1, 2], '')).you(0, 0).you(1, 0)).toThrow()
    expect(() => nimScript(duel([1], '')).you(0, 0).pi()).toThrow()
  })
})
