import { describe, expect, it } from 'vitest'
import { all, cut, deal, drop, GROUND, has, LEVELS, W, type Drawing } from './cut'
import {
  CLEAR, fallDone, FLOOR, LETGO, LIFE, MAX_BITS, MAX_DUST, RADIUS, segGap, segOf, standAt, startFall, stepFall, timber, toSeg, type Fall, type FallEvent,
} from './cutFall'
import { seeded } from './rng'

const FRAME = 1 / 60

/** Every cut that can be made on a few dealt boards of each level, as (board, standing before, stick cut). */
function cuts(): { d: Drawing; mask: number; i: number }[] {
  const out: { d: Drawing; mask: number; i: number }[] = []
  const rng = seeded(7)
  for (const level of LEVELS) {
    for (let n = 0; n < 4; n++) {
      const d = deal(level, rng)
      let mask = all(d)
      // Walk a game down, trying every cut at every position on the way.
      while (mask) {
        for (let i = 0; i < d.sticks.length; i++) if (has(mask, i)) out.push({ d, mask, i })
        const live = d.sticks.flatMap((_, i) => (has(mask, i) ? [i] : []))
        mask = cut(d, mask, live[Math.floor(rng() * live.length)])
      }
    }
  }
  return out
}

const play = (f: Fall, until = LIFE + 0.1, each?: (f: Fall, ev: FallEvent[]) => void) => {
  const ev: FallEvent[] = []
  while (f.t < until) { const e = stepFall(f, FRAME); ev.push(...e); each?.(f, e) }
  return ev
}

const fall = (d: Drawing, mask: number, i: number, seed: number) => startFall(d, drop(d, mask, i), cut(d, mask, i), i, seed)

