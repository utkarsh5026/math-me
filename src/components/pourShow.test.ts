import { describe, expect, it } from 'vitest'
import { movesFor, step, type Move } from '../lib/pour'
import { cafeStep, START } from '../lib/pourCafe'
import { POUR_HOWTO } from '../lib/pourHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { LAYS, W } from './pourArt'
import { homesFor, PourShow, type Options, type Tell } from './pourShow'

// The show pours, spills and spins, but src/lib/pour.ts decides what each jug
// holds. These tests play it with no canvas and hold every jug on screen
// against the rules, and count the water on its way between them.

const CAPS = [[3, 5], [4, 6], [7, 11], [2, 15], [6, 10, 15], [1, 9, 18]]
const make = (caps: readonly number[], o: Partial<Options> & { told?: Tell[] } = {}) => new PourShow({ caps, quick: true, dice: seeded(7), ...o, tell: e => o.told?.push(e) })
const run = (s: PourShow, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.update(dt) }
/** Runs until nothing pours any more, and says how long that took. */
function land(s: PourShow, dt = 1 / 60) { let t = 0; while (s.busy) { if (t > 20) throw new Error('it never lands'); s.update(dt); t += dt } return t }
const any = (rnd: () => number, caps: readonly number[], at: readonly number[]): [Move, number[]] => { const ok = movesFor(caps.length).flatMap(m => { const n = step(caps, at, m); return n ? [[m, n] as [Move, number[]]] : [] }); return ok[Math.floor(rnd() * ok.length)] }
const count = (told: Tell[], k: Tell['k']) => told.filter(e => e.k === k).length

describe('Pour: the show', () => {
  it('after every move, each jug shows exactly what the rules say and stands still', () => {
    for (const [i, caps] of CAPS.entries()) for (const calm of [false, true]) {
      const rnd = seeded(i + 3), told: Tell[] = [], s = make(caps, { calm, told })
      let at = caps.map(() => 0)
      for (let k = 0; k < 14; k++) {
        const [m, n] = any(rnd, caps, at)
        told.length = 0; s.play(m, n); at = n; land(s)
        expect(s.shown, `${caps} ${m.k}`).toEqual(at)
        expect(count(told, 'flow')).toBe(1)
      }
      // The last wobble dies away and it is exactly upright. (Idle jugs hop and yawn, so look for the moment.)
      let still = false
      for (let t = 0; t < 12 && !still; t += 1 / 60) { s.update(1 / 60); still = s.settled }
      expect(still, `${caps}`).toBe(true)
    }
  })
  it('never makes or loses a drop on the way from one jug to the other', () => {
    for (const caps of CAPS) {
      const big = caps.length - 1, s = make(caps), full = caps.map((c, i) => (i === big ? c : 0)), m = { k: 'pour', i: big, j: 0 } as const, n = step(caps, full, m)!
      s.play({ k: 'fill', i: big }, full); land(s); s.play(m, n)
      while (s.busy) { s.update(1 / 90); expect(s.water).toBeCloseTo(caps[big], 6) }
      expect(s.shown).toEqual(n)
    }
  })
  it('keeps up with fast hands: every move is played, and it is never more than a moment behind', () => {
    for (const [i, caps] of CAPS.entries()) {
      const rnd = seeded(i + 40), s = make(caps)
      let at = caps.map(() => 0)
      for (let k = 0; k < 30; k++) { const [m, n] = any(rnd, caps, at); s.play(m, n); at = n; expect(s.busy).toBeLessThanOrEqual(3); run(s, 0.05) }
      expect(land(s)).toBeLessThan(1.6); expect(s.shown).toEqual(at)
    }
  })
  it('takes about as long as it did before the water was real', () => {
    const s = make([3, 5])
    s.play({ k: 'fill', i: 1 }, [0, 5]); expect(land(s)).toBeLessThan(0.95)
    s.play({ k: 'pour', i: 1 }, [3, 2]); expect(land(s)).toBeLessThan(0.95)
    s.play({ k: 'empty', i: 0 }, [0, 2]); expect(land(s)).toBeLessThan(0.95)
  })
  it('winces at a move the rules refuse, and nothing changes', () => {
    const told: Tell[] = [], s = make([3, 5], { told, s: [3, 1] })
    s.select(0); s.no(0); s.select(null); run(s, 1)
    expect(told.map(e => e.k)).toEqual(['lift', 'no', 'down']); expect(s.shown).toEqual([3, 1]); expect(s.busy).toBe(0)
  })
  it('a jug can be carried about and put back without spilling', () => {
    const s = make([3, 5], { s: [2, 5] })
    s.select(0)
    for (let k = 0; k < 40; k++) { s.carry(0, 106 + k * 5, 200 - k * 3); s.update(1 / 60) }
    s.letGo(); s.select(null); run(s, 3)
    expect(s.shown).toEqual([2, 5])
  })
  it('celebrates once, and only when the last drop has landed', () => {
    for (const calm of [false, true]) for (const [i, stars] of [[1, 3], [1, 1], [-1, 3]] as const) {
      const told: Tell[] = [], s = make([3, 5], { calm, told, s: [0, 5] })
      s.play({ k: 'pour', i: 1 }, [3, 2]); s.win(i, stars)
      run(s, 0.1); expect(count(told, 'win')).toBe(0)
      land(s); run(s, 4)
      expect(told.filter(e => e.k === 'win')).toEqual([{ k: 'win', stars }]); expect(s.shown).toEqual([3, 2])
    }
  })
  it('drops new jugs in, one after another, and empties them for a restart', () => {
    const told: Tell[] = [], s = make([3, 5], { told, quick: false })
    run(s, 2); expect(told.filter(e => e.k === 'deal')).toHaveLength(2)
    s.play({ k: 'fill', i: 0 }, [3, 0]); land(s); s.clearJugs(); expect(s.shown).toEqual([0, 0])
    s.deal([6, 10, 15]); run(s, 2); expect(told.filter(e => e.k === 'deal')).toHaveLength(5); expect(s.shown).toEqual([0, 0, 0])
    // A move made while they still fall is played all the same.
    s.deal([4, 6]); s.play({ k: 'fill', i: 1 }, [0, 6]); land(s); expect(s.shown).toEqual([0, 6])
  })
  it('stands every jug inside the picture and clear of the others', () => {
    for (const l of Object.values(LAYS)) for (const caps of CAPS) {
      const h = homesFor(caps, l)
      h.forEach((a, i) => { expect(a.x - a.w / 2).toBeGreaterThan(8); expect(a.x + a.w / 2).toBeLessThan(W - 8); expect(a.h).toBeLessThanOrEqual(l.tall + 1e-9); expect(a.h / caps[i]).toBeCloseTo(h[0].h / caps[0], 9); if (i) expect(a.x - a.w / 2 - h[i - 1].x - h[i - 1].w / 2).toBeGreaterThan(20) })
    }
  })
})

