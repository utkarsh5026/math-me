import { describe, expect, it } from 'vitest'
import { ctxOf, flood, generate, HEARTS, isForced, nbrs, opening, solve, type Level } from './mines'
import { bombsLeft, ctxOfRound, play, see, start, type Round } from './minesRound'
import { seeded } from './rng'

const LEVELS: Level[] = ['Easy', 'Medium', 'Hard']
const deal = (n: number) => generate(LEVELS[n % 3], n % 2 ? 'touch' : 'classic', seeded(n + 1))
const hidden = (r: Round) => [...r.k.keys()].filter(i => r.k[i] === -1)

describe('a round of Mines', () => {
  it('starts as the board is dealt', () => {
    const b = deal(2), r = start(b)
    expect([...r.k]).toEqual([...opening(b)]); expect(r.hearts).toBe(HEARTS); expect(bombsLeft(r)).toBe(b.total); expect(ctxOfRound(r)).toEqual(ctxOf(b)); expect(see(r).over).toBeNull()
  })

  it('is won by its own proof with every dig proved, no heart lost and every bomb flagged', () => {
    for (let n = 0; n < 9; n++) {
      const b = deal(n); let r = start(b), digs = 0
      for (const s of solve(b)!) for (const i of s.cells) if (r.k[i] === -1) { const d = play(r, { do: s.mine ? 'flag' : 'dig', i }); r = d.r; if (!s.mine) { digs++; expect(d.tell).toMatchObject({ k: 'open', from: i, lucky: false, streak: digs }) } }
      expect(r).toMatchObject({ phase: 'won', hearts: HEARTS, guesses: 0, streak: digs, best: digs, booms: [] }); expect(r.flags).toEqual(b.mines)
      // Nothing more can happen to it.
      expect(play(r, { do: 'dig', i: 0 })).toEqual({ r, tell: { k: 'no', i: 0 } })
    }
  })

  it('opens what the game floods, says whether it was proved, and never changes the round it was given', () => {
    const dice = seeded(8)
    for (let n = 0; n < 12; n++) {
      let r = start(deal(n))
      for (let t = 0; t < 25 && r.phase === 'play'; t++) {
        const h = hidden(r), i = h[Math.floor(dice() * h.length)], was = JSON.stringify([...r.k, r.flags, r.hearts]), k = new Int8Array(r.k), { r: next, tell } = play(r, { do: 'dig', i })
        expect(JSON.stringify([...r.k, r.flags, r.hearts])).toBe(was)
        if (r.b.mines[i]) { expect(tell).toEqual({ k: 'boom', i, lost: r.hearts === 1 }); expect(next).toMatchObject({ hearts: r.hearts - 1, streak: 0, best: r.best, booms: [...r.booms, i] }) }
        else {
          const lucky = !isForced(ctxOfRound(r), r.k, i, false), got = flood(r.b, k, i).map(([x]) => x)
          expect(tell).toMatchObject({ k: 'open', from: i, cells: got, lucky, streak: lucky ? 0 : r.streak + 1 }); expect([...next.k]).toEqual([...k]); expect(next.guesses).toBe(r.guesses + (lucky ? 1 : 0))
        }
        r = next
      }
      expect(r.phase === 'lost').toBe(r.hearts === 0); expect(bombsLeft(r)).toBe(r.b.total - r.booms.length - (r.phase === 'won' ? r.b.total - r.booms.length : 0))
    }
  })

  it('plants and pulls out flags, and never digs under one', () => {
    const r = start(deal(0)), i = hidden(r)[0], a = play(r, { do: 'flag', i }), z = play(a.r, { do: 'flag', i })
    expect(a.tell).toEqual({ k: 'flag', i }); expect(bombsLeft(a.r)).toBe(bombsLeft(r) - 1); expect(play(a.r, { do: 'dig', i }).tell.k).toBe('no')
    expect(z.tell).toEqual({ k: 'unflag', i }); expect(z.r.flags).toEqual(r.flags)
    const open = [...r.k.keys()].find(j => r.k[j] === 0)!
    for (const m of ['dig', 'flag', 'chord'] as const) expect(play(r, { do: m, i: m === 'chord' ? i : open })).toEqual({ r, tell: { k: 'no', i: m === 'chord' ? i : open } })
  })

  it('opens the rest round a finished number, or sets off the bomb a wrong flag left there', () => {
    let right = 0, wrong = 0
    for (let n = 0; n < 30 && (right < 3 || wrong < 3); n++) {
      const r = start(deal(n)), N = nbrs(r.b.w, r.b.h)
      for (const i of [...r.k.keys()].filter(j => r.k[j] === 0 && r.nums[j] > 0)) {
        const h = N[i].filter(j => r.k[j] === -1), bombs = h.filter(j => r.b.mines[j]), safe = h.filter(j => !r.b.mines[j]); if (!safe.length || !bombs.length) continue
        const mark = (cells: number[]) => cells.reduce((q, j) => play(q, { do: 'flag', i: j }).r, r)
        const good = play(mark(bombs), { do: 'chord', i }); expect(good.tell).toMatchObject({ k: 'open', from: i }); if (good.tell.k === 'open') expect(good.tell.cells).toEqual(expect.arrayContaining(safe)); right++
        const bad = play(mark([safe[0], ...bombs.slice(1)]), { do: 'chord', i }); expect(bad.tell).toEqual({ k: 'boom', i: bombs[0], lost: false }); wrong++
      }
    }
    expect(right).toBeGreaterThan(2); expect(wrong).toBeGreaterThan(2)
  })
})
