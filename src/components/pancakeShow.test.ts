import { beforeEach, describe, expect, it } from 'vitest'
import { flip, gaps, generate, generateOrder, LEVELS, solve, solveFor } from '../lib/pancakes'
import { PANCAKES_HOWTO } from '../lib/pancakesHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { PancakeShow, showHeight, type Options, type Tell } from './pancakeShow'

// The show throws, bends and squashes the pancakes, but the rules decide where
// they end up. These tests play whole stacks with no canvas and hold every
// pancake on screen against src/lib/pancakes.ts.

const up = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const deal = (seed: number) => { const l = LEVELS[seed % 3], b = generate(l, seeded(seed)); return { stack: b.stack, goal: up(b.stack.length), par: b.par } }
/** On Pi's spatula, as the 3D picture has it, or the flat picture's own throw. */
let seated = false
const make = (b: { stack: readonly number[]; goal: readonly number[]; par: number }, o: Partial<Options> & { told?: Tell[] } = {}) => {
  const s = new PancakeShow({ ...b, stars: n => (n <= b.par ? 3 : 1), quick: true, ...o, tell: e => o.told?.push(e) })
  if (seated) s.seat()
  return s
}
/** Where the front of place i is on the flat picture, a little to the right of its number. */
const placeSpot = (s: PancakeShow, w: number, i: number) => { const v = inside(s), n = s.stack.length, p = v.cam.px([0, 1.4, 0.2 + (n - i - 0.5) * v.T]); return { x: p.x + w * 0.09, y: p.y } }
interface Body { v: number; r: number; z: number; y: number; th: number; s: number; up: number; fl: unknown }
/** What is on screen (the show keeps it to itself, so look at it as data). */
const inside = (s: PancakeShow) => s as unknown as { body: Map<number, Body>; T: number; pi: { z: number; fl: unknown }; cam: { px(v: readonly number[]): { x: number; y: number } }; butter: unknown; run: number; zoom: number; lean: number; bits: { bits: unknown[] }; clock: { shake: number } }
const run = (s: PancakeShow, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.update(dt) }
function settle(s: PancakeShow, dt = 1 / 30) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(dt) } }
/** Every pancake lies flat in its place, the right way round the stack, with Pi on top. */
function lies(s: PancakeShow, stack: readonly number[], why: string) {
  // Give the wobble time to die away.
  settle(s); run(s, 4)
  expect(s.stack, why).toEqual(stack)
  const { body, T, pi } = inside(s)
  stack.forEach((v, j) => {
    const b = body.get(v)!
    expect(b.fl, why).toBeNull(); expect(b.th, why).toBe(0); expect(b.y, why).toBe(0)
    expect(b.z, `${why}: ${v}`).toBeCloseTo(0.2 + (stack.length - 1 - j) * T, 1)
  })
  expect(pi.z, why).toBeCloseTo(0.2 + stack.length * T, 1)
}

