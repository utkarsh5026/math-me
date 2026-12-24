import { describe, expect, it } from 'vitest'
import { seeded, type Rng } from './rng'
import { BEA, COINS, FUSS, LEVELS, meets, TWINS, type Wish } from './shopkeeper'
import {
  add, countOf, crowd, drawer, emptyTill, FIRST_DAY, GIVES, habit, HEARTS, LATE_KEY, luck, makeDay, minus, newcomers, offers, orders, PICKS, PIECES, plan, size,
  slip, specFor, stock, suits, TILL_COINS, tillOf, toCoins, TOOLS, toTill, ways, xpForRun, type Helper, type Order, type Till, type Turn,
} from './openLate'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const WISHES: (Wish | null)[] = [null, { k: 'count', n: 4 }, { k: 'count', n: 5, no: 2 }, BEA, FUSS, TWINS, { k: 'kinds', n: 4 }, { k: 'have', coin: 10, n: 2 }]
const someTill = (rng: Rng, most: number): Till => TILL_COINS.map(c => Math.floor(rng() * (c > 10 ? 2 : most)))

/** Every way to pay, by brute force: one coin at a time, never bigger than the last, checked with the shop's own `meets`. */
function brute({ change, wish }: Order, till: Till): string[] {
  const out: string[] = []
  const go = (left: number, got: number[], t: Till) => {
    if (left === 0) { if (meets(wish, got)) out.push(got.join()); return }
    TILL_COINS.forEach((c, k) => { if (t[k] > 0 && c <= left && c <= (got[got.length - 1] ?? Infinity)) go(left - c, [...got, c], t.map((n, j) => (j === k ? n - 1 : n))) })
  }
  go(change, [], till)
  return out.sort()
}
/** Whether everyone can be served, with no memory and no pruning. */
const servable = (q: readonly Order[], till: Till): boolean => q.length === 0 || ways(q[0], till).some(w => servable(q.slice(1), minus(till, w)))

describe('Open late: the till', () => {
  it('counts coins in and out', () => {
    const t = tillOf({ 1: 2, 5: 1 })
    expect(toCoins(t)).toEqual([5, 1, 1])
    expect(toTill([1, 5, 1])).toEqual(t)
    expect(size(t)).toBe(3)
    expect(countOf(add(t, 5), 5)).toBe(2)
    expect(countOf(add(t, 1, -1), 1)).toBe(1)
    expect(countOf(t, 7)).toBe(0)
    expect(minus(t, t)).toEqual(emptyTill())
    // The everyday coins are always drawn, a 50, 3 or 4 only on the days there is one.
    expect(drawer(t)).toEqual([1, 2, 5, 10, 20])
    expect(drawer(tillOf({ 3: 1, 50: 1 }))).toEqual([1, 2, 3, 5, 10, 20, 50])
  })

  it('checks a wish the way the shop does', () => {
    const rng = seeded(4)
    for (const w of WISHES) for (let k = 0; k < 60; k++) { const t = someTill(rng, 4); expect(suits(w, t), `${JSON.stringify(w)} ${t}`).toBe(meets(w, toCoins(t))) }
  })

  it('finds every way to serve an order, checked by brute force', () => {
    const rng = seeded(5)
    for (const wish of WISHES) for (let k = 0; k < 20; k++) {
      const o = { change: 3 + Math.floor(rng() * 32), wish }, t = someTill(rng, 4), all = ways(o, t)
      expect(all.map(w => toCoins(w).join()).sort(), `${JSON.stringify(o)} ${t}`).toEqual(brute(o, t))
      expect(ways(o, t, 4)).toEqual(all.filter(w => size(w) <= 4))
    }
  })
})

describe('Open late: planning the queue', () => {
  const q = orders(FIRST_DAY.queue)

  it('opens with a day that teaches the idea: spend the only 1 and the 3 can’t be made', () => {
    expect(q.map(o => o.change)).toEqual([6, 3, 7])
    expect(ways(q[0], FIRST_DAY.till).map(toCoins)).toEqual([[5, 1], [2, 2, 2]])
    expect(ways(q[1], minus(FIRST_DAY.till, toTill([5, 1])))).toEqual([])
    expect(plan(q, FIRST_DAY.till)!.map(toCoins)).toEqual([[2, 2, 2], [2, 1], [5, 2]])
    expect(habit(q, FIRST_DAY.till)).toBe(1)
    expect(luck(q, FIRST_DAY.till)).toBe(0.5)
  })

  it('finds a plan exactly when there is one, checked without memory', () => {
    const rng = seeded(6)
    let yes = 0
    for (let k = 0; k < 150; k++) {
      const queue = Array.from({ length: 3 }, (): Order => ({ change: 3 + Math.floor(rng() * 22), wish: WISHES[Math.floor(rng() * WISHES.length)] })), t = someTill(rng, 5), p = plan(queue, t)
      expect(p !== null).toBe(servable(queue, t))
      expect(luck(queue, t) > 0).toBe(p !== null)
      if (!p) continue
      yes++
      let left = t
      p.forEach((w, i) => { expect(sum(toCoins(w))).toBe(queue[i].change); expect(suits(queue[i].wish, w)).toBe(true); left = minus(left, w) })
      expect(left.every(n => n >= 0)).toBe(true)
    }
    expect(yes).toBeGreaterThan(5)
  })

  it('shows where a day slipped', () => {
    const t = FIRST_DAY.till, five = toTill([5, 1]), after = minus(t, five)
    expect(slip(q, [{ till: t, gave: five }, { till: after, gave: null }])).toEqual({ at: 0, yours: five, better: toTill([2, 2, 2]) })
    // Sent away while they could still be served: that was the slip itself.
    expect(slip(q, [{ till: t, gave: null }])).toEqual({ at: 0, yours: null, better: toTill([2, 2, 2]) })
    const good = plan(q, t)!
    let till = t
    const turns = good.map((gave): Turn => { const turn = { till, gave }; till = minus(till, gave); return turn })
    expect(slip(q, turns)).toBeNull()
    expect(slip([{ change: 3, wish: null }], [{ till: emptyTill(), gave: null }])).toBeNull()
  })

  it('names the real turning point, however a day is played', () => {
    const rng = seeded(8)
    for (let d = 2; d <= 7; d++) for (let k = 0; k < 6; k++) {
      const day = makeDay(d, rng), queue = orders(day.queue), turns: Turn[] = []
      let till = day.till
      for (const o of queue) {
        const all = ways(o, till), gave = all.length ? all[Math.floor(rng() * all.length)] : null
        turns.push({ till, gave })
        if (gave) till = minus(till, gave)
      }
      const s = slip(queue, turns)
      expect(s === null).toBe(turns.every(t => t.gave))
      if (!s) continue
      expect(plan(queue.slice(s.at + 1), minus(turns[s.at].till, s.better)) !== null).toBe(true)
      if (s.yours) expect(plan(queue.slice(s.at + 1), minus(turns[s.at].till, s.yours))).toBeNull()
    }
  })
})