describe('cutFall', () => {
  const ALL = cuts()

  it('starts every beam exactly where it was drawn, and holds it there through the cut and the freeze', () => {
    for (const { d, mask, i } of ALL.slice(0, 200)) {
      const f = fall(d, mask, i, 1)
      const gone = drop(d, mask, i)
      expect(f.beams.map(c => c.i)).toEqual(d.sticks.flatMap((_, k) => (has(gone, k) ? [k] : [])))
      for (const c of f.beams) {
        const s = d.sticks[c.i], p = d.nodes[s.a], q = d.nodes[s.b]
        expect(c.floor).toBeGreaterThanOrEqual(FLOOR)
        const seg = segOf(c)
        expect(seg.ax).toBeCloseTo(p.x); expect(seg.ay).toBeCloseTo(p.y)
        expect(seg.bx).toBeCloseTo(q.x); expect(seg.by).toBeCloseTo(q.y)
      }
      const before = JSON.stringify(f.beams.map(c => [c.x, c.y, c.a]))
      const ev = stepFall(f, LETGO - 0.01)
      expect(ev).toEqual([])
      expect(JSON.stringify(f.beams.map(c => [c.x, c.y, c.a]))).toBe(before)
    }
  })

  it('lets the cut beam go first and every other beam soon after', () => {
    for (const { d, mask, i } of ALL.slice(0, 200)) {
      const f = fall(d, mask, i, 2)
      for (const c of f.beams) expect(c.delay).toBe(c.i === i ? 0 : c.delay)
      for (const c of f.beams) { expect(c.delay).toBeGreaterThanOrEqual(0); expect(c.delay).toBeLessThanOrEqual(0.12) }
    }
  })

  it('clears the board of every beam and clod by LIFE, whatever is cut', () => {
    for (const [k, { d, mask, i }] of ALL.entries()) {
      const f = fall(d, mask, i, k + 1)
      play(f)
      expect(fallDone(f)).toBe(true)
    }
  })

  it('makes no two falls alike, even the same cut made twice', () => {
    const tall = ALL.filter(({ d, mask, i }) => drop(d, mask, i) !== 1 << i).slice(0, 25)
    expect(tall.length).toBeGreaterThan(5)
    for (const { d, mask, i } of tall) {
      const seen = new Set<string>()
      for (let seed = 1; seed <= 30; seed++) {
        const f = fall(d, mask, i, seed)
        const track: number[] = []
        play(f, 0.6, g => track.push(...g.beams.map(c => Math.round(c.x) * 1000 + Math.round(c.y))))
        seen.add(track.join(','))
      }
      expect(seen.size).toBe(30)
    }
  })

  it('gives every beam in a fall its own spin', () => {
    for (const { d, mask, i } of ALL) {
      const spins = fall(d, mask, i, 3).beams.map(c => Math.abs(c.w))
      for (let a = 0; a < spins.length; a++) for (let b = a + 1; b < spins.length; b++) expect(Math.abs(spins[a] - spins[b])).toBeGreaterThan(0.1)
    }
  })

  it('never lets a stuck beam sit on a standing one, and some beams do stick in the dirt', () => {
    let stuck = 0, landed = 0
    for (const [k, { d, mask, i }] of ALL.entries()) {
      for (const seed of [k * 3 + 1, k * 3 + 2]) {
        const f = fall(d, mask, i, seed)
        const ev = play(f, LIFE + 0.1, g => {
          for (const c of g.beams) {
            if (c.phase !== 'stuck') continue
            for (const s of g.standing) expect(segGap(segOf(c), s)).toBeGreaterThan(2 * RADIUS + 4)
          }
        })
        stuck += ev.filter(e => e.kind === 'stick').length
        landed += ev.filter(e => e.kind === 'land').length
      }
    }
    expect(stuck).toBeGreaterThan(10)
    expect(landed).toBeGreaterThan(stuck)
  })

  it('lands beams on the dirt, never through it, and only after they let go', () => {
    for (const [k, { d, mask, i }] of ALL.slice(0, 300).entries()) {
      const f = fall(d, mask, i, k + 11)
      play(f, LIFE, (g, ev) => {
        if (ev.length) expect(g.t).toBeGreaterThan(LETGO)
        for (const e of ev) { expect(e.hard).toBeGreaterThan(0); expect(e.hard).toBeLessThanOrEqual(1) }
        for (const c of g.beams) {
          if (c.phase !== 'fly') continue
          const s = segOf(c)
          expect(Math.max(s.ay, s.by) + RADIUS).toBeLessThanOrEqual(c.floor + 0.5)
        }
      })
    }
  })

  it('draws at most MAX_BITS pieces at a time', () => {
    for (const [k, { d, mask, i }] of ALL.entries()) {
      const f = fall(d, mask, i, k + 5)
      play(f, LIFE, g => expect(g.beams.filter(c => c.phase !== 'gone').length + g.clods.length + g.dust.length).toBeLessThanOrEqual(MAX_BITS))
    }
  })

  it('raises dust only where a beam comes down hard, more for a harder hit', () => {
    let soft = 0, hard = 0
    for (const [k, { d, mask, i }] of ALL.slice(0, 300).entries()) {
      const f = fall(d, mask, i, k + 21)
      play(f, LIFE, (g, ev) => {
        expect(g.dust.length).toBeLessThanOrEqual(MAX_DUST)
        for (const p of g.dust) { expect(p.size).toBeGreaterThan(15); expect(p.size).toBeLessThanOrEqual(32) }
        if (ev.length && ev.every(e => e.hard <= 0.25)) { soft++; expect(g.dust.filter(p => p.age === 0)).toEqual([]) }
        if (ev.some(e => e.hard > 0.5)) { hard++; expect(g.dust.length).toBeGreaterThan(0) }
      })
    }
    expect(soft).toBeGreaterThan(0)
    expect(hard).toBeGreaterThan(0)
  })

  it('plays the same whether a slow frame comes in one piece or many', () => {
    const { d, mask, i } = ALL.find(({ d, mask, i }) => drop(d, mask, i) !== 1 << i)!
    const a = fall(d, mask, i, 9), b = fall(d, mask, i, 9)
    stepFall(a, 0.9)
    for (let k = 0; k < 54; k++) stepFall(b, FRAME)
    expect(a.t).toBeCloseTo(b.t)
    a.beams.forEach((c, k) => { expect(c.x).toBeCloseTo(b.beams[k].x, 6); expect(c.y).toBeCloseTo(b.beams[k].y, 6) })
    expect(stepFall(a, -1)).toEqual([])
  })

  it('has nothing to drop when nothing falls', () => {
    const d = deal('Learn', seeded(1))
    const f = startFall(d, 0, all(d), 0, 1)
    expect(f.beams).toEqual([])
    expect(fallDone(f)).toBe(true)
  })

  it('sends a beam that flies far off the board away at once', () => {
    const d = deal('Easy', seeded(2))
    const f = fall(d, all(d), 0, 4)
    stepFall(f, LETGO + 0.2)
    const c = f.beams[0]
    c.phase = 'fly'; c.vx = 1e6; c.vy = 0
    stepFall(f, 0.02)
    expect(['sink', 'gone']).toContain(c.phase)
  })

  it('bounces a beam that would stick into a standing one instead', () => {
    // A beam coming down steep and fast at x = 50, leaning over a standing beam at x = 100.
    const d: Drawing = {
      nodes: [{ x: 20, y: GROUND, ground: true }, { x: 80, y: 140 }, { x: 100, y: GROUND, ground: true }, { x: 100, y: 120 }],
      sticks: [{ a: 0, b: 1, who: 'you' }, { a: 2, b: 3, who: 'pi' }],
    }
    const f = startFall(d, 1, 2, 0, 1)
    f.rng = () => 0.1
    const c = f.beams[0]
    c.delay = 0; c.x = 72; c.y = FLOOR - 60; c.a = Math.atan2(-90, 40); c.len = Math.hypot(40, 90); c.vx = 0; c.vy = 900; c.w = 0
    f.t = LETGO
    const ev = stepFall(f, 0.2)
    expect(ev.some(e => e.kind === 'stick')).toBe(false)
    expect(c.phase).not.toBe('stuck')
  })

  it('sticks a steep, fast beam in the dirt when nothing stands near', () => {
    const d: Drawing = { nodes: [{ x: 180, y: GROUND, ground: true }, { x: 180, y: 160 }], sticks: [{ a: 0, b: 1, who: 'you' }] }
    const f = startFall(d, 1, 0, 0, 1)
    f.rng = () => 0.1
    const c = f.beams[0]
    c.delay = 0; c.y = FLOOR - 60; c.vx = 0; c.vy = 900; c.w = 0
    f.t = LETGO
    const ev = stepFall(f, 0.1)
    expect(ev.map(e => e.kind)).toContain('stick')
    expect(c.phase).toBe('stuck')
    stepFall(f, 2)
    expect(c.phase).toBe('gone')
  })

  it('measures distances between segments', () => {
    const h = { ax: 0, ay: 0, bx: 10, by: 0 }
    expect(toSeg(5, 3, h)).toBeCloseTo(3)
    expect(toSeg(-4, 3, h)).toBeCloseTo(5)
    expect(toSeg(1, 1, { ax: 0, ay: 0, bx: 0, by: 0 })).toBeCloseTo(Math.SQRT2)
    expect(segGap(h, { ax: 5, ay: -5, bx: 5, by: 5 })).toBe(0)
    expect(segGap(h, { ax: 0, ay: 4, bx: 10, by: 4 })).toBeCloseTo(4)
    expect(segGap(h, { ax: 12, ay: 0, bx: 20, by: 0 })).toBeCloseTo(2)
    expect(CLEAR).toBeGreaterThan(2 * RADIUS)
  })

  it('stands Ip under the beam it is about to saw, and never off the board', () => {
    for (const { d, i } of ALL.slice(0, 300)) {
      const s = d.sticks[i], x = standAt(d, i), ends = [d.nodes[s.a], d.nodes[s.b]]
      expect(x).toBeGreaterThanOrEqual(30)
      expect(x).toBeLessThanOrEqual(W - 50)
      const low = ends[0].y > ends[1].y ? ends[0] : ends[1]
      if (low.x > 30 && low.x < W - 50) expect(x).toBe(low.x)
    }
  })

  it('shouts only for a fall that is big, whoever it helps', () => {
    expect([timber(1, 0), timber(3, 1), timber(4, 0), timber(3, 2)]).toEqual([false, false, true, true])
  })
})
