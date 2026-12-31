import { describe, expect, it } from 'vitest'
import { darkBoard, deal, goodnight, isDark, litCount, par, press, scramble, SIZES, solve, windDown } from '../lib/glow'
import { GLOW_HOWTO } from '../lib/glowHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { petOf, PLACES } from './glowArt'
import { FACE, GlowShow, seenAt, type Options, type Tell } from './glowShow'

// The show moves sleepers and lamps about, but it decides nothing. These tests
// play it with no canvas and hold it against the rules in src/lib/glow.ts.

const make = (n: number, board: readonly number[], o: Partial<Options> & { told?: Tell[] } = {}) => new GlowShow({ place: 'town', n, board, quick: true, ...o, tell: e => o.told?.push(e) })
const run = (s: GlowShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
/** Everyone is as awake as the board says, holds themselves that way, and no change is still on its way. */
function matches(s: GlowShow, board: readonly number[], why: string) {
  run(s, 2.2)
  s.lamps.forEach((l, i) => { expect([l.on, l.due], `${why}, window ${i}`).toEqual([board[i], 0]); expect(l.lit, why).toBe(board[i]); expect(Math.abs(l.up - board[i]), why).toBeLessThan(0.05) })
}
/** Everything that is on screen, as data. */
const picture = (s: GlowShow) => JSON.stringify([s.lamps, ...['soloAt', 'solo', 'moth', 'pulses', 'lean', 'bits'].map(k => (s as unknown as Record<string, unknown>)[k])])
const one = (n: number, pos: number) => darkBoard(n).map((_, i) => (i === pos ? 1 : 0))
/** Plays a board out by the solver and hands the ending over as the page does. */
function finish(s: GlowShow, start: number[], n: number, full = true) {
  let b = start
  const odd = darkBoard(n)
  for (const p of solve(start, n)!) { b = press(b, n, p)!; odd[p] ^= 1; s.tap(p, b); run(s, 0.1) }
  const { notes, rest } = goodnight(odd, n)
  s.solve({ counted: notes.map(x => x.pos), rest, wave: windDown, full })
  return rest
}

describe('Glow: the show', () => {
  it('however fast you tap, everybody ends as the rules say', () => {
    const rnd = seeded(3)
    for (const calm of [false, true]) for (const n of SIZES) for (let g = 0; g < 5; g++) {
      let b = deal(rnd, n)
      const s = make(n, b, { calm, place: PLACES[g % 3] })
      for (let k = 0; k < 40; k++) { const p = Math.floor(rnd() * n * n); b = press(b, n, p)!; s.tap(p, b); if (rnd() < 0.5) run(s, rnd() * 0.25) }
      matches(s, b, `${n}, ${calm}`)
    }
  })

  it('a second tap in the middle of the first takes it back, and so does a restart', () => {
    const rnd = seeded(8), b = scramble(rnd, 4)
    for (const wait of [0, 0.03, 0.1, 0.18]) { const s = make(4, b); s.tap(5, press(b, 4, 5)!); run(s, wait); s.tap(5, b); matches(s, b, `after ${wait}`) }
    for (let g = 0; g < 40; g++) {
      const n = SIZES[g % 3], start = deal(rnd, n), s = make(n, start)
      let now = start
      for (let k = 0; k < 14; k++) { if (rnd() < 0.25) { now = start; s.set(now) } else { const p = Math.floor(rnd() * n * n); now = press(now, n, p)!; s.tap(p, now) } if (rnd() < 0.7) run(s, rnd() * 0.2) }
      matches(s, now, `restart ${g}`)
    }
  })

  it('one left awake looks round at any size and place, and nothing else sets it off', () => {
    const alone = (s: GlowShow) => (s as unknown as { soloAt: number }).soloAt >= 0
    for (const n of SIZES) for (let i = 0; i < n * n; i++) { const s = make(n, one(n, i)); run(s, 0.4); expect(alone(s)).toBe(false); run(s, 0.3); expect(alone(s), `${n}, ${i}`).toBe(true) }
    const rnd = seeded(4)
    for (let k = 0; k < 120; k++) { const n = SIZES[k % 3], b = deal(rnd, n); if (litCount(b) === 1) continue; const s = make(n, b); run(s, 1.2); expect(alone(s)).toBe(false) }
    const s = make(3, darkBoard(3)); run(s, 1.2); expect(alone(s)).toBe(false)
  })

  it('one left awake says nothing about how near the end is, because it never is', () => {
    // The last tap always puts at least three to sleep, so one left is a long way off, or can't be done at all.
    const left = (n: number) => darkBoard(n).map((_, i) => par(one(n, i), n))
    expect(Math.min(...left(3).map(Number))).toBe(4)
    expect(left(4).every(p => p === null)).toBe(true)
    const five = left(5).filter(p => p !== null)
    expect(five).toHaveLength(5); expect(Math.min(...five.map(Number))).toBe(11)
  })

  it('those who turn over in their sleep stay asleep', () => {
    const s = make(5, one(5, 12))
    for (let f = 0; f < 900; f++) { s.update(1 / 60); for (const l of s.lamps) if (l.i !== 12) { expect(l.up).toBeLessThan(0.02); expect(l.lit).toBe(0) } }
  })

  it('knows the board and nothing else: two games on the same board look the same, whatever led there', () => {
    const rnd = seeded(5)
    for (let k = 0; k < 12; k++) {
      const n = SIZES[k % 3], b = deal(rnd, n), A = make(n, b), B = make(n, b), p = Math.floor(rnd() * n * n)
      run(A, 1); run(B, 1); A.tap(p, press(b, n, p)!); B.tap(p, press(b, n, p)!)
      for (let f = 0; f < 90; f++) { A.update(1 / 60); B.update(1 / 60) }
      expect(picture(A)).toBe(picture(B))
    }
    // What it is made with has no room for par, a best tap, or whether the board can be cleared.
    expect(Object.keys(make(3, one(3, 4)).o).sort()).toEqual(['board', 'calm', 'n', 'place', 'quick', 'tell'])
  })

  it('at the end everybody is asleep, the place is shown once, and it is over in time', () => {
    const rnd = seeded(6)
    for (const calm of [false, true]) for (const n of SIZES) for (const full of [true, false]) {
      const told: Tell[] = [], b = scramble(rnd, n), s = make(n, b, { calm, told, place: PLACES[n - 3] }), rest = finish(s, b, n, full)
      expect(s.pull).toBe(0)
      run(s, FACE + seenAt(rest) + 0.05)
      expect(s.pull, `${n}, ${calm}`).toBe(1); expect(told.filter(e => e === 'place')).toHaveLength(1)
      run(s, 1.4)
      expect(s.busy).toBe(false); expect(s.lamps.every(l => !l.on && l.lit === 0 && l.proud === 0 && l.pulse <= 0)).toBe(true)
      s.set(b); expect([s.pull, s.over]).toEqual([0, false]); matches(s, b, 'the same board again')
    }
  })

  it('in the good-job wave every face winks, and none does while the board is played', () => {
    const b = scramble(seeded(7), 5), s = make(5, b), winked = new Set<number>()
    run(s, 3); expect(s.lamps.some(l => l.proud > 0)).toBe(false)
    finish(s, b, 5)
    for (let f = 0; f < 300; f++) { s.update(1 / 60); for (const l of s.lamps) if (l.proud > 0) winked.add(l.i) }
    expect(winked.size).toBe(25)
  })

  it('a right "Can\'t be done" is cheered, and nobody is put to sleep for it', () => {
    const rnd = seeded(9)
    let b = deal(rnd, 4)
    while (par(b, 4) !== null) b = deal(rnd, 4)
    const s = make(4, b); s.cheer(windDown); run(s, 0.5); expect(s.lamps.some(l => l.proud > 0)).toBe(true)
    run(s, 3); expect(s.pull).toBe(0); matches(s, b, 'after the cheer')
  })

  it('plays every demo of How to play to the board it shows, and keeps the place for the game', () => {
    for (const calm of [false, true]) for (const st of GLOW_HOWTO) {
      const s = make(st.n, st.start.b, { calm })
      replay(st).forEach((x, k, all) => {
        if (k && x.demo.b !== all[k - 1].demo.b) s.tap(x.demo.last!, x.demo.b)
        if (x.demo.solved && !s.over) s.solve({ counted: [], rest: 0, wave: windDown, full: true, reveal: false })
        run(s, 0.4)
      })
      const end = replay(st).at(-1)!.demo.b
      expect(s.over).toBe(isDark(end)); expect(s.pull).toBe(0); matches(s, end, st.caption)
    }
  })

  it('with reduced motion a still board is not painted again, and every change is', () => {
    const b = scramble(seeded(2), 3), s = make(3, b, { calm: true }), painted = () => { Object.assign(s, { fresh: false, aimed: s.aim }) }
    run(s, 0.5); expect(s.resting).toBe(false); painted(); expect(s.resting).toBe(true)
    s.tap(4, press(b, 3, 4)!); expect(s.resting).toBe(false); s.update(1 / 60); painted(); expect(s.resting).toBe(true)
    s.aim = 2; expect(s.resting).toBe(false); painted(); s.set(b); expect(s.resting).toBe(false)
  })

  it('gives every window on a board somebody of its own', () => {
    for (const n of SIZES) expect(new Set(darkBoard(n).map((_, i) => JSON.stringify(petOf(i)))).size).toBe(n * n)
  })

  it('lays a button over every window', () => {
    for (const n of SIZES) { const at = GlowShow.spots(n); expect(at).toHaveLength(n * n); expect(new Set(at.map(p => p.left + p.top)).size).toBe(n * n); at.forEach((p, i) => { const s = make(n, darkBoard(n)), l = s.lamps[i]; expect((parseFloat(p.left) + parseFloat(p.width) / 2) * 3.6).toBeCloseTo(l.x, 6); expect((parseFloat(p.top) + parseFloat(p.height) / 2) * 3.6).toBeCloseTo(l.y, 6) }) }
  })
})