describe('Open late: the days', () => {
  it('can always be served in full, and never by the fewest coins alone after day 1', () => {
    const rng = seeded(1)
    for (let d = 1; d <= 12; d++) for (let k = 0; k < 6; k++) {
      const helpers: Helper[] = k % 2 ? ['ones', 'three', 'tea'] : [], day = makeDay(d, rng, helpers), q = orders(day.queue), s = specFor(d)
      expect(day.day).toBe(d)
      expect(q).toHaveLength(s.people)
      expect(plan(q, day.till) !== null, `day ${d}`).toBe(true)
      expect(day.queue.filter(c => c.big)).toHaveLength(s.big ? 1 : 0)
      if (d > 1) { expect(habit(q, day.till)).toBeLessThan(q.length); expect(habit(q, stock(day.till, helpers))).toBeLessThan(q.length) }
      for (const c of day.queue) expect(crowd(d)).toContain(c.kind)
      for (const kind of newcomers(d)) expect(day.queue.some(c => c.kind === kind), `day ${d} ${kind}`).toBe(true)
    }
  })

  it('gets harder: days grow, and the chance of serving everyone without planning falls', () => {
    const rng = seeded(2)
    const mean = (d: number) => { let t = 0; for (let k = 0; k < 12; k++) { const x = makeDay(d, rng); t += luck(orders(x.queue), x.till) } return t / 12 }
    const at = [1, 3, 5, 8, 10].map(mean)
    for (let k = 1; k < at.length; k++) expect(at[k]).toBeLessThan(at[k - 1])
    expect(at[0]).toBeGreaterThan(0.3)
    expect(at[4]).toBeLessThan(0.02)
    for (let d = 2; d <= 10; d++) expect(specFor(d).people).toBeGreaterThanOrEqual(specFor(d - 1).people)
    expect(specFor(40)).toBe(specFor(10))
    expect(newcomers(40)).toEqual([])
  })

  it('settles for the closest day when nothing it deals will do', () => {
    // The same number every time: the same day is dealt again and again, in or out of the band.
    for (const x of [0, 0.35, 0.7]) for (const d of [2, 6]) {
      const day = makeDay(d, () => x)
      expect(plan(orders(day.queue), day.till) !== null).toBe(true)
    }
  })

  it('is the same for the same seed', () => {
    expect(makeDay(5, seeded(42))).toEqual(makeDay(5, seeded(42)))
  })
})

describe('Open late: helpers and score', () => {
  it('offers three different helpers, a tool among them, and a heart only after a perfect day with one lost', () => {
    for (let s = 1; s <= 40; s++) for (const hearts of [1, 2, HEARTS]) for (const perfect of [true, false]) {
      const three = offers(hearts, perfect, seeded(s))
      expect(new Set(three).size).toBe(3)
      expect(three.some(h => (TOOLS as readonly Helper[]).includes(h))).toBe(true)
      expect(three.includes('heart')).toBe(perfect && hearts < HEARTS)
    }
    expect(offers(HEARTS, true)).toHaveLength(3)
  })

  it('adds the coins helpers bring, and cuts a coin into the same amount', () => {
    expect(stock(FIRST_DAY.till, ['ones', 'three', 'tea'])).toEqual(add(add(FIRST_DAY.till, 1), 3))
    for (const xs of Object.values(GIVES)) for (const c of xs) expect(TILL_COINS).toContain(c)
    for (const [coin, xs] of Object.entries(PIECES)) { expect(sum(xs)).toBe(Number(coin)); for (const c of xs) expect(COINS).toContain(c) }
  })

  it('sits after the three shops, and pays for customers and perfect days', () => {
    expect(PICKS).toEqual([...LEVELS, 'Late'])
    expect(LATE_KEY).toBe('shop:late')
    expect(xpForRun(20, 4)).toBe(240)
    expect(xpForRun(0, 0)).toBe(0)
  })
})
