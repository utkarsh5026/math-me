import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { BoxStrip, FINISH_MS } from './boxStrip'

// Goes through whole reviews with no canvas, and counts the cards.

const DT = 1 / 60
const go = (s: BoxStrip, secs: number, each?: () => void) => { for (let t = 0; t < secs - 1e-9; t += DT) { s.update(DT); each?.() } }

/** The page: a missed card is asked once more at the end, and a second miss leaves it for another day. */
function page(n: number, calm = false) {
  const queue = Array.from({ length: n }, (_, i) => ({ op: ['add', 'sub', 'mul', 'div', 'sq', 'pct', 'trick'][i % 7], id: i })), missed = new Set<number>()
  let turn = 0, solved = 0, again = false, gold = false, run = 0, up: { op: string; id: number } | null = null
  const next = () => { turn++; up = queue.shift() ?? null }
  const s = new BoxStrip({ card: () => up, turn: () => turn, left: () => queue.length, solved: () => solved, mastered: () => gold, again: () => again }, { dark: false, calm }, seeded(1))
  next()
  return {
    s, next, up: () => up, queue, solved: () => solved, lost: () => n - solved - queue.length - (up ? 1 : 0),
    right(master = false) { solved++; gold = master; s.leap(++run); next() },
    /** Scored now; the next card only comes after Drill has shown the answer. */
    wrong() { again = !missed.has(up!.id); if (again) { missed.add(up!.id); queue.push(up!) } run = 0; s.stumble() },
  }
}

describe("Review's box", () => {
  it('always holds the cards that were solved, and the pile the ones to come', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 30; seed++) {
      const rnd = seeded(seed), p = page(12, calm)
      let lost = 0
      while (p.up()) {
        if (rnd() < 0.7) p.right()
        else { const before = p.queue.length; p.wrong(); if (p.queue.length === before) lost++; go(p.s, 1.4); p.next() }
        go(p.s, rnd() * 0.5, () => { expect(p.s.z).toBeGreaterThanOrEqual(0); expect(p.s.z).toBeLessThan(45); expect(p.s.boxed).toBeLessThanOrEqual(p.solved()) })
      }
      go(p.s, 3)
      expect([p.s.boxed, p.s.piled, p.s.aside.length]).toEqual([p.solved(), 0, lost])
      expect(p.solved() + lost).toBe(12)
      expect(p.s.held).toBeNull()
    }
  })

  it('puts a missed card back on the pile, and after a second miss on the floor', () => {
    const p = page(2)
    go(p.s, 0.5); p.wrong(); go(p.s, 1.4)
    expect([p.s.piled, p.s.aside.length, p.s.boxed]).toEqual([2, 0, 0])
    p.next(); p.right(); go(p.s, 0.6); p.wrong(); go(p.s, 1.4)
    expect([p.s.piled, p.s.aside.length, p.s.boxed]).toEqual([0, 1, 1])
  })

  it('is standing with the next card in its hands soon after the question changes', () => {
    const p = page(5); go(p.s, 0.5); p.wrong(); go(p.s, 1.4); p.next(); go(p.s, 0.25)
    expect(p.s.trip).toBe(0); expect(p.s.held).toEqual({ op: 'sub', k: 1 })
  })

  it('shuts the lid only when no card is left, and is asleep on it before the results', () => {
    const p = page(3)
    p.right(); go(p.s, 4); p.right(); go(p.s, 4); expect(p.s.end).toBe(-1)
    p.right(); go(p.s, FINISH_MS / 1000 - 0.6)
    expect(p.s.end).toBeGreaterThan(1.55); expect(p.s.pi.stance).toBe('sit')
  })

  it('finishes the same way when nothing was solved', () => {
    const p = page(1); p.wrong(); go(p.s, 1.4); p.next(); go(p.s, 0.4); p.wrong(); go(p.s, 1.4); p.next(); go(p.s, FINISH_MS / 1000)
    expect([p.s.boxed, p.s.aside.length, p.s.pi.stance]).toEqual([0, 1, 'sit'])
  })

  it('shows the box as it is when it appears in the middle of a run', () => {
    const p = page(6); p.right(); p.right()
    const s = new BoxStrip({ card: p.up, turn: () => 3, left: () => p.queue.length, solved: p.solved, mastered: () => false, again: () => false }, { dark: false, calm: false })
    expect([s.boxed, s.piled, s.held]).toEqual([2, 3, { op: 'mul', k: 1 }])
  })

  it('with reduced motion comes to rest, on the way and at the end', () => {
    const p = page(2, true), clean = () => { (p.s as unknown as { dirty: boolean }).dirty = false }
    p.right(); go(p.s, 3); clean(); expect(p.s.resting).toBe(true)
    p.right(); go(p.s, 3); clean(); expect(p.s.resting).toBe(true); expect(p.s.t).toBe(0)
  })
})
