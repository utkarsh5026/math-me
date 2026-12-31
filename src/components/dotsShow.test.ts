import { describe, expect, it } from 'vitest'
import { deal, groups, isOver, LEVELS, SPEC, tap, xorOf, type Level, type Run } from '../lib/dots'
import { asRun, DEMO_K, DOTS_HOWTO } from '../lib/dotsHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { DotsShow, type Options, type Tell } from './dotsShow'

// The show flies fireflies about, but it decides nothing. These tests play it
// with no canvas, hold it against src/lib/dots.ts, and check that nothing on
// the stage says anything about a card that is still on the table.

const make = (r: Run, o: Partial<Options> & { told?: Tell[] } = {}) => new DotsShow({ k: SPEC[r.level].colours, table: r.table, combo: r.combo, last: !r.deck.length, quick: true, dice: seeded(4), ...o, tell: e => o.told?.push(e) })
const run = (s: DotsShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }
const lit = (s: DotsShow) => s.lit.reduce((a, l, c) => a | (Number(l) << c), 0)
const count = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
const oneBit = (m: number) => m > 0 && (m & (m - 1)) === 0
/** Everything on show except the cards themselves. */
function lantern(s: DotsShow) {
  const x = s as unknown as Record<string, unknown>
  return JSON.stringify([s.lit, s.flights, s.alone, s.couples, s.pose, ...['glow', 'flash', 'all', 'warm', 'cracks', 'pairs', 'wave', 'dim', 'cheer', 'bye', 'bits'].map(k => x[k])])
}
/** Everybody has landed: the rooms, the cards and the branch are as the rules say. */
function settled(s: DotsShow, r: Run) {
  run(s, 1.3)
  expect(s.mask).toBe(xorOf(r.sel.map(i => r.table[i]!)))
  expect(lit(s)).toBe(s.mask)
  expect(s.flights).toEqual([])
  s.slots.forEach((q, i) => { expect(q.card).toBe(r.table[i]); if (q.card !== null) { expect(q.drop).toBe(1); expect(q.spent).toBeCloseTo(Number(r.sel.includes(i)), 5) } })
  expect(s.couples.length).toBe(Math.min(9, r.combo))
  expect(s.alone).toBe(oneBit(s.mask) && r.sel.length >= 2 ? s.lit.indexOf(true) : -1)
}

