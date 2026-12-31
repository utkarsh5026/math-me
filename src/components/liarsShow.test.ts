import { describe, expect, it } from 'vitest'
import { generate, LEVELS, NAMES, refs, type Board } from '../lib/liars'
import { seeded } from '../lib/rng'
import { PEOPLE, REST, type Pose } from './liarsCast'
import { LiarsShow, type Opts, type Tell } from './liarsShow'

const make = () => { throw Error('the show painted') }
const marksOf = (n: number, set: Record<number, number> = {}) => Array.from({ length: n }, (_, i) => set[i] ?? -1)
const show = (o: Partial<Opts> = {}) => new LiarsShow({ rows: 4, cols: 5, marks: marksOf(20, { 0: 0 }), seed: 7, make, ...o })
const run = (s: LiarsShow, secs: number, each?: () => void) => { for (let k = 0; k < secs * 60; k++) { s.update(1 / 60); each?.() } }

describe('the people of Liars', () => {
  it('gives every name its own person, and no two are alike', () => {
    expect(PEOPLE).toHaveLength(NAMES.length)
    expect(new Set(PEOPLE.map(p => p.says)).size).toBe(PEOPLE.length)
    for (const [i, a] of PEOPLE.entries()) for (const [j, b] of PEOPLE.entries()) if (j > i) {
      // Seen from across the room: the silhouette, or at least the colour of it, and the clothes.
      const top = (p: typeof a) => `${p.hair}/${p.wear}/${p.extra}`
      expect(top(a), `${NAMES[i]} and ${NAMES[j]}`).not.toBe(top(b))
      const same = [a.skin === b.skin, a.hair === b.hair && a.dye === b.dye, a.wear === b.wear && a.wear !== 'none', a.extra === b.extra && a.extra !== 'none', a.top === b.top && a.cloth === b.cloth].filter(Boolean).length
      expect(same, `${NAMES[i]} and ${NAMES[j]}`).toBeLessThanOrEqual(1)
    }
  })
})

describe('nobody looks guilty', () => {
  const KEYS = Object.keys(REST) as (keyof Pose)[]
  /** The first place two lists differ, or -1. */
  const differ = <T,>(a: readonly T[], b: readonly T[]) => (a.length !== b.length ? Math.min(a.length, b.length) : a.findIndex((v, i) => !Object.is(v, b[i])))
  /** Plays the same taps on a board, with everyone's kind as dealt or swapped, and writes down how everybody still unmarked stood in every frame. */
  const film = (b: Board, seed: number, swap: boolean) => {
    const kind = (i: number) => (b.liars[i] !== swap ? 1 : 0) as 0 | 1, rng = seeded(seed + 50)
    const s = show({ seed, marks: marksOf(20, { [b.start]: kind(b.start) }) }), frames: number[] = [], acts: (string | null)[] = []
    // Every number of every pose, one after another, so thousands of frames can be compared exactly and quickly.
    const shoot = () => s.pose.forEach((p, i) => { acts.push(s.what(i)); for (const k of KEYS) frames.push(s.marks[i] === -1 ? p[k] : NaN) })
    run(s, 12, shoot)
    let n = 0
    for (const i of [3, 8, 12, 17, 6, 14].filter(i => i !== b.start)) {
      const other = (i + 9) % 20
      s.aim(i); run(s, 0.4, shoot); s.point(refs(b, b.clues[b.start]), b.start); run(s, 0.8, shoot); s.point(null)
      s.choose(other); run(s, 0.4, shoot); if (s.marks[other] === -1) s.unproven(other); run(s, 1 + rng(), shoot)
      s.choose(i); run(s, 0.5, shoot); s.right(i, kind(i), ++n); run(s, 2 + rng() * 2, shoot)
      if (n === 4) { const w = s.marks.indexOf(-1); s.wrong(w); n = 0; run(s, 2, shoot) }
    }
    run(s, 15, shoot)
    return { frames, acts }
  }
  it('everyone does exactly the same, frame by frame, on a board and on the same board with every kind swapped', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const board = generate('Hard', seeded(seed)), a = film(board, seed, false), b = film(board, seed, true)
      expect(a.frames.length).toBeGreaterThan(2000 * 20 * KEYS.length)
      expect(differ(a.acts, b.acts)).toBe(-1)
      expect(differ(a.frames, b.frames)).toBe(-1)
      expect(new Set(a.acts).size).toBeGreaterThan(8)
    }
  })
  it('a pointed clue gives away who it speaks of and nothing more: each of them looks up the same way', () => {
    for (const level of LEVELS) {
      const b = generate(level, seeded(5)), s = show({ rows: b.rows, cols: b.cols, marks: marksOf(b.rows * b.cols, { [b.start]: 0 }), quick: true, busy: 0 }), ids = refs(b, b.clues[b.start])
      s.point(ids, b.start); run(s, 1.4)
      s.pose.forEach((p, i) => { if (i !== b.start) expect(p.nod < -0.7, NAMES[i]).toBe(ids.includes(i)) })
      s.point(null); run(s, 1.2); s.pose.forEach(p => expect(p.nod).toBeGreaterThan(-0.4))
    }
  })
})

