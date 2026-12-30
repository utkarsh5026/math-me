import { describe, expect, it } from 'vitest'
import { replay } from '../lib/howto'
import { allShut, fresh, generate, LEVELS, makeSolver, spend, tryPair, type Pair } from '../lib/keys'
import { DEMO_KEYS, DEMO_LOCKS, KEYS_HOWTO } from '../lib/keysHowto'
import { seeded } from '../lib/rng'
import { follow } from './KeysHowTo'
import { ARRIVES, H, KeysShow, OPENS, W, type Options, type Tell } from './keysShow'

// The show swings doors and throws keys about, but it decides nothing. These
// tests play it with no canvas and hold it against what the rules said.

const from = (i: number) => ({ x: i * 40, y: H })
const make = (o: Partial<Options> & { told?: Tell[] } = {}) => new KeysShow({ locks: [8, 10, 12], ...o, tell: e => o.told?.push(e) })
const run = (s: KeysShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
const count = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
const settle = (s: KeysShow) => { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(1 / 60) } }
/** Opens lock `l` with keys 0 and 1. */
const open = (s: KeysShow, l: number, left: number, stars = 0) => { s.select(l); s.pick([0], from); s.pick([0, 1], from); s.good(l, [], left, stars) }

describe('Keys: the show', () => {
  it('whole games, however fast they are played, end with every bolt where the rules say', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 150; seed++) {
      const rnd = seeded(seed), level = LEVELS[seed % 3], v = generate(level, rnd), told: Tell[] = [], s = make({ locks: v.locks, calm, told }), solver = makeSolver(v.keys, v.locks)
      let uses = fresh(v.keys), shut = allShut(v.locks), wrong = 0, right = 0
      s.select(0)
      while (shut.length) {
        if (rnd() < 0.5) run(s, rnd() * 1.5)
        const m = solver.solve(uses, shut)![0], free = v.keys.map((_, i) => i).filter(i => uses[i] > 0)
        let pair: Pair = m.pair
        // Now and then a pair that doesn't fit.
        const a = free[0], b = free[free.length - 1]
        if (rnd() < 0.4 && a < b && tryPair(v.keys, v.locks[m.lock], [a, b]) !== 'open') pair = [a, b]
        s.pick([], from); s.select(m.lock)
        s.pick([pair[0]], from); expect(s.held.map(h => h.i)).toEqual([pair[0]])
        if (rnd() < 0.3) run(s, 0.5)
        s.pick([...pair], from); expect(s.held.map(h => h.i)).toEqual([...pair]); expect(new Set(s.held.map(h => h.side)).size).toBe(2)
        if (pair !== m.pair) { wrong++; s.bad(m.lock, v.keys[a] + v.keys[b]); expect(s.open).toEqual(v.locks.map((_, l) => !shut.includes(l))); if (rnd() < 0.5) { settle(s); expect(s.pull).toEqual(s.open.map(Number)) } }
        else {
          right++; uses = spend(uses, pair); shut = shut.filter(l => l !== m.lock); s.good(m.lock, pair.filter(k => uses[k] === 0), shut.length, 2)
          // Right the moment it is made, and after everything has played.
          expect(s.open).toEqual(v.locks.map((_, l) => !shut.includes(l)))
          if (rnd() < 0.5) { settle(s); expect(s.pull).toEqual(s.open.map(Number)); expect(s.held).toEqual([]) }
        }
      }
      settle(s)
      expect(wrong + right).toBeGreaterThan(0); expect(s.pull).toEqual(v.locks.map(() => 1)); expect([s.door, s.walk, s.held.length]).toEqual([1, 1, 0]); expect(count(told, 'done')).toBe(1)
    }
  })

  it('a right pair: each part is told once, in order, and only a last use bends', () => {
    for (const worn of [[], [1]]) {
      const told: Tell[] = [], s = make({ told })
      s.select(0); s.pick([0], from); s.pick([0, 1], from); s.good(0, worn, 2)
      let bent = 0, other = 0
      while (s.busy) { s.update(1 / 60); bent = Math.max(bent, ...s.held.filter(h => h.i === 1).map(h => h.bend)); other = Math.max(other, ...s.held.filter(h => h.i === 0).map(h => h.bend)) }
      expect(told.map(e => e.k)).toEqual(['in', 'turn', 'bolt', ...(worn.length ? ['bend'] : [])]); expect(told[2]).toEqual({ k: 'bolt', n: 1 })
      expect([bent, other]).toEqual([worn.length, 0])
    }
  })

  it('a wrong pair jams, comes back out and moves no bolt for good; one out makes the bolt budge', () => {
    for (const [sum, budges] of [[9, true], [11, false], [5, false]] as const) {
      const told: Tell[] = [], s = make({ told }); let most = 0
      s.select(0); s.pick([0], from); s.pick([0, 1], from); s.bad(0, sum)
      while (s.busy) { s.update(1 / 60); most = Math.max(most, s.pull[0]) }
      expect(told.map(e => e.k)).toEqual(['jam', 'spit']); expect(most > 0.05).toBe(budges); expect(most).toBeLessThan(0.5)
      expect(s.pull[0]).toBeCloseTo(0); expect(s.open).toEqual([false, false, false]); expect(s.held).toEqual([])
    }
  })

  it('nothing says whether a pair is right until it is in the lock', () => {
    const A = make(), B = make(), look = (s: KeysShow) => JSON.stringify([s.held.map(h => [h.i, h.fly]), s.pull, s.bar, s.look, s.lean])
    for (const s of [A, B]) { run(s, 1); s.select(1); s.pick([0], from); run(s, 0.4); s.pick([0, 1], from) }
    A.good(1, [], 2); B.bad(1, 9)
    for (let t = 0; t < 0.15; t += 1 / 60) { A.update(1 / 60); B.update(1 / 60); expect(look(A)).toBe(look(B)) }
  })

  it('stuck: the bar drops once, stays, and taking the move back lifts it and shuts that bolt, even half way', () => {
    for (const calm of [false, true]) for (const wait of [0, 0.5, 0.95, 3]) {
      const told: Tell[] = [], s = make({ calm, told })
      open(s, 2, 2); s.stuck([1]); run(s, wait)
      if (wait === 3) { expect(s.bar).toBe(1); expect(count(told, 'bar')).toBe(1); expect(s.mood).toBe('scared') }
      s.takeBack(2); expect(s.open).toEqual([false, false, false]); settle(s)
      expect(s.bar).toBe(0); expect(s.pull).toEqual([0, 0, 0]); expect([count(told, 'lift'), count(told, 'slam')]).toEqual([1, 1])
    }
  })

  it('the last heart: every bolt slams shut, one after another, and then the door', () => {
    const told: Tell[] = [], s = make({ told })
    open(s, 0, 2); settle(s); told.length = 0
    s.select(1); s.pick([0], from); s.pick([0, 1], from); s.bad(1, 5, true); settle(s)
    expect(told.map(e => e.k)).toEqual(['jam', 'spit', 'back', 'slam', 'slam', 'slam', 'shut'])
    expect(s.pull).toEqual([0, 0, 0]); expect(s.open).toEqual([false, false, false])
  })

  it('from the wheel to the next door takes under 1.5 s, and a tap makes it far shorter', () => {
    expect(ARRIVES - OPENS).toBeLessThan(1.5)
    const time = (skip: boolean, calm: boolean) => {
      const told: Tell[] = [], s = make({ locks: [8, 10], told, calm }); s.sync([1]); open(s, 1, 0, 3)
      let t = 0; while (!count(told, 'done')) { if (skip && t > OPENS) s.skip(); s.update(1 / 60); t += 1 / 60; if (t > 5) throw new Error('never there') }
      for (const k of ['spin', 'swing', 'light', 'done'] as const) expect(count(told, k), k).toBe(1)
      expect(told).toContainEqual({ k: 'light', full: true })
      return t
    }
    expect(time(false, false)).toBeLessThan(2.6); expect(time(true, false)).toBeLessThan(1.3); expect(time(false, true)).toBeLessThan(2.4)
  })

  it('leaning turns round the door: a point on its face never moves, and with reduced motion there is no lean', () => {
    const cam = (s: KeysShow, z: number) => (s as unknown as { off: (z: number) => { x: number; y: number } }).off(z)
    const s = make(); s.tilt = { x: 5, y: -5 }; run(s, 3)
    expect(s.lean.x).toBeGreaterThan(40); expect(s.lean.y).toBeLessThan(-15); expect(s.lean.x).toBeLessThanOrEqual(58)
    expect(Math.hypot(cam(s, 0).x, cam(s, 0).y)).toBeCloseTo(0); for (const z of [16, 38]) expect(Math.hypot(cam(s, z).x, cam(s, z).y)).toBeLessThan(7)
    const c = make({ calm: true }); c.tilt = { x: 1, y: 1 }; c.select(1)
    for (let i = 0; i < 200; i++) { c.update(1 / 60); expect(c.lean).toEqual({ x: 0, y: 0 }) }
  })

  it('with reduced motion a still door rests, and any change paints it again', () => {
    const s = make({ calm: true }), paint = () => { (s as unknown as { dirty: boolean }).dirty = false }
    s.update(1 / 60); expect(s.resting).toBe(false); paint(); s.update(1 / 60); expect(s.resting).toBe(true)
    s.select(1); expect(s.resting).toBe(false); paint(); s.pick([2], from); expect(s.resting).toBe(false)
    expect(make().resting).toBe(false)
  })

  it('an open lock only knocks', () => {
    const told: Tell[] = [], s = make({ told }); open(s, 0, 2); settle(s); told.length = 0
    s.bump(); settle(s); expect(told).toEqual([{ k: 'bump' }]); expect(s.pull).toEqual([1, 0, 0])
  })

  it('every lock has a button inside the picture, big enough for a finger, and none on top of another', () => {
    for (const n of [2, 3, 4]) {
      const at = KeysShow.spots(n).map(q => ({ x: parseFloat(q.left) * W / 100, y: parseFloat(q.top) * H / 100, w: parseFloat(q.width) * W / 100, h: parseFloat(q.height) * H / 100 }))
      expect(at).toHaveLength(n)
      at.forEach((p, i) => {
        expect(p.x).toBeGreaterThan(0); expect(p.y).toBeGreaterThan(0); expect(p.x + p.w).toBeLessThan(W); expect(p.y + p.h).toBeLessThan(H); expect(Math.min(p.w, p.h)).toBeGreaterThan(48)
        for (const q of at.slice(i + 1)) expect(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true)
      })
    }
  })

  it('How to play, made in the show, ends where its script says', () => {
    for (const st of KEYS_HOWTO) {
      const s = make({ locks: DEMO_LOCKS }), shots = replay(st), wait = [...st.frames.map(f => f.ms), 0]
      s.sync(st.start.shut); s.select(st.start.up ? -1 : st.start.sel!)
      shots.forEach((x, k) => { if (k && x.demo !== shots[k - 1].demo) follow(s, shots[k - 1].demo, x.demo); run(s, wait[k] / 1000) })
      const end = shots.at(-1)!.demo
      expect(s.open, st.caption).toEqual(DEMO_LOCKS.map((_, l) => !end.shut.includes(l)))
      expect(s.held).toEqual([]); expect(s.sel).toBe(end.sel ?? -1); expect(s.walk).toBe(end.shut.length ? 0 : 1)
    }
    expect(DEMO_KEYS).toHaveLength(4)
  })
})
