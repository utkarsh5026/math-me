import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { BOGEYS, dartByLabel, DARTS, deal, hitAt, judge, LEVELS, SPECS, spotOf, type Dart, type Level } from '../lib/checkout'
import { CHECKOUT_HOWTO } from '../lib/checkoutHowto'
import { replay } from '../lib/howto'
import { HOUSE } from './checkoutHouse'
import { CheckoutShow, type Hit, type Options, type Tell } from './checkoutShow'

// The show flings darts, drops weights and shakes gates, but the rules decide
// how high the lift is and how a card ends. These tests play whole runs with
// no canvas and hold what is on the screen against src/lib/checkout.ts.

const hit = (d: Dart): Hit => { const [x, y] = spotOf(d); return { d, x, y } }
const at = (label: string) => hit(dartByLabel(label)!)
const show = (level: Level, card: number, told: Tell[] = [], o: Partial<Options> = {}) => new CheckoutShow({ level, card, quick: true, tell: e => told.push(e), ...o })
const run = (s: CheckoutShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
const count = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
const spent = (ds: readonly Dart[]) => ds.reduce((a, d) => a + d.v, 0)

describe('Checkout: the show', () => {
  it('whatever is thrown, however fast, the lift ends up where the rules say and each ending is told once', () => {
    const rnd = seeded(5), any = () => DARTS[Math.floor(rnd() * DARTS.length)]
    const ends = new Set<string>()
    for (const calm of [false, true]) for (const level of LEVELS) {
      const told: Tell[] = [], s = show(level, deal(level, 0, rnd), told, { calm, quick: rnd() < 0.5 })
      for (let k = 0; k < 70; k++) {
        told.length = 0
        const gap = rnd() < 0.5 ? 0.02 : rnd() * 1.2, ds: Dart[] = []
        let v = null
        while (!v) {
          const d = any()
          ds.push(d); v = s.throwAt(hit(d))
          // The state is right at once, before anything has moved.
          expect(v).toBe(judge(s.card, ds)); expect(s.left).toBe(s.card - spent(ds))
          run(s, gap)
          if (!v && rnd() < 0.3) { run(s, 1.5); expect(s.seen.h).toBeCloseTo(s.left, 6); expect(s.seen.stuck).toBe(ds.length); expect(s.seen.loads).toBe(ds.length) }
        }
        // Nothing more can be thrown at a card that has ended.
        expect(s.throwAt(at('1'))).toBeNull(); expect(s.darts).toHaveLength(ds.length)
        if (rnd() < 0.75) {
          run(s, 3)
          const home = v === 'par' || v === 'over', left = s.left
          // Home at the bottom with Pi out, or back up where the card began with every dart on the floor.
          expect(s.seen).toEqual({ h: expect.closeTo(home ? 0 : s.card, 6), loads: home ? ds.length - 1 : 0, stuck: home ? ds.length : 0, open: home ? 1 : 0, outside: home ? 1 : 0 })
          expect(count(told, 'stick')).toBe(ds.length); expect(count(told, 'weigh')).toBe(ds.length)
          expect(count(told, 'home')).toBe(home ? 1 : 0)
          expect(count(told, 'boing')).toBe(left < 0 ? 1 : 0)
          expect(count(told, 'locked')).toBe(v === 'bust' && left === 0 ? 2 : 0)
          expect(count(told, 'short')).toBe(v === 'bust' && left === 1 ? 1 : 0)
          expect(count(told, 'empty')).toBe(v === 'noout' ? 1 : 0)
          ends.add(home ? 'home' : left < 0 ? 'boing' : v === 'noout' ? 'empty' : left ? 'short' : 'locked')
        }
        s.next(deal(level, s.card, rnd))
        expect(s.left).toBe(s.card); expect(s.state).toBe('play')
        if (rnd() < 0.6) { run(s, 1.4); expect(s.seen).toEqual({ h: s.card, loads: 0, stuck: 0, open: 0, outside: 0 }) }
      }
    }
    expect(ends.size).toBeGreaterThanOrEqual(3)
  })

  it('tells the four ways to lose apart, and home at par from home over it', () => {
    const end = (card: number, ...labels: string[]) => { const told: Tell[] = [], s = show('Easy', card, told); labels.forEach(l => { s.throwAt(at(l)); run(s, 0.1) }); run(s, 2); return told.filter(e => ['home', 'boing', 'locked', 'short', 'empty'].includes(e.k)) }
    expect(end(32, 'T20')).toEqual([{ k: 'boing' }])
    expect(end(27, '20', '7')).toEqual([{ k: 'locked' }, { k: 'locked' }])
    expect(end(21, '20')).toEqual([{ k: 'short' }])
    expect(end(40, '5', '8', '7')).toEqual([{ k: 'empty' }])
    expect(end(52, '20', 'D16')).toEqual([{ k: 'home', par: true }])
    expect(end(36, '20', 'D8')).toEqual([{ k: 'home', par: false }])
  })

  it('has shown how a card ends before the page deals the next one', () => {
    // The page waits 1.4 s after a checkout at par and 2.6 s after anything else.
    for (const calm of [false, true]) for (const [card, labels, wait] of [[170, ['T20', 'T20', 'Bull'], 1.4], [40, ['D20'], 1.4], [36, ['20', 'D8'], 2.6], [32, ['T20'], 2.6], [27, ['20', '7'], 2.6], [21, ['20'], 2.6], [40, ['5', '8', '7'], 2.6]] as const) {
      const told: Tell[] = [], s = show('Easy', card, told, { calm })
      labels.forEach(l => { run(s, 0.05); s.throwAt(at(l)) })
      run(s, wait - 0.3)
      expect(told.some(e => ['home', 'boing', 'locked', 'short', 'empty'].includes(e.k)), `${card}`).toBe(true)
    }
  })

  it('a dart thrown while the lift is still on its way up is not lost', () => {
    for (const calm of [false, true]) {
      const s = show('Medium', 100, [], { calm })
      s.throwAt(at('T20')); s.throwAt(at('D20')); run(s, 1.4)
      s.next(90); s.throwAt(at('T18')); run(s, 2)
      expect(s.seen).toEqual({ h: 36, loads: 1, stuck: 1, open: 0, outside: 0 })
    }
  })

  it('gives nothing away on Medium and Hard, and on Easy only that a double would do', () => {
    for (const level of LEVELS) for (let card = SPECS[level].lo; card <= SPECS[level].hi; card += 7) {
      const s = show(level, card)
      run(s, 0.5)
      for (const d of DARTS) {
        const h = hit(d)
        s.aim(h)
        expect(s.outline).toBe(level === 'Easy' ? card - d.v : null)
      }
      expect(s.wants).toBe(level === 'Easy' && (card === 50 || (card <= 40 && card % 2 === 0)))
    }
    // Pi wears the same face over a score that can't be done as over one that can.
    const moods = (card: number) => { const s = show('Hard', card), out: string[] = []; for (let i = 0; i < 60; i++) { run(s, 0.2); out.push((s as unknown as { rider(p: object): { mood: string } }).rider(HOUSE.at(card, { cam: card } as never)).mood) } return out }
    for (const b of BOGEYS) expect(moods(b)).toEqual(moods(170))
  })

  it('a wrong claim only makes Pi stamp, and a right one sticks the lift where it is', () => {
    const told: Tell[] = [], a = show('Hard', 121, told)
    a.nope(); run(a, 2)
    expect(count(told, 'nope')).toBe(1); expect(a.state).toBe('play'); expect(a.seen.h).toBe(121)
    expect(a.throwAt(at('T20'))).toBeNull(); expect(a.left).toBe(61)
    const b = show('Hard', 169, (told.length = 0, told))
    b.prove(); run(b, 1)
    expect(count(told, 'proved')).toBe(1); expect(b.state).toBe('cant'); expect(b.seen.h).toBe(169)
    b.throwAt(at('20')); expect(b.darts).toHaveLength(0)
    b.next(100); run(b, 1); expect(b.state).toBe('play'); expect(b.seen.h).toBe(100)
  })

  it('letting go off the board keeps the dart', () => {
    const told: Tell[] = [], s = show('Easy', 40, told)
    expect(s.aim({ x: 110, y: 0 })).toBeNull(); s.off(); run(s, 1)
    expect(count(told, 'off')).toBe(1); expect(s.darts).toHaveLength(0)
  })

  it('a tap on a segment means that segment, at any size', () => {
    const b = HOUSE.board, s = show('Easy', 40)
    for (const w of [260, 358, 440]) for (const d of DARTS) {
      const [x, y] = spotOf(d), p = s.spot(((b.x + x * b.s) * w) / 360, ((b.y + y * b.s) * w) / 360, w)
      expect(hitAt(p.x, p.y)?.d).toBe(d)
    }
  })

  it('the gate, Pi and whoever waits are in the picture together near the bottom', () => {
    const v = { cam: 4, h: 4, max: 60, t: 0, dark: false, gasp: 0, pal: 0 }
    for (const p of [HOUSE.at(4, v), HOUSE.at(0, v), HOUSE.friend(v)]) { expect(p.y).toBeGreaterThan(40); expect(p.y).toBeLessThan(HOUSE.floor) }
  })

  it('plays How to play to the endings its script gives', () => {
    for (const step of CHECKOUT_HOWTO) {
      const d = replay(step).at(-1)!.demo, s = show(d.card >= SPECS.Hard.lo ? 'Hard' : 'Easy', d.card)
      d.darts.forEach(l => { s.throwAt(at(l)); run(s, 1.2) })
      if (d.verdict === 'proof') s.prove(); else expect(s.verdict).toBe(d.verdict)
      expect(s.state).toBe(d.verdict === 'proof' ? 'cant' : d.verdict ? 'done' : 'play')
    }
  })

  it('rests once everything has settled, but only with reduced motion', () => {
    const calm = show('Easy', 40, [], { calm: true }), lively = show('Easy', 40)
    run(calm, 3); run(lively, 3)
    expect(calm.resting).toBe(true); expect(lively.resting).toBe(false)
    calm.throwAt(at('20')); expect(calm.resting).toBe(false)
  })
})