describe('Dots: the show', () => {
  it('however fast cards are picked and taken back, the lantern ends up with exactly the odd colours', () => {
    for (const calm of [false, true]) for (const level of LEVELS) for (let seed = 1; seed <= 4; seed++) {
      const rnd = seeded(seed * 77 + Number(calm)), told: Tell[] = []
      let r = deal(rnd, level), clears = 0
      const s = make(r, { calm, told })
      for (let step = 0; step < 160 && !isOver(r); step++) {
        const all = r.table.flatMap((c, i) => (c === null ? [] : [i])), gs = groups(r.table)
        for (const i of rnd() < 0.35 && !r.sel.length ? gs[Math.floor(rnd() * gs.length)] : [all[Math.floor(rnd() * all.length)]]) {
          if (r.table[i] === null) continue
          for (let w = 0; !s.ready(i); w++) { expect(w, 'a new card takes too long').toBeLessThan(40); s.update(1 / 60) }
          const seen = r.table.map((_, j) => s.ready(j)), was = r, t = tap(r, i)
          r = t.run; s.play(i, t)
          if (t.kind === 'clear') clears++
          // Every card that could be seen and isn't leaving can be tapped in this very frame.
          r.table.forEach((c, j) => { if (c !== null && seen[j] && was.table[j] === c && !t.cleared.includes(j)) expect(s.ready(j)).toBe(true) })
          for (let f = Math.floor(rnd() * (rnd() < 0.5 ? 4 : 30)); f > 0; f--) s.update(1 / 60)
        }
        if (step % 6 === 0) settled(s, r)
      }
      settled(s, r)
      expect(count(told, 'clear')).toBe(clears)
    }
  })

  it('a whole deck: every group is told once, evening falls once, and the end comes once', () => {
    for (const calm of [false, true]) for (const level of LEVELS) {
      const told: Tell[] = []
      let r = deal(seeded(5), level), n = 0
      const s = make(r, { calm, told })
      while (!isOver(r)) { for (const i of groups(r.table)[0]) { while (!s.ready(i)) s.update(1 / 60); const t = tap(r, i); r = t.run; s.play(i, t); run(s, 0.1) } n++ }
      run(s, 4)
      expect([count(told, 'clear'), count(told, 'dusk'), count(told, 'ring'), count(told, 'done')]).toEqual([n, 1, 1, 1])
      expect(lit(s)).toBe(0)
      s.skip(); run(s, 1)
      expect(count(told, 'done')).toBe(1)
    }
  })

  it('a tap skips the last scene, but not in the first moment of it', () => {
    const told: Tell[] = [], r = { ...deal(seeded(5), 'Learn'), deck: [] }, g = groups(r.table)[0]
    let now: Run = { ...r, table: r.table.map((c, i) => (g.includes(i) ? c : null)) }
    const s = make(now, { told })
    for (const i of g) { const t = tap(now, i); now = t.run; s.play(i, t) }
    run(s, 0.4); s.skip(); expect(count(told, 'done')).toBe(0)
    run(s, 0.4); s.skip(); expect(count(told, 'done')).toBe(1)
  })

  it('after a group the new cards can be tapped about as soon as before the show: 0.45 s at most', () => {
    for (const calm of [false, true]) for (let seed = 1; seed <= 30; seed++) {
      let r = deal(seeded(seed), 'Hard'), cleared: number[] = []
      const s = make(r, { calm })
      for (const i of groups(r.table)[0]) { const t = tap(r, i); r = t.run; s.play(i, t); if (t.kind === 'clear') cleared = t.cleared; else run(s, 0.5) }
      let t = 0
      for (; !cleared.every(i => s.ready(i)); t += 1 / 120) s.update(1 / 120)
      expect(t).toBeLessThan(0.45)
    }
  })

  it('the lantern is the same whatever else is on the table, so it can’t hint', () => {
    for (const level of ['Medium', 'Hard'] as Level[]) for (let seed = 1; seed <= 8; seed++) {
      const a = deal(seeded(seed), level), picks = groups(a.table).at(-1)!.slice(0, -1), rest = [...a.deck]
      const b: Run = { ...a, table: a.table.map((c, i) => (picks.includes(i) ? c : rest.pop()!)) }
      const play = (r: Run) => { const s = make(r), out: string[] = []; for (const i of picks) { const t = tap(r, i); expect(t.kind).toBe('pick'); r = t.run; s.play(i, t); for (let f = 0; f < 25; f++) { s.update(1 / 60); out.push(lantern(s)) } } return out }
      expect(play(a)).toEqual(play(b))
    }
  })

  it('a card that isn’t picked never changes while others are', () => {
    let r = deal(seeded(5), 'Hard')
    const s = make(r), g = groups(r.table)[0], rest = r.table.map((_, i) => i).filter(i => !g.includes(i)), was = JSON.stringify(rest.map(i => s.slots[i]))
    for (const i of g) { const t = tap(r, i); r = t.run; s.play(i, t); for (let f = 0; f < 30; f++) { s.update(1 / 60); expect(JSON.stringify(rest.map(j => s.slots[j]))).toBe(was) } }
  })

  it('a colour keeps its place: however far the lantern leans, each room is still where its wedge is', () => {
    for (const k of [3, 4, 5, 6]) for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const s = new DotsShow({ k, table: Array.from({ length: k + 1 }, (_, i) => i + 1), quick: true })
      s.tilt = { x, y }; run(s, 3)
      const room = (s as unknown as { room(c: number): { x: number; y: number } }).room.bind(s)
      for (let c = 0; c < k; c++) {
        const p = room(c), off = Math.atan2(p.y - s.pose.y, p.x - s.pose.x) - (-Math.PI / 2 + (2 * Math.PI * (c + 0.5)) / k)
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan((Math.PI / k) * 0.6)
      }
    }
  })

  it('it hums only over one lit colour, and never before two cards are picked', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = seeded(seed), told: Tell[] = []
      let r = deal(rnd, 'Learn')
      const s: DotsShow = new DotsShow({ k: 4, table: r.table, quick: true, tell: e => { told.push(e); if (e.k === 'alone') { expect(oneBit(lit(s))).toBe(true); expect(s.sel.length).toBeGreaterThan(1) } } })
      for (let i = 0; i < 30 && !isOver(r); i++) { const slot = Math.floor(rnd() * 5); if (r.table[slot] === null || !s.ready(slot)) { run(s, 0.1); continue } const t = tap(r, slot); r = t.run; s.play(slot, t); run(s, 0.4) }
    }
  })

  it('a hint ends the row of groups and is shown until the group goes', () => {
    const r = { ...deal(seeded(3), 'Learn'), combo: 4 }, told: Tell[] = [], s = make(r, { told })
    expect(s.couples).toHaveLength(4)
    s.setHint(1, 2); s.lose(); run(s, 1.2)
    expect(s.hint).toEqual({ out: 1, glow: 2 })
    expect([s.couples.length, count(told, 'lost')]).toEqual([0, 1])
  })

  it('How to play: the show ends each step with the cards its script says', () => {
    for (const st of DOTS_HOWTO) {
      const shots = replay(st).map(x => x.demo), s = new DotsShow({ k: DEMO_K, table: st.start.table, last: !st.start.deck.length, quick: true })
      shots.forEach((d, i) => {
        const last = shots[i - 1]
        if (!last || d.table !== last.table || d.sel === last.sel) { run(s, 0.6); return }
        const slot = d.sel.find(x => !last.sel.includes(x)) ?? last.sel.find(x => !d.sel.includes(x))!
        s.play(slot, tap(asRun(last), slot)); run(s, 0.6)
      })
      run(s, 1)
      expect(s.table).toEqual(shots.at(-1)!.table)
      expect(lit(s)).toBe(xorOf(shots.at(-1)!.sel.map(x => shots.at(-1)!.table[x]!)))
    }
  })
})
