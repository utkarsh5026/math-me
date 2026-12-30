import { describe, expect, it } from 'vitest'
import { replay, LEAD_MS } from '../lib/howto'
import { deal, heapOf, isCold, isEmpty, LEVEL, LEVELS, moves, piMove } from '../lib/nim'
import { NIM_HOWTO } from '../lib/nimHowto'
import { seeded } from '../lib/rng'
import type { PiFace, Sweet } from './nimArt'
import { NimShow, type Options, type Tell } from './nimShow'

// The table throws, squashes and eats the sweets, but the rules decide who
// took what and who won. These tests play whole duels with no canvas and hold
// everything on the table against src/lib/nim.ts.

const DT = 1 / 60
/** What the show keeps to itself, looked at as data. */
const inside = (s: NimShow) => s as unknown as { face: PiFace; eye: { x: number; y: number } | null; look: { x: number; y: number }; clock: { shake: number; busy: boolean; hurry: boolean }; bits: { busy: boolean } }
const make = (heaps: readonly number[], o: Partial<Options> = {}) => { const told: Tell[] = []; return { told, s: new NimShow({ heaps, first: 'you', slip: 0, ...o, tell: e => told.push(e) }) } }
const run = (s: NimShow, sec: number) => { for (let t = 0; t < sec; t += DT) s.update(DT) }
const until = (s: NimShow, ok: () => boolean, max = 12) => { let t = 0; while (!ok()) { if (t > max) throw new Error('it never comes'); s.update(DT); t += DT } return t }
const kinds = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
const took = (told: readonly Tell[]) => told.filter(e => e.k === 'took')

/** Every sweet is where the rules say: on its plate from the bottom up, or lying in a bowl. */
function stands(s: NimShow, heaps: readonly number[], why = '') {
  expect(s.left, why).toEqual(heaps)
  for (const q of s.sweets) {
    expect(q.at, `${why} ${q.h}-${q.i}`).toBe(q.i < heaps[q.h] ? 'heap' : 'bowl')
    if (q.at === 'heap') { const p = s.spot(q.h, q.i); expect(Math.hypot(q.x - p.x, q.y - p.y), why).toBeLessThan(0.01) }
  }
}
const anyMove = (heaps: readonly number[], rng: () => number) => { const m = moves(heaps), to = m[Math.floor(rng() * m.length)], h = heapOf(heaps, to); return { h, i: to[h] } }