describe('Pour: the Café', () => {
  it('pours an order into the cup and rings once', () => {
    for (const calm of [false, true]) {
      const told: Tell[] = [], s = make([3, 5], { calm, told, scene: 'cafe', lay: LAYS.mid, s: [3, 5] }), n = cafeStep({ caps: [3, 5], orders: [5] }, { ...START, s: [3, 5] }, { k: 'serve', i: 1 })!
      s.order('5 L'); s.shine([false, true]); run(s, 0.5)
      s.play({ k: 'serve', i: 1 }, n.s); s.order(null); land(s); run(s, 2)
      expect(s.shown).toEqual([3, 0]); expect(count(told, 'served')).toBe(1); expect(told.find(e => e.k === 'flow')).toMatchObject({ how: 'serve', f0: 1, f1: 0 })
    }
  })
})

describe('Pour: the cellar', () => {
  const nose = 8, cellar = (o: Partial<Options> & { told?: Tell[] } = {}) => { const s = make([3, 5], { cellar: true, ...o }); s.cellar({ used: 0, size: 2, water: 0, nose }, 'now'); return s }
  it('drips into the bucket, then floods, then lets Pi bail', () => {
    for (const calm of [false, true]) {
      const told: Tell[] = [], s = cellar({ told, calm })
      s.cellar({ used: 1, size: 2, water: 0, nose }, 'drip'); s.cellar({ used: 2, size: 2, water: 0, nose }, 'drip'); s.cellar({ used: 3, size: 2, water: 1, nose }, 'drip'); run(s, 2)
      expect(told.map(e => e.k)).toEqual(['drip', 'drip', 'rise']); expect(told[2]).toEqual({ k: 'rise', left: 7 })
      s.cellar({ used: 3, size: 2, water: 0, nose }, 'bail'); s.bucket(4); run(s, 1); expect(count(told, 'bail')).toBe(1); expect(count(told, 'nose')).toBe(0)
    }
  })
  it('floats Pi out once at the nose, however it got there, and a new run starts dry', () => {
    for (const how of ['drip', 'rise'] as const) for (const calm of [false, true]) {
      const told: Tell[] = [], s = cellar({ told, calm })
      s.cellar({ used: 3, size: 2, water: nose, nose }, how); s.cellar({ used: 4, size: 2, water: nose, nose }, how); run(s, 5)
      expect(count(told, 'nose')).toBe(1); expect(count(told, 'out')).toBe(1)
      s.cellar({ used: 0, size: 2, water: 0, nose }, 'now'); run(s, 4); expect(count(told, 'out')).toBe(1)
    }
  })
  it('tells the storm once, when it comes', () => { const told: Tell[] = [], s = cellar({ told }); s.weather(true); run(s, 3); expect(count(told, 'storm')).toBe(1) })
})

describe("Pour: the show in How to play", () => {
  it('ends every demo on the amounts its script says', () => {
    for (const st of POUR_HOWTO) for (const calm of [false, true]) {
      const s = make(st.caps, { calm, lay: LAYS.small }), shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1].demo, b = shots[k].demo
        if (String(a.s) !== String(b.s)) s.play(movesFor(st.caps.length).find(m => String(step(st.caps, a.s, m)) === String(b.s))!, b.s)
        run(s, (st.frames[k - 1].ms) / 1000)
      }
      land(s); expect(s.shown, st.caption).toEqual(shots.at(-1)!.demo.s)
    }
  })
})