describe.each([['flat', false], ['on the flying spatula', true]])('Pancakes: the show, %s', (_, on) => {
  beforeEach(() => { seated = on })

  it('after every flip, the stack on screen is the one the rules say', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const b = deal(seed), rnd = seeded(seed * 31), told: Tell[] = [], s = make(b, { calm: seed % 4 === 0, quick: seed % 3 === 0, told })
      let stack = [...b.stack]
      if (seed % 2) lies(s, stack, `${seed}: start`)
      for (let m = 0; m < 6 && s.state === 'play'; m++) {
        const k = Math.floor(rnd() * stack.length)
        if (rnd() < 0.4) { s.lift(Math.floor(rnd() * stack.length)); run(s, rnd() * 0.3); if (rnd() < 0.5) s.lift(null) }
        settle(s); told.length = 0
        expect(s.go(k)).toBe(k > 0)
        if (k > 0) stack = flip(stack, k)
        // The state is right at once, before anything has moved.
        expect(s.stack).toEqual(stack)
        settle(s)
        const kinds = told.map(e => e.k), count = (x: Tell['k']) => kinds.filter(y => y === x).length
        expect(count('throw')).toBe(+(k > 0)); expect(count('slam')).toBe(+(k > 0)); expect(count('silly')).toBe(+(k === 0))
        if (m % 3 === 0) lies(s, stack, `${seed}: flip ${m}`)
      }
      lies(s, stack, `${seed}: end`)
    }
  })

  it('a flip never waits: flips and undos made in mid air all count, and it still comes to rest', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = deal(seed), rnd = seeded(seed), s = make(b, { quick: seed % 2 === 0, calm: seed % 5 === 0 }), hist: number[] = []
      let stack = [...b.stack]
      for (let m = 0; m < 14 && s.state === 'play'; m++) {
        if (rnd() < 0.25 && hist.length) { expect(s.undo()).toBe(true); stack = flip(stack, hist.pop()!) } else { const k = 1 + Math.floor(rnd() * (stack.length - 1)); s.go(k); hist.push(k); stack = flip(stack, k) }
        expect(s.stack).toEqual(stack); expect(s.hist).toEqual(hist)
        for (let i = rnd() * 25; i > 0; i--) { s.update(1 / 60); for (const p of inside(s).body.values()) expect(Number.isFinite(p.z) && p.z >= 0 && p.z < 12, `${p.z}`).toBe(true) }
      }
      lies(s, stack, `${seed}`)
    }
  })

  it('undo goes all the way back, and then there is nothing to undo', () => {
    const b = deal(4), s = make(b)
    for (const k of [2, 4, 1, 3]) { s.go(k); run(s, 0.1) }
    for (let i = 0; i < 4; i++) { expect(s.undo()).toBe(true); run(s, 0.05) }
    expect(s.undo()).toBe(false); lies(s, b.stack, 'back'); expect(s.hist).toEqual([])
  })

  it('a heavy lot is slower, dips the stack more and shakes the plate more than a light one', () => {
    const b = { stack: [1, 2, 9, 8, 7, 6, 5, 4, 3], goal: up(9), par: 9 }
    const [light, heavy] = [1, 8].map(k => {
      const s = make(b); let air = 0, shake = 0, squash = 0
      s.go(k)
      for (let i = 0; i < 240; i++) { s.update(1 / 60); const v = inside(s); if ([...v.body.values()].some(p => p.fl)) air++; shake = Math.max(shake, v.clock.shake); squash = Math.max(squash, [...v.body.values()].reduce((t, p) => t + p.s, 0)) }
      return { air, shake, squash }
    })
    expect(heavy.air).toBeGreaterThan(light.air * 1.3); expect(heavy.shake).toBeGreaterThan(light.shake * 2); expect(heavy.squash).toBeGreaterThan(light.squash)
  })

  it('serves a stack once, with butter for three stars and only syrup for fewer', () => {
    for (const stars of [3, 2, 1]) for (const calm of [false, true]) {
      const b = deal(7), told: Tell[] = [], s = make(b, { told, calm, stars: () => stars }), path = solve(b.stack)
      path.forEach((k, i) => { expect(s.state).toBe('play'); s.go(k); if (i % 2) run(s, 0.2) })
      expect(s.state).toBe('sorted'); expect(s.go(2)).toBe(false); expect(s.undo()).toBe(false); s.lift(3)
      settle(s); run(s, 1)
      const kinds = told.map(e => e.k), v = inside(s)
      for (const k of ['sorted', 'syrup', 'done'] as const) expect(kinds.filter(x => x === k), k).toHaveLength(1)
      expect(told.find(e => e.k === 'sorted')).toEqual({ k: 'sorted', best: stars === 3 })
      expect(kinds.includes('butter')).toBe(stars === 3 && !calm); expect(!!v.butter).toBe(stars === 3); expect(v.run).toBe(1)
      lies(s, up(b.stack.length), 'served')
    }
  })

  it('a perfect stack gets the whole party, in order; over par gets the roll call and syrup', () => {
    for (let seed = 1; seed <= 9; seed++) for (const best of [true, false]) {
      const b = seed % 3 ? deal(seed) : (() => { const o = generateOrder(seeded(seed)); return { stack: o.stack, goal: o.ticket, par: o.par } })()
      const told: Tell[] = [], s = make(b, { told, stars: () => (best ? 3 : 2) }), n = b.stack.length
      for (const k of solveFor(b.stack, b.goal)) s.go(k)
      while (!told.some(e => e.k === 'leap' || e.k === 'yum')) s.update(1 / 60)
      // In the leap the stack opens up, but never out of the order the player made.
      for (let i = 0; i < 90; i++) { s.update(1 / 60); const z = b.goal.map(v => inside(s).body.get(v)!.z); for (let j = 1; j < n; j++) expect(z[j - 1], `${seed}: ${j}`).toBeGreaterThan(z[j]) }
      settle(s)
      const kinds = told.map(e => e.k), nth = (k: 'count' | 'bop') => told.flatMap(e => (e.k === k ? [e.i] : [])), all = Array.from({ length: n }, (_, i) => i)
      expect(nth('count')).toEqual(all); expect(nth('bop')).toEqual(best ? all : [])
      expect(kinds.filter(k => ['leap', 'butter', 'yum', 'syrup', 'cherry', 'done'].includes(k))).toEqual(best ? ['leap', 'butter', 'syrup', 'cherry', 'done'] : ['yum', 'syrup', 'done'])
      expect(kinds.at(-1)).toBe('done')
      lies(s, b.goal, `${seed}: after the party`)
    }
  })

  it('the party is over in seven seconds or so', () => {
    for (const n of [5, 6, 7, 9]) {
      const s = make({ stack: flip(up(n), 1), goal: up(n), par: 1 }, {}); let t = 0
      s.go(1); while (s.busy) { s.update(1 / 60); t += 1 / 60 }
      expect(t).toBeLessThan(8)
    }
  })

  it('an order is served at its ticket, not at smallest on top', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const b = generateOrder(seeded(seed)), told: Tell[] = [], s = make({ stack: b.stack, goal: b.ticket, par: b.par }, { told })
      for (const k of solveFor(b.stack, b.ticket)) { expect(s.state).toBe('play'); s.go(k) }
      expect(s.state).toBe('sorted'); settle(s)
      expect(told.filter(e => e.k === 'sorted')).toHaveLength(1); lies(s, b.ticket, `${seed}`)
    }
  })

  it('worries once when par is used up, but not if that flip is taken back or finishes the stack', () => {
    const b = { ...deal(5), par: 2 }, spent = (go: (s: PancakeShow) => void) => { const told: Tell[] = [], s = make(b, { told }); go(s); settle(s); run(s, 1); return told.filter(e => e.k === 'spent').length }
    expect(spent(s => { s.go(2); s.go(4) })).toBe(1)
    expect(spent(s => { s.go(2); s.go(4); s.undo() })).toBe(0)
    expect(spent(s => { s.go(2) })).toBe(0)
  })

  it('tells when the biggest one is home on the plate, and only then', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = deal(seed), told: Tell[] = [], s = make(b, { told }), n = b.stack.length, k = 1 + (seed % (n - 1))
      s.go(k); settle(s)
      expect(told.some(e => e.k === 'home')).toBe(k === n - 1 && b.stack[0] === n)
    }
  })

  it('the spatula lifts the pressed one and all above it, and never the top one alone', () => {
    const b = deal(4), n = b.stack.length, told: Tell[] = [], s = make(b, { told }), rest = b.stack.map(v => inside(s).body.get(v)!.z)
    s.lift(0); run(s, 0.6); expect(told).toEqual([])
    for (let k = 1; k < n; k++) {
      s.lift(k); run(s, 1.2)
      b.stack.forEach((v, j) => { const d = inside(s).body.get(v)!.z - rest[j]; if (j <= k) expect(d, `${k}: ${j}`).toBeGreaterThan(0.2); else expect(Math.abs(d), `${k}: ${j}`).toBeLessThan(0.05) })
    }
    expect(told.map(e => e.k)).toEqual(['slide', ...Array<string>(n - 2).fill('slap')])
    s.lift(null); lies(s, b.stack, 'let go')
  })

  it('with reduced motion nothing turns, shakes, leans, zooms or flies about', () => {
    const b = deal(7), s = make(b, { calm: true })
    for (const k of solve(b.stack)) {
      s.go(k)
      for (let i = 0; i < 30; i++) { s.update(1 / 60); const v = inside(s); expect(v.lean).toBe(0); expect(v.clock.shake).toBe(0); expect(v.bits.bits).toHaveLength(0); expect(v.pi.fl).toBeNull(); for (const p of v.body.values()) { expect(p.th).toBe(0); expect(p.s).toBe(0) } }
    }
    run(s, 4); expect(s.resting).toBe(true)
  })

  it('How to play makes the flips its script says, and has landed before the next press', () => {
    for (const step of PANCAKES_HOWTO) {
      const n = step.start.stack.length, s = make({ stack: step.start.stack, goal: up(n), par: gaps(step.start.stack) }), shots = replay(step)
      step.frames.forEach((f, i) => {
        const d = shots[i + 1].demo, before = shots[i].demo
        if (d.flips > before.flips) { expect(inside(s).pi.fl, step.caption).toBeNull(); s.go(d.last!) } else s.lift(d.lift)
        expect(s.stack).toEqual(d.stack)
        run(s, f.ms / 1000)
      })
      expect(s.state).toBe(step.goal ? 'sorted' : 'play')
    }
  })
})