describe('the show', () => {
  it('keeps busy: over a minute everybody does something, and several at a time', () => {
    const s = show(), did = new Set<number>(); let most = 0
    run(s, 60, () => { let n = 0; s.pose.forEach((_, i) => { if (s.what(i)) { did.add(i); n++ } }); most = Math.max(most, n) })
    expect(did.size).toBe(20); expect(most).toBeGreaterThanOrEqual(4)
  })
  it('those already found lean over to the one you pick, once the chain is long enough, and a wrong mark ends it', () => {
    const s = show({ quick: true, busy: 0 })
    s.right(11, 1, 1); run(s, 1.6); s.right(13, 0, 2); run(s, 1.6); s.choose(12); run(s, 0.8)
    expect(Math.abs(s.pose[11].lean)).toBeLessThan(0.05)
    s.right(7, 0, 3); run(s, 1.6); s.choose(12); run(s, 0.8)
    expect(s.pose[11].lean).toBeGreaterThan(0.15); expect(s.pose[13].lean).toBeLessThan(-0.15); expect(Math.abs(s.pose[12].lean)).toBeLessThan(0.05)
    s.wrong(12); run(s, 1.6); s.choose(14); run(s, 0.8); expect(Math.abs(s.pose[11].lean)).toBeLessThan(0.05)
  })
  it('“Prove it!” folds their arms and lifts their chin, and then they let it go', () => {
    const s = show({ quick: true, busy: 0 }); s.unproven(9); run(s, 0.6)
    expect(s.pose[9].fold).toBeGreaterThan(0.9); expect(s.pose[9].nod).toBeLessThan(-0.5); expect(s.marks[9]).toBe(-1)
    run(s, 2.5); expect(s.pose[9].fold).toBeLessThan(0.05)
  })
  it('at the end the liars are gone and the honest are still there, however it is played, and it tells the end once', () => {
    for (const calm of [false, true]) for (const hurry of [false, true]) {
      const b = generate('Hard', seeded(9)), told: Tell[] = [], s = show({ calm, quick: true, marks: marksOf(20, { [b.start]: 0 }), tell: e => told.push(e) }), order = [b.start]
      b.liars.forEach((l, i) => { if (i === b.start) return; order.push(i); s.right(i, l ? 1 : 0, order.length - 1); run(s, hurry ? 0.05 : 0.3) })
      const end = s.solve(order, b.clues.map(() => 'clue'), 3)
      expect(end).toBeLessThan(3.5)
      run(s, end + 2)
      b.liars.forEach((l, i) => { expect(s.marks[i]).toBe(l ? 1 : 0); if (l) expect(s.pose[i].y).toBeGreaterThan(95); else expect(Math.abs(s.pose[i].y)).toBeLessThan(12) })
      expect(told.filter(e => e === 'ahh')).toHaveLength(1)
      expect(told.filter(e => e === 'slide')).toHaveLength(b.liars.filter(Boolean).length)
      expect(told.filter(e => e === 'halo')).toHaveLength(b.liars.filter(l => !l).length - 1)
    }
  })
  it('starts over at once: marks, halos and whatever was going on are gone', () => {
    const s = show({ quick: true, busy: 0 }), before = marksOf(20, { 0: 0 })
    s.right(1, 1, 1); s.choose(4); run(s, 0.1); s.reset(before); run(s, 2)
    expect([...s.marks]).toEqual(before); expect(s.proof[1]).toBe(0); expect(s.proof[0]).toBe(1); expect(Math.abs(s.pose[1].y)).toBeLessThan(2)
  })
  it('with reduced motion nobody fidgets, and a still board rests', () => {
    const s = show({ calm: true }); run(s, 20, () => s.pose.forEach((_, i) => expect(s.what(i)).toBeNull()))
    expect(s.resting).toBe(true)
    s.point([1, 2], 0); run(s, 0.1); expect(s.resting).toBe(false); run(s, 2); expect(s.resting).toBe(true); expect(s.pose[1].nod).toBeLessThan(-0.8)
  })
  it('has a button over each person, inside the board, none on top of another', () => {
    for (const [r, c] of [[3, 3], [4, 4], [4, 5], [1, 3]]) {
      const { at } = LiarsShow.spots(r, c), n = (v: string) => parseFloat(v), box = at.map(a => ({ x: n(a.box.left), y: n(a.box.top), w: n(a.box.width), h: n(a.box.height) }))
      expect(at).toHaveLength(r * c)
      box.forEach((a, i) => {
        expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(100); expect(a.y + a.h).toBeLessThanOrEqual(100)
        // At least 44 CSS pixels each way on a 358 pixel wide board.
        expect(a.w * 3.58).toBeGreaterThan(44)
        box.forEach((b2, j) => { if (j > i) expect(a.x + a.w <= b2.x + 0.01 || b2.x + b2.w <= a.x + 0.01 || a.y + a.h <= b2.y + 0.01 || b2.y + b2.h <= a.y + 0.01).toBe(true) })
      })
    }
  })
})