describe("Nim's table", () => {
  it('plays whole duels the way the rules do, with and without motion', () => {
    for (let g = 0; g < 90; g++) {
      const rng = seeded(g + 1), level = LEVELS[g % 3], tricky = g % 5 === 0, start = deal(level, tricky, rng), calm = g % 2 === 0
      const { s, told } = make(start, { calm, first: tricky ? null : 'you', slip: LEVEL[level].slip, rng: seeded(g + 500) }), mirror = seeded(g + 500)
      let heaps: readonly number[] = start, who = 'you'
      if (tricky) { expect(s.tap(0, 0)).toBe('wait'); expect(s.left).toEqual(start); s.start('pi'); who = 'pi' } else run(s, 1)
      for (;;) {
        if (who === 'you') { const m = anyMove(heaps, rng); heaps = heaps.map((n, j) => (j === m.h ? m.i : n)); expect(s.tap(m.h, m.i)).toBe('took'); expect(s.left).toEqual(heaps) }
        else { heaps = piMove(heaps, LEVEL[level].slip, mirror)!; const n = took(told).length; until(s, () => took(told).length > n); expect(s.left).toEqual(heaps) }
        const last = took(told).at(-1)!
        expect(last).toMatchObject({ who, left: heaps, over: isEmpty(heaps) })
        if (isEmpty(heaps)) break
        if (who === 'pi') { until(s, () => s.stage === 'you'); stands(s, heaps, `${g}`) }
        who = who === 'you' ? 'pi' : 'you'
      }
      expect(s.won).toBe(who)
      until(s, () => kinds(told, 'done') > 0); run(s, 2)
      for (const k of ['last', 'done'] as const) expect(kinds(told, k), k).toBe(1)
      // All but the last sweet lie in the bowl of whoever took them; the last one is eaten.
      const by = { you: 0, pi: 0 }; for (const e of took(told)) if (e.k === 'took') by[e.who] += e.n
      by[who as 'you' | 'pi']--
      for (const w of ['you', 'pi'] as const) expect(s.sweets.filter(q => q.at === 'bowl' && q.who === w)).toHaveLength(by[w])
      expect(s.sweets.filter(q => q.at === 'gone')).toHaveLength(1)
      expect(kinds(told, 'land')).toBe(s.sweets.length - 1)
      if (calm) { expect(inside(s).clock.shake).toBe(0); expect(inside(s).bits.busy).toBe(false); expect(s.resting).toBe(true) }
    }
  })

  it('takes a tap before the deal has landed', () => {
    const { s } = make([3, 5, 7])
    run(s, 0.05); expect(s.tap(1, 2)).toBe('took'); until(s, () => s.stage === 'you'); stands(s, s.left)
  })

  it('keeps a tap made while Pi reaches, and plays it as soon as Pi has taken', () => {
    const { s, told } = make([1, 5, 5]) // you leave 1 2 5, Pi leaves 1 2 3
    s.tap(1, 2); until(s, () => s.stage === 'aim')
    expect(s.tap(2, 1)).toBe('kept'); expect(s.left).toEqual([1, 2, 5])
    const t = until(s, () => took(told).length === 3)
    expect(t).toBeLessThan(0.6)
    expect(took(told).map(e => e.k === 'took' && e.left)).toEqual([[1, 2, 5], [1, 2, 3], [1, 2, 1]])
    until(s, () => s.stage === 'you'); stands(s, s.left)
  })

  it('a kept tap on a sweet Pi took rattles the plate and costs nothing', () => {
    const { s, told } = make([1, 5, 5])
    s.tap(1, 2); until(s, () => s.stage === 'aim'); s.tap(2, 4)
    until(s, () => s.stage === 'you'); run(s, 1)
    expect(kinds(told, 'bump')).toBe(1); stands(s, [1, 2, 3])
  })

  it('answers every tap that can’t be played, and changes nothing', () => {
    const { s, told } = make([1, 5, 5]); run(s, 1)
    s.tap(0, 0); until(s, () => s.stage === 'think')
    const was = [...s.left]
    expect(s.tap(1, 0)).toBe('wait'); expect(kinds(told, 'wait')).toBe(1); expect(s.left).toEqual(was)
    until(s, () => s.stage === 'you')
    const now = [...s.left], n = took(told).length
    expect(s.tap(0, 0)).toBe('empty'); expect(kinds(told, 'bump')).toBe(1); run(s, 1); stands(s, now); expect(took(told)).toHaveLength(n)
  })

  it('mashing everywhere never breaks a duel', () => {
    for (let g = 0; g < 40; g++) {
      const rng = seeded(g + 9), { s, told } = make(deal('Hard', false, rng))
      let t = 0
      while (!kinds(told, 'done')) { if (t++ > 6000) throw new Error('stuck'); if (rng() < 0.3) s.tap(Math.floor(rng() * 4), Math.floor(rng() * 3)); if (rng() < 0.05) s.skip(); s.update(DT) }
      // Turns alternate, and every one of them is a legal move.
      const all = took(told); let heaps: readonly number[] = s.sweets.reduce((a, q) => { a[q.h]++; return a }, [0, 0, 0, 0])
      all.forEach((e, k) => { if (e.k !== 'took') return; expect(e.who).toBe(k % 2 ? 'pi' : 'you'); expect(moves(heaps).map(String)).toContain(String(e.left)); heaps = e.left })
      expect(isEmpty(heaps)).toBe(true); expect(kinds(told, 'done')).toBe(1)
    }
  })

  it('Pi’s face is true: worried exactly when the rules say so', () => {
    for (let g = 0; g < 60; g++) {
      const rng = seeded(g + 40), { s, told } = make(deal('Hard', false, rng), { calm: g % 2 === 0, slip: 0.4, rng })
      while (!s.won) {
        const m = anyMove(s.left, rng), gulps = kinds(told, 'gulp')
        s.tap(m.h, m.i); if (s.won) break
        const lost = isCold(s.left)
        until(s, () => s.stage === 'aim')
        expect(kinds(told, 'gulp') - gulps).toBe(lost ? 1 : 0); expect(inside(s).face).toBe(lost ? 'fret' : 'think')
        until(s, () => s.stage !== 'aim'); if (s.won) break
        expect(inside(s).face).toBe(isCold(s.left) ? 'ok' : 'fret')
      }
    }
  })

  it('Pi never reacts to where your finger is, nor looks at its pick early', () => {
    const a = make([3, 5, 7]), b = make([3, 5, 7])
    // Heap 1's top sweet wins the duel and the bottom of heap 2 doesn't. Pi looks the same whichever you point at, or neither.
    run(a.s, 1); run(b.s, 1)
    for (const [h, i] of [[0, 2], [2, 6], [1, 0]]) { a.s.hover(h, i); run(a.s, 0.5); run(b.s, 0.5); expect(inside(a.s).look).toEqual(inside(b.s).look); expect(inside(a.s).face).toBe(inside(b.s).face) }
    // While it thinks it looks along the plates from left to right, whatever it will pick.
    const seen: number[] = []; b.s.tap(2, 0)
    until(b.s, () => { const e = inside(b.s).eye; if (b.s.stage === 'think' && e && seen.at(-1) !== e.x) seen.push(e.x); return b.s.stage === 'aim' })
    expect(seen).toEqual([...seen].sort((x, y) => x - y)); expect(new Set(seen).size).toBe(3)
  })

  it('stays inside its time limits', () => {
    const fast = make([1, 5, 5]); run(fast.s, 1); fast.s.tap(1, 2); expect(until(fast.s, () => kinds(fast.told, 'land') > 0)).toBeLessThan(0.4)
    expect(until(fast.s, () => fast.s.stage === 'you')).toBeLessThan(2.2)
    // Longer in front of heaps it can't win, and less so after the first time.
    const stuck = make([3, 5, 7]); run(stuck.s, 1); stuck.s.tap(0, 2); expect(until(stuck.s, () => stuck.s.stage === 'you')).toBeLessThan(3.6)
    // Pi's pick is on show for half a second, even after a tap that hurried its thinking.
    const early = make([1, 5, 5]); early.s.tap(1, 2); early.s.tap(0, 0); until(early.s, () => early.s.stage === 'aim'); expect(until(early.s, () => took(early.told).length === 2)).toBeGreaterThan(0.7)
    for (const [heaps, tap] of [[[0, 0, 3], [2, 0]], [[1, 0, 3], [0, 0]]] as const) {
      const end = (hurry: boolean) => { const { s, told } = make(heaps); run(s, 1); s.tap(tap[0], tap[1]); until(s, () => kinds(told, 'last') > 0); return until(s, () => { if (hurry) s.skip(); return kinds(told, 'done') > 0 }) }
      expect(end(false)).toBeLessThan(3); expect(end(true)).toBeLessThan(1.2)
    }
  })

  it('a button lies on its own sweet', () => {
    for (const heaps of [[5, 4, 3], [9, 9, 9, 9]]) {
      const { s } = make(heaps, { calm: true }), spots = s.sweets.map((q: Sweet) => { const b = s.button(q.h, q.i); return [b.left, b.top, b.width, b.height].map(parseFloat) })
      s.sweets.forEach((q, k) => { const [l, t, w, h] = spots[k]; expect(((l + w / 2) / 100) * 360).toBeCloseTo(q.x); expect(((t + h / 2) / 100) * 440).toBeCloseTo(q.y); expect(l).toBeGreaterThanOrEqual(0); expect(l + w).toBeLessThanOrEqual(100) })
    }
  })

  it('How to play ends where its script says, and Pi is back in time for every tap', () => {
    for (const step of NIM_HOWTO) {
      const { s } = make(step.start.heaps, { quick: true }), shots = replay(step)
      run(s, LEAD_MS / 1000)
      step.frames.forEach((f, k) => {
        const was = shots[k].demo, now = shots[k + 1].demo
        if (now.taking?.who === 'you') { expect(s.stage, step.caption).toBe('you'); s.hover(now.taking.heap, now.taking.from) }
        else if (was.taking?.who === 'you') expect(s.tap(was.taking.heap, was.taking.from)).toBe('took')
        run(s, f.ms / 1000)
        // Pi lands within the frame that says so.
        if (now.turn === 'you' && !now.taking) expect(s.left, step.caption).toEqual(now.heaps)
      })
      expect(s.left).toEqual(shots.at(-1)!.demo.heaps); expect(s.won === 'you').toBe(shots.at(-1)!.demo.won)
    }
  })
})