describe('Pancakes: the flat picture', () => {
  beforeEach(() => { seated = false })

  it('a tap means the pancake under it, and off the stack means none', () => {
    for (const w of [270, 358, 430]) for (let seed = 1; seed <= 9; seed++) {
      const b = deal(seed), n = b.stack.length, h = showHeight(w, n), s = make(b); s.frame(w, h)
      for (let i = 0; i < n; i++) { const p = placeSpot(s, w, i); expect(s.rowAt(p.x, p.y), `${n}: ${i}`).toBe(i) }
      expect(s.rowAt(w / 2, 4)).toBeNull(); expect(s.rowAt(w / 2, h - 1)).toBeNull()
      const j = b.stack.indexOf(1), { y } = placeSpot(s, w, j)
      expect(s.rowAt(2, y)).toBeNull(); expect(s.rowAt(w - 2, y)).toBeNull()
      // Pressing holds a gap open; the places under a finger stay where they were.
      s.lift(n - 1); run(s, 0.5); expect(s.rowAt(w / 2, y)).toBe(j)
    }
  })

  it('every stack fits the canvas with Pi on it, also while the spatula holds it up', () => {
    for (const n of [4, 5, 6, 7, 9]) {
      const s = make({ stack: up(n).reverse(), goal: up(n), par: 1 }), w = 358, h = showHeight(w, n), v = inside(s); s.frame(w, h)
      expect(v.cam.px([0, 0, v.pi.z + 1.3]).y).toBeGreaterThan(0); expect(v.cam.px([0, 2.2, 0.03]).y).toBeLessThan(h); expect(v.cam.px([2.2, 0, 0.2]).x).toBeLessThan(w)
      s.lift(n - 1); for (let i = 0; i < 60; i++) { s.update(1 / 60); expect(v.cam.px([0, 0, v.pi.z + 1.3]).y, `${n} lifted`).toBeGreaterThan(0) }
    }
  })
})
